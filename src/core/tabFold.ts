// Repeated bars of the bass tab folded into one, marked ×N (2026-12-03). DOM-free, used by AlsTab.
// A "group" is a phrase of k consecutive bars (k = 1, 2, 4 or 8) played N times in a row; the tab draws its first
// pass only. Two passes are the same when every note starting in them sits at the same place in its bar with the same
// length, pitch, string and fret (so a changed fingering, a fill or a different answer bar breaks the fold), the bars
// have the same lengths, and a group never crosses a section marker (a section's name never gets hidden, and each
// section starts its own row).
import type { Bar, TabNote } from "./songGrid";

export interface FoldGroup {
  /** index of the group's first bar (real bar index) */
  first: number;
  /** bars in one pass of the phrase */
  bars: number;
  /** passes: 1 = not folded */
  reps: number;
  /** beats in one pass */
  beats: number;
}

/** what a bar plays, as a string to compare (notes starting in it, relative to its start) */
function barSignature(bar: Bar, notes: TabNote[]): string {
  const end = bar.start + bar.beats;
  const parts: string[] = [`m${bar.beats}`];
  for (const n of notes) {
    if (n.beat < bar.start) continue;
    if (n.beat >= end) break;
    parts.push(`${Math.round((n.beat - bar.start) * 16)}:${Math.round(n.dur * 16)}:${n.playedKey}:${n.string}:${n.fret}`);
  }
  return parts.join(" ");
}

const SIZES = [1, 2, 3, 4, 6, 8];

/** the bars cut into groups, in order; the notes must be sorted by beat (fretBass's order).
 *  The cut that draws the fewest bars over the whole song (2026-12-03: the first version took the phrase covering the
 *  most bars at each step, so a section marker stopping a 2-bar riff made it draw an 8-bar block ×2 instead of the riff
 *  ×2 then ×6); on a tie, fewer groups. */
export function foldBars(bars: Bar[], notes: TabNote[]): FoldGroup[] {
  // a chosen phrase that is itself made of repeats ("A A A A B B" ×3) is split into them (A ×4, B ×2, three times):
  // the block level (foldGroups) then draws A and B once under a ×3 bracket
  const out: FoldGroup[] = [];
  for (const g of foldFlat(bars, notes)) {
    if (g.bars > 1 && g.reps > 1) {
      const inner = foldBars(bars.slice(g.first, g.first + g.bars).map((b, j) => ({ ...b, index: j })), notes);
      if (inner.reduce((a, x) => a + x.bars, 0) < g.bars) {
        for (let p = 0; p < g.reps; p++)
          for (const x of inner) out.push({ ...x, first: g.first + p * g.bars + x.first });
        continue;
      }
    }
    out.push(g);
  }
  return out;
}

function foldFlat(bars: Bar[], notes: TabNote[]): FoldGroup[] {
  const sig = bars.map((b) => barSignature(b, notes));
  const n = bars.length;
  const same = (a: number, b: number, k: number) => {
    for (let j = 0; j < k; j++) if (sig[a + j] !== sig[b + j]) return false;
    return true;
  };
  // cost[i]: bars drawn from bar i to the end (+ 0.001 per group); pick[i]: the group starting there
  const cost = new Array<number>(n + 1).fill(0);
  const pick: { k: number; reps: number }[] = new Array(n);
  // a group ends before the next section (2026-12-24): a phrase crossing a marker (an intro's last bar = the fill
  // ending every 4 bars of A) was drawn half on the intro's row, half on A's, and the playhead jumped between them
  let nextSection = n;
  for (let i = n - 1; i >= 0; i--) {
    const end = nextSection;
    if (bars[i].sections.length) nextSection = i;
    let best = { k: 1, reps: 1, c: 1.001 + cost[i + 1] };
    for (const k of SIZES) {
      if (i + k > end) break;
      // every repeat count this phrase allows, within the section
      for (let reps = 2; i + reps * k <= end; reps++) {
        const at = i + (reps - 1) * k;
        if (bars[at].sections.length || !same(i, at, k)) break;
        const c = k + 0.001 + cost[i + reps * k];
        // on a tie, the longer repeat starting here
        if (c < best.c - 1e-9 || (Math.abs(c - best.c) < 1e-9 && k * reps > best.k * best.reps)) best = { k, reps, c };
      }
    }
    cost[i] = best.c;
    pick[i] = { k: best.k, reps: best.reps };
  }
  const groups: FoldGroup[] = [];
  for (let i = 0; i < n; ) {
    const { k, reps } = pick[i];
    groups.push({ first: i, bars: k, reps, beats: bars.slice(i, i + k).reduce((a, b) => a + b.beats, 0) });
    i += k * reps;
  }
  return groups;
}

/** where a real bar is drawn: its group, the bar of the drawn pass, and which pass (1-based) */
export function foldedPlace(groups: FoldGroup[], barIndex: number): { group: number; drawn: number; pass: number } | undefined {
  let lo = 0, hi = groups.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const g = groups[mid];
    if (barIndex < g.first) hi = mid - 1;
    else if (barIndex >= g.first + g.bars * g.reps) lo = mid + 1;
    else {
      const off = barIndex - g.first;
      return { group: mid, drawn: g.first + (off % g.bars), pass: Math.floor(off / g.bars) + 1 };
    }
  }
  return undefined;
}

/** the same note in the other passes of its group (an edit on the drawn pass applies to all of them) */
export function repeatsOf(groups: FoldGroup[], bars: Bar[], notes: TabNote[], i: number): number[] {
  const n = notes[i];
  const bar = bars.find((b) => n.beat >= b.start && n.beat < b.start + b.beats);
  const place = bar ? foldedPlace(groups, bar.index) : undefined;
  if (!place) return [i];
  const g = groups[place.group];
  if (g.reps < 2) return [i];
  const out: number[] = [];
  for (let p = 0; p < g.reps; p++) {
    const beat = n.beat + (p - (place.pass - 1)) * g.beats;
    const j = notes.findIndex((m) => Math.abs(m.beat - beat) < 1e-6 && m.playedKey === n.playedKey && m.string === n.string);
    if (j >= 0) out.push(j);
  }
  return out.length ? out : [i];
}

// ---------- second level (2026-12-03): a block of groups repeated as a whole ----------
// e.g. "riff A ×4, then riff B ×2" played 3 times: drawn once, under a bracket marked ×3.

export interface OuterFold {
  /** index of the block's first group */
  firstGroup: number;
  /** groups in one pass of the block */
  groups: number;
  /** passes: 1 = not folded */
  reps: number;
  /** real bars in one pass of the block (each group's bars × its reps) */
  passBars: number;
}

/** a group as a string to compare: its phrase length, its repeats, what its bars play */
function groupSignature(g: FoldGroup, sig: string[]): string {
  return `${g.bars}x${g.reps}|${sig.slice(g.first, g.first + g.bars).join("/")}`;
}

/** the groups cut into blocks repeated as a whole (2 to 6 groups a block) */
export function foldGroups(groups: FoldGroup[], bars: Bar[], notes: TabNote[]): OuterFold[] {
  const sig = bars.map((b) => barSignature(b, notes));
  const gs = groups.map((g) => groupSignature(g, sig));
  const span = (from: number, m: number) => groups.slice(from, from + m).reduce((a, g) => a + g.bars * g.reps, 0);
  const out: OuterFold[] = [];
  let i = 0;
  while (i < groups.length) {
    let best = { m: 1, reps: 1 };
    for (let m = 2; m <= 6; m++) {
      if (i + 2 * m > groups.length) break;
      let reps = 1;
      const same = (at: number) => { for (let j = 0; j < m; j++) if (gs[i + j] !== gs[at + j]) return false; return true; };
      // the next pass: same groups, and no section marker on its first bar
      while (i + (reps + 1) * m <= groups.length && !bars[groups[i + reps * m].first].sections.length && same(i + reps * m)) reps++;
      if (reps > 1 && span(i, m) * reps > span(i, best.m) * best.reps) best = { m, reps };
    }
    out.push({ firstGroup: i, groups: best.m, reps: best.reps, passBars: span(i, best.m) });
    i += best.m * best.reps;
  }
  return out;
}

export interface FoldPlace {
  /** the bar drawn for it */
  drawn: number;
  /** its group (index in groups) and pass in that group */
  group: number;
  pass: number;
  /** its block (index in outers) and pass in that block */
  outer: number;
  outerPass: number;
}

/** where a real bar is drawn, through both levels */
export function foldPlace(groups: FoldGroup[], outers: OuterFold[], barIndex: number): FoldPlace | undefined {
  for (let o = 0; o < outers.length; o++) {
    const ob = outers[o];
    const first = groups[ob.firstGroup].first;
    if (barIndex < first || barIndex >= first + ob.passBars * ob.reps) continue;
    const off = barIndex - first;
    const inner = foldedPlace(groups, first + (off % ob.passBars));
    if (!inner) return undefined;
    return { drawn: inner.drawn, group: inner.group, pass: inner.pass, outer: o, outerPass: Math.floor(off / ob.passBars) + 1 };
  }
  return undefined;
}

/** the same note in every bar drawn as its bar (both levels): an edit of the drawn note applies to all of them */
export function repeatsOfFold(groups: FoldGroup[], outers: OuterFold[], bars: Bar[], notes: TabNote[], i: number): number[] {
  const n = notes[i];
  const bar = bars.find((b) => n.beat >= b.start && n.beat < b.start + b.beats);
  const p = bar ? foldPlace(groups, outers, bar.index) : undefined;
  if (!bar || !p) return [i];
  const out: number[] = [];
  for (const c of bars) {
    if (foldPlace(groups, outers, c.index)?.drawn !== p.drawn) continue;
    const beat = c.start + (n.beat - bar.start);
    const j = notes.findIndex((m) => Math.abs(m.beat - beat) < 1e-6 && m.playedKey === n.playedKey && m.string === n.string);
    if (j >= 0) out.push(j);
  }
  return out.length ? out : [i];
}
