# Early-2000s extreme-sports and arcade-racer UI

Reference for WashU Kart's HUD and menus, gathered 2026-12-20 from gameplay footage, screenshots and scanned manuals. Every claim cites its source and says whether it was seen in footage or read in text. Hex values are sampled from compressed video, so treat them as approximate. No source could confirm the typefaces these games used.

Three parts: SSX Tricky, SSX 3 and Amped; Tony Hawk's Pro Skater 3 and 4 and Jet Set Radio; Burnout 3, Need for Speed Underground and the kart racers. Each part ends with conventions to borrow, without borrowing names, logos or art.

## How WashU Kart applies it

- Numbers and titles in a heavy slanted face (Russo One) with chrome or gold gradient fills split at a hard horizon, outlined by stacked hard shadows; small labels in a pixel face (Silkscreen); scanlines and a vignette over everything for a 480i set.
- Nothing boxed on the HUD. Place top left, gold in first; lap top right; speed over time bottom left; a steel progress rail with racer pennants down the left edge; a tall hype meter of chevron cells up the right edge, yellow through orange to red, with an orb on top and its letters lighting a quarter at a time (SSX Tricky, SSX 3).
- The trick string bottom-center: names joined with plus signs, points and multiplier beneath; green and a pop on landing, red and shaking apart on a bail (Tony Hawk's Pro Skater 3 and 4, Amped).
- Boost calls stamped on at the top; other news on a band sliding in from the left edge; big words slammed onto the middle of the screen with an orange keyline (Jet Set Radio, Amped 2, SSX Tricky).
- Menus: a list of dark stripes running off the left edge with a solid orange bar for the selection, a blue header tab, a button legend along the bottom, the preview in a film-strip frame taped up, caution-tape swooshes, halftone and grain (Tony Hawk's Pro Skater 3, Amped 2, SSX Tricky). Results mark a CPU holding a grudge as a rival (SSX Tricky's rival standings).
- Loading letters hop one after another (Jet Set Radio).


## Early-2000s extreme-sports HUD and menu conventions: SSX Tricky, SSX 3, Amped / Amped 2

### Method and sources

The site that best fits the brief, gameuidatabase.com, returned HTTP 403 to automated fetches, as did GameSpot, MobyGames and Giant Bomb. Most visual claims below therefore come from frames I pulled from gameplay videos with ffmpeg and looked at directly. Each claim is tagged with how I know it:

- **[frames]**: I looked at frames extracted from the video cited, at about the timestamp given.
- **[sampled]**: a hex color I measured with ffmpeg from those frames, as a median or "most vivid quarter" of a small region. Treat these as approximations: the captures are compressed emulator or console footage, and many HUD panels are semi-transparent over snow or sky.
- **[text]**: from a written source.

| Key | Source | Notes |
|---|---|---|
| V-T1 | SSX Tricky PS2 Gameplay HD (PCSX2), XTG: https://www.youtube.com/watch?v=houLzs9M7CI | Title, select screen, full Garibaldi race, results |
| V-T2 | SSX Tricky – Menu & Venue Announcers [All Languages]: https://www.youtube.com/watch?v=1GHjhU9Tp8Q | Every front-end screen, several languages |
| V-T3 | SSX Tricky GBA TV ad (archive.org): https://archive.org/details/023337 | GBA port only; used only as a cross-check |
| V-S1 | SSX 3 PS2 Gameplay HD (PCSX2): https://www.youtube.com/watch?v=-W6CQJi1FOs | Menus, races, finish |
| V-S2 | SSX 3 (PS2) Full Game Walkthrough, Kaori campaign: https://www.youtube.com/watch?v=de3L6XOfDoA | First 8 minutes |
| V-A1 | Amped: Freestyle Snowboarding Original Xbox HD Gameplay: https://www.youtube.com/watch?v=Rk159AIpgDA | |
| V-A2a | Amped 2 – Gameplay: https://www.youtube.com/watch?v=PejjVX1BjHs | Menus and runs |
| V-A2b | Amped 2 Gameplay Walkthrough Part 1: https://www.youtube.com/watch?v=_e5fSrxerGY | First 8 minutes |
| G-A1 | Prima's *Amped: Freestyle Snowboarding Official Strategy Guide* (OCR text on archive.org): https://archive.org/details/amped-freestyle-snowboardingprimas-official-xbox-strategy-guide-2004 | |
| FAQ-T | SSX Tricky Uber-trick FAQ (fan FAQ, mirrored): https://ad.dlh.net/en/cheats/24376/ssx-tricky.html | |
| W-T | Wikipedia, SSX Tricky: https://en.wikipedia.org/wiki/SSX_Tricky | |
| W-S | Wikipedia, SSX 3: https://en.wikipedia.org/wiki/SSX_3 | |
| NL-T | Nintendo Life, SSX Tricky retro review: https://www.nintendolife.com/reviews/2011/06/ssx_tricky_retro | |
| NWR-T | Nintendo World Report, SSX Tricky (GameCube) review: https://nintendoworldreport.com/review/3841/ssx-tricky-gamecube | |
| SIG-S | H. LaBounta, "The Art of SSX3", SIGGRAPH 2004 talk abstract: https://history.siggraph.org/wp-content/uploads/2022/12/2004-Talks-Labounta_The-Art-of-SSX3.pdf | |

**Fonts.** No source I could reach names the typeface of any of the four games. I searched font-identification forums, TCRF and fan wikis and found nothing (TCRF only notes that SSX 3 has a "default font": https://tcrf.net/SSX_3_(PlayStation_2)). The typography below is described from frames. Any "looks like X" comparison is mine and is not an identification.

---

### 1. SSX Tricky (EA Canada / EA Sports BIG, 2001)

#### In-race HUD layout [frames: V-T1 ~3:30–7:45]

The HUD sits in the four corners plus one top-center slot. Nothing is boxed in a panel except the trick-points capsule.

- **Position, top-left.** A huge place numeral, about 9% of screen height ("1", "3", "5"), with a small superscript ordinal ("st", "rd", "th") and "/6" stacked under the ordinal. The numeral is yellow (#d8b803 [sampled]) in 1st place and white in other places. All of it is in a heavy, wide italic.
- **Course-progress rail, left edge.** A thin vertical double-line rail, about 60% of screen height, with hexagon-shaped end caps. The player is a yellow pennant marker numbered "1", and rivals are small red pennants. A "CHECKPOINT" word slides out from this rail, small and grey-white italic, when you pass one.
- **Speed and race time, bottom-left.** "120 km/h" sits above "2:09.69". Both are white, heavy, extended italic with a thin dark offset shadow (lowercase "km/h"). The speed readout briefly scales up, to roughly 1.5×, when you hit top speed or boost (V-T1 ~5:48).
- **Score, top-right.** A large white heavy italic number, about 6% of screen height. Its color behavior is described under trick callouts.
- **Boost / "tricky" meter, right edge.** Described in its own section below. It occupies about 70% of screen height.
- **Checkpoint split, top-center.** A split time such as "+0:00.41" appears briefly in green italic above the trick-points capsule (V-T1 ~5:46).
- **Trick-points capsule, top-center.** Described under trick callouts.

#### Typography [frames: V-T1, V-T2]

- **Display face.** One very heavy, wide (extended), forward-slanted italic is used for everything: HUD numbers, menu titles and rider names. Counters are tight, and terminals are squared with slightly rounded corners. HUD text is mixed case ("km/h", "Switch FrogHop Air"). The front end uses Title Case in the same face ("Start Game", "Single Event Race", "Top 5 Record Times").
- **Fill and edge.** HUD numerals are a white fill with a dark one- to two-pixel offset drop shadow, which reads as a shallow bevel. They have no thick outline and no gradient.
- **Rider name and selected value.** Yellow italic with a dark edge.
- **Secondary text.** Descriptions, table rows and button legends use a lighter, narrower sans: light-grey caps for screen labels ("PLAYER1 SELECT CHARACTER") and white mixed case for rows.

#### Trick callouts [frames: V-T1 ~5:44–6:20]

- **Trick name.** Shown bottom-center in small yellow italic, for example "Switch FrogHop Air" or "Late FS 180 To Fakie". It wraps to two lines for long names, and an Uber-style modifier word is set in caps ("Double Front Flip / SKINNED Flying Squirrel"). It stays up for a couple of seconds after landing.
- **Points capsule.** Points in the air go into a horizontal capsule at top-center. The capsule has rounded ends, a slight parallelogram slant and a translucent dark-navy fill (about #203868 over sky and #303646 over snow, so the base is roughly #1a2a50 at about 80% opacity [sampled]). Its numbers are white, wide italic and letter-spaced ("1 6 1 4 0").
  - It pops in oversized and then settles to its resting size within about 0.5 s, a zoom-in overshoot (V-T1 ~5:45–5:47).
  - Its fill color changes from navy to cyan (#2ab0e0-ish) to yellow (V-T1 ~6:02, ~6:10). I could not confirm what the colors encode; it may be trick tier or multiplier.
- **Banking points.** When the points bank, the capsule shrinks and fades. At the same moment the main score in the top-right flashes bright green (#3cff3c-ish) for about 1 s and then returns to white (V-T1 ~5:51–5:52).
- **Bonus callouts.** "BIG AIR BONUS" with "+1000" on the line below appears mid-screen in gold-yellow heavy italic caps. It fades out in place over about 1.5 s (V-T1 ~5:51–5:55).
- **Contact callout.** "KNOCKDOWN!" appears mid-screen in gold heavy italic caps and fades over about 1 s (V-T1 ~3:41).
- **Wipeout.** I did not capture an on-screen wipeout message.
  - [text] FAQ-T says falling, screwing up a trick or bumping into objects "will lose some of the boost". Falling after a failed Uber, or falling off a cliff or into water, loses Uber ability immediately.
  - [text] NWR-T describes the announcer as "alternatively congratulating or chiding you for your tricks".

#### Boost meter and the "tricky" letters [frames: V-T1; text: FAQ-T, W-T, NL-T, NWR-T]

- **Shape.** A vertical spine with about 14 stacked horizontal chevron segments, like flattened arrowheads.
  - [frames] Segments are color-banded by height: the bottom four are yellow (#aea419), the middle five orange (#c0761c), and the top five red (#cc4941) [sampled]. Empty segments are pale grey-blue chrome (#95b3bb [sampled]).
  - [frames] A sphere sits on top. It is grey when the meter is not full and a glossy red ball when full.
- **The word.** Above the sphere, "tricky" is arched in a curve, in lowercase chunky 3-D letters with chrome bevels.
  - [frames] Unearned letters are grey chrome and earned letters glossy red (#b50012 [sampled]). V-T1 ~4:22 shows "tri" red and "cky" grey.
  - [text] "A letter of the 'tricky' turns red every time you land a successful Uber"; when all are red "you have unlimited speed boost AND ability to do Ubers for the rest of the race" (FAQ-T). The word is "greyed out … above your boost meter" until earned (NL-T). Six Ubers spell TRICKY for infinite boost (W-T).
- **Ready state.** [text] "If it is red and rotating, your character can execute an Uber trick" (FAQ-T). This refers to the circle above the meter.
- **Instant fill.** [text] A knockdown "completely fill[s] the Tricky meter instantly" (FAQ-T). [frames] V-T1 ~3:41–3:44 shows the meter going from empty to full right after "KNOCKDOWN!".
- **Audio.** [text] "'It's Tricky' makes a repeat appearance any time you fill your boost meter" (NWR-T). The soundtrack is "dynamic, based on your performance and location on track", and the game is "MC'd by human beatbox Rahzel" (NL-T).

#### Countdown, start and finish [frames: V-T1 ~3:32–3:44, ~7:25–7:45]

- **Countdown.** Small green italic numerals float over the start gate at center ("4", "2"), beside a start-light tower. "GO!" appears small, then scales up to about 3× while fading to transparent green.
- **Pre-race briefing.** A full-screen translucent navy panel (#1c3557 [sampled]).
  - The top and bottom borders are thick yellow swoosh lines (#c4b832 [sampled]), curved like a lens, with a lighter blue band (#3382c7) outside them.
  - The track name is lowercase cyan italic ("garibaldi", #82bdc0). The title is white italic ("Single Event Race").
  - Column headers are yellow italic lowercase ("riders", "aggression vs. PLAYER1"). Rival status words are color-coded: Neutral in orange, Friend in green, Enemy in red (V-T2 ~0:30, ~8:00).
- **Results and records.** Same panel. Layout: "Top 5 Record Times"; rank, name, rider and time columns; "New Record! Enter your name:" over an A–Z character grid; then "Single Event Results" with an aggression meter column; then "CONGRATULATIONS, … / You have unlocked:" in yellow caps with an orange hexagon badge icon. Button legends sit bottom-right.

#### Menus and front end [frames: V-T1 ~1:20–1:40, V-T2 whole video]

- **Title screen.** A full-bleed hot orange-to-yellow swirl background, the logo top-left, and characters on the right. "Start Game" and "DVD Content" are stacked bottom-left in yellow heavy italic with a dark outline.
- **Selection screens (character, mode, venue).** One "machine bezel" template, in gunmetal grey (#54544f [sampled]):
  - a beveled frame with riveted dot-grille details ("::::");
  - a top-left trapezoid tab with the screen name in light-grey caps ("SELECT VENUE");
  - below it, a black chamfered name bar (#151411) holding the current item in yellow heavy italic (#d8b702), with white and pink chevron arrows "‹ ›" at its ends;
  - a central "monitor" showing the 3-D rider or a venue preview, with a gold hexagonal medal badge;
  - a yellow description line bottom-left, and a three-line button legend bottom-right ("select / previous / options", white lowercase italic with PlayStation glyphs).
- **Stats.** Shown as LED-style segmented bars: dense yellow ticks ending in a red cap segment, with "50/33"-style numbers.
- **Mode screen.** A flat orange and yellow line illustration of a rider inside the monitor, framed by rows of round marquee light bulbs (V-T2 ~0:50).
- **Rider ranking.** A row of small squares graded yellow to orange to red (V-T2 ~0:30).
- **Hangar.** [text] NWR-T calls the character and track select a "hangar" with a futuristic feel and character-specific quips and animations.

---

### 2. SSX 3 (EA Canada / EA Sports BIG, 2003)

#### In-race HUD layout [frames: V-S1 ~6:37, ~8:05, ~10:17; V-S2 ~4:15–4:50]

- **Place, top-left.** A large numeral with a superscript ordinal ("ST", "RD") and "/6" below.
  - 1st place: yellow fill (#f7d603 [sampled]), a thick dark-green outline and a soft yellow glow blob behind it.
  - Other places: cyan fill with a dark-teal outline.
  - "/6" is white with a dark outline.
- **Race time, top-center.** "00:01:28" in white, extended, upright (not italic) with a dark outline and wide letter-spacing.
- **Score, top-right.** White, extended, upright, outlined.
- **Under the score.** The "SUPER / UBER" letters and the coil meter.
- **Course-progress bar, left edge.** About 45% of screen height. A thin vertical bar with a red fill for progress, a red arrowhead for the player and black arrowheads for rivals. A percentage ("37%") sits under a small chevron at the bottom.
- **Speed, bottom-left.** Two lines, "120" over "KM/H", white, extended, upright, outlined.
- **Trick name, bottom-center.** Yellow (#d7e229 [sampled]) mixed case with a dark outline, sometimes two or three lines with a caps modifier ("FS Double Front Flip 360 / GLEEFUL Melancholy To Late / Combo Grab").
- **Uber prompt, bottom-center.** When the meter is ready, "UBER TRICK – [R1] + [O]" appears in small white caps with button glyphs.

#### Typography [frames]

- **Face.** HUD numerals and the SUPER UBER letters use a wide, squarish geometric sans with rounded corners, upright and all-caps. It looks like the Eurostile-Extended family but is **not identified** by any source. That is a deliberate change from Tricky's slanted italic.
- **Edges.** Thick dark outline plus a slight drop shadow. No gradients on HUD text.
- **Menus.** A lighter rounded geometric sans in mixed case ("Select Character", "Game Options").

#### Trick callouts and combos [frames: V-S1 ~6:37; V-S2 ~4:15–4:50]

- **Trick points.** Large white numerals at top-center, flanked by stars: red stars (#d80000 [sampled]) in V-S1 ~6:37 and gold stars in V-S2. Up to five stars, filling in as the trick grows. I could not verify what the stars encode.
- **Bonus callouts.** Small stacked white caps under the points ("+790 / STYLE / BONUS") with a side callout ("LATE SPIN!").
- **Combo.** A pie-chart timer icon, a white disc with a red wedge that drains as the combo window closes, sits left of a big "2X", "3X" or "4X". A tiny stacked "COMBO / +2738" sits beside it.
  - [text] "Performing multiple tricks of different kinds creates a combo, doubling the points"; repeating a trick lowers its payout (W-S).
- **Banking.** The combo text, the trick points and the main score all flash green (#70e168 [sampled]) when a combo banks (V-S2 ~4:44). This is the same "score goes green on bank" convention as Tricky.
- **Wipeout.** Not captured in frames. [text] "Wiping out or resetting costs adrenaline and blocks übers until the meter refills" (W-S, paraphrased).

#### Boost / "SUPER UBER" meter [frames; text: W-S]

- **Shape.** A vertical helix (coiled spring) on a central rod, about 55% of screen height, at the right edge.
  - The fill climbs the coil: yellow at low levels, orange in the middle, red with a red outer glow when full. The unfilled coil is silver-white.
  - A glossy red ball caps the rod when the meter is full; it is white or grey otherwise.
  - An orange "S" glyph sits at the bottom of the rod. Its meaning is unverified.
- **Letters.** "SUPER" over "UBER" sits above the coil: dark-blue letters (#003078 [sampled]) knocked out of white tiles. They light up letter by letter, and unearned letters are faint and ghosted (V-S2 shows "SU" lit and the rest dim).
- **Mechanics.** [text] "Once full, it powers … übers"; doing übers raises the meter level, unlocking "progressively more advanced super über tricks and faster adrenaline boosts" (W-S).

#### Menus and front end [frames: V-S1 ~3:40–4:30, ~6:00]

- **Palette.** Pale ice blue (#6caecb [sampled]) with a giant cropped orange numeral "3" (#e34601 [sampled]) bleeding off the top-left. An orange L-shaped bar runs down the left edge and along the bottom.
- **Structure.** Thin dashed rule lines used as guides. A small white bullet before the title ("• Select Character"). The logo sits top-right on a hairline. A mountain illustration fills the background in flat cyan tones.
- **Selection.** The selected option is a full-width orange bar with white text and "◀ ▶" arrows (Game Options screen).
- **Character select.** A row of white rider silhouettes, with the chosen rider filled in orange. Stats are orange segmented bars ("Rider ranking", "Acceleration", "Edging"…).
- **Event briefing.** A dark translucent navy panel with a light-blue chamfered sci-fi border (cut corners, notches), set over the live 3-D scene ("Snow Jam – Race / Single Event", a rider list, "Record time").
- **Finish.** A chamfered teal-bordered panel: "1st place 02:45 / New Record!".
- **Brand and audio.** [frames] A "RADIO BIG" sting, white plus an orange-gradient italic logotype, appears during loading (V-S1 ~0:00). [text] DJ Atomika "talks to the player via EA Radio Big, a fictional radio station"; during courses "the music becomes quieter and louder" based on performance (W-S).
- **Art direction.** [text] The SIGGRAPH talk cites "lighting/color palette style guides" and polish passes: "ice sheen, shiny glass, snow sparkles, cloud volumes, light bloom and color timing" (SIG-S).

---

### 3. Amped: Freestyle Snowboarding (Microsoft Game Studios, Xbox, 2001)

#### In-run HUD [frames: V-A1 ~0:15–5:00]

- **Score gauges, top-left and top-right.** Two small mirrored gauges, each about 12% of screen width:
  - left: the high score, current score in the box with a yellow progress fill;
  - right: the media score, with a red fill and a camera/media icon.
  - Each is a frosted-ice chrome bezel with the current score in green italic numerals and the target score under it.
- **Stance icon.** Under the left gauge: a gold coin labeled "Normal", which turns purple when the label reads "Switch".
  - [text] "find the indicator in the upper right of the screen. Anytime you're riding switch all of your skills are reduced" (G-A1). That text says upper right; the footage version shows it on the left.
- **Sponsor/style meter, top.** In sponsor runs, a long horizontal blue bar across the top with a pointer. A rating word sits on a glossy green tab at its right end: "So-so", "Nice", "Cool", "Amped!". All are green heavy italic. A small "Likes: Grabs" or "Likes: Aerial tricks" label sits under it.
  - [text] The guide refers to the "cool" and "amped" ratings (G-A1).
- **Start.** "GO!" in yellow-green heavy italic with a dark outline, right of center.

#### Trick callouts [frames: V-A1 ~4:43–4:48, ~2:45]

- **Trick name.** Small white italic just above center-bottom ("Backside 360 + Indy"). When a new component is added, the name **flips vertically**: it squashes to a line and rotates over on the X axis, then reappears with the new text.
- **Points.** Large condensed heavy italic numerals with a thick black outline, at bottom-center, about 8% of screen height.
  - They tick up live while the trick is in progress (1,500 → 3,020 → 3,772 → 4,137 → 4,456) in yellow-green (#e4ff23 [sampled]).
  - On a clean landing they turn **green** (#41ae1c [sampled]), punch up to roughly 1.3× and settle, then fade out.
- **Bail.** The numerals turn into a **frozen ice texture with icicles dripping off the bottom** ("1,000" while the rider lies in the snow, V-A1 ~2:45).
  - [text] "If you fall off the grind, all the points you earned during the trick are lost" (G-A1).
  - [text] Repeated tricks score less: "the second time you land the same trick, your score is reduced by up to 50 percent" (G-A1).
- **Tips.** Tutorial lines ("Tap and hold down … for more grabs.") run in small white italic across the lower third.

#### Menus and panels [frames: V-A1 ~0:15, ~2:15]

- **Challenge checklist.** Overlaid at run start as stacked rows on frosted ice-chrome plates, bluish-steel with ice cracks and glints. Each row reads "HIGH SCORE / MEDIA / EXPLORE" in white condensed italic caps, then empty circular medal sockets, then the target value in green heavy italic ("15,000").
- **End-of-run card.** A large ice-chrome frame with a rounded-rectangle bezel. "World Rank 121" and the gamertag are in green italic. The rows hold medal icons that fill in (gold for score, red for media), and the values sit in black LCD-style boxes with green numerals. A message well at the bottom reads "Media and high score challenge completed!".
- **Main menu.** Not verified. I could not get footage of the front end, and YouTube refused further downloads.

---

### 4. Amped 2 (Microsoft Game Studios, Xbox, 2003)

#### In-run HUD [frames: V-A2b ~0:30–5:15; V-A2a ~2:00–6:00]

- **Score bars, top-left and top-right.** Two mirrored slanted bars, about 20% of screen width each:
  - left: a gold trophy medallion, then a **yellow** parallelogram bar (approx. #e0c040, sampled through transparency as #aea252) holding the current score in white bold italic, with the target on a thinner blue sub-bar beneath;
  - right: mirrored, with a **red** bar (approx. #c83040, sampled as #974f5c) and a red camera medallion for the media score.
  - Small caps headers sit above the bars ("HIGH SCORE RANK 1", "MEDIA SCORE RANK").
- **Stance badge, bottom-right.** "SWITCH" in a blue circular-arrows badge.
- **Butter/manual balance meter.** Two arcs bracketing the rider, red at the extremes and green in the middle, with a pointer. The value appears beneath in blue italic ("Butter 35").

#### Trick callouts [frames: V-A2b ~0:45, ~1:45; V-A2a ~4:00–5:30]

- **Trick name.** Small light-grey text above the points ("Backside 180").
- **Points.** Heavy condensed italic with a thick black outline, at bottom-center:
  - blue-steel numerals while a trick or grind is in progress ("1,840", "655");
  - yellow-to-orange vertical gradient numerals ("1,234", #cf9105 [sampled]) when scored or in a combo, with a separate multiplier tag "x1.5" in the same gradient to their right;
  - on a bad landing, chrome/steel-textured numerals ("3,000"). Bad landings also show a message on a navy band that is anchored to the left screen edge and fades out to the right, in white italic ("Landed on your knees!", "Landed on the board's tail!").
- **Combo count.** "2 TRICKS" huge, about 20% of screen height, in yellow-gold gradient condensed heavy italic. It is rendered in 3-D perspective, tilted up to the right and flying across screen (V-A2b ~1:45).
- **End of run.** "End of run!" in white bold italic, centered on a navy band that fades at both ends.

#### Menus and front end [frames: V-A2a ~1:30–2:50, ~6:20; V-A2b ~2:15, ~5:15]

- **List menus ("RIDE AS PRO").** A swirling frozen-splash ice background in electric blue and white.
  - The title is top-left in white heavy condensed italic caps with a black outline.
  - Each list item is white or light-blue heavy condensed italic on its own dark horizontal stripe that runs off the left screen edge.
  - The **selected row is a saturated yellow bar** running off the left edge. Yellow ▲▼ arrows sit at the list ends.
  - Help text sits in a navy parallelogram box with a white outline at the bottom ("Pick a Pro boarder. A=Select B=Back").
- **End-of-run options.** A slanted steel/chrome-beveled card.
  - "END-OF-RUN" in small white caps sits above "OPTIONS", which is huge and in blue gradient (#2998ed [sampled]) italic with a white and black outline.
  - The items are a staircase of stacked parallelogram bars (blue gradient, steel edge), each indented a little more than the one above.
  - Items are white condensed italic caps. The selected item turns yellow (#f4fe05 [sampled]) with a "▶" pointer. A rotated yellow "NEW" sticker marks new items.
- **Challenge intro card ("MEDIA CHALLENGE").** A blue gradient condensed italic caps title with a white outline, and a yellow italic subtitle with a black outline. The card has a screenshot window and bullet lines led by medallion icons. All of it sits in a slanted steel frame.
- **Overall rank card.** "OVERALL RANK: 1ST" with the rider name in yellow, and a table (HIGH SCORE / MEDIA SCORE / BEST TRICK / BEST COMBO) with a round icon at the start of each row.
- **Loading.** A controller diagram whose callouts are each in a different neon color (purple, orange, red, green, cyan), with "LOADING …" in white heavy italic, over the ice splash.

---

### Conventions to borrow (without copying names, logos or art)

Each rule below cites the game it is drawn from; the evidence is in the sections above.

1. **One heavy, wide, slanted display face for every number and title.** Use `font-style: italic` or `transform: skewX(-12deg)` on a black-weight extended or condensed sans, with a dark 2px offset shadow instead of a soft glow (`text-shadow: 2px 2px 0 #0008`). Tricky and both Amped games slant everything. SSX 3 is the upright exception.
2. **Corner-anchored HUD, nothing boxed.**
   - Top-left: place, as a big numeral with a small superscript ordinal and "/N" under it. Make it gold in 1st place and cyan or white otherwise.
   - Top-right: score. Top-center: time or split.
   - Bottom-left: stacked speed over time.
   - Right edge: the tall boost meter.
   - Left edge: a thin vertical course-progress rail with racer pennants or arrows.

   Use no panels or cards behind the corner readouts. (Tricky, SSX 3)
3. **Boost meter as a tall vertical stack of chevrons or a coil,** about 55–70% of screen height, banded yellow (#c8b020) at the bottom, orange (#d07a1c) in the middle and red (#d03a32) at the top. Unfilled segments are pale grey-blue chrome (#95b3bb). A glossy orb sits on top and turns red and pulses or rotates when full. (Tricky, SSX 3)
4. **Earned-letter word above the meter.** Each "super move" lights one letter of a 5–6 letter word: grey chrome when unearned, glossy red or blue when earned. Lighting the whole word grants infinite boost. Pulse the full word and swap in a music layer when the meter fills. Use our own word, not "TRICKY" or "SUPER UBER". (Tricky, SSX 3)
5. **Live trick points in a top-center capsule.** A translucent navy pill with a slight skew (`background: rgb(26 42 80 / .8)`) holding white letter-spaced numerals. It pops in at about 1.3× and eases to 1× over about 0.3 s. Recolor the pill by tier (navy, then cyan, then yellow) as the trick grows. (Tricky)
6. **Bank = green flash.** When points bank, the score turns bright green (#3cff3c to #70e168) for about 0.8 s and returns to white, while the capsule shrinks and fades. Points that end in a bail never turn green. (Tricky, SSX 3, Amped)
7. **Trick name bottom-center in small yellow italic** (#d8c020, dark outline), up to two or three lines, with the modifier word in CAPS. Animate a name update as a vertical flip (`rotateX` 0 → 90° → 0, about 150 ms). (Tricky, SSX 3, Amped)
8. **Rolling points counter at bottom-center** in heavy condensed italic with a thick black outline (`-webkit-text-stroke: 3px #000; paint-order: stroke fill`). Count up live. On landing, punch-scale to 1.3×, then settle and fade. Add a "x1.5" multiplier tag in the same gradient beside it. (Amped, Amped 2)
9. **Bail treatment.** Turn the pending number into an "iced" or steel-textured style, a grey-blue gradient fill with a white inner highlight, and drop it or let it drip. Slide a left-anchored message band (navy fading to transparent on the right, white italic text) in from the left edge, for example "Landed on your knees!". (Amped, Amped 2)
10. **Combo readout.** A pie-chart timer (white disc, red wedge draining) next to a big "2X" and a tiny stacked "COMBO / +2738". Show a separate huge gold gradient "N TRICKS" word that flies across in perspective (`rotate(-8deg) skewX(-10deg)`, translate in from off-screen right). (SSX 3, Amped 2)
11. **Event callouts mid-screen.** "BIG AIR BONUS" with "+1000" beneath, or "KNOCKDOWN!", in gold heavy italic caps, fading in place over 1–1.5 s. "GO!" starts small, scales to about 3× and fades. Checkpoint splits show as "+0:00.41" in green or red above the points capsule. (Tricky)
12. **Menu template, option A (2001 "machine").**
    - A gunmetal beveled frame (#54544f) with dot-grille rivets.
    - A trapezoid tab top-left holding the screen name in small light-grey caps.
    - A black chamfered name bar with "‹ ›" arrows and the item in yellow heavy italic (#d8b702).
    - A central preview "monitor", a yellow description line bottom-left, and a lowercase italic button legend bottom-right.
    - Stats as segmented LED bars ending in a red cap.

    (Tricky)
13. **Menu template, option B (2003 "ice and chrome").**
    - A list where every row is a dark stripe running off the left edge; the selected row becomes a saturated yellow bar.
    - Or a staircase of indented skewed blue-gradient parallelogram buttons with a steel edge, the selected one in yellow text with "▶".
    - A huge blue-gradient outlined italic title with a small caps kicker above it, a rotated yellow "NEW" sticker, and a navy parallelogram help bar at the bottom.

    (Amped 2)
14. **Results and briefing overlay.** A full-screen translucent navy panel (#1c3557 at about 85% opacity) with thick yellow curved swoosh rules (#c4b832) top and bottom.
    - Track name in lowercase cyan italic (#82bdc0), title in white italic, column headers in yellow lowercase italic.
    - Rival status color-coded: Neutral in orange, Friend in green, Enemy in red. This matches our grudge system.

    (Tricky)
15. **Palette anchors.**
    - Tricky: orange to yellow title swirl, gunmetal, navy, yellow.
    - SSX 3: pale ice blue #6caecb with a hot orange #e34601 super-graphic.
    - Amped 2: electric blue, white ice and steel, with yellow as the only "selected" color.

    Pick one family and don't mix all three.
16. **Audio and UI hooks.** Use an announcer who cheers or chides on trick results. Fade in a vocal or hype music layer while the meter is full. Duck or swell the music with performance. (NWR-T, NL-T, W-S)

**Gaps.**
- No font names could be verified for any of the four games.
- Amped 1's front-end menus were not seen.
- What the trick-points capsule colors (Tricky) and the stars (SSX 3) encode is unconfirmed.
- No wipeout frames were captured for Tricky or SSX 3; wipeout behavior there comes from text sources only.

## HUD and front-end conventions: THPS3, THPS4 (+THUG), Jet Set Radio, Jet Set Radio Future

Research for restyling a browser kart racer's HUD and menus toward an early-2000s extreme-sports look.

### How this was gathered

- **[F] = observed in footage or screenshots.** I pulled frames from gameplay videos with `yt-dlp` and `ffmpeg`, looked at them, and sampled pixel colors with Pillow. Each hex value is the median of the brightest or most saturated 12% of pixels in the element's box, or the most common color there. YouTube compression and capture gamma dull colors, so treat video-derived hex as about ±10% and lean a little brighter and more saturated. Screen positions are given as a percent of frame width and height, measured on the extracted frames.
- **[T] = text source**: manuals, font catalogues, articles.
- Sources used for frames:
  - THPS3, PS2 US: "PS2 Longplay [089] Tony Hawk's Pro Skater 3 (US)", longplays.org — https://www.youtube.com/watch?v=Hlv4Pyz6690 (first 9 minutes: boot, main menu, Foundry runs)
  - THPS4, PS2: "Tony Hawk's Pro Skater 4 | Gameplay Walkthrough FULL GAME | No Commentary" — https://www.youtube.com/watch?v=SizNeQQL6_I (first 9 minutes: intro and College goals)
  - JSR, Dreamcast EU: "Dreamcast Longplay [003] Jet Set Radio (EU)" — https://www.youtube.com/watch?v=J-4sp6hD46c (first 9 minutes: title, loading, comic intro, tutorial)
  - JSRF, Xbox: "Jet Set Radio Future Xbox Intro + Gameplay [No Commentary]" — https://www.youtube.com/watch?v=S7iCqWPhvXY (first 9 minutes: garage tutorial)
  - Wikipedia fair-use screenshots: THPS3 PC (https://en.wikipedia.org/wiki/File:Tony_Hawks_3_screenshot.png), THPS4 PC (https://en.wikipedia.org/wiki/File:THPS4_screenshot-PC.jpeg), THUG (https://en.wikipedia.org/wiki/File:THUG_Moscow.jpg), JSR (https://en.wikipedia.org/wiki/File:Jet_Set_Radio_gameplay.png), JSRF (https://en.wikipedia.org/wiki/File:JSRF_Gameplay.jpeg)
- **Sources that could not be used.** gameuidatabase.com, MobyGames, Giant Bomb and manualzz returned 403 to automated fetches. segaretro.org returned a bot wall, and the USgamer JSR interview returned 503. Nothing below relies on those.

---

### 1. Tony Hawk's Pro Skater 3 (Neversoft, 2001)

#### HUD layout [F]
Measured on 1022×720 frames of the PS2 longplay (https://www.youtube.com/watch?v=Hlv4Pyz6690, about 3:00–7:30) and the Wikipedia PC screenshot (https://en.wikipedia.org/wiki/File:Tony_Hawks_3_screenshot.png).

| Element | Position | Size | Notes |
|---|---|---|---|
| Score | top-left, x≈2.5%, y≈5–8% | cap height ≈2.8% of H | `Score 23,275`, mixed case ("Score"), comma thousands separator |
| Special meter | directly under the score, x≈2–22%, y≈11–13% | bar ≈1.5% H tall | thin blue rail ending in a ring on the left, with segmented cells inside (see below) |
| Timer | top-center, y≈6–10% | ≈4% H | `1:54`, plain light grey/white, no panel |
| Stance indicator | top-right, x≈92–97%, y≈5–19% | vertical board-shaped pill | `SWITCH` label under it in bold italic white |
| S-K-A-T-E letters | right edge, x≈93%, y≈30–62% | ≈3.5% H per letter | stacked vertically, orange-gold, appear one by one as collected |
| Trick string | bottom-center, y≈85% | cap height ≈2.5% H | single line that wraps to a second line when long |
| Points × multiplier | under the string, y≈92% | ≈4% H (bigger than the string) | `357 X 3` with spaces around a capital X |
| Manual balance meter | floats beside the skater (left of the body) | arc ≈30% H tall | vertical blue arc with orange dot end caps and an orange triangle pointer that slides along it |
| Goal progress message | screen center, y≈45% | ≈6% H, very wide tracking | `3 OF 5 VALVES UN-JAMMED`, semi-transparent white/blue-grey, fades out |

#### Typography
- [T] The DCxDemo ThpsFonts catalogue, a fan project matching fonts to each Tony Hawk game, identifies the following for THPS3 (https://github.com/dcxdemo/thpsfonts):
  - Menu font and "LOADING..." string: **Microgramma** (or Eurostile).
  - Loading screens and menu titles: **Uptown**.
  - Stance indicator: **Onani**.
  - Logo: **Ritafurey**.
  - Trick string: **Gonzalez**, but only as a closest replacement guess. The catalogue says the original is too low-resolution to identify.
- [F] The trick string is a wide, squarish, extended sans in all-caps. Lowercase input is drawn as caps, as in "FS 50-50 + IMPOSSIBLE + MANUAL". Letter-spacing is wide (about 0.15–0.25em). Text is light grey-white (#c9c8c9 sampled on the points line) with a thin dark outline (1–2px at 720p, #0a0a0b), and there is no panel behind it.
- [F] The score label is mixed case ("Score") in a narrow sans with gold fill: #e8b838 sampled from the PC screenshot, #c2ad7f from the compressed video. It has a dark outline.
- [F] Numbers are tabular-looking, with comma thousands separators (`23,275`, `5,920`). The multiplier is written ` X 3` with a capital X.

#### Combo / trick-string behaviour [F]
Seen in frame sequences around 7:18–7:30 and 4:56–5:06 of https://www.youtube.com/watch?v=Hlv4Pyz6690.

- **Chaining.** Tricks join with ` + `, as in "360 MELON + BS REVERT + AIRWALK + POP SHOVE-IT". The points line shows the running base and the multiplier, for example `880 X 2` → `1,360 X 3` → `1,480 X 4`. The multiplier goes up by one per trick.
- **New trick entry.** A newly added segment appears small and grows to full size within a few frames, as a pop-in scale.
- **Color coding inside the string.**
  - Special tricks are drawn in yellow/orange, as in "+ THE 900".
  - Gap names are drawn in blue, as in "ROLL IN HOP".
  - Everything else is white.
- **Land.** The `N X M` line collapses to the multiplied total (`5,920`, `1,149`) in the same white. The total holds briefly and then fades.
- **Bail.**
  - The whole string and its points turn red: string about #77211e and points about #8c2522 in the compressed video, which reads as a mid red on screen.
  - A red reason label appears at mid-left, for example "Landed sideways".
  - Then the red letters scatter outward and fly apart before vanishing. This was seen at about 5:04–5:06.
- [T] The N64 manual describes how scoring works: repeated tricks lose value, "Every trick in a combo adds to your multiplier", and reverts link vert combos into manuals. Text layer of the Nintendo 64 manuals collection: https://archive.org/download/Nintendo64Manuals_201812/Tony%20Hawk%27s%20Pro%20Skater%203%20%28USA%29_text.pdf

#### Special meter [F]
Seen in 2-second meter crops across the whole run of https://www.youtube.com/watch?v=Hlv4Pyz6690.

- **Shape.** A thin blue "pipe" outline (#4060b0 in the PC screenshot) starts with a hollow ring at the left. Inside the pipe are about 17 discrete vertical cells, like an LED bar.
- **Partial state.** Cells are **green** (#237335 in video, brighter on screen).
- **Full state.** All cells turn **gold/yellow** (#ad9141 in video; reads about #e0b040). A darker orange-red band sweeps along the cells, so the full meter shimmers rather than blinking on and off.
- **Draining.** The meter stays gold while it drains after being full. It drops back to green only once special is lost.
- [T] Giant Bomb's description of the series says the meter "flashes yellow" when full and empties on a bail. That page returned 403 to my fetch, so this comes from search-result snippets only: https://giantbomb.com/wiki/Games/Tony_Hawks_Pro_Skater

#### Menus and front end [F]
Seen at about 2:30 (main menu), 2:40 (level select) and 5:00–5:10 (goal recap) of https://www.youtube.com/watch?v=Hlv4Pyz6690.

- **Main menu.**
  - Left-of-center column over a live 3D skate-shop scene, with the character standing at right.
  - The header is a **blue tab with rounded top corners** (#1f58ae; reads about #2560c0) holding the title "MAIN MENU" in tall condensed white caps with a soft blue bevel.
  - The selected row is a **full-width orange bar** (#9b440b in video; reads about #d0600f) with white text.
  - Unselected items are wide-tracked grey caps (#787a7e) on a translucent dark panel (#36343a at about 60% opacity).
  - A button legend sits on the bottom row: "⇅ Select  ✕ Accept".
- **Level select.** The level preview sits inside a **film-strip frame** with sprocket holes. The level name sits in the bottom strip in stencil-ish caps ("FOUNDRY").
- **Skate shop interstitial.** Graffiti-covered wall art with the "SkateShop" title.
- **End-of-run goal list.**
  - Centered, all caps, wide tracking.
  - Completed goals are **red and larger**, and incomplete ones are smaller white text.
  - Prompt: "Press ✕ to Continue".
- **Goal-complete recap.** A replay of the goal plays inside the same film-strip frame, with a bold white caption.
- **New level unlocked.**
  - "NEW LEVEL UNLOCKED" is drawn in thin, wide-tracked white caps.
  - The level name ("CANADA") follows in heavy saturated blue condensed caps (about #2a30e0).
- **Stats screen.** Dot-row meters (●●●●●●) per stat, with the active row on an orange bar.
- **Hidden Palace note.** Hidden Palace's notes on the September 2001 THPS3 prototype say "The timer uses the same style as used in Tony Hawk's Pro Skater 2": https://hiddenpalace.org/Tony_Hawk%27s_Pro_Skater_3_(prototype)

---

### 2. Tony Hawk's Pro Skater 4 (Neversoft, 2002)

#### HUD layout [F]
Measured on 1280×720 frames of https://www.youtube.com/watch?v=SizNeQQL6_I, about 5:00–8:00. The capture looks stretched to 16:9, so treat x positions as approximate. Also checked against the Wikipedia PC screenshot (https://en.wikipedia.org/wiki/File:THPS4_screenshot-PC.jpeg).

| Element | Position | Size | Notes |
|---|---|---|---|
| Score plate | top-left, x≈6–24%, y≈6–13% | ≈7% H tall | a black **skewed slab** with a rounded, slanted right end. Line 1: `SCORE:` in heavy italic plus the number. Line 2: the SPECIAL bar |
| Special bar | inside the plate, under the score | ≈2.5% H | the word `SPECIAL` is the meter (letters inside a blue parallelogram) |
| Stance | left of the plate, vertical pill | | `SWITCH` written vertically |
| Timer | top-center, y≈8–12% | ≈4% H | heavy italic digits, mid blue fill with a navy outline |
| Goal text | top-right, x≈70–92% | ≈3% H | white italic, mixed case, two right-aligned lines ("Nail the tricks / they yell out", "Collect S-K-A-T-E"), with a counter box below for counted goals |
| S-K-A-T-E letters | right edge, vertical | | yellow italic |
| Points × mult | bottom-center, y≈80% | ≈4% H | yellow italic outlined `1,500 X 1` |
| Trick names | directly below, y≈85% | ≈4% H | white, **mixed case** ("540 360 Shove-It"), heavy, dark outline |
| Target arrow | above goal targets | | big 3D red/orange arrow |
| NPC dialog | center-bottom | | dark blue box with lighter border and a scanline/halftone texture, a header strip with the speaker name, white text, "Press ✕ to continue." |

#### Typography
- [T] DCxDemo identifies, for THPS4 (https://github.com/dcxdemo/thpsfonts):
  - Loading screens, messages and menus: **Crillee**.
  - Helper text, dialogs and text input: **ITC Eras**.
  - Menu titles: **Dronecat**, "probably edited by Neversoft".
  - Intro subtitles: Handel Gothic.
  - The trick-string font is listed as still unidentified.
- [F] The `SCORE:` label and the timer are visibly heavy italic with a strong forward slant and squared counters, consistent with Crillee. Both have a **thick dark outline** (about 2–3px at 720p). The score label is yellow #fcc129. The timer is blue (#335786 in video; reads about #3c6ab0) with a navy outline.
- [F] The goal text is white (#d9dde0), italic, mixed case, with a dark outline and wide tracking.

#### Combo / trick-string behaviour [F]
A 0.5-second frame sequence at about 7:46–7:58 of https://www.youtube.com/watch?v=SizNeQQL6_I.

- **In the air or in a combo.** Top line `N X M` in **yellow** (#b7a022 in video; reads about #f0d030). Trick names in white below, joined by ` + `.
- **Land.** The top line becomes the multiplied total, recolored **blue** (#4f93e9), drawn larger, and it pops in (small → large). For a perfect landing a separate green italic message appears at mid-left: "Perfect Landing! / +1000 Points" (#4f9e54). That message was seen during a trick-callout goal, and I couldn't confirm whether it is a generic mechanic.
- **Bail.** Points and names turn **red** (#a5383b), and the points sit above the string.
- **Goal callouts.** The trick to perform is shown at right with a button combo ("← + ▢ Kickflip"), the trick name in yellow italic.
- **Goal completion.** A centered yellow italic goal name ("Skitch the Professor's car") over a circular yellow check icon and the word "Complete!". The sheet at about 6:50 shows this.

#### Special meter [F]
2-second crops of the score plate at about 6:00–9:00 of https://www.youtube.com/watch?v=SizNeQQL6_I.

- **Empty.** Dark blue parallelogram with the letters "S P E C I A L" in mid blue.
- **Filling.** A lighter lavender/white fill (#7c83e7) sweeps in from the left behind the letters.
- **Full.** The whole bar **color-cycles** through yellow-green → pink-red → lavender-white, frame to frame.

---

### 2b. Tony Hawk's Underground (2003), brief

- [F] From the Wikipedia screenshot (https://en.wikipedia.org/wiki/File:THUG_Moscow.jpg):
  - The score is white `SCORE: 8470` on a **dark rounded plate**, with a sponsor emblem at its left end. A red/pink SPECIAL bar sits under the plate and `SWITCH` under that.
  - The timer is top-center, white, in a condensed face.
  - Goal text is top-right in white caps with a D-pad/button legend ("⟵ ⟱ + KP4").
  - At the bottom, points (`1,800 X 1`) are white and the trick name ("360 Varial Heelflip Lien") is yellow-orange. That is the reverse of THPS4's colors.
- [T] DCxDemo lists THUG's loading screens and titles as **Sofachrome** and "LOADING" as **Aurora**. The trick-string font is unidentified. THUG2's trick string is **Bolt BT**, its menus **Compacta**, and its stance text **Dokyo**. https://github.com/dcxdemo/thpsfonts

---

### 3. Jet Set Radio / Jet Grind Radio (Smilebit, Dreamcast, 2000)

#### HUD elements (from the manual) [T]
From the US Jet Grind Radio manual, text layer at https://archive.org/download/SEGADreamcastManuals_201812/Jet%20Grind%20Radio%20%28USA%29_text.pdf, pp. "STREET".

- The numbered screen callouts are: **Time Limit**, **Stamina Gauge** ("The amount of damage the character can sustain. If the gauge reaches 0 then it's game over"), **Spray Cans** ("The number of spray cans you have"), **Score** ("The graffiti and the amount of tricks the character performs determine this"), **Arrows** (they "appear when there are enemies or at the stage exits") and **Graffiti Point** markers.
- Graffiti-point arrows are "Red: necessary to clear the stage" and "Green: not necessary to clear the stage".
- "When you do a trick, the trick name will appear on-screen. Combo tricks will earn you bonus points... if you hit any obstacles... you'll lose your bonus."
- A "!" mark appears when the police target you and flashes when they are shooting. "RUN AWAY" appears with arrows.
- Trial rankings use names like "Jet, Nitro, Turbo".

#### HUD layout and look [F]
Measured on 960×720 frames of https://www.youtube.com/watch?v=J-4sp6hD46c, about 2:20–8:00, plus the Wikipedia screenshot (https://en.wikipedia.org/wiki/File:Jet_Set_Radio_gameplay.png).

| Element | Position | Look |
|---|---|---|
| Stamina gauge | top-left, x≈4–42%, y≈9–10.5% (≈2% H tall) | a **flat orange parallelogram** (#febb00/#f8a800) with both ends cut on the same slant and a thin black edge. The depleted part is a dark navy/black slanted track (#010011). No gradient, no gloss |
| Score | under the gauge, y≈14–19% | big **pale cyan/teal** digits (#7ed0cc) in a chunky rounded digital-segment style with a heavy black outline, followed by the word **"points" in a graffiti/script hand** with a cyan fill and royal-blue/black outline (#0040f8 in the Wikipedia shot) |
| Trick points / combo count | overlapping the score, y≈22–27% | chunky **yellow** (#ffff06) square digital digits with a black outline, e.g. `500`, `30` |
| Trick name | below, y≈30–34% | white (#ffffff) **monospace/pixel-ish** squarish font, mixed case ("Farside Acid Soul", "Back Slide"), with a black outline |
| Timer | top-right, x≈77–95%, y≈9–18% (≈9% H, the largest HUD text) | **orange** (#ff9200) heavy, rounded, slightly italic digits with a thick dark-brown outline. Decimals are drawn smaller (`92.40`). It counts down with hundredths |
| Spray cans | bottom-left, y≈83–93% | a row of individual **orange can icons** (#fda400) with dark outlines when only a few are held. The Wikipedia shot shows a single "S" can icon plus a red numeral (`18`) |
| Graffiti-point marker | floating over the wall | solid **red 3D arrow** pointing down (#b00000) |

#### Feedback and transitions [F]
Frames at about 2:32–2:36 of https://www.youtube.com/watch?v=J-4sp6hD46c.

- **"CLEARED!!" stamp.**
  - Lettering: black, geometric, angular letters with a **thick orange outer stroke** (#ffa700) and a thin black outermost line, plus spiky "!!" marks.
  - Motion: it slams in large, then settles at a slight angle over a frozen action pose of the character, like a poster freeze-frame.
- **Loading screen.**
  - A solid grass-green field (#346b00) with the yellow radio mascot icon (#f3ed18, with black outline).
  - Thin **cyan concentric rings** pulse outward from the icon.
  - "NOW LOADING" is set in a chunky yellow display face with a black outline, and the letters scatter and re-form individually.
- **Story intro.** Told as **tilted comic/manga pages** lying on a dark grey surface:
  - Hand-lettered titles ("TOKYO-TO" in salmon-red graffiti letters).
  - Sound-effect lettering ("BANG!!", "SCRATCH").
  - Monospace white subtitles on a black letterbox.
- **Title/attract screen.** The graffiti-tag logo, in yellow #f0e818 and lime #b8f000 with a dark green outline (#052506), sits over live gameplay with a small mascot icon at bottom-right.

#### Typography and art direction
- [T] The free font **"Jet Set"** (Captain Falcon, 2011) is described as "based in part on the font used in the Jet Set Radio game": https://luc.devroye.org/fonts-59762.html. It is available at https://www.fontspace.com/jet-set-font-f12264. I could not verify any official name for the in-game face.
- [T] Art director Ryuta Ueda wanted characters to read "more like an icon… Not like a human, but a character — more like a symbol", and used saturated color against the murky look of the time. That quote comes from search-result snippets of the i-D article (https://i-d.co/?p=55854), which I couldn't fetch directly.
- [T] Yokogao describes cel-shading as "a type of rendering that gives a comic book feel" and calls the setting a "technicolour Tokyo". It says early concept drafts looked like "pages from FRUiTs magazine": https://yokogaomag.com/editorial/jet-set-radio
- [T] Wikipedia credits JSR as the first game to use cel-shading: https://en.wikipedia.org/wiki/Jet_Set_Radio

---

### 4. Jet Set Radio Future (Smilebit, Xbox, 2002)

#### HUD [F]
Measured on frames of https://www.youtube.com/watch?v=S7iCqWPhvXY at about 1:50–3:50, cropped to the 4:3 game area. Also checked against https://en.wikipedia.org/wiki/File:JSRF_Gameplay.jpeg.

| Element | Position | Look |
|---|---|---|
| Health bar | top-right, x≈62–92%, y≈11–13.5% | **flat rectangular** mustard-yellow fill (#d9a800) on a flat grey track (#525950). No outline, no skew. Simpler than JSR |
| Spray cans | under the health bar | a can icon (yellow #fdda03, or **red #eb0000 when empty**) plus `× 10` in white digital-style digits |
| Action/context icon | right of the cans | a **yellow square tile with a black pictogram** (#fdda04), like a road sign |
| Trick name | top-left, y≈19–23% | white italic (#f4fbcd), mixed case ("Farside Mizsou"), with a small "000 1 TRICKS" counter and a yellow `10 X` multiplier below |
| Boost gauge | bottom-right | a thin **wedge/triangle** that thickens to the right, with a gradient from dark blue to red (#910814) |
| Tutorial prompt | screen center | **yellow italic** (#effa21), mixed case, with a black outline ("Grind a rail!") |
| Radio/tutorial panel | bottom | a character portrait in a grey rounded "device" frame, next to a **grainy, noise-textured grey panel** (#656564) with white italic text and key words picked out in yellow |
| Cutscene dialog | top | **white comic speech balloons** with irregular polygon outlines and a pointed tail, black italic text. The speaker name sits centered under the letterbox in white italic |
| Score feedback | world space | yellow **dot-matrix/LED-block** numerals (for example `0.13` drawn from square cells) painted on walls during tests |

---

### Conventions to borrow (without copying names, logos or art)

These are concrete, implementable rules. Use your own fonts: OFL faces in the same families work well. Wide extended sans: *Michroma* or *Orbitron*. Heavy italic: *Russo One* skewed, or *Titan One*. Squarish digital: *Chakra Petch*, *VT323* or *Silkscreen*.

1. **No panels or cards behind most HUD text.**
   - Text sits directly on the 3D scene, readable through a 2–3px dark outline plus a 2px offset hard shadow, never a blur.
   - Example: `-webkit-text-stroke: 2px #0b0b10; paint-order: stroke fill; text-shadow: 2px 2px 0 #000;`
   - Where a plate is used (THPS4/THUG score), make it a **black skewed slab**, not a rounded glass card: `transform: skewX(-12deg); background:#050505; border-radius:0 12px 12px 0;`
2. **Corner anchoring.**
   - Score and special meter go top-left at about 3–6% insets.
   - Timer goes top-center or top-right.
   - Objective text goes top-right, right-aligned in two lines.
   - The trick/combo string goes bottom-center at about 85% of height.
   - Collectible letters stack vertically on the right edge.
3. **Type scale relative to the viewport.**
   - Base HUD text at about 2.5–3% of height: `font-size: clamp(14px, 2.8vh, 28px)`.
   - Points line at 4%.
   - Timer at 4% for the THPS style, or up to 9% for the JSR style.
   - Center-screen announcements at 6%.
4. **Two type personalities only.**
   - A **wide extended all-caps** sans with 0.2em tracking for the trick string, menus and goal announcements (THPS3).
   - A **heavy forward-slanted** display face for score, timer and big callouts (THPS4/JSR): `font-style: italic` or `transform: skewX(-10deg)`.
   - Mixed-case white for flavor text and trick names is fine (THPS4, JSR).
5. **Trick string grammar.**
   - Join with `" + "`.
   - Second line reads `BASE X MULT` with a capital X and spaces around it.
   - Use comma thousands separators and wrap to a second line when the string is long.
   - Pop each new segment in from scale 0.6 to 1 over about 120ms.
6. **State colors on the combo.**
   - In progress: white (THPS3) or yellow #f0d030 (THPS4).
   - **Landed**: collapse to the multiplied total, recolor blue #4f93e9, and pop larger, held about 1s then faded (THPS4).
   - **Bail**: everything goes red (#c83030 on screen), a red reason label appears off to the side, then letters scatter outward and fade over about 400ms (THPS3).
   - Specials inside the string are yellow/orange, and shortcut or gap names are blue.
7. **Special meter = segmented LED bar.**
   - About 16–17 discrete cells inside a thin outlined pipe.
   - Cells are green (#2a9a40) while filling.
   - When full, all cells turn gold (#e0b040) with a darker orange band sweeping along them (an animated `background-position` on a linear-gradient, about 1s loop). It stays gold while it drains.
   - The alternative (THPS4) is a meter **that is the word itself**, with the letters inside a parallelogram filling left to right and hue-cycling yellow → red → lavender when full.
8. **JSR-style flat gauges.**
   - Health and boost bars are **solid flat orange/yellow** (#febb00) parallelograms cut on a 20–30° slant with a thin black edge, over a near-black navy track (#010011).
   - No gradients, gloss or rounded ends.
   - A boost meter can be a wedge that thickens left to right, with a blue → red gradient (JSRF).
9. **Palette.** Saturated primaries on dark outlines, not the muted greys and translucency of modern UI:

   | Role | Hex |
   |---|---|
   | Gold | #fcc129 |
   | Orange | #ff9200 |
   | Acid yellow | #f0e818 |
   | Lime | #b8f000 |
   | Cyan | #7ed0cc |
   | Royal blue | #2560c0 |
   | Signal red | #e00000 |
   | Grass-green field | #346b00 |
   | Outline navy/black | #010011 / #0b0b10 |

10. **Menus (THPS3 model).**
    - A left column over a live 3D scene.
    - The header is a blue tab with rounded top corners holding a condensed white caps title.
    - Items are wide-tracked grey caps.
    - The selection is a **full-width solid orange bar** (#d0600f) with white text, and no outline or focus ring.
    - A button legend goes on the bottom row ("⇅ Select  ✕ Accept").
    - The panel is about 60% opaque #36343a.
11. **Framing devices.**
    - Previews and replays go inside a **film-strip border** with sprocket holes (THPS3).
    - Story and briefing screens use **tilted comic panels and speech balloons** (JSR/JSRF), with white irregular-polygon balloons, black italic text and a pointed tail.
    - Tutorial and radio text goes in a **noise-textured grey panel** next to a framed portrait (JSRF). A CSS grain overlay or SVG `feTurbulence` works for this.
12. **Big announcements as stamps.**
    - "CLEARED!!"-style words in heavy black letters with a thick orange outer stroke and a thin black outermost stroke.
    - Slam in from about 1.6× to 1× with a slight overshoot and a −4° rotation, over a briefly frozen frame.
    - Goal-progress lines ("3 OF 5 …") are semi-transparent wide-tracked caps across the center that fade out.
13. **Loading screens.** A flat saturated field color, one mascot icon with pulsing concentric rings, and "NOW LOADING" with per-letter bounce/scatter. Not a spinner or progress bar.
14. **Objective markers.** A big solid 3D red arrow hovers over the target. Red means required and green means optional (JSR manual).

## Early-2000s arcade racer UI: Burnout 3, NFS Underground 1/2, CTR/CNK, Wipeout Fusion

Researched 2026-12-20. This is reference material for restyling a three.js kart racer's HTML/CSS HUD and menus.

### How this was gathered

Each claim is tagged:

- **[S]** I looked at a screenshot or video frame myself. Video frames were extracted with ffmpeg from the YouTube URL and timestamp given. Hex values come from sampling pixels in those frames. They are approximate: the footage is compressed and emulated, so treat them as ±10% in each channel.
- **[T]** Text source: a scanned manual, Wikipedia, a guide or a review.
- **[J]** My own judgement, such as a typeface resemblance. These are not verified.

Sizes are given as a share of screen height (vh) or width (vw), measured on 1280×720 frames. Most of the footage is PCSX2 output stretched to 16:9, and the PS2 originals were 4:3, so horizontal positions are approximate. The "FULLTHROUGH" box in the Burnout 3 clip and the webcam in the NFSU2 drift clip were added by the uploaders and are not game UI.

**Sources that did not work:** gameuidatabase.com and MobyGames returned 403. GameSpot returned 403 and burnout.fandom.com returned 402. TCRF either returned 403 or served text aimed at AI agents rather than content, so I used nothing from it. The TCRF prerelease claim that Burnout 3's early takedown text was "fiery, animated" comes only from a search snippet and is unverified. No reliable source names the actual typefaces of any of these games (searches: [dafont NFS thread](https://www.dafont.com/forum/read/340788/old-need-for-speed-logo-font), [dafont Burnout Revenge thread](https://www.dafont.com/forum/read/508923/what-is-the-font-burnout-revenge-used)). An NFSU2 HUD mod page says "all three font sheets are redrawn", which suggests the games use bitmap font sheets rather than installed fonts ([nfsmods.xyz/mod/4319](https://nfsmods.xyz/mod/4319), seen only as a search snippet).

---

### 1. Burnout 3: Takedown (Criterion / EA, 2004)

Main footage: PS2 gameplay, [youtube.com/watch?v=7kGOKEeMi00](https://www.youtube.com/watch?v=7kGOKEeMi00), cited below as **B3v t=…s**. Also used: the Wikipedia screenshot [File:Burnout_3_screenshot.jpg](https://en.wikipedia.org/wiki/File:Burnout_3_screenshot.jpg) (4:3, Road Rage mode) and the Xbox manual [archive.org/details/xboxmanual_Burnout_3](https://archive.org/details/xboxmanual_Burnout_3), also on [ManualsLib p.4](https://www.manualslib.com/manual/799089/Xbox-Burnout-3.html?page=4) and [p.5](https://www.manualslib.com/manual/799089/Xbox-Burnout-3.html?page=5).

#### In-race HUD layout

- [T] The manual's "Game Screen" labels are Current Position, Driving Skill, Boost Bar, Lap Count, Rival racer/position and Speed ([manual p.4](https://www.manualslib.com/manual/799089/Xbox-Burnout-3.html?page=4); [archive.org text](https://archive.org/details/xboxmanual_Burnout_3)).
- [S] Position sits top-left: a big "4" (about 7vh tall), a smaller "/6" set low beside it, and the label "POS" above (B3v t=40). Lap sits top-right in the same format: "1", "/2" and "LAP" (B3v t=40). Both rest on long, slanted dark plates that run off the screen edges. Each plate is about 5.5vh tall and 18–20vw long (B3v t=40, 50, 80).
- [S] Score sits top-centre in its own slanted plate ("SCORE 387"). It is only shown while points are being earned and is hidden at other times (B3v t=30–90; compare the frames with and without it on the 5-second contact sheet).
- [S] In Road Rage mode the top row becomes TAKEDOWNS (left), SCORE (centre) and TIME (right), with the timer drawn as a big "1:38" (Wikipedia screenshot).
- [S] Speed is bottom-right: a big italic number of about 6vh with no unit in race mode. "MPH 164" appears in the Road Rage screenshot. It sits on a slanted plate that bleeds off the right edge (B3v t=40; Wikipedia screenshot).
- [S] The boost bar is bottom-left, at about 90–94% of screen height (B3v t=34, 80, 140).
- [S] The driving-skill list ("NEAR MISS", "TAILGATING", "DRIFT", "ONCOMING") stacks just above the boost bar at the bottom-left. Each word is about 3.5vh caps and is followed by an outline star (B3v t=40, 60).
- [S] There is no minimap. Rival positions appear as floating ordinal tags ("2nd", "3rd") above the opponents' cars in the 3D view (B3v t=40, 60, 90). [T] The manual says these "position markers change color. When they hit red they're ready to ram you" ([archive.org manual](https://archive.org/details/xboxmanual_Burnout_3)).
- [S] Transient lines such as "YOU ARE A SECOND AHEAD", "FINAL LAP" and "PRESS R1 BUTTON TO BOOST" appear top-centre, under the score plate, in small italic yellow caps (B3v t=36–42, 90–120).

#### Typography

- [S] Numerals are a heavy, wide italic sans with near-square counters. They are filled with a vertical gradient from bright yellow at the top (about `#f2e030`/`#fff36a`) to orange-gold at the bottom (about `#eaa702`), with a thin black outline. The "/6" denominator is the same style at about 45% size (B3v t=40, zoomed crops).
- [S] Labels ("POS", "LAP", "SCORE", "TIME") are upright heavy caps in pale ice-blue (`#b5d5ff`–`#c5d6ea`) on the dark plate (B3v t=40; Wikipedia screenshot).
- [S] Callout words ("TAKEDOWN!", "TAILGATING", "DUELING!", "AIR") are wide, heavy italic caps with a metallic yellow-to-cream band (about `#fffc73` → `#ede8c8`) and a black outline (B3v t=40, 50, 75).
- [S] Text on menus and results is mostly italic caps throughout. Lowercase appears only in "Get Ready!" and in the ordinal suffixes "1st" and "2nd" (B3v t=30, 33, 265).
- [J] The face resembles an extended, heavy Eurostile/Microgramma-style italic. That is a visual guess, not an identification.

#### Event callouts (takedowns, near misses, drift, air)

- [S] Callouts sit centred horizontally at about 30% of screen height. A yellow diamond road-sign icon (about 12vh, fill `#f7e03e`, black border and pictogram) is followed by an optional small modifier word, then the large key word, then a points value. Examples: "◆ DOUBLE TAKEDOWN! 450" (Wikipedia screenshot), "◆ WALL TAKEDOWN! 150" and "◆ TAKEDOWN 2-IN-A-ROW 450" (B3v t=50–75), "◆ Boost SHUNT! 35" (B3v t=75), "◆ TAKEDOWN TARGET ACHIEVED!" (B3v t=80).
- [S] Drift and air callouts use a gold five-point star icon in place of the diamond: "★ DRIFT 20", "★ AIR 50". Extra stars stack up to three as the skill is held (B3v t=80, 110–140). [T] The manual: "a rotating star appears above your boost bar. As you continue the star fills in… fill up all three stars you earn up to 100 burnout points" ([archive.org manual](https://archive.org/details/xboxmanual_Burnout_3)).
- [S] Animation, read from frames 0.2 s apart (B3v t=36–42):
  - **Enter:** the word arrives tilted about −10 to −15° with several copies of the diamond smeared horizontally behind it like a motion trail. A large, faint ghost diamond then shrinks into place behind the icon. The whole entry settles in about 0.4–0.6 s.
  - **Hold:** about 1.6–2 s. The points value appears after the word has settled, and flashes white and slightly bolder when it increments.
  - **Exit:** the word stretches horizontally to about 1.5–2× width and fades within about 0.2 s. In one exit the diamond scales up large and fades instead.
- [S] Takedown camera: the HUD is hidden and letterbox bars appear. The bars are dark navy (`#0b1220`-ish) with a thin steel-blue rule. The callout stays on screen while yellow/white spark streaks cross the frame (B3v t=75).
- [T] "That camera flash means you just scored a signature takedown" ([archive.org manual](https://archive.org/details/xboxmanual_Burnout_3)).
- [T] Streak names: a fan wiki says up to 5 takedowns in a row, with the top tier called "Rampage" ([burnout.fandom.com/wiki/Takedown](https://burnout.fandom.com/wiki/Takedown), seen only as a search snippet because the page returned 402).

#### Boost meter

- [T] "The blue flicker tells you you're earning boost, and when it turns to a bright orange flame, release it" ([archive.org manual](https://archive.org/details/xboxmanual_Burnout_3); [ManualsLib p.5](https://www.manualslib.com/manual/799089/Xbox-Burnout-3.html?page=5)).
- [T] Takedowns "extend and fill the boost bar; one section is added per takedown, to a maximum of four. Suffer a takedown or crash and one of those sections is lost" (same sources).
- [S] Shape and texture: a long, thin horizontal bar about 5vh tall. Empty, it is a translucent grey/steel tyre-tread pattern: two rows of tread blocks either side of a centre line, with a slight blue-violet tint (B3v t=34, zoomed crop).
- [S] Length: early in the race the bar is about 14vw long. After takedowns it is about 45–50vw long, so it visibly grows (B3v t=34 vs t=140).
- [S] Fill: a horizontal flame. It is white-hot with a bluish tint at the left (`#fffbe0`), becomes yellow (`#fff797`), then orange (`#e6a941`), and ends in red-orange tongues that lick up above the bar at the leading edge. While boost is being earned the fill is a white/blue flicker, matching the manual (B3v t=50, 80, 140).
- [S] A small "x3"/"x4" tag sits at the right end of the empty tread (B3v t=80–200). I could not confirm its meaning from a text source.

#### Menus and front end

- [S] Screens use a dark navy base (`#04080e`–`#0b0f1c`) with a faint blue graph-paper grid. Graphics include a large sweeping arc line from the top-left in steel blue (`#5481c3`), a full-width header band near-black (`#04080e`) bounded by thin steel-blue rules (`#4f89a8`), and a footer band holding PS2 button prompts ("△ Back", "○ Driver Details", "✥ Change") in white upright sans (B3v t=3, 280, 306).
- [S] Screen titles are large italic caps right-aligned in the header band, in pale steel blue-grey (`#9abecd`): "BURNOUT POINTS", "HAVE YOU DRIVEN…", "RACE". The world-map screen instead uses a red italic logotype, "CRASH NAV", in `#b0060b` with a lighter highlight band at the top (about `#e07076`) (B3v t=3, 280, 320).
- [S] The yellow warning-diamond icon repeats as the section icon, top-left (B3v t=280).
- [S] Backgrounds are a blurred, desaturated gameplay or car shot behind the grid, or satellite map imagery with a pale-blue glowing route line (B3v t=280, 306).
- [S] Event briefing ("FIGHT THROUGH TRAFFIC TO WIN THE RACE!") uses metallic gold italic caps. Below it are three medal rows ("GOLD!", "SILVER!", "BRONZE!") with metallic gradient words and wheel-rim medal icons, each on a slanted dark-navy bar with a steel-blue outline holding "1st PLACE" (yellow numeral, white caps) (B3v t=30).
- [T] The front end is framed as radio: "Crash FM" with DJ Stryker, plus licensed EA Trax songs ([VideoGamer review](https://www.videogamer.com/reviews/burnout-3-takedown-review); [archive.org manual](https://archive.org/details/xboxmanual_Burnout_3) "turn Crash FM's DJ ON/OFF").

#### Countdown, position change, finish and results

- [S] The start is rolling, with no 3-2-1 numerals. "Get Ready!" in mixed-case gold italic with a dark outline appears at about 55% of screen height while the cars move at about 50 mph. It is replaced by a larger "GO" in the same style for about 0.8–1 s, then the HUD runs normally (B3v t=31–35).
- [S] Position changes appear as a callout, for example "◆ TOOK 3rd 100", and the "4/6" numeral updates in place (B3v t=45).
- [S] The finish screen reads "1st PLACE" in large italic in the header band, next to a big gold wheel-rim medal at the top-left. Below that is "CONGRATULATIONS!" in metallic gold italic caps, then stat rows such as "BEST LAP 1:41.25" and "LONGEST DRIFT 647ft" (B3v t=265).
- [S] Each stat row is a full-width slanted parallelogram bar (`#030609` fill, steel-blue outline) with a white italic caps label on the left and a yellow italic value on the right (`#f9d937`). Rows slide in one at a time from the right; one frame catches "LONGEST DRIFT" mid-slide (B3v t=265).
- [S] Tally screens ("BURNOUT POINTS", "TAKEDOWN BREAKDOWN") follow the same row style. A globe graphic sits bottom-left and the values are yellow (B3v t=280–300).

---

### 2. Need for Speed: Underground (EA Black Box, 2003)

Sources:

- Wikipedia PC screenshot: [File:NFS_Underground_(PC)_screenshot.jpg](https://en.wikipedia.org/wiki/File:NFS_Underground_(PC)_screenshot.jpg).
- Xbox manual: [archive.org/details/xboxmanual_Need_for_Speed_Underground](https://archive.org/details/xboxmanual_Need_for_Speed_Underground).
- PS2 circuit race: [youtube.com/watch?v=L4eNGI1qwEM](https://www.youtube.com/watch?v=L4eNGI1qwEM), cited as **NUr**.
- Drift Duel: [youtube.com/watch?v=aMnJVZIof6s](https://www.youtube.com/watch?v=aMnJVZIof6s), cited as **NUd**.
- Main menu (PC): [youtube.com/watch?v=92f7hAdMdYk](https://www.youtube.com/watch?v=92f7hAdMdYk), cited as **NUm**.
- Garage (PS2): [youtube.com/watch?v=9Vj9KsVKyng](https://www.youtube.com/watch?v=9Vj9KsVKyng), cited as **NUg**.

#### In-race HUD layout

- [T] The manual's game-screen callouts are Position, Style points and Speed. The map text reads: "You are the orange arrow; the other racers are blue arrows" ([archive.org manual](https://archive.org/details/xboxmanual_Need_for_Speed_Underground)). The options menu lets players "Customise map, gauges, heads-up display" (same source).
- [S] Top-left block: "1/4 Laps", with the big "1" in electric blue, "/4" smaller and stacked over a small italic "Laps". Under it are "Current: 0:21.60" and "Best: 0.00.00" in small italic white. The block sits on a translucent dark panel (Wikipedia screenshot; NUr t=90).
- [S] Top-right panel, about 25vw × 35vh, translucent dark (`#06090e`–`#0d111a`, roughly 50–60% opacity). It holds a large ordinal ("4th" / "1st" over "/4") and a numbered standings list, 1–4, with time gaps ("+1.13"). The player's row is highlighted by a teal bar (`#0d2936`–`#1b4a5c`) carrying the name. Below are "Style Points" and the running total (Wikipedia screenshot; NUr t=90, 200).
- [S] The minimap is on the left at mid height. It is a translucent route ribbon in pale blue, with an orange arrow for the player and blue arrows for rivals, and no frame (Wikipedia screenshot; NUr t=200).
- [S] Bottom-right: a round tachometer about 33vh in diameter. It has blue ticks and numerals, a red redline, and a translucent green sweep (`#41fb00`) that fills with RPM. The gear digit and digital speed ("104", "KM/H"/"MPH") are inside the dial in blue. A smaller "Turbo" boost gauge overlaps it to the left (Wikipedia screenshot; NUr t=90, 200).
- [T] Drag races: "shift up… when the tach needle turns green" ([archive.org manual](https://archive.org/details/xboxmanual_Need_for_Speed_Underground)).
- [S] In-world red neon chevron signs mark corners (NUr t=24–40). These are track geometry, not HUD.

#### Typography

- [S] HUD text is an italic, rounded, squarish "tech" sans used in mixed case ("Laps", "Current:", "Style Points"). Numerals are electric blue (`#00baff`, `#1591fd`) or white (`#ebf3fd`). There are no outlines and only a faint dark shadow, so the text reads as thin glowing light rather than chunky (Wikipedia screenshot pixels).
- [S] Menu text is wide, extended italic caps with generous tracking ("GO UNDERGROUND", "QUICK RACE") (NUm t=42).
- [J] The faces look custom or bitmap. The mod note on redrawn "font sheets" points the same way but is not proof.

#### Style points and drift scoring

- [T] "Gain points for sliding sideways, getting airborne, avoiding traffic, slipstreaming… Lose points for hitting traffic cars or failing to clear a big jump." Reputation stars multiply style points, for example "two yellow stars automatically doubles your style point score", up to five times ([archive.org manual](https://archive.org/details/xboxmanual_Need_for_Speed_Underground)).
- [S] Style-point pops sit on the right, just under the standings panel. A small faded label ("NEAR MISS", yellow-olive) sits above a large yellow italic value ("+100", about `#ffd400`). A multiplier is added as a suffix ("+100x2") (NUr t=88–92).
- [T] Drift scoring per a guide: "x2 with 200 points, x3 with 800 points, x4 with 2400 points" and x5 at the top tier; "Good Drifts, Great Drifts, and Chained Drifts"; wall impacts deduct points ([ludo.guide drift page](https://www.ludo.guide/guide/need-for-speed-underground/drift)). A GameSpot walkthrough snippet says speed and slide angle drive the score ([GameSpot](https://www.gamespot.com/articles/need-for-speed-underground-walkthrough/1100-6085684/); seen only as a snippet because the page returned 403).
- [S] Drift HUD (NUd t=24, 66, 102):
  - Top-centre: a small yellow italic "DRIFT" label over the live drift score, a heavy yellow italic number (`#fff020`) about 7vh tall.
  - Left of centre: a big "X4"/"X5" multiplier in yellow (`#fff700`).
  - Under the multiplier: a white-blue caps line, either "GAIN X5 WITH 11200" (the next threshold) or "MAXXED".
  - Under the drift score: a large translucent blue rating word that fades (for example "GREAT DRIFT"; others are unreadable at this resolution).
  - Warnings: "TOO SLOW!" in orange-red (`#ff9482`-ish) under the multiplier.
  - The live drift number was sometimes orange rather than yellow (NUd t=17). I could not confirm from text what the colour change means.

#### Menus and front end

- [S] Main menu: the logo sits in a translucent teal header band at the top-left. A vertical list of menu items is right-aligned, in wide italic caps (NUm t=42).
  - Unselected items are steel cyan (`#4e8bae`). The selected item is white (`#ebffff`) on a slightly lighter band with a small grey scrollbar tab at the right.
  - The whole menu panel is a translucent teal-blue wash (`#042438`–`#0e2536`) laid over a live 3D car in a dim garage.
  - Helper text is mixed-case italic across the bottom ("Play Underground mode to unlock cool rewards").
  - Key prompts sit in tiny boxes at the bottom-left.
- [S] Garage and customise screens have a translucent teal top bar with a small green-teal tab at the left and a section title in italic caps ("BROWSER", "PAINT SHOP"). Parts sit in a horizontal carousel with `<` `>` arrows. At the bottom are thin teal stat bars ("ACCELERATION", "TOP SPEED", "HANDLING"), a row of five yellow reputation stars labelled x1–x5, and "STYLE: 3905984" (NUg t=0–300).
- [S] Dialogs are translucent teal boxes with a thin lighter border and centred italic text, with OK/Cancel in a lighter strip (NUg t≈150).
- [S] Transitions: before results, a full-screen grungy wipe of scratched, film-burned dark texture in rust brown with a purple streak and a scrawled graffiti "UNDERGROUND" tag (NUr t=210).
- [S] The loading screen shows a car preview panel, the reputation stars, and tips in small centred italic (NUr t=22–28).

#### Countdown, finish and results

- [S] Start: a cinematic of a starter walking between the cars. The tach appears first while staging. Laps, standings and the minimap appear at GO. I saw no large 3-2-1 numerals in this PS2 footage (NUr t=22–38; NUd t=4–20). An audio-only countdown is possible but I could not confirm it.
- [S] Results: the car beauty shot is on the left. A right-hand column of translucent teal-blue rows (`#0b2f40`, about 40vw wide) holds a big white italic place number, the name in caps, the car model and the "+ 2.19" gap. A "⊗ Next" prompt sits at the bottom (NUr t=213).
- [T] The results screen shows the winner's race time and "each losing car displays its time behind the leader" ([archive.org manual](https://archive.org/details/xboxmanual_Need_for_Speed_Underground)).
- [S] The reward dialog is a translucent teal panel with a header strip ("Race Victory Reward", italic, with a white tick at the left), centred mixed-case italic body text, and a chamfered bottom-right corner (NUr t=219).

---

### 3. Need for Speed: Underground 2 (EA Black Box, 2004)

Sources:

- Wikipedia screenshot: [File:Need_for_Speed_Underground_2.PNG](https://en.wikipedia.org/wiki/File:Need_for_Speed_Underground_2.PNG).
- Xbox manual: [archive.org/details/xboxmanual_Need_For_Speed_Underground_2](https://archive.org/details/xboxmanual_Need_For_Speed_Underground_2).
- Intro and main menu: [youtube.com/watch?v=Wy711AoUkfk](https://www.youtube.com/watch?v=Wy711AoUkfk), cited as **U2m**.
- Quick-race menus: [youtube.com/watch?v=r_-GJ2NAKfg](https://www.youtube.com/watch?v=r_-GJ2NAKfg), cited as **U2q**.
- PS2 drift event: [youtube.com/watch?v=8Wy-hhIKDHA](https://www.youtube.com/watch?v=8Wy-hhIKDHA), cited as **U2d**.

#### In-race HUD

- [S] Top-right is a translucent charcoal panel holding "3rd /4" in large italic. Below it are "Laps 3 / 3", standings rows with gaps ("+1.24"), the player's name in green, and "Time:". It looks the same as NFSU1's but is grey/charcoal rather than teal-blue (Wikipedia screenshot; U2d t=80).
- [S] Bottom-left is a round minimap about 30vh in diameter. It is circular, has a thick translucent grey bezel, shows roads in white/grey, and marks the player with a green arrow (Wikipedia screenshot; U2d t=80).
- [S] Bottom-right is an analogue tach about 30–40vh across: white numerals and ticks, red redline, gear digit, digital speed ("49 MPH", "197 KM/H"). In the Wikipedia screenshot the gauges are yellow-faced; in the drift footage they are dark-faced. I could not verify which build or option produces the yellow gauges. A smaller second gauge sits at its lower-left (Wikipedia screenshot; U2d t=80).
- [T] Free-roam "cool moves" fill a "Race Breaker meter if you have Nitrous Oxide installed", and hitting other drivers deducts from it ([archive.org manual](https://archive.org/details/xboxmanual_Need_For_Speed_Underground_2)). The manual's game-screen diagram also labels "SMS" and "Mini Map" (same source).

#### Typography and callouts

- [S] NFSU2 drops NFSU1's extended italic for a condensed italic grotesque in mixed case: "Main Menu", "Career", "Laps", "Event Results" (U2m t≈170; U2d t=106).
- [S] The accent colour is a lime/yellow-green (`#c4e87a`–`#cedea3`) for titles, the selected item, the player's row and the winner's row. Everything else is white (U2m t≈170; U2d t=106).
- [S] Drift callouts appear in the centre of the screen. Rating words such as "Great Drift!" and "Good Drift!" are yellow-green italic mixed case. Above them sit a small "DRIFT" label and the live points ("1,175"). Under time pressure, "Hurry!" and a countdown ("27.10") appear below. The multiplier ("X3", "X4") is lime at the top-left (U2d t=55, 80, 95).
- [S] The finish shows "Winner! Your score: 29,986" in white bold italic at the centre of the screen (U2d t=100).

#### Menus and front end

- [S] Main menu: the logo is at the top-left, with "Main Menu" at the top-right in lime italic. Below is a horizontal icon carousel inside a translucent light-grey rounded bar. The selected icon tile is outlined in lime with its label underneath ("Career"). The background is a live car on a turntable in a gritty alley garage with yellow/black hazard stripes on the floor ring. A bottom bar holds the profile name and "◎ Help" (U2m t≈170; U2q t≈100–380).
- [S] Results and dialogs use a charcoal panel (`#1e1f21`–`#222222`, near-opaque) with rounded corners and a thin pale-olive/lime border (`#c0c5aa`). Column headers ("Name / Car / Score") sit in a lighter strip. Prompts at the bottom use round button glyphs in lime outline (U2d t=106).
- [S] The loading screen shows a controller diagram with thin leader lines, a "LOADING" label and three small lime bars as a progress indicator (U2q, U2d t=38–45).
- [T] The front end and visual customisation are central to the game, with "hundreds of available performance parts and visual customisation modifications" ([archive.org manual](https://archive.org/details/xboxmanual_Need_For_Speed_Underground_2)).

#### Countdown

- [S] As in NFSU1, the start is a cinematic (two starters) followed by the HUD fading in. Only the tach is visible while staging, and the minimap and standings appear at GO. I saw no 3-2-1 numerals (U2d t=38–52).

---

### 4. Kart and boost side: Crash Team Racing (1999) and Crash Nitro Kart (2003)

Sources: [File:CrashTeamRacingGameplay.jpg](https://en.wikipedia.org/wiki/File:CrashTeamRacingGameplay.jpg), [File:CNKGameplay.jpg](https://en.wikipedia.org/wiki/File:CNKGameplay.jpg), and the Wikipedia articles [CTR](https://en.wikipedia.org/wiki/Crash_Team_Racing) and [CNK](https://en.wikipedia.org/wiki/Crash_Nitro_Kart). CNK PS2 menu footage: [youtube.com/watch?v=rvckNegNhys&t=289](https://www.youtube.com/watch?v=rvckNegNhys&t=289).

- [T] CTR: "the 'Turbo Boost Meter' on the lower-right corner of the screen fills up and goes from green to red." The player boosts by pressing "the opposite shoulder button while the Turbo Boost Meter is red", and up to three boosts can be chained in one slide ([CTR Wikipedia](https://en.wikipedia.org/wiki/Crash_Team_Racing)).
- [T] CNK: "a curved 'boost gauge' appears next to the player's kart… When the gauge goes from green to red, the player presses the opposite shoulder button" ([CNK Wikipedia](https://en.wikipedia.org/wiki/Crash_Nitro_Kart)).
- [S] The CNK Wikipedia screenshot shows a curved, thick arc gauge at the bottom-right instead, with a green → yellow → red gradient (`#f00c13` red end) and white tick marks. It does not match the "next to the kart" text; the build may differ.
- [S] Position is shown as a huge ordinal at the bottom-left, about 20–25vh tall ("3RD", "6TH"). It is a chunky cartoon face with an orange-to-yellow gradient (`#ffc86e`/`#fae397` highlights, `#ae4e28`/`#b2390e` shadows), a heavy black outline and a smaller suffix (both screenshots).
- [S] The timer is top-left with "TIME" above it. Its digits run from red at the bottom to cream at the top, with a dark outline, and lap splits sit below in small white digital digits. The lap counter ("LAP 1/3") is top-right in white. The Wumpa-fruit count ("🍎×0") is top-centre in CNK. A vertical column of racer portraits down the left edge shows the running order (both screenshots).
- [S] CTR's minimap at the bottom-right is a plain white outline of the track with no panel (CTR screenshot).
- [T] Power-ups appear "in a box at the top of the screen" ([CTR Wikipedia](https://en.wikipedia.org/wiki/Crash_Team_Racing)).
- [S] CNK menu: chunky cartoon caps in an orange-gold gradient with a dark outline, on cyan-to-white gradient plaques with black borders. Orange triangle arrows sit either side of each option ("◀ 3 LAPS ▶"). A stack of track preview thumbnails is shown, with the selected one outlined in cyan. Everything is laid over a 3D arena (CNK t=289).

### 5. Wipeout Fusion (Studio Liverpool, 2002), briefly

- [S] The labels "position" and "laps" are thin lowercase sans on long translucent blue-grey rounded plates along the top edge, next to big white numerals ("9 /10", "1 /3"). A J-shaped speed/energy bar in pale blue sits at the bottom-right, with a lap timer on a bottom plate ([File:Wipeout_Fusion_gameplay.jpg](https://en.wikipedia.org/wiki/File:Wipeout_Fusion_gameplay.jpg)).
- [T] Fusion was made without The Designers Republic, who had shaped the first three games' look ([Time Extension](https://timeextension.com/news/2024/01/heres-why-the-designers-republic-stopped-working-on-wipeout)).
- [J] Fusion's restrained, lowercase style is the opposite of the loud Burnout/CTR look. Use it only as a counter-reference.

---

### Conventions to borrow (without copying names, logos or art)

Each rule is concrete enough to implement. The citations point back to the sections above.

1. **Corner layout.**
   - Position goes top-left, lap top-right, and transient score/messages top-centre.
   - Speed goes bottom-right. Boost goes bottom-left, with a skill/trick ticker stacked just above it.
   - Callouts are centred at about 30% from the top.
   - This is Burnout 3's layout (§1). NFSU follows the same top-left/top-right split but puts a panel top-right (§2).
   - Hide the score plate until points are being earned (§1).
2. **Big numeral + small denominator.**
   - Render `4` at about 7vh and `/6` at about 45% of that size, sitting low next to it, with a small label above ("POS"/"LAP").
   - Example: `.hud-num{font-size:7vh;font-style:italic;font-weight:900}` and `.hud-den{font-size:.45em;vertical-align:-.1em}` (§1, §2).
3. **Numeral paint.**
   - Fill: `background:linear-gradient(#fff36a,#f2c52a 55%,#e8a000);-webkit-background-clip:text;color:transparent`.
   - Outline: a hard edge via `-webkit-text-stroke:2px #000; paint-order:stroke fill`.
   - Shadow: a hard offset, not a soft glow, e.g. `filter:drop-shadow(2px 2px 0 rgba(0,0,0,.6))`.
   - Labels stay upright heavy caps in pale ice-blue `#b5d5ff`. Use no thin weights anywhere (§1).
4. **Slanted plates that bleed off the edges.**
   - Shape: `clip-path:polygon(0 0,100% 0,calc(100% - 2.5vh) 100%,0 100%)` for the left plate, mirrored for the right. Height about 5.5vh.
   - Fill: `linear-gradient(180deg,rgba(37,45,68,.85),rgba(11,13,20,.85))`.
   - Edges: a 1–2px steel-blue rule along the top or bottom (`#5481c3`).
   - Let plates touch the screen edge rather than floating in rounded cards (§1).
5. **Typeface choice [J].** Pick a heavy, extended, squarish italic for numerals and callouts (Eurostile/Microgramma-like). Free options with that character include Michroma or an extended weight of Saira. Use all caps, `letter-spacing:.02em`, and italic or `transform:skewX(-12deg)`. For a secondary "street" voice, use a condensed italic grotesque in mixed case, as NFSU2 does (§3).
6. **Callout anatomy.** An icon badge (a road-sign diamond `#f7e03e` with a black border, or a gold star for tricks), then an optional small modifier word ("DOUBLE", "BOOST"), then the big key word with an exclamation mark, then the points value. Stack up to three stars for sustained tricks, as with Burnout's three-star skill meter (§1).
7. **Callout motion** (measured from 5 fps frames, §1).
   - Enter over 250–450 ms: `scale(1.6) rotate(-12deg); opacity:0` → `scale(1) rotate(0)`, with 2–3 trailing ghost copies of the icon at 30% opacity that collapse in, and a large faint ghost icon shrinking behind.
   - Hold for about 1.8 s.
   - Exit over about 200 ms: `scaleX(1.8); opacity:0`.
   - When the points value changes, flash it white and scale it to 1.2 for about 100 ms.
   - Use `ease-out` on enter and `ease-in` on exit.
8. **Boost meter as a growing flame strip.**
   - Size: a horizontal bar about 5vh tall at the bottom-left. Its *length* grows in up to 4 segments as the player earns it, and it shrinks by a segment when they crash (§1, manual).
   - Empty: a low-opacity tread or chevron texture (`repeating-linear-gradient`), so it is never just a grey track.
   - Fill: a flame gradient `linear-gradient(90deg,#fffbe0,#fff797 30%,#f2a93a 75%,#e8520e)` with an animated `background-position` flicker and a jagged top edge via `mask-image`.
   - States: show a blue/white flicker while charging and a solid orange flame when full and ready (the manual's own wording, §1).
9. **Drift and trick scoring** (NFSU model, §2).
   - Put a small "DRIFT" label over a big yellow live score (`#fff020`) top-centre.
   - Put a large multiplier ("X4") to one side, with a small "GAIN X5 WITH 2400" progress line, or "MAXXED" once at the top tier.
   - Put the rating word ("GOOD"/"GREAT"/…) under the score in a translucent accent colour, fading out over time.
   - Show "TOO SLOW!" in orange-red.
   - Use multiplier steps similar to NFSU's x2/x3/x4/x5 at rising thresholds, and reset on wall contact ([ludo.guide](https://www.ludo.guide/guide/need-for-speed-underground/drift)).
10. **Small style-point pops.** Off-centre, under the standings: a faded caps label over "+100" in yellow, with "x2" appended when a multiplier applies (§2).
11. **Start.** Use a big gold italic "Get Ready!" (mixed case) that hands off to a larger "GO" at about 55% height for about 1 s (§1). Bring the rest of the HUD in at GO rather than showing it during the intro, as NFSU does (§2). A 3-2-1 count is fine for a kart game, but none of these references show one, so keep it in the same gold-italic style.
12. **Kart-flavoured position.** CTR/CNK show a giant chunky ordinal ("3RD", about 20vh) at the bottom-left with a heavy black outline and an orange→yellow gradient, plus a portrait column for running order (§4). Use this if the game should lean cartoon rather than street.
13. **Drift-boost timing gauge.** A curved arc meter that fills green → yellow → red, with the boost window shown when it is red (CTR/CNK, §4). It pairs well with a "mini-turbo" style drift.
14. **Results screen.** Put the title in a dark header band, right-aligned, in steel-blue-grey italic caps (`#9abecd`). Use full-width slanted row bars (`#030609` fill, steel-blue outline) with white italic caps labels on the left and yellow values on the right. Slide each row in from the right with about 80–120 ms stagger. Put the background on a faint blue grid over a blurred, desaturated scene (§1).
15. **Menus: pick one of three period looks.**
    - Burnout: dark navy (`#04080e`–`#0b0f1c`), a faint grid, a big sweeping steel-blue arc, header and footer bands, and a button-prompt footer (§1).
    - NFSU: a translucent teal wash (`#042438`), a right-aligned stack of wide-tracked italic caps (`#4e8bae` unselected, `#ebffff` selected with a highlight band) over a live 3D garage, and mixed-case italic help text along the bottom (§2).
    - NFSU2: charcoal rounded panels with a thin lime border (`#c4e87a`) and a horizontal icon carousel (§3).
    - Footer prompts in all three use console-glyph icons followed by short words ("Back", "Change", "Next").
16. **Transitions.** Use a fast full-screen texture wipe (scratched, film-burn, graffiti-tag grime) between the race and results, as NFSU does, rather than a plain fade (§2). Use letterbox bars plus hidden HUD for "big moment" cameras, as Burnout does for takedowns (§1).
17. **Avoid** these modern tells, which none of the references use: pill-shaped glassmorphism cards, large `border-radius`, thin or light weights, soft blurred shadows, small sentence-case labels, and generous whitespace. These HUDs use hard outlines, hard offset shadows, italic or skewed type, very large numerals (6–8vh), and saturated yellow, orange, electric blue or lime on near-black.

#### Footage index (all frames inspected)

| Ref | URL | Used timestamps |
|---|---|---|
| B3v | https://www.youtube.com/watch?v=7kGOKEeMi00 | 3, 30–42, 50, 75, 80, 140, 265, 280, 306, 320 s |
| NUr | https://www.youtube.com/watch?v=L4eNGI1qwEM | 22–38, 88–92, 200, 210, 213, 219 s |
| NUd | https://www.youtube.com/watch?v=aMnJVZIof6s | 4–20, 24, 66, 102 s |
| NUm | https://www.youtube.com/watch?v=92f7hAdMdYk | 20, 42 s |
| NUg | https://www.youtube.com/watch?v=9Vj9KsVKyng | 0–300 s |
| U2m | https://www.youtube.com/watch?v=Wy711AoUkfk | about 170 s |
| U2q | https://www.youtube.com/watch?v=r_-GJ2NAKfg | 100–400 s |
| U2d | https://www.youtube.com/watch?v=8Wy-hhIKDHA | 38–52, 55, 80, 95, 100, 106 s |
| CNK | https://www.youtube.com/watch?v=rvckNegNhys | about 289 s |
