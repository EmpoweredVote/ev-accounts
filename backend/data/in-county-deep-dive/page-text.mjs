#!/usr/bin/env node
/**
 * page-text.mjs <url> [--grep regex] — fetch a county page with a full browser header set (a bare User-Agent
 * draws WAF 403s on government hosts; see CLAUDE.md "A User-Agent alone is not a browser") and print its
 * visible text, one line per text run, with the status, final URL and byte count first so a soft 404, a
 * challenge page or a truncated body is visible rather than read as content.
 *
 * Names and dates are READ here, never from a WebFetch summary (CLAUDE.md: WebFetch fabricates names).
 */
const [url, ...rest] = process.argv.slice(2);
if (!url) { console.error('usage: page-text.mjs <url> [--grep regex]'); process.exit(2); }
const gi = rest.indexOf('--grep');
const re = gi >= 0 ? new RegExp(rest[gi + 1], 'i') : null;
const r = await fetch(url, {
  redirect: 'follow',
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"', 'sec-ch-ua-mobile': '?0', 'sec-ch-ua-platform': '"Windows"',
    'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Site': 'none', 'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1',
  },
});
const html = await r.text();
const title = /<title[^>]*>([^<]*)/i.exec(html)?.[1]?.trim();
console.log(`# HTTP ${r.status} · ${r.url} · ${html.length} bytes · title: ${title}`);
const text = html
  .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d|td|th|a|span)>/gi, '\n')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&#8217;/g, "'").replace(/&quot;/g, '"')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
for (const l of lines) if (!re || re.test(l)) console.log(l);
if (rest.includes('--links')) {
  for (const m of html.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    const t = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!re || re.test(t) || re.test(m[1])) console.log(`LINK ${t} -> ${m[1]}`);
  }
}
