// Dry run of one minutes reader's real write against the database in DATABASE_URL: Monroe County Council (the
// default) or any other cities.json row (--scope), whatever reader it names.
//
//   npx tsx scripts/local-record/county-dry-run.ts --dates 2026-05-12,2026-07-28 [--now 2026-12-10]
//   npx tsx scripts/local-record/county-dry-run.ts --all --summary mine.json
//   npx tsx scripts/local-record/county-dry-run.ts --scope <cities.json scope> --all --summary mine.json
//
//   --scope <scope>   the cities.json row to run (default county:18105)
//   --all             every meeting the page lists (instead of --dates), as the weekly job reads them
//   --summary <file>  also write the per-meeting summary (monroeCounty/summary.ts), the same JSON the stand-in run
//                     writes. Compare with the expected one in one command:
//                     npx tsx scripts/local-record/county-summary-compare.ts \
//                       data/local-record/monroe-county-in/expected-summary.json mine.json
//                     (on Apple Silicon or other ARM: expected-summary-arm64.json; the script prints which)
//   --any-node        run on a Node major other than backend/.node-version (refused by default: OCR'd scans read
//                     differently under another Node major, see render-environment.ts). Checked for the readers
//                     that OCR (county, Ellettsville): the BoardDocs reader does no OCR.
//
// Always a dry run: runLocalRecordRefresh({ dryRun: true }) opens one transaction for the county and ROLLS IT BACK,
// and the storage upload is a no-op. It runs only the chosen row, with `enabled` forced on in memory (cities.json
// is not changed). It refuses while cities.json still lists unverified fields, while names.json still has a member with
// no politicianId, and while the job's term loader (loadCouncilTerms, which skips a term with no term_start) finds no
// term for a member: a run then would place none of that member's votes. Prints the run summary (per-meeting results
// included).
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { countySummary } from '../../src/lib/localRecord/monroeCounty/summary.js';
import { checkRenderEnvironment } from './render-environment.js';
import { parseCityConfigs, productionDeps, runLocalRecordRefresh } from '../../src/lib/localRecord/refresh.js';
import { COUNTY_READER } from '../../src/lib/localRecord/monroeCounty/run.js';
import { ELLETTSVILLE_READER } from '../../src/lib/localRecord/ellettsville/run.js';

const data = (p: string) => new URL(`../../data/local-record/${p}`, import.meta.url);

async function main() {
  const { values } = parseArgs({
    options: {
      dates: { type: 'string' }, all: { type: 'boolean' }, now: { type: 'string' }, summary: { type: 'string' }, 'any-node': { type: 'boolean' },
      scope: { type: 'string' },
    },
  });
  const SCOPE = values.scope ?? 'county:18105';
  if (!values.dates && !values.all) throw new Error('--dates (comma-separated meeting dates) or --all is required');
  const only = values.all ? undefined : values.dates!.split(',').map((s) => s.trim());
  const now = values.now ? new Date(`${values.now}T12:00:00Z`) : new Date();

  const city = parseCityConfigs(JSON.parse(readFileSync(data('cities.json'), 'utf8'))).find((c) => c.scope === SCOPE);
  if (!city) throw new Error(`cities.json has no ${SCOPE} row`);
  if (city.reader === COUNTY_READER || city.reader === ELLETTSVILLE_READER) for (const l of checkRenderEnvironment(values['any-node'] ?? false, undefined, undefined, city.slug)) console.error(l);
  if (city.unverified?.length) throw new Error(`cities.json still lists unverified fields: ${city.unverified.join(', ')}`);
  const names = JSON.parse(readFileSync(data(`${city.slug}/names.json`), 'utf8')) as { members: { key: string; politicianId: string | null }[] };
  const missing = names.members.filter((m) => !m.politicianId).map((m) => m.key);
  if (missing.length) throw new Error(`names.json members with no politicianId: ${missing.join(', ')}`);

  const deps = await productionDeps();
  if (!deps.county || !deps.boardDocs || !deps.ellettsville) throw new Error('productionDeps has no county, BoardDocs or Ellettsville functions');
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
    { dryRun: true, now },
    { ...deps, loadCities: () => [{ ...city, enabled: true }], county: { ...deps.county, only }, boardDocs: { ...deps.boardDocs, only }, ellettsville: { ...deps.ellettsville, only } },
  );
  console.log(JSON.stringify(summary, null, 2));
  if (values.summary) {
    const meetings = summary.cities.find((c) => c.scope === SCOPE)?.meetings;
    if (!meetings) throw new Error(`the run summary has no meetings for ${SCOPE}`);
    writeFileSync(values.summary, `${JSON.stringify(countySummary(meetings, { scope: SCOPE, now: now.toISOString().slice(0, 10), producedBy: `dry-run, node ${process.versions.node} ${process.arch}` }), null, 2)}\n`);
    console.log(`wrote summary ${values.summary}`);
  }
  console.log(`Dry run: the ${SCOPE} transaction was rolled back and nothing was uploaded.`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error((e as Error).message);
    process.exit(1);
  },
);
