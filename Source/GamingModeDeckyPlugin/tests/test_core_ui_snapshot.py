import importlib.util
import json
import time
import logging
import os
import pathlib
import sys
import tempfile
import types
import unittest
from unittest import mock


# Eternal Core 3.3.4: the Core UI snapshot's backend half (main.py): written to the user's AppData only, overwritten,
# size-capped, with CSS Loader's themes listed; the legacy Core themes switched off and back on (only those); the
# user's AppData found even when Decky's environment points elsewhere.
class CoreUiSnapshotBackendTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        self.home = self.root / "Users" / "player"
        self.appdata = self.home / "AppData" / "Roaming"
        self.appdata.mkdir(parents=True)
        decky = types.ModuleType("decky")
        decky.DECKY_PLUGIN_SETTINGS_DIR = str(self.root / "settings")
        decky.DECKY_USER_HOME = str(self.home)
        decky.logger = logging.getLogger("core-ui-snapshot-test")
        sys.modules["decky"] = decky
        path = pathlib.Path(__file__).resolve().parents[1] / "main.py"
        spec = importlib.util.spec_from_file_location("core_ui_snapshot_test_runtime", path)
        self.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.module)
        self.themes = self.home / "homebrew" / "themes"
        self.themes.mkdir(parents=True)

    def theme(self, folder, active, name=None, installed=True):
        path = self.themes / folder
        path.mkdir()
        if installed:
            (path / "theme.json").write_text(json.dumps({"name": name or folder}), encoding="utf-8")
        (path / "config_USER.json").write_text(json.dumps({"active": active, "Option": "Value"}), encoding="utf-8")
        return path

    def config(self, folder):
        return json.loads((self.themes / folder / "config_USER.json").read_text(encoding="utf-8"))

    def snapshot(self, **extra):
        return json.dumps({"kind": "core-ui-snapshot", "format": 1, "surfaces": [], **extra})

    # 3.3.12: a snapshot saved by hand bundles Core's and Decky's logs, allow-listed, capped and masked.
    def logs_fixture(self):
        gaming = self.appdata / "GamingMode"
        gaming.mkdir(parents=True, exist_ok=True)
        (gaming / "agent.log").write_text("boot\nNo executable found for PluginLoader/PluginLoader_noconsole.\n", encoding="utf-8")
        (gaming / "xbox-shell-token").write_text("SECRET-TOKEN-FILE", encoding="utf-8")
        (gaming / "tv-pairing.json").write_text('{"clientKey":"PAIRING-SECRET"}', encoding="utf-8")
        (gaming / "jarvis-secrets.json").write_text('{"key":"JARVIS-SECRET"}', encoding="utf-8")
        services = self.home / "homebrew" / "services"
        services.mkdir(parents=True)
        (services / "Playhub-Decky-lifecycle.log").write_text("started\n", encoding="utf-8")
        (services / "PluginLoader_noconsole.exe").write_bytes(b"MZ")
        settings = self.home / "homebrew" / "settings" / "Awesome Mix"
        settings.mkdir(parents=True)
        (settings / "settings.log").write_text("SETTINGS-SECRET", encoding="utf-8")
        logs = self.home / "homebrew" / "logs"
        for plugin in ("Awesome Mix", "gaming-mode"):
            (logs / plugin).mkdir(parents=True)
            for index in range(3):
                path = logs / plugin / ("2026-11-2%d.log" % index)
                path.write_text("[ERROR] %s run %d Authorization: Bearer abcdef123456 token=zzzz9999 password: hunter22\n" % (plugin, index), encoding="utf-8")
                os.utime(path, (1_700_000_000 + index, 1_700_000_000 + index))
        return logs

    def test_manual_snapshot_bundles_allow_listed_logs(self):
        import zipfile
        self.logs_fixture()
        stamp = time.mktime((2026, 11, 29, 9, 15, 0, 0, 0, -1))
        answer = self.module._save_core_ui_snapshot(self.snapshot(reason="manual"), appdata=str(self.appdata), themes_dir=str(self.themes), now=stamp, logs_home=str(self.home))
        self.assertTrue(answer["ok"], answer)
        zip_path = self.appdata / "GamingMode" / "diagnostics" / "core-logs-20261129-091500.zip"
        self.assertEqual(pathlib.Path(answer["logs"]), zip_path)
        with zipfile.ZipFile(zip_path) as archive:
            names = sorted(archive.namelist())
            blob = "".join(archive.read(name).decode("utf-8") for name in names)
        self.assertIn("core/agent.log", names)
        self.assertIn("decky/Playhub-Decky-lifecycle.log", names)
        self.assertIn("plugins/Awesome Mix/2026-11-22.log", names)
        self.assertIn("plugins/gaming-mode/2026-11-21.log", names)
        self.assertNotIn("plugins/Awesome Mix/2026-11-20.log", names)  # newest two per plugin
        self.assertIn("No executable found for PluginLoader", blob)
        for secret in ("SECRET-TOKEN-FILE", "PAIRING-SECRET", "JARVIS-SECRET", "SETTINGS-SECRET", "abcdef123456", "zzzz9999", "hunter22", "MZ\x00"):
            self.assertNotIn(secret, blob)
        self.assertFalse(any("settings" in name or "token" in name or "pairing" in name or name.endswith(".exe") for name in names), names)

    def test_automatic_snapshots_bundle_nothing(self):
        self.logs_fixture()
        answer = self.module._save_core_ui_snapshot(self.snapshot(reason="start"), appdata=str(self.appdata), themes_dir=str(self.themes), logs_home=str(self.home))
        self.assertTrue(answer["ok"], answer)
        self.assertNotIn("logs", answer)
        self.assertEqual(list((self.appdata / "GamingMode" / "diagnostics").glob("core-logs-*.zip")), [])

    def test_log_bundles_capped_and_newest_twenty_kept(self):
        import zipfile
        self.logs_fixture()
        (self.appdata / "GamingMode" / "agent.log").write_bytes(b"old line\n" * 400000 + b"newest line\n")
        old_cap = self.module._CORE_LOGS_FILE_MAX
        self.module._CORE_LOGS_FILE_MAX = 64 * 1024
        try:
            base = time.mktime((2026, 11, 29, 10, 0, 0, 0, 0, -1))
            for index in range(22):
                answer = self.module._save_core_ui_snapshot(self.snapshot(reason="manual"), appdata=str(self.appdata), themes_dir=str(self.themes), now=base + index * 60, logs_home=str(self.home))
                self.assertTrue(answer["ok"] and answer["logs"], answer)
        finally:
            self.module._CORE_LOGS_FILE_MAX = old_cap
        zips = sorted((self.appdata / "GamingMode" / "diagnostics").glob("core-logs-*.zip"))
        self.assertEqual(len(zips), 20)
        self.assertEqual(zips[0].name, "core-logs-20261129-100200.zip")
        with zipfile.ZipFile(zips[-1]) as archive:
            agent = archive.read("core/agent.log")
            manifest = json.loads(archive.read("manifest.json"))
        self.assertLessEqual(len(agent), 64 * 1024)
        self.assertTrue(agent.endswith(b"newest line\n"))
        self.assertTrue(next(item for item in manifest["files"] if item["name"] == "core/agent.log")["truncated"])

    @unittest.skipIf(not hasattr(os, "symlink") or sys.platform == "win32", "symbolic links")
    def test_log_bundle_skips_symbolic_links(self):
        import zipfile
        logs = self.logs_fixture()
        outside = self.root / "outside.log"
        outside.write_text("OUTSIDE-SECRET", encoding="utf-8")
        os.symlink(outside, logs / "Awesome Mix" / "9999-link.log")
        os.symlink(self.home / "homebrew" / "settings", logs / "linked-settings")
        answer = self.module._save_core_ui_snapshot(self.snapshot(reason="manual"), appdata=str(self.appdata), themes_dir=str(self.themes), logs_home=str(self.home))
        with zipfile.ZipFile(answer["logs"]) as archive:
            blob = "".join(archive.read(name).decode("utf-8") for name in archive.namelist())
        self.assertNotIn("OUTSIDE-SECRET", blob)
        self.assertNotIn("SETTINGS-SECRET", blob)


    def test_snapshot_written_to_its_own_timestamped_file(self):
        self.theme("Core", True, installed=False)
        self.theme("CapyMenu (Context Menus)", True)
        stamp = time.mktime((2026, 11, 28, 4, 34, 6, 0, 0, -1))
        answer = self.module._save_core_ui_snapshot(self.snapshot(reason="start"), appdata=str(self.appdata), themes_dir=str(self.themes), now=stamp)
        self.assertTrue(answer["ok"], answer)
        folder = self.appdata / "GamingMode" / "diagnostics"
        path = folder / "core-ui-snapshot-20261128-043406.json"
        self.assertEqual(pathlib.Path(answer["path"]), path)
        data = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(data["reason"], "start")
        css = data["backend"]["cssLoader"]
        self.assertEqual(sorted(css["active"]), ["CapyMenu (Context Menus)", "Core"])
        self.assertEqual(css["legacyActive"], ["Core"])
        self.assertFalse([t for t in css["themes"] if t["folder"] == "Core"][0]["installed"])
        again = self.module._save_core_ui_snapshot(self.snapshot(reason="manual"), appdata=str(self.appdata), themes_dir=str(self.themes), now=stamp)
        self.assertTrue(again["ok"])
        self.assertEqual(pathlib.Path(again["path"]).name, "core-ui-snapshot-20261128-043406-2.json", "the same second gets a suffix")
        self.assertEqual(json.loads(path.read_text(encoding="utf-8"))["reason"], "start", "never overwritten")

    # 3.4.26 (AN9): the game overlay's snapshot (variant "ingame") is core-ui-snapshot-ingame-<stamp>.json, counted and
    # pruned with the others, oldest first by its stamp.
    def test_ingame_snapshot_has_its_own_name_and_is_pruned_by_stamp(self):
        stamp = time.mktime((2026, 12, 9, 23, 33, 34, 0, 0, -1))
        answer = self.module._save_core_ui_snapshot(self.snapshot(reason="ingame: Steam menu opened", variant="ingame"), appdata=str(self.appdata), themes_dir=str(self.themes), now=stamp)
        self.assertTrue(answer["ok"], answer)
        self.assertEqual(answer.get("variant"), "ingame")
        self.assertEqual(pathlib.Path(answer["path"]).name, "core-ui-snapshot-ingame-20261209-233334.json")
        self.assertNotIn("logs", answer, "no logs bundle for the in-game snapshot")
        again = self.module._save_core_ui_snapshot(self.snapshot(reason="ingame", variant="ingame"), appdata=str(self.appdata), themes_dir=str(self.themes), now=stamp)
        self.assertEqual(pathlib.Path(again["path"]).name, "core-ui-snapshot-ingame-20261209-233334-2.json")
        plain = self.module._save_core_ui_snapshot(self.snapshot(reason="start", variant="other"), appdata=str(self.appdata), themes_dir=str(self.themes), now=stamp)
        self.assertEqual(pathlib.Path(plain["path"]).name, "core-ui-snapshot-20261209-233334.json", "any other variant keeps the plain name")
        self.assertTrue(self.module._CORE_UI_SNAPSHOT_NAME.match("core-ui-snapshot-ingame-20261209-233334.json"))
        folder = self.appdata / "GamingMode" / "diagnostics"
        base = time.mktime((2026, 12, 10, 10, 0, 0, 0, 0, -1))
        for index in range(20):
            self.module._save_core_ui_snapshot(self.snapshot(reason=str(index)), appdata=str(self.appdata), themes_dir=str(self.themes), now=base + index * 60)
        names = sorted(os.listdir(folder))
        self.assertEqual(len([name for name in names if name.startswith("core-ui-snapshot-")]), 20)
        self.assertFalse([name for name in names if "ingame" in name], "the older in-game files went first")

    def test_snapshot_keeps_the_newest_twenty(self):
        folder = self.appdata / "GamingMode" / "diagnostics"
        folder.mkdir(parents=True)
        (folder / "core-ui-snapshot.json").write_text("{}", encoding="utf-8")
        (folder / "notes.txt").write_text("mine", encoding="utf-8")
        base = time.mktime((2026, 11, 1, 10, 0, 0, 0, 0, -1))
        for index in range(25):
            answer = self.module._save_core_ui_snapshot(self.snapshot(reason=str(index)), appdata=str(self.appdata), themes_dir=str(self.themes), now=base + index * 60)
            self.assertTrue(answer["ok"], answer)
        stamped = sorted(name for name in os.listdir(folder) if name.startswith("core-ui-snapshot-"))
        self.assertEqual(len(stamped), 20)
        self.assertEqual(json.loads((folder / stamped[0]).read_text(encoding="utf-8"))["reason"], "5", "the five oldest went")
        self.assertTrue((folder / "core-ui-snapshot.json").exists(), "the old single file is left alone")
        self.assertTrue((folder / "notes.txt").exists())

    def test_screenshot_is_named_like_its_snapshot_and_pruned_with_it(self):
        # 3.3.15: the agent's PNG sits beside the JSON under the same stamp, and goes when the JSON is pruned.
        self.assertEqual(self.module._core_ui_screenshot_name("C:\\x\\core-ui-snapshot-20261129-192630.json"), "core-ui-snapshot-20261129-192630.png")
        self.assertEqual(self.module._core_ui_screenshot_name("/x/core-ui-snapshot-20261129-192630-2.json"), "core-ui-snapshot-20261129-192630-2.png")
        self.assertEqual(self.module._core_ui_screenshot_name(None), "")
        folder = self.appdata / "GamingMode" / "diagnostics"
        folder.mkdir(parents=True)
        for minute in range(3):
            stem = "core-ui-snapshot-20261129-1926%02d" % minute
            (folder / (stem + ".json")).write_text("{}", encoding="utf-8")
            (folder / (stem + ".png")).write_bytes(b"png")
        removed = self.module._prune_core_ui_snapshots(str(folder), keep=1)
        self.assertEqual(len(removed), 2)
        self.assertEqual(sorted(os.listdir(folder)), ["core-ui-snapshot-20261129-192602.json", "core-ui-snapshot-20261129-192602.png"])
        source = open(os.path.join(os.path.dirname(__file__), "..", "main.py"), encoding="utf-8").read()
        self.assertIn('self._native_session_post, "/diagnostics/screenshot", {"name": name}', source)

    def test_snapshot_refuses_bad_input_and_paths_outside_appdata(self):
        ok = dict(appdata=str(self.appdata), themes_dir=str(self.themes))
        self.assertEqual(self.module._save_core_ui_snapshot("", **ok)["error"], "empty")
        self.assertEqual(self.module._save_core_ui_snapshot("{", **ok)["error"], "not_json")
        self.assertEqual(self.module._save_core_ui_snapshot(json.dumps({"kind": "other"}), **ok)["error"], "not_snapshot")
        big = self.snapshot(pad="x" * (2 * 1024 * 1024 + 100 * 1024))
        self.assertEqual(self.module._save_core_ui_snapshot(big, **ok)["error"], "too_large")
        outside = self.root / "elsewhere"
        outside.mkdir()
        self.assertEqual(self.module._save_core_ui_snapshot(self.snapshot(), appdata=str(outside), themes_dir="")["error"], "no_appdata")
        service = self.root / "Windows" / "System32" / "config" / "systemprofile" / "AppData" / "Roaming"
        self.assertEqual(self.module._core_ui_snapshot_path(str(service)), "")

    def test_legacy_themes_off_then_back_on_only_those(self):
        self.theme("Core", True, installed=False)
        self.theme("Core Accents", False)
        self.theme("CapyMenu (Context Menus)", True)
        self.theme("Renamed", True, name="Core")
        record = self.appdata / "GamingMode" / "core-ui-css-themes.json"
        status = self.module._core_ui_legacy_themes("status", str(self.themes), str(record))
        self.assertEqual(status["changed"], [])
        self.assertTrue(self.config("Core")["active"])
        off = self.module._core_ui_legacy_themes("disable", str(self.themes), str(record))
        self.assertTrue(off["ok"], off)
        self.assertEqual(sorted(off["changed"]), ["Core", "Core"])
        self.assertFalse(self.config("Core")["active"])
        self.assertEqual(self.config("Core")["Option"], "Value", "the theme's options are kept")
        self.assertFalse(self.config("Renamed")["active"], "matched by theme name too")
        self.assertFalse(self.config("Core Accents")["active"], "already off: untouched")
        self.assertTrue(self.config("CapyMenu (Context Menus)")["active"], "the user's other themes are never written")
        self.assertEqual(sorted(item["folder"] for item in json.loads(record.read_text(encoding="utf-8"))["disabled"]), ["Core", "Renamed"])
        twice = self.module._core_ui_legacy_themes("disable", str(self.themes), str(record))
        self.assertEqual(twice["changed"], [], "nothing left to switch off")
        self.assertEqual(len(json.loads(record.read_text(encoding="utf-8"))["disabled"]), 2, "the record keeps what Core changed")
        on = self.module._core_ui_legacy_themes("restore", str(self.themes), str(record))
        self.assertEqual(sorted(on["restored"]), ["Core", "Core"])
        self.assertTrue(self.config("Core")["active"])
        self.assertTrue(self.config("Renamed")["active"])
        self.assertFalse(self.config("Core Accents")["active"], "a theme Core did not switch off stays off")
        self.assertFalse(record.exists(), "record cleared after restore")
        self.assertEqual(self.module._core_ui_legacy_themes("nope", str(self.themes), str(record))["error"], "bad_action")

    def test_user_appdata_skips_service_profiles_and_icon_folder_prefers_a_map(self):
        service = self.root / "Windows" / "System32" / "config" / "systemprofile" / "AppData" / "Roaming"
        service.mkdir(parents=True)
        with mock.patch.dict(os.environ, {"APPDATA": str(service), "USERPROFILE": str(self.home)}):
            candidates = self.module._user_appdata_candidates()
            self.assertNotIn(str(service), candidates)
            self.assertEqual(self.module._user_appdata(), str(self.appdata))
        other = self.root / "Other" / "AppData" / "Roaming"
        (other / "GamingMode" / "icons").mkdir(parents=True)
        icons = self.appdata / "GamingMode" / "icons"
        icons.mkdir(parents=True)
        (icons / "map.json").write_text("{}", encoding="utf-8")
        with mock.patch.dict(os.environ, {"APPDATA": str(other), "USERPROFILE": str(self.home)}):
            self.assertEqual(self.module._core_icon_folder(), str(icons), "the folder holding map.json wins")
        (icons / "map.json").unlink()
        with mock.patch.dict(os.environ, {"APPDATA": str(other), "USERPROFILE": str(self.home)}):
            self.assertEqual(self.module._core_icon_folder(), str(other / "GamingMode" / "icons"))

    def test_css_themes_dir_from_decky_home(self):
        self.assertEqual(self.module._css_themes_dir(), str(self.themes))


if __name__ == "__main__":
    unittest.main()


# Eternal Core 3.3.11: the trackpads' pointer relay (main.py core_pointer_input). Bad batches are refused before any
# connection; a good one goes to the agent's /input/pointer with the shell token, over one kept-alive connection.
class PointerRelayTests(CoreUiSnapshotBackendTests):
    def test_bad_batches_are_refused_without_a_connection(self):
        plugin = self.module.Plugin.__new__(self.module.Plugin)
        for dx, dy, buttons in [("x", 0, []), (5000, 0, []), (0, 0, "left-down"), (0, 0, ["middle-down"]), (0, 0, ["left-down"] * 9)]:
            self.assertEqual(plugin._pointer_post(dx, dy, buttons), {"ok": False, "reason": "bad_request"})
        self.assertIsNone(getattr(plugin, "_pointer_connection", None))

    def test_a_batch_reaches_the_agent_with_the_token(self):
        token = self.appdata / "GamingMode" / "xbox-shell-token"
        token.parent.mkdir(parents=True)
        token.write_text("secret-token", encoding="utf-8")
        sent = []

        class Response:
            status = 200
            def read(self, size):
                return b'{"ok": true}'

        class Connection:
            def __init__(self, host, port, timeout):
                sent.append(("open", host, port))
            def request(self, method, path, body=b"", headers=None):
                sent.append((method, path, headers))
            def getresponse(self):
                return Response()
            def close(self):
                pass

        plugin = self.module.Plugin.__new__(self.module.Plugin)
        with mock.patch.dict(os.environ, {"APPDATA": str(self.appdata)}), mock.patch("http.client.HTTPConnection", Connection):
            self.assertEqual(plugin._pointer_post(12, -3, ["left-down"]), {"ok": True})
            self.assertEqual(plugin._pointer_post(1, 1, []), {"ok": True})
        self.assertEqual(sent[0], ("open", "127.0.0.1", 47991))
        self.assertEqual(sent[1][0], "POST")
        self.assertEqual(sent[1][1], "/input/pointer?dx=12&dy=-3&b=left-down")
        self.assertEqual(sent[1][2], {"X-Playhub-Shell-Token": "secret-token"})
        self.assertEqual([item[0] for item in sent].count("open"), 1, "one kept-alive connection")


# 3.3.15 (store research): the top bar's date and mic scripts only on Steam's own UI pages; the store probe reads only
# allowlisted store pages, never text, form values or cookies, and never opens a page off the allowlist.
class StoreSafetyTests(CoreUiSnapshotBackendTests):
    def test_date_and_mic_reach_only_steams_own_pages(self):
        listing = [
            {"type": "page", "url": "https://steamloopback.host/routes/library/home", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/ui"},
            {"type": "page", "url": "https://store.steampowered.com/app/570", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/store"},
            {"type": "page", "url": "https://checkout.steampowered.com/checkout/", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/checkout"},
            {"type": "page", "url": "https://login.steampowered.com/", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/login"},
            {"type": "page", "url": "https://steamloopback.host.evil.example/", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/evil"},
            # 3.3.15 (TV: the date was gone): Big Picture's own windows are listed as about:blank?createflags=... on Windows.
            {"type": "page", "url": "about:blank?createflags=274&minwidth=1&minheight=1", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/bpm"},
            {"type": "page", "url": "about:blank?browserviewpopup=1", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/popup"},
            {"type": "page", "url": "about:blank", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/blank"},
            {"type": "page", "url": "https://steamloopback.host:444/", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/port"},
        ]

        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def read(self): return json.dumps(listing).encode("utf-8")
        plugin = self.module.Plugin.__new__(self.module.Plugin)
        with mock.patch.object(self.module.urllib.request, "urlopen", return_value=Response()):
            self.assertEqual(plugin._steam_browser_targets_for_date(), ["ws://127.0.0.1:8080/devtools/page/ui", "ws://127.0.0.1:8080/devtools/page/bpm"])
        self.assertFalse(self.module._is_steam_ui_page(None))

    def test_store_probe_allowlist(self):
        allowed = self.module._store_probe_allowed
        for url in ["https://store.steampowered.com/", "https://store.steampowered.com/app/570/Dota_2/", "https://store.steampowered.com/search/?term=x",
                    "https://store.steampowered.com/wishlist/id/vonn/", "https://store.steampowered.com/specials", "https://store.steampowered.com/genre/Action/"]:
            self.assertTrue(allowed(url), url)
        for url in ["https://store.steampowered.com/cart/", "https://store.steampowered.com/checkout/", "https://store.steampowered.com/login/",
                    "https://store.steampowered.com/join/", "https://store.steampowered.com/account/", "https://store.steampowered.com/account/history/",
                    "https://checkout.steampowered.com/checkout/", "https://login.steampowered.com/", "http://store.steampowered.com/",
                    "https://store.steampowered.com:444/", "https://store.steampowered.com//app/570", "https://store.steampowered.com/app/570/../../account",
                    "https://steamcommunity.com/", None]:
            self.assertFalse(allowed(url), url)

    def test_store_probe_opens_only_allowlisted_pages_and_records_no_text(self):
        listing = [
            {"type": "page", "url": "https://store.steampowered.com/app/570", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/app"},
            {"type": "page", "url": "https://store.steampowered.com/cart/", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/cart"},
            {"type": "page", "url": "https://steamloopback.host/routes/steamweb", "webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/page/ui"},
        ]

        class Response:
            def __enter__(self): return self
            def __exit__(self, *args): return False
            def read(self): return json.dumps(listing).encode("utf-8")
        opened = []
        plugin = self.module.Plugin.__new__(self.module.Plugin)
        def value(url, script, **kwargs):
            opened.append(url)
            return json.dumps({"title": "Dota 2", "path": "/app/570", "html": ["GamepadMode", "responsive"], "gamepadMode": True, "tree": {"t": "body", "c": [], "r": [0, 0, 1, 1]}})
        plugin._cdp_value = value
        with mock.patch.object(self.module.urllib.request, "urlopen", return_value=Response()):
            probe = plugin._store_probe()
        self.assertEqual(opened, ["ws://127.0.0.1:8080/devtools/page/app"], "the cart and Steam's own pages are never opened")
        self.assertEqual(probe["pages"][0]["gamepadMode"], True)
        script = self.module._STORE_PROBE_SCRIPT
        for forbidden in ("textContent", "innerText", "innerHTML", "cookie", ".value", "localStorage", "location.search", "location.href"):
            self.assertNotIn(forbidden, script)
        self.assertIn("INPUT:1", script)
        self.assertIn("FORM:1", script)
        # 3.3.17 (N3): painted elements carry colours and the theme's marks, art URLs elided, at most 80 of them.
        self.assertIn("painted:painted", script)
        self.assertIn("replace(/url\\([^)]*\\)/g,'url()')", script)
        self.assertIn("out.length<80", script)
