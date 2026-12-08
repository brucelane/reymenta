// The nanoPAD (2026-12-08): its MIDI read (scene 1 as captured on the Acer), a hit's pad on a drum track, the X-Y pad
// on the jam's "xy" track (low cut, high cut), the jx message, the Workshop's kit and drum voices.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { validateJam, type JamConfig } from '../src/jam/config';
import { Jam, type MidiMsg } from '../src/jam/jam';
import { parsePhoneMessage } from '../src/room/protocol';
import { NANO_NOTES, XY_NEUTRAL, drumPadFor, parseNano, ghostFilter } from '../web/src/nanopad';
import { onlineConfig } from '../web/src/jam/online/onlineRoom';
import { kitOfCode, voiceForNote } from '../web/src/workshop/NanoDrums';

test('nanoPAD MIDI: pads with velocity, note offs, the X-Y pad and its release', () => {
  assert.deepEqual(parseNano([0x90, 39, 127]), { k: 'pad', note: 39, index: 6, vel: 1, on: true });
  assert.deepEqual(parseNano([0x80, 39, 64]), { k: 'pad', note: 39, index: 6, vel: 0, on: false });
  assert.deepEqual(parseNano([0x90, 36, 0]), { k: 'pad', note: 36, index: 0, vel: 0, on: false }); // note on, velocity 0
  assert.equal(parseNano([0x90, 70, 100])?.k, 'pad'); // another scene's note: still a pad, index -1
  assert.equal((parseNano([0x90, 70, 100]) as { index: number }).index, -1);
  assert.equal(parseNano([0xb0, 44, 127]), undefined); // a touch alone: no position yet
  const x = parseNano([0xb0, 42, 127]);
  assert.deepEqual(x, { k: 'xy', x: 1, y: XY_NEUTRAL.y, touch: true });
  const y = parseNano([0xb0, 43, 0]);
  assert.deepEqual(y, { k: 'xy', x: 1, y: 0, touch: true });
  assert.deepEqual(parseNano([0xb0, 44, 0]), { k: 'xy', ...XY_NEUTRAL, touch: false }); // lifted: neutral
  assert.equal(parseNano([0xb0, 7, 100]), undefined); // other CCs ignored
  assert.equal(NANO_NOTES.length, 12);
});

test('a nanoPAD hit finds the drum pad with its GM note, else by position', () => {
  const pads = [36, 38, 39, 42, 51, 47]; // jam.json's Batterie
  assert.equal(drumPadFor(36, 0, pads), 0);
  assert.equal(drumPadFor(42, 3, pads), 3);
  assert.equal(drumPadFor(51, 10, pads), 4);
  assert.equal(drumPadFor(40, 2, pads), 2); // no 40: the nanoPAD's pad 2
  assert.equal(drumPadFor(49, 11, pads), 5); // pad 11 wraps to 5
  assert.equal(drumPadFor(36, 0, []), -1);
});

const RAW = {
  port: 'loopMIDI Jam', root: 'A', mode: 'minorPenta',
  tracks: [
    { name: 'Drums', kind: 'drums', channel: 10, pads: [{ name: 'Kick', note: 36 }, { name: 'Snare', note: 38 }] },
    { name: 'Bass', kind: 'notes', channel: 1, octave: 1 },
    { name: 'Filter', kind: 'fx', xy: true, knobs: [{ name: 'Low cut', cc: 26, channel: 15, value: 0 }, { name: 'High cut', cc: 27, channel: 15, value: 1 }] },
  ],
};

test('the jam: "xy" on one fx track with 2 knobs; state carries it and the drum pad notes', () => {
  const c = validateJam(structuredClone(RAW)) as JamConfig;
  assert.equal(c.tracks[2].xy, true);
  assert.equal(c.tracks[0].xy, false);
  // a second "xy" track, or one with a single knob, isn't one
  const two = validateJam({ ...structuredClone(RAW), tracks: [...structuredClone(RAW).tracks, { ...structuredClone(RAW).tracks[2], name: 'F2' }] }) as JamConfig;
  assert.deepEqual(two.tracks.map((t) => t.xy), [false, false, true, false]);
  const jam = new Jam(c, () => undefined, () => undefined, () => 1000, true);
  const s = jam.state();
  assert.equal(s.xy, 2);
  assert.deepEqual(s.tracks[0].pn, [36, 38]);
  assert.equal(s.tracks[1].pn, undefined);
  // the shipped configs: jam.json's "Filtre général" and the online jam's "Filter"
  const show = validateJam(JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', 'assets', 'jam', 'jam.json'), 'utf8'))) as JamConfig;
  assert.equal(show.tracks.find((t) => t.xy)?.name, 'Filtre général');
  assert.equal(onlineConfig().tracks.find((t) => t.xy)?.name, 'Filter');
});

test('the X-Y pad moves the xy track\'s two knobs, whatever the player\'s own track', () => {
  let now = 1000;
  const sent: MidiMsg[][] = [];
  const jam = new Jam(validateJam(structuredClone(RAW)) as JamConfig, (m) => sent.push(m), () => undefined, () => now, true);
  jam.join('a');
  jam.pick('a', 0); // on the drums
  jam.xy('a', 0.5, 0.25);
  jam.tick();
  const ccs = sent.flat().filter((m) => m.type === 'cc');
  assert.deepEqual(ccs.map((m) => [m.channel, m.controller, m.value]), [[15, 26, 64], [15, 27, 32]]);
  jam.xy('a', 2, 0); // out of range: ignored
  jam.setOpen(false);
  jam.xy('a', 1, 1); // closed: ignored
  now += 100;
  jam.tick();
  assert.equal(sent.flat().filter((m) => m.type === 'cc').length, 2);
});

test('jx from a phone is validated', () => {
  assert.deepEqual(parsePhoneMessage(JSON.stringify({ t: 'jx', x: 0.2, y: 1 })), { t: 'jx', x: 0.2, y: 1 });
  assert.deepEqual(parsePhoneMessage(JSON.stringify({ t: 'jx', x: 2, y: 1 })), { t: 'jx', x: 1, y: 1 }); // clamped, like the other jam values
  assert.equal(parsePhoneMessage(JSON.stringify({ t: 'jx', x: 0.2 })), undefined);
});

test('the Workshop: the patch\'s kit, GM notes to drum voices', () => {
  assert.equal(kitOfCode('s("bd*4").bank("RolandTR808")\n$: s("hh*8").bank("RolandTR808")\ns("cp").bank(\'LinnDrum\')'), 'RolandTR808');
  assert.equal(kitOfCode('note("c2")'), undefined);
  assert.deepEqual(NANO_NOTES.map((n, i) => voiceForNote(n, i)), ['bd', 'sd', 'rim', 'hh', 'hh', 'oh', 'cp', 'ht', 'mt', 'lt', 'rd', 'cr']);
  assert.equal(voiceForNote(70, 0), 'bd'); // unknown note: by the pad's position
});

test('the Workshop: the X-Y filter on a patch through Strudel (drums untouched, the patch\'s own cutoff kept when lower)', async () => {
  const { register } = await import('node:module');
  register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === "@kabelsalat/web") return { url: "data:text/javascript,export class SalatRepl {}", shortCircuit: true };
  return next(s, c);
}`));
  const core = await import('@strudel/core');
  const mini = await import('@strudel/mini');
  const { transpiler } = await import('@strudel/transpiler');
  const { xyValue, lowCutHz, highCutHz } = await import('../web/src/workshop/xyFilter');
  let xy = { x: 0, y: 1 };
  (globalThis as Record<string, unknown>).__wsXY = (v: unknown) => xyValue(v, xy.x, xy.y);
  await core.evalScope(core, mini, { setcpm: () => {} });
  const patch = `setcpm(30)
stack(s("bd*2").bank("RolandTR909"), note("e2").s("sawtooth").color("bass"), note("e4").s("square").cutoff(300))`;
  const { output } = transpiler(`${patch}\n.withValue(globalThis.__wsXY)`, { wrapAsync: true, addReturn: true, emitMiniLocations: false });
  const pat = await (0, eval)(output);
  const values = () => (pat.queryArc(0, 1) as { value: Record<string, unknown>; hasOnset(): boolean }[]).filter((h) => h.hasOnset()).map((h) => h.value);
  // neutral: untouched
  assert.ok(values().every((v) => v.cutoff === undefined || v.cutoff === 300));
  assert.ok(values().every((v) => v.hcutoff === undefined));
  // moved: read at query time, no new evaluation
  xy = { x: 0.5, y: 0.5 };
  const vs = values();
  const bd = vs.filter((v) => v.s === 'bd'), bass = vs.find((v) => v.color === 'bass')!, lead = vs.find((v) => v.s === 'square')!;
  assert.ok(bd.length === 2 && bd.every((v) => v.hcutoff === undefined && v.cutoff === undefined));
  assert.equal(bass.hcutoff, lowCutHz(0.5));
  assert.equal(bass.cutoff, highCutHz(0.5));
  assert.equal(lead.cutoff, 300); // its own 300 Hz cuts more than ~1.7 kHz
});

test('ghost hits: the soft 46s after a hit on another pad are dropped, with their note offs (logssync capture)', () => {
  const keep = ghostFilter();
  // [ms, on?, note, velocity] from logssync/nanopad-acer.txt (2026-12-08, 10:50:46.664 on)
  const seq: Array<[number, boolean, number, number]> = [
    [0, true, 49, 127], [257, false, 49, 64], [280, true, 46, 24], [629, true, 36, 127], [655, false, 46, 64],
    [886, true, 46, 27], [1096, true, 38, 89], [1103, false, 36, 64], [1135, false, 46, 64], [1352, true, 46, 36],
    [1359, false, 38, 64], [3000, true, 46, 30], [3200, false, 46, 64],
  ];
  const passed = seq.filter(([t, on, note, vel]) => keep(parseNano([on ? 0x90 : 0x80, note, vel])!, t)).map(([, on, note]) => `${on ? '+' : '-'}${note}`);
  // a soft 46 on its own (3000 ms) is a real hit
  assert.deepEqual(passed, ['+49', '-49', '+36', '+38', '-36', '-38', '+46', '-46']);
});
