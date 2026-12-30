/**
 * official-lines — votes with no LegiScan line, read from saved official pages instead (STAGE5 step 7).
 *
 *   npx tsx --env-file=.env scripts/stage5/official-lines.ts <batch dir>
 *
 * Runs between legiscan-evidence-lines.ts and legiscan_merge.py, only when the batch has an official-records.json
 * (src/lib/officialRecordEvidence.ts; the format is there). Why: a legislature can close its roll-call pages to
 * crawlers (le.utah.gov's robots.txt has barred /DynaBill/svotes.jsp since 2026-11-23) while its journals, which print
 * the same roll calls by name, stay open. The journal is saved once by hand and read here from disk, with no fetch.
 *
 * For each pair in legiscan/needs.json with no line, it takes the person's own line on the same bill, chamber, date and
 * tally; a sponsorship takes the person's line on the saved sponsor list whose record names the same store bill id
 * (`instrument`), such as the bill's introduced text. The line must pass the verifier's own check. The pair then points at the official page, so the merge cites
 * and cross-checks it like any other. A sponsorship left on the bill's own page (sponsor-own-page.json) is offered too, when a
 * saved list names its bill, and a governor's signature takes the line of the saved page that prints the day it was signed. A pair with no such line is left as it was, for no-line.json.
 * A vote older than the datasets on disk (legiscan/unmapped.json) is answered the same way, and leaves that file.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readOfficialRecords } from '../../src/lib/officialRecordPages.js';
import { loadGovernorTerms } from '../../src/lib/governorTerms.js';
import { officialLinesFor, parseOfficialLine, parseSignedLine } from '../../src/lib/officialRecordEvidence.js';
import { officialPerson, takeOfficialLines, takeUnmapped, unlistedHosts, withOwnPages, type Need, type RollCall, type Unmapped } from '../lib/officialLines.js';

const B = resolve(process.argv[2] ?? '');
const file = join(B, 'official-records.json');
if (!process.argv[2] || !existsSync(file)) { console.error('usage: official-lines.ts <batch dir>, which holds official-records.json'); process.exit(2); }
const read = <T>(f: string): T => JSON.parse(readFileSync(join(B, f), 'utf8')) as T;

const records = await readOfficialRecords(file);
if (records.fileProblem) { console.error(records.fileProblem); process.exit(1); }
const bad = [...records.byUrl].flatMap(([u, at]) => at.filter((x) => x.problem).map((x) => `${u}: ${x.problem!.reason}`));
if (bad.length) { console.error(`official-records.json has ${bad.length} record(s) that fail their own check:\n${bad.join('\n')}`); process.exit(1); }

const { pool } = await import('../../src/lib/db.js');
const ids = readFileSync(join(B, 'pids.txt'), 'utf8').split(/\s+/).filter(Boolean);
const { rows } = await pool.query<{ id: string; full_name: string }>(
  'select id, full_name from essentials.politicians where id = any($1::uuid[])', [ids]);
const terms = await loadGovernorTerms((q, p) => pool.query(q, p as unknown[]), ids);
await pool.end();
const all = rows.map((p) => ({ name: p.full_name, lines: officialLinesFor(records, { ...officialPerson(p.id, p.full_name), governorTerms: terms.get(p.id) }) }));
const linesOf = new Map(all.map(({ name, lines }) => [name, lines.flatMap((l) => {
  const parsed = parseOfficialLine(l.line); return parsed ? [{ ...l, parsed }] : [];
})] as const));
// A governor's signature: the line names the bill and the day, and the record names the store's bill id.
const signed = new Map(all.flatMap(({ name, lines }) => lines.flatMap((l) => {
  const g = parseSignedLine(l.line);
  const ins = g && records.byUrl.get(l.url)?.find(({ record: r }) => r.act === 'signed' && r.bill === g.bill && r.date === g.date)?.record.instrument;
  return ins ? [[`${name}|${ins}`, l] as const] : [];
})));

const out = 'legiscan/legiscan-evidence.csv';
const csv = readFileSync(join(B, out), 'utf8');
const topic = read<{ topic: string }>('recipe.json').topic;
const tallies = new Map([...records.byUrl].flatMap(([u, at]) => at.map(({ record: r }) =>
  [`${u}|${r.bill}|${r.chamber}|${r.date}`, r.tally ? `${r.tally.yea}-${r.tally.nay}` : ''] as const)));
const sponsored = new Map([...records.byUrl].flatMap(([u, at]) => at.filter(({ record: r }) => r.act === 'sponsor' && r.instrument)
  .map(({ record: r }) => [`${u}|${r.bill}|${r.chamber}`, r.instrument!] as const)));
const voted = new Map([...records.byUrl].flatMap(([u, at]) => at.filter(({ record: r }) => r.act !== 'sponsor' && r.instrument)
  .map(({ record: r }) => [`${u}|${r.bill}|${r.chamber}|${r.date}`, r.instrument!] as const)));
const ownFile = 'legiscan/sponsor-own-page.json';
const own = existsSync(join(B, ownFile)) ? read<[string, string, string, string][]>(ownFile) : [];
const first = takeOfficialLines(withOwnPages(read<Record<string, Need[]>>('legiscan/needs.json'), own, sponsored),
  read<Record<string, RollCall>>('legiscan/rollcall-map.json'), csv, linesOf, tallies, sponsored, voted, signed);
const old = 'legiscan/unmapped.json';
const second = takeUnmapped(first.needs, existsSync(join(B, old)) ? read<Unmapped[]>(old) : [], linesOf, tallies, voted);
const needs = second.needs; const added = [...first.added, ...second.added]; const left = first.left;
const recipe = read<{ official_host?: string; votes?: string }>('recipe.json');
const missing = added.length ? [] : unlistedHosts(records.byUrl.keys(), recipe.official_host ?? '', recipe.votes ?? 'legiscan-plan');
if (missing.length) {
  console.error(`0 official lines from ${records.byUrl.size} saved page(s), and "official_host" in recipe.json does not name ${missing.join(', ')}: the votes cited there were not looked up. Add it and run step 7 again`);
  process.exit(1);
}
const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
writeFileSync(join(B, out), csv.replace(/\s*$/, '\n') + added.map((a) => [a.name, topic, a.url, a.line, '1'].map(q).join(',') + '\n').join(''));
writeFileSync(join(B, 'legiscan/needs.json'), JSON.stringify(needs, null, 1));
if (second.added.length) writeFileSync(join(B, old), JSON.stringify(second.left, null, 1));
console.log(`official lines ${added.length} from ${records.byUrl.size} saved page(s); pairs still with no line ${left}; votes LegiScan has no roll call for: ${second.added.length} answered, ${second.left.length} still unmapped`);
