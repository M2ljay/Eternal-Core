// Eternal Core 3.4.5 (folded in from Playhub Notifications 1.3.1, src/notificationTypes.ts): which Steam notification
// category a toast belongs to, and the title/body/image Core's toast shows. Playhub Notifications is
// Copyright (c) 2026 LoZazaMastro, MIT licence (THIRD-PARTY-NOTICES.md, "Playhub Notifications"). Changes for Core: this
// header only; the classification and the text extraction are upstream's.
// Pure (no imports): tests/core345fold.test.mjs loads it alone.

export type NotificationKind =
  | "achievement"
  | "message"
  | "invite"
  | "friend"
  | "download"
  | "screenshot"
  | "controller"
  | "warning"
  | "system"
  | "community";

const contains = (value: string, ...parts: string[]) => parts.some((part) => value.includes(part));

const CONTROLLER_MARKERS = [
  "controller", "gamepad", "steam input", "steaminput", "steam_input",
  "input device", "input_device", "inputdevice"
];

const SCREENSHOT_MARKERS = ["screenshot", "mediacapture", "media_capture", "screen capture"];

export function classifyNotification(strTest: string, raw: any): NotificationKind {
  const name = String(strTest || "").toLowerCase();
  if (contains(name, "achievement")) return "achievement";
  if (contains(name, "friend message", "group chat", "voice chat")) return "message";
  if (contains(name, "invite", "family purchase request", "parental")) return "invite";
  if (contains(name, "friend online", "friend in game")) return "friend";
  if (contains(name, "download complete", "clip downloaded", "async game")) return "download";
  if (contains(name, ...SCREENSHOT_MARKERS, "recording")) return "screenshot";
  if (contains(name, ...CONTROLLER_MARKERS)) return "controller";
  if (contains(name, "failure", "conflict", "warning", "low battery", "timer expired", "moderator")) return "warning";
  if (contains(name, "comment", "wishlist", "trade", "gift", "item announcement", "major sale", "playtest")) return "community";
  let blob = "";
  try { blob = JSON.stringify(raw || {}).toLowerCase(); } catch { blob = String(raw || "").toLowerCase(); }
  if (contains(blob, "achievement_id", "achievement_name")) return "achievement";
  // Device/media payloads can also contain a generic `message` field, so match
  // their stronger markers before the broad chat-message fallback.
  if (contains(blob, ...SCREENSHOT_MARKERS)) return "screenshot";
  if (contains(blob, ...CONTROLLER_MARKERS)) return "controller";
  if (contains(blob, "chat_group_id", "chat_message", "friend_message")) return "message";
  return "system";
}

function getPath(obj: any, path: string): any {
  let current = obj;
  for (const key of path.split(".")) {
    if (current == null) return undefined;
    current = current[key];
  }
  return current;
}

function firstText(obj: any, paths: string[]): string {
  for (const path of paths) {
    const value = getPath(obj, path);
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

function isInternalToken(value: string): boolean {
  const clean = String(value || "").trim();
  if (!clean) return true;
  if (clean.startsWith("#")) return true;
  return /(^|\s)#(?:MediaCapture|GameRecording|Controller|SteamInput|Input)/i.test(clean);
}

function firstHumanText(obj: any, paths: string[]): string {
  for (const path of paths) {
    const value = getPath(obj, path);
    if (typeof value === "string" && value.trim() && !isInternalToken(value)) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

function humanString(value: any): string {
  const text = typeof value === "string" ? value.trim() : "";
  return text && !isInternalToken(text) ? text : "";
}

type TextCandidate = { path: string; value: string };

function collectTextCandidates(node: any, path = "", depth = 0, seen = new WeakSet<object>(), out: TextCandidate[] = []): TextCandidate[] {
  if (node == null || depth > 4 || out.length >= 80) return out;
  if (typeof node === "string") {
    const value = humanString(node);
    if (value && value.length <= 220 && !/^https?:\/\//i.test(value)) out.push({ path, value });
    return out;
  }
  if (typeof node !== "object") return out;
  if (seen.has(node)) return out;
  seen.add(node);
  if (Array.isArray(node)) {
    for (let i = 0; i < Math.min(node.length, 20); i++) collectTextCandidates(node[i], `${path}[${i}]`, depth + 1, seen, out);
    return out;
  }
  let keys: string[] = [];
  try { keys = Object.keys(node).slice(0, 60); } catch { return out; }
  for (const key of keys) {
    const nextPath = path ? `${path}.${key}` : key;
    let value: any;
    try { value = node[key]; } catch { continue; }
    if (typeof value === "string") {
      const clean = humanString(value);
      if (clean && clean.length <= 220 && !/^https?:\/\//i.test(clean)) out.push({ path: nextPath, value: clean });
    } else if (value && typeof value === "object") {
      collectTextCandidates(value, nextPath, depth + 1, seen, out);
    }
    if (out.length >= 80) break;
  }
  return out;
}

function controllerConnectionState(obj: any, blob: string): "connected" | "disconnected" | "" {
  for (const path of ["connected", "is_connected", "bConnected", "controller.connected", "device.connected"]) {
    const value = getPath(obj, path);
    if (typeof value === "boolean") return value ? "connected" : "disconnected";
    if (typeof value === "number" && Number.isFinite(value)) return value ? "connected" : "disconnected";
    if (typeof value === "string") {
      const s = value.trim().toLowerCase();
      if (["true", "1", "yes", "connected", "on", "added"].includes(s)) return "connected";
      if (["false", "0", "no", "disconnected", "off", "removed"].includes(s)) return "disconnected";
    }
  }
  for (const path of ["connection_state", "connectionState", "state", "device_state", "event", "action"]) {
    const value = String(getPath(obj, path) ?? "").toLowerCase();
    if (!value) continue;
    if (contains(value, "disconnect", "removed", "powered off", "turned off", "unplug")) return "disconnected";
    if (contains(value, "connect", "added", "powered on", "turned on", "plugged")) return "connected";
  }
  if (/"(?:connected|is_connected|bconnected)"\s*:\s*(?:false|0|"false"|"0")/i.test(blob)) return "disconnected";
  if (/"(?:connected|is_connected|bconnected)"\s*:\s*(?:true|1|"true"|"1")/i.test(blob)) return "connected";
  if (contains(blob, "disconnected", "disconnect", "device_removed", "removed", "powered off", "turned off", "unplugged")) return "disconnected";
  if (contains(blob, "connected", "device_added", "added", "powered on", "turned on", "plugged in")) return "connected";
  return "";
}

function cleanControllerName(value: string): string {
  let out = humanString(value);
  if (!out) return "";
  out = out
    .replace(/\b(?:was\s+)?(?:connected|disconnected|added|removed)\b/gi, " ")
    .replace(/\b(?:has\s+been\s+)?(?:connected|disconnected)\b/gi, " ")
    .replace(/\s+/g, " ")
    // I trattini restano scritti come codice unicode: il carattere non compare nei sorgenti.
    .replace(/^[\s:\u2013\u2014-]+|[\s:\u2013\u2014-]+$/g, "")
    .trim();
  if (!out || /^(controller|gamepad|steam input|input device)$/i.test(out)) return "";
  return out;
}

function findControllerName(obj: any): string {
  const direct = firstHumanText(obj, [
    "controller_name", "controllerName", "device_name", "deviceName", "product_name", "productName",
    "input_device_name", "inputDeviceName", "friendly_name", "friendlyName", "controller.name", "device.name"
  ]);
  if (direct) return cleanControllerName(direct);

  const candidates = collectTextCandidates(obj);
  let best = "";
  let bestScore = -999;
  for (const candidate of candidates) {
    const path = candidate.path.toLowerCase();
    const value = candidate.value;
    const lower = value.toLowerCase();
    let score = 0;
    if (/(controller|gamepad|input|device)/.test(path)) score += 40;
    if (/(name|product|model|label|description|param|arg)/.test(path)) score += 35;
    if (/(xbox|dualsense|dualshock|steam controller|nintendo|switch|pro controller|8bitdo|gamepad)/i.test(value)) score += 60;
    if (/(connected|disconnected)/.test(lower)) score += 20;
    if (/^(connected|disconnected|controller connected|controller disconnected|controller status changed\.?|steam input)$/i.test(value)) score -= 120;
    if (/(game_name|app_name|title|message)/.test(path) && !/(controller|device|input)/.test(path)) score -= 25;
    const cleaned = cleanControllerName(value);
    if (!cleaned) score -= 100;
    if (score > bestScore && cleaned) { bestScore = score; best = cleaned; }
  }
  return bestScore >= 25 ? best : "";
}


function looksLikeSteamIdentifier(value: string): boolean {
  const v = String(value || "").trim();
  if (!v) return false;
  // Steam friend notifications can surface either SteamID64 or AccountID while
  // the persona cache is warming. Numeric IDs are never valid visible fallbacks.
  return /^\d{1,20}$/.test(v)
    || /^STEAM_[0-5]:[01]:\d+$/i.test(v)
    || /^\[U:1:\d+\]$/i.test(v);
}

function findFriendName(obj: any): string {
  const direct = firstHumanText(obj, [
    "friend_name", "friendName", "persona_name", "personaName", "player_name", "playerName",
    "friend.display_name", "friend.name", "persona.display_name", "persona.name", "sender_name"
  ]);
  if (direct && !looksLikeSteamIdentifier(direct)) return direct;

  const candidates = collectTextCandidates(obj);
  let best = "";
  let bestScore = -999;
  for (const candidate of candidates) {
    const path = candidate.path.toLowerCase();
    const value = candidate.value.trim();
    if (!value || looksLikeSteamIdentifier(value)) continue;
    let score = 0;
    if (/(friend|persona|player)/.test(path)) score += 55;
    if (/(steamid|steam_id|accountid|account_id)/.test(path)) score -= 220;
    if (/(name|display|nick)/.test(path)) score += 35;
    if (/(game_name|app_name|game\.name|app\.name)/.test(path)) score -= 100;
    if (/friend (?:in game|online)|friend status/i.test(value)) score -= 90;
    if (/\bis (?:now )?playing\b/i.test(value)) {
      const parsed = value.split(/\bis (?:now )?playing\b/i)[0]?.trim();
      if (parsed && !looksLikeSteamIdentifier(parsed)) return parsed;
    }
    if (value.length > 80) score -= 30;
    if (score > bestScore) { bestScore = score; best = value; }
  }
  return bestScore >= 45 ? best : "";
}

function stripMarkup(value: string): string {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function makeDisplayPayload(strTest: string, data: any, eventMeta: any): Record<string, unknown> {
  let raw = data || {};
  let serverBody: any = {};
  try {
    const body = raw?.item?.body_data;
    if (typeof body === "string" && body.trim()) serverBody = JSON.parse(body);
  } catch { /* keep empty */ }

  const merged = { ...serverBody, ...(raw && typeof raw === "object" ? raw : {}) };
  const kind = classifyNotification(strTest, merged);
  let title = "Steam notification";
  let body = "A new notification arrived.";
  let subtitle = "";
  let image = "";

  if (kind === "achievement") {
    title = firstText(merged, ["name", "display_name", "achievement_name", "title"]) || "Achievement unlocked";
    body = firstText(merged, ["description", "body", "text"]) || "Achievement unlocked";
    subtitle = firstText(merged, ["game_name", "app_name"]);
    image = firstText(merged, [
      "image_url", "imageUrl", "achievement_image_url", "achievementImageUrl", "achievement_icon_url", "unlocked_icon_url",
      "icon_url", "image", "strImage", "achievement.image_url", "achievement.imageUrl", "achievement.icon_url"
    ]);
  } else if (kind === "message") {
    title = firstText(merged, ["friend_name", "persona_name", "display_name", "sender_name", "title"]) || "New message";
    body = firstText(merged, ["message", "body", "text", "chat_message"]) || "You received a new Steam message.";
    subtitle = firstText(merged, ["game_name", "group_name"]);
    image = firstText(merged, ["avatar_url", "image_url"]);
  } else if (kind === "invite") {
    title = firstText(merged, ["title", "display_name", "game_name"]) || (strTest || "Invitation");
    body = firstText(merged, ["body", "message", "text", "description"]) || "You received a new invitation.";
    subtitle = firstText(merged, ["game_name", "app_name"]);
  } else if (kind === "friend") {
    const friendName = findFriendName(merged);
    const gameName = firstHumanText(merged, ["game_name", "app_name", "game.name", "app.name"]);
    image = firstText(merged, ["avatar_url", "avatarUrl", "avatar", "persona.avatar_url", "friend.avatar_url", "image_url"]);
    const friendBlob = `${String(strTest || "")} ${JSON.stringify(merged || {})}`.toLowerCase();
    const playing = Boolean(gameName) || contains(friendBlob, "friend in game", "is playing", "now playing");
    if (friendName && playing) {
      title = `${friendName} is now playing`;
      body = gameName || firstHumanText(merged, ["body", "message", "text"]) || "Playing a game";
    } else if (friendName) {
      title = friendName;
      body = firstHumanText(merged, ["body", "message", "text"]) || (contains(friendBlob, "online") ? "Friend is online" : "Friend status changed");
    } else {
      title = firstHumanText(merged, ["display_name", "title"]) || (strTest || "Friend status");
      body = gameName || firstHumanText(merged, ["body", "message", "text"]) || (strTest || "Friend status changed");
    }
  } else if (kind === "download") {
    title = strTest || "Download complete";
    body = firstText(merged, ["game_name", "app_name", "display_name", "title"]) || "Steam game";
    subtitle = "";
    image = firstText(merged, ["app_icon", "icon_url", "image_url", "game_icon"]);
  } else if (kind === "screenshot") {
    const testTitle = humanString(strTest);
    title = testTitle || firstHumanText(merged, ["display_name", "title"]) || "Screenshot saved";
    body = firstHumanText(merged, ["description", "body", "text"]) || "Saved to your Steam screenshots.";
    subtitle = firstHumanText(merged, ["game_name", "app_name"]);
    image = firstText(merged, ["image_url", "screenshot_url"]);
  } else if (kind === "controller") {
    let controllerBlob = "";
    try { controllerBlob = `${String(strTest || "")} ${JSON.stringify(merged || {})}`.toLowerCase(); } catch { controllerBlob = String(strTest || "").toLowerCase(); }
    const state = controllerConnectionState(merged, controllerBlob);
    const controllerName = findControllerName(merged);

    // Match Steam's native information hierarchy: controller name as the main
    // line, connection state as the secondary line. Do not surface generic
    // internal strings such as "Steam Input" or "Controller status has changed"
    // when the native connected/disconnected payload gives us a real state.
    title = controllerName || "Controller";
    if (state === "connected") body = "Controller connected";
    else if (state === "disconnected") body = "Controller disconnected";
    else {
      const nativeDetail = firstHumanText(merged, ["controller_message", "status_text", "statusText", "description", "body", "text"]);
      body = nativeDetail && !/(?:controller status (?:has )?changed|steam input)/i.test(nativeDetail)
        ? nativeDetail
        : "Controller status changed";
    }
  } else if (kind === "warning") {
    title = strTest || "Attention";
    body = firstText(merged, ["body", "message", "description", "title"]) || "Steam needs your attention.";
  } else if (kind === "community") {
    title = firstText(merged, ["title", "display_name", "game_name"]) || (strTest || "Steam Community");
    body = firstText(merged, ["body", "message", "text", "description"]) || "You have a new community notification.";
  } else {
    title = strTest || firstText(merged, ["title"]) || "Steam notification";
    body = firstText(merged, ["body", "message", "text", "description", "game_name"]) || "A Steam system notification arrived.";
  }

  return {
    kind,
    steam_type: Number(eventMeta?.eType ?? -1),
    steam_source: Number(eventMeta?.eSource ?? -1),
    steam_test_name: String(strTest || ""),
    steam_notification_id: String(eventMeta?.notificationID ?? eventMeta?.notification_id ?? ""),
    title: stripMarkup(String(title)).slice(0, 140),
    body: stripMarkup(String(body)).slice(0, 260),
    subtitle: stripMarkup(String(subtitle)).slice(0, 140),
    image: String(image || "").slice(0, 2048),
    appid: Number(merged?.appid ?? merged?.appId ?? 0) || 0,
    icon_hash: String(merged?.icon_hash || ""),
    achievement_id: String(merged?.achievement_id ?? merged?.achievementId ?? ""),
    raw: merged
  };
}
