// build-plan.mjs — joins the General Assembly's 2027 roster (details.json) and the verified House emails
// (house-r.json) to our 150 seat holders on (chamber, district), and records each person's CURRENT urls and
// email_addresses (the migration header must carry what it changes). Writes plan.json. Run from backend/.
import 'dotenv/config';
import pg from 'pg';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const det = JSON.parse(readFileSync(join(HERE, 'details.json'), 'utf8')).rows;
const hr = JSON.parse(readFileSync(join(HERE, 'house-r.json'), 'utf8'));
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const { rows } = await c.query(`
  SELECT d.district_type AS chamber, d.geo_id, p.id, p.full_name, p.last_name, p.urls, p.email_addresses
    FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER')`);
await c.end();
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '');
const plan = [];
for (const s of rows) {
  const dist = Number(s.geo_id.slice(2));
  const m = det.find((x) => x.chamber === s.chamber && x.district === dist);
  if (!m || !norm(s.full_name).includes(norm(m.lastname.split(" ").pop()))) throw new Error(`seat ${s.chamber} ${dist}: ours ${s.full_name}, roster ${m?.lastname}`);
  const e = s.chamber === 'STATE_LOWER' ? hr.find((x) => x.district === dist && x.accepted) : null;
  plan.push({ seat: `${s.chamber === 'STATE_UPPER' ? 'SD' : 'HD'}-${dist}`, politician_id: s.id, name: s.full_name,
              iga_page: m.iga_page, email: e?.accepted.email ?? null, email_read_from: e?.accepted.url ?? null,
              prior_urls: s.urls, prior_emails: s.email_addresses });
}
plan.sort((a, b) => a.seat.localeCompare(b.seat, undefined, { numeric: true }));
writeFileSync(join(HERE, 'plan.json'), JSON.stringify(plan, null, 1));
const nonEmpty = (a) => Array.isArray(a) && a.length > 0;
console.log(`${plan.length} seats; ${plan.filter((p) => p.email).length} emails; prior urls non-empty ${plan.filter((p) => nonEmpty(p.prior_urls)).length}, prior emails non-empty ${plan.filter((p) => nonEmpty(p.prior_emails)).length}`);
for (const p of plan.filter((p) => p.email && nonEmpty(p.prior_emails))) console.log('  has email already:', p.seat, p.name, p.prior_emails.join(','), '-> adding', p.email);
