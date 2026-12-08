// The online Jam's drum tab (2026-12-08, the user: "drum tab needed to replace the strudel-flow app"; strudel-flow stays
// in the Workshop's Grooves menu only, out of the jams). Under the drum pads: a grid of 16 steps per bar (1 to 4 bars,
// "+" copies bar 1) x the drum sounds, a drum machine, "Send to the room" = this player's Strudel part (`$: ` +
// drumExpression: the same path as the Strudel role, so it plays on every page on the room's bar line, its tempo the
// room's). The draft is kept on the phone. A playhead from the shared clock (the parts start on a bar line of it).
import { useEffect, useState } from 'react';
import type { Lang } from '../../i18n';
import { KITS, drumExpression, isHit, kitHas, newDrumTab, setKit, toggleStep, validateDrumTab, type DrumTab, type DrumVoice } from '../../workshop/drums';

const ROWS: DrumVoice[] = ['bd', 'sd', 'cp', 'hh', 'oh', 'rim', 'lt', 'mt', 'ht', 'cr', 'rd'];
const STEPS = 16;
const MAX_BARS = 4;
const DRAFT_KEY = 'reymenta:jamdrums';

const TEXTS = {
  fr: {
    title: 'Tablature de batterie', hint: 'Touchez les cases, puis « Envoyer à la salle » : elle tourne chez tout le monde, au tempo de la salle.',
    names: { bd: 'Grosse caisse', sd: 'Caisse claire', cp: 'Clap', hh: 'Charleston', oh: 'Charley ouvert', rim: 'Rim', lt: 'Tom bas', mt: 'Tom médium', ht: 'Tom haut', cr: 'Crash', rd: 'Ride' },
    kit: 'Boîte à rythmes', addBar: '+ mesure', removeBar: '− mesure', clear: 'Effacer', send: 'Envoyer à la salle', remove: 'Retirer ma partie',
    sent: 'Envoyé : votre batterie joue dès la prochaine mesure.',
  },
  en: {
    title: 'Drum tab', hint: 'Tap the cells, then "Send to the room": it loops for everyone, at the room\'s tempo.',
    names: { bd: 'Kick', sd: 'Snare', cp: 'Clap', hh: 'Hi-hat', oh: 'Open hat', rim: 'Rim', lt: 'Low tom', mt: 'Mid tom', ht: 'High tom', cr: 'Crash', rd: 'Ride' },
    kit: 'Drum machine', addBar: '+ bar', removeBar: '− bar', clear: 'Clear', send: 'Send to the room', remove: 'Remove my part',
    sent: 'Sent: your drums play from the next bar.',
  },
};

/** The part sent to the room: one `$:` pattern ("" when the grid is empty). */
export function drumPart(tab: DrumTab): string {
  const e = drumExpression(tab);
  return e === 'silence' ? '' : `// drum tab\n$: ${e}`;
}

function loadDraft(): DrumTab {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) { const t = validateDrumTab(JSON.parse(raw)); if (typeof t !== 'string') return t; }
  } catch { /* none or blocked */ }
  return newDrumTab({ basic: true });
}

export default function DrumGrid({ lang, bpm, now, hasPart, err, onSend, onRemove }: {
  lang: Lang; bpm: number; now: () => number; hasPart: boolean; err: string;
  onSend: (code: string) => void; onRemove: () => void;
}) {
  const t = TEXTS[lang];
  const [tab, setTab] = useState<DrumTab>(loadDraft);
  const [msg, setMsg] = useState('');
  const [step, setStep] = useState(-1);
  useEffect(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(tab)); } catch { /* full or blocked */ } }, [tab]);
  // the playhead while my part plays: the room's parts start on a bar line of the shared clock
  useEffect(() => {
    if (!hasPart) { setStep(-1); return; }
    const barMs = (4 * 60000) / bpm;
    const id = window.setInterval(() => {
      const n = tab.bars.length * STEPS;
      const pos = (((now() / barMs) % tab.bars.length) + tab.bars.length) % tab.bars.length;
      setStep(Math.floor(pos * STEPS) % n);
    }, 50);
    return () => window.clearInterval(id);
  }, [hasPart, bpm, tab.bars.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = (f: (x: DrumTab) => DrumTab) => { setMsg(''); setTab(f); };
  const bars = tab.bars.length;
  const total = bars * STEPS;
  const cell = (s: number, on: boolean) => `dg-cell${s % 4 === 0 ? ' beat' : ''}${s % STEPS === 0 && s ? ' bar' : ''}${s === step ? ' now' : ''}${on ? ' on' : ''}`;

  return (
    <section className="oj-code dg">
      <p className="oj-dim"><b>{t.title}</b> · {t.hint}</p>
      <div className="dg-wrap">
        <div className="dg-grid" style={{ gridTemplateColumns: `minmax(64px, auto) repeat(${total}, minmax(22px, 1fr))` }}>
          {ROWS.map((v) => (
            <div key={v} className="dg-row">
              <span className={`dg-name${kitHas(tab.kit, v) ? '' : ' lacks'}`}>{t.names[v]}</span>
              {Array.from({ length: total }, (_, s) => {
                const b = Math.floor(s / STEPS);
                return <button key={s} className={cell(s, isHit(tab.bars[b], v, s % STEPS))} aria-label={`${t.names[v]} ${s + 1}`}
                  onClick={() => edit((x) => toggleStep(x, b, v, s % STEPS))} />;
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="oj-buttons oj-left">
        <label className="oj-dim">{t.kit} <select value={tab.kit} onChange={(e) => edit((x) => setKit(x, e.target.value))}>
          {KITS.map((k) => <option key={k.id} value={k.id}>{k.id}</option>)}
        </select></label>
        <button className="tab-toggle" disabled={bars >= MAX_BARS} onClick={() => edit((x) => ({ ...x, bars: [...x.bars, { steps: x.bars[0].steps, hits: { ...x.bars[0].hits } }] }))}>{t.addBar}</button>
        <button className="tab-toggle" disabled={bars <= 1} onClick={() => edit((x) => ({ ...x, bars: x.bars.slice(0, -1) }))}>{t.removeBar}</button>
        <button className="tab-toggle" onClick={() => edit((x) => newDrumTab({ kit: x.kit, bars: x.bars.length }))}>{t.clear}</button>
      </div>
      <div className="oj-buttons oj-left">
        <button className="big" onClick={() => { const c = drumPart(tab); if (c) { onSend(c); setMsg(t.sent); } else onRemove(); }}>{t.send}</button>
        {hasPart && <button className="tab-toggle" onClick={onRemove}>{t.remove}</button>}
        {msg && <span className="oj-dim">{msg}</span>}
      </div>
      {err && <p className="warn">{err}</p>}
    </section>
  );
}
