# 002 — Strong ease-out exits for stamps, and shared easing tokens

- **Status**: DONE
- **Commit**: cd7722b (plus uncommitted work)
- **Severity**: HIGH
- **Category**: Easing & duration / Cohesion
- **Estimated scope**: 1 file, ~30 lines

## Problem

The grade stamp's exit runs on an ease-in curve, which starts slow: exactly the moment it should be getting out of
the way. Curves are also hand-typed in many places, almost matching.

```css
/* src/style.css:1688 — current (inside @keyframes grade-stamp) */
12%, 84% { ...; animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45); }
100% { opacity: 0; transform: translateY(-0.35em) scale(1.25) rotate(-4deg); }
```

Hand-typed curves: `cubic-bezier(0.2, 0.8, 0.2, 1)` (menus), `cubic-bezier(0.2, 0.8, 0.3, 1)` (stamps, ignite),
`cubic-bezier(0.2, 1.6, 0.4, 1)` (pops).

## Target

```css
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);   /* strong ease-out for UI */
  --ease-pop: cubic-bezier(0.2, 1.6, 0.4, 1);   /* overshooting pop, kept for the game's punchy callouts */
}
```

- `grade-stamp`: hold until 88%, then exit over the last 12% (≈0.22s of 1.8s) on `var(--ease-out)`: opacity 1 → 0,
  `translateY(-0.35em) scale(1.2)`.
- Replace every `cubic-bezier(0.2, 0.8, 0.2, 1)` and `cubic-bezier(0.2, 0.8, 0.3, 1)` with `var(--ease-out)`, and every
  `cubic-bezier(0.2, 1.6, 0.4, 1)` with `var(--ease-pop)`.

## Steps

1. Add the two tokens to the existing `:root` block (next to `--display`).
2. Rewrite the `12%, 84%` keyframe in `@keyframes grade-stamp` as `12%, 88%`, with
   `animation-timing-function: var(--ease-out)`, and set the `100%` transform to `translateY(-0.35em) scale(1.2) rotate(-4deg)`.
3. Find-and-replace the three hand-typed curves as above.

## Boundaries

- Motion properties only. Do NOT change durations other than the stamp's exit window.

## Verification

- **Mechanical**: `grep -c "cubic-bezier(0.2, 0.8" src/style.css` is 0.
- **Feel check**: land a graded trick; at 10% playback, the stamp leaves fast from its first frame of exit and is
  gone without a lingering faint tail.
