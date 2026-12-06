import importlib.util
import json
import os
import tempfile
import time
import unittest

# Mark IV safety net: the Core check's backend half (quick_settings/core_check.py): run folders, step file names, the
# report's shape (unknown steps dropped, a missing step is a failure, an interruption is never a pass) and pruning.
_PATH = os.path.join(os.path.dirname(__file__), "..", "quick_settings", "core_check.py")
_spec = importlib.util.spec_from_file_location("core_check_under_test", _PATH)
check = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(check)

STAMP = time.mktime((2026, 12, 5, 4, 15, 0, 0, 0, -1))


class CoreCheckTests(unittest.TestCase):
    def test_names(self):
        self.assertEqual(check.folder_name("3.4.12", STAMP), "core-check-3.4.12-20261205-041500")
        self.assertEqual(check.folder_name("../x", STAMP), "core-check-0.0.0-20261205-041500")
        self.assertTrue(check.valid_run("core-check-3.4.12-20261205-041500-2"))
        self.assertFalse(check.valid_run("ui-tour-3.4.12-20261205-041500"))
        self.assertFalse(check.valid_run("core-check-3.4.12-20261205-041500/.."))
        self.assertEqual(check.step_stem(3, "core-tab"), "03-core-tab")
        with self.assertRaises(ValueError):
            check.step_stem(1, "../x")

    def test_report(self):
        report = check.clean_report({"steps": [{"key": "home", "ok": True, "png": "01-home.png", "ms": 1200}, {"key": "evil", "ok": True},
                                               {"key": "agent", "ok": True, "reason": "x\x00y"}]}, "3.4.12", "update")
        self.assertFalse(report["ok"])
        self.assertIn("game-launch", report["failed"])
        self.assertEqual([step["key"] for step in report["steps"]], ["agent", "home"])
        everything = check.clean_report({"steps": [{"key": key, "ok": True} for key in check.STEP_KEYS]}, "3.4.12", "manual")
        self.assertTrue(everything["ok"])
        self.assertEqual(check.result_query(everything, "core-check-3.4.12-20261205-041500"),
                         {"ok": "1", "failed": "", "trigger": "manual", "run": "core-check-3.4.12-20261205-041500"})
        interrupted = check.clean_report({"steps": [{"key": "agent", "ok": True}], "interrupted": True}, "3.4.12", "update")
        self.assertFalse(interrupted["ok"])
        self.assertEqual(interrupted["failed"], [])
        self.assertEqual(check.clean_report({}, "3.4.12", "weird")["trigger"], "manual")

    def test_folders_and_pruning(self):
        with tempfile.TemporaryDirectory() as diagnostics:
            names = [check.start_run(diagnostics, "3.4.12", STAMP + i) for i in range(5)]
            self.assertEqual(check.start_run(diagnostics, "3.4.12", STAMP + 4), names[-1] + "-2")
            path = check.write_report(diagnostics, names[0], {"ok": True})
            self.assertEqual(json.load(open(path, encoding="utf-8")), {"ok": True})
            os.mkdir(os.path.join(diagnostics, "ui-tour-3.4.12-20261205-041500"))
            removed = check.prune(diagnostics)
            self.assertEqual(len(removed), 3)
            self.assertEqual(len(check.list_runs(diagnostics)), 3)
            self.assertTrue(os.path.isdir(os.path.join(diagnostics, "ui-tour-3.4.12-20261205-041500")), "never another kind of folder")
            self.assertIn(names[-1] + "-2", check.list_runs(diagnostics))
            with self.assertRaises(ValueError):
                check.write_report(diagnostics, "../x", {})


if __name__ == "__main__":
    unittest.main()
