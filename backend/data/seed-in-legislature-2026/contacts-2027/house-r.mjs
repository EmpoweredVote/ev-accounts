// house-r.mjs — each Indiana House Republican's email, read from their own caucus member page.
// The caucus roster links only 30 members, so each member's page is tried by name
// (members/{general|leadership}/<first>-<last>/, with the roster's own links taken first). A page is
// ACCEPTED only when it names the member (surname in its <h1>/<title>) AND names the same House district
// the General Assembly's 2027 roster gives, AND prints H<that district>@iga.in.gov. (Pages also quote OTHER members' addresses in news posts, so
// only the address whose number is the member's own district is taken.) Anything else is reported and left out. Writes house-r.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' };
const B = 'https://www.indianahouserepublicans.com/';
const members = JSON.parse(readFileSync(join(HERE, 'details.json'), 'utf8')).rows.filter((r) => r.chamber === 'STATE_LOWER' && r.party === 'republican');
const roster = await (await fetch(B + 'members', { headers: UA })).text();
const linked = [...new Set([...roster.matchAll(/href="(members\/(?:general|leadership)\/[a-z0-9-]+)\//g)].map((m) => m[1]))];
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '');
const out = [];
for (const m of members) {
  const last = slug(m.lastname);
  const NICK = { harold: 'hal', jeffrey: 'jeff', timothy: 'tim', 'j-d': 'john' };  // J.D. Prescott's page is john-prescott
  const f0 = slug(m.firstname);
  const firsts = [...new Set([f0, slug(m.firstname.split(/[ .]/)[0]), f0.replace(/-/g, ''), NICK[f0]].filter(Boolean))];
  const lasts = [...new Set([last, last.replace(/-/g, '')])];
  const tries = [...linked.filter((l) => l.endsWith('-' + last) || l.endsWith('/' + last)),
                 ...firsts.flatMap((f) => lasts.flatMap((l) => ['general', 'leadership'].map((g) => `members/${g}/${f}-${l}`)))];
  let rec = { district: m.district, name: `${m.firstname} ${m.lastname}`, accepted: null, tried: [] };
  for (const t of [...new Set(tries)]) {
    const r = await fetch(`${B}${t}/`, { headers: UA });
    const html = await r.text();
    const title = (/<h1[^>]*>([^<]+)<\/h1>/.exec(html)?.[1] ?? '') + ' ' + (/<title>([^<]+)/.exec(html)?.[1] ?? '');
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const dists = [...new Set([...text.matchAll(/House District\s+(\d{1,3})|District\s+(\d{1,3})/gi)].map((x) => Number(x[1] ?? x[2])))];
    const emails = [...new Set([...html.matchAll(/\bH(\d{1,3})@iga\.in\.gov/gi)].map((x) => x[0].toLowerCase()))];
    const own = `h${m.district}@iga.in.gov`;
    const ok = r.status === 200 && norm(title).includes(norm(m.lastname)) && dists.includes(m.district)
      && emails.includes(own);
    rec.tried.push({ url: `${B}${t}/`, status: r.status, title: title.trim().slice(0, 60), dists, emails, ok });
    if (ok) { rec.accepted = { url: `${B}${t}/`, email: own, other_addresses_on_page: emails.filter((e) => e !== own) }; break; }
  }
  out.push(rec);
  console.log(`HD-${String(m.district).padEnd(3)} ${rec.name.padEnd(22)} ${rec.accepted ? rec.accepted.email + '  ' + rec.accepted.url : 'NOT FOUND'}`);
}
writeFileSync(join(HERE, 'house-r.json'), JSON.stringify(out, null, 1));
console.log(`${out.filter((r) => r.accepted).length} of ${out.length} House Republicans accepted`);
