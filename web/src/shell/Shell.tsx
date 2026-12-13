// The app's one frame (2026-12-13, the user: "merge Join and Workshop, replace with the WebApp's menu/tabs"): a top
// bar (▶/■ the song being built or ■ whatever plays, its tempo, ⚙ settings) and a bottom tab bar like the WebApp's on
// a phone: Room (the show's room or the online jam) | Song | Setlists | Hydra | More. Every tab stays mounted while
// hidden (the room keeps its connection, the Workshop its screens).
import { lazy, Suspense, useEffect, useState } from 'react';
import { Ellipsis, ListMusic, Music, Settings, Sparkles, Users } from 'lucide-react';
import type { Lang } from '../i18n';
import { songDraft, subscribeSong, updateSong } from './songStore';
import { engineReady, playSong, stopAll } from './transport';
import './shell.css';

const BassSoundRow = lazy(() => import('../workshop/BassSoundRow'));

export type ShellTab = 'room' | 'song' | 'setlists' | 'hydra' | 'more';
export const SHELL_TABS: ShellTab[] = ['room', 'song', 'setlists', 'hydra', 'more'];
const TAB_KEY = 'reymenta:tab';
export function initialTab(fromShow: boolean): ShellTab {
  if (fromShow) return 'room';
  try { const v = localStorage.getItem(TAB_KEY) as ShellTab; return SHELL_TABS.includes(v) ? v : 'room'; } catch { return 'room'; }
}
export const saveTab = (t: ShellTab) => { try { localStorage.setItem(TAB_KEY, t); } catch { /* fine */ } };

const T = {
  fr: {
    tabs: { room: 'Salle', song: 'Morceau', setlists: 'Setlists', hydra: 'Hydra', more: 'Plus' } as Record<ShellTab, string>,
    play: 'Jouer le morceau', stop: 'Tout arrêter', noSong: 'Aucun morceau : onglet Morceau', bpm: 'bpm', settings: 'Réglages',
    lang: 'Langue', bass: 'Son de la basse (téléphone)', room: 'La salle', leave: 'Quitter la salle', close: 'Fermer', version: 'Version',
  },
  en: {
    tabs: { room: 'Room', song: 'Song', setlists: 'Setlists', hydra: 'Hydra', more: 'More' } as Record<ShellTab, string>,
    play: 'Play the song', stop: 'Stop everything', noSong: 'No song: Song tab', bpm: 'bpm', settings: 'Settings',
    lang: 'Language', bass: 'Bass sound (phone)', room: 'The room', leave: 'Leave the room', close: 'Close', version: 'Version',
  },
};
const ICONS = { room: Users, song: Music, setlists: ListMusic, hydra: Sparkles, more: Ellipsis };

export function Shell({ lang, setLang, tab, setTab, playing: otherPlaying, room, roomInfo, onLeave, extra, children }: {
  lang: Lang; setLang: (l: Lang) => void; tab: ShellTab; setTab: (t: ShellTab) => void;
  /** something of the room plays (the loop on the phone's own synth): ■ shows */
  playing: boolean;
  /** the Room tab's content */
  room: React.ReactNode;
  /** who I am in the room, for the settings sheet ("" not in a room) */
  roomInfo: string;
  onLeave?: () => void;
  /** more lines in the settings sheet (the Play Store test, privacy) */
  extra?: React.ReactNode;
  /** the other tabs' content (the Workshop) */
  children: React.ReactNode;
}) {
  const t = T[lang];
  const [draft, setDraft] = useState(songDraft);
  useEffect(() => subscribeSong(setDraft), []);
  const [engine, setEngine] = useState<{ playing: boolean; owner: string }>({ playing: false, owner: '' });
  useEffect(() => {
    let unsub = () => {};
    const off = engineReady((e) => { unsub = e.subscribe((s) => setEngine({ playing: s.playing, owner: s.owner })); setEngine(e.engineState()); });
    return () => { off(); unsub(); };
  }, []);
  const [sheet, setSheet] = useState(false);
  const song = draft.song;
  const playing = engine.playing || otherPlaying;
  const bpm = song?.bpm ?? 100;
  const setBpm = (v: number) => updateSong((s) => ({ ...s, bpm: Math.min(240, Math.max(40, Math.round(v))) }));

  return (
    <div className="shell">
      <header className="shell-top">
        <button className={`shell-play${playing ? ' on' : ''}`} disabled={!playing && !song} title={playing ? t.stop : song ? t.play : t.noSong}
          aria-label={playing ? t.stop : t.play}
          onClick={() => { if (playing) stopAll(); else void playSong(); }}>{playing ? '■' : '▶'}</button>
        <span className="shell-what">
          {engine.playing && engine.owner !== 'song' ? `♪ ${engine.owner}` : song ? (song.title || t.tabs.song) : t.noSong}
        </span>
        {song && (
          <span className="shell-bpm">
            <button aria-label="−" onClick={() => setBpm(bpm - 1)}>−</button>
            <input type="number" inputMode="numeric" min={40} max={240} value={bpm} aria-label={t.bpm}
              onChange={(e) => { const v = Number(e.target.value); if (v >= 40 && v <= 240) setBpm(v); }} />
            <button aria-label="+" onClick={() => setBpm(bpm + 1)}>+</button>
            <small>{t.bpm}</small>
          </span>
        )}
        <button className="shell-gear" aria-label={t.settings} title={t.settings} onClick={() => setSheet(true)}><Settings aria-hidden /></button>
      </header>

      <div className="shell-body">
        <div className="shell-pane" hidden={tab !== 'room'}>{room}</div>
        <div className="shell-pane" hidden={tab === 'room'}>{children}</div>
      </div>

      <nav className="shell-tabs" role="tablist">
        {SHELL_TABS.map((id) => {
          const Icon = ICONS[id];
          return (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
              <Icon aria-hidden /><span>{t.tabs[id]}</span>
            </button>
          );
        })}
      </nav>

      {sheet && (
        <div className="shell-sheet" role="dialog" aria-label={t.settings} onClick={(e) => { if (e.target === e.currentTarget) setSheet(false); }}>
          <section>
            <h2>{t.settings}</h2>
            <div className="shell-row">
              <span>{t.lang}</span>
              <button className={lang === 'fr' ? 'on' : ''} onClick={() => setLang('fr')}>FR</button>
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
            </div>
            <h3>{t.bass}</h3>
            <Suspense fallback={<p className="small">…</p>}><BassSoundRow lang={lang} /></Suspense>
            {roomInfo && (
              <>
                <h3>{t.room}</h3>
                <div className="shell-row"><span>{roomInfo}</span>{onLeave && <button onClick={() => { setSheet(false); onLeave(); }}>{t.leave}</button>}</div>
              </>
            )}
            {extra}
            <p className="small">{t.version} {__APP_VERSION__}</p>
            <button className="big" onClick={() => setSheet(false)}>{t.close}</button>
          </section>
        </div>
      )}
    </div>
  );
}
