# Eternal's plugin kit (Core 3.5.1, Mark V, first part)

One typed set of Option B pieces inside Core's Big Picture plugin, so a companion plugin's rows, focus plates, toggles
and toasts look exactly like Core's. Core draws its own Settings > Core > Backup page with it (`BACKUP.md`). Each
companion (The Collector, Awesome Mix, Forge, Assemble, Armory) adopts it in its own repository; that is out of scope
for 3.5.1. Brief: `BRIEF-3.5.1.md`, Stream B, item 3.

Source: `Source/GamingModeDeckyPlugin/src/eternalKit.tsx` (the pieces, used directly by Core) and
`src/eternalKitBridge.ts` (the frozen copy for other plugins). Tests: `tests/eternalKit.test.mjs`.

## The contract: `window.__eternalKit`, version 1

Core's plugin publishes the kit on Big Picture's window when it loads (an optional hook: a failure leaves the plugin
running without it) and removes it when it unloads, only if the object there is still Core's. The global is
non-writable and not enumerable; the object and everything in it is deep-frozen. **Version 1 is frozen**: a member is
never removed or given another meaning. New members may be added (check them with `has`); an incompatible change would
be a new global, never a changed `__eternalKit`.

| Member | Type | What |
| --- | --- | --- |
| `version` | `1` | The contract's version. |
| `name` | `"Eternal Kit"` | |
| `colors` | object | `crimson` `#E0314A` (focus and action), `focusPlate` `#4B545D`, `text` `#FFFFFF`, `secondary` `#D6DCE4`, `hint` `#9AA4AE`, `background` `#000000`. |
| `css` | string | The kit's stylesheet. Put it in one `<style>` (or draw a `Page`, which carries it). No `:has()`, no `[class*=]`. |
| `focusCss(kind)` | `(kind: "row" \| "under" \| "tile") => string` | Core's focus rule as CSS declarations, for a companion's own element (`row`: the plate and the 3 px crimson bar in its own gutter; `under`: the short crimson line inside the box; `tile`). Anything else answers `""`. |
| `components` | object | React function components, below. |
| `toast(options, sender?)` | `(options, sender?: string) => boolean` | A toast through Core's toaster: `{ title?, body, kind?: "core" \| "info" \| "attention", durationMs? }`. The title reads *Core · <sender> · <title>*, so it carries Core's mark; plain text only (control characters removed, the body at most 200 characters); the duration is held between 2 and 12 seconds. At most four toasts in ten seconds (a fifth answers `false`). `true` when it was handed to Core's toaster. |
| `has(feature)` | `(feature: string) => boolean` | `row`, `toggle`, `plate`, `section`, `hint`, `page`, `toast` in version 1. |

### Components

Draw them with Big Picture's shared React (`window.SP_REACT`, the one Decky gives every plugin):
`SP_REACT.createElement(kit.components.Row, { label: "Shuffle", value: "On", onActivate })`.

| Component | Props | Draws |
| --- | --- | --- |
| `Page` | `children` | A focusable column with the kit's stylesheet. |
| `Row` | `label`, `description?`, `value?`, `disabled?`, `onActivate?`, `testId?` | A wide Option B row straight on the starfield: transparent at rest, the `#4B545D` plate with the crimson bar on focus; label (and a line under it), a value on the right. Pressing it calls `onActivate`. |
| `Toggle` | `label`, `description?`, `checked`, `disabled?`, `onChange?(checked)`, `testId?` | A row with Core's switch (crimson when on, the plate grey when off, never Steam's blue); `role="switch"`. |
| `Plate` | `children`, `onActivate?`, `testId?` | A focusable plate around the companion's own content, with the same focus. |
| `Section` | `title` | A small uppercase group heading. |
| `Hint` | `children`, `tone?: "attention"` | A line of secondary text; `attention` is a status line in crimson. |

Every text prop takes a string or a number; anything else draws nothing (never `[object Object]`), control characters
are removed and long text is cut.

## Safety

- **No wrapper throws.** Each component is wrapped: a failure while drawing draws nothing. A companion's own handler
  (`onActivate`, `onChange`) that throws or returns a rejected promise stays with it. `toast`, `focusCss` and `has`
  answer `false`/`""` instead of throwing.
- **Nothing reaches a path or a credential.** The kit draws and toasts, nothing else: no backend call, no request to
  Core's agent, no file, no storage, no network, no setting. Its sources import neither Core's backend nor Decky's API
  (tests check both files and walk the published object).
- **Bounded.** Toasts are rate-limited and plain text; a companion cannot change the kit or replace the global.

## Design rules it carries

The Core guide's design brief: Option B surfaces (rows on the starfield, no large gunmetal boxes), crimson `#E0314A` for
focus and action, the `#4B545D` focus plate with a 3 px crimson bar in its own gutter for wide rows and the short line
underneath for compact items, no Steam blue, no `:has()` and no `[class*=]` in the stylesheet, reduced motion honoured.

## Toasts and Stream A

`toast` goes through Core's toaster (`src/decky.ts`, Core's mark on titles that start with Core's name, its placement and
filter). When Stream A's toast pill lands, companions' toasts follow it with no change on their side; the `kind` field is
already part of the contract for its accents.

## Adopting it in a companion (later, in each repository)

```js
const kit = window.__eternalKit;
if (kit?.version === 1 && kit.has("row")) {
  // draw with kit.components.Row / Toggle / Plate / Section / Hint inside kit.components.Page
} else {
  // the companion's own look, as today
}
kit?.toast?.({ title: "Now playing", body: "Song · Artist" }, "Awesome Mix");
```

A companion must keep working without Core (no kit: its own look), and must never assume members beyond version 1
without `has`.

## Version 2: `window.__eternalKit2` (Core 3.5.5, Mark V milestone 2)

Plugins talking to each other and plugins that load when opened. Source: `src/eternalKitBus.ts` (the bus and the hook,
self-contained, no imports), `src/eternalKitBridge.ts` (`buildKit2`, `installEternalKit2`). Tests:
`tests/core3505-foundations.test.mjs`.

**Version 1 is unchanged.** `window.__eternalKit` keeps exactly its members and meanings (`has("bus")` is false there).
Version 2 is a second global beside it, published and removed with Core's plugin in the same way (non-writable, not
enumerable, deep-frozen, removed on unload only if it is still Core's). It carries every version 1 member with the same
meaning, `version: 2`, and:

| Member | Type | What |
| --- | --- | --- |
| `bus.join(namespace)` | `(namespace: string) => Handle \| null` | A handle for one plugin. `namespace`: 2-40 characters, lower-case letters, digits and `-` (`awesome-mix`, `eternal-collector`, `forge`). `null` for anything else, or after Core unloaded. |
| `handle.publish(topic, payload?)` | `=> boolean` | Sends `payload` on `<namespace>/<topic>` (`topic`: 1-48 of `a-z 0-9 . -`). A plugin can publish only under its own handle's namespace: every message carries `from`, the publisher's namespace, set by the bus. `true` when accepted. |
| `handle.subscribe(topic, fn)` | `=> () => void` | `topic` is `"<namespace>/<topic>"` (exact) or `"<namespace>/*"` (everything that namespace publishes). `fn({ topic, from, payload, at })` runs on a later tick, never inside `publish`. Answers its unsubscribe. At most 64 per handle. |
| `handle.leave()` | `=> void` | Drops every subscription of that handle; its `publish` answers `false` from then on. Call it when the companion unloads. |
| `whenOpened(page, fn)` | `(page: string, fn: () => void) => () => void` | `fn` runs once, on a later tick, the first time Big Picture's page is `page` or below it (`"/library/app/"`, a companion's own route such as `"/eternal-collector"`), at once if it already is. Answers a cancel. Core reads the main window's route on a light poll (500 ms) that runs only while something waits. At most 64 waiting. |
| `has(feature)` | `=> boolean` | Version 1's features plus `bus` and `lazy`. |

### Bus rules

- **Plain JSON only.** The payload is copied through JSON and checked: plain objects, arrays, strings (at most 2,000
  characters), finite numbers, booleans and `null`. A function, symbol, class instance (a `Date`, a DOM node), `NaN`, a
  cycle, more than 8 levels or 200 keys, or more than 8 KB once serialised: `publish` answers `false`.
- **No paths, no credentials.** A key named like a credential (token, secret, password, credential, api key, cookie,
  session, auth, private key: the backup's own rule) or a string that is a file path (`C:\...`, `\\server\...`,
  `file:`, `~/`, anything under `Users`, `home`, `AppData`, `homebrew`) or a bearer token: `false`.
- **Rate-limited.** At most 20 messages a second per namespace; the 21st answers `false`.
- **Never throws.** Every member answers `false`, `null` or a no-op on bad input. A subscriber that throws stays with
  itself; the others still get the message. Messages are deep-frozen.
- **Unload.** When Core's plugin unloads every subscription and every pending `whenOpened` goes, and the bus answers
  nothing more; a companion's own unload should call `leave()` and its cancels.
- Nothing in it reaches the agent, a backend call, storage, the network or a file.

### Migrating a companion from version 1 to version 2

The companions adopt version 1 in their own repositories first; version 2 is additive, so nothing changes for them until
they want the bus:

```js
const kit2 = window.__eternalKit2;
const kit = kit2 ?? window.__eternalKit;          // draw with kit.components as before: same members, same meaning
if (kit2?.has("bus")) {
  const bus = kit2.bus.join("awesome-mix");
  bus?.publish("now-playing", { title: "Song", artist: "Artist", seconds: 42 });
  const off = bus?.subscribe("eternal-collector/launched", ({ payload }) => { /* plain JSON */ });
  // on unload: off?.(); bus?.leave();
}
const cancel = kit2?.whenOpened?.("/eternal-collector", () => loadHeavyThings()) ?? (loadHeavyThings(), () => {});
```

Check `kit.version >= 2` or `has("bus")`, never assume version 2 without Core: a companion must keep working with version
1 alone and with no kit at all. Topic names are each publisher's contract; write them down in that plugin's own docs.
