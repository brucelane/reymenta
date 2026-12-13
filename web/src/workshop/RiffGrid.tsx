// The riff editor's grid (2026-12-13, split out of RiffScreen): the bass tab (pick a fret, tap a string at a step), the
// piano roll and the drum grid, with their controls (tuning and frets, octave and sound, drum machine, note length,
// bars). Shared by the Workshop's Riff screen (play, save) and the room's Riff tab (jam/RoomRiff: send to the room).
import { useState } from 'react';
import type { Lang } from '../i18n';
import { STRING_NAMES, TUNINGS, noteName, type TuningName } from '../../../src/core/songGrid';
import { KITS, isHit, kitHas, setKit, toggleStep, type DrumVoice } from './drums';
import { MAX_RIFF_BARS, RIFF_LENGTHS, STEPS, KEYS_SOUNDS, addRiffBar, bassAt, bassCell, fretOf, keyCell, removeRiffBar, setBass, toggleBassKey, toggleKey, type Riff } from './riff';

const T = {
  fr: {
    bass: 'Tablature', keys: 'Piano roll', drums: 'Batterie', addBar: '+ mesure',
    addBarTitle: 'Ajoute une mesure avec les notes de la première', removeBar: '− mesure', fret: 'Case', length: 'Durée',
    lengths: ['1/16', '1/8', '1/4', '1/2', '1'], octave: 'Octave', sound: 'Son', kit: 'Boîte à rythmes',
    tapHint: 'Choisissez une case, puis touchez une corde à un pas. Retouchez la note pour l’enlever.',
    keysHint: 'Touchez une case pour poser une note (les accords marchent), retouchez pour l’enlever.',
    bars: (n: number) => `${n} mesure${n > 1 ? 's' : ''}`,
    names: { bd: 'Grosse caisse', sd: 'Caisse claire', cp: 'Clap', hh: 'Charleston', oh: 'Charley ouvert', rim: 'Rim', lt: 'Tom bas', mt: 'Tom médium', ht: 'Tom haut', cr: 'Crash', rd: 'Ride' } as Record<string, string>,
  },
  en: {
    bass: 'Tab', keys: 'Piano roll', drums: 'Drums', addBar: '+ bar',
    addBarTitle: 'Adds a bar holding the first bar’s notes', removeBar: '− bar', fret: 'Fret', length: 'Length',
    lengths: ['1/16', '1/8', '1/4', '1/2', '1'], octave: 'Octave', sound: 'Sound', kit: 'Drum machine',
    tapHint: 'Pick a fret, then tap a string at a step. Tap the note again to remove it.',
    keysHint: 'Tap a cell to put a note (chords work), tap again to remove it.',
    bars: (n: number) => `${n} bar${n > 1 ? 's' : ''}`,
    names: { bd: 'Kick', sd: 'Snare', cp: 'Clap', hh: 'Hi-hat', oh: 'Open hat', rim: 'Rim', lt: 'Low tom', mt: 'Mid tom', ht: 'High tom', cr: 'Crash', rd: 'Ride' } as Record<string, string>,
  },
};

export type RiffPartName = 'bass' | 'keys' | 'drums';
const DRUM_ROWS: DrumVoice[] = ['bd', 'sd', 'hh', 'oh', 'cp', 'rim', 'lt', 'mt', 'ht', 'cr', 'rd'];
const BLACK = new Set([1, 3, 6, 8, 10]);

export default function RiffGrid({ lang, riff, edit, parts, part, setPart, now = -1, maxBars = MAX_RIFF_BARS, keysSound = true, kit = true, bassRoll = false, children }: {
  lang: Lang; riff: Riff; edit: (f: (r: Riff) => Riff) => void;
  /** the parts offered (a switch when more than one) */
  parts: RiffPartName[]; part: RiffPartName; setPart: (p: RiffPartName) => void;
  /** the playing step (-1: none) */
  now?: number; maxBars?: number;
  /** the keys' sound and the drum machine choosers (the show's jam: Live chooses the sound) */
  keysSound?: boolean; kit?: boolean;
  /** the bass written on a piano roll instead of the tab (2026-12-13; each note placed on the neck by riff.ts bassPlace) */
  bassRoll?: boolean;
  /** extra buttons on the bars row (play, tempo) */
  children?: React.ReactNode;
}) {
  const t = T[lang];
  const [fret, setFret] = useState(3);
  const [len, setLen] = useState(2);
  // the piano roll's lowest key: around the notes already there, else C3
  const roll = part === 'keys' || (part === 'bass' && bassRoll);
  const rollNotes = part === 'bass' ? riff.bass : riff.keys;
  const [keysLow, setKeysLow] = useState(() => (rollNotes.length ? Math.max(24, Math.min(84, Math.floor(Math.min(...rollNotes.map((n) => n.key)) / 12) * 12)) : part === 'bass' ? 24 : 48));

  const total = riff.bars * STEPS;
  const steps = Array.from({ length: total }, (_, s) => s);
  const cols = { gridTemplateColumns: `3em repeat(${total}, minmax(22px, 1fr))` };
  const cellClass = (s: number, extra = '') => `riff-cell${s % 4 === 0 ? ' beat' : ''}${s % STEPS === 0 ? ' bar' : ''}${s === now ? ' now' : ''}${extra}`;

  let grid: React.ReactNode;
  if (part === 'bass' && !bassRoll) {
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
  } else if (roll) {
    const keys = Array.from({ length: 24 }, (_, k) => keysLow + 23 - k);
    grid = keys.map((key) => (
      <div key={key} className={`riff-row riff-key${BLACK.has(key % 12) ? ' black' : ''}`} style={cols}>
        <span className="riff-name">{key % 12 === 0 || key === keys[0] ? noteName(key) : ''}</span>
        {steps.map((s) => {
          const c = part === 'bass' ? bassCell(riff, s, key) : keyCell(riff, s, key);
          return <button key={s} className={cellClass(s, c === 'start' ? ' on' : c === 'hold' ? ' hold' : '')}
            aria-label={`${noteName(key)} ${s + 1}`} onClick={() => edit((r) => (part === 'bass' ? toggleBassKey(r, s, key, len) : toggleKey(r, s, key, len)))} />;
        })}
      </div>
    ));
  } else {
    grid = DRUM_ROWS.map((v) => (
      <div key={v} className="riff-row" style={{ ...cols, gridTemplateColumns: `6.5em repeat(${total}, minmax(22px, 1fr))` }}>
        <span className={`riff-name${kitHas(riff.drums.kit, v) ? '' : ' lacks'}`}>{t.names[v] ?? v}</span>
        {steps.map((s) => (
          <button key={s} className={cellClass(s, isHit(riff.drums.bars[Math.floor(s / STEPS)], v, s % STEPS) ? ' on drum' : '')}
            onClick={() => edit((r) => ({ ...r, drums: toggleStep(r.drums, Math.floor(s / STEPS), v, s % STEPS) }))} />
        ))}
      </div>
    ));
  }

  return (
    <>
      {parts.length > 1 && (
        <div className="ws-seg riff-parts">
          {parts.map((p) => <button key={p} className={part === p ? 'on' : ''} onClick={() => setPart(p)}>{t[p]}</button>)}
        </div>
      )}
      <div className="riff-bar">
        {children}
        <button title={t.addBarTitle} disabled={riff.bars >= maxBars} onClick={() => edit(addRiffBar)}>{t.addBar}</button>
        <button disabled={riff.bars <= 1} onClick={() => edit(removeRiffBar)}>{t.removeBar}</button>
        <span className="ws-dim">{t.bars(riff.bars)}</span>
      </div>

      {part === 'bass' && (
        <div className="riff-bar">
          {/* the tuning; the fret picker only on the tab */}
          <select value={riff.tuning} onChange={(e) => {
            const tuning = e.target.value as TuningName;
            // the notes keep their place on the neck (string + fret), the low string retuned
            edit((r) => ({ ...r, tuning, bass: r.bass.map((n) => ({ ...n, key: TUNINGS[tuning][n.string ?? 0] + fretOf(r, n) })) }));
          }}>
            <option value="EADG">E A D G</option><option value="DADG">D A D G</option>
          </select>
          {!bassRoll && <>
            <span className="ws-dim">{t.fret}</span>
            <div className="riff-frets">
              {Array.from({ length: 13 }, (_, f) => (
                <button key={f} className={`${fret === f ? 'on' : ''}${f > 9 ? ' far' : f > 5 ? ' mid' : ''}`} onClick={() => setFret(f)}>{f}</button>
              ))}
            </div>
          </>}
        </div>
      )}
      {roll && (
        <div className="riff-bar">
          <span className="ws-dim">{t.octave}</span>
          <button disabled={keysLow <= 24} onClick={() => setKeysLow((k) => k - 12)}>▼</button>
          <button disabled={keysLow >= 84} onClick={() => setKeysLow((k) => k + 12)}>▲</button>
          {keysSound && part === 'keys' && <label>{t.sound} <select value={riff.keysSound} onChange={(e) => edit((r) => ({ ...r, keysSound: e.target.value }))}>
            {KEYS_SOUNDS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select></label>}
        </div>
      )}
      {part === 'drums' && kit && (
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
      <p className="ws-dim ws-small">{roll ? t.keysHint : part === 'bass' ? t.tapHint : ''}</p>

      <div className="riff-grid-wrap"><div className="riff-grid">{grid}</div></div>
    </>
  );
}
