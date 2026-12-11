/**
 * tx-senate-journal.ts — read the Texas Senate Journal pages saved on disk into a `tx-legislature` supplement and its labels
 * file, for legislature-import.ts (ADR 0010 § 4). Reads files only: no network, no database. The parser and its rules are
 * in src/lib/openstates/txSenateJournal.ts (read its header).
 *
 *   npx tsx scripts/bill-history/tx-senate-journal.ts --session 85 --leg 85R --pages <dir> --files <list> --work <dir> \
 *     [--labels data/bill-history/tx-senate-labels.tsv] [--report <votes.json>] [--control-drop-nay <file>#rv<n>]
 *
 *   --pages   the folder of saved journal pages (<leg>SJ<mm>-<dd>-F[n].HTM).
 *   --files   a text file naming the session's pages, one per line, in order (every sitting: a missing page is a gap).
 *   --work    the folder holding supplements/<ST>/ and name_overrides.json (…/legiscan-cache/openstates): writes
 *             supplements/TX/<session>.json and <session>.labels.json there.
 *   --report  every record vote read, with its status (ok, or why it is refused), as JSON.
 *   --control-drop-nay  control: drop the first printed nay of that vote after parsing (the totals check must refuse it).
 * The roster is every label of the label map for the session; a printed label outside it refuses its vote.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildTxSenateLabels, buildTxSenateSupplement, parseLabelMap, parseTxSenateJournalDay, type JournalDay } from '../../src/lib/openstates/txSenateJournal.js';
import { nameOverridesStateSha256, sha256File } from '../../src/lib/openstates/legislatureHistory.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const session = arg('--session'), leg = arg('--leg'), pages = arg('--pages'), filesList = arg('--files'), work = arg('--work');
const labelsFile = arg('--labels') ?? path.resolve(HERE, '../../data/bill-history/tx-senate-labels.tsv');
const dropNay = arg('--control-drop-nay');
if (!session || !leg || !pages || !filesList || !work) {
  console.error('usage: --session <openstates identifier> --leg <85R> --pages <dir> --files <list> --work <dir> [--labels <tsv>] [--report <json>] [--control-drop-nay <file>#rv<n>]');
  process.exit(2);
}
const baseUrl = `https://journals.senate.texas.gov/SJRNL/${leg}/HTML/`;
const map = parseLabelMap(fs.readFileSync(labelsFile, 'utf8')).filter((r) => r.state === 'TX' && r.session === session && r.chamber === 'S');
if (!map.length) { console.error(`no label map rows for TX ${session} S in ${labelsFile}`); process.exit(1); }

const files = fs.readFileSync(filesList, 'utf8').split('\n').map((x) => x.trim()).filter(Boolean);
const days: JournalDay[] = files.map((f) => parseTxSenateJournalDay(fs.readFileSync(path.join(pages, f), 'utf8'), f));
if (dropNay) {
  const [f, rv] = dropNay.split('#rv');
  const v = days.find((d) => d.file === f)?.votes.find((x) => x.seq === Number(rv));
  if (!v?.lists.Nays?.length) { console.error(`CONTROL NOT APPLIED: ${dropNay} has no printed nay`); process.exit(2); }
  console.log(`CONTROL: dropped nay "${v.lists.Nays[0]}" from ${dropNay} (printed ${v.yea}-${v.nay})`);
  v.lists.Nays = v.lists.Nays.slice(1);
}
const pageSha = crypto.createHash('sha256');
for (const f of files) pageSha.update(fs.readFileSync(path.join(pages, f)));
const { supplement, votes } = buildTxSenateSupplement(days, { roster: map.map((r) => r.label), state: 'TX', session, baseUrl, fetchedAt: new Date().toISOString().slice(0, 10) });

const dir = path.join(work, 'supplements', 'TX');
fs.mkdirSync(dir, { recursive: true });
const supFile = path.join(dir, `${session}.json`);
fs.writeFileSync(supFile, JSON.stringify(supplement, null, 1));
const labels = buildTxSenateLabels(supplement, map, {
  supplementSha256: sha256File(supFile)!, nameOverridesSha256: sha256File(path.join(work, 'name_overrides.json')),
  extract: `tx-senate-journal.ts: ${files.length} pages (sha256 ${pageSha.digest('hex')}), label map ${path.basename(labelsFile)} sha256 ${sha256File(labelsFile)}`,
});
// fu6: checked on this state's entries alone (legislatureHistory.ts nameOverridesStaleReason).
labels.name_overrides_state_sha256 = nameOverridesStateSha256(path.join(work, 'name_overrides.json'), supplement.state);
fs.writeFileSync(path.join(dir, `${session}.labels.json`), JSON.stringify(labels, null, 1));

const by = (k: (v: (typeof votes)[number]) => string) => votes.reduce<Record<string, number>>((a, v) => { a[k(v)] = (a[k(v)] ?? 0) + 1; return a; }, {});
const rollCalls = Object.values(supplement.bills).reduce((a, x) => a + x.length, 0);
console.log(`TX ${session} Senate Journal: ${files.length} pages, ${votes.length} record votes`);
console.log(`  status: ${JSON.stringify(by((v) => v.status))}`);
console.log(`  ayes (ok votes): ${JSON.stringify(by((v) => (v.status === 'ok' ? v.how : 'refused')))}`);
console.log(`  supplement: ${Object.keys(supplement.bills).length} bills, ${rollCalls} roll calls -> ${path.relative(process.cwd(), supFile)}`);
console.log(`  labels: ${labels.labels.length} (${labels.labels.filter((l) => l.person_id).length} linked by the map)`);
for (const v of votes.filter((x) => x.status !== 'ok')) console.log(`    refused ${v.status} ${v.file}#rv${v.seq} ${v.date} ${v.bill ?? '-'} ${v.yea}-${v.nay}: ${v.sentence.slice(0, 90)}${v.detail ? ` [${v.detail}]` : ''}`);
const rep = arg('--report');
if (rep) { fs.writeFileSync(rep, JSON.stringify(votes, null, 1)); console.log(`wrote ${rep}`); }
