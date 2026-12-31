// A printable join QR (2026-12-31, Dark Paca 9 January 2027): an A4 PDF, black on white (cheap to print), page 1 a poster
// (title, date, the QR of the phone page, three steps in French and English), page 2 eight cards to cut out (tables, bar).
// No code in the QR: the show runs with SHOW_CODE=none (Turnstile only), so the plain address is enough and the paper
// never goes stale. Writes export/qr/<name>.pdf (+ .html, its source) through headless Edge or Chrome.
//
//   pnpm print-qr                                         Dark Paca, https://live.brucelane.fr/
//   pnpm print-qr --title "FRAUG" --date "22.01.2027" --place "La Traverse, Vence" --name fraug-qr --mode full
import QRCode from 'qrcode';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const opt = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const url = opt('url', 'https://live.brucelane.fr/');
const title = opt('title', 'Dark Paca');
const date = opt('date', '09.01.2027');
const place = opt('place', 'Altherax, Nice');
const name = opt('name', 'darkpaca-qr');
const mode = opt('mode', 'visuals');   // visuals: the audience plays only the images (assets/events/darkpaca.json); full: music too
const outDir = join(here, '..', '..', 'export', 'qr');
mkdirSync(outDir, { recursive: true });

const svg = (await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'Q', margin: 0, color: { dark: '#000000', light: '#ffffff' } }))
  .replace('<svg ', '<svg class="qr" ');
const shown = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
const play = mode === 'visuals'
  ? ['Jouez les visuels avec votre téléphone', 'Play the visuals with your phone']
  : ['Jouez la musique et les visuels avec votre téléphone', 'Play the music and the visuals with your phone'];
const steps = mode === 'visuals'
  ? [['Scannez le code', 'Scan the code'], ['Touchez, inclinez, secouez', 'Touch, tilt, shake'], ['Votre marque apparaît sur l’écran', 'Your mark appears on the screen']]
  : [['Scannez le code', 'Scan the code'], ['Choisissez un instrument', 'Pick an instrument'], ['Jouez avec le groupe', 'Play along with the band']];
const card = `<div class="card"><div class="ct">${title} · ${date}</div>${svg}<div class="cu">${shown}</div><div class="cp">${play[0]}<br><i>${play[1]}</i></div></div>`;

const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${title} QR</title><style>
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: "Arial Narrow", "Segoe UI", Arial, sans-serif; color: #000; background: #fff; }
.page { width: 210mm; height: 297mm; page-break-after: always; overflow: hidden; position: relative; }
.poster { padding: 18mm 20mm; display: flex; flex-direction: column; align-items: center; text-align: center; }
.bar { width: 100%; height: 3mm; background: #b0001c; margin-bottom: 8mm; }
h1 { font-size: 30mm; line-height: .9; letter-spacing: 1mm; text-transform: uppercase; font-weight: 900; }
.when { font-size: 7mm; letter-spacing: .6mm; margin: 4mm 0 8mm; text-transform: uppercase; }
.play { font-size: 9mm; font-weight: 700; line-height: 1.15; }
.play i { display: block; font-weight: 400; font-size: 6mm; margin-top: 1.5mm; }
.poster .qr { width: 125mm; height: 125mm; margin: 9mm 0 4mm; }
.url { font-size: 8mm; font-weight: 700; letter-spacing: .4mm; }
ol { list-style: none; display: flex; gap: 6mm; margin-top: 9mm; width: 100%; }
li { flex: 1; border-top: 1.2mm solid #000; padding-top: 3mm; font-size: 4.6mm; line-height: 1.25; text-align: left; }
li b { display: block; font-size: 8mm; color: #b0001c; }
li i { display: block; color: #444; }
.foot { position: absolute; bottom: 10mm; left: 0; right: 0; text-align: center; font-size: 3.6mm; color: #444; }
.cards { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(4, 1fr); height: 297mm; }
.card { border: .2mm dashed #999; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 4mm; }
.card .qr { width: 42mm; height: 42mm; margin: 2.5mm 0 1.5mm; }
.ct { font-size: 5.5mm; font-weight: 900; text-transform: uppercase; letter-spacing: .4mm; }
.cu { font-size: 4mm; font-weight: 700; }
.cp { font-size: 3.4mm; margin-top: 1.5mm; line-height: 1.2; }
.cp i { color: #444; }
</style></head><body>
<div class="page poster"><div class="bar"></div>
<h1>${title}</h1><div class="when">${date} · ${place}</div>
<div class="play">${play[0]}<i>${play[1]}</i></div>
${svg}<div class="url">${shown}</div>
<ol>${steps.map(([fr, en], i) => `<li><b>${i + 1}</b>${fr}<i>${en}</i></li>`).join('')}</ol>
<div class="foot">Sans appli ni compte, depuis le navigateur · No app, no account, just the browser · reymenta · brucelane.fr</div></div>
<div class="page cards">${card.repeat(8)}</div>
</body></html>`;

const htmlPath = join(outDir, `${name}.html`), pdfPath = join(outDir, `${name}.pdf`);
writeFileSync(htmlPath, html);
const browsers = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'];
const browser = browsers.find((b) => existsSync(b));
if (!browser) { console.log(`no Edge/Chrome found: open ${htmlPath} and print it to PDF (A4, no margins)`); process.exit(0); }
execFileSync(browser, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${pdfPath}`, pathToFileURL(htmlPath).href], { stdio: 'ignore' });
console.log(`${pdfPath}: page 1 the poster, page 2 eight cards (QR of ${url})`);
