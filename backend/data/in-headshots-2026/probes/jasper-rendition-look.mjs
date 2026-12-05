// LOOK AT THE TWO RENDITIONS, BIG. The Laplacian said `_m` holds real detail, but a sharpened
// enlargement scores high on that measure too, and shipping one would mean shipping the same blur
// under a better number. Only the picture settles it: at 480x600 a real capture shows eyelashes,
// iris edges and single hairs; a sharpened upscale shows haloes along the big edges and nothing
// between them.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const get = async u => Buffer.from(await (await fetch(u, { headers: { 'User-Agent': UA } })).arrayBuffer());

const SUBJECTS = [
  ['John Schroeder', '1490189341_22307'],
  ['Nancy Eckerle', '1451344464_50861'],
  ['Phil Mundy', '1548779868_01535'],
];
const TW = 400, TH = 500, LH = 26;
const cv = createCanvas(TW * 2, SUBJECTS.length * (TH + LH));
const g = cv.getContext('2d');
g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);

for (let i = 0; i < SUBJECTS.length; i++) {
  const [name, n] = SUBJECTS[i];
  const y = i * (TH + LH);
  const o = await loadImage(await get(`https://www.jasperindiana.gov/egov/images/${n}_o.jpg`));
  const m = await loadImage(await get(`https://www.jasperindiana.gov/egov/images/${n}_m.jpg`));
  for (const [k, img] of [[0, o], [1, m]]) {
    const s = Math.min(TW / img.width, TH / img.height);
    const w = img.width * s, h = img.height * s;
    g.drawImage(img, k * TW + (TW - w) / 2, y + (TH - h) / 2, w, h);
    g.strokeStyle = '#999'; g.strokeRect(k * TW + 0.5, y + 0.5, TW - 1, TH - 1);
    g.fillStyle = '#000'; g.font = 'bold 14px sans-serif';
    g.fillText(`${name} — ${k ? '_m' : '_o'} ${img.width}x${img.height}`, k * TW + 6, y + TH + 18);
  }
}
const out = fileURLToPath(new URL('./jasper-o-vs-m.png', import.meta.url));
fs.writeFileSync(out, cv.toBuffer('image/png'));
console.log('wrote ' + out);
