# 005 — Shatter a bailed trick string with transform, not letter-spacing

- **Status**: DONE
- **Commit**: cd7722b (plus uncommitted work)
- **Severity**: MEDIUM
- **Category**: Performance / Easing & duration
- **Estimated scope**: 1 file, ~20 lines

## Problem

```css
/* src/style.css:1398 — current */
.tricks.pop[data-kind='bailed'] { animation: shatter 1.3s ease-in forwards; }
@keyframes shatter { ... 60% { opacity: 1; letter-spacing: normal; filter: none; }
  100% { opacity: 0; letter-spacing: 0.4em; filter: blur(2px); } }
```

`letter-spacing` relayouts the text every frame and `ease-in` makes the start of the reaction sluggish.

## Target

```css
.tricks.pop[data-kind='bailed'] { animation: shatter 0.8s var(--ease-out) forwards; }
@keyframes shatter {
  0%, 10%, 20% { transform: translateX(-6px); }
  5%, 15% { transform: translateX(6px); }
  55% { opacity: 1; transform: scaleX(1); filter: none; }
  100% { opacity: 0; transform: scaleX(1.3); filter: blur(2px); }
}
```

## Verification

- **Feel check**: bail a trick: the string shakes immediately, then spreads and fades out within ~0.8s.
- **Done when**: `@keyframes shatter` contains no `letter-spacing`.
