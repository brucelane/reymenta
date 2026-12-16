// The nanoPAD's X-Y pad on a Strudel note (2026-12-14, from Reymenta's xyFilter.ts): a low cut (x 0..1) and a high cut
// (y 0..1, 1 = open) on every note that isn't a drum hit; neutral (x 0, y 1) leaves the note as it is. Read when the
// pattern is queried (the Strudel engine's X-Y hook), so a move acts at once without evaluating again. Shared with Reymenta
// (2026-12-16): this file is the source, Reymenta's src/core/xyFilter.ts a copy (its `pnpm sync-core`).
import { drumVoiceOf } from "./drumGrid";

/** low cut 0..1 -> a high-pass 20 Hz .. 4 kHz; high cut 0..1 -> a low-pass 150 Hz .. 20 kHz */
export const lowCutHz = (v: number) => 20 * 200 ** v;
export const highCutHz = (v: number) => 150 * (20000 / 150) ** v;

export function xyValue(v: unknown, x: number, y: number): unknown {
  if (x <= 0.01 && y >= 0.99) return v;
  if (!v || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  // a drum hit (bd, sd... with or without a bank prefix) is left alone; a pitched synth or sample is filtered
  if (drumVoiceOf(o)) return v;
  const out: Record<string, unknown> = { ...o };
  // the patch's own filters stay when they cut more
  if (x > 0.01) out.hcutoff = Math.max(Number(o.hcutoff) || 0, lowCutHz(x));
  if (y < 0.99) out.cutoff = Math.min(Number(o.cutoff) || 20000, highCutHz(y));
  return out;
}
