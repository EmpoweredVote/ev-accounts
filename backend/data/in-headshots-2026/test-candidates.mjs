// Test every candidate roster URL in city-candidates.json and report, per city, which page NAMES
// the most of our own faceless officials. Run from this directory: node test-candidates.mjs
//
// 🔴 The verdict is named-person membership, never HTTP 200 and never an image count: a city home
//    page answers 200 and carries thirty images. Every row is printed, hit or miss, so a candidate
//    that failed for a network reason cannot read as "this city has no roster".
//
// 🔴 A page that names nobody is re-fetched THROUGH A BROWSER (render.mjs) and scored again, then
//    BOTH rows are kept. Some rosters are built client-side, and the static HTML of a real council
//    page then names nobody — the same output a wrong URL gives. The rendered row is marked
//    `via: 'rendered'` and never replaces the static one: they are different sources, and only the
//    static one is what a later static harvest would see.
//    Pass --no-render to skip the browser entirely (faster, and what CI would want).
import fs from 'node:fs';
import { fetchPage, images } from './probe.mjs';
import { renderPage, renderLine, closeRenderer } from './render.mjs';

const args = process.argv.slice(2).filter(a => a !== '--no-render');
const RENDER = !process.argv.includes('--no-render');
const cand = JSON.parse(fs.readFileSync(args[0] ?? 'city-candidates.json', 'utf8'));
// 🔴 The NEWEST gap file, never a pinned one — see find-roster.mjs. Refresh with measure-gap.mjs.
const GAP_FILE = fs.readdirSync('.').filter(f => /^local-live-gap-.*\.json$/.test(f)).sort().pop();
if (!GAP_FILE) { console.error('no local-live-gap-*.json here — run measure-gap.mjs first'); process.exit(2); }
const gap = JSON.parse(fs.readFileSync(GAP_FILE, 'utf8'));

const OUT = args[1] ?? `candidate-probe-${new Date().toISOString().slice(0, 10)}.json`;
const out = {};
let rendered = 0;

for (const [place, urls] of Object.entries(cand)) {
  if (place.startsWith('_')) continue;
  const people = gap.filter(r => (r.place ?? '') === place);
  console.log(`\n== ${place} (${people.length} faceless)`);
  if (!people.length) { console.log('   nobody on record — skipped'); continue; }
  const rows = [];
  for (const url of urls) {
    let page;
    try { page = await fetchPage(url); }
    catch (e) { console.log(`   ERR  ${url}  ${e.message}`); rows.push({ url, error: e.message, via: 'static' }); continue; }
    const hit = p => {
      const text = p.body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      const imgs = images(p.body, p.url);
      return { imgs, named: people.filter(q => text.includes(q.full_name) || imgs.some(i => i.alt.includes(q.full_name))) };
    };
    const s = hit(page);
    rows.push({ url, final: page.url, status: page.status, bytes: page.bytes, imgs: s.imgs.length, named: s.named.length, via: 'static' });
    console.log(`   static   ${page.status} ${String(page.bytes).padStart(7)}B imgs ${String(s.imgs.length).padStart(3)} names ${String(s.named.length).padStart(2)}/${people.length}  ${url}`);

    if (RENDER && s.named.length === 0) {
      try {
        const r = await renderPage(url, { staticPage: page });
        rendered++;
        const rs = hit(r);
        rows.push({ url, final: r.url, status: r.status, bytes: r.bytes, imgs: rs.imgs.length, named: rs.named.length, via: 'rendered', render: r.render });
        console.log(`   rendered ${r.status} ${String(r.bytes).padStart(7)}B imgs ${String(rs.imgs.length).padStart(3)} names ${String(rs.named.length).padStart(2)}/${people.length}  ${renderLine(r).replace(/^rendered [^(]*/, '')}`);
      } catch (e) {
        console.log(`   🔴 render failed: ${e.message}`);
        rows.push({ url, via: 'rendered', error: e.message });
      }
    }
  }
  out[place] = rows;
}
await closeRenderer();
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`\nwrote ${OUT}  (${rendered} page(s) re-read through a browser)`);
