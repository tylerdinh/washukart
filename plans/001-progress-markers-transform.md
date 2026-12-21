# 001 — Move progress-rail markers with transform, not `bottom`

- **Status**: DONE
- **Commit**: cd7722b (plus uncommitted work)
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 2 files, ~20 lines

## Problem

Every frame, `drawProgress()` writes `bottom` on each racer's marker, which forces layout, and the
marker also carries a transition on that layout property plus a stack of three `drop-shadow` filters
that must be repainted as it moves.

```js
/* src/game.js:1088 — current */
markers[i].style.bottom = `${(done * 100).toFixed(2)}%`;
```

```css
/* src/style.css:1040 — current */
.progress i {
  position: absolute;
  left: -18px;
  ...
  filter: drop-shadow(1px 0 0 var(--ink)) drop-shadow(0 1px 0 var(--ink)) drop-shadow(-1px 0 0 var(--ink));
  transform: translateY(50%);
  transition: bottom 120ms linear;
}
```

## Target

- Markers sit at `bottom: 0` and move only with `transform: translateY(...)` in pixels:
  `translateY(calc(50% - <done * railHeight>px))`.
- No transition (the value is already written every frame).
- No `filter`; the ink outline is drawn by a static `::before` triangle 2px larger, behind the marker.
- The rail's pixel height is read once per resize, not per frame.

## Steps

1. `src/style.css` `.progress i`: replace `transform: translateY(50%); transition: bottom 120ms linear;` and the
   `filter: ...` line with `bottom: 0; transform: translateY(50%); will-change: transform;`.
2. Add `.progress i::before { content: ''; position: absolute; left: -16px; top: -9px; border-top: 9px solid transparent;
   border-bottom: 9px solid transparent; border-left: 18px solid var(--ink); z-index: -1; }` and the matching
   larger one for `.progress i.you::before` (12px / 12px / 24px, left -22px, top -12px).
3. `src/game.js` `drawProgress()`: cache `$('progress').clientHeight` in a module variable updated in `resize()`
   and on `buildMeters()`; set `markers[i].style.transform = \`translateY(calc(50% - ${(done * railHeight).toFixed(1)}px))\``.

## Boundaries

- Do NOT change the markers' colours, sizes or order. Do NOT touch the hype meter.
- If the code differs from the excerpts, STOP and report.

## Verification

- **Mechanical**: `npm test` passes; no console errors.
- **Feel check**: race a lap and watch the rail: markers glide up smoothly with no jitter; DevTools Performance shows
  no per-frame Layout from `drawProgress`.
- **Done when**: `grep -n "style.bottom" src/game.js` finds nothing and `.progress i` has no `filter` or `transition`.
