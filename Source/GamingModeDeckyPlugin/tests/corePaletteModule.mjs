// The real src/corePalette.ts, compiled for tests that load a component in a vm with a hand-made
// require(): map "./corePalette" (or "../corePalette") to this. Its one import, coreFocus.ts (import-free), is compiled
// alongside and handed to it.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const compile = file => ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
export const coreFocus = {};
vm.runInNewContext(compile("coreFocus.ts"), { exports: coreFocus });
export const corePalette = {};
vm.runInNewContext(compile("corePalette.ts"), { exports: corePalette, require: name => name === "./coreFocus" ? coreFocus : {} });
export const isCorePalette = name => name === "./corePalette" || name === "../corePalette";
export const isCoreFocus = name => name === "./coreFocus" || name === "../coreFocus";
