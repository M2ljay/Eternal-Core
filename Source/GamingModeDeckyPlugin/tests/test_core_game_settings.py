# Eternal Core 3.5.4, Core game settings (docs/eternal/GAME-SETTINGS.md): the pure half of the AMD and Lossless Scaling
# groups (quick_settings/core_game_settings.py). Run by tests/core3504-gamesettings.test.mjs, or alone:
#   python -m unittest tests/test_core_game_settings.py
import importlib.util
import os
import unittest

_HERE = os.path.dirname(os.path.abspath(__file__))
_SPEC = importlib.util.spec_from_file_location("core_game_settings", os.path.join(_HERE, "..", "quick_settings", "core_game_settings.py"))
gs = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(gs)


def normalize(settings):
    # quick_settings' AMD pairings (main.py _normalize_amd_profile): Chill turns Anti-Lag and Boost off; RSR turns Image
    # Sharpening off.
    result = dict(settings)
    if result.get("rsr") and result.get("sharpening"):
        result["sharpening"] = False
    if result.get("chill"):
        result["antilag"] = False
        result["boost"] = False
    return result


# The helper's status on an RX 9070 XT (shape of amd/Program.cs's answer; wfvr since 3.5.4).
STATUS = {
    "ok": True, "gpu": True,
    "rsr": {"supported": True, "enabled": False, "sharpness": 75},
    "afmf": {"supported": True, "enabled": False},
    "antilag": {"supported": True, "enabled": True},
    "chill": {"supported": True, "enabled": False, "min": 60, "max": 120},
    "boost": {"supported": True, "enabled": False, "resolution": 83},
    "enhanced_sync": {"supported": False},
    "sharpening": {"supported": True, "enabled": False, "value": 80},
    "wfvr": {"supported": True, "mode": 1},
}


class AmdTests(unittest.TestCase):
    def test_only_supported_controls_and_hidden_off_amd(self):
        self.assertEqual(gs.amd_supported_controls(STATUS), ["rsr", "afmf", "antilag", "boost", "sharpening", "sharpening_value", "wfvr"])
        self.assertEqual(gs.amd_supported_controls({"ok": False, "message": "ADLX initialize failed"}), [])
        self.assertEqual(gs.amd_supported_controls({"ok": True, "gpu": False}), [])
        self.assertFalse(gs.amd_view({}, {"ok": False})["available"])
        older = dict(STATUS)
        del older["wfvr"]
        self.assertNotIn("wfvr", gs.amd_supported_controls(older), "the shipped helper before a rebuild: no WFVR row")

    def test_choices_as_it_is_on_off(self):
        settings, chosen = gs.amd_choose({}, "afmf", True)
        self.assertEqual((settings["afmf"], chosen), (True, ["afmf"]))
        settings, chosen = gs.amd_choose({"amd_settings": settings, "amd_chosen": chosen}, "afmf", None)
        self.assertEqual(chosen, [], "As it is drops the choice")
        settings, chosen = gs.amd_choose({}, "sharpening_value", 60)
        self.assertEqual(sorted(chosen), ["sharpening", "sharpening_value"], "a strength is a choice to sharpen")
        with self.assertRaises(ValueError):
            gs.amd_choose({}, "afmf", 1)
        with self.assertRaises(ValueError):
            gs.amd_choose({}, "wfvr", 7)
        self.assertEqual(gs.amd_choices({"amd_auto_enabled": True, "amd_settings": {"rsr": True}}), {}, "a legacy snapshot profile has no choices")

    def test_activation_changes_only_the_choices(self):
        baseline = {"rsr": False, "afmf": False, "antilag": True, "chill": False, "boost": True, "sharpening": True}
        settings, chosen = gs.amd_choose({}, "rsr", True)
        target = gs.amd_activation_target(baseline, settings, chosen, normalize)
        self.assertTrue(target["rsr"])
        self.assertFalse(target["sharpening"], "AMD's own pairing: RSR turns Image Sharpening off")
        self.assertTrue(target["antilag"] and target["boost"], "everything else as it was")
        settings, chosen = gs.amd_frame_cap(chosen, settings, 60)
        target = gs.amd_activation_target(baseline, settings, chosen, normalize)
        self.assertEqual((target["chill"], target["chill_min"], target["chill_max"], target["antilag"]), (True, 60, 60, False))
        settings, chosen = gs.amd_frame_cap(chosen, settings, None)
        self.assertNotIn("chill", chosen)

    def test_restore_only_what_still_holds_cores_value(self):
        baseline = {"rsr": False, "afmf": False, "antilag": True, "sharpening": False}
        applied = {"rsr": True, "afmf": True, "antilag": True, "sharpening": False}
        current = {"rsr": True, "afmf": False, "antilag": True, "sharpening": False}  # AFMF turned off by hand meanwhile
        target, restored, kept = gs.amd_restore_target(baseline, applied, current, normalize)
        self.assertEqual(restored, ["rsr"])
        self.assertFalse(target["rsr"])
        self.assertFalse(target["afmf"])
        current = {"rsr": True, "afmf": True, "antilag": True, "sharpening": False}
        target, restored, kept = gs.amd_restore_target(baseline, applied, current, normalize)
        self.assertEqual(restored, ["afmf", "rsr"])
        # Core turned RSR off for the game; during it the user turned Image Sharpening on. RSR cannot go back on without
        # turning the user's sharpening off (AMD runs one of the two), so it stays off.
        baseline = {"rsr": True, "sharpening": False}
        applied = {"rsr": False, "sharpening": False}
        current = {"rsr": False, "sharpening": True}
        target, restored, kept = gs.amd_restore_target(baseline, applied, current, normalize)
        self.assertEqual(restored, [])
        self.assertEqual(sorted(kept), ["rsr", "sharpening"])
        self.assertEqual((target["rsr"], target["sharpening"]), (False, True), "the user's choice stays")


class LosslessTests(unittest.TestCase):
    SETTINGS = {"scaling_type": "Off", "scaling_mode": "Auto", "scale_factor": 1.5, "frame_generation": "LSFG3", "lsfg3_multiplier": 2,
                "lsfg_flow_scale": 100, "sharpness": 5, "capture_api": "DXGI", "lsfg2_mode": "X2"}

    def test_rows_follow_their_parent(self):
        ids = [row["id"] for row in gs.ls_rows(self.SETTINGS)]
        self.assertEqual(ids, ["scaling_type", "scaling_mode", "frame_generation", "lsfg3_multiplier", "lsfg_flow_scale", "sharpness", "capture_api"])
        custom = gs.ls_apply(self.SETTINGS, "scaling_mode", "Custom")
        self.assertIn("scale_factor", [row["id"] for row in gs.ls_rows(custom)])
        lsfg2 = gs.ls_apply(self.SETTINGS, "frame_generation", "LSFG2")
        self.assertEqual([row["id"] for row in gs.ls_rows(lsfg2)][3], "lsfg2_mode")

    def test_values_validated(self):
        self.assertEqual(gs.ls_apply(self.SETTINGS, "lsfg3_multiplier", 3)["lsfg3_mode"], "FIXED")
        self.assertEqual(gs.ls_apply(self.SETTINGS, "scale_factor", 2)["scale_factor"], 2.0)
        for option, value in (("lsfg3_multiplier", 20), ("capture_api", "Injected"), ("sharpness", True), ("hotkey", "F1")):
            with self.assertRaises(ValueError):
                gs.ls_apply(self.SETTINGS, option, value)

    def test_settings_xml_write_rules(self):
        text = "<Settings><GameProfiles><Profile><Title>Default</Title></Profile></GameProfiles></Settings>"
        self.assertEqual(gs.ls_write_verdict(text, text, 100.0, 105.0), "ok")
        self.assertEqual(gs.ls_write_verdict(text, text, 100.0, 100.5), "busy", "changed half a second ago: maybe mid-write")
        self.assertEqual(gs.ls_write_verdict(text, text + " ", 100.0, 105.0), "changed", "Lossless Scaling's own change wins")
        self.assertEqual(gs.ls_write_verdict("", "", None, 105.0), "changed")
        names = ["Settings.xml"] + [gs.ls_backup_name("2026121%d-210000" % day) for day in range(7)] + ["Settings.xml.core-backup-mine.txt"]
        self.assertEqual(gs.ls_backups_to_drop(names), [gs.ls_backup_name("20261210-210000"), gs.ls_backup_name("20261211-210000")])


class RequestTests(unittest.TestCase):
    def test_requests(self):
        self.assertEqual(gs.parse_amd_request({"appId": 1091500, "control": "afmf", "value": True}), (1091500, "afmf", True))
        self.assertEqual(gs.parse_amd_request({"appId": 1091500, "control": "wfvr", "value": None}), (1091500, "wfvr", None))
        self.assertIsNone(gs.parse_amd_request({"appId": 1091500, "control": "chill", "value": True}), "the frame cap is the Living room's row")
        self.assertIsNone(gs.parse_amd_request({"appId": 0, "control": "afmf", "value": True}))
        self.assertIsNone(gs.parse_amd_request({"appId": 1, "control": "afmf", "value": True, "path": "x"}))
        self.assertEqual(gs.parse_ls_request({"appId": 5, "option": "capture_api", "value": "WGC"}), (5, "capture_api", "WGC"))
        self.assertIsNone(gs.parse_ls_request({"appId": 5, "option": "hotkey", "value": "F1"}))


class OverlayLsfgPill(unittest.TestCase):
    """3.5.6: the multiplier Core's performance overlay shows for the running game's own Lossless Scaling profile."""

    def test_multipliers(self):
        on = lambda **settings: {"auto_enabled": True, "settings": settings}
        self.assertEqual(gs.ls_lsfg_multiplier(on(frame_generation="LSFG1")), "2x")
        self.assertEqual(gs.ls_lsfg_multiplier(on(frame_generation="LSFG2", lsfg2_mode="X3")), "3x")
        self.assertEqual(gs.ls_lsfg_multiplier(on(frame_generation="LSFG3", lsfg3_mode="FIXED", lsfg3_multiplier=4)), "4x")

    def test_no_pill(self):
        self.assertEqual(gs.ls_lsfg_multiplier(None), "")
        self.assertEqual(gs.ls_lsfg_multiplier({"auto_enabled": False, "settings": {"frame_generation": "LSFG1"}}), "", "profile off")
        self.assertEqual(gs.ls_lsfg_multiplier({"auto_enabled": True, "settings": {"frame_generation": "Off"}}), "")
        self.assertEqual(gs.ls_lsfg_multiplier({"auto_enabled": True, "settings": {"frame_generation": "LSFG3", "lsfg3_mode": "ADAPTIVE"}}), "", "adaptive: no fixed multiplier")
        self.assertEqual(gs.ls_lsfg_multiplier({"auto_enabled": True, "settings": {"frame_generation": "LSFG2", "lsfg2_mode": "X9"}}), "", "never guessed")
        self.assertEqual(gs.ls_lsfg_multiplier({"auto_enabled": True, "settings": {"frame_generation": "LSFG3", "lsfg3_multiplier": True}}), "")


if __name__ == "__main__":
    unittest.main()
