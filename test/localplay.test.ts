// The room's instruments on the phone when Live isn't there (2026-12-13): pads to notes, knobs to the synth's controllers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localKnob, localNote, synthChannel } from '../web/src/jam/localPlay';
import type { JamStateMsg } from '../src/room/protocol';

const track = (o: Partial<JamStateMsg['tracks'][number]>): JamStateMsg['tracks'][number] =>
  ({ n: 'x', k: 'notes', c: '#fff', pads: [], base: 30, knobs: [], kv: [], clips: [], p: 0, ...o });
const state = (tracks: JamStateMsg['tracks']): JamStateMsg =>
  ({ t: 'jam', on: false, title: '', root: 6, mode: 'hijaz', steps: [0, 1, 4, 5, 7, 8, 10], bpm: 96, link: false, tracks, mine: 0 });

test('local play: pads give the scale notes, drums their GM notes on the synth\'s drums', () => {
  const bass = track({ base: 30 });
  const s = state([bass]);
  assert.equal(synthChannel(bass), 1);
  assert.deepEqual([0, 1, 2, 7, 8].map((p) => localNote(s, bass, p)), [30, 31, 34, 42, 43]);
  assert.equal(synthChannel(track({ base: 54 })), 2);
  assert.equal(synthChannel(track({ base: 66 })), 3);
  const drums = track({ k: 'drums', pn: [36, 38, 44, 75] });
  assert.equal(synthChannel(drums), 10);
  assert.deepEqual([0, 1, 2, 3, 4].map((p) => localNote(s, drums, p)), [36, 38, 42, 37, undefined]);
});

test('local play: knobs by name, the X-Y track to the low and high cuts', () => {
  const bass = track({ knobs: ['Filtre', 'Drive', 'Echo'] });
  assert.deepEqual(localKnob(bass, 0, false), { ch: 1, cc: 74 });
  assert.deepEqual(localKnob(bass, 1, false), { ch: 1, cc: 21 });
  assert.deepEqual(localKnob(bass, 2, false), { ch: 16, cc: 91 });
  assert.deepEqual(localKnob(track({ k: 'drums', knobs: ['Filtre'] }), 0, false), { ch: 10, cc: 20 });
  assert.deepEqual(localKnob(track({ k: 'fx', knobs: ['Bas', 'Haut'] }), 1, true), { ch: 16, cc: 27 });
  assert.equal(localKnob(track({ knobs: ['Mystère'] }), 0, false), undefined);
});
