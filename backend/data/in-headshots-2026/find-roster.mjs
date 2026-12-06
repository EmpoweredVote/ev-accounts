// Try a list of candidate roster URLs for one city and report, for each, the status, the byte
// count and how many of the city's own councillors the page actually NAMES.
//
// Usage (from this directory):  node find-roster.mjs <place> <url> [url ...] [--render|--no-render]
//
// 🔴 THE TEST IS NAMED-PERSON MEMBERSHIP, NOT HTTP 200 AND NOT AN IMAGE COUNT. A city's home page
//    answers 200 and carries thirty images; a union or coverage test cannot tell it from the
//    council roster. Only "does this page name OUR people" separates them, and it is printed as
//    a count with the names it matched.
//
// 🔴 A PAGE THAT NAMES NOBODY IS NOT YET AN ANSWER. Several Indiana cities build their roster in
//    the browser, so the static HTML of a real council page names nobody and carries no portrait.
//    When the static fetch names 0 people this file re-fetches the page THROUGH A BROWSER
//    (render.mjs) and scores it again. Both rows are printed, always: the rendered row never
//    replaces the static one, because the two are different sources and only the static one is
//    what a later static harvest would see.
//    The escalation trigger is the verdict's own test — names 0 of ours — never "the page looks
//    small": a guess about shape is how a WAF block, a redirect and a shell all read alike.
import { fetchPage, images } from './probe.mjs';
import { renderPage, renderLine, closeRenderer } from './render.mjs';

const args = process.argv.slice(2);
const MODE = args.includes('--render') ? 'always' : args.includes('--no-render') ? 'never' : 'auto';
const rest = args.filter(a => a !== '--render' && a !== '--no-render');
const place = rest[0];
const urls = rest.slice(1);
if (!place || !urls.length) { console.error('usage: node find-roster.mjs <place> <url> [url ...] [--render|--no-render]'); process.exit(2); }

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
console.log(`${place}: ${people.length} faceless official(s) on record  [render: ${MODE}]\n`);

// Score one page body: whom does it name, in its text or in an image's alt attribute?
function score(page) {
  const text = page.body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const imgs = images(page.body, page.url);
  const named = people.filter(p => text.includes(p.full_name));
  // A name can also appear only in an alt attribute, which the text strip above removes.
  const inAlt = people.filter(p => imgs.some(i => i.alt.includes(p.full_name)));
  return { imgs, named, inAlt, union: new Set([...named, ...inAlt].map(p => p.full_name)) };
}

function report(tag, page, s) {
  console.log(`${tag} ${page.status} ${String(page.bytes).padStart(7)}B  imgs ${String(s.imgs.length).padStart(3)}  names ${String(s.union.size).padStart(2)}/${people.length}`);
  if (s.union.size) console.log(`      ${[...s.union].join(', ')}`);
  console.log(`      in alt text: ${s.inAlt.length}`);
}

for (const url of urls) {
  let page = null, s = null;
  if (MODE !== 'always') {
    try { page = await fetchPage(url); }
    catch (e) { console.log(`ERR  ${url}\n     ${e.message}`); }
    if (page) {
      s = score(page);
      console.log(`     ${url}`);
      report('static  ', page, s);
      if (page.url !== url) console.log(`      -> redirected to ${page.url}`);
    }
  } else {
    console.log(`     ${url}`);
  }

  // Escalate only when the static page named nobody — or when the caller asked for the browser.
  const worth = MODE === 'always' || (MODE === 'auto' && (!page || s.union.size === 0));
  if (worth) {
    try {
      const r = await renderPage(url, page ? { staticPage: page } : {});
      const rs = score(r);
      report('rendered', r, rs);
      console.log(`      ${renderLine(r)}`);
      if (!r.render.changed && rs.union.size === 0) {
        console.log(`      ⚠ the browser saw the same page the fetch saw. This URL is not a shell —`);
        console.log(`        it is a page that does not name ${place}'s people. Look elsewhere.`);
      }
    } catch (e) {
      console.log(`      🔴 render failed: ${e.message}`);
    }
  }
  console.log();
}
await closeRenderer();
