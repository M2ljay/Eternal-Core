# Core reference trace (locked geometry, Mark V)

The keyhole family mark is drawn from one locked trace, `core-reference-trace.svg` (256 x 256 viewBox). These are its
numbers, as the brand master (`mark-v-brand-master-v6.3.html`, section 1) carries them. Every keyhole mark in
`marks/`, Core's update ring and the boot's lock are drawn from them; `tools/gen-core-marks.mjs --check` fails if a
file in `marks/` stops matching what the master draws.

Vonn's own copy of this spec is the authority. This file was written from the master on 13 Dec 2026, because no copy
was in the repository; if the two ever differ, replace this one with his.

## Layers, back to front

| Id | What it is |
| --- | --- |
| `#orbit-back` | The orbit's far half, a chrome tube, masked by the keyhole's outline (and by the world's gap) |
| `#stem-glow` | `#occluder` (the outline filled black) and `#beam`, the branch colour falling down the opening (static glow) |
| `#keyhole-frame` | The open platinum keyhole: frame, flat face, plinth, inner chamfer, sill, facet lines |
| `#heart` | The branch's heart, centred on the head at (128, 98) |
| `#orbit-front` | The orbit's near half, over the keyhole, with its bounce light |
| `#world` | The branch's world on the orbit: a black gap r 15.3, the world r 13.43, at (223.4, 97.71) |

**Eternal's ring has no world dot, by design.** Eternal is the parent: its `#world` layer is present and empty, and its
orbit has no world gap. This is not a missing element.

## Keyhole

- Opening: `M 111.35 138.32 A 43.62 43.62 0 1 1 144.65 138.32 L 162.34 217.53 L 93.66 217.53 Z`
- Outer: `M 92.0 147.34 A 61.08 61.08 0 1 1 164.0 147.34 L 183.91 234.92 L 72.09 234.92 Z`
- Frame: outer + opening, even-odd
- Facet outer: `M 99.08 144.54 A 54.79 54.79 0 1 1 156.92 144.54 L 176.04 228.64 L 79.96 228.64 Z`
- Facet inner: `M 108.2 139.91 A 46.35 46.35 0 1 1 147.8 139.91 L 165.74 220.26 L 90.26 220.26 Z`
- Plinth: `M 72.09 234.92 L 79.96 228.64 L 176.04 228.64 L 183.91 234.92 Z`
- Inner sill: `M 90.26 220.26 L 165.74 220.26 L 162.34 217.53 L 93.66 217.53 Z`
- Head centre (the heart's): (128, 98); the opening's head radius 43.62, the outer 61.08

## Orbit

- Tilt: **-26.76 degrees** (about -26.7; the 3.4.x 2.5D family used -19.5) about (128.32, 142.47)
- Centre line: ellipse 107.21 x 40.25 on (128.32, 142.47)
- Tube: outer 112.65 x 45.86, inner 101.76 x 34.65
- Back half: `M 28.58 194.77 A 112.65 45.86 -26.76 0 1 107.86 101.9 A 112.65 45.86 -26.76 0 1 229.67 93.37 L 219.42 97.23 A 101.76 34.65 -26.76 0 0 112.53 111.16 A 101.76 34.65 -26.76 0 0 37.78 188.82 Z`
- Front half: `M 229.1 92.12 A 112.65 45.86 -26.76 0 1 149.16 183.79 A 112.65 45.86 -26.76 0 1 27.92 193.57 L 37.27 187.91 A 101.76 34.65 -26.76 0 0 143.73 173.03 A 101.76 34.65 -26.76 0 0 218.99 96.28 Z`
- Chrome tube gradient: radial, `translate(128.32 142.47) rotate(-26.76) scale(1 0.3754)`, r 115

## Standalone orb (not the trace)

The orb keeps its own ring: -19.5 degrees about (128, 146), 110 x 34, stroke 7.5; bezel r 70 (stroke 13.5), heart
x1.32. Alone: bezel r 83, stroke 14.75, heart x1.57. Micro-alone: stroke 18, heart x1.66, used below 64 px.

## Update ring (v6)

The full chrome track stays visible at every percentage. A crimson stroke (width 6) sweeps the front half (0-50 %),
then the back half (50-100 %), along the centre line; half length 248.5. The world is always on top.

## Glow

The static marks keep the stem beam above (radial `beamFall` about (128, 98), r 84, peak opacity per branch). A
downward "beaming" stem glow exists for animations only (boot, wake, launch); its spec comes with the animation pass.
