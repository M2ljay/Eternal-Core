"""Eternal Core 3.3.15: the Store theme (docs/eternal/CORE-UI.md, "Store theme").

Steam's store in Big Picture is a page of its own on the DevTools port (127.0.0.1:8080), out of reach of Core's
frontend. This module keeps one browser-level DevTools connection open while the theme is on, attaches only to page
targets on store.steampowered.com, and installs the in-page guard (GUARD_TEMPLATE) with
Page.addScriptToEvaluateOnNewDocument, so each new store document gets it before its first paint. The guard is the
only thing that turns the theme on, and only on an allowlisted page in Big Picture.

The allowlist is enforced three times, each failing closed:
  1. here: attach only on the store's exact host; evaluate only while the target's URL is on the allowlist (page_kind);
  2. in the page: the guard re-checks frame, scheme, host, port, html.GamepadMode and the path on every route change;
  3. in the CSS: every rule starts with html.GamepadMode[data-core-store].
Cart, checkout, sign-in, account, wallet and gift pages are never on the allowlist, are refused before it (NEVER), and
never get the guard installed (it returns before doing anything on them). No purchase button is ever selected.

Standard library only (Decky's frozen Windows Python).
"""
import base64
import json
import os
import re
import socket
import struct
import threading
import time
import urllib.parse
import urllib.request

STORE_HOST = "store.steampowered.com"
CEF_PORT = 8080

# The one allowlist, read here and serialised into the guard (guard_script): the page kind and an anchored regular
# expression on the lower-cased path. Python's re and JavaScript's RegExp read these patterns the same way.
ALLOWLIST = (
    ("home", r"^/$"),
    ("app", r"^/app/\d+(/[a-z0-9_\-]*)?/?$"),
    ("search", r"^/search/?$"),
    ("wishlist", r"^/wishlist(/(profiles/\d+|id/[a-z0-9_\-]+))?/?$"),
    ("sale", r"^/sale/[a-z0-9_\-]+/?$"),
    ("sale", r"^/specials/?$"),
    ("category", r"^/category/[a-z0-9_\-]+/?$"),
    ("category", r"^/(genre|tags/[a-z]{2,6})/[a-z0-9_%\-\.\+]+/?$"),
)
# Refused before the allowlist is read, whatever it says: purchase, wallet, sign-in, account and gift pages.
NEVER = ("/cart", "/checkout", "/login", "/join", "/account", "/steamaccount", "/wallet", "/gift", "/digitalgiftcards",
         "/twofactor", "/bundle", "/sub", "/widget", "/purchase", "/redeem", "/email", "/agecheck")
_SUSPICIOUS = ("//", "%2f", "%5c", "\\", "..")

STORE_CSS = r"""
/* Core Store theme v1. Applies only while the guard has set data-core-store on <html> (an allowlisted page in Big
 * Picture). No element or universal selectors, no :root variables, no purchase buttons; inside the purchase box only
 * colour, background, border and radius. Palette: black #000000, gunmetal #1A1D21, raised #2A2F36, crimson #E0314A,
 * crimson text #EA5A68, steel #D6DCE4, hint #9AA4AE, white #FFFFFF. Square corners. */
html.GamepadMode[data-core-store],html.GamepadMode[data-core-store] body.v6,html.GamepadMode[data-core-store] body.v7{background:#000000 !important;background-image:none !important}
html.GamepadMode[data-core-store] .responsive_page_template_content,html.GamepadMode[data-core-store] .page_content_ctn,html.GamepadMode[data-core-store] .home_page_content,html.GamepadMode[data-core-store] #search_results,html.GamepadMode[data-core-store] .search_results{--page-background:#000000;--gpGradient-StoreBackground:#000000;--gpStoreDarkestGrey:#1A1D21;--gpStoreDarkerGrey:#1A1D21;--gpStoreDarkGrey:#1A1D21;--gpStoreGrey:#2A2F36;--gpStoreLightGrey:#9AA4AE;--gpStoreLighterGrey:#9AA4AE;--gpStoreLightestGrey:#D6DCE4;--gpBackground-LightSofter:#1A1D21;--gpBackground-LightSoft:#1A1D21;--gpBackground-LightMedium:#2A2F36;--gpBackground-LightHard:#2A2F36;--gpBackground-LightHarder:#2A2F36;--gpColor-Blue:#E0314A;--gpColor-BlueHi:#EA5A68;--gpColor-DustyBlue:#9AA4AE;--gpColor-ChalkyBlue:#D6DCE4;--gpCorner-Small:0px;--gpCorner-Medium:0px;--gpCorner-Large:0px}
html.GamepadMode[data-core-store] .responsive_page_frame,html.GamepadMode[data-core-store] .responsive_page_content,html.GamepadMode[data-core-store] .responsive_page_template_content,html.GamepadMode[data-core-store] .page_background,html.GamepadMode[data-core-store] .game_page_background,html.GamepadMode[data-core-store] .home_cluster_ctn,html.GamepadMode[data-core-store] .home_page_body_ctn,html.GamepadMode[data-core-store] .tab_container,html.GamepadMode[data-core-store] .page_content_ctn{background-color:#000000 !important;background-image:none !important}
html.GamepadMode[data-core-store] .StoreMenuLoadingPlaceholder .PlaceholderInner{background:#000000 !important;box-shadow:none !important;backdrop-filter:none !important}
html.GamepadMode[data-core-store] .home_page_content h2,html.GamepadMode[data-core-store] .home_page_content .home_section_title,html.GamepadMode[data-core-store] .page_content_ctn h2,html.GamepadMode[data-core-store] .apphub_AppName,html.GamepadMode[data-core-store] #appHubAppName{color:#FFFFFF !important}
html.GamepadMode[data-core-store] .game_description_snippet,html.GamepadMode[data-core-store] .game_area_description,html.GamepadMode[data-core-store] .glance_details,html.GamepadMode[data-core-store] .tab_item_name,html.GamepadMode[data-core-store] .tab_item_details,html.GamepadMode[data-core-store] .search_name .title{color:#D6DCE4 !important}
html.GamepadMode[data-core-store] .release_date,html.GamepadMode[data-core-store] .dev_row .subtitle,html.GamepadMode[data-core-store] .tab_item_top_tags,html.GamepadMode[data-core-store] .search_released{color:#9AA4AE !important}
html.GamepadMode[data-core-store] .pill_tab_menu_item{background:#1A1D21 !important;color:#D6DCE4 !important;border-radius:0 !important;box-shadow:none !important}
html.GamepadMode[data-core-store] .pill_tab_menu_item.active{background:#1A1D21 !important;color:#FFFFFF !important;box-shadow:inset 0 -3px 0 #E0314A !important}
html.GamepadMode[data-core-store] .pill_tab_menu_item.gpfocus{background:#2A2F36 !important;color:#FFFFFF !important;box-shadow:inset 0 -3px 0 #E0314A !important;transform:translateY(-2px)}
html.GamepadMode[data-core-store] .tab_item,html.GamepadMode[data-core-store] .search_result_row,html.GamepadMode[data-core-store] .game_area_dlc_row,html.GamepadMode[data-core-store] .contenthub_specials_grid_cell,html.GamepadMode[data-core-store] .similar_grid_capsule{background:#1A1D21 !important;border-radius:0 !important;box-shadow:none !important;transition:transform 120ms ease-out,background-color 120ms ease-out}
html.GamepadMode[data-core-store] .tab_item.gpfocus,html.GamepadMode[data-core-store] .search_result_row.gpfocus,html.GamepadMode[data-core-store] .contenthub_specials_grid_cell.gpfocus,html.GamepadMode[data-core-store] .similar_grid_capsule.gpfocus{background:#2A2F36 !important;transform:translateY(-6px);box-shadow:inset 0 -3px 0 #E0314A !important}
html.GamepadMode[data-core-store] .store_capsule.gpfocus,html.GamepadMode[data-core-store] .store_main_capsule.gpfocus,html.GamepadMode[data-core-store] .home_area_spotlight.gpfocus,html.GamepadMode[data-core-store] .dailydeal_ctn.gpfocus,html.GamepadMode[data-core-store] .recommendation_carousel_item.gpfocus{transform:translateY(-6px);box-shadow:inset 0 -3px 0 #E0314A !important;border-radius:0 !important}
html.GamepadMode[data-core-store] .game_area_dlc_row.gpfocus{background:#2A2F36 !important;box-shadow:inset 3px 0 0 #E0314A !important}
html.GamepadMode[data-core-store]:has(.pill_tab_menu_item.gpfocus,.tab_item.gpfocus,.search_result_row.gpfocus,.contenthub_specials_grid_cell.gpfocus,.similar_grid_capsule.gpfocus,.store_capsule.gpfocus,.store_main_capsule.gpfocus,.home_area_spotlight.gpfocus,.dailydeal_ctn.gpfocus,.recommendation_carousel_item.gpfocus,.game_area_dlc_row.gpfocus,.app_tag.gpfocus) .gpfocusring{border-color:transparent !important}
html.GamepadMode[data-core-store] .app_tag{background:#2A2F36 !important;color:#D6DCE4 !important;border-radius:0 !important;box-shadow:none !important}
html.GamepadMode[data-core-store] .app_tag.gpfocus{background:#2A2F36 !important;color:#FFFFFF !important;box-shadow:inset 0 -3px 0 #E0314A !important}
html.GamepadMode[data-core-store] .discount_block,html.GamepadMode[data-core-store] .discount_prices{background:#1A1D21 !important;border-radius:0 !important}
html.GamepadMode[data-core-store] .discount_pct,html.GamepadMode[data-core-store] .search_discount span,html.GamepadMode[data-core-store] .discount_block .discount_pct{background:#E0314A !important;color:#FFFFFF !important;border-radius:0 !important}
html.GamepadMode[data-core-store] .discount_final_price,html.GamepadMode[data-core-store] .game_purchase_price,html.GamepadMode[data-core-store] .tab_item_discount .discount_final_price{color:#EA5A68 !important}
html.GamepadMode[data-core-store] .discount_original_price{color:#9AA4AE !important}
html.GamepadMode[data-core-store] .gpfocus .discount_final_price,html.GamepadMode[data-core-store] .gpfocus .game_purchase_price{color:#FFFFFF !important}
html.GamepadMode[data-core-store] .gpfocus .discount_block,html.GamepadMode[data-core-store] .gpfocus .discount_prices{background:#2A2F36 !important}
html.GamepadMode[data-core-store][data-core-store-page="app"] #game_highlights,html.GamepadMode[data-core-store][data-core-store-page="app"] .queue_ctn,html.GamepadMode[data-core-store][data-core-store-page="app"] .game_area_details_specs_ctn,html.GamepadMode[data-core-store][data-core-store-page="app"] .game_area_bubble{background:#1A1D21 !important;background-image:none !important;border-radius:0 !important}
html.GamepadMode[data-core-store][data-core-store-page="app"] .game_area_purchase_game{background:#1A1D21 !important;background-image:none !important;border-radius:0 !important;box-shadow:none !important}
html.GamepadMode[data-core-store][data-core-store-page="app"] .game_area_purchase_game h1,html.GamepadMode[data-core-store][data-core-store-page="app"] .game_area_purchase_game h2{color:#FFFFFF !important}
html.GamepadMode[data-core-store][data-core-store-page="app"] .game_purchase_action_bg{background:#000000 !important;border-radius:0 !important}
html.GamepadMode[data-core-store][data-core-store-page="search"] #term{background:#2A2F36 !important;color:#FFFFFF !important;border-radius:0 !important;border:0 !important}
html.GamepadMode[data-core-store][data-core-store-page="search"] #term.gpfocus{box-shadow:inset 0 -3px 0 #E0314A !important}
html.GamepadMode[data-core-store][data-core-store-page="sale"] .react_landing_background,html.GamepadMode[data-core-store][data-core-store-page="sale"] body.sale_page_n_section{background-color:#000000 !important}
/* 3.3.17 (N3, snapshots 113823 / 113831): the store's palette reader. v7's home, its menu and the app page's tags and
 * purchase rows draw Valve's navy and blue from hashed or Big Picture-only classes no rule above names, so the guard
 * reads each element's computed colours and marks what it is (STORE_PALETTE in the guard); these rules paint the marks.
 * Colour, background, border and radius only, except the lift, which the guard never marks inside a purchase box. */
html.GamepadMode[data-core-store] [data-core-store-pal="panel"]{background-color:#1A1D21 !important;background-image:none !important;border-radius:0 !important}
html.GamepadMode[data-core-store] [data-core-store-pal="raised"]{background-color:#2A2F36 !important;background-image:none !important;border-radius:0 !important;color:#D6DCE4 !important}
html.GamepadMode[data-core-store] [data-core-store-ink="steel"]{color:#D6DCE4 !important}
html.GamepadMode[data-core-store] [data-core-store-rule]{border-color:#2A2F36 !important}
html.GamepadMode[data-core-store] [data-core-store-lift]{transition:transform 120ms ease-out,background-color 120ms ease-out}
html.GamepadMode[data-core-store] [data-core-store-lift].gpfocus{background-color:#2A2F36 !important;color:#FFFFFF !important;transform:translateY(-6px);box-shadow:inset 0 -3px 0 #E0314A !important}
html.GamepadMode[data-core-store]:has([data-core-store-lift].gpfocus) .gpfocusring{border-color:transparent !important}
"""

# The in-page guard. The backend substitutes the allowlist, the refusals and the CSS (JSON-encoded). On a page that is
# not on the allowlist it returns before doing anything (no globals, no listeners, no style).
GUARD_TEMPLATE = r"""(function (ALLOW_SOURCE, NEVER, CSS_TEXT) {
  "use strict";
  var KEY = "__coreStoreTheme", STYLE_ID = "core-store-theme";
  var ALLOW = [];
  for (var a = 0; a < ALLOW_SOURCE.length; a++) ALLOW.push([ALLOW_SOURCE[a][0], new RegExp(ALLOW_SOURCE[a][1])]);
  function urlKind() {
    try {
      if (window.top !== window) return null;
      var loc = window.location;
      if (loc.protocol !== "https:" || loc.hostname !== "store.steampowered.com" || loc.port || loc.username || loc.password) return null;
      var path = (loc.pathname || "/").toLowerCase();
      if (path.indexOf("//") >= 0 || path.indexOf("%2f") >= 0 || path.indexOf("%5c") >= 0 || path.indexOf("\\") >= 0 || path.indexOf("..") >= 0) return null;
      for (var n = 0; n < NEVER.length; n++) if (path.indexOf(NEVER[n]) === 0) return null;
      for (var i = 0; i < ALLOW.length; i++) if (ALLOW[i][1].test(path)) return ALLOW[i][0];
    } catch (e) { /* any doubt: off */ }
    return null;
  }
  function pageKind() {
    var kind = urlKind();
    try { if (!kind || !document.documentElement || !document.documentElement.classList.contains("GamepadMode")) return null; } catch (e) { return null; }
    return kind;
  }
  if (window[KEY]) { window[KEY].enable(); return; }
  if (!urlKind()) return;
  var enabled = true, lastHref = "", lastKind = null;
  function off() {
    var root = document.documentElement;
    if (root) { root.removeAttribute("data-core-store"); root.removeAttribute("data-core-store-page"); }
    var style = document.getElementById(STYLE_ID);
    if (style) style.remove();
    lastKind = null;
  }
  function on(kind) {
    var root = document.documentElement, head = document.head;
    if (!root || !head) return;
    var style = document.getElementById(STYLE_ID);
    if (!style) { style = document.createElement("style"); style.id = STYLE_ID; style.textContent = CSS_TEXT; }
    if (style.parentNode !== head || head.lastElementChild !== style) head.appendChild(style);
    root.setAttribute("data-core-store-page", kind);
    root.setAttribute("data-core-store", "");
    lastKind = kind;
  }
  // 3.3.17 (N3): the palette reader. Each element under <body> is read once (computed colours only, never text) and
  // marked: a navy or grey-blue fill "panel" (gunmetal), a blue fill "raised", a blue gradient (no image) "panel", blue
  // text "steel", a blue rule "rule"; a marked fill outside a purchase box may lift on focus. Never read or marked: a
  // purchase button, a dropdown, a dialog or modal (the cart modal keeps Valve's look), a form field, an image; green
  // fills (Valve's buttons) and art backgrounds are left alone.
  var PAL = "data-core-store-pal", INK = "data-core-store-ink", RULE = "data-core-store-rule", LIFT = "data-core-store-lift", SEEN = "data-core-store-seen";
  var PER_PASS = 300, marks = 0;
  var SKIP_TAGS = { IMG: 1, PICTURE: 1, VIDEO: 1, CANVAS: 1, IFRAME: 1, INPUT: 1, SELECT: 1, OPTION: 1, TEXTAREA: 1, SCRIPT: 1, STYLE: 1, LINK: 1, NOSCRIPT: 1, SVG: 1 };
  var HANDS_OFF = /(^|\s)(btn_addtocart\S*|btn_green\S*|btnv6_green\S*|btn_purchase\S*|\S*dropdown\S*|FullModalOverlay|ModalOverlay\S*|newmodal\S*|modal_frame\S*)(\s|$)/i;
  var PURCHASE = /(^|\s)(game_area_purchase\S*|game_purchase_action\S*|purchase_area\S*)(\s|$)/;
  function rgba(text) {
    var m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/.exec(String(text || ""));
    if (!m) return null;
    var a = m[4] === undefined ? 1 : (m[4].charAt(m[4].length - 1) === "%" ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
    return { r: +m[1], g: +m[2], b: +m[3], a: a };
  }
  function green(c) { return c.g > c.r + 30 && c.g > c.b + 20; }
  function bluish(c) { return c.b > c.r + 15 && c.b >= c.g && !green(c); }
  function storePalette(cs) {
    var out = {};
    if (!cs) return out;
    var bg = rgba(cs.backgroundColor), image = String(cs.backgroundImage || "none");
    var w = parseFloat(cs.width) || 0, h = parseFloat(cs.height) || 0, radius = String(cs.borderTopLeftRadius || "0px");
    var knob = (radius.indexOf("%") >= 0 ? parseFloat(radius) >= 30 : (h > 0 && (parseFloat(radius) || 0) >= h / 2 - 0.5)) && w > 0 && w <= h * 2.5;
    if (/url\(/i.test(image)) return out;
    if (bg && bg.a > 0.02 && !knob && bluish(bg)) out.pal = (bg.b >= 150 || (bg.a < 0.6 && bg.b >= 120)) ? "raised" : "panel";
    else if ((!bg || bg.a <= 0.02) && /gradient\(/i.test(image) && String(cs.position) !== "absolute" && String(cs.position) !== "fixed") {
      var stops = image.match(/rgba?\([^)]*\)/g) || [], every = stops.length > 0;
      for (var s = 0; s < stops.length; s++) { var c = rgba(stops[s]); if (!c || c.a <= 0.02 || !bluish(c)) { every = false; break; } }
      if (every) out.pal = "panel";
    }
    var ink = rgba(cs.color);
    if (ink && ink.a > 0.2 && ink.b >= 180 && ink.b > ink.r + 60 && !green(ink)) out.ink = "steel";
    var edge = rgba(cs.borderBottomColor), edgeWidth = parseFloat(cs.borderBottomWidth) || 0;
    if (edgeWidth > 0 && edge && edge.a > 0.05 && edge.b >= 120 && edge.b > edge.r + 40) out.rule = true;
    return out;
  }
  function markPalette(limit) {
    var body = document.body, view = document.defaultView || window, looked = 0;
    if (!body || !view || typeof view.getComputedStyle !== "function") return 0;
    var queue = [[body, false]];
    while (queue.length && looked < limit) {
      var item = queue.shift(), element = item[0], inPurchase = item[1], kids;
      try { kids = element.children ? Array.prototype.slice.call(element.children) : []; } catch (e) { kids = []; }
      for (var k = 0; k < kids.length; k++) {
        var child = kids[k], tag = String(child.tagName || "").toUpperCase(), classes = "";
        try { classes = String(child.className && child.className.baseVal !== undefined ? child.className.baseVal : (child.className || "")); } catch (e) { classes = ""; }
        if (SKIP_TAGS[tag] || HANDS_OFF.test(classes)) continue;
        try { if (child.getAttribute("role") === "dialog" || child.getAttribute("aria-modal") === "true") continue; } catch (e) { continue; }
        var purchase = inPurchase || PURCHASE.test(classes);
        var seen = false;
        try { seen = child.hasAttribute(SEEN); } catch (e) { seen = true; }
        if (!seen) {
          looked++;
          var found = {};
          try { found = storePalette(view.getComputedStyle(child)); } catch (e) { found = {}; }
          try {
            child.setAttribute(SEEN, "");
            if (found.pal) { child.setAttribute(PAL, found.pal); if (!purchase) child.setAttribute(LIFT, ""); }
            if (found.ink) child.setAttribute(INK, found.ink);
            if (found.rule) child.setAttribute(RULE, "");
            if (found.pal || found.ink || found.rule) marks++;
          } catch (e) { /* Left as Valve draws it. */ }
        }
        queue.push([child, purchase]);
      }
    }
    return looked;
  }
  function paint() {
    if (!lastKind) return;
    try { markPalette(PER_PASS); } catch (e) { /* Valve's look stays. */ }
  }
  function check() {
    lastHref = window.location.href;
    var kind = enabled ? pageKind() : null;
    if (kind) { on(kind); paint(); } else off();
  }
  window.addEventListener("popstate", check, true);
  window.addEventListener("hashchange", check, true);
  window.addEventListener("pageshow", check, true);
  if (window.navigation && window.navigation.addEventListener) {
    window.navigation.addEventListener("navigate", function () { off(); }, true);
    window.navigation.addEventListener("navigatesuccess", check, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check, { once: true });
  window.setInterval(function () {
    if (window.location.href !== lastHref || (lastKind && !document.getElementById(STYLE_ID))) check();
    else paint();
  }, 1000);
  window[KEY] = {
    check: check,
    enable: function () { enabled = true; check(); },
    disable: function () { enabled = false; off(); },
    state: function () { return { on: lastKind !== null, page: lastKind, marks: marks }; }
  };
  check();
})(__CORE_STORE_ALLOW__, __CORE_STORE_NEVER__, __CORE_STORE_CSS__);"""

DISABLE_SCRIPT = "(function(){var t=window.__coreStoreTheme;if(t)t.disable();})()"


def _split(url):
    try:
        parts = urllib.parse.urlsplit(str(url or ""))
        port = parts.port
    except ValueError:
        return None
    if parts.scheme != "https" or parts.username or parts.password or port is not None:
        return None
    if (parts.hostname or "").lower() != STORE_HOST:
        return None
    return parts


def is_store_host(url):
    """True for an https URL on exactly store.steampowered.com, with no port and no user info."""
    return _split(url) is not None


def page_kind(url):
    """The allowlisted kind of a store page ("home", "app", ...), or None for every other URL."""
    parts = _split(url)
    if parts is None:
        return None
    path = (parts.path or "/").lower()
    if any(mark in path for mark in _SUSPICIOUS) or any(path.startswith(prefix) for prefix in NEVER):
        return None
    for kind, pattern in ALLOWLIST:
        if re.match(pattern, path):
            return kind
    return None


def guard_script():
    return (GUARD_TEMPLATE.replace("__CORE_STORE_ALLOW__", json.dumps([list(item) for item in ALLOWLIST]))
            .replace("__CORE_STORE_NEVER__", json.dumps(list(NEVER)))
            .replace("__CORE_STORE_CSS__", json.dumps(STORE_CSS)))


class StorePlanner:
    """The attach and detach decisions, without I/O: each method answers the DevTools commands to send."""

    def __init__(self, guard=None):
        self.guard = guard or guard_script()
        self.enabled = False
        self.targets = {}
        self.sessions = {}
        self.scripts = {}
        self.attaching = set()
        self._pending = {}
        self._next = 0
        # The target types seen on the store host (a page Steam lists as anything but "page" is never attached).
        self.page_types = set()

    def _command(self, method, params=None, session=None, kind=None, target=None):
        self._next += 1
        command = {"id": self._next, "method": method, "params": params or {}}
        if session:
            command["sessionId"] = session
        if kind:
            self._pending[self._next] = (kind, target)
        return command

    def start(self):
        return [self._command("Target.setDiscoverTargets", {"discover": True})]

    def set_enabled(self, on):
        on = on is True
        commands = []
        if on and not self.enabled:
            self.enabled = True
            for target, url in list(self.targets.items()):
                commands += self._attach(target, url)
        elif not on and self.enabled:
            self.enabled = False
            self.attaching.clear()
            for target in list(self.sessions):
                commands += self._release(target)
        return commands

    def _attach(self, target, url):
        if not self.enabled or not is_store_host(url) or target in self.sessions or target in self.attaching:
            return []
        self.attaching.add(target)
        return [self._command("Target.attachToTarget", {"targetId": target, "flatten": True}, kind="attach", target=target)]

    def _release(self, target):
        session = self.sessions.pop(target, None)
        identifier = self.scripts.pop(target, None)
        if not session:
            return []
        commands = []
        # Only ever evaluated on an allowlisted page; elsewhere the guard has already turned itself off.
        if page_kind(self.targets.get(target)):
            commands.append(self._command("Runtime.evaluate", {"expression": DISABLE_SCRIPT, "returnByValue": True}, session=session))
        if identifier:
            commands.append(self._command("Page.removeScriptToEvaluateOnNewDocument", {"identifier": identifier}, session=session))
        commands.append(self._command("Target.detachFromTarget", {"sessionId": session}))
        return commands

    def _evaluate(self, target):
        session = self.sessions.get(target)
        if not session or not self.enabled or not page_kind(self.targets.get(target)):
            return []
        return [self._command("Runtime.evaluate", {"expression": self.guard, "returnByValue": True}, session=session)]

    def on_message(self, message):
        if not isinstance(message, dict):
            return []
        if "id" in message and "method" not in message:
            return self._on_result(message)
        method, params = message.get("method"), message.get("params") or {}
        if method in ("Target.targetCreated", "Target.targetInfoChanged"):
            return self._on_target(params.get("targetInfo") or {})
        if method == "Target.targetDestroyed":
            target = params.get("targetId")
            self.targets.pop(target, None)
            self.sessions.pop(target, None)
            self.scripts.pop(target, None)
            self.attaching.discard(target)
            return []
        if method == "Target.attachedToTarget":
            return self._on_attached(params)
        if method == "Target.detachedFromTarget":
            session = params.get("sessionId")
            for target, known in list(self.sessions.items()):
                if known == session:
                    self.sessions.pop(target, None)
                    self.scripts.pop(target, None)
            return []
        return []

    def _on_target(self, info):
        target, url = info.get("targetId"), str(info.get("url") or "")
        if target and is_store_host(url):
            self.page_types.add(str(info.get("type") or "")[:20])
        if not target or info.get("type") != "page":
            return []
        previous = self.targets.get(target)
        if not is_store_host(url):
            self.targets.pop(target, None)
            self.attaching.discard(target)
            return self._release(target) if target in self.sessions else []
        self.targets[target] = url
        if target not in self.sessions:
            return self._attach(target, url)
        return self._evaluate(target) if url != previous else []

    def _on_attached(self, params):
        session = params.get("sessionId")
        info = params.get("targetInfo") or {}
        target, url = info.get("targetId"), str(info.get("url") or "")
        if not session or not target:
            return []
        self.attaching.discard(target)
        if not self.enabled or info.get("type") != "page" or not is_store_host(url):
            return [self._command("Target.detachFromTarget", {"sessionId": session})]
        self.targets[target] = url
        self.sessions[target] = session
        return [self._command("Page.addScriptToEvaluateOnNewDocument", {"source": self.guard}, session=session, kind="script", target=target)] + self._evaluate(target)

    def _on_result(self, message):
        kind, target = self._pending.pop(message.get("id"), (None, None))
        if kind == "attach" and "error" in message:
            self.attaching.discard(target)
        elif kind == "script":
            identifier = ((message.get("result") or {}).get("identifier"))
            if identifier and target in self.sessions:
                self.scripts[target] = identifier
        return []


class _WebSocket:
    """A minimal WebSocket client for the local DevTools port (text frames, ping answered, close honoured)."""

    def __init__(self, url, timeout=3.0):
        parsed = urllib.parse.urlparse(url)
        host = parsed.hostname or ""
        if parsed.scheme != "ws" or host not in ("127.0.0.1", "localhost"):
            raise ValueError("DevTools socket must be local")
        port = parsed.port or CEF_PORT
        path = (parsed.path or "/") + (("?" + parsed.query) if parsed.query else "")
        self._sock = socket.create_connection((host, port), timeout=timeout)
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        self._sock.sendall((f"GET {path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                            f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode("ascii"))
        buffer = b""
        while b"\r\n\r\n" not in buffer:
            chunk = self._sock.recv(4096)
            if not chunk or len(buffer) > 16384:
                raise OSError("DevTools handshake failed")
            buffer += chunk
        head, _, self._buffer = buffer.partition(b"\r\n\r\n")
        if b" 101 " not in head.split(b"\r\n", 1)[0]:
            raise OSError("DevTools handshake refused")
        self._parts = b""

    def _frame(self, opcode, payload):
        frame = bytearray([0x80 | opcode])
        length = len(payload)
        if length < 126:
            frame.append(0x80 | length)
        elif length < 65536:
            frame.append(0x80 | 126); frame.extend(struct.pack("!H", length))
        else:
            frame.append(0x80 | 127); frame.extend(struct.pack("!Q", length))
        mask = os.urandom(4)
        frame.extend(mask)
        frame.extend(byte ^ mask[i % 4] for i, byte in enumerate(payload))
        return bytes(frame)

    def send(self, message):
        self._sock.sendall(self._frame(0x1, json.dumps(message).encode("utf-8")))

    def _need(self, count):
        while len(self._buffer) < count:
            chunk = self._sock.recv(65536)
            if not chunk:
                raise OSError("DevTools socket closed")
            self._buffer += chunk

    def receive(self, timeout=0.5, maximum=8 * 1024 * 1024):
        """The next JSON message, or None when nothing arrived within the timeout."""
        self._sock.settimeout(timeout)
        while True:
            try:
                self._need(2)
            except socket.timeout:
                return None
            self._sock.settimeout(5.0)
            first, second = self._buffer[0], self._buffer[1]
            length, offset = second & 0x7F, 2
            if length == 126:
                self._need(4); length = struct.unpack("!H", self._buffer[2:4])[0]; offset = 4
            elif length == 127:
                self._need(10); length = struct.unpack("!Q", self._buffer[2:10])[0]; offset = 10
            masked = bool(second & 0x80)
            if masked:
                offset += 4
            if length > maximum:
                raise OSError("DevTools message too large")
            self._need(offset + length)
            payload = self._buffer[offset:offset + length]
            if masked:
                mask = self._buffer[offset - 4:offset]
                payload = bytes(byte ^ mask[i % 4] for i, byte in enumerate(payload))
            self._buffer = self._buffer[offset + length:]
            opcode = first & 0x0F
            if opcode == 0x8:
                raise OSError("DevTools socket closed")
            if opcode == 0x9:
                self._sock.sendall(self._frame(0xA, payload))
                continue
            if opcode in (0x1, 0x0):
                self._parts += payload
                if len(self._parts) > maximum:
                    raise OSError("DevTools message too large")
                if first & 0x80:
                    text, self._parts = self._parts, b""
                    try:
                        return json.loads(text.decode("utf-8"))
                    except ValueError:
                        return {}
            self._sock.settimeout(timeout)

    def close(self):
        try:
            self._sock.sendall(self._frame(0x8, b""))
        except OSError:
            pass
        try:
            self._sock.close()
        except OSError:
            pass


def browser_socket_url(port=CEF_PORT, opener=None):
    """The browser-level DevTools socket of the local Steam client, or None."""
    opener = opener or urllib.request.urlopen
    try:
        with opener(f"http://127.0.0.1:{port}/json/version", timeout=2) as response:
            info = json.loads(response.read(65536).decode("utf-8"))
    except Exception:
        return None
    url = info.get("webSocketDebuggerUrl") if isinstance(info, dict) else None
    if not isinstance(url, str):
        return None
    parsed = urllib.parse.urlparse(url)
    return url if parsed.scheme == "ws" and parsed.hostname in ("127.0.0.1", "localhost") else None


class StoreThemeInjector:
    """Keeps the DevTools connection while the theme is on; none at all while it is off."""

    def __init__(self, port=CEF_PORT, connect=None, socket_url=None, log=None):
        self._port = port
        self._connect = connect or _WebSocket
        self._socket_url = socket_url or (lambda: browser_socket_url(port))
        self._log = log or (lambda *_: None)
        self._wanted = False
        self._stopping = False
        self._wake = threading.Event()
        self._lock = threading.Lock()
        self._thread = None
        self.connected = False
        self.planner = None
        # 3.3.15 (N3): the last thing that happened, for the snapshot (never a URL or page text).
        self.last = "off"

    def set_enabled(self, on):
        with self._lock:
            self._wanted = on is True
            if self._wanted and (self._thread is None or not self._thread.is_alive()) and not self._stopping:
                self._thread = threading.Thread(target=self._run, name="core-store-theme", daemon=True)
                self._thread.start()
        self._wake.set()

    def state(self):
        planner = self.planner
        return {"enabled": self._wanted, "connected": self.connected, "attached": len(planner.sessions) if planner else 0,
                "storeTargets": len(planner.targets) if planner else 0, "scripts": len(planner.scripts) if planner else 0,
                "pageTypes": sorted(planner.page_types)[:8] if planner else [], "last": self.last}

    def stop(self):
        with self._lock:
            self._stopping = True
            self._wanted = False
        self._wake.set()

    def _run(self):
        delay = 2.0
        while True:
            with self._lock:
                wanted, stopping = self._wanted, self._stopping
            if stopping or not wanted:
                return
            url = self._socket_url()
            socket_ = None
            try:
                if not url:
                    raise OSError("no DevTools port")
                socket_ = self._connect(url)
                self.connected = True
                self.last = "connected"
                self._log("Core store theme: DevTools connected")
                delay = 2.0
                self._session(socket_)
            except Exception as error:
                self.last = "error:" + type(error).__name__
                self._log("Core store theme: DevTools connection unavailable: %s", type(error).__name__)
            finally:
                self.connected = False
                if socket_ is not None:
                    socket_.close()
            with self._lock:
                if self._stopping or not self._wanted:
                    return
            self._wake.wait(delay)
            self._wake.clear()
            delay = min(delay * 2, 30.0)

    def _session(self, socket_):
        planner = self.planner = StorePlanner()
        for command in planner.start() + planner.set_enabled(True):
            socket_.send(command)
        while True:
            with self._lock:
                wanted = self._wanted and not self._stopping
            if not wanted:
                for command in planner.set_enabled(False):
                    socket_.send(command)
                deadline = time.monotonic() + 1.0
                while time.monotonic() < deadline:
                    if socket_.receive(timeout=0.2) is None:
                        break
                return
            message = socket_.receive(timeout=0.5)
            if message is None:
                continue
            if isinstance(message, dict) and message.get("method") == "Target.attachedToTarget":
                self.last = "attached"
                self._log("Core store theme: attached to a store page")
            elif isinstance(message, dict) and "error" in message and "method" not in message:
                self.last = "refused:" + str((message.get("error") or {}).get("message") or "")[:60]
                self._log("Core store theme: DevTools refused a command: %s", self.last)
            for command in planner.on_message(message):
                socket_.send(command)


def load_enabled(path):
    try:
        with open(path, "r", encoding="utf-8") as handle:
            return json.load(handle).get("enabled") is True
    except Exception:
        return False


def save_enabled(path, enabled):
    folder = os.path.dirname(path)
    if folder:
        os.makedirs(folder, exist_ok=True)
    temporary = path + ".tmp"
    with open(temporary, "w", encoding="utf-8") as handle:
        json.dump({"enabled": enabled is True}, handle)
    os.replace(temporary, path)
    return enabled is True
