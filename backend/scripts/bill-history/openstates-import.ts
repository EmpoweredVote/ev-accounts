/**
 * openstates-import.ts — bill history from the Open States dump (ADR 0010). DRY RUN ONLY (Task 3.1).
 *
 *   npx tsx scripts/bill-history/openstates-import.ts --state WA --extract <dir> \
 *     [--sessions 2017-2018,2019-2020 | before-legiscan] [--dry-run] [--json <out.json>] [--crosscheck <dir>]
 *     [--include-held] [--emit <dir>]
 *
 *   --extract     one state's extract of the monthly dump (scripts/stage5/openstates/extract.py writes
 *                 <work dir>/extracts/<YYYY-MM>/<st>/). Open States' own ids are read from it.
 *   --sessions    Open States session identifiers, comma-separated, or `before-legiscan` (the default):
 *                 the crosswalk's Open States sessions from 2017 that start before the first LegiScan one.
 *   --dry-run     the default. Prints, per session, what the load WOULD write. Writes nothing.
 *   --apply       refused in this task. Task 3.3 adds the writes.
 *   --json        also write the per-session counts and the unmatched people to a file.
 *   --include-held  plan a session the crosswalk gives to LegiScan instead of skipping it. Dry run only: for the
 *                 overlap check (Task 3.2, scripts/bill-history/overlap-check.ts), which compares it with our LegiScan rows.
 *   --emit        write each planned session's rows to <dir>/<identifier>.bills.jsonl and .votes.jsonl (one row per line).
 *   --crosscheck  a datasets-openstates folder (convert.py output): print its bill and roll-call counts
 *                 beside ours. Its numbers are made up and are never written (ADR 0009 § 5); counts only.
 *
 * Reads the database only for the session list of the state and the `openstates` rows of
 * essentials.legislative_politician_id_map (both small). Never reads party. Never calls LegiScan.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { planOpenStatesImport, type SessionPlan } from '../../src/lib/openstates/billHistory.js';

const argv = process.argv.slice(2);
const arg = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const state = arg('--state')?.toUpperCase();
const extract = arg('--extract');
const sessionsArg = arg('--sessions') ?? 'before-legiscan';
if (!state || !/^[A-Z]{2}$/.test(state) || !extract) {
  console.error('usage: --state XX --extract <extract dir> [--sessions <list|before-legiscan>] [--dry-run] [--json <file>] [--crosscheck <dir>]');
  process.exit(2);
}
if (argv.includes('--apply')) {
  console.error('--apply is refused: Task 3.1 is a dry run only. The writes come with Task 3.3 (ADR 0010).');
  process.exit(2);
}

const includeHeld = argv.includes('--include-held');
const emitDir = arg('--emit');

const sessions = sessionsArg === 'before-legiscan' ? 'before-legiscan' as const : sessionsArg.split(',').map((s) => s.trim()).filter(Boolean);
const query = async (sql: string, params: unknown[]) => pool.query(sql, params);

let plans: SessionPlan[];
try {
  plans = await planOpenStatesImport({ state, extractDir: path.resolve(extract), sessions, crosswalk: loadCrosswalk(), query, includeHeld });
} finally {
  await pool.end();
}

/** convert.py's own counts for the same session, from <dir>/<ST>-*\/.openstates.json. */
function crosscheck(dir: string | undefined): Map<string, Record<string, number>> {
  const out = new Map<string, Record<string, number>>();
  if (!dir) return out;
  for (const d of fs.readdirSync(dir).filter((x) => x.startsWith(`${state}-`))) {
    const f = path.join(dir, d, '.openstates.json');
    if (!fs.existsSync(f)) continue;
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    out.set(j.openstates_session, j.counts ?? {});
  }
  return out;
}
const cc = crosscheck(arg('--crosscheck'));

const n = (x: number) => x.toLocaleString('en-US');
console.log(`Open States → bill tables, ${state}, DRY RUN (nothing written). Extract: ${path.resolve(extract)}`);
for (const p of plans) {
  if (p.status === 'skip_held') {
    console.log(`\n${p.identifier}: SKIPPED, already held by LegiScan (${p.reason})`);
    continue;
  }
  const c = p.counts;
  const vs = c.votesSkipped, ss = c.sponsorshipsSkipped;
  console.log(`\n${p.identifier}: ${p.session!.name} → legislative_sessions.external_id ${p.session!.externalId}`);
  console.log(`  bills ${n(c.bills)} · sponsors ${n(c.sponsors)} · cosponsors ${n(c.cosponsors)} · roll calls ${n(c.rollCalls)} · member votes ${n(c.memberVotes)}`);
  console.log(`  people matched ${n(c.matchedPeople)} · unmatched members ${n(c.unmatchedPeople)} (skipped, ADR 0010 § 5)`);
  console.log(`  member votes skipped: not held ${n(vs.not_held)} · name row only ${n(vs.name_only)} · one id on two people ${n(vs.two_people)} · no person id ${n(vs.no_person_id)}`);
  console.log(`  sponsorships skipped: not held ${n(ss.not_held)} · name row only ${n(ss.name_only)} · one id on two people ${n(ss.two_people)} · no person id ${n(ss.no_person_id)} · committee sponsor ${n(ss.organization)}`);
  console.log(`  roll calls left out: no held voter ${n(c.rollCallsNoHeldVoter)} · no bill ${n(c.rollCallsNoBill)} · bill in another session ${n(c.rollCallsOtherSession)} · bills with several primary sponsors ${n(c.billsSeveralPrimaries)}`);
  const x = cc.get(p.identifier);
  if (x) console.log(`  cross-check, convert.py folder: bills ${n(x.bills ?? 0)} · roll calls ${n(x.rollcalls ?? 0)} · member votes ${n(x.member_votes ?? 0)} (every voter, held or not)`);
  const top = p.unmatched.slice(0, 5).map((u) => `${u.name} (${u.reason}, ${u.votes} votes)`).join('; ');
  if (top) console.log(`  most-skipped unmatched: ${top}`);
}

if (emitDir) {
  fs.mkdirSync(emitDir, { recursive: true });
  for (const p of plans.filter((x) => x.status === 'load')) {
    const base = path.join(emitDir, p.identifier);
    fs.writeFileSync(`${base}.bills.jsonl`, p.bills.map((b) => JSON.stringify(b)).join('\n') + '\n');
    fs.writeFileSync(`${base}.votes.jsonl`, p.votes.map((v) => JSON.stringify(v)).join('\n') + '\n');
    console.log(`\nemitted ${base}.bills.jsonl (${n(p.bills.length)}) and .votes.jsonl (${n(p.votes.length)})`);
  }
}

const jsonOut = arg('--json');
if (jsonOut) {
  fs.writeFileSync(jsonOut, JSON.stringify(plans.map((p) => ({
    identifier: p.identifier, status: p.status, reason: p.reason, session: p.session, counts: p.counts, unmatched: p.unmatched,
  })), null, 1));
  console.log(`\nwrote ${jsonOut}`);
}
