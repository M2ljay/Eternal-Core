"""Core 3.5.1 (Mark V toasts): the toast window's side of the one toast system (quick_settings/core_notifications.py):
tones and tiers through allow-lists, the lane a Steam panel leaves, controller pictures read only from the PC's own
folder by allowed name, RetroAchievements badges as the only new image host, and the auto-screenshot setting."""
import importlib.util
import os
import tempfile
import unittest


def _load():
    path = os.path.join(os.path.dirname(__file__), "..", "quick_settings", "core_notifications.py")
    spec = importlib.util.spec_from_file_location("core3501_notify", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


notify = _load()
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


class ToastItemTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.core = notify.CoreNotifications(os.path.join(self.temp.name, "settings"), os.path.join(self.temp.name, "plugin"))

    def tearDown(self):
        self.temp.cleanup()

    def test_tone_comes_from_the_frontend_or_the_kind(self):
        self.assertEqual(self.core.item({"kind": "achievement", "title": "A", "tone": "hardcore"})["tone"], "hardcore")
        self.assertEqual(self.core.item({"kind": "achievement", "title": "A", "tone": "rainbow"})["tone"], "achievement", "unknown tone")
        self.assertEqual(self.core.item({"kind": "download", "title": "Done"})["tone"], "download")
        self.assertEqual(self.core.item({"kind": "system", "title": "Jarvis", "body": "Hi"})["tone"], "jarvis")
        self.assertEqual(self.core.item({"kind": "system", "title": "Core"})["tone"], "core")
        self.assertEqual(self.core.item({"kind": "controller", "title": "Pad", "body": "Controller disconnected"})["tone"], "controller-off")
        mastery = self.core.item({"kind": "achievement", "title": "A", "nova": True})
        self.assertEqual(mastery["tone"], "mastery")
        self.assertTrue(mastery["nova"])

    def test_tier_kicker_badge_points_are_checked(self):
        item = self.core.item({"kind": "achievement", "title": "A", "tier": "ultra", "kicker": "<b>Ultra</b> rare", "badge": "Hardcore", "points": 25})
        self.assertEqual(item["tier"], "ultra")
        self.assertEqual(item["kicker"], "Ultra rare")
        self.assertEqual(item["badge"], "Hardcore")
        self.assertEqual(item["points"], 25)
        odd = self.core.item({"kind": "achievement", "title": "A", "tier": "legendary", "points": "lots"})
        self.assertEqual(odd["tier"], "")
        self.assertEqual(odd["points"], 0)
        self.assertEqual(self.core.item({"kind": "achievement", "title": "A", "points": 99999})["points"], 0)

    def test_the_lane_a_panel_leaves(self):
        self.assertEqual(notify.toast_lane(""), (0.0, 1.0))
        self.assertEqual(notify.toast_lane("right"), (0.0, 0.74))
        self.assertEqual(notify.toast_lane("left"), (0.18, 1.0))
        item = self.core.item({"kind": "system", "title": "Core", "avoid": "right"})
        self.assertEqual((item["lane_left"], item["lane_right"]), (0.0, 0.74))
        self.assertEqual(item["position"], "bottom-center", "the default place")

    def test_retroachievements_badges_are_the_only_new_image_host(self):
        self.assertEqual(notify.safe_image_url("https://media.retroachievements.org/Badge/123.png"), "https://media.retroachievements.org/Badge/123.png")
        self.assertEqual(notify.safe_image_url("https://retroachievements.org/Badge/123.png"), "")
        self.assertEqual(notify.safe_image_url("https://media.retroachievements.org.evil.com/x.png"), "")
        self.assertEqual(notify.safe_image_url("http://media.retroachievements.org/Badge/1.png"), "")
        self.assertEqual(notify.safe_image_url("https://cdn.cloudflare.steamstatic.com/a.jpg"), "https://cdn.cloudflare.steamstatic.com/a.jpg")

    def test_auto_screenshot_is_stored(self):
        self.assertFalse(self.core.load()["auto_screenshot"])
        self.assertTrue(self.core.save({"auto_screenshot": True})["auto_screenshot"])
        self.assertTrue(notify.CoreNotifications(self.core.settings_dir, self.core.plugin_dir).load()["auto_screenshot"])


class ControllerPictureTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.folder = os.path.join(self.temp.name, "GamingMode", "controllers")
        os.makedirs(self.folder)

    def tearDown(self):
        self.temp.cleanup()

    def write(self, name, data=PNG):
        with open(os.path.join(self.folder, name), "wb") as handle:
            handle.write(data)

    def test_only_allowed_names_and_real_pngs(self):
        self.write("dualsense.png")
        self.write("xbox.png", b"GIF89a....")
        self.write("evil.png")
        self.assertEqual(notify.controller_image("dualsense", self.temp.name), os.path.join(self.folder, "dualsense.png"))
        self.assertEqual(notify.controller_image("xbox", self.temp.name), "", "not a PNG")
        self.assertEqual(notify.controller_image("evil", self.temp.name), "", "not an allowed name")
        self.assertEqual(notify.controller_image("../dualsense", self.temp.name), "")
        self.assertEqual(notify.controller_image("steam", self.temp.name), "", "missing: the window draws a glyph")
        self.assertEqual(notify.controller_image("dualsense", ""), "", "no APPDATA")

    def test_never_a_link(self):
        target = os.path.join(self.temp.name, "outside.png")
        with open(target, "wb") as handle:
            handle.write(PNG)
        try:
            os.symlink(target, os.path.join(self.folder, "n64.png"))
        except (OSError, NotImplementedError):
            self.skipTest("no symlinks here")
        self.assertEqual(notify.controller_image("n64", self.temp.name), "")

    def test_the_names_match_the_frontend(self):
        here = os.path.dirname(__file__)
        with open(os.path.join(here, "..", "src", "coreToastStyle.ts"), encoding="utf-8") as handle:
            ts = handle.read()
        for name in notify.CONTROLLER_ART:
            self.assertIn('"%s"' % name, ts)

    def test_no_controller_picture_in_the_plugin(self):
        root = os.path.join(os.path.dirname(__file__), "..")
        for folder, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in ("node_modules", ".git")]
            for name in files:
                self.assertFalse(name.lower() in {n + ".png" for n in notify.CONTROLLER_ART}, os.path.join(folder, name))


if __name__ == "__main__":
    unittest.main()
