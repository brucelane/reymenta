// The Jam's visuals (2026-11-28): phones vote for a projector scene, the most chosen one is shown. Scenes come from
// jam.json "visuals": {"folder": "ableton", "sceneUniform": 59, "scenes": [{"name": "Yeux", "weight": 5},
// {"name": "Vagues", "weight": 7, "scene": 1}, ...]}: each scene is a Cinder fbo of that folder (iWeight<weight>);
// several scenes can share one fbo, an ubershader, picked by "sceneUniform" = scene / 10 (iPar5, index 59, ranges
// 0..2.5 in Cinder). Shown by fading the scene's fbo weight to 1 and the others to 0 (about a second); a change between
// two scenes of the same fbo fades it out, sets the uniform while it's dark, then fades it in. Only while Cinder plays
// that folder and someone voted. Ties keep the scene on screen; with no vote left, the weights are left alone (the
// operator's faders take over). Pure logic: main.ts sends the values (Cinder uniform index, value) and the state.

/** own: the scene that draws each phone's own animation (2026-12-13): a phone picking one (ja) is counted in it */
export interface VisualScene { name: string; weight: number; scene?: number; own?: boolean }
export interface VisualsConfig { folder: string; sceneUniform?: number; scenes: VisualScene[] }

/** Cinder's iWeight0 index: iWeight<w> = IWEIGHT0 + w. */
export const IWEIGHT0 = 31;

/** jam.json's "visuals", validated; undefined when absent or unusable. */
export function parseVisuals(raw: unknown): VisualsConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as { folder?: unknown; scenes?: unknown; sceneUniform?: unknown };
  if (typeof o.folder !== 'string' || !/^[A-Za-z0-9 _.-]{1,64}$/.test(o.folder) || !Array.isArray(o.scenes)) return undefined;
  const sceneUniform = Number.isInteger(o.sceneUniform) && (o.sceneUniform as number) >= 0 && (o.sceneUniform as number) < 300
    ? (o.sceneUniform as number) : undefined;
  const scenes = o.scenes.slice(0, 12).flatMap((s) => {
    const sc = s as { name?: unknown; weight?: unknown; scene?: unknown; own?: unknown };
    if (typeof sc.name !== 'string' || !Number.isInteger(sc.weight) || (sc.weight as number) < 0 || (sc.weight as number) > 8) return [];
    const scene = Number.isInteger(sc.scene) && (sc.scene as number) >= 0 && (sc.scene as number) <= 24 ? (sc.scene as number) : undefined;
    if (scene !== undefined && sceneUniform === undefined) return []; // a scene number needs the uniform that carries it
    return [{ name: sc.name.slice(0, 24), weight: sc.weight as number, ...(scene !== undefined ? { scene } : {}), ...(sc.own === true ? { own: true } : {}) }];
  });
  return scenes.length ? { folder: o.folder, ...(sceneUniform !== undefined ? { sceneUniform } : {}), scenes } : undefined;
}

export class VisualVote {
  private votes = new Map<string, number>();
  /** the scene on screen, -1 before any vote */
  current = -1;
  /** each fbo's weight as sent, faded toward its target (by fbo index) */
  private level = new Map<number, number>();
  /** the scene number set in the ubershader's uniform, -1 before any */
  private applied = -1;
  private driving = false;

  constructor(public cfg: VisualsConfig) {
    for (const s of cfg.scenes) this.level.set(s.weight, 0);
  }

  /** A phone's vote (-1: none). True when the scene on screen changed. */
  vote(id: string, scene: number): boolean {
    if (scene < 0 || scene >= this.cfg.scenes.length) this.votes.delete(id);
    else this.votes.set(id, scene);
    return this.decide();
  }
  leave(id: string): boolean { return this.votes.delete(id) ? this.decide() : false; }

  counts(): number[] {
    const c = this.cfg.scenes.map(() => 0);
    for (const s of this.votes.values()) c[s]++;
    return c;
  }
  get voters(): number { return this.votes.size; }

  private decide(): boolean {
    const c = this.counts();
    const max = Math.max(0, ...c);
    if (max === 0) return false; // nobody votes: the scene stays, the weights are left alone
    if (this.current >= 0 && c[this.current] === max) return false; // a tie keeps what's on screen
    const next = c.indexOf(max);
    if (next === this.current) return false;
    this.current = next;
    return true;
  }

  /** One fade step (call ~10 times a second): the Cinder uniforms that moved, as {index, value}. Nothing while
   *  nobody votes or `active` is false (Cinder on another folder). */
  step(active: boolean, by = 0.1): Array<{ index: number; value: number }> {
    if (!active || this.current < 0 || this.voters === 0) { this.driving = false; return []; }
    const out: Array<{ index: number; value: number }> = [];
    const want = this.cfg.scenes[this.current];
    if (!this.driving) {
      // taking over (first vote, back on the folder): what Cinder shows is unknown (faders, slides), so the other
      // fbos go off at once and the chosen one fades in from 0, its scene number set first
      this.driving = true;
      for (const w of this.level.keys()) { this.level.set(w, 0); if (w !== want.weight) out.push({ index: IWEIGHT0 + w, value: 0 }); }
      this.applied = -1;
    }
    // the ubershader's scene: set while its fbo is dark
    const needScene = want.scene !== undefined && want.scene !== this.applied;
    if (needScene && this.cfg.sceneUniform !== undefined && (this.level.get(want.weight) ?? 0) === 0) {
      this.applied = want.scene!;
      out.push({ index: this.cfg.sceneUniform, value: want.scene! / 10 });
    }
    const sceneReady = want.scene === undefined || want.scene === this.applied;
    for (const [w, v] of this.level) {
      const target = w === want.weight && sceneReady ? 1 : 0;
      if (v === target) continue;
      const next = Math.round((target > v ? Math.min(target, v + by) : Math.max(target, v - by)) * 1000) / 1000;
      this.level.set(w, next);
      out.push({ index: IWEIGHT0 + w, value: next });
    }
    return out;
  }
}
