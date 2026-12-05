// Try a list of candidate roster URLs for one city and report, for each, the status, the byte
// count and how many of the city's own councillors the page actually NAMES.
//
// Usage (from this directory):  node find-roster.mjs <place> <url> [url ...]
//
// 🔴 THE TEST IS NAMED-PERSON MEMBERSHIP, NOT HTTP 200 AND NOT AN IMAGE COUNT. A city's home page
//    answers 200 and carries thirty images; a union or coverage test cannot tell it from the
//    council roster. Only "does this page name OUR people" separates them, and it is printed as
//    a count with the names it matched.
import { fetchPage, images } from './probe.mjs';

const place = process.argv[2];
const urls = process.argv.slice(3);
if (!place || !urls.length) { console.error('usage: node find-roster.mjs <place> <url> [url ...]'); process.exit(2); }

// 🔴 THE NEWEST GAP FILE, never a pinned one. This file was pinned to the 2026-12-04 file, which lists
//    the 48 people batches 1 and 2 have already given faces: every "names N of M" below was then scored
//    against people who are no longer the work, and M was too big. Same rule as harvest-cities.mjs, and
//    the surname-collision fixture relies on it (it writes a 2099-dated file into its own temp dir).
//    Refresh with: node data/in-headshots-2026/measure-gap.mjs   (from backend/)
const fsp = await import('node:fs/promises');
const GAP_FILE = (await fsp.readdir('.')).filter(f => /^local-live-gap-.*\.json$/.test(f)).sort().pop();
if (!GAP_FILE) { console.error('no local-live-gap-*.json here — run measure-gap.mjs first'); process.exit(2); }
const gap = JSON.parse(await fsp.readFile(GAP_FILE, 'utf8'));
const people = gap.filter(r => (r.place ?? '') === place);
if (!people.length) { console.error(`no faceless people recorded for place ${JSON.stringify(place)}`); process.exit(2); }
console.log(`${place}: ${people.length} faceless official(s) on record\n`);

for (const url of urls) {
  let page;
  try { page = await fetchPage(url); }
  catch (e) { console.log(`ERR  ${url}\n     ${e.message}\n`); continue; }
  const text = page.body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const imgs = images(page.body, page.url);
  const named = people.filter(p => text.includes(p.full_name));
  // A name can also appear only in an alt attribute, which the text strip above removes.
  const inAlt = people.filter(p => imgs.some(i => i.alt.includes(p.full_name)));
  const union = new Set([...named, ...inAlt].map(p => p.full_name));
  console.log(`${page.status} ${String(page.bytes).padStart(7)}B  imgs ${String(imgs.length).padStart(3)}  names ${String(union.size).padStart(2)}/${people.length}  ${url}`);
  if (page.url !== url) console.log(`      -> redirected to ${page.url}`);
  if (union.size) console.log(`      ${[...union].join(', ')}`);
  console.log(`      in alt text: ${inAlt.length}`);
}
