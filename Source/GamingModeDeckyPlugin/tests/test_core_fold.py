"""Core 3.4.5: notifications and launch screen settings (quick_settings/core_notifications.py, core_launch_screen.py):
normalizing, the one-time carry-over from the standalone plugins' own files, and what never leaves those files."""
import importlib.util
import json
import os
import tempfile
import unittest


def _load(name):
    path = os.path.join(os.path.dirname(__file__), "..", "quick_settings", name + ".py")
    spec = importlib.util.spec_from_file_location("core_fold_" + name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


notify = _load("core_notifications")
launch = _load("core_launch_screen")


class Layout:
    """homebrew/plugins/<Core>, homebrew/settings/<Core>, homebrew/data/..."""
    def __init__(self):
        self.temp = tempfile.TemporaryDirectory()
        self.home = os.path.join(self.temp.name, "homebrew")
        self.plugin = os.path.join(self.home, "plugins", "Playhub")
        self.settings = os.path.join(self.home, "settings", "Playhub")
        os.makedirs(self.plugin)

    def __del__(self):
        try:
            self.temp.cleanup()
        except Exception:
            pass

    def write(self, parts, data):
        path = os.path.join(self.home, *parts)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(data, handle)
        return path


class NotificationsTests(unittest.TestCase):
    def test_normalize_clamps_and_fills_every_kind(self):
        s = notify.normalize({"position": "nowhere", "duration_by_kind": {"achievement": 100, "message": 7300}, "visible_kinds": {"system": False}})
        self.assertEqual(s["position"], "bottom-center")
        self.assertEqual(s["duration_by_kind"]["achievement"], 2000)
        self.assertEqual(s["duration_by_kind"]["message"], 7500)
        self.assertEqual(set(s["duration_by_kind"]), set(notify.KINDS))
        self.assertFalse(s["visible_kinds"]["system"])

    def test_carries_over_the_standalone_settings_once(self):
        layout = Layout()
        layout.write(("data", "playhub-notifications", "playhub-notifications.json"), {
            "settings_version": 2, "enabled": True, "theme": "xbox", "position": "top-center", "sound_volume": 0,
            "volume_overlay_enabled": False, "duration_by_kind": {"achievement": 9000}, "visible_kinds": {"community": False}})
        core = notify.CoreNotifications(layout.settings, layout.plugin)
        s = core.load()
        self.assertEqual(s["position"], "top-center")
        self.assertEqual(s["duration_by_kind"]["achievement"], 9000)
        self.assertFalse(s["visible_kinds"]["community"])
        self.assertFalse(s["sounds"], "volume 0 meant silence")
        self.assertFalse(s["volume_overlay"])
        self.assertEqual(s["imported_from"], "standalone")
        self.assertNotIn("theme", s)
        # Written once to Core's own file; a later change to the old file is not followed.
        layout.write(("data", "playhub-notifications", "playhub-notifications.json"), {"position": "bottom-left"})
        self.assertEqual(notify.CoreNotifications(layout.settings, layout.plugin).load()["position"], "top-center")

    def test_a_place_never_chosen_in_core_moves_to_bottom_center_and_a_chosen_one_stays(self):
        # 3.4.12 (3.4.11 tour 71): a carried-over "bottom-center" is the old plugin's default, not a choice.
        # 3.5.1 (Mark V toast spec): Bottom center is Core's default, so a place never picked in Core (the old
        # bottom-right default included) moves there; a place picked in Core, or a non-default standalone one, stays.
        self.assertEqual(notify.from_standalone({"position": "bottom-center"})["position"], "bottom-center")
        self.assertEqual(notify.from_standalone({"position": "top-left"})["position"], "top-left", "a standalone choice")
        self.assertEqual(notify.normalize({"position": "bottom-right"})["position"], "bottom-center", "the old default moves")
        self.assertEqual(notify.normalize({"position": "bottom-right", "position_chosen": True})["position"], "bottom-right", "chosen: kept")
        layout = Layout()
        layout.write(("data", "playhub-notifications", "playhub-notifications.json"), {"position": "bottom-center"})
        core = notify.CoreNotifications(layout.settings, layout.plugin)
        self.assertEqual(core.load()["position"], "bottom-center")
        s = core.save({"position": "bottom-right"})
        self.assertEqual(s["position"], "bottom-right", "a place picked in Core is kept")
        self.assertTrue(s["position_chosen"])
        self.assertEqual(notify.CoreNotifications(layout.settings, layout.plugin).load()["position"], "bottom-right")

    def test_legacy_duration_ms_fills_every_kind(self):
        s = notify.from_standalone({"duration_ms": 8000})
        self.assertTrue(all(v == 8000 for v in s["duration_by_kind"].values()))

    def test_no_standalone_file_gives_defaults(self):
        layout = Layout()
        s = notify.CoreNotifications(layout.settings, layout.plugin).load()
        self.assertTrue(s["enabled"])
        self.assertNotIn("imported_from", s)

    def test_save_merges_per_kind_maps_and_ignores_unknown_keys(self):
        layout = Layout()
        core = notify.CoreNotifications(layout.settings, layout.plugin)
        s = core.save({"duration_by_kind": {"invite": 3000}, "theme": "nintendo", "position": "top-left"})
        self.assertEqual(s["duration_by_kind"]["invite"], 3000)
        self.assertEqual(s["duration_by_kind"]["achievement"], 5000)
        self.assertEqual(s["position"], "top-left")
        self.assertNotIn("theme", s)

    def test_items_respect_kinds_and_only_steam_images(self):
        layout = Layout()
        core = notify.CoreNotifications(layout.settings, layout.plugin)
        core.save({"visible_kinds": {"friend": False}, "duration_by_kind": {"download": 4000}})
        self.assertIsNone(core.item({"kind": "friend", "title": "x"}))
        item = core.item({"kind": "download", "title": "<b>Done</b>", "image": "https://cdn.cloudflare.steamstatic.com/a.jpg"})
        self.assertEqual(item["title"], "Done")
        self.assertEqual(item["duration_ms"], 4000)
        self.assertTrue(item["image_url"].startswith("https://cdn.cloudflare.steamstatic.com/"))
        for bad in ("http://cdn.steamstatic.com/a.jpg", "https://evil.example/a.jpg", "https://user@cdn.steamstatic.com/a.jpg", "file:///C:/x.png"):
            self.assertEqual(notify.safe_image_url(bad), "", bad)
        self.assertIsNotNone(core.item({"kind": "friend", "title": "x", "preview": True}), "previews always show")

    def test_inactive_core_shows_nothing(self):
        layout = Layout()
        core = notify.CoreNotifications(layout.settings, layout.plugin)
        self.assertFalse(core.emit({"kind": "system", "title": "x"})["shown"])


class MarkerTests(unittest.TestCase):
    """The agent puts the standalone folders away only after these markers (PluginRetirement.cs, FoldedPluginRetirement)."""
    def marker(self, folder, name):
        with open(os.path.join(folder, name), encoding="utf-8") as handle:
            return json.load(handle)["status"]

    def test_carried_over_settings_write_done(self):
        layout = Layout()
        layout.write(("data", "playhub-notifications", "playhub-notifications.json"), {"position": "top-left"})
        layout.write(("data", "launch-curtain", "launch-curtain.json"), {"curtain_mode": "modern"})
        notify.CoreNotifications(layout.settings, layout.plugin).load()
        launch.CoreLaunchScreen(layout.settings, layout.home).load()
        self.assertEqual(self.marker(layout.settings, notify.MARKER_NAME), "done")
        self.assertEqual(self.marker(layout.settings, launch.MARKER_NAME), "done")

    def test_nothing_to_carry_writes_none_and_a_marker_is_never_rewritten(self):
        layout = Layout()
        notify.CoreNotifications(layout.settings, layout.plugin).load()
        launch.CoreLaunchScreen(layout.settings, layout.home).load()
        self.assertEqual(self.marker(layout.settings, notify.MARKER_NAME), "none")
        self.assertEqual(self.marker(layout.settings, launch.MARKER_NAME), "none")
        self.assertFalse(notify.write_marker(layout.settings, notify.MARKER_NAME, "done"))
        self.assertEqual(self.marker(layout.settings, notify.MARKER_NAME), "none")


class LaunchScreenTests(unittest.TestCase):
    def test_carries_over_launch_curtain_settings_but_never_the_key(self):
        layout = Layout()
        layout.write(("data", "launch-curtain", "launch-curtain.json"), {
            "curtain_mode": "classic", "show_launch_info": True, "timeout_enabled": True, "curtain_timeout": 90,
            "game_settle_seconds": 4.2, "steamgriddb_api_key": "SECRET-KEY", "per_game": {"570": {}}})
        screen = launch.CoreLaunchScreen(layout.settings, layout.home)
        s = screen.load()
        self.assertTrue(s["enabled"])
        self.assertTrue(s["launch_info"])
        self.assertTrue(s["timeout_enabled"])
        self.assertEqual(s["timeout_seconds"], 60)
        self.assertEqual(s["exit_delay_seconds"], 4.0)
        self.assertEqual(s["imported_from"], "launch-curtain")
        with open(screen.path, encoding="utf-8") as handle:
            written = handle.read()
        self.assertNotIn("SECRET-KEY", written)
        self.assertNotIn("SECRET-KEY", json.dumps(launch.read_launch_curtain(layout.home)))

    def test_disabled_mode_stays_off(self):
        self.assertFalse(launch.from_launch_curtain({"curtain_mode": "off"})["enabled"])
        self.assertFalse(launch.from_launch_curtain({"auto_mode": False})["enabled"])
        self.assertTrue(launch.from_launch_curtain({})["enabled"])

    def test_save_only_known_keys(self):
        layout = Layout()
        screen = launch.CoreLaunchScreen(layout.settings, layout.home)
        s = screen.save({"exit_delay_seconds": 30, "launcher_processes": ["x.exe"]})
        self.assertEqual(s["exit_delay_seconds"], 10.0)
        self.assertNotIn("launcher_processes", s)

    def test_homebrew_root_from_plugin_folder(self):
        layout = Layout()
        self.addCleanup(layout.temp.cleanup)
        self.assertEqual(notify.homebrew_root(layout.plugin), os.path.abspath(layout.home))
        self.assertIsNone(notify.homebrew_root(os.path.join(layout.temp.name, "dev", "plugin")))


if __name__ == "__main__":
    unittest.main()
