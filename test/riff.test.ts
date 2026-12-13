// The Riff screen's model (2026-12-06): a one-bar bass line / keys / drums, "+" copying the first bar, the Strudel
// patch it writes (checked through Strudel's transpiler and queried), and saving into my own setlists only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { toggleStep } from '../web/src/workshop/drums';
import { addSetlist, emptyLibrary, ownSetlists, saveRiff, validateLibrary } from '../web/src/workshop/library';
import { addRiffBar, fretOf, isReservedProject, keyCell, newRiff, removeRiffBar, riffCode, riffMidi, riffPart, setBass, toggleKey, validateRiff } from '../web/src/workshop/riff';

register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === "@kabelsalat/web") return { url: "data:text/javascript,export class SalatRepl {}", shortCircuit: true };
  return next(s, c);
}`));

function lick() {
  let r = newRiff({ bpm: 110, tuning: 'DADG' });
  r = setBass(r, { step: 0, string: 0, fret: 0, len: 2 }); // open low D
  r = setBass(r, { step: 4, string: 1, fret: 3, len: 1 }); // C on the A string
  r = setBass(r, { step: 6, string: 0, fret: 5, len: 4 }); // G on the low D
  r = toggleKey(r, 0, 62, 4);
  r = toggleKey(r, 0, 65, 4); // a chord: two lanes
  r = { ...r, drums: toggleStep(toggleStep(r.drums, 0, 'bd', 0), 0, 'sd', 4) };
  return r;
}

test('riff: bass one note at a time, keys chords, frets back', () => {
  let r = lick();
  assert.deepEqual(r.bass.map((n) => [n.step, n.key, n.string]), [[0, 26, 0], [4, 36, 1], [6, 31, 0]]);
  assert.equal(fretOf(r, r.bass[1]), 3);
  // a note on top of a ringing one cuts it; the same note again removes it
  r = setBass(r, { step: 1, string: 2, fret: 2, len: 1 });
  assert.equal(r.bass[0].len, 1);
  r = setBass(r, { step: 1, string: 2, fret: 2, len: 1 });
  assert.equal(r.bass.length, 3);
  assert.equal(keyCell(r, 0, 62), 'start');
  assert.equal(keyCell(r, 3, 62), 'hold');
  assert.equal(keyCell(r, 4, 62), '');
});

test('riff: + copies the first bar, - drops the last', () => {
  let r = addRiffBar(lick());
  assert.equal(r.bars, 2);
  assert.deepEqual(r.bass.filter((n) => n.step >= 16).map((n) => n.step), [16, 20, 22]);
  assert.equal(r.keys.length, 4);
  assert.equal(r.drums.bars.length, 2);
  assert.equal(r.drums.bars[1].hits.bd, r.drums.bars[0].hits.bd);
  // a third bar copies bar 1 (not bar 2's edits)
  r = setBass(r, { step: 16, string: 0, fret: 2, len: 1 });
  r = addRiffBar(r);
  assert.equal(r.bass.find((n) => n.step === 32)?.key, 26);
  r = removeRiffBar(removeRiffBar(removeRiffBar(r)));
  assert.equal(r.bars, 1);
  assert.ok(r.bass.every((n) => n.step < 16));
});

test('riff: the patch goes through Strudel and plays the notes where they were put', async () => {
  const core = await import('@strudel/core');
  const mini = await import('@strudel/mini');
  const { transpiler } = await import('@strudel/transpiler');
  let cpm = 0;
  await core.evalScope(core, mini, { setcpm: (v: number) => { cpm = v; } });
  const r = addRiffBar(lick());
  const code = riffCode(r, 'My lick');
  assert.match(code, /setcpm\(110\/4\)/);
  const { output } = transpiler(code, { wrapAsync: false, addReturn: true, emitMiniLocations: false, emitWidgets: false });
  const pat = await (new Function('return (async () => {' + output + '})()'))();
  assert.equal(cpm, 27.5);
  const haps = pat.queryArc(0, 2).filter((h: { hasOnset: () => boolean }) => h.hasOnset());
  const bass = haps.filter((h: { value: Record<string, unknown> }) => h.value.color === 'bass')
    .map((h: { whole: { begin: { valueOf(): number } }; value: { note: string } }) => [Number(h.whole.begin.valueOf()) * 16, h.value.note]);
  assert.deepEqual(bass, [[0, 'd1'], [4, 'c2'], [6, 'g1'], [16, 'd1'], [20, 'c2'], [22, 'g1']]);
  assert.equal(haps.filter((h: { value: Record<string, unknown> }) => h.value.s === 'triangle').length, 4);
  assert.equal(haps.filter((h: { value: Record<string, unknown> }) => h.value.s === 'bd').length, 2);
});

test('riff: saved into my own setlist only, never the artists\' projects', () => {
  assert.ok(isReservedProject('br') && isReservedProject('ZE') && !isReservedProject('') && !isReservedProject('JAM'));
  let lib = addSetlist(emptyLibrary(), 'My jams', 'JAM').library;
  lib = addSetlist(lib, 'Copy of BRVME', 'BR').library;
  assert.deepEqual(ownSetlists(lib).map((s) => s.title), ['My jams']);
  assert.equal(saveRiff(lib, lick(), { title: 'x', setlist: 'copyofbrvme' }), 'reserved');
  const r = saveRiff(lib, lick(), { title: 'My lick', setlist: 'myjams' });
  assert.ok(typeof r !== 'string');
  const out = r.library;
  assert.equal(r.folder, 'mylick');
  assert.deepEqual(out.setlists[0].tracks, [{ title: 'My lick', folder: 'mylick' }]);
  assert.equal(out.tracks[0].bpm, 110);
  // the bass tab frets the notes where the riff put them
  assert.deepEqual(out.tabs.mylick.tab.map((n) => [n.string, n.fret]), [[0, 0], [1, 3], [0, 5]]);
  assert.ok(out.drums.mylick && out.patches.mylick.includes('stack('));
  // saved again: the same track, no duplicate in the setlist
  const again = saveRiff(out, addRiffBar(lick()), { title: 'My lick', setlist: 'myjams', folder: 'mylick' });
  assert.ok(typeof again !== 'string');
  assert.equal(again.library.tracks.length, 1);
  assert.equal(again.library.setlists[0].tracks.length, 1);
  assert.equal(again.library.riffs.mylick.bars, 2);
  // a library round trip keeps the riff
  const back = validateLibrary(JSON.parse(JSON.stringify(again.library)));
  assert.ok(typeof back !== 'string');
  assert.equal(back.library.riffs.mylick.bass.length, 6);
  assert.equal(typeof validateRiff({ version: 1, bars: 99 }), 'string');
});

test('riff for the jams (2026-12-13): MIDI notes (drums as GM keys) and the online room\'s part', () => {
  const r = lick();
  const midi = riffMidi(r);
  assert.ok(midi.length > 0);
  assert.ok(midi.every(([s, l, k, v]) => s >= 0 && s < r.bars * 16 && l >= 1 && k >= 0 && k < 128 && v > 0));
  assert.deepEqual(midi.filter(([, , k]) => k < 36).map(([s, , k]) => [s, k]).slice(0, 1), [[r.bass[0].step, r.bass[0].key]]);
  const part = riffPart(r);
  assert.match(part, /^\/\/ riff\n\$: stack\(/);
  assert.doesNotMatch(part, /setcpm/);
  assert.equal(riffPart(newRiff()), '');
});
