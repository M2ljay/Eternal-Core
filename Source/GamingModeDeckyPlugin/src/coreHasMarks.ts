// Eternal Core 3.4.24 (AD1, joint list P0 #1: the Library's long tasks): Core's stylesheet holds no :has().
//
// The 3.4.23 style A/B (tour-3423 step 21) measured Steam's long tasks at 466 ms/s on a Library scroll with Core's sheet
// and 0 ms/s with only its :has() rules taken out (p95 25 vs 8 ms): every :has() in a live sheet makes Chrome re-check its
// subject whenever anything under it changes (the virtualized grid adds and removes covers on every scroll step), and
// several of Core's anchored on <body>, a page or a tab row around the whole grid.
//
// What this file does instead: when the sheet is built (coreUiStyles.ts buildCoreUiCss), every `S:has(A)` in it is
// rewritten to `S` plus a Core attribute (data-core-has-<n>) that Core itself sets on exactly the elements a one-shot
// `querySelectorAll("S:has(A)")` finds. A JavaScript query is evaluated once and kept by nobody, so it costs only while
// it runs; the attribute is a plain attribute selector to the style engine. The marks are written:
//   - on every DOM pass (route change, a page's new part, a resize: coreUi.ts sync),
//   - before the frame that shows a new element outside the Library's grid paints (the mutation observer Core already has,
//     coalesced to one requestAnimationFrame, within a time budget),
//   - and for the few marks whose condition is a focus state (a column or menu holding the focus), on the focus moves
//     Core already watches (focusin), again before that frame paints.
// Nothing polls; the 1 s loop never writes a mark. Three focus tests need no mark at all (Steam's own gpfocuswithin and
// the standard :focus-within say the same thing): `:has(.gpfocus)`, `:has(input:focus)` and `:has(input:is(.gpfocus))`.
// The rewritten selector keeps the original's specificity exactly (`:where([mark])` plus `:not()` pads), so no rule wins
// or loses a tie it did not before. Self-contained (no imports): tests load it alone.

export const HAS_MARK_PREFIX = "data-core-has-";
// The pads that keep a rewritten selector's specificity: an id, a class and a type no element carries.
export const HAS_PAD = { id: ":not(#core-has-pad)", cls: ":not(.core-has-pad)", type: ":not(core-has-pad)" } as const;

export type HasMark = {
  // The attribute Core sets (data-core-has-<n>).
  attr: string;
  // The one-shot query that finds the elements to mark (the subject and its ancestors, focus states taken out, plus the
  // original :has()).
  query: string;
  // True when the :has() argument is itself a focus state: also re-marked on focus moves.
  focus: boolean;
  // The :has() argument it stands for (expandHas puts it back, for tests and the snapshot).
  arg: string;
};
// `dead`: rules Chrome never applied (a :has() nested in a :has() outside :is()/:where() makes the whole selector list
// invalid); they are left out, as Chrome left them out.
export type HasStripResult = { css: string; marks: HasMark[]; replaced: number; direct: number; dead: string[] };

// Focus and pointer states. Taken out of a mark's query (a mark must not depend on them: the stylesheet still checks them),
// and an argument holding one makes the mark a focus mark.
const STATE_TOKEN = /\.gpfocus(?:within)?(?![\w-])|:focus(?:-visible|-within)?(?![\w-])|:hover(?![\w-])|:active(?![\w-])|\.FocusedColumn(?![\w-])|\[data-core-ui-header[^\]]*\]/;

type Spec = [number, number, number];
const add = (a: Spec, b: Spec): Spec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const max = (list: Spec[]): Spec => list.reduce((best, s) => (s[0] - best[0] || s[1] - best[1] || s[2] - best[2]) > 0 ? s : best, [0, 0, 0] as Spec);

// Index just past the bracket/paren/string that opens at `from` (text[from] is "(", "[", '"' or "'").
function skip(text: string, from: number): number {
  const open = text[from];
  if (open === '"' || open === "'") { const end = text.indexOf(open, from + 1); return end < 0 ? text.length : end + 1; }
  const close = open === "(" ? ")" : "]";
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") { i = skip(text, i) - 1; continue; }
    if (c === "\\") { i++; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return i + 1; }
  }
  return text.length;
}

// Index just past the "}" that closes the block opening at `from` (comments and strings skipped).
function blockEnd(text: string, from: number): number {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === "/" && text[i + 1] === "*") { const end = text.indexOf("*/", i + 2); i = end < 0 ? text.length : end + 1; continue; }
    if (c === '"' || c === "'") { i = skip(text, i) - 1; continue; }
    if (c === "\\") { i++; continue; }
    if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) return i + 1; }
  }
  return text.length;
}

// Splits on top-level commas (outside parens, brackets and strings).
export function splitList(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(" || c === "[" || c === '"' || c === "'") { i = skip(text, i) - 1; continue; }
    if (c === "\\") { i++; continue; }
    if (c === ",") { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out;
}

// The specificity of one complex (or relative) selector, by the Selectors 4 rules (:is/:not/:has: the most specific
// argument; :where: none; :nth-child(An+B of S): one class plus S).
export function selectorSpecificity(selector: string): Spec {
  let s: Spec = [0, 0, 0];
  const text = String(selector ?? "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") { i++; continue; }
    if (c === "#") { s = add(s, [1, 0, 0]); i = identEnd(text, i + 1) - 1; continue; }
    if (c === ".") { s = add(s, [0, 1, 0]); i = identEnd(text, i + 1) - 1; continue; }
    if (c === "[") { s = add(s, [0, 1, 0]); i = skip(text, i) - 1; continue; }
    if (c === '"' || c === "'") { i = skip(text, i) - 1; continue; }
    if (c === ":") {
      if (text[i + 1] === ":") { const end = identEnd(text, i + 2); s = add(s, [0, 0, 1]); i = end - 1; if (text[end] === "(") i = skip(text, end) - 1; continue; }
      const end = identEnd(text, i + 1);
      const name = text.slice(i + 1, end).toLowerCase();
      if (text[end] === "(") {
        const close = skip(text, end);
        const inner = text.slice(end + 1, close - 1);
        if (name === "where") { /* none */ }
        else if (name === "is" || name === "not" || name === "has" || name === "matches" || name === "-webkit-any") s = add(s, max(splitList(inner).map(selectorSpecificity)));
        else if (/^nth-(last-)?(child|of-type)$/.test(name)) { const of = /\sof\s/i.exec(inner); s = add(add(s, [0, 1, 0]), of ? max(splitList(inner.slice(of.index + of[0].length)).map(selectorSpecificity)) : [0, 0, 0]); }
        else s = add(s, [0, 1, 0]);
        i = close - 1;
        continue;
      }
      s = add(s, [0, 1, 0]);
      i = end - 1;
      continue;
    }
    if (/[A-Za-z_-]/.test(c) || c.charCodeAt(0) > 127) {
      // A type selector (only at the start of a compound: after a combinator, a comma, an opening paren or the start).
      const before = text.slice(0, i).trimEnd();
      const prev = before[before.length - 1];
      if (!before.length || prev === ">" || prev === "+" || prev === "~" || prev === "(" || prev === "," || /\s/.test(text[i - 1] ?? "")) { s = add(s, [0, 0, 1]); }
      i = identEnd(text, i) - 1;
      continue;
    }
  }
  return s;
}
function identEnd(text: string, from: number): number {
  let i = from;
  while (i < text.length) {
    const c = text[i];
    if (c === "\\") { i += 2; continue; }
    if (/[\w-]/.test(c) || c.charCodeAt(0) > 127) { i++; continue; }
    break;
  }
  return i;
}
function argSpecificity(arg: string): Spec { return max(splitList(arg).map(selectorSpecificity)); }
function pads(spec: Spec): string { return HAS_PAD.id.repeat(spec[0]) + HAS_PAD.cls.repeat(spec[1]) + HAS_PAD.type.repeat(spec[2]); }

// A mark's query never depends on a focus or pointer state: a pseudo-class group holding one goes whole (the query only
// gets broader, which is safe: the stylesheet still checks every condition), and so does a bare state token.
export function withoutStates(prefix: string, extra: RegExp | undefined): string {
  const isState = (text: string) => STATE_TOKEN.test(text) || !!extra?.test(text);
  let out = "", i = 0;
  const text = String(prefix ?? "");
  while (i < text.length) {
    const c = text[i];
    if (c === "[" || c === '"' || c === "'") { const end = skip(text, i); const part = text.slice(i, end); out += c === "[" && isState(part) ? "" : part; i = end; continue; }
    if (c === ":" && text[i + 1] !== ":") {
      const end = identEnd(text, i + 1);
      if (text[end] === "(") {
        const close = skip(text, end);
        const part = text.slice(i, close);
        out += isState(part.slice(end - i)) ? "" : part;
        i = close;
        continue;
      }
      const part = text.slice(i, end);
      out += isState(part) ? "" : part;
      i = end;
      continue;
    }
    if (c === ".") {
      const end = identEnd(text, i + 1);
      const part = text.slice(i, end);
      out += isState(part) ? "" : part;
      i = end;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

// The three focus tests Steam's own classes answer without a mark (same specificity, by pads; written in a form of its
// own so expandHas can tell them back).
export const HAS_DIRECT: Array<[string, string]> = [
  [".gpfocus", `:where(.gpfocuswithin)${HAS_PAD.cls}`],
  ["input:focus", `:where(:focus-within)${HAS_PAD.cls}${HAS_PAD.type}`],
  ["input:is(.gpfocus)", `:where(.gpfocuswithin)${HAS_PAD.cls}${HAS_PAD.type}`],
];
function direct(arg: string): string | undefined {
  const a = arg.trim().replace(/\s+/g, " ");
  return HAS_DIRECT.find(([from]) => from === a)?.[1];
}

type Found = { start: number; end: number; arg: string };
// Every outermost :has( in a selector (one inside another :has()'s argument stays part of that argument).
function findHas(selector: string): Found[] {
  const out: Found[] = [];
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i];
    if (c === "[" || c === '"' || c === "'") { i = skip(selector, i) - 1; continue; }
    if (c === "\\") { i++; continue; }
    if (c === ":" && selector.startsWith(":has(", i)) {
      const close = skip(selector, i + 4);
      out.push({ start: i, end: close, arg: selector.slice(i + 5, close - 1) });
      i = close - 1;
    }
  }
  return out;
}

// The open parens (positions) that enclose `at`, outermost first.
function enclosing(selector: string, at: number): number[] {
  const stack: number[] = [];
  for (let i = 0; i < at; i++) {
    const c = selector[i];
    if (c === "[" || c === '"' || c === "'") { i = skip(selector, i) - 1; continue; }
    if (c === "\\") { i++; continue; }
    if (c === "(") stack.push(i);
    else if (c === ")") stack.pop();
  }
  return stack;
}

// Where the argument item that holds `at` starts, inside the paren at `open` (-1: the selector itself).
function itemStart(selector: string, open: number, at: number): number {
  let start = open + 1;
  for (let i = open + 1; i < at; i++) {
    const c = selector[i];
    if (c === "(" || c === "[" || c === '"' || c === "'") { i = skip(selector, i) - 1; continue; }
    if (c === "\\") { i++; continue; }
    if (c === ",") start = i + 1;
  }
  return start;
}

// The query that finds a :has()'s subject: the selector up to the :has() in the argument that holds it (or, for a :has()
// that opens its argument, as in `:not(:has(x))`, the compound that pseudo-class belongs to), focus states out.
export function subjectQuery(selector: string, found: Found, extra?: RegExp): string {
  let at = found.start;
  for (;;) {
    const stack = enclosing(selector, at);
    const open = stack.length ? stack[stack.length - 1] : -1;
    const start = open < 0 ? 0 : itemStart(selector, open, at);
    const prefix = selector.slice(start, at);
    if (prefix.trim() || open < 0) return `${withoutStates(prefix, extra).trimStart()}:has(${found.arg})`;
    // `:not(:has(x))`, `:is(..., :has(x))`: the subject is the element the pseudo-class tests; go to before its name.
    let name = open;
    while (name > 0 && /[\w-]/.test(selector[name - 1])) name--;
    at = name > 0 && selector[name - 1] === ":" ? name - 1 : name;
  }
}

// Whether a :has() argument holds a :has() that is not inside a forgiving :is()/:where() (an invalid selector in Chrome).
export function nestedHasInvalid(arg: string): boolean {
  const text = String(arg ?? "");
  const scan = (from: number, to: number, shielded: boolean): boolean => {
    for (let i = from; i < to; i++) {
      const c = text[i];
      if (c === "[" || c === '"' || c === "'") { i = skip(text, i) - 1; continue; }
      if (c === "\\") { i++; continue; }
      if (c === ":" && text[i + 1] !== ":") {
        const end = identEnd(text, i + 1);
        if (text[end] !== "(") { i = end - 1; continue; }
        const name = text.slice(i + 1, end).toLowerCase();
        const close = skip(text, end);
        if (name === "has" && !shielded) return true;
        if (scan(end + 1, close - 1, shielded || name === "is" || name === "where")) return true;
        i = close - 1;
      }
    }
    return false;
  };
  return scan(0, text.length, false);
}

// Rewrites one selector list (undefined: the list is invalid in Chrome, so its rule never applied). `next` names a query's mark (one attribute per distinct query).
function rewriteSelector(list: string, name: (query: string, focus: boolean, arg: string) => string, extra: RegExp | undefined, counts: { replaced: number; direct: number }): string {
  if (splitList(list).some(selector => findHas(selector).some(item => nestedHasInvalid(item.arg)))) throw new DeadRule();
  return splitList(list).map(selector => {
    const found = findHas(selector);
    if (!found.length) return selector;
    let out = selector;
    for (const item of [...found].reverse()) {
      const simple = direct(item.arg);
      let replacement: string;
      if (simple) { replacement = simple; counts.direct++; }
      else {
        const focus = STATE_TOKEN.test(item.arg) || !!extra?.test(item.arg);
        const attr = name(subjectQuery(selector, item, extra), focus, item.arg);
        const spec = argSpecificity(item.arg);
        replacement = `:where([${attr}])${pads(spec)}`;
        counts.replaced++;
      }
      out = out.slice(0, item.start) + replacement + out.slice(item.end);
    }
    return out;
  }).join(",");
}

// The sheet as it was written: every mark and direct form put back as the :has() it stands for. stripHas then expandHas
// gives the original sheet back, character for character (tests prove it for Core's whole sheet).
export function expandHas(css: string, marks: HasMark[]): string {
  const byAttr = new Map(marks.map(mark => [mark.attr, mark.arg]));
  const pad = "(?::not\\((?:#|\\.)?core-has-pad\\))*";
  let out = String(css ?? "").replace(new RegExp(`:where\\(\\[(${HAS_MARK_PREFIX}\\d+)\\]\\)${pad}`, "g"), (whole, attr) => byAttr.has(attr) ? `:has(${byAttr.get(attr)})` : whole);
  for (const [from, to] of [...HAS_DIRECT].reverse()) out = out.split(to).join(`:has(${from})`);
  return out;
}

class DeadRule extends Error {}

// Rewrites every :has() in a stylesheet. `stateClasses`: hashed class names (no dot) that are focus states on this client
// (Steam's ControllerColumnFocused), treated like gpfocus.
export function stripHas(css: string, options: { stateClasses?: string[] } = {}): HasStripResult {
  const extraList = (options.stateClasses ?? []).filter(name => /^-?[A-Za-z_][\w-]*$/.test(name));
  const extra = extraList.length ? new RegExp(`\\.(?:${extraList.join("|")})(?![\\w-])`) : undefined;
  const marks: HasMark[] = [];
  const byQuery = new Map<string, HasMark>();
  const name = (query: string, focus: boolean, arg: string) => {
    let mark = byQuery.get(query);
    if (!mark) { mark = { attr: `${HAS_MARK_PREFIX}${marks.length + 1}`, query, focus, arg }; byQuery.set(query, mark); marks.push(mark); }
    else if (focus) mark.focus = true;
    return mark.attr;
  };
  const counts = { replaced: 0, direct: 0 };
  const text = String(css ?? "");
  const dead: string[] = [];
  if (!text.includes(":has(")) return { css: text, marks, replaced: 0, direct: 0, dead };
  let out = "";
  // Walks the sheet: a style rule's prelude is rewritten, its block copied; @media/@supports/@layer blocks are walked;
  // other at-rules (@keyframes, @font-face) are copied whole.
  const walk = (from: number, to: number) => {
    let i = from, chunk = from;
    while (i < to) {
      const c = text[i];
      if (c === "/" && text[i + 1] === "*") { const end = text.indexOf("*/", i + 2); i = end < 0 ? to : end + 2; continue; }
      if (c === '"' || c === "'") { i = skip(text, i); continue; }
      if (c === "}") { i++; chunk = i; continue; }
      if (c === ";") { i++; chunk = i; continue; }
      if (c === "{") {
        const close = blockEnd(text, i);
        // The prelude, after any comment before it.
        const raw = text.slice(chunk, i);
        const comment = raw.lastIndexOf("*/");
        const lead = comment >= 0 ? raw.slice(0, comment + 2) : "";
        const prelude = comment >= 0 ? raw.slice(comment + 2) : raw;
        const head = prelude.trim();
        if (head.startsWith("@")) {
          out += text.slice(chunk, i + 1);
          if (/^@(media|supports|layer|container|document)\b/i.test(head)) { walk(i + 1, close - 1); out += "}"; }
          else out += text.slice(i + 1, close);
        } else {
          let selector: string | undefined = prelude;
          if (prelude.includes(":has(")) { try { selector = rewriteSelector(prelude, name, extra, counts); } catch (error) { if (!(error instanceof DeadRule)) throw error; selector = undefined; } }
          if (selector === undefined) { out += lead; dead.push(prelude + text.slice(i, close)); }
          else out += lead + selector + text.slice(i, close);
        }
        i = close;
        chunk = i;
        continue;
      }
      i++;
    }
    out += text.slice(chunk, to);
  };
  walk(0, text.length);
  return { css: out, marks, replaced: counts.replaced, direct: counts.direct, dead };
}

// ---- DOM ----

// Writes the marks in one document: every element a mark's query finds carries its attribute, and no other element does.
// Answers how many attributes changed. `only` limits the run to focus marks. Never throws.
export type HasMarkState = { marked: Map<string, Set<Element>> };
export function newHasMarkState(): HasMarkState { return { marked: new Map() }; }
export function applyHasMarks(doc: Document, marks: HasMark[], state: HasMarkState, only?: "focus"): number {
  let changed = 0;
  const gateCache = new Map<string, boolean>(); // 3.4.28 (AW7/AX1)
  for (const mark of marks) {
    if (only === "focus" && !mark.focus) continue;
    let found: Element[] = [];
    // 3.4.28 (AW7/AX1): a mark whose required parts are not in the document finds nothing; its relational query is skipped.
    if (hasMarkGatesOpen(doc, mark, gateCache)) { try { found = Array.from(doc.querySelectorAll(mark.query)); } catch { found = []; } }
    const now = new Set(found);
    let was = state.marked.get(mark.attr);
    if (!was) { was = new Set(); state.marked.set(mark.attr, was); }
    for (const element of was) {
      if (now.has(element)) continue;
      try { if (element.isConnected && element.ownerDocument === doc) { element.removeAttribute(mark.attr); changed++; } } catch { /* Gone. */ }
      if (!element.isConnected || element.ownerDocument === doc) was.delete(element);
    }
    for (const element of found) {
      if (was.has(element) && element.hasAttribute(mark.attr)) continue;
      try { element.setAttribute(mark.attr, ""); was.add(element); changed++; } catch { /* Not markable. */ }
    }
  }
  return changed;
}
// Takes every mark off (Core's look switched off).
export function clearHasMarks(doc: Document, state: HasMarkState): void {
  for (const [attr, set] of state.marked) {
    for (const element of set) { try { if (element.ownerDocument === doc) { element.removeAttribute(attr); set.delete(element); } } catch { /* Gone. */ } }
  }
}
// The :has() selectors a live sheet still holds (the UI Tour's check): the rules' selectors, at most `limit`.
export function liveHasSelectors(css: string, limit = 12): string[] {
  const out: string[] = [];
  const text = String(css ?? "");
  let i = 0;
  while ((i = text.indexOf(":has(", i)) >= 0 && out.length < limit) {
    const from = Math.max(text.lastIndexOf("}", i), text.lastIndexOf("{", i)) + 1;
    out.push(text.slice(from, Math.min(text.indexOf("{", i) < 0 ? text.length : text.indexOf("{", i), from + 240)).trim());
    i += 5;
  }
  return out;
}

// ---- 3.4.25 (AF7, tour 3.4.24: Core's own scripting during a Library scroll 45-77 ms/s, up from 17-22, all of the rise
// the marks: has-marks-focus 58-81 runs a second, has-marks ~30 ms a run on every DOM change outside the grid) ----
// A DOM change no longer re-queries every mark over the whole document. Each element is marked once, when it arrives:
// the run looks only at the new subtrees (their elements that match a mark's subject) and at the chain of ancestors
// above every change (whose :has() result an added or removed child can flip), each element at most once per run. A
// mark's subject is read first with the plain selector before its :has() (cheap: no relational matching), and only
// the elements it finds are tested with the full query. Passes (route change, a resize) still write every mark.

// The mark's query without its trailing :has(arg) (a bare combinator gets "*"); undefined when the query does not end
// that way (such a mark is tested on its full query). Pure.
const prefixes = new WeakMap<HasMark, string | null>();
export function hasMarkPrefix(mark: HasMark): string | undefined {
  const cached = prefixes.get(mark);
  if (cached !== undefined) return cached ?? undefined;
  const tail = `:has(${mark.arg})`;
  let out: string | null = null;
  if (mark.query.endsWith(tail)) {
    const head = mark.query.slice(0, mark.query.length - tail.length);
    const trimmed = head.trimEnd();
    out = !trimmed ? "*" : /[\s>+~]$/.test(head) ? `${trimmed} *` : trimmed;
  }
  prefixes.set(mark, out);
  return out ?? undefined;
}

// Writes the non-focus marks on the elements inside `subtrees` (each root and everything under it) and on the ancestors
// of `chains` and of every subtree root, each element tested once. Answers how many attributes changed. Never throws.
// 3.5.7: the roots none of the others contains (duplicates dropped), in their order.
export function outermostRoots<T extends { contains?(other: any): boolean }>(roots: T[]): T[] {
  const unique = [...new Set(roots)];
  if (unique.length < 2) return unique;
  return unique.filter(root => !unique.some(other => other !== root && (() => { try { return other.contains?.(root) === true; } catch { return false; } })()));
}
export function applyHasMarksIn(doc: Document, marks: HasMark[], state: HasMarkState, subtrees: Element[], chains: Element[] = []): number {
  let changed = 0;
  // 3.5.7 (coordinator item 2, tour356/a game-steam-activity-3: has-marks-new 18.3 ms/s): a change's new subtrees often
  // nest (Steam adds a card, then its parts), and every mark queried each root in full, the nested ones again. Only the
  // outermost roots are queried (outermostRoots); a nested root's elements are inside its ancestor's query.
  const roots = outermostRoots(subtrees.filter(node => { try { return node?.nodeType === 1 && node.isConnected && node.ownerDocument === doc; } catch { return false; } }));
  const ancestors = new Set<Element>();
  for (const start of [...roots, ...chains]) {
    let node: Element | null = null;
    try { node = start?.isConnected ? (roots.includes(start) ? start.parentElement : start) : null; } catch { node = null; }
    for (let i = 0; node && i < 64 && !ancestors.has(node); i++, node = node.parentElement) ancestors.add(node);
  }
  for (const mark of marks) {
    if (mark.focus) continue;
    const prefix = hasMarkPrefix(mark);
    const seen = new Set<Element>();
    const test = (element: Element) => {
      if (seen.has(element)) return;
      seen.add(element);
      let want = false;
      try { want = element.matches(mark.query); } catch { return; }
      let was = state.marked.get(mark.attr);
      if (!was) { was = new Set(); state.marked.set(mark.attr, was); }
      const has = element.hasAttribute(mark.attr);
      if (want && !has) { try { element.setAttribute(mark.attr, ""); changed++; } catch { /* Not markable. */ } }
      if (!want && has) { try { element.removeAttribute(mark.attr); changed++; } catch { /* Gone. */ } }
      if (want) was.add(element); else was.delete(element);
    };
    const subject = (element: Element) => { try { return prefix ? element.matches(prefix) : true; } catch { return false; } };
    for (const root of roots) {
      if (subject(root)) test(root);
      let inside: Element[] = [];
      try { inside = Array.from(root.querySelectorAll(prefix ?? mark.query)); } catch { inside = []; }
      for (const element of inside) test(element);
    }
    for (const element of ancestors) if (subject(element)) test(element);
  }
  return changed;
}

// ---- 3.4.28 (AW7/AX1, tour 3.4.27: on every Library tab switch and settle pass a full has-marks run took 24-30 ms inside
// one 78-95 ms ui-pass) ----
// Of the sheet's 67 marks most name a part of a page that is not on screen (the in-game menu's AppColumn, Quick Access,
// a game page's sections, Media's and Downloads' html[data-core-page], Settings' page list, The Collector's ROM page),
// and Chrome still ran each relational query over the whole Library grid (hundreds of covers, every .Focusable walked up
// to <html>). A mark's gates are the simple selectors its query cannot match without: every class, id and attribute of
// every compound outside :not() (and inside a one-argument :is()/:where()/:has(), whose argument must match too). When
// one gate matches nothing in the document, the query matches nothing either: it is not run, and the mark comes off
// whatever still carries it (applyHasMarks). A gate is one plain querySelector, cached for the run.
const gateLists = new WeakMap<HasMark, string[]>();
function compoundsOf(text: string): string[] {
  const out: string[] = [];
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(" || c === "[" || c === '"' || c === "'") { const end = skip(text, i); current += text.slice(i, end); i = end - 1; continue; }
    if (c === "\\") { current += text.slice(i, i + 2); i++; continue; }
    if (/\s/.test(c) || c === ">" || c === "+" || c === "~") { if (current.trim()) out.push(current.trim()); current = ""; continue; }
    current += c;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}
function gatesInComplex(text: string, out: Set<string>, depth: number): void {
  if (depth > 6) return;
  const items = splitList(text).map(item => item.trim()).filter(Boolean);
  if (items.length > 1) {
    // A list (`:is(a, b)`): one gate per item is necessary for that item, so the list's gate is those gates as one
    // selector list (it matches when any item could). An item with no gate leaves the list ungated.
    const picks: string[] = [];
    for (const item of items) { const own = new Set<string>(); gatesInComplex(item, own, depth + 1); const first = [...own].find(sel => !sel.includes(",")); if (!first) return; picks.push(first); }
    out.add(picks.join(","));
    return;
  }
  for (const compound of compoundsOf(text)) gatesInCompound(compound, out, depth);
}
function gatesInCompound(text: string, out: Set<string>, depth: number): void {
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") return; // An escaped name: the rest of this compound is not trusted as a gate.
    if (c === "." || c === "#") { const end = identEnd(text, i + 1); if (end > i + 1) out.add(text.slice(i, end)); i = end - 1; continue; }
    if (c === "[") { const end = skip(text, i); out.add(text.slice(i, end)); i = end - 1; continue; }
    if (c === '"' || c === "'") { i = skip(text, i) - 1; continue; }
    if (c === ":") {
      if (text[i + 1] === ":") { const end = identEnd(text, i + 2); i = (text[end] === "(" ? skip(text, end) : end) - 1; continue; }
      const end = identEnd(text, i + 1);
      const name = text.slice(i + 1, end).toLowerCase();
      if (text[end] === "(") {
        const close = skip(text, end);
        const inner = text.slice(end + 1, close - 1).trim();
        if (name === "is" || name === "where" || name === "matches" || name === "-webkit-any") gatesInComplex(inner, out, depth + 1);
        else if (name === "has") gatesInComplex(inner.replace(/^[>+~]\s*/, ""), out, depth + 1);
        i = close - 1;
        continue;
      }
      i = end - 1;
      continue;
    }
    if (c === "*") continue;
    if (/[A-Za-z_-]/.test(c) || c.charCodeAt(0) > 127) { i = identEnd(text, i) - 1; continue; }
  }
}
// The gates of one mark (cached per mark). Pure.
export function hasMarkGates(mark: HasMark): string[] {
  const cached = gateLists.get(mark);
  if (cached) return cached;
  const found = new Set<string>();
  try { gatesInComplex(String(mark?.query ?? ""), found, 0); } catch { found.clear(); }
  const out = [...found].filter(sel => sel !== "[data-core-ui]" && !sel.includes("\\"));
  try { gateLists.set(mark, out); } catch { /* Not cached. */ }
  return out;
}
// Whether every gate of `mark` matches something in `doc` (`cache` shared by one run). A gate that cannot be read is open.
export function hasMarkGatesOpen(doc: Document, mark: HasMark, cache: Map<string, boolean> = new Map()): boolean {
  for (const gate of hasMarkGates(mark)) {
    let open = cache.get(gate);
    if (open === undefined) { try { open = !!doc.querySelector(gate); } catch { open = true; } cache.set(gate, open); }
    if (!open) return false;
  }
  return true;
}
