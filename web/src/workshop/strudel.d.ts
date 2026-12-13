// @strudel/* ship no type declarations: what the Workshop's engine uses (copied from the WebApp's src/lib/strudel.d.ts).
declare module '@strudel/web/web.mjs' {
  export function initStrudel(options?: { prebake?: () => Promise<unknown> | void; [key: string]: unknown }): Promise<unknown>;
  export function initAudio(options?: Record<string, unknown>): Promise<void>;
  export function evaluate(code: string, autoplay?: boolean): Promise<unknown>;
  export function hush(): void;
  export function samples(source: string | Record<string, unknown>, baseUrl?: string): Promise<unknown>;
  export function aliasBank(...args: unknown[]): Promise<unknown>;
  export function getTime(): number;
  export function getAudioContext(): AudioContext;
  export function noteToMidi(note: string, defaultOctave?: number): number;
  /** for the patch's mix line (strudelEngine.ts mixSt) */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export function reify(p: unknown): { fmap(f: (v: unknown) => unknown): any };
  export function stack(...pats: unknown[]): unknown;
  /** one sound at an AudioContext time (the nanoPAD's finger drumming, strudelEngine.ts) */
  export function superdough(value: Record<string, unknown>, t: number, duration: number, cps?: number): Promise<unknown>;
  /** Strudel's pattern class (@strudel/core), for src/core/bassist.mjs */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export const Pattern: { prototype: Record<string, any> };
  export const Hap: unknown;
  export const TimeSpan: unknown;
}
declare module '@strudel/soundfonts' {
  export function registerSoundfonts(): void;
  export function setSoundfontUrl(url: string): void;
}
// Node tests only (test/strudel.test.ts): the same packages @strudel/web 1.3.0 bundles, untyped
declare module '@strudel/core';
declare module '@strudel/mini';
declare module '@strudel/transpiler';
