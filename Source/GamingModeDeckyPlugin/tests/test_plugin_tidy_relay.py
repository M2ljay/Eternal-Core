import asyncio
import importlib.util
import logging
import pathlib
import sys
import tempfile
import types
import unittest
import urllib.parse


# Eternal Core 3.3.18: moving stale plugin folders (Core Health) carries the plugins Decky has loaded; main.py forwards
# them to the agent as "&loaded=" parameters, cleaned, and only for a tokened plugins-tidy id.
class PluginTidyRelayTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        decky = types.ModuleType("decky")
        decky.DECKY_PLUGIN_SETTINGS_DIR = self.temp.name
        decky.DECKY_USER_HOME = self.temp.name
        decky.logger = logging.getLogger("plugin-tidy-relay-test")
        sys.modules["decky"] = decky
        path = pathlib.Path(__file__).resolve().parents[1] / "main.py"
        spec = importlib.util.spec_from_file_location("plugin_tidy_relay_runtime", path)
        self.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.module)
        self.plugin = self.module.Plugin.__new__(self.module.Plugin)
        self.paths = []
        self.plugin._agent_local = lambda method, path, **kw: self.paths.append(path) or {"ok": True}

    def test_loaded_names_are_cleaned_and_encoded(self):
        query = self.module._plugin_tidy_loaded_query(["Now Playing Plus", "Awesome Mix", "Now Playing Plus", "\x07x&y=1", 5, None, "", "z" * 121])
        names = [urllib.parse.unquote(part) for part in query.split("&loaded=")[1:]]
        self.assertEqual(names, ["Now Playing Plus", "Awesome Mix", "x&y=1"])
        self.assertEqual(self.module._plugin_tidy_loaded_query(None), "")
        self.assertEqual(self.module._plugin_tidy_loaded_query("Awesome Mix"), "")
        self.assertEqual(len(self.module._plugin_tidy_loaded_query(["p%d" % i for i in range(150)]).split("&loaded=")) - 1, 100)

    def test_only_a_tidy_action_carries_them(self):
        asyncio.run(self.plugin.core_health_action("plugins-tidy-0a1b2c3d", ["Now Playing Plus"]))
        asyncio.run(self.plugin.core_health_action("display-save", ["Now Playing Plus"]))
        self.assertEqual(self.paths, ["/health/action?id=plugins-tidy-0a1b2c3d&loaded=Now%20Playing%20Plus", "/health/action?id=display-save"])
        self.assertEqual(asyncio.run(self.plugin.core_health_action("plugins-tidy-../x", [])), {})

    # Mark IV: putting the old Playhub Artworks away beside Armory goes the same way.
    def test_armory_action_carries_them_too(self):
        asyncio.run(self.plugin.core_health_action("armory-tidy-0a1b2c3d", ["Playhub Artworks"]))
        self.assertEqual(self.paths, ["/health/action?id=armory-tidy-0a1b2c3d&loaded=Playhub%20Artworks"])
        self.assertEqual(asyncio.run(self.plugin.core_health_action("armory-tidy-zz", [])), {})


if __name__ == "__main__":
    unittest.main()
