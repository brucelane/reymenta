#!/usr/bin/env node
// Google Play screenshots: node scripts/store-shots.mjs [--out <folder>] [--only phone|tablet-7|tablet-10]
// Uses the audience server (5191) and the page (vite, 5192) when they already run (Start-Dev), else starts them
// (MDNS=0, JAM_OPEN=1) and stops them at the end. Opens the page in the installed Chrome/Edge (headless,
// puppeteer-core from ../TSWebsocketServer) with a demo song in the page's storage, and writes, per device folder
// (phone 1080x1920, tablet-7 and tablet-10 1200x1920) and language (fr, en: upload each to its own listing):
//   1-song-bass  the Song tab, bass tab of the verse     2-song-drums  the drum grid
//   3-song-synth the synth's piano roll                  4-setlists    the setlists (Song tab's 📋)
//   5-track      a public track seen by the bass player  6-room        the room, joined, with its instruments
// 4 fake phones join first, so the room isn't empty. (2026-12-16: rewritten after Play's metadata rejection, the old
// shots only showed the join and play screens.)

import { spawn } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, '..', 'TSWebsocketServer', 'package.json'));
const puppeteer = require('puppeteer-core');
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const outRoot = resolve(arg('--out') ?? join(root, 'store', 'google-play'));
const only = arg('--only');

const CHROMES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
const chrome = CHROMES.find((p) => existsSync(p));
if (!chrome) { console.error('no Chrome/Edge found'); process.exit(1); }

const children = [];
const start = (cmd, args, env = {}) => {
  const c = spawn(cmd, args, { cwd: root, shell: false, stdio: 'ignore', env: { ...process.env, ...env } });
  children.push(c);
  return c;
};
const stopAll = () => {
  for (const c of children) {
    if (process.platform === 'win32') spawn('taskkill', ['/pid', String(c.pid), '/T', '/F'], { shell: true, stdio: 'ignore' });
    else c.kill('SIGTERM');
  }
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const answers = async (url) => { try { return (await fetch(url)).ok; } catch { return false; } };
async function waitFor(url, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await answers(url)) return; await wait(500); }
  throw new Error(`${url} didn't answer`);
}

// ---- the demo song (A minor, 104 bpm): Intro, Verse, Chorus, Bridge; fretted, no open string but low E (the
// app marks the others orange)
const STEPS = 16;
const bassKey = { 0: 28, 1: 33, 2: 38, 3: 43 }; // EADG open strings
const b = (step, string, fret, len = 2) => ({ step, len, key: bassKey[string] + fret, string });
const chord = (step, len, keys) => keys.map((key) => ({ step, len, key }));
const hits = (list) => Array.from({ length: STEPS }, (_, i) => (list.includes(i) ? 'x' : '.')).join('');
const bar = (h) => ({ steps: STEPS, hits: Object.fromEntries(Object.entries(h).map(([v, l]) => [v, hits(l)])) });
const ROWS = ['bd', 'sd', 'hh', 'oh', 'cp'];
const eighths = [0, 2, 4, 6, 8, 10, 12, 14];
const riff = (bars, bass, keys, drumBars) => ({
  version: 1, bpm: 104, bars, tuning: 'EADG', bass, keys, keysSound: 'gm_epiano1',
  drums: { kit: 'RolandTR909', rows: ROWS, bars: drumBars },
});
const shift = (notes, by) => notes.map((n) => ({ ...n, step: n.step + by }));
const verseBass = [b(0, 0, 5, 3), b(3, 0, 5, 1), b(6, 1, 3), b(8, 1, 5, 3), b(11, 1, 3, 1), b(12, 1, 5, 2), b(14, 2, 2, 2)];
const verseBass2 = [b(0, 0, 8, 3), b(3, 0, 8, 1), b(6, 0, 8), b(8, 0, 3, 3), b(11, 0, 3, 1), b(12, 0, 5, 2), b(14, 0, 7, 2)];
const song = (lang) => ({
  version: 1, title: lang === 'fr' ? 'Nuit bleue' : 'Blue night', bpm: 104, tuning: 'EADG', keysSound: 'gm_epiano1', kit: 'RolandTR909',
  sections: [
    { name: 'Intro', times: 2, riff: riff(1, [b(0, 0, 5, 8), b(8, 1, 5, 8)], chord(0, 16, [57, 60, 64]), [bar({ hh: eighths, oh: [14] })]) },
    { name: lang === 'fr' ? 'Couplet' : 'Verse', times: 4, riff: riff(2,
      [...verseBass, ...shift(verseBass2, STEPS)],
      [...chord(0, 8, [57, 60, 64]), ...chord(8, 8, [55, 60, 64]), ...chord(16, 8, [53, 57, 60]), ...chord(24, 8, [55, 59, 62])],
      [bar({ bd: [0, 6, 8], sd: [4, 12], hh: eighths }), bar({ bd: [0, 6, 8, 10], sd: [4, 12, 15], hh: eighths, oh: [14] })]) },
    { name: lang === 'fr' ? 'Refrain' : 'Chorus', times: 4, riff: riff(2,
      [b(0, 0, 5, 2), b(2, 0, 5, 2), b(4, 1, 7, 2), b(6, 0, 5, 2), b(8, 1, 3, 2), b(10, 1, 3, 2), b(12, 1, 5, 2), b(14, 1, 3, 2),
        ...shift([b(0, 0, 5, 2), b(2, 0, 5, 2), b(4, 2, 2, 2), b(6, 0, 5, 2), b(8, 0, 3, 2), b(10, 0, 3, 2), b(12, 0, 5, 2), b(14, 0, 7, 2)], STEPS)],
      [...chord(0, 8, [53, 57, 60, 64]), ...chord(8, 8, [55, 59, 62]), ...chord(16, 8, [57, 60, 64]), ...chord(24, 8, [55, 59, 62, 67])],
      [bar({ bd: [0, 4, 8, 12], cp: [4, 12], hh: [2, 6, 10, 14], oh: [14] }), bar({ bd: [0, 4, 8, 12], cp: [4, 12], hh: [2, 6, 10, 14], sd: [13, 15] })]) },
    { name: lang === 'fr' ? 'Pont' : 'Bridge', times: 2, riff: riff(1, [b(0, 1, 3, 4), b(4, 1, 5, 4), b(8, 2, 2, 4), b(12, 1, 5, 4)],
      chord(0, 16, [53, 60, 65]), [bar({ bd: [0, 10], sd: [8], hh: eighths })]) },
  ],
});

try {
  const tsx = join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  // node directly: through pnpm, tsx exits at once when started without a terminal
  if (!(await answers('http://127.0.0.1:5191/ping'))) start('node', [tsx, 'src/server/main.ts'], { MDNS: '0', JAM_OPEN: '1' });
  if (!(await answers('http://localhost:5192/'))) start('node', [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--strictPort']);
  await waitFor('http://127.0.0.1:5191/ping');
  await waitFor('http://localhost:5192/');
  start('node', [tsx, 'scripts/fake-phones.ts', '4']);
  await wait(2000);

  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--hide-scrollbars', '--autoplay-policy=no-user-gesture-required'] });
  // Play's three screenshot sets, portrait (the app is held upright): phone, 7" and 10" tablets
  const DEVICES = [
    { dir: 'phone', width: 360, height: 640, scale: 3 },        // 1080x1920
    { dir: 'tablet-7', width: 600, height: 960, scale: 2 },     // 1200x1920
    { dir: 'tablet-10', width: 800, height: 1280, scale: 1.5 }, // 1200x1920
  ].filter((d) => !only || d.dir === only);

  const shots = async (device, lang) => {
    const folder = join(outRoot, device.dir);
    mkdirSync(folder, { recursive: true });
    const context = await browser.createBrowserContext(); // its own storage: a fresh library each time
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.setViewport({ width: device.width, height: device.height, deviceScaleFactor: device.scale, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument((l, s) => {
      if (sessionStorage.getItem('shots')) return; // seeded once: later reloads keep what the page wrote
      sessionStorage.setItem('shots', '1');
      localStorage.clear();
      localStorage.setItem('reymenta:lang', l);
      localStorage.setItem('reymenta:tab', 'song');
      localStorage.setItem('reymenta:role', 'bass');
      localStorage.setItem('reymenta:songDraft', JSON.stringify({ song: s }));
      for (const r of ['bass', 'drums', 'keys']) localStorage.setItem(`ws:songTool:${r}`, 'write');
    }, lang, song(lang));
    const click = (sel, text) => page.evaluate((sel, text) => {
      const x = [...document.querySelectorAll(sel)].find((e) => e.offsetParent !== null && (!text || e.textContent.includes(text) || e.getAttribute('aria-label')?.includes(text)));
      if (!x) return false;
      x.click();
      return true;
    }, sel, text);
    const must = async (what, ok) => { if (!ok) throw new Error(`${device.dir} ${lang}: ${what} not found`); };
    const top = () => page.evaluate(() => { document.querySelector('.shell-pane:not([hidden])')?.scrollTo?.(0, 0); window.scrollTo(0, 0); });
    const snap = async (name) => { await wait(400); await page.screenshot({ path: join(folder, `${name}-${lang}.png`) }); };
    const fr = lang === 'fr';

    // the grid's top a third of the way down the screen (its tools above), its notes on screen
    const into = () => page.evaluate(() => {
      const rows = [...document.querySelectorAll('.riff-row')].filter((e) => e.offsetParent !== null);
      const el = rows[0];
      if (!el) return;
      let sc = document.scrollingElement;
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowY;
        if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) { sc = p; break; }
      }
      sc.scrollTop += el.getBoundingClientRect().top - window.innerHeight * 0.33;
      const on = rows.find((r) => r.querySelector('.on')); // notes low in a tall grid (the piano roll): further
      const y = on?.getBoundingClientRect().top ?? 0;
      if (y > window.innerHeight * 0.6) sc.scrollTop += y - window.innerHeight * 0.4;
    });
    const row = (text, notText) => page.evaluate((text, notText) => {
      const x = [...document.querySelectorAll('.ws-row')].find((e) => e.offsetParent !== null
        && (!text || e.innerText.includes(text)) && (!notText || !e.innerText.trim().startsWith(notText)));
      if (!x) return false;
      x.click();
      return true;
    }, text, notText);

    await page.goto('http://localhost:5192/?demo', { waitUntil: 'networkidle0' });
    await wait(1500);
    // 1: the verse's bass tab
    await must('verse', await click('.song-sec', fr ? 'Couplet' : 'Verse'));
    await into();
    await snap('1-song-bass');
    // 2, 3: the same song seen by the drummer, then the synth player
    await must('drums', await click('.shell-roles button', fr ? 'atterie' : 'rums'));
    await wait(300);
    await click('.song-sec', fr ? 'Refrain' : 'Chorus');
    await into();
    await snap('2-song-drums');
    await must('synth', await click('.shell-roles button', 'ynth'));
    await wait(300);
    await click('.song-sec', fr ? 'Couplet' : 'Verse');
    await into();
    await snap('3-song-synth');
    // saved into a setlist of mine
    await click('.shell-roles button', fr ? 'asse' : 'ass');
    await wait(300);
    const inputs = await page.$$('.riff-save input');
    await must('save form', inputs.length >= 2);
    await inputs[0].type(fr ? 'Mes morceaux' : 'My songs');
    await inputs[1].type('NB');
    await must('save', await click('.riff-save .ws-play'));
    await wait(800);
    // 4: setlists, 5: my song as the bass player sees it
    await top();
    await must('setlists', await click('.song button', 'Setlists'));
    await wait(1500);
    await snap('4-setlists');
    await must('my setlist', await row(fr ? 'Mes morceaux' : 'My songs'));
    await wait(800);
    await must('track', await row(fr ? 'Nuit bleue' : 'Blue night', '▶'));
    await wait(3000);
    await top();
    await snap('5-track');
    // 6: the room, the bass pads
    await must('room tab', await click('.shell-tabs button', fr ? 'Salle' : 'Room'));
    await wait(500);
    await click('button.big') || await click('button', fr ? 'Rejoindre' : 'Join');
    await wait(3000);
    await must('bass pads', await click('.jam-tracks button', fr ? 'Basse' : 'Bass'));
    await wait(1500);
    await page.evaluate(() => { // from the line above the instrument: its pads fill the rest
      const el = document.querySelector('.jam-msg') ?? document.querySelector('.jam-trackbar');
      let sc = document.scrollingElement;
      for (let p = el?.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowY;
        if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) { sc = p; break; }
      }
      if (el) sc.scrollTop += el.getBoundingClientRect().top - (document.querySelector('.shell-top')?.getBoundingClientRect().bottom ?? 0) - 12;
    });
    await snap('6-room');
    if (errors.length) console.warn(`${device.dir} ${lang} page errors:\n  ${errors.join('\n  ')}`);
    await context.close();
  };
  for (const device of DEVICES) for (const lang of ['fr', 'en']) await shots(device, lang);
  await browser.close();
  console.log(`screenshots in ${outRoot}: ${DEVICES.map((d) => d.dir).join(', ')}`);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  stopAll();
  setTimeout(() => process.exit(), 1500);
}
