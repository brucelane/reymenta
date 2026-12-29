// Two QR codes for a venue without Wi-Fi (2026-12-29, Dark Paca: the A22's hotspot gives the internet): on the left
// the hotspot (WIFI:...; a phone camera offers to join it), on the right the phone page (https://live.brucelane.fr/,
// or --url). Writes assets/images/reymenta-qr-wifi.png, 1920x1080 like Cinder's output, git-ignored (it holds the
// password; the assets repo is public). The password is asked here (or WIFI_PASSWORD), never saved anywhere else.
//
//   pnpm wifi-qr                                  ssid "Galaxy A22 5G9682", asks the password
//   pnpm wifi-qr --ssid "Other" --url http://192.168.43.10:5192/
//
// Show it with Cinder's folder assets/glsl/reymentaqr (its fbo0's image) after renaming, or open the PNG full screen.
// Without --url, phones on the hotspot still reach the show through the internet (the cloud room), like on 4G.
import QRCode from 'qrcode';
import { PNG } from 'pngjs';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', 'assets', 'images', 'reymenta-qr-wifi.png');
const opt = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const ssid = opt('ssid', 'Galaxy A22 5G9682');
const url = opt('url', 'https://live.brucelane.fr/');

let password = process.env.WIFI_PASSWORD ?? '';
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = (await rl.question(`Password of "${ssid}": `)).trim();
  rl.close();
}
if (password.length < 8) { console.error('a WPA password has 8 characters at least'); process.exit(1); }
// the Wi-Fi QR format: special characters escaped with a backslash
const esc = (s) => s.replace(/([\\;,:"])/g, '\\$1');
const wifi = `WIFI:T:WPA;S:${esc(ssid)};P:${esc(password)};;`;

const W = 1920, H = 1080;
const png = new PNG({ width: W, height: H });
png.data.fill(0);
for (let i = 3; i < png.data.length; i += 4) png.data[i] = 255;
function drawQr(text, cx, cy, size) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size + 8; // 4 modules of quiet zone each side
  const m = Math.floor(size / n);
  const x0 = Math.round(cx - (n * m) / 2), y0 = Math.round(cy - (n * m) / 2);
  for (let y = 0; y < n * m; y++) for (let x = 0; x < n * m; x++) {
    const mx = Math.floor(x / m) - 4, my = Math.floor(y / m) - 4;
    const dark = mx >= 0 && my >= 0 && mx < qr.modules.size && my < qr.modules.size && qr.modules.get(my, mx);
    const o = ((y0 + y) * W + (x0 + x)) * 4;
    const v = dark ? 0 : 255;
    png.data[o] = v; png.data[o + 1] = v; png.data[o + 2] = v;
  }
}
// away from the edges: post.glsl's vignette darkens them
drawQr(wifi, W * 0.3, H * 0.5, 640);
drawQr(url, W * 0.7, H * 0.5, 640);
writeFileSync(out, PNG.sync.write(png));
console.log(`${out}\n  left: Wi-Fi "${ssid}" (1. join)   right: ${url} (2. open)`);
