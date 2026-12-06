// grid.mjs — draw a labelled 10% grid over production crops so head geometry can be READ OFF
// COORDINATES instead of judged by eye.
//
// 🔴 WHY NOT framing.mjs. That detector scans down from the frame's own top-corner colour, so it
// needs a plain background. Lafayette's council portraits have a US flag and an Indiana flag behind
// every head: it returned "0%" for eight of nine, which is not a small headroom but a BLIND
// DETECTOR. A number from a detector that cannot see the thing it measures is worse than no number.
//
// This draws the ruler and leaves the reading to a person. The baseline tiles are crops already
// approved and live (CC_0595), so the comparison is against production, not against an idea.
//
//   node grid.mjs <outDir> [...extra jpg paths to append as baseline]
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const cropped = JSON.parse(readFileSync(join(HERE, 'cropped.json'), 'utf8'));
const extra = process.argv.slice(3).filter(p => existsSync(p));

const TILES = [
  ...cropped.map(r => ({ path: join(HERE, 'out', `${r.id}-headshot.jpg`), label: `${r.name} (${r.county})`, baseline: false })),
  ...extra.map(p => ({ path: p, label: `BASELINE ${basename(p).slice(0, 8)}… (CC_0595, live)`, baseline: true })),
];

const TW = 240, TH = 300, LH = 22, COLS = 7;
const rows = Math.ceil(TILES.length / COLS);
const cv = createCanvas(COLS * TW, rows * (TH + LH));
const g = cv.getContext('2d');
g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);

for (let i = 0; i < TILES.length; i++) {
  const t = TILES[i];
  const x = (i % COLS) * TW, y = Math.floor(i / COLS) * (TH + LH);
  g.drawImage(await loadImage(readFileSync(t.path)), x, y, TW, TH);
  // 10% rules across the tile, every second one labelled on the left
  for (let p = 10; p < 100; p += 10) {
    const yy = y + Math.round(TH * p / 100);
    g.strokeStyle = p % 20 === 0 ? 'rgba(255,0,0,0.85)' : 'rgba(255,0,0,0.35)';
    g.lineWidth = 1; g.beginPath(); g.moveTo(x, yy + 0.5); g.lineTo(x + TW, yy + 0.5); g.stroke();
    if (p % 20 === 0) {
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(x + 1, yy - 9, 20, 11);
      g.fillStyle = '#c00'; g.font = 'bold 9px sans-serif'; g.fillText(String(p), x + 3, yy - 1);
    }
  }
  g.strokeStyle = 'rgba(0,120,255,0.55)'; g.beginPath(); g.moveTo(x + TW / 2 + 0.5, y); g.lineTo(x + TW / 2 + 0.5, y + TH); g.stroke();
  g.fillStyle = t.baseline ? '#060' : '#000'; g.font = (t.baseline ? 'bold ' : '') + '11px sans-serif';
  g.fillText(t.label.slice(0, 40), x + 2, y + TH + 14);
}
const out = join(HERE, 'sheets', 'grid-01.png');
writeFileSync(out, cv.toBuffer('image/png'));
console.log(`wrote ${out} — ${TILES.length} tiles (${extra.length} live baseline), red rules every 10% of frame height`);
