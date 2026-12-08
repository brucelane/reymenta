// The Riff screen (2026-12-06): write a one-bar lick, riff or drum part on the phone, offline or on the show's Wi-Fi
// (everything is on the phone): a bass tab (pick a fret, tap a string at a step), a piano roll and a drum grid; "+"
// adds a bar holding a copy of the first one; Play loops it (Strudel); Save makes it a track of mine (bass tab, drum
// tab, patch, the riff) in one of my own setlists, never the artists' (riff.ts RESERVED_PROJECTS). Lazy-loaded.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Lang } from '../i18n';
import { STRING_NAMES, TUNINGS, noteName, type TuningName } from '../../../src/core/songGrid';
import { KITS, isHit, kitHas, setKit, toggleStep, type DrumVoice } from './drums';
import { NanoDrums } from './NanoDrums';
import { addSetlist, ownSetlists, saveRiff, type Library } from './library';
import {
  KEYS_SOUNDS, MAX_RIFF_BARS, RIFF_LENGTHS, STEPS, addRiffBar, bassAt, fretOf, isEmptyRiff, isReservedProject, keyCell,
  newRiff, removeRiffBar, riffCode, setBass, toggleKey, validateRiff, type Riff,
} from './riff';
import { cycle, engineState, playRaw, stop, subscribe, updateRaw } from './strudelEngine';

const T = {
  fr: {
    bass: 'Basse', keys: 'Clavier', drums: 'Batterie', play: '▶ Jouer', stop: '■ Stop', bpm: 'Tempo', addBar: '+ mesure',
    addBarTitle: 'Ajoute une mesure avec les notes de la première', removeBar: '− mesure', fret: 'Case', length: 'Durée',
    lengths: ['1/16', '1/8', '1/4', '1/2', '1'], octave: 'Octave', sound: 'Son', kit: 'Boîte à rythmes',
    tapHint: 'Choisissez une case, puis touchez une corde à un pas. Retouchez la note pour l’enlever.',
    keysHint: 'Touchez une case pour poser une note (les accords marchent), retouchez pour l’enlever.',
    save: 'Enregistrer', titlePh: 'Titre du morceau', setlist: 'Dans la setlist', newSetlist: 'Nouvelle setlist…',
    setlistTitle: 'Titre de la setlist', project: 'Projet (vos initiales)', reserved: (p: string) => `${p} est le projet d’un artiste : choisissez le vôtre.`,
    saved: (s: string) => `Enregistré dans « ${s} ».`, open: 'Ouvrir le morceau', clear: 'Tout effacer', confirmClear: 'Effacer le riff ?',
    empty: 'Le riff est vide.', bars: (n: number) => `${n} mesure${n > 1 ? 's' : ''}`, playError: 'Lecture impossible : ',
  },
  en: {
    bass: 'Bass', keys: 'Keys', drums: 'Drums', play: '▶ Play', stop: '■ Stop', bpm: 'Tempo', addBar: '+ bar',
    addBarTitle: 'Adds a bar holding the first bar’s notes', removeBar: '− bar', fret: 'Fret', length: 'Length',
    lengths: ['1/16', '1/8', '1/4', '1/2', '1'], octave: 'Octave', sound: 'Sound', kit: 'Drum machine',
    tapHint: 'Pick a fret, then tap a string at a step. Tap the note again to remove it.',
    keysHint: 'Tap a cell to put a note (chords work), tap again to remove it.',
    save: 'Save', titlePh: 'Track title', setlist: 'In the setlist', newSetlist: 'New setlist…',
    setlistTitle: 'Setlist title', project: 'Project (your initials)', reserved: (p: string) => `${p} is an artist’s project: pick your own.`,
    saved: (s: string) => `Saved in “${s}”.`, open: 'Open the track', clear: 'Clear all', confirmClear: 'Clear the riff?',
    empty: 'The riff is empty.', bars: (n: number) => `${n} bar${n > 1 ? 's' : ''}`, playError: 'Can’t play: ',
  },
};
export const riffMenuLabel = (lang: Lang) => (lang === 'fr' ? 'Riff (basse, clavier, batterie)' : 'Riff (bass, keys, drums)');

const DRAFT = 'ws:riffDraft';
const DRUM_ROWS: DrumVoice[] = ['bd', 'sd', 'hh', 'oh', 'cp', 'rim', 'lt', 'mt', 'ht', 'cr', 'rd'];
const BLACK = new Set([1, 3, 6, 8, 10]);
type Part = 'bass' | 'keys' | 'drums';

function loadDraft(): Riff | undefined {
  try {
    const raw = localStorage.getItem(DRAFT);
    const v = raw ? validateRiff(JSON.parse(raw)) : undefined;
    return v && typeof v !== 'string' ? v : undefined;
  } catch { return undefined; }
}

export default function RiffScreen({ lang, lib, setLib, folder, openTrack }: {
  lang: Lang; lib: Library; setLib: (l: Library) => void; folder?: string; openTrack: (folder: string) => void;
}) {
  const t = T[lang];
  const track = folder ? lib.tracks.find((x) => x.folder === folder) : undefined;
  const [riff, setRiff] = useState<Riff>(() => (folder && lib.riffs[folder]) || loadDraft() || newRiff());
  const [part, setPart] = useState<Part>('bass');
  const [fret, setFret] = useState(3);
  const [len, setLen] = useState(2);
  const [keysLow, setKeysLow] = useState(48);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(-1);
  const [error, setError] = useState('');
  const [title, setTitle] = useState(track?.title ?? '');
  const own = ownSetlists(lib);
  const [setlist, setSetlist] = useState(() => own.find((s) => s.tracks.some((r) => r.folder === folder))?.name ?? own[0]?.name ?? '');
  const [newSl, setNewSl] = useState({ title: '', project: '' });
  const [saved, setSaved] = useState<{ folder: string; setlist: string } | undefined>();
  const code = useMemo(() => riffCode(riff, title || 'riff'), [riff, title]);

  // a riff not saved yet is kept on the phone between visits
  useEffect(() => {
    if (folder) return;
    try { localStorage.setItem(DRAFT, JSON.stringify(riff)); } catch { /* full or blocked */ }
  }, [riff, folder]);

  // playing: follows the engine; a change while playing goes into the loop as it plays (no restart from bar 1)
  useEffect(() => subscribe((s) => setPlaying(s.playing && s.owner === 'riff')), []);
  useEffect(() => () => { if (engineState().owner === 'riff') stop(); }, []);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!playing) return;
    const timer = window.setTimeout(() => { void updateRaw(code, 'riff').catch((e) => setError(t.playError + (e as Error).message)); }, 150);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  useEffect(() => {
    if (!playing) { setNow(-1); return; }
    const id = window.setInterval(() => setNow(Math.floor((cycle() % riff.bars) * STEPS)), 60);
    return () => window.clearInterval(id);
  }, [playing, riff.bars]);

  const play = () => {
    setError('');
    if (playing) return stop();
    playRaw(code, 'riff').catch((e) => setError(t.playError + (e as Error).message));
  };
  const edit = (f: (r: Riff) => Riff) => { setSaved(undefined); setRiff(f); };

  const save = () => {
    setError('');
    let next = lib;
    let target = setlist;
    // no setlist of mine yet: a new one
    if (setlist === '+' || !own.length) {
      if (isReservedProject(newSl.project)) return setError(t.reserved(newSl.project.toUpperCase()));
      const r = addSetlist(lib, newSl.title || 'Riffs', newSl.project);
      next = r.library;
      target = r.name;
    }
    const r = saveRiff(next, riff, { title: title || 'Riff', setlist: target || undefined, folder });
    if (typeof r === 'string') return setError(r === 'reserved' ? t.reserved(next.setlists.find((s) => s.name === target)?.project ?? '') : r);
    setLib(r.library);
    if (!folder) try { localStorage.removeItem(DRAFT); } catch { /* fine */ }
    setSetlist(target);
    setSaved({ folder: r.folder, setlist: r.library.setlists.find((s) => s.name === target)?.title ?? '' });
  };

  const total = riff.bars * STEPS;
  const steps = Array.from({ length: total }, (_, s) => s);
  const cols = { gridTemplateColumns: `3em repeat(${total}, minmax(22px, 1fr))` };
  const cellClass = (s: number, extra = '') => `riff-cell${s % 4 === 0 ? ' beat' : ''}${s % STEPS === 0 ? ' bar' : ''}${s === now ? ' now' : ''}${extra}`;

  let grid: React.ReactNode;
  if (part === 'bass') {
    const names = STRING_NAMES[riff.tuning];
    grid = [3, 2, 1, 0].map((string) => (
      <div key={string} className="riff-row" style={cols}>
        <span className="riff-name">{string === 0 && riff.tuning === 'DADG' ? `low ${names[0]}` : names[string]}</span>
        {steps.map((s) => {
          const i = bassAt(riff, s, string);
          const n = i >= 0 ? riff.bass[i] : undefined;
          const held = !n && riff.bass.some((x) => x.string === string && s > x.step && s < x.step + x.len);
          return (
            <button key={s} className={cellClass(s, n ? ' on' : held ? ' hold' : '')}
              onClick={() => edit((r) => setBass(r, { step: s, string, fret, len }))}>
              {n ? fretOf(riff, n) : ''}
            </button>
          );
        })}
      </div>
    ));
  } else if (part === 'keys') {
    const keys = Array.from({ length: 24 }, (_, k) => keysLow + 23 - k);
    grid = keys.map((key) => (
      <div key={key} className={`riff-row riff-key${BLACK.has(key % 12) ? ' black' : ''}`} style={cols}>
        <span className="riff-name">{key % 12 === 0 || key === keys[0] ? noteName(key) : ''}</span>
        {steps.map((s) => {
          const c = keyCell(riff, s, key);
          return <button key={s} className={cellClass(s, c === 'start' ? ' on' : c === 'hold' ? ' hold' : '')}
            aria-label={`${noteName(key)} ${s + 1}`} onClick={() => edit((r) => toggleKey(r, s, key, len))} />;
        })}
      </div>
    ));
  } else {
    grid = DRUM_ROWS.map((v) => (
      <div key={v} className="riff-row" style={cols}>
        <span className={`riff-name${kitHas(riff.drums.kit, v) ? '' : ' lacks'}`}>{v}</span>
        {steps.map((s) => (
          <button key={s} className={cellClass(s, isHit(riff.drums.bars[Math.floor(s / STEPS)], v, s % STEPS) ? ' on drum' : '')}
            onClick={() => edit((r) => ({ ...r, drums: toggleStep(r.drums, Math.floor(s / STEPS), v, s % STEPS) }))} />
        ))}
      </div>
    ));
  }

  return (
    <div className="riff">
      <NanoDrums lang={lang} kit={riff.drums.kit} />
      <div className="ws-seg riff-parts">
        {(['bass', 'keys', 'drums'] as Part[]).map((p) => (
          <button key={p} className={part === p ? 'on' : ''} onClick={() => setPart(p)}>{t[p]}</button>
        ))}
      </div>
      <div className="riff-bar">
        <button className="ws-play" onClick={play}>{playing ? t.stop : t.play}</button>
        <label>{t.bpm} <input type="number" min={40} max={240} value={riff.bpm} style={{ width: '4.5em' }}
          onChange={(e) => { const v = Number(e.target.value); if (v >= 20 && v <= 300) edit((r) => ({ ...r, bpm: v })); }} /></label>
        <button title={t.addBarTitle} disabled={riff.bars >= MAX_RIFF_BARS} onClick={() => edit(addRiffBar)}>{t.addBar}</button>
        <button disabled={riff.bars <= 1} onClick={() => edit(removeRiffBar)}>{t.removeBar}</button>
        <span className="ws-dim">{t.bars(riff.bars)}</span>
      </div>

      {part === 'bass' && (
        <div className="riff-bar">
          <select value={riff.tuning} onChange={(e) => {
            const tuning = e.target.value as TuningName;
            // the notes keep their place on the neck (string + fret), the low string retuned
            edit((r) => ({ ...r, tuning, bass: r.bass.map((n) => ({ ...n, key: TUNINGS[tuning][n.string ?? 0] + fretOf(r, n) })) }));
          }}>
            <option value="EADG">E A D G</option><option value="DADG">D A D G</option>
          </select>
          <span className="ws-dim">{t.fret}</span>
          <div className="riff-frets">
            {Array.from({ length: 13 }, (_, f) => (
              <button key={f} className={`${fret === f ? 'on' : ''}${f > 9 ? ' far' : f > 5 ? ' mid' : ''}`} onClick={() => setFret(f)}>{f}</button>
            ))}
          </div>
        </div>
      )}
      {part === 'keys' && (
        <div className="riff-bar">
          <span className="ws-dim">{t.octave}</span>
          <button disabled={keysLow <= 24} onClick={() => setKeysLow((k) => k - 12)}>▼</button>
          <button disabled={keysLow >= 84} onClick={() => setKeysLow((k) => k + 12)}>▲</button>
          <label>{t.sound} <select value={riff.keysSound} onChange={(e) => edit((r) => ({ ...r, keysSound: e.target.value }))}>
            {KEYS_SOUNDS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select></label>
        </div>
      )}
      {part === 'drums' && (
        <div className="riff-bar">
          <label>{t.kit} <select value={riff.drums.kit} onChange={(e) => edit((r) => ({ ...r, drums: setKit(r.drums, e.target.value) }))}>
            {KITS.map((k) => <option key={k.id} value={k.id}>{k.id}</option>)}
          </select></label>
        </div>
      )}
      {part !== 'drums' && (
        <div className="riff-bar ws-lengths">
          <span className="ws-dim">{t.length}</span>
          {RIFF_LENGTHS.map((l, i) => <button key={l} className={len === l ? 'on' : ''} onClick={() => setLen(l)}>{t.lengths[i]}</button>)}
        </div>
      )}
      <p className="ws-dim ws-small">{part === 'bass' ? t.tapHint : part === 'keys' ? t.keysHint : ''}</p>

      <div className="riff-grid-wrap"><div className="riff-grid">{grid}</div></div>

      <div className="ws-picker riff-save">
        <input placeholder={t.titlePh} value={title} onChange={(e) => setTitle(e.target.value)} />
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
          <button className="ws-play" disabled={isEmptyRiff(riff)} onClick={save}>{t.save}</button>
          {!folder && <button onClick={() => { if (confirm(t.confirmClear)) edit(() => newRiff({ bpm: riff.bpm, tuning: riff.tuning })); }}>{t.clear}</button>}
          {isEmptyRiff(riff) && <span className="ws-dim">{t.empty}</span>}
        </div>
        {saved && (
          <p className="ws-msg">{t.saved(saved.setlist)} <button onClick={() => openTrack(saved.folder)}>{t.open}</button></p>
        )}
      </div>
      {error && <p className="ws-error">{error}</p>}
    </div>
  );
}
