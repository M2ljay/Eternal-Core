// Eternal Core 3.4.24 (QUEUE-3.4.15 AD4, AD14-AD17; joint list P0 #2-#4, P1 #10): Warp held until the game's window,
// Walkthrough under Guides in the game overlay's menu, the 56 px rail while the game's sub-menu is open, the controller
// layout card only while Controller settings has the focus, the in-game UI Tour pass, and TV brightness in Quick Access.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const agent = (file) => readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", file), "utf8");

// ---- AD4: TV brightness ----

test("AD4: the agent asks the brightness key alone when the TV refused the combined picture read", () => {
  const tv = agent("TvControl.cs"), protocol = agent("LgWebOsProtocol.cs");
  assert.match(protocol, /GetPictureKeyMessage\(string id, string key\) =>\r?\n\s*key is "oledLight" or "backlight" \?/);
  assert.match(tv, /if \(picture\.OledLight is null && picture\.Backlight is null\)\r?\n\s*\{\r?\n\s*bool oledFirst = _brightnessIsOled \?\? true;/);
  assert.match(tv, /GetPictureKeyMessage\(id, name\)/);
});

test("AD4: Quick Access asks the picture again when it gave the mode but no brightness", () => {
  const panel = source("ControlCenter.tsx");
  assert.match(panel, /if \(next\?\.ok && next\.mode\) \{ setPictureMode\(next\.mode\); rememberPictureMode\(next\.mode\); if \(level !== null\) return; \}/);
  assert.match(panel, /rows\.includes\("brightness"\) && tvLevel !== null/);
});
