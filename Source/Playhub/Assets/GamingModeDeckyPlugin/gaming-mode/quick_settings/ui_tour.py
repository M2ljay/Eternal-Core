"""Eternal Core: the UI Tour's backend half (docs/eternal/CORE-UI.md, "UI Tour").

Quick Access > Core > System > Run UI Tour walks Core's pages on its own (src/coreUiTour.ts) and saves, per page, the
Core UI snapshot's JSON and the agent's screenshot into one folder per run:

    %APPDATA%\\GamingMode\\diagnostics\\ui-tour-<core version>-<yyyyMMdd-HHmmss>\\<nn>-<page key>.png / .json
                                                                         \\index.json

This module holds everything that is not I/O with Steam or the agent: the folder and file names, pruning (the last
TOUR_KEEP runs, never the newest), the DOM structure shape and the image difference of a page, the classifier
(Unchanged / Changed / New / Failed) against the newest previous run, and the index. Standard library only; pure apart
from the folder it is handed (tests/test_ui_tour.py drives it in a temporary folder).
"""

import base64
import hashlib
import json
import os
import re
import time

TOUR_KEEP = 3
TOUR_PREFIX = "ui-tour-"
TOUR_FOLDER = re.compile(r"^ui-tour-(\d{1,3}\.\d{1,3}\.\d{1,4})-(\d{8})-(\d{6})(?:-(\d{1,3}))?$")
PAGE_KEY = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
PAGE_KEY_MAX = 48
VERSION = re.compile(r"^\d{1,3}\.\d{1,3}\.\d{1,4}$")
PAGE_JSON_MAX = 2 * 1024 * 1024 + 64 * 1024
PAGES_MAX = 400  # 3.4.18 (V23): a scrolled page adds up to SCROLL_MAX_CAPTURES - 1 captures

# The grey picture the agent folds each screenshot into (DiagnosticScreenshotName.Thumbnail): 64 x 36 bytes.
THUMB_WIDTH = 64
THUMB_HEIGHT = 36

# A page is Changed when either measure passes its threshold:
# - image: the share of the (blurred) grey picture's pixels whose brightness moved by more than PIXEL_DELTA of 255.
#   A 3 x 3 blur first, so a one-pixel shift of an edge or the Starfield's moving stars do not count; 2% of the picture
#   is about a tile's worth on a 4K screen.
# - structure: how far the page's element shape (per surface, per depth, per tag: how many) moved, 0 to 1. Steam's
#   hashed class names are not part of it (they change with every Steam build), nor are labels or text.
IMAGE_THRESHOLD = 0.02
PIXEL_DELTA = 24
DOM_THRESHOLD = 0.12

# 3.4.3: "skipped": a page the tour chose not to capture (a Quick Access tab that is not on Core's rail), with its reason.
STATUSES = ("unchanged", "changed", "new", "failed", "skipped")


def safe_version(version):
    text = str(version or "").strip()
    return text if VERSION.match(text) else "0.0.0"


def slug(text, fallback="page"):
    """A page key: lower case, ASCII letters and digits, single dashes, at most PAGE_KEY_MAX characters."""
    # Standard library only, and no unicodedata (a separate module Decky's Windows Python may lack): the frontend
    # strips accents before a key reaches here (coreUiTour.ts, tourKey).
    value = re.sub(r"[^a-z0-9]+", "-", str(text or "").lower()).strip("-")
    value = value[:PAGE_KEY_MAX].strip("-")
    return value or fallback


def valid_key(key):
    return isinstance(key, str) and 0 < len(key) <= PAGE_KEY_MAX and bool(PAGE_KEY.match(key))


def folder_name(version, now=None):
    stamp = time.strftime("%Y%m%d-%H%M%S", time.localtime(now if now is not None else time.time()))
    return "%s%s-%s" % (TOUR_PREFIX, safe_version(version), stamp)


SCROLL_KEYS = ("steps", "avgMs", "maxMs", "slow", "outOfView", "jumps", "unreached", "unreachedLabels", "captures", "reachedEnd")
# 3.4.21 (Y0): the frame timing a walk measured (coreUiTour.ts TourPerf), kept per page and summed up for the Library.
PERF_NUMBERS = ("ms", "frames", "medianMs", "p95Ms", "over33", "longestMs", "longTasks", "longTaskMs", "mutationsPerS", "addedPerS",
                "classPerS", "stylePerS", "coreMsPerS", "longTaskCoreMs", "longTaskOtherMs")


def _number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value == value and abs(value) < 1e9


def clean_perf(value):
    """A walk's perf numbers as stored: known numbers only, the long tasks' top attributions and Core's counters
    (name: perS, msPerS), all bounded. None when there is nothing usable."""
    if not isinstance(value, dict):
        return None
    out = {key: value[key] for key in PERF_NUMBERS if _number(value.get(key))}
    by = value.get("longTaskBy")
    if isinstance(by, list):
        out["longTaskBy"] = [str(item)[:80] for item in by[:3]]
    # 3.4.22 (Z1): Core's handlers inside the long tasks ("cover-edge 120 ms").
    core_by = value.get("longTaskCoreBy")
    if isinstance(core_by, list):
        out["longTaskCoreBy"] = [str(item)[:60] for item in core_by[:4]]
    core = value.get("core")
    if isinstance(core, dict):
        kept = {}
        # 3.5.4 (item 4): the 60 costliest counters (3.5.3 kept the first 30 in the order they arrived; the pass's parts are
        # each counted on their own now).
        ordered = sorted(core.items(), key=lambda item: -(item[1].get("msPerS", 0) if isinstance(item[1], dict) and _number(item[1].get("msPerS")) else 0))
        for name, counter in ordered[:60]:
            if isinstance(counter, dict):
                kept[str(name)[:40]] = {key: counter[key] for key in ("perS", "msPerS") if _number(counter.get(key))}
        out["core"] = kept
    return out or None


def library_perf(pages):
    """The Library's walks in one summary: each walk (a tab, its captures `library-x`, `library-x-2`, ...) counts once,
    by its capture with the most frames (the numbers are the walk's so far). None when no Library walk measured frames.
    Answers the numbers and the line the results show."""
    walks = {}
    for page in pages or []:
        key = str(page.get("key") or "")
        perf = page.get("perf")
        if not key.startswith("library") or not isinstance(perf, dict) or not perf.get("frames"):
            continue
        base = re.sub(r"-\d+$", "", key)
        if base not in walks or perf.get("frames", 0) > walks[base].get("frames", 0):
            walks[base] = perf
    if not walks:
        return None
    medians = sorted(perf.get("medianMs", 0) for perf in walks.values())
    worst = max(walks.items(), key=lambda item: item[1].get("p95Ms", 0))
    total = {
        "tabs": len(walks),
        "frames": sum(perf.get("frames", 0) for perf in walks.values()),
        "medianMs": medians[len(medians) // 2],
        "worstP95Ms": worst[1].get("p95Ms", 0),
        "worstTab": worst[0],
        "over33": sum(perf.get("over33", 0) for perf in walks.values()),
        "longestMs": max(perf.get("longestMs", 0) for perf in walks.values()),
        "longTasks": sum(perf.get("longTasks", 0) for perf in walks.values()),
        "longTaskMs": sum(perf.get("longTaskMs", 0) for perf in walks.values()),
        "coreMsPerS": max(perf.get("coreMsPerS", 0) for perf in walks.values()),
    }
    total["line"] = ("Library scroll ({tabs} tabs, {frames} frames): median {medianMs} ms, worst p95 {worstP95Ms} ms ({worstTab}), "
                     "{over33} frames over 33 ms, longest {longestMs} ms; {longTasks} long tasks ({longTaskMs} ms); Core up to {coreMsPerS} ms/s").format(**total)
    top = library_top_costs(pages)
    total["coreTop"] = top["items"]
    total["coreTopLine"] = top["line"]
    total["line"] += ". " + top["line"]
    return total


def _leaf_costs(core):
    """3.5.4 (item 4): a window's leaf costs: every counter but the pass's umbrella ("ui-pass", "ui-pass:*"), plus the part
    of "ui-pass" its parts ("pass-*" but the idle catch-up, "has-marks") do not account for, as "ui-pass (rest)". The same
    rule as core3504.ts leafCosts."""
    out = []
    parts = 0.0
    for name, counter in (core or {}).items():
        ms = counter.get("msPerS", 0) if isinstance(counter, dict) and _number(counter.get("msPerS")) else 0
        if name == "ui-pass" or name.startswith("ui-pass:"):
            continue
        if (name.startswith("pass-") and name != "pass-library-idle") or name == "has-marks":
            parts += ms
        out.append((name, ms))
    whole = (core or {}).get("ui-pass")
    whole = whole.get("msPerS", 0) if isinstance(whole, dict) and _number(whole.get("msPerS")) else 0
    rest = round(whole - parts, 1)
    if rest > 0:
        out.append(("ui-pass (rest)", rest))
    return out


def library_top_costs(pages, top=3):
    """3.5.4 (item 4): Core's three largest costs during the Library scroll, each at its worst Library window (ms/s), and
    the line naming them (core3504.ts libraryTopCosts)."""
    best = {}
    for page in pages or []:
        key = str(page.get("key") or "")
        perf = page.get("perf")
        if not key.startswith("library") or not isinstance(perf, dict) or not isinstance(perf.get("core"), dict):
            continue
        for name, ms in _leaf_costs(perf["core"]):
            if name not in best or ms > best[name][0]:
                best[name] = (ms, key)
    items = sorted(((name, ms, key) for name, (ms, key) in best.items() if ms > 0), key=lambda item: -item[1])[:top]
    if not items:
        return {"items": [], "line": "Core's top costs during the Library scroll: none measured"}
    words = ", ".join("{} {} ms/s ({})".format(name, ms, re.sub(r"-\d+$", "", key)) for name, ms, key in items)
    return {"items": [{"name": name, "msPerS": ms, "where": key} for name, ms, key in items],
            "line": "Core's top costs during the Library scroll: " + words}


# 3.5.2 (speed): what loading Core cost the session the tour ran in (coreLoadCost.ts LoadCost), kept in index.json.
LOAD_NUMBERS = ("moduleMs", "readyMs", "startMs", "settledMs", "deferred", "deferredMs", "firstMs", "firstMsPerS", "longTasks", "longTaskMs")


def clean_load_cost(value):
    """The load cost as stored: known numbers, the five slowest hooks, whether the ten-second window had closed, and the
    line the results show. None when there is nothing usable."""
    if not isinstance(value, dict):
        return None
    out = {key: value[key] for key in LOAD_NUMBERS if _number(value.get(key))}
    if "readyMs" not in out:
        return None
    slowest = value.get("slowest")
    if isinstance(slowest, list):
        out["slowest"] = [str(item)[:60] for item in slowest[:5]]
    out["complete"] = value.get("complete") is True
    settled = (", settled at %.1f s (%d deferred, %d ms)" % (out["settledMs"] / 1000.0, out.get("deferred", 0), round(out.get("deferredMs", 0)))
               if "settledMs" in out else "")
    out["line"] = "Load cost: ready in %d ms (module %d, start %d)%s; first 10 s: Core %s ms/s, %d long tasks (%d ms)%s" % (
        round(out["readyMs"]), round(out.get("moduleMs", 0)), round(out.get("startMs", 0)), settled, out.get("firstMsPerS", 0),
        out.get("longTasks", 0), out.get("longTaskMs", 0), "" if out["complete"] else " (window still open)")
    return out


# ---- 3.5.7 (HDR palette, docs/eternal/CORE-UI.md "HDR palette (3.5.7)"): Play's colour in captured pixels ----
# A capture's snapshot may carry `hdrProbe` (src/core3507HdrRuntime.ts tourColourProbe): rectangles of the screen in
# physical pixels (Steam's Play, the ROM's Play, Core's crimson swatch over a game) and the HDR state. The agent's
# screenshot answers each rectangle's median colour (ScreenColourProbe); finish_run compares Steam's Play with the ROM's
# (out of a game) and the in-game swatch with the ROM's Play (else Core's crimson), and keeps the HDR state.
PROBE_ID = re.compile(r"^[a-z][a-z0-9-]{0,23}$")
PROBE_MAX = 8
CORE_CRIMSON = (224, 49, 74)
PLAY_COLOUR_TOLERANCE = 6
HDR_CHOICES = ("auto", "off")


def clean_hdr(value):
    """The HDR state as stored: on (or None when the agent never answered), the SDR white in nits and as the slider, the
    setting, the scale the palette used, the lift it predicts, and whether the capture's document was a lifted one."""
    if not isinstance(value, dict):
        return None
    out = {"on": value.get("on") if isinstance(value.get("on"), bool) else None,
           "choice": value.get("choice") if value.get("choice") in HDR_CHOICES else "auto",
           "lifted": value.get("lifted") is True}
    for key in ("sdrWhiteNits", "sdrBrightness", "scale", "predictedLift"):
        out[key] = round(float(value[key]), 4) if _number(value.get(key)) else None
    return out


def probe_request(snapshot):
    """The snapshot's colour probes, checked (ids, whole non-negative pixels, at most PROBE_MAX), or None."""
    block = snapshot.get("hdrProbe") if isinstance(snapshot, dict) else None
    if not isinstance(block, dict) or not isinstance(block.get("rects"), list):
        return None
    rects = []
    for rect in block["rects"][:PROBE_MAX]:
        if not isinstance(rect, dict) or not isinstance(rect.get("id"), str) or not PROBE_ID.match(rect["id"]):
            continue
        values = [rect.get(key) for key in ("x", "y", "w", "h")]
        if not all(isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v < 100000 for v in values):
            continue
        x, y, w, h = (int(round(v)) for v in values)
        if w >= 1 and h >= 1:
            rects.append({"id": rect["id"], "x": x, "y": y, "w": w, "h": h})
    if not rects:
        return None
    out = {"rects": rects, "hdr": clean_hdr(block.get("hdr"))}
    if isinstance(block.get("drawn"), str) and re.match(r"^#[0-9A-Fa-f]{6}$", block["drawn"]):
        out["drawn"] = block["drawn"].upper()
    return out


def probe_query(probe):
    """The screenshot's `probes` query ("id:x,y,w,h|..."), or "" when there is nothing to sample."""
    if not isinstance(probe, dict):
        return ""
    return "|".join("%s:%d,%d,%d,%d" % (r["id"], r["x"], r["y"], r["w"], r["h"]) for r in probe.get("rects") or [])


def clean_samples(answer):
    """The screenshot's answered colours: [{"id", "rgb": [r, g, b], "n"}]."""
    out = []
    items = answer.get("probes") if isinstance(answer, dict) else None
    for item in (items if isinstance(items, list) else [])[:PROBE_MAX]:
        if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not PROBE_ID.match(item["id"]):
            continue
        rgb = [item.get(key) for key in ("r", "g", "b")]
        if all(isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= 255 for v in rgb):
            out.append({"id": item["id"], "rgb": rgb, "n": int(item["n"]) if isinstance(item.get("n"), int) else 0})
    return out


def _linear(channel):
    value = channel / 255.0
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def luminance(rgb):
    """Relative luminance in linear light (sRGB primaries)."""
    r, g, b = (_linear(v) for v in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


# 3.5.8 (item 2): a swatch that reads black was not in the capture (3.5.7 drew it in Big Picture's menu window behind the
# game and reported "delta 224"): not measurable, never a colour verdict.
SWATCH_BLACK = 12


def uniform_lift(measured, reference):
    """3.5.8 (item 1): how a measured colour relates to its reference in linear light, channel by channel. Answers the lift
    of every channel the capture did not clip (below 250) and whether they agree within 8 %: one factor on every channel
    is a whole-frame lift (a different white level), not a colour Core or Steam drew. None when nothing can be read."""
    factors = []
    for m, r in zip(measured, reference):
        if 250 <= m or r < 8:
            continue
        base = _linear(r)
        if base > 0:
            factors.append(_linear(m) / base)
    if not factors:
        return None
    low, high = min(factors), max(factors)
    return {"factors": [round(x, 2) for x in factors], "uniform": len(factors) >= 2 and high <= low * 1.08, "lift": round(sum(factors) / len(factors), 2)}


def colour_delta(a, b):
    """The largest channel difference, the lift (a's luminance over b's) and whether a reads as b."""
    delta = max(abs(int(x) - int(y)) for x, y in zip(a, b))
    base = luminance(b)
    lift = round(luminance(a) / base, 2) if base > 0 else None
    return {"delta": delta, "lift": lift, "ok": delta <= PLAY_COLOUR_TOLERANCE}


def _sample(pages, prefix, probe_id):
    for page in pages:
        if not str(page.get("key") or "").startswith(prefix):
            continue
        probe = page.get("probe")
        for sample in (probe.get("samples") or []) if isinstance(probe, dict) else []:
            if sample.get("id") == probe_id and sample.get("n", 0) > 0:
                return page, sample["rgb"], probe.get("hdr")
    return None, None, None


def play_colour(pages):
    """Steam's Play against the ROM's Play in captured pixels (out of a game), and Core's crimson over a game against the
    ROM's Play (Core's crimson when the run has no ROM page). None when nothing was measured."""
    out = {}
    steam_page, steam, steam_hdr = _sample(pages, "game-steam", "steam-play")
    rom_page, rom, _rom_hdr = _sample(pages, "game-rom", "rom-play")
    lines = []
    if steam and rom:
        verdict = colour_delta(steam, rom)
        out["outOfGame"] = dict(verdict, steam=steam, rom=rom, steamPage=steam_page.get("key"), romPage=rom_page.get("key"),
                                predictedLift=(steam_hdr or {}).get("predictedLift"), palette=(steam_hdr or {}).get("scale"))
        frame = uniform_lift(steam, rom) if not verdict["ok"] else None
        nits = (steam_hdr or {}).get("sdrWhiteNits")
        note = ""
        if frame and frame["uniform"] and frame["lift"] > 1.2:
            # 3.5.8 (item 1): one factor on every unclipped channel: the capture's whole frame is lifted (in 3.5.7 x3.0, as
            # SDR white 240 / 80 nits), not a tint on Play; Core's labels and footer clip to white in the same capture.
            out["outOfGame"]["frameLift"] = dict(frame, sdrWhiteOver80=round(nits / 80.0, 2) if isinstance(nits, (int, float)) and nits > 0 else None)
            note = "; uniform x%.2f on every unclipped channel%s: the capture's whole frame is lifted, not Play's colour" % (
                frame["lift"], " (SDR white %d / 80 nits = %.2f)" % (nits, nits / 80.0) if isinstance(nits, (int, float)) and nits > 0 else "")
        lines.append("Steam Play (%d,%d,%d) vs ROM Play (%d,%d,%d): delta %d%s%s%s" % (tuple(steam) + tuple(rom) + (
            verdict["delta"], ", lift x%.2f" % verdict["lift"] if verdict["lift"] is not None else "", "" if verdict["ok"] else " (not the same crimson)", note)))
    elif steam or rom:
        out["outOfGame"] = {"steam": steam, "rom": rom, "missing": "rom" if steam else "steam"}
        lines.append("Play not measured on the %s page" % ("ROM" if steam else "Steam"))
    swatch_page, swatch, swatch_hdr = _sample(pages, "ingame-hdr-crimson", "swatch")
    if swatch and max(swatch) <= SWATCH_BLACK:
        out["inGame"] = {"core": swatch, "measurable": False, "drawn": (swatch_page.get("probe") or {}).get("drawn"),
                         "reason": "the swatch is not in the capture (black where it was drawn)"}
        lines.append("in game: not measurable (the swatch is not in the capture: (%d,%d,%d) where it was drawn)" % tuple(swatch))
    elif swatch:
        reference = rom or list(CORE_CRIMSON)
        verdict = colour_delta(swatch, reference)
        out["inGame"] = dict(verdict, core=swatch, reference=reference, against="rom-play" if rom else "core-crimson",
                             drawn=(swatch_page.get("probe") or {}).get("drawn"), predictedLift=(swatch_hdr or {}).get("predictedLift"),
                             palette=(swatch_hdr or {}).get("scale"))
        lines.append("in game: Core crimson (%d,%d,%d) vs %s (%d,%d,%d): delta %d%s%s" % (tuple(swatch) + ("ROM Play" if rom else "Core crimson",) + tuple(reference) + (
            verdict["delta"], ", lift x%.2f" % verdict["lift"] if verdict["lift"] is not None else "", "" if verdict["ok"] else " (not the same crimson)")))
    if not out:
        return None
    measured = [part for part in (out.get("outOfGame"), out.get("inGame")) if part and "delta" in part]
    # 3.5.8 (item 2): a swatch not in the capture is no verdict (None), never a pass and never a colour failure.
    unmeasurable = any(part and part.get("measurable") is False for part in (out.get("outOfGame"), out.get("inGame")))
    out["ok"] = all(part.get("ok") is True for part in measured) if measured else (None if unmeasurable else False)
    out["tolerance"] = PLAY_COLOUR_TOLERANCE
    out["line"] = "Play crimson: " + "; ".join(lines)
    return out


def page_stem(index, key):
    """<nn>-<key>: two digits (three past 99), the order the tour visited the page in."""
    if not valid_key(key):
        raise ValueError("bad page key")
    number = int(index)
    if number < 0 or number > 999:
        raise ValueError("bad page index")
    return "%02d-%s" % (number, key)


def _order(name):
    match = TOUR_FOLDER.match(name)
    if not match:
        return None
    return (match.group(2), match.group(3), int(match.group(4) or 1))


def list_tours(diagnostics):
    """Every run folder in the diagnostics folder, oldest first (by its stamp, not by the version in its name)."""
    try:
        names = os.listdir(diagnostics)
    except OSError:
        return []
    out = []
    for name in names:
        order = _order(name)
        path = os.path.join(diagnostics, name)
        if order is None or os.path.islink(path) or not os.path.isdir(path):
            continue
        out.append((order, name))
    out.sort()
    return [name for _, name in out]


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


def prune_tours(diagnostics, keep=TOUR_KEEP, protect=None):
    """Keeps the newest `keep` runs (at least one); never removes the newest run or `protect` (the run in progress).
    Only folders of the tour's own name form are touched, and inside them only the tour's own files."""
    keep = max(1, int(keep))
    names = list_tours(diagnostics)
    if not names:
        return []
    newest = names[-1]
    removed = []
    for name in names[:-keep]:
        if name == newest or name == protect:
            continue
        if _remove_run(os.path.join(diagnostics, name)):
            removed.append(name)
    return removed


_RUN_FILE = re.compile(r"^(?:\d{2,3}-[a-z0-9]+(?:-[a-z0-9]+)*\.(?:png|json)|index\.json|progress\.json)(?:\.tmp)?$")


def _remove_run(path):
    try:
        entries = os.listdir(path)
    except OSError:
        return False
    for entry in entries:
        full = os.path.join(path, entry)
        if not _RUN_FILE.match(entry) or os.path.islink(full) or not os.path.isfile(full):
            continue
        try:
            os.remove(full)
        except OSError:
            pass
    try:
        os.rmdir(path)
        return True
    except OSError:
        # Something that is not the tour's own is still inside: the folder stays.
        return False


def previous_run(diagnostics, current):
    """The newest run older than `current` that finished with an index (a cancelled run counts: it has one)."""
    names = list_tours(diagnostics)
    order = _order(current) if current else None
    for name in reversed(names):
        if name == current or (order is not None and _order(name) >= order):
            continue
        index = read_json(os.path.join(diagnostics, name, "index.json"))
        if isinstance(index, dict) and isinstance(index.get("pages"), list):
            return name, index
    return None, None


def read_json(path):
    try:
        with open(path, "r", encoding="utf-8") as handle:
            return json.load(handle)
    except (OSError, ValueError):
        return None


def write_json(path, value):
    temp = path + ".tmp"
    with open(temp, "w", encoding="utf-8") as handle:
        json.dump(value, handle, ensure_ascii=False, separators=(",", ":"))
    os.replace(temp, path)


# ---- What a page is made of ----

def dom_shape(snapshot, max_depth=6, max_entries=400):
    """The page's element shape: per surface key, per depth, per tag, how many elements. Classes, labels and text are
    left out (Steam's hashed classes change with each Steam build; labels change with the user's games)."""
    counts = {}
    surfaces = snapshot.get("surfaces") if isinstance(snapshot, dict) else None
    if not isinstance(surfaces, list):
        return counts
    for surface in surfaces[:64]:
        if not isinstance(surface, dict):
            continue
        key = str(surface.get("key") or surface.get("id") or "?")[:60]
        # Multi-element surfaces (library-tile:3) count as one family: how many tiles show is the shape's business,
        # which tile is the third is not.
        family = re.sub(r":\d+$", ":n", key)
        stack = [(surface.get("tree"), 0)]
        seen = 0
        while stack and seen < 4000:
            node, depth = stack.pop()
            if not isinstance(node, dict) or depth > max_depth:
                continue
            seen += 1
            entry = "%s|%d|%s" % (family, depth, str(node.get("t") or "?")[:16])
            if entry in counts or len(counts) < max_entries:
                counts[entry] = counts.get(entry, 0) + 1
            for child in node.get("k") or []:
                stack.append((child, depth + 1))
    return counts


def dom_hash(shape):
    text = json.dumps(shape or {}, sort_keys=True, separators=(",", ":"))
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:16]


def dom_distance(a, b):
    """0 (the same shape) to 1 (nothing in common): the counts' total difference over their total."""
    a = a if isinstance(a, dict) else {}
    b = b if isinstance(b, dict) else {}
    total = 0
    diff = 0
    for key in set(a) | set(b):
        x, y = int(a.get(key, 0) or 0), int(b.get(key, 0) or 0)
        total += x + y
        diff += abs(x - y)
    return 0.0 if total == 0 else round(diff / total, 4)


def decode_thumb(value):
    """The agent's base64 grey picture, as bytes of exactly THUMB_WIDTH x THUMB_HEIGHT; None otherwise."""
    if not isinstance(value, str) or not value or len(value) > 8192:
        return None
    try:
        data = base64.b64decode(value, validate=True)
    except (ValueError, TypeError):
        return None
    return data if len(data) == THUMB_WIDTH * THUMB_HEIGHT else None


def _blur(data, width=THUMB_WIDTH, height=THUMB_HEIGHT):
    out = bytearray(len(data))
    for y in range(height):
        for x in range(width):
            total = count = 0
            for dy in (-1, 0, 1):
                yy = y + dy
                if yy < 0 or yy >= height:
                    continue
                row = yy * width
                for dx in (-1, 0, 1):
                    xx = x + dx
                    if 0 <= xx < width:
                        total += data[row + xx]
                        count += 1
            out[y * width + x] = total // count
    return bytes(out)


def image_distance(a, b, delta=PIXEL_DELTA):
    """The share (0 to 1) of the blurred grey pictures' pixels whose brightness differs by more than `delta`. None when
    either picture is missing (an older agent, a failed capture): the page is then judged by its structure."""
    x, y = decode_thumb(a) if isinstance(a, str) else a, decode_thumb(b) if isinstance(b, str) else b
    if not isinstance(x, (bytes, bytearray)) or not isinstance(y, (bytes, bytearray)) or len(x) != len(y) or not x:
        return None
    x, y = _blur(x), _blur(y)
    moved = sum(1 for p, q in zip(x, y) if abs(p - q) > delta)
    return round(moved / len(x), 4)


def classify(previous, current, image_threshold=IMAGE_THRESHOLD, dom_threshold=DOM_THRESHOLD):
    """A page against the same key in the previous run. Answers (status, score, image score, structure score); score is
    the larger of the two measures (None when neither could be measured)."""
    if isinstance(current, dict) and current.get("skipped"):
        return "skipped", None, None, None
    if not isinstance(current, dict) or current.get("status") == "failed" or current.get("captured") is False:
        return "failed", None, None, None
    if not isinstance(previous, dict) or previous.get("status") in ("failed", "skipped") or previous.get("captured") is False or previous.get("skipped"):
        return "new", None, None, None
    image = image_distance(previous.get("thumb"), current.get("thumb"))
    dom = None
    if isinstance(previous.get("shape"), dict) and isinstance(current.get("shape"), dict):
        dom = dom_distance(previous["shape"], current["shape"])
        # Surfaces that appear or vanish (a panel that is no longer drawn) count however few elements they had.
        before = {entry.split("|", 1)[0] for entry in previous["shape"]}
        after = {entry.split("|", 1)[0] for entry in current["shape"]}
        if before != after:
            dom = max(dom, dom_threshold + 0.0001)
            dom = round(dom, 4)
    measures = [value for value in (image, dom) if value is not None]
    score = max(measures) if measures else None
    changed = (image is not None and image > image_threshold) or (dom is not None and dom > dom_threshold)
    if not measures:
        # Nothing measurable on either side: equal hashes say unchanged, anything else is a change.
        changed = previous.get("domHash") != current.get("domHash")
    return ("changed" if changed else "unchanged"), score, image, dom


def compare_runs(previous_pages, current_pages):
    """Every current page classified against the previous run's page of the same key."""
    before = {}
    for page in previous_pages or []:
        if isinstance(page, dict) and isinstance(page.get("key"), str):
            before.setdefault(page["key"], page)
    out = []
    for page in current_pages:
        status, score, image, dom = classify(before.get(page.get("key")), page)
        result = dict(page)
        result.update({"status": status, "diffScore": score, "imageScore": image, "domScore": dom})
        out.append(result)
    return out


def counts(pages):
    out = {status: 0 for status in STATUSES}
    for page in pages:
        status = page.get("status")
        if status in out:
            out[status] += 1
    return out


# ---- The run's files ----

def save_page(diagnostics, run, index, key, title, route, snapshot_text, failure=None, warning=None, skipped=None):
    """Writes <nn>-<key>.json (the Core UI snapshot with the tour's own block). Answers the page's entry for the index:
    key, title, route, the file names, the structure shape and hash; `failure` marks the page Failed (its files are
    still kept when there are any); `warning` is a note on a page that arrived but did not fully settle (images still
    loading): it does not change the page's status. `skipped` (3.4.3): the page was deliberately not captured (its reason,
    "not on the rail"); no files are written for it."""
    if not TOUR_FOLDER.match(str(run or "")):
        return {"ok": False, "error": "bad_run"}
    if not valid_key(key):
        return {"ok": False, "error": "bad_key"}
    folder = os.path.join(diagnostics, run)
    if not os.path.isdir(folder) or os.path.islink(folder):
        return {"ok": False, "error": "no_run"}
    stem = page_stem(index, key)
    snapshot = None
    if isinstance(snapshot_text, str) and snapshot_text:
        if len(snapshot_text.encode("utf-8")) > PAGE_JSON_MAX:
            failure = failure or "snapshot too large"
        else:
            try:
                snapshot = json.loads(snapshot_text)
            except ValueError:
                snapshot = None
            if not isinstance(snapshot, dict) or snapshot.get("kind") != "core-ui-snapshot":
                snapshot = None
                failure = failure or "no snapshot"
    entry = {"ok": True, "index": int(index), "key": key, "title": str(title or key)[:80], "route": str(route or "")[:120],
             "json": None, "png": None, "failure": str(failure)[:200] if failure else None,
             "warning": str(warning)[:WARNING_MAX] if warning and not failure else None,
             "skipped": str(skipped)[:120] if skipped and not failure else None}
    if entry["skipped"]:
        return entry
    if snapshot is not None:
        shape = dom_shape(snapshot)
        snapshot["tour"] = {"run": run, "index": int(index), "key": key, "title": entry["title"], "route": entry["route"], "failure": entry["failure"],
                            "warning": entry["warning"]}
        write_json(os.path.join(folder, stem + ".json"), snapshot)
        entry.update({"json": stem + ".json", "shape": shape, "domHash": dom_hash(shape)})
        # 3.4.18 (V23): a scrolled capture carries the controller walk's numbers (coreUiTour.ts walkSummary) into index.json.
        scroll = snapshot.get("scroll")
        if isinstance(scroll, dict):
            entry["scroll"] = {key: scroll[key] for key in SCROLL_KEYS if key in scroll and isinstance(scroll[key], (int, float, bool, list))}
            perf = clean_perf(scroll.get("perf"))
            if perf:
                entry["perf"] = perf
        # 3.5.7 (HDR palette): the capture's colour probes, sampled by the screenshot (main.py _ui_tour_page_sync).
        probe = probe_request(snapshot)
        if probe:
            entry["probe"] = probe
    return entry


# 3.5.8 (in-game Walkthrough on a blank starfield): the live Walkthrough page's capture must show a page. The small grey
# picture of an empty starfield is almost all black; a share of lit pixels below WEB_LIT_MIN is a blank screen.
WALKTHROUGH_KEY = "ingame-walkthrough"
WEB_LIT_LEVEL = 48
WEB_LIT_MIN = 0.03


def lit_share(thumb):
    """The share of the capture's small grey picture brighter than WEB_LIT_LEVEL, or None when there is no picture."""
    data = decode_thumb(thumb) if isinstance(thumb, str) else thumb if isinstance(thumb, (bytes, bytearray)) else None
    if not data:
        return None
    return round(sum(1 for value in data if value > WEB_LIT_LEVEL) / float(len(data)), 4)


def walkthrough_page(pages):
    """The live Walkthrough page: whether its capture shows a page (not a blank screen). None when the run had none."""
    page = next((p for p in pages if p.get("key") == WALKTHROUGH_KEY), None)
    if page is None:
        return None
    share = lit_share(page.get("thumb"))
    if share is None:
        return {"lit": None, "ok": None, "line": "Walkthrough page: no capture to measure"}
    ok = share >= WEB_LIT_MIN and not page.get("failure")
    return {"lit": share, "ok": ok, "line": "Walkthrough page: %.1f %% of the screen lit%s" % (share * 100, "" if share >= WEB_LIT_MIN else " (a blank screen, not a page)")}


# 3.5.8 (item 4): a page's warning is kept to this many characters (200 before: the style A/B line lost its averages).
WARNING_MAX = 600


def finish_run(diagnostics, run, version, pages, cancelled=False, started=None, now=None, interrupted=False, keep_progress=False, load_cost=None, hdr=None):
    """Classifies every page against the newest previous run and writes index.json. Then prunes old runs. Answers the
    summary (counts, the pages without their shapes and pictures)."""
    if not TOUR_FOLDER.match(str(run or "")):
        return {"ok": False, "error": "bad_run"}
    folder = os.path.join(diagnostics, run)
    if not os.path.isdir(folder):
        return {"ok": False, "error": "no_run"}
    clean = []
    for page in (pages or [])[:PAGES_MAX]:
        if not isinstance(page, dict) or not valid_key(page.get("key")):
            continue
        item = {key: page.get(key) for key in ("index", "key", "title", "route", "json", "png", "failure", "warning", "skipped", "shape", "domHash", "thumb")}
        if isinstance(page.get("scroll"), dict):
            item["scroll"] = page["scroll"]
        perf = clean_perf(page.get("perf"))
        if perf:
            item["perf"] = perf
        if isinstance(page.get("probe"), dict):  # 3.5.7 (HDR palette)
            item["probe"] = page["probe"]
        item["status"] = "failed" if item.get("failure") else "skipped" if item.get("skipped") else "captured"
        item["captured"] = not item.get("failure") and not item.get("skipped")
        clean.append(item)
    previous_name, previous_index = previous_run(diagnostics, run)
    compared = compare_runs(previous_index.get("pages") if previous_index else [], clean)
    stamp = time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(now if now is not None else time.time()))
    index = {"kind": "core-ui-tour", "format": 1, "version": safe_version(version), "run": run, "finishedAt": stamp,
             "startedAt": started, "cancelled": bool(cancelled), "interrupted": bool(interrupted), "previous": previous_name,
             "counts": counts(compared), "warnings": sum(1 for page in compared if page.get("warning") and page.get("status") not in ("failed", "skipped")),
             "pages": compared}
    perf = library_perf(clean)
    if perf:
        index["perf"] = perf
    load = clean_load_cost(load_cost)
    if load:
        index["loadCost"] = load
    # 3.5.7 (HDR palette): the HDR state (at the end, else the first capture that carried one) and Play's colour check.
    first_hdr = next((page["probe"].get("hdr") for page in clean if isinstance(page.get("probe"), dict) and page["probe"].get("hdr")), None)
    index["hdr"] = clean_hdr(hdr) or first_hdr
    colour = play_colour(clean)
    if colour:
        index["playColour"] = colour
    web = walkthrough_page(clean)
    if web:
        index["walkthroughPage"] = web
    write_json(os.path.join(folder, "index.json"), index)
    if not keep_progress:
        clear_progress(diagnostics, run)
    removed = prune_tours(diagnostics, TOUR_KEEP, protect=run)
    summary = [{key: page.get(key) for key in ("index", "key", "title", "route", "status", "diffScore", "json", "png", "failure", "warning", "skipped")} for page in compared]
    return {"ok": True, "run": run, "folder": folder, "previous": previous_name, "cancelled": bool(cancelled), "interrupted": bool(interrupted),
            "counts": index["counts"], "warnings": index["warnings"], "pages": summary, "pruned": removed,
            **({"perf": perf["line"]} if perf else {}), **({"loadCost": load["line"]} if load else {}), **({"playColour": colour["line"]} if colour else {}),
            **({"walkthroughPage": web["line"]} if web else {}), "hdr": index["hdr"]}


def version_from_health(value, depth=0):
    """Core's version from the agent's Health answer: the core-update row's `current`, which the agent serialises as
    {"id": "core-update", "data": {"current": "3.3.17", ...}} (`latest` is left out when it is null)."""
    if depth > 6:
        return None
    if isinstance(value, dict):
        current = value.get("current")
        if isinstance(current, str) and VERSION.match(current) and ("latest" in value or value.get("id") == "core-update"):
            return current
        if value.get("id") == "core-update":
            for key in ("data", "Data", "details"):
                inner = value.get(key)
                if isinstance(inner, dict) and isinstance(inner.get("current"), str) and VERSION.match(inner["current"]):
                    return inner["current"]
        for child in value.values():
            found = version_from_health(child, depth + 1)
            if found:
                return found
    elif isinstance(value, list):
        for child in value[:200]:
            found = version_from_health(child, depth + 1)
            if found:
                return found
    return None


def version_from_agent(answer):
    """Core's version from the agent's own answer (POST /diagnostics/version: {"ok": true, "version": "3.3.17"})."""
    if isinstance(answer, dict) and answer.get("ok") and isinstance(answer.get("version"), str):
        text = answer["version"].strip()
        # The agent's informational version may carry a +build suffix: the x.y.z before it.
        text = re.split(r"[+\-\s]", text, maxsplit=1)[0]
        return text if VERSION.match(text) else None
    return None


# ---- Surviving a reload of Steam's interface ----
#
# A run keeps progress.json beside its pages while it runs: the step about to run (number, key, title) and every page
# saved so far (with the shapes and pictures the comparison needs). Steam's interface reloading on a step leaves the
# file at "running"; at Core's next start recover() closes the run (that step Failed, index.json written) and marks it
# "interrupted"; resume() reopens it to go on after that step. finish_run() removes the file.

PROGRESS = "progress.json"
RELOADED = "Steam's interface reloaded on this step"


def progress_path(diagnostics, run):
    return os.path.join(diagnostics, run, PROGRESS)


def read_progress(diagnostics, run):
    value = read_json(progress_path(diagnostics, run))
    return value if isinstance(value, dict) and value.get("kind") == "core-ui-tour-progress" and value.get("run") == run else None


def write_progress(diagnostics, run, state):
    if not TOUR_FOLDER.match(str(run or "")) or not os.path.isdir(os.path.join(diagnostics, run)):
        return False
    state = dict(state)
    state.update({"kind": "core-ui-tour-progress", "run": run})
    write_json(progress_path(diagnostics, run), state)
    return True


def clear_progress(diagnostics, run):
    try:
        os.remove(progress_path(diagnostics, run))
    except OSError:
        pass


def new_progress(version, started):
    return {"status": "running", "version": safe_version(version), "started": started, "step": None, "pages": []}


def begin_step(state, index, key, title):
    """The step about to run. Answers the state (the caller writes it before the step touches anything)."""
    state["status"] = "running"
    state["step"] = {"index": int(index), "key": key if valid_key(key) else slug(key, "step-%d" % int(index)), "title": str(title or "")[:80]}
    return state


def recover(diagnostics, now=None):
    """At Core's start: the newest run left "running" is closed (its step Failed, index.json written) and marked
    "interrupted" ({"pending": True, "fresh": True, ...}); one already interrupted is answered again with fresh False
    (the System row offers to resume; no second notification). None when there is nothing to recover."""
    for run in reversed(list_tours(diagnostics)):
        state = read_progress(diagnostics, run)
        if not state:
            continue
        status = state.get("status")
        if status not in ("running", "interrupted"):
            continue
        step = state.get("step") if isinstance(state.get("step"), dict) else None
        pages = [page for page in state.get("pages") or [] if isinstance(page, dict)]
        fresh = status == "running"
        if fresh:
            if step and not any(page.get("index") == step.get("index") for page in pages):
                pages.append({"index": int(step.get("index") or len(pages) + 1), "key": step.get("key") or "step", "title": step.get("title") or "",
                              "route": "", "json": None, "png": None, "failure": RELOADED})
            state["pages"] = pages
            state["status"] = "interrupted"
            finish_run(diagnostics, run, state.get("version"), pages, cancelled=False, started=state.get("started"), now=now,
                       interrupted=True, keep_progress=True)
            write_progress(diagnostics, run, state)
        return {"pending": True, "fresh": fresh, "run": run, "index": int((step or {}).get("index") or 0),
                "key": (step or {}).get("key") or "", "title": (step or {}).get("title") or "", "pages": len(pages)}
    return None


def resume(diagnostics, run):
    """Reopens an interrupted run: answers its state (status running again), `after` (the step that reloaded Steam's
    interface: it and those before are skipped) and the keys it holds. None when the run cannot be resumed."""
    state = read_progress(diagnostics, run)
    if not state or state.get("status") != "interrupted":
        return None
    step = state.get("step") if isinstance(state.get("step"), dict) else {}
    state["status"] = "running"
    write_progress(diagnostics, run, state)
    keys = [page.get("key") for page in state.get("pages") or [] if isinstance(page, dict) and valid_key(page.get("key"))]
    return {"state": state, "after": int(step.get("index") or 0), "keys": keys}


def close_interrupted(diagnostics):
    """A new tour closes any run still waiting to be resumed (its index.json stays)."""
    closed = []
    for run in list_tours(diagnostics):
        state = read_progress(diagnostics, run)
        if state and state.get("status") in ("interrupted", "running"):
            clear_progress(diagnostics, run)
            closed.append(run)
    return closed


# ---- 3.4.2: after Core updated itself, one notice offers a tour (src/coreUpdatePrompt.ts) ----

SEEN = "core-version-seen.json"


def update_prompt(diagnostics, version, state_dir=None):
    """Whether to offer "Core updated to <version>. Run the UI Tour?" now: once per version, only when the version
    changed since the last time Core's plugin started. Kept in %APPDATA%\\GamingMode\\core-version-seen.json
    (`version` last seen, `prompted` the last version offered). Before 3.4.2 nothing was kept: then the newest tour
    folder's version stands in for the last version seen, and with no tour at all nothing is offered (a new install).
    Answers {"prompt": bool, "version": version, "previous": the version before or None}."""
    if not isinstance(version, str) or not VERSION.match(version) or version == "0.0.0":
        return {"prompt": False, "version": version, "previous": None}
    path = os.path.join(state_dir or os.path.dirname(os.path.abspath(diagnostics)), SEEN)
    state = read_json(path)
    state = state if isinstance(state, dict) else {}
    previous = state.get("version") if isinstance(state.get("version"), str) and VERSION.match(state.get("version")) else None
    prompted = state.get("prompted") if isinstance(state.get("prompted"), str) else None
    if previous is None:
        tours = list_tours(diagnostics)
        match = TOUR_FOLDER.match(tours[-1]) if tours else None
        previous = match.group(1) if match and match.group(1) != "0.0.0" else None
    prompt = previous is not None and previous != version and prompted != version
    if previous != version or state.get("version") != version or prompt:
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            write_json(path, {"format": 1, "version": version, "prompted": version if prompt else prompted})
        except OSError:
            # Without the file the notice could come back at every start: offer nothing this time.
            return {"prompt": False, "version": version, "previous": previous}
    return {"prompt": prompt, "version": version, "previous": previous}
