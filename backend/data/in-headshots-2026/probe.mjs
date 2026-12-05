// Probe one roster page for portraits. Run from this directory:
//   node probe.mjs <url> [--save <slug>]
//
// It prints EVERY image the page carries, not only the ones that look like hits, with the alt
// text, the filename and the nearest heading/text above it. Printing only the matches is how a
// predicate of several conditions fails for one reason and reports none.
//
// 🔴 A clean HTTP 200 lies. The status is printed beside the content-type and the byte count, and
//    a page that comes back as a React shell is named as such rather than reported as "no images".
// 🔴 A User-Agent alone is not a browser. The full header set below is the one CC_0424 measured.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
export const BROWSER_HEADERS = {
  'User-Agent': UA,
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"',
};

export async function fetchPage(url) {
  const r = await fetch(url, { headers: BROWSER_HEADERS, redirect: 'follow' });
  const body = await r.text();
  return { status: r.status, ct: r.headers.get('content-type') ?? '', bytes: body.length, url: r.url, body };
}

export function images(html, base) {
  const out = [];
  const re = /<img\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const tag = m[0];
    const src = (/\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag) || /\bdata-src\s*=\s*["']([^"']+)["']/i.exec(tag) || [])[1];
    if (!src) continue;
    const alt = (/\balt\s*=\s*["']([^"']*)["']/i.exec(tag) || [])[1] ?? '';
    // the plain text immediately before and after the tag, which is where a roster puts the name
    const before = html.slice(Math.max(0, m.index - 400), m.index).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(-120);
    const after = html.slice(m.index + tag.length, m.index + tag.length + 400).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    let abs = src;
    try { abs = new URL(src, base).href; } catch { /* leave as written */ }
    out.push({ src: abs, alt, before, after });
  }
  return out;
}

// 🔴 On Windows `file://${process.argv[1]}` is NOT this module's URL: argv[1] can be relative and
// a drive path needs three slashes, so the guard was false and the script printed nothing at all,
// exit 0. pathToFileURL resolves both.
// (and argv[1] is undefined under `node -e`, which imports this module with no script path)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.argv[2];
  if (!url) { console.error('usage: node probe.mjs <url> [--save <slug>]'); process.exit(2); }
  const saveAt = process.argv.indexOf('--save');
  const page = await fetchPage(url);
  console.log(`${page.status} ${page.ct} ${page.bytes}B  ->  ${page.url}`);
  if (page.bytes < 2000) console.log('⚠ UNDER 2 KB — this is very likely a shell or a block page, not the roster');
  if (saveAt > 0 && process.argv[saveAt + 1]) {
    fs.mkdirSync('raw', { recursive: true });
    fs.writeFileSync(`raw/${process.argv[saveAt + 1]}.html`, page.body);
    console.log(`saved raw/${process.argv[saveAt + 1]}.html`);
  }
  const imgs = images(page.body, page.url);
  console.log(`${imgs.length} <img> element(s)\n`);
  for (const i of imgs) {
    console.log(`  src  ${i.src}`);
    console.log(`  alt  ${JSON.stringify(i.alt)}`);
    console.log(`  <<   ${i.before}`);
    console.log(`  >>   ${i.after}\n`);
  }
}
