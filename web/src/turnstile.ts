// Cloudflare Turnstile before joining over the internet (studies/show-access.md): most phones see nothing (a few
// seconds of browser checks); a checkbox appears in #cf-turnstile-slot only when Cloudflare is unsure (not id="turnstile": an element's id becomes
// a global of that name, and window.turnstile would then be the div, not Cloudflare's API: the bug of 2026-11-17). The site key comes
// from /api/config (the Static Web App's TURNSTILE_SITEKEY): empty = no Turnstile, nothing loaded.

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  execute(id: string): void;
  reset(id: string): void;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: TurnstileApi } }

let siteKey: Promise<string> | undefined;
let widget: string | undefined;
/** the slot the widget was rendered in: a screen that unmounts (the online Jam's lobby, 2026-11-26) takes it away, and
 *  the widget must then be rendered again in the new slot (reusing it gave no token: "robot check refused") */
let widgetEl: HTMLElement | undefined;
let waiting: ((token: string) => void) | undefined;

/** The Static Web App's /api/config, fetched once (the Turnstile key, the event: web/src/event.ts) */
let siteConfigP: Promise<{ turnstile?: string; event?: unknown }> | undefined;
export function siteConfig(base: string): Promise<{ turnstile?: string; event?: unknown }> {
  siteConfigP ??= fetch(`${base}/api/config`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return siteConfigP;
}
function config(base: string): Promise<string> {
  siteKey ??= siteConfig(base).then((c) => (typeof c.turnstile === 'string' ? c.turnstile : ''));
  return siteKey;
}

function loadScript(): Promise<TurnstileApi> {
  if (typeof window.turnstile?.render === 'function') return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => (typeof window.turnstile?.render === 'function' ? resolve(window.turnstile) : reject(new Error('turnstile')));
    s.onerror = () => reject(new Error('turnstile'));
    document.head.appendChild(s);
  });
}

/** A fresh Turnstile token for /api/join, '' when Turnstile isn't configured or can't load. */
export async function turnstileToken(base: string): Promise<string> {
  const key = await config(base);
  if (!key) return '';
  let api: TurnstileApi;
  try { api = await loadScript(); } catch { return ''; }
  const el = document.getElementById('cf-turnstile-slot');
  if (!el) return '';
  return new Promise<string>((resolve) => {
    const timer = window.setTimeout(() => { waiting = undefined; resolve(''); }, 60000);
    waiting = (token) => { window.clearTimeout(timer); waiting = undefined; resolve(token); };
    try {
      if (widget === undefined || widgetEl !== el || !el.isConnected) {
        if (widget !== undefined) { try { api.remove(widget); } catch { /* its slot is gone already */ } }
        widgetEl = el;
        widget = api.render(el, {
          sitekey: key,
          appearance: 'interaction-only',
          execution: 'execute',
          theme: 'dark',
          callback: (token: string) => waiting?.(token),
          'error-callback': () => waiting?.(''),
          'expired-callback': () => { /* a new one is asked for each join */ },
        });
      } else {
        api.reset(widget);
      }
      api.execute(widget);
    } catch {
      // no token: /api/join refuses (captcha), the page says so and tries again
      waiting?.('');
    }
  });
}
