# WashU Kart

A kart racer where the whole Washington University in St. Louis campus is the track: Brookings Hall and its arch, the quads, Mudd Field, Forsyth Boulevard, the South 40 and the streets around them, built from real map and elevation data with a PS2-era look.

Play it at **https://tylerdinh.github.io/washukart/**.

An unofficial student project. Not affiliated with or endorsed by Washington University in St. Louis.

## What's in it

- **Race**: three laps of the Campus Loop against four CPU karts, on a track painted over the campus with rumble-strip curbs, barriers and arrow boards at the corners. Start under the gantry on Brookings's front steps, drive through the Brookings arch and across Brookings Quad, past Olin Library and Graham Chapel, and back along Forsyth Boulevard. Corners widen where there's room to swing a drift. Boost pads, two jump ramps and two grind rails on Forsyth and the quads, and two dirt shortcuts, across Brookings Quad and off the east end of Forsyth, walled off by moving boxes that only a kart boosting flat out can smash through. Item boxes give an espresso (boost), a dining tray (thrown ahead) or a soda spill (dropped behind). Bump a rival while boosting to steal some of its hype; a CPU you rob holds a grudge and comes after you.
- **Tricks**: off a jump, hold a direction to spin (360, 720...), flip or barrel roll, and press the trick button with a direction for a grab: Handstand, Superman, Can-can, Nac-nac, Lazy boy or Heel clicker, held as long as you hold the button. The bear does each one on the kart. Mix tricks for a multiplier; repeats count for less. Land square with the bear back in the seat for a boost, or bail and lose speed and hype.
- **Hype**: tricks, drift boosts (more when linked into a chain), grinds and smashed barricades fill the hype meter. Burn it as boost, or fill it for hype mode: unlimited boost at a higher top speed, the music fired up, and three signature tricks (Totem, Kite and Kickflip).
- **Free drive**: the whole map, no rules.
- **Traffic**: e-bike and e-scooter riders on the real paths and bike lanes. The screen says which you hit; hit one fast and you spin out.
- **Look**: an early-2000s extreme-sports racer on a 480i set, after the HUDs and menus of SSX, Tony Hawk's Pro Skater, Jet Set Radio and Burnout (notes in `docs/research/extreme-sports-ui.md`). Chrome and gold numbers with hard outlines float over the action: place, lap, speed and time, a progress rail with every racer's marker, a tall hype meter, the trick string with its points, and stamped callouts. Pixel-font labels, scanlines, grimy menus with caution tape and an orange selection bar, ghost trails at speed.
- **Music**: [Somewhat Good: Karts](https://flowerheadmusic.itch.io/somewhat-good-karts) by FlowerheadVGM, royalty free from itch.io, in `src/music/`: a menu theme, a free-drive theme, two race themes that take turns, and win, lose and results tunes. The race theme speeds up on the final lap.
- **Landmarks**, placed where OpenStreetMap maps them: Brookings Hall's tower, turrets, arch and quad-side clock; Graham Chapel's pinnacles; Barry Flanagan's *Thinker on a Rock* ("the Bunny"); the George Washington statue; the Olympic Rings by Francis Field and its light towers; the South 40 clock tower; the Calder, *Weather Field No. 2* and other sculptures; the East End's steel Kemper Art Museum and glass Sumers Welcome Center; fountains, lamp posts and benches. Both clocks show the time in St. Louis.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Drive | Arrow keys or WASD | Accelerates on its own; ◀ ▶ to steer |
| Drift | Press Space to hop, steer as you land, hold to charge sparks (gold, orange, pink), release to boost. A tight line charges faster | Drift |
| Tricks | Off a jump: hold left or right to spin, down to flip, down with a side to roll; Space with a direction for a grab, held until you let go | Same, with Drift as the trick button |
| Boost | F or Q burns the hype meter | Boost |
| Rocket start | Hit the gas just as the third red light comes on | Same |
| Brake / reverse | Down or S | Brake |
| Item | Shift or E | Item |
| Back on course | R | |
| Pause | Esc | ❚❚ |

## Run it

It's a static site with no build step. three.js (r187, MIT licensed) is bundled in `src/vendor/` and mapped to `three` through an import map. Type is Russo One, Silkscreen and DSEG7 (the LED timer digits), bundled in `src/fonts/` under the SIL Open Font License, and Mayro Kart Retro by Numerosity for the title logo, free for any use. Every texture is painted on a canvas at load, so there are no image files.

```sh
npm start   # serves on http://localhost:8000
npm test    # race progress, standings and trick landing tests
```

## The campus data

The world is baked into three JSON files by scripts in `scripts/`. Rerun them to pick up map changes:

- `node scripts/osm.js` writes `src/campus.json` from [OpenStreetMap](https://www.openstreetmap.org/copyright): building footprints with heights, roads and paths (including passages through buildings, which become arches), lawns and other ground, trees, lamp posts, benches, artworks, fountains and towers. © OpenStreetMap contributors, under the ODbL.
- `node scripts/elevation.js` writes `src/terrain.json`, a 16 m elevation grid from the USGS 3DEP 10 m model through [OpenTopoData](https://www.opentopodata.org/). This is what puts Brookings on its rise above the front steps.
- `node scripts/route.js` writes `src/route.json`, the race loop: the shortest way along mapped paths through a list of landmarks, smoothed where nothing is in the way, kept clear of walls and out of passages too tight for a pack of karts, with each sample's clearance (which sets the track's width and keeps CPU drivers to the middle where it's narrow) and the shortcuts' ends.

The map area and its projection to meters are in `scripts/geo.js`.

## Publishing

`.github/workflows/pages.yml` runs the tests, stamps local files with the commit so browsers never mix old and new versions (`scripts/stamp.js`), and deploys to GitHub Pages on every push to `main` or on demand from the Actions tab.

## Visitor stats

The page loads [GoatCounter](https://www.goatcounter.com) for cookieless, anonymous visitor counts, using the site code `washukart` (in `index.html`). Visits from localhost aren't counted. `track()` in `src/analytics.js` records anonymous events (`start/free`, `start/race`, `race-finish/<place>`); none carries an identifier.

`scripts/goatcounter.js` reads the stats through the API (needs a `GOATCOUNTER_TOKEN` with read access to stats).
