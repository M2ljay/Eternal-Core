import importlib.util
import json
import os
import tempfile
import unittest

# Eternal Core Mark IV form: the boot sequence's hand-off cue (quick_settings/core_boot_cue.py), which the Gaming Mode
# agent writes (BootHandoff.cs) and Core's plugin reads.
_PATH = os.path.join(os.path.dirname(__file__), "..", "quick_settings", "core_boot_cue.py")
_spec = importlib.util.spec_from_file_location("core_boot_cue_under_test", _PATH)
cue = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cue)

NOW = 1_780_000_000_000


class CoreBootCueTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp()

    def write(self, data, raw=None):
        with open(os.path.join(self.folder, cue.CUE_NAME), "w", encoding="utf-8") as handle:
            handle.write(raw if raw is not None else json.dumps(data))

    def test_fresh_boot_cue_is_read(self):
        self.write({"kind": "boot", "id": "a1", "at": NOW - 2000, "state": "prelude", "reducedMotion": False})
        self.assertEqual(cue.read_cue(self.folder, NOW), {"kind": "boot", "id": "a1", "state": "prelude", "ageMs": 2000, "reducedMotion": False})

    def test_stale_cues_are_ignored(self):
        self.write({"kind": "boot", "id": "a", "at": NOW - cue.BOOT_FRESH_MS - 1, "state": "handedOff"})
        self.assertIsNone(cue.read_cue(self.folder, NOW))
        self.write({"kind": "wake", "id": "b", "at": NOW - cue.WAKE_FRESH_MS - 1, "state": "handedOff"})
        self.assertIsNone(cue.read_cue(self.folder, NOW))
        self.write({"kind": "wake", "id": "b", "at": NOW - 1000, "state": "handedOff", "reducedMotion": True})
        self.assertEqual(cue.read_cue(self.folder, NOW)["reducedMotion"], True)

    def test_malformed_or_missing_is_none(self):
        self.assertIsNone(cue.read_cue(self.folder, NOW))
        self.assertIsNone(cue.read_cue("", NOW))
        for bad in ({"kind": "video", "id": "a", "at": NOW, "state": "prelude"}, {"kind": "boot", "id": "", "at": NOW, "state": "prelude"},
                    {"kind": "boot", "id": "a", "at": True, "state": "prelude"}, {"kind": "boot", "id": "a", "at": NOW, "state": "done"},
                    {"kind": "boot", "id": "a" * 65, "at": NOW, "state": "prelude"}, [1, 2]):
            self.write(bad)
            self.assertIsNone(cue.read_cue(self.folder, NOW), bad)
        self.write(None, raw="{not json")
        self.assertIsNone(cue.read_cue(self.folder, NOW))
        self.write(None, raw=" " * 5000)
        self.assertIsNone(cue.read_cue(self.folder, NOW))

    def test_a_bom_written_by_windows_is_accepted(self):
        with open(os.path.join(self.folder, cue.CUE_NAME), "w", encoding="utf-8-sig") as handle:
            handle.write(json.dumps({"kind": "boot", "id": "x", "at": NOW, "state": "skipped"}))
        self.assertEqual(cue.read_cue(self.folder, NOW)["state"], "skipped")


if __name__ == "__main__":
    unittest.main()
