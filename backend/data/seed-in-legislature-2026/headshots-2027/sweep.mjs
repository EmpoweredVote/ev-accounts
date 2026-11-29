/**
 * sweep.mjs — the 2027 Indiana General Assembly roster against our 150 seats, then a portrait for
 * every seated member who has none. Run from backend/ (reads .env from the CWD).
 *   node data/seed-in-legislature-2026/headshots-2027/sweep.mjs
 *
 * Lessons carried from scripts/sweep-in-legislature-headshots.mjs (IN-7) and CC_0442:
 *   - iga.in.gov can answer HTTP 200 with a 691-byte React shell, for images too: decide by magic number.
 *   - a .jpg served as image/jpeg can be a PNG: the sniffed format names the file.
 *   - the control is PAIRED (a real lpid must decode, a bogus one must not) and runs before AND after.
 *   - the legislature serves a STATEHOUSE-DOME PLACEHOLDER to members with no portrait on file
 *     (sha256 cc1c59ec…, 403,152 B PNG). It decodes and is portrait-shaped; it is pinned by identity
 *     and every fetched file is also compared against every other (a shared image is not a face).
 * Writes roster-check.json, fetched.json and raw/<lpid>-<year>.<fmt>.
 */
import 'dotenv/config';
import pg from 'pg';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(HERE, 'raw'), { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const HDRS = { 'User-Agent': UA, Referer: 'https://iga.in.gov/legislative/2027/legislators', Accept: '*/*' };
const PLACEHOLDER_SHA = 'cc1c59ec61c5be8315015efdd69e6ce3430068f20b5fd579977ca25f9701dba5';
const img = (year, chamber, lpid) => `https://iga.in.gov/images/legislators/${year === 2027 ? 125 : 124}/${year}/${chamber}/${lpid}.jpg`;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const sniff = (b) => b.length < 12 ? null
  : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg'
  : b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'png'
  : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'webp' : null;
function dims(b, fmt) {
  if (fmt === 'png') return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (fmt === 'jpg') {
    let i = 2;
    while (i < b.length - 9) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return { w: null, h: null };
}
async function grab(url) {
  const r = await fetch(url, { headers: HDRS });
  const b = Buffer.from(await r.arrayBuffer());
  const fmt = sniff(b);
  return { status: r.status, ct: r.headers.get('content-type'), bytes: b.length, fmt, sha: sha(b), buf: b, ...(fmt ? dims(b, fmt) : {}) };
}
async function pairedControl(when) {
  // Positive control: a returning member NOT under test (Aylesworth, as CC_0442 settled on).
  const pos = await grab(img(2027, 'house', 'legislator_mike_aylesworth_1'));
  const neg = await grab(img(2027, 'house', 'legislator_not_a_real_person_9'));
  console.log(`CONTROL ${when}: positive ${pos.status} ${pos.bytes}B ${pos.fmt ?? 'NOT AN IMAGE'} | negative ${neg.status} ${neg.bytes}B ${neg.fmt ?? 'not an image'}`);
  if (!pos.fmt) throw new Error(`CONTROL ${when} FAILED: the known-good portrait did not decode — the host is serving the shell`);
  if (pos.sha === PLACEHOLDER_SHA) throw new Error(`CONTROL ${when} FAILED: the control member is the placeholder`);
  if (neg.fmt) throw new Error(`CONTROL ${when} FAILED: a bogus lpid decoded as an image`);
  return { when, positive: { bytes: pos.bytes, fmt: pos.fmt }, negative: { bytes: neg.bytes, fmt: neg.fmt } };
}

// 1. The legislature's own 2027 roster (the site's API, the same call its member pages make).
const rr = await fetch('https://iga.in.gov/api/getLegislators?session_lpid=session_2027', { headers: { ...HDRS, Accept: 'application/json' } });
const rtext = await rr.text();
let roster;
try { roster = JSON.parse(rtext); } catch { throw new Error(`roster is not JSON (HTTP ${rr.status}, ${rtext.length} B): ${rtext.slice(0, 120)}`); }
const all = Array.isArray(roster) ? roster : (roster.legislators ?? roster.items ?? []);
if (process.argv.includes('--show-row')) { console.log(JSON.stringify(all[0], null, 1)); process.exit(0); }
const items = all.filter((m) => m.district != null && m.district !== '');
console.log(`IGA 2027 roster: ${all.length} rows, ${items.length} with a district`);

// 2. Our 150 seats.
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const { rows: seats } = await c.query(`
  SELECT d.district_type AS chamber, d.geo_id, d.label, p.id AS politician_id, p.full_name, p.first_name, p.last_name,
         EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = p.id) AS has_img_row,
         btrim(coalesce(p.photo_custom_url, '')) <> '' AS has_custom,
         (btrim(coalesce(p.photo_origin_url, '')) <> '' AND p.photo_origin_url LIKE 'http%') AS has_origin
    FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER')`);
await c.end();

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const igaChamber = (m) => (/senat/i.test(`${m.honorific ?? ''} ${m.chamber ?? ''} ${m.position_title ?? ''}`) ? 'STATE_UPPER' : 'STATE_LOWER');
const igaDistrict = (m) => Number(String(m.district).replace(/\D/g, ''));
const iga = new Map(items.map((m) => [`${igaChamber(m)}|${igaDistrict(m)}`, m]));
const check = [];
for (const s of seats) {
  const dist = Number(s.geo_id.slice(2));
  const m = iga.get(`${s.chamber}|${dist}`);
  const igaName = m ? `${m.firstname} ${m.lastname}` : null;
  const surnameOk = m ? norm(s.full_name).includes(norm(m.lastname)) : false;
  check.push({ chamber: s.chamber, district: dist, ours: s.full_name, iga: igaName, lpid: m?.lpid ?? null, party: m?.party ?? null,
               surname_match: surnameOk, politician_id: s.politician_id, has_photo: s.has_img_row || s.has_custom || s.has_origin });
}
check.sort((a, b) => a.chamber.localeCompare(b.chamber) || a.district - b.district);
writeFileSync(join(HERE, 'roster-check.json'), JSON.stringify({ read_at: new Date().toISOString(), iga_rows: all.length, iga_with_district: items.length, seats: check }, null, 1));
const missingIga = check.filter((x) => !x.iga), mism = check.filter((x) => x.iga && !x.surname_match);
console.log(`roster check: ${check.length} seats, ${missingIga.length} with no IGA member, ${mism.length} surname mismatches, IGA keys ${iga.size}`);
for (const x of [...missingIga, ...mism]) console.log(`  ⚠ ${x.chamber} ${x.district}: ours "${x.ours}" vs IGA "${x.iga}"`);

// 3. Portraits for seated members with none.
const targets = check.filter((x) => !x.has_photo);
console.log(`\n${targets.length} seated members with no photo`);
const ctl = [await pairedControl('BEFORE')];
const out = [];
for (const t of targets) {
  const ch = t.chamber === 'STATE_UPPER' ? 'senate' : 'house';
  const rec = { ...t, tries: [] };
  for (const year of [2027, 2026]) {
    if (!t.lpid) break;
    const url = img(year, ch, t.lpid);
    const g = await grab(url);
    const tr = { year, url, status: g.status, bytes: g.bytes, fmt: g.fmt, w: g.w, h: g.h, sha: g.sha, placeholder: g.sha === PLACEHOLDER_SHA };
    rec.tries.push(tr);
    if (g.fmt && !tr.placeholder) { tr.file = `${t.lpid}-${year}.${g.fmt}`; writeFileSync(join(HERE, 'raw', tr.file), g.buf); }
  }
  out.push(rec);
  console.log(`${t.chamber === 'STATE_UPPER' ? 'SD' : 'HD'}-${String(t.district).padEnd(3)} ${t.ours.padEnd(22)} ` +
    rec.tries.map((x) => `${x.year}:${x.fmt ? (x.placeholder ? 'DOME' : `${x.fmt} ${x.w}x${x.h}`) : `none(${x.status},${x.bytes}B)`}`).join('  '));
}
ctl.push(await pairedControl('AFTER'));
const real = out.flatMap((r) => r.tries.filter((t) => t.file).map((t) => ({ who: r.ours, sha: t.sha })));
const bySha = new Map();
for (const r of real) bySha.set(r.sha, [...(bySha.get(r.sha) ?? []), r.who]);
for (const [h, who] of bySha) if (new Set(who).size > 1) console.log(`🔴 SHARED BYTES ${h.slice(0, 12)}: ${[...new Set(who)].join(', ')}`);
writeFileSync(join(HERE, 'fetched.json'), JSON.stringify({ generated_at: new Date().toISOString(), controls: ctl, rows: out }, null, 1));
