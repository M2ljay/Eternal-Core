"""Core 3.5.4: console achievement sources (quick_settings/core_achievement_sources.py). The parsers ported from
Achievement Companion 0.47.0 (BSD-3-Clause) read small synthetic files made here: RPCS3's TROPCONF.SFM and TROPUSR.DAT,
shadPS4's set and progress copy (current and older layouts), Xenia's per-title GPD. Then the EmuDeck layout, the poll
(first read is the baseline, only new unlocks come back, nothing while no emulator runs), the pop-up switch on the
backup leg (copy first, never while running, only an existing line, BOM and line endings kept), the companion plugin's
presence, and that every module-level import is in Decky's frozen Windows Python."""
import ast
import importlib.util
import os
import struct
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
MODULE_PATH = os.path.join(HERE, "..", "quick_settings", "core_achievement_sources.py")


def _load():
    spec = importlib.util.spec_from_file_location("core_achievement_sources_test", MODULE_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


src = _load()

RTC_EPOCH_US = 62135596800000000
FILETIME_EPOCH = 116444736000000000


def trophy_xml(set_id, title, trophies, progress=False):
    rows = []
    for trophy_id, ttype, name, hidden, unlocked, ts in trophies:
        extra = ' unlockstate="%s" timestamp="%s"' % ("true" if unlocked else "false", ts or "") if progress else ""
        rows.append('<trophy id="%03d" hidden="%s" ttype="%s" pid="000"%s><name>%s</name><detail>Do %s</detail></trophy>'
                    % (trophy_id, "yes" if hidden else "no", ttype, extra, name, name))
    return ('<?xml version="1.0" encoding="UTF-8"?>\r\n<!--Sce-Np-Trophy-Signature: test-->\r\n'
            '<!DOCTYPE trophyconf SYSTEM "trophyconf.dtd">\r\n<trophyconf version="1.1" policy="large">'
            '<npcommid>%s</npcommid><trophyset-version>01.00</trophyset-version><title-name>%s</title-name>%s</trophyconf>'
            % (set_id, title, "".join(rows))).encode("utf-8")


def tropusr(unlocks):
    """unlocks: [(trophy id, unlocked, unix seconds or None)]"""
    count = len(unlocks)
    tables_end = 0x30 + 2 * 0x20
    t4 = tables_end
    t6 = t4 + count * 0x60
    data = bytearray(t6 + count * 0x70)
    data[0:4] = b"\x81\x8f\x54\xad"
    struct.pack_into(">I", data, 8, 2)
    struct.pack_into(">IIIIQQ", data, 0x30, 4, 0x50, 0, count, t4, 0)
    struct.pack_into(">IIIIQQ", data, 0x50, 6, 0x60, 0, count, t6, 0)
    for index, (trophy_id, unlocked, seconds) in enumerate(unlocks):
        struct.pack_into(">IIIII", data, t4 + index * 0x60, 4, 0x50, 0, 0, trophy_id)
        position = t6 + index * 0x70
        struct.pack_into(">IIIII", data, position, 6, 0x60, 0, 0, trophy_id)
        struct.pack_into(">I", data, position + 0x14, 1 if unlocked else 0)
        struct.pack_into(">Q", data, position + 0x28, RTC_EPOCH_US + (seconds or 0) * 1_000_000 if unlocked else 0)
    return bytes(data)


def utf16z(*texts):
    return b"".join(text.encode("utf-16-be") + b"\x00\x00" for text in texts)


def gpd(title, achievements):
    """achievements: [(id, name, gamerscore, unlocked, unix seconds, hidden)]"""
    blobs = [((5, 0x8000), utf16z(title))]
    for achievement_id, name, score, unlocked, seconds, hidden in achievements:
        flags = (0x20000 if unlocked else 0) | (0 if hidden else 0x8)
        filetime = FILETIME_EPOCH + seconds * 10_000_000 if unlocked else 0
        record = struct.pack(">IIIIIQ", 28, achievement_id, 0, score, flags, filetime) + utf16z(name, "Did " + name, "Do " + name)
        blobs.append(((1, achievement_id), record))
    capacity, free_capacity = len(blobs) + 2, 1
    header = struct.pack(">4sIIIII", b"XDBF", 0x10000, capacity, len(blobs), free_capacity, 0)
    table, body = b"", b""
    for (namespace, entry_id), blob in blobs:
        table += struct.pack(">HQII", namespace, entry_id, len(body), len(blob))
        body += blob
    table += b"\x00" * (18 * (capacity - len(blobs))) + b"\x00" * (8 * free_capacity)
    return header + table + body


def write(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as handle:
        handle.write(data if isinstance(data, bytes) else data.encode("utf-8"))


class Parsers(unittest.TestCase):
    def test_trophyconf_and_tropusr(self):
        conf = src.parse_trophy_xml(trophy_xml("NPWR00001_00", "Test Game", [(0, "P", "All", False, False, None), (1, "B", "First", False, False, None), (2, "G", "Secret", True, False, None)]), "NPWR00001_00")
        self.assertEqual(conf["title"], "Test Game")
        self.assertEqual(conf["trophies"][0]["grade"], 4)
        self.assertEqual(conf["trophies"][1]["grade"], 1)
        self.assertEqual(conf["trophies"][2]["grade"], 3)
        self.assertTrue(conf["trophies"][2]["hidden"])
        unlocks = src.parse_tropusr(tropusr([(0, False, None), (1, True, 1765000000), (2, False, None)]), [0, 1, 2])
        self.assertEqual(unlocks[1], (True, 1765000000))
        self.assertEqual(unlocks[0], (False, None))

    def test_trophyconf_refuses_entities_and_a_wrong_set(self):
        evil = b'<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><trophyconf><npcommid>NPWR00001_00</npcommid></trophyconf>'
        with self.assertRaises(ValueError):
            src.parse_trophy_xml(evil)
        with self.assertRaises(ValueError):
            src.parse_trophy_xml(trophy_xml("NPWR00001_00", "T", [(0, "B", "A", False, False, None)]), "NPWR00002_00")

    def test_tropusr_refuses_garbage(self):
        with self.assertRaises(ValueError):
            src.parse_tropusr(b"\x00" * 64, [0])
        with self.assertRaises(ValueError):
            src.parse_tropusr(tropusr([(0, True, 1)]), [5])

    def test_progress_copy_carries_unlocks(self):
        parsed = src.parse_trophy_xml(trophy_xml("NPWR10000_00", "PS4 Game", [(0, "B", "One", False, True, "1765000100"), (1, "S", "Two", False, False, None)], progress=True))
        self.assertTrue(parsed["trophies"][0]["unlocked"])
        self.assertEqual(parsed["trophies"][0]["unlockedAt"], 1765000100)
        self.assertFalse(parsed["trophies"][1]["unlocked"])

    def test_gpd(self):
        parsed = src.parse_gpd(gpd("Halo 3", [(1, "Finish", 10, True, 1765000200, False), (2, "Hidden", 50, False, 0, True)]), "4D5307E6")
        self.assertEqual(parsed["title"], "Halo 3")
        rows = {row["id"]: row for row in parsed["achievements"]}
        self.assertTrue(rows[1]["unlocked"])
        self.assertEqual(rows[1]["unlockedAt"], 1765000200)
        self.assertEqual(rows[1]["gamerscore"], 10)
        self.assertTrue(rows[2]["hidden"])
        with self.assertRaises(ValueError):
            src.parse_gpd(b"XDBF" + b"\x00" * 20, "4D5307E6")
        with self.assertRaises(ValueError):
            src.parse_gpd(gpd("Dash", []), "FFFE07D1")

    def test_emudeck_launcher_line(self):
        self.assertEqual(src.launcher_emulator_file('$emulatorFile = "$env:APPDATA/emudeck/Emulators/RPCS3/rpcs3.exe"', "C:\\Users\\v\\AppData\\Roaming", "C:\\Users\\v"),
                         "C:\\Users\\v\\AppData\\Roaming\\emudeck\\Emulators\\RPCS3\\rpcs3.exe")
        self.assertEqual(src.parse_emudeck_settings('$toolsPath="C:\\Emulation\\tools"\r\n')["toolspath"], "C:\\Emulation\\tools")


class Layout(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = self.tmp.name
        self.appdata = os.path.join(root, "AppData", "Roaming")
        self.profile = os.path.join(root, "User")
        self.homebrew = os.path.join(root, "homebrew")
        emus = os.path.join(self.appdata, "EmuDeck", "Emulators")
        self.rpcs3 = os.path.join(emus, "RPCS3")
        self.shad = os.path.join(emus, "shadps4-qt")
        self.xenia = os.path.join(emus, "xenia")
        write(os.path.join(self.rpcs3, "rpcs3.exe"), b"MZ")
        write(os.path.join(self.shad, "shadPS4QtLauncher.exe"), b"MZ")
        write(os.path.join(self.xenia, "xenia_canary.exe"), b"MZ")
        write(os.path.join(self.xenia, "portable.txt"), b"")
        set_dir = os.path.join(self.rpcs3, "dev_hdd0", "home", "00000001", "trophy", "NPWR00001_00")
        write(os.path.join(set_dir, "TROPCONF.SFM"), trophy_xml("NPWR00001_00", "PS3 Game", [(0, "P", "All", False, False, None), (1, "B", "First", False, False, None), (2, "S", "Second", False, False, None)]))
        self.tropusr = os.path.join(set_dir, "TROPUSR.DAT")
        write(self.tropusr, tropusr([(0, False, None), (1, True, 1765000000), (2, False, None)]))
        data = os.path.join(self.shad, "user")
        write(os.path.join(data, "trophy", "NPWR20000_00", "Xml", "TROP.XML"), trophy_xml("NPWR20000_00", "PS4 Game", [(0, "B", "One", False, False, None)]))
        write(os.path.join(data, "home", "1000", "trophy", "NPWR20000_00.xml"), trophy_xml("NPWR20000_00", "PS4 Game", [(0, "B", "One", False, True, "1765000050")], progress=True))
        xuid = "E030000012345678"
        write(os.path.join(self.xenia, "content", xuid, "FFFE07D1", "00010000", xuid, "4D5307E6.gpd"), gpd("Halo 3", [(1, "Finish", 10, True, 1765000200, False), (2, "Later", 20, False, 0, False)]))
        self.running = set()
        self.clock = [1765100000.0]
        env = src.Environment(appdata=self.appdata, userprofile=self.profile, homebrew=self.homebrew,
                              processes=lambda: self.running, now=lambda: self.clock[0])
        self.service = src.AchievementSources(os.path.join(root, "settings"), env=env)

    def tearDown(self):
        self.tmp.cleanup()

    def test_summary_reads_all_three(self):
        summary = self.service.summary()
        by = {game["source"]: game for game in summary["games"]}
        self.assertEqual(set(by), {"rpcs3", "shadps4", "xenia"})
        self.assertEqual((by["rpcs3"]["unlocked"], by["rpcs3"]["total"]), (1, 3))
        self.assertEqual(by["shadps4"]["title"], "PS4 Game")
        self.assertTrue(by["shadps4"]["mastered"])
        self.assertEqual(by["xenia"]["gamerscore"], 10)
        self.assertEqual(summary["recent"][0]["source"], "xenia")
        self.assertEqual(summary["counts"]["sets"], 3)

    def test_local_off_reads_nothing(self):
        self.service.save({"local": False})
        self.assertEqual(self.service.summary()["games"], [])
        self.assertEqual(self.service.poll()["unlocks"], [])

    def test_online_stays_off(self):
        self.service.save({"online": True})
        self.assertFalse(self.service.settings()["online"])
        self.assertFalse(self.service.state()["online"]["enabled"])

    def test_poll_baseline_then_new_unlock(self):
        self.assertEqual(self.service.poll()["running"], [])
        self.running = {"rpcs3.exe"}
        first = self.service.poll()
        self.assertEqual(first["running"], ["rpcs3"])
        self.assertEqual(first["unlocks"], [])
        write(self.tropusr, tropusr([(0, False, None), (1, True, 1765000000), (2, True, 1765100010)]))
        os.utime(self.tropusr, ns=(1, 2_000_000_000_000_000_000))
        second = self.service.poll()
        self.assertEqual(len(second["unlocks"]), 1)
        self.assertEqual(second["unlocks"][0]["title"], "Second")
        self.assertEqual(second["unlocks"][0]["grade"], 2)
        self.assertEqual(self.service.poll()["unlocks"], [])

    def test_poll_without_process_list(self):
        env = src.Environment(appdata=self.appdata, userprofile=self.profile, processes=lambda: (_ for _ in ()).throw(OSError()))
        service = src.AchievementSources(os.path.join(self.tmp.name, "s2"), env=env)
        self.assertEqual(service.poll()["reason"], "no-process-list")

    def test_companion_presence(self):
        self.assertFalse(self.service.state()["companion"]["installed"])
        write(os.path.join(self.homebrew, "plugins", "achievement-companion", "plugin.json"), b"{}")
        self.assertTrue(self.service.state()["companion"]["installed"])

    def test_popups_backup_leg(self):
        config = os.path.join(self.rpcs3, "config", "config.yml")
        original = b"\xef\xbb\xbfMiscellaneous:\r\n  Show trophy popups: true\r\n  Show RPCN popups: true\r\n"
        write(config, original)
        self.assertEqual(self.service.set_popups("rpcs3", True)["reason"], "needs-confirm")
        self.running = {"rpcs3.exe"}
        self.assertEqual(self.service.set_popups("rpcs3", True, True)["reason"], "not-while-running")
        self.running = set()
        result = self.service.set_popups("rpcs3", True, True)
        self.assertTrue(result["ok"], result)
        with open(config, "rb") as handle:
            self.assertEqual(handle.read(), b"\xef\xbb\xbfMiscellaneous:\r\n  Show trophy popups: false\r\n  Show RPCN popups: true\r\n")
        backups = os.path.join(self.appdata, "GamingMode", "emulator-backups", "rpcs3")
        stamp_dir = os.listdir(backups)[0]
        with open(os.path.join(backups, stamp_dir, "config", "config.yml"), "rb") as handle:
            self.assertEqual(handle.read(), original)
        self.assertEqual(self.service.state()["emulators"][0]["popups"], "muted")
        # A second change in the same second never overwrites the first copy.
        self.assertEqual(self.service.set_popups("rpcs3", False, True)["reason"], "backup-exists")

    def test_popups_never_adds_a_line(self):
        write(os.path.join(self.xenia, "xenia-canary.config.toml"), b"[Display]\nfullscreen = true\n")
        self.assertEqual(self.service.set_popups("xenia", True, True)["reason"], "no-switch")
        write(os.path.join(self.shad, "user", "config.toml"), b"[General]\nisTrophyPopupDisabled = false\n")
        self.assertTrue(self.service.set_popups("shadps4", True, True)["ok"])
        with open(os.path.join(self.shad, "user", "config.toml"), "rb") as handle:
            self.assertIn(b"isTrophyPopupDisabled = true\n", handle.read())


class FrozenRuntime(unittest.TestCase):
    def test_module_level_imports_are_in_deckys_frozen_python(self):
        with open(os.path.join(HERE, "decky_frozen_stdlib.txt"), encoding="utf-8") as handle:
            have = {line.strip() for line in handle if line.strip() and not line.startswith("#")}
        have |= set(sys.builtin_module_names) | {"sys", "time", "winreg", "nt", "_winapi"}
        with open(MODULE_PATH, encoding="utf-8") as handle:
            tree = ast.parse(handle.read())
        names = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                names |= {alias.name for alias in node.names}
            elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
                names.add(node.module)
        missing = sorted(name for name in names if name not in have)
        self.assertEqual(missing, [])
        self.assertIn("xml.parsers.expat", names)
        self.assertNotIn("xml.etree.ElementTree", names)


if __name__ == "__main__":
    unittest.main()
