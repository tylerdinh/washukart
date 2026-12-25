import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {test} from 'node:test';
import {Jukebox, VOLUMES} from '../src/soundtrack.js';

const SONGS = ['a', 'b', 'c', 'd'].map((id) => ({id}));
const take = (box, n) => Array.from({length: n}, () => box.next().id);

test('shuffled, every song plays once a round and none twice running, for many rounds', () => {
  for (let seed = 1; seed < 40; seed++) {
    const ids = take(new Jukebox(SONGS, {}, seed), 40);
    for (let i = 0; i < 40; i += 4) assert.equal(new Set(ids.slice(i, i + 4)).size, 4);
    assert.ok(ids.every((id, i) => id !== ids[i + 1]), ids.join(''));
  }
});

test('a song switched off is skipped both ways, and with all of them off there is silence', () => {
  const box = new Jukebox(SONGS, {shuffle: false, off: ['b', 'gone']});
  assert.deepEqual(take(box, 5), ['a', 'c', 'd', 'a', 'c']);
  box.toggle('a');
  assert.equal(box.previous().id, 'd');
  assert.equal(box.next().id, 'c');
  for (const id of ['c', 'd']) box.toggle(id);
  assert.equal(box.next(), null);
  box.toggle('b');
  assert.equal(box.next().id, 'b');
});

test('every song on a volume is there to play, with its credit', () => {
  for (const {songs} of VOLUMES) {
    for (const s of songs) {
      assert.ok(existsSync(new URL(`../src/music/${s.id}.mp3`, import.meta.url)), s.id);
      assert.ok(s.title && s.artist && s.license && s.url);
    }
  }
});
