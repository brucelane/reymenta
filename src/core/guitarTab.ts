// The guitar tab (2026-12-03): 6 strings, standard (EADGBE) or drop D (DADGBE: the guitarists of two of the user's
// projects), chords fretted together. DOM-free (Track pane, components/LaneTab.tsx). Notes start together (same 16th)
// = a chord: each note on its own string, strings in pitch order, a hand shape spanning at most 4 frets (open strings
// free); among the shapes, the one nearest the previous hand position wins, low positions and open strings slightly
// preferred. Single notes take the same path, so a riff stays in one position. Notes out of the guitar's range move by
// octaves (playedKey).
import { AlsNote, TabNote } from "./songGrid";

export type GuitarTuning = "EADGBE" | "DADGBE";
export const GUITAR_TUNINGS: Record<GuitarTuning, number[]> = {
  EADGBE: [40, 45, 50, 55, 59, 64],
  DADGBE: [38, 45, 50, 55, 59, 64],
};
export const GUITAR_STRING_NAMES: Record<GuitarTuning, string[]> = {
  EADGBE: ["E", "A", "D", "G", "B", "e"],
  DADGBE: ["D", "A", "D", "G", "B", "e"],
};
const MAX_FRET = 17;
const SPAN = 4; // frets a hand covers (fretted notes only)
const q = (beat: number) => Math.round(beat * 4);

interface Shape { frets: number[]; strings: number[]; cost: number }

/** every playable way to put these pitches (ascending) on separate strings, in pitch order */
function shapes(keys: number[], open: number[]): Omit<Shape, "cost">[] {
  const out: Omit<Shape, "cost">[] = [];
  const strings: number[] = [], frets: number[] = [];
  const walk = (i: number, minString: number) => {
    if (i === keys.length) {
      const fretted = frets.filter((f) => f > 0);
      if (!fretted.length || Math.max(...fretted) - Math.min(...fretted) <= SPAN - 1) out.push({ frets: [...frets], strings: [...strings] });
      return;
    }
    for (let s = minString; s < open.length; s++) {
      const f = keys[i] - open[s];
      if (f < 0 || f > MAX_FRET) continue;
      strings.push(s); frets.push(f);
      walk(i + 1, s + 1);
      strings.pop(); frets.pop();
    }
  };
  walk(0, 0);
  return out;
}

export function fretGuitar(notes: AlsNote[], tuning: GuitarTuning): TabNote[] {
  const open = GUITAR_TUNINGS[tuning];
  const low = open[0], high = open[open.length - 1] + MAX_FRET;
  const into = (k: number) => { while (k < low) k += 12; while (k > high) k -= 12; return k; };
  // chords: notes starting on the same 16th
  const byStep = new Map<number, AlsNote[]>();
  for (const n of [...notes].sort((a, b) => a.beat - b.beat || a.key - b.key)) {
    const s = q(n.beat);
    (byStep.get(s) ?? byStep.set(s, []).get(s)!).push(n);
  }
  const out: TabNote[] = [];
  let hand = 3; // the hand's fret position (a few frets up the neck to start)
  for (const [, chord] of [...byStep.entries()].sort((a, b) => a[0] - b[0])) {
    // one note per pitch, at most one per string (the 6 highest when a voicing has more)
    const uniq = new Map<number, AlsNote>();
    for (const n of chord) if (!uniq.has(into(n.key))) uniq.set(into(n.key), n);
    let keys = [...uniq.keys()].sort((a, b) => a - b).slice(-open.length);
    let cand = shapes(keys, open);
    // no shape fits (a stretch, notes too close for separate strings): drop the lowest notes until one does
    while (!cand.length && keys.length > 1) {
      keys = keys.slice(1);
      cand = shapes(keys, open);
    }
    if (!cand.length) continue;
    let best: Shape | null = null;
    for (const c of cand) {
      const fretted = c.frets.filter((f) => f > 0);
      const avg = fretted.length ? fretted.reduce((a, b) => a + b, 0) / fretted.length : hand;
      const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
      const cost = Math.abs(avg - hand) * 1 + span * 0.6 + avg * 0.12 - (c.frets.length - fretted.length) * 0.25;
      if (!best || cost < best.cost) best = { ...c, cost };
    }
    const fretted = best!.frets.filter((f) => f > 0);
    const minF = fretted.length ? Math.min(...fretted) : 0;
    if (fretted.length) hand = fretted.reduce((a, b) => a + b, 0) / fretted.length;
    keys.forEach((k, i) => {
      const n = uniq.get(k)!;
      const fret = best!.frets[i];
      out.push({
        beat: n.beat, dur: n.dur, key: n.key, playedKey: k, string: best!.strings[i], fret,
        finger: fret === 0 ? 0 : Math.min(4, Math.max(1, fret - minF + 1)),
        fingerOverridden: false, stringOverridden: false,
      });
    });
  }
  return out.sort((a, b) => a.beat - b.beat || a.string - b.string);
}
