// The song being built (2026-12-13), shared by the shell's top bar (play/stop, tempo) and the Song tab's editor:
// kept on the phone between visits (localStorage), with the folder of the track it was saved as (saved again there).
// No song.ts code here (types only): the first page stays small; song.ts validates what comes back from storage.
import type { Song } from '../workshop/song';

const KEY = 'reymenta:songDraft';
export interface SongDraft { song?: Song; folder?: string }

let draft: SongDraft = (() => {
  try { return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as SongDraft) ?? {}; } catch { return {}; }
})();
const listeners = new Set<(d: SongDraft) => void>();

export const songDraft = () => draft;
export function setSongDraft(d: SongDraft): void {
  draft = d;
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* full or blocked */ }
  listeners.forEach((f) => f(draft));
}
export const updateSong = (f: (s: Song) => Song) => { if (draft.song) setSongDraft({ ...draft, song: f(draft.song) }); };
export function subscribeSong(f: (d: SongDraft) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
