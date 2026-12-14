import ast
import importlib.util
import json
import os
import sys
import tempfile
import unittest

# Eternal Core 3.5.5 (Mark V milestone 2, "Foundations"): the files Core's plugin keeps for the update check
# (core-smoke.json) and the Steam beta check (steam-lab.json), quick_settings/core_foundations.py.
HERE = os.path.dirname(__file__)
MODULE_PATH = os.path.join(HERE, "..", "quick_settings", "core_foundations.py")
_spec = importlib.util.spec_from_file_location("core_foundations_under_test", MODULE_PATH)
cf = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cf)


def report(**extra):
    base = {"version": "3.5.5", "plugin": "3.5.5", "from": "3.5.4", "kind": "full", "at": "2026-12-14T03:00:00.000Z", "ok": True, "ms": 6400,
            "steps": [{"key": "agent", "status": "ok"}, {"key": "backup", "status": "warning", "reason": "not set up"}]}
    base.update(extra)
    return base


def lab(ok=True, changes=None, good=None):
    record = {"last": {"steamVersion": "1765432100", "branch": "stable", "at": "2026-12-14T04:00:00.000Z", "ok": ok, "maps": 30, "targets": 180,
                       "changes": changes or {}}}
    if good is not None:
        record["good"] = good
    return record


class UpdateCheck(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp()

    def test_due_once_per_build(self):
        first = cf.smoke_due(self.folder, "3.5.5", "3.5.5")
        self.assertEqual(first, {"due": True, "from": None, "build": "3.5.5/3.5.5"})
        self.assertEqual(cf.save_smoke(self.folder, report()), {"ok": True})
        self.assertFalse(cf.smoke_due(self.folder, "3.5.5", "3.5.5")["due"])
        # A smaller update of Core's plugin is a new build of its own.
        self.assertEqual(cf.smoke_due(self.folder, "3.5.5", "3.5.6"), {"due": True, "from": "3.5.5", "build": "3.5.5/3.5.6"})

    def test_from_falls_back_to_the_version_seen(self):
        with open(os.path.join(self.folder, cf.SEEN), "w", encoding="utf-8") as handle:
            json.dump({"format": 1, "version": "3.5.4"}, handle)
        self.assertEqual(cf.smoke_due(self.folder, "3.5.5", "3.5.5")["from"], "3.5.4")

    def test_strange_versions_are_never_due(self):
        self.assertFalse(cf.smoke_due(self.folder, "0.0.0", "0.0.0")["due"])
        self.assertFalse(cf.smoke_due(self.folder, "../x", "3.5.5")["due"])

    def test_the_verdict_must_agree_with_the_steps(self):
        self.assertIsNone(cf.clean_smoke(report(ok=True, steps=[{"key": "home", "status": "failed"}])))
        self.assertIsNone(cf.clean_smoke(report(ok=False, steps=[{"key": "home", "status": "ok"}])))
        self.assertIsNotNone(cf.clean_smoke(report(ok=False, steps=[{"key": "home", "status": "failed", "reason": "Home did not draw"}])))

    def test_unknown_keys_statuses_and_kinds_are_refused(self):
        for bad in (report(kind="magic"), report(version="3.5"), report(at="yesterday"), report(steps=[{"key": "rm", "status": "ok"}]),
                    report(steps=[{"key": "home", "status": "fine"}]), report(steps=[{"key": "home", "status": "ok"}, {"key": "home", "status": "ok"}])):
            self.assertIsNone(cf.clean_smoke(bad))
        self.assertEqual(cf.save_smoke(self.folder, "x"), {"ok": False, "error": "invalid"})

    def test_reasons_are_one_short_line(self):
        clean = cf.clean_smoke(report(ok=False, steps=[{"key": "home", "status": "failed", "reason": "a\nb\x07" + "x" * 400}]))
        self.assertEqual(len(clean["steps"][0]["reason"]), 160)
        self.assertNotIn("\n", clean["steps"][0]["reason"])

    def test_written_atomically_and_read_back(self):
        cf.save_smoke(self.folder, report())
        self.assertEqual(cf.read_smoke(self.folder)["ms"], 6400)
        self.assertFalse(any(name.endswith(".tmp") for name in os.listdir(self.folder)))


class SteamLab(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp()

    def test_a_clean_run_and_a_changed_run(self):
        self.assertEqual(cf.save_lab(self.folder, lab(True)), {"ok": True})
        changed = lab(False, {"keys": ["gamepaddialog.FieldChildren", "<bad>"], "routes": ["/library/home"]})
        self.assertEqual(cf.save_lab(self.folder, changed), {"ok": True})
        read = cf.read_lab(self.folder)
        self.assertEqual(read["last"]["changes"]["keys"], ["gamepaddialog.FieldChildren"])
        self.assertEqual(read["last"]["changes"]["routes"], ["/library/home"])

    def test_verdict_agrees_with_changes(self):
        self.assertIsNone(cf.clean_lab(lab(True, {"keys": ["a.B"]})))
        self.assertIsNone(cf.clean_lab(lab(False, {})))

    def test_the_good_snapshot_is_names_only_and_bounded(self):
        good = {"steamVersion": "1764000000", "branch": "stable", "at": "2026-12-01T04:00:00Z",
                "snapshot": {"keys": ["k%d" % i for i in range(5000)] + ["C:\\Users\\x"], "maps": ["quickaccess"]}}
        clean = cf.clean_lab(lab(True, good=good))
        self.assertEqual(len(clean["good"]["snapshot"]["keys"]), cf.MAX_GOOD_NAMES)
        self.assertNotIn("C:\\Users\\x", clean["good"]["snapshot"]["keys"])

    def test_branch_and_version_rules(self):
        record = lab(True)
        record["last"]["branch"] = "bad branch"
        self.assertIsNone(cf.clean_lab(record))
        record = lab(True)
        record["last"]["steamVersion"] = "x1"
        self.assertIsNone(cf.clean_lab(record))

    def test_class_map_export_for_ci(self):
        diagnostics = os.path.join(self.folder, "diagnostics")
        answer = cf.export_class_maps(diagnostics, "1765432100", {"quickaccess": ["Tab", "Title", "<x>"], "Bad Name": ["x"]}, "2026-12-14T04:00:00Z")
        self.assertEqual(answer, {"ok": True, "file": "steam-class-maps-1765432100.json"})
        with open(os.path.join(diagnostics, "steam-lab", answer["file"]), encoding="utf-8") as handle:
            data = json.load(handle)
        self.assertEqual(list(data["maps"]), ["quickaccess"])
        self.assertEqual(data["maps"]["quickaccess"]["keys"], ["Tab", "Title"])
        self.assertEqual(cf.export_class_maps(diagnostics, "../x", {}, ""), {"ok": False, "error": "invalid"})


class FrozenRuntime(unittest.TestCase):
    def test_module_level_imports_are_in_deckys_frozen_python(self):
        with open(os.path.join(HERE, "decky_frozen_stdlib.txt"), encoding="utf-8") as handle:
            have = {line.strip() for line in handle if line.strip() and not line.startswith("#")}
        have |= set(sys.builtin_module_names)
        with open(MODULE_PATH, encoding="utf-8") as handle:
            tree = ast.parse(handle.read())
        names = {alias.name for node in ast.walk(tree) if isinstance(node, ast.Import) for alias in node.names}
        self.assertEqual(sorted(name for name in names if name not in have), [])

    def test_the_backend_and_its_copy_are_identical(self):
        own = os.path.join(HERE, "..")
        copy = os.path.join(HERE, "..", "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode")
        for relative in ("main.py", os.path.join("quick_settings", "core_foundations.py")):
            with open(os.path.join(own, relative), "rb") as a, open(os.path.join(copy, relative), "rb") as b:
                self.assertEqual(a.read(), b.read(), relative)


if __name__ == "__main__":
    unittest.main()
