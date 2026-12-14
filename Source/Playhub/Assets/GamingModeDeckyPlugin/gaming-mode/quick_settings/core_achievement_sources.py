"""Eternal Core 3.5.4 (Mark V): console achievements from the emulators on this PC (docs/eternal/CORE-UI.md,
"3.5.4 Achievement sources").

Read-only sources, found the way Core's agent finds emulators (EmuDeck for Windows: %APPDATA%\\EmuDeck\\Emulators\\<folder>,
or the exe a launcher script in EmuDeck's tools\\launchers names):
- RPCS3 (PlayStation 3 trophies): dev_hdd0\\home\\<user>\\trophy\\<NPCOMMID>\\TROPCONF.SFM (the set's XML) and TROPUSR.DAT
  (the unlock table and its times).
- shadPS4 (PlayStation 4 trophies): <data>\\trophy\\<NPCOMMID>\\Xml\\TROP.XML (the set) and <data>\\home\\<user>\\trophy\\
  <NPCOMMID>.xml (the user's copy carrying unlockstate and timestamp); older builds keep one TROP.XML per game under
  <data>\\game_data\\<title>\\TrophyFiles\\trophy00\\Xml with the same attributes. <data> is the user folder beside the exe,
  or %APPDATA%\\shadPS4.
- Xenia Canary (Xbox 360 achievements): each title's GPD in the profile, <storage>\\content\\<XUID>\\FFFE07D1\\00010000\\<XUID>\\
  <TITLEID>.gpd. <storage> is the exe's folder when portable.txt sits there, else Documents\\Xenia.
PCSX2 is RetroAchievements' (The Collector's bridge feeds Core); nothing here touches RetroAchievements.

Nothing here writes an emulator's data. The one write is the emulators' own trophy and achievement pop-up switch
(set_popups), and only on the backup leg: the file is copied to %APPDATA%\\GamingMode\\emulator-backups\\<emulator>\\
<stamp>-popups\\ first (never over an existing copy), replaced only while it still holds what was read, and never while
the emulator runs (or when the running programs cannot be listed). Only an existing switch line is changed; one that is
absent is never added. No credential is read: the files opened are the trophy data above, RPCS3's vfs.yml and the
active_user line of its GuiConfigs\\persistent_settings.dat, shadPS4's users.json (user ids), EmuDeck's toolsPath line
and launcher scripts, and the pop-up switch files. Online accounts (PlayStation Network, Xbox network) are a data model
only in this build: no sign-in and no token storage.

Imports at module level are only standard-library modules Decky's frozen Windows Python ships (tests/
test_core3504_achievement_sources.py checks them against tests/decky_frozen_stdlib.txt); expat is imported where the XML
is read.

The trophy file parsers (TROPUSR.DAT tables, the trophyconf XML rules, shadPS4's progress copy, Xenia's XDBF/GPD records)
are ported from Achievement Companion 0.47.0 (py_modules/backend/rpcs3_trophies.py, rpcs3_trophy_xml.py,
ac_shadps4_trophies.py, bin/ac-xenia-gpd.py), adapted to Windows paths and Core's data shapes:

  BSD 3-Clause License

  Copyright (c) 2026 Achievement Companion contributors
  All rights reserved.

  Redistribution and use in source and binary forms, with or without
  modification, are permitted provided that the following conditions are met:

  1. Redistributions of source code must retain the above copyright notice, this
     list of conditions and the following disclaimer.

  2. Redistributions in binary form must reproduce the above copyright notice,
     this list of conditions and the following disclaimer in the documentation
     and/or other materials provided with the distribution.

  3. Neither the name of the copyright holder nor the names of its
     contributors may be used to endorse or promote products derived from this
     software without specific prior written permission.

  THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
  AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
  IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
  DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
  FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
  DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
  SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
  CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
  OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
  OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
"""
import json
import os
import re
import struct
import threading
import time

SETTINGS_NAME = "core-achievement-sources.json"
DEFAULTS = {"local": True, "popups_note_seen": False, "online": False}
SOURCES = ("rpcs3", "shadps4", "xenia")
NAMES = {"rpcs3": "RPCS3", "shadps4": "shadPS4", "xenia": "Xenia Canary"}
PLATFORMS = {"rpcs3": "ps3", "shadps4": "ps4", "xenia": "xbox360"}
# EmuDeck for Windows' folders and exes (the agent's EmulatorCatalog: EmulatorHealth.cs).
EMUDECK_FOLDERS = {"rpcs3": "RPCS3", "shadps4": "shadps4-qt", "xenia": "xenia"}
EXES = {
    "rpcs3": ("rpcs3.exe",),
    "shadps4": ("shadPS4QtLauncher.exe", "shadPS4.exe"),
    "xenia": ("xenia_canary.exe", "xenia-canary.exe", "xenia.exe"),
}
# The processes that mean the emulator is running (lower case). The QtLauncher alone is not a game.
PROCESSES = {
    "rpcs3": ("rpcs3.exe",),
    "shadps4": ("shadps4.exe",),
    "xenia": ("xenia_canary.exe", "xenia-canary.exe", "xenia.exe"),
}
# The companion plugin's folder (Decky keys plugins by folder name). Only its existence is ever checked.
COMPANION_FOLDER = "achievement-companion"

# PlayStation trophy grades as numbers: 1 bronze, 2 silver, 3 the third grade, 4 platinum (no colour words here).
_GRADE_CODES = {"B": 1, "S": 2, "G": 3, "P": 4}
_SET_ID = re.compile(r"NPWR[0-9]{5}_[0-9]{2}\Z")
_USER_ID = re.compile(r"[0-9]{8}\Z")
_XUID = re.compile(r"[0-9A-Fa-f]{16}\Z")
_TITLE_ID = re.compile(r"[0-9A-Fa-f]{8}\Z")
_RTC_UNIX_EPOCH_US = 62135596800000000
_MAX_UNLOCKED_AT = 4102444800
_MAX_XML_BYTES = 512 * 1024
_MAX_DAT_BYTES = 512 * 1024
_MAX_GPD_BYTES = 16 * 1024 * 1024
_MAX_CONFIG_BYTES = 1024 * 1024
_MAX_SETS = 256
_MAX_TROPHIES = 1000
_MAX_DIR_ENTRIES = 4096
RECENT_LIMIT = 50
SESSION_SLACK_SECONDS = 90


# ---------------------------------------------------------------------------------------------
# Small, bounded reads
# ---------------------------------------------------------------------------------------------

def read_bounded(path, limit):
    """A regular file's bytes, at most `limit`; raises ValueError when larger or not a plain file."""
    with open(path, "rb") as handle:
        info = os.fstat(handle.fileno())
        if info.st_size > limit:
            raise ValueError("file too large")
        data = handle.read(limit + 1)
    if len(data) > limit:
        raise ValueError("file too large")
    return data


def stamp(path):
    try:
        info = os.stat(path)
        return (int(info.st_size), int(info.st_mtime_ns))
    except OSError:
        return None


def _entries(folder, limit=_MAX_DIR_ENTRIES):
    try:
        names = []
        with os.scandir(folder) as listing:
            for entry in listing:
                names.append(entry)
                if len(names) > limit:
                    break
        return names
    except OSError:
        return []


# ---------------------------------------------------------------------------------------------
# The trophyconf XML (RPCS3's TROPCONF.SFM, shadPS4's TROP.XML and its progress copy)
# ---------------------------------------------------------------------------------------------

_DOCTYPE = re.compile(r"""<!DOCTYPE\s+trophyconf\s+SYSTEM\s+(['"])trophyconf\.dtd\1\s*>""")
_DECLARATION = re.compile(r"<!\s*(?:DOCTYPE|ENTITY)\b", re.IGNORECASE)


def prepare_trophy_xml(data):
    """The XML text with the one known DTD line removed; any other declaration is refused (no entities, no lookups)."""
    if len(data) > _MAX_XML_BYTES:
        raise ValueError("trophy XML too large")
    text = data.decode("utf-8-sig")
    text = _DOCTYPE.sub("", text, count=1)
    if _DECLARATION.search(text):
        raise ValueError("unsupported XML declaration")
    return text


def parse_trophy_xml(data, set_id=None):
    """A trophyconf document: {"setId", "title", "trophies": {id: {...}}}. Each trophy: title, description, grade (1-4 or
    0), hidden, and, when the document carries them (shadPS4's progress copy, older shadPS4 sets), unlocked and
    unlockedAt. set_id, when given, must equal the document's npcommid."""
    import xml.parsers.expat as expat  # Frozen-runtime safe (pyexpat ships); imported only where XML is read.

    text = prepare_trophy_xml(data)
    parser = expat.ParserCreate("utf-8")
    try:
        parser.SetParamEntityParsing(expat.XML_PARAM_ENTITY_PARSING_NEVER)
    except Exception:
        pass

    def refuse(*_args):
        raise ValueError("entity declarations are not allowed")

    parser.EntityDeclHandler = refuse
    parser.UnparsedEntityDeclHandler = refuse
    parser.ExternalEntityRefHandler = refuse
    state = {"stack": [], "root": None, "npcommid": [], "title": [], "trophies": {}, "current": None, "field": None, "buffer": []}

    def start(name, attrs):
        stack = state["stack"]
        if not stack:
            state["root"] = name
        depth = len(stack)
        stack.append(name)
        if depth == 1 and name == "trophy":
            raw = attrs.get("id", "")
            if not re.fullmatch(r"[0-9]{1,3}", raw):
                raise ValueError("invalid trophy id")
            trophy_id = int(raw)
            if trophy_id in state["trophies"] or len(state["trophies"]) >= _MAX_TROPHIES:
                raise ValueError("duplicate or too many trophies")
            row = {"id": trophy_id, "title": "", "description": "", "grade": _GRADE_CODES.get(attrs.get("ttype", ""), 0),
                   "hidden": attrs.get("hidden", "") in ("yes", "true", "1")}
            if "unlockstate" in attrs:
                row["unlocked"] = attrs.get("unlockstate") in ("true", "yes", "1")
                ts = attrs.get("timestamp", "")
                if row["unlocked"] and re.fullmatch(r"[0-9]{1,13}", ts):
                    seconds = int(ts)
                    if seconds > 10_000_000_000:  # Milliseconds in some builds.
                        seconds //= 1000
                    if 0 < seconds <= _MAX_UNLOCKED_AT:
                        row["unlockedAt"] = seconds
            state["current"] = row
            state["trophies"][trophy_id] = row
        elif depth == 1 and name in ("npcommid", "title-name"):
            state["field"] = name
            state["buffer"] = []
        elif depth == 2 and state["current"] is not None and name in ("name", "detail"):
            state["field"] = name
            state["buffer"] = []

    def end(name):
        stack = state["stack"]
        field = state["field"]
        if field == name:
            value = "".join(state["buffer"]).strip()
            if field == "npcommid":
                state["npcommid"].append(value)
            elif field == "title-name":
                state["title"].append(value[:256])
            elif field == "name" and state["current"] is not None:
                state["current"]["title"] = value[:256]
            elif field == "detail" and state["current"] is not None:
                state["current"]["description"] = value[:1024]
            state["field"] = None
        if len(stack) == 2 and name == "trophy":
            state["current"] = None
        stack.pop()

    def chars(value):
        if state["field"] is not None:
            state["buffer"].append(value)

    parser.StartElementHandler = start
    parser.EndElementHandler = end
    parser.CharacterDataHandler = chars
    try:
        parser.Parse(text.encode("utf-8"), True)
    except expat.ExpatError as error:
        raise ValueError("malformed trophy XML") from error
    if state["root"] != "trophyconf" or len(state["npcommid"]) > 1:
        raise ValueError("not a trophyconf document")
    found = state["npcommid"][0] if state["npcommid"] else ""
    if set_id is not None and found != set_id:
        raise ValueError("trophy set does not match its folder")
    if not state["trophies"]:
        raise ValueError("no trophies")
    return {"setId": found, "title": (state["title"][0] if state["title"] else ""), "trophies": state["trophies"]}


# ---------------------------------------------------------------------------------------------
# RPCS3's TROPUSR.DAT (Achievement Companion's _parse_unlocks)
# ---------------------------------------------------------------------------------------------

def parse_tropusr(data, trophy_ids):
    """{trophy id: (unlocked, unix seconds or None)}. The header starts at zero with 0x20-byte table descriptors at 0x30;
    table 4 is the trophies' metadata and table 6 their unlock flags and RTC ticks (microseconds since year 1)."""
    trophy_ids = set(trophy_ids)
    if len(data) < 0x30 or data[:4] != b"\x81\x8f\x54\xad":
        raise ValueError("invalid trophy progress header")
    table_count, = struct.unpack_from(">I", data, 8)
    tables_end = 0x30 + table_count * 0x20
    if not 1 <= table_count <= 16 or tables_end > len(data):
        raise ValueError("invalid trophy table count")
    tables = {}
    occupied = []
    for index in range(table_count):
        kind, payload_size, _, count, offset, _ = struct.unpack_from(">IIIIQQ", data, 0x30 + index * 0x20)
        expected = {4: 0x50, 6: 0x60}.get(kind)
        if expected is None:
            continue
        stride = payload_size + 0x10
        end = offset + count * stride
        if (kind in tables or payload_size != expected or not 1 <= count <= len(trophy_ids)
                or not tables_end <= offset < end <= len(data)
                or any(offset < other_end and other_start < end for other_start, other_end in occupied)):
            raise ValueError("invalid trophy table bounds")
        tables[kind] = (offset, stride, count)
        occupied.append((offset, end))
    unlocks = {}
    metadata_ids = set()
    for kind in (4, 6):
        if kind not in tables:
            raise ValueError("missing trophy table")
        offset, stride, count = tables[kind]
        seen = set()
        for index in range(count):
            position = offset + index * stride
            entry_type, entry_size, _, _, trophy_id = struct.unpack_from(">IIIII", data, position)
            if entry_type != kind or entry_size != stride - 0x10 or trophy_id not in trophy_ids or trophy_id in seen:
                raise ValueError("trophy progress does not match its set")
            seen.add(trophy_id)
            if kind == 6:
                state, = struct.unpack_from(">I", data, position + 0x14)
                if state not in (0, 1):
                    raise ValueError("invalid unlock state")
                ticks, = struct.unpack_from(">Q", data, position + 0x28)
                seconds = (ticks - _RTC_UNIX_EPOCH_US) // 1_000_000
                unlocks[trophy_id] = (bool(state), seconds if state and 0 < seconds <= _MAX_UNLOCKED_AT else None)
        if kind == 4:
            metadata_ids = seen
    if set(unlocks) != metadata_ids:
        raise ValueError("the two trophy tables disagree")
    return unlocks


# ---------------------------------------------------------------------------------------------
# Xenia's per-title GPD (XDBF; Achievement Companion's bin/ac-xenia-gpd.py)
# ---------------------------------------------------------------------------------------------

_XDBF_HEADER = struct.Struct(">4sIIIII")
_XDBF_ENTRY = struct.Struct(">HQII")
_XDBF_ACHIEVEMENT = struct.Struct(">IIIIIQ")
_XDBF_VERSION = 0x10000
_TITLE_METADATA_ID = 0x8000
_SYNC_IDS = frozenset((0x100000000, 0x200000000))
_ACHIEVEMENT_SECTION = 1
_DASHBOARD_TITLE_SECTION = 4
_STRING_SECTION = 5
_SHOW_UNACHIEVED = 0x8
_ACHIEVED = 0x20000
_UNIX_EPOCH_FILETIME = 116444736000000000
_MAX_TABLE_ENTRIES = 32768
_MAX_TEXT_BYTES = 16 * 1024


def _xdbf_entries(data):
    if not _XDBF_HEADER.size <= len(data) <= _MAX_GPD_BYTES:
        raise ValueError("invalid GPD size")
    magic, version, capacity, used, free_capacity, free_used = _XDBF_HEADER.unpack_from(data)
    if (magic != b"XDBF" or version != _XDBF_VERSION or not used <= capacity <= _MAX_TABLE_ENTRIES
            or not free_used <= free_capacity <= _MAX_TABLE_ENTRIES):
        raise ValueError("invalid GPD header")
    # Offsets count from the end of both allocated tables, not from the entries in use.
    data_start = _XDBF_HEADER.size + capacity * _XDBF_ENTRY.size + free_capacity * 8
    if data_start > len(data):
        raise ValueError("truncated GPD tables")
    view = memoryview(data)
    entries = {}
    ranges = []
    for index in range(used):
        namespace, entry_id, offset, size = _XDBF_ENTRY.unpack_from(data, _XDBF_HEADER.size + index * _XDBF_ENTRY.size)
        key = (namespace, entry_id)
        first = data_start + offset
        last = first + size
        if last > len(data) or key in entries:
            raise ValueError("invalid GPD entry")
        entries[key] = view[first:last]
        if size:
            ranges.append((first, last))
    end = data_start
    for first, last in sorted(ranges):
        if first < end:
            raise ValueError("overlapping GPD entries")
        end = last
    return entries


def _utf16_strings(data, count):
    if len(data) > _MAX_TEXT_BYTES or len(data) % 2:
        raise ValueError("invalid GPD text")
    result = []
    start = 0
    for offset in range(0, len(data), 2):
        if data[offset] or data[offset + 1]:
            continue
        result.append(data[start:offset].tobytes().decode("utf-16-be"))
        if len(result) == count:
            return result
        start = offset + 2
    raise ValueError("missing GPD text terminator")


def parse_gpd(data, title_id):
    """One title's GPD: {"titleId", "title", "achievements": [...]}. Each achievement: id, title, description,
    gamerscore, hidden, unlocked, unlockedAt (unix seconds, when unlocked and dated). A dashboard GPD is refused."""
    title_id = str(title_id or "").upper()
    if not _TITLE_ID.fullmatch(title_id) or title_id in ("00000000", "FFFE07D1"):
        raise ValueError("invalid title id")
    entries = _xdbf_entries(data)
    if any(section == _DASHBOARD_TITLE_SECTION for section, _ in entries):
        raise ValueError("a dashboard GPD is not a game's")
    name = entries.get((_STRING_SECTION, _TITLE_METADATA_ID))
    try:
        title = _utf16_strings(name, 1)[0].strip()[:256] if name is not None else ""
    except ValueError:
        title = ""
    achievements = []
    for (section, entry_id), record in entries.items():
        if section != _ACHIEVEMENT_SECTION or entry_id in _SYNC_IDS:
            continue
        if len(record) < _XDBF_ACHIEVEMENT.size or len(achievements) >= _MAX_TROPHIES:
            raise ValueError("invalid achievement record")
        size, achievement_id, _image_id, gamerscore, flags, filetime = _XDBF_ACHIEVEMENT.unpack_from(record)
        if size != _XDBF_ACHIEVEMENT.size or achievement_id != entry_id:
            raise ValueError("mismatched achievement record")
        label, earned, locked = _utf16_strings(record[_XDBF_ACHIEVEMENT.size:], 3)
        unlocked = bool(flags & _ACHIEVED)
        hidden = not bool(flags & _SHOW_UNACHIEVED)
        row = {"id": achievement_id, "title": label[:256], "description": (earned if unlocked else locked)[:1024],
               "gamerscore": int(gamerscore), "hidden": hidden, "unlocked": unlocked}
        if unlocked and filetime >= _UNIX_EPOCH_FILETIME:
            seconds = (filetime - _UNIX_EPOCH_FILETIME) // 10_000_000
            if seconds <= _MAX_UNLOCKED_AT:
                row["unlockedAt"] = int(seconds)
        achievements.append(row)
    return {"titleId": title_id, "title": title or title_id, "achievements": achievements}


# ---------------------------------------------------------------------------------------------
# Finding the emulators and their data (Windows; every root can be handed in for the tests)
# ---------------------------------------------------------------------------------------------

def parse_emudeck_settings(text):
    """EmuDeck's settings.ps1 lines `$name="value"` (as the agent's ParseEmuDeckSettings): only toolsPath is used."""
    values = {}
    for line in str(text or "").replace("\r\n", "\n").split("\n"):
        match = re.match(r'^\s*\$(\w+)\s*=\s*"?(.*?)"?\s*$', line)
        if match:
            values[match.group(1).lower()] = match.group(2)
    return values


def launcher_emulator_file(script, appdata, userprofile):
    """The exe a launcher script names (`$emulatorFile = "$env:APPDATA/emudeck/Emulators/<folder>/<exe>"`), or None."""
    match = re.search(r'^\s*\$emulatorFile\s*=\s*"([^"]+)"', str(script or ""), re.MULTILINE)
    if not match:
        return None
    path = re.sub(r"\$env:APPDATA", lambda _m: appdata, match.group(1), flags=re.IGNORECASE)
    path = re.sub(r"\$env:USERPROFILE", lambda _m: userprofile, path, flags=re.IGNORECASE)
    return None if "$" in path else path.replace("/", "\\")


def _source_for_exe(path):
    name = os.path.basename(str(path).replace("\\", "/")).lower()
    for source, names in EXES.items():
        if name in (exe.lower() for exe in names):
            return source
    return None


class Environment:
    """Where things are on this PC. Tests hand in their own folders and process list."""

    def __init__(self, appdata=None, userprofile=None, homebrew=None, processes=None, now=None):
        self.appdata = appdata if appdata is not None else os.environ.get("APPDATA", "")
        self.userprofile = userprofile if userprofile is not None else os.environ.get("USERPROFILE", "")
        self.homebrew = homebrew
        self._processes = processes
        self.now = now or time.time

    def running_processes(self):
        """Lower-case exe names of the running processes, or None when they cannot be listed."""
        if self._processes is not None:
            try:
                return {str(name).lower() for name in self._processes()}
            except Exception:
                return None
        return _windows_process_names()

    def locate(self):
        """{source: exe path} for the emulators found."""
        found = {}
        settings_path = os.path.join(self.appdata, "EmuDeck", "settings.ps1") if self.appdata else ""
        tools = ""
        try:
            if settings_path and os.path.isfile(settings_path):
                tools = parse_emudeck_settings(read_bounded(settings_path, _MAX_CONFIG_BYTES).decode("utf-8-sig", "replace")).get("toolspath", "")
        except (OSError, ValueError):
            tools = ""
        launchers = os.path.join(tools, "launchers") if tools else ""
        if launchers and os.path.isdir(launchers):
            for entry in _entries(launchers, 200):
                if not entry.name.lower().endswith(".ps1"):
                    continue
                try:
                    exe = launcher_emulator_file(read_bounded(entry.path, _MAX_CONFIG_BYTES).decode("utf-8-sig", "replace"), self.appdata, self.userprofile)
                except (OSError, ValueError):
                    exe = None
                source = _source_for_exe(exe) if exe else None
                if source and source not in found and os.path.isfile(exe):
                    found[source] = exe
        emus = os.path.join(self.appdata, "EmuDeck", "Emulators") if self.appdata else ""
        for source in SOURCES:
            if source in found or not emus:
                continue
            for exe in EXES[source]:
                path = os.path.join(emus, EMUDECK_FOLDERS[source], exe)
                if os.path.isfile(path):
                    found[source] = path
                    break
        return found


def _windows_process_names():
    if os.name != "nt":
        return None
    try:
        import ctypes
        from ctypes import wintypes

        class PROCESSENTRY32W(ctypes.Structure):
            _fields_ = [("dwSize", wintypes.DWORD), ("cntUsage", wintypes.DWORD), ("th32ProcessID", wintypes.DWORD),
                        ("th32DefaultHeapID", ctypes.c_size_t), ("th32ModuleID", wintypes.DWORD), ("cntThreads", wintypes.DWORD),
                        ("th32ParentProcessID", wintypes.DWORD), ("pcPriClassBase", ctypes.c_long), ("dwFlags", wintypes.DWORD),
                        ("szExeFile", ctypes.c_wchar * 260)]

        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
        kernel32.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
        kernel32.Process32FirstW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
        kernel32.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(PROCESSENTRY32W)]
        kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
        snapshot = kernel32.CreateToolhelp32Snapshot(0x2, 0)  # TH32CS_SNAPPROCESS: names only, no process is opened.
        if not snapshot or snapshot == wintypes.HANDLE(-1).value:
            return None
        names = set()
        try:
            entry = PROCESSENTRY32W()
            entry.dwSize = ctypes.sizeof(PROCESSENTRY32W)
            ok = kernel32.Process32FirstW(snapshot, ctypes.byref(entry))
            while ok and len(names) < 4096:
                names.add(entry.szExeFile.lower())
                ok = kernel32.Process32NextW(snapshot, ctypes.byref(entry))
        finally:
            kernel32.CloseHandle(snapshot)
        return names
    except Exception:
        return None


def rpcs3_trophy_root(exe_dir):
    """dev_hdd0\\home\\<user>\\trophy for RPCS3 beside `exe_dir` (vfs.yml's /dev_hdd0/ honoured), or None."""
    hdd0 = os.path.join(exe_dir, "dev_hdd0")
    for vfs in (os.path.join(exe_dir, "config", "vfs.yml"), os.path.join(exe_dir, "vfs.yml")):
        try:
            text = read_bounded(vfs, _MAX_CONFIG_BYTES).decode("utf-8-sig", "replace")
        except (OSError, ValueError):
            continue
        values = {}
        for line in text.splitlines():
            if not line or line[0].isspace():
                continue
            key, sep, value = line.partition(":")
            key = key.strip().strip("'\"")
            if sep and key in ("$(EmulatorDir)", "/dev_hdd0/"):
                values[key] = value.strip().strip("'\"")
        emulator_dir = values.get("$(EmulatorDir)") or exe_dir
        mapped = values.get("/dev_hdd0/")
        if mapped and not mapped.startswith(("&", "*", ">", "|", "[", "{", "!")):
            hdd0 = mapped.replace("$(EmulatorDir)", emulator_dir.rstrip("/\\") + "/").replace("/", os.sep)
        break
    home = os.path.join(hdd0, "home")
    user = None
    try:
        text = read_bounded(os.path.join(exe_dir, "GuiConfigs", "persistent_settings.dat"), _MAX_CONFIG_BYTES).decode("utf-8-sig", "replace")
        match = re.search(r"^\s*active_user\s*=\s*([0-9]{8})\s*$", text, re.MULTILINE)
        user = match.group(1) if match else None
    except (OSError, ValueError):
        user = None
    if user is None:
        users = sorted(entry.name for entry in _entries(home, 128) if _USER_ID.fullmatch(entry.name) and entry.is_dir())
        user = users[0] if len(users) == 1 else ("00000001" if "00000001" in users else None)
    if not user or int(user) < 1:
        return None
    root = os.path.join(home, user, "trophy")
    return root if os.path.isdir(root) else None


def shadps4_data_roots(exe_dir, appdata):
    roots = []
    portable = os.path.join(exe_dir, "user")
    if os.path.isdir(portable):
        roots.append(portable)
    if appdata:
        shared = os.path.join(appdata, "shadPS4")
        if os.path.isdir(shared) and shared not in roots:
            roots.append(shared)
    return roots


def xenia_profile_folders(exe_dir, userprofile):
    """Each profile's folder holding its titles' GPDs (content\\<XUID>\\FFFE07D1\\00010000\\<XUID>)."""
    storage = exe_dir if os.path.isfile(os.path.join(exe_dir, "portable.txt")) else os.path.join(userprofile or "", "Documents", "Xenia")
    content = os.path.join(storage, "content")
    out = []
    for entry in _entries(content, 64):
        if not _XUID.fullmatch(entry.name) or not entry.is_dir():
            continue
        folder = os.path.join(entry.path, "FFFE07D1", "00010000", entry.name)
        if os.path.isdir(folder):
            out.append(folder)
    return out


# ---------------------------------------------------------------------------------------------
# The pop-up switches (backup leg)
# ---------------------------------------------------------------------------------------------

# Each switch: (relative files tried in order, regex of the one line, value that mutes, value that shows).
POPUP_SWITCHES = {
    "rpcs3": ((("config", "config.yml"), ("config.yml",)), re.compile(r"^([ \t]+Show trophy popups:[ \t]*)(true|false)([ \t]*)(?=\r?$)", re.MULTILINE), "false", "true"),
    "shadps4": ((("user", "config.toml"), ("user", "config.json")),
                re.compile(r'^([ \t]*(?:isTrophyPopupDisabled[ \t]*=[ \t]*|"(?:trophy_popup_disabled|notification_popup_disabled)"[ \t]*:[ \t]*))(true|false)([ \t,]*)(?=\r?$)', re.MULTILINE), "true", "false"),
    "xenia": ((("xenia-canary.config.toml",), ("xenia.config.toml",)), re.compile(r"^([ \t]*show_achievement_notification[ \t]*=[ \t]*)(true|false)([ \t]*(?:#[^\r\n]*)?)(?=\r?$)", re.MULTILINE), "false", "true"),
}


def popup_file(source, exe_dir):
    files, _rule, _mute, _show = POPUP_SWITCHES[source]
    for parts in files:
        path = os.path.join(exe_dir, *parts)
        if os.path.isfile(path):
            return path
    return None


def popup_state(source, data):
    """"muted", "shown", "absent" (no switch line) or "unsafe" (more than one) for a switch file's bytes."""
    _files, rule, mute, _show = POPUP_SWITCHES[source]
    text = data.decode("utf-8-sig", "replace")
    matches = list(rule.finditer(text))
    if not matches:
        return "absent"
    if len(matches) > 1:
        return "unsafe"
    return "muted" if matches[0].group(2) == mute else "shown"


def popup_rewrite(source, data, mute):
    """The new bytes with only the switch's value changed (BOM and line endings kept), or None when the file has no
    switch line or more than one."""
    _files, rule, mute_value, show_value = POPUP_SWITCHES[source]
    bom = data.startswith(b"\xef\xbb\xbf")
    text = data[3:].decode("utf-8") if bom else data.decode("utf-8")
    matches = list(rule.finditer(text))
    if len(matches) != 1:
        return None
    match = matches[0]
    wanted = mute_value if mute else show_value
    new = text[:match.start(2)] + wanted + text[match.end(2):]
    return (b"\xef\xbb\xbf" if bom else b"") + new.encode("utf-8")


# ---------------------------------------------------------------------------------------------
# The service
# ---------------------------------------------------------------------------------------------

class AchievementSources:
    def __init__(self, settings_dir, env=None, log=None):
        self.settings_dir = settings_dir
        self.env = env or Environment()
        self.log = log or (lambda _line: None)
        self._lock = threading.Lock()
        self._cache = {}          # path -> (stamp, parsed)
        self._seen = {}           # source -> set of unlocked keys this emulator session
        self._session = {}        # source -> session start (unix seconds)
        self._located = None
        self._located_at = 0.0
        self.last_counts = {}

    # ---- settings ----
    def settings(self):
        path = os.path.join(self.settings_dir, SETTINGS_NAME)
        values = dict(DEFAULTS)
        try:
            raw = json.loads(read_bounded(path, 64 * 1024).decode("utf-8"))
            if isinstance(raw, dict):
                for key, default in DEFAULTS.items():
                    if isinstance(raw.get(key), type(default)):
                        values[key] = raw[key]
        except (OSError, ValueError):
            pass
        # Online accounts stay off in this build whatever the file says: no sign-in, no tokens.
        values["online"] = False
        return values

    def save(self, patch):
        values = self.settings()
        if isinstance(patch, dict):
            for key in ("local", "popups_note_seen"):
                if isinstance(patch.get(key), bool):
                    values[key] = patch[key]
        values["online"] = False
        os.makedirs(self.settings_dir, exist_ok=True)
        path = os.path.join(self.settings_dir, SETTINGS_NAME)
        temp = path + ".tmp"
        with open(temp, "w", encoding="utf-8") as handle:
            json.dump(values, handle)
        os.replace(temp, path)
        if not values["local"]:
            with self._lock:
                self._seen.clear()
                self._session.clear()
        return self.settings()

    # ---- finding ----
    def located(self):
        now = time.monotonic()
        if self._located is None or now - self._located_at > 300:
            try:
                self._located = self.env.locate()
            except Exception:
                self._located = {}
            self._located_at = now
        return dict(self._located)

    def companion_installed(self):
        root = self.env.homebrew
        if not root:
            return False
        return os.path.isfile(os.path.join(root, "plugins", COMPANION_FOLDER, "plugin.json"))

    def _parsed(self, key, path, limit, parse):
        current = stamp(path)
        if current is None:
            return None
        cached = self._cache.get(key)
        if cached and cached[0] == current:
            return cached[1]
        try:
            value = parse(read_bounded(path, limit))
        except (OSError, ValueError, struct.error, ImportError, UnicodeDecodeError):
            value = None
        if len(self._cache) > 2048:
            self._cache.clear()
        self._cache[key] = (current, value)
        return value

    # ---- one emulator's games ----
    def games(self, source, exe):
        """[{source, setId, title, platform, items: [{id, title, description, grade, gamerscore, hidden, unlocked, at}]}]."""
        exe_dir = os.path.dirname(exe)
        if source == "rpcs3":
            return self._rpcs3_games(exe_dir)
        if source == "shadps4":
            return self._shadps4_games(exe_dir)
        if source == "xenia":
            return self._xenia_games(exe_dir)
        return []

    def _rpcs3_games(self, exe_dir):
        root = rpcs3_trophy_root(exe_dir)
        if not root:
            return []
        out = []
        for entry in _entries(root, _MAX_SETS * 2):
            if len(out) >= _MAX_SETS or not _SET_ID.fullmatch(entry.name) or not entry.is_dir():
                continue
            conf = self._parsed(("rpcs3-conf", entry.path), os.path.join(entry.path, "TROPCONF.SFM"), _MAX_XML_BYTES,
                                lambda data, set_id=entry.name: parse_trophy_xml(data, set_id))
            if not conf:
                continue
            ids = tuple(sorted(conf["trophies"]))
            unlocks = self._parsed(("rpcs3-usr", entry.path), os.path.join(entry.path, "TROPUSR.DAT"), _MAX_DAT_BYTES,
                                   lambda data, ids=ids: parse_tropusr(data, ids)) or {}
            items = []
            for trophy_id in ids:
                row = conf["trophies"][trophy_id]
                unlocked, at = unlocks.get(trophy_id, (False, None))
                items.append(_item(row, unlocked, at))
            out.append({"source": "rpcs3", "setId": entry.name, "title": conf["title"] or entry.name, "platform": "ps3", "items": items})
        return out

    def _shadps4_games(self, exe_dir):
        out = []
        seen_sets = set()
        for data_root in shadps4_data_roots(exe_dir, self.env.appdata):
            # Current builds: the shared set and each user's progress copy.
            home = os.path.join(data_root, "home")
            for user in _entries(home, 64):
                if not user.name.isdigit() or not user.is_dir():
                    continue
                trophy_dir = os.path.join(user.path, "trophy")
                for entry in _entries(trophy_dir, _MAX_SETS * 2):
                    name = entry.name
                    if len(out) >= _MAX_SETS or not name.lower().endswith(".xml") or not _SET_ID.fullmatch(name[:-4]):
                        continue
                    set_id = name[:-4]
                    if set_id in seen_sets:
                        continue
                    progress = self._parsed(("ps4-progress", entry.path), entry.path, _MAX_XML_BYTES,
                                            lambda data, set_id=set_id: parse_trophy_xml(data, set_id))
                    if not progress:
                        continue
                    schema = self._parsed(("ps4-schema", data_root, set_id), os.path.join(data_root, "trophy", set_id, "Xml", "TROP.XML"),
                                          _MAX_XML_BYTES, lambda data, set_id=set_id: parse_trophy_xml(data, set_id))
                    out.append(_ps4_game(set_id, progress, schema))
                    seen_sets.add(set_id)
            # Older builds: one TROP.XML per game carrying the unlocks.
            game_data = os.path.join(data_root, "game_data")
            for game in _entries(game_data, 512):
                if len(out) >= _MAX_SETS or not game.is_dir():
                    continue
                files = os.path.join(game.path, "TrophyFiles")
                for pack in _entries(files, 16):
                    path = os.path.join(pack.path, "Xml", "TROP.XML")
                    parsed = self._parsed(("ps4-legacy", path), path, _MAX_XML_BYTES, lambda data: parse_trophy_xml(data))
                    if not parsed or not _SET_ID.fullmatch(parsed["setId"] or "") or parsed["setId"] in seen_sets:
                        continue
                    if not any("unlocked" in row for row in parsed["trophies"].values()):
                        continue
                    out.append(_ps4_game(parsed["setId"], parsed, None))
                    seen_sets.add(parsed["setId"])
        return out

    def _xenia_games(self, exe_dir):
        out = []
        seen_titles = set()
        for folder in xenia_profile_folders(exe_dir, self.env.userprofile):
            for entry in _entries(folder, 1024):
                name = entry.name
                if len(out) >= _MAX_SETS or not name.lower().endswith(".gpd"):
                    continue
                title_id = name[:-4].upper()
                if not _TITLE_ID.fullmatch(title_id) or title_id in ("FFFE07D1", "00000000") or title_id in seen_titles:
                    continue
                parsed = self._parsed(("xenia-gpd", entry.path), entry.path, _MAX_GPD_BYTES, lambda data, title_id=title_id: parse_gpd(data, title_id))
                if not parsed or not parsed["achievements"]:
                    continue
                items = [{"id": row["id"], "title": row["title"], "description": row["description"], "grade": 0,
                          "gamerscore": row["gamerscore"], "hidden": row["hidden"], "unlocked": row["unlocked"],
                          "at": row.get("unlockedAt")} for row in parsed["achievements"]]
                out.append({"source": "xenia", "setId": title_id, "title": parsed["title"], "platform": "xbox360", "items": items})
                seen_titles.add(title_id)
        return out

    # ---- answers for the frontend ----
    def state(self):
        settings = self.settings()
        located = self.located()
        running = self.env.running_processes()
        emulators = []
        for source in SOURCES:
            exe = located.get(source)
            row = {"id": source, "name": NAMES[source], "platform": PLATFORMS[source], "found": bool(exe),
                   "running": bool(exe) and running is not None and any(name in running for name in PROCESSES[source]),
                   "popups": "unknown"}
            if exe:
                path = popup_file(source, os.path.dirname(exe))
                if path:
                    try:
                        row["popups"] = popup_state(source, read_bounded(path, _MAX_CONFIG_BYTES))
                    except (OSError, ValueError):
                        row["popups"] = "unknown"
                else:
                    row["popups"] = "absent"
            emulators.append(row)
        return {"ok": True, "settings": settings, "emulators": emulators, "companion": {"installed": self.companion_installed()},
                "online": {"enabled": False, "signIn": "later", "accounts": [{"id": "psn", "linked": False}, {"id": "xbox", "linked": False}]},
                "counts": dict(self.last_counts)}

    def summary(self):
        """Every game with trophies or achievements on this PC, and the newest unlocks (RECENT_LIMIT)."""
        settings = self.settings()
        if not settings["local"]:
            return {"ok": True, "enabled": False, "games": [], "recent": [], "counts": {}}
        located = self.located()
        games, recent = [], []
        counts = {"emulators": len(located), "sets": 0, "unlocks": 0}
        with self._lock:
            for source in SOURCES:
                exe = located.get(source)
                if not exe:
                    continue
                for game in self.games(source, exe):
                    counts["sets"] += 1
                    items = game["items"]
                    unlocked = [item for item in items if item["unlocked"]]
                    counts["unlocks"] += len(unlocked)
                    times = [item["at"] for item in unlocked if item.get("at")]
                    games.append({"source": source, "setId": game["setId"], "title": game["title"], "platform": game["platform"],
                                  "unlocked": len(unlocked), "total": len(items), "mastered": bool(items) and len(unlocked) == len(items),
                                  "platinum": any(item["grade"] == 4 and item["unlocked"] for item in items),
                                  "lastAt": max(times) if times else 0,
                                  "gamerscore": sum(item["gamerscore"] for item in unlocked) if source == "xenia" else 0,
                                  "items": [_public_item(item) for item in items[:_MAX_TROPHIES]]})
                    for item in unlocked:
                        if item.get("at"):
                            recent.append(dict(_public_item(item), source=source, setId=game["setId"], game=game["title"], platform=game["platform"]))
        recent.sort(key=lambda row: row["at"], reverse=True)
        self.last_counts = dict(counts, read=int(self.env.now()))
        return {"ok": True, "enabled": True, "games": games, "recent": recent[:RECENT_LIMIT], "counts": counts}

    def poll(self):
        """While an emulator runs: its unlocks since the last poll (the first poll of a session takes what is there as seen)."""
        settings = self.settings()
        if not settings["local"]:
            return {"ok": True, "running": [], "unlocks": []}
        running = self.env.running_processes()
        if running is None:
            return {"ok": False, "reason": "no-process-list", "running": [], "unlocks": []}
        located = self.located()
        active = [source for source in SOURCES if source in located and any(name in running for name in PROCESSES[source])]
        fresh = []
        with self._lock:
            for source in list(self._seen):
                if source not in active:
                    self._seen.pop(source, None)
                    self._session.pop(source, None)
            for source in active:
                games = self.games(source, located[source])
                keys, rows = set(), {}
                for game in games:
                    total = len(game["items"])
                    done = sum(1 for item in game["items"] if item["unlocked"])
                    for item in game["items"]:
                        if not item["unlocked"]:
                            continue
                        key = "%s:%s:%s" % (source, game["setId"], item["id"])
                        keys.add(key)
                        rows[key] = dict(_public_item(item), source=source, setId=game["setId"], game=game["title"],
                                         platform=game["platform"], completes=done == total, unlockedCount=done, total=total)
                if source not in self._seen:
                    self._seen[source] = keys
                    self._session[source] = self.env.now()
                    continue
                start = self._session.get(source, 0)
                for key in sorted(keys - self._seen[source]):
                    row = rows[key]
                    if row.get("at") and row["at"] < start - SESSION_SLACK_SECONDS:
                        continue
                    fresh.append(row)
                self._seen[source] |= keys
        fresh.sort(key=lambda row: row.get("at") or 0)
        return {"ok": True, "running": active, "unlocks": fresh[:20]}

    def set_popups(self, source, mute, confirm=False):
        """Mute (or show again) one emulator's own trophy/achievement pop-ups, on the backup leg."""
        if source not in POPUP_SWITCHES:
            return {"ok": False, "reason": "unknown-emulator"}
        if not confirm:
            return {"ok": False, "reason": "needs-confirm"}
        exe = self.located().get(source)
        if not exe:
            return {"ok": False, "reason": "not-found"}
        path = popup_file(source, os.path.dirname(exe))
        if not path:
            return {"ok": False, "reason": "no-switch"}
        running = self.env.running_processes()
        if running is None:
            return {"ok": False, "reason": "no-process-list"}
        if any(name in running for name in PROCESSES[source]) or (source == "shadps4" and "shadps4qtlauncher.exe" in running):
            return {"ok": False, "reason": "not-while-running"}
        try:
            before = read_bounded(path, _MAX_CONFIG_BYTES)
        except (OSError, ValueError):
            return {"ok": False, "reason": "unreadable"}
        try:
            after = popup_rewrite(source, before, bool(mute))
        except UnicodeDecodeError:
            after = None
        if after is None:
            return {"ok": False, "reason": "no-switch" if popup_state(source, before) == "absent" else "unsafe"}
        if after == before:
            return {"ok": True, "reason": "no-change", "popups": "muted" if mute else "shown"}
        stamp_text = time.strftime("%Y%m%d-%H%M%S", time.localtime(self.env.now()))
        relative = os.path.relpath(path, os.path.dirname(exe))
        backup = os.path.join(self.env.appdata, "GamingMode", "emulator-backups", source, stamp_text + "-popups", relative)
        try:
            os.makedirs(os.path.dirname(backup), exist_ok=True)
            with open(backup, "xb") as handle:  # Never over an existing copy.
                handle.write(before)
        except FileExistsError:
            return {"ok": False, "reason": "backup-exists"}
        except OSError:
            return {"ok": False, "reason": "backup-failed"}
        try:
            if read_bounded(path, _MAX_CONFIG_BYTES) != before:
                return {"ok": False, "reason": "changed-since-read"}
            temp = path + ".core-tmp"
            with open(temp, "wb") as handle:
                handle.write(after)
            os.replace(temp, path)
        except (OSError, ValueError):
            return {"ok": False, "reason": "write-failed"}
        self.log("Core achievements: %s pop-ups %s (backup kept)" % (NAMES[source], "muted" if mute else "shown"))
        return {"ok": True, "reason": "ok", "popups": "muted" if mute else "shown"}


def _item(row, unlocked, at):
    return {"id": row["id"], "title": row.get("title", ""), "description": row.get("description", ""), "grade": row.get("grade", 0),
            "gamerscore": 0, "hidden": bool(row.get("hidden")), "unlocked": bool(unlocked), "at": at if unlocked else None}


def _ps4_game(set_id, progress, schema):
    items = []
    for trophy_id in sorted(progress["trophies"]):
        record = progress["trophies"][trophy_id]
        definition = (schema or {}).get("trophies", {}).get(trophy_id, {}) if schema else {}
        merged = dict(definition or {}, **{k: v for k, v in record.items() if v not in ("", None) or k in ("unlocked",)})
        if not merged.get("title") and definition:
            merged["title"] = definition.get("title", "")
        items.append(_item(merged, record.get("unlocked", False), record.get("unlockedAt")))
    title = (schema or {}).get("title") or progress.get("title") or set_id
    return {"source": "shadps4", "setId": set_id, "title": title, "platform": "ps4", "items": items}


def _public_item(item):
    """What leaves the backend: a hidden, locked trophy carries no title or description."""
    secret = item["hidden"] and not item["unlocked"]
    return {"id": item["id"], "title": "" if secret else item["title"], "description": "" if secret else item["description"],
            "grade": item["grade"], "gamerscore": item["gamerscore"], "hidden": item["hidden"], "unlocked": item["unlocked"],
            "at": item.get("at") or 0}
