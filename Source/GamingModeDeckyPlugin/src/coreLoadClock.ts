// Eternal Core 3.5.2: the first module of Core's bundle (index.tsx imports it before anything else), so the load cost
// (coreLoadCost.ts) starts counting when Steam starts evaluating Core, not when the plugin's factory runs. Its stamp is
// exported and handed to markFactoryStart: the bundler drops a module imported only for its side effects.
import { markModuleStart } from "./coreLoadCost";

export const LOADED_AT = markModuleStart();
