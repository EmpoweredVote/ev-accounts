/**
 * harvest.mjs — collect portrait candidates for the Indiana county officials seeded by CC_0537–CC_0547,
 * from each county's OWN site.
 *
 * Per county: start at the website and the pages the roster run cited (counties/*.json `sources`), follow
 * links whose text or href names an elected office (one hop, capped), and record every image with the
 * text beside it — alt, title, figcaption, and the smallest enclosing block that has text. Matching is
 * done later by NAME BESIDE THE IMAGE (match.mjs), never by position: GA-3 showed a roster page's image
 * order is not its seat order. Header/nav/footer are stripped first (IN-6: ten identical answers were
 * all the nav bar).
 *
 * Writes harvest/<fips>.json per county, so a re-run of one county never deletes another's harvest.
 *   node data/in-county-deep-dive/headshots/harvest.mjs [--only <fips,fips>] [--force] [--conc 6]
 */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const COUNTIES = join(HERE, '..', 'counties');
const OUT = join(HERE, 'harvest'); mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const only = arg('--only', null)?.split(',');
const force = process.argv.includes('--force');
const CONC = Number(arg('--conc', 6));
const MAX_PAGES = Number(arg('--max-pages', 40));

const OFFICE_RE = /commission|council|assessor|auditor|clerk|coroner|prosecut|recorder|sheriff|surveyor|treasurer|elected|officials|directory|staff|board-of|government|departments|offices/i;
// 🔴 The state's own site is //in.gov or //www.in.gov — NOT every county host ending in ".in.gov". The first version
// wrote `in\.gov\/(?!.*county)`, which matched hamiltoncounty.in.gov/404/Assessors-Office and threw away most
// department links on every *.in.gov county site; Hamilton was crawled 4 pages deep. Word-ish boundaries on the
// path words for the same reason ("form" matched "information").
const SKIP_RE = /\.(pdf|docx?|xlsx?|jpe?g|png|gif|zip)(\?|$)|mailto:|tel:|javascript:|facebook\.com|twitter\.com|x\.com\/|instagram|youtube|linkedin|google\.|\/\/(www\.)?in\.gov\/(?!counties\/)|docman|\/file(\?|$)|\b(agendas?|minutes|calendar|news|bids?|jobs?|employment|ordinances?|forms?)\b/i;

const counties = readdirSync(COUNTIES).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(COUNTIES, f), 'utf8')))
  .filter((c) => !only || only.includes(c.fips));

// Prosecutors' own sites, from IPAC's statewide list (find-office-sites.mjs). Most are off the county's host.
const OFFICE_SITES = existsSync(join(HERE, 'office-sites.json')) ? JSON.parse(readFileSync(join(HERE, 'office-sites.json'), 'utf8')) : {};

function seeds(c) {
  const s = new Set();
  if (c.website) s.add(c.website.replace(/\/$/, ''));
  for (const o of OFFICE_SITES[c.county]?.prosecutor ?? []) s.add(o.href.replace(/\/$/, ''));
  for (const v of Object.values(c.sources || {})) {
    const m = String(v).match(/^([a-z0-9.-]+\.[a-z]{2,}(?:\/[^\s:"]*)?)\s*(?:\(|:)/i);
    if (m && !/^(www\.)?in\.gov\/(?!counties\/)|indianasheriffs|ipac|courts\.in\.gov|sos\.in\.gov/i.test(m[1])) s.add('https://' + m[1].replace(/\/$/, ''));
  }
  return [...s];
}

async function readPage(page, url) {
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(1800);
  // lazy images: scroll once
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 900) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } }).catch(() => {});
  await page.waitForTimeout(600);
  const data = await page.evaluate(() => {
    const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const links = [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, text: clean(a.textContent).slice(0, 80) }));
    for (const sel of ['header', 'nav', 'footer', '[role=navigation]', '.nav', '.navbar', '.menu', '.site-header', '.site-footer', '#header', '#footer'])
      document.querySelectorAll(sel).forEach((n) => n.remove());
    const imgs = [...document.querySelectorAll('img')].filter((i) => i.naturalWidth >= 90 && i.naturalHeight >= 90).map((i) => {
      let block = i.parentElement, near = '';
      for (let k = 0; k < 9 && block; k++) { near = clean(block.innerText); if (near.length >= 4) break; block = block.parentElement; }
      const fig = i.closest('figure')?.querySelector('figcaption');
      const a = i.closest('a');
      // lazy loaders park a blank SVG/GIF in src and the real address in a data attribute (Wells County, 2026-11-29)
      const lazy = ['data-src', 'data-lazy-src', 'data-original', 'data-orig-file'].map((a) => i.getAttribute(a)).find((v) => v && !/^data:/.test(v));
      const cur = i.currentSrc || i.src;
      return { src: /^data:/.test(cur) && lazy ? new URL(lazy, location.href).href : cur, srcset: i.getAttribute('srcset') || '', alt: clean(i.alt).slice(0, 200), title: clean(i.getAttribute('title')).slice(0, 200),
               caption: clean(fig?.innerText).slice(0, 200), near: near.slice(0, 400), nearLen: near.length,
               w: i.naturalWidth, h: i.naturalHeight, link: a?.href || '' };
    });
    return { title: document.title, imgs, links, textLen: clean(document.body.innerText).length };
  });
  return { status: resp?.status() ?? 0, finalUrl: page.url(), ...data };
}

async function harvestCounty(ctx, c) {
  const file = join(OUT, `${c.fips}.json`);
  if (!force && existsSync(file)) return { fips: c.fips, skipped: true };
  const page = await ctx.newPage();
  const queue = seeds(c).map((u) => ({ url: u, depth: 0 }));
  const seen = new Set(); const pages = []; const errors = [];
  const host0 = (() => { try { return new URL(c.website).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  // 🔴 16 counties are hosted ON the state's server (in.gov/counties/<name>/). For them the site is a PATH, not a host:
  // 'same site' means under that path, or every other county's in.gov pages would count as this county's.
  const statePath = host0 === 'in.gov' ? new URL(c.website).pathname.replace(/\/$/, '').toLowerCase() : null;
  while (queue.length && pages.length < MAX_PAGES) {
    const { url, depth } = queue.shift();
    const key = url.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
    if (seen.has(key)) continue; seen.add(key);
    try {
      let r;
      try { r = await readPage(page, url); } catch { await page.waitForTimeout(3000); r = await readPage(page, url); } // one retry
      pages.push({ url, finalUrl: r.finalUrl, status: r.status, title: r.title, textLen: r.textLen, imgs: r.imgs });
      if (depth < 2) {
        for (const l of r.links) {
          let u; try { u = new URL(l.href); } catch { continue; }
          if (!/^https?:$/.test(u.protocol) || SKIP_RE.test(l.href)) continue;
          const sameSite = statePath
            ? u.hostname.replace(/^www\./, '') === 'in.gov' && u.pathname.toLowerCase().startsWith(statePath)
            : u.hostname.replace(/^www\./, '').endsWith(host0) || host0.endsWith(u.hostname.replace(/^www\./, ''));
          const officeLink = OFFICE_RE.test(l.text) || OFFICE_RE.test(u.pathname);
          // off-site only for a sheriff's or prosecutor's own site named in the link text
          // (pass 2: one level deeper, because many counties link the sheriff's site from a department page, not the home page)
          const offSiteOk = !sameSite && /sheriff|prosecut/i.test(l.text + u.hostname) && depth <= 1;
          if ((sameSite && officeLink) || offSiteOk) queue.push({ url: u.href.replace(/#.*$/, ''), depth: depth + 1 });
        }
      }
    } catch (e) { errors.push({ url, error: String(e).slice(0, 200) }); }
  }
  await page.close();
  // 🔴 MERGE, NEVER OVERWRITE (the lesson of harvest-in-local-portraits.mjs, relearned here: a --force re-crawl at
  // 14 pages at once timed out on Cass County and replaced a 7-match harvest with one empty page). A page read
  // before and not read successfully this run keeps its previous rows, marked `carried`.
  if (existsSync(file)) {
    const prev = JSON.parse(readFileSync(file, 'utf8'));
    const got = new Set(pages.map((p) => p.url.replace(/\/$/, '').toLowerCase()));
    for (const p of prev.pages || []) if (!got.has(p.url.replace(/\/$/, '').toLowerCase())) pages.push({ ...p, carried: p.carried || prev.read });
  }
  const out = { fips: c.fips, county: c.county, read: new Date().toISOString(), pages, errors };
  writeFileSync(file, JSON.stringify(out, null, 1));
  return { fips: c.fips, county: c.county, pages: pages.length, imgs: pages.reduce((n, p) => n + p.imgs.length, 0), errors: errors.length };
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (process.env.LOCALAPPDATA + '/ms-playwright/chromium-1234/chrome-win64/chrome.exe') });
const ctx = await browser.newContext({ userAgent: UA, ignoreHTTPSErrors: true });
const todo = [...counties];
const workers = Array.from({ length: CONC }, async () => {
  while (todo.length) {
    const c = todo.shift();
    try { console.log(JSON.stringify(await harvestCounty(ctx, c))); }
    catch (e) { console.log(JSON.stringify({ fips: c.fips, county: c.county, threw: String(e).slice(0, 200) })); }
  }
});
await Promise.all(workers);
await browser.close();
