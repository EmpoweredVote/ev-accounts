/**
 * crop.mjs — head-and-shoulders 4:5 crop of each approved portrait, 600x750 JPEG q90, never upscaled.
 * The head box for each file was read BY EYE off sheet-raw.jpg (tile coordinates, converted to
 * fractions of the image): headTop and chin as fractions of height, cx as a fraction of width.
 * The crop puts the head at ~43% of the frame height with ~14% headroom, then clamps to the image.
 * Alpha is flattened onto white first (a bare draw paints transparent corners black: FL-7, CC_0442).
 *   node data/seed-in-legislature-2026/headshots-2027/crop.mjs
 * Writes out/<politician_id>-headshot.jpg and cropped.json.
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(HERE, 'out'), { recursive: true });

// seat -> [headTop, chin, cx] as fractions of the image (read off the contact sheet).
const BOX = {
  'HD-4': [20 / 300, 88 / 300, 128 / 240], 'HD-5': [22 / 300, 92 / 300, 112 / 240], 'HD-19': [30 / 300, 85 / 300, 123 / 240],
  'HD-24': [35 / 300, 95 / 300, 137 / 240], 'HD-25': [30 / 300, 90 / 300, 125 / 240], 'HD-34': [15 / 300, 165 / 300, 120 / 240],
  'HD-36': [30 / 300, 78 / 300, 125 / 240], 'HD-37': [28 / 300, 76 / 300, 110 / 240], 'HD-39': [18 / 300, 106 / 300, 120 / 240],
  'HD-40': [22 / 300, 81 / 300, 120 / 240], 'HD-72': [38 / 300, 86 / 300, 125 / 240], 'HD-84': [11 / 300, 176 / 300, 120 / 240],
  'HD-88': [12 / 300, 122 / 300, 115 / 240], 'HD-90': [22 / 300, 92 / 300, 120 / 240], 'HD-91': [20 / 300, 90 / 300, 125 / 240],
  'HD-93': [0.10, 0.28, 0.49],
  'SD-1': [42 / 300, 177 / 300, 98 / 200], 'SD-6': [44 / 300, 132 / 300, 77 / 200], 'SD-11': [38 / 300, 148 / 300, 100 / 200],
  'SD-15': [38 / 300, 148 / 300, 102 / 200], 'SD-17': [53 / 300, 128 / 300, 97 / 200], 'SD-19': [53 / 300, 128 / 300, 102 / 200],
  'SD-21': [13 / 300, 198 / 300, 100 / 200], 'SD-22': [38 / 300, 158 / 300, 98 / 200], 'SD-29': [39 / 300, 144 / 300, 100 / 200],
};
const HEAD_SHARE = 0.43, HEADROOM = 0.14, OW = 600, OH = 750;

const fetched = JSON.parse(readFileSync(join(HERE, 'fetched.json'), 'utf8')).rows;
const out = [];
for (const r of fetched) {
  const t = r.tries.find((x) => x.file);
  if (!t) continue;
  const seat = `${r.chamber === 'STATE_UPPER' ? 'SD' : 'HD'}-${r.district}`;
  const box = BOX[seat];
  if (!box) throw new Error(`no head box for ${seat}`);
  const im = await loadImage(readFileSync(join(HERE, 'raw', t.file)));
  const W = im.width, H = im.height;
  const [top, chin, cx] = box;
  let ch = ((chin - top) * H) / HEAD_SHARE;
  let cw = ch * 0.8;
  if (cw > W) { cw = W; ch = cw / 0.8; }
  if (ch > H) { ch = H; cw = ch * 0.8; }
  let x = cx * W - cw / 2, y = top * H - HEADROOM * ch;
  x = Math.max(0, Math.min(W - cw, x));
  y = Math.max(0, Math.min(H - ch, y));
  const scale = Math.min(1, OW / cw);              // never upscale
  const ow = Math.round(cw * scale), oh = Math.round(ch * scale);
  const cv = createCanvas(ow, oh);
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, ow, oh);
  g.drawImage(im, x, y, cw, ch, 0, 0, ow, oh);
  const buf = cv.toBuffer('image/jpeg', 90);
  writeFileSync(join(HERE, 'out', `${r.politician_id}-headshot.jpg`), buf);
  out.push({ seat, name: r.ours, politician_id: r.politician_id, lpid: r.lpid, source_url: t.url, source_year: t.year,
             native: `${W}x${H}`, crop: [Math.round(x), Math.round(y), Math.round(cw), Math.round(ch)], shipped: `${ow}x${oh}`,
             sha256: createHash('sha256').update(buf).digest('hex') });
  console.log(`${seat.padEnd(6)} ${r.ours.padEnd(20)} ${W}x${H} -> crop ${Math.round(cw)}x${Math.round(ch)} -> ${ow}x${oh}`);
}
// Three members iga.in.gov serves the dome for: the Indiana House Republican caucus member list,
// <img class="member-thumb" alt="<member name>">, 500x500. Full height, 4:5 window centred on the face.
// (Streeter, Retter and Reed have only crowd or event photos there and stay blank.)
const CAUCUS = [
  { seat: 'HD-30', name: 'Paula Davis', politician_id: 'c2ea11d6-b6a8-45b4-8dcb-b9d80e955123', file: 'hrc-davis.png', cx: 0.50,
    source_url: 'https://www.indianahouserepublicans.com/clientuploads/directory/members/Davis_Caucus_Photo.png' },
  { seat: 'HD-57', name: 'Wesley Bennett', politician_id: 'f3c7b671-a50a-4d3a-9e60-7a169a2aeb21', file: 'hrc-bennett.png', cx: 0.49,
    source_url: 'https://www.indianahouserepublicans.com/clientuploads/directory/members/Bennet_Caucus_Photo.png' },
  { seat: 'HD-70', name: 'Scott Fluhr', politician_id: 'bb0378b2-71eb-4c6a-ae19-d58164dd29ec', file: 'hrc-fluhr.png', cx: 0.49,
    source_url: 'https://www.indianahouserepublicans.com/clientuploads/directory/members/Fluhr_Caucus_Photo.png' },
];
for (const r of CAUCUS) {
  const im = await loadImage(readFileSync(join(HERE, 'raw', r.file)));
  const W = im.width, H = im.height, ch = H, cw = ch * 0.8;
  const x = Math.max(0, Math.min(W - cw, r.cx * W - cw / 2));
  const cv = createCanvas(Math.round(cw), Math.round(ch));
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
  g.drawImage(im, x, 0, cw, ch, 0, 0, Math.round(cw), Math.round(ch));
  const buf = cv.toBuffer('image/jpeg', 90);
  writeFileSync(join(HERE, 'out', `${r.politician_id}-headshot.jpg`), buf);
  out.push({ seat: r.seat, name: r.name, politician_id: r.politician_id, lpid: null, source_url: r.source_url, source_page: 'https://www.indianahouserepublicans.com/members',
             native: `${W}x${H}`, crop: [Math.round(x), 0, Math.round(cw), ch], shipped: `${Math.round(cw)}x${ch}`,
             sha256: createHash('sha256').update(buf).digest('hex') });
  console.log(`${r.seat.padEnd(6)} ${r.name.padEnd(20)} ${W}x${H} -> ${Math.round(cw)}x${ch} (caucus)`);
}
writeFileSync(join(HERE, 'cropped.json'), JSON.stringify(out, null, 1));
console.log(out.length, 'cropped');
