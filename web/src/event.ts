// The event the page is for (2026-12-29, src/room/event.ts): "visuals" = only the visual roles (DJs play the music:
// no instruments, no Song / Library / Grooves tabs, no Hydra; the code stays, only the UI hides them); "dark" = the
// EBM / industrial look (black and red, condensed type, duotone avatars). From the audience server ({t:"event"} with
// every welcome: it wins) or, before joining, the Static Web App's /api/config (only around a planned show). Never
// saved: the next day the app is the usual one.
import { useEffect, useState } from 'react';
import { siteConfig } from './turnstile';

export interface PageEvent { mode: 'full' | 'visuals'; theme: 'default' | 'dark'; title: string }
const USUAL: PageEvent = { mode: 'full', theme: 'default', title: '' };
let current: PageEvent = USUAL;
let fromServer = false;
const listeners = new Set<(e: PageEvent) => void>();

function parse(raw: unknown): PageEvent | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  return {
    mode: o.mode === 'visuals' ? 'visuals' : 'full',
    theme: o.theme === 'dark' ? 'dark' : 'default',
    title: typeof o.title === 'string' ? o.title.slice(0, 160) : '',
  };
}

function apply(e: PageEvent) {
  current = e;
  document.documentElement.dataset.theme = e.theme;
  document.documentElement.dataset.mode = e.mode;
  for (const f of listeners) f(e);
}

/** the audience server's {t:"event"} */
export function receiveEvent(raw: unknown): void {
  const e = parse(raw);
  if (!e) return;
  fromServer = true;
  apply(e);
}

/** before joining: /api/config of the site the page joins through ('' = this site) */
export function loadEventConfig(base: string): void {
  void siteConfig(base).then((c) => {
    const e = parse(c.event);
    if (e && !fromServer) apply(e);
  });
}

export const currentEvent = () => current;
export const visualsOnly = () => current.mode === 'visuals';

export function useEvent(): PageEvent {
  const [e, setE] = useState(current);
  useEffect(() => { listeners.add(setE); setE(current); return () => { listeners.delete(setE); }; }, []);
  return e;
}
