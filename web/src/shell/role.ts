// Who I am in the band (2026-12-13, the user: "in Song the user chooses between being a bass player, a drummer, a synth
// player: a contextual display instead of a long list of every instrument"). Picked in the top bar, kept on the phone;
// the Song tab edits only that part, the room lists that instrument's tracks first (the others behind "All").
export type Role = 'bass' | 'drums' | 'keys';
export const ROLES: Role[] = ['bass', 'drums', 'keys'];

const KEY = 'reymenta:role';
let role: Role = (() => {
  try { const v = localStorage.getItem(KEY) as Role; return ROLES.includes(v) ? v : 'bass'; } catch { return 'bass'; }
})();
const listeners = new Set<(r: Role) => void>();

export const currentRole = () => role;
export function setRole(r: Role): void {
  if (r === role) return;
  role = r;
  try { localStorage.setItem(KEY, r); } catch { /* blocked */ }
  listeners.forEach((f) => f(r));
}
export function subscribeRole(f: (r: Role) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

// A tap on a top-bar instrument, even the one already picked (2026-12-13, the user: "a click on an instrument goes
// directly into the track, a new one or the last edited"): the Song tab opens on the song being written, writing.
const pickers = new Set<(r: Role) => void>();
export function pickRole(r: Role): void {
  setRole(r);
  setVisual('');
  pickers.forEach((f) => f(r));
}
export function subscribeRolePick(f: (r: Role) => void): () => void {
  pickers.add(f);
  return () => { pickers.delete(f); };
}

// The visual roles next to the instruments in the top bar (2026-12-13, the user: "as for music, visuals get their
// icons: Hydra, eyes..."): Hydra (sketches; the online room's Visuals), my animation and my avatar on the projector
// (the show's room). A listener that handles a pick (in a room) returns true; nobody: the shell opens what fits.
export type VisualRole = 'hydra' | 'anim' | 'avatar';
export const VISUALS: VisualRole[] = ['hydra', 'anim', 'avatar'];
let visual: VisualRole | '' = '';
const visualListeners = new Set<(v: VisualRole | '') => void>();
const visualPickers = new Set<(v: VisualRole) => boolean>();
export const currentVisual = () => visual;
export function setVisual(v: VisualRole | ''): void {
  if (v === visual) return;
  visual = v;
  visualListeners.forEach((f) => f(v));
}
export function subscribeVisual(f: (v: VisualRole | '') => void): () => void {
  visualListeners.add(f);
  return () => { visualListeners.delete(f); };
}
/** a top-bar visual tapped: true when a room took it */
export function pickVisual(v: VisualRole): boolean {
  setVisual(v);
  let handled = false;
  visualPickers.forEach((f) => { if (f(v)) handled = true; });
  return handled;
}
export function subscribeVisualPick(f: (v: VisualRole) => boolean): () => void {
  visualPickers.add(f);
  return () => { visualPickers.delete(f); };
}

/** A jam track's role: drums, else a notes track by its lowest note (bass under C3, as the phone's own synth splits
 *  them: localPlay.synthChannel); effects (echo, reverb, the X-Y filter) go to the synth player, the sound shaper. */
export function trackRole(t: { k: string; base?: number }): Role {
  if (t.k === 'drums') return 'drums';
  if (t.k !== 'notes') return 'keys';
  return (t.base ?? 48) < 48 ? 'bass' : 'keys';
}
