// A patch made for the hardware synths (an1xVoice, sh4dVoice, .srvmidi, .midichan, .vis) evaluates on the phone
// (2026-12-05: the public library's amenfurnace said "an1xVoice is not defined" in the Android app). The engine needs
// a browser; this gives @strudel/core the same do-nothing stand-ins as web/src/workshop/strudelEngine.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === "@kabelsalat/web") return { url: "data:text/javascript,export class SalatRepl {}", shortCircuit: true };
  return next(s, c);
}`));

const LIB = join(import.meta.dirname, '..', '..', 'assets', 'public', 'library', 'patches', 'amenfurnace.strudel.js');

test('a hardware patch evaluates with the stand-ins', { skip: !existsSync(LIB) }, async () => {
  const core = await import('@strudel/core');
  const mini = await import('@strudel/mini');
  const { transpiler } = await import('@strudel/transpiler');
  const noop = async () => undefined;
  await core.evalScope(core, mini, {
    setcpm: () => {}, setcps: () => {}, samples: noop, an1xVoice: noop, sh4dVoice: noop,
    an1xVoiceForget: () => undefined, sh4dVoiceForget: () => undefined, trackSamples: noop, mix: () => undefined,
  });
  const proto = core.Pattern.prototype as Record<string, unknown>;
  for (const m of ['srvmidi', 'vis', 'bassist']) if (!(m in proto)) proto[m] = function (this: unknown) { return this; };
  const code = readFileSync(LIB, 'utf8');
  const { output } = transpiler(code, { wrapAsync: true, addReturn: true, emitMiniLocations: false });
  const pat = await (0, eval)(output);
  assert.equal(typeof pat?.queryArc, 'function');
  assert.ok(pat.queryArc(0, 8).length > 0);
});
