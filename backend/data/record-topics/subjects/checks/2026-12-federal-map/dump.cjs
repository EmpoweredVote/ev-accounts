// Read-only: every federal (bill, CRS term) pair and each federal bill's policy area, via the (source, subject) index.
const { Client } = require('pg'); const fs = require('fs');
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  await c.query('SET default_transaction_read_only = on');
  const t0 = Date.now();
  const r = await c.query(`SELECT bill_id, source, subject FROM essentials.bill_source_subjects WHERE source IN ('crs_subject','crs_policy_area')`);
  fs.writeFileSync(process.argv[2], JSON.stringify(r.rows.map(x => [x.bill_id, x.source === 'crs_policy_area' ? 1 : 0, x.subject])));
  console.log(r.rows.length, 'rows', (Date.now() - t0) / 1000, 's'); await c.end();
})();
