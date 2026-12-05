// ruler.mjs — draw a labelled 10% ruler over named 600x750 crops so head geometry is READ OFF
// COORDINATES, never judged by eye. Same idea as pipeline2/grid.mjs, but it takes explicit paths
// so one tile can be measured against production baselines without rebuilding a whole sheet.
//
//   node ruler.mjs <out.png> "<label>=<path>" ["<label>=<path>" ...]
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';

const out = process.argv[2];
const items = process.argv.slice(3).map(a => {
  const i = a.indexOf('=');
  return { label: a.slice(0, i), path: a.slice(i + 1) };
});
if (!out || !items.length) { console.error('usage: node ruler.mjs <out.png> "<label>=<path>" ...'); process.exit(2); }

const TW = 320, TH = 400, LH = 24;
const cv = createCanvas(items.length * TW, TH + LH);
const g = cv.getContext('2d');
g.fillStyle = '#ffffff';
g.fillRect(0, 0, cv.width, cv.height);

for (let i = 0; i < items.length; i++) {
  const { label, path } = items[i];
  const img = await loadImage(path);
  const x = i * TW;
  g.drawImage(img, x, LH, TW, TH);

  // 10% rules across the tile, labelled down the left edge.
  g.lineWidth = 1;
  g.font = '11px sans-serif';
  for (let p = 10; p < 100; p += 10) {
    const y = LH + (TH * p) / 100;
    g.strokeStyle = p === 50 ? 'rgba(0,120,255,0.9)' : 'rgba(255,0,0,0.55)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + TW, y); g.stroke();
    g.fillStyle = '#ff0000';
    g.fillText(String(p), x + 3, y - 2);
  }
  // Vertical centre.
  g.strokeStyle = 'rgba(0,120,255,0.9)';
  g.beginPath(); g.moveTo(x + TW / 2, LH); g.lineTo(x + TW / 2, LH + TH); g.stroke();

  g.fillStyle = '#000000';
  g.font = 'bold 13px sans-serif';
  g.fillText(label, x + 4, 16);
}

writeFileSync(out, cv.toBuffer('image/png'));
console.log(`wrote ${out} — ${items.length} tile(s), 10% rules, blue centre line`);
