// Eternal Core 3.4.5 (Vonn's decision: fold Playhub Notifications into Core): Core's own notifications. Steam's pop-ups
// (achievements, messages, invites, friends, downloads, screenshots, controllers, warnings, system and community) are
// drawn in Core's look by Core's toast window (quick_settings/core_notifications.py, helper/core_toast.ps1), over games
// too, at the place and for the time the user chose per category; the volume shows in Core's look when it changes
// (helper/core_volume_overlay.ps1). Settings: Core Dashboard > Settings > Notifications.
//
// Folded in from Playhub Notifications 1.3.1 (src/notificationHook.ts), Copyright (c) 2026 LoZazaMastro, MIT licence
// (THIRD-PARTY-NOTICES.md). Kept from upstream: the one safe interception point (NotificationStore.BShowToast and
// ChooseSound, never the MobX-decorated ProcessNotification), fail-open on any error, the original stashed on the store
// so a later bundle can always put Steam's method back, the duplicate and burst guards, the re-entry guard, and the
// protobuf field reads (objectify, directField). Changed for Core: one look (Core's), Steam's own sounds play unless the
// user turns them off, and Core stands down while the standalone plugin is still loaded (standaloneNotifyRunning), so
// nobody ever sees two toasts for one notification.
//
// Pure apart from installNotifyHook (which only touches the store it is handed): tests/core345fold.test.mjs.

import { makeDisplayPayload } from "./coreNotifyTypes";
import { isRoutineToast } from "./coreToastFilter";
import { chimeReplacesSteam } from "./coreToastStyle";

export const NOTIFY_KINDS = ["achievement", "message", "invite", "friend", "download", "screenshot", "controller", "warning", "system", "community"] as const;
export type NotifyKind = typeof NOTIFY_KINDS[number];
export const NOTIFY_POSITIONS = ["bottom-right", "bottom-center", "bottom-left", "top-right", "top-center", "top-left"] as const;
export type NotifyPosition = typeof NOTIFY_POSITIONS[number];
export const DEFAULT_DURATION_MS = 5000, MIN_DURATION_MS = 2000, MAX_DURATION_MS = 12000, DURATION_STEP_MS = 500;

export type NotifySettings = {
  enabled: boolean;
  position: NotifyPosition;
  duration_by_kind: Record<NotifyKind, number>;
  visible_kinds: Record<NotifyKind, boolean>;
  sounds: boolean;
  volume_overlay: boolean;
  // 3.5.1 (Mark V, Settings > Notifications): keep a screenshot when a Rare, Ultra Rare or Mastered unlock pops. Stored;
  // Core has no in-game screenshot call to make yet (docs/eternal/CORE-UI.md, "3.5.1 toasts and achievements").
  auto_screenshot: boolean;
  // "standalone" when the settings were carried over from the standalone plugin's file (main.py core_notify_settings).
  imported_from?: string;
};

const byKind = <T,>(value: (kind: NotifyKind) => T) => Object.fromEntries(NOTIFY_KINDS.map(kind => [kind, value(kind)])) as Record<NotifyKind, T>;
// 3.5.1 (Mark V toast spec): Bottom center is the default place (quick_settings/core_notifications.py moves a place the
// user never chose there once).
export const DEFAULT_NOTIFY_POSITION: NotifyPosition = "bottom-center";
export const DEFAULT_NOTIFY_SETTINGS: NotifySettings = {
  enabled: true, position: DEFAULT_NOTIFY_POSITION, auto_screenshot: false, duration_by_kind: byKind(() => DEFAULT_DURATION_MS), visible_kinds: byKind(() => true), sounds: true, volume_overlay: true,
};

export const clampDuration = (value: unknown): number => {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_DURATION_MS;
  return Math.min(MAX_DURATION_MS, Math.max(MIN_DURATION_MS, Math.round(n / DURATION_STEP_MS) * DURATION_STEP_MS));
};

export function normalizeNotifySettings(raw: any): NotifySettings {
  const source = raw && typeof raw === "object" ? raw : {};
  const durations = source.duration_by_kind && typeof source.duration_by_kind === "object" ? source.duration_by_kind : {};
  const visible = source.visible_kinds && typeof source.visible_kinds === "object" ? source.visible_kinds : {};
  return {
    enabled: source.enabled !== false,
    position: (NOTIFY_POSITIONS as readonly unknown[]).includes(source.position) ? source.position : DEFAULT_NOTIFY_SETTINGS.position,
    duration_by_kind: byKind(kind => kind in durations ? clampDuration(durations[kind]) : DEFAULT_DURATION_MS),
    visible_kinds: byKind(kind => visible[kind] !== false),
    sounds: source.sounds !== false,
    volume_overlay: source.volume_overlay !== false,
    auto_screenshot: source.auto_screenshot === true,
    ...(typeof source.imported_from === "string" && source.imported_from ? { imported_from: source.imported_from } : {}),
  };
}

// ---- Standing down: the standalone plugin still loaded ----

// Its plugin.json name, and the name Core's Quick Access shows for it (coreLabels.ts).
export const STANDALONE_NOTIFY_NAMES = ["playhub notifications", "core notifications"];
const STANDALONE_WRAPPED = "__playhubNotificationsWrapped";
const pluginName = (plugin: unknown) => String(typeof plugin === "string" ? plugin : (plugin as any)?.name ?? "").trim().toLowerCase();

// True while the standalone plugin is loaded (in Decky's list and not disabled). Without a readable list, its hook still on
// Steam's store says so. With a list that no longer has it (put away, then Decky restarted), a hook it left behind is
// stale: reclaimStandaloneHook takes it off.
export function standaloneNotifyRunning(inventory: any, store: any, names: readonly string[] = STANDALONE_NOTIFY_NAMES): boolean {
  const readable = !!inventory && typeof inventory === "object" && (Array.isArray(inventory.plugins) || Array.isArray(inventory.installedPlugins));
  if (!readable) { try { return !!store?.BShowToast?.[STANDALONE_WRAPPED]; } catch { return false; } }
  try {
    const listed = [...(Array.isArray(inventory?.plugins) ? inventory.plugins : []), ...(Array.isArray(inventory?.installedPlugins) ? inventory.installedPlugins : [])].map(pluginName);
    const disabled = new Set((Array.isArray(inventory?.disabledPlugins) ? inventory.disabledPlugins : []).map(pluginName));
    return listed.some(name => names.includes(name) && !disabled.has(name));
  } catch { return false; }
}

// The standalone plugin's layer left on Steam's store after it was put away: put Steam's own methods back from the original
// it stashed on the store (its own recovery path, __playhubNotificationsOriginal_<name>). Answers how many it restored.
export function reclaimStandaloneHook(store: any): number {
  let restored = 0;
  for (const name of ["BShowToast", "ChooseSound"]) {
    try {
      const current = store?.[name], original = store?.[`__playhubNotificationsOriginal_${name}`];
      if (current?.[STANDALONE_WRAPPED] && typeof original === "function" && !original[STANDALONE_WRAPPED]) {
        if (Reflect.set(store, name, original)) { try { delete store[`__playhubNotificationsOriginal_${name}`]; } catch { /* Kept. */ } restored++; }
      }
    } catch { /* Left as it is. */ }
  }
  return restored;
}

// ---- Guards (upstream's): the same notification once, at most RATE_LIMIT in RATE_WINDOW_MS ----

export const DEDUP_WINDOW_MS = 4000, RATE_WINDOW_MS = 10000, RATE_LIMIT = 20;
export type NotifyGuard = { recent: Map<string, number>; windowStart: number; count: number };
export const newNotifyGuard = (): NotifyGuard => ({ recent: new Map(), windowStart: 0, count: 0 });
export const notifyKey = (payload: any) => [payload?.kind, payload?.title, payload?.body, payload?.appid, payload?.achievement_id].map(value => String(value ?? "")).join("|");
// 3.4.6 (queue 1): a routine outcome a plugin toasts ("The Collector · Library up to date") is never drawn: it is no
// news, and it came back after every sync. Steam's own notifications (achievements, friends, downloads...) are never
// routine; only the generic kinds a plugin's toast lands in are read.
const PLUGIN_KINDS = new Set(["system", "warning", "download"]);
export function routineNotice(payload: any): boolean {
  if (payload?.preview) return false;
  if (payload?.kind && !PLUGIN_KINDS.has(String(payload.kind))) return false;
  return isRoutineToast(String(payload?.title ?? ""), String(payload?.body ?? payload?.subtitle ?? ""));
}
export function shouldForward(payload: any, guard: NotifyGuard, now: number): "ok" | "duplicate" | "burst" | "routine" {
  if (routineNotice(payload)) return "routine";
  for (const [key, at] of guard.recent) if (now - at > DEDUP_WINDOW_MS) guard.recent.delete(key);
  const key = notifyKey(payload), seen = guard.recent.get(key);
  if (seen !== undefined && now - seen <= DEDUP_WINDOW_MS) return "duplicate";
  guard.recent.set(key, now);
  if (now - guard.windowStart > RATE_WINDOW_MS) { guard.windowStart = now; guard.count = 0; }
  guard.count += 1;
  return guard.count > RATE_LIMIT ? "burst" : "ok";
}

// ---- Reading Steam's notification (upstream's protobuf-safe reads) ----

// Names that make Steam DO something when called; a read never calls them.
const ACTION_KEY = /^(fn|test|show|open|dispatch|send|trigger|invoke|run|start|stop|clear|remove|delete|set|add|load|request)/i;
export function directField(data: any, key: string): any {
  try {
    const member = data?.[key];
    if (typeof member !== "function") return member;
    if (member.length !== 0 || ACTION_KEY.test(key)) return undefined;
    return member.call(data);
  } catch { return undefined; }
}
const directString = (data: any, keys: string[]) => { for (const key of keys) { const v = directField(data, key); if (typeof v === "string" && v.trim()) return v.trim(); } return ""; };
const directNumber = (data: any, keys: string[]) => { for (const key of keys) { const v = Number(directField(data, key)); if (Number.isFinite(v) && v > 0) return v; } return 0; };

const PROTO_FIELDS = ["achievement_id", "achievementId", "appid", "appId", "name", "description", "image_url", "imageUrl", "image", "achievement_image_url",
  "achievement_icon_url", "unlocked_icon_url", "icon_url", "iconUrl", "game_name", "app_name", "friend_name", "persona_name", "display_name", "sender_name",
  "message", "controller_name", "controllerName", "controller_index", "device_name", "deviceName", "product_name", "productName", "friendly_name",
  "connected", "is_connected", "connection_state", "steamid", "steam_id", "friend_steamid", "accountid", "account_id", "player_name", "avatar_url",
  "avatarUrl", "screenshot_url", "title", "body", "text"];
export function objectify(data: any): any {
  if (data == null) return {};
  let out: any = {};
  try { if (typeof data.toObject === "function") { const c = data.toObject(); if (c && typeof c === "object") out = { ...c }; } } catch { /* Next. */ }
  if (typeof data === "object" && Object.keys(out).length === 0) { try { out = JSON.parse(JSON.stringify(data)); } catch { /* Next. */ } }
  for (const key of PROTO_FIELDS) {
    if (out?.[key] != null && out[key] !== "") continue;
    const value = directField(data, key);
    if (value != null && value !== "") out[key] = value;
  }
  for (const alias of ["imageUrl", "image", "achievement_image_url", "achievement_icon_url", "unlocked_icon_url", "icon_url", "iconUrl"]) if (!out.image_url && out[alias]) out.image_url = out[alias];
  if (!out.avatar_url && out.avatarUrl) out.avatar_url = out.avatarUrl;
  if (!out.achievement_id && out.achievementId) out.achievement_id = out.achievementId;
  if (!out.appid && out.appId) out.appid = out.appId;
  return out;
}

// The game's name and icon from Steam's app store (never replaces an achievement's own image).
export function enrichSteamApp(raw: any, appStore: any): any {
  const appid = Number(raw?.appid) || 0;
  if (!appid) return raw;
  let overview: any;
  try { overview = appStore?.GetAppOverviewByAppID?.(appid); } catch { overview = undefined; }
  if (!overview) return { ...raw, appid };
  let icon = "";
  try { icon = String(appStore?.GetIconURLForApp?.(overview) || ""); } catch { icon = ""; }
  const name = overview.display_name || overview.localized_name || overview.name || "";
  return { ...raw, appid, game_name: raw?.game_name || name, app_name: raw?.app_name || name, app_icon: raw?.app_icon || icon, icon_url: raw?.icon_url || icon };
}

const STEAM_ID = /^(?:\d{1,20}|STEAM_[0-5]:[01]:\d+|\[U:1:\d+\])$/i;
// The toast Core draws for one Steam notification: the display payload, with the achievement's own fields read straight
// from the protobuf and never a bare Steam ID as a friend's name.
export function buildNotifyPayload(target: any, notification: any, appStore?: any): Record<string, any> {
  const test = String(target?.strTest ?? "");
  const original = notification?.data;
  const raw = objectify(original);
  if (test.toLowerCase().includes("achievement") || directString(original, ["achievement_id", "achievementId"])) {
    const image = directString(original, ["image_url", "imageUrl"]), id = directString(original, ["achievement_id", "achievementId"]);
    const name = directString(original, ["name"]), description = directString(original, ["description"]), appid = directNumber(original, ["appid", "appId"]);
    if (image) raw.image_url = image;
    if (id) raw.achievement_id = id;
    if (name) raw.name = name;
    if (description) raw.description = description;
    if (appid) raw.appid = appid;
  }
  const payload: Record<string, any> = makeDisplayPayload(test, enrichSteamApp(raw, appStore), notification);
  delete payload.raw;
  if (payload.kind === "friend") {
    const name = String(payload.title ?? "").split(/\bis (?:now )?playing\b/i)[0].trim();
    if (STEAM_ID.test(name)) payload.title = payload.body && !STEAM_ID.test(String(payload.body)) ? "Friend is now playing" : "Friend";
    if (STEAM_ID.test(String(payload.body ?? "").trim())) payload.body = "Friend status changed";
  }
  return payload;
}

// ---- The hook on Steam's NotificationStore ----

const ORIGINAL = (name: string) => `__coreNotifyOriginal_${name}`;
const WRAPPED = "__coreNotifyWrapped";

export type NotifyHookDeps = {
  store: () => any;
  // Whether Core replaces Steam's toast right now (on, not standing down, the toast window ready).
  active: () => boolean;
  // Whether Steam's notification sounds stay on while Core draws the toast.
  sounds: () => boolean;
  emit: (payload: Record<string, any>) => void;
  appStore?: () => any;
  now?: () => number;
  log?: (line: string) => void;
  // 3.4.15 (item 27): Do not disturb (coreDoNotDisturb.ts). While it answers true no toast is shown, Steam's or Core's,
  // and no notification sound plays; the notification still goes into Steam's history.
  quiet?: () => boolean;
};
export type NotifyHook = { install(): boolean; uninstall(): void; installed(): boolean };

function patch(store: any, name: string, make: (original: Function) => Function): (() => void) | null {
  const current = store?.[name];
  if (typeof current !== "function") return null;
  // A layer from an earlier Core bundle (Steam's page outlives the plugin): put Steam's own method back first.
  if (current[WRAPPED] && typeof store[ORIGINAL(name)] === "function") { try { Reflect.set(store, name, store[ORIGINAL(name)]); } catch { return null; } }
  const original = store[name];
  if (typeof original !== "function" || original[WRAPPED] || original[STANDALONE_WRAPPED]) return null;
  const hadOwn = Object.prototype.hasOwnProperty.call(store, name);
  const own = hadOwn ? Object.getOwnPropertyDescriptor(store, name) : undefined;
  const wrapped: any = make(original);
  wrapped[WRAPPED] = true;
  try { Object.defineProperty(store, ORIGINAL(name), { value: original, configurable: true, writable: true, enumerable: false }); } catch { /* Recoverable next start anyway. */ }
  let set = false;
  try { set = Reflect.set(store, name, wrapped) && store[name] === wrapped; } catch { set = false; }
  if (!set) return null;
  return () => {
    try {
      try { delete store[ORIGINAL(name)]; } catch { /* Non-configurable. */ }
      if (hadOwn) { if (own) Object.defineProperty(store, name, own); else Reflect.set(store, name, original); }
      else delete store[name];
    } catch { /* Never break an unload. */ }
  };
}

// 3.5.3: Steam's controller notifications by their test name (coreNotifyTypes.ts CONTROLLER_MARKERS, the strong ones).
const CONTROLLER_NOTICE_TEST = /controller|gamepad|steam ?input|input ?device/i;
export function installNotifyHook(deps: NotifyHookDeps): NotifyHook {
  let restore: (() => void) | undefined;
  const guard = newNotifyGuard();
  let inside = 0;
  const now = deps.now ?? (() => Date.now());
  const send = (target: any, notification: any) => {
    inside++;
    try {
      const payload = buildNotifyPayload(target, notification, deps.appStore?.());
      const verdict = shouldForward(payload, guard, now());
      if (verdict === "ok") deps.emit(payload);
      else deps.log?.(`[Core] notification ${verdict} dropped (${payload.kind})`);
    } catch (error) { deps.log?.(`[Core] notification could not be read: ${String((error as any)?.message ?? error).slice(0, 120)}`); }
    finally { inside--; }
  };
  return {
    installed: () => !!restore,
    install() {
      if (restore) return true;
      const store = deps.store();
      if (!store || typeof store.BShowToast !== "function" || typeof store.ChooseSound !== "function") return false;
      const undoShow = patch(store, "BShowToast", original => function (this: any, target: any, notification: any) {
        // 3.5.3 (Players, core3503PlayersRuntime.ts): a controller notification (connected, disconnected) tells the open
        // Players pane to read Steam's list again, whatever happens to the toast. Fire-and-forget, never in Steam's way.
        try { if (CONTROLLER_NOTICE_TEST.test(String(target?.strTest ?? ""))) (globalThis as any).dispatchEvent?.(new (globalThis as any).CustomEvent("core:controller-notice")); } catch { /* Players polls too. */ }
        let quiet = false;
        try { quiet = deps.quiet?.() === true; } catch { quiet = false; }
        if (quiet) return false;
        let nativeWouldShow = false;
        try { nativeWouldShow = Boolean(original.call(this, target, notification)); }
        catch { return true; } // Steam changed: its own toast rather than none.
        if (!nativeWouldShow || inside > 0) return nativeWouldShow;
        let active = false;
        try { active = deps.active(); } catch { active = false; }
        if (!active) return nativeWouldShow;
        send(target, notification);
        return false;
      });
      if (!undoShow) return false;
      const undoSound = patch(store, "ChooseSound", original => function (this: any, target: any, notification: any) {
        let silent = false;
        // 3.5.1 (Mark V chimes): while Core draws the toast, Core's own chime replaces Steam's sound for the kinds it
        // chimes (coreToastStyle.ts chimeReplacesSteam); Steam's sound stays for messages, invites and the rest.
        try { silent = deps.quiet?.() === true || (deps.active() && (!deps.sounds() || chimeReplacesSteam(target?.strTest))); } catch { silent = false; }
        return silent ? null : original.call(this, target, notification);
      });
      if (!undoSound) { undoShow(); return false; }
      restore = () => { undoSound(); undoShow(); };
      return true;
    },
    uninstall() { const undo = restore; restore = undefined; undo?.(); },
  };
}

// Sample payloads for Settings > Notifications' previews (shown through the same toast window).
export function previewPayload(kind: NotifyKind, sample: { title: string; body: string }): Record<string, any> {
  return { kind, title: sample.title, body: sample.body, subtitle: "", image: "", appid: 0, preview: true };
}
