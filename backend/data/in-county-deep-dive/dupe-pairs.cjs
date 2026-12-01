// dupe-pairs.cjs — print what each row of a check:duplicate-people pair holds (terms, races, created), so a pair can be
// judged same-person / different-people from evidence. Run from backend/:  node data/in-county-deep-dive/dupe-pairs.cjs id|id id|id ...
require('dotenv').config({ quiet: true });
const { Client } = require('pg');
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  for (const pr of process.argv.slice(2).map((p) => p.split('|'))) {
    for (const id of pr) {
      const r = await c.query(`
        SELECT p.full_name, p.created_at::date AS cr,
          (SELECT string_agg(o.title || ' @' || replace(g.name, ', Indiana, US', '') || coalesce(' from ' || t.term_start::date, '') ||
                  coalesce(' to ' || t.term_end::date, '') || ' [' || coalesce(substring(t.source from '(CC_[0-9]+|CA_[0-9]+|[0-9]{3,4}_[a-z])'), '?') || ']', ' ; ')
             FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
             JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
            WHERE t.politician_id = p.id) AS terms,
          (SELECT string_agg(r.position_name || ' ' || coalesce(e.election_date::text, ''), ' ; ')
             FROM essentials.race_candidates rc JOIN essentials.races r ON r.id = rc.race_id
             LEFT JOIN essentials.elections e ON e.id = r.election_id WHERE rc.politician_id = p.id) AS races
        FROM essentials.politicians p WHERE p.id = $1`, [id]);
      const x = r.rows[0];
      console.log(`  ${id.slice(0, 8)} ${x.full_name} | created ${x.cr} | ${(x.terms || '-').slice(0, 260)} | races: ${(x.races || '-').slice(0, 160)}`);
    }
    console.log('--');
  }
  await c.end();
})();
