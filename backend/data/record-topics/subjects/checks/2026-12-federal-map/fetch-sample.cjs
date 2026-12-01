// Read-only: add title, summary and url to each sampled bill, by id only. usage: node -r dotenv/config fetch-sample.cjs <sample.json>
const { Client } = require('pg'); const fs = require('fs');
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  await c.query('SET default_transaction_read_only = on');
  const s = JSON.parse(fs.readFileSync(process.argv[2]));
  const r = await c.query(`SELECT id::text, jurisdiction, number, title, coalesce(summary, '') AS summary, url
                             FROM essentials.legislative_bills WHERE id = ANY($1::uuid[])`, [s.bills.map((b) => b.bill_id)]);
  const m = new Map(r.rows.map((x) => [x.id, x]));
  for (const b of s.bills) { const { id, ...x } = m.get(b.bill_id); Object.assign(b, x); }
  fs.writeFileSync(process.argv[2], JSON.stringify(s, null, 1)); console.log(r.rows.length, 'bills'); await c.end();
})();
