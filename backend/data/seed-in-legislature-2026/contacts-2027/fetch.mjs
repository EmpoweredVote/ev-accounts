/**
 * fetch.mjs — every 2027 Indiana legislator's contact fields from the General Assembly's own API, read
 * through the same calls its member pages make. Run from backend/.
 *   node data/seed-in-legislature-2026/contacts-2027/fetch.mjs
 * Bodies are parsed as JSON and checked for the lpid asked for: iga.in.gov can answer HTTP 200 with a
 * 691-byte HTML shell, so a status code proves nothing. Writes details.json (bills/committees dropped).
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const H = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
            Referer: 'https://iga.in.gov/legislative/2027/legislators', Accept: 'application/json' };
const getJson = async (url) => {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: H });
    const t = await r.text();
    try { return JSON.parse(t); } catch { await new Promise((s) => setTimeout(s, 1500)); }
  }
  throw new Error(`not JSON after 3 tries: ${url}`);
};
const roster = (await getJson('https://iga.in.gov/api/getLegislators?session_lpid=session_2027')).legislators;
if (roster.length !== 150) throw new Error(`roster has ${roster.length} rows`);
const out = [];
for (const m of roster) {
  const d = await getJson(`https://iga.in.gov/api/getLegislatorDetails?session_lpid=session_2027&legislator_lpid=${m.lpid}`);
  if (d.lpid !== m.lpid) throw new Error(`asked for ${m.lpid}, got ${d.lpid}`);
  delete d.bills; delete d.committees;
  out.push({ ...d, chamber: /senat/i.test(m.honorific) ? 'STATE_UPPER' : 'STATE_LOWER', district: m.district, roster_party: m.party,
             iga_page: `https://iga.in.gov${m.url}` });
}
out.sort((a, b) => a.chamber.localeCompare(b.chamber) || a.district - b.district);
writeFileSync(join(HERE, 'details.json'), JSON.stringify({ read_at: new Date().toISOString(), rows: out }, null, 1));
const n = (f) => out.filter(f).length;
console.log(`${out.length} members: busemail ${n((x) => x.busemail)}, contact_form_url ${n((x) => x.contact_form_url)}, caucus_page_url ${n((x) => x.caucus_page_url)}, statephone ${n((x) => x.statephone)}`);
console.log('busemail shapes:', [...new Set(out.filter((x) => x.busemail).map((x) => x.busemail.replace(/[0-9]+/, '#').replace(/^[^.@]+\./, 'X.')))].join(' | '));
for (const x of out.filter((x) => !x.busemail)) console.log(`  no email: ${x.chamber} ${x.district} ${x.firstname} ${x.lastname} (${x.party}) form=${x.contact_form_url ?? '-'}`);
