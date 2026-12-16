"""Playhub control center. Hardware controls retain the Quick Settings MIT notices."""
import copy
import json
import re
import logging
import os
import shutil
import threading
import importlib.util
import sys
import ctypes
import platform
import asyncio
import time
import uuid
import base64
import random
import socket
import struct
import urllib.parse
import urllib.request
import urllib.error
from ctypes import wintypes

_ipc_spec = importlib.util.spec_from_file_location("playhub_decky_ipc_health", os.path.join(os.path.dirname(__file__), "decky_ipc_health.py"))
_ipc_module = importlib.util.module_from_spec(_ipc_spec)
_ipc_spec.loader.exec_module(_ipc_module)

_spec = importlib.util.spec_from_file_location("playhub_quick_settings", os.path.join(os.path.dirname(__file__), "quick_settings", "main.py"))
_runtime = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = _runtime
_spec.loader.exec_module(_runtime)
QuickSettingsPlugin = _runtime.Plugin
_GS = _runtime._GS  # 3.5.4: quick_settings/core_game_settings.py (Core game settings)
# 3.5.7: the performance overlay's LSFG pill as the agent accepts it ("" clears it; LivePerformanceStrip.Lsfg).
_LSFG_PILL = re.compile(r"^(?:|[2-9]x|1[0-9]x|20x)$")
_qam_spec = importlib.util.spec_from_file_location("playhub_qam_preferences", os.path.join(os.path.dirname(__file__), "quick_settings", "qam_preferences.py"))
_qam_module = importlib.util.module_from_spec(_qam_spec)
_qam_spec.loader.exec_module(_qam_module)
_device_spec = importlib.util.spec_from_file_location("playhub_device_profile", os.path.join(os.path.dirname(__file__), "quick_settings", "device_profile.py"))
_device_module = importlib.util.module_from_spec(_device_spec)
_device_spec.loader.exec_module(_device_module)
_device_capabilities_spec = importlib.util.spec_from_file_location("playhub_device_capabilities", os.path.join(os.path.dirname(__file__), "quick_settings", "device_capabilities.py"))
_device_capabilities_module = importlib.util.module_from_spec(_device_capabilities_spec)
_device_capabilities_spec.loader.exec_module(_device_capabilities_module)
_battery_spec = importlib.util.spec_from_file_location("playhub_battery_health", os.path.join(os.path.dirname(__file__), "quick_settings", "battery_health.py"))
_battery_module = importlib.util.module_from_spec(_battery_spec)
_battery_spec.loader.exec_module(_battery_module)
_boost_spec = importlib.util.spec_from_file_location("playhub_processor_boost", os.path.join(os.path.dirname(__file__), "quick_settings", "processor_boost.py"))
_boost_module = importlib.util.module_from_spec(_boost_spec)
_boost_spec.loader.exec_module(_boost_module)
_handheld_power_spec = importlib.util.spec_from_file_location("playhub_lenovo_power_mode", os.path.join(os.path.dirname(__file__), "quick_settings", "lenovo_power_mode.py"))
_handheld_power_module = importlib.util.module_from_spec(_handheld_power_spec)
_handheld_power_spec.loader.exec_module(_handheld_power_module)
_msi_firmware_spec = importlib.util.spec_from_file_location("playhub_msi_claw_firmware", os.path.join(os.path.dirname(__file__), "quick_settings", "msi_claw_firmware.py"))
_msi_firmware_module = importlib.util.module_from_spec(_msi_firmware_spec)
_msi_firmware_spec.loader.exec_module(_msi_firmware_module)
_asus_commands_spec = importlib.util.spec_from_file_location("playhub_asus_performance_commands", os.path.join(os.path.dirname(__file__), "quick_settings", "asus_performance_commands.py"))
_asus_commands_module = importlib.util.module_from_spec(_asus_commands_spec)
_asus_commands_spec.loader.exec_module(_asus_commands_module)
_asus_controls_spec = importlib.util.spec_from_file_location("playhub_asus_device_controls", os.path.join(os.path.dirname(__file__), "quick_settings", "asus_device_controls.py"))
_asus_controls_module = importlib.util.module_from_spec(_asus_controls_spec)
_asus_controls_spec.loader.exec_module(_asus_controls_module)
_handheld_tdp_spec = importlib.util.spec_from_file_location("playhub_asus_handheld_tdp", os.path.join(os.path.dirname(__file__), "quick_settings", "asus_handheld_tdp.py"))
_handheld_tdp_module = importlib.util.module_from_spec(_handheld_tdp_spec)
_handheld_tdp_spec.loader.exec_module(_handheld_tdp_module)
_onex_fan_spec = importlib.util.spec_from_file_location("playhub_onex_type2_fan", os.path.join(os.path.dirname(__file__), "quick_settings", "onex_type2_fan.py"))
_onex_fan_module = importlib.util.module_from_spec(_onex_fan_spec)
_onex_fan_spec.loader.exec_module(_onex_fan_module)
_lenovo_tdp_spec = importlib.util.spec_from_file_location("playhub_lenovo_other_tdp", os.path.join(os.path.dirname(__file__), "quick_settings", "lenovo_other_tdp.py"))
_lenovo_tdp_module = importlib.util.module_from_spec(_lenovo_tdp_spec)
_lenovo_tdp_spec.loader.exec_module(_lenovo_tdp_module)
_gpd_v1_spec = importlib.util.spec_from_file_location("playhub_gpd_v1_controller", os.path.join(os.path.dirname(__file__), "quick_settings", "gpd_v1_controller.py"))
_gpd_v1_module = importlib.util.module_from_spec(_gpd_v1_spec)
sys.modules[_gpd_v1_spec.name] = _gpd_v1_module
_gpd_v1_spec.loader.exec_module(_gpd_v1_module)
_shader_spec = importlib.util.spec_from_file_location("playhub_shader_preflight", os.path.join(os.path.dirname(__file__), "quick_settings", "shader_preflight.py"))
_shader_module = importlib.util.module_from_spec(_shader_spec)
_shader_spec.loader.exec_module(_shader_module)
_shader_cache_spec = importlib.util.spec_from_file_location("playhub_shader_cache", os.path.join(os.path.dirname(__file__), "quick_settings", "shader_cache.py"))
_shader_cache_module = importlib.util.module_from_spec(_shader_cache_spec)
_shader_cache_spec.loader.exec_module(_shader_cache_module)
_nvidia_settings_spec = importlib.util.spec_from_file_location("playhub_nvidia_settings", os.path.join(os.path.dirname(__file__), "quick_settings", "nvidia_settings.py"))
_nvidia_settings_module = importlib.util.module_from_spec(_nvidia_settings_spec)
_nvidia_settings_spec.loader.exec_module(_nvidia_settings_module)

def _firmware_board(identity):
    return {"manufacturer": identity.get("board_manufacturer"), "product": identity.get("board_model")}
_execution_spec = importlib.util.spec_from_file_location("playhub_game_execution_profiles", os.path.join(os.path.dirname(__file__), "quick_settings", "game_execution_profiles.py"))
_execution_module = importlib.util.module_from_spec(_execution_spec)
_execution_spec.loader.exec_module(_execution_module)


class _OptionalAyaneo3Controller:
    """Load optional hardware code only for its matched probe or explicit RPC.

    A reduced Decky Python runtime must still serve Audio and core controls.
    """
    def __init__(self):
        self._lock = threading.RLock()
        self._controller = None
        self._disposed = False

    def _call(self, operation, *args):
        with self._lock:
            if self._disposed:
                return self._unavailable("disposed")
            try:
                if self._controller is None:
                    name = "playhub_ayaneo3_controller"
                    module = sys.modules.get(name)
                    if module is None:
                        spec = importlib.util.spec_from_file_location(name, os.path.join(
                            os.path.dirname(__file__), "quick_settings", "ayaneo3_controller.py"))
                        module = importlib.util.module_from_spec(spec)
                        sys.modules[name] = module
                        try:
                            spec.loader.exec_module(module)
                        except BaseException:
                            if sys.modules.get(name) is module:
                                sys.modules.pop(name, None)
                            raise
                    self._controller = module.Ayaneo3Controller()
                return getattr(self._controller, operation)(*args)
            except ImportError:
                return self._unavailable("dependency_unavailable")

    @staticmethod
    def _unavailable(reason):
        return {"ok": False, "available": False, "provider": "ayaneo3-hid",
                "reason": reason, "writeAvailable": False,
                "manualRecoveryRequired": False}

    def get(self):
        return self._call("get")

    def apply(self, request):
        return self._call("apply", request)

    def restore(self, request):
        return self._call("restore", request)

    def dispose(self):
        with self._lock:
            self._disposed = True
            if self._controller is not None:
                return self._controller.dispose()
            return {"ok": True, "restored": False}


# Retrying the restore forever re-toggles the panel every 30 s, which on an
# HDMI 2.1 sink is indistinguishable from a dead output. Give up re-arming
# after this many attempts and keep the transaction visible instead.
_DISPLAY_RECOVERY_ATTEMPTS = 8
_TOPBAR_CEF_PORT = 8080
_TOPBAR_DATE_BADGE_ID = "playhub-topbar-date"
_TOPBAR_DATE_STYLE_ID = "playhub-topbar-date-style"
# 3.3.15 (top bar variant A): one line-icon set for the weather, inline SVG (never a font), 24-unit boxes drawn at 18 px,
# stroked in currentColor (steel; a storm crimson).
_TOPBAR_WEATHER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{}</svg>'
_TOPBAR_WEATHER_ICONS = {
    "sun": _TOPBAR_WEATHER_SVG.format('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
    "moon": _TOPBAR_WEATHER_SVG.format('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
    "cloud": _TOPBAR_WEATHER_SVG.format('<path d="M7 18.5h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 10.1 4.2 4.2 0 0 0 7 18.5z"/>'),
    "rain": _TOPBAR_WEATHER_SVG.format('<path d="M7 14.5h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 6.1 4.2 4.2 0 0 0 7 14.5z"/><path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3"/>'),
    "snow": _TOPBAR_WEATHER_SVG.format('<path d="M7 14.5h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 6.1 4.2 4.2 0 0 0 7 14.5z"/><path d="M8.5 18v.01M12 20v.01M15.5 18v.01M10.2 21.5v.01M13.8 21.5v.01"/>'),
    "storm": _TOPBAR_WEATHER_SVG.format('<path d="M7 14.5h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 6.1 4.2 4.2 0 0 0 7 14.5z"/><path d="M12.5 15.5l-2.5 3.5h3.5l-2 3.5"/>'),
}

# Eternal Core (DECKY-4.md): how the date and microphone runtimes find Steam's clock, on either Steam client. In order:
# the configured selectors (stable Steam's hashed clock class, then [class*="Clock"] under #header); the same selectors
# with [class*="X"] mapped through Steam's class map when a DFL is reachable from the page (the ES-module client hashes
# its class names); then the header's own H:MM text; with no header at all, an H:MM node in the top-right band of the
# window. Everything fails soft to "no clock", and the runtimes then wait for the next mutation.
_TOPBAR_FIND_CLOCK_JS = r"""
function coreClockOwnText(node) { try { return Array.from(node.childNodes).filter(child => child.nodeType === 3).map(child => child.textContent || '').join(' ').trim(); } catch (e) { return ''; } }
function coreClockLooksLikeTime(node) { return /^\d{1,2}:\d{2}(?:\s|$)/.test(coreClockOwnText(node)); }
function coreClockClassMaps() {
  const hosts = [];
  try { hosts.push(window); } catch (e) {}
  try { if (window.opener) hosts.push(window.opener); } catch (e) {}
  try { if (window.top && window.top !== window) hosts.push(window.top); } catch (e) {}
  for (const host of hosts) { try { const maps = host && host.DFL && host.DFL.classMap; if (Array.isArray(maps) && maps.length) return maps; } catch (e) {} }
  return null;
}
function coreClockMapSelectors(list) {
  const maps = coreClockClassMaps();
  if (!maps) return list;
  const key = list.join('\n');
  try { const cached = window.__coreClockSelectorCache; if (cached && cached.maps === maps && cached.key === key) return cached.list; } catch (e) {}
  const out = list.map(selector => String(selector).replace(/\[class\*=(["'])([A-Za-z0-9_-]+)\1\]/g, (whole, quote, fragment) => {
    const names = new Set();
    try {
      for (const map of maps) {
        if (!map || typeof map !== 'object') continue;
        for (const name of Object.keys(map)) {
          if (name.indexOf(fragment) < 0 || typeof map[name] !== 'string') continue;
          for (const cls of map[name].split(/\s+/)) if (/^[A-Za-z_][\w-]*$/.test(cls) && cls.indexOf(fragment) < 0) names.add(cls);
          if (names.size > 160) return whole;
        }
      }
    } catch (e) { return whole; }
    return names.size ? ':is(' + whole + ',' + Array.from(names).map(cls => '.' + cls).join(',') + ')' : whole;
  }));
  try { window.__coreClockSelectorCache = { maps: maps, key: key, list: out }; } catch (e) {}
  return out;
}
function coreClockFirst(selectors) {
  for (const selector of selectors) { try { const found = document.querySelector(selector); if (found) return found; } catch (e) {} }
  return null;
}
function coreFindClock(selectors) {
  const clock = coreClockFirst(coreClockMapSelectors(Array.isArray(selectors) ? selectors : []));
  if (clock) return clock;
  const header = coreClockFirst(['#header', '[class*="BasicUIHeader_Header"]', '.BasicUIHeader_Header_1E_SL']);
  if (header) return Array.from(header.querySelectorAll('div,span,button,time')).find(coreClockLooksLikeTime) || null;
  const width = window.innerWidth || 0, height = window.innerHeight || 0;
  if (!width || !height || !document.body) return null;
  const nodes = document.body.querySelectorAll('div,span,button,time');
  for (let i = 0; i < nodes.length && i < 4000; i++) {
    if (!coreClockLooksLikeTime(nodes[i])) continue;
    const box = nodes[i].getBoundingClientRect();
    if (box.height > 0 && box.bottom <= height * 0.12 && box.left >= width * 0.5) return nodes[i];
  }
  return null;
}
"""

# 3.3.15: the Canon Event hook for the top bar's date: an event's text colour (#RRGGBB) or nothing.
def _topbar_event_color(value):
    text = str(value or "")
    return text if re.fullmatch(r"#[0-9A-Fa-f]{6}", text) else None


_TOPBAR_CLOCK_SELECTORS = ["#header ._1HhLUvHH6BZLIOyOE80TVh", "._1HhLUvHH6BZLIOyOE80TVh", '#header [class*="Clock"]', "#header time"]
# Core Voice: a small crimson "microphone muted" mark before the clock in Steam's top bar.
_TOPBAR_MIC_BADGE_ID = "core-topbar-mic"
_TOPBAR_MIC_STYLE_ID = "core-topbar-mic-style"
_VOICE_MIC_ACTIONS = ("mute", "unmute", "toggle")
_VOICE_MUTE_SCOPES = ("all", "calls")
# Windows capture endpoint ids look like {0.0.1.00000000}.{guid}; an empty id forgets the calls mic.
_VOICE_DEVICE_ID = re.compile(r"\{[0-9.]{1,32}\}\.\{[0-9A-Fa-f-]{36}\}")
# /voice/state lists the capture devices for the calls mic picker, so it outgrows 4 KB.
_VOICE_STATE_MAXIMUM = 32768
# Jarvis (src/JarvisSection.tsx, agent MarkIIIHost.Jarvis.cs): the state carries the session's last turns.
_JARVIS_STATE_MAXIMUM = 131072
# 3.5.2 (Warp): a launch icon is a PNG of at most 1 MB from the agent, answered as a base64 data URL.
_LAUNCH_ICON_MAXIMUM = 1500000
_JARVIS_LISTEN_MODES = ("dictate", "talk")
_JARVIS_TEXT_MAXIMUM = 2000
# 3.5.4, the Home pane (src/CoreHome3504.tsx, agent MarkIIIHost.HomePane.cs): the picker lists up to 600 entities.
_HOME_STATE_MAXIMUM = 1048576
_HOME_ACTIONS = ("toggle", "on", "off", "brightness", "colorTemp", "trigger", "run", "activate")
_HOME_ENTITY = re.compile(r"[a-z0-9_]{1,64}\.[a-z0-9_]{1,190}")
_HOME_DOMAINS = re.compile(r"[a-z_]{1,32}(,[a-z_]{1,32}){0,15}")
# Stream mode's state (src/StreamSection.tsx): a few short fields.
_STREAM_STATE_MAXIMUM = 8192
# Console guards: the actions Quick Access may ask the agent for (ConsoleGuardPolicy.Actions).
_HEALTH_ACTIONS = ("display-restore", "display-save", "sound-restore", "sound-save", "controllers-expect", "prompts-off", "bitlocker-suspend", "wake-check-now", "controller-wake-arm", "clock-sync-now")
# 3.3.5: Core's Exit for a game Steam lost track of, Steam's controller layout, and the emulators' one-tap fixes,
# hotkey re-apply and "Update now" (agent MarkIIIHost.Emulators.cs checks each id against its catalogue again).
_EMULATOR_ACTION = r"game-exit-now|paddles-setup|emu-(?:fix|hotkeys|update)-[a-z0-9]{2,20}"
# 3.3.12: move the stale or duplicate plugins the user confirmed (agent PluginTidy.cs checks the token against the disk).
_PLUGIN_TIDY_ACTION = r"plugins-tidy-[0-9a-f]{8}"
# Mark IV: put the old Playhub Artworks away beside Armory (agent ArmoryCleanup.cs checks the token against the disk).
_ARMORY_TIDY_ACTION = r"armory-tidy-[0-9a-f]{8}"
# 3.4.2: put a renamed fork's old folders, and the retired Playhub Metadata, away (agent PluginRetirement.cs checks the token).
_RETIRE_ACTION = r"(?:fork-renames|metadata-retire)-[0-9a-f]{8}"
# 3.4.5: the settings the Core Dashboard sets from the TV, and a Windows Update ID.
_TV_SETTING = r"(?:server|streamSleep|streamSleepMinutes|bridge|brokerHost|brokerPort|brokerUser|brokerPassword|tvEnabled|tvTurnOn|tvTurnOff|tvInput|rule:[a-z0-9][a-z0-9-]{0,39})"
_UPDATE_ID = r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
# 3.4.2 (docs/eternal/PLUGIN-UPDATES.md): the forks Core updates from their own releases (ProtectedPluginForks.json ids).
_FORK_ID = r"eternal-[a-z]{2,24}"
# Mark IV: the clean-up of the Steam shortcuts Core made for store games (agent StoreShortcutCleanup.cs checks the token).
_STORE_SHORTCUTS_ACTION = r"store-shortcuts-[0-9a-f]{8}"


def _plugin_tidy_loaded_query(loaded):
    """The loaded plugins' names as "&loaded=..." parameters: strings only, printable, at most 120 characters, 100 names."""
    names = []
    for name in loaded if isinstance(loaded, (list, tuple)) else []:
        if isinstance(name, str):
            text = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()
            if text and len(text) <= 120 and text not in names:
                names.append(text)
        if len(names) >= 100:
            break
    return "".join("&loaded=" + urllib.parse.quote(name, safe="") for name in names)


# Eternal Core: the user's own icon set for Core UI's Library tabs and collection tiles (docs/eternal/CORE-UI.md,
# "Your own icons"). Read from %APPDATA%\GamingMode\icons\map.json; never shipped with Core. Answers image data URLs
# by tab title, collection name and Core icon key. Only plain file names inside that folder are read (no paths), only
# images, at most 1 MB each and 16 MB in all.
_CORE_ICON_TYPES = {".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}
_CORE_ICON_MAX = 1024 * 1024
_CORE_ICON_TOTAL = 16 * 1024 * 1024


def _user_appdata_candidates():
    """The user's roaming AppData folders, best first: %APPDATA%, then <home>\\AppData\\Roaming from Decky's user home,
    %USERPROFILE% and ~. A service account's profile (systemprofile) is never the user's, so it is skipped."""
    found = []
    env = os.environ.get("APPDATA")
    if env:
        found.append(env)
    homes = []
    try:
        import decky
        homes.append(getattr(decky, "DECKY_USER_HOME", None))
    except Exception:
        pass
    homes += [os.environ.get("USERPROFILE"), os.path.expanduser("~")]
    for home in homes:
        if home:
            found.append(os.path.join(home, "AppData", "Roaming"))
    out = []
    for path in found:
        norm = os.path.normcase(os.path.abspath(path))
        if "systemprofile" in norm or norm in [os.path.normcase(os.path.abspath(p)) for p in out]:
            continue
        out.append(path)
    return out


def _user_appdata():
    candidates = _user_appdata_candidates()
    for path in candidates:
        if os.path.isdir(path):
            return path
    return candidates[0] if candidates else ""


def _core_icon_folder():
    # 3.3.4: the folder that actually holds a map.json wins, so an APPDATA Decky's backend does not share with the
    # user's session (another profile, a service account) does not hide the user's icons.
    candidates = [os.path.join(base, "GamingMode", "icons") for base in _user_appdata_candidates()]
    for folder in candidates:
        if os.path.isfile(os.path.join(folder, "map.json")):
            return folder
    for folder in candidates:
        if os.path.isdir(folder):
            return folder
    return candidates[0] if candidates else ""


# Eternal Core 3.3.4: the Core UI snapshot (docs/eternal/CORE-UI.md, "The snapshot"). The frontend assembles it (no text
# beyond short labels, no user data); this writes it to the user's AppData, overwritten each time, and adds what only
# the backend can see: CSS Loader's themes (names and on/off only) and where the icon folder resolved.
_CORE_UI_SNAPSHOT_MAX = 2 * 1024 * 1024 + 64 * 1024
_CORE_UI_LEGACY_THEMES = ("Core", "Core Accents")


def _core_ui_snapshot_path(appdata=None):
    base = appdata if appdata is not None else _user_appdata()
    if not base:
        return ""
    parts = [part.lower() for part in os.path.normpath(os.path.abspath(base)).replace("\\", "/").split("/")]
    # Only a roaming AppData folder (...\AppData\Roaming, the user's %APPDATA%), never a service account's.
    roaming = any(parts[i] == "appdata" and parts[i + 1] == "roaming" for i in range(len(parts) - 1))
    if not roaming or "systemprofile" in parts:
        return ""
    return os.path.join(base, "GamingMode", "diagnostics", "core-ui-snapshot.json")


def _css_themes_dir():
    homes = []
    try:
        import decky
        homes.append(getattr(decky, "DECKY_USER_HOME", None))
    except Exception:
        pass
    homes += [os.environ.get("USERPROFILE"), os.path.expanduser("~")]
    for home in homes:
        if home and os.path.isdir(os.path.join(home, "homebrew", "themes")):
            return os.path.join(home, "homebrew", "themes")
    return ""


def _theme_name(folder_path):
    try:
        with open(os.path.join(folder_path, "theme.json"), "r", encoding="utf-8-sig") as handle:
            data = json.load(handle)
        name = data.get("name") if isinstance(data, dict) else None
        return name if isinstance(name, str) and name.strip() else None
    except Exception:
        return None


def _theme_config(folder_path):
    for name in ("config_USER.json", "config_user.json"):
        path = os.path.join(folder_path, name)
        if os.path.isfile(path):
            return path
    return None


def _read_json(path):
    try:
        with open(path, "r", encoding="utf-8-sig") as handle:
            return json.load(handle)
    except Exception:
        return None


def _write_json(path, value):
    temp = path + ".core-tmp"
    with open(temp, "w", encoding="utf-8") as handle:
        json.dump(value, handle, ensure_ascii=False)
    os.replace(temp, path)


def _css_theme_listing(themes_dir):
    """Every CSS Loader theme folder: its name and whether it is on. Names and flags only."""
    out = []
    if not themes_dir or not os.path.isdir(themes_dir):
        return out
    try:
        entries = sorted(os.listdir(themes_dir))[:300]
    except OSError:
        return out
    for folder in entries:
        path = os.path.join(themes_dir, folder)
        if not os.path.isdir(path):
            continue
        config = _theme_config(path)
        data = _read_json(config) if config else None
        out.append({"folder": folder[:80], "name": (_theme_name(path) or folder)[:80], "active": bool(isinstance(data, dict) and data.get("active") is True),
                    "installed": os.path.isfile(os.path.join(path, "theme.json"))})
    return out


def _core_ui_legacy_themes(action, themes_dir, record_path):
    """Switch CSS Loader's legacy Core themes off ("disable") or back on ("restore"), recording what changed so restore
    puts back only what disable switched off. "status" changes nothing. Other themes are never written."""
    answer = {"ok": True, "dir": themes_dir, "changed": [], "restored": [], "themes": _css_theme_listing(themes_dir)}
    if action not in ("status", "disable", "restore"):
        return {"ok": False, "error": "bad_action", "changed": [], "restored": []}
    record = _read_json(record_path) if record_path and os.path.isfile(record_path) else None
    disabled = list(record.get("disabled", [])) if isinstance(record, dict) and isinstance(record.get("disabled"), list) else []
    if action == "status" or not themes_dir:
        return answer
    if action == "disable":
        wanted = {name.lower() for name in _CORE_UI_LEGACY_THEMES}
        for theme in answer["themes"]:
            if theme["folder"].lower() not in wanted and theme["name"].lower() not in wanted:
                continue
            path = os.path.join(themes_dir, theme["folder"])
            config = _theme_config(path)
            data = _read_json(config) if config else None
            if not isinstance(data, dict) or data.get("active") is not True:
                continue
            data["active"] = False
            try:
                _write_json(config, data)
            except OSError:
                answer["ok"] = False
                answer["error"] = "write_failed:" + theme["folder"]
                continue
            theme["active"] = False
            answer["changed"].append(theme["name"])
            if theme["folder"] not in [item.get("folder") for item in disabled if isinstance(item, dict)]:
                disabled.append({"folder": theme["folder"], "name": theme["name"], "at": int(time.time())})
    else:
        keep = []
        for item in disabled:
            if not isinstance(item, dict) or not isinstance(item.get("folder"), str):
                continue
            folder = os.path.basename(item["folder"])
            path = os.path.join(themes_dir, folder)
            config = _theme_config(path) if os.path.isdir(path) else None
            data = _read_json(config) if config else None
            if not isinstance(data, dict):
                continue
            if data.get("active") is not True:
                data["active"] = True
                try:
                    _write_json(config, data)
                except OSError:
                    keep.append(item)
                    answer["ok"] = False
                    answer["error"] = "write_failed:" + folder
                    continue
            answer["restored"].append(item.get("name") or folder)
        disabled = keep
        for theme in answer["themes"]:
            if theme["name"] in answer["restored"] or theme["folder"] in answer["restored"]:
                theme["active"] = True
    if record_path:
        try:
            os.makedirs(os.path.dirname(record_path), exist_ok=True)
            if disabled:
                _write_json(record_path, {"version": 1, "disabled": disabled})
            elif os.path.isfile(record_path):
                os.remove(record_path)
        except OSError:
            answer["ok"] = False
            answer["error"] = "record_failed"
    return answer


def _core_ui_legacy_record_path():
    base = _user_appdata()
    return os.path.join(base, "GamingMode", "core-ui-css-themes.json") if base else ""


def _save_core_ui_snapshot(text, appdata=None, themes_dir=None, now=None, logs_home=None, store=None):
    """Writes the frontend's snapshot (JSON text) with a backend section added. Answers where it went."""
    if not isinstance(text, str) or not text:
        return {"ok": False, "error": "empty"}
    if len(text.encode("utf-8")) > _CORE_UI_SNAPSHOT_MAX:
        return {"ok": False, "error": "too_large"}
    try:
        snapshot = json.loads(text)
    except Exception:
        return {"ok": False, "error": "not_json"}
    if not isinstance(snapshot, dict) or snapshot.get("kind") != "core-ui-snapshot":
        return {"ok": False, "error": "not_snapshot"}
    path = _core_ui_snapshot_path(appdata)
    if not path:
        return {"ok": False, "error": "no_appdata"}
    # 3.4.26 (AN9): the game overlay's snapshot (variant "ingame") is core-ui-snapshot-ingame-<stamp>.json.
    variant = _CORE_UI_SNAPSHOT_INGAME if snapshot.get("variant") == _CORE_UI_SNAPSHOT_INGAME else ""
    themes = themes_dir if themes_dir is not None else _css_themes_dir()
    icon_folder = _core_icon_folder() if appdata is None else os.path.join(appdata, "GamingMode", "icons")
    listing = _css_theme_listing(themes)
    record = _read_json(_core_ui_legacy_record_path()) if appdata is None else _read_json(os.path.join(appdata, "GamingMode", "core-ui-css-themes.json"))
    snapshot["backend"] = {
        "path": path,
        "appdataCandidates": len(_user_appdata_candidates()),
        "icons": {"folder": icon_folder, "folderExists": bool(icon_folder and os.path.isdir(icon_folder)),
                  "mapExists": bool(icon_folder and os.path.isfile(os.path.join(icon_folder, "map.json")))},
        "cssLoader": {"themesDir": bool(themes), "themes": listing, "active": [theme["name"] for theme in listing if theme["active"]],
                      "legacyActive": [theme["name"] for theme in listing if theme["active"] and (theme["name"] in _CORE_UI_LEGACY_THEMES or theme["folder"] in _CORE_UI_LEGACY_THEMES)],
                      "legacyRecord": record.get("disabled", []) if isinstance(record, dict) else []},
    }
    # 3.3.15: the store probe's pages (the method gathers them; see _STORE_PROBE_ALLOW).
    if store is not None:
        snapshot["store"] = store
    data = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    if len(data.encode("utf-8")) > _CORE_UI_SNAPSHOT_MAX:
        snapshot.pop("store", None)
        snapshot["backend"]["cssLoader"]["themes"] = []
        data = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        # 3.3.11: one file per capture (core-ui-snapshot-YYYYMMDD-HHMMSS.json, local time), the newest
        # _CORE_UI_SNAPSHOT_KEEP kept; the old single core-ui-snapshot.json is left as it is.
        target = _core_ui_snapshot_stamped(path, now, variant)
        temp = target + ".tmp"
        with open(temp, "w", encoding="utf-8") as handle:
            handle.write(data)
        os.replace(temp, target)
        _prune_core_ui_snapshots(os.path.dirname(path))
    except OSError as error:
        return {"ok": False, "error": "write_failed", "detail": str(error)[:120]}
    answer = {"ok": True, "path": target, "bytes": len(data.encode("utf-8"))}
    if variant:
        answer["variant"] = variant
    # 3.3.12: a snapshot saved by hand also bundles the logs (core-logs-<stamp>.zip). A failure there never fails the snapshot.
    if snapshot.get("reason") == "manual":
        try:
            logs = _bundle_core_logs(target, appdata if appdata is not None else os.path.dirname(os.path.dirname(os.path.dirname(path))), home=logs_home, now=now)
        except Exception as error:
            logs = {"ok": False, "error": "logs_failed", "detail": str(error)[:120]}
        answer["logs"] = logs.get("path") if logs.get("ok") else None
        answer["logsError"] = None if logs.get("ok") else logs.get("error")
    return answer


# 3.3.15: a debug-port target that is one of Steam's own UI pages, never a web page (the store, checkout, login,
# community). On Windows Big Picture's own windows (the main window, the Steam menu, Quick Access, the overlay) are
# listed as about:blank?createflags=... (CSS Loader's target test reads them the same way); the rest of Steam's UI is
# https://steamloopback.host/.... A BrowserView popup (about:blank?browserviewpopup=1) can hold a web page and is never
# one. 3.3.15 (TV: the top bar's date was gone) the first version of this test knew only steamloopback.host, so the
# date and mic scripts reached no Big Picture window at all.
def _is_steam_ui_page(url):
    text = str(url or "")
    if text.startswith("about:blank?createflags="):
        return True
    try:
        parsed = urllib.parse.urlparse(text)
        return parsed.scheme in ("https", "http") and (parsed.hostname or "").lower() == "steamloopback.host" and parsed.port is None
    except (ValueError, TypeError):
        return False


# 3.3.15 (store research): the store probe. While a snapshot is saved, every Steam store page open on the debug port
# (https://store.steampowered.com, exact host, no port) whose path is on the store allowlist is read through the
# DevTools protocol: its title, its URL path (no query), its <html> classes (is GamepadMode there?) and a shallow
# class-and-rect tree of its main containers; 3.3.17 (N3) also its painted elements ("painted": classes, rect, computed
# background colour and image kind, text colour, the Store theme's marks; art URLs elided). Never page text, form values or cookies; never a page off the allowlist
# (cart, checkout, login, join, account and wallet pages, or any other host, are not even opened).
_STORE_PROBE_HOST = "store.steampowered.com"
_STORE_PROBE_ALLOW = (
    re.compile(r"^/$"),
    re.compile(r"^/app/\d+(/[a-z0-9_\-]*)?/?$"),
    re.compile(r"^/search/?$"),
    re.compile(r"^/wishlist(/(profiles/\d+|id/[a-z0-9_\-]+))?/?$"),
    re.compile(r"^/sale/[a-z0-9_\-]+/?$"),
    re.compile(r"^/specials/?$"),
    re.compile(r"^/category/[a-z0-9_\-]+/?$"),
    re.compile(r"^/(genre|tags/[a-z]{2,6})/[a-z0-9_%\-\.\+]+/?$"),
)
_STORE_PROBE_SCRIPT = r"""(function(){
var d=document,root=d.documentElement,count=0,SKIP={SCRIPT:1,STYLE:1,LINK:1,META:1,NOSCRIPT:1,INPUT:1,TEXTAREA:1,SELECT:1,OPTION:1,FORM:1,IFRAME:1,svg:1,SVG:1,IMG:1,VIDEO:1,CANVAS:1};
function cls(e){var c=e.className;c=(c&&c.baseVal!==undefined)?c.baseVal:(c||'');return String(c).split(/\s+/).filter(Boolean).slice(0,8);}
function node(e,depth){count++;var r=e.getBoundingClientRect(),o={t:e.tagName.toLowerCase(),c:cls(e),r:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]};
if(e.id)o.id=String(e.id).slice(0,40);
if(depth<4&&count<300){var k=[],kids=Array.prototype.slice.call(e.children,0,16);for(var i=0;i<kids.length&&count<300;i++){if(SKIP[kids[i].tagName])continue;k.push(node(kids[i],depth+1));}if(k.length)o.k=k;}
return o;}
var theme=window.__coreStoreTheme,state=null;try{state=theme&&theme.state?theme.state():null;}catch(e){state=null;}
function paint(){var out=[],queue=d.body?[d.body]:[],looked=0,view=d.defaultView;while(queue.length&&looked<1500&&out.length<80){var e=queue.shift();looked++;if(SKIP[e.tagName])continue;var s=null;try{s=view.getComputedStyle(e);}catch(x){s=null;}
if(s&&e!==d.body){var bg=String(s.backgroundColor||''),im=String(s.backgroundImage||'none'),filled=bg&&bg!=='rgba(0, 0, 0, 0)'&&bg!=='transparent',grad=/gradient\(/i.test(im),art=/url\(/i.test(im);
if(filled||grad){var r=e.getBoundingClientRect(),o={c:cls(e),r:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)],b:bg.slice(0,40),k:String(s.color||'').slice(0,40)};if(grad)o.i=art?'url+gradient':String(im).replace(/url\([^)]*\)/g,'url()').slice(0,160);else if(art)o.i='url';
var m=e.getAttribute('data-core-store-pal');if(m)o.m=m;if(e.hasAttribute('data-core-store-lift'))o.l=1;if(e.classList.contains('gpfocus'))o.f=1;out.push(o);}}
var kids=e.children;for(var i=0;i<kids.length;i++)queue.push(kids[i]);}return out;}
var painted=[];try{painted=paint();}catch(x){painted=[];}
return JSON.stringify({title:String(d.title||'').slice(0,120),path:location.pathname,html:cls(root),gamepadMode:root.classList.contains('GamepadMode'),theme:{guard:!!theme,attribute:root.hasAttribute('data-core-store'),page:root.getAttribute('data-core-store-page'),style:!!d.getElementById('core-store-theme'),state:state},tree:d.body?node(d.body,0):null,painted:painted});
})()"""


def _store_probe_allowed(url):
    try:
        parsed = urllib.parse.urlparse(str(url or ""))
    except (ValueError, TypeError):
        return False
    if parsed.scheme != "https" or (parsed.hostname or "").lower() != _STORE_PROBE_HOST or parsed.port is not None:
        return False
    path = (parsed.path or "").lower()
    if "//" in path or "%2f" in path or ".." in path:
        return False
    return any(pattern.match(path) for pattern in _STORE_PROBE_ALLOW)


_CORE_UI_SNAPSHOT_KEEP = 20
_CORE_UI_SNAPSHOT_NAME = re.compile(r"^core-ui-snapshot-(?:ingame-)?\d{8}-\d{6}(?:-\d{1,3})?\.json$")
_CORE_UI_SNAPSHOT_INGAME = "ingame"


def _core_ui_snapshot_stamped(path, now=None, variant=""):
    folder = os.path.dirname(path)
    stamp = time.strftime("%Y%m%d-%H%M%S", time.localtime(now if now is not None else time.time()))
    # 3.4.26 (AN9): core-ui-snapshot-ingame-<stamp>.json for the game overlay's snapshot.
    prefix = "core-ui-snapshot-ingame-" if variant == _CORE_UI_SNAPSHOT_INGAME else "core-ui-snapshot-"
    target = os.path.join(folder, "%s%s.json" % (prefix, stamp))
    count = 2
    while os.path.exists(target) and count < 1000:
        target = os.path.join(folder, "%s%s-%d.json" % (prefix, stamp, count))
        count += 1
    return target


def _prune_core_ui_snapshots(folder, keep=None):
    keep = _CORE_UI_SNAPSHOT_KEEP if keep is None else keep
    try:
        names = [name for name in os.listdir(folder) if _CORE_UI_SNAPSHOT_NAME.match(name)]
    except OSError:
        return []
    def order(name):
        stem = name[len("core-ui-snapshot-"):-len(".json")]
        if stem.startswith("ingame-"):
            stem = stem[len("ingame-"):]
        parts = stem.split("-")
        return (parts[0], parts[1], int(parts[2]) if len(parts) > 2 else 1)
    names.sort(key=order)
    removed = []
    for name in names[:-keep] if keep > 0 else names:
        try:
            os.remove(os.path.join(folder, name))
            removed.append(name)
        except OSError:
            pass
        # 3.3.15: the screenshot saved with it (the agent's core-ui-snapshot-<stamp>.png) goes with it.
        try:
            os.remove(os.path.join(folder, _core_ui_screenshot_name(name)))
        except OSError:
            pass
    return removed


# 3.3.15: "Save Core UI snapshot" also keeps a real screenshot next to the JSON (the agent captures the screen:
# POST /diagnostics/screenshot, DiagnosticScreenshot.cs), named like the JSON with .png. The agent checks the name and
# writes only into its own %APPDATA%\GamingMode\diagnostics.
def _core_ui_screenshot_name(snapshot_path):
    base = re.split(r"[\\/]", str(snapshot_path or ""))[-1]
    return base[:-len(".json")] + ".png" if base.endswith(".json") else ""

# Eternal Core 3.3.12: "Save Core UI snapshot" (pressed by hand, reason "manual") also bundles the logs that explain a
# stuck boot into core-logs-<same stamp>.zip next to the snapshot, the newest _CORE_UI_SNAPSHOT_KEEP kept. An allow-list
# only, never a folder walk: Core's agent log and Core's safety log (%APPDATA%\GamingMode), Decky's own logs (*.log at the
# top of homebrew\services, its loader and Core's Decky host lifecycle log) and each plugin's newest logs (homebrew\logs\
# <plugin>\*.log). Never homebrew\settings, never %APPDATA%\GamingMode's token or pairing files (xbox-shell-token,
# tv-pairing.json, jarvis-secrets.json...): nothing outside the allow-list is opened. Each file is its tail, capped; the
# whole bundle is capped; symbolic links and anything resolving outside its folder are skipped; lines that look like a
# token, key, password, cookie or authorization header are masked.
_CORE_LOGS_KEEP = 20
_CORE_LOGS_NAME = re.compile(r"^core-logs-\d{8}-\d{6}(?:-\d{1,3})?\.zip$")
_CORE_LOGS_FILE_MAX = 2 * 1024 * 1024
_CORE_LOGS_PLUGIN_FILE_MAX = 512 * 1024
_CORE_LOGS_TOTAL_MAX = 24 * 1024 * 1024
_CORE_LOGS_PLUGINS_MAX = 60
_CORE_LOGS_PER_PLUGIN = 2
_CORE_LOGS_APPDATA_FILES = ("agent.log", "playhub-safety.log")
_CORE_LOGS_SECRET = re.compile(
    r"(?i)(authorization\s*[:=]\s*(?:bearer|basic)?\s*|bearer\s+|(?:access_?token|refresh_?token|token|api_?key|apikey|secret|password|passwd|pwd|cookie|client_?key|x-api-key)[\"']?\s*[:=]\s*[\"']?)([^\s\"'&,;}]{4,})")


def _core_logs_mask(text):
    return _CORE_LOGS_SECRET.sub(lambda match: match.group(1) + "***", text)


# 3.5.5 (plain-English error toasts, src/core3505ErrorsRuntime.ts): the last lines of Core's own logs for Ask Jarvis, redacted
# here before they leave the backend (and again in the frontend): named secrets and auth headers masked, known key shapes
# and long opaque strings masked, URLs without user info, query or fragment, user-profile paths shortened to "~", e-mail
# addresses masked. Only agent.log and this plugin's own Decky log are read, never a settings or secrets file.
_ERROR_CONTEXT_LINES = 20
_ERROR_CONTEXT_BYTES = 64 * 1024
_ERROR_SECRET_NAMES = r"authorization|proxy-authorization|x-api-key|api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|token|secret|client[_-]?secret|password|passwd|pwd|cookie|set-cookie|session[_-]?id|sig|signature|private[_-]?key|ha[_-]?token|anthropic[_-]?key"
_ERROR_NAMED = re.compile(r"([\"']?\b(?:" + _ERROR_SECRET_NAMES + r")\b[\"']?\s*[:=]\s*[\"']?)(?:(?:bearer|basic|token)\s+)?([^\s\"'&,;}\]]{3,})", re.I)
_ERROR_BEARER = re.compile(r"\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{6,}", re.I)
_ERROR_KEYS = re.compile(r"\b(?:sk-ant-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|xox[abpr]-[A-Za-z0-9-]{10,}|AIza[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]{4,})?)\b")
_ERROR_URL = re.compile(r"\b([a-z][a-z0-9+.-]{1,12}://)(?:[^\s/@?#]+@)?([^\s/?#\"'<>]+)([^\s?#\"'<>]*)(?:[?#][^\s\"'<>]*)?", re.I)
_ERROR_WIN_PROFILE = re.compile(r"\b[A-Za-z]:[\\/]+(?:Users|Documents and Settings)[\\/]+[^\\/\s\"'<>:|?*]+", re.I)
_ERROR_UNIX_PROFILE = re.compile(r"(^|[\s\"'(=])/(?:home|Users)/[^/\s\"'<>]+")
_ERROR_EMAIL = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_ERROR_HEX = re.compile(r"\b[0-9a-fA-F]{32,}\b")
_ERROR_OPAQUE = re.compile(r"\b(?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[A-Za-z])[A-Za-z0-9+/_-]{40,}={0,2}")


def _error_redact(text, home=None):
    text = "".join(c if c.isprintable() else " " for c in str(text or ""))
    text = _ERROR_BEARER.sub(lambda m: m.group(1) + " ***", text)
    text = _ERROR_NAMED.sub(lambda m: m.group(1) + "***", text)
    text = _ERROR_KEYS.sub("***", text)
    text = _ERROR_URL.sub(lambda m: m.group(1) + m.group(2) + m.group(3), text)
    home = str(home or "").rstrip("\\/")
    if len(home) > 3:
        text = re.sub(re.escape(home), "~", text, flags=re.I)
    text = _ERROR_WIN_PROFILE.sub("~", text)
    text = _ERROR_UNIX_PROFILE.sub(lambda m: m.group(1) + "~", text)
    text = _ERROR_EMAIL.sub("***@***", text)
    text = _ERROR_HEX.sub("***", text)
    text = _ERROR_OPAQUE.sub("***", text)
    return _core_logs_mask(text)


def _error_log_lines(path, home=None, limit=_ERROR_CONTEXT_LINES):
    """The last `limit` non-empty lines of one log, redacted; [] when it cannot be read."""
    try:
        if not path or os.path.islink(path) or not os.path.isfile(path):
            return []
        data, _size = _core_logs_tail(path, _ERROR_CONTEXT_BYTES)
        lines = [line.strip() for line in data.decode("utf-8", "replace").splitlines() if line.strip()]
        return [_error_redact(line, home)[:300] for line in lines[-limit:]]
    except Exception:
        return []


def _error_context(appdata, plugin_log, home=None):
    lines = []
    if appdata:
        lines += ["agent: " + line for line in _error_log_lines(os.path.join(appdata, "GamingMode", "agent.log"), home, 12)]
    if plugin_log:
        lines += ["core: " + line for line in _error_log_lines(plugin_log, home, 12)]
    return {"ok": True, "lines": lines[-2 * _ERROR_CONTEXT_LINES:]}


def _core_logs_tail(path, limit):
    with open(path, "rb") as handle:
        handle.seek(0, os.SEEK_END)
        size = handle.tell()
        start = max(0, size - limit)
        handle.seek(start)
        data = handle.read(limit)
    if start > 0:
        cut = data.find(b"\n")
        data = data[cut + 1:] if 0 <= cut < len(data) - 1 else data
    return data, size


def _core_logs_inside(folder, path):
    """A regular file directly in or under folder, reached without a symbolic link."""
    try:
        if os.path.islink(path) or not os.path.isfile(path):
            return False
        real_folder = os.path.normcase(os.path.realpath(folder))
        real = os.path.normcase(os.path.realpath(path))
        return real.startswith(real_folder.rstrip("\\/") + os.sep)
    except OSError:
        return False


def _core_logs_sources(appdata, home):
    """(name in the zip, path, cap) for every allow-listed log that exists. Nothing else is ever opened."""
    sources = []
    gaming = os.path.join(appdata, "GamingMode") if appdata else ""
    for name in _CORE_LOGS_APPDATA_FILES:
        path = os.path.join(gaming, name)
        if gaming and _core_logs_inside(gaming, path):
            sources.append(("core/" + name, path, _CORE_LOGS_FILE_MAX))
    if home:
        services = os.path.join(home, "homebrew", "services")
        try:
            names = sorted(os.listdir(services)) if os.path.isdir(services) and not os.path.islink(services) else []
        except OSError:
            names = []
        for name in names:
            path = os.path.join(services, name)
            if name.lower().endswith(".log") and _core_logs_inside(services, path):
                sources.append(("decky/" + name, path, _CORE_LOGS_FILE_MAX))
        logs = os.path.join(home, "homebrew", "logs")
        try:
            plugins = sorted(os.listdir(logs)) if os.path.isdir(logs) and not os.path.islink(logs) else []
        except OSError:
            plugins = []
        for plugin in plugins[:_CORE_LOGS_PLUGINS_MAX]:
            folder = os.path.join(logs, plugin)
            if os.path.islink(folder) or not os.path.isdir(folder):
                continue
            try:
                files = [os.path.join(folder, name) for name in os.listdir(folder) if name.lower().endswith(".log")]
            except OSError:
                continue
            files = [path for path in files if _core_logs_inside(logs, path)]
            files.sort(key=lambda path: os.path.getmtime(path), reverse=True)
            for path in files[:_CORE_LOGS_PER_PLUGIN]:
                sources.append(("plugins/%s/%s" % (re.sub(r"[^\w .()+-]", "_", plugin)[:60], os.path.basename(path)), path, _CORE_LOGS_PLUGIN_FILE_MAX))
    return sources


def _core_logs_home(appdata):
    try:
        import decky
        home = getattr(decky, "DECKY_USER_HOME", None)
        if home:
            return home
    except Exception:
        pass
    parts = os.path.normpath(appdata).split(os.sep) if appdata else []
    if len(parts) > 2 and parts[-1].lower() == "roaming" and parts[-2].lower() == "appdata":
        return os.sep.join(parts[:-2]) or os.sep
    return os.environ.get("USERPROFILE") or os.path.expanduser("~")


def _bundle_core_logs(snapshot_path, appdata, home=None, now=None):
    """Writes core-logs-<stamp>.zip beside the snapshot (same stamp). Answers {ok, path, bytes, files, skipped}."""
    import zipfile
    folder = os.path.dirname(snapshot_path)
    stem = os.path.basename(snapshot_path)[len("core-ui-snapshot-"):-len(".json")]
    target = os.path.join(folder, "core-logs-%s.zip" % stem)
    home = home if home is not None else _core_logs_home(appdata)
    total, files, skipped, manifest = 0, 0, [], []
    temp = target + ".tmp"
    try:
        with zipfile.ZipFile(temp, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            for name, path, cap in _core_logs_sources(appdata, home):
                room = _CORE_LOGS_TOTAL_MAX - total
                if room <= 0:
                    skipped.append(name)
                    continue
                try:
                    data, size = _core_logs_tail(path, min(cap, room))
                except OSError:
                    skipped.append(name)
                    continue
                text = _core_logs_mask(data.decode("utf-8", errors="replace"))
                archive.writestr(name, text)
                total += len(data)
                files += 1
                manifest.append({"name": name, "bytes": len(data), "fileBytes": size, "truncated": len(data) < size})
            archive.writestr("README.txt", "Core diagnostics bundle (Save Core UI snapshot).\r\n"
                             "Allow-listed logs only, each its newest part; lines that look like secrets are masked.\r\n"
                             "Never included: homebrew\\settings, token or pairing files.\r\n")
            archive.writestr("manifest.json", json.dumps({"files": manifest, "skipped": skipped, "capBytes": _CORE_LOGS_TOTAL_MAX,
                                                          "createdAt": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(now if now is not None else time.time()))}, indent=1))
        os.replace(temp, target)
    except OSError as error:
        try:
            os.remove(temp)
        except OSError:
            pass
        return {"ok": False, "error": "logs_failed", "detail": str(error)[:120]}
    _prune_core_logs(folder)
    return {"ok": True, "path": target, "bytes": os.path.getsize(target), "files": files, "skipped": len(skipped)}


def _prune_core_logs(folder, keep=None):
    keep = _CORE_LOGS_KEEP if keep is None else keep
    try:
        names = [name for name in os.listdir(folder) if _CORE_LOGS_NAME.match(name)]
    except OSError:
        return []
    def order(name):
        parts = name[len("core-logs-"):-len(".zip")].split("-")
        return (parts[0], parts[1], int(parts[2]) if len(parts) > 2 else 1)
    names.sort(key=order)
    removed = []
    for name in names[:-keep] if keep > 0 else names:
        try:
            os.remove(os.path.join(folder, name))
            removed.append(name)
        except OSError:
            pass
    return removed


def _core_icon_set(folder):
    answer = {"ok": False, "folder": folder, "tabs": {}, "collections": {}, "keys": {}, "errors": []}
    if not folder or not os.path.isdir(folder):
        answer["errors"].append("folder_missing")
        return answer
    try:
        with open(os.path.join(folder, "map.json"), "r", encoding="utf-8-sig") as handle:
            mapping = json.load(handle)
    except FileNotFoundError:
        answer["errors"].append("map_missing")
        return answer
    except Exception:
        answer["errors"].append("map_unreadable")
        return answer
    if not isinstance(mapping, dict):
        answer["errors"].append("map_not_object")
        return answer
    sections = {name: mapping.get(name) for name in ("tabs", "collections", "keys") if isinstance(mapping.get(name), dict)}
    if not sections:
        flat = {key: value for key, value in mapping.items() if not str(key).startswith("$") and key != "version"}
        sections = {"tabs": flat, "collections": flat}
    cache, total = {}, 0
    for section, entries in sections.items():
        for name, file_name in list(entries.items())[:400]:
            if not isinstance(name, str) or not isinstance(file_name, str) or not name.strip():
                continue
            base_name = os.path.basename(file_name.replace("\\", "/"))
            extension = os.path.splitext(base_name)[1].lower()
            if base_name != file_name or base_name in ("", ".", "..") or extension not in _CORE_ICON_TYPES:
                answer["errors"].append("bad_name:" + file_name[:80])
                continue
            if base_name not in cache:
                path = os.path.join(folder, base_name)
                try:
                    size = os.path.getsize(path)
                    if size > _CORE_ICON_MAX or total + size > _CORE_ICON_TOTAL:
                        answer["errors"].append("too_large:" + base_name)
                        cache[base_name] = None
                        continue
                    with open(path, "rb") as handle:
                        data = handle.read(_CORE_ICON_MAX + 1)
                    total += len(data)
                    cache[base_name] = "data:" + _CORE_ICON_TYPES[extension] + ";base64," + base64.b64encode(data).decode("ascii")
                except OSError:
                    answer["errors"].append("missing:" + base_name)
                    cache[base_name] = None
            if cache.get(base_name):
                answer[section][name.strip()] = cache[base_name]
    answer["ok"] = True
    return answer


class Plugin(QuickSettingsPlugin):
    # Eternal Core Mark III: Decky health heartbeat and the Core Repair tile (see src/coreHealth.ts).
    async def core_heartbeat(self, input_ago=None):
        # Batch 2: seconds since Steam last reported controller input here (sleep after streaming, agent StreamPower.cs).
        path = "/decky/heartbeat"
        if isinstance(input_ago, int) and not isinstance(input_ago, bool) and 0 <= input_ago <= 86400:
            path += "?inputAgo=" + str(input_ago)
        return await asyncio.to_thread(self._agent_local, "POST", path)

    async def core_repair_shortcut(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/repair/shortcut")

    # 3.4.3 (the Core Dashboard's System page): Core Repair's "Restart plugins", from Big Picture.
    async def core_repair_restart_plugins(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/core/repair/run?action=restart-plugins", timeout=8)

    # 3.5.7 (docs/eternal/GAUNTLET-CONTAINMENT.md): Health's "Update plugin support" after plugins stood down: Core Repair's
    # Update Decky job, as Core Repair starts it (one job at a time; the agent answers 409 while another runs).
    async def core_repair_update_decky(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/core/repair/run?action=update-decky", timeout=8)

    # Mark III: update night (src/UpdateNightCard.tsx, agent UpdateNight.cs).
    async def core_update_night(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/windows/update-night")

    async def core_update_night_schedule(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/windows/update-night/schedule")

    async def core_update_night_cancel(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/windows/update-night/cancel")

    # Steam updates (src/SteamUpdateCard.tsx, agent SteamUpdateHold.cs): where Steam stands and "Update Steam now".
    # confirm counts the warnings the user has already accepted (the agent asks for at most two).
    async def core_steam_update(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/steam/update/state", timeout=4, maximum=8192)

    async def core_steam_update_now(self, confirm=0):
        if isinstance(confirm, bool) or not isinstance(confirm, int) or confirm < 0 or confirm > 2:
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/steam/update/now?confirm=" + str(confirm), timeout=20, maximum=4096)

    # 3.3.13: Steam's client channel (src/SteamChannelCard.tsx, agent SteamChannel.cs): the channel and Core's
    # recommendation; switching runs the same backup, smoke test and rollback as "Update Steam now".
    async def core_steam_channel(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/steam/channel/state", timeout=4, maximum=4096)

    async def core_steam_channel_set(self, target="", confirm=0):
        if target not in ("stable", "beta") or isinstance(confirm, bool) or not isinstance(confirm, int) or confirm < 0 or confirm > 2:
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/steam/channel/set?target=" + target + "&confirm=" + str(confirm), timeout=20, maximum=4096)

    # 3.4.8 (docs/eternal/QUICK-SETTINGS.md; agent MarkIIIHost.Quick.cs): Quick Access > Core's desktop toggles. The agent
    # answers HDR, the overlay level, the running game and its profile; these relays add what this plugin's own per-game
    # profiles run (quick_settings: frame limit through Radeon Chill and Anti-Lag through AMD's ADLX helper, Lossless
    # Scaling when it is installed), applied by quick_settings when the game starts and put back when it ends. Every
    # answer has the agent's shape: {hdr, overlay, game: {appId, name, supported, profile}}; {} when the agent is down.
    _QUICK_AMD = {"at": 0.0, "value": None}

    def _quick_amd_status(self):
        cached = Plugin._QUICK_AMD
        if cached["value"] is None or time.time() - cached["at"] > 60:
            try:
                status = _runtime._get_amd_status_sync()
            except Exception:
                status = {}
            cached.update({"at": time.time(), "value": status if isinstance(status, dict) else {}})
        return cached["value"]

    def _quick_extras(self, answer):
        game = answer.get("game") if isinstance(answer, dict) else None
        if not isinstance(game, dict):
            return answer
        supported = game.get("supported") if isinstance(game.get("supported"), dict) else {}
        app_id = game.get("appId")
        running = type(app_id) is int and app_id > 0
        amd = self._quick_amd_status() if running else {}
        def amd_supported(feature):
            section = amd.get(feature) if isinstance(amd, dict) else None
            return bool(amd.get("ok")) and isinstance(section, dict) and bool(section.get("supported"))
        try:
            lossless = running and bool(_runtime._find_lossless())
        except Exception:
            lossless = False
        supported.update({"frameLimit": running and amd_supported("chill"), "antiLag": running and amd_supported("antilag"), "lossless": lossless})
        game["supported"] = supported
        return answer

    # The profile as quick_settings runs it: Radeon (Anti-Lag; a frame limit is Chill with min = max) and Lossless Scaling
    # turn on for the game only while the profile is on. Chill and Anti-Lag never run together (AMD's own rule): a frame
    # limit wins. The rest of the stored per-game profile (Lossless Scaling's settings, other Radeon features) is kept.
    def _quick_apply_plugin_profile(self, app_id, title, profile, supported):
        if not isinstance(profile, dict):
            return
        enabled = profile.get("enabled") is True
        limit = profile.get("frameLimit") if type(profile.get("frameLimit")) is int and supported.get("frameLimit") else None
        anti_lag = profile.get("antiLag") is True and supported.get("antiLag") is True and limit is None
        lossless = profile.get("lossless") is True and supported.get("lossless") is True
        current = self._get_lossless_profile_sync(app_id, title, include_amd_status=False)
        # 3.5.4 (Core game settings, docs/eternal/GAME-SETTINGS.md): a profile made by Core's game settings (or none yet)
        # keeps only the AMD features chosen; the frame cap is folded in as Radeon Chill and the old Anti-Lag switch adds
        # Anti-Lag. A profile from quick settings' own page (a whole AMD snapshot, no list) is handled as before.
        with self._settings_lock:
            raw = copy.deepcopy(self._settings.get("lossless_profiles", {}).get(str(app_id), {}))
        raw = raw if isinstance(raw, dict) else {}
        if isinstance(raw.get("amd_chosen"), list) or not raw.get("amd_auto_enabled"):
            settings, chosen = _GS.amd_frame_cap(list(raw.get("amd_chosen") or []), dict(raw.get("amd_settings") or {}), limit)
            if anti_lag and "antilag" not in chosen:
                settings["antilag"] = True
                chosen.append("antilag")
            self._save_lossless_profile_sync(
                app_id, title or current.get("title") or "", enabled and lossless, current.get("settings") or {},
                enabled and bool(chosen), settings, bool(current.get("sdl3_native_controller_enabled")), amd_chosen=chosen)
            return
        amd_settings = dict(current.get("amd_settings") or {})
        amd_settings["antilag"] = anti_lag
        amd_settings["chill"] = limit is not None
        if limit is not None:
            amd_settings["chill_min"] = limit
            amd_settings["chill_max"] = limit
        self._save_lossless_profile_sync(
            app_id, title or current.get("title") or "", enabled and lossless, current.get("settings") or {},
            enabled and (anti_lag or limit is not None), amd_settings, bool(current.get("sdl3_native_controller_enabled")))

    async def core_quick(self):
        answer = await asyncio.to_thread(self._agent_local, "GET", "/core/quick", timeout=4, maximum=16384)
        return await asyncio.to_thread(self._quick_extras, answer) if answer else {}

    async def core_quick_set(self, hdr=None, overlay=None):
        body = {}
        if hdr is not None:
            if type(hdr) is not bool:
                return {}
            body["hdr"] = hdr
        if overlay is not None:
            if overlay not in ("off", "fps", "compact", "full"):
                return {}
            body["overlay"] = overlay
        answer = await asyncio.to_thread(self._agent_local_json, "/core/quick", body, timeout=8, maximum=16384)
        return await asyncio.to_thread(self._quick_extras, answer) if answer else {}

    # 3.5.6: the running game's Lossless Scaling frame-generation multiplier for Core's performance overlay pill ("2x"),
    # "" for none (core_game_settings.ls_lsfg_multiplier). Read from Core's own per-game profile; nothing is written.
    async def core_overlay_lsfg(self, app_id=0):
        try:
            key = str(int(app_id))
        except (TypeError, ValueError):
            return {"lsfg": ""}
        if key == "0":
            return {"lsfg": ""}
        with self._settings_lock:
            stored = copy.deepcopy(self._settings.get("lossless_profiles", {}).get(key))
        # 3.5.7: the overlay asks this once per game start; with a profile on, Lossless Scaling's own window is watched for.
        if isinstance(stored, dict) and stored.get("auto_enabled") is True:
            self._ls_ui_watch("game start", delays=(3.0, 8.0, 15.0))
        return {"lsfg": _GS.ls_lsfg_multiplier(stored)}

    async def core_quick_game(self, request=None):
        if not isinstance(request, dict) or set(request) - {"appId", "enabled", "frameLimit", "antiLag", "lossless", "hdr"}:
            return {}
        app_id = request.get("appId")
        if type(app_id) is not int or not 0 < app_id <= 0xFFFFFFFF:
            return {}
        for name in ("enabled", "antiLag", "lossless", "hdr"):
            if name in request and type(request[name]) is not bool:
                return {}
        limit = request.get("frameLimit")
        if "frameLimit" in request and limit is not None and (type(limit) is not int or not 30 <= limit <= 300):
            return {}
        body = dict(request)
        if limit is not None and body.get("antiLag") is True:
            body["antiLag"] = False
        answer = await asyncio.to_thread(self._agent_local_json, "/core/quick/game", body, timeout=8, maximum=16384)
        if not answer:
            return {}
        answer = await asyncio.to_thread(self._quick_extras, answer)
        game = answer.get("game") if isinstance(answer.get("game"), dict) else {}
        # The agent answers the running game; a profile saved for another game is read back from the agent's copy only.
        if game.get("appId") == app_id:
            try:
                await asyncio.to_thread(self._quick_apply_plugin_profile, app_id, game.get("name") or "", game.get("profile"), game.get("supported") or {})
            except Exception as error:
                logging.getLogger(__name__).warning("Quick settings: the per-game profile could not be handed to quick settings: %s", type(error).__name__)
        return answer

    # Core 3.5.3, Living room (docs/eternal/LIVING-ROOM.md; agent MarkIIIHost.LivingRoom.cs; src/core3503Living.ts). Settings
    # per game for the running or the selected game (its page): display mode, HDR on/off, sound output and volume are the
    # agent's (applied when the game starts, put back when it ends or after a crash); the frame cap is quick settings' own
    # Radeon Chill profile (AMD's ADLX helper, nothing injected into the game), handed over here for any game, running or
    # not. Every answer has the agent's shape ({hdr, overlay, game: {...}}); {} when the agent is down.
    _GAME_KEYS = {"appId", "enabled", "frameLimit", "antiLag", "lossless", "hdr", "hdrMode", "display", "audioOutput", "audioOutputName", "volume"}

    def _living_extras(self, answer):
        game = answer.get("game") if isinstance(answer, dict) else None
        if not isinstance(game, dict):
            return answer
        supported = game.get("supported") if isinstance(game.get("supported"), dict) else {}
        app_id = game.get("appId")
        known = type(app_id) is int and app_id > 0
        amd = self._quick_amd_status() if known else {}
        def amd_supported(feature):
            section = amd.get(feature) if isinstance(amd, dict) else None
            return bool(amd.get("ok")) and isinstance(section, dict) and bool(section.get("supported"))
        try:
            lossless = known and bool(_runtime._find_lossless())
        except Exception:
            lossless = False
        supported.update({"frameLimit": known and amd_supported("chill"), "antiLag": known and amd_supported("antilag"), "lossless": lossless})
        game["supported"] = supported
        return answer

    async def core_game_settings(self, app_id=None):
        path = "/core/game/settings"
        if app_id is not None:
            if type(app_id) is not int or not 0 < app_id <= 0xFFFFFFFF:
                return {}
            path += "?appId=" + str(app_id)
        answer = await asyncio.to_thread(self._agent_local, "GET", path, timeout=4, maximum=32768)
        return await asyncio.to_thread(self._living_extras, answer) if answer else {}

    async def core_game_settings_set(self, request=None):
        if not isinstance(request, dict) or set(request) - Plugin._GAME_KEYS:
            return {}
        app_id = request.get("appId")
        if type(app_id) is not int or not 0 < app_id <= 0xFFFFFFFF:
            return {}
        for name in ("enabled", "antiLag", "lossless", "hdr"):
            if name in request and type(request[name]) is not bool:
                return {}
        if "hdrMode" in request and request["hdrMode"] not in ("on", "off", "keep"):
            return {}
        if "display" in request and request["display"] not in (None, "", "4k120", "4k60", "1440p120", "1080p120"):
            return {}
        for name, longest in (("audioOutput", 200), ("audioOutputName", 200)):
            value = request.get(name)
            if name in request and value is not None and (type(value) is not str or len(value) > longest):
                return {}
        volume = request.get("volume")
        if "volume" in request and volume is not None and (type(volume) is not int or not 0 <= volume <= 100):
            return {}
        limit = request.get("frameLimit")
        if "frameLimit" in request and limit is not None and (type(limit) is not int or not 30 <= limit <= 300):
            return {}
        body = dict(request)
        if limit is not None and body.get("antiLag") is True:
            body["antiLag"] = False
        answer = await asyncio.to_thread(self._agent_local_json, "/core/game/settings", body, timeout=10, maximum=32768)
        if not answer:
            return {}
        answer = await asyncio.to_thread(self._living_extras, answer)
        game = answer.get("game") if isinstance(answer.get("game"), dict) else {}
        if game.get("appId") == app_id and ({"enabled", "frameLimit", "antiLag", "lossless"} & set(request)):
            try:
                await asyncio.to_thread(self._quick_apply_plugin_profile, app_id, game.get("name") or "", game.get("profile"), game.get("supported") or {})
            except Exception as error:
                logging.getLogger(__name__).warning("Living room: the frame cap could not be handed to quick settings: %s", type(error).__name__)
        return answer

    # Core 3.5.4, Core game settings (docs/eternal/GAME-SETTINGS.md; src/core3504GameSettings.ts, src/CoreGameSettings.tsx).
    # One pane for the running or the selected game: Display & HDR (the Living room rows above), AMD (Radeon, through the
    # ADLX helper quick settings ships: global driver settings applied when the game starts and put back when it ends,
    # only where they still hold Core's value), Lossless Scaling (quick settings' own per-game profile) and OptiScaler (the
    # agent: per game, opt-in, refused with anti-cheat). Every answer is {} when something is down; the page then hides
    # that group.
    _GAME_AMD = {"at": 0.0, "value": None}

    def _game_amd_status(self, fresh=False):
        cached = Plugin._GAME_AMD
        if fresh or cached["value"] is None or time.time() - cached["at"] > 20:
            try:
                status = _runtime._get_amd_status_sync()
            except Exception:
                status = {}
            cached.update({"at": time.time(), "value": status if isinstance(status, dict) else {}})
            Plugin._QUICK_AMD.update({"at": cached["at"], "value": cached["value"]})
        return cached["value"]

    def _game_stored(self, app_id):
        with self._settings_lock:
            raw = copy.deepcopy(self._settings.get("lossless_profiles", {}).get(str(app_id), {}))
        return raw if isinstance(raw, dict) else {}

    def _game_amd_answer(self, app_id, fresh=False):
        view = _GS.amd_view(self._game_stored(app_id), self._game_amd_status(fresh))
        return {"appId": app_id, "amd": view}

    async def core_game_settings_amd(self, app_id=None):
        if not _GS.valid_app_id(app_id):
            return {}
        return await asyncio.to_thread(self._game_amd_answer, app_id)

    def _game_amd_set(self, app_id, control, value):
        # Any choice turns the game's profile on (as a Living room row does); the old Anti-Lag switch is cleared when the
        # Anti-Lag row is used, so the two never disagree.
        body = {"appId": app_id, "enabled": True}
        if control == "antilag":
            body["antiLag"] = False
        answer = self._agent_local_json("/core/game/settings", body, timeout=10, maximum=32768)
        game = answer.get("game") if isinstance(answer, dict) and isinstance(answer.get("game"), dict) else {}
        profile = game.get("profile") if isinstance(game.get("profile"), dict) else {}
        enabled = profile.get("enabled") is True if game else True
        status = self._game_amd_status()
        limit = profile.get("frameLimit") if type(profile.get("frameLimit")) is int and _GS.amd_available(status) else None
        raw = self._game_stored(app_id)
        settings, chosen = _GS.amd_choose(raw, control, value)
        settings, chosen = _GS.amd_frame_cap(chosen, settings, limit)
        current = self._get_lossless_profile_sync(app_id, game.get("name") or raw.get("title") or "", include_amd_status=False)
        self._save_lossless_profile_sync(
            app_id, game.get("name") or current.get("title") or "", bool(raw.get("auto_enabled")), current.get("settings") or {},
            enabled and bool(chosen), settings, bool(current.get("sdl3_native_controller_enabled")), amd_chosen=chosen)
        return self._game_amd_answer(app_id, fresh=True)

    async def core_game_settings_amd_set(self, request=None):
        parsed = _GS.parse_amd_request(request)
        if parsed is None:
            return {}
        try:
            return await asyncio.to_thread(self._game_amd_set, *parsed)
        except Exception as error:
            logging.getLogger(__name__).warning("Core game settings: the AMD choice was not saved: %s", type(error).__name__)
            return {}

    def _game_ls_answer(self, app_id):
        try:
            found = bool(_runtime._find_lossless())
        except Exception:
            found = False
        if not found:
            return {"appId": app_id, "lossless": {"found": False, "rows": []}}
        current = self._get_lossless_profile_sync(app_id, "", include_amd_status=False)
        settings = current.get("settings") or {}
        return {"appId": app_id, "lossless": {"found": True, "on": bool(current.get("auto_enabled")), "rows": _GS.ls_rows(settings)}}

    async def core_game_settings_ls(self, app_id=None):
        if not _GS.valid_app_id(app_id):
            return {}
        return await asyncio.to_thread(self._game_ls_answer, app_id)

    def _game_ls_set(self, app_id, option, value):
        raw = self._game_stored(app_id)
        current = self._get_lossless_profile_sync(app_id, raw.get("title") or "", include_amd_status=False)
        settings = _GS.ls_apply(current.get("settings") or {}, option, value)
        self._save_lossless_profile_sync(
            app_id, current.get("title") or "", bool(raw.get("auto_enabled")), settings, bool(raw.get("amd_auto_enabled")),
            raw.get("amd_settings") if isinstance(raw.get("amd_settings"), dict) else current.get("amd_settings"),
            bool(current.get("sdl3_native_controller_enabled")),
            amd_chosen=raw.get("amd_chosen") if isinstance(raw.get("amd_chosen"), list) else None)
        return self._game_ls_answer(app_id)

    async def core_game_settings_ls_set(self, request=None):
        parsed = _GS.parse_ls_request(request)
        if parsed is None:
            return {}
        try:
            return await asyncio.to_thread(self._game_ls_set, *parsed)
        except Exception as error:
            logging.getLogger(__name__).warning("Core game settings: the Lossless Scaling option was not saved: %s", type(error).__name__)
            return {}

    # Core 3.5.7, Lossless Scaling in game (docs/eternal/GAME-SETTINGS.md "3.5.7 In game"; src/core3507Living.ts,
    # src/Core3507Lsfg.tsx): Quick Access > Core's row while a game runs. It changes only the running game's own profile in
    # quick settings' store (on/off, or the frame generation's multiplier); saving it while the game runs is what applies
    # it now (quick settings' runtime starts, restarts or stops Lossless Scaling through its own core or AutoScale, the
    # existing headless path). After every change, and when a game with a profile starts, Lossless Scaling's own window is
    # looked for and hidden if it shows (core_game_settings.ls_own_windows); the overlay's pill reads the same profile.
    _LS_UI = {"last": "unknown"}

    @staticmethod
    def _ls_windows():
        if os.name != "nt":
            return None
        pids = set(_runtime._process_ids_by_name("LosslessScaling.exe"))
        user32 = ctypes.windll.user32
        user32.GetWindowLongW.restype = ctypes.c_long
        windows = []
        own = os.getpid()
        for hwnd in _runtime._enum_top_level_windows():
            pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            name = ctypes.create_unicode_buffer(128)
            # 3.5.8: Core's own Lossless core draws its output from this process (class "LosslessScaling").
            if int(pid.value) not in pids:
                if int(pid.value) != own:
                    continue
                user32.GetClassNameW(hwnd, name, len(name))
                if name.value != "LosslessScaling":
                    continue
            else:
                user32.GetClassNameW(hwnd, name, len(name))
            rect = wintypes.RECT()
            user32.GetWindowRect(hwnd, ctypes.byref(rect))
            windows.append({"hwnd": int(hwnd), "visible": bool(user32.IsWindowVisible(hwnd)), "cls": name.value, "pid": int(pid.value),
                            "style": int(user32.GetWindowLongW(hwnd, -16)) & 0xFFFFFFFF,
                            "exstyle": int(user32.GetWindowLongW(hwnd, -20)) & 0xFFFFFFFF,
                            "hung": bool(user32.IsHungAppWindow(hwnd)),
                            "width": int(rect.right - rect.left), "height": int(rect.bottom - rect.top)})
        return windows

    def _ls_ui_guard(self, why):
        """Looks for Lossless Scaling's own window on screen and hides it (never a click or a key). Answers "none",
        "hidden" or "unknown" (not Windows, or the look failed)."""
        try:
            windows = self._ls_windows()
            if windows is None:
                return "unknown"
            shown = _GS.ls_own_windows(windows)
            for hwnd in shown:
                ctypes.windll.user32.ShowWindow(wintypes.HWND(hwnd), 0)
            verdict = "hidden" if shown else "none"
            if shown:
                logging.getLogger(__name__).warning("Lossless Scaling: its own window showed (%s); Core hid %d window(s).", why, len(shown))
            Plugin._LS_UI["last"] = verdict if verdict == "hidden" or Plugin._LS_UI["last"] != "hidden" else "hidden"
            return verdict
        except Exception as error:
            logging.getLogger(__name__).warning("Lossless Scaling: the window check failed: %s", type(error).__name__)
            return "unknown"

    def _ls_ui_watch(self, why, delays=(1.5, 4.0, 8.0)):
        def run():
            for delay in delays:
                time.sleep(delay)
                self._ls_ui_guard(why)
        threading.Thread(target=run, daemon=True, name="CoreLosslessWindowGuard").start()

    # 3.5.8 (the SoulCalibur III freeze, 15 Dec 20:59: LSFG 2x, 3x, 4x in 1.4 s, Exit Game 50 s later, then nothing): every
    # Lossless Scaling action at a game's end is logged with the state of its windows; Exit Game stops scaling at once
    # while the game still runs (core_game_exit_chosen); a stop that does not confirm within LS_STOP_WAIT_S hides the
    # outputs without waiting on their thread (SetWindowPos, asynchronous); and scaling or an output with no game running
    # is stopped by the guard (core_game_settings.ls_no_game_verdict). Never a kill of Lossless Scaling or of a game.
    LS_STOP_WAIT_S = 4.0
    _LS_GUARD = {"no_game_since": None, "running": False}

    def _ls_log_windows(self, why):
        try:
            windows = self._ls_windows()
            line = "unknown (not Windows)" if windows is None else _GS.ls_windows_line(windows)
            logging.getLogger(__name__).info("Lossless Scaling (%s): active=%s, windows: %s", why, bool(_runtime._LS_RUNTIME.get("active")), line)
            return windows
        except Exception as error:
            logging.getLogger(__name__).warning("Lossless Scaling (%s): the window state could not be read: %s", why, type(error).__name__)
            return None

    def _ls_hide_outputs(self, why):
        """Hides Lossless Scaling's visible outputs without waiting on their thread (a hung output stays on top otherwise)."""
        if os.name != "nt":
            return 0
        hidden = 0
        try:
            user32 = ctypes.windll.user32
            for hwnd in _GS.ls_output_windows(self._ls_windows() or []):
                # SWP_HIDEWINDOW | SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE, to the bottom.
                if user32.SetWindowPos(wintypes.HWND(hwnd), wintypes.HWND(1), 0, 0, 0, 0, 0x0080 | 0x4000 | 0x0010 | 0x0002 | 0x0001):
                    hidden += 1
            logging.getLogger(__name__).warning("Lossless Scaling (%s): %d output window(s) hidden.", why, hidden)
        except Exception as error:
            logging.getLogger(__name__).warning("Lossless Scaling (%s): the outputs could not be hidden: %s", why, type(error).__name__)
        return hidden

    def _ls_stop_now(self, why):
        """Stops Lossless Scaling's scaling (quick settings' own stop) in its own thread; if it does not confirm within
        LS_STOP_WAIT_S, the outputs are hidden. Never blocks its caller longer than that."""
        windows = self._ls_log_windows(why + ", before")
        if not _runtime._LS_RUNTIME.get("active") and not _GS.ls_output_windows(windows or []):
            return {"ok": True, "stopped": "nothing"}
        answer = {}

        def run():
            try:
                answer.update(_runtime._stop_lossless_managed_sync(why) or {})
            except Exception as error:
                answer["error"] = type(error).__name__
        worker = threading.Thread(target=run, daemon=True, name="CoreLosslessStop")
        worker.start()
        worker.join(self.LS_STOP_WAIT_S)
        confirmed = not worker.is_alive() and answer.get("active") is False
        logging.getLogger(__name__).info("Lossless Scaling (%s): stop %s%s.", why, "confirmed" if confirmed else "not confirmed",
                                         "" if not worker.is_alive() else " (still waiting after %.0f s)" % self.LS_STOP_WAIT_S)
        if not confirmed:
            self._ls_hide_outputs(why)
        self._ls_log_windows(why + ", after")
        return {"ok": confirmed, "stopped": "confirmed" if confirmed else "outputs-hidden"}

    def _ls_guard_tick(self, now=None):
        now = time.monotonic() if now is None else now
        app = self._running_app()
        guard = Plugin._LS_GUARD
        if app > 0:
            guard["no_game_since"] = None
            return "ok"
        if guard["no_game_since"] is None:
            guard["no_game_since"] = now
        active = bool(_runtime._LS_RUNTIME.get("active"))
        # Windows are read only while Core's runtime says it scales (no process scan every 2 s at rest).
        outputs = _GS.ls_output_windows(self._ls_windows() or []) if active else []
        verdict = _GS.ls_no_game_verdict(app, active, outputs, guard["no_game_since"], now)
        if verdict == "stop":
            logging.getLogger(__name__).warning("Lossless Scaling: scaling with no game running for %.0f s; Core stops it.", now - guard["no_game_since"])
            self._ls_stop_now("no game running")
        return verdict

    def _ls_guard_loop(self):
        if Plugin._LS_GUARD["running"] or os.name != "nt":
            return
        Plugin._LS_GUARD["running"] = True

        def run():
            while Plugin._LS_GUARD["running"]:
                time.sleep(2.0)
                try:
                    self._ls_guard_tick()
                except Exception as error:
                    logging.getLogger(__name__).warning("Lossless Scaling guard: %s", type(error).__name__)
        threading.Thread(target=run, daemon=True, name="CoreLosslessNoGameGuard").start()

    def _lsfg_quick_answer(self, app_id, ui=None):
        try:
            found = bool(_runtime._find_lossless())
        except Exception:
            found = False
        stored = self._game_stored(app_id)
        profile = {"auto_enabled": stored.get("auto_enabled") is True, "settings": stored.get("settings") if isinstance(stored.get("settings"), dict) else {}}
        return _GS.ls_quick_view(app_id, found, profile, ui or Plugin._LS_UI["last"])

    def _running_app(self):
        try:
            return int(self._last_runtime.get("app_id", 0) or 0)
        except (TypeError, ValueError, AttributeError):
            return 0

    async def core_lsfg_quick(self, app_id=None):
        if not _GS.valid_app_id(app_id):
            return {}
        return await asyncio.to_thread(self._lsfg_quick_answer, app_id)

    def _lsfg_quick_set(self, app_id, what, value):
        if self._running_app() != app_id:
            return {**self._lsfg_quick_answer(app_id), "ok": False, "result": "not-running"}
        raw = self._game_stored(app_id)
        current = self._get_lossless_profile_sync(app_id, raw.get("title") or "", include_amd_status=False)
        settings = current.get("settings") or {}
        on = bool(raw.get("auto_enabled"))
        if what == "on":
            on = value
        else:
            step = _GS.ls_quick_multiplier(settings, value)
            if step is None:
                return {**self._lsfg_quick_answer(app_id), "ok": False, "result": "no-multiplier"}
            settings = _GS.ls_apply(settings, step[0], step[1])
        result = self._save_lossless_profile_sync(
            app_id, current.get("title") or raw.get("title") or "", on, settings, bool(raw.get("amd_auto_enabled")),
            raw.get("amd_settings") if isinstance(raw.get("amd_settings"), dict) else current.get("amd_settings"),
            bool(current.get("sdl3_native_controller_enabled")),
            amd_chosen=raw.get("amd_chosen") if isinstance(raw.get("amd_chosen"), list) else None)
        ui = self._ls_ui_guard("in-game change")
        self._ls_ui_watch("in-game change")
        lossless = (result.get("runtime") or {}).get("lossless") if isinstance(result, dict) else None
        ok = not isinstance(lossless, dict) or lossless.get("ok") is not False
        logging.getLogger(__name__).info("Lossless Scaling in game: %s %s for %s (%s).", what, value, app_id, "applied" if ok else "not applied")
        return {**self._lsfg_quick_answer(app_id, ui), "ok": ok}

    async def core_lsfg_quick_set(self, request=None):
        parsed = _GS.parse_ls_quick(request)
        if parsed is None:
            return {}
        try:
            return await asyncio.to_thread(self._lsfg_quick_set, *parsed)
        except Exception as error:
            logging.getLogger(__name__).warning("Lossless Scaling in game: the change was not saved: %s", type(error).__name__)
            return {}

    # OptiScaler (the agent's /core/game/optiscaler routes). A refusal (409: anti-cheat, confirm, close-the-game...) comes
    # back with its result and the view, so the page can say why in one sentence.
    @staticmethod
    def _agent_answer(method, path, body=None, *, timeout=8, maximum=65536):
        try:
            data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
            request = urllib.request.Request("http://127.0.0.1:47991" + path, data=data, method=method, headers={"Content-Type": "application/json"})
            client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            try:
                with client.open(request, timeout=timeout) as response:
                    answer = json.loads(response.read(maximum))
            except urllib.error.HTTPError as refused:
                if refused.code not in (400, 409):
                    return {}
                answer = json.loads(refused.read(maximum))
            return answer if isinstance(answer, dict) else {}
        except (OSError, ValueError, TypeError):
            return {}

    async def core_optiscaler(self, app_id=None):
        if not _GS.valid_app_id(app_id):
            return {}
        return await asyncio.to_thread(self._agent_answer, "GET", "/core/game/optiscaler?appId=" + str(app_id), timeout=25)

    async def core_optiscaler_action(self, app_id=None, action="", confirm=False):
        if not _GS.valid_app_id(app_id) or action not in ("install", "update", "restore", "check") or type(confirm) is not bool:
            return {}
        body = {"appId": str(app_id), "action": action}
        if confirm:
            body["confirm"] = "1"
        return await asyncio.to_thread(self._agent_answer, "POST", "/core/game/optiscaler", body, timeout=25)

    async def core_optiscaler_option(self, app_id=None, option="", value=""):
        if not _GS.valid_app_id(app_id) or type(option) is not str or type(value) is not str or len(option) > 16 or len(value) > 16:
            return {}
        return await asyncio.to_thread(self._agent_answer, "POST", "/core/game/optiscaler/option", {"appId": str(app_id), "id": option, "value": value}, timeout=10)

    # Sleep with a game running: the agent notes the game and puts Windows to sleep (the game stays open); on wake it brings
    # the game back to the front. {"ok": False} when no game runs (the caller then uses Steam's own sleep).
    async def core_sleep_with_game(self, app_id=None):
        if type(app_id) is not int or not 0 < app_id <= 0xFFFFFFFF:
            return {"ok": False, "result": "bad-request"}
        answer = await asyncio.to_thread(self._agent_local_json, "/core/sleep/game", {"appId": app_id}, timeout=4, maximum=4096)
        return answer if isinstance(answer, dict) and answer else {"ok": False, "result": "agent"}

    # Boot into Core (Settings > Core > Power): {on, route}; set asks for confirm=1 (the page asks first).
    async def core_boot(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/boot", timeout=4, maximum=4096)

    # 3.5.7 (docs/eternal/LIVING-ROOM.md "3.5.7 Timings"): the agent's cold-boot and mid-game wake records, for the UI Tour.
    async def core_living_timings(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/living/timings", timeout=4, maximum=32768)

    async def core_boot_set(self, on=None, confirm=0):
        if type(on) is not bool or isinstance(confirm, bool) or confirm != 1:
            return {"ok": False, "result": "confirm"}
        return await asyncio.to_thread(self._agent_local, "POST", "/core/boot?on=" + ("1" if on else "0") + "&confirm=1", timeout=8, maximum=4096)

    # Core Health (src/HealthSection.tsx, agent MarkIIIHost.Health.cs). The agent may wait up to
    # 4 s for the home server's share, so these calls get a longer time box and a larger answer. The report is
    # GET /health/report: GET /health is the agent's liveness answer ("ok"), and mapping both on one route made
    # ASP.NET answer every GET /health with an empty 500 (3.3.20 and earlier).
    async def core_health(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/health/report", timeout=8, maximum=1048576)

    # 3.4.2 (docs/eternal/PLUGIN-UPDATES.md; src/forkUpdates.ts, agent MarkIIIHost.PluginUpdates.cs): the user's own
    # plugins and their releases. `refresh` asks GitHub now (Check now); otherwise the agent answers what it knows and
    # checks the ones that are due in the background.
    async def core_plugin_updates(self, refresh=False):
        path = "/plugins/forks" + ("?refresh=1" if refresh is True else "")
        return await asyncio.to_thread(self._agent_local, "GET", path, timeout=45 if refresh is True else 6, maximum=65536)

    # 3.4.3 (docs/eternal/UPDATES.md; src/coreUpdates.ts, agent MarkIIIHost.CoreUpdate.cs): Core updates itself from the
    # TV. state: what is waiting and where an install stands; check: the release read again (force: Check again);
    # install: the agent downloads, checks and runs the setup unattended; rollback: the previous Core (confirm 0, then 1).
    async def core_update_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/update/state", timeout=4, maximum=65536)

    async def core_update_check(self, force=False):
        path = "/core/update/check" + ("?force=1" if force is True else "")
        return await asyncio.to_thread(self._agent_local, "POST", path, timeout=40, maximum=65536)

    async def core_update_install(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/core/update/install", timeout=40, maximum=4096)

    # Mark IV safety net: restore=True goes back together with the settings saved before the update (the agent verifies the
    # kept setup and the data backup, then runs Core's own setup with --restore-data; docs/eternal/SAFETY-NET.md).
    async def core_update_rollback(self, confirm=0, restore=False):
        if isinstance(confirm, bool) or not isinstance(confirm, int) or confirm not in (0, 1):
            return {}
        path = "/core/update/rollback?confirm=" + str(confirm) + ("&restore=1" if restore is True else "")
        return await asyncio.to_thread(self._agent_local, "POST", path, timeout=30, maximum=4096)

    # Mark IV safety net (docs/eternal/SAFETY-NET.md, src/coreCheck.ts, quick_settings/core_check.py): the Core check.
    async def core_safety_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/safety/state", timeout=6, maximum=65536)

    # Core 3.5.1 (docs/eternal/BACKUP.md, src/CoreBackupPage.tsx, agent MarkIIIHost.ConsoleBackup.cs): the whole-console
    # backup. state: where backups go, the job and the backups there; settings: destination (a folder or a network share)
    # and keep (1-30); run: one backup now; restore: the agent checks the backup, closes Steam and restores it with
    # nothing running (confirm must be 1). Only codes, counts, sizes and dates come back: never a setting's value.
    _BACKUP_NAME = re.compile(r"^\d{8}-\d{6}-console$")

    async def core_backup_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/backup/state", timeout=12, maximum=262144)

    async def core_backup_settings(self, destination=None, keep=None):
        query = {}
        if isinstance(destination, str) and 0 < len(destination.strip()) <= 240:
            query["destination"] = destination.strip()
        if isinstance(keep, int) and not isinstance(keep, bool) and 1 <= keep <= 30:
            query["keep"] = str(keep)
        if not query:
            return {"ok": False, "error": "empty"}
        return await asyncio.to_thread(self._agent_local, "POST", "/core/backup/settings?" + urllib.parse.urlencode(query), timeout=8, maximum=4096)

    async def core_backup_run(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/core/backup/run", timeout=8, maximum=4096)

    async def core_backup_restore(self, name="", confirm=0):
        if not isinstance(name, str) or not self._BACKUP_NAME.match(name) or isinstance(confirm, bool) or confirm != 1:
            return {"ok": False, "error": "confirm"}
        return await asyncio.to_thread(self._agent_local, "POST", "/core/backup/restore?" + urllib.parse.urlencode({"name": name, "confirm": "1"}), timeout=8, maximum=4096)

    # Core 3.5.1 (docs/eternal/UPDATES.md, "Smaller updates"; agent MarkIIIHost.ComponentUpdate.cs): Core's plugin from its
    # release asset, without the full installer. Off unless enabled (the agent refuses with "off"); no page draws it yet.
    async def core_component_state(self, force=False):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/component/state" + ("?force=1" if force is True else ""), timeout=20, maximum=8192)

    async def core_component_install(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/core/component/install", timeout=25, maximum=4096)

    # Core 3.5.5 (Mark V milestone 2, "Foundations"; docs/eternal/CORE-UI.md "3.5.5 foundations"; quick_settings/
    # core_foundations.py). The switch for smaller updates (Settings > Core > Updates), Undo after one, the update check's
    # facts and file, the test restore, and the Steam beta check's file. The plugin never changes Steam's beta setting.
    async def core_component_settings(self, enabled=None):
        if type(enabled) is not bool:
            return {"ok": False, "error": "enabled"}
        return await asyncio.to_thread(self._agent_local, "POST", "/core/component/settings?enabled=" + ("1" if enabled else "0"), timeout=8, maximum=4096)

    async def core_component_rollback(self, confirm=0):
        if isinstance(confirm, bool) or confirm != 1:
            return {"ok": False, "error": "confirm"}
        return await asyncio.to_thread(self._agent_local, "POST", "/core/component/rollback?confirm=1", timeout=60, maximum=4096)

    async def core_update_check_facts(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/update-check/facts", timeout=4, maximum=8192)

    async def core_backup_test_restore(self, name=""):
        if not isinstance(name, str) or (name and not self._BACKUP_NAME.match(name)):
            return {"ok": False, "error": "unknown-backup"}
        path = "/core/backup/test-restore" + ("?" + urllib.parse.urlencode({"name": name}) if name else "")
        return await asyncio.to_thread(self._agent_local, "POST", path, timeout=8, maximum=4096)

    async def core_backup_test_restore_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/backup/test-restore", timeout=6, maximum=8192)

    def _foundations(self):
        module = getattr(self, "_core_foundations", None)
        if module is None:
            spec = importlib.util.spec_from_file_location("core_foundations", os.path.join(os.path.dirname(__file__), "quick_settings", "core_foundations.py"))
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            self._core_foundations = module
        return module

    def _foundations_folder(self):
        diagnostics = self._ui_tour_diagnostics()
        return os.path.dirname(diagnostics) if diagnostics else ""

    def _foundations_call(self, name, *args):
        folder = self._foundations_folder()
        if not folder:
            return {"ok": False, "error": "no_folder"}
        return getattr(self._foundations(), name)(folder, *args)

    async def core_update_check_due(self, version="", plugin=""):
        try:
            return await asyncio.to_thread(self._foundations_call, "smoke_due", version, plugin)
        except Exception:
            logging.exception("Core update check: the due state could not be read")
            return {"due": False}

    async def core_update_check_save(self, report=None):
        try:
            answer = await asyncio.to_thread(self._foundations_call, "save_smoke", report)
            if answer.get("ok") and isinstance(report, dict):
                failed = [step.get("key") for step in report.get("steps", []) if isinstance(step, dict) and step.get("status") == "failed"]
                logging.info("Core update check: Core %s (plugin %s, %s) %s in %s ms%s", report.get("version"), report.get("plugin"), report.get("kind"),
                             "passed" if report.get("ok") else "failed", report.get("ms"), (": " + ", ".join(str(key) for key in failed)) if failed else "")
            return answer
        except Exception:
            logging.exception("Core update check: the result could not be written")
            return {"ok": False, "error": "failed"}

    async def core_steam_lab_state(self):
        try:
            answer = await asyncio.to_thread(self._foundations_call, "read_lab")
            return {"ok": True, "lab": answer if isinstance(answer, dict) and "error" not in answer else None}
        except Exception:
            logging.exception("Steam beta check: the state could not be read")
            return {"ok": False, "lab": None}

    async def core_steam_lab_save(self, record=None, maps=None):
        try:
            answer = await asyncio.to_thread(self._foundations_call, "save_lab", record)
            last = record.get("last") if isinstance(record, dict) else None
            if answer.get("ok") and isinstance(last, dict):
                logging.info("Steam beta check: Steam %s (%s) %s", last.get("steamVersion"), last.get("branch"), "same as the last good run" if last.get("ok") else "changed something Core relies on")
                diagnostics = self._ui_tour_diagnostics()
                if isinstance(maps, dict) and diagnostics:
                    await asyncio.to_thread(self._foundations().export_class_maps, diagnostics, last.get("steamVersion"), maps, last.get("at"))
            return answer
        except Exception:
            logging.exception("Steam beta check: the result could not be written")
            return {"ok": False, "error": "failed"}

    # Eternal Core 3.5.7 (Mark V milestone 1, the baseline): power-on to boot frame, update size and days clean after a
    # Steam update for the UI tour's Baseline page (quick_settings/core_baseline.py). Read only. `cue_at` is the boot
    # frame's time the plugin kept from the agent's boot cue this session (core3502M1.ts BootTimes.cueAt).
    def _core_baseline_sync(self, cue_at):
        spec = importlib.util.spec_from_file_location("core_baseline", os.path.join(os.path.dirname(__file__), "quick_settings", "core_baseline.py"))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        local = os.environ.get("LOCALAPPDATA") or ""
        if not local:
            for roaming in _user_appdata_candidates():
                local = os.path.join(os.path.dirname(roaming), "Local")
                break
        lab = self._foundations_call("read_lab")
        cue = cue_at if isinstance(cue_at, (int, float)) and not isinstance(cue_at, bool) else None
        return module.facts(cue, time.time() * 1000, module.install_folder(local), os.path.join(local, "Playhub", "rollback") if local else None,
                            lab if isinstance(lab, dict) and "error" not in lab else None)

    async def core_baseline_facts(self, cue_at=None):
        try:
            return {"ok": True, "facts": await asyncio.to_thread(self._core_baseline_sync, cue_at)}
        except Exception:
            logging.exception("Baseline: the measures could not be read")
            return {"ok": False, "facts": None}

    async def core_smoke_conditions(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/smoke/conditions", timeout=4, maximum=4096)

    async def core_smoke_shortcut(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/smoke/shortcut", timeout=4, maximum=4096)

    def _core_check_module(self):
        module = getattr(self, "_core_check", None)
        if module is None:
            spec = importlib.util.spec_from_file_location("playhub_core_check", os.path.join(os.path.dirname(__file__), "quick_settings", "core_check.py"))
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            self._core_check = module
        return module

    def _core_check_start_sync(self):
        check = self._core_check_module()
        diagnostics = self._ui_tour_diagnostics()
        if not diagnostics:
            return {"ok": False, "error": "no_appdata"}
        version = self._ui_tour_version()
        run = check.start_run(diagnostics, version)
        return {"ok": True, "run": run, "version": check.safe_version(version)}

    async def core_check_start(self):
        try:
            answer = await asyncio.to_thread(self._core_check_start_sync)
            logging.info("Core check started: %s", answer.get("run") or answer.get("error"))
            return answer
        except Exception:
            logging.exception("Core check could not start")
            return {"ok": False, "error": "failed"}

    # One step's screenshot, through the agent, into the run's folder (the agent checks both names).
    async def core_check_capture(self, run, index, key):
        try:
            check = self._core_check_module()
            if not check.valid_run(str(run or "")):
                return {"ok": False, "error": "bad_run"}
            stem = check.step_stem(int(index), str(key or ""))
            shot = await asyncio.to_thread(self._native_session_post, "/diagnostics/screenshot", {"name": stem + ".png", "folder": run}, None, timeout=10, maximum=4096)
            if isinstance(shot, dict) and shot.get("ok"):
                return {"ok": True, "png": stem + ".png"}
            return {"ok": False, "error": str((shot or {}).get("reason") or "no_agent")[:60]}
        except Exception:
            logging.exception("Core check screenshot failed")
            return {"ok": False, "error": "failed"}

    # The report into the run's folder, the last three runs kept, and (unless the check was interrupted) the outcome to
    # the agent, which writes it for this Core's version (core-smoke-result.json; the migrations' gate reads it).
    def _core_check_finish_sync(self, run, report, trigger):
        check = self._core_check_module()
        diagnostics = self._ui_tour_diagnostics()
        if not diagnostics or not check.valid_run(run):
            return {"ok": False, "error": "bad_run"}
        version = check.CHECK_FOLDER.match(run).group(1)
        clean = check.clean_report(report, version, trigger)
        check.write_report(diagnostics, run, clean)
        check.prune(diagnostics)
        recorded = None
        if not clean["interrupted"]:
            recorded = self._agent_local("POST", "/core/smoke/result?" + urllib.parse.urlencode(check.result_query(clean, run)), timeout=6, maximum=4096)
        return {"ok": True, "run": run, "folder": os.path.join(diagnostics, run), "passed": clean["ok"], "failed": clean["failed"],
                "interrupted": clean["interrupted"], "recorded": bool(isinstance(recorded, dict) and recorded.get("ok"))}

    async def core_check_finish(self, run, report=None, trigger="manual"):
        try:
            answer = await asyncio.to_thread(self._core_check_finish_sync, str(run or ""), report if isinstance(report, dict) else {}, str(trigger or ""))
            logging.info("Core check finished: %s passed=%s failed=%s interrupted=%s", answer.get("run") or answer.get("error"), answer.get("passed"), answer.get("failed"), answer.get("interrupted"))
            return answer
        except Exception:
            logging.exception("Core check could not finish")
            return {"ok": False, "error": "failed"}

    # Downloads and checks one fork's release ZIP (its .sha256, single top folder and plugin.json); answers the file's
    # path and SHA-256 for Decky's install route.
    async def core_plugin_update_prepare(self, fork_id):
        if not isinstance(fork_id, str) or not re.fullmatch(_FORK_ID, fork_id):
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/plugins/forks/prepare?id=" + fork_id, timeout=600, maximum=8192)

    async def core_health_dismiss(self, problem_id):
        if not isinstance(problem_id, str) or not re.fullmatch(r"[a-z-]{1,40}", problem_id):
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/health/dismiss?id=" + problem_id, timeout=8, maximum=65536)

    # Console guards (src/HealthSection.tsx, agent MarkIIIHost.Console.cs): the one-button fixes and the "save as
    # normal" actions. A display restore can take a few seconds while Windows re-applies the mode.
    async def core_health_action(self, action, loaded=None):
        if action not in _HEALTH_ACTIONS and not (isinstance(action, str) and (re.fullmatch(_EMULATOR_ACTION, action) or re.fullmatch(_PLUGIN_TIDY_ACTION, action) or re.fullmatch(_ARMORY_TIDY_ACTION, action) or re.fullmatch(_RETIRE_ACTION, action))):
            return {}
        path = "/health/action?id=" + action
        # 3.3.18: moving stale plugin folders: the plugins Decky has loaded (names) go with it; the agent skips their folders.
        # Mark IV: the same for the old Playhub Artworks beside Armory; 3.4.2: and for the fork renames and Playhub Metadata.
        if re.fullmatch(_PLUGIN_TIDY_ACTION, action) or re.fullmatch(_ARMORY_TIDY_ACTION, action) or re.fullmatch(_RETIRE_ACTION, action):
            path += _plugin_tidy_loaded_query(loaded)
        return await asyncio.to_thread(self._agent_local, "POST", path, timeout=60, maximum=131072)

    # Mark IV (docs/eternal/STEAM-ONLY.md; src/storeShortcutCleanup.ts, agent StoreShortcutCleanup.cs): the Steam shortcuts
    # Core made for store games. Begin (after the user confirmed in Quick Access) backs up the ownership file and answers
    # the shortcuts; Big Picture removes them; forget drops the ones that are gone from the file.
    async def core_store_shortcuts_begin(self, action):
        if not isinstance(action, str) or not re.fullmatch(_STORE_SHORTCUTS_ACTION, action):
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/health/store-shortcuts/begin?id=" + action, timeout=15, maximum=8 * 1024 * 1024)

    async def core_store_shortcuts_forget(self, action, gone):
        if (not isinstance(action, str) or not re.fullmatch(_STORE_SHORTCUTS_ACTION, action) or not isinstance(gone, list)
                or len(gone) > 50000 or any(isinstance(app_id, bool) or not isinstance(app_id, int) or not 0 < app_id <= 0xFFFFFFFF for app_id in gone)):
            return {}
        return await asyncio.to_thread(self._agent_local_json, "/health/store-shortcuts/forget?id=" + action, {"gone": gone}, timeout=30, maximum=262144)

    # 3.3.5 (src/EmulatorSection.tsx, src/gameExit.ts; agent MarkIIIHost.Emulators.cs): the hotkey table, the store-launcher
    # switches, Steam's app lifetime and Exit Game. Titles are trimmed to 64 printable characters.
    async def core_emulators_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/emulators/state", timeout=4, maximum=65536)

    async def core_launcher_auto_close(self, launcher, on):
        if not isinstance(launcher, str) or not re.fullmatch(r"[a-z]{2,12}", launcher) or not isinstance(on, bool):
            return {}
        query = urllib.parse.urlencode({"id": launcher, "on": "true" if on else "false"})
        return await asyncio.to_thread(self._agent_local, "POST", "/launchers/auto-close?" + query, timeout=4, maximum=65536)

    async def core_game_lifetime(self, app_id, running, title):
        if isinstance(app_id, bool) or not isinstance(app_id, int) or app_id < 0 or app_id > 0xFFFFFFFF or not isinstance(running, bool) or not isinstance(title, str):
            return {}
        title = "".join(character for character in title if character.isprintable())[:64]
        query = urllib.parse.urlencode({"appId": str(app_id), "running": "true" if running else "false", "title": title})
        return await asyncio.to_thread(self._agent_local, "POST", "/game/lifetime?" + query, timeout=3)

    async def core_game_exit_chosen(self):
        # 3.5.8: Lossless Scaling stops while the game still runs (in its own thread: Steam's Exit Game is never held up).
        threading.Thread(target=lambda: self._ls_stop_now("Exit Game"), daemon=True, name="CoreLosslessExitStop").start()
        return await asyncio.to_thread(self._agent_local, "POST", "/game/exit-chosen", timeout=3)

    # Core Voice (src/VoiceSection.tsx, agent MarkIIIHost.Voice.cs): microphone mute and the Xbox party
    # button. A mute change also refreshes the top-bar mark at once instead of at the next poll.
    async def core_voice_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/voice/state", timeout=4, maximum=_VOICE_STATE_MAXIMUM)

    async def core_voice_mic(self, action):
        if action not in _VOICE_MIC_ACTIONS:
            return {}
        state = await asyncio.to_thread(self._agent_local, "POST", "/voice/mic?action=" + action, timeout=4, maximum=_VOICE_STATE_MAXIMUM)
        await asyncio.to_thread(self._show_topbar_mic, self._mic_muted(state), True)
        return state

    # Calls mic picker: makes a capture device the Communications default (and the Console default
    # with "Use for everything"); an empty id goes back to Windows' own choice.
    async def core_voice_calls_mic(self, device_id, everything):
        if not isinstance(device_id, str) or (device_id and not _VOICE_DEVICE_ID.fullmatch(device_id)):
            return {}
        query = urllib.parse.urlencode({"id": device_id, "everything": "true" if everything is True else "false"})
        state = await asyncio.to_thread(self._agent_local, "POST", "/voice/calls-mic?" + query, timeout=6, maximum=_VOICE_STATE_MAXIMUM)
        await asyncio.to_thread(self._show_topbar_mic, self._mic_muted(state), True)
        return state

    async def core_voice_mute_scope(self, scope):
        if scope not in _VOICE_MUTE_SCOPES:
            return {}
        state = await asyncio.to_thread(self._agent_local, "POST", "/voice/mute-scope?scope=" + scope, timeout=4, maximum=_VOICE_STATE_MAXIMUM)
        await asyncio.to_thread(self._show_topbar_mic, self._mic_muted(state), True)
        return state

    async def core_voice_party(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/voice/party", timeout=6)

    # Jarvis (docs/eternal/JARVIS.md; src/JarvisSection.tsx, src/jarvisRuntime.ts; agent MarkIIIHost.Jarvis.cs): chat,
    # push-to-talk and the screen helper. Text goes to the agent in the request body and is never logged here; the agent
    # holds the token and keys. Time boxes cover Whisper plus Jarvis's answer (talk) and a screenshot plus Claude (screen).
    async def core_jarvis_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/jarvis/state", timeout=4, maximum=_JARVIS_STATE_MAXIMUM)

    # 3.5.5 (src/core3505ErrorsRuntime.ts, Ask Jarvis about an error): the last lines of agent.log and this plugin's Decky log,
    # redacted (_error_redact). Never a settings file, never a secret; nothing is logged.
    async def core_error_context(self):
        def read():
            try:
                import decky
                plugin_log = getattr(decky, "DECKY_PLUGIN_LOG", None)
                home = getattr(decky, "DECKY_USER_HOME", None)
            except Exception:
                plugin_log, home = None, None
            return _error_context(_user_appdata(), plugin_log, home or os.environ.get("USERPROFILE"))
        try:
            return await asyncio.to_thread(read)
        except Exception:
            return {"ok": False, "lines": []}

    async def core_jarvis_chat(self, text, speak=False):
        text = self._jarvis_text(text)
        if not text:
            return {"ok": False, "error": "empty"}
        return await asyncio.to_thread(self._agent_local_json, "/jarvis/chat", {"text": text, "speak": speak is True}, timeout=40, maximum=65536)

    # 3.4.3: Jarvis set up from the TV: the Home Assistant token or the Anthropic key, typed with Steam's on-screen keyboard.
    # Never logged, never answered back (the agent seals it, MarkIIIHost.Jarvis.cs /jarvis/secret).
    async def core_jarvis_secret(self, name, value):
        if name not in ("haToken", "anthropicKey") or not isinstance(value, str) or not value.strip() or len(value) > 4096:
            return {"ok": False, "error": "bad-request"}
        return await asyncio.to_thread(self._agent_local_json, "/jarvis/secret", {"name": name, "value": value.strip()}, timeout=8, maximum=1024)

    # 3.5.1: who answers (home-assistant / claude) and Home Assistant's address, set from the TV (the agent cleans both).
    async def core_jarvis_connection(self, backend="", ha_url=""):
        body = {}
        if backend:
            if backend not in ("home-assistant", "claude"):
                return {"ok": False, "error": "bad-request"}
            body["backend"] = backend
        if ha_url:
            if not isinstance(ha_url, str) or len(ha_url) > 512:
                return {"ok": False, "error": "bad-address"}
            body["haUrl"] = ha_url.strip()
        if not body:
            return {"ok": False, "error": "bad-request"}
        return await asyncio.to_thread(self._agent_local_json, "/jarvis/connection", body, timeout=6, maximum=2048)

    async def core_jarvis_clear(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/jarvis/clear", timeout=4)

    # 3.3.5: auto is tap to talk (the agent ends the recording on a pause); core_jarvis_listen_state says when it has.
    async def core_jarvis_listen_start(self, mode, auto=False):
        if mode not in _JARVIS_LISTEN_MODES or not isinstance(auto, bool):
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/jarvis/listen/start?mode=" + mode + ("&auto=true" if auto else ""), timeout=6)

    async def core_jarvis_listen_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/jarvis/listen/state", timeout=2)

    async def core_jarvis_listen_stop(self, steam_typing=False):
        path = "/jarvis/listen/stop?steamTyping=" + ("true" if steam_typing is True else "false")
        return await asyncio.to_thread(self._agent_local, "POST", path, timeout=60, maximum=65536)

    async def core_jarvis_listen_cancel(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/jarvis/listen/cancel", timeout=4)

    async def core_jarvis_screen(self, question=""):
        question = self._jarvis_text(question)[:500]
        return await asyncio.to_thread(self._agent_local_json, "/jarvis/screen", {"question": question}, timeout=60, maximum=65536)

    async def core_jarvis_screen_more(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/jarvis/screen/more", timeout=4, maximum=65536)

    async def core_jarvis_speak(self, text):
        text = self._jarvis_text(text)
        if not text:
            return {"ok": False, "error": "empty"}
        return await asyncio.to_thread(self._agent_local_json, "/jarvis/speak", {"text": text}, timeout=4)

    async def core_jarvis_speak_stop(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/jarvis/speak/stop", timeout=4)

    # Core 3.5.4, the Home pane (docs/eternal/CORE-UI.md "3.5.4 Home pane"; agent MarkIIIHost.HomePane.cs; src/CoreHome3504.tsx).
    # Home Assistant through the agent only: it holds Jarvis's token and decides every press (security entities are refused
    # there). The pane asks every 30 s while it is on screen; the agent's own calls to Home Assistant take up to 8 s each.
    async def core_home_state(self, picker=False, domains=""):
        query = []
        if picker is True:
            query.append("view=picker")
        if domains:
            if not isinstance(domains, str) or not _HOME_DOMAINS.fullmatch(domains):
                return {}
            query.append("domains=" + domains)
        path = "/home/state" + ("?" + "&".join(query) if query else "")
        return await asyncio.to_thread(self._agent_local, "GET", path, timeout=20, maximum=_HOME_STATE_MAXIMUM)

    async def core_home_service(self, entity_id, action, value=None):
        if not isinstance(entity_id, str) or not _HOME_ENTITY.fullmatch(entity_id) or action not in _HOME_ACTIONS:
            return {"ok": False, "error": "bad-request"}
        body = {"entityId": entity_id, "action": action}
        if value is not None:
            if type(value) is not int or not 0 <= value <= 12000:
                return {"ok": False, "error": "bad-request"}
            body["value"] = value
        return await asyncio.to_thread(self._agent_local_json, "/home/service", body, timeout=20, maximum=65536)

    async def core_home_favorites(self, favorites):
        if not isinstance(favorites, list) or len(favorites) > 48 or any(not isinstance(item, str) or not _HOME_ENTITY.fullmatch(item) for item in favorites):
            return {"ok": False, "error": "bad-request"}
        return await asyncio.to_thread(self._agent_local_json, "/home/favorites", {"favorites": favorites}, timeout=6, maximum=16384)

    async def core_jarvis_type(self, text):
        text = self._jarvis_text(text)
        if not text:
            return {"ok": False, "error": "empty"}
        return await asyncio.to_thread(self._agent_local_json, "/jarvis/type", {"text": text}, timeout=8)

    @staticmethod
    def _jarvis_text(value):
        if not isinstance(value, str):
            return ""
        cleaned = "".join(character if character.isprintable() or character == "\n" else " " for character in value)
        return cleaned.strip()[:_JARVIS_TEXT_MAXIMUM]

    # 3.5.2 (Warp; src/core3502Warp.ts, agent MarkIIIHost.LaunchIcons.cs): the game's high-resolution icon for Warp's ring
    # (SteamGridDB, then the game's own executable), as a PNG data URL; "pending" while the agent still fetches it. The
    # name (a ROM's shortcut name) is only SteamGridDB's search term.
    async def core_launch_icon(self, appid, name=""):
        if not isinstance(appid, int) or isinstance(appid, bool) or appid <= 0 or appid > 0xFFFFFFFF:
            return {"ok": False, "error": "bad-request"}
        name = "".join(character for character in name if character.isprintable()).strip()[:200] if isinstance(name, str) else ""
        path = "/launch/icon?appid=" + str(appid) + ("&name=" + urllib.parse.quote(name, safe="") if name else "")
        return await asyncio.to_thread(self._agent_local, "GET", path, timeout=12, maximum=_LAUNCH_ICON_MAXIMUM)

    # The recently played and favourite games, for the agent's background icon fill (one every few seconds, agent side).
    async def core_launch_icons_warm(self, items):
        clean = []
        for item in items[:64] if isinstance(items, list) else []:
            appid = item.get("appid") if isinstance(item, dict) else None
            if isinstance(appid, int) and not isinstance(appid, bool) and 0 < appid <= 0xFFFFFFFF:
                name = item.get("name")
                clean.append({"appid": appid, "name": name[:120] if isinstance(name, str) else ""})
        if not clean:
            return {"ok": False, "error": "empty"}
        return await asyncio.to_thread(self._agent_local_json, "/launch/icons/warm", {"items": clean}, timeout=4, maximum=1024)

    # Whether a SteamGridDB key is saved (never the key) and how many icons are cached.
    async def core_launch_icons_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/launch/icons/state", timeout=4, maximum=1024)

    # The SteamGridDB key typed in Big Picture (Settings > Core > Look > Launch screen). Never logged, never answered back;
    # the agent checks it with SteamGridDB and saves it where the desktop app keeps it.
    async def core_steamgriddb_key(self, value):
        if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]{8,256}", value.strip()):
            return {"ok": False, "error": "bad-key"}
        return await asyncio.to_thread(self._agent_local_json, "/launch/icons/key", {"value": value.strip()}, timeout=20, maximum=1024)

    # Stream mode (src/StreamSection.tsx, src/streamMode.ts; agent MarkIIIHost.Stream.cs): while this PC
    # streams to another device, Core leaves the TV alone. The frontend reports Steam Remote Play, which
    # only Steam itself can see; the agent forgets a report after 90 s.
    async def core_stream_state(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/stream/state", timeout=4, maximum=_STREAM_STATE_MAXIMUM)

    async def core_stream_keep_tv_out(self, on):
        if not isinstance(on, bool):
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/stream/keep-tv-out?on=" + ("true" if on else "false"), timeout=4, maximum=_STREAM_STATE_MAXIMUM)

    async def core_stream_report(self, active, device):
        if not isinstance(active, bool) or not isinstance(device, str):
            return {}
        device = "".join(character for character in device if character.isprintable())[:64]
        query = urllib.parse.urlencode({"active": "true" if active else "false", "device": device})
        return await asyncio.to_thread(self._agent_local, "POST", "/stream/steam?" + query, timeout=3)

    # Batch 1: Auto-Completed (src/autoCompleted.ts, agent MarkIIIHost.Batch.cs). The settings come from Core's
    # config.json through the agent; the report is one agent log line (app id and outcome only).
    async def core_completed_settings(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/completed", timeout=3)

    async def core_completed_report(self, app_id, outcome):
        if isinstance(app_id, bool) or not isinstance(app_id, int) or app_id <= 0 or app_id > 0xFFFFFFFF:
            return {}
        if outcome not in ("added", "created", "missing-collection", "failed"):
            return {}
        query = urllib.parse.urlencode({"appId": str(app_id), "outcome": outcome})
        return await asyncio.to_thread(self._agent_local, "POST", "/core/completed/report?" + query, timeout=3)

    # Batch 2 (docs/eternal/BATCH-2.md): the automations summary for Quick Access (src/AutomationsSection.tsx; agent
    # MarkIIIHost.Batch2.cs). Rules, the last runs, the Home Assistant bridge's state and sleep after streaming.
    async def core_automations(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/automations", timeout=4, maximum=32768)

    # 3.4.5 (docs/eternal/CORE-HEALTH.md, "Set it from the TV"; agent MarkIIIHost.TvSettings.cs): the home server, the
    # automations and the Home Assistant bridge, set from the Core Dashboard. The agent checks every value; here only the
    # shape. Values travel in the body (a password never sits in a URL).
    async def core_tv_settings(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/tv-settings", timeout=4, maximum=65536)

    async def core_tv_setting(self, name, value):
        if not isinstance(name, str) or not re.fullmatch(_TV_SETTING, name):
            return {}
        if isinstance(value, bool):
            value = "true" if value else "false"
        elif isinstance(value, int):
            value = str(value)
        if not isinstance(value, str) or len(value) > 256:
            return {}
        return await asyncio.to_thread(self._agent_local_json, "/core/tv-settings", {"name": name, "value": value}, timeout=6, maximum=65536)

    # 3.4.11 (agent MarkIIIHost.TvPairing.cs, TvPairFromTv.cs): pair the LG TV from the TV, the desktop app's own pairing.
    # Find first (the saved address, or the TV the network answers with, saved), then pair: the TV shows its accept
    # prompt and the agent waits up to a minute for the remote's answer.
    async def core_tv_find(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/tv/find", timeout=12)

    async def core_tv_pair(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/tv/pair-here", timeout=80)

    # 3.4.15 (QUEUE-3.4.15 items 27, 28; agent MarkIIIHost.QuickDisplay.cs): Quick Access > Core's display mode and VRR, and
    # the paired LG TV's own volume, picture mode and OLED light. The agent checks every value and holds the TV's pairing
    # (encrypted on disk); here only the shape.
    async def core_quick_display(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/quick/display", timeout=6, maximum=16384)

    async def core_quick_display_set(self, mode=None, vrr=None):
        body = {}
        if isinstance(mode, str) and mode in ("4k120", "4k60", "1440p120", "1080p120"):
            body["mode"] = mode
        if isinstance(vrr, bool):
            body["vrr"] = vrr
        if not body:
            return {}
        return await asyncio.to_thread(self._agent_local_json, "/core/quick/display", body, timeout=12, maximum=16384)

    async def core_tv_audio(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/tv/audio", timeout=6, maximum=4096)

    async def core_tv_volume(self, level):
        if isinstance(level, bool) or not isinstance(level, (int, float)) or not 0 <= level <= 100:
            return {}
        return await asyncio.to_thread(self._agent_local_json, "/core/tv/audio", {"volume": int(round(level))}, timeout=6, maximum=4096)

    async def core_tv_picture(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/core/tv/picture", timeout=6, maximum=4096)

    async def core_tv_picture_set(self, name, value):
        if name == "mode" and isinstance(value, str) and re.fullmatch(r"[A-Za-z]{2,20}", value):
            body = {"mode": value}
        elif name == "oledLight" and not isinstance(value, bool) and isinstance(value, (int, float)) and 0 <= value <= 100:
            body = {"oledLight": int(round(value))}
        else:
            return {}
        # 3.4.26 (AN10): a write reads its value back and may try three routes on its first run (several seconds).
        return await asyncio.to_thread(self._agent_local_json, "/core/tv/picture", body, timeout=15, maximum=4096)

    # 3.4.26 (AN10): Quick Access > Core > Health's "Test TV brightness": every write route, +5 and back, read back each step.
    async def core_tv_brightness_test(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/core/tv/brightness-test", timeout=60, maximum=8192)

    # 3.4.5 (docs/eternal/WINDOWS-UPDATES.md; agent MarkIIIHost.WindowsUpdates.cs): Windows updates and drivers from the TV.
    async def core_windows_updates(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/windows/updates/state", timeout=6, maximum=262144)

    async def core_windows_updates_check(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/windows/updates/check", timeout=6, maximum=262144)

    async def core_windows_updates_install(self, selection):
        if selection == "all":
            body = {"all": True}
        elif isinstance(selection, str) and re.fullmatch(_UPDATE_ID, selection):
            body = {"id": selection}
        else:
            return {}
        return await asyncio.to_thread(self._agent_local_json, "/windows/updates/install", body, timeout=10, maximum=262144)

    async def core_windows_updates_restart(self, when):
        if when not in ("now", "tonight", "cancel"):
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/windows/updates/restart?when=" + when, timeout=6, maximum=262144)

    async def core_windows_updates_rollback(self, confirm=0):
        if isinstance(confirm, bool) or confirm not in (0, 1):
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/windows/updates/rollback?confirm=" + str(confirm), timeout=10, maximum=262144)

    # 3.4.10 (docs/eternal/CONTROLLER-WAKE.md; agent MarkIIIHost.ControllerWake.cs): wake the PC with a controller.
    async def core_controller_wake(self):
        return await asyncio.to_thread(self._agent_local, "GET", "/controller/wake", timeout=6, maximum=65536)

    async def core_controller_wake_set(self, on):
        if not isinstance(on, bool):
            return {}
        return await asyncio.to_thread(self._agent_local, "POST", "/controller/wake?on=" + ("1" if on else "0"), timeout=6, maximum=65536)

    async def core_controller_wake_arm(self):
        return await asyncio.to_thread(self._agent_local, "POST", "/controller/wake/arm", timeout=60, maximum=65536)

    # Batch 2: swipe typing on Steam's keyboard, adapted from VaporType (MIT, github.com/dmitrii-galantsev/VaporType;
    # src/swipeTyping.ts). The on/off switch is Core's setting (config.json through the agent); learned words, the
    # optional typing log and the "forget everything" bookkeeping are VaporType's, without its self-update (Core
    # ships the keyboard files with its own updates) and so without its top-level fcntl import, which has no Windows.
    async def core_typing_load(self):
        return await asyncio.to_thread(self._typing_load)

    async def core_typing_set_enabled(self, enabled):
        if not isinstance(enabled, bool):
            return {}
        answer = await asyncio.to_thread(self._agent_local, "POST", "/core/typing?enabled=" + ("true" if enabled else "false"), timeout=4)
        if isinstance(answer.get("enabled"), bool):
            await asyncio.to_thread(self._typing_set_pref, "enabled", answer["enabled"])
        return answer

    async def core_typing_save_words(self, payload, epoch):
        return await asyncio.to_thread(self._typing_save_words, payload, epoch)

    async def core_typing_append_log(self, batch, epoch):
        return await asyncio.to_thread(self._typing_append_log, batch, epoch)

    async def core_typing_requests(self, payload, session=""):
        return await asyncio.to_thread(self._typing_requests, payload, session)

    async def core_typing_forget(self):
        return await asyncio.to_thread(self._typing_forget_all)

    _TYPING_WORDS = "user-words.json"
    _TYPING_PREFS = "plugin-settings.json"
    _TYPING_LOG = "typing-log.jsonl"
    _TYPING_LOG_MAX = 5 * 1024 * 1024
    _TYPING_MAX_PAYLOAD = 4 * 1024 * 1024

    def _typing_dirs(self):
        import decky
        settings = os.path.join(str(getattr(decky, "DECKY_PLUGIN_SETTINGS_DIR", "") or os.path.dirname(__file__)), "swipe-typing")
        runtime = os.path.join(str(getattr(decky, "DECKY_PLUGIN_RUNTIME_DIR", "") or os.path.dirname(__file__)), "swipe-typing")
        return settings, runtime

    def _typing_lock(self):
        lock = getattr(self, "_typing_lock_object", None)
        if lock is None:
            lock = self._typing_lock_object = threading.Lock()
        return lock

    @staticmethod
    def _typing_read_json(path):
        try:
            with open(path, encoding="utf-8") as handle:
                data = json.load(handle)
            return data if isinstance(data, dict) else None
        except (OSError, ValueError):
            return None

    @staticmethod
    def _typing_write(path, text):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        temporary = path + ".tmp"
        with open(temporary, "w", encoding="utf-8") as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)

    @staticmethod
    def _typing_remove(path):
        try:
            os.remove(path)
        except FileNotFoundError:
            pass
        except OSError:
            return False
        return True

    def _typing_prefs(self):
        prefs = getattr(self, "_typing_prefs_cache", None)
        if prefs is None:
            settings, _ = self._typing_dirs()
            prefs = self._typing_read_json(os.path.join(settings, self._TYPING_PREFS)) or {}
            prefs.setdefault("enabled", True)
            prefs.setdefault("epoch", 0)
            self._typing_prefs_cache = prefs
        return prefs

    def _typing_save_prefs(self):
        settings, _ = self._typing_dirs()
        self._typing_write(os.path.join(settings, self._TYPING_PREFS), json.dumps(self._typing_prefs()))

    def _typing_set_pref(self, name, value):
        with self._typing_lock():
            self._typing_prefs()[name] = value
            self._typing_save_prefs()

    def _typing_targets(self):
        settings, runtime = self._typing_dirs()
        words = os.path.join(settings, self._TYPING_WORDS)
        log = os.path.join(runtime, self._TYPING_LOG)
        return [words, words + ".bak", words + ".tmp", log, log + ".1"]

    # VaporType's forget bookkeeping: a forget raises the epoch, so a save still in flight from before it is refused,
    # and the files that could not be deleted yet are retried on every later call.
    def _typing_forget(self, key):
        prefs = self._typing_prefs()
        prefs["epoch"] += 1
        prefs["forget"] = {"key": key, "epoch": prefs["epoch"], "pending": self._typing_targets()}
        self._typing_save_prefs()
        return self._typing_settle()

    def _typing_settle(self):
        forget = self._typing_prefs().get("forget")
        if not forget:
            return True
        left = [path for path in forget["pending"] if not self._typing_remove(path) or os.path.lexists(path)]
        if left != forget["pending"]:
            forget["pending"] = left
            self._typing_save_prefs()
        return not left

    def _typing_pending(self, path):
        forget = self._typing_prefs().get("forget")
        return bool(forget) and path in forget["pending"]

    def _typing_resolved(self, path):
        forget = self._typing_prefs().get("forget")
        if forget and path in forget["pending"]:
            forget["pending"] = [item for item in forget["pending"] if item != path]
            self._typing_save_prefs()

    def _typing_load(self):
        agent = self._agent_local("GET", "/core/typing", timeout=3)
        with self._typing_lock():
            self._typing_settle()
            prefs = self._typing_prefs()
            if isinstance(agent.get("enabled"), bool) and agent["enabled"] != prefs.get("enabled"):
                prefs["enabled"] = agent["enabled"]
                self._typing_save_prefs()
            settings, _ = self._typing_dirs()
            words = None
            for path in (os.path.join(settings, self._TYPING_WORDS), os.path.join(settings, self._TYPING_WORDS + ".bak")):
                if self._typing_pending(path):
                    continue
                words = self._typing_read_json(path)
                if words is not None:
                    break
            return {"userWords": words, "enabled": prefs["enabled"], "epoch": prefs["epoch"],
                    "install": {"date": None, "via": "core", "decky": "", "plugin": "core"}}

    def _typing_save_words(self, payload, epoch):
        if isinstance(epoch, bool) or not isinstance(epoch, int):
            return {}
        with self._typing_lock():
            current = self._typing_prefs()["epoch"]
            if epoch != current:
                return {"saved": False, "epoch": current}
            if isinstance(payload, str):
                if len(payload) > self._TYPING_MAX_PAYLOAD:
                    return {"saved": False, "epoch": current}
                payload = json.loads(payload)
            if not isinstance(payload, dict):
                return {"saved": False, "epoch": current}
            data = dict(payload)
            rev = data.pop("rev", None)
            generation = data.pop("forgetGen", None)
            text = json.dumps(data)
            if len(text) > self._TYPING_MAX_PAYLOAD:
                return {"saved": False, "epoch": current}
            settings, _ = self._typing_dirs()
            path = os.path.join(settings, self._TYPING_WORDS)
            saved_generation = getattr(self, "_typing_saved_generation", None)
            forgot = isinstance(generation, int) and isinstance(saved_generation, int) and generation > saved_generation
            if forgot or self._typing_pending(path):
                self._typing_remove(path + ".bak")
            elif os.path.isfile(path):
                shutil.copyfile(path, path + ".bak")
            self._typing_write(path, text)
            self._typing_resolved(path)
            self._typing_resolved(path + ".tmp")
            self._typing_saved_generation = generation
            return {"saved": True, "rev": rev, "gen": generation, "epoch": current}

    def _typing_append_log(self, batch, epoch):
        lines = batch.get("lines") if isinstance(batch, dict) else batch
        if not isinstance(lines, list) or isinstance(epoch, bool) or not isinstance(epoch, int):
            return {}
        with self._typing_lock():
            current = self._typing_prefs()["epoch"]
            if epoch != current or not lines:
                return {"saved": False, "epoch": current}
            _, runtime = self._typing_dirs()
            path = os.path.join(runtime, self._TYPING_LOG)
            if (self._typing_pending(path) or self._typing_pending(path + ".1")) and not self._typing_settle():
                return {"saved": False, "epoch": current}
            os.makedirs(runtime, exist_ok=True)
            try:
                if os.path.getsize(path) >= self._TYPING_LOG_MAX:
                    os.replace(path, path + ".1")
            except OSError:
                pass
            with open(path, "a", encoding="utf-8") as handle:
                handle.write("".join(str(line)[:4096] + "\n" for line in lines[:1000]))
            return {"saved": True, "epoch": current}

    def _typing_requests(self, payload, session=""):
        if not isinstance(payload, str) or len(payload) > 65536 or not isinstance(session, str):
            return {}
        with self._typing_lock():
            request = json.loads(payload)
            if not isinstance(request, dict):
                return {}
            rev = request.get("rev")
            ok = True
            if request.get("forget") or request.get("removeBackup"):
                key = "%s:%s" % (session[:80], rev) if session and rev is not None else None
                forget = self._typing_prefs().get("forget")
                ok = self._typing_settle() if key is not None and forget and forget.get("key") == key else self._typing_forget(key)
            if request.get("clearLog"):
                _, runtime = self._typing_dirs()
                paths = [os.path.join(runtime, self._TYPING_LOG), os.path.join(runtime, self._TYPING_LOG + ".1")]
                for path in paths:
                    self._typing_remove(path)
                ok = not any(os.path.lexists(path) for path in paths) and ok
            return {"epoch": self._typing_prefs()["epoch"], "rev": rev, "ok": ok}

    def _typing_forget_all(self):
        with self._typing_lock():
            ok = self._typing_forget(None)
            return {"epoch": self._typing_prefs()["epoch"], "ok": ok}

    # A loopback POST with a JSON body (Jarvis's messages). The body is never logged.
    @staticmethod
    def _agent_local_json(path, body, *, timeout=2.5, maximum=4096):
        try:
            data = json.dumps(body, ensure_ascii=False).encode("utf-8")
            request = urllib.request.Request("http://127.0.0.1:47991" + path, data=data, method="POST", headers={"Content-Type": "application/json"})
            client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with client.open(request, timeout=timeout) as response:
                answer = json.loads(response.read(maximum))
            return answer if isinstance(answer, dict) else {}
        except (OSError, ValueError, TypeError):
            return {}

    @staticmethod
    def _agent_local(method, path, *, timeout=2.5, maximum=4096):
        try:
            request = urllib.request.Request("http://127.0.0.1:47991" + path, data=b"" if method == "POST" else None, method=method)
            client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with client.open(request, timeout=timeout) as response:
                data = json.loads(response.read(maximum))
            return data if isinstance(data, dict) else {}
        except (OSError, ValueError):
            return {}

    async def get_playhub_update_notice(self):
        return await asyncio.to_thread(self._native_session_post, "/playhub/update", {}, timeout=35, maximum=2048)

    @staticmethod
    def _native_session_post(path, query, body=None, *, timeout=2.5, maximum=2048):
        try:
            token_path = os.path.join(os.environ["APPDATA"], "GamingMode", "xbox-shell-token")
            with open(token_path, "r", encoding="utf-8") as token_file:
                token = token_file.read(513).strip()
            if not token or len(token) > 512:
                return {}
            uri = "http://127.0.0.1:47991" + path
            if query:
                uri += "?" + urllib.parse.urlencode(query)
            headers = {"X-Playhub-Shell-Token": token}
            data = b""
            if body is not None:
                headers["Content-Type"] = "application/json"
                data = json.dumps(body).encode("utf-8")
            request = urllib.request.Request(uri, data=data, method="POST", headers=headers)
            client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with client.open(request, timeout=timeout) as response:
                data = json.loads(response.read(maximum))
            return data if isinstance(data, dict) else {}
        except (OSError, ValueError, KeyError):
            return {}

    # 3.3.11: the trackpads as a mouse in Steam's menus (src/coreMenuInput.ts). The frontend batches the pads' movement
    # (at most one call in flight, about 60 a second) and this relays each batch to the agent over one kept-alive
    # loopback connection (POST /input/pointer, token-checked; MenuPointerInput.cs moves the pointer with SendInput).
    _POINTER_BUTTONS = ("left-down", "left-up", "right-down", "right-up")

    def _pointer_post(self, dx, dy, buttons):
        import http.client
        try:
            dx, dy = int(dx), int(dy)
        except (TypeError, ValueError):
            return {"ok": False, "reason": "bad_request"}
        if abs(dx) > 4000 or abs(dy) > 4000 or not isinstance(buttons, list) or len(buttons) > 8 \
                or any(b not in self._POINTER_BUTTONS for b in buttons):
            return {"ok": False, "reason": "bad_request"}
        token = getattr(self, "_pointer_token", None)
        if not token:
            try:
                with open(os.path.join(os.environ["APPDATA"], "GamingMode", "xbox-shell-token"), "r", encoding="utf-8") as handle:
                    token = handle.read(513).strip()
            except (OSError, KeyError):
                return {"ok": False, "reason": "no_agent"}
            if not token or len(token) > 512:
                return {"ok": False, "reason": "no_agent"}
            self._pointer_token = token
        query = urllib.parse.urlencode({"dx": dx, "dy": dy, "b": ",".join(buttons)})
        for attempt in range(2):
            connection = getattr(self, "_pointer_connection", None)
            if connection is None:
                connection = http.client.HTTPConnection("127.0.0.1", 47991, timeout=1.0)
                self._pointer_connection = connection
            try:
                connection.request("POST", "/input/pointer?" + query, body=b"", headers={"X-Playhub-Shell-Token": token})
                response = connection.getresponse()
                body = response.read(512)
                if response.status == 401:
                    self._pointer_token = None
                    return {"ok": False, "reason": "unauthorized"}
                data = json.loads(body or b"{}")
                return data if isinstance(data, dict) else {"ok": False}
            except (OSError, ValueError, http.client.HTTPException):
                try:
                    connection.close()
                except OSError:
                    pass
                self._pointer_connection = None
        return {"ok": False, "reason": "no_agent"}

    async def core_pointer_input(self, dx, dy, buttons):
        lock = getattr(self, "_pointer_lock", None)
        if lock is None:
            lock = self._pointer_lock = threading.Lock()
        def send():
            with lock:
                return self._pointer_post(dx, dy, buttons)
        return await asyncio.to_thread(send)

    def _game_execution_state(self, result):
        return {**result, "available": os.name == "nt" and sys.getwindowsversion().build >= 22000,
                "batteryAvailable": self._get_power_status_sync().get("battery") is True}

    async def get_game_execution_profile(self, app_id):
        return await asyncio.to_thread(lambda: self._game_execution_state(self._execution_profiles.get(app_id)))

    async def set_game_execution_profile(self, app_id, ac, battery):
        return await asyncio.to_thread(lambda: self._game_execution_state(self._execution_profiles.save(app_id, ac, battery)))

    async def get_spatial_audio(self):
        return await asyncio.to_thread(self._native_session_post, "/session/audio/spatial", None, {"action": "read"}) or {"ok": False}

    async def set_spatial_audio(self, request):
        if (not isinstance(request, dict) or set(request) != {"endpointId", "expectedFormat", "format"}
                or any(type(request.get(key)) is not str or not 0 < len(request[key]) <= 1024 for key in request)):
            return {"ok": False}
        return await asyncio.to_thread(self._native_session_post, "/session/audio/spatial", None, {"action": "set", **request}) or {"ok": False}

    async def game_audio_volume(self, app_id, level=None, token=None):
        if not _execution_module.valid_app(app_id):
            return {"status": "Unavailable"}
        query = {"appId": app_id}
        if level is not None:
            if (type(level) is not int or not 0 <= level <= 100 or
                    type(token) is not str or len(token) != 64 or any(char not in "0123456789abcdef" for char in token)):
                return {"status": "Unavailable"}
            query.update(level=level, token=token)
        elif token is not None:
            return {"status": "Unavailable"}
        result = await asyncio.to_thread(self._native_session_post, "/session/steam/game-audio", query)
        return result or {"status": "Unavailable"}

    async def set_steam_download_power(self, request):
        if not isinstance(request, dict):
            return {"ok": False}
        action, app_id, lease = request.get("action"), request.get("appId"), request.get("lease")
        if action not in ("start", "renew", "stop") or not _execution_module.valid_app(app_id):
            return {"ok": False}
        query = {"action": action, "appId": app_id}
        if action != "start":
            if not isinstance(lease, str) or len(lease) != 32 or any(char not in "0123456789abcdef" for char in lease):
                return {"ok": False}
            query["lease"] = lease
        result = await asyncio.to_thread(self._native_session_post, "/session/steam/download-power", query)
        return result or {"ok": False}

    async def game_runtime_changed(self, request):
        # Retire only this withdrawn feature's owned lease. Runtime notifications
        # for the remaining controls continue; saved profiles/APIs stay intact.
        result, _ = await asyncio.gather(super().game_runtime_changed(request),
            asyncio.to_thread(self._execution_profiles.close))
        return result

    async def get_shader_preflight(self, app_id=0):
        return await asyncio.to_thread(self._shader_preflight.get, app_id)

    async def get_shader_cache(self, app_id=0):
        return await asyncio.to_thread(self._shader_cache.get, app_id)

    async def set_nvidia_shader_cache(self, request):
        return await asyncio.to_thread(self._shader_cache.set_nvidia, request)

    async def get_nvidia_settings(self):
        return await asyncio.to_thread(_nvidia_settings_module.invoke, _runtime._run_cmd, _runtime._powershell_path)

    async def set_nvidia_setting(self, request):
        if not isinstance(request, dict) or set(request) != {"token", "feature", "value"}:
            return {"available": False, "ok": False, "global": True, "status": "invalid", "settings": []}
        if request.get("feature") not in _nvidia_settings_module.FEATURES:
            return {"available": False, "ok": False, "global": True, "status": "invalid", "settings": []}
        return await asyncio.to_thread(_nvidia_settings_module.invoke, _runtime._run_cmd, _runtime._powershell_path,
                                       request["token"], request["feature"], request["value"])

    def _arm_big_picture_return(self, app_id):
        if type(app_id) is not int or not 0 < app_id <= 0xffffffff:
            return {"ok": False}
        try:
            token_path = os.path.join(os.environ["APPDATA"], "GamingMode", "xbox-shell-token")
            with open(token_path, "r", encoding="utf-8") as token_file:
                token = token_file.read(513).strip()
            if not token or len(token) > 512:
                return {"ok": False}
            request = urllib.request.Request(f"http://127.0.0.1:47991/session/steam/arm-return?appId={app_id}",
                data=b"", headers={"X-Playhub-Shell-Token": token}, method="POST")
            local_client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with local_client.open(request, timeout=0.8) as response:
                result = json.loads(response.read(1024))
            return {"ok": isinstance(result, dict) and result.get("ok") is True}
        except (OSError, ValueError, KeyError):
            return {"ok": False}

    async def arm_big_picture_return(self, app_id):
        return await asyncio.to_thread(self._arm_big_picture_return, app_id)

    async def resume_xbox_game(self, app_id):
        if not _execution_module.valid_app(app_id) or app_id < 0x80000000:
            return {"ok": False}
        result = await asyncio.to_thread(self._native_session_post, "/session/uwp/resume", {"appId": app_id})
        return {"ok": result.get("ok") is True}

    async def verify_xbox_steam_overlay(self, app_id, overlay_pid, keyboard, menu=False):
        if (not _execution_module.valid_app(app_id) or app_id < 0x80000000
                or type(overlay_pid) is not int or not 0 <= overlay_pid <= 0xffffffff
                or type(keyboard) is not bool or type(menu) is not bool or (overlay_pid == 0 and (keyboard or menu))):
            return {"ok": False}
        result = await asyncio.to_thread(self._native_session_post, "/session/uwp/steam-overlay",
            {"appId": app_id, "overlayPid": overlay_pid, "keyboard": str(keyboard).lower(), "menu": str(menu).lower()})
        return result or {"ok": False}

    async def read_xbox_steam_overlay(self, app_id, overlay_pid):
        if (not _execution_module.valid_app(app_id) or app_id < 0x80000000
                or type(overlay_pid) is not int or not 0 < overlay_pid <= 0xffffffff):
            return {"ok": False, "kind": "owned-session"}
        result = await asyncio.to_thread(self._native_session_post, "/session/uwp/steam-overlay/snapshot",
            {"appId": app_id, "overlayPid": overlay_pid})
        return result if result.get("kind") == "owned-session" else {"ok": False, "kind": "owned-session"}

    async def request_xbox_steam_overlay(self, app_id):
        if not _execution_module.valid_app(app_id) or app_id < 0x80000000:
            return {"ok": False}
        result = await asyncio.to_thread(self._native_session_post, "/session/uwp/steam-overlay/open", None,
            {"appId": app_id})
        return result if result.get("ok") is True else {"ok": False}

    async def get_owned_game_route(self, observed_app_id, candidate_app_id=None):
        if observed_app_id is not None and (type(observed_app_id) is not int or not 0 <= observed_app_id <= 0xffffffff):
            return {"ok": False}
        if candidate_app_id is not None and (type(candidate_app_id) is not int or not 0x80000000 <= candidate_app_id <= 0xffffffff):
            return {"ok": False}
        if observed_app_id in (None, 0) and candidate_app_id is None:
            return {"ok": False}
        query = {"observedAppId": observed_app_id} if candidate_app_id is None else {"uiObservedApp": "null" if observed_app_id is None else observed_app_id, "candidateAppId": candidate_app_id}
        result = await asyncio.to_thread(self._native_session_post, "/session/steam/owned-launch", query)
        if result.get("ok") is True and result.get("kind") == "absent":
            if result.get("receiver") not in ("steam-ui", "ordinary-game"):
                return {"ok": False}
            return {"ok": True, "kind": "absent", "receiver": result["receiver"]}
        return result if result.get("ok") is True and isinstance(result.get("route"), dict) else {"ok": False}

    async def prepare_owned_mirror_presentation(self, app_id, expected_route):
        if (type(app_id) is not int or not 0x80000000 <= app_id <= 0xffffffff or not isinstance(expected_route, dict)
                or expected_route.get("canonicalShortcutAppId") != app_id or expected_route.get("routingOnly") is not True):
            return {"ok": False}
        integer_keys = ("gamePid", "wrapperPid", "steamPid")
        text_keys = ("originalGameId", "gameBirth", "wrapperBirth", "steamBirth")
        if any(type(expected_route.get(k)) is not int or not 0 < expected_route[k] <= 0xffffffff for k in integer_keys):
            return {"ok": False}
        for key in text_keys:
            value = expected_route.get(key)
            if (type(value) is not str or not value.isascii() or not value.isdecimal() or value.startswith("0")
                    or len(value) > 20 or int(value) > 0xffffffffffffffff):
                return {"ok": False}
        if expected_route["originalGameId"] != str((app_id << 32) | 0x02000000):
            return {"ok": False}
        if "observedSteamGameId" not in expected_route:
            return {"ok": False}
        observed_game = expected_route.get("observedSteamGameId")
        provenance = expected_route.get("launchProvenance", "steam-child")
        if provenance not in ("steam-child", "epic-protocol"):
            return {"ok": False}
        if observed_game is None:
            if provenance != "epic-protocol" or expected_route.get("observedFresh") is not False:
                return {"ok": False}
        elif (type(observed_game) is not str or not observed_game.isascii() or not observed_game.isdecimal()
                or observed_game.startswith("0") or len(observed_game) > 20 or int(observed_game) > 0xffffffffffffffff):
            return {"ok": False}
        fields = {k: expected_route[k] for k in integer_keys + text_keys}
        fields.update(observedSteamGameId=observed_game, launchProvenance=provenance)
        ui_observed = expected_route.get("uiObservedApp")
        if ui_observed is not None and (type(ui_observed) is not int or not 0 <= ui_observed <= 0xffffffff):
            return {"ok": False}
        fields.update({"uiObservedApp": ui_observed, "canonicalShortcutAppId": app_id, "routingOnly": True,
                       "observedFresh": expected_route.get("observedFresh") is True})
        result = await asyncio.to_thread(self._native_session_post, "/session/steam/owned-launch/prepare", None,
                                        {"appId": app_id, "expectedRoute": fields})
        return result if result.get("ok") is True and isinstance(result.get("mirror"), dict) else {"ok": False}

    @staticmethod
    def _native_game_identity(app_id, value):
        if type(app_id) is not int or not 0x80000000 <= app_id <= 0xffffffff or type(value) is not dict:
            return None
        if type(value.get("protocol")) is not int or value["protocol"] != 1 or value.get("routingOnly") is not True or value.get("canonicalAppId") != app_id:
            return None
        integers = ("gamePid", "wrapperPid", "steamPid", "overlayPid", "companionPid")
        text = ("fullGameId", "observedGameId", "gameBirth", "wrapperBirth", "steamBirth", "overlayBirth", "companionBirth", "gameWindow", "observedAt", "expiresAt")
        if any(type(value.get(k)) is not int or not 0 < value[k] <= 0xffffffff for k in integers):
            return None
        for key in text:
            item = value.get(key)
            if type(item) is not str or not item.isascii() or not item.isdecimal() or not 0 < len(item) <= 20 or item.startswith("0") or int(item) > 0xffffffffffffffff:
                return None
        session = value.get("sessionId")
        if type(session) is not str or len(session) != 64 or any(c not in "0123456789abcdefABCDEF" for c in session) or value["fullGameId"] != str((app_id << 32) | 0x02000000):
            return None
        result = {key: value[key] for key in integers + text}
        result.update(protocol=1, canonicalAppId=app_id, sessionId=session, routingOnly=True)
        return result

    async def get_native_game_overlay(self, app_id, expected_route=None):
        if type(app_id) is not int or not 0x80000000 <= app_id <= 0xffffffff:
            return {"ok": False}
        body = {"appId": app_id}
        if expected_route is not None:
            if type(expected_route) is not dict or expected_route.get("canonicalShortcutAppId") != app_id or expected_route.get("routingOnly") is not True:
                return {"ok": False}
            keys = ("canonicalShortcutAppId", "originalGameId", "observedSteamGameId", "launchProvenance", "gamePid", "gameBirth", "wrapperPid", "wrapperBirth", "steamPid", "steamBirth", "observedFresh", "routingOnly", "uiObservedApp")
            body["expectedRoute"] = {key: expected_route[key] for key in keys if key in expected_route}
        result = await asyncio.to_thread(self._native_session_post, "/session/steam/native-game-overlay", None, body)
        if result.get("ok") is True and result.get("kind") in ("absent", "packaged"):
            return {"ok": True, "kind": result["kind"]}
        if result.get("ok") is True and result.get("kind") == "native-game" and self._native_game_identity(app_id, result.get("nativeGame")) is not None:
            return result
        return {"ok": False, "error": result.get("error", "native-game-unavailable")}

    async def set_native_game_overlay_input(self, app_id, action, expected_native, browser=None, owner_token=None, generation=None, callback=None):
        fields = self._native_game_identity(app_id, expected_native)
        if fields is None or action not in ("prepare", "active", "renew", "closed", "cancel", "abort") or type(browser) is not dict:
            return {"ok": False}
        if any(type(browser.get(k)) is not int or not 0 < browser[k] <= 0xffffffff for k in ("overlayPid", "browserId", "appId")) or browser["overlayPid"] != fields["overlayPid"]:
            return {"ok": False}
        body = {"appId": app_id, "action": action, "expectedNative": fields, "browser": {k: browser[k] for k in ("overlayPid", "browserId", "appId")}}
        if action != "prepare":
            if type(owner_token) is not str or len(owner_token) != 32 or any(c not in "0123456789abcdef" for c in owner_token):
                return {"ok": False}
            if type(generation) is not str or not generation.isascii() or not generation.isdecimal() or generation.startswith("0") or len(generation) > 20 or int(generation) > 0xffffffffffffffff:
                return {"ok": False}
            body.update(ownerToken=owner_token, generation=generation)
        if action in ("active", "renew", "closed"):
            if type(callback) is not dict or any(callback.get(k) != browser[k] or type(callback.get(k)) is not int for k in ("overlayPid", "browserId", "appId")) or type(callback.get("active")) is not bool or callback["active"] != (action != "closed"):
                return {"ok": False}
            serial = callback.get("serial")
            if type(serial) is not str or not serial.isascii() or not serial.isdecimal() or serial.startswith("0") or len(serial) > 20 or int(serial) > 0xffffffffffffffff:
                return {"ok": False}
            body["callback"] = {k: callback[k] for k in ("overlayPid", "browserId", "appId", "active", "serial")}
        # Only this bounded stop/ACK transaction needs the longer HTTP budget.
        result = await asyncio.to_thread(self._native_session_post, "/session/steam/native-game-overlay-input", None, body, timeout=7.0, maximum=8192)
        # Keep issued owner receipts even on a failure: the frontend must be
        # able to revoke/finish that exact epoch, never adopt a new one.
        return result or {"ok": False}

    async def prepare_mirror_presentation(self, app_id):
        if not _execution_module.valid_app(app_id) or app_id < 0x80000000:
            return {"ok": False}
        result = await asyncio.to_thread(self._native_session_post, "/session/uwp/steam-overlay/mirror/prepare", None,
            {"appId": app_id})
        return result if result.get("ok") is True and isinstance(result.get("mirror"), dict) else {"ok": False}

    async def get_mirror_presentation(self, app_id, overlay_pid):
        if (not _execution_module.valid_app(app_id) or app_id < 0x80000000
                or type(overlay_pid) is not int or not 0 <= overlay_pid <= 0xffffffff):
            return {"ok": False}
        result = await asyncio.to_thread(self._native_session_post, "/session/uwp/steam-overlay/mirror",
            {"appId": app_id, "overlayPid": overlay_pid})
        if isinstance(result.get("mirror"), dict) or (result.get("ok") is True and isinstance(result.get("nativeVisible"), dict)):
            return result
        # A current authenticated session may not have a mirror generation yet.
        # This proves session replacement only; it grants no presentation/input.
        session = result.get("mirrorSessionId")
        if (result.get("ok") is False and result.get("error") == "mirror-not-prepared"
                and result.get("gameId") == str((app_id << 32) | 0x02000000)
                and type(session) is str and len(session) == 64
                and all(char in "0123456789abcdef" for char in session)
                and type(result.get("companionPid")) is int and 0 < result["companionPid"] <= 0xffffffff
                and type(result.get("overlayPid")) is int and 0 < result["overlayPid"] <= 0xffffffff
                and (overlay_pid == 0 or result["overlayPid"] == overlay_pid)):
            return {key: result[key] for key in ("ok", "error", "gameId", "companionPid", "overlayPid", "mirrorSessionId")}
        return {"ok": False}

    async def set_mirror_presentation(self, app_id, overlay_pid, action, expected_mirror):
        if action == "close-native-visible":
            if (not _execution_module.valid_app(app_id) or app_id < 0x80000000
                    or type(overlay_pid) is not int or not 0 < overlay_pid <= 0xffffffff
                    or type(expected_mirror) is not dict or type(expected_mirror.get("protocol")) is not int or expected_mirror["protocol"] != 1
                    or type(expected_mirror.get("phase")) is not int or expected_mirror["phase"] != 1
                    or expected_mirror.get("valveOpen") is not True or expected_mirror.get("ownCleanupComplete") is not True
                    or expected_mirror.get("inputAuthority") is not False or expected_mirror.get("visualAuthority") is not False):
                return {"ok": False}
            text_fields = ("generation", "gameId", "expiresAt", "observedAt", "readAt", "sourceHwnd", "sourceCookie", "ownerBirth", "gameBirth",
                "physicalObservedAt", "physicalExpiresAt", "guideEpoch", "receiptFrame", "sourceFrame")
            for key in text_fields:
                value = expected_mirror.get(key)
                if (type(value) is not str or not value.isascii() or not value.isdecimal() or not 0 < len(value) <= 20
                        or value != str(int(value)) or int(value) > 0xffffffffffffffff or int(value) == 0 and key != "receiptFrame"):
                    return {"ok": False}
            session = expected_mirror.get("sessionId")
            if (type(session) is not str or len(session) != 64 or any(c not in "0123456789abcdef" for c in session)
                    or expected_mirror["gameId"] != str((app_id << 32) | 0x02000000)):
                return {"ok": False}
            numeric_fields = ("ownerPid", "gamePid", "baselineSamples", "baselineMatched", "outputSamples", "outputMatched")
            for key in numeric_fields:
                if type(expected_mirror.get(key)) is not int or not 0 < expected_mirror[key] <= 0xffffffff:
                    return {"ok": False}
            fields = {key: expected_mirror[key] for key in text_fields + numeric_fields + ("sessionId", "protocol", "phase", "valveOpen", "ownCleanupComplete", "inputAuthority", "visualAuthority")}
            result = await asyncio.to_thread(self._native_session_post, "/session/uwp/steam-overlay/mirror/control", None,
                {"appId": app_id, "overlayPid": overlay_pid, "action": action, "expectedNativeVisible": fields})
            return result if result.get("ok") is True else {"ok": False}
        if (not _execution_module.valid_app(app_id) or app_id < 0x80000000
                or type(overlay_pid) is not int or not 0 < overlay_pid <= 0xffffffff
                or action not in ("show", "close") or type(expected_mirror) is not dict):
            return {"ok": False}
        # Decimal strings preserve native uint64 identities through JavaScript.
        # The agent reauthenticates the complete tuple before queuing a command.
        if type(expected_mirror.get("protocol")) is not int or expected_mirror["protocol"] != 1:
            return {"ok": False}
        identity = ("generation", "gameId", "sourceHwnd", "sourceCookie", "destinationHwnd",
            "destinationCookie", "ownerBirth", "gameBirth")
        for key in identity:
            value = expected_mirror.get(key)
            if (type(value) is not str or not value.isascii() or not value.isdecimal()
                    or not 0 < len(value) <= 20 or value.startswith("0") or int(value) > 0xffffffffffffffff):
                return {"ok": False}
        session_id = expected_mirror.get("sessionId")
        if type(session_id) is not str or len(session_id) != 64 or any(char not in "0123456789abcdefABCDEF" for char in session_id):
            return {"ok": False}
        for key in ("ownerPid", "gamePid"):
            if type(expected_mirror.get(key)) is not int or not 0 < expected_mirror[key] <= 0xffffffff:
                return {"ok": False}
        fields = {key: expected_mirror[key] for key in identity + ("sessionId", "ownerPid", "gamePid")}
        fields["protocol"] = 1
        result = await asyncio.to_thread(self._native_session_post, "/session/uwp/steam-overlay/mirror/control", None,
            {"appId": app_id, "overlayPid": overlay_pid, "action": action, "expectedMirror": fields})
        return result if result.get("ok") is True else {"ok": False}

    def _measure_game_frames(self, app_id, gameplay=False):
        if type(app_id) is not int or not 0 < app_id <= 0xffffffff:
            return {"status": "TargetUnavailable"}
        try:
            token_path = os.path.join(os.environ["APPDATA"], "GamingMode", "xbox-shell-token")
            with open(token_path, "r", encoding="utf-8") as token_file:
                token = token_file.read(513).strip()
            if not token or len(token) > 512:
                return {"status": "ProviderUnavailable"}
            url = f"http://127.0.0.1:47991/session/frame-measurement?appId={app_id}"
            if gameplay is True:
                url += "&gameplay=1"
            request = urllib.request.Request(url, data=b"", headers={"X-Playhub-Shell-Token": token}, method="POST")
            local_client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with local_client.open(request, timeout=14.0 if gameplay is True else 11.0) as response:
                measurement = json.loads(response.read(4096))
            return measurement if isinstance(measurement, dict) else {"status": "Failed"}
        except (OSError, ValueError, KeyError):
            return {"status": "ProviderUnavailable"}

    async def measure_game_frames(self, app_id, gameplay=False):
        return await asyncio.to_thread(self._measure_game_frames, app_id, gameplay)

    @staticmethod
    def _live_performance_request(body=None):
        try:
            token_path = os.path.join(os.environ["APPDATA"], "GamingMode", "xbox-shell-token")
            with open(token_path, "r", encoding="utf-8") as token_file:
                token = token_file.read(513).strip()
            if not token or len(token) > 512:
                return {"ok": False, "error": "Unavailable"}
            headers = {"X-Playhub-Shell-Token": token}
            data = None
            if body is not None:
                data = json.dumps(body).encode("utf-8")
                headers["Content-Type"] = "application/json"
            request = urllib.request.Request("http://127.0.0.1:47991/session/live-performance",
                data=data, headers=headers, method="GET" if body is None else "POST")
            client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            with client.open(request, timeout=2.5) as response:
                result = json.loads(response.read(8193))
            return result if isinstance(result, dict) else {"ok": False, "error": "Unavailable"}
        except urllib.error.HTTPError as error:
            # Native validation failures carry a typed result, never a shell token.
            try:
                result = json.loads(error.read(8193))
                return result if isinstance(result, dict) else {"ok": False, "error": "Unavailable"}
            except (OSError, ValueError):
                return {"ok": False, "error": "Unavailable"}
        except (OSError, ValueError, KeyError):
            return {"ok": False, "error": "Unavailable"}

    async def get_live_performance(self):
        return await asyncio.to_thread(self._live_performance_request)

    async def set_live_performance(self, request):
        invalid = {"ok": False, "error": "InvalidRequest"}
        # 3.5.7 (core3507.ts LIVE_PERFORMANCE_FIELDS): 3.5.6's top-edge strip sends align, surface and lsfg with every
        # configure; this list refused them (InvalidRequest), so no level change ever reached the agent.
        if not isinstance(request, dict) or set(request) - {
                "action", "appId", "lease", "enabled", "detail", "corner", "transparent", "refreshMs", "suspended", "textColor",
                "align", "surface", "lsfg"}:
            return invalid
        action, lease = request.get("action"), request.get("lease")
        if action not in ("configure", "renew", "stop"):
            return invalid
        if lease is not None and (type(lease) is not str or len(lease) != 32 or
                any(char not in "0123456789abcdef" for char in lease)):
            return invalid
        if action != "configure":
            allowed = {"action", "lease", "suspended"} if action == "renew" else {"action", "lease"}
            if lease is None or set(request) - allowed:
                return invalid
        else:
            if (type(request.get("appId")) is not int or not 0 <= request["appId"] <= 0xffffffff
                    or type(request.get("enabled")) is not bool or type(request.get("transparent")) is not bool
                    or type(request.get("detail")) is not int or not 1 <= request["detail"] <= 4
                    or type(request.get("corner")) is not int or not 1 <= request["corner"] <= 6
                    or ("refreshMs" in request and (type(request["refreshMs"]) is not int
                        or request["refreshMs"] not in (20, 50, 100)))):
                return invalid
            request = {**request, "refreshMs": 20}
            if "textColor" in request and (type(request["textColor"]) is not str or request["textColor"] not in ("white", "yellow", "red", "green")):
                return invalid
            if "align" in request and request["align"] not in ("top-left", "top-center", "full-width"):
                return invalid
            if "surface" in request and request["surface"] not in ("glass", "amoled", "minimal"):
                return invalid
            if "lsfg" in request and request["lsfg"] is not None and (type(request["lsfg"]) is not str or not _LSFG_PILL.match(request["lsfg"])):
                return invalid
        if "suspended" in request and type(request["suspended"]) is not bool:
            return invalid
        return await asyncio.to_thread(self._live_performance_request, request)

    def _request_uwp_gamebar(self, request):
        if (not isinstance(request, dict) or type(request.get("appId")) is not int
                or not 0 < request["appId"] <= 0xffffffff
                or type(request.get("pressed")) is not bool
                or not isinstance(request.get("requestId"), str)
                or not 1 <= len(request["requestId"]) <= 160):
            return {"ok": False}
        try:
            token_path = os.path.join(os.environ["APPDATA"], "GamingMode", "xbox-shell-token")
            with open(token_path, "r", encoding="utf-8") as token_file:
                token = token_file.read(513).strip()
            if not token or len(token) > 512:
                return {"ok": False}
            payload = json.dumps({key: request[key] for key in ("appId", "requestId", "pressed")}).encode("utf-8")
            message = urllib.request.Request("http://127.0.0.1:47991/session/uwp/gamebar", data=payload,
                headers={"Content-Type": "application/json", "X-Playhub-Shell-Token": token}, method="POST")
            with urllib.request.urlopen(message, timeout=0.8) as response:
                result = json.loads(response.read(4096))
            return {"ok": isinstance(result, dict) and result.get("ok") is True}
        except (OSError, ValueError, KeyError):
            return {"ok": False}

    async def request_uwp_gamebar(self, request):
        return await asyncio.get_running_loop().run_in_executor(None, self._request_uwp_gamebar, request)

    def __init__(self):
        super().__init__()
        import decky
        self._decky_ipc_health = None
        if all(getattr(decky, key, None) for key in ("DECKY_PLUGIN_DIR", "DECKY_PLUGIN_LOG_DIR", "DECKY_PLUGIN_RUNTIME_DIR")):
            self._decky_ipc_health = _ipc_module.DeckyIpcHealth(
                os.path.dirname(decky.DECKY_PLUGIN_DIR),
                os.path.dirname(decky.DECKY_PLUGIN_LOG_DIR), decky.DECKY_PLUGIN_RUNTIME_DIR)
        # News is optional: its failure must never take down device controls.
        self._home_news = None
        try:
            news_spec = importlib.util.spec_from_file_location("playhub_home_news", os.path.join(os.path.dirname(__file__), "quick_settings", "home_news.py"))
            news_module = importlib.util.module_from_spec(news_spec)
            news_spec.loader.exec_module(news_module)
            self._home_news = news_module.HomeNews(self._settings_dir)
        except Exception:
            logging.exception("Playhub News unavailable; core controls remain active")
        # The Club tab (Play Retro Games Club) is optional in the same way.
        self._club_feed = None
        try:
            club_spec = importlib.util.spec_from_file_location("playhub_club_feed", os.path.join(os.path.dirname(__file__), "quick_settings", "club_feed.py"))
            club_module = importlib.util.module_from_spec(club_spec)
            club_spec.loader.exec_module(club_module)
            self._club_feed = club_module.ClubFeed(self._settings_dir)
        except Exception:
            logging.exception("Core Club feed unavailable; core controls remain active")
        self._daily_history = None
        try:
            history_spec = importlib.util.spec_from_file_location("playhub_daily_history", os.path.join(os.path.dirname(__file__), "quick_settings", "daily_history.py"))
            history_module = importlib.util.module_from_spec(history_spec)
            history_spec.loader.exec_module(history_module)
            self._daily_history = history_module.DailyHistory(self._settings_dir)
        except Exception:
            logging.exception("Playhub Daily History unavailable; core controls remain active")
        self._panel_lock = threading.RLock()
        self._qam_preferences = _qam_module.QamPreferences(self._settings_dir)
        self._device_profiles = _device_module.DeviceProfiles(self._settings_dir, self._read_bios_identity, self._read_cim_identity)
        self._battery_health = _battery_module.BatteryHealth(self._get_power_status_sync, _runtime._run_cmd, _runtime._powershell_path)
        self._processor_boost = _boost_module.ProcessorBoost(self._get_power_status_sync)
        self._handheld_power_mode = _handheld_power_module.LenovoPowerMode(
            self._device_profiles.identity, self._run_handheld_firmware_command, _runtime._powershell_path)
        self._msi_claw_firmware = _msi_firmware_module.MsiClawFirmware(
            self._device_profiles.identity, self._run_handheld_firmware_command, _runtime._powershell_path)
        self._asus_performance_commands = _asus_commands_module.AsusPerformanceCommands(
            self._device_profiles.identity, self._run_handheld_firmware_command, _runtime._powershell_path)
        self._asus_device_controls = _asus_controls_module.AsusDeviceControls(
            self._device_profiles.identity, self._run_handheld_firmware_command, _runtime._powershell_path)
        self._handheld_tdp = _handheld_tdp_module.AsusHandheldTdp(
            self._device_profiles.identity, self._run_handheld_firmware_command, _runtime._powershell_path)
        self._onex_fan = _onex_fan_module.OneXTypeTwoFan(
            lambda: _firmware_board(self._device_profiles.identity()), self._run_handheld_firmware_command, _runtime._powershell_path)
        self._lenovo_tdp = _lenovo_tdp_module.LenovoOtherTdp(
            self._device_profiles.identity, self._run_handheld_firmware_command, _runtime._powershell_path)
        self._ayaneo3_controller = _OptionalAyaneo3Controller()
        self._gpd_v1_controller = _gpd_v1_module.GpdV1Controller()
        self._device_capabilities = _device_capabilities_module.DeviceCapabilities(
            self._get_device_profile_sync, self._device_profiles.identity, {
                "asus": (_asus_commands_module.supports_identity, self._asus_performance_commands.get),
                "asus-fan": (_asus_controls_module.supports_identity, self._asus_device_controls.get),
                "asus-tdp": (_handheld_tdp_module.supports_identity, self._handheld_tdp.get),
                "onex-fan": (lambda identity: _onex_fan_module.supports_board(_firmware_board(identity)), self._onex_fan.snapshot),
                "lenovo-other": (_lenovo_tdp_module.supports_identity, self._lenovo_tdp.read_current),
                "ayaneo3": (_device_capabilities_module.ayaneo3_identity, self._ayaneo3_controller.get),
                "gpd-v1": (_device_capabilities_module.gpd_v1_identity, self._gpd_v1_controller.get),
                "lenovo": (_handheld_power_module.supports_identity, self._handheld_power_mode.get),
                "msi": (_msi_firmware_module.supports_identity, self._msi_claw_firmware.get),
            })
        self._shader_preflight = _shader_module.ShaderPreflight(_runtime._run_cmd, _runtime._powershell_path, _runtime._steam_path)
        self._shader_cache = _shader_cache_module.ShaderCacheManager(self._shader_preflight, _runtime._run_cmd, _runtime._powershell_path, _runtime._steam_path)
        self._execution_profiles = _execution_module.GameExecutionProfiles(self._settings_dir, self._native_session_post)
        self._panel_path = os.path.join(self._settings_dir, "playhub-panel.json")
        self._display_lock = threading.RLock()
        self._display_pending = None
        self._display_timer = None
        self._display_results = {}
        self._display_journal = os.path.join(self._settings_dir, "display-recovery.json")
        self._display_recovered = False
        self._display_recovery_error = None
        # Motivo di un journal messo da parte: va mostrato, non trasformato in un blocco.
        self._display_recovery_note = None
        self._display_stopping = False
        self._topbar_date_task = None
        self._topbar_date_stopping = False
        self._topbar_mic_task = None
        self._topbar_mic_shown = None
        self._topbar_mic_injected_at = 0.0
        # One-time migration; never replace profiles already saved in Playhub.
        if not os.path.exists(self._settings_path):
            root = os.path.dirname(self._settings_dir)
            for name in ("quick-settings", "Quick Settings"):
                previous = os.path.join(root, name, "quick-settings-2.3.json")
                if os.path.isfile(previous):
                    os.makedirs(self._settings_dir, exist_ok=True)
                    shutil.copy2(previous, self._settings_path)
                    self._settings = self._load_plugin_settings()
                    break

    async def get_daily_history_settings(self):
        if self._daily_history is None: raise RuntimeError("Daily history unavailable")
        return await asyncio.to_thread(self._daily_history.settings)

    async def get_decky_ipc_failures(self):
        if self._decky_ipc_health is None:
            return []
        return await asyncio.to_thread(self._decky_ipc_health.failures)

    async def claim_decky_ipc_recovery(self, folder, session, log):
        if self._decky_ipc_health is None:
            return {"ok": False}
        return await asyncio.to_thread(self._decky_ipc_health.claim, folder, session, log)

    async def get_qam_preferences(self):
        return await asyncio.to_thread(self._qam_preferences.get)

    async def set_qam_preferences(self, preferences):
        return await asyncio.to_thread(self._qam_preferences.save, preferences)

    async def set_daily_history_settings(self, enabled):
        if self._daily_history is None: raise RuntimeError("Daily history unavailable")
        return await asyncio.to_thread(self._daily_history.save, enabled)

    async def get_history_wikipedia_url(self, theme_id, locale="en"):
        if self._daily_history is None: raise RuntimeError("Daily history unavailable")
        return await asyncio.to_thread(self._daily_history.wikipedia_url, theme_id, locale)

    async def get_daily_history(self, locale="en", offset=0):
        if self._daily_history is None:
            raise RuntimeError("Daily history unavailable")
        return await asyncio.to_thread(self._daily_history.get, locale, offset)

    async def get_club_settings(self):
        if self._club_feed is None: raise RuntimeError("Club feed unavailable")
        return await asyncio.to_thread(self._club_feed.settings)

    async def set_club_settings(self, enabled, display_name):
        if self._club_feed is None: raise RuntimeError("Club feed unavailable")
        return await asyncio.to_thread(self._club_feed.save, enabled, display_name)

    async def get_club_feed(self, force=False):
        if self._club_feed is None: return {"enabled": False, "snapshot": None, "error": "unavailable"}
        return await asyncio.to_thread(self._club_feed.get, force is True)

    # 3.3.15: Core's Store theme (quick_settings/store_theme.py). The frontend sends "Store theme" AND "Core UI".
    def _store_theme_path(self):
        try:
            import decky
            folder = str(getattr(decky, "DECKY_PLUGIN_SETTINGS_DIR", "") or "")
        except Exception:
            folder = ""
        return os.path.join(folder or os.path.dirname(__file__), "store-theme.json")

    def _store_theme_injector(self):
        injector = getattr(self, "_store_theme_live", None)
        if injector is None:
            spec = importlib.util.spec_from_file_location("playhub_store_theme", os.path.join(os.path.dirname(__file__), "quick_settings", "store_theme.py"))
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            self._store_theme = module
            injector = self._store_theme_live = module.StoreThemeInjector(port=_TOPBAR_CEF_PORT, log=logging.getLogger(__name__).info)
        return injector

    async def store_theme_set(self, enabled=False):
        on = enabled is True
        injector = self._store_theme_injector()
        await asyncio.to_thread(self._store_theme.save_enabled, self._store_theme_path(), on)
        injector.set_enabled(on)
        return injector.state()

    async def store_theme_state(self):
        injector = getattr(self, "_store_theme_live", None)
        return injector.state() if injector is not None else {"enabled": False, "connected": False, "attached": 0}

    # 3.4.5: Core's notifications and launch screen, folded in from Playhub Notifications and Launch Curtain
    # (quick_settings/core_notifications.py, core_launch_screen.py; src/coreNotify.ts, src/coreLaunchScreen.ts).
    def _core_fold_settings_dir(self):
        try:
            import decky
            folder = str(getattr(decky, "DECKY_PLUGIN_SETTINGS_DIR", "") or "")
        except Exception:
            folder = ""
        return folder or os.path.dirname(__file__)

    def _core_fold_module(self, name):
        cache = getattr(self, "_core_fold_modules", None)
        if cache is None:
            cache = self._core_fold_modules = {}
        if name not in cache:
            spec = importlib.util.spec_from_file_location("playhub_" + name, os.path.join(os.path.dirname(__file__), "quick_settings", name + ".py"))
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            cache[name] = module
        return cache[name]

    def _core_notify(self):
        live = getattr(self, "_core_notify_live", None)
        if live is None:
            module = self._core_fold_module("core_notifications")
            live = self._core_notify_live = module.CoreNotifications(self._core_fold_settings_dir(), os.path.dirname(__file__),
                                                                     log=logging.getLogger(__name__).info, powershell=_runtime._powershell_path())
        return live

    def _core_launch(self):
        live = getattr(self, "_core_launch_live", None)
        if live is None:
            module = self._core_fold_module("core_launch_screen")
            notify = self._core_fold_module("core_notifications")
            live = self._core_launch_live = module.CoreLaunchScreen(self._core_fold_settings_dir(), notify.homebrew_root(os.path.dirname(__file__)),
                                                                    log=logging.getLogger(__name__).info)
        return live

    async def core_notify_settings(self):
        return await asyncio.to_thread(self._core_notify().load)

    async def core_notify_save(self, patch=None):
        return await asyncio.to_thread(self._core_notify().save, patch if isinstance(patch, dict) else {})

    async def core_notify_emit(self, payload=None):
        return await asyncio.to_thread(self._core_notify().emit, payload if isinstance(payload, dict) else {})

    # 3.5.4 (Mark V): console achievements from the emulators on this PC (quick_settings/core_achievement_sources.py:
    # RPCS3, shadPS4, Xenia; read-only, parsers ported from Achievement Companion under BSD-3-Clause). The poll reads only
    # while one of those emulators runs; the pop-up switch takes the backup leg. Online accounts: off, no sign-in.
    def _core_achievement_sources(self):
        live = getattr(self, "_core_achsrc_live", None)
        if live is None:
            module = self._core_fold_module("core_achievement_sources")
            notify = self._core_fold_module("core_notifications")
            env = module.Environment(homebrew=notify.homebrew_root(os.path.dirname(__file__)))
            live = self._core_achsrc_live = module.AchievementSources(self._core_fold_settings_dir(), env=env, log=logging.getLogger(__name__).info)
        return live

    async def core_achsrc_state(self):
        return await asyncio.to_thread(self._core_achievement_sources().state)

    async def core_achsrc_save(self, patch=None):
        return await asyncio.to_thread(self._core_achievement_sources().save, patch if isinstance(patch, dict) else {})

    async def core_achsrc_summary(self):
        return await asyncio.to_thread(self._core_achievement_sources().summary)

    async def core_achsrc_poll(self):
        return await asyncio.to_thread(self._core_achievement_sources().poll)

    async def core_achsrc_popups(self, source="", mute=True, confirm=0):
        return await asyncio.to_thread(self._core_achievement_sources().set_popups, str(source or ""), bool(mute), bool(confirm))

    # The frontend says whether Core draws Steam's notifications now (on, and the standalone plugin not loaded).
    async def core_notify_active(self, active=False):
        return await asyncio.to_thread(self._core_notify().set_active, active is True)

    # 3.5.2 (Control Map, src/core3502Control.ts): the controller's picture for the in-game Controller menu, read only from
    # %APPDATA%\GamingMode\controllers\<name>.png through core_notifications.controller_image (allowed names, a small real
    # PNG, no links). Product photos are never shipped or bundled: without the file the menu draws its own glyph. Answers
    # {"ok": True, "data": <base64>} or {"ok": False, "reason": ...}; never the file's contents in a log.
    async def core_controller_picture(self, name=None):
        def read():
            module = self._core_fold_module("core_notifications")
            path = module.controller_image(name if isinstance(name, str) else "")
            if not path:
                return {"ok": False, "reason": "missing"}
            try:
                with open(path, "rb") as handle:
                    data = handle.read(module.CONTROLLER_ART_MAX + 1)
            except OSError:
                return {"ok": False, "reason": "unreadable"}
            if len(data) > module.CONTROLLER_ART_MAX or not data.startswith(b"\x89PNG\r\n\x1a\n"):
                return {"ok": False, "reason": "missing"}
            return {"ok": True, "data": base64.b64encode(data).decode("ascii")}
        return await asyncio.to_thread(read)

    # 3.4.26 (AR1): Core's screenshot outside games (src/coreCapture3426.ts sees Steam button + R1 with no game running).
    # The agent takes it (POST /capture/screenshot, token-checked; it refuses while a game runs) and saves it to
    # Pictures\Core Screenshots; the "Screenshot saved" toast is Core's toast window with the shot's small picture, or,
    # when Core does not draw toasts now, the frontend's (it gets the picture back). Never the file's contents in a log.
    _SCREENSHOT_REASONS = ("gameRunning", "busy", "noFolder", "noCapture", "notPng", "folder", "name", "write", "failed")

    def _core_screenshot_sync(self, title, body):
        shot = self._native_session_post("/capture/screenshot", {}, None, timeout=14, maximum=262144)
        if not isinstance(shot, dict) or shot.get("ok") is not True:
            reason = shot.get("reason") if isinstance(shot, dict) else None
            return {"ok": False, "reason": reason if reason in self._SCREENSHOT_REASONS else "no_agent"}
        name = shot.get("name") if isinstance(shot.get("name"), str) else ""
        thumb = shot.get("thumb") if isinstance(shot.get("thumb"), str) and len(shot.get("thumb")) <= 131072 else ""
        data = b""
        if thumb:
            try:
                data = base64.b64decode(thumb, validate=True)
            except ValueError:
                data, thumb = b"", ""
        toast = "inactive"
        try:
            notify = self._core_notify()
            toast = notify.emit_screenshot(title, body, notify.save_shot_thumb(data) if data else "")
        except Exception:
            logging.exception("Core screenshot: the toast could not be queued")
        logging.info("Core screenshot saved: %s (toast %s)", name[:80], toast)
        answer = {"ok": True, "name": name[:120], "toast": toast}
        if toast == "inactive" and thumb:
            answer["thumb"] = thumb
        return answer

    async def core_screenshot(self, title="", body=""):
        title = str(title or "")[:140]
        body = str(body or "")[:260]
        return await asyncio.to_thread(self._core_screenshot_sync, title, body)

    async def core_launch_settings(self):
        return await asyncio.to_thread(self._core_launch().load)

    # 3.4.6: Core's own weather (quick_settings/core_weather.py; src/CoreWeatherSettings.tsx), for the top bar and the
    # screensaver, in place of the Weather plugin's reading.
    def _core_weather(self):
        live = getattr(self, "_core_weather_live", None)
        if live is None:
            module = self._core_fold_module("core_weather")
            notify = self._core_fold_module("core_notifications")
            live = self._core_weather_live = module.CoreWeather(self._core_fold_settings_dir(), notify.homebrew_root(os.path.dirname(__file__)),
                                                                log=logging.getLogger(__name__).info)
        return live

    def _core_weather_topbar(self):
        """(owns, reading) for the top bar: owns when Core's weather decides (it has a place, or was switched off)."""
        try:
            weather = self._core_weather()
            return weather.owns(), weather.current()
        except Exception:
            logging.exception("Core weather could not be read")
            return False, None

    async def core_weather_state(self, locale=None):
        weather = self._core_weather()
        if isinstance(locale, str):
            weather.set_locale(locale)
        return await asyncio.to_thread(weather.state)

    async def core_weather_search(self, query="", locale=None):
        return await asyncio.to_thread(self._core_weather().search, query if isinstance(query, str) else "", locale if isinstance(locale, str) else None)

    async def core_weather_save(self, patch=None):
        weather = self._core_weather()
        await asyncio.to_thread(weather.save, patch if isinstance(patch, dict) else {})
        return await asyncio.to_thread(weather.refresh, True)

    async def core_launch_save(self, patch=None):
        return await asyncio.to_thread(self._core_launch().save, patch if isinstance(patch, dict) else {})

    async def get_home_news_settings(self):
        if self._home_news is None:
            raise RuntimeError("News unavailable; see Playhub log")
        return await asyncio.to_thread(self._home_news.settings)

    async def set_home_news_settings(self, enabled, country):
        if self._home_news is None:
            raise RuntimeError("News unavailable; see Playhub log")
        return await asyncio.to_thread(self._home_news.save, enabled, country)

    def _colorgrade_module(self):
        module = getattr(self, "_colorgrade", None)
        if module is None:
            spec = importlib.util.spec_from_file_location("playhub_colorgrade_pack", os.path.join(os.path.dirname(__file__), "quick_settings", "colorgrade_pack.py"))
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            self._colorgrade = module
        return module

    def _colorgrade_homes(self):
        homes = []
        try:
            import decky
            homes.append(getattr(decky, "DECKY_USER_HOME", None))
        except Exception:
            pass
        return homes + [os.environ.get("USERPROFILE"), os.path.expanduser("~")]

    async def get_colorgrade_pack(self, force=False):
        # Eternal Core 3.3.9: the Consoles tab's art (the user's own ColorGrade pack, never shipped). Imports the
        # platforms from the user's Downloads zip when missing (or on "Re-import icon pack"), then answers the logos.
        try:
            module = self._colorgrade_module()
            answer = await asyncio.to_thread(module.ensure_and_read, _user_appdata(), self._colorgrade_homes(), bool(force))
            summary = (answer.get("ok"), len(answer.get("slugs", [])), len(answer.get("logos", {})), (answer.get("import") or {}).get("reason"), tuple(answer.get("errors", [])[:3]))
            if summary != getattr(self, "_colorgrade_logged", None):
                self._colorgrade_logged = summary
                logging.info("Core Consoles icon pack: ok=%s slugs=%d logos=%d import=%s errors=%s", *summary)
            return answer
        except Exception:
            logging.exception("Core Consoles icon pack unavailable")
            return {"ok": False, "slugs": [], "logos": {}, "families": {}, "errors": ["failed"]}

    async def get_colorgrade_hero(self, slug=""):
        # Eternal Core 3.3.10: one console's ColorGrade hero for the Consoles page (one file per call: heroes are megabytes).
        try:
            module = self._colorgrade_module()
            return await asyncio.to_thread(module.read_hero, module.pack_folder(_user_appdata()), slug)
        except Exception:
            logging.exception("Core Consoles hero unavailable")
            return {"ok": False, "slug": "", "url": None, "error": "failed"}

    async def get_core_icons(self):
        # Core UI's Library icons (the user's own set); an absent folder is the normal case.
        try:
            answer = await asyncio.to_thread(_core_icon_set, _core_icon_folder())
            summary = (answer.get("ok"), answer.get("folder"), len(answer.get("tabs", {})), len(answer.get("collections", {})), len(answer.get("keys", {})), tuple(answer.get("errors", [])[:5]))
            if summary != getattr(self, "_core_icons_logged", None):
                self._core_icons_logged = summary
                logging.info("Core UI icons: ok=%s folder=%s tabs=%d collections=%d keys=%d errors=%s", *summary)
            return answer
        except Exception:
            logging.exception("Core UI icons unavailable")
            return {"ok": False, "tabs": {}, "collections": {}, "keys": {}, "errors": ["failed"]}

    async def save_core_ui_snapshot(self, text):
        # 3.3.11: the Core UI snapshot, to %APPDATA%\GamingMode\diagnostics\core-ui-snapshot-YYYYMMDD-HHMMSS.json (last 20 kept).
        try:
            store = await asyncio.to_thread(self._store_probe)
            answer = await asyncio.to_thread(_save_core_ui_snapshot, text, None, None, None, None, store)
            if answer.get("ok"):
                logging.info("Core UI snapshot saved: %s (%s bytes)", answer.get("path"), answer.get("bytes"))
                if "logs" in answer:
                    logging.info("Core logs bundle: %s", answer.get("logs") or answer.get("logsError"))
                # 3.3.15: a snapshot saved by hand also gets the screen's own pixels (a PNG beside the JSON). A failure
                # there never fails the snapshot.
                # 3.4.26 (AN9): the game overlay's snapshot also gets one (the overlay's own pixels over the game).
                if "logs" in answer or answer.get("variant") == _CORE_UI_SNAPSHOT_INGAME:
                    name = _core_ui_screenshot_name(answer.get("path"))
                    shot = await asyncio.to_thread(self._native_session_post, "/diagnostics/screenshot", {"name": name}, None, timeout=8, maximum=4096) if name else {}
                    answer["screenshot"] = shot.get("path") if isinstance(shot, dict) and shot.get("ok") else None
                    answer["screenshotError"] = None if answer["screenshot"] else (shot.get("reason") if isinstance(shot, dict) else None) or "no_agent"
                    logging.info("Core UI screenshot: %s", answer["screenshot"] or answer["screenshotError"])
            else:
                logging.warning("Core UI snapshot not saved: %s", answer.get("error"))
            return answer
        except Exception:
            logging.exception("Core UI snapshot failed")
            return {"ok": False, "error": "failed"}

    # UI Tour (quick_settings/ui_tour.py, src/coreUiTour.ts, docs/eternal/CORE-UI.md "UI Tour"): one folder per run in
    # %APPDATA%\GamingMode\diagnostics, a snapshot JSON and the agent's screenshot per page, index.json at the end with
    # each page compared to the previous run. The pages of a run are kept here until it finishes.
    def _ui_tour_module(self):
        module = getattr(self, "_ui_tour", None)
        if module is None:
            spec = importlib.util.spec_from_file_location("playhub_ui_tour", os.path.join(os.path.dirname(__file__), "quick_settings", "ui_tour.py"))
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            self._ui_tour = module
        return module

    def _ui_tour_diagnostics(self):
        path = _core_ui_snapshot_path()
        return os.path.dirname(path) if path else ""

    def _ui_tour_version(self):
        """Core's version (EternalRelease.Version): the agent's own answer first (POST /diagnostics/version), then its
        Health answer's core-update row (3.3.17's only source: the row carries it under `data`, which the first parser
        missed, so every folder said 0.0.0), else 0.0.0."""
        tour = self._ui_tour_module()
        version = tour.version_from_agent(self._native_session_post("/diagnostics/version", {}, None, timeout=4, maximum=4096))
        if version:
            return version
        return tour.version_from_health(self._agent_local("GET", "/health/report", timeout=10, maximum=1048576)) or "0.0.0"

    def _ui_tour_start_sync(self):
        tour = self._ui_tour_module()
        diagnostics = self._ui_tour_diagnostics()
        if not diagnostics:
            return {"ok": False, "error": "no_appdata"}
        tour.close_interrupted(diagnostics)
        version = self._ui_tour_version()
        run = tour.start_run(diagnostics, version)
        started = time.strftime("%Y-%m-%dT%H:%M:%S")
        state = tour.new_progress(version, started)
        tour.write_progress(diagnostics, run, state)
        self._ui_tour_runs = {run: {"version": version, "pages": state["pages"], "started": started, "progress": state}}
        return {"ok": True, "run": run, "version": version, "folder": os.path.join(diagnostics, run)}

    # Before each step the frontend records it (number, key, title) in the run's progress.json, so a reload of Steam's
    # interface on that step is found at the next start (ui_tour_recover).
    def _ui_tour_step_sync(self, run, index, key, title):
        tour = self._ui_tour_module()
        state = (getattr(self, "_ui_tour_runs", None) or {}).get(run)
        diagnostics = self._ui_tour_diagnostics()
        if state is None or not diagnostics:
            return {"ok": False, "error": "no_run"}
        tour.begin_step(state["progress"], index, key, title)
        tour.write_progress(diagnostics, run, state["progress"])
        return {"ok": True}

    async def ui_tour_step(self, run, index, key="", title=""):
        try:
            return await asyncio.to_thread(self._ui_tour_step_sync, str(run or ""), int(index), str(key or ""), str(title or ""))
        except Exception:
            logging.exception("UI Tour step not recorded")
            return {"ok": False, "error": "failed"}

    async def ui_tour_recover(self):
        # At Core's start: a run left "running" (Steam's interface reloaded during it) is closed and offered to resume.
        try:
            tour = self._ui_tour_module()
            diagnostics = self._ui_tour_diagnostics()
            if not diagnostics:
                return {"pending": False}
            answer = await asyncio.to_thread(tour.recover, diagnostics)
            if not answer:
                return {"pending": False}
            if answer.get("fresh"):
                self._ui_tour_runs = {}
                logging.warning("UI Tour %s: Steam's interface reloaded on step %s (%s); index written, resume offered", answer.get("run"), answer.get("index"), answer.get("key"))
            return answer
        except Exception:
            logging.exception("UI Tour recovery failed")
            return {"pending": False}

    def _ui_tour_resume_sync(self, run):
        tour = self._ui_tour_module()
        diagnostics = self._ui_tour_diagnostics()
        if not diagnostics or not tour.TOUR_FOLDER.match(run):
            return {"ok": False, "error": "bad_run"}
        reopened = tour.resume(diagnostics, run)
        if not reopened:
            return {"ok": False, "error": "not_resumable"}
        state = reopened["state"]
        self._ui_tour_runs = {run: {"version": state.get("version") or "0.0.0", "pages": state["pages"], "started": state.get("started"), "progress": state}}
        return {"ok": True, "run": run, "version": state.get("version"), "folder": os.path.join(diagnostics, run), "after": reopened["after"], "keys": reopened["keys"]}

    async def ui_tour_resume(self, run):
        try:
            answer = await asyncio.to_thread(self._ui_tour_resume_sync, str(run or ""))
            logging.info("UI Tour resumed: %s after step %s", run, answer.get("after") if answer.get("ok") else answer.get("error"))
            return answer
        except Exception:
            logging.exception("UI Tour could not resume")
            return {"ok": False, "error": "failed"}

    async def ui_tour_start(self):
        try:
            answer = await asyncio.to_thread(self._ui_tour_start_sync)
            logging.info("UI Tour started: %s", answer.get("run") or answer.get("error"))
            return answer
        except Exception:
            logging.exception("UI Tour could not start")
            return {"ok": False, "error": "failed"}

    def _ui_tour_screenshot(self, diagnostics, run, stem, probes=""):
        """The page's screenshot through the agent (run folder and grey picture); an agent older than the tour refuses
        the folder, so the snapshot's own name is used and the file moved into the run. Never fails the page.
        3.5.7 (HDR palette): `probes` ("id:x,y,w,h|..."): the agent also answers each rectangle's median colour, kept in
        self._ui_tour_probe_samples for the page."""
        query = {"name": stem + ".png", "folder": run, "thumb": "1"}
        if probes:
            query["probes"] = probes
        self._ui_tour_probe_samples = []
        shot = self._native_session_post("/diagnostics/screenshot", query, None, timeout=10, maximum=16384)
        if isinstance(shot, dict) and shot.get("ok"):
            self._ui_tour_probe_samples = self._ui_tour_module().clean_samples(shot) if probes else []
            return stem + ".png", shot.get("thumb") if isinstance(shot.get("thumb"), str) else None, None
        legacy = _core_ui_snapshot_stamped(os.path.join(diagnostics, "core-ui-snapshot.json"))
        name = _core_ui_screenshot_name(legacy)
        shot = self._native_session_post("/diagnostics/screenshot", {"name": name}, None, timeout=10, maximum=4096) if name else {}
        if isinstance(shot, dict) and shot.get("ok"):
            try:
                os.replace(os.path.join(diagnostics, name), os.path.join(diagnostics, run, stem + ".png"))
                return stem + ".png", None, None
            except OSError as error:
                return None, None, "screenshot not moved: " + str(error)[:80]
        reason = shot.get("reason") if isinstance(shot, dict) else None
        return None, None, "screenshot: " + str(reason or "no agent")

    def _ui_tour_page_sync(self, run, index, key, title, route, snapshot, failure, warning=None, skipped=None):
        tour = self._ui_tour_module()
        state = (getattr(self, "_ui_tour_runs", None) or {}).get(run)
        diagnostics = self._ui_tour_diagnostics()
        if state is None or not diagnostics:
            return {"ok": False, "error": "no_run"}
        if len(state["pages"]) >= tour.PAGES_MAX:
            return {"ok": False, "error": "too_many_pages"}
        entry = tour.save_page(diagnostics, run, index, key, title, route, snapshot, failure, warning, skipped)
        if not entry.get("ok"):
            return entry
        # 3.4.3: a skipped page (not on Core's rail) gets no screenshot: what is on screen is not that page.
        png, thumb, problem = (None, None, None) if entry.get("skipped") else self._ui_tour_screenshot(diagnostics, run, tour.page_stem(index, key), tour.probe_query(entry.get("probe")))
        entry["png"], entry["thumb"] = png, thumb
        # 3.5.7 (HDR palette): the colours the screenshot answered for the page's probes (Play, the in-game swatch).
        if isinstance(entry.get("probe"), dict):
            entry["probe"]["samples"] = list(getattr(self, "_ui_tour_probe_samples", None) or [])
        entry["screenshotError"] = problem
        state["pages"].append(entry)
        if state.get("progress") is not None:
            tour.write_progress(diagnostics, run, state["progress"])
        return {"ok": True, "key": key, "json": entry.get("json"), "png": png, "screenshotError": problem, "failure": entry.get("failure"), "warning": entry.get("warning"), "skipped": entry.get("skipped")}

    async def ui_tour_page(self, run, index, key, title="", route="", snapshot="", failure=None, warning=None, skipped=None):
        try:
            return await asyncio.to_thread(self._ui_tour_page_sync, str(run or ""), int(index), str(key or ""), str(title or ""), str(route or ""),
                                           snapshot if isinstance(snapshot, str) else "", str(failure) if failure else None, str(warning) if warning else None,
                                           str(skipped) if skipped else None)
        except Exception:
            logging.exception("UI Tour page not saved")
            return {"ok": False, "error": "failed"}

    def _ui_tour_finish_sync(self, run, cancelled, load_cost=None, hdr=None):
        tour = self._ui_tour_module()
        state = (getattr(self, "_ui_tour_runs", None) or {}).get(run)
        diagnostics = self._ui_tour_diagnostics()
        if state is None or not diagnostics:
            return {"ok": False, "error": "no_run"}
        answer = tour.finish_run(diagnostics, run, state["version"], state["pages"], cancelled=cancelled, started=state.get("started"),
                                 load_cost=load_cost if isinstance(load_cost, dict) else None, hdr=hdr if isinstance(hdr, dict) else None)
        self._ui_tour_runs = {}
        return answer

    async def ui_tour_finish(self, run, cancelled=False, load_cost=None, hdr=None):
        try:
            answer = await asyncio.to_thread(self._ui_tour_finish_sync, str(run or ""), cancelled is True, load_cost, hdr)
            if answer.get("playColour"):
                logging.info("UI Tour %s", answer.get("playColour"))
            logging.info("UI Tour finished: %s %s (cancelled=%s, pruned=%s)", answer.get("run") or answer.get("error"), answer.get("counts"), answer.get("cancelled"), answer.get("pruned"))
            return answer
        except Exception:
            logging.exception("UI Tour could not finish")
            return {"ok": False, "error": "failed"}

    # 3.4.2 (src/coreUpdatePrompt.ts): after Core updated itself, once per version, a notice offers the UI Tour.
    def _ui_tour_update_prompt_sync(self):
        diagnostics = self._ui_tour_diagnostics()
        if not diagnostics:
            return {"prompt": False}
        return self._ui_tour_module().update_prompt(diagnostics, self._ui_tour_version())

    async def ui_tour_update_prompt(self):
        try:
            answer = await asyncio.to_thread(self._ui_tour_update_prompt_sync)
            if answer.get("prompt"):
                logging.info("Core updated from %s to %s: the UI Tour is offered once", answer.get("previous"), answer.get("version"))
            return answer
        except Exception:
            logging.exception("UI Tour update prompt failed")
            return {"prompt": False}

    async def ui_tour_open_folder(self, run):
        # Explorer on the run's folder (Windows only; the name is checked, the path is always inside diagnostics).
        try:
            tour = self._ui_tour_module()
            diagnostics = self._ui_tour_diagnostics()
            name = str(run or "")
            if not diagnostics or not tour.TOUR_FOLDER.match(name):
                return {"ok": False, "error": "bad_run"}
            folder = os.path.join(diagnostics, name)
            if not os.path.isdir(folder) or not hasattr(os, "startfile"):
                return {"ok": False, "error": "unavailable"}
            await asyncio.to_thread(os.startfile, folder)
            return {"ok": True}
        except Exception:
            logging.exception("UI Tour folder not opened")
            return {"ok": False, "error": "failed"}

    async def core_ui_legacy_themes(self, action):
        # 3.3.4: CSS Loader's legacy Core themes off while Core UI is on, back on (only those) when it is off.
        try:
            answer = await asyncio.to_thread(_core_ui_legacy_themes, action, _css_themes_dir(), _core_ui_legacy_record_path())
            if answer.get("changed") or answer.get("restored"):
                logging.info("Core UI legacy CSS themes %s: changed=%s restored=%s", action, answer.get("changed"), answer.get("restored"))
            return answer
        except Exception:
            logging.exception("Core UI legacy CSS themes failed")
            return {"ok": False, "error": "failed", "changed": [], "restored": []}

    async def get_home_news(self, locale="en"):
        if self._home_news is None:
            raise RuntimeError("News unavailable; see Playhub log")
        return await asyncio.to_thread(self._home_news.get, locale)

    def _save_display_recovery(self, record=None):
        os.makedirs(self._settings_dir, exist_ok=True)
        temporary = self._display_journal + ".tmp"
        with open(temporary, "w", encoding="utf-8") as handle:
            json.dump(record if record is not None else self._display_pending, handle)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, self._display_journal)

    def _complete_display(self, token, kept):
        result = {"ok": True, "terminal": True, "kept": kept,
                  "expired": bool(self._display_pending.get("expired"))}
        # Commit the decision before releasing ownership. Startup never undoes a
        # confirmed transaction, even if the renderer lost the RPC response.
        self._save_display_recovery({"state": "completed", "token": token, "result": result})
        if self._display_timer:
            self._display_timer.cancel()
        self._display_timer = None
        self._display_pending = None
        self._display_results[token] = result
        while len(self._display_results) > 16:
            del self._display_results[next(iter(self._display_results))]
        return result

    def _arm_display_timer(self, seconds, token):
        if self._display_timer:
            self._display_timer.cancel()
        if not self._display_stopping:
            self._display_timer = threading.Timer(seconds, self._revert_display, args=(token,))
            self._display_timer.daemon = True
            self._display_timer.start()

    @staticmethod
    def _valid_display_mode(mode):
        return isinstance(mode, dict) and all(type(mode.get(k)) is int and mode[k] > 0
                                              for k in ("width", "height", "hz"))

    def _recover_display_sync(self):
        with self._display_lock:
            if self._display_recovered:
                return
            self._display_recovered = True
            try:
                with open(self._display_journal, encoding="utf-8") as handle:
                    pending = json.load(handle)
                if not isinstance(pending, dict) or not isinstance(pending.get("token"), str) or not pending["token"]:
                    raise ValueError("Invalid display recovery record")
                if pending.get("state") == "completed":
                    result = pending.get("result", {})
                    if not isinstance(result, dict) or result.get("ok") is not True or result.get("terminal") is not True or type(result.get("kept")) is not bool:
                        raise ValueError("Invalid display recovery result")
                    self._display_results[pending["token"]] = result
                    return
                previous = pending.get("previous")
                if pending.get("kind") == "display":
                    valid = (self._valid_display_mode(previous) and isinstance(pending.get("device"), str)
                             and bool(pending["device"]) and (not pending.get("persistence_attempted")
                             or self._valid_display_mode(pending.get("registered"))))
                else:
                    valid = (pending.get("kind") == "hdr" and isinstance(previous, dict) and bool(previous)
                             and all(isinstance(k, str) and k and type(v) is bool for k, v in previous.items()))
                if (not valid or pending.get("state") not in ("applying", "previewing", "confirming", "reverting", "recovery_required")
                        or type(pending.get("retries", 0)) is not int or pending.get("retries", 0) < 0):
                    raise ValueError("Invalid display recovery snapshot")
                self._display_pending = pending
                self._revert_display(pending["token"])
            except FileNotFoundError:
                pass
            except (ValueError, TypeError) as error:
                # Un journal incoerente e' esattamente quello che resta dopo uno
                # spegnimento forzato a meta' scrittura. Bloccare per sempre ogni
                # cambio schermo e' peggio del difetto: lo si mette da parte, si
                # conserva il motivo e si riparte.
                self._display_recovery_note = str(error)
                self._display_pending = None
                self._quarantine_display_journal()
            except OSError as error:
                self._display_recovery_error = str(error)

    def _quarantine_display_journal(self):
        """Sposta di lato un journal inutilizzabile invece di riprovarlo all'infinito."""
        for attempt in (lambda: os.replace(self._display_journal, self._display_journal + ".corrupt"),
                        lambda: os.remove(self._display_journal)):
            try:
                attempt()
                return
            except OSError:
                continue

    def _revert_display(self, token):
        with self._display_lock:
            pending = self._display_pending
            if not pending or pending["token"] != token:
                return self._display_results.get(token, {"ok": False, "terminal": False, "expired": True})
            if self._display_timer:
                self._display_timer.cancel()
                self._display_timer = None
            previous = pending["previous"]
            if pending["state"] == "previewing" and time.monotonic() >= pending.get("deadline", 0):
                pending["expired"] = True
            pending["state"] = "reverting"
            try:
                if pending["kind"] == "hdr":
                    _runtime._set_advanced_color_states(states=previous)
                    verified, hdr = _runtime._wait_for_hdr_states(previous)
                    result = {"ok": verified, "hdr": hdr}
                else:
                    registry_ok = True
                    if pending.get("persistence_attempted"):
                        mode = pending["registered"]
                        registry_ok = _runtime._set_display_mode_sync(mode["width"], mode["height"], mode["hz"], True, pending["device"]).get("ok", False)
                        registry_ok = registry_ok and _runtime._get_registered_display_mode_sync(pending["device"]) == mode
                    result = _runtime._set_display_mode_sync(previous["width"], previous["height"], previous["hz"], False, pending.get("device"))
                    actual = _runtime._get_display_status_sync(pending["device"]).get("current")
                    result["ok"] = bool(result.get("ok") and registry_ok and actual == previous)
                if result.get("ok"):
                    return {**result, **self._complete_display(token, False)}
            except Exception as error:
                result = {"ok": False, "message": str(error)}
            pending["state"] = "recovery_required"
            pending["retries"] = pending.get("retries", 0) + 1
            try:
                self._save_display_recovery()
            except OSError as error:
                result["message"] = str(error)
            if pending["retries"] <= _DISPLAY_RECOVERY_ATTEMPTS:
                self._arm_display_timer(2 if pending["retries"] <= 3 else 30, token)
            return {**result, "ok": False, "terminal": False, "state": "recovery_required",
                    "token": token, "attempts": pending["retries"],
                    "exhausted": pending["retries"] > _DISPLAY_RECOVERY_ATTEMPTS}

    def _hdr_write_allowed(self):
        """Require a real readable HDR target; no persistent development opt-in."""
        try:
            status = _runtime._get_hdr_status_sync()
            targets = [target for target in status.get("targets", []) if target.get("supported")]
            return bool(status.get("real_state") and status.get("available") and targets
                        and all(not target.get("force_disabled") for target in targets))
        except Exception:
            return False

    def _begin_display_change(self, request):
        with self._display_lock:
            if self._display_stopping:
                return {"ok": False, "state": "stopping"}
            self._recover_display_sync()
            if self._display_recovery_error:
                return {"ok": False, "state": "recovery_required", "message": self._display_recovery_error}
            pending = self._display_pending
            if pending:
                if pending.get("retries", 0) > _DISPLAY_RECOVERY_ATTEMPTS:
                    # Il ripristino ha smesso di provarci: tenere bloccato l'utente non
                    # ripara niente e gli toglie l'unico modo di rimettere a posto lo schermo.
                    self._display_recovery_note = "display_recovery_exhausted"
                    self._display_pending = None
                    self._quarantine_display_journal()
                else:
                    return {"ok": False, "busy": True}
            logging.info("Playhub display begin request=%s", request)
            kind = request.get("kind")
            device = None
            if kind not in ("hdr", "display"):
                raise ValueError("Invalid display change")
            if kind == "hdr":
                if type(request.get("enabled")) is not bool:
                    raise ValueError("Invalid HDR value")
                if not self._hdr_write_allowed():
                    return {"ok": False, "code": "hdr_write_disabled",
                            "message": "Windows does not expose an available, readable HDR display."}
                status = _runtime._get_hdr_status_sync()
                if not status.get("available"):
                    return {"ok": False, "unavailable": True}
                previous = _runtime._hdr_target_states(status)
                if not previous:
                    return {"ok": False, "unavailable": True}
                desired = {key: request["enabled"] for key in previous}
            else:
                device = _runtime._primary_display_name()
                if not device:
                    return {"ok": False, "unavailable": True}
                previous = _runtime._get_display_status_sync(device).get("current")
                if not self._valid_display_mode(previous):
                    return {"ok": False, "unavailable": True}
                desired = {key: request.get(key, previous[key]) for key in ("width", "height", "hz")}
                if not self._valid_display_mode(desired):
                    raise ValueError("Invalid display mode")
                # A resolution-only request carries the current refresh rate and a
                # refresh-only request the current resolution. Windows rejects the
                # pair outright when the panel has no such mode, which used to look
                # like "the dropdown does nothing".
                resolved, message, code = _runtime._resolve_display_mode_sync(desired, device)
                if not self._valid_display_mode(resolved):
                    return {"ok": False, "code": code or "display_mode_unsupported",
                            "message": message or "The display does not support the requested mode."}
                desired = resolved
                registered = _runtime._get_registered_display_mode_sync(device)
                if not self._valid_display_mode(registered):
                    return {"ok": False, "unavailable": True}
            token = uuid.uuid4().hex
            self._display_pending = {"token": token, "kind": kind, "previous": previous, "desired": desired,
                                     "device": device, "state": "applying"}
            if kind == "display":
                self._display_pending["registered"] = registered
            try:
                self._save_display_recovery()
            except OSError as error:
                self._display_pending = None
                return {"ok": False, "message": str(error)}
            try:
                if kind == "hdr":
                    write = _runtime._set_advanced_color_states(states=desired)
                    verified, hdr = _runtime._wait_for_hdr_states(desired)
                    # Every target accepted the write: the sink is still bringing
                    # the link back up. Reverting now would renegotiate on top of
                    # a renegotiation and strand the panel on "no signal"; the
                    # confirmation timer is what undoes a change nobody can see.
                    accepted = bool(write.get("all_accepted"))
                    result = {"ok": verified or accepted, "verified": verified,
                              "write": write, "hdr": hdr}
                    if not result["ok"]:
                        result["message"] = write.get("message") or "Windows rejected the HDR request."
                else:
                    result = _runtime._set_display_mode_sync(desired["width"], desired["height"], desired["hz"], False, device)
                    result["ok"] = bool(result.get("ok") and _runtime._get_display_status_sync(device).get("current") == desired)
                if not result.get("ok"):
                    return {"ok": False, "code": "display_change_rejected",
                            "message": result.get("message", ""),
                            "rollback": self._revert_display(token)}
            except Exception as error:
                return {"ok": False, "message": str(error), "rollback": self._revert_display(token)}
            # The rollback belongs to the backend, not the renderer showing the dialog.
            preview_seconds = 30 if kind == "hdr" else 15
            expires = time.time() + preview_seconds
            self._display_pending["expires"] = expires
            self._display_pending["deadline"] = time.monotonic() + preview_seconds
            self._display_pending["state"] = "previewing"
            try:
                self._save_display_recovery()
                self._arm_display_timer(preview_seconds, token)
            except Exception as error:
                return {"ok": False, "message": str(error), "rollback": self._revert_display(token)}
            return {"ok": True, "token": token, "expiresAt": expires * 1000, "secondsRemaining": preview_seconds, "result": result}

    async def begin_display_change(self, request):
        if not isinstance(request, dict):
            raise ValueError("Invalid display request")
        return await asyncio.get_running_loop().run_in_executor(None, self._begin_display_change, request)

    def _finish_display_change(self, request):
        if not isinstance(request, dict) or not isinstance(request.get("token"), str) or type(request.get("keep")) is not bool:
            raise ValueError("Invalid display confirmation")
        self._recover_display_sync()
        token = request.get("token")
        logging.info("Playhub display confirmation token=%s keep=%s", token, request.get("keep"))
        if not request.get("keep"):
            return self._revert_display(token)
        with self._display_lock:
            pending = self._display_pending
            if not pending or pending["token"] != token:
                return self._display_results.get(token, {"ok": False, "terminal": False, "expired": True})
            if pending["state"] != "previewing" or time.monotonic() >= pending.get("deadline", 0):
                pending["expired"] = True
                return self._revert_display(token)
            pending["state"] = "confirming"
            try:
                mode = pending["desired"]
                if pending["kind"] == "display":
                    if _runtime._get_display_status_sync(pending["device"]).get("current") != mode:
                        return self._revert_display(token)
                    pending["persistence_attempted"] = True
                    self._save_display_recovery()
                    result = _runtime._set_display_mode_sync(mode["width"], mode["height"], mode["hz"], True, pending["device"])
                    verified = (result.get("ok") and _runtime._get_display_status_sync(pending["device"]).get("current") == mode
                                and _runtime._get_registered_display_mode_sync(pending["device"]) == mode)
                else:
                    verified, _ = _runtime._wait_for_hdr_states(mode)
                if not verified:
                    return self._revert_display(token)
                return self._complete_display(token, True)
            except Exception as error:
                return {**self._revert_display(token), "message": str(error)}

    async def finish_display_change(self, request):
        return await asyncio.get_running_loop().run_in_executor(None, self._finish_display_change, request)

    def _get_display_change_sync(self, token=None):
        with self._display_lock:
            self._recover_display_sync()
            if self._display_recovery_error:
                return {"state": "recovery_required", "message": self._display_recovery_error}
            if token and token in self._display_results:
                return {"state": "completed", "token": token, **self._display_results[token]}
            pending = self._display_pending
            if not pending:
                return {"state": "idle"}
            return {"state": pending["state"], "token": pending["token"],
                    "secondsRemaining": max(0, pending.get("deadline", 0) - time.monotonic())}

    async def get_display_change(self, request=None):
        token = request.get("token") if isinstance(request, dict) else None
        if token is not None and not isinstance(token, str):
            raise ValueError("Invalid display token")
        return await asyncio.get_running_loop().run_in_executor(None, self._get_display_change_sync, token)

    # Public legacy RPCs must not bypass the preview/confirmation coordinator.
    async def set_display_mode(self, request):
        return {"ok": False, "code": "display_transaction_required"}

    async def set_refresh_rate(self, request):
        return {"ok": False, "code": "display_transaction_required"}

    async def set_hdr_enabled(self, request):
        return {"ok": False, "code": "display_transaction_required"}

    async def dump_display_diagnostics(self, request=None):
        """Fotografia di SOLA LETTURA del sottosistema schermo, scritta su file.

        Nessuna scrittura all'hardware. Serve a sostituire le ipotesi con i fatti
        dopo la perdita di segnale: quanti percorsi attivi ci sono, quali target
        dichiarano il colore avanzato, cosa risponde ognuno e cosa avremmo scritto.
        """
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(None, self._dump_display_diagnostics_sync)

    def _dump_display_diagnostics_sync(self):
        report = {"schema_version": 1, "written_at": time.time(), "hardware_written": False}
        for name, probe in (
            ("hdr_status", lambda: _runtime._get_hdr_status_sync()),
            ("primary_display", lambda: _runtime._primary_display_name()),
        ):
            try:
                report[name] = probe()
            except Exception as error:
                report[name] = {"error": "%s: %s" % (type(error).__name__, error)}
        try:
            device = report.get("primary_display")
            report["display_status"] = _runtime._get_display_status_sync(device) if device else None
            report["registered_mode"] = _runtime._get_registered_display_mode_sync(device) if device else None
            report["modes"] = _runtime._enum_display_modes(device) if device else None
        except Exception as error:
            report["display_status_error"] = "%s: %s" % (type(error).__name__, error)
        # I bersagli su cui una scrittura HDR andrebbe davvero: se sono piu' del
        # pannello acceso, e' li' che si perde il segnale.
        try:
            report["hdr_write_targets"] = _runtime._hdr_target_states(report.get("hdr_status") or {})
        except Exception as error:
            report["hdr_write_targets_error"] = "%s: %s" % (type(error).__name__, error)
        report["hdr_write_enabled"] = self._hdr_write_allowed()
        report["recovery_note"] = self._display_recovery_note
        report["recovery_error"] = self._display_recovery_error
        path = os.path.join(self._settings_dir, "display-diagnostics.json")
        try:
            with open(path, "w", encoding="utf-8") as handle:
                json.dump(report, handle, indent=2, default=str)
        except OSError as error:
            return {"ok": False, "message": "%s: %s" % (type(error).__name__, error), "report": report}
        return {"ok": True, "path": path, "report": report}

    async def _main(self):
        logging.getLogger(__name__).info("Playhub backend starting pid=%s", os.getpid())
        await asyncio.get_running_loop().run_in_executor(None, self._recover_display_sync)
        logging.getLogger(__name__).info("Playhub display recovery checked pid=%s pending=%s error=%s",
                                       os.getpid(), bool(self._display_pending), bool(self._display_recovery_error))
        self._topbar_date_stopping = False
        # 3.5.8: Lossless Scaling never scales with no game running (core_game_settings.ls_no_game_verdict).
        try:
            self._ls_guard_loop()
        except Exception:
            logging.exception("Core Lossless Scaling guard start failed")
        self._topbar_date_task = asyncio.create_task(self._topbar_date_loop())
        self._topbar_mic_task = asyncio.create_task(self._topbar_mic_loop())
        # 3.3.15: the Store theme keeps its last state (off by default) until the frontend sends the current one.
        try:
            injector = self._store_theme_injector()
            if injector is not None and await asyncio.to_thread(self._store_theme.load_enabled, self._store_theme_path()):
                injector.set_enabled(True)
        except Exception:
            logging.exception("Core store theme start failed")
        await super()._main()

    def _install_circles_screensaver(self):
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as key:
                root = winreg.QueryValueEx(key, "SteamPath")[0]
            target = os.path.join(root, "config", "uioverrides", "screensavers", "playhub-circles")
            os.makedirs(target, exist_ok=True)
            self._screensaver_asset_dir = target
            # Mark IV form: the saver's logic, the brand marks (generated) and Core's display face beside the page.
            for name in ("index.html", "logic.js", "marks.js", "main.js", "core-display.woff"):
                source = os.path.join(os.path.dirname(__file__), "screensaver", name)
                temporary = os.path.join(target, name + ".tmp")
                shutil.copyfile(source, temporary)
                os.replace(temporary, os.path.join(target, name))
            return {"ok": True}
        except Exception as error:
            logging.warning("Playhub Circles registration failed: %s", error)
            return {"ok": False, "error": str(error)}

    async def install_circles_screensaver(self):
        return await asyncio.to_thread(self._install_circles_screensaver)

    async def cache_circles_font(self, data: str, appid: int = 0):
        return await asyncio.to_thread(self._cache_circles_font, data, appid)

    def _cache_circles_font(self, data, appid=0):
        try:
            if not isinstance(data, str) or len(data) > 3000000:
                return {"ok": False}
            raw = base64.b64decode(data, validate=True)
            appid = int(appid)
            if appid:
                if not 0 < appid < 2**32 or raw[:4] != b"RIFF" or raw[8:12] != b"WEBP" or len(raw) > 500000:
                    return {"ok": False}
                name = f"logo-{appid}.webp"
            else:
                if raw[:4] not in (b"\x00\x01\x00\x00", b"OTTO", b"wOFF", b"wOF2"):
                    return {"ok": False}
                name = "steam-ui-font.ttf"
            target = getattr(self, "_screensaver_asset_dir", None)
            if not target:
                return {"ok": False}
            destination = os.path.join(target, name)
            temporary = destination + ".tmp"
            with open(temporary, "wb") as file:
                file.write(raw)
            os.replace(temporary, destination)
            return {"ok": True, "path": name}
        except (ValueError, TypeError, OSError):
            return {"ok": False}

    async def sync_circles_screensaver(self, state):
        return await asyncio.to_thread(self._sync_circles_screensaver, state)

    def _sync_circles_screensaver(self, state):
        if not isinstance(state, dict) or len(json.dumps(state)) > 16000:
            return {"ok": False}
        # 3.4.6: the screensaver's weather line from Core's own weather once it has a place (the frontend still sends the
        # Weather plugin's reading for the time before that).
        owns, reading = self._core_weather_topbar()
        if owns:
            state = dict(state, weatherIcon=(reading or {}).get("icon", ""), weatherTemp=(reading or {}).get("temp", ""), weatherText="")
        # Target only the registered native screensaver, never other browser pages.
        with urllib.request.urlopen("http://127.0.0.1:8080/json", timeout=3) as response:
            targets = json.loads(response.read().decode("utf-8"))
        script = "window.__playhubCircles?.update(" + json.dumps(state) + ")"
        for target in targets:
            if urllib.parse.urlparse(target.get("url", "")).hostname == "uioverride-playhub-circles.steamscreensavers.host" and target.get("webSocketDebuggerUrl"):
                self._eval_date_target(target["webSocketDebuggerUrl"], script)
        return {"ok": True}

    # Mark IV form (src/coreBoot.ts, quick_settings/core_boot_cue.py): the agent's boot and wake cue, read only.
    def _core_boot_cue_sync(self):
        spec = importlib.util.spec_from_file_location("core_boot_cue", os.path.join(os.path.dirname(__file__), "quick_settings", "core_boot_cue.py"))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        for base in _user_appdata_candidates():
            cue = module.read_cue(os.path.join(base, "GamingMode"), int(time.time() * 1000))
            if cue:
                return cue
        return None

    async def core_boot_cue(self):
        try:
            return {"ok": True, "cue": await asyncio.to_thread(self._core_boot_cue_sync)}
        except Exception:
            logging.exception("Core boot cue could not be read")
            return {"ok": False, "cue": None}

    # Mark IV form (About in Quick Access > Core > Look): Core's version, as the UI Tour reads it.
    async def core_about(self):
        try:
            version = await asyncio.to_thread(self._ui_tour_version)
            return {"ok": True, "version": version if version and version != "0.0.0" else None}
        except Exception:
            logging.exception("Core version could not be read")
            return {"ok": False, "version": None}

    def _stop_display_sync(self):
        # Wait for an in-flight begin/finish before deciding what needs recovery.
        with self._display_lock:
            self._display_stopping = True
            if self._display_timer:
                self._display_timer.cancel()
                self._display_timer = None
            if self._display_pending:
                self._revert_display(self._display_pending["token"])

    async def _unload(self):
        logging.getLogger(__name__).info("Playhub backend unloading pid=%s", os.getpid())
        Plugin._LS_GUARD["running"] = False
        capabilities = getattr(self, "_device_capabilities", None)
        if capabilities is not None:
            capabilities.close()
        ayaneo3 = getattr(self, "_ayaneo3_controller", None)
        if ayaneo3 is not None:
            await asyncio.to_thread(ayaneo3.dispose)
        gpd_v1 = getattr(self, "_gpd_v1_controller", None)
        if gpd_v1 is not None:
            await asyncio.to_thread(gpd_v1.dispose)
        await asyncio.to_thread(self._execution_profiles.close)
        await asyncio.get_running_loop().run_in_executor(None, self._stop_display_sync)
        self._topbar_date_stopping = True
        if self._topbar_date_task:
            self._topbar_date_task.cancel()
            self._topbar_date_task = None
        await asyncio.to_thread(self._inject_topbar_date, False, "auto", False)
        if self._topbar_mic_task:
            self._topbar_mic_task.cancel()
            self._topbar_mic_task = None
        await asyncio.to_thread(self._inject_topbar_mic, False)
        injector = getattr(self, "_store_theme_live", None)
        if injector is not None:
            injector.stop()
        notify = getattr(self, "_core_notify_live", None)
        if notify is not None:
            notify.stop_volume()
        await super()._unload()
        logging.getLogger(__name__).info("Playhub backend unloaded pid=%s", os.getpid())

    async def _uninstall(self):
        await asyncio.to_thread(self._execution_profiles.close)
        await super()._uninstall()

    async def set_microphone_volume(self, request):
        return await super().set_microphone_volume(request)


    @staticmethod
    def _get_power_status_sync():
        class PowerStatus(ctypes.Structure):
            _fields_ = [("ac", ctypes.c_ubyte), ("flags", ctypes.c_ubyte),
                        ("percent", ctypes.c_ubyte), ("saving", ctypes.c_ubyte),
                        ("remaining", wintypes.DWORD), ("full", wintypes.DWORD)]
        status = PowerStatus()
        if os.name != "nt" or not ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(status)):
            return {"available": False}
        battery = status.flags != 255 and not bool(status.flags & 128)
        # Only a known offline battery without charging/reserved flags can
        # supply this estimate. DWORD -1 means unknown, never zero minutes.
        discharging = battery and status.ac == 0 and not bool(status.flags & 0x78)
        remaining = int(status.remaining) if discharging and status.remaining != 0xffffffff else None
        return {"available": True, "connected": status.ac == 1,
                "source": {0: "battery", 1: "ac"}.get(status.ac),
                "battery": battery, "discharging": discharging,
                "remainingSeconds": remaining,
                "percent": status.percent if status.percent <= 100 else None}

    async def get_power_status(self):
        return self._get_power_status_sync()

    async def get_windows_power_profile(self):
        return await asyncio.to_thread(_runtime._get_windows_power_profile_sync, self._get_power_status_sync)

    async def set_windows_power_profile(self, request):
        return await asyncio.to_thread(_runtime._set_windows_power_profile_sync, self._get_power_status_sync, request)

    async def get_processor_boost(self):
        return await asyncio.to_thread(self._processor_boost.get)

    async def set_processor_boost(self, request):
        return await asyncio.to_thread(self._processor_boost.set, request)

    async def get_handheld_power_mode(self):
        return await asyncio.to_thread(self._handheld_power_mode.get)

    async def set_handheld_power_mode(self, request):
        return await asyncio.to_thread(self._handheld_power_mode.set, request)

    async def get_msi_claw_firmware(self):
        return await asyncio.to_thread(self._msi_claw_firmware.get)

    async def set_msi_claw_charge_limit(self, request):
        return await asyncio.to_thread(self._msi_claw_firmware.set_charge_limit, request)

    async def set_msi_claw_power_mode(self, request):
        return await asyncio.to_thread(self._msi_claw_firmware.set_power_mode, request)

    async def set_msi_claw_power_limits(self, request):
        return await asyncio.to_thread(self._msi_claw_firmware.set_power_limits, request)

    async def get_asus_performance_commands(self):
        return await asyncio.to_thread(self._asus_performance_commands.get)

    async def apply_asus_performance_command(self, request):
        return await asyncio.to_thread(self._asus_performance_commands.apply, request)

    async def get_asus_device_controls(self):
        return await asyncio.to_thread(self._asus_device_controls.get)

    async def get_handheld_tdp(self):
        return await asyncio.to_thread(self._handheld_tdp.get)

    async def set_handheld_tdp(self, request):
        return await asyncio.to_thread(self._handheld_tdp.apply, request)

    async def restore_handheld_tdp(self, request):
        return await asyncio.to_thread(self._handheld_tdp.restore, request)

    async def get_onex_fan_controls(self):
        return await asyncio.to_thread(self._onex_fan.snapshot)

    async def get_lenovo_power_limits(self):
        return await asyncio.to_thread(self._lenovo_tdp.read_current)

    async def get_gpd_v1_controller(self):
        return await asyncio.to_thread(self._gpd_v1_controller.get)

    async def set_gpd_v1_controller(self, request):
        return await asyncio.to_thread(self._gpd_v1_controller.apply, request)

    async def restore_gpd_v1_controller(self, request):
        return await asyncio.to_thread(self._gpd_v1_controller.restore, request)

    async def get_ayaneo3_controller(self):
        return await asyncio.to_thread(self._ayaneo3_controller.get)

    async def set_ayaneo3_controller(self, request):
        return await asyncio.to_thread(self._ayaneo3_controller.apply, request)

    async def restore_ayaneo3_controller(self, request):
        return await asyncio.to_thread(self._ayaneo3_controller.restore, request)

    async def set_lenovo_power_limits(self, request):
        if not isinstance(request, dict) or request.get("confirmed") is not True:
            return {"ok": False, "code": "invalid_request"}
        return await asyncio.to_thread(self._lenovo_tdp.set_limits, request.get("limitsWatts"), request.get("token"), True)

    async def set_lenovo_performance_mode(self, request):
        if not isinstance(request, dict) or request.get("confirmed") is not True:
            return {"ok": False, "code": "invalid_request"}
        return await asyncio.to_thread(self._lenovo_tdp.set_mode, request.get("mode"), request.get("token"), True)

    async def restore_lenovo_power_limits(self, request):
        if not isinstance(request, dict) or request.get("confirmed") is not True:
            return {"ok": False, "code": "invalid_request"}
        return await asyncio.to_thread(self._lenovo_tdp.restore, request.get("token"), True)

    async def set_onex_fan_controls(self, request):
        if not isinstance(request, dict) or request.get("confirmed") is not True or type(request.get("mode")) is not int:
            return {"ok": False, "code": "invalid_request"}
        if request["mode"] == 0:
            return await asyncio.to_thread(self._onex_fan.set_auto, request.get("token"), True)
        if request["mode"] == 1:
            return await asyncio.to_thread(self._onex_fan.set_manual, request.get("percent"), request.get("token"), True)
        return {"ok": False, "code": "invalid_request"}

    async def restore_onex_fan_controls(self, request):
        if not isinstance(request, dict) or request.get("confirmed") is not True:
            return {"ok": False, "code": "invalid_request"}
        return await asyncio.to_thread(self._onex_fan.restore, request.get("token"), True)

    @staticmethod
    def _run_handheld_firmware_command(arguments, timeout):
        # Independent Windows helpers must release Decky's extraction directory.
        try:
            with _runtime._independent_process_dll_directory():
                child = _runtime.subprocess.Popen(arguments, text=True,
                    stdout=_runtime.subprocess.PIPE, stderr=_runtime.subprocess.PIPE,
                    env=_runtime._independent_process_environment(), creationflags=_runtime._NO_WINDOW)
            try:
                output, error = child.communicate(timeout=timeout)
            except _runtime.subprocess.TimeoutExpired:
                child.kill()
                child.communicate()
                return -1, "", "Firmware request timed out."
            return child.returncode, output or "", error or ""
        except OSError:
            return -1, "", "Firmware helper unavailable."

    @staticmethod
    def _read_bios_identity():
        if os.name != "nt":
            return {}
        import winreg
        identity = {}
        try:
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\BIOS") as handle:
                for key, name in (
                    ("manufacturer", "SystemManufacturer"), ("model", "SystemProductName"), ("family", "SystemFamily"), ("version", "SystemVersion"),
                    ("board_manufacturer", "BaseBoardManufacturer"), ("board_model", "BaseBoardProduct"),
                ):
                    try:
                        identity[key] = winreg.QueryValueEx(handle, name)[0]
                    except OSError:
                        pass
        except OSError:
            pass
        return identity

    @staticmethod
    def _read_cim_identity():
        if os.name != "nt":
            return {}
        script = "Get-CimInstance Win32_ComputerSystem -Property Manufacturer,Model,SystemFamily | Select-Object @{n='manufacturer';e={$_.Manufacturer}},@{n='model';e={$_.Model}},@{n='family';e={$_.SystemFamily}} | ConvertTo-Json -Compress"
        try:
            code, output, _ = _runtime._run_cmd([_runtime._powershell_path(), "-NoProfile", "-NonInteractive", "-Command", script], timeout=4)
            result = json.loads(output.lstrip("\ufeff")) if code == 0 else None
            return result if isinstance(result, dict) else {}
        except (OSError, ValueError):
            return {}

    def _get_device_profile_sync(self):
        profile = self._device_profiles.get()
        power = self._get_power_status_sync()
        display = None
        power_mode = False
        if os.name == "nt":
            try:
                mode = _runtime._read_current_devmode()
                if mode and mode.dmPelsWidth > 0 and mode.dmPelsHeight > 0:
                    display = {"width": int(mode.dmPelsWidth), "height": int(mode.dmPelsHeight),
                               "hz": int(mode.dmDisplayFrequency) if mode.dmDisplayFrequency > 1 else None}
            except OSError:
                pass
            power_mode = _runtime._get_windows_power_profile_sync(lambda: power).get("available") is True
        return {**profile, "power": power, "display": display, "powerModeAvailable": power_mode}

    async def get_device_profile(self):
        return await asyncio.to_thread(self._get_device_profile_sync)

    async def get_device_capabilities(self, selection=None):
        return await asyncio.to_thread(self._device_capabilities.get, selection)

    async def get_battery_health(self):
        return await asyncio.to_thread(self._battery_health.get)

    def _set_device_profile_sync(self, profile):
        self._device_profiles.save(profile)
        return self._get_device_profile_sync()

    async def set_device_profile(self, profile):
        return await asyncio.to_thread(self._set_device_profile_sync, profile)

    async def get_device_info(self):
        return await asyncio.get_running_loop().run_in_executor(None, self._get_device_info_sync)

    @staticmethod
    def _get_windows_device_details():
        script = r'''
$ErrorActionPreference = 'Stop'
$result = @{}
try { $result.device_name = (Get-CimInstance Win32_ComputerSystem).Name } catch {}
try { $result.gpu = @((Get-CimInstance Win32_VideoController).Name | Sort-Object -Unique) } catch {}
try { $result.storage_total_bytes = (Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Measure-Object -Property Size -Sum).Sum } catch {}
try { $os = Get-CimInstance Win32_OperatingSystem; $result.windows_edition = $os.Caption; $result.windows_version = $os.Version } catch {}
$result | ConvertTo-Json -Compress
'''
        code, output, _ = _runtime._run_cmd([_runtime._powershell_path(), "-NoProfile", "-NonInteractive", "-Command", script], timeout=15)
        if code != 0:
            return {}
        try:
            raw = json.loads(output.lstrip("\ufeff"))
            if not isinstance(raw, dict):
                return {}
            details = {key: raw[key].strip() for key in ("device_name", "windows_edition", "windows_version")
                       if isinstance(raw.get(key), str) and raw[key].strip()}
            gpus = raw.get("gpu", [])
            if isinstance(gpus, str):
                gpus = [gpus]
            details["gpu"] = list(dict.fromkeys(g.strip() for g in gpus if isinstance(g, str) and g.strip())) if isinstance(gpus, list) else []
            total = raw.get("storage_total_bytes")
            if type(total) in (int, float) and 0 < total < 2 ** 63:
                details["storage_total_bytes"] = int(total)
            return details
        except (ValueError, TypeError, OverflowError):
            return {}

    def _get_device_info_sync(self):
        info = {"os": platform.platform(), "architecture": platform.machine(), "windows_update_available": os.name == "nt"}
        if os.name != "nt":
            return info
        import winreg
        info.update(self._device_profiles.identity())
        try:
            with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0") as handle:
                info["cpu"] = str(winreg.QueryValueEx(handle, "ProcessorNameString")[0]).strip()
        except OSError:
            pass
        class MemoryStatus(ctypes.Structure):
            _fields_ = [("length", wintypes.DWORD), ("load", wintypes.DWORD)] + [
                (name, ctypes.c_ulonglong) for name in ("total", "available", "page_total", "page_available", "virtual_total", "virtual_available", "extended")]
        memory = MemoryStatus()
        memory.length = ctypes.sizeof(memory)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(memory)):
            info["ram"] = round(memory.total / (1024 ** 3), 1)
        info.update(self._get_windows_device_details())
        return info

    def _windows_update_foreground(self, user32=None, kernel32=None, clock=None, sleep=None):
        clock = clock or time.monotonic
        sleep = sleep or time.sleep
        callback_type = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        if user32 is None:
            user32 = ctypes.WinDLL("user32", use_last_error=True)
            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            signatures = [
                (user32, "EnumWindows", [callback_type, wintypes.LPARAM], wintypes.BOOL),
                (user32, "EnumChildWindows", [wintypes.HWND, callback_type, wintypes.LPARAM], wintypes.BOOL),
                (user32, "IsWindowVisible", [wintypes.HWND], wintypes.BOOL),
                (user32, "IsIconic", [wintypes.HWND], wintypes.BOOL),
                (user32, "GetWindowThreadProcessId", [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)], wintypes.DWORD),
                (user32, "GetForegroundWindow", [], wintypes.HWND),
                (user32, "ShowWindowAsync", [wintypes.HWND, ctypes.c_int], wintypes.BOOL),
                (user32, "BringWindowToTop", [wintypes.HWND], wintypes.BOOL),
                (user32, "SetForegroundWindow", [wintypes.HWND], wintypes.BOOL),
                (user32, "SwitchToThisWindow", [wintypes.HWND, wintypes.BOOL], None),
                (user32, "AttachThreadInput", [wintypes.DWORD, wintypes.DWORD, wintypes.BOOL], wintypes.BOOL),
                (user32, "PeekMessageW", [ctypes.POINTER(wintypes.MSG), wintypes.HWND, wintypes.UINT, wintypes.UINT, wintypes.UINT], wintypes.BOOL),
                (kernel32, "GetCurrentThreadId", [], wintypes.DWORD),
                (kernel32, "OpenProcess", [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD], wintypes.HANDLE),
                (kernel32, "QueryFullProcessImageNameW", [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)], wintypes.BOOL),
                (kernel32, "CloseHandle", [wintypes.HANDLE], wintypes.BOOL),
                (kernel32, "GetWindowsDirectoryW", [wintypes.LPWSTR, wintypes.UINT], wintypes.UINT),
            ]
            for dll, name, args, result in signatures:
                function = getattr(dll, name)
                function.argtypes, function.restype = args, result
        windows = ctypes.create_unicode_buffer(32768)
        size = kernel32.GetWindowsDirectoryW(windows, len(windows))
        if not size or size >= len(windows):
            return False
        settings_path = os.path.normcase(os.path.join(windows.value, "ImmersiveControlPanel", "SystemSettings.exe"))
        frame_path = os.path.normcase(os.path.join(windows.value, "System32", "ApplicationFrameHost.exe"))

        def image_path(hwnd):
            pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            handle = kernel32.OpenProcess(0x1000, False, pid.value)
            if not handle:
                return None
            try:
                buffer = ctypes.create_unicode_buffer(32768)
                length = wintypes.DWORD(len(buffer))
                if kernel32.QueryFullProcessImageNameW(handle, 0, buffer, ctypes.byref(length)):
                    return os.path.normcase(buffer.value)
            finally:
                kernel32.CloseHandle(handle)
            return None

        def is_settings(hwnd):
            path = image_path(hwnd)
            if path == settings_path:
                return True
            if path != frame_path:
                return False
            found = []
            @callback_type
            def child(window, _):
                if image_path(window) == settings_path:
                    found.append(window)
                return True
            user32.EnumChildWindows(hwnd, child, 0)
            return bool(found)

        deadline = clock() + 5.0
        while clock() < deadline:
            candidates = []
            @callback_type
            def collect(hwnd, _):
                if user32.IsWindowVisible(hwnd) and is_settings(hwnd):
                    candidates.append(hwnd)
                return True
            user32.EnumWindows(collect, 0)
            for hwnd in candidates:
                # Revalidate after enumeration; never activate a recycled/foreign HWND.
                if not is_settings(hwnd):
                    continue
                if user32.GetForegroundWindow() == hwnd:
                    return True
                if user32.IsIconic(hwnd):
                    user32.ShowWindowAsync(hwnd, 9)
                message = wintypes.MSG()
                user32.PeekMessageW(ctypes.byref(message), None, 0, 0, 0)
                current = kernel32.GetCurrentThreadId()
                threads = {user32.GetWindowThreadProcessId(hwnd, None),
                           user32.GetWindowThreadProcessId(user32.GetForegroundWindow(), None)} - {0, current}
                attached = []
                try:
                    for thread in threads:
                        if user32.AttachThreadInput(current, thread, True):
                            attached.append(thread)
                    if not is_settings(hwnd):
                        continue
                    user32.BringWindowToTop(hwnd)
                    if not is_settings(hwnd):
                        continue
                    user32.SetForegroundWindow(hwnd)
                    if not is_settings(hwnd):
                        continue
                    if user32.GetForegroundWindow() != hwnd:
                        user32.SwitchToThisWindow(hwnd, True)
                    if user32.GetForegroundWindow() == hwnd and is_settings(hwnd):
                        return True
                finally:
                    for thread in reversed(attached):
                        user32.AttachThreadInput(current, thread, False)
            sleep(min(0.2, max(0, deadline - clock())))
        return False

    async def open_windows_update(self):
        if os.name != "nt":
            return {"ok": False, "code": "windows_only"}
        try:
            await asyncio.get_running_loop().run_in_executor(None, os.startfile, "ms-settings:windowsupdate")
        except OSError:
            return {"ok": False, "code": "open_failed"}
        try:
            foreground = await asyncio.get_running_loop().run_in_executor(None, self._windows_update_foreground)
            return {"ok": True} if foreground else {"ok": False, "code": "foreground_failed"}
        except OSError:
            return {"ok": False, "code": "foreground_failed"}

    async def get_panel_preferences(self):
        with self._panel_lock:
            try:
                with open(self._panel_path, encoding="utf-8") as handle:
                    data = json.load(handle)
                return data if isinstance(data, dict) else {}
            except (OSError, ValueError):
                return {}

    async def save_panel_preferences(self, preferences):
        if not isinstance(preferences, dict):
            raise ValueError("Invalid panel preferences")
        allowed = ("home", "store", "audio", "performance", "graphics", "controller", "decky")
        order = list(dict.fromkeys(x for x in preferences.get("order", []) if x in allowed))
        order.extend(x for x in allowed if x not in order)
        hidden = list(dict.fromkeys(x for x in preferences.get("hidden", []) if x in allowed))
        decky_host_enabled = preferences.get("deckyHostEnabled", True) is True
        eligible = [x for x in allowed if x != "decky" or decky_host_enabled]
        if all(x in hidden for x in eligible):
            hidden.remove("home")
        active = preferences.get("active")
        if active not in eligible or active in hidden:
            active = next(x for x in order if x in eligible and x not in hidden)
        collapsed = [x for x in preferences.get("collapsed", []) if isinstance(x, str) and len(x) < 80][:64]
        section_ids = ("topbar-date", "device", "device/details", "news", "daily-history", "measurement",
                       "display", "mixer", "devices", "power", "game", "shaders", "nvidia", "radeon", "lossless", "agent",
                       # 3.3.11: Quick Access > Core's groups (controlCenterState.ts, CORE_GROUPS).
                       "group/sound", "group/display", "group/controller", "group/downloads", "group/look", "group/system",
                       # 3.3.12's sections and groups (they were not saved), and 3.3.13's Power group.
                       "performance-profile", "game-graphics", "group/voice", "group/home-assistant", "group/power")
        requested_sections = preferences.get("expandedSections", [])
        expanded_sections = set(x for x in requested_sections[:64] if isinstance(x, str)) if isinstance(requested_sections, list) else set()
        expanded_sections = [x for x in section_ids if x in expanded_sections]
        date_formats = ("auto", "dd_mm_yyyy", "dd_mm_yy", "yyyy_mm_dd", "dd_month_yyyy",
                        "weekday_dd_month", "weekday_short_dd_month", "month_dd_yyyy",
                        "month_short_dd_yyyy", "iso", "short_numeric")
        date_format = preferences.get("topbarDateFormat", "auto")
        if date_format not in date_formats:
            date_format = "auto"
        data = dict(order=order, hidden=hidden, active=active, collapsed=collapsed, expandedSections=expanded_sections,
                    deckyHostEnabled=decky_host_enabled,
                    topbarDateEnabled=preferences.get("topbarDateEnabled", True) is True,
                    topbarDateFormat=date_format, topbarClockLeft=preferences.get("topbarClockLeft", False) is True,
                    layout=3311 if preferences.get("layout") == 3311 else 0)
        with self._panel_lock:
            os.makedirs(self._settings_dir, exist_ok=True)
            temporary = self._panel_path + ".tmp"
            with open(temporary, "w", encoding="utf-8") as handle:
                json.dump(data, handle, ensure_ascii=False)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(temporary, self._panel_path)
        return data

    def _topbar_date_script(self, enabled, date_format, move_left=False, event_color=None, weather=None):
        # 3.3.15 (top bar variant A, approved): the time larger in Core's display face (--core-font-display) and steel,
        # a thin divider, "Mon · Nov 30" in hint grey, a line weather icon in steel (storms crimson, as an alert), the
        # temperature without its unit letter (3.4.15: no "H 51 L 38" any more, item 31). While a
        # game runs (and in Quick Access's in-game header) the time alone. event_color: the Canon Event hook (the date
        # in the event's text colour on its days); None until Core Events supplies one.
        # 3.4.6: weather = (owns, reading) from Core's own weather (quick_settings/core_weather.py): an icon kind and "44°",
        # or nothing.
        def core_reading(reading):
            temp = str(reading.get("temp") or "") if isinstance(reading, dict) else ""
            if not (temp.endswith("\u00b0") and 1 <= len(temp.lstrip("-")) <= 4 and temp[:-1].lstrip("-").isdigit()):
                return None
            kind = reading.get("kind") if reading.get("kind") in ("sun", "moon", "cloud", "rain", "snow", "storm") else "cloud"
            # 3.4.15 (item 31): the temperature and the icon only; the day's high and low are not shown anywhere.
            return {"kind": kind, "temp": temp}
        cfg = json.dumps({"enabled": bool(enabled), "format": date_format or "auto", "moveLeft": bool(move_left),
                          "badge": _TOPBAR_DATE_BADGE_ID, "style": _TOPBAR_DATE_STYLE_ID,
                          "selectors": _TOPBAR_CLOCK_SELECTORS, "eventColor": _topbar_event_color(event_color),
                          "icons": _TOPBAR_WEATHER_ICONS, "coreWeather": bool(weather and weather[0]),
                          "weather": core_reading(weather[1] if weather else None)}, ensure_ascii=False)
        return "(function(C){" + r"""
const key = '__playhubTopbarDateRuntime';
if (window[key]) { window[key].update(C); return; }
let config = C, badge = null, previousClock = null, queued = null, stopped = false;
function ownText(node) { return Array.from(node.childNodes).filter(child => child.nodeType === 3).map(child => child.textContent || '').join(' ').trim(); }
""" + _TOPBAR_FIND_CLOCK_JS + r"""
function findClock() { return coreFindClock(config.selectors); }
function cap(value) { return value ? value.charAt(0).toLocaleUpperCase(navigator.language) + value.slice(1) : value; }
function text() {
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  if (config.format === 'iso') return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());
  if (config.format === 'auto') {
    try {
      // 3.4.8 (queue 17): one format with the Core Dashboard (src/coreClock.ts): "1:20 AM · Sat, Dec 5".
      return new Intl.DateTimeFormat(navigator.language || undefined, {weekday:'short', month:'short', day:'numeric'}).formatToParts(d).map(p => p.type === 'weekday' || p.type === 'month' ? cap(p.value) : p.value).join('');
    } catch { return d.toDateString(); }
  }
  const formats = {
    dd_mm_yyyy: {day:'2-digit',month:'2-digit',year:'numeric'}, dd_mm_yy: {day:'2-digit',month:'2-digit',year:'2-digit'},
    yyyy_mm_dd: {year:'numeric',month:'2-digit',day:'2-digit'}, dd_month_yyyy: {day:'numeric',month:'long',year:'numeric'},
    weekday_dd_month: {weekday:'long',day:'numeric',month:'long'}, weekday_short_dd_month: {weekday:'short',day:'numeric',month:'short'},
    short_numeric: {month:'numeric',day:'numeric'},
    month_dd_yyyy: {month:'long',day:'numeric',year:'numeric'}, month_short_dd_yyyy: {month:'short',day:'numeric',year:'numeric'}
  };
  try { return new Intl.DateTimeFormat(navigator.language || undefined, formats[config.format] || formats.short_numeric).formatToParts(d).map(p => p.type === 'weekday' || p.type === 'month' ? cap(p.value) : p.value).join(''); }
  catch { return d.toLocaleDateString(); }
}
function gameRunning() {
  if (/^QuickAccess(?:_|$)/.test(document.title || '')) return true;
  try { const ui = window.SteamUIStore || (window.opener && window.opener.SteamUIStore); return Number(ui && ui.MainRunningAppID) > 0; } catch { return false; }
}
// 3.4.6: Core's own weather (config.weather, from quick_settings/core_weather.py) once it has a place. Before that, the
// Decky weather plugin's top-bar reading ("☁️ 44°F"); a high and a low only when the reading carries them.
function weather() {
  if (config.coreWeather) {
    const w = config.weather;
    if (!w || !w.temp) return null;
    return { kind: config.icons[w.kind] ? w.kind : 'cloud', temp: w.temp, hl: '' };
  }
  const state = window.__deckyWeatherTopbarState;
  if (!state || !state.enabled || !state.tempText) return null;
  const icon = String(state.iconText || '');
  const kind = /⛈|🌩/.test(icon) ? 'storm' : /❄|🌨/.test(icon) ? 'snow' : /🌧|🌦|☔/.test(icon) ? 'rain'
    : /🌙/.test(icon) ? 'moon' : /☀|🌞/.test(icon) && !/🌤/.test(icon) ? 'sun' : 'cloud';
  const temp = String(state.tempText).trim().replace(/°\s*[CF]$/i, '°');
  // 3.4.15 (item 31, Vonn: "too much"): the current temperature and its icon only, never a high and a low.
  return { kind, temp, hl: '' };
}
function part(cls, tag) { let node = badge.querySelector('.' + cls); if (!node) { node = document.createElement(tag || 'span'); node.className = cls; badge.appendChild(node); } return node; }
function setText(node, value) { if (node.textContent !== value) node.textContent = value; }
function render() {
  const divider = part('core-clock-divider'); divider.setAttribute('aria-hidden', 'true'); setText(divider, '\u00b7');
  const date = part('core-clock-date'); setText(date, text());
  const color = config.eventColor || window.__coreTopbarEventColor || '';
  if (date.style.color !== color) date.style.color = color;
  const wx = weather(), box = part('core-clock-weather');
  if (!wx) { box.hidden = true; return false; }
  box.hidden = false;
  if (box.getAttribute('data-kind') !== wx.kind) { box.setAttribute('data-kind', wx.kind); const icon = box.querySelector('.core-clock-icon') || box.insertBefore(document.createElement('span'), box.firstChild); icon.className = 'core-clock-icon'; icon.innerHTML = config.icons[wx.kind] || config.icons.cloud; }
  let temp = box.querySelector('.core-clock-temp'); if (!temp) { temp = document.createElement('span'); temp.className = 'core-clock-temp'; box.appendChild(temp); } setText(temp, wx.temp);
  let hl = box.querySelector('.core-clock-hl'); if (!hl) { hl = document.createElement('span'); hl.className = 'core-clock-hl'; box.appendChild(hl); } setText(hl, wx.hl); hl.hidden = !wx.hl;
  return true;
}
const CSS = '[data-playhub-clock-left]{order:-2!important;}'
  + '[data-core-clock]{display:inline-flex!important;align-items:center!important;white-space:nowrap!important;font-family:var(--core-font-display,inherit)!important;font-weight:600!important;font-size:20px!important;letter-spacing:.02em!important;color:#D6DCE4!important;}'
  + '#'+config.badge+'{display:inline-flex;align-items:center;gap:8px;margin-left:8px;font-family:"Motiva Sans",Arial,Helvetica,sans-serif;font-weight:400;font-size:13px;letter-spacing:0;line-height:1;color:#9AA4AE;white-space:nowrap;pointer-events:none;}'
  + '#'+config.badge+' .core-clock-divider{display:inline;color:#9AA4AE;font-size:16px;}'
  + '#'+config.badge+' .core-clock-weather{display:inline-flex;align-items:center;gap:6px;margin-left:4px;}'
  + '#'+config.badge+' .core-clock-weather[hidden],#'+config.badge+' .core-clock-hl[hidden]{display:none;}'
  + '#'+config.badge+' .core-clock-icon{display:inline-flex;width:18px;height:18px;color:#D6DCE4;}'
  + '#'+config.badge+' .core-clock-icon svg{width:18px;height:18px;}'
  + '#'+config.badge+' .core-clock-weather[data-kind="storm"] .core-clock-icon{color:#E0314A;}'
  + '#'+config.badge+' .core-clock-temp{color:#D6DCE4;font-size:13px;}'
  + '#'+config.badge+' .core-clock-hl{font-size:10px;font-weight:600;letter-spacing:.1em;color:#9AA4AE;}'
  + '[data-core-clock-weather] #decky-weather-topbar-badge,[data-core-clock-time-only] #decky-weather-topbar-badge{display:none!important;}';
function ensure() {
  if (stopped) return;
  const clock = findClock();
  // Navigation can temporarily remove the header; retain our badge until the new clock mounts.
  if (!clock) {
    if (previousClock && !previousClock.isConnected) previousClock = null;
    return;
  }
  if (previousClock && previousClock !== clock) ['data-playhub-clock-left','data-core-clock','data-core-clock-weather','data-core-clock-time-only'].forEach(name => previousClock.removeAttribute(name));
  previousClock = clock;
  if (clock.hasAttribute('data-playhub-clock-left') !== config.moveLeft) clock.toggleAttribute('data-playhub-clock-left', config.moveLeft);
  if (!clock.hasAttribute('data-core-clock')) clock.setAttribute('data-core-clock', '');
  let style = document.getElementById(config.style);
  if (!style) { style = document.createElement('style'); style.id = config.style; document.head.appendChild(style); }
  if (style.textContent !== CSS) style.textContent = CSS;
  // In a game (and in Quick Access's in-game header) the time alone: no date, no weather.
  const timeOnly = gameRunning();
  if (clock.hasAttribute('data-core-clock-time-only') !== timeOnly) clock.toggleAttribute('data-core-clock-time-only', timeOnly);
  if (!config.enabled || timeOnly) { (badge || document.getElementById(config.badge))?.remove(); clock.removeAttribute('data-core-clock-weather'); return; }
  badge = badge || document.getElementById(config.badge) || document.createElement('span');
  if (!badge.id) { badge.id = config.badge; badge.setAttribute('aria-hidden','true'); }
  const hasWeather = render();
  if (clock.hasAttribute('data-core-clock-weather') !== hasWeather) clock.toggleAttribute('data-core-clock-weather', hasWeather);
  // Before the weather plugin's own badge (hidden while Core draws the weather), as in 3.3.14.
  const weatherBadge = clock.querySelector('#decky-weather-topbar-badge');
  if (badge.parentNode !== clock || weatherBadge && badge.nextSibling !== weatherBadge) clock.insertBefore(badge, weatherBadge || null);
}
function queue() { if (stopped || queued !== null) return; queued = window.setTimeout(() => { queued = null; ensure(); }, 60); }
// React may replace the clock's children during a render. Mutation observers
// run before the next paint: restore the retained badge here, not in a delayed
// timer that would leave the date visibly absent for several frames. ensure()
// makes no DOM changes once ownership, content and ordering already match.
const observer = new MutationObserver(records => {
  if (stopped) return;
  if (!previousClock) { queue(); return; }
  const wanted = config.enabled && !gameRunning();
  if (!previousClock.isConnected || wanted !== Boolean(badge?.parentNode)
      || (wanted && badge.parentNode !== previousClock)
      || records.some(record => record.target === previousClock || record.target === badge)) ensure();
});
// Every 15 s: the weather reading, a game starting or ending, the date at midnight.
const interval = window.setInterval(ensure, 15000);
function cleanup() {
  stopped = true; observer.disconnect(); window.clearInterval(interval); if (queued !== null) window.clearTimeout(queued);
  document.removeEventListener('visibilitychange', queue, true); window.removeEventListener('focus', queue, true);
  (badge || document.getElementById(config.badge))?.remove(); document.getElementById(config.style)?.remove();
  if (previousClock) ['data-playhub-clock-left','data-core-clock','data-core-clock-weather','data-core-clock-time-only'].forEach(name => previousClock.removeAttribute(name));
  delete window[key];
}
window[key] = { update(next) { config = next; if (!next.enabled && !next.moveLeft) cleanup(); else ensure(); }, cleanup };
if (!config.enabled && !config.moveLeft) { cleanup(); return; }
observer.observe(document.documentElement, {childList:true,subtree:true});
document.addEventListener('visibilitychange', queue, true); window.addEventListener('focus', queue, true);
ensure();
""" + "})(" + cfg + ");"

    def _steam_browser_targets_for_date(self):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{_TOPBAR_CEF_PORT}/json/list", timeout=2) as response:
                targets = json.loads(response.read().decode("utf-8"))
        except Exception:
            return []
        # 3.3.15 (store research, safety): only Steam's own UI pages (steamloopback.host). The date and mic scripts install
        # a whole-page watcher; the store, checkout and login pages share the debug port and must never get one.
        return [t.get("webSocketDebuggerUrl") for t in targets if isinstance(t, dict) and t.get("webSocketDebuggerUrl") and (not t.get("type") or t.get("type") == "page")
                and _is_steam_ui_page(t.get("url"))]

    @staticmethod
    def _websocket_date_frame(payload):
        frame = bytearray([0x81]); length = len(payload)
        if length < 126: frame.append(0x80 | length)
        elif length < 65536: frame.append(0x80 | 126); frame.extend(struct.pack("!H", length))
        else: frame.append(0x80 | 127); frame.extend(struct.pack("!Q", length))
        mask = os.urandom(4); frame.extend(mask); frame.extend(byte ^ mask[i % 4] for i, byte in enumerate(payload)); return bytes(frame)

    def _eval_date_target(self, websocket_url, script):
        try:
            parsed = urllib.parse.urlparse(websocket_url); host = parsed.hostname or "127.0.0.1"; port = parsed.port or _TOPBAR_CEF_PORT
            path = parsed.path or "/"; path += (("?" + parsed.query) if parsed.query else "")
            with socket.create_connection((host, port), timeout=3) as sock:
                sock.settimeout(3); key = base64.b64encode(os.urandom(16)).decode("ascii")
                sock.sendall((f"GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode("ascii"))
                headers = b""
                while b"\r\n\r\n" not in headers and len(headers) < 8192: headers += sock.recv(1024)
                if b" 101 " not in headers.split(b"\r\n", 1)[0]: return False
                command = json.dumps({"id": random.randint(1, 2_000_000_000), "method":"Runtime.evaluate", "params":{"expression":script,"awaitPromise":False,"returnByValue":True}}, ensure_ascii=False).encode("utf-8")
                sock.sendall(self._websocket_date_frame(command)); return True
        except Exception:
            return False

    # 3.3.15: one DevTools evaluation whose value is read back (the store probe). Answers the value or None.
    def _cdp_value(self, websocket_url, script, timeout=3.0, maximum=262144):
        try:
            parsed = urllib.parse.urlparse(websocket_url); host = parsed.hostname or "127.0.0.1"; port = parsed.port or _TOPBAR_CEF_PORT
            if host not in ("127.0.0.1", "localhost"):
                return None
            path = (parsed.path or "/") + (("?" + parsed.query) if parsed.query else "")
            with socket.create_connection((host, port), timeout=timeout) as sock:
                sock.settimeout(timeout); key = base64.b64encode(os.urandom(16)).decode("ascii")
                sock.sendall((f"GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode("ascii"))
                buffer = b""
                while b"\r\n\r\n" not in buffer and len(buffer) < 8192: buffer += sock.recv(1024)
                head, _, buffer = buffer.partition(b"\r\n\r\n")
                if b" 101 " not in head.split(b"\r\n", 1)[0]: return None
                ident = random.randint(1, 2_000_000_000)
                command = json.dumps({"id": ident, "method": "Runtime.evaluate", "params": {"expression": script, "returnByValue": True}}).encode("utf-8")
                sock.sendall(self._websocket_date_frame(command))
                deadline = time.monotonic() + timeout
                while time.monotonic() < deadline:
                    while len(buffer) < 2: buffer += sock.recv(65536)
                    length = buffer[1] & 0x7F; offset = 2
                    if length == 126:
                        while len(buffer) < 4: buffer += sock.recv(65536)
                        length = struct.unpack("!H", buffer[2:4])[0]; offset = 4
                    elif length == 127:
                        while len(buffer) < 10: buffer += sock.recv(65536)
                        length = struct.unpack("!Q", buffer[2:10])[0]; offset = 10
                    if length > maximum: return None
                    while len(buffer) < offset + length: buffer += sock.recv(65536)
                    payload, buffer = buffer[offset:offset + length], buffer[offset + length:]
                    try:
                        message = json.loads(payload.decode("utf-8"))
                    except ValueError:
                        continue
                    if message.get("id") == ident:
                        return ((message.get("result") or {}).get("result") or {}).get("value")
        except Exception:
            return None
        return None

    def _store_probe(self):
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{_TOPBAR_CEF_PORT}/json/list", timeout=2) as response:
                targets = json.loads(response.read().decode("utf-8"))
        except Exception:
            return None
        pages = []
        for target in targets if isinstance(targets, list) else []:
            if not isinstance(target, dict) or target.get("type") not in (None, "page") or not target.get("webSocketDebuggerUrl"):
                continue
            if not _store_probe_allowed(target.get("url")):
                continue
            value = self._cdp_value(target["webSocketDebuggerUrl"], _STORE_PROBE_SCRIPT)
            try:
                page = json.loads(value) if isinstance(value, str) else None
            except ValueError:
                page = None
            # The page may have moved on since the list was read: its own path must still be on the allowlist.
            if isinstance(page, dict) and _store_probe_allowed("https://" + _STORE_PROBE_HOST + str(page.get("path") or "")):
                pages.append(page)
            if len(pages) >= 4:
                break
        # 3.3.15 (N3): what the Store theme's injector holds (switch, connection, attached pages, its last event).
        injector = getattr(self, "_store_theme_live", None)
        try:
            theme = injector.state() if injector is not None else {"enabled": False, "connected": False, "attached": 0}
        except Exception:
            theme = None
        return {"pages": pages, "theme": theme}

    def _inject_topbar_date(self, enabled, date_format, move_left=False, weather=None):
        script = self._topbar_date_script(enabled, date_format, move_left, weather=weather)
        for target in self._steam_browser_targets_for_date(): self._eval_date_target(target, script)

    @staticmethod
    def _mic_muted(state):
        mic = state.get("mic") if isinstance(state, dict) else None
        # "partial": one default microphone muted, the other live. The mark shows it too, so a muted
        # call mic is never hidden behind a live one.
        return isinstance(mic, dict) and mic.get("state") in ("muted", "partial")

    def _topbar_mic_script(self, muted):
        cfg = json.dumps({"muted": bool(muted), "badge": _TOPBAR_MIC_BADGE_ID, "style": _TOPBAR_MIC_STYLE_ID,
                          "selectors": _TOPBAR_CLOCK_SELECTORS}, ensure_ascii=False)
        return "(function(C){" + r"""
const key = '__coreTopbarMicRuntime';
if (window[key]) { window[key].update(C); return; }
// Lucide MicOff (ISC; see quick_settings/THIRD-PARTY-NOTICES.md), drawn in Core crimson.
const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2 2l20 20"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><path d="M12 19v3"/></svg>';
let config = C, badge = null, clock = null, queued = null, stopped = false;
function ownText(node) { return Array.from(node.childNodes).filter(child => child.nodeType === 3).map(child => child.textContent || '').join(' ').trim(); }
""" + _TOPBAR_FIND_CLOCK_JS + r"""
function findClock() { return coreFindClock(config.selectors); }
function remove() { (badge || document.getElementById(config.badge))?.remove(); }
function ensure() {
  if (stopped) return;
  if (!config.muted) { remove(); return; }
  const found = findClock();
  if (!found) return;
  clock = found;
  if (!document.getElementById(config.style)) {
    const style = document.createElement('style'); style.id = config.style;
    style.textContent = '#' + config.badge + '{display:inline-flex;align-items:center;margin-right:.45em;color:#E0314A;pointer-events:none;align-self:center;line-height:0;filter:none;text-shadow:none}#' + config.badge + ' svg{width:1em;height:1em;display:block}';
    document.head.appendChild(style);
  }
  badge = badge || document.getElementById(config.badge);
  if (!badge) { badge = document.createElement('span'); badge.id = config.badge; badge.setAttribute('aria-hidden', 'true'); badge.innerHTML = icon; }
  if (badge.parentNode !== clock || clock.firstChild !== badge) clock.insertBefore(badge, clock.firstChild);
}
function queue() { if (stopped || queued !== null) return; queued = window.setTimeout(() => { queued = null; ensure(); }, 120); }
// Steam re-renders the header often: put the mark back before the next paint when its clock is
// still there, and look for a new clock only after a short pause.
const observer = new MutationObserver(() => {
  if (stopped || !config.muted) return;
  if (badge && badge.isConnected && clock && clock.isConnected && clock.firstChild === badge) return;
  if (clock && clock.isConnected) ensure(); else queue();
});
function cleanup() {
  stopped = true; observer.disconnect(); if (queued !== null) window.clearTimeout(queued);
  remove(); document.getElementById(config.style)?.remove(); delete window[key];
}
window[key] = { update(next) { config = next; ensure(); }, cleanup };
observer.observe(document.documentElement, {childList:true,subtree:true});
ensure();
""" + "})(" + cfg + ");"

    def _inject_topbar_mic(self, muted):
        script = self._topbar_mic_script(muted)
        for target in self._steam_browser_targets_for_date(): self._eval_date_target(target, script)

    # Inject on a change, and every 20 s while muted so a Steam window opened since gets the mark.
    def _show_topbar_mic(self, muted, force=False):
        now = time.monotonic()
        if not force and muted == self._topbar_mic_shown and (not muted or now - self._topbar_mic_injected_at < 20):
            return
        self._inject_topbar_mic(muted)
        self._topbar_mic_shown = muted
        self._topbar_mic_injected_at = now

    # The agent answering "muted" is the only way to show the mark: an agent that does not answer
    # shows nothing rather than a stale state.
    async def _topbar_mic_loop(self):
        while True:
            try:
                state = await asyncio.to_thread(self._agent_local, "GET", "/voice/state", timeout=3, maximum=_VOICE_STATE_MAXIMUM)
                await asyncio.to_thread(self._show_topbar_mic, self._mic_muted(state))
            except asyncio.CancelledError:
                raise
            except Exception:
                logging.exception("Core top-bar microphone mark refresh failed")
            await asyncio.sleep(4)

    async def _topbar_date_loop(self):
        while not self._topbar_date_stopping:
            try:
                prefs = await self.get_panel_preferences()
                # 3.4.6: Core's weather reads Open-Meteo itself every 15 minutes (5 after a failure); here it is only asked.
                weather = None
                try:
                    await asyncio.to_thread(self._core_weather().refresh)
                    weather = self._core_weather_topbar()
                except Exception:
                    logging.exception("Core weather refresh failed")
                await asyncio.to_thread(self._inject_topbar_date, prefs.get("topbarDateEnabled", True), prefs.get("topbarDateFormat", "auto"), prefs.get("topbarClockLeft", False), weather)
            except Exception:
                logging.exception("Playhub topbar date refresh failed")
            await asyncio.sleep(15)
