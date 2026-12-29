// The app's one frame (2026-12-13, the user: "merge Join and Workshop, replace with the WebApp's menu/tabs"): a top
// bar (▶/■ the song being built or ■ whatever plays, its tempo, ⚙ settings) and a bottom tab bar like the WebApp's on
// a phone: Room (the show's room or the online jam) | Song | Setlists | Hydra | More. Every tab stays mounted while
// hidden (the room keeps its connection, the Workshop its screens).
// Later the same day (the user): the role buttons in the top bar like the WebApp's pane buttons (bass player, drummer,
// synth player: shell/role.ts), the title = the current track (shell/current.ts), no Setlists tab (in Song, as in
// the WebApp).
import { lazy, Suspense, useEffect, useState } from 'react';
import { CircleHelp, Disc3, Download, Drum, Eye, Guitar, Music, Piano, Settings, Smile, Sparkles, Users, Workflow } from 'lucide-react';
import type { Lang } from '../i18n';
import { songDraft, subscribeSong, updateSong } from './songStore';
import { engineReady, playSong, stopAll } from './transport';
import { useEvent } from '../event';
import { ROLES, VISUALS, currentRole, currentVisual, pickRole, pickVisual, subscribeRole, subscribeVisual, type Role, type VisualRole } from './role';
import { currentItem, subscribeCurrent } from './current';
import './shell.css';

const BassSoundRow = lazy(() => import('../workshop/BassSoundRow'));

// 2026-12-13 (the user): no Hydra, tuner or fretboard tab (Hydra is the top bar's visual button, the tuner and the
// fretboard the bass player's tools in Song) and the More menu's other items as tabs. 'hydra' stays a tab, out of
// the bottom bar.
// Artists and About in one tab (the user, same evening)
export type ShellTab = 'room' | 'song' | 'tracks' | 'grooves' | 'about' | 'data' | 'hydra';
export const SHELL_TABS: ShellTab[] = ['room', 'song', 'tracks', 'grooves', 'about', 'data', 'hydra'];
const BOTTOM_TABS: ShellTab[] = ['room', 'song', 'tracks', 'grooves', 'about', 'data'];
/** hidden at a visuals-only event (2026-12-29) */
const MUSIC_TABS: ShellTab[] = ['song', 'tracks', 'grooves', 'hydra'];
const TAB_KEY = 'reymenta:tab';
export function initialTab(fromShow: boolean): ShellTab {
  if (fromShow) return 'room';
  try {
    const v = localStorage.getItem(TAB_KEY);
    return v === 'setlists' || v === 'more' ? 'song' : v === 'artists' ? 'about' : SHELL_TABS.includes(v as ShellTab) ? v as ShellTab : 'room';
  } catch { return 'room'; }
}
export const saveTab = (t: ShellTab) => { try { localStorage.setItem(TAB_KEY, t); } catch { /* fine */ } };

const T = {
  fr: {
    tabs: { room: 'Salle', song: 'Morceau', tracks: 'Biblio', grooves: 'Grooves', about: 'Infos', data: 'Données', hydra: 'Hydra' } as Record<ShellTab, string>,
    roles: { bass: 'Je joue de la basse', drums: 'Je joue de la batterie', keys: 'Je joue du synthé' } as Record<Role, string>,
    visuals: { hydra: 'Hydra : je code des visuels', anim: 'Mon animation à l’écran', avatar: 'Mon avatar à l’écran' } as Record<VisualRole, string>,
    play: 'Jouer le morceau', stop: 'Tout arrêter', untitled: 'Morceau sans titre', noSong: 'Aucun morceau : onglet Morceau', bpm: 'bpm', settings: 'Réglages',
    lang: 'Langue', bass: 'Son de la basse (téléphone)', room: 'La salle', leave: 'Quitter la salle', close: 'Fermer', version: 'Version',
  },
  en: {
    tabs: { room: 'Room', song: 'Song', tracks: 'Library', grooves: 'Grooves', about: 'About', data: 'Data', hydra: 'Hydra' } as Record<ShellTab, string>,
    roles: { bass: 'I play bass', drums: 'I play drums', keys: 'I play synth' } as Record<Role, string>,
    visuals: { hydra: 'Hydra: I code visuals', anim: 'My animation on screen', avatar: 'My avatar on screen' } as Record<VisualRole, string>,
    play: 'Play the song', stop: 'Stop everything', untitled: 'Untitled song', noSong: 'No song: Song tab', bpm: 'bpm', settings: 'Settings',
    lang: 'Language', bass: 'Bass sound (phone)', room: 'The room', leave: 'Leave the room', close: 'Close', version: 'Version',
  },
};
const ICONS = { room: Users, song: Music, tracks: Disc3, grooves: Workflow, about: CircleHelp, data: Download, hydra: Sparkles };
const ROLE_ICONS = { bass: Guitar, drums: Drum, keys: Piano };
const VISUAL_ICONS = { hydra: Sparkles, anim: Eye, avatar: Smile };

export function Shell({ lang, setLang, tab, setTab, playing: otherPlaying, room, roomInfo, roomTitle, onLeave, extra, children }: {
  lang: Lang; setLang: (l: Lang) => void; tab: ShellTab; setTab: (t: ShellTab) => void;
  /** something of the room plays (the loop on the phone's own synth): ■ shows */
  playing: boolean;
  /** the Room tab's content */
  room: React.ReactNode;
  /** who I am in the room, for the settings sheet ("" not in a room) */
  roomInfo: string;
  /** the room's track (the jam's title), shown while the Room tab is in front */
  roomTitle?: string;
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
  // a visuals-only event (web/src/event.ts): DJs play, so no instruments, no music tabs, no Hydra, no ▶
  const ev = useEvent();
  const visualsOnly = ev.mode === 'visuals';
  const bottomTabs = visualsOnly ? BOTTOM_TABS.filter((id) => !MUSIC_TABS.includes(id)) : BOTTOM_TABS;
  useEffect(() => { if (visualsOnly && MUSIC_TABS.includes(tab)) setTab('room'); }, [visualsOnly, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const [role, setRoleState] = useState(currentRole);
  useEffect(() => subscribeRole(setRoleState), []);
  const [visual, setVisualState] = useState(currentVisual);
  useEffect(() => subscribeVisual(setVisualState), []);
  // a visual is lit while what it opened is in front (Hydra's tab, or the room), else the instrument is
  const visualOn = visual && (tab === 'room' || (visual === 'hydra' && tab === 'hydra')) ? visual : '';
  const [cur, setCur] = useState(currentItem);
  useEffect(() => subscribeCurrent(setCur), []);
  const song = draft.song;
  const playing = engine.playing || otherPlaying;
  // the tempo is the song draft's: shown while it is what ▶ plays
  const songCurrent = !cur?.play;
  const title = visualsOnly && ev.title ? ev.title.replace(/\s*\(.*$/, '') : tab === 'room' && roomTitle ? roomTitle
    : engine.playing && cur?.owner && engine.owner !== cur.owner ? `♪ ${engine.owner}`
    : cur?.title || (song ? song.title || t.untitled : t.noSong);
  const canPlay = !!cur?.play || !!song;
  const bpm = song?.bpm ?? 100;
  const setBpm = (v: number) => updateSong((s) => ({ ...s, bpm: Math.min(240, Math.max(40, Math.round(v))) }));

  return (
    <div className="shell">
      <header className="shell-top">
        <span className="shell-roles" role="group">
          {!visualsOnly && ROLES.map((r) => {
            const Icon = ROLE_ICONS[r];
            return (
              <button key={r} className={role === r && !visualOn ? 'on' : ''} aria-pressed={role === r && !visualOn} title={t.roles[r]} aria-label={t.roles[r]}
                onClick={() => {
                  pickRole(r);
                  // into the song being written (Song tab); inside a room, the room's instrument instead (JamView)
                  if (!(tab === 'room' && roomInfo)) setTab('song');
                }}><Icon aria-hidden /></button>
            );
          })}
          {!visualsOnly && <span className="shell-sep" aria-hidden />}
          {VISUALS.filter((v) => !visualsOnly || v !== 'hydra').map((v) => {
            const Icon = VISUAL_ICONS[v];
            return (
              <button key={v} className={visualOn === v ? 'on' : ''} aria-pressed={visualOn === v} title={t.visuals[v]} aria-label={t.visuals[v]}
                onClick={() => {
                  // a room takes it (the online room's Visuals, the show room's animation or avatar); else Hydra's
                  // sketches, or the room's join card for the projector's ones
                  const handled = pickVisual(v);
                  setTab(handled || v !== 'hydra' ? 'room' : 'hydra');
                }}><Icon aria-hidden /></button>
            );
          })}
        </span>
        {/* never greyed out: with nothing to play yet it opens the Song tab, where a song starts (2026-12-13) */}
        {!visualsOnly && <button className={`shell-play${playing ? ' on' : ''}`} title={playing ? t.stop : canPlay ? t.play : t.noSong}
          aria-label={playing ? t.stop : t.play}
          onClick={() => {
            if (playing) stopAll();
            else if (!canPlay) setTab('song');
            else void (cur?.play ? cur.play() : playSong()).catch(() => undefined);
          }}>{playing ? '■' : '▶'}</button>}
        <span className="shell-what" title={title}>{title}</span>
        {!visualsOnly && song && songCurrent && tab !== 'room' && (
          <span className="shell-bpm">
            <button aria-label="−" onClick={() => setBpm(bpm - 1)}>−</button>
            <input type="number" inputMode="numeric" min={40} max={240} value={bpm} aria-label={t.bpm}
              onChange={(e) => { const v = Number(e.target.value); if (v >= 40 && v <= 240) setBpm(v); }} />
            <button aria-label="+" onClick={() => setBpm(bpm + 1)}>+</button>
          </span>
        )}
        <button className="shell-gear" aria-label={t.settings} title={t.settings} onClick={() => setSheet(true)}><Settings aria-hidden /></button>
      </header>

      <div className="shell-body">
        <div className="shell-pane" hidden={tab !== 'room'}>{room}</div>
        <div className="shell-pane" hidden={tab === 'room'}>{children}</div>
      </div>

      <nav className="shell-tabs" role="tablist">
        {bottomTabs.map((id) => {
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
            {!visualsOnly && <><h3>{t.bass}</h3>
            <Suspense fallback={<p className="small">…</p>}><BassSoundRow lang={lang} /></Suspense></>}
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
