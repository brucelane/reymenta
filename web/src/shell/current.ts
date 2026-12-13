// What the top bar names and plays (2026-12-13, the user: "the Song title replaced with the current track's name"): the
// screen in front publishes it (a track: its title and its patch; the Song tab: the song being built), the room its
// jam's title. ▶ plays it; without one, the song draft (transport.playSong).
export interface Current {
  title: string;
  /** ▶ (called inside the tap); missing = the song draft */
  play?: () => Promise<void>;
  /** the engine owner it plays as ('patch', 'song'): ▶ shows ■ while that one plays */
  owner?: string;
}

let current: Current | undefined;
const listeners = new Set<(c: Current | undefined) => void>();

export const currentItem = () => current;
export function setCurrent(c: Current | undefined): void {
  if (c?.title === current?.title && c?.play === current?.play && c?.owner === current?.owner) return;
  current = c;
  listeners.forEach((f) => f(current));
}
export function subscribeCurrent(f: (c: Current | undefined) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
