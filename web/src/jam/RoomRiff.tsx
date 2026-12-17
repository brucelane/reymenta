// The room's Riff tab (2026-12-13, the user: "each role gets all the features: a bass player has notes, tab, piano roll"):
// the Workshop's riff editor (workshop/RiffGrid) under an instrument of the room. "Loop it in the jam" sends it:
// - in the show's room, as MIDI notes to the audience server ({t:"jr"}), which loops them on the player's Live track
//   on Live's bar lines (src/jam/jam.ts);
// - in the online room, as the player's Strudel part, played by every page on the room's bar line.
// Up to 4 bars; the draft is kept on the phone per kind of instrument. A playhead from the room's beat while it loops.
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '../i18n';
import RiffGrid, { type RiffPartName } from '../workshop/RiffGrid';
import { STEPS, isEmptyRiff, newRiff, validateRiff, type Riff } from '../workshop/riff';
import '../workshop/workshop.css';

const MAX_BARS = 4;
const TEXTS = {
  fr: {
    send: 'Jouer en boucle dans le jam', update: 'Mettre à jour ma boucle', stop: 'Arrêter ma boucle', clear: 'Effacer',
    sent: 'Votre boucle joue dès la prochaine mesure.', empty: 'Écrivez quelques notes d’abord.', looping: 'Votre boucle tourne.', wait: 'Attendez 2 secondes avant de renvoyer.', many: 'Trop de notes : raccourcissez la boucle.',
    hint: 'Écrivez une boucle (1 à 4 mesures, « + mesure » copie la première), puis envoyez-la : elle tourne au tempo du jam.',
  },
  en: {
    send: 'Loop it in the jam', update: 'Update my loop', stop: 'Stop my loop', clear: 'Clear',
    sent: 'Your loop plays from the next bar.', empty: 'Write a few notes first.', looping: 'Your loop is playing.', wait: 'Wait 2 seconds before sending again.', many: 'Too many notes: shorten the loop.',
    hint: 'Write a loop (1 to 4 bars, "+ bar" copies the first one), then send it: it loops at the jam\'s tempo.',
  },
};

function loadDraft(key: string): Riff {
  try {
    const raw = localStorage.getItem(key);
    const v = raw ? validateRiff(JSON.parse(raw)) : undefined;
    if (v && typeof v !== 'string' && v.bars <= MAX_BARS) return v;
  } catch { /* none or blocked */ }
  return newRiff();
}

export type SendResult = 'ok' | 'many' | 'wait' | 'long';

export default function RoomRiff({ lang, kind, parts, beatAt, looping, onSend, onStop, keysSound = false, kit = false }: {
  lang: Lang;
  /** the draft's name (bass, keys, drums...) */
  kind: string;
  parts: RiffPartName[];
  /** the room's beat now (beats from the clock's origin; the loops start on its bar lines) */
  beatAt: () => number | undefined;
  /** my loop plays in the room */
  looping: boolean;
  /** 'ok' when it went out; 'many' too many notes, 'wait' sent too soon, 'long' too long */
  onSend: (riff: Riff) => SendResult | Promise<SendResult>;
  onStop: () => void;
  keysSound?: boolean; kit?: boolean;
}) {
  const t = TEXTS[lang];
  const key = `reymenta:jamriff:${kind}`;
  const [riff, setRiff] = useState<Riff>(() => loadDraft(key));
  const [part, setPart] = useState<RiffPartName>(parts[0]);
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(-1);
  const beatRef = useRef(beatAt);
  beatRef.current = beatAt; // the interval below reads the latest clock (a tempo change, Live relocated)
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(riff)); } catch { /* full or blocked */ } }, [riff, key]);
  useEffect(() => { if (!parts.includes(part)) setPart(parts[0]); }, [parts.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  // the playhead while it loops
  useEffect(() => {
    if (!looping) { setNow(-1); return; }
    const id = window.setInterval(() => {
      const b = beatRef.current();
      if (b === undefined) return setNow(-1);
      const loop = riff.bars * 4;
      setNow(Math.floor((((b % loop) + loop) % loop) * 4) % (riff.bars * STEPS));
    }, 60);
    return () => window.clearInterval(id);
  }, [looping, riff.bars]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = (f: (r: Riff) => Riff) => { setMsg(''); setRiff(f); };
  // only the parts this instrument writes go out (a bass player's piano roll and tab are both notes)
  const send = () => {
    const r: Riff = {
      ...riff,
      bass: parts.includes('bass') ? riff.bass : [],
      keys: parts.includes('keys') ? riff.keys : [],
      drums: parts.includes('drums') ? riff.drums : { ...riff.drums, bars: riff.drums.bars.map((b) => ({ ...b, hits: {} })) },
    };
    if (isEmptyRiff(r)) return setMsg(t.empty);
    void Promise.resolve(onSend(r)).then((res) => setMsg(res === 'ok' ? t.sent : res === 'wait' ? t.wait : t.many));
  };

  return (
    // ws: the riff grid's styles are all under .ws (lit notes, cell sizes); without it a tapped note didn't show (2026-12-17)
    <section className="ws riff room-riff">
      <p className="ws-dim ws-small">{t.hint}</p>
      <RiffGrid lang={lang} riff={riff} edit={edit} parts={parts} part={part} setPart={setPart} now={now} maxBars={MAX_BARS} keysSound={keysSound} kit={kit} />
      <div className="riff-bar">
        <button className="ws-play" onClick={send}>{looping ? t.update : t.send}</button>
        {looping && <button onClick={() => { onStop(); setMsg(''); }}>{t.stop}</button>}
        <button onClick={() => edit(() => ({ ...newRiff({ tuning: riff.tuning }), keysSound: riff.keysSound, drums: { ...newRiff().drums, kit: riff.drums.kit } }))}>{t.clear}</button>
      </div>
      {(msg || looping) && <p className="ws-dim">{msg || t.looping}</p>}
    </section>
  );
}
