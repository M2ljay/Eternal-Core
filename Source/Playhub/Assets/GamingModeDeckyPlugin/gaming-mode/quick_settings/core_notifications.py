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
# Images a toast may fetch: Steam's own CDNs only.
IMAGE_HOSTS = re.compile(r"^(?:[a-z0-9-]+\.)*(?:steamstatic\.com|steampowered\.com|steamcommunity\.com|akamaihd\.net|steamusercontent\.com)$", re.I)
IMAGE_MAX = 2 * 1024 * 1024


# 3.4.12 (3.4.11 tour 71: toasts bottom centre over Home's cover row, Settings > Notifications showing "Bottom centre"):
# the standalone plugin's own default place. A carried-over "bottom-center" is that default, not a choice made in Core,
# so it gives way to Core's default (bottom right) until the user picks a place in Core (`position_chosen`).
STANDALONE_DEFAULT_POSITION = "bottom-center"


def defaults():
    return {"enabled": True, "position": "bottom-right",
            "duration_by_kind": {kind: DEFAULT_DURATION_MS for kind in KINDS},
            "visible_kinds": {kind: True for kind in KINDS},
            "sounds": True, "volume_overlay": True}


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
    if isinstance(source.get("imported_from"), str) and source["imported_from"]:
        out["imported_from"] = source["imported_from"]
    if source.get("position_chosen") is True:
        out["position_chosen"] = True
    elif out.get("imported_from") == "standalone" and out["position"] == STANDALONE_DEFAULT_POSITION:
        out["position"] = defaults()["position"]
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
                elif key in ("enabled", "position", "sounds", "volume_overlay"):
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
        return {"kind": kind, "title": clean_text(data.get("title"), 140) or "Steam", "body": clean_text(data.get("body"), 260),
                "subtitle": clean_text(data.get("subtitle"), 140), "image_url": safe_image_url(data.get("image")),
                "position": settings["position"], "duration_ms": settings["duration_by_kind"].get(kind, DEFAULT_DURATION_MS),
                "avoid": avoid,
                # 3.4.25 (AE3, Gold Nova): a game's 100 % or a RetroAchievements Mastery (the frontend decides,
                # coreMotion3425.ts withNova3425); the toast window draws it in gold.
                "nova": data.get("nova") is True}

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
        payload["image"] = self._image(payload.pop("image_url", ""))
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
