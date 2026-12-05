"""Core 3.4.6: Core's own weather (quick_settings/core_weather.py): the one-time carry-over from the Weather plugin's own
settings file (and nothing else from it), the marker that lets its folder be put away, the forecast read every 15 minutes
and kept for three hours offline, the search, and what the top bar shows."""
import importlib.util
import json
import os
import tempfile
import unittest


def _load():
    path = os.path.join(os.path.dirname(__file__), "..", "quick_settings", "core_weather.py")
    spec = importlib.util.spec_from_file_location("core_weather_test", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


weather = _load()

FORECAST = {"current": {"temperature_2m": 43.6, "weather_code": 3, "is_day": 1},
            "daily": {"temperature_2m_max": [51.2], "temperature_2m_min": [38.4]}}
PLACES = {"results": [{"name": "Brooklyn", "admin1": "New York", "country": "United States", "latitude": 40.6501, "longitude": -73.94958},
                      {"name": "Brooklyn", "admin1": "Michigan", "country": "United States", "latitude": 42.1, "longitude": -84.25},
                      {"name": "Nowhere", "latitude": 200, "longitude": 0}]}


class Fetch:
    def __init__(self):
        self.urls = []
        self.fail = False

    def __call__(self, url, timeout=10):
        self.urls.append(url)
        if self.fail:
            raise OSError("offline")
        return PLACES if "geocoding" in url else FORECAST


class Clock:
    def __init__(self):
        self.now = 1_800_000_000.0

    def __call__(self):
        return self.now


class Layout:
    def __init__(self):
        self.temp = tempfile.TemporaryDirectory()
        self.home = os.path.join(self.temp.name, "homebrew")
        self.settings = os.path.join(self.home, "settings", "gaming-mode")
        os.makedirs(os.path.join(self.home, "plugins", "gaming-mode"))

    def __del__(self):
        try:
            self.temp.cleanup()
        except Exception:
            pass

    def legacy(self, data, folder="weather", manifest=None):
        path = os.path.join(self.home, "settings", folder, "minimal-weather.json")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(data, handle)
        if manifest:
            os.makedirs(os.path.join(self.home, "plugins", folder), exist_ok=True)
            with open(os.path.join(self.home, "plugins", folder, "plugin.json"), "w", encoding="utf-8") as handle:
                json.dump({"name": manifest}, handle)

    def marker(self):
        path = os.path.join(self.settings, weather.MARKER_NAME)
        if not os.path.isfile(path):
            return None
        with open(path, encoding="utf-8") as handle:
            return json.load(handle)["status"]

    def core(self, fetch=None, clock=None):
        return weather.CoreWeather(self.settings, self.home, fetch=fetch or Fetch(), clock=clock or Clock())


class CarryOver(unittest.TestCase):
    def test_city_is_looked_up_once_then_marked_done(self):
        layout = Layout()
        layout.legacy({"location": "Brooklyn", "location_set": True, "units": "imperial", "topbar_enabled": True, "language": "en", "secret": "x"})
        fetch = Fetch()
        core = layout.core(fetch)
        settings = core.load()
        self.assertEqual(settings["pending"], "Brooklyn")
        self.assertEqual(settings["units"], "fahrenheit")
        self.assertIsNone(layout.marker(), "the Weather plugin stays until Core has the place")
        state = core.refresh()
        self.assertEqual(state["settings"]["location"]["name"], "Brooklyn")
        self.assertEqual(state["settings"]["location"]["region"], "New York")
        self.assertEqual(layout.marker(), "done")
        self.assertEqual(state["reading"]["temp"], "44°")
        self.assertEqual((state["reading"]["high"], state["reading"]["low"]), (51, 38))
        self.assertTrue(state["owns"])
        with open(core.path, encoding="utf-8") as handle:
            saved = handle.read()
        self.assertNotIn("secret", saved)
        self.assertNotIn("language", saved)

    def test_found_by_manifest_name_and_coordinates_kept(self):
        layout = Layout()
        layout.legacy({"location": "45.4642, 9.19", "location_set": True, "units": "metric"}, folder="Weather-Project", manifest="Weather")
        core = layout.core()
        settings = core.load()
        self.assertEqual((settings["location"]["latitude"], settings["location"]["longitude"]), (45.4642, 9.19))
        self.assertEqual(settings["units"], "celsius")
        self.assertEqual(layout.marker(), "done")

    def test_default_place_nobody_chose_is_not_carried(self):
        layout = Layout()
        layout.legacy({"location": "Milano", "location_set": False, "units": "metric"})
        core = layout.core()
        self.assertIsNone(core.load()["location"])
        self.assertEqual(layout.marker(), "none")
        self.assertFalse(core.owns(), "without a place, the Weather plugin's reading (if any) still shows")

    def test_nothing_to_carry(self):
        layout = Layout()
        core = layout.core()
        self.assertEqual(core.load()["pending"], "")
        self.assertEqual(layout.marker(), "none")

    def test_offline_lookup_waits_and_retries(self):
        layout = Layout()
        layout.legacy({"location": "Brooklyn", "location_set": True})
        fetch, clock = Fetch(), Clock()
        fetch.fail = True
        core = layout.core(fetch, clock)
        core.refresh()
        self.assertIsNone(layout.marker())
        calls = len(fetch.urls)
        core.refresh()
        self.assertEqual(len(fetch.urls), calls, "no new try before five minutes")
        fetch.fail = False
        clock.now += weather.RETRY_SECONDS
        core.refresh()
        self.assertEqual(layout.marker(), "done")


class Forecast(unittest.TestCase):
    def setUp(self):
        self.layout = Layout()
        self.fetch, self.clock = Fetch(), Clock()
        self.core = self.layout.core(self.fetch, self.clock)
        self.core.set_locale("en-US")
        self.core.save({"location": {"name": "Brooklyn", "region": "New York", "country": "United States", "latitude": 40.65, "longitude": -73.95}})

    def test_every_fifteen_minutes_and_units_from_locale(self):
        self.core.refresh()
        forecasts = [url for url in self.fetch.urls if "forecast" in url]
        self.assertEqual(len(forecasts), 1)
        self.assertIn("temperature_unit=fahrenheit", forecasts[0])
        self.assertIn("latitude=40.65", forecasts[0])
        self.core.refresh()
        self.assertEqual(len([url for url in self.fetch.urls if "forecast" in url]), 1)
        self.clock.now += weather.REFRESH_SECONDS
        self.core.refresh()
        self.assertEqual(len([url for url in self.fetch.urls if "forecast" in url]), 2)
        self.assertEqual(self.layout.marker(), "none", "nothing was carried over: the marker says so once and stays")

    def test_offline_keeps_reading_three_hours(self):
        self.core.refresh()
        self.fetch.fail = True
        self.clock.now += weather.STALE_SECONDS - 1
        self.core.refresh(force=True)
        self.assertEqual(self.core.current()["temp"], "44°")
        self.clock.now += 2
        self.assertIsNone(self.core.current(), "after three hours offline the top bar shows no weather")

    def test_cache_survives_a_restart(self):
        self.core.refresh()
        again = self.layout.core(Fetch(), self.clock)
        again.set_locale("en-US")
        self.assertEqual(again.current()["temp"], "44°")

    def test_switched_off_shows_nothing_and_owns_the_top_bar(self):
        self.core.refresh()
        state = self.core.save({"enabled": False})
        self.assertIsNone(state["reading"])
        self.assertTrue(state["owns"])

    def test_units_change_drops_the_old_reading(self):
        self.core.refresh()
        self.core.save({"units": "celsius"})
        self.assertIsNone(self.core.current())
        self.core.refresh(force=True)
        self.assertIn("temperature_unit=celsius", self.fetch.urls[-1])

    def test_bad_place_ignored(self):
        before = self.core.load()["location"]
        self.core.save({"location": {"name": "x", "latitude": 999, "longitude": 0}})
        self.assertEqual(self.core.load()["location"], before)


class Search(unittest.TestCase):
    def test_places_checked_and_language(self):
        layout = Layout()
        fetch = Fetch()
        core = layout.core(fetch)
        answer = core.search("Brooklyn", "it-IT")
        self.assertTrue(answer["ok"])
        self.assertEqual([place["region"] for place in answer["places"]], ["New York", "Michigan"])
        self.assertIn("language=it", fetch.urls[-1])
        self.assertEqual(core.search("B")["places"], [])
        fetch.fail = True
        self.assertEqual(core.search("Brooklyn"), {"ok": False, "places": []})


class Shapes(unittest.TestCase):
    def test_kinds_and_symbols(self):
        self.assertEqual(weather.kind_for(0, True), "sun")
        self.assertEqual(weather.kind_for(0, False), "moon")
        self.assertEqual(weather.kind_for(3), "cloud")
        self.assertEqual(weather.kind_for(63), "rain")
        self.assertEqual(weather.kind_for(73), "snow")
        self.assertEqual(weather.kind_for(95), "storm")
        self.assertEqual(weather.kind_for(None), "cloud")
        self.assertEqual(weather.symbol_for(3), "☁️")

    def test_units_for_locale(self):
        self.assertEqual(weather.units_for_locale("en-US"), "fahrenheit")
        self.assertEqual(weather.units_for_locale("en-GB"), "celsius")
        self.assertEqual(weather.units_for_locale("it"), "celsius")


if __name__ == "__main__":
    unittest.main()
