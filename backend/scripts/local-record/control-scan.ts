/**
 * control-scan.ts — run the weekly control over EVERY confirmed meeting of a city, not the one a run picks, and
 * list each mismatch. Read-only: the connection is set read-only and nothing is uploaded.
 *
 *   npx tsx scripts/local-record/control-scan.ts [--city place:1805860]
 */
import 'dotenv/config';
import { controlCandidates, controlMeeting, productionDeps, readFeeds } from '../../src/lib/localRecord/refresh.js';

async function main() {
  const at = process.argv.indexOf('--city');
  const scope = at > 0 ? process.argv[at + 1] : 'place:1805860';
  const deps = await productionDeps();
  const city = deps.loadCities().find((c) => c.scope === scope);
  if (!city) throw new Error(`cities.json has no city ${scope}`);
  if (city.reader !== 'onboard') throw new Error(`${scope} uses reader ${city.reader}; this scan covers the onboard control only`);
  const conn = await deps.connect();
  try {
    await conn.query('SET default_transaction_read_only = on');
    await conn.query('BEGIN READ ONLY');
    const { items } = await readFeeds(city, new Date(), deps);
    const names = deps.loadNames(city);
    const terms = await deps.loadTerms(conn, city);
    const meetings = await controlCandidates(conn, city);
    let failed = 0;
    for (const m of meetings) {
      const res = await controlMeeting(conn, city, m, deps, names, terms, items);
      if (!res) { console.log(`ok    ${m.meeting_date} ${m.doc_id}`); continue; }
      failed++;
      const d = res.detail as { problems?: string[]; error?: string };
      console.log(`FAIL  ${m.meeting_date} ${m.doc_id}`);
      for (const p of d.problems ?? [d.error ?? JSON.stringify(d)]) console.log(`        ${p}`);
    }
    console.log(`\n${meetings.length} meetings scanned, ${failed} failed.`);
    await conn.query('ROLLBACK');
  } finally {
    conn.release();
  }
  process.exit(0);
}

main().catch((e) => { console.error(e); process.exit(1); });
