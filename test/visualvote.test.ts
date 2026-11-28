// The Jam's visual vote (src/jam/visualVote.ts, 2026-11-28).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IWEIGHT0, VisualVote, parseVisuals } from '../src/jam/visualVote';

const cfg = parseVisuals({
  folder: 'ableton', sceneUniform: 59,
  scenes: [{ name: 'Yeux', weight: 5 }, { name: 'Cercles', weight: 6 }, { name: 'Constellation', weight: 7, scene: 0 }, { name: 'Vagues', weight: 7, scene: 1 }],
})!;
const W = (w: number) => IWEIGHT0 + w;

test('parseVisuals refuses bad input', () => {
  assert.equal(parseVisuals(undefined), undefined);
  assert.equal(parseVisuals({ folder: '../x', scenes: [{ name: 'a', weight: 1 }] }), undefined);
  assert.equal(parseVisuals({ folder: 'ableton', scenes: [{ name: 'a', weight: 9 }] }), undefined);
  assert.equal(parseVisuals({ folder: 'ableton', scenes: [{ name: 'a', weight: 7, scene: 1 }] }), undefined, 'a scene number needs sceneUniform');
  assert.equal(cfg.scenes.length, 4);
});

test('the most chosen scene wins, a tie keeps the one on screen', () => {
  const v = new VisualVote(cfg);
  assert.equal(v.vote('a', 2), true);
  assert.equal(v.current, 2);
  assert.equal(v.vote('b', 0), false); // 1-1: Constellation stays
  assert.equal(v.vote('c', 0), true); // 2-1: Yeux
  assert.equal(v.current, 0);
  assert.deepEqual(v.counts(), [2, 0, 1, 0]);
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
  assert.deepEqual(first.filter((m) => m.index !== W(6)), [{ index: W(5), value: 0 }, { index: W(7), value: 0 }]);
  assert.deepEqual(first.find((m) => m.index === W(6)), { index: W(6), value: 0.1 });
  for (let i = 0; i < 12; i++) v.step(true);
  assert.deepEqual(v.step(true), []); // faded in: nothing more to send
  v.vote('a', 0);
  assert.deepEqual(v.step(true), [{ index: W(5), value: 0.1 }, { index: W(6), value: 0.9 }]);
  v.leave('a');
  assert.deepEqual(v.step(true), []); // nobody votes: the weights are left alone
});

test('two scenes of the ubershader: the scene uniform is set while its fbo is dark, then it fades in', () => {
  const v = new VisualVote(cfg);
  v.vote('a', 2); // Constellation (fbo 7, scene 0)
  const first = v.step(true);
  assert.ok(first.some((m) => m.index === 59 && m.value === 0), 'scene 0 set before the fade-in');
  for (let i = 0; i < 12; i++) v.step(true);
  v.vote('a', 3); // Vagues: same fbo, scene 1
  // fades out first, without touching the scene
  let sent: Array<{ index: number; value: number }> = [];
  for (let i = 0; i < 10; i++) sent = sent.concat(v.step(true));
  assert.ok(!sent.some((m) => m.index === 59), 'no scene change while it shows');
  assert.deepEqual(sent.at(-1), { index: W(7), value: 0 });
  // dark: the scene changes, then it comes back
  const next = v.step(true);
  assert.deepEqual(next[0], { index: 59, value: 0.1 });
  assert.deepEqual(next[1], { index: W(7), value: 0.1 });
});
