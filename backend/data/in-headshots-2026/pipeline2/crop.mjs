/**
 * crop.mjs — turn each ACCEPTED portrait (decisions.json) into the house 600x750 JPEG (q90), and draw a proof
 * sheet of the exact bytes that will be uploaded (a proof that differs from the upload buys false confidence —
 * headshot_crop.py's lesson). Nothing is composited: alpha is flattened onto white, then a 4:5 window is cut.
 *
 * Window: the largest 4:5 rectangle that fits, divided by `zoom` (default 1), centred at (ax, ay) as fractions of
 * the source (defaults: ax 0.5; ay places a tall source's window near the top, where the head is).
 * Upscale is recorded; a crop that would be enlarged more than MAX_UP is refused unless decisions allow it.
 *
 * decisions.json: { "<politician id>": { "ok": true, "zoom": 1.4, "ax": 0.5, "ay": 0.35 } | { "ok": false, "why": "..." } }
 *   node data/in-county-deep-dive/headshots/crop.mjs
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out'); mkdirSync(OUT, { recursive: true });
const MAX_UP = 6; // operator ruling 2026-11-29: a soft enlargement beats no photo when it is the only source
const fetched = JSON.parse(readFileSync(join(HERE, 'fetched.json'), 'utf8'));
const decisions = JSON.parse(readFileSync(join(HERE, 'decisions.json'), 'utf8'));
const byId = Object.fromEntries(fetched.map((r) => [r.id, r]));

function resizeStep(src, w, h) {
  // halve repeatedly, then the final step — a single big downscale aliases
  let cur = src, cw = src.width, ch = src.height;
  while (cw / 2 > w && ch / 2 > h) {
    const c = createCanvas(Math.round(cw / 2), Math.round(ch / 2)); const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, c.width, c.height); cur = c; cw = c.width; ch = c.height;
  }
  const c = createCanvas(w, h); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, w, h);
  return c;
}

const done = [];
for (const [id, d] of Object.entries(decisions)) {
  if (!d.ok) continue;
  const r = byId[id]; if (!r?.file) { console.log('NO FILE', id); continue; }
  const img = await loadImage(readFileSync(join(HERE, 'raw', r.file)));
  const W = img.width, H = img.height;
  const flat = createCanvas(W, H); const fg = flat.getContext('2d'); fg.fillStyle = '#fff'; fg.fillRect(0, 0, W, H); fg.drawImage(img, 0, 0);
  const zoom = d.zoom || 1;
  let ch = Math.min(H, W / 0.8) / zoom, cw = ch * 0.8;
  const cx = (d.ax ?? 0.5) * W;
  const cy = d.ay != null ? d.ay * H : ch / 2 + (H - ch) * 0.12;
  let x = Math.round(Math.min(Math.max(cx - cw / 2, 0), W - cw)), y = Math.round(Math.min(Math.max(cy - ch / 2, 0), H - ch));
  cw = Math.round(cw); ch = Math.round(ch);
  const up = 750 / ch;
  if (up > (d.maxUp || MAX_UP)) { console.log(`REFUSED ${r.name}: crop ${cw}x${ch} would be enlarged x${up.toFixed(2)}`); continue; }
  const cut = createCanvas(cw, ch); cut.getContext('2d').drawImage(flat, x, y, cw, ch, 0, 0, cw, ch);
  const outC = resizeStep(cut, 600, 750);
  const jpg = await outC.encode('jpeg', 90);
  writeFileSync(join(OUT, `${id}-headshot.jpg`), jpg);
  done.push({ id, name: r.name, county: r.county, title: r.titles[0], page: r.page, fetched: r.fetched, srcW: W, srcH: H,
              crop: `${cw}x${ch} at (${x},${y})`, scale: +up.toFixed(3), sha256: createHash('sha256').update(jpg).digest('hex'), bytes: jpg.length });
}
writeFileSync(join(HERE, 'cropped.json'), JSON.stringify(done, null, 1));

// proof sheets of the output bytes, 8 across
const PW = 150, PH = 188, LH = 30, COLS = 10, PER = 60;
for (let s = 0; s * PER < done.length; s++) {
  const b = done.slice(s * PER, (s + 1) * PER);
  const cv = createCanvas(COLS * PW, Math.ceil(b.length / COLS) * (PH + LH)); const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  for (let k = 0; k < b.length; k++) {
    const x = (k % COLS) * PW, y = Math.floor(k / COLS) * (PH + LH);
    g.drawImage(await loadImage(readFileSync(join(OUT, `${b[k].id}-headshot.jpg`))), x, y, PW, PH);
    g.fillStyle = '#000'; g.font = '11px sans-serif'; g.fillText(b[k].name.slice(0, 24), x + 2, y + PH + 12);
    g.fillStyle = b[k].scale > 1.6 ? '#c00' : '#555'; g.fillText(`${b[k].county.slice(0, 12)} x${b[k].scale}`, x + 2, y + PH + 25);
  }
  writeFileSync(join(HERE, 'sheets', `proof-${String(s + 1).padStart(2, '0')}.png`), await cv.encode('png'));
}
console.log(`cropped ${done.length} · enlarged ${done.filter((d) => d.scale > 1).length} (max x${Math.max(0, ...done.map((d) => d.scale)).toFixed(2)})`);
