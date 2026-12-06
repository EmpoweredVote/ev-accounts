/**
 * find-office-sites.mjs — read the two statewide directories for each county's sheriff and prosecutor WEBSITE.
 * Writes office-sites.json { "<county>": { sheriff: [urls], prosecutor: [urls] } } with the text each link sat beside.
 *   node data/in-county-deep-dive/headshots/find-office-sites.mjs
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const b = await chromium.launch({ executablePath: process.env.LOCALAPPDATA + '/ms-playwright/chromium-1234/chrome-win64/chrome.exe' });
const p = await (await b.newContext({ userAgent: UA })).newPage();
const out = {};
for (const [kind, url] of [['prosecutor', 'https://www.in.gov/ipac/find-your-prosecutor/']]) {
  await p.goto(url, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  await p.waitForTimeout(3000);
  const rows = await p.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => {
    // IPAC's page is flat: an entry is a run of sibling <p>s, so walk BACK from the link's paragraph to the one
    // naming the circuit, e.g. '9th Judicial Circuit ( Bartholomew County)'.
    let pp = a.closest('p'), blk = null;
    for (let k = 0; k < 12 && pp; k++) { if (/Circuit\s*\(/.test(pp.innerText || '')) { blk = pp; break; } pp = pp.previousElementSibling; }
    return { href: a.href, text: (a.innerText || '').trim().slice(0, 80), near: (blk?.innerText || '').replace(/\s+/g, ' ').slice(0, 220) };
  }));
  console.log(kind, 'links on page:', rows.length);
  for (const r of rows) {
    const m = r.near.match(/Circuit\s*\(\s*([^)]+)\)/); if (!m || r.text !== 'Website') continue;
    if (/indianasheriffs\.org|in\.gov\/ipac|facebook|twitter|instagram|mailto:|tel:|google/i.test(r.href)) continue;
    for (const cty of m[1].replace(/Count(y|ies)/g, '').split(/,|\band\b/).map((x) => x.trim()).filter(Boolean))
      ((out[cty] ||= {})[kind] ||= []).push({ href: r.href, near: r.near.slice(0, 120) });
  }
}
await b.close();
writeFileSync(new URL('./office-sites.json', import.meta.url), JSON.stringify(out, null, 1));
const n = (k) => Object.values(out).filter((v) => v[k]?.length).length;
console.log('counties with a sheriff link', n('sheriff'), '· with a prosecutor link', n('prosecutor'));
