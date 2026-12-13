"""Eternal Core 3.4.5: Core's own notifications (src/coreNotify.ts, helper/core_toast.ps1, helper/core_volume_overlay.ps1).

Folded in from Playhub Notifications 1.3.1 (main.py), Copyright (c) 2026 LoZazaMastro, MIT licence (see
THIRD-PARTY-NOTICES.md, "Playhub Notifications"). Kept from upstream: one toast window at a time from a queue, the
WPF renderer run as a hidden, non-activating, click-through window from a temporary payload file (-File, never an
encoded command), the volume monitor as one long-running helper with a pid file, and the per-category durations.
Changed for Core: one look (Core's), Steam's own sounds (no sound files), settings in Core's settings folder, and a
one-time carry-over from the standalone plugin's own settings file (only its known keys are kept; nothing else in that
file is read into Core's settings, logged or sent anywhere).
"""
import hashlib
import json
import os
import queue
import re
import subprocess
import sys
import tempfile
import threading
import urllib.parse
import urllib.request

KINDS = ("achievement", "message", "invite", "friend", "download", "screenshot", "controller", "warning", "system", "community")
POSITIONS = ("bottom-right", "bottom-center", "bottom-left", "top-right", "top-center", "top-left")
DEFAULT_DURATION_MS = 5000
MIN_DURATION_MS = 2000
MAX_DURATION_MS = 12000
SETTINGS_NAME = "core-notifications.json"
# The carry-over's marker beside it: the agent puts the standalone plugin's folder away only once it says "done" (copied)
# or "none" (nothing to copy). GamingMode.Services/PluginRetirement.cs, FoldedPluginRetirement.
MARKER_NAME = ".core-notifications-migration.json"
# The standalone plugin's settings file, under homebrew (its data folder; older builds kept it under settings).
LEGACY_FILES = (("data", "playhub-notifications", "playhub-notifications.json"),
                ("settings", "playhub-notifications", "playhub-notifications.json"))
# Images a toast may fetch: Steam's own CDNs, and (3.5.1) RetroAchievements' public badge host for the RetroAchievements
# unlocks The Collector's bridge hands Core (no key, no query: core_toast's safe_image_url refuses anything else).
IMAGE_HOSTS = re.compile(r"^(?:(?:[a-z0-9-]+\.)*(?:steamstatic\.com|steampowered\.com|steamcommunity\.com|akamaihd\.net|steamusercontent\.com)|media\.retroachievements\.org)$", re.I)
IMAGE_MAX = 2 * 1024 * 1024


# 3.4.12 (3.4.11 tour 71: toasts bottom centre over Home's cover row, Settings > Notifications showing "Bottom centre"):
# the standalone plugin's own default place. A carried-over "bottom-center" is that default, not a choice made in Core,
# so it gives way to Core's default (bottom right) until the user picks a place in Core (`position_chosen`).
STANDALONE_DEFAULT_POSITION = "bottom-center"
# 3.5.1 (Mark V toast spec): Bottom center is Core's default place. A place the user never picked in Core (the old
# bottom-right default, or the standalone plugin's default) moves there; a place picked in Core (`position_chosen`), or a
# non-default place carried over from the standalone plugin, is kept.
DEFAULT_POSITION = "bottom-center"

# 3.5.1 (Mark V, one toast system): what the toast window may draw. The frontend decides (src/coreToastStyle.ts); these
# allow-lists are the window's side of the contract, and anything else falls back to the tone the kind implies.
TONES = ("core", "download", "jarvis", "achievement", "hardcore", "mastery", "controller", "controller-off")
TIERS = ("progress", "standard", "rare", "ultra", "mastered")
# Controller pictures are product photos: never in the repository or a release. Core reads them on the PC from
# %APPDATA%\GamingMode\controllers\<name>.png, only for these names, and the toast window draws a glyph otherwise.
CONTROLLER_ART = ("dualsense", "xbox", "steam", "pro3", "n64", "gamecube", "wiimote", "arcade")
CONTROLLER_ART_MAX = 2 * 1024 * 1024
# The share of the screen's width a Steam panel covers (Quick Access with its rail on the right, the Steam menu on the
# left): the toast stays in the rest, a centred toast re-centred there (3.4.6's step-in, 3.5.1's re-centring).
PANEL_SHARE = {"right": 0.26, "left": 0.18}


def defaults():
    return {"enabled": True, "position": DEFAULT_POSITION,
            "duration_by_kind": {kind: DEFAULT_DURATION_MS for kind in KINDS},
            "visible_kinds": {kind: True for kind in KINDS},
            "sounds": True, "volume_overlay": True, "auto_screenshot": False}


def _duration(value):
    try:
        number = int(round(float(value) / 500.0) * 500)
    except (TypeError, ValueError):
        return DEFAULT_DURATION_MS
    return max(MIN_DURATION_MS, min(MAX_DURATION_MS, number))


def normalize(raw):
    source = raw if isinstance(raw, dict) else {}
    out = defaults()
    out["enabled"] = source.get("enabled") is not False
    if source.get("position") in POSITIONS:
        out["position"] = source["position"]
    durations = source.get("duration_by_kind") if isinstance(source.get("duration_by_kind"), dict) else {}
    visible = source.get("visible_kinds") if isinstance(source.get("visible_kinds"), dict) else {}
    for kind in KINDS:
        if kind in durations:
            out["duration_by_kind"][kind] = _duration(durations[kind])
        out["visible_kinds"][kind] = visible.get(kind) is not False
    out["sounds"] = source.get("sounds") is not False
    out["volume_overlay"] = source.get("volume_overlay") is not False
    out["auto_screenshot"] = source.get("auto_screenshot") is True
    if isinstance(source.get("imported_from"), str) and source["imported_from"]:
        out["imported_from"] = source["imported_from"]
    if source.get("position_chosen") is True:
        out["position_chosen"] = True
    elif not (out.get("imported_from") == "standalone" and out["position"] != STANDALONE_DEFAULT_POSITION):
        out["position"] = DEFAULT_POSITION
    return out


def from_standalone(raw):
    """Core's settings from the standalone plugin's (settings_version 1 or 2). Its theme has no place in Core."""
    source = raw if isinstance(raw, dict) else {}
    legacy = source.get("duration_ms", DEFAULT_DURATION_MS)
    by_kind = source.get("duration_by_kind") if isinstance(source.get("duration_by_kind"), dict) else {}
    visible = source.get("visible_kinds") if isinstance(source.get("visible_kinds"), dict) else {}
    try:
        sound_volume = int(source.get("sound_volume", 72))
    except (TypeError, ValueError):
        sound_volume = 72
    return normalize({
        "enabled": source.get("enabled") is not False,
        "position": source.get("position"),
        "duration_by_kind": {kind: by_kind.get(kind, legacy) for kind in KINDS},
        "visible_kinds": {kind: visible.get(kind) is not False for kind in KINDS},
        "sounds": sound_volume > 0,
        "volume_overlay": source.get("volume_overlay_enabled") is not False,
        "imported_from": "standalone",
    })


def write_marker(folder, name, status):
    """Writes settings\\<Core>\\<name> once ({"status": "done" | "none"}); an existing marker stays."""
    path = os.path.join(folder, name)
    if os.path.isfile(path):
        return False
    os.makedirs(folder, exist_ok=True)
    temp = path + ".tmp"
    with open(temp, "w", encoding="utf-8") as handle:
        json.dump({"version": 1, "plugin": "core", "status": status}, handle)
    os.replace(temp, path)
    return True


def homebrew_root(plugin_dir):
    """homebrew\\ from homebrew\\plugins\\<Core's folder>; None when Core is not installed under a plugins folder."""
    plugins = os.path.dirname(os.path.abspath(plugin_dir))
    return os.path.dirname(plugins) if os.path.basename(plugins).lower() == "plugins" else None


def read_standalone(root):
    """The standalone plugin's settings, or None. Reads only that plugin's own settings JSON."""
    if not root:
        return None
    for parts in LEGACY_FILES:
        path = os.path.join(root, *parts)
        try:
            if os.path.isfile(path) and os.path.getsize(path) < 256 * 1024:
                with open(path, "r", encoding="utf-8-sig") as handle:
                    data = json.load(handle)
                if isinstance(data, dict):
                    return data
        except (OSError, ValueError):
            continue
    return None


def safe_image_url(url):
    try:
        parts = urllib.parse.urlsplit(str(url or ""))
    except ValueError:
        return ""
    if parts.scheme != "https" or parts.username or parts.password or parts.port not in (None, 443):
        return ""
    return url if IMAGE_HOSTS.match(parts.hostname or "") else ""


def clean_text(value, limit):
    text = re.sub(r"<[^>]+>", " ", str(value or ""))
    return re.sub(r"\s+", " ", text).strip()[:limit]


def toast_tone(data, kind, title):
    """The toast's tone: the frontend's when it is one of TONES, else the one its kind and title imply."""
    tone = data.get("tone")
    if tone in TONES:
        return tone
    if data.get("nova") is True:
        return "mastery"
    if kind in ("achievement", "download"):
        return kind
    if kind == "controller":
        return "controller-off" if "disconnect" in str(data.get("body") or "").lower() else "controller"
    if re.match(r"^jarvis(\s|$|\u00b7)", title or "", re.I):
        return "jarvis"
    return "core"


def toast_lane(avoid):
    """The part of the screen's width a toast may use, as shares (left, right): all of it, or what a Steam panel leaves."""
    if avoid == "right":
        return 0.0, round(1.0 - PANEL_SHARE["right"], 4)
    if avoid == "left":
        return PANEL_SHARE["left"], 1.0
    return 0.0, 1.0


def controller_image(name, appdata=None):
    """%APPDATA%\\GamingMode\\controllers\\<name>.png when *name* is allowed and the file is a small PNG, else ""."""
    if name not in CONTROLLER_ART:
        return ""
    root = appdata if appdata is not None else os.environ.get("APPDATA", "")
    if not root:
        return ""
    folder = os.path.join(root, "GamingMode", "controllers")
    path = os.path.join(folder, name + ".png")
    try:
        if os.path.islink(path) or not os.path.isfile(path) or os.path.getsize(path) > CONTROLLER_ART_MAX:
            return ""
        if os.path.dirname(os.path.realpath(path)) != os.path.realpath(folder):
            return ""
        with open(path, "rb") as handle:
            if handle.read(8) != b"\x89PNG\r\n\x1a\n":
                return ""
    except OSError:
        return ""
    return path


class CoreNotifications:
    def __init__(self, settings_dir, plugin_dir, run_dir=None, log=None, powershell=None):
        self.settings_dir = settings_dir
        self.plugin_dir = plugin_dir
        self.run_dir = run_dir or os.path.join(settings_dir, "core-notifications")
        self.log = log or (lambda line: None)
        self.powershell = powershell or os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
        self.settings = None
        self.active = False
        self._queue = queue.Queue(maxsize=24)
        self._worker = None
        self._volume = None
        self._lock = threading.Lock()

    # ---- settings ----
    @property
    def path(self):
        return os.path.join(self.settings_dir, SETTINGS_NAME)

    def load(self):
        if self.settings is not None:
            return dict(self.settings)
        data = None
        try:
            with open(self.path, "r", encoding="utf-8") as handle:
                data = json.load(handle)
        except (OSError, ValueError):
            data = None
        if isinstance(data, dict):
            self.settings = normalize(data)
        else:
            legacy = read_standalone(homebrew_root(self.plugin_dir))
            self.settings = from_standalone(legacy) if legacy is not None else normalize({})
            self._write()
            self.log("Core notifications: settings %s" % ("carried over from the standalone plugin" if legacy is not None else "created"))
        try:
            write_marker(self.settings_dir, MARKER_NAME, "done" if self.settings.get("imported_from") else "none")
        except OSError:
            pass
        return dict(self.settings)

    def save(self, patch):
        current = self.load()
        if isinstance(patch, dict):
            merged = dict(current)
            for key, value in patch.items():
                if key in ("duration_by_kind", "visible_kinds") and isinstance(value, dict):
                    merged[key] = {**current[key], **value}
                elif key in ("enabled", "position", "sounds", "volume_overlay", "auto_screenshot"):
                    merged[key] = value
                    if key == "position":
                        merged["position_chosen"] = True
            self.settings = normalize(merged)
            self._write()
            self._sync_volume()
        return dict(self.settings)

    def _write(self):
        os.makedirs(self.settings_dir, exist_ok=True)
        temp = self.path + ".tmp"
        with open(temp, "w", encoding="utf-8") as handle:
            json.dump(self.settings, handle, indent=2)
        os.replace(temp, self.path)

    # ---- toasts ----
    def item(self, payload):
        """The toast window's payload for one notification, or None when it is not shown."""
        settings = self.load()
        data = payload if isinstance(payload, dict) else {}
        kind = data.get("kind") if data.get("kind") in KINDS else "system"
        if not data.get("preview") and (not settings["enabled"] or not settings["visible_kinds"].get(kind, True)):
            return None
        # 3.4.6 (queue 1): "avoid" names the side a Steam panel covers right now (Quick Access on the right, the Steam
        # menu on the left); a toast placed on that side keeps its corner and steps in past the panel (helper/core_toast.ps1).
        avoid = data.get("avoid") if data.get("avoid") in ("left", "right") else ""
        title = clean_text(data.get("title"), 140) or "Steam"
        tone = toast_tone(data, kind, title)
        lane = toast_lane(avoid)
        try:
            points = int(data.get("points") or 0)
        except (TypeError, ValueError):
            points = 0
        return {"kind": kind, "title": title, "body": clean_text(data.get("body"), 260),
                "subtitle": clean_text(data.get("subtitle"), 140), "image_url": safe_image_url(data.get("image")),
                "position": settings["position"], "duration_ms": settings["duration_by_kind"].get(kind, DEFAULT_DURATION_MS),
                "avoid": avoid,
                # 3.4.25 (AE3, Nova): a game's 100 % or a RetroAchievements Mastery (the frontend decides,
                # coreMotion3425.ts withNova3425); 3.5.1 draws it as the Infinity mastery toast.
                "nova": data.get("nova") is True or tone == "mastery",
                # 3.5.1 (Mark V, one toast system): the tone's accent and icon, the rarity tier, the kicker line above
                # the title, the HARDCORE badge, the points, the controller's picture, and the lane a panel leaves.
                "tone": tone, "tier": data.get("tier") if data.get("tier") in TIERS else "",
                "kicker": clean_text(data.get("kicker"), 60), "badge": clean_text(data.get("badge"), 16),
                "points": points if 0 < points <= 1000 else 0,
                "image_path": controller_image(data.get("controller")) if tone in ("controller", "controller-off") else "",
                "lane_left": lane[0], "lane_right": lane[1]}

    def emit(self, payload):
        item = self.item(payload)
        if item is None:
            return {"ok": True, "shown": False}
        if not self.active and not (isinstance(payload, dict) and payload.get("preview")):
            return {"ok": True, "shown": False}
        if sys.platform != "win32":
            return {"ok": False, "shown": False}
        try:
            self._queue.put_nowait(item)
        except queue.Full:
            return {"ok": True, "shown": False}
        self._ensure_worker()
        return {"ok": True, "shown": True}

    # 3.4.26 (AR1): the "Screenshot saved" toast for Core's own screenshot outside games (main.py core_screenshot). The
    # picture is the agent's small JPEG of the shot, kept in Core's toast folder (never the user's file): the four newest
    # are kept, older ones removed. Answers "shown", "hidden" (the user hid screenshot toasts or turned them off) or
    # "inactive" (Core does not draw toasts now; the frontend then uses Steam's toast).
    SHOT_PREFIX = "shot-"
    SHOT_KEEP = 4

    def save_shot_thumb(self, data):
        if not isinstance(data, (bytes, bytearray)) or not 3 < len(data) <= 96 * 1024 or data[:3] != b"\xff\xd8\xff":
            return ""
        try:
            os.makedirs(self.run_dir, exist_ok=True)
            handle, path = tempfile.mkstemp(prefix=self.SHOT_PREFIX, suffix=".jpg", dir=self.run_dir)
            with os.fdopen(handle, "wb") as stream:
                stream.write(data)
            shots = sorted((entry for entry in os.scandir(self.run_dir) if entry.name.startswith(self.SHOT_PREFIX) and entry.name.endswith(".jpg")),
                           key=lambda entry: entry.stat().st_mtime, reverse=True)
            for old in shots[self.SHOT_KEEP:]:
                if os.path.normcase(old.path) != os.path.normcase(path):
                    try:
                        os.remove(old.path)
                    except OSError:
                        pass
            return path
        except OSError:
            return ""

    def _own_shot(self, path):
        if not isinstance(path, str) or not path:
            return False
        folder = os.path.normcase(os.path.realpath(self.run_dir))
        real = os.path.normcase(os.path.realpath(path))
        name = os.path.basename(real)
        return os.path.dirname(real) == folder and name.startswith(self.SHOT_PREFIX) and name.endswith(".jpg") and os.path.isfile(real)

    def emit_screenshot(self, title, body, image_path=""):
        settings = self.load()
        if not self.active:
            return "inactive"
        if not settings["enabled"] or not settings["visible_kinds"].get("screenshot", True):
            return "hidden"
        if sys.platform != "win32":
            return "inactive"
        item = {"kind": "screenshot", "title": clean_text(title, 140) or "Core", "body": clean_text(body, 260), "subtitle": "",
                "image_url": "", "image_path": image_path if self._own_shot(image_path) else "",
                "position": settings["position"], "duration_ms": settings["duration_by_kind"].get("screenshot", DEFAULT_DURATION_MS),
                "avoid": "", "nova": False, "tone": "core", "tier": "", "kicker": "", "badge": "", "points": 0,
                "lane_left": 0.0, "lane_right": 1.0}
        try:
            self._queue.put_nowait(item)
        except queue.Full:
            return "hidden"
        self._ensure_worker()
        return "shown"

    def _ensure_worker(self):
        with self._lock:
            if self._worker is None or not self._worker.is_alive():
                self._worker = threading.Thread(target=self._run, name="core-notifications", daemon=True)
                self._worker.start()

    def _run(self):
        while True:
            try:
                item = self._queue.get(timeout=30)
            except queue.Empty:
                return
            try:
                self._show(item)
            except Exception as error:  # A toast that cannot be shown never stops the next one.
                self.log("Core notifications: a toast could not be shown (%s)" % type(error).__name__)

    def _image(self, url):
        if not url:
            return ""
        os.makedirs(self.run_dir, exist_ok=True)
        target = os.path.join(self.run_dir, "art-" + hashlib.sha1(url.encode("utf-8")).hexdigest()[:16])
        if os.path.isfile(target):
            return target
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "Core"})
            with urllib.request.urlopen(request, timeout=3) as response:
                data = response.read(IMAGE_MAX + 1)
            if len(data) > IMAGE_MAX or not (data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n"):
                return ""
            with open(target, "wb") as handle:
                handle.write(data)
            return target
        except Exception:
            return ""

    def _show(self, item):
        script = os.path.join(self.plugin_dir, "quick_settings", "helper", "core_toast.ps1")
        if not os.path.isfile(script):
            return
        payload = dict(item)
        # 3.4.26 (AR1): a screenshot toast's picture is already a local file in run_dir (emit_screenshot checked it).
        # 3.5.1: a controller toast's picture is the PC's own file (controller_image checked it), read where it is.
        local = payload.pop("image_path", "")
        url = payload.pop("image_url", "")
        if local and payload.get("tone") in ("controller", "controller-off") and local == controller_image(os.path.splitext(os.path.basename(local))[0]):
            payload["image"] = local
        else:
            payload["image"] = local if local and self._own_shot(local) else self._image(url)
        os.makedirs(self.run_dir, exist_ok=True)
        handle, path = tempfile.mkstemp(prefix="toast-", suffix=".json", dir=self.run_dir)
        try:
            with os.fdopen(handle, "w", encoding="utf-8") as stream:
                json.dump(payload, stream, ensure_ascii=False)
            subprocess.run([self.powershell, "-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                            "-WindowStyle", "Hidden", "-STA", "-File", script, "-PayloadPath", path],
                           cwd=os.path.dirname(script), timeout=item["duration_ms"] / 1000.0 + 15,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except subprocess.TimeoutExpired:
            self.log("Core notifications: a toast window outlived its time")
        finally:
            try:
                os.remove(path)
            except OSError:
                pass

    # ---- Core active or standing down; the volume helper follows ----
    def set_active(self, active):
        self.active = active is True
        self._sync_volume()
        return {"active": self.active, "volume": self._volume is not None and self._volume.poll() is None}

    def _sync_volume(self):
        settings = self.load()
        wanted = self.active and settings["enabled"] and settings["volume_overlay"] and sys.platform == "win32"
        if wanted:
            self._start_volume()
        else:
            self.stop_volume()

    def _start_volume(self):
        if self._volume is not None and self._volume.poll() is None:
            return
        script = os.path.join(self.plugin_dir, "quick_settings", "helper", "core_volume_overlay.ps1")
        if not os.path.isfile(script):
            return
        try:
            self._volume = subprocess.Popen([self.powershell, "-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                                             "-WindowStyle", "Hidden", "-STA", "-File", script, "-SettingsPath", self.path, "-ParentPid", str(os.getpid())],
                                            cwd=os.path.dirname(script), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except OSError:
            self._volume = None

    def stop_volume(self):
        process, self._volume = self._volume, None
        if process is None or process.poll() is not None:
            return
        try:
            process.terminate()
            process.wait(timeout=1.0)
        except Exception:
            try:
                process.kill()
            except Exception:
                pass
