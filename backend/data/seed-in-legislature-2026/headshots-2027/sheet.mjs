/**
 * sheet.mjs — contact sheet of every fetched portrait (or of out/ after cropping, with --out), so each
 * one is looked at by eye before it ships: right person's page, a face, not a seal, not the dome, colour.
 *   node data/seed-in-legislature-2026/headshots-2027/sheet.mjs [--out]
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.argv.includes('--out');
const tiles = [];
if (OUT) {
  for (const r of JSON.parse(readFileSync(join(HERE, 'cropped.json'), 'utf8'))) tiles.push({ label: `${r.seat} ${r.name}`, file: join(HERE, 'out', `${r.politician_id}-headshot.jpg`) });
} else {
  for (const r of JSON.parse(readFileSync(join(HERE, 'fetched.json'), 'utf8')).rows) {
    const t = r.tries.find((x) => x.file);
    if (t) tiles.push({ label: `${r.chamber === 'STATE_UPPER' ? 'SD' : 'HD'}-${r.district} ${r.ours}`, file: join(HERE, 'raw', t.file) });
  }
  const extra = join(HERE, 'extra.json');
  if (existsSync(extra)) for (const r of JSON.parse(readFileSync(extra, 'utf8'))) tiles.push({ label: `${r.seat} ${r.name} *`, file: join(HERE, 'raw', r.file) });
}
const W = 240, H = 300, LAB = 34, COLS = 6;
const rows = Math.ceil(tiles.length / COLS);
const cv = createCanvas(COLS * W, rows * (H + LAB));
const g = cv.getContext('2d');
g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
for (let i = 0; i < tiles.length; i++) {
  const x = (i % COLS) * W, y = Math.floor(i / COLS) * (H + LAB);
  const im = await loadImage(readFileSync(tiles[i].file));
  const s = Math.min(W / im.width, H / im.height);
  g.drawImage(im, x + (W - im.width * s) / 2, y + (H - im.height * s) / 2, im.width * s, im.height * s);
  g.fillStyle = '#000'; g.font = '13px sans-serif';
  g.fillText(`${i + 1}. ${tiles[i].label}`.slice(0, 34), x + 4, y + H + 15);
  g.fillText(`${im.width}x${im.height}`, x + 4, y + H + 30);
}
const dest = join(HERE, OUT ? 'sheet-out.jpg' : 'sheet-raw.jpg');
writeFileSync(dest, cv.toBuffer('image/jpeg', 85));
console.log(dest, tiles.length, 'tiles');
