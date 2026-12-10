// Monroe County Council: dry run of the weekly job's real write against the database in DATABASE_URL.
//
//   npx tsx scripts/local-record/county-dry-run.ts --dates 2026-05-12,2026-07-28 [--now 2026-12-10]
//
// Always a dry run: runLocalRecordRefresh({ dryRun: true }) opens one transaction for the county and ROLLS IT BACK,
// and the storage upload is a no-op. It runs only the county:18105 row, with `enabled` forced on in memory (cities.json
// is not changed). It refuses while cities.json still lists unverified fields, while names.json still has a member with
// no politicianId, and while the job's term loader (loadCouncilTerms, which skips a term with no term_start) finds no
// term for a member: a run then would place none of that member's votes. Prints the run summary (per-meeting results
// included).
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { parseCityConfigs, productionDeps, runLocalRecordRefresh } from '../../src/lib/localRecord/refresh.js';

const SCOPE = 'county:18105';
const data = (p: string) => new URL(`../../data/local-record/${p}`, import.meta.url);

async function main() {
  const { values } = parseArgs({ options: { dates: { type: 'string' }, now: { type: 'string' } } });
  if (!values.dates) throw new Error('--dates is required (comma-separated meeting dates)');
  const only = values.dates.split(',').map((s) => s.trim());

  const city = parseCityConfigs(JSON.parse(readFileSync(data('cities.json'), 'utf8'))).find((c) => c.scope === SCOPE);
  if (!city) throw new Error(`cities.json has no ${SCOPE} row`);
  if (city.unverified?.length) throw new Error(`cities.json still lists unverified fields: ${city.unverified.join(', ')}`);
  const names = JSON.parse(readFileSync(data(`${city.slug}/names.json`), 'utf8')) as { members: { key: string; politicianId: string | null }[] };
  const missing = names.members.filter((m) => !m.politicianId).map((m) => m.key);
  if (missing.length) throw new Error(`names.json members with no politicianId: ${missing.join(', ')}`);

  const deps = await productionDeps();
  if (!deps.county) throw new Error('productionDeps has no county functions');
  const conn = await deps.connect();
  let seated: Set<string>;
  try {
    seated = new Set((await deps.loadTerms(conn, city)).map((t) => t.politicianId));
  } finally {
    conn.release();
  }
  const unseated = names.members.filter((m) => !seated.has(m.politicianId!)).map((m) => m.key);
  if (unseated.length) {
    throw new Error(
      `no dated term for: ${unseated.join(', ')} (loadCouncilTerms skips a NULL term_start). Land the term-date migration first.`,
    );
  }
  const summary = await runLocalRecordRefresh(
    { dryRun: true, now: values.now ? new Date(`${values.now}T12:00:00Z`) : undefined },
    { ...deps, loadCities: () => [{ ...city, enabled: true }], county: { ...deps.county, only } },
  );
  console.log(JSON.stringify(summary, null, 2));
  console.log('Dry run: the county transaction was rolled back and nothing was uploaded.');
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error((e as Error).message);
    process.exit(1);
  },
);
