/**
 * @fileoverview The Mudd Ball soundtrack: volumes of songs, and a jukebox
 * that decides what plays next. It makes no sound itself; music.js does.
 */

import {mulberry32} from './rng.js';

const CC_BY = 'CC BY 4.0';
const FAR_DIFFERENT = 'Of Far Different Nature';

/**
 * A song: its file in src/music, without the extension, and its credit.
 * @typedef {{id: string, title: string, artist: string, license: string, url: string}}
 */
export let Song;

/** The volumes, in the order they came out. A new one is only a new entry here and its files. */
export const VOLUMES = [
  {name: 'Vol. 1', songs: [
    {id: 'electric-dream', title: 'Electric Dream', artist: FAR_DIFFERENT, license: CC_BY,
      url: 'https://opengameart.org/content/electric-dream'},
    {id: 'pure', title: 'Pure', artist: FAR_DIFFERENT, license: CC_BY, url: 'https://fardifferent.itch.io/escape'},
    ...[
      ['light-me-up', 'Light Me Up', 'Phlex feat. Caitlin Gare', 'phlex-light-me-up'],
      ['stardust', 'Stardust', 'AuX', 'aux-stardust'],
      ['hero', 'Hero', 'DOCTOR VOX', 'doctor-vox-hero'],
      ['frontier', 'Frontier', 'DOCTOR VOX', 'doctor-vox-frontier'],
      ['neon-lights', 'Neon Lights', 'DOCTOR VOX', 'doctor-vox-neon-lights'],
    ].map(([id, title, artist, page]) => ({id, title, artist, license: 'CC BY 3.0', url: `https://soundcloud.com/argofox/${page}`})),
  ]},
];

/** Plays through the songs that are switched on, shuffled or in order. */
export class Jukebox {
  /**
   * @param {!Array<!Song>} songs
   * @param {{off: (!Array<string>|undefined), shuffle: (boolean|undefined)}=} saved What was switched off, and whether to shuffle.
   * @param {number=} seed What shuffling is drawn from.
   */
  constructor(songs, {off = [], shuffle = true} = {}, seed = 1) {
    this.songs = songs;
    this.off = new Set(off.filter((id) => songs.some((s) => s.id === id)));
    this.shuffle = shuffle;
    this.chance = mulberry32(seed);
    /** @type {!Array<!Song>} What's been played, oldest first, up to the song at this.at. */
    this.played = [];
    this.at = -1;
    /** @type {!Array<!Song>} What's still to come this time round. */
    this.queue = [];
  }

  /** @return {?Song} The song that's on. */
  get now() {
    return this.played[this.at] || null;
  }

  /** @return {boolean} */
  isOn(id) {
    return !this.off.has(id);
  }

  /** @return {?Song} What next() would put on. */
  peek() {
    const ahead = this.played.find((s, i) => i > this.at && this.isOn(s.id));
    if (ahead) return ahead;
    this.queue = this.queue.filter((s) => this.isOn(s.id));
    if (!this.queue.length) this.queue = this.deal();
    return this.queue[0] || null;
  }

  /** @return {?Song} The next song, which is now on, or null if every one is switched off. */
  next() {
    const song = this.peek();
    if (!song) return null;
    const ahead = this.played.indexOf(song, this.at + 1);
    if (ahead >= 0) {
      this.at = ahead;
      return song;
    }
    this.queue.shift();
    this.played.push(song);
    if (this.played.length > 30) this.played.shift();
    this.at = this.played.length - 1;
    return song;
  }

  /** @return {?Song} The song before, or the same one from the top if there's none. */
  previous() {
    for (let i = this.at - 1; i >= 0; i--) {
      if (!this.isOn(this.played[i].id)) continue;
      this.at = i;
      break;
    }
    return this.now;
  }

  /** Switches a song on or off. */
  toggle(id) {
    if (!this.off.delete(id)) this.off.add(id);
  }

  /** Turns shuffling on or off, starting a fresh round. */
  setShuffle(on) {
    this.shuffle = on;
    this.queue = [];
  }

  /** @return {!Array<!Song>} Every song that's on, once each, never starting with the one just played. */
  deal() {
    const songs = this.songs.filter((s) => this.isOn(s.id));
    if (!this.shuffle) {
      const from = songs.indexOf(this.now) + 1;
      return [...songs.slice(from), ...songs.slice(0, from)];
    }
    for (let i = songs.length - 1; i > 0; i--) {
      const j = Math.floor(this.chance() * (i + 1));
      [songs[i], songs[j]] = [songs[j], songs[i]];
    }
    if (songs.length > 1 && songs[0] === this.now) songs.push(songs.shift());
    return songs;
  }
}
