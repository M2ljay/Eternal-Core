"""Eternal Core, Mark IV safety net: the Core check's backend half (docs/eternal/SAFETY-NET.md, src/coreCheck.ts).

After every Core update (when nobody is using the PC) and on demand from Core Dashboard > System > Advanced, the plugin
checks Core on its own: the agent, the plugin's heartbeat, Home, Quick Access and its Core tab, a launch of Core's own
no-op game and the way back. Each step's screenshot is kept like the UI Tour's, one folder per run:

    %APPDATA%\\GamingMode\\diagnostics\\core-check-<core version>-<yyyyMMdd-HHmmss>\\<nn>-<step>.png
                                                                     \\report.json

This module holds the names, the report's shape and pruning (the last CHECK_KEEP runs, never the newest). Standard
library only; pure apart from the folder it is handed (tests/test_core_check.py).
"""

import json
import os
import re
import time

CHECK_KEEP = 3
CHECK_PREFIX = "core-check-"
CHECK_FOLDER = re.compile(r"^core-check-(\d{1,3}\.\d{1,3}\.\d{1,4})-(\d{8})-(\d{6})(?:-(\d{1,3}))?$")
VERSION = re.compile(r"^\d{1,3}\.\d{1,3}\.\d{1,4}$")
REPORT_NAME = "report.json"
# The steps the check reports, in order (CoreSafetyGate.StepKeys in Shared/CoreSafetyGate.cs).
STEP_KEYS = ("agent", "heartbeat", "home", "quick-access", "core-tab", "game-launch", "game-return", "restore")
TRIGGERS = ("update", "manual")
REASON_MAX = 160


def safe_version(version):
    text = str(version or "").strip()
    return text if VERSION.match(text) else "0.0.0"


def folder_name(version, now=None):
    stamp = time.strftime("%Y%m%d-%H%M%S", time.localtime(now if now is not None else time.time()))
    return "%s%s-%s" % (CHECK_PREFIX, safe_version(version), stamp)


def valid_run(name):
    return isinstance(name, str) and len(name) <= 48 and bool(CHECK_FOLDER.match(name))


def step_stem(index, key):
    """<nn>-<step>: the order the check took its screenshots in."""
    if key not in STEP_KEYS:
        raise ValueError("bad step")
    number = int(index)
    if number < 0 or number > 99:
        raise ValueError("bad step index")
    return "%02d-%s" % (number, key)


def start_run(diagnostics, version, now=None):
    """Creates the run's folder (a -2, -3... suffix within the same second). Answers its name."""
    os.makedirs(diagnostics, exist_ok=True)
    base = folder_name(version, now)
    name, count = base, 2
    while True:
        try:
            os.mkdir(os.path.join(diagnostics, name))
            return name
        except FileExistsError:
            if count >= 1000:
                raise
            name = "%s-%d" % (base, count)
            count += 1


def list_runs(diagnostics):
    """Every run folder, oldest first (by its stamp)."""
    try:
        names = os.listdir(diagnostics)
    except OSError:
        return []
    out = []
    for name in names:
        match = CHECK_FOLDER.match(name)
        path = os.path.join(diagnostics, name)
        if not match or os.path.islink(path) or not os.path.isdir(path):
            continue
        out.append(((match.group(2), match.group(3), int(match.group(4) or 1)), name))
    out.sort()
    return [name for _, name in out]


def prune(diagnostics, keep=CHECK_KEEP):
    """Removes all but the newest `keep` runs (at least one: never the newest). Answers the names removed."""
    runs = list_runs(diagnostics)
    doomed = runs[:-max(1, int(keep))] if len(runs) > max(1, int(keep)) else []
    removed = []
    for name in doomed:
        folder = os.path.join(diagnostics, name)
        try:
            for entry in os.listdir(folder):
                path = os.path.join(folder, entry)
                if os.path.isfile(path) and not os.path.islink(path):
                    os.remove(path)
            os.rmdir(folder)
            removed.append(name)
        except OSError:
            pass
    return removed


def _text(value, limit=REASON_MAX):
    text = re.sub(r"[\x00-\x1f\x7f]", " ", str(value or "")).strip()
    return text[:limit]


def clean_report(report, version, trigger):
    """The report as the frontend sent it, reduced to known steps and short plain text. A step that is missing counts as
    not run; the check passes only when every step ran and passed, and it was not interrupted."""
    source = report if isinstance(report, dict) else {}
    steps = []
    seen = set()
    for item in source.get("steps") or []:
        if not isinstance(item, dict) or item.get("key") not in STEP_KEYS or item.get("key") in seen:
            continue
        seen.add(item["key"])
        png = item.get("png")
        steps.append({
            "key": item["key"],
            "ok": item.get("ok") is True,
            "reason": _text(item.get("reason")) or None,
            "png": png if isinstance(png, str) and re.match(r"^\d{2}-[a-z-]{1,20}\.png$", png) else None,
            "ms": max(0, min(10 ** 7, int(item.get("ms") or 0))) if isinstance(item.get("ms"), (int, float)) else 0,
        })
    order = {key: index for index, key in enumerate(STEP_KEYS)}
    steps.sort(key=lambda step: order[step["key"]])
    interrupted = source.get("interrupted") is True
    failed = [step["key"] for step in steps if not step["ok"]] + [key for key in STEP_KEYS if key not in seen and not interrupted]
    return {
        "kind": "core-check",
        "version": safe_version(version),
        "trigger": trigger if trigger in TRIGGERS else "manual",
        "at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "interrupted": interrupted,
        "interruptedBy": _text(source.get("interruptedBy"), 40) or None,
        "ok": not interrupted and not failed,
        "failed": failed,
        "steps": steps,
    }


def write_report(diagnostics, run, report):
    if not valid_run(run):
        raise ValueError("bad run")
    folder = os.path.join(diagnostics, run)
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, REPORT_NAME)
    temporary = path + ".tmp"
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    os.replace(temporary, path)
    return path


def result_query(report, run):
    """The agent's POST /core/smoke/result query for a finished, uninterrupted check."""
    return {
        "ok": "1" if report.get("ok") else "0",
        "failed": ",".join(report.get("failed") or []),
        "trigger": report.get("trigger") or "manual",
        "run": run if valid_run(run) else "",
    }
