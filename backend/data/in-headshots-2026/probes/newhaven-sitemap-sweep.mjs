// Crawl every page New Haven's own sitemap lists, collect every <img> with its alt text, and
// measure the ones whose alt names a person we are short of. The directory's 130x140 file is not
// proof the city has nothing bigger: /577/Mayors-Office carries a DIFFERENT documentID for the
// same mayor. Only a sweep of the city's own pages can say.
import fs from 'node:fs';
import { loadImage } from '@napi-rs/canvas';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const HDR = { 'User-Agent': UA, Accept: 'text/html,image/*;q=0.8,*/*;q=0.5' };
const BASE = 'https://www.newhaven.in.gov';

// 🔴 THE SITEMAP IS FETCHED HERE, NOT KEPT BESIDE THIS FILE. A saved copy would let the sweep
// report "nothing larger" from a page list that went stale, which is the one answer this probe
// must never give wrongly.
const sm = await (await fetch(BASE + '/sitemap.aspx', { headers: HDR, signal: AbortSignal.timeout(30000) })).text();
const paths = [...new Set([...sm.matchAll(/href="(\/\d+\/[^"]*)"/g)].map(m => m[1]))];
console.log(`${paths.length} pages in the city's own sitemap`);

const imgs = new Map(); // src -> Set of "alt @ page"
let i = 0;
async function worker() {
  while (i < paths.length) {
    const p = paths[i++];
    try {
      const r = await fetch(BASE + p, { headers: HDR, signal: AbortSignal.timeout(25000) });
      if (!r.ok) continue;
      const h = await r.text();
      for (const m of h.matchAll(/<img\b[^>]*>/gi)) {
        const tag = m[0];
        const src = (tag.match(/\ssrc="([^"]+)"/i) || [])[1];
        const alt = (tag.match(/\salt="([^"]*)"/i) || [])[1] ?? '';
        if (!src) continue;
        const abs = new URL(src, BASE).href;
        if (!imgs.has(abs)) imgs.set(abs, new Set());
        imgs.get(abs).add(`${alt} @ ${p}`);
      }
    } catch { /* a page that will not answer is not a finding */ }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
console.log(`${imgs.size} distinct image URLs`);

const WANT = ['gascoigne', 'goscoigne', 'dellinger', 'mcmichael', 'newbauer',
  // the five New Haven people NOT flagged, so the same question is answered for them too
  'mowery', 'byrd', 'turner', 'werling', 'hamrick'];

const hits = [...imgs.entries()].filter(([, labels]) =>
  [...labels].some(l => WANT.some(w => l.toLowerCase().includes(w))));
console.log(`${hits.length} image(s) whose alt names a New Haven councillor\n`);

for (const [src, labels] of hits.sort()) {
  let dim = 'UNREADABLE';
  try {
    const r = await fetch(src, { headers: HDR, signal: AbortSignal.timeout(25000) });
    const b = Buffer.from(await r.arrayBuffer());
    const im = await loadImage(b);
    dim = `${im.width}x${im.height} ${b.length}B`;
  } catch (e) { dim = 'FETCH FAILED ' + String(e).slice(0, 60); }
  console.log(`${dim.padEnd(22)} ${src}`);
  for (const l of labels) console.log(`     ${l}`);
}
