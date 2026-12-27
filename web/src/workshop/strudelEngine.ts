// Strudel in the Workshop (studies/reymenta-workshop.md step 4): a slim copy of the WebApp's lib/strudelEngine.ts,
// without its song clock, Cinder, server MIDI or local sound cache. Loaded only when a Strudel or drum section opens
// (StrudelSection/DrumSection are lazy), so the Show page and the Workshop's first screen don't carry it.
// - @strudel/web/web.mjs (the package's source entry), not "@strudel/web": that one is a prebuilt bundle with its
//   own copy of the audio engine, and the GM soundfonts (@strudel/soundfonts, registered into the shared superdough)
//   were "not found" by it (the WebApp's finding).
// - Sounds: strudel.cc's defaults from GitHub (dirt samples, drum machines + bank aliases, GM soundfonts), each list
//   given 10 s, so Play never hangs; what failed is listed (loadIssues) and shown. No cache of our own: offline they
//   play only if the browser kept them.
// - 1 cycle = 1 bar; a start at bar n plays the pattern shifted with .early(n), the scheduler starting at 0.
import { aliasBank, evaluate, getAudioContext, getTime, hush, initAudio, initStrudel, noteToMidi, reify, stack, superdough, Hap, Pattern, samples, TimeSpan } from '@strudel/web/web.mjs';
import { xyValue } from './xyFilter';
// @ts-expect-error plain JS copied from the WebApp (its bassist.d.mts isn't synced): installBassist(core): void
import { installBassist } from '../../../src/core/bassist.mjs';
import { fullTrackEnd, patchCpm } from '../../../src/core/strudelLength';
import { EMPTY_MIX, applyMix, mixGainOf, readMixLine, type MixValues } from '../../../src/core/strudelMixCode';

const GH = 'https://raw.githubusercontent.com/';
const SOUND_LOAD_TIMEOUT_MS = 10000;
/** bars a full track rings after its end before the scheduler stops */
const RING_CYCLES = 2;

export interface EngineState {
  playing: boolean;
  /** who pressed Play ("patch", "drums") */
  owner: string;
  /** cycles per second of what plays */
  cps: number;
  /** the last bar of a full track (null: loops) */
  end: number | null;
  /** sound lists that didn't load */
  issues: string[];
  /** the last stop came from a full track reaching its end (not a Stop): a setlist plays the next song */
  ended: boolean;
}

let ready: Promise<unknown> | null = null;
let evalError: Error | null = null;
let offset = 0;
let lastCode = '';
let endTimer: ReturnType<typeof setInterval> | null = null;
let state: EngineState = { playing: false, owner: '', cps: 0.5, end: null, issues: [], ended: false };
const listeners = new Set<(s: EngineState) => void>();

const set = (change: Partial<EngineState>) => {
  state = { ...state, ...change };
  listeners.forEach((f) => f(state));
};
export const engineState = () => state;
export function subscribe(f: (s: EngineState) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

const withTimeout = <T,>(label: string, p: Promise<T>): Promise<T> =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label}: no answer after ${SOUND_LOAD_TIMEOUT_MS / 1000} s`)), SOUND_LOAD_TIMEOUT_MS))]);

/** Starts the engine once (sounds load in its prebake). */
export function initEngine(): Promise<unknown> {
  ready ??= initStrudel({
    onEvalError: (err: Error) => { evalError = err; },
    prebake: async () => {
      const sources: [string, () => Promise<unknown>][] = [
        ['GM soundfonts (gm_*)', () => import('@strudel/soundfonts').then((m) => m.registerSoundfonts())],
        ['dirt samples', () => samples(`${GH}tidalcycles/dirt-samples/main/strudel.json`)],
        ['drum machines', () => samples(`${GH}felixroos/dough-samples/main/tidal-drum-machines.json`)],
        ['drum machine aliases', () => aliasBank(`${GH}todepond/samples/main/tidal-drum-machines-alias.json`)],
      ];
      const results = await Promise.allSettled(sources.map(([label, load]) => withTimeout(label, load())));
      const issues = results.flatMap((r, i) => (r.status === 'rejected' ? [`${sources[i][0]}: ${(r.reason as Error)?.message ?? r.reason}`] : []));
      issues.forEach((x) => console.warn(`[workshop strudel] sounds not loaded: ${x}`));
      set({ issues });
      installBassist({ Pattern, Hap, TimeSpan, noteToMidi }); // .bassist() on the BL songs' bass parts, as in the WebApp
    },
  }).then(async (r: unknown) => {
    // superdough's AudioWorklets (distort, shape, crush: the small speaker's drive) load on the page's first
    // *mousedown* only (initAudioOnFirstClick, registered here): a tap that started the engine has already passed, and
    // a touch may send none, so the first notes failed ("AudioWorklet does not have a valid AudioWorkletGlobalScope").
    // Loaded now instead (2026-12-13).
    await Promise.resolve(initAudio()).catch(() => undefined);
    return r;
  });
  return ready;
}

/**
 * Resumes the audio context. Must run inside the click, before any await: superdough 1.3.0 never resumes it, and
 * Brave (strict autoplay) doesn't either (the WebApp's finding).
 */
export function resumeAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx.state !== 'running') void ctx.resume();
  } catch (e) {
    console.warn(`[workshop strudel] audio not resumed: ${(e as Error).message}`);
  }
}

/** "running", "suspended" (blocked by the browser) or "closed". */
export function audioState(): string {
  try { return getAudioContext().state; } catch { return 'unknown'; }
}

// ---------- the bass sound and the small speaker (2026-12-04) ----------
// A phone's speaker plays almost nothing under ~200 Hz, so a sine/FM bass around E2 (82 Hz) vanishes and only the
// drums are heard. Both settings change only what this player sounds (the patch text, tab and exports stay): every
// event tagged .color("bass") gets the chosen voice (its own sound's keys dropped first), and "small speaker" moves
// it up an octave with some grit (harmonics where a phone speaker plays). Applied as a .withValue() on the last
// expression, through a function on globalThis that Strudel's evaluated code can reach.
export type BassVoice = 'patch' | 'synth' | 'acid' | 'square' | 'reese';
export const BASS_VOICES: BassVoice[] = ['patch', 'synth', 'acid', 'square', 'reese'];
export interface BassSound { voice: BassVoice; small: boolean; cutoff: number; resonance: number }
const VOICES: Record<Exclude<BassVoice, 'patch'>, Record<string, unknown>> = {
  // a saw through a resonant low-pass with a short filter envelope: the classic synth bass
  synth: { s: 'sawtooth', lpenv: 3, lpdecay: 0.15, attack: 0.005, decay: 0.3, sustain: 0.5, release: 0.08 },
  // more resonance and envelope, a little drive
  acid: { s: 'sawtooth', lpenv: 5, lpdecay: 0.12, attack: 0.003, decay: 0.2, sustain: 0.3, release: 0.05, distort: 1.4, distortvol: 0.5 },
  square: { s: 'square', lpenv: 2, lpdecay: 0.2, attack: 0.005, decay: 0.3, sustain: 0.6, release: 0.08 },
  reese: { s: 'supersaw', detune: 0.35, unison: 3, spread: 0.2, attack: 0.01, sustain: 1, release: 0.1 },
};
/** the cutoff/resonance each voice starts from (the sliders move them) */
export const VOICE_FILTER: Record<Exclude<BassVoice, 'patch'>, { cutoff: number; resonance: number }> = {
  synth: { cutoff: 900, resonance: 8 }, acid: { cutoff: 500, resonance: 18 }, square: { cutoff: 1200, resonance: 4 }, reese: { cutoff: 700, resonance: 3 },
};
/** the patch's own sound keys, dropped before a voice is put on */
const SOUND_KEYS = ['s', 'n', 'bank', 'fmi', 'fmh', 'fmdecay', 'fmsustain', 'fmenv', 'fmattack', 'fmrelease', 'fmwave', 'detune', 'unison', 'spread',
  'cutoff', 'resonance', 'lpenv', 'lpattack', 'lpdecay', 'lpsustain', 'lprelease', 'hcutoff', 'hresonance', 'distort', 'distortvol', 'pw', 'pwrate', 'pwsweep',
  'attack', 'decay', 'sustain', 'release', 'vib', 'vibmod', 'shape', 'crush', 'coarse'];
// v2 (2026-12-04): the default is now the Synth voice, and the small speaker on a touch screen (the user still heard no
// bass on the phone with the song's own sine bass); a new key, so a setting saved before gets the new default once
const BASS_KEY = 'ws:bassSound:v2';
function loadBass(): BassSound {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const d: BassSound = { voice: 'synth', small: touch, cutoff: 900, resonance: 8 };
  try { return { ...d, ...JSON.parse(localStorage.getItem(BASS_KEY) ?? '{}') }; } catch { return d; }
}
let bass = loadBass();
export const bassSound = () => bass;
const bassChanged = () => bass.voice !== 'patch' || bass.small;
const midiOf = (n: unknown): number | undefined => {
  if (typeof n === 'number') return n;
  if (typeof n === 'string') { try { return noteToMidi(n); } catch { return undefined; } }
  return undefined;
};
(globalThis as Record<string, unknown>).__wsBass = (v: unknown) => {
  if (!v || typeof v !== 'object' || (v as { color?: unknown }).color !== 'bass') return v;
  const o: Record<string, unknown> = { ...(v as Record<string, unknown>) };
  if (bass.voice !== 'patch') {
    for (const k of SOUND_KEYS) delete o[k];
    Object.assign(o, VOICES[bass.voice], { cutoff: bass.cutoff, resonance: bass.resonance });
  }
  if (bass.small) {
    const m = midiOf(o.note);
    if (m !== undefined) o.note = m + 12;
    // a pure tone has no harmonics for a phone to play: some drive (more than the patch's, if it has some)
    o.distort = Math.max(Number(o.distort ?? 0) || 0, 1.6);
    if (o.distortvol === undefined) o.distortvol = 0.5;
  }
  return o;
};
const withBass = (code: string) => (bassChanged() ? `${code.replace(/;\s*$/, '')}\n.withValue(globalThis.__wsBass)` : code);
/** what was last given to evaluate (before the bass), to play it again when the bass changes */
let lastEval = '';
/** whether lastEval went through the mix (practice code doesn't) */
let lastMixed = true;
/** Sets the bass sound; while playing, the pattern is evaluated again at once (the bar goes on). */
export async function setBassSound(change: Partial<BassSound>): Promise<void> {
  bass = { ...bass, ...change };
  try { localStorage.setItem(BASS_KEY, JSON.stringify(bass)); } catch { /* blocked */ }
  if (state.playing && lastEval) await evaluateOrThrow(lastEval, lastMixed);
}

// ---------- the patch's mix line (2026-12-05) ----------
// The WebApp's mix sliders write a `mix({ bass: 0.8 }, { mute: ['gtr'] })` line above the patch's last stack(...),
// saved with the track. Here no sliders (the user's choice): `mix` is a no-op so the line runs, and a patch carrying
// one plays at its levels: its last `stack(` becomes `mixSt(` (same length: the note highlights keep their place),
// which multiplies each part's postgain by its level. The names are set from here before evaluating.
let mixNameList: string[] = [];
let mixValues: MixValues = EMPTY_MIX;
// Mute / Solo from the track screen (2026-12-05, the user: "buttons to Mute / Solo instruments", no sliders): read when
// the notes are queried, so a tap acts at once, without evaluating again. A live solo replaces the line's solos.
let liveMix: { muted: Record<string, boolean>; solo: Record<string, boolean> } = { muted: {}, solo: {} };
export const liveMixState = () => liveMix;
export function setLiveMix(m: { muted: Record<string, boolean>; solo: Record<string, boolean> }): void {
  liveMix = m;
}
function gainNow(name: string): number {
  const liveSolo = Object.values(liveMix.solo).some(Boolean);
  return mixGainOf({ levels: mixValues.levels, muted: { ...mixValues.muted, ...liveMix.muted }, solo: liveSolo ? liveMix.solo : mixValues.solo }, name);
}
const g = globalThis as Record<string, unknown>;
g.mix = () => undefined;
g.mixSt = (...pats: unknown[]) => {
  const names = mixNameList;
  return stack(
    ...pats.map((p, i) => reify(p).fmap((v: unknown) => {
      if (!v || typeof v !== 'object') return v;
      const value = v as Record<string, unknown>;
      return { ...value, postgain: (typeof value.postgain === 'number' ? value.postgain : 1) * gainNow(names[i] ?? '') };
    }))
  );
};
/** the code going through the mix (its last line-starting stack: the mix line's levels, Mute / Solo); unchanged when
 * it has no such stack */
function withMix(code: string): string {
  const mixed = applyMix(code);
  if (!mixed) return code;
  mixNameList = mixed.names;
  mixValues = readMixLine(code);
  return mixed.code;
}

// ---------- patches made for the hardware synths (2026-12-05) ----------
// The WebApp's patches can set the AN1x / SH-4d voices and send parts to them (`an1xVoice()`, `sh4dVoice()`,
// `.srvmidi(port)`, `.vis(slot)`); the phone reaches no synth: these do nothing, and those parts play on the phone's
// own sound (the public library's amenfurnace said "an1xVoice is not defined").
g.an1xVoice = async () => undefined;
g.sh4dVoice = async () => undefined;
g.sh4dKit = async () => undefined;
g.dlProgram = async () => undefined;
g.swapSounds = async () => undefined;
g.an1xVoiceForget = () => undefined;
g.sh4dVoiceForget = () => undefined;
g.trackSamples = async () => undefined;
for (const m of ['srvmidi', 'srvcc', 'vis', 'sh4ddrums']) {
  if (!(m in Pattern.prototype)) Pattern.prototype[m] = function (this: unknown) { return this; };
}

// ---------- the nanoPAD's X-Y pad (2026-12-08) ----------
// A low cut (x) and a high cut (y) on every note that isn't a drum hit, read when the notes are queried (like Mute /
// Solo): a move acts on the next notes, without evaluating again. Neutral (x 0, y 1) = untouched.
let xyFilter = { x: 0, y: 1 };
export const xyFilterState = () => xyFilter;
export function setXYFilter(x: number, y: number): void {
  xyFilter = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
}
g.__wsXY = (v: unknown) => xyValue(v, xyFilter.x, xyFilter.y);
const withXY = (code: string) => `${code.replace(/;\s*$/, '')}\n.withValue(globalThis.__wsXY)`;

// ---------- finger drumming on the nanoPAD (2026-12-08) ----------
/** One drum sound now, over whatever plays: `voice` ("bd", "sd"...) of `kit` (a bank), velocity 0..1. Inside a MIDI
 *  event there's no tap, so the audio must have been resumed by one before (any Play, or a tap on the page). */
export function fingerDrum(voice: string, kit: string, vel: number): boolean {
  try {
    const ctx = getAudioContext();
    // asleep, its clock is stopped: a hit queued now would sound with every other one at the first tap (2026-12-08,
    // the user: "a lot of notes playing at the same time without pressing the pads"), so it's dropped
    if (ctx.state !== 'running') { void ctx.resume().catch(() => undefined); return false; }
    void superdough({ s: voice, bank: kit, gain: 0.35 + 0.65 * vel }, ctx.currentTime + 0.005, 0.5).catch(() => { /* a sound the kit lacks */ });
    return true;
  } catch { return false; /* engine not ready */ }
}
/** Loads a kit's sounds (played silent), so the first hits aren't late. */
export function warmKit(kit: string, voices: string[]): void {
  try {
    const ctx = getAudioContext();
    if (ctx.state !== 'running') return; // same reason: done again once a tap woke the audio
    for (const v of voices) void superdough({ s: v, bank: kit, gain: 0 }, ctx.currentTime + 0.05, 0.1).catch(() => undefined);
  } catch { /* engine not ready */ }
}

async function evaluateOrThrow(code: string, mixed = true): Promise<unknown> {
  evalError = null;
  lastEval = code;
  lastMixed = mixed;
  const pattern = await evaluate(withXY(withBass(mixed ? withMix(code) : code)));
  if (evalError) {
    const err = evalError;
    evalError = null;
    throw err;
  }
  return pattern;
}

const cpsOf = (code: string) => (patchCpm(code) ?? 30) / 60;
const shifted = (code: string, from: number) => (from > 0 ? `${code}\n.early(${from})` : code);
// a full track (arrange()-built, 2 min or more) ends: no note starts after its last bar
const withEnd = (code: string, end: number | null) => (end === null ? code : `${code}\n.filterWhen((t) => t < ${end})`);

function watchEnd() {
  if (endTimer) clearInterval(endTimer);
  endTimer = null;
  if (state.end === null) return;
  endTimer = setInterval(() => {
    if (state.playing && state.end !== null && cycle() >= state.end + RING_CYCLES) stop(true);
  }, 200);
}

// ---------- a section looping (2026-12-05, the WebApp's Track pane loop) ----------
// One section (bars [from, from + bars)) loops through Strudel's ribbon(): no restart at the seam. While it's on,
// play() plays the ribbon from the scheduler's cycle 0, and cycle() maps back to the song's bar.
let loopSec: { from: number; bars: number } | null = null;
let ribboned = false;
const mod = (a: number, n: number) => ((a % n) + n) % n;
/** the section looping (bars), null = the whole song */
export const loopSection = () => loopSec;
/** what play()/update() evaluate: the section's ribbon, or the song from `from` with its end */
function composed(code: string, from: number, end: number | null): string {
  if (loopSec) return `${code}\n.ribbon(${loopSec.from}, ${loopSec.bars})`;
  return shifted(withEnd(code, end), from);
}
/** Loops one section (null: the whole song again). While the patch plays it restarts at the section's start
 * (looping) or goes on from the bar it's at (back to the song). */
export async function setLoopSection(sec: { from: number; bars: number } | null): Promise<void> {
  const at = Math.floor(cycle());
  loopSec = sec && sec.bars > 0 ? { from: Math.max(0, sec.from), bars: sec.bars } : null;
  if (state.playing && state.owner === 'patch' && lastCode) await play(lastCode, loopSec ? loopSec.from : at, 'patch');
}

/**
 * Plays code whose last expression is the pattern, from bar `from` (0 = the start). Call it from the click itself
 * (it resumes the audio first). Throws Strudel's evaluation error.
 */
export async function play(code: string, from = 0, owner = 'patch'): Promise<void> {
  resumeAudio();
  await initEngine();
  hush();
  ribboned = !!loopSec;
  offset = ribboned ? 0 : Math.max(0, from);
  lastCode = code;
  const end = ribboned ? null : fullTrackEnd(code, 30)?.cycles ?? null;
  try {
    await evaluateOrThrow(composed(code, offset, end));
  } catch (e) {
    hush();
    set({ playing: false });
    throw e;
  }
  set({ playing: true, owner, cps: cpsOf(code), end, ended: false });
  watchEnd();
}

/**
 * Plays code as it is from the scheduler's cycle 0 (no .early, no end of track): the practice pattern
 * (practice.ts: loop, count-in, speed) handles its own timing. Call it from the click itself.
 */
export async function playRaw(code: string, owner: string): Promise<void> {
  resumeAudio();
  await initEngine();
  hush();
  offset = 0;
  ribboned = false;
  lastCode = code;
  try {
    await evaluateOrThrow(code, false); // the practice pattern: no mix (its own parts)
  } catch (e) {
    hush();
    set({ playing: false });
    throw e;
  }
  set({ playing: true, owner, cps: cpsOf(code), end: null });
  watchEnd();
}

/** New raw code while it plays (the Riff screen's edits, 2026-12-06): evaluated as it is, the scheduler going on, so
 * an added note doesn't send playback back to bar 0. Not playing: a playRaw. */
export async function updateRaw(code: string, owner: string): Promise<void> {
  if (!state.playing || state.owner !== owner) return playRaw(code, owner);
  lastCode = code;
  await evaluateOrThrow(code, false);
  set({ cps: cpsOf(code) });
}

/** New code while playing: evaluated without restarting the scheduler (the bar goes on). */
export async function update(code: string): Promise<void> {
  if (!state.playing) return play(code, 0, state.owner || 'patch');
  resumeAudio();
  lastCode = code;
  const end = ribboned ? null : fullTrackEnd(code, 30)?.cycles ?? null;
  await evaluateOrThrow(ribboned ? `${code}\n.ribbon(${loopSec!.from}, ${loopSec!.bars})` : composed(code, offset, end));
  set({ cps: cpsOf(code), end });
  watchEnd();
}

/** Restarts what plays at bar `to` (0-based). */
export async function seek(to: number): Promise<void> {
  if (!state.playing) return;
  await play(lastCode, to, state.owner);
}

export function stop(ended = false): void {
  if (endTimer) clearInterval(endTimer);
  endTimer = null;
  if (ready) hush();
  if (state.playing) set({ playing: false, end: null, ended });
}

/** The bar playing (cycles from the song's start, fractional); 0 when stopped. */
export function cycle(): number {
  if (!state.playing) return 0;
  // the scheduler's time is slightly negative right after a start (its latency): never before bar 0
  try {
    if (ribboned && loopSec) return loopSec.from + mod(Math.max(0, getTime()), loopSec.bars);
    return Math.max(0, getTime() + offset);
  } catch { return 0; }
}

interface QHap { whole?: { begin: { valueOf(): number }; end: { valueOf(): number } }; value: unknown; hasOnset(): boolean }

/**
 * The haps a code gives over `cycles` bars, without playing it (what plays is stopped first: evaluating replaces the
 * scheduler's pattern). Onsets only, begin and end (the note's end, for the exports) in cycles.
 */
export async function queryHaps(code: string, cycles: number): Promise<{ begin: number; end: number; value: Record<string, unknown> }[]> {
  stop();
  await initEngine();
  evalError = null;
  const pattern = (await evaluate(code, false)) as { queryArc?: (a: number, b: number) => QHap[] } | undefined;
  hush();
  if (evalError) {
    const err = evalError;
    evalError = null;
    throw err;
  }
  if (!pattern || typeof pattern.queryArc !== 'function') throw new Error('the code gives no pattern');
  return pattern.queryArc(0, cycles)
    .filter((h) => h.whole && h.hasOnset())
    .map((h) => ({ begin: h.whole!.begin.valueOf(), end: h.whole!.end.valueOf(), value: (h.value && typeof h.value === 'object' ? h.value : { s: h.value }) as Record<string, unknown> }));
}

// the shell's top bar (▶/■) follows this engine whoever loaded it (2026-12-13)
if (typeof window !== 'undefined') void import('./strudelEngine').then((m) => import('../shell/transport').then((t) => t.announceEngine(m)));
