// The drum tab (2026-12-03): a song's drums as hits on rows (crash, ride, hats, toms, snare, kick...), DOM-free. Used
// by the Track pane's Drums view (components/DrumTab.tsx) and its folding (lib/tabFold.ts, through drumFoldNotes).
// Source, the user's rule: the set's "tabdrums" track (General MIDI drum keys) when it has one, else the separate
// tracks (tabbd, tabsn, tabchh, tabohh, tabcrash, tabride, tabtoms: songGrid DRUM_TRACKS, the toms by pitch).
// Strudel songs: WebApp scripts/patch-tab.mjs writes their drums as "tabdrums" (GM keys from the sound names).
import { AlsNote, AlsSong, DRUM_TRACKS, GM_DRUMS, TabNote, tomSound } from "./songGrid";

export type DrumPiece = "cr" | "rd" | "oh" | "hh" | "tb" | "sh" | "cb" | "ht" | "mt" | "sd" | "rim" | "cp" | "lt" | "bd" | "perc";

/** the rows, top to bottom, as drummers read a drum tab: cymbals, hand percussion, toms, snare, kick */
export const DRUM_ROWS: { piece: DrumPiece; label: string; name: string; cymbal: boolean }[] = [
  { piece: "cr", label: "CR", name: "crash", cymbal: true },
  { piece: "rd", label: "RD", name: "ride", cymbal: true },
  { piece: "oh", label: "OH", name: "open hi-hat", cymbal: true },
  { piece: "hh", label: "HH", name: "hi-hat", cymbal: true },
  { piece: "tb", label: "TB", name: "tambourine", cymbal: true },
  { piece: "sh", label: "SH", name: "shaker", cymbal: true },
  { piece: "cb", label: "CB", name: "cowbell", cymbal: true },
  { piece: "ht", label: "T1", name: "high tom", cymbal: false },
  { piece: "mt", label: "T2", name: "mid tom", cymbal: false },
  { piece: "sd", label: "SD", name: "snare", cymbal: false },
  { piece: "rim", label: "RS", name: "rimshot / side stick", cymbal: true },
  { piece: "cp", label: "CP", name: "clap", cymbal: true },
  { piece: "lt", label: "FT", name: "floor tom", cymbal: false },
  { piece: "bd", label: "BD", name: "kick", cymbal: false },
  { piece: "perc", label: "PC", name: "other percussion", cymbal: true },
];
const PIECES = new Set(DRUM_ROWS.map((r) => r.piece));
const asPiece = (s: string): DrumPiece => (PIECES.has(s as DrumPiece) ? (s as DrumPiece) : "perc");

export interface DrumHit {
  beat: number;
  piece: DrumPiece;
  vel: number; // 1-127
}

/** quiet hits (ghost notes) and loud ones (accents), from the velocity */
export const GHOST_VEL = 45;
export const ACCENT_VEL = 110;
export const drumLevel = (vel: number) => (vel < GHOST_VEL ? 0 : vel >= ACCENT_VEL ? 2 : 1);

/** the song's drum hits, sorted by beat: "tabdrums" when the song has it, else the separate drum tracks */
export function drumHits(song: AlsSong | null): DrumHit[] {
  if (!song) return [];
  const out: DrumHit[] = [];
  const gm = song.tracks.tabdrums;
  if (gm?.length) {
    for (const n of gm) out.push({ beat: n.beat, piece: asPiece(GM_DRUMS[n.key] ?? "perc"), vel: n.vel });
  } else {
    for (const [track, sound] of Object.entries(DRUM_TRACKS)) {
      const notes: AlsNote[] | undefined = song.tracks[track];
      if (!notes?.length) continue;
      const pick = track === "tabtoms" ? tomSound(notes) : () => sound;
      for (const n of notes) out.push({ beat: n.beat, piece: asPiece(pick(n)), vel: n.vel });
    }
  }
  return out.sort((a, b) => a.beat - b.beat || DRUM_ROWS.findIndex((r) => r.piece === a.piece) - DRUM_ROWS.findIndex((r) => r.piece === b.piece));
}

/** the rows the song uses, in DRUM_ROWS order */
export function drumRows(hits: DrumHit[]): typeof DRUM_ROWS {
  const used = new Set(hits.map((h) => h.piece));
  return DRUM_ROWS.filter((r) => used.has(r.piece));
}

/** the hits as the fold reads notes (lib/tabFold.ts compares beat, length, pitch, string, fret): row as pitch and
 *  string, the level (ghost / normal / accent) as fret, so a bar with other accents doesn't fold with it */
export function drumFoldNotes(hits: DrumHit[]): TabNote[] {
  const row = new Map(DRUM_ROWS.map((r, i) => [r.piece, i]));
  return hits.map((h) => {
    const r = row.get(h.piece) ?? 0;
    return { beat: h.beat, dur: 0.25, key: r, playedKey: r, string: r, fret: drumLevel(h.vel), finger: 0, fingerOverridden: false, stringOverridden: false } as TabNote;
  });
}
