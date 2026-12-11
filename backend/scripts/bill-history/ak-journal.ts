/**
 * ak-journal.ts — read Alaska House and Senate Journal windows saved on disk into an `ak-legislature` supplement and its
 * labels file, for legislature-import.ts (ADR 0010 § 4). Reads files only: no network, no database. The parser and its
 * rules are in src/lib/openstates/akJournal.ts (read its header).
 *
 *   npx tsx scripts/bill-history/ak-journal.ts --session 34 --legislature 34 --pages <dir> --work <dir> \
 *     [--labels data/bill-history/ak-journal-labels.tsv] [--report <votes.json>] [--control-drop-name "<file>::<page>::<name>"]
 *
 *   --pages   the folder of saved windows, named <H|S>-<bill>-<yyyy-mm-dd>[-p<page>].html (a second window of a bill-day
 *             starts at a later page). An INDEX.txt there (sha256sum format) must list every window with its sha256.
 *   --work    the folder holding name_overrides.json: writes supplements/AK/<session>.json and <session>.labels.json there.
 *   --report  every roll call read, with its status (ok, or why it is refused), as JSON.
 *   --control-drop-name  control: remove that printed name from the first roll call of that window and page that lists it
 *             (its list no longer has its printed total, so the roll call must be refused).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildAkJournalLabels, buildAkJournalSupplement, parseAkLabelMap, type AkWindow } from '../../src/lib/openstates/akJournal.js';
import { nameOverridesStateSha256, sha256File } from '../../src/lib/openstates/legislatureHistory.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const session = arg('--session'), legislature = Number(arg('--legislature')), pages = arg('--pages'), work = arg('--work');
const labelsFile = arg('--labels') ?? path.resolve(HERE, '../../data/bill-history/ak-journal-labels.tsv');
const control = arg('--control-drop-name');
if (!session || !legislature || !pages || !work) {
  console.error('usage: --session <openstates identifier> --legislature <n> --pages <dir> --work <dir> [--labels <tsv>] [--report <json>] [--control-drop-name <file>::<page>::<name>]');
  process.exit(2);
}
const map = parseAkLabelMap(fs.readFileSync(labelsFile, 'utf8')).filter((r) => r.state === 'AK' && r.session === session);
if (!map.length) { console.error(`no label map rows for AK ${session} in ${labelsFile}`); process.exit(1); }

const NAME = /^(H|S)-([A-Z]+\d+)-(\d{4}-\d{2}-\d{2})(?:-p\d+)?\.html$/;
const files = fs.readdirSync(pages).filter((f) => f.endsWith('.html')).sort();
const odd = files.filter((f) => !NAME.test(f));
if (odd.length) { console.error(`not a window name: ${odd.join(', ')}`); process.exit(1); }
const indexFile = path.join(pages, 'INDEX.txt');
if (!fs.existsSync(indexFile)) { console.error(`${indexFile}: missing (sha256 of every window)`); process.exit(1); }
const index = new Map(fs.readFileSync(indexFile, 'utf8').split('\n').filter(Boolean).map((l) => { const [h, f] = l.trim().split(/\s+/); return [f, h]; }));
const shaBad = files.filter((f) => index.get(f) !== sha256File(path.join(pages, f)));
if (shaBad.length) { console.error(`sha256 differs from INDEX.txt (or unlisted): ${shaBad.join(', ')}`); process.exit(1); }

const windows: AkWindow[] = files.map((f) => {
  const m = f.match(NAME)!;
  return { file: f, chamber: m[1] as 'H' | 'S', bill: m[2], date: m[3], html: fs.readFileSync(path.join(pages, f), 'utf8') };
});
if (control) {
  const [f, page, name] = control.split('::');
  const w = windows.find((x) => x.file === f);
  // The page header precedes its lines; find the first list line naming the member after that page's header.
  const at = w ? w.html.indexOf(`>Page ${page.padStart(4, '0')}</B>`) : -1;
  const re = new RegExp(`(\\n\\s*(?:Yeas|Nays|Excused|Absent):[^\\n]*?)\\b${name.replace(/[.]/g, '\\.')},\\s*`);
  const tail = at >= 0 ? w!.html.slice(at) : '';
  if (!w || at < 0 || !re.test(tail)) { console.error(`CONTROL NOT APPLIED: "${name}," not found in a list line after page ${page} of ${f}`); process.exit(2); }
  w.html = w.html.slice(0, at) + tail.replace(re, '$1');
  console.log(`CONTROL: dropped "${name}" from the first list line naming it after page ${page} of ${f}`);
}
const pageSha = crypto.createHash('sha256');
for (const w of windows) pageSha.update(w.html);
const { supplement, votes } = buildAkJournalSupplement(windows, map, { state: 'AK', session, legislature, fetchedAt: new Date().toISOString().slice(0, 10) });

const dir = path.join(work, 'supplements', 'AK');
fs.mkdirSync(dir, { recursive: true });
const supFile = path.join(dir, `${session}.json`);
fs.writeFileSync(supFile, JSON.stringify(supplement, null, 1));
const labels = buildAkJournalLabels(supplement, map, {
  supplementSha256: sha256File(supFile)!, nameOverridesSha256: sha256File(path.join(work, 'name_overrides.json')),
  extract: `ak-journal.ts: ${windows.length} windows (sha256 ${pageSha.digest('hex')}), label map ${path.basename(labelsFile)} sha256 ${sha256File(labelsFile)}`,
});
// fu6: checked on this state's entries alone (legislatureHistory.ts nameOverridesStaleReason).
labels.name_overrides_state_sha256 = nameOverridesStateSha256(path.join(work, 'name_overrides.json'), supplement.state);
fs.writeFileSync(path.join(dir, `${session}.labels.json`), JSON.stringify(labels, null, 1));

const by = votes.reduce<Record<string, number>>((a, v) => { a[v.status] = (a[v.status] ?? 0) + 1; return a; }, {});
const rollCalls = Object.values(supplement.bills).reduce((a, x) => a + x.length, 0);
console.log(`AK ${session} Journals: ${windows.length} windows, ${new Set(windows.map((w) => `${w.chamber}|${w.bill}|${w.date}`)).size} bill-days, ${votes.length} roll calls`);
console.log(`  status: ${JSON.stringify(by)}`);
console.log(`  supplement: ${Object.keys(supplement.bills).length} bills, ${rollCalls} roll calls -> ${path.relative(process.cwd(), supFile)}`);
console.log(`  labels: ${labels.labels.length} (${labels.labels.filter((l) => l.person_id).length} linked by the map)`);
for (const v of votes.filter((x) => x.status !== 'ok')) console.log(`    ${v.status === 'pair_only' ? 'pair-only (compared, never filled)' : `refused ${v.status}`} ${v.file} p${v.page} ${v.date} ${v.bill} ${v.tally} "${v.caption}"${v.detail ? ` [${v.detail}]` : ''}`);
const rep = arg('--report');
if (rep) { fs.writeFileSync(rep, JSON.stringify(votes, null, 1)); console.log(`wrote ${rep}`); }
