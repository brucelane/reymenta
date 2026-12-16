// The Korg nanoPAD through Web MIDI (2026-12-08): finger drumming on its 12 pads and a low/high cut on its X-Y pad
// (WebApp components/NanoPad.tsx; Reymenta's Jams and Workshop). Shared with Reymenta (2026-12-16): this file is the
// source, Reymenta's web/src/nanopad.ts a copy (its `pnpm sync-core`). Read by the page itself (Chrome/
// Edge, localhost or https only: Web MIDI needs a secure page), so nothing goes through TSWebsocketServer. On Windows a
// MIDI port has one owner: TSWebsocketServer must not open the nanoPAD (not in assets/midi-autoopen.json, no route).
// The nanoPAD's scene 1 (captured on the Acer, assets/hardware/nanoPAD.json): channel 1, pads bottom row 36 38 40 42 44
// 46, top row 39 48 45 43 51 49 (GM drum notes), velocity-sensitive; X-Y pad CC 42 = X (left to right), CC 43 = Y
// (bottom to top), CC 44 = touch (127 on, 0 off). Any other scene's notes still come through (index -1).
import { useEffect, useRef, useState } from 'react';

/** pad index (0 = bottom left, 6 = top left) -> its note in scene 1 */
export const NANO_NOTES = [36, 38, 40, 42, 44, 46, 39, 48, 45, 43, 51, 49];
const CC_X = 42, CC_Y = 43, CC_TOUCH = 44;

export type NanoEvent =
  | { k: 'pad'; note: number; index: number; vel: number; on: boolean }
  /** x: 0 left .. 1 right; y: 0 bottom .. 1 top; touch false = the finger lifted */
  | { k: 'xy'; x: number; y: number; touch: boolean };

/** The neutral X-Y: no low cut (x 0), the high cut open (y 1). Where it springs back when the finger lifts. */
export const XY_NEUTRAL = { x: 0, y: 1 };

type MidiIn = { name?: string | null; id: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null };
type Access = { inputs: Map<string, MidiIn>; onstatechange: (() => void) | null };

const listeners = new Set<(e: NanoEvent) => void>();
const statusListeners = new Set<(names: string[]) => void>();
const noteListeners = new Set<(n: { note: number; ghost: boolean }) => void>();

/** The last pad note received ("36", "46 ignored" for a ghost), for the nanoPAD lines. */
export function useNanoLastNote(): string {
  const [n, setN] = useState(lastNote);
  useEffect(() => { noteListeners.add(setN); return () => { noteListeners.delete(setN); }; }, []);
  return n ? `${n.note}${n.ghost ? ' ✕' : ''}` : '';
}
let started = false;
let connected: string[] = [];
let xy = { ...XY_NEUTRAL, touch: false };

const emit = (e: NanoEvent) => { for (const f of listeners) { try { f(e); } catch { /* one listener never stops the others */ } } };

/** One MIDI message from the nanoPAD (exported for the tests). */
export function parseNano(data: ArrayLike<number>): NanoEvent | undefined {
  const [st, a, b] = [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0];
  const type = st & 0xf0;
  if (type === 0x90 || type === 0x80) {
    const on = type === 0x90 && b > 0;
    return { k: 'pad', note: a, index: NANO_NOTES.indexOf(a), vel: on ? b / 127 : 0, on };
  }
  if (type === 0xb0 && (a === CC_X || a === CC_Y || a === CC_TOUCH)) {
    if (a === CC_X) xy = { ...xy, x: b / 127, touch: true };
    else if (a === CC_Y) xy = { ...xy, y: b / 127, touch: true };
    else if (b > 0) xy = { ...xy, touch: true };
    else xy = { ...XY_NEUTRAL, touch: false };
    // a touch alone (CC 44 on) carries no position yet: nothing to send until X or Y comes
    if (a === CC_TOUCH && b > 0) return undefined;
    return { k: 'xy', x: xy.x, y: xy.y, touch: xy.touch };
  }
  return undefined;
}

/**
 * Ghost hits (2026-12-08): the user's nanoPAD fires its bottom-right pad (46) softly (velocity 24-36) about 250 ms
 * after a hit on another pad (logssync/nanopad-acer.txt): crosstalk through the pad surface. A soft hit (under 48)
 * within 400 ms of a clearly harder hit (1.5x) on another pad is dropped, and its note off with it. Real soft playing
 * right after a loud hit on another pad is lost too: the price of it.
 */
export function ghostFilter(): (e: NanoEvent, now: number) => boolean {
  let last = { note: -1, vel: 0, at: -Infinity };
  const dropped = new Set<number>();
  return (e, now) => {
    if (e.k !== 'pad') return true;
    if (!e.on) return !dropped.delete(e.note);
    const v = e.vel * 127;
    if (v < 48 && e.note !== last.note && now - last.at < 400 && last.vel >= v * 1.5) { dropped.add(e.note); return false; }
    dropped.delete(e.note);
    last = { note: e.note, vel: v, at: now };
    return true;
  };
}

/** the last pad note received (shown on the screens' nanoPAD line, to tell a pad from a ghost) */
export let lastNote: { note: number; ghost: boolean } | undefined;

function bind(access: Access): void {
  const names: string[] = [];
  for (const input of access.inputs.values()) {
    if (!/nanopad/i.test(input.name ?? '')) continue;
    names.push(input.name ?? 'nanoPAD');
    const keep = ghostFilter();
    // setting the handler opens the port
    input.onmidimessage = (e) => {
      const ev = parseNano(e.data);
      if (!ev) return;
      const ok = keep(ev, performance.now());
      if (ev.k === 'pad' && ev.on) { lastNote = { note: ev.note, ghost: !ok }; for (const f of noteListeners) f(lastNote); }
      if (ok) emit(ev);
    };
  }
  if (names.join('|') !== connected.join('|')) {
    connected = names;
    for (const f of statusListeners) f(connected);
  }
}

/** Asks the browser for MIDI once (no SysEx: no permission prompt in Chrome/Edge). Nothing happens without Web MIDI. */
export function startNanoPad(): void {
  if (started) return;
  started = true;
  const nav = navigator as Navigator & { requestMIDIAccess?: (o?: { sysex?: boolean }) => Promise<unknown> };
  if (typeof nav.requestMIDIAccess !== 'function' || !window.isSecureContext) return;
  nav.requestMIDIAccess({ sysex: false }).then((a) => {
    const access = a as unknown as Access;
    bind(access);
    access.onstatechange = () => bind(access);
  }).catch(() => { /* refused or no MIDI: the screens work without it */ });
}

/**
 * The nanoPAD's events while the component is mounted; returns whether one is connected. The handler may change on
 * every render (kept in a ref).
 */
export function useNanoPad(onEvent: (e: NanoEvent) => void, active = true): boolean {
  const ref = useRef(onEvent);
  ref.current = onEvent;
  const [names, setNames] = useState<string[]>(connected);
  useEffect(() => {
    if (!active) return;
    startNanoPad();
    const f = (e: NanoEvent) => ref.current(e);
    listeners.add(f);
    statusListeners.add(setNames);
    setNames(connected);
    return () => { listeners.delete(f); statusListeners.delete(setNames); };
  }, [active]);
  return active && names.length > 0;
}

/**
 * Where a nanoPAD hit lands among a drum track's pads: the pad with the same note (GM), else the nanoPAD's own pad
 * number, wrapped around the track's pads. -1 when the track has none.
 */
export function drumPadFor(note: number, index: number, padNotes: number[]): number {
  if (!padNotes.length) return -1;
  const same = padNotes.indexOf(note);
  if (same >= 0) return same;
  return (index >= 0 ? index : note) % padNotes.length;
}
