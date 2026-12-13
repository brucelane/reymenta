// The room's instruments on the phone itself (2026-12-13): when Ableton Live isn't there (or the organiser hasn't
// opened the jam), a phone's pads, knobs and riff loop play on the online jam's Web Audio synth (online/synth.ts)
// instead of going to the server. Only this phone hears them. Loaded on demand (App: `import('./jam/localPlay')`).
import type { JamStateMsg, PhoneMessage } from '../../../src/room/protocol';
import { JamSynth } from './online/synth';

type Track = JamStateMsg['tracks'][number];
const FX = 16;
const AHEAD = 0.3; // seconds of a riff scheduled ahead
const DRUM_MAP: Record<number, number> = { 35: 36, 36: 36, 38: 38, 40: 38, 39: 39, 42: 42, 44: 42, 46: 46, 49: 46, 51: 46, 37: 37 };

/** The synth's channel for a track: 10 drums, 1 bass (low), 2 keys, 3 lead (high), 16 effects. */
export function synthChannel(t: Track): number {
  if (t.k === 'drums') return 10;
  if (t.k === 'fx') return FX;
  return t.base < 48 ? 1 : t.base < 60 ? 2 : 3;
}

/** A pad's note: the scale's step in its octave, or the drum pad's GM note (mapped to the synth's few drums). */
export function localNote(state: JamStateMsg, t: Track, pad: number): number | undefined {
  if (t.k === 'drums') { const n = t.pn?.[pad]; return n === undefined ? undefined : DRUM_MAP[n] ?? 37; }
  if (t.k !== 'notes' || !state.steps.length || pad < 0) return undefined;
  const len = state.steps.length;
  const n = t.base + Math.floor(pad / len) * 12 + state.steps[pad % len];
  return n >= 0 && n <= 127 ? n : undefined;
}

/** A knob to the synth's controller (by its name: filter, drive, release, vibrato, echo, reverb). */
export function localKnob(t: Track, k: number, isXy: boolean): { ch: number; cc: number } | undefined {
  if (isXy) return k === 0 ? { ch: FX, cc: 26 } : k === 1 ? { ch: FX, cc: 27 } : undefined;
  const name = (t.knobs[k] ?? '').toLowerCase();
  const ch = synthChannel(t);
  if (/echo|delay|écho/.test(name)) return { ch: FX, cc: 91 };
  if (/rev/.test(name)) return { ch: FX, cc: 93 };
  if (/filt|cut|coupure/.test(name)) return ch === 10 ? { ch, cc: 20 } : ch === FX ? undefined : { ch, cc: 74 };
  if (/drive|dist|sat/.test(name)) return { ch, cc: 21 };
  if (/rel|relâch/.test(name)) return { ch, cc: 72 };
  if (/vib/.test(name)) return { ch, cc: 1 };
  return undefined;
}

interface Loop { ch: number; notes: Array<[number, number, number, number]>; steps: number; origin: number; until: number }

export class LocalPlay {
  private synth?: JamSynth;
  private held = new Map<number, { ch: number; note: number }>();
  private loop?: Loop;
  private timer = 0;
  constructor(private bpm = 110) {}

  /** inside a tap: the audio may start only then */
  unlock(): void {
    try { this.synth ??= new JamSynth(this.bpm); void this.synth.resume(); } catch { /* no Web Audio */ }
  }

  /** A phone message the server would have played (pads, knobs, the X-Y pad), played here. */
  handle(state: JamStateMsg, track: number, m: PhoneMessage): void {
    this.unlock();
    const s = this.synth;
    const t = state.tracks[track];
    if (!s) return;
    const now = s.ctx.currentTime;
    if (m.t === 'jn' && t) {
      if (m.on) {
        const note = localNote(state, t, m.p);
        if (note === undefined) return;
        const ch = synthChannel(t);
        this.release(m.p, now);
        s.play([{ type: 'noteon', channel: ch, note, velocity: Math.max(1, Math.round((m.v ?? 0.8) * 127)) }], now);
        if (ch === 10) s.play([{ type: 'noteoff', channel: ch, note }], now + 0.2);
        else this.held.set(m.p, { ch, note });
      } else this.release(m.p, now);
    } else if (m.t === 'jk' && t) {
      const c = localKnob(t, m.k, state.xy === track);
      if (c) s.play([{ type: 'cc', channel: c.ch, controller: c.cc, value: Math.round(m.v * 127) }], now);
    } else if (m.t === 'jx') {
      s.play([{ type: 'cc', channel: FX, controller: 26, value: Math.round(m.x * 127) }, { type: 'cc', channel: FX, controller: 27, value: Math.round(m.y * 127) }], now);
    } else if (m.t === 'jt') this.releaseAll(now);
  }

  private release(pad: number, at: number): void {
    const h = this.held.get(pad);
    if (!h) return;
    this.held.delete(pad);
    this.synth?.play([{ type: 'noteoff', channel: h.ch, note: h.note }], at);
  }
  private releaseAll(at: number): void { for (const pad of [...this.held.keys()]) this.release(pad, at); }

  /** My riff looped on this phone (notes [step, length, key, velocity] over `steps` 16ths); no notes: it stops. */
  riff(state: JamStateMsg, track: number, notes: Array<[number, number, number, number]>, steps: number, bpm: number): void {
    this.unlock();
    const t = state.tracks[track];
    if (!this.synth || !t || !notes.length) { this.stopRiff(); return; }
    this.bpm = bpm > 0 ? bpm : this.bpm;
    const now = this.synth.ctx.currentTime;
    // an update keeps the running loop's time line; a new loop starts at once
    this.loop = this.loop ? { ...this.loop, ch: synthChannel(t), notes: notes.map((n) => [n[0], n[1], t.k === 'drums' ? DRUM_MAP[n[2]] ?? 37 : n[2], n[3]]), steps }
      : { ch: synthChannel(t), notes: notes.map((n) => [n[0], n[1], t.k === 'drums' ? DRUM_MAP[n[2]] ?? 37 : n[2], n[3]]), steps, origin: now + 0.05, until: now + 0.05 };
    this.loopTrack = track;
    if (!this.timer) this.timer = window.setInterval(() => this.schedule(), 50);
    this.schedule();
  }
  get looping(): boolean { return !!this.loop; }
  /** the track my loop plays on (-1 none) */
  loopTrack = -1;
  stopRiff(): void { this.loop = undefined; this.loopTrack = -1; if (this.timer) window.clearInterval(this.timer); this.timer = 0; }

  /** the loop's position in beats (for the playhead), or undefined */
  beat(): number | undefined {
    if (!this.synth || !this.loop) return undefined;
    return ((this.synth.ctx.currentTime - this.loop.origin) * this.bpm) / 60;
  }

  private schedule(): void {
    const s = this.synth, l = this.loop;
    if (!s || !l) return;
    const now = s.ctx.currentTime;
    if (l.until < now) l.until = now; // the page slept
    const to = now + AHEAD;
    const step = 60 / this.bpm / 4; // a 16th in seconds
    const loopLen = l.steps * step;
    for (const [st, len, key, vel] of l.notes) {
      for (let k = Math.ceil((l.until - l.origin - st * step) / loopLen - 1e-9); ; k++) {
        const at = l.origin + k * loopLen + st * step;
        if (at >= to) break;
        if (at < l.until) continue;
        s.play([{ type: 'noteon', channel: l.ch, note: key, velocity: vel }], at);
        s.play([{ type: 'noteoff', channel: l.ch, note: key }], at + Math.max(0.03, len * step - 0.015));
      }
    }
    l.until = to;
  }

  close(): void { this.stopRiff(); this.releaseAll(0); this.synth?.close(); this.synth = undefined; }
}
