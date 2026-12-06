// The online Jam's track (2026-12-06, the user: "tablature for each instrument and a play button as in the Workshop,
// all synced"): anyone picks a track of the public library for the whole room, ▶ starts it on every page at the same
// bar line of the shared clock (■ stops it for all), and each page shows every musician's part (the Workshop's
// PartsView) with the playhead from that clock. Only the folder name travels (onlineRoom.ts 't: tr'): each page loads
// the tab and the patch from the public library itself and plays the patch with the Workshop's Strudel engine. The
// pads follow the track's tempo and key (room.followTrack), so they stay on its grid. A page that comes late, or
// whose sounds loaded late, joins at the next bar.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { loadCatalogue, loadPublicPatch, loadPublicTab, PUBLIC_LIBRARY, type Catalogue, type PublicTrack } from '../../workshop/catalogue';
import type { WTab } from '../../workshop/tabEdit';
import type { ClockAt } from '../../TabView';
import type { Lang } from '../../i18n';
import { fullTrackEnd, patchCpm } from '../../../../src/core/strudelLength';
import { songJoin, songStart, trackScale, type OnlineRoom } from './onlineRoom';
import '../../workshop/workshop.css'; // PartsView's and the bass row's styles (ws-/pv- classes)

const PartsView = lazy(() => import('../../workshop/PartsView'));
const BassSoundRow = lazy(() => import('../../workshop/BassSoundRow'));
type Engine = typeof import('../../workshop/strudelEngine');

const TEXTS = {
  fr: {
    track: 'Morceau de la salle', none: '— aucun —', loading: 'Chargement…', play: '▶ Pour toute la salle', stop: '■ Stop pour tous',
    startsIn: (s: number) => `départ dans ${s} s`, bar: (n: number) => `mesure ${n}`, stopped: 'à l’arrêt', hear: '🔊 Entendre le morceau',
    noPatch: 'Pas de patch pour ce morceau : la tablature seule.', noTab: 'Pas de tablature pour ce morceau.', noLibrary: 'Bibliothèque publique injoignable.',
    wait: 'Une seconde…', showTab: 'Tablature', hideTab: 'Masquer la tablature', by: (n: string) => `choisi par ${n}`,
  },
  en: {
    track: "Room's track", none: '— none —', loading: 'Loading…', play: '▶ For the whole room', stop: '■ Stop for all',
    startsIn: (s: number) => `starts in ${s} s`, bar: (n: number) => `bar ${n}`, stopped: 'stopped', hear: '🔊 Hear the track',
    noPatch: 'No patch for this track: the tab only.', noTab: 'No tab for this track.', noLibrary: "Can't reach the public library.",
    wait: 'One second…', showTab: 'Tab', hideTab: 'Hide the tab', by: (n: string) => `picked by ${n}`,
  },
};

interface Loaded { f: string; track?: PublicTrack; tab?: WTab; code?: string; barMs: number; end: number | null }

export default function RoomSong({ lang, room, now, onRoomChange }: {
  lang: Lang; room: OnlineRoom; now: () => number;
  /** the room changed here (a track picked, the pads' tempo/key): the screen redraws */
  onRoomChange: () => void;
}) {
  const t = TEXTS[lang];
  const song = room.song;
  const f = song?.f ?? '';
  const at = song?.at ?? 0;
  const [cat, setCat] = useState<Catalogue | null | undefined>();
  const [loaded, setLoaded] = useState<Loaded | undefined>();
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [showTab, setShowTab] = useState(true);
  const [clock, setClock] = useState<ClockAt | undefined>();
  const [, redraw] = useState(0);
  const eng = useRef<Engine | null>(null);

  useEffect(() => {
    let alive = true;
    void loadCatalogue([PUBLIC_LIBRARY]).then((c) => { if (alive) setCat(c ?? null); });
    return () => { alive = false; if (eng.current?.engineState().owner === 'room') eng.current.stop(); };
  }, []);

  const tracks = useMemo(() => (cat?.tracks ?? []).filter((x) => x.tabPath || x.patchPath)
    .sort((a, b) => (a.title || a.folder).localeCompare(b.title || b.folder)), [cat]);
  const artistName = (id?: string) => cat?.artists.find((a) => a.id === id)?.name ?? '';

  // the room's track: its tab and patch loaded here, the engine warmed up, the pads on its tempo and key
  useEffect(() => {
    setErr('');
    if (!f || !cat) { setLoaded(undefined); return; }
    const track = cat.tracks.find((x) => x.folder === f);
    if (!track) { setLoaded({ f, barMs: 0, end: null }); return; }
    let alive = true;
    setLoaded(undefined);
    void (async () => {
      const [tab, code] = await Promise.all([loadPublicTab(cat, track), loadPublicPatch(cat, track)]);
      if (!alive) return;
      const beats = track.beatsPerBar ?? tab?.song.cycleBeats ?? 4;
      const cpm = (code && patchCpm(code)) || (track.bpm ? track.bpm / beats : 0) || 110 / 4;
      const end = code ? fullTrackEnd(code, cpm)?.cycles ?? null : null;
      setLoaded({ f, track, tab, code, barMs: 60000 / cpm, end });
      if (room.followTrack(cpm * beats, trackScale(track.tonality, track.mode))) onRoomChange();
      if (code) {
        const m = eng.current ?? (await import('../../workshop/strudelEngine'));
        eng.current = m;
        void m.initEngine();
      }
    })();
    return () => { alive = false; };
  }, [f, cat]); // eslint-disable-line react-hooks/exhaustive-deps

  // ▶/■ for the room: this page joins at bar 0 (or the next bar when late), on the shared clock
  const ready = loaded && loaded.f === f ? loaded : undefined;
  useEffect(() => {
    const m = eng.current;
    if (!ready || !at || !ready.code) {
      if (m?.engineState().owner === 'room') m.stop();
      return;
    }
    let timer = 0;
    let alive = true;
    const go = async () => {
      const mod = eng.current ?? (await import('../../workshop/strudelEngine'));
      eng.current = mod;
      await mod.initEngine(); // the sounds: a page still loading them joins at a later bar
      if (!alive) return;
      const { bar, due } = songJoin(now(), at, ready.barMs);
      if (ready.end !== null && bar >= ready.end) return; // the song is over
      timer = window.setTimeout(() => {
        if (!alive) return;
        mod.play(ready.code!, bar, 'room')
          .then(() => setBlocked(mod.audioState() !== 'running'))
          .catch((e) => setErr((e as Error)?.message ?? String(e)));
      }, Math.max(0, due - now()));
    };
    void go();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [ready, at]); // eslint-disable-line react-hooks/exhaustive-deps

  // the playhead: from the shared clock, the same on every page (heard or not)
  useEffect(() => {
    const id = window.setInterval(() => {
      redraw((n) => n + 1);
      if (!ready || !at || !ready.barMs) { setClock(undefined); return; }
      const c = (now() - at) / ready.barMs;
      const live = c >= 0 && (ready.end === null || c < ready.end);
      setClock(live ? { msg: { t: 'clock', f, p: 1, c, s: 1000 / ready.barMs }, at: performance.now() } : undefined);
    }, 200);
    return () => window.clearInterval(id);
  }, [ready, at]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (folder: string, start: number) => {
    const r = room.setSong(folder, start);
    setNote(r === 'wait' ? t.wait : '');
    if (r === 'ok') onRoomChange();
  };
  const pick = (folder: string) => set(folder, 0);
  const playAll = () => {
    if (!ready?.barMs) return;
    // inside the tap: the audio may start here (phones need a gesture)
    eng.current?.resumeAudio();
    set(f, songStart(now(), ready.barMs));
  };
  const hear = () => {
    const m = eng.current;
    if (!m || !ready?.code || !at) return;
    m.resumeAudio();
    setBlocked(false);
    const { bar, due } = songJoin(now(), at, ready.barMs);
    window.setTimeout(() => { void m.play(ready.code!, bar, 'room').catch((e) => setErr((e as Error)?.message ?? String(e))); }, Math.max(0, due - now()));
  };

  const elapsed = at ? now() - at : 0;
  const status = !at ? t.stopped : elapsed < 0 ? t.startsIn(Math.ceil(-elapsed / 1000)) : ready?.barMs ? t.bar(Math.floor(elapsed / ready.barMs) + 1) : '';
  const by = song && song.f ? (song.id === room.me.id ? '' : room.peers.get(song.id)?.name ?? '') : '';

  return (
    <section className="oj-song">
      <div className="oj-song-bar">
        <label className="oj-song-pick">
          <span className="oj-dim">{t.track}</span>
          <select value={f} onChange={(e) => pick(e.target.value)} disabled={!cat}>
            <option value="">{cat === undefined ? t.loading : t.none}</option>
            {tracks.map((x) => <option key={x.folder} value={x.folder}>{x.title || x.folder}{x.artist ? ` · ${artistName(x.artist)}` : ''}</option>)}
            {f && !tracks.some((x) => x.folder === f) && <option value={f}>{f}</option>}
          </select>
        </label>
        {f && (at
          ? <button className="tab-toggle on" onClick={() => set(f, 0)}>{t.stop}</button>
          : <button className="big" disabled={!ready?.barMs} onClick={playAll}>{ready ? t.play : t.loading}</button>)}
        {f && <span className="oj-dim">{status}{by ? ` · ${t.by(by)}` : ''}</span>}
        {f && tab(ready) && <button className="tab-toggle" onClick={() => setShowTab((v) => !v)}>{showTab ? t.hideTab : t.showTab}</button>}
        {note && <span className="oj-dim">{note}</span>}
      </div>
      {cat === null && <p className="oj-dim">{t.noLibrary}</p>}
      {blocked && at > 0 && <button className="big" onClick={hear}>{t.hear}</button>}
      {err && <p className="warn">{err}</p>}
      {ready && !ready.code && ready.track && <p className="oj-dim">{t.noPatch}</p>}
      {ready && ready.code && (
        <Suspense fallback={null}><BassSoundRow lang={lang} /></Suspense>
      )}
      {ready && showTab && (ready.tab
        ? <Suspense fallback={<p className="oj-dim">…</p>}><PartsView lang={lang} folder={f} tab={ready.tab} clock={clock} sources={[]} /></Suspense>
        : ready.track && <p className="oj-dim">{t.noTab}</p>)}
    </section>
  );
}

const tab = (l?: Loaded) => !!l?.tab;
