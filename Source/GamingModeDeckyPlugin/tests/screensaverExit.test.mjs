import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// 3.4.10 (Vonn: leaving the screensaver showed the UI, then the Core wake logo, then the UI again): the saver's poll
// only saw the saver end after Steam had already restored the UI, so the wake beat played on top of it. No wake beat
// (previewBoot) follows the screensaver any more.
const src = fs.readFileSync(new URL('../src/circlesScreensaver.ts', import.meta.url), 'utf8');

test('screensaver exit plays no wake beat', () => {
  assert.ok(!/previewBoot/.test(src), 'circlesScreensaver.ts does not call or import previewBoot');
  assert.ok(!/from\s+["']\.\/coreBoot["']/.test(src), 'circlesScreensaver.ts does not import coreBoot');
  assert.ok(!/["']wake["']/.test(src), 'no "wake" beat is started from the saver');
  assert.match(src, /if\s*\(\s*wasActive\s*\)\s*wasActive\s*=\s*false\s*;/, 'the saver ending only clears its own state');
});
