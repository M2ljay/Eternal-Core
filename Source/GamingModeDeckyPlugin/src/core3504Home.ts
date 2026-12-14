// Eternal Core 3.5.4, the Home pane (docs/eternal/CORE-UI.md "3.5.4 Home pane"): the house in Quick Access. Pure half (no
// imports; tests/core3504-home.test.mjs loads it alone): the agent's answer read safely, the groups and rows, what a press
// asks for, the favourites, the words in Core's 12 languages, the 30-second refresh that runs only while the pane is on
// screen, and the UI tour's homePane3504 check. The drawing is CoreHome3504.tsx; the agent holds the Home Assistant token
// and decides every press (MarkIIIHost.HomePane.cs, Shared/HomePane.cs). Ideas from HA Deck (BSD-3-Clause, (c) 2026
// Marker284): the domains, brightness and colour temperature, the refresh only while open. No HA Deck code is used.

// Core's own Quick Access tab for Home, right after Jarvis's ("HME").
export const HOME_TAB_ID = 0x484D45;
export const HOME_REFRESH_MS = 30000;
export const HOME_MAX_FAVORITES = 48;
// The pane's rows are 48 px (the kit's full-page rows are 56): title line 40 + 12 rows fit the 637 px Quick Access column.
export const HOME_ROW_PX = 48;
export const QAM_HEIGHT_PX = 637;
export const HOME_TITLE_PX = 40;
export const homeRowsBeforeScroll = (height = QAM_HEIGHT_PX) => Math.floor((height - HOME_TITLE_PX) / HOME_ROW_PX);

export type HomeStatus = "ok" | "not-set-up" | "unreachable" | "token-refused" | "loading";
export type HomeKind = "light" | "toggle" | "automation" | "script" | "scene" | "sensor" | "security";
export const HOME_KINDS: readonly HomeKind[] = ["light", "toggle", "automation", "script", "scene", "sensor", "security"];
export type HomeEntity = {
  id: string; domain: string; kind: HomeKind; name: string; state: string; available: boolean; on: boolean | null;
  controllable: boolean; security: boolean; area: string | null; unit: string | null;
  supportsBrightness: boolean; supportsColorTemp: boolean; brightness: number | null; kelvin: number | null; minKelvin: number; maxKelvin: number;
};
export type HomeView = { status: HomeStatus; address: string; picker: boolean; favorites: string[]; chosen: boolean; entities: HomeEntity[];
  domains: string[]; missing: number; areas: boolean };
export type HomeAction = "toggle" | "on" | "off" | "brightness" | "colorTemp" | "trigger" | "run" | "activate";

const ENTITY_ID = /^[a-z0-9_]{1,64}\.[a-z0-9_]{1,190}$/;
const STATUSES: readonly HomeStatus[] = ["ok", "not-set-up", "unreachable", "token-refused"];
const text = (value: unknown, max: number): string => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
const int = (value: unknown, low: number, high: number): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= low && value <= high ? Math.round(value) : null;

export function parseHomeEntity(raw: any): HomeEntity | null {
  if (!raw || typeof raw !== "object") return null;
  const id = text(raw.id, 255);
  if (!ENTITY_ID.test(id)) return null;
  const kind = (HOME_KINDS as readonly string[]).includes(raw.kind) ? raw.kind as HomeKind : "sensor";
  const security = raw.security === true || kind === "security";
  const minKelvin = int(raw.minKelvin, 1000, 12000) ?? 2000, maxKelvin = int(raw.maxKelvin, 1000, 12000) ?? 6500;
  return {
    id, domain: id.split(".")[0], kind: security ? "security" : kind, name: text(raw.name, 80) || id, state: text(raw.state, 64) || "unknown",
    available: raw.available !== false, on: raw.on === true ? true : raw.on === false ? false : null,
    // Never controllable when security, whatever an answer says: the agent refuses it too.
    controllable: raw.controllable === true && !security, security,
    area: text(raw.area, 60) || null, unit: text(raw.unit, 16) || null,
    supportsBrightness: raw.supportsBrightness === true, supportsColorTemp: raw.supportsColorTemp === true,
    brightness: int(raw.brightness, 1, 100), kelvin: int(raw.kelvin, 1000, 12000),
    minKelvin: Math.min(minKelvin, maxKelvin), maxKelvin: Math.max(minKelvin, maxKelvin),
  };
}

// The agent's answer (GET /home/state). null when there is no answer at all (the agent is down): the pane says so in
// Core's words like an unreachable Home Assistant.
export function parseHomeState(answer: any): HomeView | null {
  if (!answer || typeof answer !== "object" || !(STATUSES as readonly string[]).includes(answer.status)) return null;
  const entities = (Array.isArray(answer.entities) ? answer.entities : []).slice(0, 600).map(parseHomeEntity).filter(Boolean) as HomeEntity[];
  const favorites = (Array.isArray(answer.favorites) ? answer.favorites : []).filter((id: unknown) => typeof id === "string" && ENTITY_ID.test(id)).slice(0, HOME_MAX_FAVORITES);
  return {
    status: answer.status, address: text(answer.haUrl, 200), picker: answer.view === "picker", favorites, chosen: favorites.length > 0, entities,
    domains: [...new Set(entities.map(entity => entity.domain))].sort(), missing: int(answer.missing, 0, HOME_MAX_FAVORITES) ?? 0, areas: answer.areas === true,
  };
}

// The pane's groups, in Core's order (lights first, security last), each in the user's order.
export function homeGroups(entities: HomeEntity[]): Array<{ kind: HomeKind; items: HomeEntity[] }> {
  return HOME_KINDS.map(kind => ({ kind, items: entities.filter(entity => entity.kind === kind) })).filter(group => group.items.length > 0);
}

// The picker's groups: by room when Home Assistant gave rooms (entities without one last, under "Elsewhere"), else by kind.
export function pickerGroups(entities: HomeEntity[], rooms: boolean, words: HomeCopy): Array<{ title: string; items: HomeEntity[] }> {
  if (!rooms) return homeGroups(entities).map(group => ({ title: words[group.kind], items: group.items }));
  const out: Array<{ title: string; items: HomeEntity[] }> = [];
  const rest: HomeEntity[] = [];
  for (const entity of entities) {
    if (!entity.area) { rest.push(entity); continue; }
    let group = out.find(item => item.title === entity.area);
    if (!group) { group = { title: entity.area, items: [] }; out.push(group); }
    group.items.push(entity);
  }
  if (rest.length) out.push({ title: words.elsewhere, items: rest });
  return out;
}

// What pressing a row asks for: a light or a switch toggles, an automation is enabled or disabled (its Run is a button of
// its own), a script runs, a scene is activated; sensors and security entities do nothing.
export function rowPress(entity: HomeEntity): HomeAction | null {
  if (!entity.controllable || entity.security || !entity.available) return null;
  switch (entity.kind) {
    case "light": case "toggle": case "automation": return "toggle";
    case "script": return "run";
    case "scene": return "activate";
    default: return null;
  }
}

export function toggleFavorite(list: string[], id: string, max = HOME_MAX_FAVORITES): string[] {
  if (!ENTITY_ID.test(id)) return list.slice();
  if (list.includes(id)) return list.filter(item => item !== id);
  return list.length >= max ? list.slice() : [...list, id];
}

// The value on the right of a row, in Core's words (never Home Assistant's raw state names where Core has a word).
export function entityValue(entity: HomeEntity, words: HomeCopy): string {
  if (!entity.available) return words.unavailable;
  const state = entity.state;
  if (entity.kind === "security") {
    if (entity.domain === "alarm_control_panel") return state.startsWith("armed") ? words.armed : state === "disarmed" ? words.disarmed : state === "triggered" ? words.triggered : stateWord(state, words);
    return stateWord(state, words);
  }
  if (entity.kind === "scene") return words.activate;
  if (entity.kind === "script") return state === "on" ? words.running : words.run;
  if (entity.kind === "sensor") {
    if (entity.domain === "binary_sensor") return state === "on" ? words.on : state === "off" ? words.off : state;
    const number = Number(state);
    const value = state !== "" && Number.isFinite(number) ? String(Math.round(number * 10) / 10) : state;
    return entity.unit ? `${value} ${entity.unit}`.replace(" %", "%").replace(" °", "°") : value;
  }
  if (entity.kind === "light" && entity.on && entity.brightness !== null) return `${entity.brightness}%`;
  return entity.on === true ? words.on : entity.on === false ? words.off : stateWord(state, words);
}
function stateWord(state: string, words: HomeCopy): string {
  const known: Record<string, keyof HomeCopy> = { locked: "locked", unlocked: "unlocked", open: "open", closed: "closed", opening: "opening", closing: "closing",
    jammed: "jammed", locking: "locked", unlocking: "unlocked", on: "on", off: "off" };
  return known[state] ? words[known[state]] : state;
}

// The status block's words and whether it offers the settings page.
export function homeStatusLines(view: HomeView | null, words: HomeCopy): { title: string; hint: string; settings: boolean } | null {
  if (!view) return { title: words.unreachable, hint: words.agentDown, settings: false };
  if (view.status === "not-set-up") return { title: words.notSetUp, hint: words.notSetUpHint, settings: true };
  if (view.status === "token-refused") return { title: words.tokenRefused, hint: words.tokenRefusedHint, settings: true };
  if (view.status === "unreachable") return { title: words.unreachable, hint: words.unreachableHint.replace("{address}", view.address || "Home Assistant"), settings: true };
  return null;
}

// A press's outcome as one line (empty when it worked): a security refusal says the phone, everything else one sentence.
export function serviceNote(answer: any, words: HomeCopy): string {
  if (answer && answer.ok === true) return "";
  const error = answer?.error;
  if (error === "security") return words.phoneOnly;
  if (error === "unavailable") return words.unavailable;
  if (error === "token-refused") return words.tokenRefused;
  if (error === "unreachable" || !answer) return words.unreachable;
  return words.failed;
}

export function missingLine(view: HomeView, words: HomeCopy): string {
  return view.missing > 0 ? words.missing.replace("{n}", String(view.missing)) : "";
}

// ---- The refresh: every 30 s while the pane is mounted AND its window is visible; nothing once it closes ----
export type RefreshDeps = { load: () => void; visible: () => boolean; schedule: (callback: () => void, ms: number) => unknown;
  cancel: (timer: unknown) => void; onVisibility: (listener: () => void) => () => void };
export function createHomeRefresh(deps: RefreshDeps, everyMs = HOME_REFRESH_MS) {
  let timer: unknown = undefined, stopped = false;
  const clear = () => { if (timer !== undefined) { deps.cancel(timer); timer = undefined; } };
  const arm = () => { clear(); if (!stopped && safeVisible()) timer = deps.schedule(tick, everyMs); };
  const safeVisible = () => { try { return deps.visible(); } catch { return false; } };
  const tick = () => { timer = undefined; if (stopped || !safeVisible()) return; try { deps.load(); } catch { /* The next tick tries again. */ } arm(); };
  const unsubscribe = deps.onVisibility(() => {
    if (stopped) return;
    if (safeVisible()) { try { deps.load(); } catch { /* Next tick. */ } arm(); } else clear();
  });
  if (safeVisible()) { try { deps.load(); } catch { /* Next tick. */ } }
  arm();
  return { stop: () => { stopped = true; clear(); try { unsubscribe(); } catch { /* Gone. */ } }, running: () => timer !== undefined };
}

// ---- UI tour (the Quick Access pass; coreUiChecks.ts pageChecks) ----
//   homePane3504  Quick Access > Home: records the state (ok / not set up / unreachable / token refused), how many
//                 entities it drew and their domains. Fails only when the drawn rows disagree with the count the pane
//                 says it has, or a security entity carries a control.
export type HomeCheck = { id: string; ok: boolean; why?: string; where?: string };
export function checksHome3504(doc: any): HomeCheck[] {
  try {
    const panes = Array.from(doc?.querySelectorAll?.("[data-core-home-pane]") ?? []) as any[];
    const pane = panes.find(node => { try { const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; } });
    if (!pane) return [];
    const state = String(pane.getAttribute("data-core-home-state") ?? "?");
    const count = Number(pane.getAttribute("data-core-home-count")) || 0;
    const domains = String(pane.getAttribute("data-core-home-domains") ?? "");
    const rows = Array.from(pane.querySelectorAll("[data-core-home-entity]")) as any[];
    const armedSecurity = rows.filter(row => row.getAttribute("data-core-home-kind") === "security" && row.getAttribute("data-core-home-control") === "true").length;
    const where = `state ${state}, ${count} entit${count === 1 ? "y" : "ies"}${domains ? ` (${domains.split(" ").join(", ")})` : ""}`;
    if (armedSecurity) return [{ id: "homePane3504", ok: false, why: `${armedSecurity} security entit${armedSecurity === 1 ? "y has" : "ies have"} a control`, where }];
    if (state === "ok" && rows.length !== count) return [{ id: "homePane3504", ok: false, why: `${rows.length} row(s) drawn for ${count} entit${count === 1 ? "y" : "ies"}`, where }];
    return [{ id: "homePane3504", ok: true, where }];
  } catch { return []; }
}

// ---- Words (Core's 12 languages) ----
export type HomeCopy = {
  title: string; notSetUp: string; notSetUpHint: string; openSettings: string; unreachable: string; unreachableHint: string; agentDown: string;
  tokenRefused: string; tokenRefusedHint: string; loading: string; choose: string; chooseHint: string; done: string; missing: string; empty: string;
  light: string; toggle: string; automation: string; script: string; scene: string; sensor: string; security: string; securityHint: string;
  phoneOnly: string; on: string; off: string; unavailable: string; brightness: string; warmth: string; run: string; runNow: string; activate: string;
  running: string; failed: string; elsewhere: string; chosen: string; full: string; locked: string; unlocked: string; open: string; closed: string;
  opening: string; closing: string; jammed: string; armed: string; disarmed: string; triggered: string; settingsTitle: string; settingsHint: string;
  address: string; token: string; save: string;
};
const en: Omit<HomeCopy, "address" | "token" | "save"> = {
  title: "Home", notSetUp: "Home Assistant isn't set up", notSetUpHint: "Add its address and token in Settings > Core > Home Assistant.",
  openSettings: "Set up Home Assistant", unreachable: "Home Assistant isn't answering", unreachableHint: "Core couldn't reach {address}. Check that the server is on.",
  agentDown: "Core's helper isn't answering. Try again in a moment.", tokenRefused: "Home Assistant refused Core's token",
  tokenRefusedHint: "Create a new long-lived token in Home Assistant and save it in Settings > Core > Home Assistant.", loading: "Looking at the house…",
  choose: "Choose what Home shows", chooseHint: "Pick the lights, switches and sensors to show here.", done: "Done",
  missing: "{n} chosen item(s) are no longer in Home Assistant.", empty: "Nothing chosen yet.",
  light: "Lights", toggle: "Switches", automation: "Automations", script: "Scripts", scene: "Scenes", sensor: "Sensors", security: "Security",
  securityHint: "Locks, alarms and garage doors need your phone.", phoneOnly: "That one needs your phone.", on: "On", off: "Off", unavailable: "Unavailable",
  brightness: "Brightness", warmth: "Colour temperature", run: "Run", runNow: "Run now", activate: "Activate", running: "Running",
  failed: "That didn't work. Try again.", elsewhere: "Elsewhere", chosen: "{n} of {max} chosen", full: "That's the most Home can show.",
  locked: "Locked", unlocked: "Unlocked", open: "Open", closed: "Closed", opening: "Opening", closing: "Closing", jammed: "Jammed",
  armed: "Armed", disarmed: "Disarmed", triggered: "Triggered", settingsTitle: "Home in Quick Access",
  settingsHint: "Quick Access > Home shows the house through Home Assistant, with the address and token below.",
};
const copy: Record<string, Partial<HomeCopy>> = {
  it: { title: "Casa", notSetUp: "Home Assistant non è configurato", notSetUpHint: "Aggiungi indirizzo e token in Impostazioni > Core > Home Assistant.",
    openSettings: "Configura Home Assistant", unreachable: "Home Assistant non risponde", unreachableHint: "Core non raggiunge {address}. Controlla che il server sia acceso.",
    agentDown: "L'assistente di Core non risponde. Riprova tra poco.", tokenRefused: "Home Assistant ha rifiutato il token di Core",
    tokenRefusedHint: "Crea un nuovo token di lunga durata in Home Assistant e salvalo in Impostazioni > Core > Home Assistant.", loading: "Guardo la casa…",
    choose: "Scegli cosa mostra Casa", chooseHint: "Scegli luci, interruttori e sensori da mostrare qui.", done: "Fatto",
    missing: "{n} elementi scelti non sono più in Home Assistant.", empty: "Ancora niente di scelto.",
    light: "Luci", toggle: "Interruttori", automation: "Automazioni", script: "Script", scene: "Scene", sensor: "Sensori", security: "Sicurezza",
    securityHint: "Serrature, allarmi e garage richiedono il telefono.", phoneOnly: "Per questo serve il telefono.", on: "Acceso", off: "Spento", unavailable: "Non disponibile",
    brightness: "Luminosità", warmth: "Temperatura colore", run: "Avvia", runNow: "Avvia ora", activate: "Attiva", running: "In esecuzione",
    failed: "Non ha funzionato. Riprova.", elsewhere: "Altrove", chosen: "{n} di {max} scelti", full: "Casa non può mostrarne di più.",
    locked: "Chiusa", unlocked: "Aperta", open: "Aperto", closed: "Chiuso", opening: "In apertura", closing: "In chiusura", jammed: "Bloccata",
    armed: "Inserito", disarmed: "Disinserito", triggered: "Scattato", settingsTitle: "Casa in Accesso rapido",
    settingsHint: "Accesso rapido > Casa mostra la casa tramite Home Assistant, con l'indirizzo e il token qui sotto." },
  es: { title: "Casa", notSetUp: "Home Assistant no está configurado", notSetUpHint: "Añade su dirección y token en Ajustes > Core > Home Assistant.",
    openSettings: "Configurar Home Assistant", unreachable: "Home Assistant no responde", unreachableHint: "Core no pudo llegar a {address}. Comprueba que el servidor esté encendido.",
    agentDown: "El asistente de Core no responde. Inténtalo en un momento.", tokenRefused: "Home Assistant rechazó el token de Core",
    tokenRefusedHint: "Crea un token de larga duración en Home Assistant y guárdalo en Ajustes > Core > Home Assistant.", loading: "Mirando la casa…",
    choose: "Elegir qué muestra Casa", chooseHint: "Elige las luces, interruptores y sensores que se muestran aquí.", done: "Listo",
    missing: "{n} elementos elegidos ya no están en Home Assistant.", empty: "Aún no hay nada elegido.",
    light: "Luces", toggle: "Interruptores", automation: "Automatizaciones", script: "Scripts", scene: "Escenas", sensor: "Sensores", security: "Seguridad",
    securityHint: "Cerraduras, alarmas y garajes necesitan tu teléfono.", phoneOnly: "Eso necesita tu teléfono.", on: "Encendido", off: "Apagado", unavailable: "No disponible",
    brightness: "Brillo", warmth: "Temperatura de color", run: "Ejecutar", runNow: "Ejecutar ahora", activate: "Activar", running: "En marcha",
    failed: "No funcionó. Inténtalo de nuevo.", elsewhere: "Otros", chosen: "{n} de {max} elegidos", full: "Casa no puede mostrar más.",
    locked: "Cerrada", unlocked: "Abierta", open: "Abierto", closed: "Cerrado", opening: "Abriendo", closing: "Cerrando", jammed: "Atascada",
    armed: "Armada", disarmed: "Desarmada", triggered: "Disparada", settingsTitle: "Casa en Acceso rápido",
    settingsHint: "Acceso rápido > Casa muestra la casa a través de Home Assistant, con la dirección y el token de abajo." },
  fr: { title: "Maison", notSetUp: "Home Assistant n'est pas configuré", notSetUpHint: "Ajoutez son adresse et son jeton dans Paramètres > Core > Home Assistant.",
    openSettings: "Configurer Home Assistant", unreachable: "Home Assistant ne répond pas", unreachableHint: "Core n'a pas pu joindre {address}. Vérifiez que le serveur est allumé.",
    agentDown: "L'assistant de Core ne répond pas. Réessayez dans un instant.", tokenRefused: "Home Assistant a refusé le jeton de Core",
    tokenRefusedHint: "Créez un jeton longue durée dans Home Assistant et enregistrez-le dans Paramètres > Core > Home Assistant.", loading: "Coup d'œil sur la maison…",
    choose: "Choisir ce qu'affiche Maison", chooseHint: "Choisissez les lumières, interrupteurs et capteurs affichés ici.", done: "Terminé",
    missing: "{n} élément(s) choisi(s) ne sont plus dans Home Assistant.", empty: "Rien de choisi pour l'instant.",
    light: "Lumières", toggle: "Interrupteurs", automation: "Automatisations", script: "Scripts", scene: "Scènes", sensor: "Capteurs", security: "Sécurité",
    securityHint: "Serrures, alarmes et garages demandent votre téléphone.", phoneOnly: "Il faut votre téléphone pour cela.", on: "Allumé", off: "Éteint", unavailable: "Indisponible",
    brightness: "Luminosité", warmth: "Température de couleur", run: "Lancer", runNow: "Lancer maintenant", activate: "Activer", running: "En cours",
    failed: "Ça n'a pas marché. Réessayez.", elsewhere: "Ailleurs", chosen: "{n} sur {max} choisis", full: "Maison ne peut pas en afficher plus.",
    locked: "Verrouillée", unlocked: "Déverrouillée", open: "Ouvert", closed: "Fermé", opening: "Ouverture", closing: "Fermeture", jammed: "Bloquée",
    armed: "Activée", disarmed: "Désactivée", triggered: "Déclenchée", settingsTitle: "Maison dans l'Accès rapide",
    settingsHint: "Accès rapide > Maison montre la maison via Home Assistant, avec l'adresse et le jeton ci-dessous." },
  de: { title: "Zuhause", notSetUp: "Home Assistant ist nicht eingerichtet", notSetUpHint: "Adresse und Token unter Einstellungen > Core > Home Assistant eintragen.",
    openSettings: "Home Assistant einrichten", unreachable: "Home Assistant antwortet nicht", unreachableHint: "Core erreicht {address} nicht. Prüfe, ob der Server läuft.",
    agentDown: "Cores Helfer antwortet nicht. Gleich noch einmal versuchen.", tokenRefused: "Home Assistant hat Cores Token abgelehnt",
    tokenRefusedHint: "Erstelle in Home Assistant ein neues langlebiges Token und speichere es unter Einstellungen > Core > Home Assistant.", loading: "Blick aufs Haus…",
    choose: "Auswählen, was Zuhause zeigt", chooseHint: "Wähle Lichter, Schalter und Sensoren für diese Ansicht.", done: "Fertig",
    missing: "{n} ausgewählte Elemente gibt es in Home Assistant nicht mehr.", empty: "Noch nichts ausgewählt.",
    light: "Lichter", toggle: "Schalter", automation: "Automationen", script: "Skripte", scene: "Szenen", sensor: "Sensoren", security: "Sicherheit",
    securityHint: "Schlösser, Alarm und Garage brauchen dein Telefon.", phoneOnly: "Dafür brauchst du dein Telefon.", on: "An", off: "Aus", unavailable: "Nicht verfügbar",
    brightness: "Helligkeit", warmth: "Farbtemperatur", run: "Starten", runNow: "Jetzt starten", activate: "Aktivieren", running: "Läuft",
    failed: "Das hat nicht geklappt. Bitte erneut versuchen.", elsewhere: "Sonstiges", chosen: "{n} von {max} ausgewählt", full: "Mehr kann Zuhause nicht zeigen.",
    locked: "Verriegelt", unlocked: "Entriegelt", open: "Offen", closed: "Geschlossen", opening: "Öffnet", closing: "Schließt", jammed: "Blockiert",
    armed: "Scharf", disarmed: "Unscharf", triggered: "Ausgelöst", settingsTitle: "Zuhause im Schnellzugriff",
    settingsHint: "Schnellzugriff > Zuhause zeigt das Haus über Home Assistant, mit Adresse und Token unten." },
  pt: { title: "Casa", notSetUp: "O Home Assistant não está configurado", notSetUpHint: "Adicione o endereço e o token em Definições > Core > Home Assistant.",
    openSettings: "Configurar o Home Assistant", unreachable: "O Home Assistant não responde", unreachableHint: "O Core não chegou a {address}. Verifique se o servidor está ligado.",
    agentDown: "O assistente do Core não responde. Tente daqui a pouco.", tokenRefused: "O Home Assistant recusou o token do Core",
    tokenRefusedHint: "Crie um token de longa duração no Home Assistant e guarde-o em Definições > Core > Home Assistant.", loading: "A olhar para a casa…",
    choose: "Escolher o que a Casa mostra", chooseHint: "Escolha as luzes, interruptores e sensores a mostrar aqui.", done: "Concluído",
    missing: "{n} itens escolhidos já não estão no Home Assistant.", empty: "Ainda nada escolhido.",
    light: "Luzes", toggle: "Interruptores", automation: "Automatizações", script: "Scripts", scene: "Cenas", sensor: "Sensores", security: "Segurança",
    securityHint: "Fechaduras, alarmes e garagens precisam do telemóvel.", phoneOnly: "Isso precisa do seu telemóvel.", on: "Ligado", off: "Desligado", unavailable: "Indisponível",
    brightness: "Brilho", warmth: "Temperatura de cor", run: "Executar", runNow: "Executar agora", activate: "Ativar", running: "A correr",
    failed: "Não resultou. Tente de novo.", elsewhere: "Outros", chosen: "{n} de {max} escolhidos", full: "A Casa não consegue mostrar mais.",
    locked: "Trancada", unlocked: "Destrancada", open: "Aberto", closed: "Fechado", opening: "A abrir", closing: "A fechar", jammed: "Encravada",
    armed: "Armado", disarmed: "Desarmado", triggered: "Disparado", settingsTitle: "Casa no Acesso rápido",
    settingsHint: "Acesso rápido > Casa mostra a casa através do Home Assistant, com o endereço e o token abaixo." },
  uk: { title: "Дім", notSetUp: "Home Assistant не налаштовано", notSetUpHint: "Додайте адресу й токен у Налаштування > Core > Home Assistant.",
    openSettings: "Налаштувати Home Assistant", unreachable: "Home Assistant не відповідає", unreachableHint: "Core не дістався до {address}. Перевірте, чи увімкнено сервер.",
    agentDown: "Помічник Core не відповідає. Спробуйте за мить.", tokenRefused: "Home Assistant відхилив токен Core",
    tokenRefusedHint: "Створіть новий довготривалий токен у Home Assistant і збережіть його в Налаштування > Core > Home Assistant.", loading: "Дивлюся на дім…",
    choose: "Вибрати, що показує Дім", chooseHint: "Виберіть світло, вимикачі й датчики для цієї панелі.", done: "Готово",
    missing: "{n} вибраних елементів більше немає в Home Assistant.", empty: "Ще нічого не вибрано.",
    light: "Світло", toggle: "Вимикачі", automation: "Автоматизації", script: "Скрипти", scene: "Сцени", sensor: "Датчики", security: "Безпека",
    securityHint: "Замки, сигналізація й гараж потребують телефона.", phoneOnly: "Для цього потрібен телефон.", on: "Увімк.", off: "Вимк.", unavailable: "Недоступно",
    brightness: "Яскравість", warmth: "Колірна температура", run: "Запустити", runNow: "Запустити зараз", activate: "Увімкнути", running: "Виконується",
    failed: "Не вдалося. Спробуйте ще раз.", elsewhere: "Інше", chosen: "Вибрано {n} з {max}", full: "Дім не може показати більше.",
    locked: "Замкнено", unlocked: "Відімкнено", open: "Відчинено", closed: "Зачинено", opening: "Відчиняється", closing: "Зачиняється", jammed: "Заклинило",
    armed: "Під охороною", disarmed: "Знято з охорони", triggered: "Спрацювала", settingsTitle: "Дім у Швидкому доступі",
    settingsHint: "Швидкий доступ > Дім показує дім через Home Assistant з адресою й токеном нижче." },
  ru: { title: "Дом", notSetUp: "Home Assistant не настроен", notSetUpHint: "Добавьте адрес и токен в Настройки > Core > Home Assistant.",
    openSettings: "Настроить Home Assistant", unreachable: "Home Assistant не отвечает", unreachableHint: "Core не может связаться с {address}. Проверьте, что сервер включён.",
    agentDown: "Помощник Core не отвечает. Попробуйте через минуту.", tokenRefused: "Home Assistant отклонил токен Core",
    tokenRefusedHint: "Создайте новый долгосрочный токен в Home Assistant и сохраните его в Настройки > Core > Home Assistant.", loading: "Смотрю на дом…",
    choose: "Выбрать, что показывает Дом", chooseHint: "Выберите свет, выключатели и датчики для этой панели.", done: "Готово",
    missing: "{n} выбранных элементов больше нет в Home Assistant.", empty: "Пока ничего не выбрано.",
    light: "Свет", toggle: "Выключатели", automation: "Автоматизации", script: "Скрипты", scene: "Сцены", sensor: "Датчики", security: "Безопасность",
    securityHint: "Замки, сигнализация и гараж требуют телефона.", phoneOnly: "Для этого нужен телефон.", on: "Вкл.", off: "Выкл.", unavailable: "Недоступно",
    brightness: "Яркость", warmth: "Цветовая температура", run: "Запустить", runNow: "Запустить сейчас", activate: "Включить", running: "Выполняется",
    failed: "Не получилось. Попробуйте ещё раз.", elsewhere: "Другое", chosen: "Выбрано {n} из {max}", full: "Дом не может показать больше.",
    locked: "Заперто", unlocked: "Отперто", open: "Открыто", closed: "Закрыто", opening: "Открывается", closing: "Закрывается", jammed: "Заклинило",
    armed: "На охране", disarmed: "Снято с охраны", triggered: "Сработала", settingsTitle: "Дом в Быстром доступе",
    settingsHint: "Быстрый доступ > Дом показывает дом через Home Assistant с адресом и токеном ниже." },
  zh: { title: "家", notSetUp: "Home Assistant 尚未设置", notSetUpHint: "在 设置 > Core > Home Assistant 中添加地址和令牌。",
    openSettings: "设置 Home Assistant", unreachable: "Home Assistant 没有响应", unreachableHint: "Core 无法连接 {address}。请检查服务器是否开启。",
    agentDown: "Core 的助手没有响应。请稍后再试。", tokenRefused: "Home Assistant 拒绝了 Core 的令牌",
    tokenRefusedHint: "在 Home Assistant 中创建新的长期令牌，并保存到 设置 > Core > Home Assistant。", loading: "正在查看家中…",
    choose: "选择“家”显示的内容", chooseHint: "选择要在这里显示的灯、开关和传感器。", done: "完成",
    missing: "{n} 个已选项目已不在 Home Assistant 中。", empty: "尚未选择任何项目。",
    light: "灯", toggle: "开关", automation: "自动化", script: "脚本", scene: "场景", sensor: "传感器", security: "安全",
    securityHint: "门锁、警报和车库门需要用手机操作。", phoneOnly: "这个需要用手机操作。", on: "开", off: "关", unavailable: "不可用",
    brightness: "亮度", warmth: "色温", run: "运行", runNow: "立即运行", activate: "启用", running: "运行中",
    failed: "操作未成功，请重试。", elsewhere: "其他", chosen: "已选 {n}/{max}", full: "“家”最多只能显示这么多。",
    locked: "已上锁", unlocked: "已解锁", open: "打开", closed: "关闭", opening: "正在打开", closing: "正在关闭", jammed: "卡住",
    armed: "已布防", disarmed: "已撤防", triggered: "已触发", settingsTitle: "快速访问中的“家”",
    settingsHint: "快速访问 > 家 通过 Home Assistant 显示家中情况，使用下方的地址和令牌。" },
  ja: { title: "ホーム", notSetUp: "Home Assistant が未設定です", notSetUpHint: "設定 > Core > Home Assistant でアドレスとトークンを追加してください。",
    openSettings: "Home Assistant を設定", unreachable: "Home Assistant が応答しません", unreachableHint: "Core は {address} に接続できません。サーバーが起動しているか確認してください。",
    agentDown: "Core のヘルパーが応答しません。少し待ってからお試しください。", tokenRefused: "Home Assistant が Core のトークンを拒否しました",
    tokenRefusedHint: "Home Assistant で新しい長期トークンを作成し、設定 > Core > Home Assistant に保存してください。", loading: "家の様子を確認中…",
    choose: "ホームに表示する項目を選ぶ", chooseHint: "ここに表示するライト、スイッチ、センサーを選びます。", done: "完了",
    missing: "選んだ項目のうち {n} 件は Home Assistant にもうありません。", empty: "まだ何も選ばれていません。",
    light: "ライト", toggle: "スイッチ", automation: "オートメーション", script: "スクリプト", scene: "シーン", sensor: "センサー", security: "セキュリティ",
    securityHint: "ロック、アラーム、ガレージはスマートフォンが必要です。", phoneOnly: "これはスマートフォンで操作してください。", on: "オン", off: "オフ", unavailable: "利用不可",
    brightness: "明るさ", warmth: "色温度", run: "実行", runNow: "今すぐ実行", activate: "有効化", running: "実行中",
    failed: "うまくいきませんでした。もう一度お試しください。", elsewhere: "その他", chosen: "{max} 件中 {n} 件を選択", full: "ホームに表示できるのはここまでです。",
    locked: "施錠", unlocked: "解錠", open: "開", closed: "閉", opening: "開いています", closing: "閉じています", jammed: "詰まり",
    armed: "警戒中", disarmed: "解除", triggered: "作動", settingsTitle: "クイックアクセスのホーム",
    settingsHint: "クイックアクセス > ホームは、下のアドレスとトークンで Home Assistant から家の様子を表示します。" },
  ko: { title: "홈", notSetUp: "Home Assistant가 설정되지 않았습니다", notSetUpHint: "설정 > Core > Home Assistant에서 주소와 토큰을 추가하세요.",
    openSettings: "Home Assistant 설정", unreachable: "Home Assistant가 응답하지 않습니다", unreachableHint: "Core가 {address}에 연결하지 못했습니다. 서버가 켜져 있는지 확인하세요.",
    agentDown: "Core 도우미가 응답하지 않습니다. 잠시 후 다시 시도하세요.", tokenRefused: "Home Assistant가 Core의 토큰을 거부했습니다",
    tokenRefusedHint: "Home Assistant에서 새 장기 토큰을 만들어 설정 > Core > Home Assistant에 저장하세요.", loading: "집을 살펴보는 중…",
    choose: "홈에 표시할 항목 선택", chooseHint: "여기에 표시할 조명, 스위치, 센서를 고르세요.", done: "완료",
    missing: "선택한 항목 중 {n}개가 더 이상 Home Assistant에 없습니다.", empty: "아직 선택한 항목이 없습니다.",
    light: "조명", toggle: "스위치", automation: "자동화", script: "스크립트", scene: "장면", sensor: "센서", security: "보안",
    securityHint: "잠금장치, 경보, 차고 문은 휴대폰이 필요합니다.", phoneOnly: "이 항목은 휴대폰이 필요합니다.", on: "켜짐", off: "꺼짐", unavailable: "사용 불가",
    brightness: "밝기", warmth: "색온도", run: "실행", runNow: "지금 실행", activate: "활성화", running: "실행 중",
    failed: "작동하지 않았습니다. 다시 시도하세요.", elsewhere: "기타", chosen: "{max}개 중 {n}개 선택", full: "홈에 더 표시할 수 없습니다.",
    locked: "잠김", unlocked: "열림", open: "열림", closed: "닫힘", opening: "여는 중", closing: "닫는 중", jammed: "걸림",
    armed: "경계", disarmed: "해제", triggered: "작동됨", settingsTitle: "빠른 액세스의 홈",
    settingsHint: "빠른 액세스 > 홈은 아래 주소와 토큰으로 Home Assistant를 통해 집을 보여 줍니다." },
  hi: { title: "होम", notSetUp: "Home Assistant सेट नहीं है", notSetUpHint: "सेटिंग्स > Core > Home Assistant में उसका पता और टोकन जोड़ें।",
    openSettings: "Home Assistant सेट करें", unreachable: "Home Assistant जवाब नहीं दे रहा", unreachableHint: "Core {address} तक नहीं पहुँच सका। देखें कि सर्वर चालू है।",
    agentDown: "Core का सहायक जवाब नहीं दे रहा। थोड़ी देर में फिर कोशिश करें।", tokenRefused: "Home Assistant ने Core का टोकन अस्वीकार किया",
    tokenRefusedHint: "Home Assistant में नया लंबी अवधि का टोकन बनाएँ और सेटिंग्स > Core > Home Assistant में सहेजें।", loading: "घर देखा जा रहा है…",
    choose: "चुनें कि होम क्या दिखाए", chooseHint: "यहाँ दिखाने के लिए लाइट, स्विच और सेंसर चुनें।", done: "हो गया",
    missing: "चुने गए {n} आइटम अब Home Assistant में नहीं हैं।", empty: "अभी कुछ नहीं चुना गया।",
    light: "लाइट", toggle: "स्विच", automation: "ऑटोमेशन", script: "स्क्रिप्ट", scene: "सीन", sensor: "सेंसर", security: "सुरक्षा",
    securityHint: "ताले, अलार्म और गैरेज के दरवाज़े के लिए फ़ोन चाहिए।", phoneOnly: "इसके लिए आपका फ़ोन चाहिए।", on: "चालू", off: "बंद", unavailable: "उपलब्ध नहीं",
    brightness: "चमक", warmth: "रंग तापमान", run: "चलाएँ", runNow: "अभी चलाएँ", activate: "सक्रिय करें", running: "चल रहा है",
    failed: "यह नहीं हुआ। फिर कोशिश करें।", elsewhere: "अन्य", chosen: "{max} में से {n} चुने", full: "होम इससे ज़्यादा नहीं दिखा सकता।",
    locked: "बंद (ताला)", unlocked: "खुला (ताला)", open: "खुला", closed: "बंद", opening: "खुल रहा है", closing: "बंद हो रहा है", jammed: "अटका",
    armed: "सक्रिय", disarmed: "निष्क्रिय", triggered: "बज रहा", settingsTitle: "क्विक ऐक्सेस में होम",
    settingsHint: "क्विक ऐक्सेस > होम नीचे दिए पते और टोकन से Home Assistant के ज़रिए घर दिखाता है।" },
};
// The settings page's two fields and their button.
const SETUP: Record<string, Pick<HomeCopy, "address" | "token" | "save">> = {
  en: { address: "Home Assistant address", token: "Long-lived access token", save: "Save" },
  it: { address: "Indirizzo di Home Assistant", token: "Token di accesso di lunga durata", save: "Salva" },
  es: { address: "Dirección de Home Assistant", token: "Token de acceso de larga duración", save: "Guardar" },
  fr: { address: "Adresse de Home Assistant", token: "Jeton d'accès longue durée", save: "Enregistrer" },
  de: { address: "Adresse von Home Assistant", token: "Langlebiges Zugriffstoken", save: "Speichern" },
  pt: { address: "Endereço do Home Assistant", token: "Token de acesso de longa duração", save: "Guardar" },
  uk: { address: "Адреса Home Assistant", token: "Довготривалий токен доступу", save: "Зберегти" },
  ru: { address: "Адрес Home Assistant", token: "Долгосрочный токен доступа", save: "Сохранить" },
  zh: { address: "Home Assistant 地址", token: "长期访问令牌", save: "保存" },
  ja: { address: "Home Assistant のアドレス", token: "長期アクセストークン", save: "保存" },
  ko: { address: "Home Assistant 주소", token: "장기 액세스 토큰", save: "저장" },
  hi: { address: "Home Assistant का पता", token: "लंबी अवधि का ऐक्सेस टोकन", save: "सहेजें" },
};
export const HOME_LANGUAGES = ["en", ...Object.keys(copy)];
export function homeCopy(locale: string): HomeCopy {
  const raw = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  const language = raw === "ua" ? "uk" : raw;
  return { ...en, ...SETUP.en, ...(copy[language] ?? {}), ...(SETUP[language] ?? {}) } as HomeCopy;
}

// ---- Core's sheet for the pane: Option B rows (the kit's pieces), 48 px in Quick Access, crimson, the #4B545D plate ----
export const HOME_CRIMSON = "#E0314A", HOME_PLATE = "#4B545D";
export function homeCss(focusRow: string, focusUnder: string): string {
  return [
    `.core-home{display:flex;flex-direction:column;min-width:0;padding:0 0 12px}`,
    `.core-home .DialogButton.eternal-kit-row{min-height:${HOME_ROW_PX}px!important;padding:4px 12px!important;font-size:15px!important;gap:10px}`,
    `.core-home .eternal-kit-section{display:flex;align-items:center;gap:8px;margin:12px 0 4px;padding:0 12px}`,
    `.core-home .eternal-kit-section svg{width:14px;height:14px;flex:none}`,
    `.core-home .eternal-kit-hint,.core-home .eternal-kit-status{margin-left:12px;margin-right:12px}`,
    `.core-home-icon{flex:none;width:20px;height:20px;color:#9AA4AE}`,
    `.core-home-icon[data-on="true"]{color:${HOME_CRIMSON}}`,
    `.core-home-entity{display:flex;align-items:center;gap:8px;min-width:0}`,
    `.core-home-entity > .DialogButton.eternal-kit-row{flex:1 1 auto}`,
    `.core-home .DialogButton.core-home-action{flex:none;width:auto!important;min-width:0!important;height:36px!important;min-height:36px!important;padding:0 14px!important;`
      + `margin-right:8px;background:transparent!important;background-image:none!important;box-shadow:none!important;border:1px solid ${HOME_PLATE}!important;border-radius:4px!important;color:#FFFFFF!important;font-size:13px!important}`,
    `.core-home .DialogButton.core-home-action:is(.gpfocus,:focus-visible){${focusUnder}}`,
    `.core-home-slider{padding:0 12px 0 44px}`,
    `.core-home-lock{flex:none;width:16px;height:16px;color:#9AA4AE}`,
    `.core-home .DialogButton.eternal-kit-row:is(.gpfocus,:focus-visible) .core-home-icon{color:#FFFFFF}`,
    `.core-home-row-focus:is(.gpfocus,:focus-visible){${focusRow}}`,
  ].join("\n");
}
