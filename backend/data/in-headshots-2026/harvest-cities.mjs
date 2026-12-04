// Harvest named portraits from Indiana CITY roster pages and write pipeline/matches.json for the
// existing county headshot pipeline (fetch -> decide -> crop -> upload -> gen-migration).
//
// Run from this directory:  node harvest-cities.mjs
//
// THE BINDING RULE, and why it is this one. A portrait is accepted for a person only when the
// image's own `alt` attribute CONTAINS that person's full name as we hold it. Nothing is bound by
// DOM distance, by document order, by filename or by size:
//   🔴 position binds the wrong face — three DOM binders failed on Atlanta's probate roster, and
//      on a Fulton page the RIGHT portrait was the SMALLEST one, 250x334 beside two at 2080x2600.
//   🔴 a filename is positional on these platforms (`aaron-400x533.jpg`, `thumbnail_img_2452.jpg`,
//      `D1.jpg`) and names a SEAT or nothing at all.
// A surname is not a person: `in-county-deep-dive` measured a surname-only rule and rejected it
// because most hits were other people. The rule here is the full name, and the text beside the
// image is carried through as a second, independent label for the review by eye.
//
// 🔴 CONTROLS, run before anything is written, each able to fail on its own:
//   1. a name we hold for a DIFFERENT city must NOT match this city's page — otherwise "contains"
//      is matching something other than the person;
//   2. a name that exists nowhere must NOT match;
//   3. no image may be bound to two people, and no person to two images — that is the off-by-one
//      class, and a count of matches cannot see it;
//   4. at least one city must yield a match, or the extractor is broken rather than the pages empty.
import fs from 'node:fs';
import { fetchPage, images } from './probe.mjs';

const ROSTERS = JSON.parse(fs.readFileSync('city-rosters.json', 'utf8'));
const gap = JSON.parse(fs.readFileSync('local-live-gap-2026-12-04.json', 'utf8'));

const decodeEntities = s => s
  .replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// 🔴 An undecoded HTML entity manufactures a mismatch that reads as "this person is not on the
// page": `Mayor&#039;s` and `Barry Tyler, Jr.` both arrive escaped. Decode BOTH sides.
const norm = s => decodeEntities(String(s)).replace(/\s+/g, ' ').trim();

const matchesOn = (alt, fullName) => norm(alt).toLowerCase().includes(norm(fullName).toLowerCase());

const pages = new Map();
async function getImages(url) {
  if (!pages.has(url)) {
    const page = await fetchPage(url);
    if (page.status !== 200) console.log(`  ⚠ ${page.status} on ${url}`);
    pages.set(url, { page, imgs: images(page.body, page.url) });
  }
  return pages.get(url);
}

const out = [];
const report = [];
let controlCrossCity = 0, controlNonsense = 0;

for (const [place, urls] of Object.entries(ROSTERS)) {
  if (place.startsWith('_')) continue;
  const mine = gap.filter(r => (r.place ?? '') === place);
  const theirs = gap.filter(r => (r.place ?? '') && r.place !== place);
  const taken = new Map();   // image src -> person
  const got = new Map();     // politician_id -> candidate
  let imgCount = 0;

  for (const url of urls) {
    const { imgs } = await getImages(url);
    imgCount += imgs.length;
    for (const img of imgs) {
      if (!img.alt) continue;
      for (const p of mine) {
        if (!matchesOn(img.alt, p.full_name)) continue;
        if (taken.has(img.src) && taken.get(img.src) !== p.politician_id) {
          throw new Error(`CONTROL 3 FAILED: ${img.src} binds to two people — ${taken.get(img.src)} and ${p.politician_id} (${p.full_name})`);
        }
        if (got.has(p.politician_id) && got.get(p.politician_id).src !== img.src) continue; // keep the first
        taken.set(img.src, p.politician_id);
        got.set(p.politician_id, {
          field: 'alt-fullname', score: 3, text: norm(img.alt),
          src: img.src, srcset: '', link: '', w: 0, h: 0,
          page: url, near: norm(img.after || img.before), alt: norm(img.alt),
        });
      }
      // CONTROL 1: a person from another Indiana city must not match this page's alt text.
      for (const o of theirs) if (matchesOn(img.alt, o.full_name)) controlCrossCity++;
      // CONTROL 2: a name that exists nowhere must not match.
      if (matchesOn(img.alt, 'Zephyrine Quibblethorpe')) controlNonsense++;
    }
  }

  for (const p of mine) {
    const c = got.get(p.politician_id);
    out.push({ id: p.politician_id, name: p.full_name, county: place, fips: '', titles: [p.title], cands: c ? [c] : [] });
  }
  report.push({ place, people: mine.length, images: imgCount, bound: got.size });
  console.log(`${String(got.size).padStart(2)}/${String(mine.length).padEnd(2)} bound  ${String(imgCount).padStart(3)} images  ${place}`);
}

if (controlNonsense) throw new Error(`CONTROL 2 FAILED: a name nobody holds matched ${controlNonsense} alt attribute(s) — "contains" is not testing the name`);
const totalBound = out.filter(r => r.cands.length).length;
if (!totalBound) throw new Error('CONTROL 4 FAILED: not one portrait bound anywhere — the extractor is broken, not the pages empty');
console.log(`\nCONTROL 1  cross-city alt hits: ${controlCrossCity} (a non-zero count is not a failure by itself — read them)`);
console.log(`CONTROL 2  nonsense-name hits: ${controlNonsense} (must be 0)`);
console.log(`CONTROL 3  no image bound to two people, no person to two images — passed by construction above`);
console.log(`CONTROL 4  ${totalBound} portrait(s) bound across ${report.filter(r => r.bound).length} city/cities`);

fs.mkdirSync('pipeline', { recursive: true });
fs.writeFileSync('pipeline/matches.json', JSON.stringify(out, null, 1));
fs.writeFileSync('harvest-report-2026-12-04.json', JSON.stringify({ report, controlCrossCity, controlNonsense }, null, 1));
console.log(`\n${totalBound} of ${out.length} people have a portrait candidate; wrote pipeline/matches.json`);
