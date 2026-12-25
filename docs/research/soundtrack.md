# The Mudd Ball soundtrack

Research done 2026-12-24 for the Mudd Ball soundtrack and its player. Rocket League's soundtrack and player are the best-documented of their kind, so they show what style and features to aim for. None of its songs are used, nor any remake or soundalike: every song in the game is an artist's own, under a license that allows it here.

## Before adding a song

1. Check the license on the artist's own page: CC0 or CC BY. Leave out NC and ND, and any song whose pages disagree. Dimension (Creo), Daybreak and Running (Jens East) disagree, so they wait on the artists' word.
2. "No copyright" labels mostly mean videos, not games. NCS, Lofi Girl, StreamBeats, Bass Rebels and Mixkit are out.
3. Match its loudness to the rest (-15.5 LUFS), put it in `src/music/`, add it to a volume in `src/soundtrack.js`, and credit it in `ASSETS.md` and on the About page.

## Parts

1. The style to aim for
2. CC BY songs found
3. Labels and libraries, and what their terms allow
4. The player

---

## 1. The style to aim for

Purpose: style research for an ORIGINAL kart-soccer mode with its own name, look and music. Use none of the
songs named here, and no remakes or soundalikes of them. They are named only to locate the style. Pick openly
licensed tracks that meet the brief in section 5 on their own merits.

Confidence marks
- [read] page opened and read (through a summarising fetch tool)
- [snippet] seen only in search results; the page itself was not opened or refused automated reads (403/402)
- [unconfirmed] weak, single or user-made source
- [judgement] my recommendation, not a sourced fact

### 1.1 Who makes it

- Mike Ault, Psyonix audio director, curated the soundtrack and wrote much of the original with his band Hollywood
  Principle (Elliott Sencan, Kayla Hope). [read] https://en.wikipedia.org/wiki/Music_of_Rocket_League
- In 2015 he said he did all the music and sound design; influences named: ATB, deadmau5, Kaskade, Lido, Said the Sky.
  [read] https://gamesided.com/2015/08/17/sound-rocket-league-interview-psyonixs-mike-ault/2
- The menu theme was built on purpose to feel "big budget", like the opening of a major sports game. [read] same page
- The playlist began because staff tired of one looping menu theme. [read]
  https://gamesided.com/2015/08/17/sound-rocket-league-interview-psyonixs-mike-ault/3
- Monstercat (label) partnership began in 2017. Its A&R director worked with Ault on fit. [snippet]
  https://www.monstercat.com/article/rocket-league-and-monstercat-are-innovating-how-games-get-their-soundtracks

| Year | Release | Representative artists |
|---|---|---|
| 2015 | Official Game Soundtrack (11 tracks) | Mike Ault, Hollywood Principle, Abandoned Carnival |
| 2016 | Official Game Soundtrack Vol. 2 (11) | Hollywood Principle, Kev Frey, Kevin Riepl |
| 2017 | x Monstercat Vol. 1 (18) | Tokyo Machine, Slushii, Vicetone, Feint, Rameses B, Droeloe |
| 2018 | Vols. 2 and 4 (6 each, Uncaged: heavier) | Pegboard Nerds, Koven, Stonebank, Muzz, Darren Styles |
| 2018 | Vols. 3 and 5 (6 each, Instinct: melodic) | Dion Timmer, Duumu, Grant, Rootkit, Hyper Potions |
| 2019 | Vols. 6 and 7 (10 each) | Tokyo Machine, Notaker, FWLR, Habstrakt, Tony Romera |

Table: [read] https://en.wikipedia.org/wiki/Music_of_Rocket_League . The page gives no dates for Vols. 6 and 7; 2019
comes from the official plan [snippet]
https://www.rocketleague.com/news/new-monstercat-music-coming-to-rocket-league-all-year-long/ .
One fan wiki dates a "Vol. 7" to October 2020 [unconfirmed]. https://rocketleague.fandom.com/wiki/Soundtrack

### 1.2 Subgenres and how the mix moved

- 2015-16: progressive house and melodic, song-like EDM. The studio felt early-to-mid 2000s progressive house matched
  the game's spirit. [read] https://en.wikipedia.org/wiki/Music_of_Rocket_League
- 2017: wider. Future bass, drum and bass, trap and house; a reviewer called it neither too hard nor too chill. [read]
  https://www.edmtunes.com/2017/07/rocket-league-x-monstercat-vol-1/
- 2018: split into heavy (Uncaged) and melodic (Instinct) EPs; Vol. 4 described as electro house. [read]
  https://en.wikipedia.org/wiki/Music_of_Rocket_League
- Dec 2020, Season 2: Kaskade house tracks made for the game. [snippet]
  https://www.rocketleague.com/news/get-loud-for-rocket-league-season-2/
- June 2024, Season 15: rock-leaning tracks (Fairlane, Silverstein, Point North). [snippet]
  https://rocketleague.com/news/rocket-league-season-15-enter-the-fun-fret-and-fray-of-salty-fest
- Season-by-season playlists continue on SoundCloud (Seasons 22-25 seen); genres not checked. [snippet]
  https://soundcloud.com/rocketleague-radio/sets
- GAP: no reliable genre breakdown found for 2021-23 or 2025-26.

#### Tempos found

| Track | BPM | Other data | Source |
|---|---|---|---|
| Rocket League Theme (2015) | 121 | C major, 1:28, "high energy" | [read] https://songbpm.com/@mike-ault/rocket-league-theme |
| Looking to the Future (2016) | 128 | A-flat major | [snippet] https://tunebat.com/Info/Looking-to-the-Future-Mike-Ault/3ythjuy4eDwQAvxh6dRGnp |
| ROCK IT (2017) | 128 | C minor; electro/bass house | [snippet] https://musicstax.com/album/rocket-league-x-monstercat-vol-1/4pCdGlt4v1pqW0nOjB1T2o |
| Play To Win (2017) | 130 | D minor, energy 81/100, -8 dB, vocal | [snippet] https://tunebat.com/Info/Play-To-Win-Rameses-B-Holly-Drummond/7AwhBPAirOqA1YhlSDlkeb |
| Twilight (2017) | 160 | D-sharp major | [snippet] same musicstax page |
| Fury (2017) | 175 | G-sharp minor; hybrid trap | [snippet] same musicstax page |
| Flip Reset (2020) | 126 | key disputed between databases | [snippet] https://tunebat.com/Info/Flip-Reset-Kaskade-WILL-K/2mUnxSunvs3Clvtpq3FtGo |

These are automatic estimates. The sample is small: it shows a 121-130 cluster plus a fast 160-175 group, not a measured
distribution.

#### General genre tempos

- Electro house 125-135, four-on-the-floor, buzzing saw bass, strong melody. [read] https://en.wikipedia.org/wiki/Electro_house
- Drum and bass about 160-180, mid-170s typical; liquid is the harmonic, melodic branch. [read] https://en.wikipedia.org/wiki/Drum_and_bass
- Future bass 130-175, wobbling chords, risers, vocal chops. [read] https://en.wikipedia.org/wiki/Future_bass

### 1.3 Production traits

- Contrast makes the drop: a sparse or surprising build, then impact. Bass is ducked under the kick (sidechain), and
  leads are layered and panned for width. [read] https://www.izotope.com/en/learn/9-tips-to-produce-an-edm-drop-that-hits-harder.html
- Bass needs a midrange layer to be heard on phones and laptops. [read] same page. Matters here: many players are on phones.
- Supersaw leads are the classic euphoric, trance-derived big-room lead. [snippet]
  https://musicradar.com/tuition/tech/10-ways-to-create-monstrous-big-room-synth-sounds-646799
- Vocals are mixed: some tracks have a full sung topline, others are instrumental. [read, from featured-vocalist credits]
  https://en.wikipedia.org/wiki/Music_of_Rocket_League
- Loudness: one data point, -8 dB (Play To Win, above). Modern, dense mastering is likely the norm [unconfirmed].
- What ties it together [judgement]: a tune you can hum by the first drop, bright synths, clean mix, optimistic mood.
  Tracks that miss usually lack the hook, are dark or gritty, or sound thin and lo-fi.

### 1.4 How the game uses music

- Menus carry the music. In 2015 Ault said it was kept out of the core play loop, partly for budget, so effects and crowd
  stay in focus as in most sports games. [read]
  https://gamesided.com/2015/08/17/sound-rocket-league-interview-psyonixs-mike-ault/3
- 2018, v1.43 added "In-Game Music": Always On, Matches Only, Training Only, Off. [read]
  https://gonintendo.com/stories/306188-rocket-league-version-v1-43-patch-notes
  Default not stated there. A forum post says soundtracks are off by default [unconfirmed].
  https://steamcommunity.com/app/252950/discussions/0/1736589519991188317/
- Matches are carried by crowd and vehicles. About 1,000 crowd assets were made. [read]
  https://gamesided.com/2015/08/17/sound-rocket-league-interview-psyonixs-mike-ault/2
  Since v1.43 the crowd swells BEFORE likely shots and saves, using the replay-camera logic. [read] gonintendo link above
- 2019 mix: crowd and ambience dip for an instant when a key cue, such as a nearby car's boost, fires. [read]
  https://devtrackers.gg/rocket-league/p/20a929a2-under-the-hood-an-inside-look-at-hdr-audio-coming-to-rocket-league
- Goals, epic saves and MVP: player anthems since Season 2 (Dec 2020), on their own gameplay-music volume. [read]
  https://comicbook.com/gaming/news/rocket-league-season-2-update-patch-notes
- Overtime has its own short theme, also sold as an anthem [snippet] https://rocketleague.fandom.com/wiki/Player_Anthem .
  Arena-specific goal, save and overtime cues appear in a fan upload; the exact trigger is [unconfirmed].
  https://www.youtube.com/playlist?list=PLo7TqRWkQUhiZtLIUi9EIuh4iD2R_3nU8
- Replays: no source found on music during them.
- Not reviewed, may fill gaps: GDC 2018 talk https://gdcvault.com/play/1025265/The-Audio-Journey-of-Rocket and Noclip's
  2016 interview https://thetvdb.com/series/noclip/episodes/5848089

### 1.5 Listening brief [judgement, built on the facts above]

Pass/fail for every track
1. Hummable synth or vocal hook within 45 seconds.
2. Clear build then drop; the drop is obviously bigger than what came before.
3. Bright, wide synths; bass still audible on a phone speaker; clean, modern master.
4. Optimistic and sporty. Reject dark, horror, lo-fi, chiptune-only, ambient or aggressive dubstep.

By use
5. MENU: 120-130 BPM, 2:30-4:00. Tags: progressive house, melodic house, electro house, future bass (130-160).
   Supersaw or pluck lead, piano or pads, light vocals fine. Must survive many repeats. Aim for 4-6 tracks.
6. MATCH: music low or off by default; crowd and engine lead. If on: instrumental, 126-130 bass/electro house or
   172-176 liquid or melodic drum and bass, steady energy, no long quiet breakdown, loops cleanly.
7. OVERTIME: 170-176 drum and bass, or 128-150 with a rising build. Minor key, driving drums from the first bar,
   tension without gloom, 20-60 second loop.
8. GOAL/WIN: 3-8 seconds cut from a drop, starting on the downbeat with the hook on top; major-key or triumphant.
   Win: 10-20 seconds of the same track so it feels like one identity.

Search tags: "progressive house", "melodic house", "electro house", "future bass", "liquid drum and bass", "melodic dnb",
"bass house", "uplifting", "energetic", "sports", "festival".
Licence check: confirm the licence on the track's own page, record credit text, and avoid no-derivatives licences for
anything to be cut or looped. A label's "free for streamers" offer is not an open licence.

---

## 2. CC BY songs found

Checked 2026-12-24.
All are original songs under CC BY, which allows commercial use, trimming, looping and speeding up. No NC, ND or SA tracks are included.

**Nobody has listened to these.** The order rests on play counts, measured loudness, brightness, width, drop contrast and source descriptions. BPM is estimated by autocorrelation.

"Drop" is the rise in level in dB and when it lands. "Bright" is the spectral centroid in Hz. The player's favourite so far, "Electric Dream", measures 127 BPM, -6.6 LUFS, bright 285, with a 9.2 dB drop at 1:59.

### Tracks, best first

| # | File | Title / artist | Subgenre | BPM | Length | kbps | LUFS | Drop | Bright |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 01-creo-dimension.mp3 | Dimension / Creo | electro house, sax lead | 115 | 3:12 | 320 | -5.4 | 1.8 @ 0:16, 2.6 @ 0:50 | 918 |
| 2 | 02-jens-east-daybreak.mp3 | Daybreak (ft. Henk) / Jens East | melodic house, vocal | 125 | 4:43 | 320 | -7.5 | 3.5 @ 0:32, 3.8 @ 1:17 | 844 |
| 3 | 03-ofdn-temples.mp3 | Temples / Of Far Different Nature | deep electro house | 128 | 3:07 | 320 | -7.8 | 10.2 @ 0:28, 9.5 @ 1:44 | 324 |
| 4 | 04-teknoaxe-take-the-controls.mp3 | Take the Controls / TeknoAXE | electro / techno | 125 | 3:40 | 320 | -9.4 | 13.6 @ 0:54, 12.8 @ 2:31 | 493 |
| 5 | 05-jens-east-running.mp3 | Running (ft. Elske) / Jens East | melodic house, vocal | 125 | 3:22 | **128** | -10.2 | 2.8 @ 0:15, 6.2 @ 1:16 | 618 |
| 6 | 06-ofdn-evolution.mp3 | Evolution / Of Far Different Nature | deep electro house | 128 | 3:42 | 320 | -9.3 | 8.3 @ 0:33, 9.5 @ 2:04 | 226 |
| 7 | 07-teknoaxe-new-dawn-approaches.mp3 | New Dawn Approaches / TeknoAXE | electro / techno | 125 | 4:09 | 320 | -11.4 | 10.5 @ 0:19, 7.5 @ 2:22 | 468 |
| 8 | 08-punch-deck-destabilized.mp3 | Destabilized / Punch Deck | electronic | 130 | 2:15 | 320 | -10.9 | 8.3 @ 1:14 | 451 |
| 9 | 09-ultracat-unexpected-little-happenings.mp3 | Unexpected Little Happenings / UltraCat | house | 126 | 4:06 | 310 | -10.5 | 16.6 @ 0:43 | 720 |
| 10 | 10-creo-showdown.mp3 | Showdown / Creo | electronic | 110 | 3:19 | 322 | -7.1 | 2.4 @ 1:43 | 640 |
| 11 | 11-vexento-spark.mp3 (spare) | Spark / Vexento | melodic electro | 117 | 4:03 | 320 | -10.6 | 8.5 @ 1:01 | 290 |

Loudness spans -5.4 to -11.4 LUFS, so level-match the tracks in the playlist.

### Licences and sources

SoundCloud's "cc-by" field gives no version number. Where only that exists, the version comes from the source named.

| # | License | Where verified | Downloaded from | Popularity |
|---|---|---|---|---|
| 1 | CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ | https://freemusicarchive.org/music/Creo/Dimension/Dimension/ and artist's https://soundcloud.com/creo/dimension (cc-by) | https://archive.org/details/Dimension-22022 (FMA mirror uploaded by Internet Archive staff) | 1.69M plays, 21.9K likes on SoundCloud |
| 2 | CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ | artist statement https://freemusicarchive.org/music/Jens_East_ft_Henk/bio and https://soundcloud.com/jenseast/daybreak (cc-by) | https://archive.org/details/Daybreak_1040-17859 (same mirror) | 16.3K plays, 6.1K downloads on FMA; 14.9K on SoundCloud |
| 3, 6 | CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ | https://opengameart.org/content/escape-album-14-tracks-deep-massive and https://fardifferent.bandcamp.com/album/escape | the OpenGameArt page, uploaded by the artist | same artist as Electric Dream; album rated 5/5 on itch.io (2 ratings) |
| 4 | CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ | https://teknoaxe.com/Link_Code_3.php?q=2410&genre=Techno | same page | not checked |
| 5 | CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ | https://soundcloud.com/jenseast/running (cc-by) and the artist statement above | https://archive.org/details/jens-east-running-ft-elske (copy by the curators at auboutdufil.com) | 25.4K plays on SoundCloud |
| 7 | CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ | https://teknoaxe.com/Link_Code_3.php?q=2461&genre=Techno | same page | not checked |
| 8 | CC BY 3.0, https://creativecommons.org/licenses/by/3.0/ | https://soundcloud.com/punch-deck/destabilized (cc-by); version from https://www.auboutdufil.com/index.php?id=539 | https://archive.org/details/punchdeckdestabilized | 14.1K plays |
| 9 | CC BY 3.0, https://creativecommons.org/licenses/by/3.0/ | https://freemusicarchive.org/music/UltraCat/Disco_High/ultracat_-_03_-_unexpected_little_happenings/ | https://archive.org/details/Disco_High-7879 (same mirror) | 23.3K plays, 14.1K downloads on FMA |
| 10 | CC BY 3.0, https://creativecommons.org/licenses/by/3.0/ | https://soundcloud.com/creo/showdown (cc-by); version from https://www.auboutdufil.com/index.php?id=500 | https://archive.org/download/auboutdufil-archives/500/Creo-Showdown.mp3 | 192K plays |
| 11 | CC BY 3.0, https://creativecommons.org/licenses/by/3.0/ | https://soundcloud.com/vexento/spark-1 (cc-by); version from https://www.auboutdufil.com/index.php?id=594 | https://archive.org/details/vexento-spark | 275K plays |

### Credit lines

CC BY asks for the changes to be stated. Drop "(edited)" if the file is used untouched; trimming or an overtime speed-up counts as edited.

1. "Dimension" by Creo (soundcloud.com/creo/dimension), CC BY 4.0, creativecommons.org/licenses/by/4.0 (edited)
2. "Daybreak (ft. Henk)" by Jens East (soundcloud.com/jenseast), CC BY 4.0, creativecommons.org/licenses/by/4.0 (edited)
3. "Temples" by Of Far Different Nature (fardifferent.carrd.co), CC BY 4.0, creativecommons.org/licenses/by/4.0 (edited)
4. "Take the Controls" by TeknoAXE (teknoaxe.com), CC BY 4.0, creativecommons.org/licenses/by/4.0 (edited)
5. "Running (ft. Elske)" by Jens East (soundcloud.com/jenseast), CC BY 4.0, creativecommons.org/licenses/by/4.0 (edited)
6. "Evolution" by Of Far Different Nature (fardifferent.carrd.co), CC BY 4.0, creativecommons.org/licenses/by/4.0 (edited)
7. "New Dawn Approaches" by TeknoAXE (teknoaxe.com), CC BY 4.0, creativecommons.org/licenses/by/4.0 (edited)
8. "Destabilized" by Punch Deck (soundcloud.com/punch-deck), CC BY 3.0, creativecommons.org/licenses/by/3.0 (edited)
9. "Unexpected Little Happenings" by UltraCat (freemusicarchive.org), CC BY 3.0, creativecommons.org/licenses/by/3.0 (edited)
10. "Showdown" by Creo (soundcloud.com/creo/showdown), CC BY 3.0, creativecommons.org/licenses/by/3.0 (edited)
11. "Spark" by Vexento (soundcloud.com/vexento), CC BY 3.0, creativecommons.org/licenses/by/3.0 (edited)

### Risks

- **Conflicting labels, Jens East (2, 5).** FMA's pages show CC BY-NC 4.0 for Daybreak, and a search result reported NC for Running too. The artist's own SoundCloud pages say CC BY, and his FMA bio allows any purpose under CC BY 4.0. Keep a dated screenshot, or ask him, before the site earns money.
- **Conflicting label, Creo (1).** The MP3's embedded tag says BY-NC-ND 4.0. FMA's current page and Creo's SoundCloud both say CC BY.
- **Vocals.** 2 and 5 have guest singers. The artist says CC BY instrumentals exist, on MediaFire links I did not test. Vocals in 1, 8, 9, 10 and 11 are unverified.
- **Samples.** No source page I read declares third-party samples, but none rules them out either. UltraCat (9) is the likeliest to contain some, going by its 2010 house style.
- **Sound quality.** 5 is only 128 kbps (nothing above 16.7 kHz). 9 is nearly mono (width 0.03). 3 and 6 are bass-heavy and darker than the brief wants.
- **Tempo.** 1, 10 and 11 sit below the 120-130 target.
- **YouTube claims.** I did not check whether any track is registered with Content ID, which matters for gameplay videos.
- **jenseast.com** now belongs to an unrelated gadget blog. Do not link to it.

### Left out

- **Free Music Archive's newer tracks:** downloads need an account. AFTERTUNE, Zight ("Number One", "Paradise") and Jens East ("Nightrise", "Galaxies", "Invisible") look worth a manual download by someone with one.
- **Argofox:** the 260 newest SoundCloud tracks are all marked all rights reserved.
- **Toucan Music, "Ethereal" by Marc Burt (trance, 133 BPM):** its site says CC BY 4.0, its older archive.org copy says BY-ND. JMD "Polar" and Hyperterminal "Seeking You" are BY-SA.
- **Archive.org search results:** many are commercial albums wrongly tagged CC, so uploader tags there were not trusted.
- **Markvard "Desire", LiQWYD & Luke Bergs "What You Want":** cc-by on the artists' SoundCloud, but only 128 kbps copies were available.
- **Romos "Helios":** the artist's page would not load, so the licence is unverified.
- **ccMixter and Jamendo:** ccMixter returned server errors; Jamendo was not searched.
- **Drum and bass:** I saw no strong melodic CC BY candidate with an open download, and measured none, so there are none here.

---

## 3. Labels and libraries, and what their terms allow

Use case: an original kart-soccer mode in a free browser game on GitHub Pages, with the audio file sitting in a public repo.
Two separate questions: may it play in a game, and may the raw file be publicly downloadable?
Clauses are paraphrased. This is a reading of the terms, not legal advice.

### Source verdicts

| Source | In a game | Raw file in public repo | Deciding clause | Terms |
|---|---|---|---|---|
| Argofox, tracks marked CC BY (mostly 2014-15) | Yes | Yes | CC BY: share, adapt, commercial use, with credit. Two pages checked (Miles Above You, Candy-Coloured Sky) also ask game developers to message the label on Discord | each track page, soundcloud.com/argofox |
| Argofox, newer releases (all rights reserved) | No, ask first | No | Free use is for monetised videos with credit; game developers told to message the label | same |
| Of Far Different Nature, ESCAPE | Yes | Yes | CC BY 4.0, credit required | fardifferent.itch.io/escape |
| Silverman Sound | Yes | Probably | Free tier is Creative Commons Attribution and names games; its FAQ also bars redistributing tracks as music | silvermansound.com/faqs |
| itch.io: juanjo_sound | Yes | Unclear | Names video games; bars distributing the music on its own | juanjosound.itch.io/kart-racer-free-music-pack |
| itch.io: DavidKBD | Yes | Unclear | Any project with credit; no redistribution of standalone audio files | davidkbd.itch.io |
| itch.io: David Zachary | Yes | Unclear | Personal and commercial projects with credit; silent on redistribution | david-zachary.itch.io/voltage |
| HeatleyBros | Yes | Unclear | Interactive games with credit; no reselling or relicensing; owner may end the licence at any time | heatleybros.com/index.php/heatleybros-attribution-license/ |
| Pixabay Music | Yes | Unclear | FAQ gives a game as an example of a larger work; standalone distribution banned. Shield icon = registered with Content ID | pixabay.com/service/terms/ and /service/faq/ |
| Fesliyan Studios | Yes | Not checked | Games allowed, but it warns of YouTube claims and that livestreaming the music is not allowed for now. Avoid: hurts streamers | fesliyanstudios.com/policy |
| Uppbeat | Unclear | Unclear | Site refused my requests (429). Search extracts of the Basic License list online games; not read first-hand | uppbeat.io/uppbeat-basic-license |
| NCS | No | No | Free permission covers creators' own videos and streams; games may need a licence | ncs.io/usage-policy/terms |
| Mixkit | No | No | Music licence excludes video games | mixkit.co/license/modal/musicFree/ |
| StreamBeats | No | No | Games need a separate licence | streambeats.com/licensing/ |
| Bass Rebels | No, ask first | No | Games and apps may need separate permission | bassrebels.co.uk/pages/music-licensing |
| Lofi Girl | No | No | Permission limited to four video platforms (art. 8.2) | lofigirl.com/terms |
| Ninety9Lives | Unclear | Unclear | Site now redirects to Bandcamp; licensing page is 404 | ninety9lives.com |
| Tribe Gaming | Unclear | Unclear | Music page is 404; no terms found | tribegaming.gg |
| Audio Library | Unclear | Unclear | YouTube's help page covers videos and is silent on games; audiolibrary.com.co terms not found | support.google.com/youtube/answer/3376882 |
| Chosic | Unclear | Unclear | Site refused my request (403); reported to be licensed per track | chosic.com |

### Shortlist

Argofox tracks were NOT downloaded or measured. Files are offered through SoundCloud, which normally asks for a sign-in; I did not try.
Their genre, plays and likes come from the track pages. BPM, hook timing and mix are unknown.

| # | Track | Genre tag | Length | Plays / likes | Link |
|---|---|---|---|---|---|
| 1 | Spektrem (Jesse Warren) - Miles Above You | Dance & EDM | 4:33 | 232k / 2.7k | soundcloud.com/argofox/jesse-warren-miles-above-you |
| 2 | AuX - Stardust (CC BY 3.0) | Progressive House | 4:51 | 21k / 221 | soundcloud.com/argofox/aux-stardust |
| 3 | DOCTOR VOX - Hero | Electro | 4:15 | 217k / 3.0k | soundcloud.com/argofox/doctor-vox-hero |
| 4 | Phlex - Light Me Up (feat. Caitlin Gare), vocal | Electronic | 4:49 | 781k / 8.9k | soundcloud.com/argofox/phlex-light-me-up |
| 5 | DOCTOR VOX - Frontier | Electronic | 5:23 | 658k / 8.9k | soundcloud.com/argofox/doctor-vox-frontier |
| 6 | Elexive - Tonic and Energy | House | 3:18 | 36k / 483 | soundcloud.com/argofox/elexive-tonic-and-energy |
| 7 | DOCTOR VOX - Neon Lights | Electro | 5:00 | 129k / 1.8k | soundcloud.com/argofox/doctor-vox-neon-lights |
| 8 | A Himitsu - Adventures (the one drum and bass pick) | Drum & Bass | 3:44 | 352k / 5.3k | soundcloud.com/argofox/a-himitsu-adventures |

Light Me Up and Frontier: the page's licence field says CC BY, but the description does not repeat the licence text. Save a copy of the page.

Downloaded and measured (itch.io guest download, no login):

| # | Track | Est. BPM | Length | Loudness | Largest jump | File |
|---|---|---|---|---|---|---|
| 9 | juanjo_sound - Festival Night | 130 | 75 s | -12.4 LUFS | +9.6 LU at 41 s | music-free/kart-racer/x/ (WAV 1411k) |
| 10 | Of Far Different Nature - Temples (ESCAPE) | 128 | 187 s | -7.8 LUFS | +6.8 LU at 31 s | music-free/escape/x/ (MP3 269k) |

Spares: juanjo_sound - Standings (130 BPM, 89 s, -12.2 LUFS, +8.2 LU at 45 s); ESCAPE - Evolution (128, 220 s, -9.2 LUFS, +8.5 LU at 127 s).
Pack evidence: ESCAPE is 5.0/5 from only 2 ratings, tagged "dark"; Kart Racer's page claims use in games with millions of players (author's claim).

Measured and dropped: Isla Adventure (115 BPM, flat, no drop); Street Beat (122-125 BPM mostly, mostly flat); Voltage (author calls it dark, 8 days old, no ratings; full level only at 61 s).

### Leads that need a person

- Pixabay, by hand (its terms ban automated downloading): Aurec "Progressive House" (3:08) and "Electro House" (2:33). Page counts of 9.7K are unlabelled. Check for the shield icon and AI label.
- frgun "Trance Music Free" (frgun.itch.io/trance-music-free): melodic trance; the author says he has released on Armada. No licence stated, so ask first.
- Avoid the brylox trance albums: made with Suno, and one is under Content ID.

### Limits

- I could not listen. Order rests on licence, genre tag and popularity; for 9-10 also on measurements.
- BPM is an autocorrelation estimate. The jump compares short-term loudness before and after a point, so it can mark a break ending rather than a drop.
- Content ID status of the Argofox tracks is unknown. CC BY does not stop a mistaken claim against a streamer.
- CC BY credit needs title, artist, source link, licence link, and a note if the file was edited.

---

## 4. The player

**How sure each claim is**
- [P] primary source read directly. [S] search extract only. [F] forum post by a player. [I] my inference.
- rocketleague.com and epicgames.com refused my fetches (403). The patch notes below are Psyonix's own copies on Steam, read in full from Steam's news feed. Epic's help pages are search extracts only.
- The project's soundtrack code was being written while I worked. Section 5 compares the advice with a read-only snapshot from the evening of 24 Dec; line-level details may have moved.

### 4.1 How Rocket League's player works

#### History
| Date | Change | Source |
|---|---|---|
| Jul 2015 | Songs cycle at random in the menus, with no control | [S] https://en.wikipedia.org/wiki/Music_of_Rocket_League |
| Sep 2015, v1.05 | A music player interface on every menu screen (Wikipedia adds: the skip button came with it) | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/405677533508877157 |
| Dec 2016, v1.25 | Master volume slider beside the per-category ones | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/91592690487962356 |
| Jul 2017, v1.35 | "Rocket League Radio": choose particular playlists or all. Four at launch: a label collaboration (the default), OST Vol. 1, OST Vol. 2, Unreleased Tracks | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2564086801884072211 and https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/1904307386973273978 |
| Jul 2017, v1.36 | Fix: typing in chat skipped songs | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2472890725397186091 |
| Sep 2017, v1.37 | Music dips by itself while previewing items that have sound | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2175660043465822843 |
| Apr 2018, v1.43 | Music during play: Always On, Matches Only, Training Only, Off. Playlists menu reachable in a match too; a song can be selected there (to open it on Spotify, Steam only) | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/2383968623915969054 |
| Dec 2020, Season 2 | Player Anthems: a chosen clip on a goal, epic save or MVP. Own setting (Always On, Matches Only, Off); volume under "Music - Gameplay" | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/3879252510628157540 |
| Feb 2021, v1.92 | Fixes: opening the playlists by keyboard skipped the song; tracks reset in playlists on Switch | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/4050393736354379820 |
| Aug 2021, v2.01 | Streamer Safe Music removes or replaces claimable tracks | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/4032396530960362986 |
| Mar 2022, v2.12 | OST Vol. 1 and Vol. 2 playlists removed | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/4247462367450312113 |
| Jun 2023, v2.28 | An Esports playlist added | [P] https://steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/5129083846333197329 |

#### Behaviour
- **Grouping and switching.** The switch is per playlist: hold the right stick (R3 on PlayStation, N on PC), then select a playlist to turn it on or off. In a match or training this is done from the pause menu. [S] https://www.epicgames.com/help/c-202300000001622/c-202300000001682/how-do-i-enable-or-disable-music-playlists-in-rocket-league-a202300000012398
- **Single songs on or off:** no official source says this exists; a player asked for it in 2018. [F] https://steamcommunity.com/app/252950/discussions/0/1733212454825570429/ One commercial blog claims a per-song switch; I would not rely on it. [S] https://www.exitlag.com/blog/rocket-league-tracks-soundtrack/
- **Skip.** Tap the right stick or N. In a match, pause first, then tap. [F] https://steamcommunity.com/app/252950/discussions/0/600768964570706869/ and https://steamcommunity.com/app/252950/discussions/0/2788173147739173204/
- **Previous and shuffle controls:** no evidence of either. Order is described as random. [F] https://steamcommunity.com/app/252950/discussions/0/312265327163388039/
- **Now playing.** The title shows when a song is skipped; to see the current one, hold the playlist button. [F, 2016 and 2019] https://steamcommunity.com/app/252950/discussions/0/312265327163388039/
- **Not found:** how long the title stays up, and the default for music during play. Do not quote a number for either.
- **Why matches were silent at first.** Player research on the previous game found music was often turned off or replaced with the player's own, and the studio wanted crowd and ambience to carry the excitement. It added match music later because players liked the soundtrack. [S] https://en.wikipedia.org/wiki/Music_of_Rocket_League

### 4.2 What players say (all [F]; a few threads, not a survey)
- **Praise:** love for the original songs, strong enough that removing the OST volumes upset people. https://steamcommunity.com/app/252950/discussions/0/3365901931436473362/
- **Can't see the current song.** Skipping only names the next one. https://steamcommunity.com/app/252950/discussions/0/312265327163388039/
- **Repetition.** Same thread: a small list that repeats at random.
- **The opening song ignores your choices.** It plays even from a disabled playlist, so people skip it every launch. https://steamcommunity.com/app/252950/discussions/0/1709564118758391252/
- **Off isn't off.** Music heard until skipped once, though turned off. https://steamcommunity.com/app/252950/discussions/0/3102389184720957874/
- **Skip got harder.** The 2017 redesign seemed to lose the one-press skip; one reply says the key had only come unbound. https://steamcommunity.com/app/252950/discussions/0/2592234299579592174/
- **Goal music interrupts the song.** Asked for a switch that leaves the rest of the music on. https://steamcommunity.com/app/252950/discussions/0/4658391921152313814/
- **Uneven loudness.** A post-training track far louder than the rest. https://steamcommunity.com/app/252950/discussions/0/487870763296586445/
- Settings resetting: Epic has a help page on settings that don't save, but I found nothing specific to music. [S] https://www.epicgames.com/help/rocket-league-c-202300000001622/technical-support-c-202300000001679/what-do-i-do-if-rocket-league-doesn-t-save-my-settings-a202300000082700

### 4.3 Good practice on the web

#### Media Session (lock screen, headset and keyboard media keys)
- Support: Chrome 73, Chrome Android 57, Firefox 82, Safari and iOS Safari 15. Firefox Android has the API but shows no controls. [P] https://github.com/mdn/browser-compat-data/blob/main/api/MediaSession.json
- A next or previous button appears only if its handler is set. Previous may mean restart the song or go back one. Play and pause work without handlers. Chrome shows a notification only for media of 5 s or more. [P] https://web.dev/articles/media-session
- Wrap setActionHandler in try/catch, as MDN's examples do; null removes a handler. [P] https://developer.mozilla.org/en-US/docs/Web/API/MediaSession/setActionHandler
- iOS: next/previous were wired wrongly until a fix in Aug 2021. [P] https://bugs.webkit.org/show_bug.cgi?id=229068
- iOS background: Web Audio has gone silent after returning to the page in several versions. One such bug is still open, with a report of it fixed in 26.2 beta. [P] https://bugs.webkit.org/show_bug.cgi?id=291892 and https://bugs.webkit.org/show_bug.cgi?id=276016
- Our game pauses when hidden, so lock-screen control is a small extra, not a feature to depend on. [I]

#### Autoplay
- Audible playback started by script is generally blocked until the player interacts. [P] https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay
- Chrome: an AudioContext made before a gesture starts suspended and needs resume(); a blocked play() rejects with NotAllowedError. [P] https://developer.chrome.com/blog/autoplay
- **iOS is stricter: the gesture rule is per media element**, and play() must come from touchend, click, doubleclick or keydown. [P] https://webkit.org/blog/6784/new-video-policies-for-ios/
- **The exception that matters here:** WebKit allows other media to start for **1 second after** a gesture-started element fires `ended`. [P, current source] https://github.com/WebKit/WebKit/blob/main/Source/WebCore/dom/Document.cpp (maxIntervalForUserGestureForwardingAfterMediaFinishesPlaying) and https://github.com/WebKit/WebKit/blob/main/Source/WebCore/html/HTMLMediaElement.cpp (dispatchEvent)
  - So the next song should start straight from the `ended` handler. An overlapping crossfade that starts before `ended` may be refused on iPhones unless the player has just touched the screen. [I: read from source, not tested on a phone]

#### Loading and memory
- `preload` is only a hint. [P] https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/audio
- Chrome cuts preload to metadata on cellular and to none with Data Saver. [P, older article] https://web.dev/articles/fast-playback-with-preload
- navigator.connection.saveData: Chromium only. [P] https://github.com/mdn/browser-compat-data/blob/main/api/NetworkInformation.json
- Use an audio element for songs; AudioBuffer is meant for clips under about 45 s. [P] https://developer.mozilla.org/en-US/docs/Web/API/AudioBuffer
  - Our longest song (234.5 s) would take about 90 MB decoded (seconds x 48,000 x 2 channels x 4 bytes) against a 4.7 MB file. [I: arithmetic]
- iOS ignores element.volume (it always reads 1), so fades must use a GainNode. [P] https://github.com/mdn/browser-compat-data/blob/main/api/HTMLMediaElement.json
- Loading a new src resets playbackRate to defaultPlaybackRate, so set the tempo again if an element is reused. [P] https://html.spec.whatwg.org/multipage/media.html
- Pitch is kept by default when the rate changes. [P] https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/playbackRate

#### Crossfade and shuffle
- Linear crossfades dip in the middle; equal-power curves don't. [P] https://web.dev/articles/webaudio-intro
- Shuffle a whole round, play each song once, and never open a round with the song just played. [I: standard practice]

#### Playing alongside the player's own music
- An audio session of type "playback" is exclusive and shouldn't mix with other playback; "ambient" mixes. [P] https://w3c.github.io/audio-session/
- Safari 16.4 and later only. [P] https://github.com/mdn/browser-compat-data/blob/main/api/AudioSession.json
- The cost of "ambient": the phone's silent switch mutes it. [P, comment in WebKit's tracker] https://bugs.webkit.org/show_bug.cgi?id=237322

#### Settings and accessibility
- localStorage persists, but can throw SecurityError and is cleared after private browsing. [P] https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage
- Sound that plays by itself for over 3 s needs a way to stop or turn it down (WCAG 1.4.2). [P] https://www.w3.org/TR/WCAG22/#audio-control
- Moving content over 5 s, shown beside other content, needs a way to pause, stop or hide it (2.2.2). [P] https://www.w3.org/TR/WCAG22/#pause-stop-hide
- Single-letter shortcuts need an off switch, a remap, or to work only on focus (2.1.4). [P] https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html
- role="status" announces politely without taking focus. [P] https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/status_role
- A switch keeps a fixed label; only aria-checked changes. [P] https://www.w3.org/WAI/ARIA/apg/patterns/switch/
- Swap slides and scaling for a plain fade under prefers-reduced-motion. [P] https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- Touch targets: 24 px minimum (AA), 44 px better (AAA). [P] https://www.w3.org/TR/WCAG22/#target-size-minimum

### 4.4 Recommendation ([I] throughout, resting on the sections above)

**Controls**
- One Soundtrack page, opened from Options and **straight from the pause menu** in kart soccer. Next, Shuffle, then each volume's songs with on/off.
- Show the current song on the pause menu's Soundtrack row. This answers the "what song is this?" complaint.
- Keys: N next, B back. Gamepad: right-stick click for next. Touch: the pause menu. Never put tap and hold on one key: that design produced Rocket League's skip bugs.
- Per-song switches go one better than what is documented for Rocket League. Keep them.

**Banner**
- Title, artist, volume name. About 4.5 s including the fades. On every song change; not again after a goal or a pause. Hidden and unannounced when music is off.

**Defaults**
- Music on, all songs on, shuffle on, a new song each match.
- Save which songs are *off*, so songs added later start on. Also save the last song, so the next visit doesn't open with it.
- No special opening song that ignores the switches.

**Song changes**
- Load only the next song, about 20 s before the current one ends (not under Data Saver).
- Start it from `ended`. Short fades for skips; no overlap at a natural ending.

**Goal music**
- Dip the song to silence, play the clip, bring the song back where it has got to. Muting is safer than pausing on iPhones, since a restart may need a touch.
- If the song ends under the clip, start the next one after the clip, not over it.

**Overtime:** speed up whatever is on by the same 12%, pitch kept, and carry it to the next song. The goal clip stays at normal speed. Back to normal at the next match.

**Pause:** duck to about a third. Full level on the Soundtrack page, so songs can be judged.

### 4.5 Against the current code
**Already right:** shuffled rounds without repeats, saved off list, silence when all are off, 4.5 s banner with a reduced-motion version, GainNode fades, audio elements for songs, next song from `ended`, tempo carried between songs, pause duck lifted on the Soundtrack page.

**Loudness needs no work:** the six songs measure -14.7 to -15.8 LUFS and the goal clip -15.4 (ffmpeg ebur128).

**Worth changing, most useful first** (read from code, not run)
1. A song ending during the goal clip cuts the clip off: `start()` calls `endBurst()`.
2. The next song isn't loaded early, so there will be a gap on slow phones. The jukebox needs a way to look at what's next without moving on.
3. Media Session keeps the last song's title, and its next/previous buttons, after leaving kart soccer. Clear both.
4. Switching a song on plays it at once, so turning several on jumps between them, and an "on" song can't be picked without turning it off first. Separate play from on/off.
5. The banner's text changes even when music is off, so screen readers still announce it.
6. On the pause menu the page is two levels down (Options, then Soundtrack).
7. The last song isn't remembered between visits.

**A choice for the owner:** the game uses the "playback" audio session, which should stop a player's own music on iPhones even with our music off. "Ambient" when Sound isn't "Music and effects" would let theirs play, but then the silent switch mutes our effects.

**Test on a real iPhone:** a song ending with nobody touching the screen; a goal clip; locking and returning.
