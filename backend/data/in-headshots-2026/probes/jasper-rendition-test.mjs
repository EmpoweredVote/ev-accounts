// Is Jasper's `_m` rendition REAL detail, or is it the 120x150 `_o` enlarged by the CMS?
//
// 🔴 A BIGGER PIXEL COUNT IS NOT A BETTER SOURCE. If the CMS made `_m` by enlarging the same small
// file, swapping to it buys nothing and we would ship the identical blur at a flattering number.
// Two measurements, because either alone can be fooled:
//   (a) high-frequency energy at NATIVE resolution, as mean |Laplacian|. An enlargement has none
//       of it below ~2px, so its score collapses next to a real capture.
//   (b) `_m` downscaled back to 120x150 against `_o` as mean absolute difference. Near-zero means
//       the two are the same picture at two sizes and (a) decides; a real difference means the CMS
//       holds two separate renditions of a larger upload.
// Baseline: the SAME two numbers for a portrait we know is a real capture (Jasper's Chad Lueken,
// 1200x1500), so the score has something to be read against instead of being judged in the air.
//
// 🔴🔴 THE ANSWER THIS PROBE GAVE WAS WRONG, AND THAT IS WHY IT IS KEPT. Measured 2026-12-05:
//    `_m` scored 12.87 against 3.80 for a plain upscale and 15.38 for a real capture of that size,
//    which reads as "real detail". It is not. The CMS enlarges WITH SHARPENING, and |Laplacian| is
//    a sharpening detector before it is a detail detector — the negative control upscaled with
//    plain bilinear, the soft kind, so the control could not produce the failure it was built to
//    catch. `jasper-rendition-look.mjs` renders the pair at 400px and settles it in one glance:
//    `_m` carries grain, JPEG blocking and edge haloes, and not one extra eyelash.
//    ▶ RUN BOTH. A sharpness number cannot tell detail from sharpening; only the picture can.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const get = async u => Buffer.from(await (await fetch(u, { headers: { 'User-Agent': UA } })).arrayBuffer());

function pixels(img, W, H) {
  const c = createCanvas(W, H); const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
  return g.getImageData(0, 0, W, H).data;
}
// mean |Laplacian| on luma, normalised 0-255: the standard "is this picture sharp" measure
function laplacian(img) {
  const W = img.width, H = img.height, d = pixels(img, W, H);
  const L = new Float64Array(W * H);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) L[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  let s = 0, n = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const p = y * W + x;
    s += Math.abs(4 * L[p] - L[p - 1] - L[p + 1] - L[p - W] - L[p + W]); n++;
  }
  return s / n;
}
async function mad(aImg, bImg, W, H) {
  const a = pixels(aImg, W, H), b = pixels(bImg, W, H);
  let s = 0, n = 0;
  for (let i = 0; i < a.length; i += 4) { s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); n += 3; }
  return s / n;
}

const SUBJECTS = [
  ['John Schroeder', '1490189341_22307'],
  ['Nancy Eckerle', '1451344464_50861'],
  // 🔴 1578488953_38958 is CHAD LUEKEN's file, not Mundy's, and it sat on this line reading
  //    "Phil Mundy" through a whole run — the row printed `_o 1200x1500` and only that number
  //    gave the mislabel away. A subject list keyed on a filename the reader cannot check is one
  //    typo from measuring the wrong person and saying so confidently.
  ['Phil Mundy', '1548779868_01535'],
];
console.log('name              _o size    lap(_o)   _m size    lap(_m)   MAD(_m↓120x150 vs _o)');
for (const [name, n] of SUBJECTS) {
  const o = await loadImage(await get(`https://www.jasperindiana.gov/egov/images/${n}_o.jpg`));
  const m = await loadImage(await get(`https://www.jasperindiana.gov/egov/images/${n}_m.jpg`));
  const diff = await mad(m, o, o.width, o.height);
  console.log(`${name.padEnd(17)} ${(o.width + 'x' + o.height).padEnd(10)} ${laplacian(o).toFixed(2).padStart(7)}   ${(m.width + 'x' + m.height).padEnd(10)} ${laplacian(m).toFixed(2).padStart(7)}   ${diff.toFixed(2)}`);
}

// 🔴 THE CONTROL HAS TO BE AT THE SAME SIZE, OR IT IS NOT A CONTROL. Per-pixel sharpness falls as a
// picture gets bigger, so comparing lap(_m) at 256x320 against a 1200x1500 original would make any
// `_m` look sharp. Jasper's Chad Lueken is a real capture from the SAME city and the same CMS:
// taken down to 256x320 he is exactly what a genuine 256x320 rendition scores. A `_m` made by
// enlarging the 120x150 file lands far below him; a `_m` cut from a larger upload lands near him.
const P = fileURLToPath(new URL('../pipeline3/', import.meta.url));
const lue = await loadImage(fs.readFileSync(P + 'raw/' +
  JSON.parse(fs.readFileSync(P + 'fetched.json', 'utf8')).find(r => r.name === 'Chad Lueken').file));
const down = (img, W, H) => { const c = createCanvas(W, H); c.getContext('2d').drawImage(img, 0, 0, W, H); return c; };
console.log(`\nCONTROL+  Chad Lueken 1200x1500 taken down to 256x320 (a real capture at the size in question): lap = ${laplacian(down(lue, 256, 320)).toFixed(2)}`);
// and the negative control: the 120x150 file enlarged to 256x320 by us, which is the thing we fear
const sch = await loadImage(await get('https://www.jasperindiana.gov/egov/images/1490189341_22307_o.jpg'));
console.log(`CONTROL-  Schroeder's own 120x150 enlarged by US to 256x320 (what an upscale scores):      lap = ${laplacian(down(sch, 256, 320)).toFixed(2)}`);
console.log('\nRead lap(_m) against those two. Near CONTROL- means the CMS enlarged it and the swap buys nothing.');
