# Goal cards for kart soccer (checked 25 Dec 2026)

**How sure each claim is**
- [P] primary source read directly. [S] search extract only. [W] wiki. [F] forum post. [T] third-party code or tool docs. [I] my inference.
- rocketleague.com and epicgames.com refuse automated fetches (403), so I left them alone. The patch notes below are Psyonix's own copies on Steam, read in full from Steam's public news feed (https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=252950). v2.70 (June 2026) is not in that feed and is [S] only.
- **I watched no video**, so nothing here is "seen in footage". Points I could not source are listed as gaps, not filled from memory.
- A card was already being written in the repo while I worked (`src/mudd-card.js`, `.goal-card` in `src/style.css`). Section 6 checks it against the advice. It is a read-only snapshot; details may have moved.

Short link form below: `steam:ID` means https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/ID

## 1. Rocket League, from the goal to the next kickoff

### Order of events
1. **Goal scored.** The goal explosion plays. Explosions became a customisable item in July 2017. [P] steam:2564086801884072211
2. **Goal announcement.** In private matches with custom team names, the team's name appears when a goal is scored (Sept 2016). [P] steam:243581103955271205 . One third-party developer reported that an own goal with no opposing touch names the team, not a player. [S] https://discuss.developers.overwolf.com/t/rocket-league-own-goals-do-not-send-a-goal-event/397
3. **Celebration.** Everyone can still drive: bumping a teammate after a goal earns "High Five" (in the air) or "Low Five" (on the ground), added Aug 2019. [P] steam:2412161173665419484 . Older versions briefly zoomed in on the scorer's car; players say this went around the July 2017 update. [F] https://steamcommunity.com/app/252950/discussions/0/1700541698682760559
4. **Scorer's anthem** (Dec 2020): plays on a goal, an epic save or MVP, with its own on/off setting. [P] steam:3879252510628157540
5. **Replay starts, with the scorer's player card.** The player banner is shown on the goal replay screen, as well as in the main menu. [P] steam:2127244540338696217 , steam:2175660043465822843
   - The title sits below the display name, on the scoreboard and in goal replays. [S, Epic support] https://www.epicgames.com/help/c-202300000001622/a202300000013269
   - The avatar border goes with the avatar and banner (Aug 2018). [P] steam:2444779293784119823 , steam:2447032361184402601
   - The ball's speed at the goal is shown in the replay, km/h by default, mph by setting. [third-party article, July 2021] https://shacknews.com/article/125473/how-to-change-to-mph-from-metric-in-rocket-league-settings
   - Boost of every player is visible in replays, though opponents' boost is hidden in play (Apr 2024). [P] steam:5762994032385102282
6. **Skipping.** Players can choose to skip, and a list shows who has: a 2022 fix removed leavers from "the skip goal replay list". [P] steam:4606641560242669583 . In private matches, spectators must also press skip (Nov 2015). [P] steam:378661012858847204
7. **Replay ends; kickoff countdown.** The game's stats feed has separate events for goal scored, replay start, replay about to end, replay end and countdown begin. [T] https://manucabral.github.io/rlstatsapi/events/ (official original, refused to me: https://www.rocketleague.com/developer/stats-api)

**What a goal carries as data:** speed, time, impact point, scorer, last touch, and an assister that is left out altogether when there was none. [T] https://manucabral.github.io/rlstatsapi/events/

### Stat callouts
- Small notices for goal, assist, save, epic save, shot and demolition. Since Feb 2019 a setting offers none, main ones only, or all. [P] steam:3702426087256619203
- A notice names one player, and a second one only when the event involves two. [T] https://manucabral.github.io/rlstatsapi/events/

### End of match
- June 2016: "Post-Game Spotlights". The winning team's cars on show, still controllable, each with a jokey title from what they did in that match (over 20 titles; one for an own goal). [P] steam:255955672057378655
- Dec 2016: match highlights play behind the final scoreboard, which can be hidden. [P] steam:91592690487962356
- June 2022: a fix for the MVP's name being cut off on the final scoreboard. A warning about long names. [P] steam:4480532686367302998
- Sept 2026: podium refocused on the MVP, whose goal explosion plays behind the team, with its name shown. [P] steam:1844115010495663 , steam:1844751498216898
- MVP is the winning team's top points scorer [S] https://giantbomb.com/wiki/Games/Rocket_League ; marked with a star on the scoreboard [S] https://twinfinite.net/guides/rocket-league-mvp-explained/

### What changed, in one table
| When | Change | Source |
|---|---|---|
| Jul 2017 | Goal explosions become a chosen item | [P] steam:2564086801884072211 |
| Sep 2017 | Player banners, shown in goal replays | [P] steam:2175660043465822843 |
| Aug 2018 | Avatar borders; titles earned by level | [P] steam:2447032361184402601 |
| Feb 2019 | Choose how many stat notices appear | [P] steam:3702426087256619203 |
| Dec 2020 | Player anthems | [P] steam:3879252510628157540 |
| Feb 2021 | "Low" effects setting turns off flashing lights and pulsing | [P] steam:4050393736354379820 |
| Mar 2026 | Skip goal replays in custom training | [P] steam:1826992588588691 |
| Jun 2026 | Scorer's-view button in replays [S] https://www.rocketleague.com/news/rocket-league-patch-notes-v270-season-23-live/ ; auto-skip of goal replays | [P, both listed] steam:1840310314337668 |
| Sep 2026 | MVP-focused podium | [P] steam:1844115010495663 |

### Not found
- **Length** of the celebration or the replay, in any source, official or not.
- **Screen position** of the card, speed, replay label or skip list. The official banner post has pictures; I was asked not to download images.
- Whether the assister is **shown** on the replay card (only that the data has one).
- How many players must skip. The often-quoted "3/5 votes" page describes a different game: https://allthings.how/?p=360413
- When goal speed was first displayed. Players were quoting goal speeds by Dec 2015: [F] https://steamcommunity.com/app/252950/discussions/0/494632768634983781

## 2. What players like and dislike
- **Forced watching is the main complaint.** Not skipping is used to needle opponents. [S] https://pcgamer.com/five-annoying-things-that-rocket-league-players-still-do-years-later ; [F] https://steamcommunity.com/app/252950/discussions/0/1474222595294936983
- **Some enjoy their own replays** and always watch them (same thread). Psyonix eventually added auto-skip: steam:1840310314337668 [P]
- **Goal effects too bright or repetitive**, with requests for an off switch. [F] https://steamcommunity.com/app/252950/discussions/0/3105766250716054620
- **Free text on a goal banner would be abused**, a moderator argued when a player proposed it. [F] https://steamcommunity.com/app/252950/discussions/0/2860219962100861081
- Players quote and compare goal speeds for fun (thread above, 2015-2019). [F]
- I found no complaints about banner size or placement. That is only absence from search.

## 3. Broadcasts and arcade sports games

### Broadcast
- Player graphics hold number, name, position and an optional headshot; there is a separate goal version. [S] https://documentation.chyron.com/matchpad-graphics
- One sports template: portrait left, "goal" in the middle, score above, assist and details below. [read; page's own description] https://boxoutsports.com/graphics/soccer/goal-graphic
- Time on screen: at least 3 to 6 s, or long enough to read twice; clean entry and exit; allow for long names. [read] https://www.schoolofmotion.com/blog/sports-lower-thirds . One live tool defaults to 6 s. [read] https://mimolive.com/user-manual/live-editing/layers/sports/sports-graphics-overview/sports-graphic-layers/sports-player-lower-third.md
- Decide what must be read first, second, third, before styling. Test on phones and compressed video. A late animation is worse than none. [read, trade press] https://www.sportsvideo.org/2026/06/09/designing-the-modern-scorebug-how-broadcast-graphics-teams-are-rethinking-the-most-important-element-on-screen/
- World Cup graphics: colour in the movement, near-black where the text is read; penalties add a circle or an X so colour is not the only cue; shot speed and distance belong to the replay. [read, trade press] https://www.svgeurope.org/blog/headlines/adding-some-colour-behind-the-distinctive-graphics-at-the-fifa-world-cup/

### Arcade games
- **NFL Blitz:** two-minute quarters, automatic extra points, no long gaps; the co-creator prized the after-play dancing. [read] https://www.denofgeek.com/games/nfl-blitz-history-making-of-too-violent-retrospective-midway/
- **Same designer on messages:** stop and tell the player plainly when it matters, make them feel they did something cool, and never take control away for 7-8 s. [read] https://gamedeveloper.com/game-platforms/interview-ea-s-turmell-on-i-nba-jam-i-rebirth-sports-game-accessibility
- **Mario Strikers (2005):** goal animations were praised, but one celebration was charming at first and grew tedious. [W, citing GameSpot] https://en.wikipedia.org/wiki/Super_Mario_Strikers . So: short, and varied by what happened.
- **SSX Tricky:** each big trick lights one letter of a word, so the reward is a mark on something the player already watches. [S] https://gamespot.com/reviews/ssx-tricky-review/1900-2833295/
- **NBA Street, and on-screen layouts or timings for any of these games:** nothing usable found.

**Principles [I]:** say *goal* first, *who* second, *why it was special* third, numbers last. Portrait before text. One stamped-on movement, then still. Let the moment, not decoration, supply the variety.

## 4. Practical guidance

**Type size**
- iPhone games: 17 pt default, 11 pt minimum. [P] https://developer.apple.com/design/human-interface-guidelines/designing-for-games.md
- Xbox guideline for phones: 18 px per 100 dpi, measured from ascender to descender. [P] https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101 . That is 0.18 in, or roughly 29 CSS px on a typical phone [I, assuming about 160 CSS px per inch]. Hard to meet everywhere; aim for it on the name.
- Same page: one- or two-word labels may be all capitals; anything longer should not be.

**Safe areas**
- `env(safe-area-inset-*)` gives the distance to the unobstructed area; combine with `max()`. [P] https://developer.mozilla.org/en-US/docs/Web/CSS/env

**Contrast**
- 4.5:1, or 3:1 for text from 24 px, or 18.5 px bold. A thin outline counts as part of the letter. [P] https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- Colour must not be the only cue. [P] https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
- Computed from the game's own colours: ink on paper 15.8; ink on gold 11.6; white on red 5.4; **white on blue 2.6 (fails)**; ink on blue 7.6; ink on red 3.6; gold on paper 1.4 (never); **red against blue 2.1**, so the side must also be written or shaped.

**Reading time**
- About 0.33 s a word (BBC figure, via [S] https://clevercast.com/bbc-subtitling-guidelines). Never under 0.8 s. [P] https://partnerhelp.netflixstudios.com/hc/en-us/articles/360051554394-Timed-Text-Style-Guide-Subtitle-Timing-Guidelines
- A full card (about 7 words and numbers) needs about 2.3 s, more while action is going on. [I]

**Motion and flashing**
- At most three flashes in any second, unless the area is small (a quarter of a 10-degree field, about 87,000 CSS px). Saturated red has its own limit. [P] https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html
- Games guidance adds: no flashing sequence over 5 s; tight all-capital text can act as a pattern. [P] https://gameaccessibilityguidelines.com/avoid-flickering-images-and-repetitive-patterns/
- Moving or scaling counts as motion; fading does not. [P] https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html . With reduced motion, swap movement for a fade. [P] https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion

**Screen readers**
- Use `role="status"` so the news is read without moving focus. [P] https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html
- The region must exist, empty, before its text changes; polite waits its turn, assertive interrupts and is for urgent things only. [P] https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions
- One region, one sentence. [I] Example: "Goal for red. Pawla, assist Grizz, 104 kilometres an hour. Red 2, blue 1."

## 5. Recommendation: a taped-up photo of the scorer [I]

One object for the whole feature: a paper snapshot held by masking tape. It suits the game's look and shares nothing with Rocket League's wide animated banner.

### Fields, in order (five at most)
1. **Photo**: the bear's head in its side's helmet, on the side's colour. Side cue beyond colour: red's stripes and lean go one way, blue's the other; the word "Goal!" and the score digit also change.
2. **Name**: largest text. The player's own card says "You".
3. **Tag** on gold tape, only when earned, one only, rarest first: Own goal, Overtime winner, Hat trick, Aerial, Long range, Flip shot. Most goals have none, which keeps it special.
4. **Assist** and name. Leave the line out when there was none.
5. **Speed**, a number with "km/h".

### Size and place (CSS px)
| | Celebration | Replay | Size |
|---|---|---|---|
| Upright phone | under the big word, about 224 below the safe top | **slides up to about 112**, under "Replay" | wide strip: screen width less 24, at most 360, about 104 tall; photo 84 square at left, text at right |
| Sideways phone | left edge, about 80 down | same | 200-210 wide, at most 185 tall; stays in the left third |
| Desktop | bottom left, 34 in | same | about 290 wide |

- Reason for the strip: the replay camera keeps the ball near the middle of the screen, so on a narrow phone the card must finish above the middle.
- Always `max(margin, env(safe-area-inset-…))`, on the left as well as the top.
- Name 24-28 px on phones and 28-32 on desktop. Speed number 24. Tag 16-18. Labels at least 14. Set **names in the slanted display face, not the pixel face**. The pixel face is for labels only.
- Text is always ink on paper or on gold, never on the side's colour. Chrome only on the big word.
- Shrink a long name to fit one line; do not cut it.

### Timing
| Seconds | What |
|---|---|
| 0.0 | "Goal!" stamps on; score digit changes; burst |
| 0.5 to 0.9 | card is slapped on: from off the left edge, slight turn, one small overshoot, then still |
| 1.8 | the big word goes; the card stays |
| 2.6 | replay starts; the card stays (upright: 0.25 s slide up) |
| about 6.6 | card peels off to the left in 0.25 s, before the replay ends |
| 7.1 | countdown, clear screen |

- Readable about 1.7 s before anyone can skip, about 5.7 s in full.
- **Skip at any time after the replay starts**: the card leaves with it in 0.2 s. Do not hold the player for the card. A small "Tap to skip" label belongs to the replay, not the card.
- Reduced motion: fade in and out over 0.2 s, no slide or turn. No flashing on the card in any mode.

### What differs
| Goal by | Card | Mood |
|---|---|---|
| You | "You"; full celebration | loudest |
| Teammate | same card and music, their name. If you set it up, the assist line reads "Assist You" | loud |
| Opponent | same card, blue side, same size and time; no fanfare, gold only on an earned tag | quiet, not mocking |
| Own goal | photo of the bear who put it in, tag "Own goal", **no speed and no assist** | no fanfare; no joke title |

- An own goal needs a rule: defender touched last **and** no attacker touched within about 4 s. Otherwise credit the attacker.

### Best player at full time
- Same snapshot, once, on the results page beside the table; no extra screen or wait.
- Photo, name, tag "Best player" (clearer to newcomers than "MVP"), then at most two numbers, that bear's best ones, skipping zeros: "2 goals, 1 save".
- Taken from the winning side, as the table's star already is; keep the star so they agree.
- Appears about 0.4 s after the table. All buttons work straight away.

### Leave out
- Level, rank, customisable banners, borders, titles, free text, logos.
- Score or clock on the card (the scoreboard has them), goal minute, xG-style numbers, more than one tag.
- Skip votes: with one human playing, a tap is enough.
- Card in the middle of the screen, a full-screen interruption, looping shine, strobe, or a second movement for show.
- Rocket League's banner shape, wording, title names or layout.

## 6. The card now in the repo, against this
Measured with a throwaway copy in a muted headless browser at 375x667, 390x844, 320x568, 844x390 and 667x375, longest name, two-word tag, no notch.

**Already right:** fields and order; one tag; paper, tape and gold; ink-on-paper text; enters at 0.5 s; reduced-motion fade; sideways it spans x 14-228, clear of the middle.

**Worth changing**
1. **Upright, it covers the ball in the replay.** It spans x 13-247, y 230-433; the middle of a 375x667 screen is (187, 333) and of 390x844 is (195, 422). The replay camera aims at the ball (`watch()` in `src/mudd-ball.js`). The strip and slide above fix it; the smallest fix is to raise the current card to about 112 during the replay.
2. **"Own goal" can almost never appear.** `score()` in `src/mudd-match.js` credits any attacker's touch since the last kickoff, however old, so an own goal counts only if no attacker has touched the ball at all. A window of about 4 s would fix it (4 s is a community simulator's figure, from the project's earlier notes, `docs/research/kart-soccer.md`).
3. **Notch.** `.touch .goal-card` sets `left: 18px`, which drops the safe-area inset the desktop rule has. Sideways, the card can sit under the camera housing.
4. **The assister's name is in the pixel face at 14 px**, all capitals: "Pawla" is hard to make out. Use the display face at 16 or more.
5. **Two regions speak at once:** the assertive "Goal!" and the card's own status, which never says which side scored or the score. Use one sentence in one region.
6. **Own goals still show speed.** Drop it.

# Second round: the plain card (checked 25 Dec 2026)

Asked after the taped photo was turned down: what does the real card contain, where does it sit, and what should a basic one keep? This round **did look at pictures and video frames**, so it fills several of the gaps listed in section 1.

**Extra source marks**
- [O] official Psyonix picture or video, looked at frame by frame. [V] a player's own recording, looked at the same way: reliable for what is on screen, but one person's settings. [T], [P], [S], [F], [I] as above.
- Sizes were measured by eye on enlarged frames, so allow about half a percent either way.

**What was looked at**
- [O-still] Psyonix's goal-replay picture from "Player Banners Explained", 12 Sept 2017: https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2127244540338696217 . The post says it shows "how the Player Banner fits into the Goal Replay screen". Its picture host now returns 404; archived copy, 1920x1066: https://web.archive.org/web/20221014233422/https://rocketleague.media.zestyio.com/Banner_2_1080.jpg
- [O-trailer] Autumn Update trailer, Sept 2017, about 0:50 to 0:53: https://www.youtube.com/watch?v=0B9PVx153Zo
- [V-2015] beta on PS4, May 2015: https://www.youtube.com/watch?v=0czFoIL9_uA
- [V-2017] PC, Oct 2017, one week after banners arrived: https://www.youtube.com/watch?v=OdhUSt6IYR4
- [V-2026] PlayStation button prompts, German text, Sept 2026: https://www.youtube.com/watch?v=pTxIc7rSufA

## 7. The scorer's card in the replay

### Layout, top to bottom (the same in 2017 and 2026)
1. Small capitals label **"Scored by"**, centred.
2. **The bar**: square avatar at the left, then a strip with the **name** and, under it in small capitals, the **title**. Text is left-aligned beside the avatar. The banner's picture sits at the right end. No title, no second line: the name alone. [V-2017]
3. **One row of facts**, centred under the bar, each with an icon: **assister's name** (only when there was one), **time**, **ball speed** in km/h or mph.
4. Behind it all, a soft glow in the scorer's side color. The strip itself is the player's banner, **not** the side color.

Every 2015, 2017 and 2026 replay looked at has this order. Assist comes first, speed last.

### Measured on the official still
| Part | Pixels in 1920x1066 | Share of screen |
|---|---|---|
| Bar with avatar | 470 x 82 | 24.5% wide, 7.7% high |
| Horizontal position | centre at x 960 | exact centre |
| Bottom of the bar | y 941 | 12% above the bottom edge |
| Label top to facts bottom | y 834 to 990 | the band from 78% to 93% down |
| Name, capital height | 22 | 2.0% of height |
| Title and label, capital height | 12 | 1.2% |
| Facts, digit height | 16 | 1.5% |

- 2026 is about the same size and place: 332 of 1280 px wide (26%, including a border and a banner that overhang), centred, bar bottom about 13% above the edge. [V-2026]
- So the whole thing is **a quarter of the width, at the bottom centre**, and well clear of the edge.

### When it shows
Timings are from single goals, read at 2 to 15 frames a second.

| Moment | 2017 [V-2017] | 2026 [V-2026] |
|---|---|---|
| Goal to replay | about 3.5 s | about 3.5 to 3.7 s |
| Card during those seconds | **no** | **no** |
| Card in the replay | from the first moment to the last | same |
| Replay length | about 10 s | about 10 s, another at least 10 s |

- **In:** the replay opens on a black cut with a flash of side color where the card will be. The card fades up in place in about a quarter of a second; the facts follow, one by one, within about half a second more. No slide, no bounce. [V-2017]
- **Out:** no exit of its own. It goes with the cut to the kickoff. [V-2017]
- It also stays up while a player opens the scoreboard. [V-2017, V-2026]
- The trailer shows the card steady throughout its replay shot. [O-trailer]

### Eras
| | What the card was |
|---|---|
| Before banners [V-2015] | **Text only**: label, name, facts, all centred, over a side-color glow. No box, avatar or title seen. |
| Sept 2017 | The same three rows, with avatar, title and banner around the name. [P] steam:2175660043465822843 , [O-still] |
| Aug 2018 | Avatar borders, and club tags before the name "on banners, scoreboards, etc." [P] steam:2447032361184402601 |
| Dec 2020 on | Player anthems [P] steam:3879252510628157540 . By 2026 a second, smaller card at the right edge names the song (see "The music card") [V-2026] |

The plain three-row text **came first**; the decoration was added as something to collect. That supports a basic card.

### Assist and own goal
- **Assist:** only an extra name at the start of the facts row. No second bar, avatar or banner. In 2026 the name is in the side's color. [V-2015, V-2026] This answers the first round's open question.
- **Own goal:** not seen in any footage looked at. Two hints: the game has a switch named `bShowNoScorerGoalMessage` [T] (SDK link below), and one developer reports that the team is named instead of a player. [F] https://discuss.developers.overwolf.com/t/rocket-league-own-goals-do-not-send-a-goal-event/397 . What the replay card shows then is **unknown**.

## 8. The other text around a goal

| Text | Where | When |
|---|---|---|
| **"NAME SCORED!"**, one line, thin gold capitals, no box | centred, about 35% down; 37% of the width for an 8-letter name | from the goal, running about half a second into the replay [V-2015, V-2017, V-2026] |
| Your own points: icon and "+100" | just above that line | for you only, briefly [V-2015, V-2026] |
| News feed: name pill in the side color, then an icon | top right, stacked | goal, shot, assist and so on [V-2015, V-2026] |
| Score and clock | top centre | always, replay included [O-still] |
| **"Replay"** with a red dot | bottom left corner | in the replay [O-still] |
| **"Press (button) to skip"** | bottom right corner | in the replay [O-still] |
| Names in red under the skip prompt | bottom right | list shortens as players skip, so it looks like **who is still to skip** [I, from V-2017]; ticks on the scoreboard mark those who have |
| Prompt to change the replay view | above the skip prompt | 2026 only [V-2026] |

- **Time** on the card is 0:17 with 4:21 on the clock and the score at 1-1 [O-still], and 0:09 with 4:54 showing [V-2015]. So it is **not** the match clock. What it counts is not documented in anything found.
- **End of match, 2017:** "Winner" and the side's name at the top centre; under each winning car, that player's same bar, then two centred pairs such as "Scorer / 2 Goals". [V-2017] The goal card is reused, not redesigned. The 2026 podium turns to the MVP [P] steam:1844115010495663 ; its layout was not looked at.

## 9. What is official, and what the game calls things

- **Banners:** "displayed in the main menu and during Goal Replays"; some have a changeable or moving background. 28 Sept 2017. [P] steam:2175660043465822843 . Explained 12 Sept 2017: a slot of their own, with a "Standard" one always allowed. [P] steam:2127244540338696217
- **Avatar borders:** Aug 2018. [P] steam:2447032361184402601
- **Titles:** below the display name on the scoreboard and in goal replays. [S, Epic support] https://www.epicgames.com/help/c-202300000001622/a202300000013269
- **Names in the files.** All [T]. The class list is a community dump, updated for v2.70: https://github.com/ghostrider-05/RL-dummy-classes2 . None of these are official documents.

| Thing | Name |
|---|---|
| Facts the replay screen is given | `ReplayScoredBy`, `ReplayAssistedBy`, `ReplaySpeed`, `ReplayTime` in `GFxData_GameEvent_TA` |
| Same, in the replay itself | `ReplayScoreData`: `ScoredBy`, `AssistedBy`, `Speed`, `Time`, `ScoreTeam` in `ReplayDirector_TA` |
| Banner, avatar, border, title | `GFxData_PlayerBanner_TA`, `GFxData_PlayerAvatar_TA`, `GFxData_PlayerAvatarBorder_TA`, `GFxData_PlayerTitles_TA` |
| Probably the "scored" line [I] | `GoalScoredMessage` in `GameEvent_Soccar_TA` |
| Seconds from goal to replay; replay's shortest and longest | `PostGoalTime`; `MinReplayTime`, `MaxReplayTime` (values not in the dump) |

- The BakkesMod SDK exposes the same pieces: `GetReplayScoreData`, `GetMinReplayTime`, `GetMaxReplayTime`, `GetPostGoalTime`, `GetbShowNoScorerGoalMessage`. https://github.com/bakkesmodorg/BakkesModSDK (`ReplayDirectorWrapper.h`, `ServerWrapper.h`)
- I found no name for the card as a whole.

## 10. What this means for our plain card [I]

Checked by reading `src/mudd-card.js`, `src/style.css` and `src/mudd-ball.js`; the game was not run this round.

**Keep**
- Bottom centre, one dark flat bar, name large, one line of facts under it. That is the real layout without the collectables.
- Side color as an accent only, never behind the text.
- A plain fade in place (150 ms now; theirs is about 250). No slide.
- Showing it **during the celebration as well**, unlike theirs. Our big word is only "Goal!", with no name, and our replay is 4.5 s against about 10.
- No speed and no assist on an own goal.

**Change**
1. **Order the facts: assist, then speed.** "Assist Player 2 · 111 km/h". A name matters more than a number, and it is their order in every era.
2. **Drop the everyday shot tags** ("Air flip", "Flip shot", "Aerial", "Long range", "Second goal"). Nothing like them was on any card seen, and three facts are what makes the line long on an upright phone. Keep only "Own goal", "Hat trick" and "Overtime winner", which change what the goal means.
3. **Facts at 14 px on phones, not 12.** Two facts should leave room for it (not measured). The name stays at 24.
4. **Raise it a little on desktop**: `max(34px, 7vh)` instead of 34 px, which is only 3% at 1080. Their lowest line is 7% up.
5. **Let it leave with the replay**, in the same cut, including when skipped. No goodbye animation.

**Sizes and times**
| | Width | From the bottom | Name / facts |
|---|---|---|---|
| Desktop | as wide as its text, about 280 to 25% of the screen | 7vh | 24-28 / 14-16 |
| Phone, sideways | as wide as its text, at most about 45% | 12 px or the safe area, as now | 24 / 14 |
| Phone, upright | as wide as its text, at most the screen less 24 | above the buttons, as now | 24 / 14 |

- **Do not scale theirs down to a phone.** A quarter of a 390 px screen is 98 px, and 2% of a 390 px height is an 8 px capital.
- In at 0.5 s after the goal, up to the end of the replay at 7.1 s: about 6.6 s, against the 2.3 s section 4 says it needs.
- During the replay the touch controls are hidden, so an upright card **could** drop to the bottom edge. Leave it still: a card that moves is worse than one slightly high.

**Do not add:** avatar, title, banner art, border, icons, the time, a list of names. "Scored by" is the one candidate: it is there in every era, but "Goal!" has just been said, so try without it first.

**Best player card:** same bar with two facts under the name. That already matches how they reuse theirs.

## 11. Still unknown about the goal card
- What the replay card shows for an own goal.
- What the time on the card counts.
- Whether the card differs on phones: Rocket League Sideswipe was not looked at.
- Official values for any of these timings, and typeface sizes.
- The 2026 MVP podium's layout, and Epic's own page on titles (search extract only).
- When the text-only card last changed before Sept 2017; only the May 2015 beta was seen.

# The music card (checked 25 Dec 2026)

The small notice naming the song. Same source marks as the round above. The soundtrack itself and song switching are in `docs/research/soundtrack.md`.

**Extra footage**
- [V-menu] title screen and main menu, Sept 2026: https://www.youtube.com/watch?v=pbBymGqnrbg
- [V-2026] as above, for goal replays.
- **No official picture of this notice was found**, so every size here is from players' recordings at 1280x720.

## 12. Rocket League's song notice

### Where, and how big
| | Main menu [V-menu] | Goal replay [V-2026] |
|---|---|---|
| Place | **bottom right**, just above the menu's bottom bar | **bottom right**, above the skip prompt |
| Gap to the right edge | about 9 px, 0.7% | about 9 px, 0.7% |
| Gap below | about 60 px, 8% | about 90 px, 12.5% |
| Height | 58 px, 8% | 58 px, 8% |
| Width | 388 px, 30%, with its button prompts; 346 without the second one | follows the title: 174 px (14%) to 266 px (21%) |

- **In the replay it lines up with the goal card**: goal bar y 573-627, music card y 572-630. Two cards on one line, scorer in the middle, song at the right.
- **In open play:** none was seen in the ten minutes looked at, and whether that player had in-match music on is unknown. **End of match:** not seen either way.

### What is in it
1. Square cover picture at the left, thin light-blue edge.
2. **Song title**, large, white.
3. **Artist** under it, smaller, light blue.
4. In the menu only, at the right: "Skip" with its button, and "Hold for playlists".

Left-aligned, on a near-black flat strip. No "Now playing" label, album or playlist name. The strip is always blue-black; it does **not** take the side's color. [V-menu, V-2026]

The game's data has the same parts: `TrackTitle`, `TrackArtist`, `TrackIcon`, plus `bPlayerPopupDisplaying`, in `GFxData_MusicPlayer_TA`. [T] https://github.com/ghostrider-05/RL-dummy-classes2

### When, and for how long
- **Menu:** came up about a second after the menu, stayed about **7 s**, then went. [V-menu, one showing] Players say the title shows on a skip, and holding the playlist button shows the current one. [F] https://steamcommunity.com/app/252950/discussions/0/312265327163388039/
- **Replay:** it fades in with the first frames, moving a few pixels in from the right, over about 0.2 s. It leaves about **7 s** later, before the replay ends, sinking about 14 px as it fades, over about 0.3 s. The goal card stays. [V-2026]
- It names the **scorer's own anthem**, not the match's music. With some scorers no music card appears, presumably because they had none set. [V-2026; reason I]

### Settings
- Player anthems: Always On, Matches Only, or Off; volume under "Music - Gameplay". Dec 2020. [P] steam:3879252510628157540
- Streamer-safe music: protected songs are muted or swapped, radio and anthems alike. Aug 2021. [P] steam:4032396530955817609
- A setting that hides **only the notice**: not found.

### How it keeps out of the way
| Corner | Holds |
|---|---|
| Top left | chat |
| Top centre | score and clock |
| Top right | news feed |
| Middle, about 35% down | "scored" line, countdown |
| Bottom left | "Replay", or the camera label in play |
| Bottom centre | goal card |
| Bottom right | **boost gauge in play; song and skip prompt in the replay** |

The song only takes the bottom right once the boost gauge has gone. It never shares the middle with the big words. [V-2026]

## 13. Our music card [I]

Read from the code, not run. Today `putOn` in `src/game.js` starts a song **as a match begins**, so the tape is up while "Kickoff", "3", "2", "1" and "Go!" flash. On an upright phone it sits at about 178 px, and the big word covers about 104-162 on a 667-tall screen and 127-185 on an 844-tall one. So they clash at **every kickoff** on taller phones, not only at goals.

### Recommendation: the goal card's smaller sibling
- **Look:** same dark flat strip as the goal card, `rgba(11, 11, 16, 0.86)`, white text, no tape, no slant, no grain. Its left edge is **4 px and pale grey**, not red or blue: a side's color would say the song belongs to a side.
- **Contents:** the note sign, song, artist. No label, album, playlist, cover picture or skip prompt. The note is the one icon worth keeping, since it alone says "this is a song".
- **Type:** song 16-18 px, artist 12-13 px. Clearly below the goal card's 24. One line each; a long title ends in "…".
- **Size:** as wide as its text, about 44-48 px tall.

| | Place | Widest |
|---|---|---|
| **Desktop** | **bottom left**, 26 px in, on the goal card's bottom line, `max(34px, 7vh)` | 300 px |
| **Phone, upright** | left edge, **just under the big word**: `top: calc(max(104px, 15%) + 4.2rem)`, plus the safe area if the word gains it | 60% of the width |
| **Phone, sideways** | top left beside the score, as now | 30% of the width, so it ends before the big word |

- **Why not their bottom right:** our boost gauge is there on desktop, and the Jump and Boost buttons on phones.
- **Why not the goal card's place on an upright phone:** it is free in play, but it is over the player's own kart.
- Bottom left on desktop clears the score, big word, boost gauge and goal card. The news strip (`.ticker`) is at 64% down, well above.

### Timing
- Shows as a song comes on or is skipped, **4.5 s as now**. Theirs is about 7, but it has a menu or a replay to sit in; ours is over live play, and five or six words need about 2 s.
- Fades in and out in place, 150 ms, like the goal card. The slide goes, so reduced motion needs no special case.

### During a goal and replay
- **It gives way.** If it is up when a goal goes in, fade it out at once and do not bring it back.
- If a song changes during the celebration or replay, **hold the notice until play restarts**, after "Go!".
- **Hold it at the start of a match too**, until after "Go!". This and the rule above fix the overlap by themselves; the new upright position then only has to clear "Save!".
- Do **not** show a song in our replay as they do. Theirs is the scorer's own choice; our goal music is the same for everyone, so its name says nothing about the goal.
- Hidden on the results page and with music off, as now.

### Order to do it in
1. Hide on a goal; wait for "Go!".
2. Change the tape to the dark strip.
3. Move it: bottom left on desktop, under the word on upright phones, narrower on sideways phones.

## 14. Still unknown about the music card
- Any official picture, size or timing of it.
- Whether it appears in open play when in-match music is on, at the end of a match, or for an epic save.
- What it looked like before 2026; the 2017 menus looked at did not show one.
- Whether the anthem itself starts at the goal or at the replay: the recordings were looked at without sound.
