# Eternal Core (Mark IV form): the boot sequence's hand-off between the Gaming Mode agent and Core's plugin
# (docs/eternal/CORE-UI.md, "Boot sequence (Mark IV)").
#
# The agent draws the sequence's first moments (the stars and the spark) before Big Picture exists and writes
# %APPDATA%\GamingMode\core-boot-cue.json (BootHandoff.cs):
#   {"kind": "boot" | "wake", "id": "<unique>", "at": <unix ms>, "state": "prelude" | "handedOff" | "skipped",
#    "reducedMotion": bool}
# Core's plugin reads it here and plays the rest over Big Picture (from the same frame), or Core's wake beat. The plugin
# only reads: it never writes or deletes the file. A cue is fresh for BOOT_FRESH_MS (boot) or WAKE_FRESH_MS (wake).
import json
import os

CUE_NAME = "core-boot-cue.json"
BOOT_FRESH_MS = 180000
WAKE_FRESH_MS = 30000
_STATES = ("prelude", "handedOff", "skipped")


def read_cue(folder, now_ms, maximum=4096):
    """The agent's current cue as {kind, id, state, ageMs, reducedMotion}, or None when absent, stale or malformed."""
    if not folder:
        return None
    path = os.path.join(folder, CUE_NAME)
    try:
        if os.path.getsize(path) > maximum:
            return None
        with open(path, "r", encoding="utf-8-sig") as handle:
            data = json.load(handle)
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict):
        return None
    kind, cue_id, state, at = data.get("kind"), data.get("id"), data.get("state"), data.get("at")
    if kind not in ("boot", "wake") or state not in _STATES or not isinstance(cue_id, str) or not 0 < len(cue_id) <= 64:
        return None
    if isinstance(at, bool) or not isinstance(at, (int, float)):
        return None
    age = now_ms - at
    if age < -5000 or age > (BOOT_FRESH_MS if kind == "boot" else WAKE_FRESH_MS):
        return None
    out = {"kind": kind, "id": cue_id, "state": state, "ageMs": max(0, int(age)), "reducedMotion": data.get("reducedMotion") is True}
    # Eternal Core 3.5.5 (item 7): the agent rewrites the cue at its hand-off, so the file's time is when it handed off.
    # The baseline's "hand-off" was the moment the plugin first read "handedOff" (the plugin's own load, 3.8 s later
    # on the 13 Dec boot); handedOffAgeMs lets it count the agent's hand-off itself.
    if state == "handedOff":
        try:
            changed = now_ms - os.path.getmtime(path) * 1000
        except OSError:
            changed = None
        if changed is not None and 0 <= changed <= age + 1000:
            out["handedOffAgeMs"] = int(changed)
    return out
