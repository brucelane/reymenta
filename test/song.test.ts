// The Song tab's model (2026-12-13): sections of riffs ×N, flattened into one patch (checked through Strudel's
// transpiler and queried: each section's notes at its bars), saved as a track of mine with its sections as locators.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { toggleStep } from '../web/src/workshop/drums';
import { addSetlist, emptyLibrary, saveSong, validateLibrary } from '../web/src/workshop/library';
import { setBass } from '../web/src/workshop/riff';
import {
  addSection, duplicateSection, flattenSong, moveSection, newSong, removeSection, sectionAt, sectionView, setSection, setSectionRiff,
  songBars, songCode, validateSong, type Song,
} from '../web/src/workshop/song';

register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === "@kabelsalat/web") return { url: "data:text/javascript,export class SalatRepl {}", shortCircuit: true };
  return next(s, c);
}`));

/** Intro ×2: an open E on 1 + a kick; Verse ×3: a G (3rd fret) on 1 */
function demo(): Song {
  let s = newSong({ title: 'Mon groove', bpm: 96, lang: 'fr' });
  let r = sectionView(s, 0);
  r = setBass(r, { step: 0, string: 0, fret: 0, len: 4 });
  r = { ...r, drums: toggleStep(r.drums, 0, 'bd', 0) };
  s = setSectionRiff(s, 0, r);
  s = addSection(s, 'fr');
  s = setSection(s, 1, { times: 3 });
  s = setSectionRiff(s, 1, setBass(sectionView(s, 1), { step: 0, string: 0, fret: 3, len: 4 }));
  return s;
}

test('song: sections, times, order, where a bar falls', () => {
  let s = demo();
  assert.deepEqual(s.sections.map((x) => [x.name, x.times]), [['Intro', 2], ['Couplet', 3]]);
  assert.equal(songBars(s), 5);
  assert.deepEqual(sectionAt(s, 1), { index: 0, bar: 0 });
  assert.deepEqual(sectionAt(s, 2), { index: 1, bar: 0 });
  assert.deepEqual(sectionAt(s, 6), { index: 0, bar: 0 }); // it loops
  s = duplicateSection(s, 0);
  assert.equal(s.sections[1].name, 'Intro ²');
  s = moveSection(s, 2, -1);
  assert.deepEqual(s.sections.map((x) => x.name), ['Intro', 'Couplet', 'Intro ²']);
  s = removeSection(removeSection(removeSection(s, 2), 1), 0);
  assert.equal(s.sections.length, 1); // never the last one
  assert.equal(setSection(s, 0, { times: 99 }).sections[0].times, 16);
});

test('song: flattened in order, and the patch plays each section at its bars', async () => {
  const s = demo();
  const flat = flattenSong(s);
  assert.equal(flat.bars, 5);
  assert.deepEqual(flat.bass.map((n) => [n.step / 16, n.key]), [[0, 28], [1, 28], [2, 31], [3, 31], [4, 31]]);
  assert.equal(flat.drums.bars.length, 5);
  const code = songCode(s);
  assert.match(code, /Intro ×2: bars 1-2/);
  assert.match(code, /!2/); // repeated bars written once
  const core = await import('@strudel/core');
  const mini = await import('@strudel/mini');
  const { transpiler } = await import('@strudel/transpiler');
  await core.evalScope(core, mini, { setcpm: () => undefined });
  const { output } = transpiler(code, { wrapAsync: false, addReturn: true, emitMiniLocations: false, emitWidgets: false });
  const pat = await (new Function('return (async () => {' + output + '})()'))();
  const haps = pat.queryArc(0, 5).filter((h: { hasOnset: () => boolean }) => h.hasOnset());
  const bass = haps.filter((h: { value: Record<string, unknown> }) => h.value.color === 'bass')
    .map((h: { whole: { begin: { valueOf(): number } }; value: { note: string } }) => [Number(h.whole.begin.valueOf()), h.value.note]);
  assert.deepEqual(bass, [[0, 'e1'], [1, 'e1'], [2, 'g1'], [3, 'g1'], [4, 'g1']]);
  assert.equal(haps.filter((h: { value: Record<string, unknown> }) => h.value.s === 'bd').length, 2);
});

test('song: saved as my track (tab with the sections, drums, patch), read back from the library file', () => {
  let lib = addSetlist(emptyLibrary(), 'Mes morceaux', 'JAM').library;
  const br = addSetlist(lib, 'BR copy', 'BR').library;
  assert.equal(saveSong(br, demo(), { setlist: br.setlists[1].name }), 'reserved');
  const r = saveSong(lib, demo(), { setlist: lib.setlists[0].name });
  assert.ok(typeof r !== 'string');
  lib = r.library;
  assert.equal(lib.setlists[0].tracks[0].title, 'Mon groove');
  assert.deepEqual(lib.tabs[r.folder].song.locators.map((l) => [l.name, l.beat]), [['Intro', 0], ['Couplet', 8]]);
  assert.match(lib.patches[r.folder], /setcpm\(96\/4\)/);
  assert.equal(lib.riffs[r.folder], undefined);
  const back = validateLibrary(JSON.parse(JSON.stringify(lib)));
  assert.ok(typeof back !== 'string' && 'library' in back);
  const again = (back as { library: typeof lib }).library;
  assert.deepEqual(validateSong(again.songs[r.folder]), demo());
  // saved again: the same track
  const r2 = saveSong(lib, { ...demo(), bpm: 100 }, { folder: r.folder, setlist: lib.setlists[0].name });
  assert.ok(typeof r2 !== 'string' && r2.folder === r.folder && r2.library.setlists[0].tracks.length === 1);
});
