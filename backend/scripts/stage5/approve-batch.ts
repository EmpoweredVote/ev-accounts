/**
 * approve-batch — approve the pending review rows of the named batches (STAGE5 step 7.15).
 *
 *   npx tsx --env-file=.env scripts/stage5/approve-batch.ts <editor uuid> <batch,...> [--skip "Full Name"]...
 *     [--unverifiable-blank "Full Name"]...
 *
 * 🛑 Needs the runner's own "approve", separate from the write's yes. Skip every own-words seat while the
 * topic's blind check has not passed (passed so far: voting-rights, 2026-10-31; gun-policy, 2026-11-04; ranked-choice-voting, 2026-12-22; RULINGS.md "Own-words seats"). Each row goes through resolveResearchReview, so a row with no verified
 * source fails here exactly as it would in the admin queue; it is reported, not forced.
 *
 * --unverifiable-blank names a queued blank whose old sources cannot be verified (OnTheIssues or Wikipedia only, a
 * page that no longer loads, a page with no passage the verifier can tie to the person): it is approved with no
 * source, and the review row's notes record each cited page's verdict (resolveResearchReview,
 * unverifiableBlankNote; ruling 2026-10-31). It replaces writing such a blank by hand. A chair, or a blank queued
 * for any reason but below-threshold, still fails.
 *
 * --hand-checked names a queued row whose one cited page the runner opened and confirmed by hand, when the verifier
 * cannot tie the passage to the person (the name is too far from it on the page). That page is passed as a
 * human-verified source, the same path the admin review page uses, and is stored with the snippet
 * "[Quote checked]". A row citing no page or more than one is refused (handCheckedUrl). Use it only
 * on the runner's own statement that they checked that page (ruling 2026-11-11, Joe White, sc-01), or, on a draft season,
 * for a page the session opened itself and saw the quote on (ruling 2026-12-26; STAGE5.md section 9). The record
 * says "quote checked", not who checked, so the topic's TRAIL must say that Claude opened the page.
 * --hand-quote "Full Name" "exact words" stores those words as the snippet instead of that note, because the profile prints
 * the snippet. Give one unbroken stretch, seen on the page, without a party label.
 *
 * --auto <batch dir>/auto-yes-batch-approve.json (stance-skills project 2, spec 2026-12-12 §5.2) stands in for the
 * runner's "approve" on a DRAFT-season batch, on auto_yes.py's batch-approve check set. Refused, before the database
 * module is even loaded, unless: one batch is named and the log sits in that batch's folder (its name is the batch
 * id); the log passes verifyAutoLog (scripts/lib/autoYes.ts: set, every condition held, no hashed file changed, the
 * switch process.draft-writes-free active); the editor uuid is the automatic writer's own (env EV_AUTO_EDITOR_ID,
 * the service editor row, never a person's); and no --hand-checked or --unverifiable-blank is given (those need a
 * person's statement and stay pending for Chris); and every name in the batch's approve-skip.txt (the own-words
 * seats the log's check found listed) is passed as --skip. Then, before any approval, the draft season is read
 * (assertDraftSeason) and every pending row of the batch must belong to it. The output says
 * `on: auto: batch-approve <sha256 of the log>`; each approved row records the service editor as resolved_by.
 *
 * A batch name is not unique: every topic has its own `ut-01`. Under --auto only the rows of the topic in the batch's
 * research.csv (hashed in the log) are approved. Without --auto, pending rows of two topics need --topic <key>
 * (2026-12-23: a library-books run approved the fossil-fuels row that topic's desk had left pending on purpose).
 *
 * A row is refused (FAIL) when a later row of the same person, topic and season is already approved: approving the old one
 * would put its value back over the newer answer. On 2026-12-31 that happened to three people on same-sex-marriage, whose
 * corrected batch was approved minutes before the batch that had waited for the blind check. Close such a row with
 * close-answered-reviews.ts.
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { handCheckedUrl, unverifiableNote } from './lib.js';
import { refuseWriteInSlimSession } from '../lib/noWriteGuard.js';
import { checkAuto } from '../lib/autoYes.js';
import { assertDraftSeason } from '../lib/stage5Write.js';
import { resolveSeasonTarget } from '../lib/seasonTarget.js';

refuseWriteInSlimSession('approve-batch');

const USAGE = 'usage: approve-batch.ts <editor uuid> <batch,...> [--skip "Full Name"]... [--unverifiable-blank "Full Name"]... [--hand-checked "Full Name" [--hand-quote "Full Name" "exact words"]]... [--topic <key>] [--auto <batch dir>/auto-yes-batch-approve.json]';

export interface ApproveArgs { editor: string; batches: string[]; skip: string[]; unverifiable: string[]; handChecked: string[]; handQuotes?: Record<string, string>; topic?: string; auto?: { recorded: string; log: string } }

/** The pending rows this run may approve: one topic's. See the header: a batch name is shared by topics. */
export function ownTopicRows<R extends { topic_key: string }>(rows: R[], opts: { topic?: string; researchCsv?: string }):
  { ok: true; rows: R[]; left: R[] } | { ok: false; problem: string } {
  let topic = opts.topic;
  if (opts.researchCsv !== undefined) {
    const keys = [...new Set((parse(opts.researchCsv, { columns: true, bom: true, skip_empty_lines: true }) as Record<string, string>[]).map((r) => (r.topic_key ?? '').trim()))];
    if (keys.length !== 1 || !keys[0]) return { ok: false, problem: `research.csv must name one topic, it names ${keys.length ? keys.join(', ') || '(blank)' : 'none'}` };
    if (topic && topic !== keys[0]) return { ok: false, problem: `--topic ${topic} is not the topic of research.csv, ${keys[0]}` };
    topic = keys[0];
  }
  const found = [...new Set(rows.map((r) => r.topic_key))].sort();
  if (!topic && found.length > 1) return { ok: false, problem: `pending rows of ${found.length} topics share this batch name (${found.join(', ')}): name one with --topic <key>` };
  return { ok: true, rows: topic ? rows.filter((r) => r.topic_key === topic) : rows, left: topic ? rows.filter((r) => r.topic_key !== topic) : [] };
}

export interface ReviewRow { id: string; politician_id: string; topic_key: string; season_id: string | null; batch_id: string; proposed_value: string | number | null; created_at: Date }

/** The already approved row that is newer than this one, for the same person, topic and season; null when there is none. */
export function newerApproved<R extends ReviewRow>(row: ReviewRow, approved: R[]): R | null {
  return approved
    .filter((a) => a.id !== row.id && a.politician_id === row.politician_id && a.topic_key === row.topic_key && a.season_id === row.season_id && a.created_at > row.created_at)
    .sort((x, y) => y.created_at.getTime() - x.created_at.getTime())[0] ?? null;
}

/** The arguments, and the whole --auto refusal, with no database. Returns problems (exit 2) or the parsed run. */
export function parseApproveArgs(argv: string[]): { ok: true; args: ApproveArgs } | { ok: false; problems: string[] } {
  const [editor, batches] = argv;
  if (!editor || !batches || editor.startsWith('--') || batches.startsWith('--')) return { ok: false, problems: [USAGE] };
  const listed = (flag: string) => argv.flatMap((a, i) => (a === flag ? [argv[i + 1]] : []));
  const args: ApproveArgs = { editor, batches: batches.split(','), skip: listed('--skip'), unverifiable: listed('--unverifiable-blank'), handChecked: listed('--hand-checked') };
  for (const [i, a] of argv.entries()) {
    if (a !== '--hand-quote') continue;
    const [name, words] = argv.slice(i + 1, i + 3);
    if (!name || !words?.trim() || name.startsWith('--') || words.startsWith('--')) return { ok: false, problems: ['--hand-quote needs a name and the exact words seen on the page'] };
    if (!args.handChecked.includes(name)) return { ok: false, problems: [`--hand-quote ${name} needs --hand-checked for the same name`] };
    if (args.handQuotes?.[name]) return { ok: false, problems: [`--hand-quote names ${name} twice; one unbroken stretch per page`] };
    args.handQuotes = { ...args.handQuotes, [name]: words };
  }
  if (argv.includes('--topic')) {
    const [topic] = listed('--topic');
    if (!topic || topic.startsWith('--')) return { ok: false, problems: ['--topic needs a topic key'] };
    args.topic = topic;
  }
  if (!argv.includes('--auto')) return { ok: true, args };
  const logs = listed('--auto');
  const log = logs[0];
  if (logs.length !== 1 || !log || log.startsWith('--')) return { ok: false, problems: ['--auto needs one path: <batch dir>/auto-yes-batch-approve.json'] };
  const problems: string[] = [];
  if (args.batches.length !== 1) problems.push(`--auto approves one batch, the one its log checked; got ${args.batches.length}`);
  else if (basename(dirname(resolve(log))) !== args.batches[0]) problems.push(`the log ${log} is not in the folder of batch ${args.batches[0]}`);
  if (args.handChecked.length || args.unverifiable.length) problems.push('--hand-checked and --unverifiable-blank need a person\'s statement: they are never used under --auto');
  const r = checkAuto({ logPath: log, sets: ['batch-approve'], baseDir: dirname(resolve(log)), editorId: editor });
  if (!r.ok) problems.push(...r.problems);
  // The log's own-words condition holds only because every own-words seat is in approve-skip.txt (hashed in the log,
  // so the log vouches for its content): each name there must be passed as --skip, or it would be approved here.
  const skipFile = join(dirname(resolve(log)), 'approve-skip.txt');
  if (existsSync(skipFile)) {
    const unskipped = readFileSync(skipFile, 'utf8').split('\n').map((n) => n.trim()).filter((n) => n && !args.skip.includes(n));
    if (unskipped.length) problems.push(`approve-skip.txt names ${unskipped.join('; ')}: pass each as --skip "<name>" (own-words seats stay pending under --auto)`);
  }
  if (problems.length || !r.ok) return { ok: false, problems };
  return { ok: true, args: { ...args, auto: { recorded: r.recorded, log } } };
}

async function main(): Promise<void> {
  const parsed = parseApproveArgs(process.argv.slice(2));
  if (!parsed.ok) {
    console.error(parsed.problems.length === 1 && parsed.problems[0] === USAGE ? USAGE : `--auto refused; nothing approved:\n- ${parsed.problems.join('\n- ')}`);
    process.exit(2);
  }
  const { editor, batches, skip, unverifiable, handChecked, handQuotes, topic, auto } = parsed.args;
  const { pool } = await import('../../src/lib/db.js');
  const { resolveResearchReview } = await import('../../src/lib/researchEvidenceService.js');
  const pending = (await pool.query(
    "SELECT id, politician_id::text AS politician_id, full_name_raw, topic_key, batch_id, proposed_value, created_at, evidence, season_id::text AS season_id FROM inform.stance_research_review WHERE status = 'pending' AND batch_id = ANY($1) ORDER BY batch_id, full_name_raw",
    [batches])).rows;
  const own = ownTopicRows(pending as (ReviewRow & { full_name_raw: string; evidence: any })[], {
    topic, researchCsv: auto ? readFileSync(join(dirname(resolve(auto.log)), 'research.csv'), 'utf8') : undefined });
  if (!own.ok) { console.error(`refused; nothing approved: ${own.problem}`); await pool.end(); process.exit(2); }
  const rows = own.rows;
  for (const r of own.left) console.log(`LEFT (topic ${r.topic_key}, not this run's)`, r.batch_id, r.full_name_raw);
  if (auto) {
    try {
      const season = await resolveSeasonTarget('draft', (q, p) => pool.query(q, p));
      assertDraftSeason(season);
      const other = rows.filter((r) => r.season_id !== season.id);
      if (other.length) throw new Error(`${other.length} pending row(s) of this batch are not in the draft season ${season.number}: ${other.slice(0, 5).map((r) => r.full_name_raw).join('; ')}`);
    } catch (e) {
      console.error(`--auto refused; nothing approved: ${(e as Error).message}`);
      await pool.end(); process.exit(2);
    }
    console.log(`on: ${auto.recorded}`);
  }
  const missing = [...unverifiable, ...handChecked].filter((n) => !rows.some((r) => r.full_name_raw === n));
  if (missing.length) console.log('NOT PENDING in these batches (--unverifiable-blank / --hand-checked):', missing.join('; '));
  let ok = 0, bad = 0;
  const approved: ReviewRow[] = (await pool.query(
    "SELECT id, politician_id::text AS politician_id, topic_key, batch_id, proposed_value, created_at, season_id::text AS season_id FROM inform.stance_research_review WHERE status = 'resolved' AND politician_id = ANY($1::uuid[])",
    [rows.map((r) => r.politician_id).filter(Boolean)])).rows;
  for (const r of rows) {
    if (skip.includes(r.full_name_raw)) { console.log('SKIP', r.full_name_raw); continue; }
    const newer = newerApproved(r, approved);
    if (newer) { bad++; console.log('FAIL', r.batch_id, r.full_name_raw, 'OLDER_ROW', `a later row is approved (batch ${newer.batch_id}, value ${newer.proposed_value}); this one would put ${r.proposed_value} back. Close it with close-answered-reviews.ts`); continue; }
    const note = unverifiable.includes(r.full_name_raw) ? unverifiableNote(r.evidence) : undefined;
    try {
      const hand = handChecked.includes(r.full_name_raw) ? [handCheckedUrl(r.evidence)] : [];
      await resolveResearchReview(r.id, editor, hand, undefined, undefined, undefined, {
        unverifiableBlankNote: note, humanQuotes: hand.length && handQuotes?.[r.full_name_raw] ? [{ url: hand[0], snippet: handQuotes[r.full_name_raw] }] : [] });
      ok++; console.log(note ? 'DONE (no verified source)' : hand.length ? `DONE (hand-checked ${hand[0]})` : 'DONE', r.batch_id, r.full_name_raw);
    }
    catch (e: any) { bad++; console.log('FAIL', r.batch_id, r.full_name_raw, e.code, e.message); }
  }
  console.log(`approved ${ok}, failed ${bad}`);
  await pool.end();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
