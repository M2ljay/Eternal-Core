import { SP_REACT as React } from "./decky";
import { CoreEmblem } from "./coreMarks";

// Core's Quick Access tab icon (Mark IV form). 3.4.6: the generated emblem alone (coreMarks.tsx CoreEmblem: below
// ALONE_BELOW_PX, 48 px, it draws FAMILY_EMBLEMS.core.alone from coreMarkArt.ts), sized to the rail's 1em, so the rail shows the
// same mark the brand masters draw instead of a hand-copied one. The heart stays Core crimson.
export const CORE_MARK_CRIMSON = "#E0314A";
export function PlayhubIcon() {
  return <CoreEmblem size={24} world={CORE_MARK_CRIMSON} style={{ width: "1em", height: "1em" }} />;
}
