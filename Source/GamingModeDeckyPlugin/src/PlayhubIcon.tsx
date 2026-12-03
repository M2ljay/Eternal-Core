import { SP_REACT as React } from "./decky";

// Core's Quick Access tab icon (Mark IV form): the plain reactor, Core's emblem at rail size (the orbit is left out below
// 32 px; docs/eternal/brand/marks/core/emblem/core-emblem-plain.svg). One colour, so it takes Steam's normal, focused
// and theme colours through currentColor, with the reactor's heart in Core crimson.
export const CORE_MARK_CRIMSON = "#E0314A";
const BLADES = [
  "M112.37,46.41 A55.0,55.0 0 0 1 152.60,116.08 L137.30,111.40 A39.0,39.0 0 0 0 108.77,62.00 Z",
  "M140.22,137.51 A55.0,55.0 0 0 1 59.78,137.51 L71.48,126.60 A39.0,39.0 0 0 0 128.52,126.60 Z",
  "M47.40,116.08 A55.0,55.0 0 0 1 87.63,46.41 L91.23,62.00 A39.0,39.0 0 0 0 62.70,111.40 Z",
  "M134.10,92.13 A35.0,35.0 0 0 1 110.23,133.47 L106.72,122.00 A23.0,23.0 0 0 0 122.41,94.83 Z",
  "M89.77,133.47 A35.0,35.0 0 0 1 65.90,92.13 L77.59,94.83 A23.0,23.0 0 0 0 93.28,122.00 Z",
  "M76.13,74.40 A35.0,35.0 0 0 1 123.87,74.40 L115.69,83.18 A23.0,23.0 0 0 0 84.31,83.18 Z",
];
export function PlayhubIcon() {
  return (
    <svg viewBox="20 20 160 160" width="1em" height="1em" fill="currentColor" aria-hidden="true" focusable="false" data-core-emblem="plain">
      {/* The housing: a ring round the reactor. */}
      <path fillRule="evenodd" d="M100 26A74 74 0 1 1 100 174A74 74 0 1 1 100 26ZM100 38A62 62 0 1 0 100 162A62 62 0 1 0 100 38Z" />
      {BLADES.map((d, i) => <path key={i} d={d} />)}
      <circle cx="100" cy="100" r="15.5" fill={CORE_MARK_CRIMSON} data-core-mark-accent="dot" />
    </svg>
  );
}
