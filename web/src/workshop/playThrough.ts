// A setlist played through (2026-12-05, the WebApp's Setlist "Play through" / "Random"): the tracks' Strudel patches one
// after the other; when a full track reaches its end (the engine's `ended`), the next one starts. In order or random
// (each track once, then a new round). Module state, so it goes on while the Workshop shows another screen; a Stop in
// a Strudel section ends it (that stop isn't an end). Patches that loop forever (no arrange() of 2 min or more) never
// end: the Next button moves on.
type Engine = typeof import('./strudelEngine');

export interface PlayItem { folder: string; title: string; code: string }
export interface PlayThroughState { on: boolean; setlist: string; title: string; folder: string; index: number; total: number; error: string }

let eng: Engine | null = null;
let items: PlayItem[] = [];
let order: number[] = [];
let pos = 0;
let random = false;
let state: PlayThroughState = { on: false, setlist: '', title: '', folder: '', index: 0, total: 0, error: '' };
let unsubscribe: (() => void) | null = null;
/** true while a song is being started: the engine's stop/start in between isn't a Stop */
let switching = false;
const listeners = new Set<(s: PlayThroughState) => void>();

const set = (change: Partial<PlayThroughState>) => {
  state = { ...state, ...change };
  listeners.forEach((f) => f(state));
};
export const playThroughState = () => state;
export function onPlayThrough(f: (s: PlayThroughState) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

const shuffled = (n: number, first: number) => {
  const rest = Array.from({ length: n }, (_, i) => i).filter((i) => i !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return [first, ...rest];
};

async function playAt(p: number): Promise<void> {
  if (!eng) return;
  pos = p;
  const it = items[order[pos]];
  set({ title: it.title, folder: it.folder, index: order[pos], error: '' });
  switching = true;
  let failed = false;
  try {
    if (eng.loopSection()) await eng.setLoopSection(null);
    await eng.play(it.code, 0, 'patch');
  } catch (e) {
    set({ error: `${it.title}: ${(e as Error)?.message ?? e}` });
    failed = true;
  } finally {
    switching = false;
  }
  // a patch that doesn't evaluate: on to the next one (unless it was the only one)
  if (failed && items.length > 1) await next();
}

/** Starts at `start` (an index in `list`). Call it from the click (the engine resumes the audio first). */
export async function startPlayThrough(engine: Engine, setlist: string, list: PlayItem[], start: number, rnd: boolean): Promise<void> {
  if (!list.length) return;
  eng = engine;
  eng.resumeAudio();
  items = list;
  random = rnd;
  const first = Math.max(0, Math.min(list.length - 1, start));
  order = random ? shuffled(list.length, first) : Array.from({ length: list.length }, (_, i) => i);
  set({ on: true, setlist, total: list.length });
  unsubscribe?.();
  let wasPlaying = true;
  unsubscribe = engine.subscribe((s) => {
    if (switching || !state.on) return;
    // something else took the engine (practice, drums, a groove): play-through ends, that one keeps playing
    if (s.playing && s.owner !== 'patch') return stopPlayThrough(false);
    const stopped = wasPlaying && !s.playing;
    wasPlaying = s.playing;
    if (!stopped) return;
    if (s.ended) void next();
    else stopPlayThrough(false); // a Stop (here or in a Strudel section)
  });
  await playAt(random ? 0 : first);
}

/** The next song (a new random round after the last one; in order, back to the first). */
export async function next(): Promise<void> {
  if (!state.on || !items.length) return;
  let p = pos + 1;
  if (p >= order.length) {
    order = random ? shuffled(items.length, Math.floor(Math.random() * items.length)) : order;
    p = 0;
  }
  await playAt(p);
}

/** Ends play-through; `stopEngine` false when the engine already stopped or plays something else. */
export function stopPlayThrough(stopEngine = true): void {
  if (!state.on) return;
  set({ on: false });
  unsubscribe?.();
  unsubscribe = null;
  if (stopEngine) eng?.stop();
}
