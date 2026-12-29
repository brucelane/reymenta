// Messages between the phones and the audience server (JSON over a websocket today, Azure Web PubSub groups
// later: the same shapes). Short keys: every message counts against the Web PubSub quota (2 KB units).

/** Phone -> server. */
export type PhoneMessage =
  /** first message, and again after a reconnect: `id` is kept in the phone's storage */
  | { t: 'hello'; id: string; lang: 'fr' | 'en'; hue?: number }
  /** every 5 s while nothing else is sent */
  | { t: 'hb' }
  /** sensors and touch, sent at most 10 times a second and only when something changed.
   *  tx, ty: tilt -1..1 (left/right, front/back); sh: shake energy 0..1; to: finger down 0/1;
   *  px, py: finger position 0..1 on the phone screen (when to = 1) */
  | { t: 'in'; tx?: number; ty?: number; sh?: number; to?: 0 | 1; px?: number; py?: number }
  /** an emoji from the fixed list (index) */
  | { t: 'emo'; e: number }
  /** the bass tab view opened (on) or closed: only then the server sends the tab and its clock (2026-11-19) */
  | { t: 'tab'; on: boolean }
  /** the visuals behind the jam on (on) or off (2026-11-21): the server then sends the folder's shader and the clock */
  | { t: 'vis'; on: boolean }
  /** the Jam (2026-11-20, src/jam): the screen opened/closed, a track picked (-1: none), a pad (p) pressed (on 1) or
   *  released (with an optional velocity v 0..1), a knob (k) moved (v 0..1), a clip (c) launched */
  | { t: 'jam'; on: boolean }
  | { t: 'jt'; k: number }
  | { t: 'jn'; p: number; on: 0 | 1; v?: number }
  | { t: 'jk'; k: number; v: number }
  /** the nanoPAD's X-Y pad (2026-12-08): the jam's "xy" track, x = low cut, y = high cut (0..1) */
  | { t: 'jx'; x: number; y: number }
  | { t: 'jc'; c: number }
  /** a riff looped on the phone's track (2026-12-13): notes [step, length in steps, key, velocity 1..127] over `s`
   *  steps (16ths, a bar = 16), on Live's beat; no notes = the loop stops */
  | { t: 'jr'; n: Array<[number, number, number, number]>; s: number }
  /** this phone's own animation on the projector (2026-12-13, no vote: each person picks theirs): 0 none, 1 eye,
   *  2 dot, 3 kaleidoscope, 4 wave, 5 burst, 6 spiral, 7 glitch (ANIMS; 4..7 since 2026-12-29) */
  | { t: 'ja'; k: number }
  /** the Jam's visuals (2026-11-28): this phone's vote for a projector scene (index in jam.json "visuals"), -1 none */
  | { t: 'jv'; s: number };

/** The visual scenes and the room's vote (server -> the Jam phones, when it changes; src/jam/visualVote.ts). */
export interface JamVisualsMsg { t: 'jvs'; scenes: string[]; votes: number[]; cur: number }

/** The playing bass tab, compact (server -> a phone with the tab view open, once per track). */
export interface TabMsg {
  t: 'tab';
  /** the track's folder */
  f: string;
  title: string;
  /** beats per cycle (4 for 4/4, 5 for 5/4...): a cycle is a bar */
  bb: number;
  /** notes: [beat, string (0 = the low string), fret, duration in beats] */
  n: Array<[number, number, number, number]>;
  /** sections: [beat, name] */
  sec: Array<[number, string]>;
  tuning: string;
}
/** Where the song is (server -> tab-view phones, every second while playing and on every change):
 *  f folder, p playing, c the song's bar - 1 (fractional, at reception), s cycles per second. */
export interface TabClockMsg { t: 'clock'; f: string; p: 0 | 1; c: number; s: number }
/** The folder's shader for the phone's background (server -> vis phones, once per folder, 2026-11-21): ready for
 *  WebGL2 (version, precision, Cinder's preamble); "" = none usable (the phone draws its ambient shader). */
export interface ShaderMsg { t: 'shader'; f: string; code: string }

import type { JamBeatMsg, JamStateMsg } from '../jam/jam';
export type { JamBeatMsg, JamStateMsg };

/** Server -> one phone. */
export type ServerMessage =
  /** answer to hello: the phone's slot, place in the grid (0..1) and random name */
  | { t: 'welcome'; slot: number; x: number; y: number; name: { fr: string; en: string }; hue: number; avatar?: number }
  /** the event (src/room/event.ts): visuals = only the visual roles on the phones; dark = the EBM / industrial look */
  | { t: 'event'; mode: 'full' | 'visuals'; theme: 'default' | 'dark'; title: string }
  /** the room changed size, or the phone's place moved */
  | { t: 'place'; slot: number; x: number; y: number; count: number }
  /** the show's mode (what the phone screen shows), e.g. "circles", "off" */
  | { t: 'mode'; mode: string }
  /** the room is full (cap reached) */
  | { t: 'full' }
  /** the server doesn't know this phone (it timed out, or the server restarted): say hello again */
  | { t: 'rejoin' }
  /** the emoji row shown or hidden (2026-11-17): on when the track Cinder plays opens it, or the operator does */
  | { t: 'emojis'; on: boolean }
  /** the playing track has a bass tab (2026-12-11): the phone shows its "Bass tab" button only then */
  | { t: 'hastab'; on: boolean }
  | TabMsg
  | TabClockMsg
  | ShaderMsg
  | JamStateMsg
  | JamBeatMsg
  | JamVisualsMsg;

/** The fixed emoji list: the phone sends an index, never text. */
export const EMOJIS = ['🔥', '😍', '🤯', '👏', '🚀', '🌀', '💜', '🎛️'] as const;

/** Rendered participants (more can join; only these get a place on the projection). */
export const MAX_PLACES = 64;
/** a jam riff (jr): at most 4 bars of 16ths, 128 notes */
export const MAX_RIFF_STEPS = 64;
export const MAX_RIFF_NOTES = 256;
/** the own animations a phone can pick (ja): 0 none, 1 eye, 2 dot, 3 kaleidoscope, 4 wave, 5 burst, 6 spiral,
 *  7 glitch (8 since 2026-12-29, was 4: the shaders decode with the same count, audiencetest/audience-*.glsl) */
export const ANIMS = 8;

/** Parses and validates a phone message; undefined when it isn't one (anything from a phone is untrusted). */
export function parsePhoneMessage(raw: string): PhoneMessage | undefined {
  if (raw.length > 512) return undefined;
  let m: unknown;
  try { m = JSON.parse(raw); } catch { return undefined; }
  if (!m || typeof m !== 'object') return undefined;
  const o = m as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number): number | undefined =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
  switch (o.t) {
    case 'hello': {
      if (typeof o.id !== 'string' || !/^[A-Za-z0-9_-]{8,40}$/.test(o.id)) return undefined;
      const lang = o.lang === 'fr' ? 'fr' : 'en';
      return { t: 'hello', id: o.id, lang, hue: num(o.hue, 0, 360) };
    }
    case 'hb':
      return { t: 'hb' };
    case 'in': {
      const msg: PhoneMessage = { t: 'in' };
      const tx = num(o.tx, -1, 1); if (tx !== undefined) msg.tx = tx;
      const ty = num(o.ty, -1, 1); if (ty !== undefined) msg.ty = ty;
      const sh = num(o.sh, 0, 1); if (sh !== undefined) msg.sh = sh;
      if (o.to === 0 || o.to === 1) msg.to = o.to;
      const px = num(o.px, 0, 1); if (px !== undefined) msg.px = px;
      const py = num(o.py, 0, 1); if (py !== undefined) msg.py = py;
      return msg;
    }
    case 'emo': {
      const e = o.e;
      return typeof e === 'number' && Number.isInteger(e) && e >= 0 && e < EMOJIS.length ? { t: 'emo', e } : undefined;
    }
    case 'tab':
      return typeof o.on === 'boolean' ? { t: 'tab', on: o.on } : undefined;
    case 'vis':
      return typeof o.on === 'boolean' ? { t: 'vis', on: o.on } : undefined;
    case 'jam':
      return typeof o.on === 'boolean' ? { t: 'jam', on: o.on } : undefined;
    case 'jt':
      return typeof o.k === 'number' && Number.isInteger(o.k) && o.k >= -1 && o.k < 64 ? { t: 'jt', k: o.k } : undefined;
    case 'jn': {
      if (typeof o.p !== 'number' || !Number.isInteger(o.p) || o.p < 0 || o.p > 63 || (o.on !== 0 && o.on !== 1)) return undefined;
      const v = num(o.v, 0, 1);
      return v === undefined ? { t: 'jn', p: o.p, on: o.on } : { t: 'jn', p: o.p, on: o.on, v };
    }
    case 'jk': {
      const v = num(o.v, 0, 1);
      return typeof o.k === 'number' && Number.isInteger(o.k) && o.k >= 0 && o.k < 8 && v !== undefined ? { t: 'jk', k: o.k, v } : undefined;
    }
    case 'jx': {
      const x = num(o.x, 0, 1), y = num(o.y, 0, 1);
      return x !== undefined && y !== undefined ? { t: 'jx', x, y } : undefined;
    }
    case 'jc':
      return typeof o.c === 'number' && Number.isInteger(o.c) && o.c >= 0 && o.c < 16 ? { t: 'jc', c: o.c } : undefined;
    case 'jv':
      return typeof o.s === 'number' && Number.isInteger(o.s) && o.s >= -1 && o.s < 16 ? { t: 'jv', s: o.s } : undefined;
    case 'ja':
      return typeof o.k === 'number' && Number.isInteger(o.k) && o.k >= 0 && o.k < ANIMS ? { t: 'ja', k: o.k } : undefined;
    case 'jr': {
      const steps = o.s;
      if (typeof steps !== 'number' || !Number.isInteger(steps) || steps < 16 || steps > MAX_RIFF_STEPS || steps % 16 || !Array.isArray(o.n) || o.n.length > MAX_RIFF_NOTES) return undefined;
      const n: Array<[number, number, number, number]> = [];
      for (const x of o.n) {
        if (!Array.isArray(x) || x.length !== 4 || !x.every((v) => typeof v === 'number' && Number.isInteger(v))) return undefined;
        const [step, len, key, vel] = x as number[];
        if (step < 0 || step >= steps || len < 1 || len > steps || key < 0 || key > 127 || vel < 1 || vel > 127) return undefined;
        n.push([step, Math.min(len, steps - step), key, vel]); // a note never runs past the loop's end
      }
      return { t: 'jr', n, s: steps };
    }
    default:
      return undefined;
  }
}
