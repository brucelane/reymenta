// The Song tab (2026-12-13): build a song from sections (Intro, Verse, Chorus...), each a 1-4 bar riff (bass tab,
// piano roll, drums: the Riff screen's grid) played ×N; the shell's top bar plays it (▶/■, tempo); saved as a track
// of mine in one of my setlists (song.ts, library.ts saveSong). The draft lives in shell/songStore.ts. Lazy-loaded.
import { lazy, Suspense, useEffect, useState } from 'react';
import type { Lang } from '../i18n';
import type { WTexts } from './texts';
import { FretboardScreen } from './Fretboard';
import { NanoDrums } from './NanoDrums';
import type { Role } from '../shell/role';
import RiffGrid, { type RiffPartName } from './RiffGrid';
import { addSetlist, ownSetlists, saveSong, type Library } from './library';
import { STEPS, isEmptyRiff, isReservedProject, type Riff } from './riff';
import {
  MAX_SECTION_BARS, MAX_SECTIONS, MAX_TIMES, addSection, duplicateSection, moveSection, newSong, removeSection, sectionAt, sectionView,
  setSection, setSectionRiff, songBars, songCode, validateSong, type Song,
} from './song';
import { setSongDraft, songDraft, subscribeSong, updateSong, type SongDraft } from '../shell/songStore';
import { engineReady } from '../shell/transport';
import { currentRole, setRole, subscribeRole, subscribeRolePick } from '../shell/role';

const Tuner = lazy(() => import('../tuner/Tuner'));

// 2026-12-13 (the user: "the Riff screen shows what I want, plus the tabs for each instrument: merge it all"): the
// riff editor and the instrument's tools in one place, tabs by my role (top bar). The Riff screen is gone: a riff is a
// song of one section (song.ts songFromRiff for the ones saved before).
type ToolId = 'write' | 'roll' | 'fretboard' | 'tuner' | 'pad' | 'code';
const ROLE_TOOLS: Record<Role, ToolId[]> = {
  bass: ['write', 'roll', 'fretboard', 'tuner'],
  drums: ['write', 'pad'],
  keys: ['write', 'code'],
};
const TOOL_LABELS: Record<Lang, Record<Role, Partial<Record<ToolId, string>>>> = {
  fr: {
    bass: { write: 'Tablature', roll: 'Piano roll', fretboard: 'Manche', tuner: 'Accordeur' },
    drums: { write: 'Grille', pad: 'nanoPAD' },
    keys: { write: 'Piano roll', code: 'Code' },
  },
  en: {
    bass: { write: 'Tab', roll: 'Piano roll', fretboard: 'Fretboard', tuner: 'Tuner' },
    drums: { write: 'Grid', pad: 'nanoPAD' },
    keys: { write: 'Piano roll', code: 'Code' },
  },
};
const loadTool = (r: Role): ToolId => {
  try { const v = localStorage.getItem(`ws:songTool:${r}`) as ToolId; return ROLE_TOOLS[r].includes(v) ? v : 'write'; } catch { return 'write'; }
};

const T = {
  fr: {
    intro: 'Un riff ou un morceau : des sections de 1 à 4 mesures, jouées ×N. Vous écrivez la partie de votre instrument (choisi en haut) ; ▶ en haut joue tout.',
    setlists: 'Setlists', parts: { bass: 'Basse', drums: 'Batterie', keys: 'Synthé' } as Record<RiffPartName, string>,
    titlePh: 'Titre du morceau', mine: 'Mes morceaux…', newSong: 'Nouveau', confirmNew: 'Commencer un nouveau morceau ? (le brouillon actuel est remplacé)',
    addSection: '+ Section', times: 'fois', bars: (n: number) => `${n} mes.`, total: (n: number) => `${n} mesures en tout`,
    up: 'Monter', down: 'Descendre', dup: 'Dupliquer', del: 'Supprimer', confirmDel: (n: string) => `Supprimer « ${n} » ?`, name: 'Nom',
    save: 'Enregistrer', setlist: 'Dans la setlist', newSetlist: 'Nouvelle setlist…', setlistTitle: 'Titre de la setlist',
    project: 'Projet (vos initiales)', reserved: (p: string) => `${p} est le projet d’un artiste : choisissez le vôtre.`,
    saved: (s: string) => `Enregistré dans « ${s} ».`, open: 'Ouvrir le morceau', empty: 'Le morceau est vide.',
  },
  en: {
    intro: 'A riff or a song: sections of 1 to 4 bars, played ×N. You write your instrument’s part (picked at the top); ▶ at the top plays it all.',
    setlists: 'Setlists', parts: { bass: 'Bass', drums: 'Drums', keys: 'Synth' } as Record<RiffPartName, string>,
    titlePh: 'Song title', mine: 'My songs…', newSong: 'New', confirmNew: 'Start a new song? (the current draft is replaced)',
    addSection: '+ Section', times: 'times', bars: (n: number) => `${n} bar${n > 1 ? 's' : ''}`, total: (n: number) => `${n} bars in all`,
    up: 'Up', down: 'Down', dup: 'Duplicate', del: 'Delete', confirmDel: (n: string) => `Delete “${n}”?`, name: 'Name',
    save: 'Save', setlist: 'In the setlist', newSetlist: 'New setlist…', setlistTitle: 'Setlist title',
    project: 'Project (your initials)', reserved: (p: string) => `${p} is an artist’s project: pick your own.`,
    saved: (s: string) => `Saved in “${s}”.`, open: 'Open the track', empty: 'The song is empty.',
  },
};

/** the stored draft, validated (storage is the phone's, but an old or broken one shouldn't crash the tab) */
function validDraft(d: SongDraft): Song | undefined {
  if (!d.song) return undefined;
  const v = validateSong(d.song);
  return typeof v === 'string' ? undefined : v;
}

export default function SongScreen({ t: wt, lang, lib, setLib, openTrack, openSetlists }: {
  t: WTexts; lang: Lang; lib: Library; setLib: (l: Library) => void; openTrack: (folder: string) => void;
  /** the setlists (and their tracks), opened from here since the Setlists tab went (2026-12-13) */
  openSetlists?: () => void;
}) {
  const t = T[lang];
  const [draft, setDraft] = useState<SongDraft>(() => songDraft());
  useEffect(() => subscribeSong(setDraft), []);
  // no draft (or a broken one): a new song
  useEffect(() => {
    if (!validDraft(songDraft())) setSongDraft({ song: newSong({ lang }) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const song = validDraft(draft);
  const folder = draft.folder && lib.tracks.some((x) => x.folder === draft.folder) ? draft.folder : undefined;
  const [sel, setSel] = useState(0);
  // the part edited = my role (top bar, shell/role.ts): one instrument shown, not all of them
  const [part, setPartState] = useState<RiffPartName>(currentRole);
  useEffect(() => subscribeRole(setPartState), []);
  const [tool, setToolState] = useState<ToolId>(() => loadTool(currentRole()));
  useEffect(() => { setToolState(loadTool(part)); }, [part]);
  // a top-bar instrument tapped: straight to writing its part
  useEffect(() => subscribeRolePick(() => setToolState('write')), []);
  const writing = tool === 'write' || tool === 'roll';
  const setTool = (x: ToolId) => { setToolState(x); try { localStorage.setItem(`ws:songTool:${part}`, x); } catch { /* blocked */ } };
  const [bar, setBar] = useState(-1); // the song's bar playing, -1 stopped
  const own = ownSetlists(lib);
  const [setlist, setSetlist] = useState(() => own.find((s) => s.tracks.some((r) => r.folder === folder))?.name ?? own[0]?.name ?? '');
  const [newSl, setNewSl] = useState({ title: '', project: '' });
  const [saved, setSaved] = useState<{ folder: string; setlist: string } | undefined>();
  const [error, setError] = useState('');

  // the playhead: the engine's cycle while the song plays (1 cycle = 1 bar)
  useEffect(() => {
    let id = 0;
    const off = engineReady((e) => {
      id = window.setInterval(() => {
        const st = e.engineState();
        setBar(st.playing && st.owner === 'song' ? e.cycle() : -1);
      }, 80);
    });
    return () => { off(); window.clearInterval(id); };
  }, []);

  if (!song) return <p className="ws-dim">…</p>;
  const i = Math.min(sel, song.sections.length - 1);
  const at = bar >= 0 ? sectionAt(song, bar) : undefined;
  const change = (f: (s: Song) => Song) => { setSaved(undefined); setError(''); updateSong(f); };
  const edit = (f: (r: Riff) => Riff) => change((s) => setSectionRiff(s, i, f(sectionView(s, i))));
  const empty = song.sections.every((x) => isEmptyRiff(x.riff));
  const songs = Object.entries(lib.songs);

  const save = () => {
    setError('');
    let next = lib;
    let target = setlist;
    if (setlist === '+' || !own.length) {
      if (isReservedProject(newSl.project)) return setError(t.reserved(newSl.project.toUpperCase()));
      const r = addSetlist(lib, newSl.title || 'Morceaux', newSl.project);
      next = r.library;
      target = r.name;
    }
    const r = saveSong(next, song, { setlist: target || undefined, folder });
    if (typeof r === 'string') return setError(r === 'reserved' ? t.reserved(next.setlists.find((s) => s.name === target)?.project ?? '') : r);
    setLib(r.library);
    setSongDraft({ song, folder: r.folder });
    setSetlist(target);
    setSaved({ folder: r.folder, setlist: r.library.setlists.find((s) => s.name === target)?.title ?? '' });
  };

  return (
    <div className="riff song">
      {empty && <p className="ws-dim ws-small">{t.intro}</p>}
      <div className="riff-bar">
        {openSetlists && <button onClick={openSetlists} title={t.setlists} aria-label={t.setlists}>📋</button>}
        <input placeholder={t.titlePh} value={song.title} style={{ flex: 1 }} onChange={(e) => change((s) => ({ ...s, title: e.target.value.slice(0, 120) }))} />
        {songs.length > 0 && (
          <select value="" onChange={(e) => { const f = e.target.value; if (f && lib.songs[f]) { setSongDraft({ song: lib.songs[f], folder: f }); setSel(0); } }}>
            <option value="">{t.mine}</option>
            {songs.map(([f, s]) => <option key={f} value={f}>{s.title || f}</option>)}
          </select>
        )}
        <button onClick={() => { if (confirm(t.confirmNew)) { setSongDraft({ song: newSong({ lang, bpm: song.bpm }) }); setSel(0); } }}>{t.newSong}</button>
      </div>

      <nav className="ws-ttabs" role="tablist" aria-label={t.parts[part]}>
        {ROLE_TOOLS[part].map((x) => (
          <button key={x} role="tab" aria-selected={x === tool} className={x === tool ? 'on' : ''} onClick={() => setTool(x)}>{TOOL_LABELS[lang][part][x]}</button>
        ))}
      </nav>
      {writing && <>
      <ol className="song-sections">
        {song.sections.map((x, k) => (
          <li key={k} className={`${k === i ? 'sel' : ''}${at?.index === k ? ' now' : ''}`}>
            <button className="song-sec" onClick={() => setSel(k)}>
              <b>{x.name}</b>
              <span className="ws-dim">{t.bars(x.riff.bars)} ×{x.times}{isEmptyRiff(x.riff) ? ' · ∅' : ''}</span>
            </button>
            <span className="song-times">
              <button aria-label="−" disabled={x.times <= 1} onClick={() => change((s) => setSection(s, k, { times: x.times - 1 }))}>−</button>
              <span>×{x.times}</span>
              <button aria-label="+" disabled={x.times >= MAX_TIMES} onClick={() => change((s) => setSection(s, k, { times: x.times + 1 }))}>+</button>
            </span>
          </li>
        ))}
      </ol>
      <div className="riff-bar">
        <button disabled={song.sections.length >= MAX_SECTIONS} onClick={() => { change((s) => addSection(s, lang)); setSel(song.sections.length); }}>{t.addSection}</button>
        <span className="ws-dim">{t.total(songBars(song))}</span>
      </div>

      <section className="song-edit">
        <div className="riff-bar">
          <label>{t.name} <input value={song.sections[i].name} maxLength={40} onChange={(e) => change((s) => setSection(s, i, { name: e.target.value }))} /></label>
          <button title={t.up} aria-label={t.up} disabled={i === 0} onClick={() => { change((s) => moveSection(s, i, -1)); setSel(i - 1); }}>↑</button>
          <button title={t.down} aria-label={t.down} disabled={i >= song.sections.length - 1} onClick={() => { change((s) => moveSection(s, i, 1)); setSel(i + 1); }}>↓</button>
          <button title={t.dup} aria-label={t.dup} disabled={song.sections.length >= MAX_SECTIONS} onClick={() => { change((s) => duplicateSection(s, i)); setSel(i + 1); }}>⧉</button>
          <button title={t.del} aria-label={t.del} className="ws-danger" disabled={song.sections.length <= 1}
            onClick={() => { if (confirm(t.confirmDel(song.sections[i].name))) { change((s) => removeSection(s, i)); setSel(Math.max(0, i - 1)); } }}>✕</button>
        </div>
      </section>
      </>}
      {writing && (
        <RiffGrid key={`${part}-${tool}`} lang={lang} riff={sectionView(song, i)} edit={edit} parts={[part]} part={part} setPart={setRole}
          now={at && at.index === i ? Math.floor((((bar % 1) + at.bar) * STEPS)) : -1} maxBars={MAX_SECTION_BARS} bassRoll={tool === 'roll'} />
      )}
      {tool === 'fretboard' && <FretboardScreen t={wt} lang={lang} />}
      {tool === 'tuner' && <Suspense fallback={<p className="ws-dim">…</p>}><Tuner lang={lang} /></Suspense>}
      {tool === 'pad' && <NanoDrums lang={lang} kit={song.kit} />}
      {tool === 'code' && <pre className="song-code">{songCode(song)}</pre>}

      <div className="ws-picker riff-save">
        <label className="riff-bar">{t.setlist}
          <select value={setlist} onChange={(e) => setSetlist(e.target.value)}>
            {own.map((s) => <option key={s.name} value={s.name}>{s.title}{s.project ? ` (${s.project})` : ''}</option>)}
            <option value="+">{t.newSetlist}</option>
          </select>
        </label>
        {(setlist === '+' || !own.length) && (
          <div className="riff-bar">
            <input placeholder={t.setlistTitle} value={newSl.title} onChange={(e) => setNewSl({ ...newSl, title: e.target.value })} />
            <input placeholder={t.project} value={newSl.project} maxLength={16} style={{ width: '9em' }}
              onChange={(e) => setNewSl({ ...newSl, project: e.target.value })} />
          </div>
        )}
        <div className="riff-bar">
          <button className="ws-play" disabled={empty} onClick={save}>{t.save}</button>
          {empty && <span className="ws-dim">{t.empty}</span>}
        </div>
        {saved && <p className="ws-msg">{t.saved(saved.setlist)} <button onClick={() => openTrack(saved.folder)}>{t.open}</button></p>}
      </div>
      {error && <p className="ws-error">{error}</p>}
    </div>
  );
}
