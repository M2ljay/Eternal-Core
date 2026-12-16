import asyncio
import base64
import importlib.util
import json
import logging
import os
import pathlib
import sys
import tempfile
import time
import types
import unittest

# Eternal Core UI Tour: the backend half (quick_settings/ui_tour.py): folder and file names, pruning (the last three
# runs, never the newest), the structure shape and the image difference, the classifier and the index.
_PATH = os.path.join(os.path.dirname(__file__), "..", "quick_settings", "ui_tour.py")
_spec = importlib.util.spec_from_file_location("core_ui_tour_under_test", _PATH)
tour = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(tour)

STAMP = time.mktime((2026, 12, 2, 10, 15, 0, 0, 0, -1))


def snapshot(tags=("div", "div", "span"), surfaces=("home",)):
    tree = {"t": "div", "k": [{"t": tag} for tag in tags]}
    return {"kind": "core-ui-snapshot", "format": 1, "surfaces": [{"id": key, "key": key, "tree": tree} for key in surfaces]}


def thumb(fill=0, block=None):
    data = bytearray([fill] * (tour.THUMB_WIDTH * tour.THUMB_HEIGHT))
    if block:
        value, (x0, y0, x1, y1) = block
        for y in range(y0, y1):
            for x in range(x0, x1):
                data[y * tour.THUMB_WIDTH + x] = value
    return base64.b64encode(bytes(data)).decode("ascii")


class NamesTests(unittest.TestCase):
    def test_folder_name_carries_version_and_local_stamp(self):
        self.assertEqual(tour.folder_name("3.3.16", STAMP), "ui-tour-3.3.16-20261202-101500")
        self.assertRegex(tour.folder_name("3.3.16"), tour.TOUR_FOLDER)

    def test_unknown_or_unsafe_version_becomes_zero(self):
        for bad in ("", None, "3.3", "../3.3.16", "3.3.16-beta", "v3.3.16"):
            self.assertEqual(tour.folder_name(bad, STAMP), "ui-tour-0.0.0-20261202-101500", bad)

    def test_page_files_are_numbered_keys(self):
        self.assertEqual(tour.page_stem(1, "home-favorites"), "01-home-favorites")
        self.assertEqual(tour.page_stem(112, "qam-core-look"), "112-qam-core-look")
        for bad in ("", "Home", "home--x", "../x", "home_x", "x" * 49):
            with self.assertRaises(ValueError):
                tour.page_stem(1, bad)

    def test_slug(self):
        self.assertEqual(tour.slug("Your Stuff"), "your-stuff")
        self.assertEqual(tour.slug("PlayStation 2 / PS2!"), "playstation-2-ps2")
        self.assertEqual(tour.slug("  ", "tab-3"), "tab-3")
        self.assertEqual(tour.slug("Ünïcode"), "n-code")
        self.assertEqual(tour.slug("お気に入り", "tab-2"), "tab-2")
        self.assertTrue(tour.valid_key(tour.slug("a" * 200)))


class RunFolderTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.diag = os.path.join(self.temp.name, "diagnostics")

    def make_run(self, stamp, version="3.3.16", index=True):
        run = tour.start_run(self.diag, version, stamp)
        if index:
            tour.write_json(os.path.join(self.diag, run, "index.json"), {"pages": []})
        pathlib.Path(self.diag, run, "01-home.png").write_bytes(b"png")
        return run

    def test_same_second_gets_a_suffix(self):
        first = tour.start_run(self.diag, "3.3.16", STAMP)
        second = tour.start_run(self.diag, "3.3.16", STAMP)
        self.assertEqual(second, first + "-2")
        self.assertEqual(tour.list_tours(self.diag), [first, second])

    def test_listing_orders_by_stamp_not_version(self):
        newer = self.make_run(STAMP + 60, "3.3.9")
        older = self.make_run(STAMP, "3.3.16")
        self.assertEqual(tour.list_tours(self.diag), [older, newer])

    def test_prune_keeps_the_last_three(self):
        runs = [self.make_run(STAMP + i * 60) for i in range(5)]
        removed = tour.prune_tours(self.diag, 3)
        self.assertEqual(removed, runs[:2])
        self.assertEqual(tour.list_tours(self.diag), runs[2:])

    def test_prune_never_removes_the_newest_or_the_current(self):
        runs = [self.make_run(STAMP + i * 60) for i in range(3)]
        self.assertEqual(tour.prune_tours(self.diag, 1, protect=runs[0]), [runs[1]])
        self.assertIn(runs[2], tour.list_tours(self.diag))
        self.assertIn(runs[0], tour.list_tours(self.diag))
        # keep 0 is read as 1: the newest always stays.
        tour.prune_tours(self.diag, 0)
        self.assertEqual(tour.list_tours(self.diag), [runs[2]])

    def test_prune_touches_only_tour_folders_and_tour_files(self):
        runs = [self.make_run(STAMP + i * 60) for i in range(4)]
        pathlib.Path(self.diag, runs[0], "notes.txt").write_text("mine")
        os.makedirs(os.path.join(self.diag, "ui-tour-notes"))
        pathlib.Path(self.diag, "core-ui-snapshot-20261202-101500.json").write_text("{}")
        tour.prune_tours(self.diag, 3)
        self.assertTrue(os.path.isfile(os.path.join(self.diag, runs[0], "notes.txt")))
        self.assertFalse(os.path.exists(os.path.join(self.diag, runs[0], "01-home.png")))
        self.assertTrue(os.path.isdir(os.path.join(self.diag, "ui-tour-notes")))
        self.assertTrue(os.path.isfile(os.path.join(self.diag, "core-ui-snapshot-20261202-101500.json")))

    def test_previous_run_is_the_newest_older_one_with_an_index(self):
        first = self.make_run(STAMP)
        second = self.make_run(STAMP + 60, index=False)
        current = self.make_run(STAMP + 120, index=False)
        name, index = tour.previous_run(self.diag, current)
        self.assertEqual(name, first)
        self.assertEqual(index, {"pages": []})
        self.assertNotEqual(name, second)


class ShapeAndImageTests(unittest.TestCase):
    def test_shape_ignores_classes_labels_and_tile_numbers(self):
        a = snapshot()
        b = json.loads(json.dumps(a))
        b["surfaces"][0]["tree"]["c"] = ["_HashedClass123"]
        b["surfaces"][0]["tree"]["l"] = "Another game"
        self.assertEqual(tour.dom_hash(tour.dom_shape(a)), tour.dom_hash(tour.dom_shape(b)))
        tiles = {"surfaces": [{"key": "library-tile:%d" % i, "tree": {"t": "div"}} for i in range(3)]}
        self.assertEqual(tour.dom_shape(tiles), {"library-tile:n|0|div": 3})

    def test_dom_distance(self):
        same = tour.dom_shape(snapshot())
        self.assertEqual(tour.dom_distance(same, same), 0.0)
        other = tour.dom_shape(snapshot(("div", "div", "span", "img", "img", "img")))
        self.assertGreater(tour.dom_distance(same, other), 0.0)
        self.assertEqual(tour.dom_distance({}, {}), 0.0)
        self.assertEqual(tour.dom_distance({"a": 1}, {"b": 1}), 1.0)

    def test_image_distance_needs_both_pictures(self):
        self.assertIsNone(tour.image_distance(None, thumb()))
        self.assertIsNone(tour.image_distance("not base64!", thumb()))
        self.assertIsNone(tour.image_distance(base64.b64encode(b"short").decode(), thumb()))

    def test_image_distance_ignores_noise_and_counts_real_change(self):
        self.assertEqual(tour.image_distance(thumb(10), thumb(10)), 0.0)
        # A single bright pixel (a star) blurs below the per-pixel threshold.
        self.assertEqual(tour.image_distance(thumb(0), thumb(0, (120, (5, 5, 6, 6)))), 0.0)
        # An even shift of brightness under PIXEL_DELTA does not count.
        self.assertEqual(tour.image_distance(thumb(40), thumb(40 + tour.PIXEL_DELTA - 1)), 0.0)
        # A tile-sized block (8 x 8 of 64 x 36) does.
        moved = tour.image_distance(thumb(0), thumb(0, (200, (10, 10, 18, 18))))
        self.assertGreater(moved, tour.IMAGE_THRESHOLD)


class ClassifierTests(unittest.TestCase):
    def page(self, key="home", tags=("div", "div", "span"), picture=None, failure=None, surfaces=("home",)):
        shape = tour.dom_shape(snapshot(tags, surfaces))
        return {"key": key, "shape": shape, "domHash": tour.dom_hash(shape), "thumb": picture if picture is not None else thumb(),
                "status": "failed" if failure else "captured", "captured": not failure, "failure": failure}

    def test_unchanged(self):
        status, score, image, dom = tour.classify(self.page(), self.page())
        self.assertEqual((status, score, image, dom), ("unchanged", 0.0, 0.0, 0.0))

    def test_changed_by_picture(self):
        status, score, image, _ = tour.classify(self.page(), self.page(picture=thumb(0, (230, (0, 0, 32, 36)))))
        self.assertEqual(status, "changed")
        self.assertGreater(image, tour.IMAGE_THRESHOLD)
        self.assertEqual(score, image)

    def test_changed_by_structure(self):
        status, _, _, dom = tour.classify(self.page(), self.page(tags=("div",) * 3 + ("section",) * 6))
        self.assertEqual(status, "changed")
        self.assertGreater(dom, tour.DOM_THRESHOLD)

    def test_small_structure_drift_is_not_a_change(self):
        many = ("div",) * 60
        status, _, _, dom = tour.classify(self.page(tags=many), self.page(tags=many + ("span",)))
        self.assertEqual(status, "unchanged")
        self.assertGreater(dom, 0)

    def test_a_surface_that_appears_is_a_change(self):
        status, _, _, _ = tour.classify(self.page(), self.page(surfaces=("home", "toast")))
        self.assertEqual(status, "changed")

    def test_new_and_failed(self):
        self.assertEqual(tour.classify(None, self.page())[0], "new")
        self.assertEqual(tour.classify(self.page(failure="timeout"), self.page())[0], "new")
        self.assertEqual(tour.classify(self.page(), self.page(failure="timeout"))[0], "failed")

    def test_without_pictures_the_structure_decides(self):
        a, b = self.page(), self.page()
        a["thumb"] = b["thumb"] = None
        self.assertEqual(tour.classify(a, b)[0], "unchanged")

    def test_compare_runs_by_key(self):
        previous = [self.page("home"), self.page("library")]
        current = [self.page("home"), self.page("media"), self.page("library", picture=thumb(255)), self.page("downloads", failure="route not reached")]
        out = tour.compare_runs(previous, current)
        self.assertEqual([page["status"] for page in out], ["unchanged", "new", "changed", "failed"])
        self.assertEqual(tour.counts(out), {"unchanged": 1, "changed": 1, "new": 1, "failed": 1, "skipped": 0})


class RunTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.diag = os.path.join(self.temp.name, "diagnostics")

    def run_tour(self, stamp, pages, cancelled=False):
        run = tour.start_run(self.diag, "3.3.16", stamp)
        entries = []
        for index, (key, snap, picture, failure) in enumerate(pages, start=1):
            entry = tour.save_page(self.diag, run, index, key, key.title(), "/route", json.dumps(snap) if snap else "", failure)
            self.assertTrue(entry["ok"])
            entry["thumb"] = picture
            entry["png"] = tour.page_stem(index, key) + ".png"
            entries.append(entry)
        return run, tour.finish_run(self.diag, run, "3.3.16", entries, cancelled=cancelled, now=stamp)

    def test_save_page_refuses_bad_names(self):
        run = tour.start_run(self.diag, "3.3.16", STAMP)
        self.assertEqual(tour.save_page(self.diag, "../x", 1, "home", "", "", "{}")["error"], "bad_run")
        self.assertEqual(tour.save_page(self.diag, run, 1, "../home", "", "", "{}")["error"], "bad_key")
        self.assertEqual(tour.save_page(self.diag, "ui-tour-3.3.16-20261202-999999", 1, "home", "", "", "{}")["error"], "no_run")

    def test_save_page_marks_a_non_snapshot_failed(self):
        run = tour.start_run(self.diag, "3.3.16", STAMP)
        entry = tour.save_page(self.diag, run, 1, "home", "Home", "/library/home", json.dumps({"kind": "other"}))
        self.assertEqual(entry["failure"], "no snapshot")
        self.assertIsNone(entry["json"])

    def test_two_runs_compared_and_indexed(self):
        run1, first = self.run_tour(STAMP, [("home", snapshot(), thumb(), None), ("library", snapshot(), thumb(), None)])
        self.assertEqual(first["counts"], {"unchanged": 0, "changed": 0, "new": 2, "failed": 0, "skipped": 0})
        self.assertIsNone(first["previous"])
        run2, second = self.run_tour(STAMP + 60, [("home", snapshot(), thumb(), None), ("library", snapshot(), thumb(255), None),
                                                  ("media", snapshot(), thumb(), None), ("downloads", None, None, "timeout: images pending")])
        self.assertEqual(second["previous"], run1)
        self.assertEqual([p["status"] for p in second["pages"]], ["unchanged", "changed", "new", "failed"])
        index = tour.read_json(os.path.join(self.diag, run2, "index.json"))
        self.assertEqual(index["kind"], "core-ui-tour")
        self.assertEqual(index["version"], "3.3.16")
        page = index["pages"][1]
        for field in ("key", "title", "route", "status", "diffScore", "json", "png", "failure"):
            self.assertIn(field, page)
        self.assertEqual(page["json"], "02-library.json")
        self.assertEqual(page["png"], "02-library.png")
        self.assertEqual(index["pages"][3]["failure"], "timeout: images pending")
        saved = tour.read_json(os.path.join(self.diag, run2, "01-home.json"))
        self.assertEqual(saved["tour"]["key"], "home")
        # The summary handed to the frontend carries no pictures or shapes.
        self.assertNotIn("thumb", second["pages"][0])
        self.assertNotIn("shape", second["pages"][0])

    def test_a_warning_keeps_the_page_status_and_is_indexed(self):
        # 3.3.18 TV: a menu that arrived with Home's artwork still loading behind it is captured with a note, not Failed.
        run = tour.start_run(self.diag, "3.3.16", STAMP)
        note = "arrived; 3 image(s) still loading after 6 s"
        entries = []
        for index, (key, failure, warning) in enumerate([("steam-menu", None, note), ("media", None, None), ("toast", "timeout: page not reached", note)], start=1):
            entry = tour.save_page(self.diag, run, index, key, key, "/library/home", json.dumps(snapshot()) if not failure else "", failure, warning)
            entry["thumb"] = thumb()
            entries.append(entry)
        self.assertEqual(entries[0]["warning"], note)
        self.assertIsNone(entries[2]["warning"], "a Failed page carries its failure, not a note")
        summary = tour.finish_run(self.diag, run, "3.3.16", entries, now=STAMP)
        self.assertEqual([p["status"] for p in summary["pages"]], ["new", "new", "failed"])
        self.assertEqual(summary["counts"], {"unchanged": 0, "changed": 0, "new": 2, "failed": 1, "skipped": 0})
        self.assertEqual(summary["warnings"], 1)
        self.assertEqual(summary["pages"][0]["warning"], note)
        index = tour.read_json(os.path.join(self.diag, run, "index.json"))
        self.assertEqual(index["warnings"], 1)
        self.assertEqual(index["pages"][0]["warning"], note)
        self.assertEqual(tour.read_json(os.path.join(self.diag, run, "01-steam-menu.json"))["tour"]["warning"], note)
        # Next run: the noted page compares like any captured page.
        run2 = tour.start_run(self.diag, "3.3.16", STAMP + 60)
        entry = tour.save_page(self.diag, run2, 1, "steam-menu", "x", "/", json.dumps(snapshot()))
        entry["thumb"] = thumb()
        again = tour.finish_run(self.diag, run2, "3.3.16", [entry], now=STAMP + 60)
        self.assertEqual(again["pages"][0]["status"], "unchanged")

    def test_a_skipped_page_has_no_files_and_its_own_status(self):
        # 3.4.3 (3.4.2 TV: Quick Access tabs not on Core's rail were saved as the Jarvis page): such a tab is Skipped.
        run = tour.start_run(self.diag, "3.4.3", STAMP)
        skipped = tour.save_page(self.diag, run, 1, "qam-friends", "Friends", "/library/home", json.dumps(snapshot()), None, None, "not on the rail")
        self.assertEqual(skipped["skipped"], "not on the rail")
        self.assertIsNone(skipped["json"])
        self.assertFalse(os.path.exists(os.path.join(self.diag, run, "01-qam-friends.json")))
        kept = tour.save_page(self.diag, run, 2, "qam-core", "Core", "/library/home", json.dumps(snapshot()))
        kept["thumb"] = thumb()
        summary = tour.finish_run(self.diag, run, "3.4.3", [skipped, kept], now=STAMP)
        self.assertEqual([p["status"] for p in summary["pages"]], ["skipped", "new"])
        self.assertEqual(summary["counts"], {"unchanged": 0, "changed": 0, "new": 1, "failed": 0, "skipped": 1})
        self.assertEqual(summary["pages"][0]["skipped"], "not on the rail")
        # Next run, captured: new (there was nothing to compare with).
        run2 = tour.start_run(self.diag, "3.4.3", STAMP + 60)
        entry = tour.save_page(self.diag, run2, 1, "qam-friends", "Friends", "/", json.dumps(snapshot()))
        entry["thumb"] = thumb()
        self.assertEqual(tour.finish_run(self.diag, run2, "3.4.3", [entry], now=STAMP + 60)["pages"][0]["status"], "new")

    def test_finishing_prunes_to_three_and_cancelled_runs_still_index(self):
        for i in range(4):
            self.run_tour(STAMP + i * 60, [("home", snapshot(), thumb(), None)], cancelled=(i == 3))
        names = tour.list_tours(self.diag)
        self.assertEqual(len(names), 3)
        index = tour.read_json(os.path.join(self.diag, names[-1], "index.json"))
        self.assertTrue(index["cancelled"])

    def test_version_from_health(self):
        health = {"rows": [{"id": "pc-disk", "details": {"drive": "C:"}}, {"id": "core-update", "details": {"current": "3.3.16", "latest": "3.3.17"}}]}
        self.assertEqual(tour.version_from_health(health), "3.3.16")
        # 3.3.17 (the folder said 0.0.0): the agent's row as it really is, `data` with `latest` left out when null.
        real = {"attention": 0, "rows": [{"id": "core-update", "level": "ok", "state": "current", "data": {"current": "3.3.17"}}]}
        self.assertEqual(tour.version_from_health(real), "3.3.17")
        self.assertEqual(tour.version_from_health({"rows": [{"id": "pc-disk", "data": {"current": "3.3.17"}}]}), None)

    def test_play_colour_verdicts(self):
        # 3.5.7 (HDR palette): the lifted Steam Play of the 3.4.27 tour (AW2) fails; the in-game swatch is compared with
        # the ROM's Play, else Core's crimson; nothing measured is None.
        def page(key, pid, rgb, hdr=None):
            return {"key": key, "probe": {"rects": [], "hdr": hdr, "samples": [{"id": pid, "rgb": list(rgb), "n": 10}]}}
        lifted = tour.play_colour([page("game-steam-x", "steam-play", (255, 84, 123)), page("game-rom-x", "rom-play", (225, 48, 74))])
        self.assertFalse(lifted["ok"])
        self.assertEqual(lifted["outOfGame"]["delta"], 49)
        self.assertGreater(lifted["outOfGame"]["lift"], 1.5)
        self.assertIn("not the same crimson", lifted["line"])
        ingame = tour.play_colour([page("ingame-hdr-crimson", "swatch", (223, 50, 74))])
        self.assertTrue(ingame["ok"])
        self.assertEqual(ingame["inGame"]["against"], "core-crimson")
        self.assertIn("in game: Core crimson (223,50,74) vs Core crimson (224,49,74): delta 1", ingame["line"])
        half = tour.play_colour([page("game-steam-x", "steam-play", (224, 49, 74))])
        self.assertFalse(half["ok"])
        self.assertEqual(half["outOfGame"]["missing"], "rom")
        self.assertIsNone(tour.play_colour([{"key": "home"}]))
        self.assertIsNone(tour.clean_hdr("on"))
        self.assertEqual(tour.clean_hdr({"on": "yes", "choice": "bright", "scale": "x"})["choice"], "auto")
        self.assertEqual(tour.probe_query(tour.probe_request({"hdrProbe": {"rects": [{"id": "rom-play", "x": 1.4, "y": 2, "w": 3, "h": 4}, {"id": "x", "x": -1, "y": 0, "w": 1, "h": 1}]}})), "rom-play:1,2,3,4")
        self.assertEqual(tour.clean_samples({"probes": [{"id": "swatch", "r": 1, "g": 2, "b": 300, "n": 1}, {"id": "swatch", "r": 1, "g": 2, "b": 3, "n": 1}]}),
                         [{"id": "swatch", "rgb": [1, 2, 3], "n": 1}])

    def test_play_colour_3508(self):
        # 3.5.8 (item 1): 3.5.7's Steam Play (255,86,126) against the ROM's (224,49,75) is Core's crimson x3.0 in linear
        # light on every unclipped channel (SDR white 240 / 80 nits): the capture's whole frame, said so; still a failure.
        def page(key, pid, rgb, hdr=None):
            return {"key": key, "probe": {"rects": [], "hdr": hdr, "samples": [{"id": pid, "rgb": list(rgb), "n": 10}]}}
        hdr = {"sdrWhiteNits": 240.0, "scale": 1.0, "predictedLift": 1.0}
        seen = tour.play_colour([page("game-steam", "steam-play", (255, 86, 126), hdr), page("game-rom", "rom-play", (224, 49, 75))])
        self.assertFalse(seen["ok"])
        frame = seen["outOfGame"]["frameLift"]
        self.assertTrue(frame["uniform"])
        self.assertAlmostEqual(frame["lift"], 3.0, places=1)
        self.assertEqual(frame["sdrWhiteOver80"], 3.0)
        self.assertIn("the capture's whole frame is lifted, not Play's colour", seen["line"])
        # A tint (white over crimson) is not one factor on every channel: no frame note.
        tint = tour.play_colour([page("game-steam", "steam-play", (240, 110, 125), hdr), page("game-rom", "rom-play", (224, 49, 75))])
        self.assertNotIn("frameLift", tint["outOfGame"])
        # 3.5.8 (item 2): a black swatch was not in the capture: not measurable, never "delta 224".
        black = tour.play_colour([page("ingame-hdr-crimson", "swatch", (0, 0, 0))])
        self.assertIsNone(black["ok"])
        self.assertFalse(black["inGame"]["measurable"])
        self.assertIn("in game: not measurable", black["line"])
        self.assertNotIn("delta", black["line"])
        both = tour.play_colour([page("game-steam", "steam-play", (224, 49, 74)), page("game-rom", "rom-play", (224, 49, 75)), page("ingame-hdr-crimson", "swatch", (0, 0, 0))])
        self.assertTrue(both["ok"], "the measured part decides; the unmeasurable one is left out")

    def test_walkthrough_page_and_warning_3508(self):
        # 3.5.8 (in-game Walkthrough): a capture that is almost all black is the empty starfield, not a page.
        dark = bytes([8] * (tour.THUMB_WIDTH * tour.THUMB_HEIGHT))
        stars = bytearray(dark)
        for i in range(0, len(stars), 97):
            stars[i] = 200
        page = bytes([30] * 1000 + [180] * (tour.THUMB_WIDTH * tour.THUMB_HEIGHT - 1000))
        thumb = lambda data: base64.b64encode(bytes(data)).decode()
        self.assertFalse(tour.walkthrough_page([{"key": "ingame-walkthrough", "thumb": thumb(stars)}])["ok"])
        self.assertTrue(tour.walkthrough_page([{"key": "ingame-walkthrough", "thumb": thumb(page)}])["ok"])
        self.assertIsNone(tour.walkthrough_page([{"key": "home"}]))
        self.assertIsNone(tour.walkthrough_page([{"key": "ingame-walkthrough"}])["ok"])
        # 3.5.8 (item 4): warnings keep 600 characters (the style A/B line lost its averages at 200).
        self.assertEqual(tour.WARNING_MAX, 600)

    def test_version_from_agent(self):
        self.assertEqual(tour.version_from_agent({"ok": True, "version": "3.3.17"}), "3.3.17")
        self.assertEqual(tour.version_from_agent({"ok": True, "version": "3.3.17+abc"}), "3.3.17")
        for bad in ({}, {"ok": False, "version": "3.3.17"}, {"ok": True, "version": "../x"}, {"ok": True}, None, "3.3.17"):
            self.assertIsNone(tour.version_from_agent(bad), bad)
        self.assertIsNone(tour.version_from_health({"rows": []}))
        self.assertIsNone(tour.version_from_health({"current": "../x", "latest": None}))


    def test_walk_perf_is_kept_per_page_and_summed_for_the_library(self):
        # 3.4.21 (Y0): a walk's frame timing goes from the snapshot's scroll block into index.json, and the Library's
        # walks make one line (each tab counted once, by its capture with the most frames).
        run = tour.start_run(self.diag, "3.4.21", STAMP)
        def walk(frames, median, p95, over):
            return {"steps": 4, "captures": 2, "perf": {"ms": 4000, "frames": frames, "medianMs": median, "p95Ms": p95, "over33": over, "longestMs": 90,
                    "longTasks": 2, "longTaskMs": 140, "longTaskBy": ["window:SharedJSContext 140 ms"], "mutationsPerS": 40, "coreMsPerS": 1.5,
                    "core": {"ui-sync": {"perS": 1, "msPerS": 1.2}, "bad": "x"}, "junk": {"a": 1}}}
        entries = []
        for index, (key, scroll) in enumerate([("library-all-games-2", walk(100, 16.7, 25, 1)), ("library-all-games-3", walk(200, 16.7, 33.4, 3)),
                                               ("library-nintendo-2", walk(120, 17, 50, 6)), ("settings-2", walk(90, 30, 90, 20))], start=1):
            snap = snapshot(); snap["scroll"] = scroll
            entry = tour.save_page(self.diag, run, index, key, key, "/library", json.dumps(snap))
            entry["thumb"] = thumb()
            entries.append(entry)
        self.assertEqual(entries[0]["perf"]["frames"], 100)
        self.assertNotIn("junk", entries[0]["perf"])
        self.assertEqual(entries[0]["perf"]["core"], {"ui-sync": {"perS": 1, "msPerS": 1.2}})
        summary = tour.finish_run(self.diag, run, "3.4.21", entries, now=STAMP)
        index = tour.read_json(os.path.join(self.diag, run, "index.json"))
        self.assertEqual(index["pages"][1]["perf"]["p95Ms"], 33.4)
        self.assertEqual(index["perf"]["tabs"], 2, "each Library tab once; Settings is not the Library")
        self.assertEqual(index["perf"]["frames"], 320)
        self.assertEqual(index["perf"]["worstTab"], "library-nintendo")
        self.assertEqual(index["perf"]["over33"], 9)
        self.assertIn("worst p95 50 ms (library-nintendo)", summary["perf"])


class ReloadRecoveryTests(unittest.TestCase):
    """A run Steam's interface reloaded on: progress.json says which step, recover() closes the run with that page
    Failed and index.json written, resume() reopens it after that step."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.diag = os.path.join(self.temp.name, "diagnostics")
        self.run = tour.start_run(self.diag, "3.3.17", STAMP)
        self.state = tour.new_progress("3.3.17", "2026-12-02T12:50:50")
        for index, key in enumerate(("home", "home-favorites", "home-achievements"), start=1):
            tour.begin_step(self.state, index, key, key.title())
            entry = tour.save_page(self.diag, self.run, index, key, key.title(), "/library/home", json.dumps(snapshot()))
            entry["thumb"] = thumb()
            self.state["pages"].append(entry)
        tour.begin_step(self.state, 4, "home-club", "Club")
        tour.write_progress(self.diag, self.run, self.state)

    def test_recover_marks_the_step_failed_and_writes_the_index(self):
        answer = tour.recover(self.diag, now=STAMP)
        self.assertEqual({k: answer[k] for k in ("pending", "fresh", "run", "index", "key", "title", "pages")},
                         {"pending": True, "fresh": True, "run": self.run, "index": 4, "key": "home-club", "title": "Club", "pages": 4})
        index = tour.read_json(os.path.join(self.diag, self.run, "index.json"))
        self.assertTrue(index["interrupted"])
        self.assertEqual([p["status"] for p in index["pages"]], ["new", "new", "new", "failed"])
        self.assertEqual(index["pages"][3]["failure"], tour.RELOADED)
        # A second start: still pending (the System row offers it), but no second notification.
        again = tour.recover(self.diag, now=STAMP)
        self.assertEqual((again["pending"], again["fresh"]), (True, False))
        self.assertEqual(len(tour.read_progress(self.diag, self.run)["pages"]), 4)

    def test_resume_goes_on_after_that_step_and_finishing_clears_progress(self):
        tour.recover(self.diag, now=STAMP)
        reopened = tour.resume(self.diag, self.run)
        self.assertEqual(reopened["after"], 4)
        self.assertEqual(reopened["keys"], ["home", "home-favorites", "home-achievements", "home-club"])
        self.assertIsNone(tour.resume(self.diag, self.run), "a running run is not resumed twice")
        state = reopened["state"]
        entry = tour.save_page(self.diag, self.run, 5, "home-consoles", "Consoles", "/library/home", json.dumps(snapshot()))
        state["pages"].append(entry)
        summary = tour.finish_run(self.diag, self.run, "3.3.17", state["pages"], now=STAMP)
        self.assertEqual([p["key"] for p in summary["pages"]], ["home", "home-favorites", "home-achievements", "home-club", "home-consoles"])
        self.assertIsNone(tour.read_progress(self.diag, self.run))
        self.assertIsNone(tour.recover(self.diag))

    def test_a_finished_or_cancelled_run_has_nothing_to_recover(self):
        tour.finish_run(self.diag, self.run, "3.3.17", self.state["pages"], cancelled=True, now=STAMP)
        self.assertIsNone(tour.recover(self.diag))

    def test_a_new_tour_closes_a_run_waiting_to_resume(self):
        tour.recover(self.diag, now=STAMP)
        self.assertEqual(tour.close_interrupted(self.diag), [self.run])
        self.assertIsNone(tour.recover(self.diag))
        self.assertTrue(os.path.isfile(os.path.join(self.diag, self.run, "index.json")))

    def test_prune_removes_progress_with_its_run(self):
        for i in range(1, 4):
            tour.start_run(self.diag, "3.3.17", STAMP + i * 60)
        tour.prune_tours(self.diag, 3)
        self.assertFalse(os.path.exists(os.path.join(self.diag, self.run)))


class BackendTests(unittest.TestCase):
    """main.py's ui_tour_* methods: the run in AppData's diagnostics folder, the agent's screenshot with the run folder,
    and the fallback for an agent older than the tour (snapshot name, moved into the run)."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = pathlib.Path(self.temp.name)
        self.appdata = root / "Users" / "player" / "AppData" / "Roaming"
        self.diag = self.appdata / "GamingMode" / "diagnostics"
        self.diag.mkdir(parents=True)
        decky = types.ModuleType("decky")
        decky.DECKY_PLUGIN_SETTINGS_DIR = str(root / "settings")
        decky.DECKY_USER_HOME = str(root / "Users" / "player")
        decky.logger = logging.getLogger("ui-tour-test")
        sys.modules["decky"] = decky
        path = pathlib.Path(__file__).resolve().parents[1] / "main.py"
        spec = importlib.util.spec_from_file_location("ui_tour_test_runtime", path)
        self.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.module)
        self.module._core_ui_snapshot_path = lambda appdata=None: str(self.diag / "core-ui-snapshot.json")
        self.plugin = self.module.Plugin.__new__(self.module.Plugin)
        self.plugin._agent_local = lambda method, path, **kw: {"rows": [{"id": "core-update", "details": {"current": "3.3.16", "latest": None}}]}
        self.calls = []

    def agent(self, new=True):
        def post(path, query, body=None, **kw):
            if path == "/diagnostics/version":
                return {"ok": True, "version": "3.3.17"} if new else {}
            self.calls.append(dict(query))
            if "folder" in query:
                if not new:
                    return {}
                target = self.diag / query["folder"] / query["name"]
                target.write_bytes(b"png")
                return {"ok": True, "path": str(target), "thumb": thumb(7)}
            target = self.diag / query["name"]
            target.write_bytes(b"png")
            return {"ok": True, "path": str(target)}
        self.plugin._native_session_post = post

    def tour_once(self):
        start = asyncio.run(self.plugin.ui_tour_start())
        self.assertTrue(start["ok"], start)
        self.assertRegex(start["run"], r"^ui-tour-3\.3\.1[67]-")
        page = asyncio.run(self.plugin.ui_tour_page(start["run"], 1, "home", "Home", "/library/home", json.dumps(snapshot())))
        self.assertTrue(page["ok"], page)
        return start["run"], page, asyncio.run(self.plugin.ui_tour_finish(start["run"], False))

    def test_new_agent_writes_into_the_run_with_a_picture(self):
        self.agent(new=True)
        run, page, summary = self.tour_once()
        self.assertEqual(page["png"], "01-home.png")
        self.assertEqual(self.calls[0], {"name": "01-home.png", "folder": run, "thumb": "1"})
        self.assertTrue((self.diag / run / "01-home.png").is_file())
        self.assertTrue((self.diag / run / "01-home.json").is_file())
        index = tour.read_json(str(self.diag / run / "index.json"))
        self.assertEqual(index["pages"][0]["thumb"], thumb(7))
        self.assertEqual(summary["counts"]["new"], 1)

    def test_old_agent_falls_back_to_the_snapshot_name_and_moves_the_file(self):
        self.agent(new=False)
        run, page, _ = self.tour_once()
        self.assertEqual(page["png"], "01-home.png")
        self.assertRegex(self.calls[1]["name"], r"^core-ui-snapshot-\d{8}-\d{6}(-\d+)?\.png$")
        self.assertTrue((self.diag / run / "01-home.png").is_file())
        self.assertEqual([p.name for p in self.diag.iterdir() if p.suffix == ".png"], [])

    def test_page_passes_a_warning_through(self):
        self.agent(new=True)
        start = asyncio.run(self.plugin.ui_tour_start())
        page = asyncio.run(self.plugin.ui_tour_page(start["run"], 1, "qam-core", "Core", "/library/home", json.dumps(snapshot()), None, "arrived; 1 image(s) still loading after 6 s"))
        self.assertEqual(page["warning"], "arrived; 1 image(s) still loading after 6 s")
        summary = asyncio.run(self.plugin.ui_tour_finish(start["run"], False))
        self.assertEqual(summary["pages"][0]["status"], "new")
        self.assertEqual(summary["warnings"], 1)

    def test_a_skipped_page_takes_no_screenshot(self):
        self.agent(new=True)
        start = asyncio.run(self.plugin.ui_tour_start())
        page = asyncio.run(self.plugin.ui_tour_page(start["run"], 1, "qam-help", "Help", "/library/home", "", None, None, "not on the rail"))
        self.assertEqual(page["skipped"], "not on the rail")
        self.assertIsNone(page["png"])
        self.assertEqual(self.calls, [], "nothing on screen is that page")
        summary = asyncio.run(self.plugin.ui_tour_finish(start["run"], False))
        self.assertEqual(summary["counts"]["skipped"], 1)

    def test_no_agent_keeps_the_page_and_says_why(self):
        self.plugin._native_session_post = lambda *a, **kw: {}
        start = asyncio.run(self.plugin.ui_tour_start())
        page = asyncio.run(self.plugin.ui_tour_page(start["run"], 1, "home", "Home", "/library/home", json.dumps(snapshot())))
        self.assertTrue(page["ok"])
        self.assertIsNone(page["png"])
        self.assertEqual(page["screenshotError"], "screenshot: no agent")

    def test_play_colour_is_sampled_and_compared_in_the_index(self):
        # 3.5.7 (HDR palette): a game capture's hdrProbe goes to the screenshot as `probes`; the answered colours are kept
        # per page and index.json compares Steam's Play with the ROM's, with the HDR state.
        answers = {"steam-play": (226, 50, 75), "rom-play": (225, 48, 74), "swatch": (255, 69, 119)}
        def post(path, query, body=None, **kw):
            if path == "/diagnostics/version":
                return {"ok": True, "version": "3.5.7"}
            self.calls.append(dict(query))
            target = self.diag / query["folder"] / query["name"]
            target.write_bytes(b"png")
            probes = [part.split(":")[0] for part in query.get("probes", "").split("|") if part]
            return {"ok": True, "path": str(target), "thumb": thumb(7),
                    "probes": [{"id": pid, "r": answers[pid][0], "g": answers[pid][1], "b": answers[pid][2], "n": 400} for pid in probes]}
        self.plugin._native_session_post = post
        hdr = {"on": True, "sdrWhiteNits": 80, "sdrBrightness": 0, "choice": "auto", "scale": 0.3941, "predictedLift": 2.54, "lifted": True}
        def shot(pid, x):
            snap = snapshot()
            snap["hdrProbe"] = {"rects": [{"id": pid, "x": x, "y": 900, "w": 176, "h": 13}, {"id": "Bad!", "x": 1, "y": 1, "w": 1, "h": 1}], "hdr": hdr}
            return json.dumps(snap)
        start = asyncio.run(self.plugin.ui_tour_start())
        asyncio.run(self.plugin.ui_tour_page(start["run"], 1, "game-steam-activity", "Steam game", "/library/app/570", shot("steam-play", 100)))
        asyncio.run(self.plugin.ui_tour_page(start["run"], 2, "game-rom-activity", "ROM", "/library/app/3000000000", shot("rom-play", 100)))
        asyncio.run(self.plugin.ui_tour_page(start["run"], 3, "home", "Home", "/library/home", json.dumps(snapshot())))
        self.assertEqual(self.calls[0]["probes"], "steam-play:100,900,176,13", "only the valid rectangle is asked for")
        self.assertNotIn("probes", self.calls[2], "a capture without a probe asks for none")
        summary = asyncio.run(self.plugin.ui_tour_finish(start["run"], False, None, dict(hdr, lifted=False)))
        self.assertIn("Steam Play (226,50,75) vs ROM Play (225,48,74): delta 2", summary["playColour"])
        index = tour.read_json(str(self.diag / start["run"] / "index.json"))
        self.assertEqual(index["hdr"]["on"], True)
        self.assertEqual(index["hdr"]["sdrWhiteNits"], 80)
        colour = index["playColour"]
        self.assertTrue(colour["ok"])
        self.assertEqual(colour["outOfGame"]["delta"], 2)
        self.assertEqual(colour["outOfGame"]["predictedLift"], 2.54)
        self.assertEqual(index["pages"][0]["probe"]["samples"], [{"id": "steam-play", "rgb": [226, 50, 75], "n": 400}])

    def test_version_comes_from_the_agent_first(self):
        self.agent(new=True)
        self.plugin._agent_local = lambda *a, **kw: {}
        self.assertTrue(asyncio.run(self.plugin.ui_tour_start())["run"].startswith("ui-tour-3.3.17-"))

    def test_version_from_health_when_the_agent_is_older(self):
        self.agent(new=False)
        self.plugin._agent_local = lambda method, path, **kw: {"rows": [{"id": "core-update", "level": "ok", "data": {"current": "3.3.16"}}]}
        self.assertTrue(asyncio.run(self.plugin.ui_tour_start())["run"].startswith("ui-tour-3.3.16-"))

    def test_a_reload_mid_tour_is_recovered_and_resumed(self):
        self.agent(new=True)
        start = asyncio.run(self.plugin.ui_tour_start())
        run = start["run"]
        asyncio.run(self.plugin.ui_tour_step(run, 1, "home", "Home"))
        asyncio.run(self.plugin.ui_tour_page(run, 1, "home", "Home", "/library/home", json.dumps(snapshot())))
        asyncio.run(self.plugin.ui_tour_step(run, 2, "home-club", "Club"))
        # Steam's interface reloads: a fresh frontend asks at its start (the backend may even be a new process).
        fresh = self.module.Plugin.__new__(self.module.Plugin)
        fresh._agent_local = self.plugin._agent_local
        fresh._native_session_post = self.plugin._native_session_post
        answer = asyncio.run(fresh.ui_tour_recover())
        self.assertEqual((answer["pending"], answer["fresh"], answer["run"], answer["key"], answer["index"]), (True, True, run, "home-club", 2))
        index = tour.read_json(str(self.diag / run / "index.json"))
        self.assertEqual([p["status"] for p in index["pages"]], ["new", "failed"])
        resumed = asyncio.run(fresh.ui_tour_resume(run))
        self.assertEqual((resumed["ok"], resumed["after"], resumed["keys"]), (True, 2, ["home", "home-club"]))
        asyncio.run(fresh.ui_tour_step(run, 3, "home-consoles", "Consoles"))
        asyncio.run(fresh.ui_tour_page(run, 3, "home-consoles", "Consoles", "/library/home", json.dumps(snapshot())))
        summary = asyncio.run(fresh.ui_tour_finish(run, False))
        self.assertEqual([p["key"] for p in summary["pages"]], ["home", "home-club", "home-consoles"])
        self.assertEqual(asyncio.run(fresh.ui_tour_recover()), {"pending": False})
        self.assertEqual(asyncio.run(fresh.ui_tour_resume(run))["error"], "not_resumable")

    def test_pages_need_a_started_run_and_good_names(self):
        self.agent()
        self.assertEqual(asyncio.run(self.plugin.ui_tour_page("ui-tour-3.3.16-20261202-101500", 1, "home"))["error"], "no_run")
        start = asyncio.run(self.plugin.ui_tour_start())
        self.assertEqual(asyncio.run(self.plugin.ui_tour_page(start["run"], 1, "../home"))["error"], "bad_key")
        self.assertEqual(asyncio.run(self.plugin.ui_tour_open_folder("../../Windows"))["error"], "bad_run")
        self.assertEqual(asyncio.run(self.plugin.ui_tour_finish("ui-tour-3.3.16-20261202-999999"))["error"], "no_run")


# 3.4.2: after Core updated itself, the UI Tour is offered once per version (src/coreUpdatePrompt.ts).
class UpdatePromptTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.diagnostics = os.path.join(self.temp.name, "GamingMode", "diagnostics")
        os.makedirs(self.diagnostics)
        self.seen = os.path.join(self.temp.name, "GamingMode", tour.SEEN)

    def test_offered_once_after_the_version_changed(self):
        self.assertFalse(tour.update_prompt(self.diagnostics, "3.4.1")["prompt"], "the first start with nothing known is a new install")
        self.assertEqual(tour.read_json(self.seen)["version"], "3.4.1")
        self.assertFalse(tour.update_prompt(self.diagnostics, "3.4.1")["prompt"], "the same version again")
        answer = tour.update_prompt(self.diagnostics, "3.4.2")
        self.assertEqual((answer["prompt"], answer["previous"]), (True, "3.4.1"))
        self.assertFalse(tour.update_prompt(self.diagnostics, "3.4.2")["prompt"], "once per version")
        self.assertEqual(tour.read_json(self.seen), {"format": 1, "version": "3.4.2", "prompted": "3.4.2"})

    def test_before_3_4_2_the_newest_tour_stands_in(self):
        os.makedirs(os.path.join(self.diagnostics, "ui-tour-3.4.0-20261203-123134"))
        os.makedirs(os.path.join(self.diagnostics, "ui-tour-3.4.1-20261203-144620"))
        answer = tour.update_prompt(self.diagnostics, "3.4.2")
        self.assertEqual((answer["prompt"], answer["previous"]), (True, "3.4.1"))
        self.assertFalse(tour.update_prompt(self.diagnostics, "3.4.2")["prompt"])

    def test_a_tour_of_this_version_or_an_unknown_version_offers_nothing(self):
        os.makedirs(os.path.join(self.diagnostics, "ui-tour-3.4.2-20261204-101500"))
        self.assertFalse(tour.update_prompt(self.diagnostics, "3.4.2")["prompt"])
        self.assertFalse(tour.update_prompt(self.diagnostics, "0.0.0")["prompt"])
        self.assertFalse(tour.update_prompt(self.diagnostics, "../x")["prompt"])

    def test_a_rollback_is_a_change_too(self):
        tour.update_prompt(self.diagnostics, "3.4.2")
        self.assertTrue(tour.update_prompt(self.diagnostics, "3.4.1")["prompt"])


if __name__ == "__main__":
    unittest.main()
