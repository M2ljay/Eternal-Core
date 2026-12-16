# Eternal Core 3.5.4, Core game settings (docs/eternal/GAME-SETTINGS.md). The pure half of the AMD and Lossless Scaling
# groups, standard library only (Decky's frozen Python): which Radeon controls the GPU supports, the per-game choices
# ("As it is" leaves a setting alone), what applying them at game start means for AMD's global driver settings and what
# is put back at the end (only values that still hold Core's), Lossless Scaling's main options as rows, and the rules
# for writing Lossless Scaling's Settings.xml safely (backup first, replace only if unchanged, never while it is being
# written). quick_settings/main.py runs them; tests/test_core_game_settings.py (driven from
# tests/core3504-gamesettings.test.mjs) checks them.

import os
import re

# ---------------------------------------------------------------- AMD (Radeon, through AMD's ADLX helper)

# The rows of the AMD group, in order. "tri": As it is / On / Off. "level": As it is / one of the values. The frame cap
# (Radeon Chill with min = max) is the Living room's frame cap row, stored by the agent; it is not in this list.
# ADLX exposes every one of these as a global (all-games) driver setting, not per application (IADLX3DSettingsServices
# takes the GPU, never an app), so Core applies them when the game starts and puts them back when it ends.
AMD_CONTROLS = [
    {"id": "rsr", "section": "rsr", "feature": "rsr", "kind": "tri"},
    {"id": "afmf", "section": "afmf", "feature": "afmf", "kind": "tri"},
    {"id": "antilag", "section": "antilag", "feature": "antilag", "kind": "tri"},
    {"id": "boost", "section": "boost", "feature": "boost", "kind": "tri"},
    {"id": "sharpening", "section": "sharpening", "feature": "sharpening", "kind": "tri"},
    {"id": "sharpening_value", "section": "sharpening", "feature": "sharpening_value", "kind": "level",
     "values": [20, 40, 60, 80, 100]},
    {"id": "enhanced_sync", "section": "enhanced_sync", "feature": "enhanced_sync", "kind": "tri"},
    # Wait for Vertical Refresh: modes 0 always off, 1 off unless the game asks, 2 on unless the game asks, 3 always
    # on (ADLX_WAIT_FOR_VERTICAL_REFRESH_MODE). Shown only when the helper reports it (amd/Program.cs since 3.5.4;
    # the helper binary must be rebuilt with amd/build_amd.bat for it to answer).
    {"id": "wfvr", "section": "wfvr", "feature": "wfvr", "kind": "level", "values": [0, 1, 2, 3]},
]
AMD_CONTROL_IDS = [control["id"] for control in AMD_CONTROLS]
_AMD_BY_ID = {control["id"]: control for control in AMD_CONTROLS}


def amd_available(status):
    """True when the helper answered for a Radeon GPU (the AMD group is hidden otherwise)."""
    return isinstance(status, dict) and bool(status.get("ok")) and bool(status.get("gpu"))


def amd_supported_controls(status):
    """The rows the GPU supports (ADLX IsSupported, as the helper reports it), in order."""
    if not amd_available(status):
        return []
    supported = []
    for control in AMD_CONTROLS:
        section = status.get(control["section"])
        if isinstance(section, dict) and section.get("supported") is True:
            supported.append(control["id"])
    return supported


def amd_valid_value(control_id, value):
    control = _AMD_BY_ID.get(control_id)
    if control is None:
        return False
    if value is None:
        return True
    if control["kind"] == "tri":
        return isinstance(value, bool)
    return type(value) is int and value in control["values"]


def amd_choices(stored):
    """The per-game choices Core made, {feature: value}; legacy profiles (before 3.5.4, no amd_chosen) answer {}."""
    if not isinstance(stored, dict):
        return {}
    chosen = stored.get("amd_chosen")
    settings = stored.get("amd_settings") if isinstance(stored.get("amd_settings"), dict) else {}
    if not isinstance(chosen, list):
        return {}
    return {feature: settings[feature] for feature in chosen if isinstance(feature, str) and feature in settings}


def amd_choose(stored, control_id, value):
    """(amd_settings, amd_chosen) after one row: a value records the choice, None goes back to "As it is"."""
    if not amd_valid_value(control_id, value):
        raise ValueError("bad AMD choice")
    stored = stored if isinstance(stored, dict) else {}
    settings = dict(stored.get("amd_settings") or {}) if isinstance(stored.get("amd_settings"), dict) else {}
    chosen = [item for item in (stored.get("amd_chosen") or []) if isinstance(item, str)] if isinstance(stored.get("amd_chosen"), list) else []
    feature = _AMD_BY_ID[control_id]["feature"]
    if value is None:
        chosen = [item for item in chosen if item != feature]
    else:
        settings[feature] = value
        if feature not in chosen:
            chosen.append(feature)
        # A strength is a choice to sharpen.
        if feature == "sharpening_value" and "sharpening" not in chosen:
            settings["sharpening"] = True
            chosen.append("sharpening")
    return settings, chosen


def amd_frame_cap(chosen, settings, limit):
    """The frame cap (Living room, Radeon Chill min = max) folded into the AMD choices."""
    chosen = [item for item in chosen if item not in ("chill", "chill_min", "chill_max")]
    settings = dict(settings)
    if limit is not None:
        settings.update({"chill": True, "chill_min": int(limit), "chill_max": int(limit)})
        chosen.extend(["chill", "chill_min", "chill_max"])
    return settings, chosen


def amd_activation_target(baseline, settings, chosen, normalize):
    """The driver state while the game runs: everything as it is (the baseline read at game start) except Core's
    choices. AMD's own pairings are applied by `normalize` (Chill turns Anti-Lag and Boost off, RSR turns Image
    Sharpening off)."""
    target = dict(baseline or {})
    for feature in chosen or []:
        if feature in (settings or {}):
            target[feature] = settings[feature]
    return normalize(target)


def amd_restore_target(baseline, applied, current, normalize):
    """What the game's end puts back: (target, restored, kept). A setting goes back to its value from before the game
    only while it still holds what Core set; one the user changed meanwhile (Adrenalin, Quick Access) stays as left. A
    value that cannot go back without changing one the user set (AMD's pairings) stays too."""
    baseline = baseline or {}
    applied = applied or {}
    current = current or {}
    plan = {}
    kept = []
    for feature, before in baseline.items():
        if feature not in applied or feature not in current:
            continue
        if current[feature] != applied[feature]:
            if before != current[feature]:
                kept.append(feature)
            continue
        if before != current[feature]:
            plan[feature] = before
    # One at a time: a value goes back only if AMD's pairings leave it, and everything else, as it is.
    accepted = {}
    for feature in sorted(plan):
        trial = dict(current)
        trial.update(accepted)
        trial[feature] = plan[feature]
        normalized = normalize(trial)
        expected = dict(current)
        expected.update(accepted)
        expected[feature] = plan[feature]
        if all(normalized.get(key) == value for key, value in expected.items()):
            accepted[feature] = plan[feature]
        else:
            kept.append(feature)
    target = dict(current)
    target.update(accepted)
    return normalize(target), sorted(accepted), sorted(set(kept))


def amd_view(stored, status):
    """The AMD group's answer: available, the supported rows and each row's choice (None = As it is) and the driver's
    value now."""
    supported = amd_supported_controls(status)
    choices = amd_choices(stored)
    rows = []
    for control_id in supported:
        control = _AMD_BY_ID[control_id]
        section = status.get(control["section"]) if isinstance(status, dict) else {}
        now = None
        if isinstance(section, dict):
            if control_id == "sharpening_value":
                now = section.get("value")
            elif control_id == "wfvr":
                now = section.get("mode")
            else:
                now = section.get("enabled")
        row = {"id": control_id, "kind": control["kind"], "choice": choices.get(control["feature"]), "now": now}
        if control["kind"] == "level":
            row["values"] = list(control["values"])
        rows.append(row)
    return {"available": amd_available(status), "rows": rows, "legacy": isinstance(stored, dict) and bool(stored.get("amd_auto_enabled"))
            and not isinstance(stored.get("amd_chosen"), list)}


# ---------------------------------------------------------------- Lossless Scaling (THS, LosslessScaling.exe)

# The main options as rows (keys of quick settings' own Lossless profile, written to Settings.xml's elements by
# LS_SETTING_ELEMENTS in main.py). "values" is the order a press steps through.
LS_ROWS = [
    {"id": "scaling_type", "values": ["Off", "LS1", "FSR", "NIS", "SGSR", "Integer", "NearestNeighbor"]},
    {"id": "scaling_mode", "values": ["Auto", "Custom"]},
    {"id": "scale_factor", "values": [1.25, 1.5, 1.75, 2.0, 2.5, 3.0], "when": ("scaling_mode", "Custom")},
    {"id": "frame_generation", "values": ["Off", "LSFG1", "LSFG2", "LSFG3"]},
    {"id": "lsfg2_mode", "values": ["X2", "X3", "X4"], "when": ("frame_generation", "LSFG2")},
    {"id": "lsfg3_multiplier", "values": [2, 3, 4], "when": ("frame_generation", "LSFG3")},
    {"id": "lsfg_flow_scale", "values": [25, 50, 75, 100], "when": ("frame_generation", "LSFG3")},
    {"id": "sharpness", "values": [0, 2, 4, 5, 6, 8, 10]},
    {"id": "capture_api", "values": ["DXGI", "WGC", "GDI"]},
]
LS_ROW_IDS = [row["id"] for row in LS_ROWS]
_LS_BY_ID = {row["id"]: row for row in LS_ROWS}


def ls_rows(settings):
    """The rows shown for these settings (a row with "when" only while its parent has that value)."""
    settings = settings if isinstance(settings, dict) else {}
    rows = []
    for row in LS_ROWS:
        when = row.get("when")
        if when and settings.get(when[0]) != when[1]:
            continue
        rows.append({"id": row["id"], "value": settings.get(row["id"]), "values": list(row["values"])})
    return rows


def ls_valid(row_id, value):
    row = _LS_BY_ID.get(row_id)
    if row is None or isinstance(value, bool):
        return False
    return any(value == allowed and type(value) is type(allowed) or (isinstance(allowed, float) and type(value) in (int, float) and float(value) == allowed)
               for allowed in row["values"])


def ls_apply(settings, row_id, value):
    if not ls_valid(row_id, value):
        raise ValueError("bad Lossless Scaling option")
    result = dict(settings or {})
    result[row_id] = float(value) if row_id == "scale_factor" else value
    if row_id == "lsfg3_multiplier":
        result["lsfg3_mode"] = "FIXED"
    return result


def ls_lsfg_multiplier(profile):
    """3.5.6: the frame-generation multiplier a per-game Lossless Scaling profile turns on, as Core's performance overlay
    shows it ("2x".."4x"), or "" when the profile is off, generates no frames, or runs LSFG 3's adaptive mode (no fixed
    multiplier to show). Never guessed: an unknown value is no pill."""
    if not isinstance(profile, dict) or profile.get("auto_enabled") is not True:
        return ""
    settings = profile.get("settings") if isinstance(profile.get("settings"), dict) else {}
    generation = settings.get("frame_generation")
    if generation == "LSFG1":
        return "2x"
    if generation == "LSFG2":
        mode = settings.get("lsfg2_mode", "X2")
        return {"X2": "2x", "X3": "3x", "X4": "4x"}.get(mode, "")
    if generation == "LSFG3":
        if settings.get("lsfg3_mode", "FIXED") != "FIXED":
            return ""
        value = settings.get("lsfg3_multiplier", 2)
        return f"{value}x" if isinstance(value, int) and not isinstance(value, bool) and 2 <= value <= 20 else ""
    return ""



# ---------------------------------------------------------------- 3.5.7: Lossless Scaling in game (Quick Access > Core)

# The multiplier a press steps through, per frame generation: (the profile's key, its values, the value as a pill).
LS_QUICK_STEPS = {
    "LSFG2": ("lsfg2_mode", ["X2", "X3", "X4"], {"X2": "2x", "X3": "3x", "X4": "4x"}),
    "LSFG3": ("lsfg3_multiplier", [2, 3, 4], {2: "2x", 3: "3x", 4: "4x"}),
}
# Added input latency: no real source exists (see GAME-SETTINGS.md "Added latency"). Nothing is estimated; the answer's
# latencyMs stays None and nothing is shown until a source that measures it is wired here.
LS_LATENCY_SOURCE = None


def ls_quick_view(app_id, found, profile, ui="unknown", latency_ms=None):
    """The in-game row's answer for a running game: on/off (the game's profile), the frame generation, the multiplier
    shown and the ones a press steps through, the overlay's pill, whether Lossless Scaling's own window was found on
    screen ("hidden": it was, and Core hid it; "none"; "unknown": not looked at, or not Windows)."""
    profile = profile if isinstance(profile, dict) else {}
    settings = profile.get("settings") if isinstance(profile.get("settings"), dict) else {}
    generation = settings.get("frame_generation") if settings.get("frame_generation") in ("Off", "LSFG1", "LSFG2", "LSFG3") else "Off"
    multipliers, multiplier = [], ""
    if generation == "LSFG1":
        multiplier = "2x"
    elif generation in LS_QUICK_STEPS:
        key, values, shown = LS_QUICK_STEPS[generation]
        multipliers = [shown[value] for value in values]
        if generation != "LSFG3" or settings.get("lsfg3_mode", "FIXED") == "FIXED":
            multiplier = shown.get(settings.get(key, values[0]), "")
    on = bool(found) and profile.get("auto_enabled") is True
    return {
        "appId": app_id, "found": bool(found), "on": on, "generation": generation, "multiplier": multiplier,
        "multipliers": multipliers, "pill": ls_lsfg_multiplier(profile) if found else "",
        "ui": ui if ui in ("none", "hidden", "unknown") else "unknown",
        "latencyMs": latency_ms if LS_LATENCY_SOURCE is not None and isinstance(latency_ms, (int, float)) and not isinstance(latency_ms, bool) else None,
        "ok": True,
    }


def parse_ls_quick(request):
    """{appId, on: bool} or {appId, multiplier: "2x".."4x"}. Answers (app_id, "on", bool) or (app_id, "multiplier", "3x"),
    or None."""
    if not isinstance(request, dict) or not valid_app_id(request.get("appId")):
        return None
    keys = set(request) - {"appId"}
    if keys == {"on"} and type(request["on"]) is bool:
        return request["appId"], "on", request["on"]
    if keys == {"multiplier"} and request["multiplier"] in ("2x", "3x", "4x"):
        return request["appId"], "multiplier", request["multiplier"]
    return None


def ls_quick_multiplier(settings, multiplier):
    """The (row, value) a multiplier asks of this profile's frame generation, or None when it has no such choice (LSFG 1,
    Off, or a multiplier the generation does not offer)."""
    settings = settings if isinstance(settings, dict) else {}
    step = LS_QUICK_STEPS.get(settings.get("frame_generation"))
    if step is None:
        return None
    key, values, shown = step
    for value in values:
        if shown[value] == multiplier:
            return key, value
    return None


# Lossless Scaling's own window (its settings window, LosslessScaling.exe) must never show while Core drives it. Its
# scaled output is a click-through layered window (WS_EX_LAYERED | WS_EX_TRANSPARENT; Core's own Lossless core draws it
# with the class "LosslessScaling"): that one is the game's picture and stays. Any other visible, sizable top-level window
# of LosslessScaling.exe is its own window, and Core hides it (ShowWindow SW_HIDE; nothing is clicked or typed into it).
WS_EX_TRANSPARENT = 0x20
WS_EX_LAYERED = 0x80000
# 3.5.8 (the SoulCalibur III freeze, 15 Dec 20:59): an output window (the picture Lossless Scaling draws over the game) is
# topmost, never activated and has no caption; 3.5.7 hid any visible window that was not both layered and transparent,
# which can be the output of Lossless Scaling's own scaling (a flip-model window cannot be layered). Only a captioned,
# activatable, not topmost window is its settings window.
WS_EX_TOPMOST = 0x8
WS_EX_TOOLWINDOW = 0x80
WS_EX_NOACTIVATE = 0x08000000
WS_CAPTION = 0x00C00000


def ls_is_output(window):
    """Whether a window of Lossless Scaling (or Core's own Lossless core) is its scaled output."""
    if not isinstance(window, dict):
        return False
    if window.get("cls") == "LosslessScaling":
        return True
    exstyle = window.get("exstyle") if isinstance(window.get("exstyle"), int) else 0
    if exstyle & WS_EX_TRANSPARENT and exstyle & WS_EX_LAYERED:
        return True
    return bool(exstyle & (WS_EX_TOPMOST | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW))


def ls_output_windows(windows):
    """The handles of the visible scaled outputs, from the same records as ls_own_windows."""
    return [window["hwnd"] for window in (windows if isinstance(windows, list) else [])
            if isinstance(window, dict) and window.get("visible") and isinstance(window.get("hwnd"), int) and ls_is_output(window)]


def ls_windows_line(windows):
    """One log line for the state of Lossless Scaling's windows (never a title)."""
    items = [w for w in (windows if isinstance(windows, list) else []) if isinstance(w, dict)]
    if not items:
        return "no window"
    def one(w):
        exstyle = w.get("exstyle") if isinstance(w.get("exstyle"), int) else 0
        bits = [str(w.get("cls") or "?")[:32], "visible" if w.get("visible") else "hidden", "output" if ls_is_output(w) else "settings"]
        if exstyle & WS_EX_TOPMOST:
            bits.append("topmost")
        if w.get("hung"):
            bits.append("NOT RESPONDING")
        if w.get("pid"):
            bits.append("pid %d" % int(w["pid"]))
        return "%dx%d %s" % (int(w.get("width") or 0), int(w.get("height") or 0), " ".join(bits))
    return "; ".join(one(w) for w in items[:6])


# 3.5.8: Lossless Scaling scaling, or an output on screen, with no game running for LS_NO_GAME_GRACE seconds is stopped.
LS_NO_GAME_GRACE = 3.0


def ls_no_game_verdict(running_app_id, active, outputs, no_game_since, now, grace=LS_NO_GAME_GRACE):
    """"ok" (a game runs, or nothing is scaling), "wait" (no game for less than `grace`) or "stop"."""
    if int(running_app_id or 0) > 0:
        return "ok"
    if not active and not outputs:
        return "ok"
    if no_game_since is None or now is None or now - no_game_since < grace:
        return "wait"
    return "stop"


def ls_own_windows(windows):
    """The handles of Lossless Scaling's own windows on screen, from {hwnd, visible, cls, exstyle, width, height}."""
    found = []
    for window in windows if isinstance(windows, list) else []:
        if not isinstance(window, dict) or not window.get("visible"):
            continue
        if ls_is_output(window):
            continue
        # 3.5.8: with the style known, only a captioned window is the settings window.
        style = window.get("style")
        if isinstance(style, int) and (style & WS_CAPTION) != WS_CAPTION:
            continue
        exstyle = window.get("exstyle") if isinstance(window.get("exstyle"), int) else 0
        if exstyle & WS_EX_TRANSPARENT and exstyle & WS_EX_LAYERED:
            continue
        if int(window.get("width") or 0) < 120 or int(window.get("height") or 0) < 80:
            continue
        if isinstance(window.get("hwnd"), int):
            found.append(window["hwnd"])
    return found


# Settings.xml writes. Lossless Scaling writes its file itself (on every change in its window and when it closes), so
# Core: (1) never writes while the file changed within LS_QUIET_SECONDS (Lossless Scaling may be mid-write), (2) re-reads
# the file just before replacing it and gives up if it is no longer what Core read (Lossless Scaling's own change wins),
# (3) copies the file to a backup next to it first (the newest LS_BACKUPS kept).
LS_QUIET_SECONDS = 2.0
LS_BACKUPS = 5
LS_BACKUP_PATTERN = re.compile(r"^Settings\.xml\.core-backup-\d{8}-\d{6}$")


def ls_write_verdict(read_text, current_text, modified_at, now):
    """'ok', 'busy' (changed too recently: maybe mid-write) or 'changed' (not what Core read)."""
    if modified_at is not None and now is not None and 0 <= now - modified_at < LS_QUIET_SECONDS:
        return "busy"
    if current_text != read_text:
        return "changed"
    if not read_text or "</GameProfiles>" not in read_text and "<Profile" not in read_text:
        return "changed"
    return "ok"


def ls_backups_to_drop(names):
    """Core's own backups beyond the newest LS_BACKUPS (names only; never another file)."""
    ours = sorted(name for name in names if LS_BACKUP_PATTERN.match(name))
    return ours[:-LS_BACKUPS] if len(ours) > LS_BACKUPS else []


def ls_backup_name(stamp):
    return "Settings.xml.core-backup-" + stamp


# ---------------------------------------------------------------- requests from the page (main.py relays)

def valid_app_id(value):
    return type(value) is int and 0 < value <= 0xFFFFFFFF


def parse_amd_request(request):
    """{appId, control, value}: value None = As it is. Answers (app_id, control, value) or None."""
    if not isinstance(request, dict) or set(request) - {"appId", "control", "value"} or "control" not in request:
        return None
    if not valid_app_id(request.get("appId")) or request.get("control") not in AMD_CONTROL_IDS:
        return None
    value = request.get("value")
    if not amd_valid_value(request["control"], value):
        return None
    return request["appId"], request["control"], value


def parse_ls_request(request):
    """{appId, option, value}. Answers (app_id, option, value) or None."""
    if not isinstance(request, dict) or set(request) - {"appId", "option", "value"}:
        return None
    if not valid_app_id(request.get("appId")) or request.get("option") not in LS_ROW_IDS:
        return None
    if not ls_valid(request["option"], request.get("value")):
        return None
    return request["appId"], request["option"], request["value"]


def safe_remove(path):
    try:
        os.remove(path)
        return True
    except OSError:
        return False
