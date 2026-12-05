"""Eternal Core 3.4.5: the settings of Core's launch screen (src/coreLaunchScreen.ts).

Core's launch screen replaces the Launch Curtain plugin (LoZazaMastro, MIT; see THIRD-PARTY-NOTICES.md, "Launch
Curtain"). Its settings are carried over once from Launch Curtain's own settings file: only the five keys below are
taken (mode, launch info, timeout and its seconds, exit delay). Nothing else in that file is copied, kept, logged or
sent anywhere; in particular its SteamGridDB key is never read into Core.
"""
import json
import os

SETTINGS_NAME = "core-launch-screen.json"
# The carry-over's marker (see core_notifications.MARKER_NAME): Launch Curtain's folder is put away only after it.
MARKER_NAME = ".core-launch-screen-migration.json"
LEGACY_FILES = (("data", "launch-curtain", "launch-curtain.json"),
                ("settings", "launch-curtain", "launch-curtain.json"))
TIMEOUT_MIN, TIMEOUT_MAX, TIMEOUT_DEFAULT = 5, 60, 50
DELAY_MIN, DELAY_MAX, DELAY_DEFAULT = 0.0, 10.0, 3.0


def defaults():
    return {"enabled": True, "launch_info": True, "timeout_enabled": False, "timeout_seconds": TIMEOUT_DEFAULT, "exit_delay_seconds": DELAY_DEFAULT}


def _number(value, low, high, fallback, integer=False):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    if number != number:
        return fallback
    number = max(low, min(high, number))
    return int(round(number)) if integer else round(number * 2) / 2.0


def normalize(raw):
    source = raw if isinstance(raw, dict) else {}
    out = defaults()
    out["enabled"] = source.get("enabled") is not False
    out["launch_info"] = source.get("launch_info") is not False
    out["timeout_enabled"] = source.get("timeout_enabled") is True
    out["timeout_seconds"] = _number(source.get("timeout_seconds"), TIMEOUT_MIN, TIMEOUT_MAX, TIMEOUT_DEFAULT, integer=True)
    out["exit_delay_seconds"] = _number(source.get("exit_delay_seconds"), DELAY_MIN, DELAY_MAX, DELAY_DEFAULT)
    if isinstance(source.get("imported_from"), str) and source["imported_from"]:
        out["imported_from"] = source["imported_from"]
    return out


def from_launch_curtain(raw):
    """Core's settings from Launch Curtain's: Modern and Classic both become Core's screen; Disabled stays off."""
    source = raw if isinstance(raw, dict) else {}
    mode = str(source.get("curtain_mode") or "").strip().lower()
    if mode not in ("modern", "classic", "off"):
        mode = "modern" if source.get("auto_mode", True) is not False else "off"
    return normalize({
        "enabled": mode != "off",
        # Launch Curtain hid the launch steps unless asked; Core keeps the user's choice.
        "launch_info": source.get("show_launch_info") is True,
        "timeout_enabled": source.get("timeout_enabled") is True,
        "timeout_seconds": source.get("curtain_timeout", TIMEOUT_DEFAULT),
        "exit_delay_seconds": source.get("game_settle_seconds", DELAY_DEFAULT),
        "imported_from": "launch-curtain",
    })


def read_launch_curtain(root):
    if not root:
        return None
    for parts in LEGACY_FILES:
        path = os.path.join(root, *parts)
        try:
            if os.path.isfile(path) and os.path.getsize(path) < 8 * 1024 * 1024:
                with open(path, "r", encoding="utf-8-sig") as handle:
                    data = json.load(handle)
                if isinstance(data, dict):
                    # Only the keys from_launch_curtain reads leave this function.
                    return {key: data[key] for key in ("curtain_mode", "auto_mode", "show_launch_info", "timeout_enabled", "curtain_timeout", "game_settle_seconds") if key in data}
        except (OSError, ValueError):
            continue
    return None


class CoreLaunchScreen:
    def __init__(self, settings_dir, homebrew_root, log=None):
        self.settings_dir = settings_dir
        self.homebrew_root = homebrew_root
        self.log = log or (lambda line: None)
        self.settings = None

    @property
    def path(self):
        return os.path.join(self.settings_dir, SETTINGS_NAME)

    def load(self):
        if self.settings is not None:
            return dict(self.settings)
        try:
            with open(self.path, "r", encoding="utf-8") as handle:
                data = json.load(handle)
        except (OSError, ValueError):
            data = None
        if isinstance(data, dict):
            self.settings = normalize(data)
        else:
            legacy = read_launch_curtain(self.homebrew_root)
            self.settings = from_launch_curtain(legacy) if legacy is not None else normalize({})
            self._write()
            self.log("Core launch screen: settings %s" % ("carried over from Launch Curtain" if legacy is not None else "created"))
        try:
            path = os.path.join(self.settings_dir, MARKER_NAME)
            if not os.path.isfile(path):
                os.makedirs(self.settings_dir, exist_ok=True)
                with open(path + ".tmp", "w", encoding="utf-8") as handle:
                    json.dump({"version": 1, "plugin": "core", "status": "done" if self.settings.get("imported_from") else "none"}, handle)
                os.replace(path + ".tmp", path)
        except OSError:
            pass
        return dict(self.settings)

    def save(self, patch):
        current = self.load()
        if isinstance(patch, dict):
            merged = dict(current)
            merged.update({key: value for key, value in patch.items() if key in ("enabled", "launch_info", "timeout_enabled", "timeout_seconds", "exit_delay_seconds")})
            self.settings = normalize(merged)
            self._write()
        return dict(self.settings)

    def _write(self):
        os.makedirs(self.settings_dir, exist_ok=True)
        temp = self.path + ".tmp"
        with open(temp, "w", encoding="utf-8") as handle:
            json.dump(self.settings, handle, indent=2)
        os.replace(temp, self.path)
