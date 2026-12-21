# 004 — Quicker menu entrances; no slide on the pause panel

- **Status**: DONE
- **Commit**: cd7722b (plus uncommitted work)
- **Severity**: MEDIUM
- **Category**: Purpose & frequency / Easing & duration
- **Estimated scope**: 1 file, ~20 lines

## Problem

Every menu open replays a 420ms slide per row with up to 300ms of stagger, and the preview / pause panel waits 160ms
then slides for 480ms. Pausing with Esc is frequent, so the controls panel takes ~0.65s to become readable each time.

```css
/* src/style.css:380–416 — current */
.menu-screen .heading, .menu-screen .help { animation: from-left 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.menu-list > * { animation: from-left 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.menu-list > :nth-child(1) { animation-delay: 120ms; } ... :nth-child(4) { animation-delay: 270ms; }
.menu-screen .help { animation-delay: 300ms; }
.preview, .pause-keys { animation: from-right 480ms cubic-bezier(0.2, 0.8, 0.2, 1) 160ms both; }
```

## Target

- Heading, rows and help: `from-left 250ms var(--ease-out) both`, delays heading 0ms, rows 40/80/120/160ms, help 180ms.
- `.preview`: `from-right 280ms var(--ease-out) 60ms both`.
- `.pause-keys`: `appear 150ms var(--ease-out) both` (opacity only; it's opened often).
- Shorten the slide distances: `from-left` from `-110%` to `-40%`, `from-right` from `60%` to `30%`.

## Steps

1. Edit the rules above to the target values (requires plan 002's `--ease-out` token and plan 003's `appear` keyframes;
   if 003 hasn't been applied, add `@keyframes appear { from { opacity: 0; } }`).
2. Edit the `from-left` / `from-right` keyframe distances.

## Verification

- **Feel check**: open the main menu: rows cascade in quickly, all settled within ~0.4s. Press Esc mid-race: the
  controls panel is readable almost immediately and doesn't slide.
