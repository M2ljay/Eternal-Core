# Eternal Core 3.5.7 (Mark V milestone 1, "the baseline"; docs/eternal/ROADMAP.md): the three measures the UI tour's
# Baseline page named as "n/a" until now. Read only; nothing here writes a file or the registry.
#
# power-on to boot frame  the firmware's own time (Windows keeps the last one as FwPOSTTime, milliseconds, in
#                         HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Power; Task Manager's "Last BIOS time")
#                         plus Windows' start to the agent's boot frame (the boot cue's time minus the moment Windows
#                         started, from GetTickCount64). With Fast Startup Windows resumes a hibernated kernel, so its
#                         start is the last full boot: a Windows part over WINDOWS_MAX_MS is "fast startup", not a number.
# update size             the full update: Core-Setup.exe of the running version, which every install keeps in its own
#                         folder as unins-playhub.exe (Shared/CoreRollback.cs); else the previous one kept for Core
#                         Repair (rollback\<version>\rollback.json's size). Smaller updates are measured by CI.
# days clean              whole days since the Steam beta check last ran (it runs once after each Steam client update)
#                         and found nothing changed that Core relies on (steam-lab.json `last`, core_foundations.py);
#                         0 while that check shows a change.
#
# Imports: Decky's frozen stdlib only (tests/decky_frozen_stdlib.txt); winreg and ctypes are imported only on Windows.
import json
import os
import re
from datetime import datetime, timezone

WINDOWS_MAX_MS = 10 * 60_000
FIRMWARE_MAX_MS = 5 * 60_000
POWER_KEY = r"SYSTEM\CurrentControlSet\Control\Session Manager\Power"
_VERSION = re.compile(r"^\d{1,5}\.\d{1,5}\.\d{1,5}$")


def power_on(cue_at_ms, now_ms, uptime_ms, firmware_ms):
    """{"ms", "firmwareMs", "windowsMs"} or {"why"}: power-on to the agent's boot frame."""
    def number(value):
        return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None
    cue_at, now, uptime, firmware = number(cue_at_ms), number(now_ms), number(uptime_ms), number(firmware_ms)
    if cue_at is None:
        return {"why": "no boot cue"}
    if now is None or uptime is None or uptime < 0:
        return {"why": "no Windows start"}
    windows = cue_at - (now - uptime)
    if windows < 0:
        return {"why": "no Windows start"}
    if windows > WINDOWS_MAX_MS:
        return {"why": "fast startup"}
    if firmware is None or firmware <= 0 or firmware > FIRMWARE_MAX_MS:
        return {"why": "no firmware time", "windowsMs": int(windows)}
    return {"ms": int(firmware + windows), "firmwareMs": int(firmware), "windowsMs": int(windows)}


def update_size(install_folder, rollback_root):
    """{"bytes", "version"?, "source"} or {"why"}: the size of a full update (Core-Setup.exe)."""
    if install_folder:
        path = os.path.join(install_folder, "unins-playhub.exe")
        try:
            if os.path.isfile(path) and os.path.getsize(path) > 1024 * 1024:
                return {"bytes": os.path.getsize(path), "source": "installed"}
        except OSError:
            pass
    if rollback_root:
        best = None
        try:
            names = os.listdir(rollback_root)
        except OSError:
            names = []
        for name in names:
            if not _VERSION.match(name):
                continue
            try:
                with open(os.path.join(rollback_root, name, "rollback.json"), "r", encoding="utf-8-sig") as handle:
                    kept = json.load(handle)
            except (OSError, ValueError):
                continue
            size = kept.get("size") if isinstance(kept, dict) else None
            if not isinstance(size, int) or isinstance(size, bool) or size <= 1024 * 1024:
                continue
            key = tuple(int(part) for part in name.split("."))
            if best is None or key > best[0]:
                best = (key, {"bytes": size, "version": name, "source": "kept"})
        if best is not None:
            return best[1]
    return {"why": "no installer"}


def days_clean(lab, now):
    """{"days", "steamVersion"} or {"why"}: whole days the current Steam client has run with nothing Core relies on changed."""
    last = lab.get("last") if isinstance(lab, dict) else None
    if not isinstance(last, dict) or not isinstance(last.get("at"), str):
        return {"why": "no Steam check"}
    try:
        at = datetime.fromisoformat(last["at"].replace("Z", "+00:00"))
    except ValueError:
        return {"why": "no Steam check"}
    if at.tzinfo is None:
        at = at.replace(tzinfo=timezone.utc)
    version = last.get("steamVersion") if isinstance(last.get("steamVersion"), str) else None
    if last.get("ok") is not True:
        return {"days": 0, "steamVersion": version, "changed": True}
    days = int(max(0.0, (now - at).total_seconds()) // 86400)
    return {"days": days, "steamVersion": version}


def read_firmware_ms():
    """Windows only: FwPOSTTime (ms) or None."""
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, POWER_KEY) as key:
            value, kind = winreg.QueryValueEx(key, "FwPOSTTime")
        return int(value) if kind == winreg.REG_DWORD else None
    except (ImportError, OSError, ValueError):
        return None


def read_uptime_ms():
    """Windows only: milliseconds since Windows started (GetTickCount64), or None."""
    try:
        import ctypes
        tick = ctypes.windll.kernel32.GetTickCount64
        tick.restype = ctypes.c_ulonglong
        return int(tick())
    except (ImportError, AttributeError, OSError):
        return None


def install_folder(local_appdata):
    """Windows only: Core's install folder, Core's uninstall key first, then Playhub's (Shared/CoreInstallLocation.cs)."""
    def registered(name):
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\" + name) as key:
                value, _ = winreg.QueryValueEx(key, "InstallLocation")
            return value if isinstance(value, str) and value else None
        except (ImportError, OSError):
            return None
    local = local_appdata or ""
    for root in (registered("EternalCore"), os.path.join(local, "Programs", "Eternal", "Core"), registered("Playhub"), os.path.join(local, "Programs", "Playhub")):
        if root and os.path.isfile(os.path.join(root, "Playhub.exe")):
            return root
    return None


def facts(cue_at_ms, now_ms, install_folder, rollback_root, lab, now=None):
    """The three measures for the tour's Baseline page."""
    return {
        "powerOn": power_on(cue_at_ms, now_ms, read_uptime_ms(), read_firmware_ms()),
        "update": update_size(install_folder, rollback_root),
        "daysClean": days_clean(lab, now or datetime.now(timezone.utc)),
    }
