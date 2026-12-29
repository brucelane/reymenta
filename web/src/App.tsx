import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { EMOJIS, MAX_RIFF_NOTES, type JamBeatMsg, type JamStateMsg, type JamVisualsMsg, type PhoneMessage, type ServerMessage, type TabMsg, type ShaderMsg } from '../../src/room/protocol';
import { avatarFile } from '../../src/room/avatars';
import { TabView, type ClockAt } from './TabView';
import { Showcase } from './Showcase';
import { loadEventConfig, receiveEvent, useEvent } from './event';
import { connect, joinBase, fromShowLink, gateOpensAt, isNativeApp, phoneId, savedServer, saveServer, saveShowCode, showCode, type Connection, type Status } from './connection';
import { discoverServer, probe } from './discovery';
import { ANIM_PREVIEW, AnimPick, ScenePreview, hasScenePreview } from './jam/VisualPick';
import { initialLang, saveLang, texts, type Lang } from './i18n';
import { debugSensors, demoMotion, requestMotionPermission, startMotion, type Motion } from './sensors';
import type { JamRole, JamTab } from './jam/JamView';
import type { Riff } from './workshop/riff';
import type { SendResult } from './jam/RoomRiff';
import type { LocalPlay } from './jam/localPlay';

// the Workshop (studies/reymenta-workshop.md step 3): loaded only when opened, so the Show page stays small
const Workshop = lazy(() => import('./workshop/Workshop'));
import { Shell, initialTab, saveTab, type ShellTab } from './shell/Shell';
import { onStopAll } from './shell/transport';
import { setVisual, subscribeRolePick, subscribeVisualPick } from './shell/role';
import type { WsTab } from './workshop/Workshop';
// the tuner (2026-11-20): its own chunk, loaded when opened
// the Jam (2026-11-20, studies/reymenta-jam.md): its own chunk
const JamView = lazy(() => import('./jam/JamView'));
const VisBackground = lazy(() => import('./jam/VisBackground'));
const OnlineJam = lazy(() => import('./jam/online/OnlineJam'));
// the instruments' Riff tab (2026-12-13): the Workshop's riff editor, looped in Live through the audience server
const RoomRiff = lazy(() => import('./jam/RoomRiff'));
/** where a request to join the Android app's Google Play test goes */
const TEST_EMAIL = 'batchass06@gmail.com';

/**
 * Which room "Join" opens (2026-12-13, one Join button instead of Show | Jam | Online jam): the show's room when the
 * page comes from the show (the app, the LAN page, the QR's link with its code) or the show window is open on
 * live.brucelane.fr; else the online jam, played from home. The site's gate says which (a 403 "closed" or a 503 = no
 * show now); asked once when the start screen opens, so the tap doesn't wait (motion permission must come from it).
 */
type RoomKind = 'site' | 'online';
const LAN_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)|\.(local|home|lan)$/;
function initialRoomKind(): RoomKind | undefined {
  const q = new URLSearchParams(location.search);
  if (q.get('jam') === 'online') return 'online';
  if (isNativeApp || fromShowLink || q.has('room') || LAN_HOST.test(location.hostname)) return 'site';
  return undefined; // asked to the gate
}
async function askRoomKind(): Promise<RoomKind> {
  try {
    const ctl = new AbortController();
    const timer = window.setTimeout(() => ctl.abort(), 5000);
    const res = await fetch(`/api/join?id=roomkind${Math.random().toString(36).slice(2, 10)}`, { cache: 'no-store', signal: ctl.signal });
    window.clearTimeout(timer);
    if (res.status === 503) return 'online';
    if (res.status === 403) return /"closed"/.test(await res.text()) ? 'online' : 'site';
    return 'site';
  } catch { return 'site'; }
}

/** The room's visual roles, after the instruments. */
type VisualRole = '' | 'anim' | 'avatar';

interface Me { slot: number; x: number; y: number; count: number; name: { fr: string; en: string }; hue: number; avatar?: number }

export function App() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [joined, setJoined] = useState(false);
  const [status, setStatus] = useState<Status>('closed');
  const [me, setMe] = useState<Me | undefined>();
  const [full, setFull] = useState(false);
  const [sensors, setSensors] = useState(true);
  const [code, setCode] = useState(showCode);
  // the emoji row: hidden until the track playing opens it (the server says so, 2026-11-17); ?demo always shows it
  const [emojis, setEmojis] = useState(demoMotion);
  // the bass tab view (2026-11-19): the server sends the playing track's tab and clock only while it's open
  const [tabOpen, setTabOpen] = useState(false);
  // the playing track has a bass tab (server's {t:"hastab"}): the Bass tab button shows only then (2026-12-11)
  const [hasTab, setHasTab] = useState(false);
  // a visual role instead of an instrument (2026-11-28; since 2026-12-13 the Show itself: one room for all)
  const [jamVisual, setJamVisual] = useState<VisualRole>('');
  // the projector scenes and the room's vote, this phone's vote (kept for a reconnect, like the track)
  // my own animation on the projector (2026-12-13: no more vote, each person picks theirs), kept for a reconnect
  const [myAnim, setMyAnim] = useState(0);
  const animRef = useRef(0);
  const pickAnim = (k: number) => { animRef.current = k; setMyAnim(k); conn.current?.send({ t: 'ja', k }); };
  // the Jam track this phone plays (2026-11-28): the server forgets it when the phone reconnects (screen asleep, a
  // Wi-Fi blip), and the phone fell back to the track list; it's picked again after the welcome
  const jamTrackRef = useRef(-1);
  const [jamState, setJamState] = useState<JamStateMsg | undefined>();
  // the top bar's visuals (2026-12-13): the show room takes my animation and my avatar while the show runs (picked
  // before that, they open once it does); an instrument tapped leaves them and opens that instrument (JamView)
  const roomRef = useRef({ me: false, sh: false });
  roomRef.current = { me: !!me, sh: !!jamState?.sh };
  const pendingVisual = useRef<VisualRole>('');
  const [pickOnMount, setPickOnMount] = useState(false);
  const openVisual = (v: VisualRole) => {
    if (jamTrackRef.current >= 0) { jamTrackRef.current = -1; conn.current?.send({ t: 'jt', k: -1 }); }
    setJamVisual(v);
  };
  useEffect(() => subscribeVisualPick((v) => {
    if (v === 'hydra') return false;
    if (roomRef.current.me && roomRef.current.sh) { openVisual(v); return true; }
    pendingVisual.current = v;
    return false;
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (me && jamState?.sh && pendingVisual.current) { openVisual(pendingVisual.current); pendingVisual.current = ''; }
  }, [me, jamState?.sh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => subscribeRolePick(() => {
    pendingVisual.current = '';
    setJamVisual((cur) => { if (cur) setPickOnMount(true); return ''; });
  }), []);
  const [jamBeat, setJamBeat] = useState<{ msg: JamBeatMsg; at: number } | undefined>();
  // the instruments on the phone's own synth (2026-12-13) while Live isn't there (no Link peer) or the jam is closed:
  // pads, knobs and the riff loop play here instead of going to the server (only this phone hears them)
  const localRef = useRef<LocalPlay | undefined>(undefined);
  const [localLoop, setLocalLoop] = useState(false);
  // the shell's ■ stops my loops too: on this phone, and mine in Live (the server's)
  const loopMineRef = useRef(false);
  loopMineRef.current = jamState?.mr === 1;
  useEffect(() => onStopAll(() => {
    if (localRef.current?.looping) { localRef.current.stopRiff(); setLocalLoop(false); }
    if (loopMineRef.current) conn.current?.send({ t: 'jr', n: [], s: 16 });
  }), []);
  const wsSeen = useRef(false);
  const local = !!jamState && jamState.tracks.length > 0 && !(jamState.on && jamState.lv);
  useEffect(() => {
    if (local && !localRef.current) void import('./jam/localPlay').then(({ LocalPlay }) => { localRef.current ??= new LocalPlay(jamState?.bpm); });
    if (!local && localRef.current?.looping) { localRef.current.stopRiff(); setLocalLoop(false); } // Live took over
  }, [local]); // eslint-disable-line react-hooks/exhaustive-deps
  const leaveJam = () => { setVisual(''); pendingVisual.current = ''; jamTrackRef.current = -1; if (animRef.current) conn.current?.send({ t: 'ja', k: 0 }); animRef.current = 0; setMyAnim(0); setJamVisual(''); conn.current?.send({ t: 'jam', on: false }); conn.current?.send({ t: 'vis', on: false }); };
  const tabOpenRef = useRef(false);
  const [tab, setTab] = useState<TabMsg | undefined>();
  const [clock, setClock] = useState<ClockAt | undefined>();
  // the show's visuals behind the jam (2026-11-21): the playing folder's shader, rendered here (jam/VisBackground.tsx)
  const [visShader, setVisShader] = useState<ShaderMsg | undefined>();
  // the Song tab of an instrument opens the tab view (the server sends the tab and its clock only then)
  const setTabView = (on: boolean) => {
    if (tabOpenRef.current === on) return;
    tabOpenRef.current = on;
    setTabOpen(on);
    conn.current?.send({ t: 'tab', on });
  };
  const conn = useRef<Connection | undefined>(undefined);
  const motion = useRef<Motion>({ tx: 0, ty: 0, sh: 0 });
  const touch = useRef({ to: 0 as 0 | 1, px: 0.5, py: 0.5 });
  const [, redraw] = useState(0);
  const t = texts(lang);

  const switchLang = (l: Lang) => { setLang(l); saveLang(l); };
  // the shell's tab (2026-12-13: Room | Song | Hydra | More (Setlists inside Song since the same evening), the last one remembered; a show link opens the
  // room); the Workshop (every tab but Room) is loaded the first time one of its tabs opens, then kept
  const [shellTab, setShellTabState] = useState<ShellTab>(() => initialTab(fromShowLink || /[?&](room|jam)=/.test(location.search)));
  const [wsTab, setWsTab] = useState<WsTab>(() => (shellTab === 'room' ? 'song' : shellTab));
  const setShellTab = (x: ShellTab) => { setShellTabState(x); saveTab(x); if (x !== 'room') setWsTab(x); };
  // which room Join opens (see initialRoomKind)
  const [roomKind, setRoomKind] = useState<RoomKind | undefined>(initialRoomKind);
  useEffect(() => { if (!roomKind) void askRoomKind().then(setRoomKind); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the event (web/src/event.ts): a visuals-only night shows only the visual roles; the dark look
  const ev = useEvent();
  useEffect(() => loadEventConfig(joinBase()), []);
  // the online Jam (2026-11-26): from home, players' browsers play together (jam/online); ?jam=online opens it
  const [online, setOnlineState] = useState(() => new URLSearchParams(location.search).get('jam') === 'online');
  const setOnline = (on: boolean) => {
    setOnlineState(on);
    if (!on && location.search) history.replaceState(null, '', location.pathname); // the room link is done with
  };

  // connected but no welcome after a few seconds: the show (the audience server) isn't running yet
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (status !== 'open' || me) { setWaiting(false); return; }
    const timer = window.setTimeout(() => setWaiting(true), 4000);
    return () => window.clearTimeout(timer);
  }, [status, me]);

  // the app finds the audience server by itself (last address, mDNS, Wi-Fi scan) unless one was typed
  const [server, setServer] = useState(savedServer);
  const [search, setSearch] = useState<'' | 'searching' | 'found' | 'notfound'>('');
  useEffect(() => {
    if (!isNativeApp) return;
    const saved = savedServer();
    let cancelled = false;
    (async () => {
      // a saved address that no longer answers (2026-11-28: the PC's address changed, .54 -> .34, and the app stayed on
      // "Connexion…" forever) is replaced by the server found on the Wi-Fi; one that answers is kept
      if (saved && (await probe(saved, 1500))) return;
      if (cancelled) return;
      setSearch('searching');
      const found = await discoverServer();
      if (cancelled) return;
      if (found && savedServer() === saved && found !== saved) { saveServer(found); setServer(found); setSearch('found'); conn.current?.retryNow(); }
      else setSearch(found ? 'found' : 'notfound');
    })();
    return () => { cancelled = true; };
  }, []);

  // back to the start screen (Join | Workshop) from the room: leaves it, stops the sensors
  const stopMotionRef = useRef<() => void>(() => {});
  const goHome = () => {
    leaveJam();
    localRef.current?.close(); localRef.current = undefined; setLocalLoop(false);
    if (tabOpenRef.current) { tabOpenRef.current = false; conn.current?.send({ t: 'tab', on: false }); }
    stopMotionRef.current();
    stopMotionRef.current = () => {};
    conn.current?.close();
    conn.current = undefined;
    setTabOpen(false); setHasTab(false); setTab(undefined); setClock(undefined); setVisShader(undefined);
    setJamState(undefined); setJamBeat(undefined); setMe(undefined); setFull(false); setStatus('closed');
    setEmojis(demoMotion);
    setJoined(false);
  };

  const join = async () => {
    setJoined(true);
    const ok = await requestMotionPermission(); // must run inside the tap
    setSensors(ok);
    const stopMotion = ok ? startMotion(motion.current) : () => {};
    stopMotionRef.current = stopMotion;
    const id = phoneId();
    conn.current = connect(
      () => ({ t: 'hello', id, lang }),
      (msg: ServerMessage) => {
        if (msg.t === 'welcome') {
          setFull(false);
          setMe((m) => ({ slot: msg.slot, x: msg.x, y: msg.y, count: m?.count ?? msg.slot + 1, name: msg.name, hue: msg.hue, avatar: msg.avatar }));
          // after a reconnect the server has forgotten the open tab view
          if (tabOpenRef.current) conn.current?.send({ t: 'tab', on: true });
          // the room: the jam and the visuals behind it, the track and the scene vote again after a reconnect
          conn.current?.send({ t: 'jam', on: true });
          conn.current?.send({ t: 'vis', on: true });
          if (jamTrackRef.current >= 0) conn.current?.send({ t: 'jt', k: jamTrackRef.current });
          if (animRef.current > 0) conn.current?.send({ t: 'ja', k: animRef.current });
        } else if (msg.t === 'place') {
          setMe((m) => (m ? { ...m, slot: msg.slot, x: msg.x, y: msg.y, count: msg.count } : m));
        } else if (msg.t === 'full') {
          setFull(true);
        } else if (msg.t === 'emojis') {
          setEmojis(msg.on);
        } else if (msg.t === 'event') {
          receiveEvent(msg);
        } else if (msg.t === 'hastab') {
          setHasTab(msg.on);
        } else if (msg.t === 'tab') {
          setTab(msg);
        } else if (msg.t === 'shader') {
          setVisShader(msg);
        } else if (msg.t === 'clock') {
          setClock({ msg, at: performance.now() });
        } else if (msg.t === 'jam') {
          setJamState(msg);
          // only a track that's set is remembered: the -1 a reconnect brings first mustn't erase it (the phone's own
          // "change track" clears it below, in leaveJam and through its send)
          if (typeof msg.mine === 'number' && msg.mine >= 0) jamTrackRef.current = msg.mine;
        } else if (msg.t === 'jvs') {
          // the scene vote's state: no vote on the phone since 2026-12-13 (own animations)
        } else if (msg.t === 'jbeat') {
          setJamBeat({ msg, at: performance.now() });
        }
      },
      setStatus,
    );
    // keep the screen on while playing (released by the browser when the page is hidden)
    try { await (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<unknown> } }).wakeLock?.request('screen'); } catch { /* not supported */ }
    window.addEventListener('pagehide', () => { stopMotion(); conn.current?.close(); }, { once: true });
  };

  // send the inputs that changed, at most 10 times a second
  useEffect(() => {
    if (!joined) return;
    let last = { tx: 9, ty: 9, sh: 9, to: 9, px: 9, py: 9 };
    const r = (v: number) => Math.round(v * 100) / 100;
    const timer = window.setInterval(() => {
      const now = { tx: r(motion.current.tx), ty: r(motion.current.ty), sh: r(motion.current.sh), ...touch.current };
      const changed = Math.abs(now.tx - last.tx) > 0.02 || Math.abs(now.ty - last.ty) > 0.02 || Math.abs(now.sh - last.sh) > 0.03
        || now.to !== last.to || (now.to === 1 && (Math.abs(now.px - last.px) > 0.01 || Math.abs(now.py - last.py) > 0.01));
      if (!changed) return;
      conn.current?.send({ t: 'in', tx: now.tx, ty: now.ty, sh: now.sh, to: now.to, ...(now.to ? { px: r(now.px), py: r(now.py) } : {}) });
      last = now;
      redraw((n) => n + 1);
    }, 100);
    return () => window.clearInterval(timer);
  }, [joined]);

  const onPointer = (e: React.PointerEvent<HTMLDivElement>, down: boolean) => {
    const rect = e.currentTarget.getBoundingClientRect();
    touch.current = {
      to: down ? 1 : 0,
      px: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      py: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  // the Android app: still in Google Play's internal test (Play's search never shows it), so the button asks to join it by
  // email (the tester's Google account goes on the test list); on the web page only (not inside the app, not on iPhones)
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const playBadge = !isNativeApp && !isIos && !demoMotion && (
    <a className="play-badge" href={`mailto:${TEST_EMAIL}?subject=${encodeURIComponent(t.testSubject)}&body=${encodeURIComponent(t.testBody)}`}>
      <span aria-hidden="true">✉</span> {t.googlePlay}
    </a>
  );

  const langSwitch = (
    <div className="lang">
      <button className={lang === 'fr' ? 'on' : ''} onClick={() => switchLang('fr')}>FR</button>
      <button className={lang === 'en' ? 'on' : ''} onClick={() => switchLang('en')}>EN</button>
    </div>
  );

  // the Room tab: the online jam, the Join card, or the show's room (below)
  let roomNode: React.ReactNode = null;
  if (!joined && online) {
    roomNode = (
      <Suspense fallback={<main className="join"><p className="tagline">…</p></main>}>
        <OnlineJam lang={lang} langSwitch={null} onHome={() => setOnline(false)} onSite={() => { setOnline(false); setRoomKind('site'); void join(); }} />
      </Suspense>
    );
  } else if (!joined) {
    roomNode = (
      <main className="join">
        <h1><Showcase lang={lang} /></h1>
        <p className="tagline">{t.tagline}</p>
        {isNativeApp && (
          <label className="server">
            {t.server}
            <input value={server} placeholder="192.168.1.54:5191" inputMode="url"
              onChange={(e) => { setServer(e.target.value); saveServer(e.target.value); }} />
            {search && <span className="search">{t.search[search]}</span>}
          </label>
        )}
        <button className="big" disabled={!roomKind} onClick={() => { if (roomKind === 'online') setOnline(true); else void join(); }}>
          {t.join}<small className="join-sub">{ev.mode === 'visuals' ? t.joinVisuals : roomKind === 'online' ? t.joinOnline : t.joinSite}</small>
        </button>
        {ev.mode !== 'visuals' && <button className="workshop-btn" onClick={() => setShellTab('song')}>{t.workshop}</button>}
        <p className="small">{t.privacy}</p>
      </main>
    );
  }

  const hue = me?.hue ?? (ev.theme === 'dark' ? 0 : 220);
  const m = motion.current;
  const roles: JamRole[] = [
    { id: 'anim', icon: '✨', name: t.visPad, sub: t.visPadSub },
    { id: 'avatar', icon: '🙂', name: t.visEmo, sub: t.visEmoSub },
  ];
  // the room's beat (Live's through the server, else the jam's tempo), extrapolated: the riff's playhead
  const beatAt = () => {
    if (local) return localRef.current?.beat();
    if (!jamBeat) return undefined;
    return jamBeat.msg.b + (jamBeat.msg.p ? ((performance.now() - jamBeat.at) / 60000) * jamBeat.msg.bpm : 0);
  };
  // riff.ts comes with RoomRiff's chunk (already loaded when its tab sends): the first page stays small
  const sendRiff = (r: Riff) => import('./workshop/riff').then(({ riffMidi }): SendResult => {
    const n = riffMidi(r);
    if (n.length > MAX_RIFF_NOTES) return 'many'; // the server would refuse it silently
    if (local && jamState && localRef.current) {
      localRef.current.riff(jamState, jamState.mine, n, r.bars * 16, jamState.bpm);
      setLocalLoop(true);
      return 'ok';
    }
    conn.current?.send({ t: 'jr', n, s: r.bars * 16 });
    return 'ok';
  });
  const stopRiff = () => {
    if (localRef.current?.looping) { localRef.current.stopRiff(); setLocalLoop(false); }
    conn.current?.send({ t: 'jr', n: [], s: 16 });
  };
  // an instrument's tabs after Play: Riff (write a loop: tab and piano roll for notes, the grid for drums), Song (the
  // playing track's bass tab, when it has one)
  const instrumentTabs = (track: { k: string; base: number }): JamTab[] => {
    const out: JamTab[] = [];
    if (track.k === 'notes' || track.k === 'drums') {
      const parts = track.k === 'drums' ? (['drums'] as const) : track.base < 48 ? (['bass', 'keys'] as const) : (['keys', 'bass'] as const);
      out.push({
        id: 'riff', label: t.riffTab,
        node: <Suspense fallback={<p className="small">…</p>}>
          <RoomRiff lang={lang} kind={track.k === 'drums' ? 'drums' : parts[0]} parts={[...parts]} beatAt={beatAt}
            looping={local ? localLoop : jamState?.mr === 1} onSend={sendRiff} onStop={stopRiff} />
        </Suspense>,
      });
    }
    if (hasTab || tabOpen) out.push({ id: 'song', label: t.songTab, node: <SongTab open={setTabView}><TabView tab={tab} clock={clock} texts={t} /></SongTab> });
    return out;
  };
  const onRole = (id: string) => {
    // a visual role: no instrument (its notes and knobs released by the server)
    if (jamTrackRef.current >= 0) { jamTrackRef.current = -1; conn.current?.send({ t: 'jt', k: -1 }); }
    setPickOnMount(false);
    setJamVisual(id as VisualRole);
    setVisual(id as VisualRole);
  };
  if (joined) roomNode = (
    <main className="play" style={{ ['--hue' as string]: hue }}>
      <header>
        <button className="tab-toggle home-btn" onClick={goHome}>{t.leave}</button>
        {me ?<>{me.avatar !== undefined && me.avatar >= 0 && <img className="avatar" src={`${import.meta.env.BASE_URL}avatars/${avatarFile(me.avatar)}`} alt="" />}<span className="who"><b className="name" title={t.youAre}>{me.name[lang]}</b></span><span className="place">{t.place(me.slot, me.count)}</span></> : <span>{waiting ? t.waiting : t.joining}</span>}
        {status !== 'open' && me && <span className="warn">{t.reconnecting}</span>}
      </header>
      {full && <p className="warn">{t.full}</p>}
      {status === 'gate-closed' && !me && (
        <p className="warn">{gateOpensAt ? t.gateOpensAt(new Date(gateOpensAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })) : t.gateClosed}</p>
      )}
      {status === 'gate-captcha' && <p className="warn">{t.gateCaptcha}</p>}
      {/* Cloudflare Turnstile's checkbox, shown only when it needs the person (web/src/turnstile.ts) */}
      <div id="cf-turnstile-slot" className="turnstile" />
      {status === 'gate-code' && (
        <form className="code" onSubmit={(e) => { e.preventDefault(); saveShowCode(code); conn.current?.retryNow(); }}>
          <label>{t.gateCode}
            <input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={12} inputMode="numeric" />
          </label>
          <button type="submit">{t.codeOk}</button>
        </form>
      )}
      {/* 2026-11-28: browsers give motion sensors to secure pages only (https, localhost): on the LAN's http page they're
          off whatever the phone does, so say why; shown only where motion matters (steering the picture) */}
      {!sensors && jamVisual === 'anim' && <p className="warn">{window.isSecureContext ? t.sensorsOff : t.sensorsHttp}</p>}
      {debugSensors && <p className="small">sensor {m.src ?? '?'} · tilt {m.tx.toFixed(2)} {m.ty.toFixed(2)} · shake {m.sh.toFixed(2)}</p>}
      {me && <Suspense fallback={null}><VisBackground shader={visShader} clock={clock} beat={jamBeat} hue={hue} /></Suspense>}
      {me && !jamVisual && ev.mode === 'visuals' && (
        // a visuals-only night (DJs play): the visual roles alone, no instrument list
        <section className="jam">
          {ev.title && <h2>{ev.title.replace(/\s*\(.*$/, '')}</h2>}
          <div className="jam-tracks">
            {roles.map((r) => (
              <button key={r.id} className="jam-visual" onClick={() => onRole(r.id)}>
                <b>{r.icon} {r.name}</b>
                <span className="jam-dim">{r.sub}</span>
              </button>
            ))}
          </div>
          {!jamState?.sh && <p className="jam-dim">{t.showOff}</p>}
        </section>
      )}
      {me && !jamVisual && ev.mode !== 'visuals' && (
        <Suspense fallback={<p className="small">…</p>}>
          <JamView key={pickOnMount ? 'pick' : 'list'} pickOnMount={pickOnMount} lang={lang} state={jamState} beat={jamBeat} roles={jamState?.sh ? roles : []} rolesNote={t.showOff} tabs={instrumentTabs} local={local} onSong={() => setShellTab('song')} send={(msg) => {
            const m = msg as PhoneMessage;
            if (m.t === 'jt') {
              // another instrument ends my loop on this phone (the server does the same with its own)
              if (m.k >= 0 && localRef.current?.looping && m.k !== localRef.current.loopTrack) { localRef.current.stopRiff(); setLocalLoop(false); }
              jamTrackRef.current = m.k; // the phone's own choice, "change" (-1) included
              if (local && jamState) localRef.current?.handle(jamState, jamState.mine, m);
            }
            // without Live, the pads, knobs and X-Y pad play here
            if (local && jamState && localRef.current && (m.t === 'jn' || m.t === 'jk' || m.t === 'jx')) { localRef.current.handle(jamState, jamState.mine, m); return; }
            conn.current?.send(m);
          }} onRole={onRole} />
        </Suspense>
      )}
      {me && jamVisual && (
        <div className="jam-visual-bar">
          <b>{jamVisual === 'anim' ? t.visPad : t.visEmo}</b>
          <button onClick={() => { setJamVisual(''); setVisual(''); }}>{t.visChange}</button>
        </div>
      )}
      {me && jamVisual === 'anim' && <AnimPick lang={lang} mine={myAnim} onPick={pickAnim} />}
      {jamVisual === 'avatar' && !emojis && <p className="warn">{t.visEmoOff}</p>}
      {jamVisual === 'anim' && <div
        className="pad"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onPointer(e, true); }}
        onPointerMove={(e) => { if (touch.current.to) onPointer(e, true); }}
        onPointerUp={(e) => onPointer(e, false)}
        onPointerCancel={(e) => onPointer(e, false)}
      >
        {me && <MiniRoom me={me} />}
        {myAnim > 0 && (
          <ScenePreview name={ANIM_PREVIEW[myAnim]} hue={hue}
            x={touch.current.to ? touch.current.px : 0.5 + m.tx * 0.4} y={touch.current.to ? touch.current.py : 0.5 + m.ty * 0.4} />
        )}
        {/* the pad's own circle, unless the chosen scene draws its preview (eyes, constellation) */}
        {!(myAnim > 0 && hasScenePreview(ANIM_PREVIEW[myAnim])) && <div
          className="dot"
          style={{
            left: `${50 + m.tx * 40}%`, top: `${50 + m.ty * 40}%`,
            transform: `translate(-50%, -50%) scale(${1 + m.sh * 1.5 + (touch.current.to ? 0.4 : 0)})`,
          }}
        />}
        <p className="hint">{t.hint}</p>
      </div>}
      {/* the visual strip (2026-11-28, everyone since 2026-12-13): this phone's avatar rises on the projector
          (audience-avatar-rise.glsl), one tap away from any instrument; the server's rate limit and the track's
          "audienceEmojis" gate still apply */}
      {emojis && me && jamState?.sh && <nav className={`emojis avatar-send${jamVisual === 'avatar' ? ' big' : ''}`}>
        <button onClick={() => { conn.current?.send({ t: 'emo', e: 0 }); navigator.vibrate?.(15); }}>
          {me.avatar !== undefined && me.avatar >= 0
            ? <img src={`${import.meta.env.BASE_URL}avatars/${avatarFile(me.avatar)}`} alt="" />
            : <span aria-hidden="true">🔥</span>}
          <span>{t.sendAvatar}</span>
        </button>
      </nav>}
    </main>
  );
  const roomInfo = me ? `${me.name[lang]} · ${t.place(me.slot, me.count)}` : '';
  return (
    <Shell lang={lang} setLang={switchLang} tab={shellTab} setTab={setShellTab} playing={localLoop || jamState?.mr === 1}
      room={roomNode} roomInfo={roomInfo} roomTitle={joined ? jamState?.title : undefined} onLeave={joined ? goHome : undefined}
      extra={<p className="small">{playBadge}{playBadge ? ' · ' : ''}<a href="https://assets.batchass.fr/reymenta/privacy.html" target="_blank" rel="noreferrer">{t.privacyLink}</a></p>}>
      {(shellTab !== 'room' || wsSeen.current) && (wsSeen.current = true) && (
        <Suspense fallback={<p className="small">…</p>}>
          <Workshop lang={lang} tab={wsTab} goTab={setShellTab} />
        </Suspense>
      )}
    </Shell>
  );
}

/** The Song tab: the server sends the tab and its clock while it's shown. */
function SongTab({ open, children }: { open: (on: boolean) => void; children: React.ReactNode }) {
  useEffect(() => { open(true); return () => open(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{children}</>;
}

/** The room in miniature: every place as a small dot, mine bigger, in my colour. */
function MiniRoom({ me }: { me: Me }) {
  return (
    <div className="mini">
      <div className="mine" style={{ left: `${me.x * 100}%`, top: `${me.y * 100}%` }} />
    </div>
  );
}
