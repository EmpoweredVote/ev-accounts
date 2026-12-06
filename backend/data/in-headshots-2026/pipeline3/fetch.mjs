/**
 * fetch.mjs — download each person's top candidate, measure it, and build contact sheets for review by eye.
 *
 * - Tries the ORIGINAL first where the URL carries a resize (a bare CDN URL is not the original): a WordPress
 *   "-300x300" suffix is dropped, and the largest srcset entry is preferred.
 * - Records status, bytes and magic number, so an HTML error page served as 200 cannot pass as a portrait.
 * - Flattens alpha onto WHITE (convert-to-RGB alone turns transparency black; headshot_crop.py's lesson).
 * - Monochrome test from headshot_crop.py: mean |max-min| < 6 AND >= 90% of pixels within 6 levels of
 *   neutral => greyscale/sepia, never shipped.
 * - Sheets: sheets/sheet-NN.png, 24 tiles each, every tile labelled with the person, office, county, the field
 *   that matched and the text beside the image — the label is what the review checks the face against.
 *
 *   node data/in-county-deep-dive/headshots/fetch.mjs [--min-score 2] [--refetch]
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const RAW = join(HERE, 'raw'); mkdirSync(RAW, { recursive: true });
const SHEETS = join(HERE, 'sheets'); mkdirSync(SHEETS, { recursive: true });
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const MIN = Number(arg('--min-score', 0.5));
const refetch = process.argv.includes('--refetch');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const HDR = { 'User-Agent': UA, Accept: 'image/webp,image/jpeg,image/png,image/*;q=0.8,*/*;q=0.5', 'Accept-Language': 'en-US,en;q=0.9' };

const sniff = (b) => b.length >= 3 && b[0] == 0xff && b[1] == 0xd8 && b[2] == 0xff ? 'jpg'
  : b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'png'
  : b.length >= 12 && b.subarray(0, 4).toString('latin1') == 'RIFF' && b.subarray(8, 12).toString('latin1') == 'WEBP' ? 'webp'
  : b.length >= 4 && b.subarray(0, 4).toString('latin1') == 'GIF8' ? 'gif' : null;

function variants(c) {
  const v = [];
  // a thumbnail that links to a full-size image file: try the full size first
  if (c.link && /\.(jpe?g|png|webp)(\?|$)/i.test(c.link) && c.link !== c.src) v.push(c.link);
  if (c.srcset && !/wixstatic/.test(c.src)) {
    const best = c.srcset.split(/,\s+/).map((s) => s.trim().split(/\s+/)).map(([u, d]) => ({ u, n: parseFloat(d) || 0 })).sort((a, b) => b.n - a.n)[0];
    if (best?.u) try { v.push(new URL(best.u, c.page).href); } catch {}
  }
  // 🔴 A CLOUDINARY URL CARRIES ITS OWN CROP, AND THE PAGE'S CHOICE IS NOT OURS TO INHERIT.
  // Greensburg's portraits arrive as .../upload/c_fill,f_jpg,h_400,q_65,w_300/v1/... — 300x400 at
  // quality 65, already cut by `c_fill`. The SAME asset with no transform is 3480x3686. Asking for
  // a 2000px `c_limit` (fit inside, never cut) returns the whole uploaded frame at full quality and
  // lets crop.mjs do the framing, instead of enlarging someone else's 300px thumbnail x2.5.
  // Measured 2026-12-04: 300x400 -> 1888x2000. `c_limit`, never `c_fill`: a fill at our own aspect
  // would hand the crop decision back to the CDN, which is the thing this comment is about.
  const cld = c.src.match(/^(https?:\/\/[^/]*(?:cloudinary\.com|simpleviewinc\.com)\/[^/]+\/image\/upload)\/[^/]*\/(v\d+\/.+)$/);
  if (cld) v.push(`${cld[1]}/c_limit,w_2000,h_2000,q_90,f_jpg/${cld[2]}`);
  const wix = c.src.match(/^(https:\/\/static\.wixstatic\.com\/media\/[^/]+)\/v1\//);
  if (wix) v.push(wix[1]); // the original upload; the /v1/ path is a resized, often AVIF, rendition
  const wp = c.src.replace(/-\d{2,4}x\d{2,4}(\.(jpe?g|png|webp))(\?.*)?$/i, '$1');
  if (wp !== c.src) v.push(wp);
  v.push(c.src);
  return [...new Set(v)];
}

async function measure(buf) {
  const img = await loadImage(buf);
  const W = img.width, H = img.height, s = Math.min(1, 256 / Math.max(W, H));
  const cv = createCanvas(Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s))); const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
  const d = g.getImageData(0, 0, cv.width, cv.height).data; let sum = 0, neutral = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { const sp = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); sum += sp; if (sp <= 6) neutral++; n++; }
  const chroma = sum / n, neutralShare = neutral / n;
  return { w: W, h: H, chroma: +chroma.toFixed(1), neutral: +neutralShare.toFixed(3), mono: chroma < 6 && neutralShare >= 0.9, img };
}

const matches = JSON.parse(readFileSync(join(HERE, 'matches.json'), 'utf8'));
const prior = existsSync(join(HERE, 'fetched.json')) ? JSON.parse(readFileSync(join(HERE, 'fetched.json'), 'utf8')) : [];
const priorById = Object.fromEntries(prior.map((r) => [r.id, r]));
const rows = [];
const todo = matches.filter((m) => m.cands[0] && m.cands[0].score >= MIN);
let i = 0;
async function one(m) {
  const c = m.cands[0];
  const p = priorById[m.id];
  if (!refetch && p?.file && p.src === c.src && (p.w >= 300 || !c.link) && existsSync(join(RAW, p.file))) { rows.push(p); return; }
  const rec = { id: m.id, name: m.name, county: m.county, fips: m.fips, titles: m.titles, field: c.field, score: c.score, text: c.text, near: c.near, alt: c.alt, page: c.page, src: c.src, ncands: m.cands.length };
  for (const u of variants(c)) {
    try {
      let r, buf;
      try {
        r = await fetch(u, { headers: { ...HDR, Referer: c.page }, redirect: 'follow', signal: AbortSignal.timeout(30000) });
        buf = Buffer.from(await r.arrayBuffer());
      } catch (e) {
        // some hosts (cdn.myocv.com) refuse Node's fetch at the TLS layer; curl gets through
        const res = spawnSync('curl', ['-sSL', '--max-time', '30', '-A', UA, '-H', `Accept: ${HDR.Accept}`, '-e', c.page, '-w', '%{http_code}', '-o', '-', u], { maxBuffer: 64 << 20 });
        if (res.status !== 0) throw e;
        const all = res.stdout; const code = Number(all.subarray(all.length - 3).toString());
        buf = all.subarray(0, all.length - 3); r = { ok: code >= 200 && code < 300, status: code };
      }
      const fmt = sniff(buf);
      if (!r.ok || !fmt) { rec.tries = [...(rec.tries || []), `${r.status} ${fmt || 'not-image'} ${buf.length}B ${u}`]; continue; }
      const mm = await measure(buf);
      rec.fetched = u; rec.status = r.status; rec.bytes = buf.length; rec.format = fmt; rec.sha256 = createHash('sha256').update(buf).digest('hex');
      Object.assign(rec, { w: mm.w, h: mm.h, chroma: mm.chroma, neutral: mm.neutral, mono: mm.mono });
      rec.file = `${m.id}.${fmt}`; writeFileSync(join(RAW, rec.file), buf);
      break;
    } catch (e) { rec.tries = [...(rec.tries || []), `THREW ${String(e).slice(0, 80)} ${u}`]; }
  }
  rows.push(rec);
}
const pool = Array.from({ length: 8 }, async () => { while (i < todo.length) await one(todo[i++]); });
await Promise.all(pool);
rows.sort((a, b) => (a.county + a.name).localeCompare(b.county + b.name));
writeFileSync(join(HERE, 'fetched.json'), JSON.stringify(rows, null, 1));

// contact sheets
const decided = existsSync(join(HERE, 'decisions.json')) ? JSON.parse(readFileSync(join(HERE, 'decisions.json'), 'utf8')) : {};
const ok = rows.filter((r) => r.file && !r.mono && !decided[r.id]);
writeFileSync(join(HERE, 'sheet-index.json'), JSON.stringify(ok.map((r, k) => ({ n: k + 1, id: r.id, name: r.name, county: r.county })), null, 0));
for (const f of (await import('node:fs')).readdirSync(SHEETS)) if (/^sheet-/.test(f)) (await import('node:fs')).unlinkSync(join(SHEETS, f));
const TW = 300, TH = 375, LH = 92, COLS = 6, PER = 24;
for (let s = 0; s * PER < ok.length; s++) {
  const batch = ok.slice(s * PER, (s + 1) * PER);
  const rowsN = Math.ceil(batch.length / COLS);
  const cv = createCanvas(COLS * TW, rowsN * (TH + LH)); const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  for (let k = 0; k < batch.length; k++) {
    const r = batch[k], x = (k % COLS) * TW, y = Math.floor(k / COLS) * (TH + LH);
    try {
      const img = await loadImage(readFileSync(join(RAW, r.file)));
      const sc = Math.min(TW / img.width, TH / img.height); const dw = img.width * sc, dh = img.height * sc;
      g.fillStyle = '#ddd'; g.fillRect(x, y, TW, TH); g.drawImage(img, x + (TW - dw) / 2, y + (TH - dh) / 2, dw, dh);
    } catch { g.fillStyle = '#f00'; g.fillRect(x, y, TW, TH); }
    g.fillStyle = '#000'; g.font = 'bold 15px sans-serif';
    g.fillText(`${s * PER + k + 1}. ${r.name}`.slice(0, 34), x + 4, y + TH + 17);
    g.font = '12px sans-serif';
    g.fillText(`${r.county} · ${r.titles[0]}`.slice(0, 46), x + 4, y + TH + 34);
    g.fillText(`${r.field}(${r.score}) ${r.w}x${r.h} c${r.chroma}`.slice(0, 46), x + 4, y + TH + 50);
    g.fillStyle = '#555'; g.fillText(`"${(r.alt || r.near || r.text || '').slice(0, 44)}"`, x + 4, y + TH + 66);
    g.fillText(`${(r.near || '').slice(44, 90)}`, x + 4, y + TH + 82);
    g.strokeStyle = '#888'; g.strokeRect(x + 0.5, y + 0.5, TW - 1, TH + LH - 1);
  }
  writeFileSync(join(SHEETS, `sheet-${String(s + 1).padStart(2, '0')}.png`), await cv.encode('png'));
}
const failed = rows.filter((r) => !r.file);
console.log(`candidates ${todo.length} · fetched ${rows.filter((r) => r.file).length} · monochrome ${rows.filter((r) => r.mono).length} · failed ${failed.length} · sheets ${Math.ceil(ok.length / PER)}`);
failed.slice(0, 15).forEach((r) => console.log('  FAIL', r.name, r.county, (r.tries || []).join(' | ').slice(0, 200)));
