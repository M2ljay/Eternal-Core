"""Eternal Core 3.4.6: Core's own weather, for the top bar and the screensaver (docs/eternal/CORE-UI.md, "Weather").

Open-Meteo (https://open-meteo.com, free, no key): the forecast for the chosen place and its geocoding search. The reading
is cached in Core's settings folder and kept for three hours when the PC is offline; after that the top bar simply shows
no weather. Nothing about the user is sent: the place's coordinates (or the city typed into the search) and the units.

The place is carried over once from LoZazaMastro's Weather plugin (MIT), whose top-bar reading Core showed until 3.4.5:
only its own settings file (homebrew/settings/<its folder>/minimal-weather.json) is read, and only the keys "location",
"location_set", "units" and "topbar_enabled" leave that function. Once Core's weather has its place (or there was nothing
to carry over), Core writes its marker and the Weather plugin's folder is put away like the plugins folded in before it
(the agent's FoldedPluginRetirement; its settings stay where they are).
"""
import json
import math
import os
import re
import threading
import time
import urllib.parse
import urllib.request

SETTINGS_NAME = "core-weather.json"
CACHE_NAME = "core-weather-cache.json"
# The carry-over's marker (see core_notifications.MARKER_NAME): the Weather plugin's folder is put away only after it.
MARKER_NAME = ".core-weather-migration.json"
LEGACY_FOLDERS = ("weather", "Weather", "Weather-Project", "decky-weather")
LEGACY_FILE = "minimal-weather.json"
LEGACY_NAME = "Weather"
# The Weather plugin's own defaults: a place nobody chose is not carried over.
LEGACY_DEFAULTS = ("milano", "roma")
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
USER_AGENT = "Core-Weather/1.0"
REFRESH_SECONDS = 15 * 60
RETRY_SECONDS = 5 * 60
STALE_SECONDS = 3 * 60 * 60
# Fahrenheit where people read it (the US and its territories, Liberia, Myanmar, a few Caribbean and Pacific places).
FAHRENHEIT_REGIONS = {"US", "PR", "GU", "VI", "AS", "MP", "UM", "LR", "MM", "BS", "BZ", "KY", "PW", "FM", "MH"}
# Steam's language names and short codes to Open-Meteo's geocoding languages.
GEOCODE_LANGUAGES = {"en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"}


def _clean(value, limit=80):
    text = re.sub(r"[\x00-\x1f\x7f]", " ", str(value or ""))
    text = re.sub(r"\s+", " ", text).strip()
    return text[:limit]


def _number(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _place(raw):
    """A place Core keeps: a name and valid coordinates; region and country only as plain short text."""
    if not isinstance(raw, dict):
        return None
    latitude, longitude = _number(raw.get("latitude")), _number(raw.get("longitude"))
    name = _clean(raw.get("name"), 80)
    if latitude is None or longitude is None or not -90 <= latitude <= 90 or not -180 <= longitude <= 180 or not name:
        return None
    return {"name": name, "region": _clean(raw.get("region"), 80), "country": _clean(raw.get("country"), 60),
            "latitude": round(latitude, 4), "longitude": round(longitude, 4)}


def units_for_locale(locale):
    """Fahrenheit for a locale whose region reads it (en-US), else Celsius."""
    parts = re.split(r"[-_]", str(locale or ""))
    region = parts[1].upper() if len(parts) > 1 else ""
    return "fahrenheit" if region in FAHRENHEIT_REGIONS else "celsius"


def defaults():
    return {"enabled": True, "units": "", "location": None, "pending": ""}


def normalize(raw):
    source = raw if isinstance(raw, dict) else {}
    out = defaults()
    out["enabled"] = source.get("enabled") is not False
    out["units"] = source.get("units") if source.get("units") in ("fahrenheit", "celsius") else ""
    out["location"] = _place(source.get("location"))
    out["pending"] = "" if out["location"] else _clean(source.get("pending"), 80)
    if isinstance(source.get("imported_from"), str) and source["imported_from"]:
        out["imported_from"] = _clean(source["imported_from"], 40)
    return out


def from_weather_plugin(raw):
    """Core's settings from the Weather plugin's: its place (coordinates as they are, a city name to look up once), its
    units and whether its top-bar weather was on. Answers None when it holds nothing Core can use."""
    source = raw if isinstance(raw, dict) else {}
    location = _clean(source.get("location"), 80)
    if not location or (source.get("location_set") is not True and location.lower() in LEGACY_DEFAULTS):
        return None
    units = str(source.get("units") or "").lower()
    out = {"enabled": source.get("topbar_enabled") is not False, "units": "fahrenheit" if units == "imperial" else "celsius" if units == "metric" else "",
           "imported_from": "weather"}
    match = re.match(r"^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$", location)
    if match:
        out["location"] = _place({"name": "%s, %s" % (match.group(1), match.group(2)), "latitude": match.group(1), "longitude": match.group(2)})
        if out["location"] is None:
            return None
    else:
        out["pending"] = location
    return normalize(out)


def _legacy_folders(root):
    """The Weather plugin's folder names: the usual ones, and any plugin folder whose plugin.json is named Weather."""
    names = list(LEGACY_FOLDERS)
    plugins = os.path.join(root, "plugins")
    try:
        for name in sorted(os.listdir(plugins))[:200]:
            manifest = os.path.join(plugins, name, "plugin.json")
            try:
                if os.path.isfile(manifest) and os.path.getsize(manifest) < 64 * 1024:
                    with open(manifest, "r", encoding="utf-8-sig") as handle:
                        data = json.load(handle)
                    if isinstance(data, dict) and str(data.get("name") or "").strip() == LEGACY_NAME and name not in names:
                        names.append(name)
            except (OSError, ValueError):
                continue
    except OSError:
        pass
    return names


def read_weather_plugin(root):
    if not root:
        return None
    for folder in _legacy_folders(root):
        path = os.path.join(root, "settings", folder, LEGACY_FILE)
        try:
            if os.path.isfile(path) and os.path.getsize(path) < 1024 * 1024:
                with open(path, "r", encoding="utf-8-sig") as handle:
                    data = json.load(handle)
                if isinstance(data, dict):
                    # Only the keys from_weather_plugin reads leave this function.
                    return {key: data[key] for key in ("location", "location_set", "units", "topbar_enabled") if key in data}
        except (OSError, ValueError):
            continue
    return None


# WMO weather codes (Open-Meteo) to the top bar's icon kinds and the screensaver's symbol.
def kind_for(code, is_day=True):
    code = int(code) if isinstance(code, (int, float)) and math.isfinite(code) else -1
    if code in (95, 96, 99):
        return "storm"
    if 71 <= code <= 77 or code in (85, 86):
        return "snow"
    if 51 <= code <= 67 or 80 <= code <= 82:
        return "rain"
    if code in (0, 1):
        return "sun" if is_day else "moon"
    return "cloud"


def symbol_for(code, is_day=True):
    code = int(code) if isinstance(code, (int, float)) and math.isfinite(code) else -1
    kind = kind_for(code, is_day)
    if kind == "storm":
        return "\U0001F329️"
    if kind == "snow":
        return "❄️"
    if kind == "rain":
        return "\U0001F327️"
    if code in (45, 48):
        return "\U0001F32B️"
    if code == 3:
        return "☁️"
    if code == 2 or (code == 1 and is_day):
        return "\U0001F324️"
    return "☀️" if is_day else "\U0001F319"


def parse_forecast(data, units, now=None):
    """The reading Core keeps from Open-Meteo's answer, or None."""
    if not isinstance(data, dict):
        return None
    current = data.get("current") if isinstance(data.get("current"), dict) else {}
    daily = data.get("daily") if isinstance(data.get("daily"), dict) else {}
    temperature = _number(current.get("temperature_2m"))
    if temperature is None:
        return None
    code = current.get("weather_code")
    code = int(code) if isinstance(code, (int, float)) and math.isfinite(code) else -1
    is_day = current.get("is_day") != 0
    first = lambda key: _number((daily.get(key) or [None])[0]) if isinstance(daily.get(key), list) and daily.get(key) else None
    high, low = first("temperature_2m_max"), first("temperature_2m_min")
    return {"temperature": round(temperature, 1), "code": code, "is_day": is_day, "high": None if high is None else round(high),
            "low": None if low is None else round(low), "units": units, "at": float(now if now is not None else time.time())}


def present(reading, place_name=""):
    """The reading as the top bar and screensaver show it: an icon kind, a symbol, "44°" (no unit letter), high and low."""
    if not isinstance(reading, dict) or _number(reading.get("temperature")) is None:
        return None
    temp = int(round(reading["temperature"]))
    return {"kind": kind_for(reading.get("code"), reading.get("is_day", True)), "icon": symbol_for(reading.get("code"), reading.get("is_day", True)),
            "temp": "%d°" % temp, "unit": "F" if reading.get("units") == "fahrenheit" else "C",
            "high": reading.get("high"), "low": reading.get("low"), "at": reading.get("at"), "place": _clean(place_name, 80)}


def _fetch_json(url, timeout=10):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        body = response.read(2 * 1024 * 1024 + 1)
    if len(body) > 2 * 1024 * 1024:
        raise ValueError("answer too large")
    return json.loads(body.decode("utf-8"))


def forecast_url(place, units):
    return FORECAST_URL + "?" + urllib.parse.urlencode({
        "latitude": place["latitude"], "longitude": place["longitude"],
        "current": "temperature_2m,weather_code,is_day", "daily": "temperature_2m_max,temperature_2m_min",
        "temperature_unit": "fahrenheit" if units == "fahrenheit" else "celsius", "timezone": "auto", "forecast_days": 1})


def geocode_language(locale):
    code = re.split(r"[-_]", str(locale or "en"))[0].lower()
    return code if code in GEOCODE_LANGUAGES else "en"


def geocode_url(query, locale="en", count=6):
    return GEOCODE_URL + "?" + urllib.parse.urlencode({"name": _clean(query, 80), "count": count, "language": geocode_language(locale), "format": "json"})


def parse_places(data):
    results = data.get("results") if isinstance(data, dict) else None
    places = []
    for entry in results if isinstance(results, list) else []:
        if not isinstance(entry, dict):
            continue
        place = _place({"name": entry.get("name"), "region": entry.get("admin1"), "country": entry.get("country"),
                        "latitude": entry.get("latitude"), "longitude": entry.get("longitude")})
        if place and place not in places:
            places.append(place)
        if len(places) >= 6:
            break
    return places


class CoreWeather:
    def __init__(self, settings_dir, homebrew_root, log=None, fetch=None, clock=None):
        self.settings_dir = settings_dir
        self.homebrew_root = homebrew_root
        self.log = log or (lambda line: None)
        self.fetch = fetch or _fetch_json
        self.clock = clock or time.time
        self.settings = None
        self.reading = None
        self.next_try = 0.0
        self.locale = ""
        self.lock = threading.RLock()

    @property
    def path(self):
        return os.path.join(self.settings_dir, SETTINGS_NAME)

    def _write_json(self, name, data):
        os.makedirs(self.settings_dir, exist_ok=True)
        path = os.path.join(self.settings_dir, name)
        with open(path + ".tmp", "w", encoding="utf-8") as handle:
            json.dump(data, handle, ensure_ascii=False)
        os.replace(path + ".tmp", path)

    def _write(self):
        try:
            self._write_json(SETTINGS_NAME, self.settings)
        except OSError:
            pass

    def _mark(self):
        """Done once Core's weather has its place; none when there was nothing to carry over; nothing while a carried-over
        city still waits to be looked up (the Weather plugin stays until then)."""
        settings = self.settings or {}
        if settings.get("pending"):
            return
        status = "done" if settings.get("location") else "none"
        try:
            path = os.path.join(self.settings_dir, MARKER_NAME)
            if not os.path.isfile(path):
                self._write_json(MARKER_NAME, {"version": 1, "plugin": "core", "status": status})
        except OSError:
            pass

    def load(self):
        with self.lock:
            if self.settings is None:
                try:
                    with open(self.path, "r", encoding="utf-8") as handle:
                        data = json.load(handle)
                except (OSError, ValueError):
                    data = None
                if isinstance(data, dict):
                    self.settings = normalize(data)
                else:
                    carried = from_weather_plugin(read_weather_plugin(self.homebrew_root))
                    self.settings = carried if carried is not None else normalize({})
                    self._write()
                    self.log("Core weather: settings %s" % ("carried over from the Weather plugin" if carried is not None else "created"))
                self._load_cache()
            self._mark()
            return dict(self.settings)

    def _load_cache(self):
        try:
            with open(os.path.join(self.settings_dir, CACHE_NAME), "r", encoding="utf-8") as handle:
                data = json.load(handle)
        except (OSError, ValueError):
            return
        if isinstance(data, dict) and isinstance(data.get("reading"), dict) and data.get("place") == self._place_key():
            self.reading = data["reading"]

    def _place_key(self):
        place = (self.settings or {}).get("location")
        return "%s,%s,%s" % (place["latitude"], place["longitude"], self.units()) if place else ""

    def set_locale(self, locale):
        with self.lock:
            self.locale = _clean(locale, 20)

    def units(self):
        units = (self.settings or {}).get("units")
        return units if units in ("fahrenheit", "celsius") else units_for_locale(self.locale)

    def save(self, patch):
        with self.lock:
            current = self.load()
            source = patch if isinstance(patch, dict) else {}
            if "enabled" in source:
                current["enabled"] = source.get("enabled") is not False
            if source.get("units") in ("fahrenheit", "celsius"):
                current["units"] = source["units"]
            if "location" in source:
                place = _place(source.get("location"))
                if place is not None:
                    current["location"], current["pending"] = place, ""
            before = self._place_key()
            self.settings = normalize(current)
            self._write()
            if self._place_key() != before:
                self.reading, self.next_try = None, 0.0
            self._mark()
            return self.state()

    def search(self, query, locale=None):
        text = _clean(query, 80)
        if len(text) < 2:
            return {"ok": True, "places": []}
        try:
            return {"ok": True, "places": parse_places(self.fetch(geocode_url(text, locale or self.locale)))}
        except Exception:
            return {"ok": False, "places": []}

    def refresh(self, force=False):
        """Looks a carried-over city up once, then reads the forecast every 15 minutes (5 after a failure)."""
        with self.lock:
            settings = self.load()
            now = self.clock()
            if not settings["enabled"] or (not force and now < self.next_try):
                return self.state()
            if not settings["location"] and settings["pending"]:
                try:
                    places = parse_places(self.fetch(geocode_url(settings["pending"], self.locale, 1)))
                except Exception:
                    places = None
                if places is None:
                    self.next_try = now + RETRY_SECONDS
                    return self.state()
                # A city the search no longer finds: nothing to carry over after all.
                self.settings["location"], self.settings["pending"] = (places[0] if places else None), ""
                self._write()
                self._mark()
                self.log("Core weather: the Weather plugin's place %s" % ("found" if places else "was not found"))
            place = self.settings["location"]
            if not place:
                return self.state()
            units = self.units()
            try:
                reading = parse_forecast(self.fetch(forecast_url(place, units)), units, now)
            except Exception:
                reading = None
            if reading is None:
                self.next_try = now + RETRY_SECONDS
                return self.state()
            self.reading, self.next_try = reading, now + REFRESH_SECONDS
            try:
                self._write_json(CACHE_NAME, {"place": self._place_key(), "reading": reading})
            except OSError:
                pass
            return self.state()

    def current(self):
        """What the top bar and screensaver show now, or None (switched off, no place, or nothing read for 3 hours)."""
        with self.lock:
            settings = self.load()
            reading = self.reading
            if not settings["enabled"] or not settings["location"] or not isinstance(reading, dict):
                return None
            if reading.get("units") != self.units() or self.clock() - float(reading.get("at") or 0) > STALE_SECONDS:
                return None
            return present(reading, settings["location"]["name"])

    def owns(self):
        """Core's weather decides what the top bar shows (Core has a place, or the user switched it off)."""
        with self.lock:
            settings = self.load()
            return bool(settings["location"]) or not settings["enabled"]

    def state(self):
        with self.lock:
            settings = dict(self.settings or normalize({}))
            settings["units"] = self.units()
            return {"settings": settings, "reading": self.current(), "owns": self.owns()}
