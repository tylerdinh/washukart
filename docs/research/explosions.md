# Explosions for kart soccer: goals and wrecks (checked 25 Dec 2026)

**How sure each claim is**
- [P] primary source read directly. [S] search extract only. [F] forum post. [T] third-party code or docs. [C] read or calculated from our own code. [I] my inference or design choice.
- rocketleague.com and epicgames.com refuse automated reading (403). Patch notes are Psyonix's own copies on Steam, from the public news feed (https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=252950). `steam:ID` means https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/ID
- **I watched no video and ran nothing.** What another game's explosion looks like, second by second, is therefore a gap, not filled from memory. All timings and counts in sections 5 and 6 are design values [I] to be tuned by eye.
- `src/mudd-blast.js` appeared while I worked. Section 7 checks a snapshot of it; details may have moved.

Demolition rules (who can wreck whom, at what speed) are in `kart-soccer.md`.

## 1. Goal explosions elsewhere

### Confirmed
- **They push cars away.** One item was sold as the exception: "Instead of being blasted away when a goal is scored", it pulls cars in. [P] steam:3384966595885247591 . Another wrecks every car near the goal. [S] https://www.charlieintel.com/news/rocket-league-airstrike-goal-explosion-may-have-the-coolest-feature-yet-86042/
- **A plain one is the default.** Explosions became a chosen item in July 2017; everyone starts with "Classic". [P] steam:2564086801884072211
- **They differ by team.** A Dec 2019 fix made replays use the right explosion for Orange and for Blue. [P] steam:2587811707162883281
- **They play again in the goal replay,** and that is where they break: fixes for replays in Dec 2019 (above), Jan 2023 (steam:5035622109503667365), Apr 2025 (steam:1797820624408333) and Oct 2025 (steam:1813674388885860). [P]
- **Other things that went wrong:** scenery behind the goal covering the explosion (steam:5766372999945169162); effects clipping into the floor, and the goal frame showing through one (steam:1840310314337696); sound cut off early (steam:1822556746160489); one so heavy it needed separate performance work (steam:3819572206264408365). [P]
- **Size varies a lot:** "takeover" ones cover the entire arena. [P] steam:5141476355676865943
- **Controller:** the default vibration setting buzzes only on impacts, boost starting, and explosions. [P] steam:2698159409991944354

### Settings
| Setting | What it does | Source |
|---|---|---|
| Camera shake on/off | Long-standing; default strength was cut for most actions in Mar 2020 | [P] steam:2579938650927799154 , steam:2416641943187499507 |
| Particle Detail | Video option since Aug 2018 | [P] steam:2447032361184402601 |
| Effect Intensity: Low | Turns off flashing and pulsing, but **only in one arena**; the note says nothing about goal explosions | [P] steam:4050393736354379820 |
| Disable Goal Reset | Free Play only: no goal explosion, no reset | [P] steam:5035622109503667365 |

I found no official switch for goal explosions in ordinary matches, though players have asked for one: [F] https://steamcommunity.com/app/252950/discussions/0/3105766250716054620

### Not found
- The default explosion's steps, colors, size, length in milliseconds, push strength or radius.
- How much the camera shakes, or what the sound is made of.
- Any developer write-up of how they are built.

## 2. Demolitions elsewhere

- **Away for 3 s,** from community reverse engineering. [T] https://github.com/ZealanL/RocketSim/blob/c2baacb8f4b441dd8505e63c2aeb5a1679b60b02/src/RLConst.h . One official fast mode used 1 s. [P] steam:5140340943323856203
- **Victim's camera** (Sept 2024): it flies from the wreck to the respawn point, taking 0.75 s by default (0 to 1 s, adjustable). It arrives before the car does, and the player can look around while waiting. The setting doesn't change how long they are out. [P] steam:6242640076590938734 . The reason given: before this, you were "respawning who knows where". [P] steam:6240387642458422461
- **Sound says who was hit** (June 2024): an extra ping on top of the explosion when a *teammate* is wrecked; no ping when your side does the wrecking. Its volume was raised three months later. [P] steam:5746109972543084641 , steam:6242640076590938734
- **The hitter is told** by a "Demolition" stat notice, one of the main ones. [P] steam:3702426087256619203
- **Respawning must not look like dying.** Cars entering a match used to explode as if demolished; that was replaced with its own effect in Feb 2016. [P] steam:295353300233094768
- **Not found:** the look or length of the explosion itself, the respawn effect in detail, or the notice's exact wording and position.

## 3. How to build one cheaply

### Layers and timing
- Artists' feedback on one stylized explosion with 18 parts and an expected life of 0.5 s: fast at the start and slow at the end; smoke outlives sparks; sparks must not all die at once; nothing should seem to shrink back in. [F] https://realtimevfx.com/t/stylized-frag-launcher-explosion-overwatch-inspiration/1894
- Vary size, position, fade and starting frame between sprites to hide repeats; even mirroring helps. [P] GPU Gems ch. 6, https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-6-fire-vulcan-demo
- **Additive blending washes out color.** That team dropped it for flames because it "saturates color and thus removes most of the color control". [P] same. For us: additive for flash, rings and sparks only. Fire needs to stay visibly red or blue, so make it solid. [I]
- **Fireball:** push an icosphere's points along their normals with noise, then color by that noise from a hot-to-dark strip. [P, author's tutorial] https://clicktorelease.com/blog/vertex-displacement-noise-3d-webgl-glsl-three-js . His noise loop runs ten octaves; a few sines are enough at our 480-line picture. [I]

### Hit-stop
- Both parties freeze for a moment to stress an impact; stronger hits freeze longer, up to a cap; the hit one trembles meanwhile. Warning from the same column: with more than two players, freezing two of them hands the others an advantage. [T, fan translation of the designer's column] https://sourcegaming.info/2015/11/11/thoughts-on-hitstop-sakurais-famitsu-column-vol-490-1/
- No frame counts there. Mine: 60 ms for a goal, 50 ms for a wreck the player is in, none for others' wrecks. [I]
- Stop the whole offline match by not stepping it: in `frame()`, skip the step loop and don't add to `spare`, but still draw. **Online, never pause the match;** drop hit-stop there. [I]

### Shake
- Keep one "trauma" value from 0 to 1, shake by its square, let it fall steadily, and use smooth noise. [T, code crediting the GDC talk] https://bevy.org/examples/camera/2d-screen-shake/ ; talk: https://gdcvault.com/play/1023146/Math-for-Game-Programmers-Juicing
- We already square it and drain it at 2.2 a second, so 0.9 lasts 0.41 s and moves the aim by up to 0.4 m. Ours picks a new random spot every frame, which buzzes; smooth noise would feel heavier. [C]

### What hurts phones
1. **Overdraw.** One particle near the camera "can easily consume an entire screen's worth". Drawing smoke small and scaling it up took NVIDIA's test from 25 to 51-61 fps; it suits smoke, not sharp debris. [P] https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles . Our whole picture is already drawn at about 480 lines, so skip a separate pass and spend the effort on fewer, smaller puffs. [I] PowerVR advises fewer particles, and meshes that hug the visible shape. [P] https://docs.imgtec.com/performance-guides/graphics-recommendations/html/topics/optimal-particle-rendering-on-powervr.html
2. **A new light.** Adding, removing or hiding a light can build new shader programs, which is slow; zero intensity avoids that but still costs every frame. [F, a three.js maintainer] https://discourse.threejs.org/t/dynamically-disable-enable-lights-at-runtime/6545 . The vendored r187 does write the light count into its shaders and rebuild when it changes. [C] There is a second trap here: `warmShaders()` un-hides everything while compiling, so a hidden light would have every lit material warmed for the **wrong** count. [C] Use no light: put a glow on the turf and brighten the goal frame's `emissiveIntensity`. [I]
3. **First use.** `compile()` readies shaders ahead of time, with lighting already set up. [P] https://threejs.org/docs/pages/WebGLRenderer.html . Anything added to the stadium in `MuddBall`'s constructor exists before `warmShaders()` runs, so it is covered. [C] That doesn't upload textures or vertex data; `renderer.initTexture()` or one drawn frame behind the loading screen does. [I]
4. **Making things at the moment of the blast.** Buffers can't be resized cheaply; make them at full size and draw part. [P] https://threejs.org/manual/pages/how-to-update-things.html . Set `mesh.count` on instanced meshes for the phone counts. [I]
5. **`discard`.** It can force depth testing to happen late on phone GPUs. [S, Unity mobile talk] https://de.slideshare.net/OwenWu/unite-seoul-2020-mobile-graphics-best-parctices-for-artists . Shrinking a lump to nothing is cheaper than burning holes in it. [I]
6. **Big points.** Only sizes up to 100 pixels are safe to count on everywhere. [P] https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices . A 7 m puff 20 m away is about 135 pixels in our picture. [C] Most phones allow more, but use quads for anything bigger. [I]

### In our particle system [C]
- **A dead particle still gets drawn.** `Pool.update` zeroes its alpha but leaves its size, so every finished 7 m puff goes on filling pixels invisibly until its slot is reused. Zero the size too. This matters most once big smoke is added.
- No delayed start: a negative age gives an alpha above 1. Time later layers from the blast itself.
- Size grows and alpha fades in a straight line. For fast-then-slow, use high speed with high `drag`.
- `spawn` copies an object and parses a color string per particle. Pass a ready-made `THREE.Color`, and keep big bursts in instanced meshes.
- 500 glowing and 300 smoke slots, oldest overwritten first. Goal 70 + wreck 30 + trails fits.
- `play()` ignores rate and loudness for made-up sounds such as `shockwave`; only recorded ones respond. A distant or replayed shockwave is as loud as a near one until that is fixed.

## 4. Flashing and motion

### The rule
- WCAG 2.3.1: no more than three flashes in any one second, unless they are small or faint enough. A flash is a **pair** of opposite changes of 10% or more of full brightness, where the darker one is below 0.80. [P] https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
- **Red is stricter:** any pair of opposite changes involving a saturated red, meaning R/(R+G+B) of 0.8 or more. [P] same
- Small enough means under 25% of any 341 x 256 block on a 1024 x 768 screen. [P] same. That is only 2.8% of the screen. [C]
- Microsoft's game guideline: about three a second, and about 20% of the screen; test every game, and remove the cause rather than rely on warnings. [P] https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-118-photosensitivity

### For us
- **We can't get under the area limit.** Even a 3 m radius ball covers 3.6% of the screen in the replay. So limit the **count**: one flash per explosion, no flicker or strobe, and at most two flashes in any second across the whole pitch. Skip the flash, not the explosion, when a third comes. [I]
- **Red share of our colors** [C], in linear light:

| Color | Share | Saturated red? |
|---|---|---|
| Red side `#d3122f` | 0.95 | yes |
| Red bright `#ff5a5f` | 0.82 | just |
| Orange `#ff7a1a`, ember `#d9480f` | 0.83, 0.91 | yes |
| Honey `#ffb21a` | 0.69 | no |
| Suggested hot red `#ff8a6a` | 0.72 | no |

  Red may be used, but it must swell and fade **once**. Put the flash itself in warm white, never red. The finishing pass also boosts saturation, so check the final picture, not the hex. [I]
- No full-screen white. If a wash is wanted, keep it under 10% brightness. [I]
- **prefers-reduced-motion** means the person wants motion removed, reduced or replaced; large scaling and panning can set off symptoms. [P] https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion . Then: no flash, no shake, no hit-stop, no expanding bubble. Keep a softly fading fire, half the bits, the sound, and all the text. A visible "Screen shake" switch would help people who never set the system option. [I]

## 5. Recipe: goal, "the honey jar bursts"

The ball goes off like a jar of honey, in the **scoring** side's color. Original to this game: honey drops, a honey ring, and a paw print left on the turf. All [I].

**How big it may be.** Share of the screen covered by a ball of fire, seen from the replay camera about 20 m away [C]:

| Radius | Sideways | Upright phone |
|---|---|---|
| 4 m | 6% | 10% |
| 6 m | 16% | 24% |
| **8 m** | **30%** | **46%** |
| 10 m | 52% | 81% |

So the solid part should stay within about **8 m**. Go bigger with thin things: ring, bubble edge, flying drops.

**Center:** where the ball crossed, at least 2.5 m up, everything leaning 9 m/s back out onto the pitch, so the net and frame don't hide it.

| # | Layer | Start | Length | Size | Color and blend | Desktop / phone |
|---|---|---|---|---|---|---|
| 1 | Hold the match | 0 ms | 60 ms | | offline only | |
| 2 | Flash, one sprite | 0 | 120 | 14 m wide | `#fffbe8`, additive | 1 / 1 |
| 3 | Ring on the turf | 0 | 600 | 1 to 24 m radius, fast then slow | side's bright, additive, 0.9 to 0 | 1 / 1 |
| 4 | Bubble, edge only | 0 | 450 | to 14 m radius | side's bright, additive | 1 / none |
| 5 | Fake light: turf glow and goal frame | 0 | 900 | 30 m wide; frame glow 0.35, 1.4, back | side's color, additive | 1 / 1 |
| 6 | Fire lumps | 0-90, staggered | 600-1000 | lumps 1.5-3.5 m, thrown up to 6 m | **solid**: white, hot, side's color, soot | 24 / 14 |
| 7 | Sparks | 0 | 500-1100 | 1 m, 10-24 m/s | side's two colors, white, gold; additive | 70 / 36 |
| 8 | Honey drops, one bounce | 40 | 1200-2000 | 0.4-0.9 m, 9-25 m/s, gravity 16 | half honey, half side's; solid | 48 / 24 |
| 9 | Smoke | 150 | 800-1500 | 3 to 7 m, rising | warm gray, normal, 0.35 | 12 / 6 |
| 10 | Paw print on the turf | 200 | 1700 | 9 m wide | side's color, normal, 0.6 to 0 | 1 / 1 |

- **Pace:** 60% of the spread in the first 150 ms. Everything done by 2.0 s, inside the 2.6 s celebration.
- **Hot color:** `#ff8a6a` for red, `#9fdcff` for blue. A third of the lumps honey-colored in both.
- **Shake:** `0.35 + 0.55 x max(0, 1 - distance / 70)`, so 0.9 beside it and 0.35 across the pitch. Replay: 0.3.
- **Sound:** at 0 ms the low `shockwave`, with `smash` at 0.7 speed over it, since phone speakers barely play a note falling to 36 Hz. Then three quiet `ding`s at 250, 400 and 620 ms, like glass settling. The goal music, or `bail`, as now.
- **Physics:** already right. `BLAST` throws karts at up to 22 m/s within 26 m; ending the ring near 24 m makes that visible.
- **Replay:** set it off again as the film passes the goal, with no hold and quieter sound. Only 1.1 s of film follows, so layers 2-7 must read by then. Clear everything at the cut into the replay, on skipping, and at kickoff.

## 6. Recipe: wreck, "bucket of bolts"

Smaller, quicker, dirtier, and centered on parts rather than fire. All [I].

| # | Layer | Start | Length | Size | Color and blend | Desktop / phone |
|---|---|---|---|---|---|---|
| 1 | Hold the match | 0 ms | 50 ms | | only if the player hit or was hit | |
| 2 | Flash | 0 | 90 | 6 m wide | `#fffbe8`, additive | 1 / 1 |
| 3 | Ring on the turf | 0 | 360 | 0.5 to 8.5 m radius | **hitter's** bright, additive | 1 / 1 |
| 4 | Fire lumps | 0-60 | 450-750 | lumps 0.6-1.4 m, thrown up to 2.5 m | solid: white, honey, ember, soot | 12 / 7 |
| 5 | Four wheels, bouncing | 0 | 1500-2100 | 0.85 m, 8-14 m/s | near-black, solid | 4 / 4 |
| 6 | Panels | 0 | 1200-2000 | 0.3-0.5 m, 5-14 m/s | **victim's** paint, chrome; solid | 18 / 10 |
| 7 | Sparks | 0 | 500-1100 | 0.8 m, 13 m/s | white, orange, gold; additive | 30 / 16 |
| 8 | Smoke | 80 | 800-1500 | 1.1 to 2.7 m | dark brown-gray, normal, 0.4 | 7 / 4 |

- **Direction:** everything keeps about 30% of the victim's speed, plus 3 m/s up. The victim's kart disappears on the first frame, under the flash.
- **Size matters more here.** The player's camera is about 10 m away, where a 4 m radius ball covers 19% of the screen and 6 m covers 55%. [C] Keep fire within 4 m, and fade anything within 3 m of the camera.
- **At most three at once;** a fourth reuses the oldest.
- **Shake:** victim 0.9, hitter 0.45, others within 20 m 0.2.
- **Sound:** `smash` by distance, with a low thump under it for the hitter and the victim. A teammate being wrecked gets one extra short note, so it can be told apart without looking.
- **Hitter:** "Wrecked (name)" at once, as now.
- **Victim:** stay on the wreck 0.6 s so the player sees what happened, glide to the respawn point over 0.75 s, then wait there. For that, `src/mudd-match.js` must choose the respawn point when the kart is wrecked; it now chooses as the kart returns. [C]
- **Coming back** must look different: a 3 m ring in the kart's own color for 300 ms, eight honey sparks, and `hop`. Nothing reacts to the `back` event today. [C]

## 7. The version now in the repo, against this

**Already right:** everything made up front and warmed; solid fire with noise; no lights; drops for goals and wheels for wrecks; replayed in the film for goals and wrecks, and cleared at the cut; one short flash, off for reduced motion; thins out near the camera.

**Worth changing, most important first**
1. **The wrecked player gets no shake.** `follow()` returns early while the player's kart is gone, and only `aim()` applies shake, so `shake(0.9)` does nothing and the camera sits frozen for 3 s. Keep calling `aim()` with the last spot.
2. **Dead smoke keeps costing.** Zero its size in `Pool.update` (section 3). Goals now throw 16 puffs that end about 8 m wide.
3. **The goal fire is too big for the replay.** Lumps up to about 5 m thrown up to 11 m reach some 15 m out, which fills the screen from 20 m. Try reach 6 and lump 3. Likewise bring the flash from 30 m to about 14.
4. **No phone counts.** 30 lumps of 500 triangles each with noise per point is 15,000 triangles; a wreck is 7,000. Ball detail 2 gives 180 a lump. Lower `mesh.count` on phones.
5. **No cap on flashes** across explosions: three wrecks and a goal can come within one second.
6. **Reduced motion drops only the flash.** The bubble, ring and shake stay.
7. **Wreck colors are all the victim's.** The hitter's color on the ring says who did it.
8. `shockwave` ignores the quieter 0.6 asked for in the replay (section 3).
9. Fire uses `discard` for its holes and dots. Fine to keep if a real phone holds its frame rate; the first thing to drop if not.

## 8. Before calling it done
- Try on a real phone: a goal with four karts near the net, then its replay, upright and sideways. Watch the **first** goal after loading, where stalls show.
- Three wrecks in a second, then a goal.
- Record the brightest case and step through it frame by frame, counting brightness going up and down. A flash-testing tool such as Harding FPA is the proper check. https://www.hardingfpa.com/
