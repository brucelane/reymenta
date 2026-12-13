// A track of the Workshop: its track.json fields (title, artist, bpm, key, tuning, beats per bar) and its parts.
// 2026-12-13 (the user: "a view of the track from a bassist's point of view, its sections in tabs: the tab or the piano
// roll or the fretboard or the tuning or the tuner; the top bar's instrument switches the context"): tabs that depend
// on my role (shell/role.ts), then Mix (Mute / Solo) and Track (everything else, folded as before).
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { MODES, PITCH_NAMES, trackTonality, type ModeName } from '../../../src/core/scales';
import type { Lang } from '../i18n';
import type { ClockAt } from '../TabView';
import type { Catalogue } from './catalogue';
import { deleteTrack, exportTab, exportTrack, setHydra, setTab, updateTrack, type Library, type Track } from './library';
import { download } from './storage';
import { TabEditor } from './TabEditor';
import { editorBars, newTab, noteWarnings, setBeatsPerBar, setTempo, setTuning, isTuning } from './tabEdit';
import type { WTexts } from './texts';
// the song's clock and bar (its ▶ is the top bar's), Mute / Solo per instrument in the Mix tab (2026-12-05)
import { SongBar } from './SongBar';
// the nanoPAD: finger drumming in the track's kit, its X-Y pad a low/high cut (2026-12-08)
import { NanoDrums, kitOfCode } from './NanoDrums';
import { FretboardScreen } from './Fretboard';
import { currentRole, subscribeRole, type Role } from '../shell/role';

// Strudel and CodeMirror load only when one of these opens (step 4)
const StrudelSection = lazy(() => import('./StrudelSection'));
const DrumSection = lazy(() => import('./DrumSection'));
// hydra-synth and its editor: only when the Hydra section opens (step 5)
const HydraSection = lazy(() => import('./HydraSection'));
// MIDI / .als / whole-track JSON (step 6)
const ExportSection = lazy(() => import('./ExportSection'));
// practising the tab: loop, speed, count-in, the bass muted, the microphone (2026-11-20)
const PracticeSection = lazy(() => import('./PracticeSection'));
// every musician's part (2026-12-03): bass, drums, guitars, keys, folded, following the Strudel or the PC's song
const PartsView = lazy(() => import('./PartsView'));
const Tuner = lazy(() => import('../tuner/Tuner'));

const BPB = [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 7.5, 8, 9, 12];

type TabId = 'tab' | 'roll' | 'fretboard' | 'tuning' | 'tuner' | 'practice' | 'dtab' | 'grid' | 'pad' | 'synths' | 'code' | 'mix' | 'track';
const ROLE_TABS: Record<Role, TabId[]> = {
  bass: ['tab', 'roll', 'fretboard', 'tuning', 'tuner', 'practice'],
  drums: ['dtab', 'grid', 'pad'],
  keys: ['synths', 'code'],
};
const COMMON: TabId[] = ['mix', 'track'];
const LABELS: Record<Lang, Record<TabId, string>> = {
  fr: { tab: 'Tablature', roll: 'Piano roll', fretboard: 'Manche', tuning: 'Accordage', tuner: 'Accordeur', practice: 'Travailler',
    dtab: 'Tablature', grid: 'Grille', pad: 'nanoPAD', synths: 'Synthés', code: 'Code', mix: 'Mix', track: 'Morceau' },
  en: { tab: 'Tab', roll: 'Piano roll', fretboard: 'Fretboard', tuning: 'Tuning', tuner: 'Tuner', practice: 'Practice',
    dtab: 'Drum tab', grid: 'Grid', pad: 'nanoPAD', synths: 'Synths', code: 'Code', mix: 'Mix', track: 'Track' },
};

const loadTab = (r: Role): TabId => {
  try { const v = localStorage.getItem(`ws:trackTab:${r}`) as TabId; return [...ROLE_TABS[r], ...COMMON].includes(v) ? v : ROLE_TABS[r][0]; } catch { return ROLE_TABS[r][0]; }
};

export function TrackScreen({ t, lang, lib, folder, cat, setLib, update, fretboard, deleted, editRiff, editSong }: {
  t: WTexts; lang: Lang; lib: Library; folder: string; cat?: Catalogue; setLib: (l: Library) => void;
  update: (f: (l: Library) => Library) => void; fretboard: () => void; deleted: () => void;
  /** a track made in the Riff screen: open it there again */
  editRiff?: () => void;
  /** a song built in the Song tab (2026-12-13): opens it there */
  editSong?: () => void;
}) {
  const track = lib.tracks.find((x) => x.folder === folder);
  const tab = lib.tabs[folder];
  const [role, setRole] = useState(currentRole);
  useEffect(() => subscribeRole(setRole), []);
  const [which, setWhich] = useState<TabId>(() => loadTab(currentRole()));
  useEffect(() => { setWhich(loadTab(role)); }, [role]);
  const pick = (x: TabId) => { setWhich(x); try { localStorage.setItem(`ws:trackTab:${role}`, x); } catch { /* blocked */ } };
  const [editing, setEditing] = useState(false);
  const [bar, setBar] = useState(0);
  const [strudelOpen, setStrudelOpen] = useState(false);
  const [hydraOpen, setHydraOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [partsOpen, setPartsOpen] = useState(false);
  // the patch playing: the parts follow its bar
  const [clock, setClock] = useState<ClockAt | undefined>();
  const bars = useMemo(() => (tab ? editorBars(tab) : []), [tab]);
  const marks = useMemo(() => new Set((tab?.tab ?? []).flatMap((n, i) => (noteWarnings(n).length ? [i] : []))), [tab]);
  if (!track) return <p className="ws-dim">{t.empty}</p>;

  const tonality = trackTonality(track) ?? { root: 4, mode: 'minor' as ModeName };
  const bpb = track.beatsPerBar ?? tab?.song.cycleBeats ?? 4;
  const tuning = tab?.tuning ?? (isTuning(track.tab?.tuning) ? track.tab.tuning : 'EADG');
  const change = (c: Partial<Track>, tabChange?: (x: NonNullable<typeof tab>) => NonNullable<typeof tab>) => {
    let next = updateTrack(lib, folder, c);
    if (tab && tabChange) next = setTab(next, folder, tabChange(tab));
    setLib(next);
  };
  const go = (b: number) => setBar(Math.max(0, Math.min(bars.length - 1, b)));
  const artists = cat?.artists ?? [];
  const L = LABELS[lang];
  const tabs = [...ROLE_TABS[role], ...COMMON];
  const current = tabs.includes(which) ? which : tabs[0];
  const loading = <p className="ws-dim">{t.loading}</p>;
  const noTab = (
    <><p className="ws-dim">{t.noTab}</p>
      <button onClick={() => setLib(setTab(lib, folder, newTab({ source: `${folder}.workshop`, tempo: track.bpm ?? 120, beatsPerBar: bpb, tuning })))}>{t.makeTab}</button></>
  );
  const parts = (only?: ('bass' | 'drums' | 'gtr1' | 'gtr2' | 'keys1' | 'keys2')[], roll = false) => (!tab ? noTab : (
    <Suspense fallback={loading}>
      <PartsView key={`${only?.join()}-${roll}`} lang={lang} folder={folder} tab={tab} clock={clock} sources={cat?.base ? [cat.base] : []}
        code={lib.patches[folder]} only={only} roll={roll} />
    </Suspense>
  ));

  let body: React.ReactNode;
  switch (current) {
    case 'tab':
      body = !tab ? noTab : (
        <>
          <div className="ws-seg">
            <button className={editing ? '' : 'on'} onClick={() => setEditing(false)}>{t.view}</button>
            <button className={editing ? 'on' : ''} onClick={() => setEditing(true)}>{t.edit}</button>
          </div>
          {editing
            ? <TabEditor t={t} tab={tab} bar={Math.min(bar, bars.length - 1)} setBar={go} onChange={(x) => setLib(setTab(lib, folder, x))} />
            : parts(['bass'])}
          {marks.size > 0 && <p className="ws-warn ws-small">{t.warnings(marks.size)}</p>}
        </>
      );
      break;
    case 'roll': body = parts(['bass'], true); break;
    case 'fretboard': body = <FretboardScreen t={t} lang={lang} track={track} />; break;
    case 'tuning':
      body = (
        <div className="ws-form">
          <label>{t.tuning}
            <select value={tuning} onChange={(e) => {
              const v = e.target.value;
              if (isTuning(v)) change({ tab: { ...track.tab, tuning: v } }, (x) => setTuning(x, v));
            }}>
              <option value="EADG">EADG</option>
              <option value="DADG">DADG</option>
              <option value="BEAD" disabled>{t.bead}</option>
            </select>
          </label>
          <label>{t.key}
            <select value={tonality.root} onChange={(e) => change({ tonality: PITCH_NAMES[Number(e.target.value)], mode: tonality.mode })}>
              {PITCH_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}
            </select>
          </label>
          <label>{t.mode}
            <select value={tonality.mode} onChange={(e) => change({ tonality: PITCH_NAMES[tonality.root], mode: e.target.value })}>
              {Object.entries(MODES).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </select>
          </label>
          <label>{t.beatsPerBar}
            <select value={bpb} onChange={(e) => { const v = Number(e.target.value); change({ beatsPerBar: v }, (x) => setBeatsPerBar(x, v)); }}>
              {(BPB.includes(bpb) ? BPB : [...BPB, bpb].sort((a, b) => a - b)).map((v) => <option key={v} value={v}>{Number.isInteger(v) ? `${v}/4` : `${v * 2}/8`}</option>)}
            </select>
          </label>
        </div>
      );
      break;
    case 'tuner': body = <Suspense fallback={loading}><Tuner lang={lang} /></Suspense>; break;
    case 'practice': body = !tab ? noTab : <Suspense fallback={loading}><PracticeSection lang={lang} folder={folder} track={track} tab={tab} code={lib.patches[folder]} /></Suspense>; break;
    case 'dtab': body = parts(['drums']); break;
    case 'grid': body = <Suspense fallback={loading}><DrumSection t={t} folder={folder} track={track} drums={lib.drums[folder]} patch={lib.patches[folder]} update={update} /></Suspense>; break;
    case 'pad': body = <NanoDrums lang={lang} kit={lib.drums[folder]?.kit ?? kitOfCode(lib.patches[folder])} />; break;
    case 'synths': body = parts(['keys1', 'keys2']); break;
    case 'code':
      body = <Suspense fallback={loading}><StrudelSection t={t} lang={lang === 'fr' ? 'fr' : 'en'} folder={folder} track={track} code={lib.patches[folder]} original={lib.originals[folder]} update={update} onClock={setClock} /></Suspense>;
      break;
    case 'mix': body = null; break; // the song bar above shows Mute / Solo
    case 'track':
      body = (
        <>
          <div className="ws-form">
            <label>{t.titlePh}<input value={track.title} maxLength={120} onChange={(e) => change({ title: e.target.value })} /></label>
            <label>{t.artist}
              <input value={track.artist ?? ''} list="ws-artists" maxLength={40}
                onChange={(e) => change({ artist: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') || undefined })} />
              <datalist id="ws-artists">{artists.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</datalist>
            </label>
            <label>{t.bpm}<input type="number" inputMode="decimal" min={20} max={400} value={track.bpm ?? ''}
              onChange={(e) => { const v = Number(e.target.value); if (v >= 1 && v <= 999) change({ bpm: v }, (x) => setTempo(x, v)); }} /></label>
          </div>
          {editRiff && <button className="ws-link" onClick={editRiff}>{lang === 'fr' ? 'Modifier le riff' : 'Edit the riff'}</button>}
          {editSong && <button className="ws-link" onClick={editSong}>{lang === 'fr' ? 'Modifier le morceau (sections)' : 'Edit the song (sections)'}</button>}
          <button className="ws-link" onClick={fretboard}>{t.fretboard}: {PITCH_NAMES[tonality.root]} {MODES[tonality.mode].label}</button>
          {tab && (
            <>
              <h2 className="ws-fold">
                <button onClick={() => setPartsOpen((o) => !o)} aria-expanded={partsOpen}>{partsOpen ? '▾' : '▸'} {lang === 'fr' ? 'Parties (tous les musiciens)' : 'Parts (every musician)'}</button>
              </h2>
              {partsOpen && parts()}
            </>
          )}
          {role !== 'keys' && (
            <>
              <h2 className="ws-fold">
                <button onClick={() => setStrudelOpen((o) => !o)} aria-expanded={strudelOpen}>{strudelOpen ? '▾' : '▸'} {t.strudel}</button>
              </h2>
              {strudelOpen && (
                <Suspense fallback={loading}>
                  <StrudelSection t={t} lang={lang === 'fr' ? 'fr' : 'en'} folder={folder} track={track} code={lib.patches[folder]} original={lib.originals[folder]} update={update} onClock={setClock} />
                </Suspense>
              )}
            </>
          )}
          <h2 className="ws-fold">
            <button onClick={() => setHydraOpen((o) => !o)} aria-expanded={hydraOpen}>{hydraOpen ? '▾' : '▸'} {t.hydra}</button>
          </h2>
          {hydraOpen && (
            <Suspense fallback={loading}>
              <HydraSection t={t} name={folder} title={track.title} bpm={track.bpm} code={lib.hydra[folder]}
                save={(c) => update((l) => setHydra(l, folder, c))} />
            </Suspense>
          )}
          <h2 className="ws-fold">
            <button onClick={() => setExportOpen((o) => !o)} aria-expanded={exportOpen}>{exportOpen ? '▾' : '▸'} {t.exports}</button>
          </h2>
          {exportOpen && <Suspense fallback={loading}><ExportSection t={t} lib={lib} folder={folder} track={track} /></Suspense>}
          <div className="ws-actions">
            <button onClick={() => download('track.json', exportTrack(lib, folder) ?? '')}>{t.download} track.json</button>
            {tab && <button onClick={() => download(`${folder}.tab.json`, exportTab(lib, folder) ?? '')}>{t.download} {folder}.tab.json</button>}
            <button className="ws-danger" onClick={() => { if (confirm(t.confirmDelete(track.title))) { setLib(deleteTrack(lib, folder)); deleted(); } }}>{t.delete}</button>
          </div>
        </>
      );
      break;
  }

  return (
    <section className="ws-track">
      <SongBar lang={lang} folder={folder} code={lib.patches[folder]} onClock={setClock} showMix={current === 'mix'} />
      <nav className="ws-ttabs" role="tablist">
        {tabs.map((x) => (
          <button key={x} role="tab" aria-selected={x === current} className={`${x === current ? 'on' : ''}${COMMON.includes(x) ? ' common' : ''}`} onClick={() => pick(x)}>{L[x]}</button>
        ))}
      </nav>
      {body}
    </section>
  );
}
