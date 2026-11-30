"""Core's Store theme (quick_settings/store_theme.py): the URL guard and the injector's attach/detach decisions."""
import importlib.util
import json
import os
import re
import tempfile
import unittest

_PATH = os.path.join(os.path.dirname(__file__), "..", "quick_settings", "store_theme.py")
_spec = importlib.util.spec_from_file_location("core_store_theme_under_test", _PATH)
store = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(store)

S = "https://store.steampowered.com"
ALLOWED = [("/", "home"), ("/app/730/CounterStrike_2/", "app"), ("/app/730", "app"), ("/search/?term=x", "search"),
           ("/wishlist/profiles/76561198000000000/", "wishlist"), ("/wishlist/", "wishlist"), ("/sale/blackfriday", "sale"),
           ("/specials", "sale"), ("/category/action/", "category"), ("/tags/en/Roguelike/", "category"),
           ("/genre/Free%20to%20Play/", "category")]
REFUSED = [S + "/cart/", S + "/checkout/", S + "/login/", S + "/login/?redir=app%2F730", S + "/join/", S + "/account/",
           S + "/account/history/", S + "/steamaccount/addfunds", S + "/digitalgiftcards/", S + "/gift/123", S + "/wallet",
           S + "/twofactor/manage", S + "/app/730/../../cart/", S + "//cart/", S + "/app/730%2f..%2fcart", S + "/bundle/232/",
           S + "/sub/54029/", S + "/widget/730/", "https://checkout.steampowered.com/checkout/", "https://login.steampowered.com/",
           "https://help.steampowered.com/", "https://steamcommunity.com/", "https://store.steampowered.com.evil.example/",
           "http://store.steampowered.com/", "https://store.steampowered.com:444/", "https://user@store.steampowered.com/",
           "", None, "not a url", "https://steamloopback.host/routes/library"]


class UrlGuard(unittest.TestCase):
    def test_allowlisted_pages(self):
        for path, kind in ALLOWED:
            self.assertEqual(store.page_kind(S + path), kind, path)

    def test_purchase_account_sign_in_and_gift_pages_are_refused(self):
        for url in REFUSED:
            self.assertIsNone(store.page_kind(url), url)

    def test_store_host_is_exact(self):
        self.assertTrue(store.is_store_host(S + "/cart/"), "attached, but the guard and page_kind refuse the page")
        for url in ("https://checkout.steampowered.com/", "https://store.steampowered.com.evil.example/", "http://store.steampowered.com/",
                    "https://store.steampowered.com:444/", "https://steamloopback.host/"):
            self.assertFalse(store.is_store_host(url), url)

    def test_never_list_wins_over_the_allowlist(self):
        for prefix in ("/cart", "/checkout", "/login", "/account", "/wallet", "/gift"):
            self.assertIn(prefix, store.NEVER)
        for _, pattern in store.ALLOWLIST:
            self.assertTrue(pattern.startswith("^") and pattern.endswith("$"), pattern)

    def test_guard_carries_the_same_allowlist(self):
        guard = store.guard_script()
        self.assertIn(json.dumps([list(item) for item in store.ALLOWLIST]), guard)
        self.assertIn(json.dumps(list(store.NEVER)), guard)
        self.assertNotIn("__CORE_STORE_", guard)
        self.assertIn("if (!urlKind()) return;", guard, "nothing at all is installed on a page off the allowlist")


class Css(unittest.TestCase):
    def test_every_rule_is_gated_and_no_purchase_button_or_layout_is_touched(self):
        css = re.sub(r"/\*.*?\*/", "", store.STORE_CSS, flags=re.S)
        for rule in [part for part in css.split("}") if "{" in part]:
            selectors = rule.split("{")[0]
            for selector in [item.strip() for item in re.split(r",(?![^(]*\))", selectors) if item.strip()]:
                self.assertTrue(selector.startswith("html.GamepadMode[data-core-store]"), selector)
        lowered = css.lower()
        for forbidden in ("btn_addtocart", "btn_green", "btnv6_green", "pointer-events", "display:", "visibility", "cart", "checkout",
                          "z-index", "position:", "content:", ":root"):
            self.assertNotIn(forbidden, lowered, forbidden)
        self.assertNotRegex(lowered, r"(^|[\s,{}])(a|button|input|select|\*)\s*[{,]", "no element or universal selectors")
        self.assertNotRegex(lowered, r"#1a9fff|gradient\(|blur\(|drop-shadow")


def info(target, url, kind="page"):
    return {"targetId": target, "type": kind, "url": url}


class Planner(unittest.TestCase):
    def setUp(self):
        self.planner = store.StorePlanner(guard="GUARD")

    def methods(self, commands):
        return [command["method"] for command in commands]

    def attach(self, target="T1", url=S + "/", session="S1"):
        self.planner.on_message({"method": "Target.targetCreated", "params": {"targetInfo": info(target, url)}})
        return self.planner.on_message({"method": "Target.attachedToTarget", "params": {"sessionId": session, "targetInfo": info(target, url)}})

    def test_nothing_happens_while_off(self):
        self.assertEqual(self.methods(self.planner.start()), ["Target.setDiscoverTargets"])
        self.assertEqual(self.planner.on_message({"method": "Target.targetCreated", "params": {"targetInfo": info("T1", S + "/")}}), [])

    def test_attaches_only_to_store_page_targets(self):
        self.planner.set_enabled(True)
        for target, url, kind in (("A", "https://steamloopback.host/routes/library", "page"), ("B", "https://checkout.steampowered.com/", "page"),
                                  ("C", S + "/", "iframe"), ("D", S + "/", "service_worker")):
            self.assertEqual(self.planner.on_message({"method": "Target.targetCreated", "params": {"targetInfo": info(target, url, kind)}}), [], target)
        commands = self.planner.on_message({"method": "Target.targetCreated", "params": {"targetInfo": info("T1", S + "/app/730")}})
        self.assertEqual(self.methods(commands), ["Target.attachToTarget"])
        self.assertEqual(commands[0]["params"], {"targetId": "T1", "flatten": True})
        self.assertEqual(self.planner.on_message({"method": "Target.targetInfoChanged", "params": {"targetInfo": info("T1", S + "/app/730")}}), [], "attach once")

    def test_attached_store_page_gets_the_guard_then_the_identifier_is_kept(self):
        self.planner.set_enabled(True)
        commands = self.attach()
        self.assertEqual(self.methods(commands), ["Page.addScriptToEvaluateOnNewDocument", "Runtime.evaluate"])
        self.assertTrue(all(command["sessionId"] == "S1" for command in commands))
        self.assertEqual(commands[0]["params"]["source"], "GUARD")
        self.planner.on_message({"id": commands[0]["id"], "result": {"identifier": "7"}})
        self.assertEqual(self.planner.scripts, {"T1": "7"})

    def test_a_store_page_off_the_allowlist_is_never_evaluated(self):
        self.planner.set_enabled(True)
        commands = self.attach(url=S + "/cart/")
        self.assertEqual(self.methods(commands), ["Page.addScriptToEvaluateOnNewDocument"], "the guard returns at once on a new cart document")
        commands = self.planner.on_message({"method": "Target.targetInfoChanged", "params": {"targetInfo": info("T1", S + "/checkout/")}})
        self.assertEqual(commands, [])
        commands = self.planner.on_message({"method": "Target.targetInfoChanged", "params": {"targetInfo": info("T1", S + "/search/")}})
        self.assertEqual(self.methods(commands), ["Runtime.evaluate"], "back on an allowlisted page")

    def test_leaving_the_store_detaches_without_evaluating(self):
        self.planner.set_enabled(True)
        first = self.attach()
        self.planner.on_message({"id": first[0]["id"], "result": {"identifier": "7"}})
        commands = self.planner.on_message({"method": "Target.targetInfoChanged", "params": {"targetInfo": info("T1", "https://checkout.steampowered.com/checkout/")}})
        self.assertEqual(self.methods(commands), ["Page.removeScriptToEvaluateOnNewDocument", "Target.detachFromTarget"])
        self.assertEqual(self.planner.sessions, {})

    def test_switching_off_disables_removes_and_detaches(self):
        self.planner.set_enabled(True)
        first = self.attach()
        self.planner.on_message({"id": first[0]["id"], "result": {"identifier": "7"}})
        commands = self.planner.set_enabled(False)
        self.assertEqual(self.methods(commands), ["Runtime.evaluate", "Page.removeScriptToEvaluateOnNewDocument", "Target.detachFromTarget"])
        self.assertEqual(commands[0]["params"]["expression"], store.DISABLE_SCRIPT)
        self.assertEqual(commands[1]["params"], {"identifier": "7"})
        self.assertEqual(commands[2]["params"], {"sessionId": "S1"})
        self.assertEqual((self.planner.sessions, self.planner.scripts), ({}, {}))

    def test_switching_off_on_a_cart_page_never_evaluates_there(self):
        self.planner.set_enabled(True)
        self.attach(url=S + "/cart/")
        self.assertEqual(self.methods(self.planner.set_enabled(False)), ["Target.detachFromTarget"])

    def test_switching_on_again_attaches_the_known_store_pages(self):
        self.planner.set_enabled(True)
        self.attach()
        self.planner.set_enabled(False)
        commands = self.planner.set_enabled(True)
        self.assertEqual(self.methods(commands), ["Target.attachToTarget"])

    def test_an_attachment_that_arrives_after_switching_off_is_dropped(self):
        self.planner.set_enabled(True)
        self.planner.on_message({"method": "Target.targetCreated", "params": {"targetInfo": info("T1", S + "/")}})
        self.planner.set_enabled(False)
        commands = self.planner.on_message({"method": "Target.attachedToTarget", "params": {"sessionId": "S1", "targetInfo": info("T1", S + "/")}})
        self.assertEqual(self.methods(commands), ["Target.detachFromTarget"])

    def test_destroyed_and_detached_targets_are_forgotten(self):
        self.planner.set_enabled(True)
        self.attach()
        self.planner.on_message({"method": "Target.detachedFromTarget", "params": {"sessionId": "S1"}})
        self.assertEqual(self.planner.sessions, {})
        self.planner.on_message({"method": "Target.targetDestroyed", "params": {"targetId": "T1"}})
        self.assertEqual(self.planner.targets, {})

    def test_a_failed_attach_can_be_retried(self):
        self.planner.set_enabled(True)
        commands = self.planner.on_message({"method": "Target.targetCreated", "params": {"targetInfo": info("T1", S + "/")}})
        self.planner.on_message({"id": commands[0]["id"], "error": {"message": "No target"}})
        self.assertEqual(self.planner.attaching, set())


class FakeSocket:
    def __init__(self, messages):
        self.messages, self.sent, self.closed = list(messages), [], False

    def send(self, message):
        self.sent.append(message)

    def receive(self, timeout=0.5):
        return self.messages.pop(0) if self.messages else None

    def close(self):
        self.closed = True


class Injector(unittest.TestCase):
    def test_no_connection_while_off_and_one_session_while_on(self):
        sockets = []

        def connect(url):
            sockets.append(FakeSocket([{"method": "Target.targetCreated", "params": {"targetInfo": info("T1", S + "/")}}]))
            return sockets[-1]

        injector = store.StoreThemeInjector(connect=connect, socket_url=lambda: "ws://127.0.0.1:8080/devtools/browser/x")
        self.assertEqual(sockets, [])
        injector.set_enabled(True)
        for _ in range(200):
            if sockets and any(command["method"] == "Target.attachToTarget" for command in sockets[0].sent):
                break
            threading_sleep(0.01)
        self.assertEqual([command["method"] for command in sockets[0].sent][:2], ["Target.setDiscoverTargets", "Target.attachToTarget"])
        injector.set_enabled(False)
        injector._thread.join(3)
        self.assertFalse(injector._thread.is_alive())
        self.assertTrue(sockets[0].closed)

    def test_only_a_local_socket_is_used(self):
        with self.assertRaises(ValueError):
            store._WebSocket("ws://example.com:8080/devtools/browser/x")

        class Response:
            def __init__(self, body): self.body = body
            def __enter__(self): return self
            def __exit__(self, *_): return False
            def read(self, *_): return self.body

        remote = json.dumps({"webSocketDebuggerUrl": "ws://10.0.0.2:8080/devtools/browser/x"}).encode()
        self.assertIsNone(store.browser_socket_url(opener=lambda *_a, **_k: Response(remote)))
        local = json.dumps({"webSocketDebuggerUrl": "ws://127.0.0.1:8080/devtools/browser/x"}).encode()
        self.assertEqual(store.browser_socket_url(opener=lambda *_a, **_k: Response(local)), "ws://127.0.0.1:8080/devtools/browser/x")

    def test_the_switch_persists_and_defaults_off(self):
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "store-theme.json")
            self.assertFalse(store.load_enabled(path))
            store.save_enabled(path, True)
            self.assertTrue(store.load_enabled(path))
            store.save_enabled(path, False)
            self.assertFalse(store.load_enabled(path))


def threading_sleep(seconds):
    import time
    time.sleep(seconds)


if __name__ == "__main__":
    unittest.main()
