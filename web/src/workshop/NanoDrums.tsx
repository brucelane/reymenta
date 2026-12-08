// The nanoPAD in the Workshop (2026-12-08, the user: finger drumming on its pads, its X-Y pad a low/high cut on the
// Strudel parts): on a track's screen and the Riff screen. Its pads play the kit's sounds at once, over whatever plays
// (GM notes -> bd, sd, hh...); its X-Y pad moves the engine's low cut (x) and high cut (y) on every part but the drums,
// back to neutral when the finger lifts. The engine (Strudel's chunk) loads when a nanoPAD is there.
import { useEffect, useRef, useState } from 'react';
import type { Lang } from '../i18n';
import { NANO_NOTES, XY_NEUTRAL, useNanoPad, useNanoLastNote, type NanoEvent } from '../nanopad';
import { DEFAULT_KIT, isKit } from './drums';

type Engine = typeof import('./strudelEngine');

/** GM drum notes (the nanoPAD's scene 1 and others) -> the Workshop's drum voices */
const GM_VOICE: Record<number, string> = {
  35: 'bd', 36: 'bd', 37: 'rim', 38: 'sd', 39: 'cp', 40: 'rim', 41: 'lt', 42: 'hh', 43: 'lt', 44: 'hh', 45: 'mt', 46: 'oh',
  47: 'mt', 48: 'ht', 49: 'cr', 50: 'ht', 51: 'rd', 52: 'cr', 53: 'rd', 55: 'cr', 57: 'cr', 59: 'rd',
};
const BY_PAD = NANO_NOTES.map((n) => GM_VOICE[n]);
export const voiceForNote = (note: number, index: number): string => GM_VOICE[note] ?? BY_PAD[(index >= 0 ? index : note) % BY_PAD.length];

/** The kit a patch's drums use most (`.bank("RolandTR808")`), undefined when it names none. */
export function kitOfCode(code?: string): string | undefined {
  const counts = new Map<string, number>();
  for (const m of (code ?? '').matchAll(/\.bank\(\s*["'`]([A-Za-z][A-Za-z0-9_-]{0,47})["'`]\s*\)/g)) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1);
  let best: string | undefined, n = 0;
  for (const [k, c] of counts) if (c > n) { best = k; n = c; }
  return best;
}

const TXT = {
  fr: { on: (kit: string) => `🎛 nanoPAD : ses pads jouent ${kit}, son pad X-Y coupe les basses / les aigus (sauf la batterie)`, tap: 'touchez la page une fois pour le son' },
  en: { on: (kit: string) => `🎛 nanoPAD: its pads play ${kit}, its X-Y pad cuts lows / highs (not the drums)`, tap: 'tap the page once for sound' },
};

export function NanoDrums({ lang, kit }: { lang: Lang; kit?: string }) {
  const k = kit && isKit(kit) ? kit : DEFAULT_KIT;
  const eng = useRef<Engine | null>(null);
  const [asleep, setAsleep] = useState(false);
  const connected = useNanoPad((e: NanoEvent) => {
    const m = eng.current;
    if (!m) return;
    if (e.k === 'xy') { const p = e.touch ? e : XY_NEUTRAL; m.setXYFilter(p.x, p.y); return; }
    if (e.on && !m.fingerDrum(voiceForNote(e.note, e.index), k, e.vel)) setAsleep(true);
  });
  // a nanoPAD there: the engine, the kit's sounds loaded; the audio wakes on the next tap if the browser keeps it asleep
  useEffect(() => {
    if (!connected) return;
    let alive = true;
    void import('./strudelEngine').then(async (m) => {
      if (!alive) return;
      eng.current = m;
      await m.initEngine().catch(() => undefined);
      if (!alive) return;
      m.warmKit(k, [...new Set(Object.values(GM_VOICE))]);
      setAsleep(m.audioState() !== 'running');
    });
    // a tap wakes the audio (inside the tap: the only way browsers allow), then the kit loads
    const wake = () => {
      const m = eng.current;
      if (!m || m.audioState() === 'running') return;
      m.resumeAudio();
      window.setTimeout(() => { if (m.audioState() === 'running') { setAsleep(false); m.warmKit(k, [...new Set(Object.values(GM_VOICE))]); } }, 300);
    };
    window.addEventListener('pointerdown', wake, { capture: true });
    return () => { alive = false; window.removeEventListener('pointerdown', wake, { capture: true }); };
  }, [connected, k]);
  const last = useNanoLastNote();
  // leaving the screen: the filter back to neutral
  useEffect(() => () => eng.current?.setXYFilter(XY_NEUTRAL.x, XY_NEUTRAL.y), []);
  if (!connected) return null;
  const T = TXT[lang];
  return <p className="ws-dim ws-nano">{T.on(k)}{asleep ? ` · ${T.tap}` : ''}{last ? ` · ♪ ${last}` : ''}</p>;
}
