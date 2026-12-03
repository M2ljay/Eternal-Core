// Loads src/*.ts(x) modules for tests (and tools/render-core-frames.mjs): each file is transpiled to CommonJS and run
// in this realm; relative imports are followed, anything named in `stubs` (e.g. "./decky") is handed over instead.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const options = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true };

export function loadTs(file, stubs = {}, cache = new Map()) {
  const path = join(src, file);
  if (cache.has(path)) return cache.get(path);
  const module = { exports: {} };
  cache.set(path, module.exports);
  const code = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: options, fileName: path }).outputText;
  const require = (name) => {
    if (name in stubs) return stubs[name];
    if (name.startsWith("./")) {
      const base = name.slice(2);
      const found = [".ts", ".tsx"].map((ext) => base + ext).find((candidate) => existsSync(join(src, candidate)));
      if (found) return loadTs(found, stubs, cache);
    }
    throw new Error(`coreTsLoader: no stub for ${name} (from ${file})`);
  };
  new Function("exports", "require", "module", code)(module.exports, require, module);
  cache.set(path, module.exports);
  return module.exports;
}
