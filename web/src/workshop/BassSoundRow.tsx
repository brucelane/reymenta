// The bass sound and the "small speaker" switch (2026-12-04): what the Workshop's player sounds for the parts tagged
// .color("bass") (strudelEngine.ts setBassSound). Shown in the Strudel and Practice sections; one setting for both,
// kept in this browser. Changes apply at once while playing.
import { useState } from 'react';
import { BASS_VOICES, bassSound, setBassSound, VOICE_FILTER, type BassSound, type BassVoice } from './strudelEngine';

const TEXTS = {
  fr: {
    sound: 'Son de basse', small: 'Petit haut-parleur', smallHint: 'La basse une octave plus haut, avec du grain : un haut-parleur de téléphone ne joue presque rien sous 200 Hz.',
    cutoff: 'Filtre', resonance: 'Résonance',
    voices: { patch: 'celui du morceau', synth: 'Synth (filtre)', acid: 'Acide', square: 'Carré', reese: 'Reese' } as Record<BassVoice, string>,
  },
  en: {
    sound: 'Bass sound', small: 'Small speaker', smallHint: 'The bass an octave up, with some grit: a phone speaker plays almost nothing under 200 Hz.',
    cutoff: 'Cutoff', resonance: 'Resonance',
    voices: { patch: "the song's own", synth: 'Synth (filter)', acid: 'Acid', square: 'Square', reese: 'Reese' } as Record<BassVoice, string>,
  },
};

export default function BassSoundRow({ lang }: { lang: 'fr' | 'en' }) {
  const t = TEXTS[lang] ?? TEXTS.en;
  const [b, setB] = useState<BassSound>(bassSound);
  const change = (c: Partial<BassSound>) => {
    setB((x) => ({ ...x, ...c }));
    void setBassSound(c).catch((e) => console.warn(`[workshop] bass sound: ${(e as Error).message}`));
  };
  const pickVoice = (voice: BassVoice) => change(voice === 'patch' ? { voice } : { voice, ...VOICE_FILTER[voice] });
  return (
    <div className="ws-bass">
      <label className="ws-bass-field">
        <span className="ws-dim ws-small">{t.sound}</span>
        <select value={b.voice} onChange={(e) => pickVoice(e.target.value as BassVoice)}>
          {BASS_VOICES.map((v) => <option key={v} value={v}>{t.voices[v]}</option>)}
        </select>
      </label>
      <label className="ws-bass-check" title={t.smallHint}>
        <input type="checkbox" checked={b.small} onChange={(e) => change({ small: e.target.checked })} /> {t.small}
      </label>
      {b.voice !== 'patch' && (
        <>
          <label className="ws-bass-field">
            <span className="ws-dim ws-small">{t.cutoff} {Math.round(b.cutoff)} Hz</span>
            {/* logarithmic: 100 Hz to 8 kHz */}
            <input type="range" min={0} max={1} step={0.005} value={Math.log(b.cutoff / 100) / Math.log(80)}
              onChange={(e) => change({ cutoff: Math.round(100 * Math.pow(80, Number(e.target.value))) })} />
          </label>
          <label className="ws-bass-field">
            <span className="ws-dim ws-small">{t.resonance} {b.resonance}</span>
            <input type="range" min={0} max={30} step={1} value={b.resonance} onChange={(e) => change({ resonance: Number(e.target.value) })} />
          </label>
        </>
      )}
    </div>
  );
}
