# Eternal Core 3.5.7, Lossless Scaling in game (docs/eternal/GAME-SETTINGS.md "3.5.7 In game"): the pure half in
# quick_settings/core_game_settings.py. Run by tests/core3507-living.test.mjs, or alone:
#   python -m unittest tests/test_core3507_lsfg.py
import importlib.util
import os
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_SPEC = importlib.util.spec_from_file_location("core_game_settings", os.path.join(_HERE, "..", "quick_settings", "core_game_settings.py"))
gs = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(gs)


def profile(on=True, **settings):
    return {"auto_enabled": on, "settings": settings}


class QuickView(unittest.TestCase):
    def test_lsfg3_fixed(self):
        view = gs.ls_quick_view(1091500, True, profile(frame_generation="LSFG3", lsfg3_mode="FIXED", lsfg3_multiplier=3), "none")
        self.assertEqual(view["on"], True)
        self.assertEqual(view["multiplier"], "3x")
        self.assertEqual(view["multipliers"], ["2x", "3x", "4x"])
        self.assertEqual(view["pill"], "3x")
        self.assertEqual(view["ui"], "none")
        self.assertIsNone(view["latencyMs"], "no real latency source: nothing shown")

    def test_off_profile_has_no_pill(self):
        view = gs.ls_quick_view(1, True, profile(False, frame_generation="LSFG3", lsfg3_multiplier=2))
        self.assertEqual((view["on"], view["pill"]), (False, ""))

    def test_lsfg2_and_lsfg1_and_adaptive(self):
        self.assertEqual(gs.ls_quick_view(1, True, profile(frame_generation="LSFG2", lsfg2_mode="X4"))["multiplier"], "4x")
        one = gs.ls_quick_view(1, True, profile(frame_generation="LSFG1"))
        self.assertEqual((one["multiplier"], one["multipliers"]), ("2x", []))
        adaptive = gs.ls_quick_view(1, True, profile(frame_generation="LSFG3", lsfg3_mode="ADAPTIVE", lsfg3_multiplier=3))
        self.assertEqual(adaptive["multiplier"], "", "adaptive has no fixed multiplier to show")

    def test_not_installed(self):
        view = gs.ls_quick_view(1, False, profile(frame_generation="LSFG3", lsfg3_multiplier=2))
        self.assertEqual((view["found"], view["on"], view["pill"]), (False, False, ""))

    def test_latency_only_from_a_real_source(self):
        self.assertIsNone(gs.LS_LATENCY_SOURCE)
        self.assertIsNone(gs.ls_quick_view(1, True, profile(), latency_ms=12.5)["latencyMs"], "never shown without a source")


class Requests(unittest.TestCase):
    def test_parse(self):
        self.assertEqual(gs.parse_ls_quick({"appId": 5, "on": True}), (5, "on", True))
        self.assertEqual(gs.parse_ls_quick({"appId": 5, "multiplier": "3x"}), (5, "multiplier", "3x"))
        for bad in ({"appId": 0, "on": True}, {"appId": 5, "on": 1}, {"appId": 5, "multiplier": "5x"}, {"appId": 5, "on": True, "multiplier": "2x"}, {"appId": 5}, None):
            self.assertIsNone(gs.parse_ls_quick(bad), bad)

    def test_multiplier_step(self):
        self.assertEqual(gs.ls_quick_multiplier({"frame_generation": "LSFG3"}, "4x"), ("lsfg3_multiplier", 4))
        self.assertEqual(gs.ls_quick_multiplier({"frame_generation": "LSFG2"}, "3x"), ("lsfg2_mode", "X3"))
        self.assertIsNone(gs.ls_quick_multiplier({"frame_generation": "LSFG1"}, "2x"))
        self.assertIsNone(gs.ls_quick_multiplier({"frame_generation": "Off"}, "2x"))
        # LSFG 3's multiplier sets fixed mode (ls_apply), so the pill can show it.
        self.assertEqual(gs.ls_apply({"lsfg3_mode": "ADAPTIVE"}, "lsfg3_multiplier", 4)["lsfg3_mode"], "FIXED")


class OwnWindow(unittest.TestCase):
    def test_only_its_own_window_counts(self):
        windows = [
            {"hwnd": 1, "visible": True, "cls": "HwndWrapper[LosslessScaling;;abc]", "exstyle": 0x100, "width": 1100, "height": 700},
            {"hwnd": 2, "visible": True, "cls": "LosslessScaling", "exstyle": 0x80028, "width": 3840, "height": 2160},
            {"hwnd": 3, "visible": True, "cls": "SomeOutput", "exstyle": gs.WS_EX_LAYERED | gs.WS_EX_TRANSPARENT, "width": 3840, "height": 2160},
            {"hwnd": 4, "visible": False, "cls": "HwndWrapper[LosslessScaling;;def]", "exstyle": 0, "width": 1100, "height": 700},
            {"hwnd": 5, "visible": True, "cls": "tooltips_class32", "exstyle": 0, "width": 40, "height": 20},
        ]
        self.assertEqual(gs.ls_own_windows(windows), [1])
        self.assertEqual(gs.ls_own_windows([]), [])
        self.assertEqual(gs.ls_own_windows(None), [])


if __name__ == "__main__":
    unittest.main()
