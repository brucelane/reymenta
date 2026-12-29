// GET /api/config -> {"turnstile": "<site key>" | "", "event"?: {mode, theme, title}}: what the phone page needs before
// joining, from the Static Web App's settings, so a change needs no rebuild. TURNSTILE_SITEKEY is public by design
// (Cloudflare Turnstile's site key goes in the page); the secret stays in TURNSTILE_SECRET, read only by /api/join.
// The event (2026-12-29, reymenta src/room/event.ts): SHOW_MODE (visuals | full) and SHOW_THEME (dark | default),
// set by live/Show-Access.ps1 plan -Event <name>; given only from 12 h before SHOW_OPEN_FROM to SHOW_OPEN_UNTIL (or
// while SHOW_FORCE=open), so the app is the usual one on other days.
const time = (s) => { const t = Date.parse(String(s || '')); return Number.isFinite(t) ? t : undefined; };

function eventNow(env, now) {
  const mode = env.SHOW_MODE === 'visuals' ? 'visuals' : 'full';
  const theme = env.SHOW_THEME === 'dark' ? 'dark' : 'default';
  if (mode === 'full' && theme === 'default') return undefined;
  const force = String(env.SHOW_FORCE || '').toLowerCase();
  const from = time(env.SHOW_OPEN_FROM);
  const until = time(env.SHOW_OPEN_UNTIL);
  const on = force === 'open' || (force !== 'closed' && from !== undefined && until !== undefined && now >= from - 12 * 3600e3 && now < until);
  return on ? { mode, theme, title: String(env.SHOW_TITLE || '').slice(0, 160) } : undefined;
}

module.exports = async function (context) {
  const ev = eventNow(process.env, Date.now());
  context.res = {
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: { turnstile: String(process.env.TURNSTILE_SITEKEY || ''), ...(ev ? { event: ev } : {}) },
  };
};
module.exports.eventNow = eventNow;
