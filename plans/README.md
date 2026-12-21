# Animation plans

| # | Plan | Severity | Status |
| --- | --- | --- | --- |
| 001 | Move progress-rail markers with transform, not `bottom` | HIGH | DONE |
| 002 | Strong ease-out exits for stamps, and shared easing tokens | HIGH | DONE |
| 003 | Respect `prefers-reduced-motion` | MEDIUM | SKIPPED (not wanted) |
| 004 | Quicker menu entrances; no slide on the pause panel | MEDIUM | DONE |
| 005 | Shatter a bailed trick string with transform, not letter-spacing | MEDIUM | DONE |

Order: 002 first (adds the easing tokens the others use), then 003 (adds the `appear` keyframes 004 uses), then 004,
001 and 005 in any order.
