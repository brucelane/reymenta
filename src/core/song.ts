// Shared with Reymenta (2026-12-16): this file is the source, Reymenta's src/core/song.ts a copy (its `pnpm sync-core`).
// Section names default to English; Reymenta passes its own language on every call.
// A song (2026-12-13, the user: "if Live isn't running or the organiser hasn't opened the jam, a user can build a
// song, save it in a setlist"): sections (Intro, Verse, Chorus...), each a riff of 1-4 bars (bass tab, keys, drums:
// riff.ts) played ×N. Tempo, tuning, keys sound and drum machine are the song's. Kept in the library as
// `songs: {<folder>: Song}` next to the track it writes (saveSong in library.ts): the whole song flattened into one
// long riff gives the bass tab, the drum tab and the Strudel patch (riffCode). Pure functions: test/song.test.ts.
import { STEPS, KEYS_SOUNDS, newRiff, riffCode, validateRiff, type Riff, type RiffNote } from './riff';
import type { TuningName } from './songGrid';
import type { DrumBar, DrumVoice } from './drumGrid';

export const MAX_SECTION_BARS = 4;
export const MAX_SECTIONS = 16;
export const MAX_TIMES = 16;
export const MAX_SONG_BARS = 256;
/** names offered for a new section, in order (FR/EN) */
export const SECTION_NAMES = {
  fr: ['Intro', 'Couplet', 'Refrain', 'Couplet 2', 'Refrain 2', 'Pont', 'Solo', 'Refrain 3', 'Outro'],
  en: ['Intro', 'Verse', 'Chorus', 'Verse 2', 'Chorus 2', 'Bridge', 'Solo', 'Chorus 3', 'Outro'],
};

export interface SongSection { name: string; times: number; riff: Riff }
export interface Song {
  version: 1;
  title: string;
  bpm: number;
  tuning: TuningName;
  keysSound: string;
  kit: string;
  sections: SongSection[];
}

const sectionRiff = (s: Pick<Song, 'bpm' | 'tuning' | 'keysSound' | 'kit'>): Riff => {
  const r = newRiff({ bpm: s.bpm, tuning: s.tuning });
  return { ...r, keysSound: s.keysSound, drums: { ...r.drums, kit: s.kit } };
};

export function newSong(o: { title?: string; bpm?: number; lang?: 'fr' | 'en' } = {}): Song {
  const base = { bpm: o.bpm ?? 100, tuning: 'EADG' as TuningName, keysSound: 'triangle', kit: newRiff().drums.kit };
  return { version: 1, title: o.title ?? '', ...base, sections: [{ name: SECTION_NAMES[o.lang ?? 'en'][0], times: 2, riff: sectionRiff(base) }] };
}

/** bars of the whole song (each section's bars × its times) */
export const songBars = (s: Song) => s.sections.reduce((n, x) => n + x.riff.bars * x.times, 0);

/** where each section starts and ends, in bars from the song's start */
export function sectionSpans(s: Song): Array<{ from: number; to: number }> {
  let at = 0;
  return s.sections.map((x) => { const from = at; at += x.riff.bars * x.times; return { from, to: at }; });
}

/** the section playing at bar `bar` (0-based; the song loops), and the bar inside its riff */
export function sectionAt(s: Song, bar: number): { index: number; bar: number } | undefined {
  const total = songBars(s);
  if (!total || bar < 0) return undefined;
  const b = Math.floor(bar) % total;
  const spans = sectionSpans(s);
  const index = spans.findIndex((x) => b >= x.from && b < x.to);
  return index < 0 ? undefined : { index, bar: (b - spans[index].from) % s.sections[index].riff.bars };
}

/** a section's riff with the song's tempo, tuning, keys sound and kit (what its editor shows) */
export const sectionView = (s: Song, i: number): Riff => {
  const r = s.sections[i].riff;
  return { ...r, bpm: s.bpm, tuning: s.tuning, keysSound: s.keysSound, drums: { ...r.drums, kit: s.kit } };
};

/** a section's riff edited: its notes kept, the song-wide settings (keys sound, kit, tuning) taken from it */
export function setSectionRiff(s: Song, i: number, r: Riff): Song {
  if (!s.sections[i]) return s;
  const riff = r.bars > MAX_SECTION_BARS ? s.sections[i].riff : r;
  return {
    ...s, tuning: r.tuning, keysSound: r.keysSound, kit: r.drums.kit,
    sections: s.sections.map((x, k) => (k === i ? { ...x, riff } : x)),
  };
}

export function addSection(s: Song, lang: 'fr' | 'en' = 'en'): Song {
  if (s.sections.length >= MAX_SECTIONS) return s;
  const names = SECTION_NAMES[lang];
  const used = new Set(s.sections.map((x) => x.name));
  const name = names.find((n) => !used.has(n)) ?? `${names[1]} ${s.sections.length + 1}`;
  // the drum rows of the last section kept (the same kit's lines), no notes
  const last = s.sections[s.sections.length - 1]?.riff;
  const riff = sectionRiff(s);
  if (last) riff.drums = { ...riff.drums, rows: [...last.drums.rows] };
  return { ...s, sections: [...s.sections, { name, times: 2, riff }] };
}

export function duplicateSection(s: Song, i: number): Song {
  const x = s.sections[i];
  if (!x || s.sections.length >= MAX_SECTIONS) return s;
  const copy = { ...x, name: `${x.name} ²`.slice(0, 40), riff: JSON.parse(JSON.stringify(x.riff)) as Riff };
  return { ...s, sections: [...s.sections.slice(0, i + 1), copy, ...s.sections.slice(i + 1)] };
}

export const removeSection = (s: Song, i: number): Song =>
  s.sections.length <= 1 ? s : { ...s, sections: s.sections.filter((_, k) => k !== i) };

export function moveSection(s: Song, i: number, by: -1 | 1): Song {
  const to = i + by;
  if (i < 0 || to < 0 || i >= s.sections.length || to >= s.sections.length) return s;
  const list = [...s.sections];
  [list[i], list[to]] = [list[to], list[i]];
  return { ...s, sections: list };
}

export const setSection = (s: Song, i: number, change: Partial<Pick<SongSection, 'name' | 'times'>>): Song => ({
  ...s,
  sections: s.sections.map((x, k) => (k === i ? {
    ...x,
    ...(change.name !== undefined ? { name: change.name.replace(/[\r\n]+/g, ' ').slice(0, 40) } : {}),
    ...(change.times !== undefined ? { times: Math.min(MAX_TIMES, Math.max(1, Math.round(change.times))) } : {}),
  } : x)),
});

/**
 * A riff as a song (2026-12-13, the Riff screen merged into the Song tab): cut into sections of up to 4 bars, each
 * played once; a riff of 1-4 bars is one section, "Riff".
 */
export function songFromRiff(r: Riff, title: string, lang: 'fr' | 'en' = 'en'): Song {
  const names = SECTION_NAMES[lang];
  const sections: SongSection[] = [];
  for (let from = 0; from < r.bars && sections.length < MAX_SECTIONS; from += MAX_SECTION_BARS) {
    const bars = Math.min(MAX_SECTION_BARS, r.bars - from);
    const a = from * STEPS, b = (from + bars) * STEPS;
    const cut = (l: RiffNote[]) => l.filter((n) => n.step >= a && n.step < b).map((n) => ({ ...n, step: n.step - a, len: Math.min(n.len, b - n.step) }));
    sections.push({
      name: r.bars <= MAX_SECTION_BARS ? 'Riff' : names[sections.length] ?? `${names[1]} ${sections.length + 1}`,
      times: 1,
      riff: { ...r, bars, bass: cut(r.bass), keys: cut(r.keys), drums: { ...r.drums, bars: r.drums.bars.slice(from, from + bars) } },
    });
  }
  return { version: 1, title: title.slice(0, 120), bpm: r.bpm, tuning: r.tuning, keysSound: r.keysSound, kit: r.drums.kit, sections };
}

/** The whole song as one riff (every section's bars × its times, in order), capped at MAX_SONG_BARS. */
export function flattenSong(s: Song): Riff {
  const bass: RiffNote[] = [], keys: RiffNote[] = [], bars: DrumBar[] = [];
  const rows = new Set<DrumVoice>();
  let at = 0;
  for (const x of s.sections) {
    x.riff.drums.rows.forEach((v) => rows.add(v));
    for (let k = 0; k < x.times && at + x.riff.bars <= MAX_SONG_BARS; k++) {
      const shift = at * STEPS;
      for (const n of x.riff.bass) bass.push({ ...n, step: n.step + shift });
      for (const n of x.riff.keys) keys.push({ ...n, step: n.step + shift });
      for (let b = 0; b < x.riff.bars; b++) bars.push(x.riff.drums.bars[b] ?? { steps: STEPS, hits: {} });
      at += x.riff.bars;
    }
  }
  return {
    version: 1, bpm: s.bpm, bars: Math.max(1, at), tuning: s.tuning, bass, keys, keysSound: s.keysSound,
    drums: { kit: s.kit, rows: [...rows], bars: bars.length ? bars : [{ steps: STEPS, hits: {} }] },
  };
}

/** The song as a Strudel patch: its sections listed in a comment, then the flattened riff's code. */
export function songCode(s: Song): string {
  const title = s.title.trim() || 'song';
  const spans = sectionSpans(s);
  const list = s.sections.map((x, i) => `//   ${x.name} ×${x.times}: bars ${spans[i].from + 1}-${spans[i].to}`).join('\n');
  return `// sections:\n${list}\n${riffCode(flattenSong(s), title)}`;
}

/** The song's sections as the bass tab's locators: [{name, beat}] (4 beats a bar). */
export const songLocators = (s: Song) => sectionSpans(s).map((x, i) => ({ name: s.sections[i].name, beat: x.from * 4 }));

// ---------------------------------------------------------------- validation (library files are untrusted)

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ').slice(0, max) : '');

export function validateSong(raw: unknown): Song | string {
  if (!obj(raw) || raw.version !== 1) return 'not a song';
  if (!Array.isArray(raw.sections) || !raw.sections.length || raw.sections.length > MAX_SECTIONS) return 'bad sections';
  const sections: SongSection[] = [];
  for (const x of raw.sections) {
    if (!obj(x)) return 'bad section';
    const riff = validateRiff(x.riff);
    if (typeof riff === 'string') return riff;
    if (riff.bars > MAX_SECTION_BARS) return 'section too long';
    const times = typeof x.times === 'number' && Number.isInteger(x.times) && x.times >= 1 && x.times <= MAX_TIMES ? x.times : 1;
    sections.push({ name: line(x.name, 40) || 'Section', times, riff });
  }
  const bpm = typeof raw.bpm === 'number' && raw.bpm >= 20 && raw.bpm <= 300 ? raw.bpm : 100;
  return {
    version: 1, title: line(raw.title, 120), bpm,
    tuning: raw.tuning === 'DADG' ? 'DADG' : 'EADG',
    keysSound: typeof raw.keysSound === 'string' && KEYS_SOUNDS.includes(raw.keysSound) ? raw.keysSound : 'triangle',
    kit: typeof raw.kit === 'string' && /^[\w-]{1,40}$/.test(raw.kit) ? raw.kit : newRiff().drums.kit,
    sections,
  };
}
