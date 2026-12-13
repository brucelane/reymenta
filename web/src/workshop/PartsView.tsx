// Every musician's part on the phone (2026-12-03, the user's choices: the Workshop only, landscape, the switches in a
// menu): Bass, Drums, Guitar 1/2 (standard or drop D), Keys 1/2 (piano roll), whichever the track has (its tab's
// song.tracks: tabbass, tabdrums or tabbd/tabsn..., tabgtr/tabgtr2, tabsynth/taborgan). Repeats folded ×N
// (core/tabFold), the playhead from the Workshop's own Strudel when it plays (`clock`), else from the Acer's song when
// the audience server answers and plays this track (GET /api/tabclock, polled every second). A port of the WebApp's
// Track pane views (AlsTab, DrumTab, LaneTab) to one lane renderer; the models are the WebApp's (src/core, synced).
import { useEffect, useMemo, useRef, useState } from 'react';
import { computeBars, fretTabData, noteName, type TabNote, type TuningName, STRING_NAMES } from '../../../src/core/songGrid';
import { foldBars, foldGroups, foldPlace, type FoldGroup, type OuterFold } from '../../../src/core/tabFold';
import { drumFoldNotes, drumHits, drumLevel, drumRows } from '../../../src/core/drumTab';
import { fretGuitar, GUITAR_STRING_NAMES, type GuitarTuning } from '../../../src/core/guitarTab';
import type { ClockAt } from '../TabView';
import type { TabClockMsg } from '../../../src/room/protocol';
import type { WTab } from './tabEdit';
import type { Lang } from '../i18n';

export type Part = 'bass' | 'drums' | 'gtr1' | 'gtr2' | 'keys1' | 'keys2';
const TRACK: Record<Exclude<Part, 'bass' | 'drums'>, string> = { gtr1: 'tabgtr', gtr2: 'tabgtr2', keys1: 'tabsynth', keys2: 'taborgan' };
const LABEL: Record<Lang, Record<Part, string>> = {
  fr: { bass: 'Basse', drums: 'Batterie', gtr1: 'Guitare 1', gtr2: 'Guitare 2', keys1: 'Synthé 1', keys2: 'Synthé 2' },
  en: { bass: 'Bass', drums: 'Drums', gtr1: 'Guitar 1', gtr2: 'Guitar 2', keys1: 'Synth 1', keys2: 'Synth 2' },
};
const TXT = {
  fr: {
    part: 'Partie', fold: 'Replier les répétitions', follow: 'suit la musique du PC', none: 'Pas de notes pour cette partie.', tuning: 'Accordage',
    loop: 'Boucle', loopOff: 'Boucle : non', size: 'Taille', sizeAuto: 'Taille : auto', bars: (n: number) => (n > 1 ? `${n} mesures par ligne` : '1 mesure par ligne'),
    tap: 'Touchez une mesure pour y aller', noPatch: 'Pas de patch Strudel pour jouer ce morceau',
  },
  en: {
    part: 'Part', fold: 'Fold repeats', follow: 'following the PC\'s song', none: 'No notes for this part.', tuning: 'Tuning',
    loop: 'Loop', loopOff: 'Loop: off', size: 'Size', sizeAuto: 'Size: auto', bars: (n: number) => (n > 1 ? `${n} bars a row` : '1 bar a row'),
    tap: 'Tap a bar to go there', noPatch: 'No Strudel patch to play this track',
  },
};
type Engine = typeof import('./strudelEngine');
interface Section { name: string; from: number; bars: number }
const FINGER_COLORS = ['#ffffff', '#ff6b6b', '#4dff9a', '#6fa8ff', '#ffe04d'];
const PXB = 40;

interface Lane { label: string; strong?: boolean }
interface Item { beat: number; dur: number; lane: number; text: string; block?: boolean; color?: string; cls?: string }

/** the Acer's song position (the audience server's /api/tabclock), while it plays this folder */
function useRemoteClock(folder: string, sources: string[], local: boolean): ClockAt | undefined {
  const [clock, setClock] = useState<ClockAt | undefined>();
  useEffect(() => {
    const base = sources.find((s) => !/^https:\/\/assets\./.test(s));
    if (!base || local) { setClock(undefined); return; }
    const url = base.replace(/api\/library\/$/, 'api/tabclock');
    let stop = false;
    const tick = async () => {
      try {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 1500);
        const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
        clearTimeout(t);
        const msg = (await r.json()) as TabClockMsg | null;
        if (!stop) setClock(msg && msg.t === 'clock' && msg.f === folder && msg.p === 1 ? { msg, at: performance.now() } : undefined);
      } catch { if (!stop) setClock(undefined); }
    };
    void tick();
    const id = setInterval(tick, 1000);
    return () => { stop = true; clearInterval(id); };
  }, [folder, sources.join('|'), local]);
  return clock;
}

export function PartsView({ lang, folder, tab, clock, sources, code, only, roll = false }: {
  lang: Lang; folder: string; tab: WTab; clock?: ClockAt; sources: string[];
  /** the track's Strudel patch: a tap on a bar plays it from there, a section can loop (2026-12-05) */
  code?: string;
  /** only these parts (the track screen's role tabs, 2026-12-13): several = buttons instead of the list */
  only?: Part[];
  /** a pitched part drawn as a piano roll (the bass player's "Piano roll" tab) */
  roll?: boolean;
}) {
  const L = LABEL[lang], T = TXT[lang];
  const song = tab.song;
  const hits = useMemo(() => drumHits(song), [song]);
  const parts = useMemo<Part[]>(() => {
    const out: Part[] = [];
    if (song.tracks.tabbass?.length) out.push('bass');
    if (hits.length) out.push('drums');
    for (const p of ['gtr1', 'gtr2', 'keys1', 'keys2'] as const) if (song.tracks[TRACK[p]]?.length) out.push(p);
    return only ? out.filter((p) => only.includes(p)) : out;
  }, [song, hits, only?.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = `ws:part:${folder}`;
  const [chosen, setChosen] = useState<Part>(() => { try { return (localStorage.getItem(key) as Part) || 'bass'; } catch { return 'bass'; } });
  const part: Part = parts.includes(chosen) ? chosen : parts[0] ?? 'bass';
  const choose = (p: Part) => { setChosen(p); try { localStorage.setItem(key, p); } catch { /* blocked */ } };
  const [gTuning, setGTuning] = useState<GuitarTuning>('EADGBE');
  const [fold, setFold] = useState(true);
  // landscape: 4 bars a row; portrait: 2
  const [wide, setWide] = useState(() => matchMedia('(orientation: landscape)').matches);
  useEffect(() => {
    const m = matchMedia('(orientation: landscape)');
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  // the size (2026-12-05, like the WebApp's Track pane zoom): fewer bars a row = everything bigger (the rows fill the
  // width); 0 = auto (4 in landscape, 2 in portrait), kept in this browser
  const [size, setSize] = useState<number>(() => { try { return Number(localStorage.getItem('ws:partsSize')) || 0; } catch { return 0; } });
  const chooseSize = (n: number) => { setSize(n); try { localStorage.setItem('ws:partsSize', String(n)); } catch { /* blocked */ } };
  const perRow = size || (wide ? 4 : 2);

  // the Workshop's engine, loaded once the track has a patch (lazy chunk): a tap plays from a bar, a section loops,
  // and its clock moves the playhead even when the Strudel section is closed
  const engRef = useRef<Engine | null>(null);
  const [loop, setLoop] = useState<{ from: number; bars: number } | null>(null);
  const [engClock, setEngClock] = useState<ClockAt | undefined>();
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!code) return;
    let alive = true;
    void import('./strudelEngine').then((m) => { if (alive) { engRef.current = m; setLoop(m.loopSection()); } });
    return () => { alive = false; };
  }, [!!code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const id = window.setInterval(() => {
      const m = engRef.current;
      if (!m) return;
      const s = m.engineState();
      setEngClock(s.playing && s.owner === 'patch' ? { msg: { t: 'clock', f: folder, p: 1, c: m.cycle(), s: s.cps }, at: performance.now() } : undefined);
    }, 250);
    return () => window.clearInterval(id);
  }, [folder]);
  /** runs an engine action from the tap itself (the audio resumed first, before any await) */
  const withEngine = (f: (m: Engine) => Promise<void>) => {
    const m = engRef.current;
    if (!m || !code) { setErr(T.noPatch); return; }
    m.resumeAudio();
    setErr('');
    void f(m).catch((e) => setErr((e as Error)?.message ?? String(e)));
  };
  const tapBar = (index: number) => withEngine(async (m) => {
    if (m.loopSection()) { await m.setLoopSection(null); setLoop(null); }
    const s = m.engineState();
    if (s.playing && s.owner === 'patch') await m.seek(index);
    else await m.play(code!, index, 'patch');
  });
  const chooseLoop = (sec: Section | null) => withEngine(async (m) => {
    const next = sec ? { from: sec.from, bars: sec.bars } : null;
    await m.setLoopSection(next);
    setLoop(next);
    const s = m.engineState();
    if (next && !(s.playing && s.owner === 'patch')) await m.play(code!, next.from, 'patch');
  });

  const bars = useMemo(() => computeBars(song), [song]);
  // the sections (a bar with a section name starts one, it lasts until the next)
  const sections = useMemo<Section[]>(() => {
    const starts = bars.filter((b) => b.sections.length > 0);
    return starts.map((b, i) => ({ name: b.sections.join(' · '), from: b.index, bars: (starts[i + 1]?.index ?? bars.length) - b.index }));
  }, [bars]);
  // lanes, items and what the fold compares, per part
  const view = useMemo<{ lanes: Lane[]; items: Item[]; foldNotes: TabNote[]; gap: number } | null>(() => {
    if (part === 'drums') {
      const rows = drumRows(hits);
      const idx = new Map(rows.map((r, i) => [r.piece, i]));
      const items: Item[] = hits.map((h) => {
        const lvl = drumLevel(h.vel), row = rows[idx.get(h.piece)!];
        const sym = row.cymbal ? 'x' : 'o';
        return { beat: h.beat, dur: 0.25, lane: idx.get(h.piece)!, text: lvl === 0 ? `(${sym})` : sym, cls: lvl === 0 ? 'pv-ghost' : lvl === 2 ? 'pv-accent' : '' };
      });
      return { lanes: rows.map((r) => ({ label: r.label })), items, foldNotes: drumFoldNotes(hits), gap: 13 };
    }
    if (part === 'gtr1' || part === 'gtr2') {
      const f = fretGuitar(song.tracks[TRACK[part]] ?? [], gTuning);
      const names = GUITAR_STRING_NAMES[gTuning];
      return {
        lanes: names.map((_, i) => ({ label: names[names.length - 1 - i] })),
        items: f.map((n) => ({ beat: n.beat, dur: n.dur, lane: names.length - 1 - n.string, text: String(n.fret), color: FINGER_COLORS[n.finger] })),
        foldNotes: f, gap: 13,
      };
    }
    if (part === 'keys1' || part === 'keys2' || roll) {
      const notes = (part === 'bass' ? song.tracks.tabbass : song.tracks[TRACK[part as 'keys1']]) ?? [];
      if (!notes.length) return null;
      const hi = Math.max(...notes.map((n) => n.key)), lo = Math.min(...notes.map((n) => n.key));
      const lanes: Lane[] = Array.from({ length: hi - lo + 1 }, (_, i) => ({ label: (hi - i) % 12 === 0 || hi - lo < 14 ? noteName(hi - i) : '', strong: (hi - i) % 12 === 0 }));
      const items: Item[] = notes.map((n) => ({ beat: n.beat, dur: n.dur, lane: hi - n.key, text: noteName(n.key).replace(/-?\d+$/, ''), block: true }));
      const foldNotes = notes.map((n) => ({ beat: n.beat, dur: n.dur, key: n.key, playedKey: n.key, string: n.key, fret: 0, finger: 0, fingerOverridden: false, stringOverridden: false })) as TabNote[];
      return { lanes, items, foldNotes, gap: hi - lo > 24 ? 6 : 8 };
    }
    // the bass: the tab's own fingering (its tuning and edits)
    const tuning = (tab.tuning as TuningName) ?? 'EADG';
    // with the octave shift the WebApp saved (absent = its auto fit)
    const f = fretTabData({ song, tuning, overrides: tab.overrides ?? {}, octave: (tab as { octave?: number }).octave, stretch5: (tab as { stretch5?: boolean }).stretch5 });
    const names = STRING_NAMES[tuning];
    return {
      lanes: [3, 2, 1, 0].map((s) => ({ label: names[s] })),
      items: f.map((n) => ({ beat: n.beat, dur: n.dur, lane: 3 - n.string, text: String(n.fret), color: FINGER_COLORS[n.finger] })),
      foldNotes: f, gap: 15,
    };
  }, [part, hits, song, gTuning, tab, roll]);

  const groups = useMemo<FoldGroup[]>(() => (!view ? [] : fold ? foldBars(bars, view.foldNotes) : bars.map((b) => ({ first: b.index, bars: 1, reps: 1, beats: b.beats }))), [fold, bars, view]);
  const outers = useMemo<OuterFold[]>(() => (!view ? [] : fold ? foldGroups(groups, bars, view.foldNotes) : groups.map((g, i) => ({ firstGroup: i, groups: 1, reps: 1, passBars: g.bars * g.reps }))), [fold, groups, bars, view]);
  const drawn = useMemo(() => outers.flatMap((o, oi) => groups.slice(o.firstGroup, o.firstGroup + o.groups).flatMap((g, gk) =>
    bars.slice(g.first, g.first + g.bars).map((bar, k) => ({ bar, gi: o.firstGroup + gk, last: k === g.bars - 1, oi, outerLast: gk === o.groups - 1 && k === g.bars - 1 })))), [outers, groups, bars]);
  const rows = useMemo(() => { const out: (typeof drawn)[] = []; for (let i = 0; i < drawn.length; i += perRow) out.push(drawn.slice(i, i + perRow)); return out; }, [drawn, perRow]);

  // the playhead: the Workshop's Strudel, else the PC's song
  const remote = useRemoteClock(folder, sources, (!!clock && clock.msg.p === 1) || !!engClock);
  const active = clock && clock.msg.p === 1 ? clock : engClock ?? remote;
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) return;
    let raf = 0, last = 0;
    const tick = (t: number) => { if (t - last > 50) { last = t; setNow(t); } raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);
  const cb = song.cycleBeats ?? 4;
  const beat = active ? Math.max(0, active.msg.c + ((now - active.at) / 1000) * active.msg.s) * cb : -1;
  const curBar = beat >= 0 ? bars.find((b) => beat >= b.start && beat < b.start + b.beats) : undefined;
  const place = curBar ? foldPlace(groups, outers, curBar.index) : undefined;
  const curRow = place ? Math.floor(drawn.findIndex((d) => d.bar.index === place.drawn) / perRow) : -1;
  const rowRefs = useRef<(SVGSVGElement | null)[]>([]);
  // the page follows the playing row only while the player is looking at the tab (2026-12-07: in the online Jam, each
  // row change pulled the page back up to the tab while buttons below it were being used): it scrolls only when the
  // row that was playing is still on screen (at the start: the new row is), so a player scrolled away stays there
  const seen = useRef(new Map<Element, number>());
  const io = useMemo(() => (typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((es) => {
    for (const e of es) seen.current.set(e.target, e.intersectionRatio);
  }, { threshold: [0, 0.5, 1] })), []);
  useEffect(() => () => io?.disconnect(), [io]);
  // (React calls a ref with null then the element on every render, 20 times a second while playing: a null is ignored,
  // so a row stays observed and keeps its visibility)
  const observe = (i: number) => (el: SVGSVGElement | null) => {
    const old = rowRefs.current[i];
    if (!el || el === old) return;
    if (old) { io?.unobserve(old); seen.current.delete(old); }
    rowRefs.current[i] = el;
    io?.observe(el);
  };
  const prevRow = useRef(-1);
  useEffect(() => {
    const was = prevRow.current;
    prevRow.current = curRow;
    const el = rowRefs.current[curRow];
    if (!el) return;
    const ref = was >= 0 ? rowRefs.current[was] : el;
    const onScreen = !io || (ref ? (seen.current.get(ref) ?? 0) >= 0.5 : false);
    if (onScreen) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [curRow, io]);

  if (!parts.length) return <p className="ws-dim">{T.none}</p>;
  const G = view?.gap ?? 13, LEFT = 30, TOP = 24;
  const laneY = (l: number) => TOP + l * G;
  const bottom = laneY(Math.max(0, (view?.lanes.length ?? 1) - 1));
  const hasOuter = outers.some((o) => o.reps > 1);
  const H = bottom + 14 + (hasOuter ? 16 : 0);
  const full = Math.max(...rows.map((r) => LEFT + r.reduce((a, d) => a + d.bar.beats, 0) * PXB + 4), LEFT + 4 * PXB);

  return (
    <div className="pv">
      <div className="pv-bar">
        {only ? (parts.length > 1 && (
          <span className="ws-seg">
            {parts.map((p) => <button key={p} className={p === part ? 'on' : ''} onClick={() => choose(p)}>{L[p]}</button>)}
          </span>
        )) : (
          <select value={part} onChange={(e) => choose(e.target.value as Part)} aria-label={T.part}>
            {parts.map((p) => <option key={p} value={p}>{L[p]}</option>)}
          </select>
        )}
        {(part === 'gtr1' || part === 'gtr2') && (
          <select value={gTuning} onChange={(e) => setGTuning(e.target.value as GuitarTuning)} aria-label={T.tuning}>
            <option value="EADGBE">E A D G B E</option>
            <option value="DADGBE">D A D G B E (drop D)</option>
          </select>
        )}
        <label className="pv-check"><input type="checkbox" checked={fold} onChange={(e) => setFold(e.target.checked)} /> {T.fold}</label>
        {code && sections.length > 0 && (
          <select
            value={loop ? String(loop.from) : ''}
            onChange={(e) => chooseLoop(e.target.value === '' ? null : sections.find((s) => String(s.from) === e.target.value) ?? null)}
            aria-label={T.loop}
          >
            <option value="">{T.loopOff}</option>
            {sections.map((s) => <option key={s.from} value={s.from}>{`${T.loop} : ${s.name} (${s.from + 1}–${s.from + s.bars})`}</option>)}
          </select>
        )}
        <select value={size} onChange={(e) => chooseSize(Number(e.target.value))} aria-label={T.size}>
          <option value={0}>{T.sizeAuto}</option>
          {[3, 2, 1].map((n) => <option key={n} value={n}>{T.bars(n)}</option>)}
        </select>
        {!clock && !engClock && remote && <span className="pv-follow">● {T.follow}</span>}
      </div>
      {code && <p className="pv-hint">{T.tap}</p>}
      {err && <p className="pv-err">{err}</p>}
      {!view ? <p className="ws-dim">{T.none}</p> : (
        <div className="pv-sheet">
          {rows.map((row, ri) => {
            const xs: number[] = [];
            let acc = LEFT;
            for (const d of row) { xs.push(acc); acc += d.bar.beats * PXB; }
            return (
              <svg key={ri} ref={observe(ri)} className="pv-row" viewBox={`0 0 ${acc + 4} ${H}`} style={{ width: `${((acc + 4) / full) * 100}%` }}>
                {row.map(({ bar, gi, last, oi, outerLast }, k) => {
                  const bx = xs[k], g = groups[gi], ob = outers[oi];
                  const rep = last && g.reps > 1 ? (place?.group === gi ? `${place.pass}/${g.reps}` : `×${g.reps}`) : '';
                  const outer = outerLast && ob.reps > 1 ? (place?.outer === oi ? `${place.outerPass}/${ob.reps}` : `×${ob.reps}`) : '';
                  const by = bottom + 10;
                  return (
                    <g key={bar.index} onClick={code ? () => tapBar(bar.index) : undefined} className={code ? 'pv-tap' : undefined}>
                      <rect x={bx} y={TOP - 7} width={bar.beats * PXB} height={bottom - TOP + 14}
                        className={place?.drawn === bar.index ? 'pv-cur' : loop && bar.index >= loop.from && bar.index < loop.from + loop.bars ? 'pv-loop' : 'pv-bg'} />
                      <text x={bx + 2} y={11} className="pv-num">{bar.index + 1}</text>
                      {bar.sections.length > 0 && <text x={bx + 22} y={11} className="pv-sec">{bar.sections.join(' · ')}</text>}
                      {rep && <text x={bx + bar.beats * PXB - 3} y={11} className="pv-rep">{rep}</text>}
                      <line x1={bx} x2={bx} y1={TOP - 4} y2={bottom + 4} className={g.reps > 1 && bar.index === g.first ? 'pv-line pv-repline' : 'pv-line'} />
                      {last && g.reps > 1 && <line x1={bx + bar.beats * PXB - 2} x2={bx + bar.beats * PXB - 2} y1={TOP - 4} y2={bottom + 4} className="pv-line pv-repline" />}
                      {ob.reps > 1 && <line x1={bx} x2={bx + bar.beats * PXB} y1={by} y2={by} className="pv-outer" />}
                      {outer && <text x={bx + bar.beats * PXB - 4} y={by + 12} className="pv-outertext">{outer}</text>}
                    </g>
                  );
                })}
                {view.lanes.map((l, i) => (
                  <g key={i}>
                    <line x1={LEFT} x2={acc} y1={laneY(i)} y2={laneY(i)} className={l.strong ? 'pv-lane strong' : 'pv-lane'} />
                    {l.label && <text x={2} y={laneY(i) + 4} className="pv-lanename">{l.label}</text>}
                  </g>
                ))}
                {row.map(({ bar }, k) => {
                  const bx = xs[k], end = bar.start + bar.beats;
                  return (
                    <g key={`n${bar.index}`}>
                      {view.items.map((it, i) => {
                        const itEnd = it.beat + it.dur;
                        if (itEnd <= bar.start || it.beat >= end) return null;
                        const starts = it.beat >= bar.start;
                        const x0 = bx + (Math.max(it.beat, bar.start) - bar.start) * PXB, x1 = bx + (Math.min(itEnd, end) - bar.start) * PXB;
                        const y = laneY(it.lane);
                        if (it.block) return (
                          <g key={i}>
                            <rect x={x0 + 0.5} y={y - G / 2 + 0.5} width={Math.max(2, x1 - x0 - 1)} height={Math.max(2, G - 1)} rx={1.5} className="pv-block" />
                            {starts && x1 - x0 > 14 && <text x={x0 + 2} y={y + 3} className="pv-blocktext">{it.text}</text>}
                          </g>
                        );
                        return starts ? <text key={i} x={x0 + PXB / 8 + 2} y={y + 4} className={`pv-note ${it.cls ?? ''}`} style={it.color ? { fill: it.color } : undefined}>{it.text}</text> : null;
                      })}
                      {place?.drawn === bar.index && curBar && (
                        <line x1={bx + (beat - curBar.start) * PXB} x2={bx + (beat - curBar.start) * PXB} y1={TOP - 8} y2={bottom + 8} className="pv-playhead" />
                      )}
                    </g>
                  );
                })}
              </svg>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default PartsView;
