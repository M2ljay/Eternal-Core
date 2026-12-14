# Eternal Core 3.5.5 (Mark V milestone 2, "Foundations"; docs/eternal/CORE-UI.md "3.5.5 foundations"): the files Core's
# plugin keeps for two checks it runs on its own, beside the agent's settings in %APPDATA%\GamingMode.
#
# core-smoke.json   the update check after every update of Core (the full setup or a smaller update of Core's plugin):
#                   which Core and plugin it ran on, each step's status and a short reason. Written once per build; the
#                   agent reads it for Health's "After the update" row (Shared/CoreFoundations.cs CoreUpdateSmoke).
# steam-lab.json    the Steam beta check after every Steam client update: the last run (what changed against the last
#                   good one) and the last good run's names (class map keys Core relies on, selector targets, routes and
#                   checks that passed). Names only, never a hashed class, a path or anything typed by the user. Health's
#                   "Steam beta check" row reads `last` (Shared/CoreFoundations.cs SteamLab).
#
# Everything written is validated here first, to the same rules the agent applies when it reads it back, so a file this
# module writes is always one the agent believes. Imports: Decky's frozen stdlib only (tests/decky_frozen_stdlib.txt).
import json
import os
import re

SMOKE = "core-smoke.json"
LAB = "steam-lab.json"
SEEN = "core-version-seen.json"
FORMAT = 1
STEPS = ("agent", "routes", "plugin", "core-ui", "home", "quick-access", "boot-cue", "plugins", "frame-counter", "backup")
STATUSES = ("ok", "failed", "skipped", "warning")
KINDS = ("full", "component", "install")
LAB_KINDS = ("maps", "keys", "targets", "checks", "routes")
MAX_NAMES = 40
MAX_GOOD_NAMES = 2000

_VERSION = re.compile(r"^\d{1,5}\.\d{1,5}\.\d{1,5}$")
_STEAM_VERSION = re.compile(r"^[0-9][0-9.]{0,23}$")
_BRANCH = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")
_NAME = re.compile(r"^[A-Za-z0-9_.:/-]{1,96}$")
_STAMP = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,7})?(Z|[+-]\d{2}:\d{2})$")


def _read(path, maximum):
    try:
        if not os.path.isfile(path) or os.path.getsize(path) > maximum:
            return None
        with open(path, "r", encoding="utf-8") as handle:
            return json.load(handle)
    except (OSError, ValueError):
        return None


def _write(path, value):
    folder = os.path.dirname(path)
    os.makedirs(folder, exist_ok=True)
    temp = path + ".tmp"
    with open(temp, "w", encoding="utf-8") as handle:
        json.dump(value, handle, ensure_ascii=True, separators=(",", ":"))
    os.replace(temp, path)


def _line(value, maximum=160):
    if not isinstance(value, str):
        return None
    text = "".join(ch for ch in value if ch >= " " and ch != "\x7f").strip()
    return text[:maximum] or None


def _version(value):
    return value if isinstance(value, str) and _VERSION.match(value) else None


# ---- The update check ----

def smoke_due(folder, version, plugin):
    """Whether this build (Core `version`, Core's plugin `plugin`) still owes its update check, and the Core version it
    came from: the last checked one, else the last version Core's plugin saw start (core-version-seen.json), else None (a
    new install). {"due": bool, "from": version or None, "build": "version/plugin"}."""
    version, plugin = _version(version), _version(plugin)
    if not version or not plugin or version == "0.0.0":
        return {"due": False, "from": None, "build": None}
    build = version + "/" + plugin
    last = _read(os.path.join(folder, SMOKE), 65536)
    last = last if isinstance(last, dict) else {}
    last_build = (_version(last.get("version")) or "") + "/" + (_version(last.get("plugin")) or "")
    previous = _version(last.get("version"))
    if previous is None:
        seen = _read(os.path.join(folder, SEEN), 4096)
        candidate = _version(seen.get("version")) if isinstance(seen, dict) else None
        previous = candidate if candidate and candidate != version else None
    return {"due": last_build != build, "from": previous, "build": build}


def clean_smoke(report):
    """The report as the agent will read it, or None when it does not follow the rules (a verdict that disagrees with its
    steps included)."""
    if not isinstance(report, dict):
        return None
    version, plugin, kind = _version(report.get("version")), _version(report.get("plugin")), report.get("kind")
    at = report.get("at")
    if not version or not plugin or kind not in KINDS or not isinstance(at, str) or not _STAMP.match(at):
        return None
    steps, seen = [], set()
    raw = report.get("steps")
    if not isinstance(raw, list) or len(raw) > len(STEPS):
        return None
    for item in raw:
        if not isinstance(item, dict) or item.get("key") not in STEPS or item.get("status") not in STATUSES or item["key"] in seen:
            return None
        seen.add(item["key"])
        step = {"key": item["key"], "status": item["status"]}
        reason = _line(item.get("reason"))
        if reason:
            step["reason"] = reason
        steps.append(step)
    ok = report.get("ok")
    if type(ok) is not bool or ok == any(step["status"] == "failed" for step in steps):
        return None
    ms = report.get("ms")
    ms = max(0, min(600000, int(ms))) if isinstance(ms, (int, float)) and not isinstance(ms, bool) else 0
    return {"format": FORMAT, "version": version, "plugin": plugin, "from": _version(report.get("from")), "kind": kind, "at": at,
            "ok": ok, "ms": ms, "undoOffered": report.get("undoOffered") is True, "steps": steps}


def save_smoke(folder, report):
    clean = clean_smoke(report)
    if clean is None:
        return {"ok": False, "error": "invalid"}
    _write(os.path.join(folder, SMOKE), clean)
    return {"ok": True}


def read_smoke(folder):
    return clean_smoke(_read(os.path.join(folder, SMOKE), 65536))


# ---- The Steam beta check ----

def _names(value, maximum=MAX_NAMES):
    out = []
    if isinstance(value, list):
        for item in value:
            if isinstance(item, str) and _NAME.match(item) and item not in out:
                out.append(item)
                if len(out) >= maximum:
                    break
    return out


def _steam(record):
    version = record.get("steamVersion")
    branch = record.get("branch")
    if version is not None and (not isinstance(version, str) or not _STEAM_VERSION.match(version)):
        return None
    if not isinstance(branch, str) or not _BRANCH.match(branch):
        return None
    at = record.get("at")
    if not isinstance(at, str) or not _STAMP.match(at):
        return None
    return {"steamVersion": version, "branch": branch, "at": at}


def clean_lab(record):
    """steam-lab.json as the agent will read it, or None."""
    if not isinstance(record, dict) or not isinstance(record.get("last"), dict):
        return None
    last = record["last"]
    head = _steam(last)
    if head is None or type(last.get("ok")) is not bool:
        return None
    changes = last.get("changes") if isinstance(last.get("changes"), dict) else {}
    changes = {kind: _names(changes.get(kind)) for kind in LAB_KINDS}
    count = sum(len(names) for names in changes.values())
    if last["ok"] != (count == 0):
        return None
    def number(value, top):
        return max(0, min(top, int(value))) if isinstance(value, (int, float)) and not isinstance(value, bool) else 0
    baseline = last.get("baseline")
    out_last = dict(head, ok=last["ok"], maps=number(last.get("maps"), 999), targets=number(last.get("targets"), 9999), changes=changes)
    if isinstance(baseline, str) and _STEAM_VERSION.match(baseline):
        out_last["baseline"] = baseline
    out = {"format": FORMAT, "last": out_last}
    good = record.get("good")
    if isinstance(good, dict):
        good_head = _steam(good)
        snapshot = good.get("snapshot") if isinstance(good.get("snapshot"), dict) else None
        if good_head is not None and snapshot is not None:
            out["good"] = dict(good_head, snapshot={kind: _names(snapshot.get(kind), MAX_GOOD_NAMES) for kind in ("maps", "keys", "targets", "checks", "routes")})
    return out


def save_lab(folder, record):
    clean = clean_lab(record)
    if clean is None:
        return {"ok": False, "error": "invalid"}
    _write(os.path.join(folder, LAB), clean)
    return {"ok": True}


def read_lab(folder):
    return clean_lab(_read(os.path.join(folder, LAB), 262144))


def export_class_maps(diagnostics, steam_version, maps, captured_at):
    """3.5.5 (Steam test lab, docs/eternal/CORE-UI.md): the key names of Steam's class maps Core resolved on this client,
    in the format of tests/fixtures/steam-class-maps.json, written to diagnostics\\steam-lab\\steam-class-maps-<version>.json
    so a recorded snapshot can be added to the repository and diffed in CI. Names only."""
    if not isinstance(maps, dict) or not isinstance(steam_version, str) or not _STEAM_VERSION.match(steam_version):
        return {"ok": False, "error": "invalid"}
    out = {}
    for name, keys in list(maps.items())[:64]:
        if isinstance(name, str) and re.match(r"^[a-z]{2,32}$", name):
            out[name] = {"client": steam_version, "partial": False, "source": "Core's Steam beta check", "keys": sorted(_names(keys, 4000))}
    if not out:
        return {"ok": False, "error": "empty"}
    path = os.path.join(diagnostics, "steam-lab", "steam-class-maps-" + steam_version + ".json")
    _write(path, {"_about": "Key names of Steam class maps read by Core's Steam beta check on Big Picture (names only).", "capturedAt": _line(captured_at, 40), "maps": out})
    return {"ok": True, "file": os.path.basename(path)}
