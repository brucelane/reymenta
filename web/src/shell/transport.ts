// The shell's global transport (2026-12-13): ▶ plays the song being built (the Song tab's draft) on the Workshop's
// Strudel engine, ■ stops whatever plays (the engine: a song, a track, a riff; the room's loop on the phone's own
// synth). The engine (~220 KB gzip) is loaded on the first ▶, or by the Workshop when it plays something: either way
// the top bar hears about it through `engineReady`.
import { songDraft, subscribeSong } from './songStore';

type Engine = typeof import('../workshop/strudelEngine');
let engine: Engine | undefined;
const ready = new Set<(e: Engine) => void>();
const stoppers = new Set<() => void>();

/** the engine once loaded (by ▶ or by the Workshop) */
export function engineReady(f: (e: Engine) => void): () => void {
  if (engine) f(engine);
  else ready.add(f);
  return () => { ready.delete(f); };
}
function loaded(e: Engine): Engine {
  if (!engine) { engine = e; ready.forEach((f) => f(e)); ready.clear(); }
  return e;
}
/** the Workshop's engine module, also told to the top bar (strudelEngine.ts calls it when it loads) */
export const announceEngine = (e: Engine) => { loaded(e); };
const loadEngine = async () => engine ?? loaded(await import('../workshop/strudelEngine'));

/** something else that plays (the room's own loop) and stops with ■ */
export function onStopAll(f: () => void): () => void { stoppers.add(f); return () => { stoppers.delete(f); }; }

const songCodeNow = async () => {
  const s = songDraft().song;
  if (!s) return undefined;
  const { songCode } = await import('../workshop/song');
  return songCode(s);
};

/** ▶: the song draft, looped. Call it from the tap (the audio resumes inside it). */
export async function playSong(): Promise<void> {
  const e = await loadEngine();
  const code = await songCodeNow();
  if (code) await e.playRaw(code, 'song');
}

/** ▶ for a track: its patch from the top (2026-12-13, the top bar plays the current track) */
export async function playCode(code: string, owner: string): Promise<void> {
  const e = await loadEngine();
  await e.play(code, 0, owner);
}

/** ■: everything */
export function stopAll(): void {
  engine?.stop();
  stoppers.forEach((f) => f());
}

// the song edited while it plays (notes, tempo): into the loop as it plays, a moment after the last change
let timer = 0;
subscribeSong(() => {
  if (!engine || !engine.engineState().playing || engine.engineState().owner !== 'song') return;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { void songCodeNow().then((c) => (c && engine ? engine.updateRaw(c, 'song') : undefined)).catch(() => undefined); }, 150);
});
