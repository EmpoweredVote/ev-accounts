/**
 * va-lis-files.ts — read one session's LIS data files saved on disk (HISTORY.CSV, VOTE.CSV, Members.csv from
 * lis.virginia.gov/data-files) into LIS's record of every vote, as JSON, for the VA copy audits of 2025 onward (new LIS;
 * legacylis has no pages for them). Reads files only: no network, no database. Parser and rules: src/lib/openstates/vaLisFiles.ts.
 *
 *   npx tsx scripts/bill-history/va-lis-files.ts --dir <folder> --out <votes.json> [--control-flip <voteId>::<memberNo>]
 *
 *   --dir   the three files as LIS serves them, plus INDEX.txt (sha256sum format) listing each with its sha256 and a
 *           fetched-at.txt line; the files change as LIS updates a session, so a run names exactly what it read.
 *   --out   { session files' sha256, votes: LisVote[], refused, unreferenced }.
 *   --control-flip  control: turn that member's Y into N (or anything else into Y) on that vote, so its counts no longer
 *           equal the history text's tally; the run must then report the vote with tallyAgrees false.
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildLisVotes } from '../../src/lib/openstates/vaLisFiles.js';
import { sha256File } from '../../src/lib/openstates/legislatureHistory.js';

const argv = process.argv.slice(2);
const arg = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const dir = arg('--dir'), out = arg('--out'), control = arg('--control-flip');
if (!dir || !out) { console.error('usage: --dir <folder with HISTORY.CSV VOTE.CSV Members.csv INDEX.txt> --out <json> [--control-flip <voteId>::<memberNo>]'); process.exit(2); }

const FILES = ['HISTORY.CSV', 'VOTE.CSV', 'Members.csv'];
const indexFile = path.join(dir, 'INDEX.txt');
if (!fs.existsSync(indexFile)) { console.error(`${indexFile}: missing (sha256 of each file)`); process.exit(1); }
const index = new Map(fs.readFileSync(indexFile, 'utf8').split('\n').filter(Boolean).map((l) => { const [h, f] = l.trim().split(/\s+/); return [f, h]; }));
const sha: Record<string, string> = {};
for (const f of FILES) {
  const p = path.join(dir, f);
  if (!fs.existsSync(p)) { console.error(`${p}: missing`); process.exit(1); }
  sha[f] = sha256File(p);
  if (index.get(f) !== sha[f]) { console.error(`${f}: sha256 differs from INDEX.txt (or unlisted)`); process.exit(1); }
}
const read = (f: string) => fs.readFileSync(path.join(dir, f), 'latin1');
let votes = read('VOTE.CSV');
if (control) {
  const [vid, no] = control.split('::');
  const re = new RegExp(`^("${vid}",.*?"${no}",")([A-Z])(")`, 'm');
  const m = votes.match(re);
  if (!m) { console.error(`CONTROL NOT APPLIED: member ${no} not found on vote ${vid}`); process.exit(2); }
  votes = votes.replace(re, `$1${m[2] === 'Y' ? 'N' : 'Y'}$3`);
  console.log(`CONTROL: ${no} on ${vid} ${m[2]} -> ${m[2] === 'Y' ? 'N' : 'Y'}`);
}
const r = buildLisVotes({ history: read('HISTORY.CSV'), votes, members: read('Members.csv') });
const disagree = r.votes.filter((v) => v.tallyAgrees === false);
fs.writeFileSync(out, JSON.stringify({ dir: path.resolve(dir), sha256: sha, ...r }, null, 1));
console.log(`${r.votes.length} LIS votes (vote id + bill + day); ${new Set(r.votes.map((v) => v.voteId)).size} vote ids; `
  + `${r.refused.length} refused; ${r.unreferenced.length} in VOTE.CSV with no history line; `
  + `${disagree.length} whose counts differ from the history text's tally`);
for (const x of r.refused.slice(0, 20)) console.log(`  refused ${x.voteId}: ${x.why}`);
for (const v of disagree.slice(0, 20)) console.log(`  tally differs ${v.voteId} ${v.bill} ${v.date}: "${v.text}" file Y${v.counts.Y} N${v.counts.N}`);
console.log(`wrote ${out}`);
