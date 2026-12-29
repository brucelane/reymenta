import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type JamConfig, validateJam } from '../src/jam/config';
import { jamScaleFromLive, modeForIntervals, parseLiveSet } from '../src/server/liveSet';

const msg = (o: object) => JSON.stringify({ event: 'live', from: 'liveoscquery', connected: true, tempo: 96, playing: true, root: 6, scale: 'Minor', scaleIntervals: [0, 2, 3, 5, 7, 8, 10], tracks: ['Bass', 'Drums'], scenes: ['A', 'B', 'C'], ...o });

test('liveset: parse, validate, ignore others', () => {
  const s = parseLiveSet(msg({}))!;
  assert.equal(s.connected, true);
  assert.equal(s.tempo, 96);
  assert.equal(s.root, 6);
  assert.deepEqual(s.tracks, ['Bass', 'Drums']);
  assert.equal(s.scenes.length, 3);
  assert.equal(parseLiveSet(msg({ tempo: 5000, root: 14, scaleIntervals: [0, 99] }))!.tempo, null);
  assert.equal(parseLiveSet(msg({ root: 14 }))!.root, null);
  assert.equal(parseLiveSet(msg({ scaleIntervals: [0, 99] }))!.scaleIntervals, null);
  assert.equal(parseLiveSet(msg({ connected: false }))!.connected, false);
  assert.equal(parseLiveSet('{"event":"clock","from":"live"}'), undefined);
  assert.equal(parseLiveSet('{"event":"live","from":"liveoscquery"'), undefined);
});

test('liveset: Live scale -> Jam mode', () => {
  assert.equal(modeForIntervals([0, 2, 3, 5, 7, 8, 10]), 'minor');
  assert.equal(modeForIntervals([0, 2, 4, 5, 7, 9, 11]), 'major');
  assert.equal(modeForIntervals([0, 1, 2]), undefined);
  assert.equal(modeForIntervals(null), undefined);
  const s = parseLiveSet(msg({}))!;
  assert.deepEqual(jamScaleFromLive(s, { root: 0, mode: 'major' }), { root: 6, mode: 'minor' });
  assert.equal(jamScaleFromLive(s, { root: 6, mode: 'minor' }), undefined);
  assert.equal(jamScaleFromLive(parseLiveSet(msg({ scaleIntervals: [0, 1, 2] }))!, { root: 0, mode: 'major' }), undefined);
});

test('liveset: jam.json liveScale is opt-in', () => {
  const raw = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'assets', 'jam', 'jam.json'), 'utf8'));
  delete raw.liveScale;
  const a = validateJam(structuredClone(raw)) as JamConfig;
  const b = validateJam({ ...raw, liveScale: true }) as JamConfig;
  assert.equal(typeof a, 'object', String(a));
  assert.equal(a.liveScale, false);
  assert.equal(b.liveScale, true);
});
