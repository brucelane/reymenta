// The WebApp's mix line in a patch (2026-12-05): `mix({ bass: 0.8 }, { mute: ['bd'] })` above the last stack(...) must
// go through Strudel's transpiler as plain JavaScript (single quotes stay strings), and the Workshop's engine plays the
// patch at those levels: the stack renamed mixSt( (same length), each part's postgain times its level. The engine
// itself needs a browser (@strudel/web); this checks the same steps with @strudel/core in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { applyMix, mixGainOf, readMixLine } from '../src/core/strudelMixCode';

register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === "@kabelsalat/web") return { url: "data:text/javascript,export class SalatRepl {}", shortCircuit: true };
  return next(s, c);
}`));

test('a patch with a mix line evaluates and plays at its levels', async () => {
  const core = await import('@strudel/core');
  const mini = await import('@strudel/mini');
  const { transpiler } = await import('@strudel/transpiler');
  let names: string[] = [];
  let values = readMixLine('');
  const mixSt = (...pats: unknown[]) => core.stack(...pats.map((p, i) => {
    const gain = mixGainOf(values, names[i] ?? '');
    return core.reify(p).fmap((v: Record<string, unknown>) => ({ ...v, postgain: (typeof v.postgain === 'number' ? v.postgain : 1) * gain }));
  }));
  await core.evalScope(core, mini, { setcpm: () => {}, mix: () => undefined, mixSt });
  const patch = `setcpm(30)
const bd = s("bd*4")
const bass = note("e2 g2").s("sawtooth").color("bass")
mix({ bass: 0.8, 'part 3': 1.25 }, { mute: ['bd'] })
stack(bd, bass, note("e4").s("square"))`;
  values = readMixLine(patch);
  const mixed = applyMix(patch)!;
  names = mixed.names;
  assert.deepEqual(names, ['bd', 'bass', 'part 3']);
  assert.equal(mixed.code.length, patch.length);
  const { output } = transpiler(mixed.code, { wrapAsync: true, addReturn: true, emitMiniLocations: false });
  const pat = await (0, eval)(output);
  const haps = pat.queryArc(0, 1).filter((h: { hasOnset(): boolean }) => h.hasOnset()) as { value: Record<string, unknown> }[];
  const gainOf = (pred: (v: Record<string, unknown>) => boolean) => [...new Set(haps.filter((h) => pred(h.value)).map((h) => h.value.postgain))];
  assert.deepEqual(gainOf((v) => v.s === 'bd'), [0]);
  assert.deepEqual(gainOf((v) => v.color === 'bass'), [0.8]);
  assert.deepEqual(gainOf((v) => v.s === 'square'), [1.25]);
  // without a line, the patch is left as it is
  assert.deepEqual(readMixLine('stack(a, b)'), { levels: {}, muted: {}, solo: {} });
});
