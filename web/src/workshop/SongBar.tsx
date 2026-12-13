// The top of a track (2026-12-05, the user: "a play button on top to play the full song without having to dive into
// the panes, and buttons to Mute / Solo instruments"): ▶ / ■ the track's Strudel patch from the start, the bar it's at,
// and M / S per instrument (the parts of the patch's last stack(...)), acting at once while it plays (the engine reads
// them when the notes are queried). No level sliders on the phone (the user's choice); the patch's own mix line from
// the WebApp still applies. The engine (Strudel, a lazy chunk) loads when a track with a patch opens.
import { useEffect, useMemo, useRef, useState } from 'react';
import { parseMixParts } from '../../../src/core/strudelMixCode';
import type { ClockAt } from '../TabView';
import type { Lang } from '../i18n';

type Engine = typeof import('./strudelEngine');
const TXT = {
  fr: { play: '▶ Jouer le morceau', stop: '■ Arrêter', loading: 'Chargement…', bar: 'mesure', mute: 'Muet', solo: 'Solo' },
  en: { play: '▶ Play the song', stop: '■ Stop', loading: 'Loading…', bar: 'bar', mute: 'Mute', solo: 'Solo' },
};

export function SongBar({ lang, folder, code, onClock, showMix = true }: {
  lang: Lang; folder: string; code?: string; onClock: (c: ClockAt | undefined) => void;
  /** the Mute / Solo row and the ▶ button (2026-12-13: the track screen shows them in its Mix tab only, ▶ is the top
   *  bar's); without: the bar while it plays, and the clock */
  showMix?: boolean;
}) {
  const T = TXT[lang === 'fr' ? 'fr' : 'en'];
  const engRef = useRef<Engine | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [bar, setBar] = useState(0);
  const [err, setErr] = useState('');
  const [mix, setMix] = useState<{ muted: Record<string, boolean>; solo: Record<string, boolean> }>({ muted: {}, solo: {} });
  const parts = useMemo(() => (code ? parseMixParts(code)?.names ?? [] : []), [code]);

  useEffect(() => {
    if (!code) return;
    let alive = true;
    let unsub: (() => void) | undefined;
    void import('./strudelEngine').then((m) => {
      if (!alive) return;
      engRef.current = m;
      setReady(true);
      setMix(m.liveMixState());
      const on = (s: ReturnType<Engine['engineState']>) => setPlaying(s.playing && s.owner === 'patch');
      on(m.engineState());
      unsub = m.subscribe(on);
    });
    return () => { alive = false; unsub?.(); };
  }, [!!code]); // eslint-disable-line react-hooks/exhaustive-deps

  // another track: Mute / Solo start clear (they're names of this patch's parts)
  useEffect(() => {
    const clear = { muted: {}, solo: {} };
    setMix(clear);
    engRef.current?.setLiveMix(clear);
  }, [folder]);

  // the bar, and the clock the bass tab follows, while this song plays
  useEffect(() => {
    if (!playing) return;
    const m = engRef.current!;
    const tick = () => setBar(m.cycle());
    const clock = () => onClock({ msg: { t: 'clock', f: folder, p: 1, c: m.cycle(), s: m.engineState().cps }, at: performance.now() });
    clock();
    const a = window.setInterval(tick, 250);
    const b = window.setInterval(clock, 1000);
    return () => { window.clearInterval(a); window.clearInterval(b); onClock(undefined); };
  }, [playing, folder]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!code) return null;
  const toggle = () => {
    const m = engRef.current;
    if (!m) return;
    if (playing) { m.stop(); return; }
    m.resumeAudio(); // inside the tap, before any await
    setErr('');
    void m.play(code, 0, 'patch').catch((e) => setErr((e as Error)?.message ?? String(e)));
  };
  const flip = (kind: 'muted' | 'solo', name: string) => {
    const next = { ...mix, [kind]: { ...mix[kind], [name]: !mix[kind][name] } };
    setMix(next);
    engRef.current?.setLiveMix(next);
  };
  const anySolo = parts.some((n) => mix.solo[n]);
  return (
    <div className="ws-songbar">
      {(showMix || playing || err) && <div className="ws-songbar-row">
        {showMix && <button className="ws-songbar-play" onClick={toggle} disabled={!ready}>{!ready ? T.loading : playing ? T.stop : T.play}</button>}
        {playing && <span className="ws-dim">{T.bar} {Math.floor(bar) + 1}</span>}
        {err && <span className="pv-err">{err}</span>}
      </div>}
      {showMix && parts.length > 1 && (
        <div className="ws-songbar-parts">
          {parts.map((n) => (
            <span key={n} className={`ws-part${mix.muted[n] || (anySolo && !mix.solo[n]) ? ' silent' : ''}`}>
              <span className="ws-part-name">{n}</span>
              <button className={mix.muted[n] ? 'on' : ''} onClick={() => flip('muted', n)} aria-label={`${T.mute} ${n}`} title={T.mute}>M</button>
              <button className={mix.solo[n] ? 'on' : ''} onClick={() => flip('solo', n)} aria-label={`${T.solo} ${n}`} title={T.solo}>S</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default SongBar;
