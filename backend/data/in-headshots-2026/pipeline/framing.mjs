/**
 * framing.mjs — MEASURE the headroom on every finished 600x750 crop, then draw the measurement
 * back onto the picture so it can be checked by eye. Run from this directory: node framing.mjs
 *
 * The house rule is a crop with roughly one ear-length of space between the top of the hair and
 * the top of the frame — never a vertically centred head. Both failure directions are real: the
 * NC legislator wave cut 163 crowns off with a centre band, and the operator has rejected crops
 * with too MUCH headroom ("eyes 45% down / hair 30% down").
 *
 * 🔴 NO DETECTOR HERE IS RIGHT EVERYWHERE, so this prints a number AND a picture. The head top is
 * found by scanning down for the first row that departs from the frame's own top-corner colour,
 * which is reliable on a studio backdrop and wrong against a flag, a staircase or a doorway — so
 * the montage carries a drawn line at the measured row, and the line is the check.
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const rows = JSON.parse(readFileSync(join(HERE, 'cropped.json'), 'utf8'));

const W = 600, H = 750, TW = 200, TH = 250, COLS = 10;
const out = [];
const tiles = [];

for (const r of rows) {
  const img = await loadImage(join(HERE, 'out', `${r.id}-headshot.jpg`));
  const c = createCanvas(W, H); const g = c.getContext('2d');
  g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const at = (x, y) => [d[(y * W + x) * 4], d[(y * W + x) * 4 + 1], d[(y * W + x) * 4 + 2]];
  // the backdrop colour, taken from the two top corners rather than one, so a vignette on one
  // side cannot define it alone
  const [ar, ag, ab] = at(4, 4), [br, bg, bb] = at(W - 5, 4);
  const bg0 = [(ar + br) / 2, (ag + bg) / 2, (ab + bb) / 2];
  const dist = (x, y) => { const [p, q, s] = at(x, y); return Math.abs(p - bg0[0]) + Math.abs(q - bg0[1]) + Math.abs(s - bg0[2]); };
  // scan the middle third of the width; the head is there and the shoulders are not yet
  let headTop = null;
  for (let y = 0; y < H && headTop === null; y += 1) {
    let n = 0;
    for (let x = Math.round(W * 0.35); x < Math.round(W * 0.65); x += 2) if (dist(x, y) > 90) n++;
    if (n > (W * 0.30) / 2 * 0.6) headTop = y;
  }
  const pct = headTop === null ? null : +(headTop / H * 100).toFixed(1);
  out.push({ id: r.id, name: r.name, county: r.county, headTopPx: headTop, headTopPct: pct, upscale: r.upscale });

  const t = createCanvas(TW, TH + 34); const tg = t.getContext('2d');
  tg.fillStyle = '#fff'; tg.fillRect(0, 0, TW, TH + 34);
  tg.drawImage(c, 0, 0, TW, TH);
  if (headTop !== null) {
    tg.strokeStyle = '#ff0033'; tg.lineWidth = 1;
    tg.beginPath(); tg.moveTo(0, headTop / H * TH); tg.lineTo(TW, headTop / H * TH); tg.stroke();
  }
  tg.fillStyle = '#111'; tg.font = '11px sans-serif';
  tg.fillText(r.name.slice(0, 30), 3, TH + 13);
  tg.fillStyle = pct === null ? '#c00' : (pct < 3 || pct > 18 ? '#c00' : '#070');
  tg.fillText(pct === null ? 'head top NOT FOUND' : `hair top ${pct}% of frame`, 3, TH + 27);
  tiles.push(t);
}

const rowsN = Math.ceil(tiles.length / COLS);
const sheet = createCanvas(COLS * TW, rowsN * (TH + 34)); const sg = sheet.getContext('2d');
sg.fillStyle = '#fff'; sg.fillRect(0, 0, sheet.width, sheet.height);
tiles.forEach((t, i) => sg.drawImage(t, (i % COLS) * TW, Math.floor(i / COLS) * (TH + 34)));
writeFileSync(join(HERE, 'sheets', 'framing-01.png'), sheet.toBuffer('image/png'));
writeFileSync(join(HERE, 'framing.json'), JSON.stringify(out, null, 1));

const bad = out.filter(r => r.headTopPct === null || r.headTopPct < 3 || r.headTopPct > 18);
console.log(`measured ${out.length} · outside 3–18% or unreadable: ${bad.length}`);
for (const b of bad) console.log(`  ${String(b.headTopPct).padStart(5)}%  ${b.name} (${b.county})`);
console.log('wrote sheets/framing-01.png — LOOK AT THE DRAWN LINE, the number alone is not the check');
