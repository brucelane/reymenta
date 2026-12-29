// The event the room is for (2026-12-29): `mode` "visuals" = the phones show only the visual roles (my animation,
// my avatar): DJs play the music, so the instruments, the Song / Library / Grooves tabs and Hydra are hidden (the
// code stays, only the UI hides them); "full" = everything. `theme` "dark" = EBM / industrial / dark wave: names
// from machines, a red / amber / acid / steel palette, duotone avatars, a black and red page. The audience server
// reads assets/events/<EVENT>.json (EVENT in the environment or .env; Start-Show.ps1 -Event) and sends it with
// every welcome ({t:"event"}); the Static Web App's /api/config gives the same to a page before it joins
// (SHOW_MODE / SHOW_THEME, set by live/Show-Access.ps1 plan -Mode -Theme).

export type EventMode = 'full' | 'visuals';
export type EventTheme = 'default' | 'dark';
export interface EventProfile { name: string; title: string; mode: EventMode; theme: EventTheme }

export const DEFAULT_EVENT: EventProfile = { name: '', title: '', mode: 'full', theme: 'default' };

/** A profile from untrusted JSON; anything unknown falls back to the default. */
export function validateEvent(name: string, raw: unknown): EventProfile {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    name: /^[a-z0-9-]{1,40}$/.test(name) ? name : '',
    title: typeof o.title === 'string' ? o.title.slice(0, 160) : '',
    mode: o.mode === 'visuals' ? 'visuals' : 'full',
    theme: o.theme === 'dark' ? 'dark' : 'default',
  };
}
