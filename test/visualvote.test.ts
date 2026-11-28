// The Jam's visual vote (src/jam/visualVote.ts, 2026-11-28).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VisualVote, parseVisuals } from '../src/jam/visualVote';

const cfg = parseVisuals({ folder: 'ableton', scenes: [{ name: 'Yeux', weight: 5 }, { name: 'Cercles', weight: 6 }, { name: 'Constellation', weight: 7 }] })!;

test('parseVisuals refuses bad input', () => {
  assert.equal(parseVisuals(undefined), undefined);
  assert.equal(parseVisuals({ folder: '../x', scenes: [{ name: 'a', weight: 1 }] }), undefined);
  assert.equal(parseVisuals({ folder: 'ableton', scenes: [{ name: 'a', weight: 9 }] }), undefined);
  assert.equal(cfg.scenes.length, 3);
});

test('the most chosen scene wins, a tie keeps the one on screen', () => {
  const v = new VisualVote(cfg);
  assert.equal(v.vote('a', 2), true);
  assert.equal(v.current, 2);
  assert.equal(v.vote('b', 0), false); // 1-1: Constellation stays
  assert.equal(v.vote('c', 0), true); // 2-1: Yeux
  assert.equal(v.current, 0);
  assert.deepEqual(v.counts(), [2, 0, 1]);
  assert.equal(v.leave('b'), false); // 1-1 again: Yeux stays
  assert.equal(v.vote('c', -1), true); // 0-1: Constellation
  assert.equal(v.current, 2);
});

test('weights: the others off at once, the winner fades in; nothing on another folder or with no voter', () => {
  const v = new VisualVote(cfg);
  assert.deepEqual(v.step(true), []); // no vote yet
  v.vote('a', 1);
  assert.deepEqual(v.step(false), []); // Cinder on another folder
  const first = v.step(true);
  assert.deepEqual(first.filter((m) => m.weight !== 6), [{ weight: 5, value: 0 }, { weight: 7, value: 0 }]);
  assert.deepEqual(first.find((m) => m.weight === 6), { weight: 6, value: 0.1 });
  for (let i = 0; i < 12; i++) v.step(true);
  assert.deepEqual(v.step(true), []); // faded in: nothing more to send
  v.vote('a', 2);
  const cross = v.step(true);
  assert.deepEqual(cross, [{ weight: 6, value: 0.9 }, { weight: 7, value: 0.1 }]);
  v.leave('a');
  assert.deepEqual(v.step(true), []); // nobody votes: the weights are left alone
});
