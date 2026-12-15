import ast
import importlib.util
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timezone

# Eternal Core 3.5.7 (Mark V milestone 1, the baseline): quick_settings/core_baseline.py, the three measures the UI
# tour's Baseline page named "n/a" until now.
HERE = os.path.dirname(__file__)
MODULE_PATH = os.path.join(HERE, "..", "quick_settings", "core_baseline.py")
_spec = importlib.util.spec_from_file_location("core_baseline_under_test", MODULE_PATH)
cb = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cb)
NOW = 1_800_000_000_000


class PowerOn(unittest.TestCase):
    def test_firmware_plus_windows_start_to_the_boot_frame(self):
        # Windows started 40 s ago (uptime), the boot frame went up 25 s ago: 15 s of Windows, 9 s of firmware.
        out = cb.power_on(NOW - 25_000, NOW, 40_000, 9_000)
        self.assertEqual(out, {"ms": 24_000, "firmwareMs": 9_000, "windowsMs": 15_000})

    def test_fast_startup_is_named_not_counted(self):
        self.assertEqual(cb.power_on(NOW - 1_000, NOW, 3 * 3600_000, 9_000), {"why": "fast startup"})

    def test_missing_parts_are_named(self):
        self.assertEqual(cb.power_on(None, NOW, 40_000, 9_000), {"why": "no boot cue"})
        self.assertEqual(cb.power_on(NOW, NOW, None, 9_000), {"why": "no Windows start"})
        self.assertEqual(cb.power_on(NOW - 50_000, NOW, 40_000, 9_000), {"why": "no Windows start"})
        self.assertEqual(cb.power_on(NOW - 25_000, NOW, 40_000, None), {"why": "no firmware time", "windowsMs": 15_000})
        self.assertEqual(cb.power_on(NOW - 25_000, NOW, 40_000, 0)["why"], "no firmware time")
        self.assertEqual(cb.power_on(True, NOW, 40_000, 9_000), {"why": "no boot cue"})

    def test_not_windows_reads_nothing(self):
        if sys.platform != "win32":
            self.assertIsNone(cb.read_firmware_ms())
            self.assertIsNone(cb.read_uptime_ms())


class UpdateSize(unittest.TestCase):
    def test_the_installed_setup_first_then_the_newest_kept_one(self):
        with tempfile.TemporaryDirectory() as root:
            install = os.path.join(root, "Core")
            rollback = os.path.join(root, "rollback")
            os.makedirs(install)
            for version, size in (("3.5.5", 500_000_000), ("3.5.6", 552_000_000), ("bad", 9_000_000_000)):
                os.makedirs(os.path.join(rollback, version))
                with open(os.path.join(rollback, version, "rollback.json"), "w", encoding="utf-8") as handle:
                    json.dump({"version": version, "installer": "Core-Setup.exe", "size": size}, handle)
            self.assertEqual(cb.update_size(install, rollback), {"bytes": 552_000_000, "version": "3.5.6", "source": "kept"})
            with open(os.path.join(install, "unins-playhub.exe"), "wb") as handle:
                handle.write(b"MZ" + b"\0" * (2 * 1024 * 1024))
            self.assertEqual(cb.update_size(install, rollback), {"bytes": 2 * 1024 * 1024 + 2, "source": "installed"})
            self.assertEqual(cb.update_size(None, os.path.join(root, "none")), {"why": "no installer"})


class DaysClean(unittest.TestCase):
    now = datetime(2026, 12, 14, 12, 0, tzinfo=timezone.utc)

    def lab(self, ok, at="2026-12-11T09:00:00.000Z"):
        return {"format": 1, "last": {"steamVersion": "1765", "branch": "stable", "at": at, "ok": ok}}

    def test_whole_days_since_the_last_clean_check(self):
        self.assertEqual(cb.days_clean(self.lab(True), self.now), {"days": 3, "steamVersion": "1765"})

    def test_a_change_is_zero_days(self):
        self.assertEqual(cb.days_clean(self.lab(False), self.now), {"days": 0, "steamVersion": "1765", "changed": True})

    def test_no_check_yet(self):
        self.assertEqual(cb.days_clean(None, self.now), {"why": "no Steam check"})
        self.assertEqual(cb.days_clean({"last": {"at": "yesterday"}}, self.now), {"why": "no Steam check"})


class Shipped(unittest.TestCase):
    def test_module_level_imports_are_in_deckys_frozen_python(self):
        with open(os.path.join(HERE, "decky_frozen_stdlib.txt"), encoding="utf-8") as handle:
            have = {line.strip() for line in handle if line.strip() and not line.startswith("#")}
        have |= set(sys.builtin_module_names) | {"winreg"}
        with open(MODULE_PATH, encoding="utf-8") as handle:
            tree = ast.parse(handle.read())
        names = {alias.name for node in ast.walk(tree) if isinstance(node, ast.Import) for alias in node.names}
        names |= {node.module for node in ast.walk(tree) if isinstance(node, ast.ImportFrom) and node.module}
        self.assertEqual(sorted(name for name in names if name not in have), [])

    def test_read_only(self):
        with open(MODULE_PATH, encoding="utf-8") as handle:
            text = handle.read()
        for forbidden in ('"w"', "'w'", "SetValue", "remove(", "unlink(", "rmtree"):
            self.assertNotIn(forbidden, text)

    def test_the_copy_in_cores_payload_is_identical(self):
        copy = os.path.join(HERE, "..", "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "quick_settings", "core_baseline.py")
        with open(MODULE_PATH, "rb") as a, open(copy, "rb") as b:
            self.assertEqual(a.read(), b.read())


if __name__ == "__main__":
    unittest.main()
