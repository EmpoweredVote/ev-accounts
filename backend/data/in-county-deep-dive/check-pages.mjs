#!/usr/bin/env node
/**
 * check-pages.mjs <fips> <url>... [--follow regex] — fetch a county's pages and report, seat by seat, where each
 * expected holder (the seat's last election winner, roster.json) is NAMED, with the line that names them.
 *
 * It finds evidence; it decides nothing. A name on a page is a lead to read, not a confirmation: the line it
 * prints is there so you can see whether the page says this person HOLDS the seat (a roster) or merely mentions
 * them (a news item, a past board). A seat whose winner appears on no page is printed as MISSING — that is the
 * seat to research (a caucus replacement, a resignation, or a page that does not list names).
 *
 * --follow <regex>: also fetch every same-site link on the given pages whose text or URL matches (e.g.
 * 'commission|council|bio'), one level deep. Pages are fetched with the browser header set from page-text.mjs.
 *
 * POSITIVE CONTROL: each run also searches for a name that cannot be on a county page ("Zebulon Quixotewright");
 * if it is "found", the matcher is broken and the run exits 1.
 */
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const fi = args.indexOf('--follow');
const follow = fi >= 0 ? new RegExp(args[fi + 1], 'i') : null;
const [fips, ...urls] = args.filter((a, i) => a !== '--follow' && (fi < 0 || i !== fi + 1));
const roster = JSON.parse(readFileSync(new URL('./roster.json', import.meta.url), 'utf8')).filter((r) => r.fips === fips);
if (!roster.length) { console.error(`no roster rows for ${fips}`); process.exit(2); }

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"', 'sec-ch-ua-mobile': '?0', 'sec-ch-ua-platform': '"Windows"',
  'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Site': 'none', 'Sec-Fetch-User': '?1', 'Upgrade-Insecure-Requests': '1',
};
const toText = (html) => html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d|td|th|a|span|figcaption)>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&#8217;|&apos;/g, "'").replace(/&quot;/g, '"')
  .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);

const pages = [];
async function get(url) {
  try {
    const r = await fetch(url, { headers: HEADERS, redirect: 'follow' });
    const html = await r.text();
    pages.push({ url: r.url, status: r.status, lines: toText(html), html });
    return html;
  } catch (e) { pages.push({ url, status: `ERR ${e.message}`, lines: [], html: '' }); return ''; }
}
for (const u of urls) {
  const html = await get(u);
  if (follow) {
    const base = new URL(u);
    const seen = new Set(pages.map((p) => p.url));
    for (const m of html.matchAll(/<a\s[^>]*href="([^"#]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      const text = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      let abs; try { abs = new URL(m[1].replace(/&amp;/g, '&'), base).href; } catch { continue; }
      if (new URL(abs).host !== base.host || seen.has(abs) || !(follow.test(text) || follow.test(abs))) continue;
      seen.add(abs); await get(abs);
    }
  }
}
for (const p of pages) console.log(`# ${p.status} ${p.url} (${p.lines.length} lines)`);

const SUFFIX = /\b(jr|sr|ii|iii|iv)\b\.?/gi;
const nameParts = (n) => {
  const nickname = (n.match(/\(([^)]+)\)|"([^"]+)"/)?.slice(1).find(Boolean) ?? '').toLowerCase();
  const w = n.replace(/\([^)]*\)|"[^"]*"/g, ' ').replace(SUFFIX, ' ').replace(/[.,]/g, ' ').toLowerCase().split(/\s+/).filter(Boolean);
  return { first: w[0] ?? '', last: w[w.length - 1] ?? '', nickname };
};
/** A line names the person if it has the surname as a word and a first name (or its first 3 letters, or the nickname). */
function find(name) {
  const { first, last, nickname } = nameParts(name);
  const lastRe = new RegExp(`\\b${last.replace(/[^a-z'-]/g, '')}\\b`, 'i');
  const firsts = [first, first.slice(0, 3), nickname].filter((x) => x.length >= 2);
  const hits = [];
  for (const p of pages) for (const l of p.lines) {
    if (!lastRe.test(l)) continue;
    if (firsts.some((f) => new RegExp(`\\b${f}`, 'i').test(l))) hits.push({ url: p.url, line: l.slice(0, 220) });
  }
  return hits;
}
if (find('Zebulon Quixotewright').length) { console.error('POSITIVE CONTROL FAILED: the impossible name was found'); process.exit(1); }

for (const r of roster.sort((a, b) => (a.kind + a.district).localeCompare(b.kind + b.district))) {
  const seat = `${r.kind} ${r.district}`.trim();
  for (const w of r.elected_holder) {
    const hits = find(w.name);
    console.log(`${hits.length ? '✓' : '✗ MISSING'} ${seat.padEnd(18)} ${w.name.trim()} (${r.elected_year})`);
    const shown = new Set();
    for (const h of hits) { const k = h.url + h.line; if (shown.has(k) || shown.size >= 4) continue; shown.add(k); console.log(`      ${h.url.replace(/^https?:\/\/[^/]+/, '')}: ${h.line}`); }
  }
}
