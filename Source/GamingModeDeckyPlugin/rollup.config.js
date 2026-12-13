// La versione 1.0.2 di @decky/rollup esporta la funzione solo come default;
// versioni piu' recenti la espongono anche col nome. Accettiamo entrambe le
// forme, cosi' un aggiornamento del pacchetto non ferma la build.
import * as deckyRollup from "@decky/rollup";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const deckyPlugin = deckyRollup.deckyPlugin ?? deckyRollup.default;

const config = deckyPlugin({});
config.plugins.unshift({
  name: "editorial-webp",
  load(id) {
    if (id.endsWith(".webp")) {
      return `export default ${JSON.stringify("data:image/webp;base64," + readFileSync(id).toString("base64"))};`;
    }
  },
});
// Eternal Core 3.5.2 (speed): the bundled plugin catalog (catalog/plugins.json, ~850 KB) ships as one JSON string read
// the first time the store touches it, not as an object literal Steam parses and builds while Core loads.
config.plugins.unshift({
  name: "core-lazy-catalog",
  resolveId(source, importer) {
    if (!source.endsWith("catalog/plugins.json") || !importer) return null;
    return `${resolve(dirname(importer.replace(/\?.*$/, "")), source)}?core-lazy-json`;
  },
  load(id) {
    if (!id.endsWith("?core-lazy-json")) return null;
    const text = JSON.stringify(JSON.parse(readFileSync(id.slice(0, -"?core-lazy-json".length), "utf8")));
    return `const raw = ${JSON.stringify(text)};${"\n"}let value;${"\n"}const read = () => (value ??= JSON.parse(raw));${"\n"}` +
      "export default new Proxy({}, { get: (_t, k) => read()[k], has: (_t, k) => k in read(), ownKeys: () => Reflect.ownKeys(read()), " +
      "getOwnPropertyDescriptor: (_t, k) => { const d = Reflect.getOwnPropertyDescriptor(read(), k); if (d) d.configurable = true; return d; } });";
  },
});
export default config;
