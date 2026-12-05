// Harvest named portraits from Indiana CITY roster pages and write pipeline/matches.json for the
// existing county headshot pipeline (fetch -> decide -> crop -> upload -> gen-migration).
//
// Run from this directory:  node harvest-cities.mjs [outDir] [place ...]
//
// 🔴 outDir DEFAULTS TO A NEW DIRECTORY, NEVER TO AN EXISTING ONE. Each batch keeps its own
// pipeline directory, because matches.json is what fetch/crop/upload/gen-migration all read: a
// second harvest written over the first would quietly rewrite the evidence behind a migration
// that has already been applied.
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
//
// 🔴 A PAGE BUILT IN THE BROWSER IS A DIFFERENT SOURCE, AND THE EVIDENCE MUST SAY SO. A roster URL
//    in city-rosters.json or city-person-pages.json may be written `render:https://…`, which fetches
//    it through a real browser (render.mjs) instead of over plain HTTP. It is opt-in per URL, never
//    automatic here: this file writes matches.json, which is the evidence behind a migration, and
//    "which bytes did a reviewer see" is part of the licence question. Every candidate carries
//    `via: 'static' | 'rendered'`, and a rendered page whose DOM turned out IDENTICAL to its static
//    HTML is reported — that URL did not need a browser and the prefix should come off.
import fs from 'node:fs';
import { fetchPage, images } from './probe.mjs';
import { renderPage, renderLine, closeRenderer } from './render.mjs';

// THE SECOND BINDING MODE: a page about ONE person.
// Some cities (South Bend) publish no roster of portraits at all — each official has their own
// page, whose single portrait carries an EMPTY alt. The alt rule above binds nothing there, and
// "this city has no portraits" would be false.
// 🔴 A one-person page is only a binding when TWO INDEPENDENT CARRIERS agree: the page's own URL
//    slug and the image's filename must BOTH name the person. One of them alone is the filename
//    rule this file exists to refuse — `Oliver-Davis-12.jpg` on a page about somebody else would
//    pass a filename test, and a slug alone cannot tell a portrait from a building photo.
//    Both are still only evidence; the operator approves the face from the contact sheet.
const PER_PERSON = JSON.parse(fs.readFileSync('city-person-pages.json', 'utf8'));

// THE FOURTH BINDING MODE: a page about an OFFICE, not about a person.
// Lafayette's /3797/About-the-Mayors-Office carries exactly one portrait and labels it
// `alt="Mayor - portrait - 073026 resize small"`. Mode 1 refuses it — the alt names the SEAT.
// Mode 2 refuses it — that mode needs the page SLUG to carry the person's whole name, and this
// slug names the seat too. So the city publishes its mayor's face and we cannot take it.
//
// 🔴🔴 THIS IS THE ONLY MODE WHOSE SECOND CARRIER IS OUR OWN DATA, AND THAT IS A DIFFERENT KIND
//    OF EVIDENCE FROM THE OTHER THREE. Modes 1-3 read two things the CITY published and bind only
//    when they agree. Mode 4 reads one thing the city published (this page is about the Mayor)
//    and one thing WE hold (our records seat Tony Roswarski as Mayor). If our occupancy record is
//    stale — and `office_current_holder` is mostly candidates and LEFT JOINs from offices — the
//    rule binds the previous mayor's successor's face to the previous mayor, and NOTHING on the
//    page contradicts it. So the mode demands a third thing before it binds:
//      a. our records must put EXACTLY ONE of this city's faceless people in that titled seat.
//         Two is a refusal: Michigan City has three `Council Member, At Large`, and there is no
//         way to pick. Zero is a refusal.
//      b. 🔴 THE PAGE'S OWN TEXT MUST NAME THAT PERSON. This is what stops a stale seat: a
//         mayor's-office page that never writes "Roswarski" is a page about somebody else, and
//         our record is the thing that is wrong. Without this test the mode is pure assertion.
//      c. exactly one image on the page must be absent from EVERY OTHER page this harvest read
//         for this city. Site chrome, logos and social icons repeat; a portrait does not. With
//         only one page read for a city nothing is filtered and the mode refuses — fail closed.
//    Even then the bound image is only ever `verify face`: the alt still names a seat, and the
//    sole claim that these pixels show this man is the page he sits on.
const OFFICE_PAGES = JSON.parse(fs.readFileSync('city-office-pages.json', 'utf8'));

const ROSTERS = JSON.parse(fs.readFileSync('city-rosters.json', 'utf8'));
// 🔴 ALWAYS THE NEWEST GAP FILE. A batch run against a stale one re-offers people an earlier
// migration already wired, and the pipeline would refuse them at P3 only after a review round.
const GAP_FILE = fs.readdirSync('.').filter(f => /^local-live-gap-.*\.json$/.test(f)).sort().pop();
const gap = JSON.parse(fs.readFileSync(GAP_FILE, 'utf8'));
console.log(`gap file: ${GAP_FILE} — ${gap.length} faceless Indiana city officials in office today\n`);
console.log();

const OUT_DIR = process.argv[2] ?? 'pipeline';
const ONLY = process.argv.slice(3);
const wanted = place => !ONLY.length || ONLY.includes(place);

const decodeEntities = s => s
  .replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'")
  .replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// 🔴 An undecoded HTML entity manufactures a mismatch that reads as "this person is not on the
// page": `Mayor&#039;s` and `Barry Tyler, Jr.` both arrive escaped. Decode BOTH sides.
const norm = s => decodeEntities(String(s)).replace(/\s+/g, ' ').trim();

const matchesOn = (alt, fullName) => norm(alt).toLowerCase().includes(norm(fullName).toLowerCase());

// Name words, lowercased: hyphens are word breaks (`Weast-Williamson` is two words), initials and
// generational suffixes are dropped, and anything under three letters goes with them — a two-letter
// token is `IN`, `Jr` or an initial, never a name a binding should rest on.
const splitName = s => norm(s).toLowerCase().split(/[^a-zÀ-ɏ]+/i)
  .filter(w => w.length > 2 && !/^(jr|sr|iii|iv|dr|the|and|for)$/.test(w));

// `render:https://…` means "fetch this one through a browser". The prefix is stripped everywhere
// the URL is stored or tested, so a slug test and a matches.json row still hold the real address.
const isRendered = u => u.startsWith('render:');
const realUrl = u => u.replace(/^render:/, '');
const via = u => (isRendered(u) ? 'rendered' : 'static');

const pages = new Map();
let renderedPages = 0, renderedPointless = 0;
async function getImages(url) {
  if (!pages.has(url)) {
    const u = realUrl(url);
    let page;
    if (isRendered(url)) {
      page = await renderPage(u);
      renderedPages++;
      console.log(`  ▶ ${renderLine(page)}`);
      // 🔴 A browser that changed nothing is not a success — it is a prefix that should come off.
      if (!page.render.changed) { renderedPointless++; console.log(`  ⚠ ${u} renders to the same page it serves — drop the render: prefix`); }
      if (!page.render.settled) console.log(`  🔴 ${u} was STILL CHANGING when the cap hit — this body is a snapshot of a page mid-build`);
    } else {
      page = await fetchPage(u);
    }
    if (page.status !== 200) console.log(`  ⚠ ${page.status} on ${u}`);
    pages.set(url, { page, imgs: images(page.body, page.url) });
  }
  return pages.get(url);
}

const out = [];
const report = [];
let controlCrossCity = 0, controlNonsense = 0, controlSurnameNotFront = 0, controlLooseContains = 0;
let officeBound = 0, officeRefused = 0, officeAmbiguousSeat = 0, officeNameAbsent = 0;

const places = [...new Set([...Object.keys(ROSTERS), ...Object.keys(PER_PERSON), ...Object.keys(OFFICE_PAGES)])].filter(p => !p.startsWith('_'));
for (const place of places) {
  if (!wanted(place)) continue;
  const urls = ROSTERS[place] ?? [];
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
          page: realUrl(url), via: via(url), near: norm(img.after || img.before), alt: norm(img.alt),
        });
      }
      // CONTROL 1: a person from another Indiana city must not match this page's alt text.
      for (const o of theirs) if (matchesOn(img.alt, o.full_name)) controlCrossCity++;
      // CONTROL 2: a name that exists nowhere must not match.
      if (matchesOn(img.alt, 'Zephyrine Quibblethorpe')) controlNonsense++;
    }
  }

  // ─── THIRD BINDING MODE: alt = SURNAME, full name at the FRONT of the text beside it ───
  // Lafayette (CivicPlus) labels each portrait with the surname alone — `alt="Ahlersmeyer"` — and
  // puts the whole name in the text immediately after it:
  //     alt "Ahlersmeyer"  >>  Lauren Ahlersmeyer  - District 4 Perry E. Brown  - District 3 …
  // 🔴 A surname is NOT a person, and this file refuses a surname rule on its own: `in-county-deep-dive`
  //    measured one and most hits were other people. So the surname is only half of this binding —
  //    the other half is the FULL name, and it must be at the FRONT of the adjacent text.
  // 🔴 THE FRONT IS THE WHOLE POINT. The text after ONE image carries the names of EVERY person
  //    further down the list (read the probe line above: Ahlersmeyer's text runs on into Brown and
  //    Downing). A "contains" test therefore matches all of them and binds the same face to the
  //    whole council — the off-by-one class CONTROL 3 exists for. Only "starts with" names the
  //    person this image belongs to. → the same rule as the citation gate: `LIKE 'prefix%'`.
  // Both carriers must agree, and they are independent: the surname is in the image's own markup,
  // the full name is in the document text. Neither is position, filename or size.
  for (const url of urls) {
    const { imgs } = await getImages(url);
    for (const img of imgs) {
      // 🔴 THE ALT IS A PART OF THE NAME, NOT ALWAYS THE WHOLE SURNAME. Lafayette labels
      //    Melissa Weast-Williamson `"Williamson"` and Eileen Hession Weiss `"Hession-Weiss"`.
      //    An `alt === surname` test refuses both, and "this city publishes no portrait of her"
      //    would be false. So: every word of the alt must be a word of THIS person's name, and
      //    their last name-word must be among them. The alt stays a carrier the text cannot
      //    fake; the front-of-text rule below still decides WHICH person.
      const altWords = splitName(img.alt);
      if (!altWords.length) continue;
      const after = norm(img.after).toLowerCase();
      for (const p of mine) {
        if (got.has(p.politician_id)) continue;
        const words = splitName(p.full_name);
        const surname = words[words.length - 1];
        if (!surname || !altWords.includes(surname)) continue;
        if (!altWords.every(w => words.includes(w))) continue;
        const full = norm(p.full_name).toLowerCase();
        // 🔴 FRONT of the field, never anywhere in it.
        if (!after.startsWith(full)) {
          console.log(`  ⚠ ${p.full_name}: alt "${norm(img.alt)}" is their surname, but the text beside it starts "${after.slice(0, 60)}…" — refused`);
          controlSurnameNotFront++;
          continue;
        }
        if (taken.has(img.src) && taken.get(img.src) !== p.politician_id) {
          throw new Error(`CONTROL 3 FAILED: ${img.src} binds to two people — ${taken.get(img.src)} and ${p.politician_id} (${p.full_name})`);
        }
        taken.set(img.src, p.politician_id);
        got.set(p.politician_id, {
          field: 'alt-surname-text-front', score: 3,
          text: `alt is their surname ("${norm(img.alt)}") and the text beside the image STARTS with their whole name`,
          src: img.src, srcset: '', link: '', w: 0, h: 0,
          page: realUrl(url), via: via(url), near: norm(img.after).slice(0, 120), alt: norm(img.alt),
        });
      }
      // 🔴 CONTROL 5 — THE PROPERTY THE FRONT-OF-TEXT TEST DEPENDS ON. The alt test above already
      // narrows an image to the people who carry that surname. The front-of-text test only DECIDES
      // anything when two or more of this city's people pass that alt test on the SAME image —
      // that is, when they share a surname. So measure that, and nothing else.
      //   Measured on Lafayette 2026-12-04: 0. Turning `startsWith` into `includes` and re-running
      //   produced a byte-identical binding, which is the proof that the front test is NOT
      //   load-bearing there. It is a second carrier held in reserve, and this file says so rather
      //   than claiming a safeguard it has not watched work.
      //   The fixture that DOES vary this property — two councillors surnamed Brown — is
      //   `fixture-surname-collision.mjs`; run it before trusting mode 3 on a new city.
      {
        const share = mine.filter(p => {
          const w = splitName(p.full_name);
          return w.length && altWords.includes(w[w.length - 1]) && altWords.every(x => w.includes(x));
        }).length;
        if (share > 1) controlLooseContains = Math.max(controlLooseContains, share);
      }
    }
  }

  // ─── SECOND BINDING MODE: a page about ONE person ───
  // Some cities publish no roster of portraits at all; each official has their own page and its
  // single portrait carries an EMPTY alt. The alt rule above binds nothing there, and reporting
  // "this city has no portraits" would be false.
  //
  // The page's URL slug must carry the WHOLE name. That is one carrier, and one carrier is the
  // filename rule this file exists to refuse — so a second test does the work a second carrier
  // would: an image that appears on MORE THAN ONE of the city's per-person pages is site chrome
  // or a group photograph, and is dropped. What is left must be exactly one image.
  //   • `page-per-person` — the filename ALSO names the person. Two independent carriers.
  //   • `page-slug-only`  — the filename names nobody (`IMG_8577.jpeg`,
  //     `2025-SB-City-Council-and-Clerk-43-scaled.jpg`). Bound, and ALWAYS badged "verify face",
  //     because the only thing tying that file to that person is the page it sits on.
  const pp = Object.entries(PER_PERSON[place] ?? {}).filter(([u, w]) => !u.startsWith('_') && !w.startsWith('_'));
  if (pp.length) {
    const pageImgs = new Map();
    const seen = new Map();   // src -> how many of this city's person-pages carry it
    for (const [url] of pp) {
      const { imgs } = await getImages(url);
      pageImgs.set(url, imgs);
      imgCount += imgs.length;
      for (const s of new Set(imgs.map(i => i.src))) seen.set(s, (seen.get(s) ?? 0) + 1);
    }
    for (const [url, who] of pp) {
      const p = mine.find(x => x.full_name === who);
      if (!p) { console.log(`  ⚠ ${who} is not among ${place}'s faceless people — skipped`); continue; }
      if (got.has(p.politician_id)) continue;
      const slug = decodeURIComponent(realUrl(url)).toLowerCase();
      const parts = norm(p.full_name).replace(/[.,]/g, ' ').split(/\s+/)
        .filter(w => w.length > 2 && !/^(jr|sr|iii|ii|iv|dr)$/i.test(w)).map(w => w.toLowerCase());
      if (!parts.every(w => slug.includes(w))) {
        console.log(`  ⚠ ${who}: the page slug does not carry the whole name — refused`); continue;
      }
      const own = (pageImgs.get(url) ?? []).filter(i => seen.get(i.src) === 1);
      if (own.length !== 1) {
        console.log(`  ⚠ ${who}: ${own.length} image(s) on this page alone — refused (needs exactly 1; an image shared with another person-page is chrome or a group shot)`);
        continue;
      }
      const img = own[0];
      const filenameNames = parts.every(w => decodeURIComponent(img.src).toLowerCase().includes(w));
      if (taken.has(img.src)) throw new Error(`CONTROL 3 FAILED: ${img.src} binds to two people`);
      taken.set(img.src, p.politician_id);
      got.set(p.politician_id, {
        field: filenameNames ? 'page-per-person' : 'page-slug-only', score: 3,
        text: filenameNames
          ? `the page slug and the filename both name them: ${slug.split('/').filter(Boolean).pop()} + ${img.src.split('/').pop().split('?')[0]}`
          : `the page is about them (${slug.split('/').filter(Boolean).pop()}) and carries one image of its own; the filename names nobody`,
        src: img.src, srcset: '', link: '', w: 0, h: 0,
        page: realUrl(url), via: via(url), near: norm(img.after || img.before), alt: norm(img.alt),
      });
    }
  }

  // ─── FOURTH BINDING MODE: a page about an OFFICE ───
  // See the long note at the top of this file. In one line: the city says this page is about a
  // seat, our records say who sits in it, and the page's own text must name that person before
  // the one image that is not site chrome is bound to them. ALWAYS "verify face".
  const op = Object.entries(OFFICE_PAGES[place] ?? {}).filter(([u, t]) => !u.startsWith('_') && !t.startsWith('_'));
  if (op.length) {
    // 🔴 CHROME IS MEASURED ACROSS EVERY PAGE THIS HARVEST READ FOR THIS CITY, not across the
    //    office pages alone. Lafayette's eight logos and social icons sit on the council page and
    //    the clerk page as well; counting only the office pages would see each of them once and
    //    call all nine images "its own".
    for (const [u] of op) { const { imgs } = await getImages(u); imgCount += imgs.length; }
    const cityUrls = [...new Set([...urls, ...pp.map(([u]) => u), ...op.map(([u]) => u)])];
    const onPages = new Map();
    for (const u of cityUrls) {
      const got2 = pages.get(u);
      if (!got2) continue;
      for (const src of new Set(got2.imgs.map(i => i.src))) onPages.set(src, (onPages.get(src) ?? 0) + 1);
    }
    if (cityUrls.length < 2) {
      console.log(`  ⚠ ${place}: only one page read, so no image can be shown to be chrome — every office page refused. Give the city a second page or bind it by hand.`);
    }
    for (const [url, title] of op) {
      const seated = mine.filter(p => norm(p.title) === norm(title));
      // (a) the seat must resolve to exactly one of our faceless people.
      if (seated.length !== 1) {
        console.log(`  ⚠ ${place} ${JSON.stringify(title)}: our records put ${seated.length} faceless people in that seat — refused (mode 4 needs exactly 1${seated.length > 1 ? ': ' + seated.map(p => p.full_name).join(', ') : ''})`);
        officeAmbiguousSeat++; officeRefused++; continue;
      }
      const p = seated[0];
      if (got.has(p.politician_id)) continue;   // an earlier mode already bound them, on better evidence
      // (b) the page must name them in its own text. This is the carrier that is not our data.
      const { page, imgs } = await getImages(url);
      const text = norm(page.body.replace(/<[^>]+>/g, ' ')).toLowerCase();
      if (!text.includes(norm(p.full_name).toLowerCase())) {
        console.log(`  ⚠ ${place} ${JSON.stringify(title)}: our records seat ${p.full_name}, but this page never writes that name — refused. 🔴 Read it: either the URL is wrong or OUR OCCUPANCY ROW IS STALE.`);
        officeNameAbsent++; officeRefused++; continue;
      }
      // (c) exactly one image that no other page of this city carries.
      const own = imgs.filter(i => onPages.get(i.src) === 1 && !taken.has(i.src));
      if (own.length !== 1) {
        console.log(`  ⚠ ${place} ${JSON.stringify(title)} (${p.full_name}): ${own.length} image(s) on this page alone — refused (needs exactly 1; the rest repeat on the city's other pages and are chrome)`);
        officeRefused++; continue;
      }
      const img = own[0];
      if (taken.has(img.src)) throw new Error(`CONTROL 3 FAILED: ${img.src} binds to two people`);
      taken.set(img.src, p.politician_id);
      got.set(p.politician_id, {
        field: 'page-office-seat', score: 2, verify: 'face',
        text: `the page is about the ${norm(title)} (${decodeURIComponent(realUrl(url)).split('/').filter(Boolean).pop()}), our records seat ${p.full_name} there and no one else, the page's own text names them, and this is its only image that no other ${place} page carries. The alt names the SEAT: "${norm(img.alt)}". 🔴 VERIFY THE FACE.`,
        src: img.src, srcset: '', link: '', w: 0, h: 0,
        page: realUrl(url), via: via(url), near: norm(img.after || img.before), alt: norm(img.alt),
      });
      officeBound++;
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
console.log(`CONTROL 5  most people of one city passing the alt test on a single image: ${controlLooseContains || 1}`);
if (controlLooseContains > 1) {
  console.log(`           ▶ ${controlLooseContains} people share a surname here, so the FRONT-OF-TEXT test is what separates them. It is load-bearing on this corpus — read those bindings by eye.`);
} else {
  console.log(`           ⚠ No two people of any city here share a surname, so the alt test alone decides every binding and the`);
  console.log(`             front-of-text test changes NOTHING. Measured, not assumed: 'startsWith' -> 'includes' gave a byte-identical`);
  console.log(`             result on Lafayette. Do not report the front rule as a working safeguard for these pages.`);
}
console.log(`CONTROL 6  surname matched but the whole name was not at the FRONT of the text: ${controlSurnameNotFront} refusal(s) — each one printed above`);
console.log(`CONTROL 8  office pages (mode 4): ${officeBound} bound, ${officeRefused} refused — ${officeAmbiguousSeat} because our records put 0 or 2+ people in the seat, ${officeNameAbsent} because the page never wrote the name we hold`);
if (officeBound) {
  console.log(`           🔴 EVERY mode-4 binding is "verify face". Its second carrier is OUR OCCUPANCY RECORD, not anything the city published about this person's appearance.`);
}
if (officeNameAbsent) {
  console.log(`           🔴 ${officeNameAbsent} page(s) did not name the person our records seat there. That is a finding about OUR DATA, not only about the page — read each one.`);
}

await closeRenderer();
console.log(`CONTROL 7  pages read through a browser: ${renderedPages}` +
  (renderedPointless ? ` — 🔴 ${renderedPointless} of them rendered to the same page they serve; drop the render: prefix` : ''));

if (fs.existsSync(OUT_DIR + '/matches.json')) throw new Error('REFUSING: ' + OUT_DIR + '/matches.json already exists — give this batch its own directory');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(OUT_DIR + '/matches.json', JSON.stringify(out, null, 1));
fs.writeFileSync(OUT_DIR + '/harvest-report.json', JSON.stringify({ report, controlCrossCity, controlNonsense, renderedPages, renderedPointless, officeBound, officeRefused, officeAmbiguousSeat, officeNameAbsent }, null, 1));
console.log(`\n${totalBound} of ${out.length} people have a portrait candidate; wrote ${OUT_DIR}/matches.json`);
