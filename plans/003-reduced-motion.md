# 003 — Respect `prefers-reduced-motion`

- **Status**: SKIPPED (not wanted)
- **Commit**: cd7722b (plus uncommitted work)
- **Severity**: MEDIUM
- **Category**: Accessibility
- **Estimated scope**: 2 files, ~40 lines

## Problem

Nothing in `src/style.css` or `src/game.js` checks `prefers-reduced-motion`. The camera shakes (`src/game.js:960`,
`state.shake`), stamps quake (`quake` keyframes), the Ascendant halo spins and bobs, the hype meter pulses and the
menus slide in.

## Target

Under reduced motion: keep fades and colour changes, drop movement.

```css
@media (prefers-reduced-motion: reduce) {
  .flyin.show, .flyin.show[data-grade='5'], .flyin.show[data-grade='6'], .pill.show { animation: fade-out-late 1.4s linear forwards; }
  .menu-screen .heading, .menu-screen .help, .menu-list > *, .preview, .pause-keys { animation: appear 150ms ease both; }
  .hype-ready .hype span, .hype.ignite span { animation: none; }
  .hype.ignite::after, .flyin[data-grade='6']::before, .flyin[data-grade='6']::after { animation: none; }
  .ticker.show { animation: fade-out-late 2s linear forwards; }
}
@keyframes appear { from { opacity: 0; } }
@keyframes fade-out-late { 0%, 85% { opacity: 1; } 100% { opacity: 0; } }
```

In `src/game.js`, read `matchMedia('(prefers-reduced-motion: reduce)')` once into a constant and, when it matches,
skip the random camera jolt (treat `jolt` as 0).

## Steps

1. Append the media block and the two keyframes at the end of `src/style.css`.
2. In `src/game.js`, add `const STILL = window.matchMedia('(prefers-reduced-motion: reduce)');` near the other
   constants, and in `placeCamera` use `const jolt = STILL.matches ? 0 : state.shake * state.shake;`.

## Boundaries

- Do NOT remove the 3D game's own motion (driving, tricks); only UI motion and camera shake.

## Verification

- **Feel check**: in DevTools Rendering, emulate `prefers-reduced-motion: reduce`; stamps and pills appear and fade
  without slamming or quaking, the camera no longer shakes on a big landing, the menu rows fade in without sliding.
