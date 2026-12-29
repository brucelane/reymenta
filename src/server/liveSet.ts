// Ableton Live's set from TSWebsocketServer (2026-12-29): its LiveOSCQuery client (TSWebsocketServer
// services/liveOscQuery.ts) relays {"event":"live","from":"liveoscquery",connected,tempo,playing,root,scale,
// scaleIntervals,tracks,scenes} on each change and every 5 s. The audience server keeps the last one (GET /status)
// and, when the jam file says "liveScale": true, the Jam follows Live's scale: the organiser changes it in Live
// (the song's Scale), the phones' pads follow (../studies/reymenta-jam.md step 4).
import { MODES } from '../core/scales';

export interface LiveSetMsg {
  connected: boolean;
  tempo: number | null;
  playing: boolean | null;
  root: number | null;
  scale: string | null;
  scaleIntervals: number[] | null;
  tracks: string[];
  scenes: string[];
}

const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const names = (v: unknown) => (Array.isArray(v) ? v.slice(0, 512).map((x) => (typeof x === 'string' ? x.slice(0, 80) : '')) : []);

/** The set message in a relayed text, undefined for anything else (no exception). */
export function parseLiveSet(raw: string): LiveSetMsg | undefined {
  if (!raw.includes('"liveoscquery"')) return undefined;
  let m: Record<string, unknown>;
  try { m = JSON.parse(raw) as Record<string, unknown>; } catch { return undefined; }
  if (!m || m.event !== 'live' || m.from !== 'liveoscquery') return undefined;
  if (m.connected !== true) return { connected: false, tempo: null, playing: null, root: null, scale: null, scaleIntervals: null, tracks: [], scenes: [] };
  const iv = m.scaleIntervals;
  return {
    connected: true,
    tempo: num(m.tempo, 20, 999),
    playing: typeof m.playing === 'boolean' ? m.playing : null,
    root: num(m.root, 0, 11),
    scale: typeof m.scale === 'string' ? m.scale.slice(0, 40) : null,
    scaleIntervals: Array.isArray(iv) && iv.length <= 12 && iv.every((x) => num(x, 0, 11) !== null) ? (iv as number[]) : null,
    tracks: names(m.tracks),
    scenes: names(m.scenes),
  };
}

/** Live's scale (half steps from the root) as one of the Jam's modes: the first with the same steps */
export function modeForIntervals(intervals: number[] | null): string | undefined {
  if (!intervals?.length) return undefined;
  const key = intervals.join(',');
  return Object.keys(MODES).find((k) => MODES[k].steps.join(',') === key);
}

/** The Jam's new scale when it follows Live and Live's differs from it; undefined: nothing to change */
export function jamScaleFromLive(live: LiveSetMsg, jam: { root: number; mode: string }): { root: number; mode: string } | undefined {
  if (!live.connected || live.root === null) return undefined;
  const mode = modeForIntervals(live.scaleIntervals);
  if (!mode || (live.root === jam.root && mode === jam.mode)) return undefined;
  return { root: live.root, mode };
}
