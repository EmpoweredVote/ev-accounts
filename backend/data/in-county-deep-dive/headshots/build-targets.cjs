// build-targets.cjs — every person seeded by CC_0537–CC_0547 (except CC_0546) who has no headshot yet,
// with the office(s) and county they hold or will hold. Run from backend/.
require('dotenv').config({ quiet: true });
const { Client } = require('pg'); const fs = require('fs');
(async () => {
  const c = new Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  const q = await c.query(`
    SELECT p.id, p.full_name, p.first_name, p.last_name, p.alternate_names,
           json_agg(json_build_object('title', o.title, 'term_start', t.term_start, 'slot', substring(t.source from 'CC_05[0-9][0-9]'),
                    'county', g.name, 'chamber', ch.name) ORDER BY t.term_start) AS terms,
           (p.photo_custom_url IS NULL AND p.photo_origin_url IS NULL
             AND NOT EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = p.id)) AS no_photo
      FROM essentials.office_terms t
      JOIN essentials.politicians p ON p.id = t.politician_id
      JOIN essentials.offices o ON o.id = t.office_id JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
     WHERE t.source ~ 'CC_05(3[7-9]|4[0-5]|47)'
     GROUP BY p.id`);
  await c.end();
  const rows = q.rows;
  fs.writeFileSync(__dirname + '/targets.json', JSON.stringify(rows, null, 1));
  const noc = rows.filter(r => r.terms.some(t => !t.county));
  console.log('people', rows.length, 'no_photo', rows.filter(r => r.no_photo).length, 'term without county in source', noc.length);
  console.log(noc.slice(0, 3).map(r => JSON.stringify(r.terms)).join('\n'));
})();
