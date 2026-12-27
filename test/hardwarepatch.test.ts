// A patch made for the hardware synths (an1xVoice, sh4dVoice, .srvmidi, .midichan, .vis) evaluates on the phone
// (2026-12-05: the public library's amenfurnace said "an1xVoice is not defined" in the Android app). The engine needs
// a browser; this gives @strudel/core the same do-nothing stand-ins as web/src/workshop/strudelEngine.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === "@kabelsalat/web") return { url: "data:text/javascript,export class SalatRepl {}", shortCircuit: true };
  return next(s, c);
}`));

// a hardware patch from the repo (the library now publishes the plain twins; amenfurnace was archived on 2026-12-16)
const LIB = join(import.meta.dirname, '..', '..', 'assets', 'glsl', 'benthicremorse', 'benthicremorse.hw.strudel.js');

test('a hardware patch evaluates with the stand-ins', { skip: !existsSync(LIB) }, async () => {
  const core = await import('@strudel/core');
  const mini = await import('@strudel/mini');
  const { transpiler } = await import('@strudel/transpiler');
  const noop = async () => undefined;
  await core.evalScope(core, mini, {
    setcpm: () => {}, setcps: () => {}, samples: noop, an1xVoice: noop, sh4dVoice: noop, sh4dKit: noop, dlProgram: noop, swapSounds: noop,
    an1xVoiceForget: () => undefined, sh4dVoiceForget: () => undefined, trackSamples: noop, mix: () => undefined,
  });
  const proto = core.Pattern.prototype as Record<string, unknown>;
  for (const m of ['srvmidi', 'srvcc', 'vis', 'bassist', 'sh4ddrums']) if (!(m in proto)) proto[m] = function (this: unknown) { return this; };
  const code = readFileSync(LIB, 'utf8');
  const { output } = transpiler(code, { wrapAsync: true, addReturn: true, emitMiniLocations: false });
  const pat = await (0, eval)(output);
  assert.equal(typeof pat?.queryArc, 'function');
  assert.ok(pat.queryArc(0, 8).length > 0);
});

// 2026-12-16: the drums moved to the SH-4d's rhythm part (repos/scripts/sh4d-drums.mjs): every converted patch evaluates
test('every hardware patch with an SH-4d kit evaluates', async () => {
  const core = await import('@strudel/core');
  const { transpiler } = await import('@strudel/transpiler');
  // .scale(), .voicing(): @strudel/tonal isn't a dependency here (the notes don't matter, only that it evaluates);
  // the other stand-ins are already in scope from the first test
  const proto = core.Pattern.prototype as Record<string, unknown>;
  for (const m of ['scale', 'voicing']) if (!(m in proto)) proto[m] = function (this: unknown) { return this; };
  const files: string[] = [];
  for (const root of [['assets', 'glsl'], ['assets', 'archives', 'glsl']]) {
    const dir = join(import.meta.dirname, '..', '..', ...root);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      const folder = join(dir, f);
      if (!statSync(folder).isDirectory()) continue;
      for (const n of readdirSync(folder).filter((x) => x.endsWith('.hw.strudel.js'))) {
        const p = join(folder, n);
        if (readFileSync(p, 'utf8').includes('sh4dKit(')) files.push(p);
      }
    }
  }
  const failed: string[] = [];
  for (const p of files) {
    try {
      const { output } = transpiler(readFileSync(p, 'utf8'), { wrapAsync: true, addReturn: true, emitMiniLocations: false });
      const pat = await (0, eval)(output);
      if (!(pat instanceof core.Pattern) || !pat.queryArc(0, 64).length) failed.push(`${p}: no events`);
    } catch (e) {
      failed.push(`${p}: ${(e as Error).message}`);
    }
  }
  assert.deepEqual(failed, []);
});

// 2026-12-27: Zelia169 joined the public library
const PATCHES = join(import.meta.dirname, '..', '..', 'assets', 'public', 'library', 'patches');
test('every patch of the public library plays notes', { skip: !existsSync(PATCHES) }, async () => {
  const core = await import('@strudel/core');
  const { transpiler } = await import('@strudel/transpiler');
  const failed: string[] = [];
  for (const n of readdirSync(PATCHES)) {
    try {
      const { output } = transpiler(readFileSync(join(PATCHES, n), 'utf8'), { wrapAsync: true, addReturn: true, emitMiniLocations: false });
      const pat = await (0, eval)(output);
      if (!(pat instanceof core.Pattern) || !pat.queryArc(0, 64).length) failed.push(`${n}: no events`);
    } catch (e) {
      failed.push(`${n}: ${(e as Error).message}`);
    }
  }
  assert.deepEqual(failed, []);
});
