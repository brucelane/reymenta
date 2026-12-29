// Shared with Reymenta (2026-12-16): this file is the source, Reymenta's src/core/riff.ts a copy (its `pnpm sync-core`).
// A riff (2026-12-06, the user: "a piano roll / tablature / drums so people can write a one measure lick, riff or
// drum part, with a + button adding a measure with the first measure's notes copied; saved in a setlist/track of
// their own, not BR, RM, BA, ZE"). One short loop with three parts: a bass line (tab: string + fret), keys (piano
// roll) and drums (drums.ts DrumTab). 16 steps (16ths) a bar, 4/4. Kept in the library as `riffs: {<folder>: Riff}`
// next to the track's bass tab, drum tab and Strudel patch it writes (toLibrary). Pure functions, no DOM:
// test/riff.test.ts.
import { noteName, TUNINGS, type TuningName } from './songGrid';
import { copyDrumBar, drumExpression, newDrumTab, removeDrumBar, validateDrumTab, type DrumTab } from './drumGrid';

export const STEPS = 16;
export const MAX_RIFF_BARS = 16;
/** Note lengths offered, in steps (1/16, 1/8, 1/4, 1/2, a bar). */
export const RIFF_LENGTHS = [1, 2, 4, 8, 16];
/** Keys sounds offered (Strudel's synths and GM soundfonts the engine loads). */
export const KEYS_SOUNDS = ['triangle', 'square', 'sawtooth', 'gm_epiano1', 'gm_drawbar_organ', 'gm_pad_warm'];
/** Projects that belong to the artists (the public catalogue): a riff is never saved into them. */
export const RESERVED_PROJECTS = ['BR', 'RM', 'BA', 'ZE', 'BL', 'SO', 'DP'];
export const isReservedProject = (p: string | undefined) => !!p && RESERVED_PROJECTS.includes(p.trim().toUpperCase());

export interface RiffNote {
  /** start, in steps from the riff's start */
  step: number;
  /** length in steps */
  len: number;
  /** MIDI key, as played */
  key: number;
  /** the bass string it's played on (0 = lowest) */
  string?: number;
}
export type RiffPart = 'bass' | 'keys';
export interface Riff {
  version: 1;
  bpm: number;
  bars: number;
  tuning: TuningName;
  bass: RiffNote[];
  keys: RiffNote[];
  keysSound: string;
  drums: DrumTab;
}

export const newRiff = (o: { bpm?: number; tuning?: TuningName } = {}): Riff => ({
  version: 1, bpm: o.bpm ?? 100, bars: 1, tuning: o.tuning ?? 'EADG', bass: [], keys: [], keysSound: 'triangle',
  drums: { ...newDrumTab(), rows: ['bd', 'sd', 'hh', 'oh', 'cp'] },
});

const byTime = (a: RiffNote, b: RiffNote) => a.step - b.step || a.key - b.key;

/** A bar more, holding a copy of the first bar's notes and hits ("+"). */
export function addRiffBar(r: Riff): Riff {
  if (r.bars >= MAX_RIFF_BARS) return r;
  const at = r.bars * STEPS;
  const copy = (list: RiffNote[]) => [...list, ...list.filter((n) => n.step < STEPS).map((n) => ({ ...n, step: n.step + at }))].sort(byTime);
  // copyDrumBar puts the copy right after bar 0: move it to the end
  const d = copyDrumBar(r.drums, 0);
  const drums = { ...d, bars: [...r.drums.bars, d.bars[1]] };
  return { ...r, bars: r.bars + 1, bass: copy(r.bass), keys: copy(r.keys), drums };
}

/** The last bar removed (never the first). */
export function removeRiffBar(r: Riff): Riff {
  if (r.bars <= 1) return r;
  const end = (r.bars - 1) * STEPS;
  const keep = (list: RiffNote[]) => list.filter((n) => n.step < end).map((n) => ({ ...n, len: Math.min(n.len, end - n.step) }));
  return { ...r, bars: r.bars - 1, bass: keep(r.bass), keys: keep(r.keys), drums: removeDrumBar(r.drums, r.bars - 1) };
}

/** The bass note at a step on a string, else -1. */
export const bassAt = (r: Riff, step: number, string: number) => r.bass.findIndex((n) => n.step === step && n.string === string);

/**
 * A bass note: `fret` on `string` at `step`. The bass plays one note at a time: whatever started there goes, and a
 * note still ringing is cut. The same fret tapped again on the same place removes it.
 */
export function setBass(r: Riff, n: { step: number; string: number; fret: number; len: number }): Riff {
  const key = TUNINGS[r.tuning][n.string] + n.fret;
  const same = r.bass.find((x) => x.step === n.step && x.string === n.string && x.key === key);
  const rest = r.bass.filter((x) => x.step !== n.step).map((x) => (x.step < n.step && x.step + x.len > n.step ? { ...x, len: n.step - x.step } : x));
  if (same) return { ...r, bass: rest };
  const len = Math.max(1, Math.min(n.len, r.bars * STEPS - n.step));
  return { ...r, bass: [...rest, { step: n.step, len, key, string: n.string }].sort(byTime) };
}

/** A keys note toggled (chords allowed): the note starting there with that key goes, else one is added. */
export function toggleKey(r: Riff, step: number, key: number, len: number): Riff {
  const i = r.keys.findIndex((x) => x.step === step && x.key === key);
  if (i >= 0) return { ...r, keys: r.keys.filter((_, j) => j !== i) };
  return { ...r, keys: [...r.keys, { step, key, len: Math.max(1, Math.min(len, r.bars * STEPS - step)) }].sort(byTime) };
}

/** Does a keys note sound at `step` (started there or still held)? 'start' | 'hold' | ''. */
export function keyCell(r: Riff, step: number, key: number): 'start' | 'hold' | '' {
  for (const n of r.keys) if (n.key === key && step >= n.step && step < n.step + n.len) return n.step === step ? 'start' : 'hold';
  return '';
}

/**
 * Where a key sits on the bass (2026-12-13, the bass written as a piano roll): frets 0-5 on the lowest string that has
 * it (the user plays low on the neck), else the lowest fret up to 12; undefined below the low string or too high.
 */
export function bassPlace(r: Riff, key: number): { string: number; fret: number } | undefined {
  const open = TUNINGS[r.tuning];
  const opts = open.map((o, string) => ({ string, fret: key - o })).filter((o) => o.fret >= 0 && o.fret <= 12);
  if (!opts.length) return undefined;
  return opts.find((o) => o.fret <= 5) ?? opts.reduce((a, b) => (b.fret < a.fret ? b : a));
}

/** A bass note toggled from the piano roll: the note starting there with that key goes, else it is placed (bassPlace). */
export function toggleBassKey(r: Riff, step: number, key: number, len: number): Riff {
  const i = r.bass.findIndex((x) => x.step === step && x.key === key);
  if (i >= 0) return { ...r, bass: r.bass.filter((_, j) => j !== i) };
  const p = bassPlace(r, key);
  return p ? setBass(r, { step, string: p.string, fret: p.fret, len }) : r;
}

/** Does a bass note sound at `step` with that key? 'start' | 'hold' | ''. */
export function bassCell(r: Riff, step: number, key: number): 'start' | 'hold' | '' {
  for (const n of r.bass) if (n.key === key && step >= n.step && step < n.step + n.len) return n.step === step ? 'start' : 'hold';
  return '';
}

/** The fret of a bass note. */
export const fretOf = (r: Riff, n: RiffNote) => n.key - TUNINGS[r.tuning][n.string ?? 0];

// ---------------------------------------------------------------- code

/** Notes split into lanes that don't overlap (a chord = several lanes). */
function lanes(notes: RiffNote[]): RiffNote[][] {
  const out: RiffNote[][] = [];
  for (const n of [...notes].sort(byTime)) {
    const lane = out.find((l) => { const last = l[l.length - 1]; return last.step + last.len <= n.step; });
    if (lane) lane.push(n);
    else out.push([n]);
  }
  return out;
}

/** One bar of a lane as mini-notation over 16 slots: "c2@2 ~@2 e2 ~@11"; a note is cut at the bar's end. */
function barMini(lane: RiffNote[], bar: number): string {
  const from = bar * STEPS, to = from + STEPS;
  const tokens: string[] = [];
  let at = from;
  const rest = (n: number) => { if (n > 0) tokens.push(n > 1 ? `~@${n}` : '~'); };
  for (const n of lane.filter((x) => x.step >= from && x.step < to)) {
    rest(n.step - at);
    const len = Math.min(n.len, to - n.step);
    tokens.push(len > 1 ? `${noteName(n.key)}@${len}` : noteName(n.key));
    at = n.step + len;
  }
  rest(to - at);
  return tokens.join(' ');
}

/** A part as Strudel note patterns, one per lane: note("<[bar 1] [bar 2]>"). */
function partPatterns(notes: RiffNote[], bars: number): string[] {
  return lanes(notes).map((lane) => {
    const perBar = Array.from({ length: bars }, (_, b) => `[${barMini(lane, b)}]`);
    // the same bar n times in a row: "[...]!n" (a song repeats its sections, 2026-12-13)
    const out: string[] = [];
    for (let i = 0; i < perBar.length;) {
      let n = 1;
      while (i + n < perBar.length && perBar[i + n] === perBar[i]) n++;
      out.push(n > 1 ? `${perBar[i]}!${n}` : perBar[i]);
      i += n;
    }
    return `note("<${out.join(' ')}>")`;
  });
}

/** The riff as a Strudel patch (1 cycle = 1 bar): bass (.color("bass": the Workshop's bass sound applies), keys, drums. */
export function riffCode(r: Riff, title = 'riff'): string {
  const parts: string[] = [];
  for (const p of partPatterns(r.bass, r.bars)) parts.push(`  ${p}.s("sawtooth").lpf(900).color("bass")`);
  for (const p of partPatterns(r.keys, r.bars)) parts.push(`  ${p}.s("${r.keysSound}").gain(.7)`);
  const drums = drumExpression(r.drums);
  if (drums !== 'silence') parts.push(`  ${drums.replace(/\n/g, '\n  ')}`);
  const head = `// ${title.replace(/[\r\n]+/g, ' ')}: ${r.bars} bar${r.bars > 1 ? 's' : ''} written as a riff\nsetcpm(${r.bpm}/4)\n`;
  return parts.length ? `${head}stack(\n${parts.join(',\n')}\n)\n` : `${head}silence\n`;
}

/** The riff as one player's part in the online jam's room (2026-12-13): `$: stack(...)` with no tempo line (the room's
 *  tempo wins), "" when empty. */
export function riffPart(r: Riff): string {
  const code = riffCode(r);
  const at = code.indexOf('stack(');
  return at < 0 ? '' : `// riff\n$: ${code.slice(at).trim()}`;
}

/** GM drum keys for the riff's drum voices (Live's drum racks follow them). */
export const GM_DRUMS: Record<string, number> = { bd: 36, rim: 37, sd: 38, cp: 39, hh: 42, lt: 45, oh: 46, mt: 47, cr: 49, ht: 50, rd: 51 };

/** The riff as MIDI notes for the show's jam (2026-12-13): [step, length in steps, key, velocity 1..127], every part
 *  (the bass tab and the piano roll on a notes track, the drums as GM keys), sorted by step. */
export function riffMidi(r: Riff): Array<[number, number, number, number]> {
  const out: Array<[number, number, number, number]> = [];
  for (const n of [...r.bass, ...r.keys]) out.push([n.step, Math.max(1, n.len), n.key, 100]);
  r.drums.bars.forEach((bar, b) => {
    for (const [voice, hits] of Object.entries(bar.hits)) {
      const key = GM_DRUMS[voice];
      if (key === undefined || !hits) continue;
      for (let s = 0; s < hits.length && s < STEPS; s++) if (hits[s] === 'x') out.push([b * STEPS + s, 1, key, 110]);
    }
  });
  return out.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
}

export const isEmptyRiff = (r: Riff) => !r.bass.length && !r.keys.length && !r.drums.bars.some((b) => Object.values(b.hits).some((h) => h?.includes('x')));

// ---------------------------------------------------------------- validation (library files are untrusted)

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

function validNotes(v: unknown, bars: number, bass: boolean): RiffNote[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 2000).flatMap((n) => {
    if (!obj(n) || !int(n.step, 0, bars * STEPS - 1) || !int(n.len, 1, STEPS * MAX_RIFF_BARS) || !int(n.key, 0, 127)) return [];
    const note: RiffNote = { step: n.step, len: n.len, key: n.key };
    if (bass) { if (!int(n.string, 0, 3)) return []; note.string = n.string; }
    return [note];
  });
}

/** The drum tab with exactly `bars` bars (empty ones added, extra ones dropped). */
function alignDrums(d: DrumTab, bars: number): DrumTab {
  const list = d.bars.slice(0, bars);
  while (list.length < bars) list.push({ steps: STEPS, hits: {} });
  return { ...d, bars: list };
}

export function validateRiff(raw: unknown): Riff | string {
  if (!obj(raw) || raw.version !== 1) return 'not a riff';
  if (!int(raw.bars, 1, MAX_RIFF_BARS)) return 'bad bars';
  const bpm = typeof raw.bpm === 'number' && raw.bpm >= 20 && raw.bpm <= 300 ? raw.bpm : 100;
  const tuning: TuningName = raw.tuning === 'DADG' ? 'DADG' : 'EADG';
  const drums = validateDrumTab(raw.drums);
  return {
    version: 1, bpm, bars: raw.bars, tuning,
    bass: validNotes(raw.bass, raw.bars, true),
    keys: validNotes(raw.keys, raw.bars, false),
    keysSound: typeof raw.keysSound === 'string' && KEYS_SOUNDS.includes(raw.keysSound) ? raw.keysSound : 'triangle',
    drums: alignDrums(typeof drums === 'string' ? newRiff().drums : drums, raw.bars),
  };
}
