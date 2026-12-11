// Ableton Live's clock from TSWebsocketServer (2026-12-11, ../studies/time-sync.md): TSWebsocketServer joins Live's Link
// session and reads Live's song position from its MIDI clock output, then relays
// {"event":"clock","from":"live","source","playing","bpm","beat","peers",...} (beat 0 = Live's bar 1) 10 times a second
// while Live plays, every 2 s stopped. The audience server reads it instead of running its own Link peer (link.ts, now
// only with LINK=1): one Link peer on the show PC, and the song position Link alone doesn't have.
import type { LinkState } from './tabFollow';

export interface LiveClockMsg { playing: boolean; beat: number; bpm: number; peers: number; source: string }

/** The clock message in a relayed text, undefined for anything else or bad values (no exception). */
export function parseLiveClock(raw: string): LiveClockMsg | undefined {
  if (!raw.includes('"clock"')) return undefined;
  let m: Record<string, unknown>;
  try { m = JSON.parse(raw) as Record<string, unknown>; } catch { return undefined; }
  if (!m || m.event !== 'clock' || m.from !== 'live') return undefined;
  const bpm = m.bpm, beat = m.beat;
  if (typeof bpm !== 'number' || !Number.isFinite(bpm) || bpm <= 0 || bpm >= 1000) return undefined;
  if (typeof beat !== 'number' || !Number.isFinite(beat) || beat <= -1000 || beat >= 1e7) return undefined;
  const peers = typeof m.peers === 'number' && Number.isFinite(m.peers) ? m.peers : 0;
  const source = typeof m.source === 'string' ? m.source.slice(0, 20) : '';
  return { playing: m.playing === true, beat, bpm, peers, source };
}

// the server sends one at least every 2 s
const FRESH_MS = 5000;

/** The last clock message, extrapolated. */
export class LiveClock {
  private last?: LiveClockMsg;
  private at = 0;
  constructor(private now: () => number = Date.now) {}

  receive(m: LiveClockMsg): void {
    this.last = m;
    this.at = this.now();
  }

  /** Live's song beat now, its tempo and transport; undefined when no message came for 5 s. */
  state(): { beat: number; bpm: number; playing: boolean; peers: number; source: string } | undefined {
    const m = this.last;
    const dt = this.now() - this.at;
    if (!m || dt > FRESH_MS) return undefined;
    return { ...m, beat: m.beat + (m.playing ? (dt / 60000) * m.bpm : 0) };
  }

  /** As tabFollow's Link state (beat = Live's song beat). */
  linkState(): LinkState | undefined {
    const s = this.state();
    return s ? { tempo: s.bpm, beat: s.beat, playing: s.playing, peers: s.peers } : undefined;
  }
}
