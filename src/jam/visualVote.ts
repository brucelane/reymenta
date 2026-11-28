// The Jam's visuals (2026-11-28): phones vote for a projector scene, the most chosen one is shown. Scenes come from
// jam.json "visuals": {"folder": "ableton", "scenes": [{"name": "Yeux", "weight": 5}, ...]}: each scene is a Cinder
// fbo of that folder, shown by fading its iWeight<weight> to 1 and the others to 0 (about a second), only while Cinder
// plays that folder and someone voted. Ties keep the scene on screen; with no vote left, the weights are left alone
// (the operator's faders take over). Pure logic: main.ts sends the weights and the state.

export interface VisualScene { name: string; weight: number }
export interface VisualsConfig { folder: string; scenes: VisualScene[] }

/** jam.json's "visuals", validated; undefined when absent or unusable. */
export function parseVisuals(raw: unknown): VisualsConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as { folder?: unknown; scenes?: unknown };
  if (typeof o.folder !== 'string' || !/^[A-Za-z0-9 _.-]{1,64}$/.test(o.folder) || !Array.isArray(o.scenes)) return undefined;
  const scenes = o.scenes.slice(0, 8).flatMap((s) => {
    const sc = s as { name?: unknown; weight?: unknown };
    return typeof sc.name === 'string' && Number.isInteger(sc.weight) && (sc.weight as number) >= 0 && (sc.weight as number) <= 8
      ? [{ name: sc.name.slice(0, 24), weight: sc.weight as number }] : [];
  });
  return scenes.length ? { folder: o.folder, scenes } : undefined;
}

export class VisualVote {
  private votes = new Map<string, number>();
  /** the scene on screen, -1 before any vote */
  current = -1;
  /** each scene's weight as sent, faded toward its target */
  private level: number[];

  constructor(public cfg: VisualsConfig) { this.level = cfg.scenes.map(() => 0); }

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

  /** One fade step (call ~10 times a second): the weights that moved, as Cinder uniform values {weight, value}.
   *  Nothing while nobody votes or `active` is false (Cinder on another folder). */
  step(active: boolean, by = 0.1): Array<{ weight: number; value: number }> {
    if (!active || this.current < 0 || this.voters === 0) { this.driving = false; return []; }
    const out: Array<{ weight: number; value: number }> = [];
    if (!this.driving) {
      // taking over (first vote, back on the folder): what Cinder shows is unknown (faders, slides), so the other
      // scenes go off at once and the chosen one fades in from 0
      this.driving = true;
      this.cfg.scenes.forEach((s, i) => { this.level[i] = 0; if (i !== this.current) out.push({ weight: s.weight, value: 0 }); });
    }
    this.cfg.scenes.forEach((s, i) => {
      const target = i === this.current ? 1 : 0;
      const v = this.level[i];
      if (v === target) return;
      const next = target > v ? Math.min(target, v + by) : Math.max(target, v - by);
      this.level[i] = Math.round(next * 1000) / 1000;
      out.push({ weight: s.weight, value: this.level[i] });
    });
    return out;
  }
  private driving = false;
}
