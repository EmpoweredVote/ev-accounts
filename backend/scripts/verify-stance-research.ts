/**
 * verify-stance-research.ts — deterministic verification gate for /research-stances.
 *
 * Reads a batch directory's `stances.csv` + `evidence.csv`, fetches each cited
 * URL through the tiered fetch ladder (HTTP → Wayback; src/lib/verificationFetch.ts),
 * and checks every snippet appears verbatim on the page (after normalization) with
 * the politician's name within 500 characters. No LLM in the loop. See
 * .claude/skills/research-stances/README.md and
 * docs/superpowers/specs/2026-04-30-stance-research-verification-design.md.
 *
 *   Dry-run (default): decides every scored row's action bucket — auto-push,
 *     unchanged, review, or re-research — via stancePublishPolicy.decidePublish,
 *     printing the bucket counts and, for re-research rows, the failed-source
 *     URLs to feed a re-research pass.
 *   --apply: pushes auto-push rows through the season-aware writeVerifiedStance
 *     (inform.politician_answers + inform.politician_context) plus
 *     inform.politician_context_evidence, and writes review / below-threshold
 *     rows to inform.stance_research_review. Also writes <dir>/written-<batch>.json
 *     (scripts/lib/writtenLedger.ts) for the rows THIS run wrote, in the shape
 *     scripts/audit-chair-evidence.mjs --check reads — export-written-ledger.ts writes the
 *     same file for a batch's RESOLVED review rows once a person approves them (Task 7). And it
 *     stamps essentials.politicians.last_stances_researched_at for EVERY politician in the batch
 *     (stances.csv, resolved by name/politician_id), not only the ones pushed — a row queued for
 *     review or scored value=null still means the person was researched (C118: a research
 *     timestamp with zero answers is legitimate).
 *
 *   REFRESH (2026-12-01): a row whose value the target season already holds, but whose stored reasoning, sources or
 *     evidence differ, is `refresh` (scripts/lib/stanceRefresh.ts). The dry run writes <dir>/refresh-preview.md;
 *     --apply rewrites the context row and its evidence in one transaction per pair, never the value, after writing
 *     the old content to <dir>/refresh-undo-<batch>.jsonl. A row holding a written position summary or a pending
 *     review row is left `unchanged` and says why. Not queued for review: the batch's yes covers the new wording.
 *     --text-only (2026-12-23): rewrite the reasoning and keep the stored sources and evidence, only when the new text
 *     quotes the same passages as the stored one (stanceRefresh.textOnlyPlan). Use it for a wording pass:
 *     without it, a page that fails to load during the run drops that source from the stored row, or queues the seat.
 *
 *   REVIEW-ALL IS THE DEFAULT. Without --auto-push, a row that passes every check
 *     goes to the review queue with reason `review-all-mode` instead of being
 *     written (ruling 2026-09-22, "nothing auto-publishes"). Until a chair-fit
 *     classifier exists (Plan 2), a person approves every stance, and those
 *     approvals are the labeled set Plan 2 needs. --auto-push is a deliberate
 *     per-run flag; no env var turns it on.
 *
 * Usage:
 *   npx tsx scripts/verify-stance-research.ts --dir data/stance-research/<batch> \
 *     [--threshold 2] [--batch-id <id>] [--apply] [--auto-push] [--re-researched] [--text-only] [--editor-id <uuid>]
 * Requires <dir>/gate-findings.json from scripts/stance-gate.ts, and <dir>/topics.json
 * from scripts/build-stance-topic-bundle.ts: every scored row's ladder must still be the open
 * season's — the same pin AND the same served revision (ADR 0006; a clarifying publish moves the
 * served text without moving the pin) — or the run exits 2 before any write. stances.csv must carry
 * stance-gate's source_urls column: only evidence on a row's own research.csv sources is verified
 * or published (I1).
 * A BLANK (value 0 + blank_reason; spec 2026-10-07-season2-blank-review-design.md) is verified like a
 * chair — its sources are the pages the coder examined. decidePublish writes nothing for a blank that
 * changes nothing voters see, and queues the rest; a blank is never auto-pushed. Before deciding, a
 * blank that would remove a chair voters see is checked against that chair's own cited sources
 * (blank-unexamined-fallback, operator ruling 2026-10-07 Q3): every one that still loads must be among
 * the blank's examined sources, or the row goes back to research.
 * --season open|draft|<uuid> (default open, unchanged): the season the batch is checked against and written to.
 *   `draft` pre-stages a season that has not opened. The bundle must have been built with the same --season
 *   (build-stance-topic-bundle.ts writes <dir>/season.json for a non-open season; a mismatch exits 2). Writes land in
 *   that season only — hidden from voters (SEASON_IS_PUBLISHED) until it opens; the people are not stamped researched.
 * --apply on a DRAFT season (stance-skills project 2, spec 2026-12-12 §5.2) needs what allows it: the runner's
 *   --yes "<words>", or --auto <batch>/auto-yes-<set>.json (auto_yes.py's source-batch log, or the desk's batch-write
 *   log for a Stage 5 batch). --auto is refused, before any database connection, unless the log passes verifyAutoLog
 *   (scripts/lib/autoYes.ts) and --editor-id is the automatic writer's own (env EV_AUTO_EDITOR_ID); and with --yes,
 *   with --auto-push, or on --season open. After the season is read, --auto needs it to be the draft one
 *   (assertDraftSeason), and a draft season named by uuid needs --yes or --auto too. The output prints
 *   `ALLOWED BY: yes "<words>"` or `ALLOWED BY: auto: <set> <sha256 of the log>`. The open season is unchanged.
 * --hand-opened <manifest.json> (ruling 2026-12-24; DRAFT season only, else exit 2): a blank's old-rung sources that a
 *   person opened and saved by hand are taken as examined and never requested (scripts/lib/handOpenedPages.ts). A bad
 *   entry, or a listed address that the batch itself cites, exits 2. Rungs are checked as always.
 * --no-page-requests: ask no web page for anything (scripts/lib/noPageRequests.ts), for a batch whose pages were opened by
 *   hand and may not be opened again. Give it to the rehearsal and to the write. Nothing on a page verifies then.
 * <dir>/closed-pages.json (ruling 2026-12-24; DRAFT season only, else exit 2): a blank's old-rung pages on a site that
 *   refuses us, whose bill text was read instead, are not looked for (scripts/lib/closedPages.ts). They count as not
 *   examined, so the blank still waits for an approval that names it.
 * <dir>/rung-carriers.json (topic-stage5-write.ts, 2026-12-26): what carries each seat's rung. A seat whose rung-carrying
 *   bill or page did not verify is held as re-research (`rung-page-unverified`), even when another page of it verified.
 *   It is not queued. --rung-page-checked "<Full Name>" (repeatable) says a person opened that page: the row goes to
 *   review with the reason `rung-page-checked-by-hand`. A name that is not in the batch exits 2.
 * Exit: 0 ok, 1 --apply finished with row errors, 2 usage / unreadable / refused batch.
 *
 * Idempotent: re-running the same batch is safe. Stance writes are season-aware
 * upserts, each in its own transaction with its snippets; snippets are
 * insert-if-absent. Review-queue rows are upserted per (batch, politician-or-name,
 * topic), and a re-run refreshes only rows still UNDECIDED (pending /
 * unresolved_politician) — a row a person already resolved or rejected is left
 * alone, never reset to pending. A re-research pass REPLACES that (politician, topic) pair's rows
 * in research.csv / evidence.csv — it never appends a second row for a pair (two
 * rows for one pair are refused: stance-gate flags `duplicate-row`, and this script
 * exits 2 before any write) — and then re-runs scripts/stance-gate.ts (which
 * regenerates stances.csv and gate-findings.json together). Appending straight to
 * stances.csv instead would fail the row-count check against gate-findings.json below.
 */
import 'dotenv/config';
import { readFileSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, basename } from 'node:path';
import type { PoolClient } from 'pg';
import { pool } from '../src/lib/db.js';
import { parseStancesCsv, parseEvidenceCsv } from '../src/lib/stanceResearchCsv.js';
import {
  verifyEvidence,
  createPageFetcher,
  warmCongressPages,
  aliasesFrom,
  lastNameOf,
  normTopic,
  stanceKey,
  type StanceRow,
  type EvidenceRow,
  type PoliticianNames,
  type VerifiedRow,
} from '../src/lib/researchVerifier.js';
import { createVerificationFetchSession, fetchRawHtml, htmlToText, isChallengePage, robotsAllows, robotsBarsClaude } from '../src/lib/verificationFetch.js';
import { createHeadingCheck } from '../src/lib/headingAttribution.js';
import { createRevisorAuthorCheck, fetchRawHtml as revisorHtml } from '../src/lib/mnRevisorAuthors.js';
import { markHumanSaved } from '../src/lib/humanSavedCopy.js';
import { loadHumanSavedCopies } from './lib/humanSavedCopies.js';
import { examineOldSources, handOpenedCited, loadHandOpenedPages } from './lib/handOpenedPages.js';
import { isClosedPage, loadClosedPages } from './lib/closedPages.js';
import { refusingBarred } from './lib/barredSites.js';
import { pageRequests } from './lib/noPageRequests.js';
import { withOtrTranscripts } from '../src/lib/otrTranscript.js';
import { createLegiscanRecordFetcher, withLegiscanRecords } from '../src/lib/legiscanEvidence.js';
import { loadGovernorTerms } from '../src/lib/governorTerms.js';
import { loadMemberIds, MN_LRL } from '../src/lib/memberIds.js';
import { readOfficialRecords } from '../src/lib/officialRecordPages.js';
import { legiscanQuery } from '../src/lib/legiscan/client.js';
import {
  buildEvidenceRowsForInsert,
  buildReviewRowForInsert,
  accumulateEvidence,
  upsertReviewRow,
  supersedePublishedReviewRows,
  reviewOptionalColumns,
  writeVerifiedStance,
  ladderMatches,
  blankContextReasoning,
} from '../src/lib/researchEvidenceService.js';
import {
  OPEN_SEASON_ANSWER_SQL, ANSWERS_IN_SEASON_SQL, DISPLAYED_VALUES_SQL, servedRevisionLateral,
} from '../src/lib/seasonService.js';
import {
  resolveSeasonTarget, seasonSpecFromArgv, assertBundleSeason, SeasonTargetError, type SeasonTarget,
} from './lib/seasonTarget.js';
import { rungProven, type RungCarrier } from './lib/stage5RungCheck.js';
import { flags as readFlags } from './lib/cliEnv.js';
import { decidePublish, type Decision, type StoredContextState } from './lib/stancePublishPolicy.js';
import { planRefresh, textOnlyPlan, applyRefresh, isWrittenSummary, type RefreshPlan, type StoredEvidence } from './lib/stanceRefresh.js';
import { GATE_CHECK_IDS, checkBlankExaminedFallback, type GateFinding } from './lib/stanceGate.js';
import { buildLedgerFile, politicianIdsInBatch, type LedgerRow } from './lib/writtenLedger.js';
import { refuseWriteInSlimSession } from './lib/noWriteGuard.js';
import { applyAllowance } from './lib/autoYes.js';
import { assertDraftSeason } from './lib/stage5Write.js';

// ---------------------------------------------------------------- args
function flag(name: string): boolean {
  return process.argv.includes(name);
}
function opt(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i !== -1 && i + 1 < process.argv.length ? process.argv[i + 1] : def;
}

const DIR = opt('--dir');
if (!DIR) {
  console.error('ERROR: --dir <batch directory> is required');
  process.exit(2);
}
// R2: a refused run (any exit-2 path below) must not leave a PREVIOUS run's report sitting in the
// batch directory — someone reading publish-report.json after a refusal would otherwise see a
// stale, unrelated result and mistake it for this run's outcome. Removed right after --dir is
// known, before any other validation can exit; prints only when there was something to remove.
const stalePublishReportPath = join(DIR, 'publish-report.json');
if (existsSync(stalePublishReportPath)) {
  rmSync(stalePublishReportPath, { force: true });
  console.log('removed stale publish-report.json');
}
// Default 1 verified source (cheap mode — avoids a re-research wave). Override
// with --threshold or the RESEARCH_STANCES_THRESHOLD env var.
const rawThreshold = opt('--threshold', process.env.RESEARCH_STANCES_THRESHOLD ?? '1');
const THRESHOLD = Number(rawThreshold);
if (!Number.isInteger(THRESHOLD) || THRESHOLD < 1) {
  // An unvalidated NaN/0 threshold is not a strict setting — `verifiedSourceCount < THRESHOLD`
  // is false for every row, so a bad --threshold silently AUTO-PUSHES rows no page verified.
  console.error(`ERROR: --threshold (or RESEARCH_STANCES_THRESHOLD) must be an integer >= 1, got ${JSON.stringify(rawThreshold)}`);
  process.exit(2);
}
// --season <open|draft|uuid>, default open (unchanged). A draft season's rows are written with that
// season's id and are hidden from voters until it opens (SEASON_IS_PUBLISHED on every voter read).
let SEASON_SPEC: string;
try { SEASON_SPEC = seasonSpecFromArgv(process.argv); } catch (e) { console.error(`ERROR: ${(e as Error).message}`); process.exit(2); }
const BATCH_ID = opt('--batch-id', basename(DIR.replace(/\/+$/, '')))!;
const APPLY = flag('--apply');
if (APPLY) refuseWriteInSlimSession('verify-stance-research --apply');
// Review-all unless the operator opts in, per run (ruling 2026-09-22). Deliberately argv-only:
// an env var would let a scheduled run inherit unattended publishing nobody chose for it.
const AUTO_PUSH = flag('--auto-push');
// Stamps re_research_attempted on queued rows that are actually below-threshold re-research
// attempts — not on every queued row (R7; see the queued-rows loop below).
const RE_RESEARCHED = flag('--re-researched');
// Reword stored reasoning only: a row whose sources or evidence would change, or that would be queued, is left alone.
const TEXT_ONLY = flag('--text-only');
if (TEXT_ONLY && AUTO_PUSH) { console.error('ERROR: --text-only never publishes a seat; drop --auto-push'); process.exit(2); }

// Ask no web page for anything (scripts/lib/noPageRequests.ts): the cited pages were opened by hand and stay closed.
const NO_PAGE_REQUESTS = flag('--no-page-requests');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EDITOR_ID = opt('--editor-id', process.env.EV_EDITOR_ID) ?? null;
if (EDITOR_ID && !UUID_RE.test(EDITOR_ID)) {
  // Catches `--editor-id --apply` (opt() greedily takes the next argv token as the value, so
  // EDITOR_ID becomes the literal string "--apply") before it can reach a query as a bad param.
  console.error(`ERROR: --editor-id must be a uuid, got ${JSON.stringify(EDITOR_ID)}`);
  process.exit(2);
}
if (APPLY && !EDITOR_ID) {
  console.error('ERROR: --apply needs --editor-id <admin user uuid> (or EV_EDITOR_ID) — a stance nobody authored is a row nobody can be asked about');
  process.exit(2);
}
// What allows --apply on a draft season: --yes "<words>" or --auto <log> (spec 2026-12-12 §5.2). Decided here, from
// the arguments and the log alone, before any database connection; the season itself is checked once it is read.
const ALLOWANCE = applyAllowance({
  apply: APPLY, seasonSpec: SEASON_SPEC, autoPush: AUTO_PUSH, dir: DIR, editorId: EDITOR_ID,
  auto: flag('--auto') ? (opt('--auto') ?? '') : undefined, yes: flag('--yes') ? (opt('--yes') ?? '') : undefined,
});
if (!ALLOWANCE.ok) {
  console.error(`ERROR: refused; nothing written:\n- ${ALLOWANCE.problems.join('\n- ')}`);
  process.exit(2);
}
if (ALLOWANCE.recorded) console.log(`ALLOWED BY: ${ALLOWANCE.recorded}`);
const gatePath = join(DIR, 'gate-findings.json');
if (!existsSync(gatePath)) {
  console.error(`ERROR: ${gatePath} not found — run scripts/stance-gate.ts --dir ${DIR} first`);
  process.exit(2);
}
const topicsPath = join(DIR, 'topics.json');
if (!existsSync(topicsPath)) {
  console.error(`ERROR: ${topicsPath} not found — it records the ladder revisions this batch was researched against; rebuild it with scripts/build-stance-topic-bundle.ts`);
  process.exit(2);
}

// Old source pages a person opened by hand (draft blanks only); the season's status is checked once it is read.
let handOpened: ReturnType<typeof loadHandOpenedPages> = new Map();
if (flag('--hand-opened')) {
  if (SEASON_SPEC === 'open') { console.error('ERROR: --hand-opened is for blanks in a draft season only'); process.exit(2); }
  try { handOpened = loadHandOpenedPages(opt('--hand-opened') ?? ''); } catch (e) { console.error(`ERROR: ${(e as Error).message}`); process.exit(2); }
}

// Old source pages on a site that refuses us, whose bill text was read instead (<dir>/closed-pages.json; draft blanks only).
let closedPages: ReturnType<typeof loadClosedPages>;
try { closedPages = loadClosedPages(DIR); } catch (e) { console.error(`ERROR: ${(e as Error).message}`); process.exit(2); }
if (closedPages.size && SEASON_SPEC === 'open') { console.error('ERROR: closed-pages.json is for blanks in a draft season only'); process.exit(2); }

// ---------------------------------------------------------------- load CSVs
const stancesPath = join(DIR, 'stances.csv');
const evidencePath = join(DIR, 'evidence.csv');
if (!existsSync(stancesPath)) {
  console.error(`ERROR: ${stancesPath} not found`);
  process.exit(2);
}
let allStances: StanceRow[];
try {
  allStances = parseStancesCsv(readFileSync(stancesPath, 'utf8'));
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`ERROR: ${stancesPath} is not valid CSV: ${msg}`);
  process.exit(2);
}
let evidenceRows: EvidenceRow[] = [];
if (existsSync(evidencePath)) {
  try {
    evidenceRows = parseEvidenceCsv(readFileSync(evidencePath, 'utf8'));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`ERROR: ${evidencePath} is not valid CSV: ${msg}`);
    process.exit(2);
  }
}

// I1 (final review 2026-09-24): the verifier verifies only evidence on a row's OWN sources, which
// stance-gate now writes into stances.csv. A stances.csv without the column was written by an older
// gate and would let an evidence URL the row never cited verify and be published — refuse it.
if (allStances.some((s) => s.source_urls === undefined)) {
  console.error(`ERROR: ${stancesPath} has no source_urls column — it was written by an older stance-gate. Re-run scripts/stance-gate.ts --dir ${DIR}`);
  process.exit(2);
}

{
  const cited = handOpenedCited(handOpened, [...allStances.flatMap((s) => s.source_urls ?? []), ...evidenceRows.map((e) => e.source_url)]);
  if (cited.length) { console.error(`ERROR: --hand-opened lists address(es) this batch cites, which would be requested: ${cited.join(' ')}`); process.exit(2); }
}

// value=null rows are an explicit "insufficient evidence" signal: skip verification,
// drop in normal mode (never pushed, never queued). A blank (value 0) is NOT one of these: it is a
// finding that no chair fits, verified and decided like a chair.
const nullRows = allStances.filter((s) => s.value === null);
const stanceRows = allStances.filter((s) => s.value !== null);

// ---------------------------------------------------------------- load gate findings (D3)
// gate-findings.json and stances.csv are written together by stance-gate.ts, from the same
// research.csv. A row-count mismatch means gate-findings.json describes a different batch
// than the one being verified here — a verdict from that is a blind detector, not a clean one.
// A severity or check_id the gate never writes is refused, not trusted: a hand-edited
// "severity": "critical" would otherwise not count as high, and an unknown check_id would be
// carried into decidePublish as if the gate had meant it.
const CHECK_IDS: ReadonlySet<string> = new Set(GATE_CHECK_IDS);
function isFindingShape(f: unknown): f is GateFinding {
  if (typeof f !== 'object' || f === null) return false;
  const r = f as Record<string, unknown>;
  return typeof r.full_name === 'string' && typeof r.topic_key === 'string'
    && typeof r.check_id === 'string' && CHECK_IDS.has(r.check_id)
    && (r.severity === 'high' || r.severity === 'medium');
}

let gateFileRaw: unknown;
try {
  gateFileRaw = JSON.parse(readFileSync(gatePath, 'utf8'));
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`ERROR: ${gatePath} is not valid JSON: ${msg}`);
  process.exit(2);
}
// M5: a malformed-but-parseable file (a non-object top level, a missing .summary, or a finding
// missing a required field) used to reach a property access on `undefined`/`null` further down
// and crash with an uncaught TypeError (exit 1) instead of the deliberate "usage/unreadable"
// exit 2 this script uses everywhere else. Validate the whole shape up front instead.
if (typeof gateFileRaw !== 'object' || gateFileRaw === null || Array.isArray(gateFileRaw)) {
  console.error(`ERROR: ${gatePath} is not valid JSON: expected a top-level object`);
  process.exit(2);
}
const gateFileCandidate = gateFileRaw as { findings?: unknown; summary?: unknown };
if (!Array.isArray(gateFileCandidate.findings) || !gateFileCandidate.findings.every(isFindingShape)) {
  console.error(`ERROR: ${gatePath} is not valid JSON: .findings must be an array of findings with string full_name/topic_key, severity high|medium, and a check_id stance-gate emits`);
  process.exit(2);
}
const findings = gateFileCandidate.findings as GateFinding[];
const summary = gateFileCandidate.summary as { rows?: unknown } | undefined;
if (!summary || typeof summary.rows !== 'number') {
  console.error(`ERROR: ${gatePath} is not valid JSON: .summary.rows must be a number`);
  process.exit(2);
}
if (summary.rows !== allStances.length) {
  console.error(
    `ERROR: gate-findings.json covers ${summary.rows} rows but stances.csv has ${allStances.length} — re-run scripts/stance-gate.ts`,
  );
  process.exit(2);
}
// Keyed through the gate's own normalizer (stanceKey): findings carry research.csv's spelling,
// stances.csv carries the bundle's canonical one, and the two must meet.
const gateByKey = new Map<string, GateFinding[]>();
for (const f of findings) {
  const k = stanceKey(f.full_name, f.topic_key);
  gateByKey.set(k, [...(gateByKey.get(k) ?? []), f]);
}

// ---------------------------------------------------------------- load the bundle's ladders (I7)
// topics.json is the exact question set the researcher scored against: each topic's pinned
// topic_revision_id at the moment build-stance-topic-bundle.ts ran. Checked against the open
// season's CURRENT pin below.
let bundleTopicsRaw: unknown;
try {
  bundleTopicsRaw = JSON.parse(readFileSync(topicsPath, 'utf8'));
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`ERROR: ${topicsPath} is not valid JSON: ${msg}`);
  process.exit(2);
}
type BundleLadder = { topic_key: string; topic_revision_id: string; served_revision_id: string };
const isBundleTopic = (t: unknown): t is BundleLadder =>
  typeof t === 'object' && t !== null
  && typeof (t as Record<string, unknown>).topic_key === 'string'
  && typeof (t as Record<string, unknown>).topic_revision_id === 'string'
  && typeof (t as Record<string, unknown>).served_revision_id === 'string';
if (!Array.isArray(bundleTopicsRaw) || bundleTopicsRaw.length === 0 || !bundleTopicsRaw.every(isBundleTopic)) {
  // C1: a bundle with no served_revision_id was built before 2026-09-24 and printed the PIN's rung
  // text, which on 13 of 60 topics is not what voters read. Its research was judged against the
  // wrong sentence; refuse it rather than guess.
  console.error(`ERROR: ${topicsPath} is not valid: expected a non-empty array of topics with string topic_key/topic_revision_id/served_revision_id `
    + '(a bundle without served_revision_id showed the pin\'s text, not the served text — rebuild it with scripts/build-stance-topic-bundle.ts and re-research)');
  process.exit(2);
}
const bundleTopics = bundleTopicsRaw as BundleLadder[];
const bundleRevisionByKey = new Map(bundleTopics.map((t) => [normTopic(t.topic_key), t.topic_revision_id]));
const bundleServedByKey = new Map(bundleTopics.map((t) => [normTopic(t.topic_key), t.served_revision_id]));

// ---------------------------------------------------------------- editor pre-flight (M4)
// A uuid that names nobody fails the editor_id FK on the FIRST stance write — after every page
// has been fetched, and (before transactions) after the answer row. Refuse it before anything.
if (APPLY) {
  const { rows: editor } = await pool.query(`SELECT 1 FROM public.users WHERE id = $1`, [EDITOR_ID]);
  if (editor.length === 0) {
    console.error(`ERROR: --editor-id ${EDITOR_ID} is not a user in public.users — refusing to write stances nobody can be asked about`);
    await pool.end();
    process.exit(2);
  }
}

// ---------------------------------------------------------------- resolve politicians + topics
// D1: resolve by the bundle's politician_id first. full_name is not unique here — duplicate
// discovery stubs and namesakes are real (e.g. three "Rachael Himsel" records existed until
// 2026-09-22) — so a name-only join can silently write a stance onto the wrong person.
// Every CSV name, not just scored rows: resolution here also feeds the batch's research-timestamp
// stamp set below (C118), which covers a value=null ("insufficient evidence") row too — a
// politician with no stance this batch was still researched.
const csvNames = [...new Set(allStances.map((s) => s.full_name))];
const idsByName = new Map<string, Set<string>>();
for (const s of allStances) {
  if (!s.politician_id) continue;
  const set = idsByName.get(s.full_name) ?? new Set<string>();
  set.add(s.politician_id);
  idsByName.set(s.full_name, set);
}
const idsToLookUp = [...new Set([...idsByName.values()].flatMap((set) => [...set]))];
// Only well-formed ids are asked for, so a malformed one in the CSV cannot throw a uuid cast error. Compare as
// uuid, not text: `id::text = ANY(...)` cannot use the primary key and read the whole index per call.
const uuidsToLookUp = idsToLookUp.filter((id) => UUID_RE.test(id));
const { rows: idRows } = uuidsToLookUp.length
  ? await pool.query<{ id: string; full_name: string; alternate_names: string[] | null }>(
      `SELECT id::text AS id, full_name, alternate_names FROM essentials.politicians WHERE id = ANY($1::uuid[])`,
      [uuidsToLookUp],
    )
  : { rows: [] };
const polById = new Map(idRows.map((p) => [p.id, p]));

const namesNeedingFallback = csvNames.filter((n) => (idsByName.get(n)?.size ?? 0) === 0);
const { rows: nameRows } = namesNeedingFallback.length
  ? await pool.query<{ id: string; full_name: string; alternate_names: string[] | null }>(
      `SELECT id::text AS id, full_name, alternate_names FROM essentials.politicians
       WHERE lower(full_name) = ANY(SELECT lower(n) FROM unnest($1::text[]) AS n)`,
      [namesNeedingFallback],
    )
  : { rows: [] };
const nameMatchesByLower = new Map<string, { id: string; full_name: string }[]>();
for (const p of nameRows) {
  const k = p.full_name.toLowerCase();
  nameMatchesByLower.set(k, [...(nameMatchesByLower.get(k) ?? []), p]);
}


const politicianNames: PoliticianNames = {};
const idByName = new Map<string, string | null>(); // csv name -> politician_id (or null if unmatched)
for (const name of csvNames) {
  const ids = idsByName.get(name);
  let resolved: { id: string; full_name: string; alternate_names?: string[] | null } | null = null;
  if (ids && ids.size === 1) {
    const [id] = ids;
    const p = polById.get(id);
    if (p) {
      resolved = p;
    } else {
      console.warn(`WARN: ${name} carries politician_id ${id}, which is not in essentials.politicians — unresolved`);
    }
  } else if (ids && ids.size > 1) {
    console.warn(`WARN: ${name} carries ${ids.size} distinct politician_ids in this batch (${[...ids].join(', ')}) — unresolved`);
  } else {
    const matches = nameMatchesByLower.get(name.toLowerCase()) ?? [];
    if (matches.length === 1) {
      resolved = matches[0];
    } else if (matches.length > 1) {
      console.warn(`WARN: ${name} matches ${matches.length} politicians by name — unresolved (carries no politician_id to disambiguate)`);
    }
  }
  const canonical = resolved?.full_name ?? name;
  // A page that prints this person's ballot name rather than the record's spelling is still about
  // this person: aliasesFrom keeps the multi-token ones, which checkNameProximity accepts as full
  // names. An unresolved row has no alternate names to offer.
  politicianNames[name] = {
    fullName: canonical,
    lastName: lastNameOf(canonical),
    aliases: aliasesFrom(resolved?.alternate_names),
  };
  idByName.set(name, resolved?.id ?? null);
}
// A governor's signature on a LegiScan bill page is checked against their dated terms as governor.
const governorTerms = await loadGovernorTerms((q, p) => pool.query(q, p),
  [...idByName.values()].filter((id): id is string => id !== null));
for (const [name, id] of idByName) {
  const terms = id ? governorTerms.get(id) : undefined;
  if (terms?.length) politicianNames[name].governorTerms = terms;
}
// Legislators' own member ids (CA_0401): the Revisor author check compares ids, not names, when one is held.
const memberIds = await loadMemberIds((q, p) => pool.query(q, p),
  [...idByName.values()].filter((id): id is string => id !== null), [MN_LRL]);
for (const [name, id] of idByName) {
  const ids = id ? memberIds.get(id) : undefined;
  if (ids) politicianNames[name].memberIds = ids;
}

// 🔴 The open season's question set — not is_live. A stance can only be written to a
// question the open season asks; is_live and the season's set disagreed on 2026-09-22.
// served_revision_id: the revision whose text voters read now (ADR 0006, servedRevisionLateral).
// LEFT lateral: a pin with no served revision still counts as asked, and reads as drift below.
let season: SeasonTarget;
try {
  season = await resolveSeasonTarget(SEASON_SPEC, (q, p) => pool.query(q, p));
  assertBundleSeason(DIR, season); // a draft bundle is never checked against the open season, or the reverse
  if (ALLOWANCE.auto) { // --auto writes the draft season only
    try { assertDraftSeason(season); } catch (e) { throw new SeasonTargetError(`--auto: ${(e as Error).message}`); }
  }
  if (closedPages.size) {
    try { assertDraftSeason(season); } catch (e) { throw new SeasonTargetError(`closed-pages.json: ${(e as Error).message}`); }
  }
  if (handOpened.size) {
    try { assertDraftSeason(season); } catch (e) { throw new SeasonTargetError(`--hand-opened: ${(e as Error).message}`); }
  }
  if (APPLY && season.status === 'draft' && !ALLOWANCE.recorded) {
    throw new SeasonTargetError(`season ${season.number} is a draft: --apply needs the runner's --yes "<words>" or --auto <auto_yes.py log>; nothing written`);
  }
} catch (e) {
  if (!(e instanceof SeasonTargetError)) throw e;
  console.error(`ERROR: ${e.message}`);
  await pool.end();
  process.exit(2);
}
const NAMED_SEASON = season.status !== 'open'; // false = the open season, through the original statements
// A DRAFT season's pin may be an approved, not-yet-published revision: it is the served text (ADR 0006).
const servedOpts = season.status === 'draft' ? { includeApprovedWhen: 'true' } : {};
const { rows: topicRows } = await pool.query<{
  topic_id: string; topic_key: string; topic_revision_id: string; served_revision_id: string | null; season_id: string;
}>(
  `SELECT t.id AS topic_id, t.topic_key, sq.topic_revision_id::text AS topic_revision_id,
          eff.id::text AS served_revision_id, sq.season_id::text AS season_id
     FROM inform.season_questions sq
     JOIN inform.seasons s ON s.id = sq.season_id AND s.id = $1::uuid
     JOIN inform.compass_topics t ON t.id = sq.topic_id
     LEFT JOIN ${servedRevisionLateral('sq.topic_revision_id', 'eff', servedOpts)} ON true`,
  [season.id],
);
const topicIdByKey = new Map(topicRows.map((t) => [normTopic(t.topic_key), t.topic_id]));
const openRevisionByKey = new Map(topicRows.map((t) => [normTopic(t.topic_key), t.topic_revision_id]));
const openServedByKey = new Map(topicRows.map((t) => [normTopic(t.topic_key), t.served_revision_id]));
if (topicRows.length === 0) {
  console.error(`ERROR: no ${season.status} season (or it asks no questions) — nothing can be verified against a pin or written; open a season first`);
  await pool.end();
  process.exit(2);
}
// One open season (seasons_one_open), so every row carries the same season_id. Stored on each
// queued row with the bundle's revision (CA_0264), so approval can refuse a row re-pinned later.
const openSeasonId = topicRows[0].season_id; // the TARGET season's id (the open season unless --season says otherwise)
if (NAMED_SEASON) console.log(`season: ${season.name} (${season.id}) [${season.status}] — writes go to this season only; voters see none of it until it opens`);

// ---------------------------------------------------------------- the ladder must still be the pin (I7)
// A value is an answer to one ladder's wording. If the open season re-pinned a topic (or dropped
// it) after the bundle was built, the researcher scored against a sentence the stored answer
// would not be an answer to. Checked for every scored row's topic that the bundle holds (a topic
// the bundle lacks is already a gate-high `topic-not-in-season`), before any fetch or write.
// C1: BOTH ids are compared. The pin catches a re-pin or a dropped topic; the served id catches a
// clarifying publish mid-batch, which changes the words voters read without moving the pin.
const ladderChanged = [...new Set(stanceRows.map((s) => normTopic(s.topic_key)))]
  .filter((k) => bundleRevisionByKey.has(k) && !ladderMatches(
    { pin: bundleRevisionByKey.get(k) ?? null, served: bundleServedByKey.get(k) ?? null },
    { pin: openRevisionByKey.get(k) ?? null, served: openServedByKey.get(k) ?? null }))
  .sort();
if (ladderChanged.length) {
  console.error(`ERROR: the ladder changed since the bundle was built — rebuild the bundle and re-research these topics: ${ladderChanged
    .map((k) => `${k} (bundle pin ${bundleRevisionByKey.get(k)} served ${bundleServedByKey.get(k)}, `
      + `open season ${openRevisionByKey.has(k) ? `pin ${openRevisionByKey.get(k)} served ${openServedByKey.get(k) ?? 'none'}` : 'no longer asks it'})`).join('; ')}`);
  await pool.end();
  process.exit(2);
}

// ---------------------------------------------------------------- one row per pair (C1)
// Two rows proposing a value for one (politician, topic) pair verify each other's snippets and
// both reach decidePublish. stance-gate flags them `duplicate-row` (high); this is the verifier's
// own refusal, so a stale or hand-edited gate-findings.json cannot let one through. Keyed by the
// resolved (politician_id, topic_id) where there is one — two spellings of one person are one
// person — else by the normalized name + topic. Checked over every scored row (the same set
// `decided` is built from below) before any page is fetched, and before any write.
const pairKey = (s: StanceRow): string => {
  const pid = idByName.get(s.full_name) ?? null;
  if (!pid) return `name:${stanceKey(s.full_name, s.topic_key)}`;
  return `id:${pid}\u0000${topicIdByKey.get(normTopic(s.topic_key)) ?? `key:${normTopic(s.topic_key)}`}`;
};
const rowsByPair = new Map<string, StanceRow[]>();
for (const s of stanceRows) rowsByPair.set(pairKey(s), [...(rowsByPair.get(pairKey(s)) ?? []), s]);
const duplicatePairs = [...rowsByPair.values()].filter((rs) => rs.length > 1);
if (duplicatePairs.length) {
  console.error('ERROR: more than one scored row for one (politician, topic) pair — refusing to decide or write any of them. '
    + 'A re-research pass must REPLACE the pair\'s rows in research.csv/evidence.csv, never append; fix and re-run stance-gate.ts: '
    + duplicatePairs.map((rs) => `${rs.map((s) => `${s.full_name}/${s.topic_key}=${s.value}`).join(' + ')}`).join('; '));
  await pool.end();
  process.exit(2);
}

{
  const known = new Set(stanceRows.map((s) => s.full_name));
  const strange = process.argv.flatMap((a, i) => (a === '--rung-page-checked' ? [process.argv[i + 1]] : [])).filter((n) => !known.has(n));
  if (strange.length) { console.error(`ERROR: --rung-page-checked names nobody with a scored row in this batch: ${strange.join(', ')}`); await pool.end(); process.exit(2); }
}

// ---------------------------------------------------------------- verify
// Tiered fetch ladder (HTTP → Wayback). No LLM in the loop.
// A cited web.archive.org copy waits out the archive's request limit instead of reading as a broken link. When the
// archive refuses us outright, ARCHIVE_CLOSED=1 asks it for nothing: those rows come out unread (RE-RESEARCH).
const fetchSession = createVerificationFetchSession({
  liveRetryWaitsMs: [15_000, 30_000, 60_000], archiveRetryWaitsMs: [30_000, 60_000, 120_000], archiveClosed: process.env.ARCHIVE_CLOSED === '1',
});
const pages = pageRequests(NO_PAGE_REQUESTS);
// On the Record meeting pages are a JS SPA with no transcript in the HTML: resolve them through
// the OTR transcript API instead (src/lib/otrTranscript.ts). Everything else takes the tiered ladder.
// LegiScan bill and roll-call pages sit behind a bot challenge: resolve them through the LegiScan
// API instead (src/lib/legiscanEvidence.ts), every call counted against the monthly cap.
const legiscanKey = process.env.LEGISCAN_API_KEY ?? '';
const fetcher = withLegiscanRecords(
  withOtrTranscripts(createPageFetcher(refusingBarred(pages.guard(fetchSession.fetch)))),
  createLegiscanRecordFetcher(async (op, params) => {
    if (!legiscanKey) throw new Error('LEGISCAN_API_KEY is not set');
    return legiscanQuery(legiscanKey, op, params);
  }),
);
// URLs the batch declares as the person's own site (sources.json source_kind 'own-site'): attribution
// there is by ownership, so the surname-proximity test is waived for them (ruling 2026-10-08).
const ownSiteUrls = new Set<string>();
try {
  const manifest = JSON.parse(readFileSync(join(DIR, 'sources.json'), 'utf8')) as { sources?: { url: string; source_kind?: string }[] };
  for (const src of manifest.sources ?? []) if (src.source_kind === 'own-site') ownSiteUrls.add(src.url);
} catch { /* no manifest: nothing is waived */ }
// Saved official vote and sponsor lists (src/lib/officialRecordEvidence.ts): --official-records <file>, or
// <dir>/official-records.json. Saved pages only, never the live site. With no file, every official line is refused.
const officialArg = process.argv.indexOf('--official-records');
const officialPath = officialArg !== -1 ? process.argv[officialArg + 1] : join(DIR, 'official-records.json');
if (officialArg !== -1 && (!officialPath || !existsSync(officialPath))) { console.error(`ERROR: --official-records file not found: ${officialPath}`); process.exit(2); }
const officialRecords = existsSync(officialPath) ? await readOfficialRecords(officialPath) : null;
await warmCongressPages(evidenceRows.map((e) => e.source_url), fetcher);
const { pushable, needsReResearch } = await verifyEvidence({
  stanceRows,
  evidenceRows,
  fetcher,
  threshold: THRESHOLD,
  politicianNames,
  ownSiteUrls,
  // Minnesota Revisor author lists: attribution by the member link (ruling 2026-11-19).
  memberLinkCheck: createRevisorAuthorCheck(pages.guard(revisorHtml)),
  // Questionnaires and interviews that name the person once, in a heading or a speaker label.
  headingCheck: createHeadingCheck(refusingBarred(pages.guard(async (url) => (await fetchRawHtml(url)).html))),
  officialRecords,
});

for (const row of [...pushable, ...needsReResearch]) for (const src of row.verifiedSources) for (const sn of src.snippets) {
  if (sn.attributedBy) console.log(`  NAMED BY HEADING (${sn.attributedBy})  ${row.stance.full_name}  ${src.url}`);
}

const failedUrls = (row: VerifiedRow) => row.failedSources.map((s) => s.url);

// Human-saved own-site copies (ruling 2026-10-07, option B). A source that failed machine verification
// and has a person-saved copy is MARKED for the reviewer — it stays failed, never counts toward the
// threshold, and publishes no span. Own-site entries of <dir>/sources.json only.
const humanSaved = loadHumanSavedCopies(DIR, htmlToText);
for (const w of humanSaved.warnings) console.warn(`WARN: ${w}`);
const humanSavedCount = new Map<VerifiedRow, number>();
if (humanSaved.copies.size) {
  for (const row of [...pushable, ...needsReResearch]) {
    let n = 0;
    for (const src of row.failedSources) {
      const copy = humanSaved.copies.get(src.url.trim());
      if (!copy || src.snippets.some((sn) => sn.verdict.verdict === 'url_not_cited')) continue;
      src.humanSaved = markHumanSaved(copy, src.snippets);
      if (src.humanSaved.snippets_found.length > 0) n++;
    }
    if (n) humanSavedCount.set(row, n);
  }
}

// Existing OPEN-season values — the thing a write would replace.
const existing = new Map<string, number>();
for (const pid of new Set([...idByName.values()].filter((v): v is string => Boolean(v)))) {
  const { rows } = NAMED_SEASON
    ? await pool.query<{ topic_id: string; value: string }>(ANSWERS_IN_SEASON_SQL, [pid, season.id])
    : await pool.query<{ topic_id: string; value: string }>(OPEN_SEASON_ANSWER_SQL, [pid]);
  for (const r of rows) existing.set(`${pid} ${r.topic_id}`, Number(r.value));
}

// What voters see now (ruling 2026-09-24) — one batched query for every resolved politician.
const displayed = new Map<string, { value: number; season: number }>();
{
  const pids = [...new Set([...idByName.values()].filter((v): v is string => Boolean(v)))];
  if (pids.length) {
    const { rows } = await pool.query<{ politician_id: string; topic_id: string; value: string; season_number: number }>(
      DISPLAYED_VALUES_SQL, [pids]);
    for (const r of rows) displayed.set(`${r.politician_id} ${r.topic_id}`, { value: Number(r.value), season: r.season_number });
  }
}

// ---------------------------------------------------------------- blank-unexamined-fallback (spec §3.3)
// A blank that would remove a chair voters see must have examined that chair's own cited sources —
// the ones that still load. Only this script knows what voters see and can fetch, so the check runs
// here and joins the row's gate findings. The fetcher is the batch's cached one: a fallback URL the
// row already cites was fetched above and is not fetched again.
const isBlankRow = (s: StanceRow) => s.value === 0 && Boolean(s.blank_reason);
let fallbackFindings = 0;
const checkedByHand = new Map<VerifiedRow, Awaited<ReturnType<typeof examineOldSources>>['byHand']>();
for (const row of [...pushable, ...needsReResearch].filter((r) => isBlankRow(r.stance))) {
  const pid = idByName.get(row.stance.full_name) ?? null;
  const tid = topicIdByKey.get(normTopic(row.stance.topic_key)) ?? null;
  const shown = pid && tid ? displayed.get(`${pid} ${tid}`) : undefined;
  if (!pid || !tid || !shown || shown.value === 0) continue; // removes nothing voters see
  // The displayed chair's own context row: same season as the answer voters see.
  const { rows: ctx } = await pool.query<{ sources: string[] | null }>(
    `SELECT c.sources
       FROM inform.politician_context c
       JOIN inform.seasons s ON s.id = c.season_id
      WHERE c.politician_id = $1 AND c.topic_id = $2 AND s.number = $3
      -- the season of the chair voters see now (DISPLAYED_VALUES_SQL), to check a blank examined its sources`,
    [pid, tid, shown.season],
  );
  const fallbackSources = ctx[0]?.sources ?? [];
  // A bot check is not the page: nobody can examine it, so it is not required. The blank stays pending all the same.
  const { live, byHand } = await examineOldSources(fallbackSources, handOpened, async (u) => {
    if (await isClosedPage(u, closedPages, async (x) => (await robotsAllows(x)) && !(await robotsBarsClaude(x)))) {
      console.log(`  NOT OPENED (the site refuses us; text of ${closedPages.get(u.trim())!.bill} read instead)  ${row.stance.full_name}  ${u}`);
      return false;
    }
    // Not asked for is not the same as gone: the blank must still name this page, or have it in --hand-opened.
    if (NO_PAGE_REQUESTS) return true;
    const p = await fetcher(u);
    return p.ok && !isChallengePage(p.text);
  });
  if (byHand.length) {
    checkedByHand.set(row, byHand);
    for (const h of byHand) console.log(`  CHECKED BY HAND (${h.opened_on})  ${row.stance.full_name}  ${h.url}`);
  }
  const finding = checkBlankExaminedFallback({
    row: { full_name: row.stance.full_name, topic_key: row.stance.topic_key, source_urls: row.stance.source_urls ?? [] },
    displayedValue: shown.value, fallbackSources, fetchable: (u) => live.get(u) ?? false,
  });
  if (finding) {
    const k = stanceKey(row.stance.full_name, row.stance.topic_key);
    gateByKey.set(k, [...(gateByKey.get(k) ?? []), finding]);
    fallbackFindings++;
  }
}
await fetchSession.close();
if (NO_PAGE_REQUESTS) console.log(`NO PAGE REQUESTS: ${pages.refused.size} address(es) not asked for`);

// ---------------------------------------------------------------- refresh: same value, new content (runner 2026-12-01)
// For a pair whose target-season value already equals the proposed one, read the stored context row, its evidence and
// any pending review row, and plan what a refresh would rewrite (scripts/lib/stanceRefresh.ts). decidePublish turns a
// non-empty plan into `refresh`, unless a written position summary (summary_sha256 = the hash of the stored text) or a pending review owns it.
const LADDER_TEXTS = (bundleTopicsRaw as { stances?: { text?: string }[] }[])
  .flatMap((b) => (b.stances ?? []).map((s) => s.text ?? '')).filter(Boolean);
const refreshPlans = new Map<VerifiedRow, RefreshPlan>();
const storedState = new Map<VerifiedRow, StoredContextState>();
{
  const reviewCols = await reviewOptionalColumns();
  const today = new Date().toISOString();
  for (const row of pushable) {
    const pid = idByName.get(row.stance.full_name) ?? null;
    const tid = topicIdByKey.get(normTopic(row.stance.topic_key)) ?? null;
    if (!pid || !tid || existing.get(`${pid} ${tid}`) !== row.stance.value) continue;
    const { rows: ctx } = await pool.query<{ reasoning: string | null; sources: string[] | null; summary_sha256: string | null }>(
      `SELECT reasoning, sources, summary_sha256 FROM inform.politician_context
        WHERE politician_id = $1 AND topic_id = $2 AND season_id = $3`, [pid, tid, openSeasonId]);
    if (ctx.length === 0) continue; // nothing stored: a refresh never creates a row
    const { rows: ev } = await pool.query<StoredEvidence>(
      `SELECT id::text AS id, source_url, snippet_index, snippet, batch_id, verified_at::text AS verified_at,
              source_date::text AS source_date, source_date_precision
         FROM inform.politician_context_evidence
        WHERE politician_id = $1 AND topic_id = $2 AND season_id = $3 ORDER BY source_url, snippet_index`,
      [pid, tid, openSeasonId]);
    const scoped = reviewCols.has('season_id');
    const { rows: pend } = await pool.query(
      `SELECT 1 FROM inform.stance_research_review
        WHERE status = 'pending' AND politician_id = $1 AND topic_id = $2 ${scoped ? 'AND season_id = $3' : ''} LIMIT 1`,
      scoped ? [pid, tid, openSeasonId] : [pid, tid]);
    const reasoning = isBlankRow(row.stance)
      ? blankContextReasoning(season.number, row.stance.blank_reason as string, today, row.stance.reasoning)
      : row.stance.reasoning;
    const planned = planRefresh({ ...ctx[0], evidence: ev }, {
      reasoning,
      sources: row.verifiedSources.map((s) => s.url),
      evidence: buildEvidenceRowsForInsert({ row, politicianId: pid, topicId: tid, batchId: BATCH_ID })
        .map((e) => ({ source_url: e.source_url, snippet_index: e.snippet_index, snippet: e.snippet })),
    });
    const plan = TEXT_ONLY ? textOnlyPlan(planned, LADDER_TEXTS) : planned;
    refreshPlans.set(row, plan);
    storedState.set(row, { changed: plan.changed, summaryWritten: isWrittenSummary(ctx[0]), pendingReview: pend.length > 0 });
  }
}

// ---------------------------------------------------------------- the page that carries the rung
const readJson = <T>(f: string): T | null => (existsSync(join(DIR, f)) ? JSON.parse(readFileSync(join(DIR, f), 'utf8')) as T : null);
const carriers = readJson<({ full_name: string; topic_key: string; value: number } & RungCarrier)[]>('rung-carriers.json');
if (!carriers) console.log('no rung-carriers.json: whether the page behind each rung verified is NOT checked (topic-stage5-write.ts writes it)');
const carrierByKey = new Map((carriers ?? []).map((c) => [stanceKey(c.full_name, c.topic_key), c]));
// A LegiScan or bill-text address that stands for an official page names its bill here (state_legiscan.py).
const needs = readJson<Record<string, { url: string; instrument?: string }[]>>('legiscan/needs.json') ?? {};
const rungByHand = new Set(readFlags(process.argv, '--rung-page-checked'));
function rungPageOf(row: VerifiedRow): 'proven' | 'unproven' | 'by-hand' | undefined {
  const c = carrierByKey.get(stanceKey(row.stance.full_name, row.stance.topic_key));
  if (!c || c.value !== row.stance.value) return undefined;
  const mapped = (needs[row.stance.full_name] ?? []).filter((v) => v.instrument && c.bills.includes(v.instrument)).map((v) => v.url);
  const verified = row.verifiedSources.map((s) => ({ url: s.url, lines: s.snippets.filter((x) => x.verdict.verdict === 'verified').map((x) => x.snippet) }));
  if (rungProven({ bills: c.bills, pages: [...c.pages, ...mapped] }, verified)) return 'proven';
  return rungByHand.has(row.stance.full_name) ? 'by-hand' : 'unproven';
}

type Decided = { row: VerifiedRow; pid: string | null; tid: string | null; decision: Decision };
const decided: Decided[] = [...pushable, ...needsReResearch].map((row) => {
  const pid = idByName.get(row.stance.full_name) ?? null;
  const tid = topicIdByKey.get(normTopic(row.stance.topic_key)) ?? null;
  const ex = pid && tid ? existing.get(`${pid} ${tid}`) : undefined;
  const shown = pid && tid ? displayed.get(`${pid} ${tid}`) : undefined;
  const decision = decidePublish({
    proposedValue: row.stance.value as number,
    verifiedSourceCount: row.verifiedSources.length,
    threshold: THRESHOLD,
    gateFindings: gateByKey.get(stanceKey(row.stance.full_name, row.stance.topic_key)) ?? [],
    politicianResolved: Boolean(pid),
    existingOpenSeasonValue: ex === undefined ? null : ex,
    displayedValue: shown === undefined ? null : shown.value,
    autoPushEnabled: AUTO_PUSH,
    humanSavedSourceCount: humanSavedCount.get(row) ?? 0,
    storedContext: storedState.get(row) ?? null,
    rungPage: rungPageOf(row),
    textOnly: TEXT_ONLY,
  });
  return { row, pid, tid, decision };
});
const fallbackFindingFor = (d: Decided): string | undefined =>
  (gateByKey.get(stanceKey(d.row.stance.full_name, d.row.stance.topic_key)) ?? [])
    .find((f) => f.check_id === 'blank-unexamined-fallback')?.what;
const bucket = (a: Decision['action']) => decided.filter((d) => d.decision.action === a);
const reasonsOf = (d: Decided): string[] => ('reasons' in d.decision ? [...(d.decision.reasons ?? [])] : []);

// Review rows and below-threshold rows go to the human queue. Gate-high rows are NOT written:
// the research itself is defective — send those pairs back to the researcher and re-run.
const queued = decided.filter((d) => d.decision.action === 'review'
  || (d.decision.action === 're-research' && reasonsOf(d).includes('below-threshold')));
const queuedSet = new Set(queued);
// Ruling 2026-09-22 (I4): an unresolved politician's row IS saved (status unresolved_politician,
// full_name_raw kept), but the admin queue lists only `pending` rows — so nobody will see it
// there. Say so, in the console and in publish-report.json, instead of implying it is queued.
const notInAdminQueue = queued.filter((d) => !d.pid);

function refreshSummary(p: RefreshPlan) {
  return {
    changed: p.changed,
    sources_added: p.sources.filter((u) => !p.oldSources.includes(u)),
    sources_removed: p.oldSources.filter((u) => !p.sources.includes(u)),
    evidence_added: p.add.map((e) => `${e.source_url} #${e.snippet_index}`),
    evidence_rewritten: p.change.map((e) => `${e.source_url} #${e.snippet_index}`),
    evidence_removed: p.remove.map((e) => `${e.source_url} #${e.snippet_index}`),
    human_verified_kept: p.keptHuman.map((e) => e.source_url),
    script_repaired_kept: p.keptRepaired.map((e) => `${e.source_url} #${e.snippet_index}`),
  };
}
// refresh-preview.md: old and new reasoning side by side, for the batch's PREVIEW.md and the runner's yes.
{
  const rows = decided.filter((d) => refreshPlans.get(d.row)?.changed.length);
  const md = ['# Refresh preview', '', `Batch \`${BATCH_ID}\`. Rows whose stored value equals the proposed one but whose reasoning, `
    + 'sources or evidence differ. `refresh` rows are rewritten on `--apply` (the value never changes); `unchanged` rows '
    + 'are left alone for the reason given.', ''];
  for (const d of rows) {
    const p = refreshPlans.get(d.row) as RefreshPlan;
    const r = refreshSummary(p);
    md.push(`## ${d.row.stance.full_name} — value ${d.row.stance.value} — ${d.decision.action.toUpperCase()}`
      + (reasonsOf(d).length ? ` [${reasonsOf(d).join(', ')}]` : ''), '',
    `Changed: ${p.changed.join(', ')}`, '',
    '**Old reasoning**', '', '> ' + (p.oldReasoning ?? '(none)'), '', '**New reasoning**', '', '> ' + p.reasoning, '');
    for (const [k, v] of Object.entries(r)) if (k !== 'changed' && v.length) md.push(`- ${k.replace(/_/g, ' ')}: ${v.join('; ')}`);
    md.push('');
  }
  if (rows.length) writeFileSync(join(DIR, 'refresh-preview.md'), md.join('\n'));
  else if (existsSync(join(DIR, 'refresh-preview.md'))) rmSync(join(DIR, 'refresh-preview.md'));
}

writeFileSync(join(DIR, 'publish-report.json'), JSON.stringify(decided.map((d) => ({
  full_name: d.row.stance.full_name, topic_key: d.row.stance.topic_key, value: d.row.stance.value,
  ...(isBlankRow(d.row.stance) ? { blank_reason: d.row.stance.blank_reason } : {}),
  action: d.decision.action, reasons: reasonsOf(d),
  ...(fallbackFindingFor(d) ? { blank_unexamined_fallback: fallbackFindingFor(d) } : {}),
  ...(checkedByHand.has(d.row) ? { checked_by_hand: checkedByHand.get(d.row) } : {}),
  displayed_value: (d.pid && d.tid ? displayed.get(`${d.pid} ${d.tid}`) : undefined) ?? null,
  verified_sources: d.row.verifiedSources.map((s) => s.url), failed_urls: failedUrls(d.row),
  // Only on rows that go to inform.stance_research_review: true = a `pending` row the admin
  // review queue lists; false = saved as unresolved_politician, which that queue does not list.
  ...(queuedSet.has(d) ? { admin_queue_visible: Boolean(d.pid) } : {}),
  ...(d.decision.action === 'refresh' || (d.decision.action === 'unchanged' && refreshPlans.get(d.row)?.changed.length)
    ? { refresh: refreshSummary(refreshPlans.get(d.row) as RefreshPlan) } : {}),
})), null, 2));

console.log(`\n=== verify-stance-research — batch "${BATCH_ID}" (threshold ${THRESHOLD}) ===`);
console.log(AUTO_PUSH
  ? 'mode: --auto-push — rows that pass every check are written without a person'
  : 'mode: review-all (default) — every stance goes to a person; pass --auto-push to publish clean rows unattended');
console.log(`stance rows: ${allStances.length} (${stanceRows.length} scored, of which ${stanceRows.filter(isBlankRow).length} blank; `
  + `${nullRows.length} value=null skipped) | evidence rows: ${evidenceRows.length}`
  + (fallbackFindings ? ` | blank-unexamined-fallback: ${fallbackFindings}` : ''));
console.log(`AUTO-PUSH: ${bucket('auto-push').length}  UNCHANGED: ${bucket('unchanged').length}  REVIEW: ${bucket('review').length}  `
  + `RE-RESEARCH: ${bucket('re-research').length}  OUT-OF-SCOPE: ${bucket('out-of-scope').length}  REFRESH: ${bucket('refresh').length}`);
if (bucket('out-of-scope').length) {
  // C43/D3: recorded, not re-queued — a scope finding is closed research, not a defect to re-research.
  console.log('\n--- OUT OF SCOPE — the office does not hold this question; recorded, not sent back to research ---');
  for (const d of bucket('out-of-scope')) console.log(`  OUT-OF-SCOPE ${d.row.stance.full_name}\t${d.row.stance.topic_key}\tvalue=${d.row.stance.value}`);
}
for (const d of decided) {
  const s = d.row.stance;
  console.log(`  ${d.decision.action.toUpperCase().padEnd(11)} ${s.full_name}\t${s.topic_key}\tvalue=${s.value}\tverified=${d.row.verifiedSources.length}`
    + (reasonsOf(d).length ? `\t[${reasonsOf(d).join(', ')}]` : '')
    + (d.decision.action === 're-research' ? `\texclude-urls=${failedUrls(d.row).join(',') || '(none)'}` : '')
    + (d.decision.action === 'refresh' ? `\tchanged=${d.decision.changed.join(',')}` : ''));
}
if (refreshPlans.size) {
  const differing = decided.filter((d) => refreshPlans.get(d.row)?.changed.length);
  console.log(`\n--- REFRESH — same value, new content: ${bucket('refresh').length} to rewrite, `
    + `${differing.length - bucket('refresh').length} left alone (summary-written / pending-review); see refresh-preview.md ---`);
  for (const d of differing) {
    const r = refreshSummary(refreshPlans.get(d.row) as RefreshPlan);
    console.log(`  ${d.decision.action.toUpperCase().padEnd(9)} ${d.row.stance.full_name}\tvalue=${d.row.stance.value}\t`
      + `changed=${r.changed.join(',')}\tevidence +${r.evidence_added.length} ~${r.evidence_rewritten.length} -${r.evidence_removed.length}`
      + `\tsources +${r.sources_added.length} -${r.sources_removed.length}` + (reasonsOf(d).length ? `\t[${reasonsOf(d).join(', ')}]` : ''));
  }
}
if (nullRows.length) {
  console.log('\n--- value=null (skipped; not pushed, not queued) ---');
  for (const s of nullRows) console.log(`  SKIP\t${s.full_name}\t${s.topic_key}`);
}
if (notInAdminQueue.length) {
  console.log('\n--- NOT IN THE ADMIN QUEUE — politician not resolved; rebuild the bundle with this person (--politician <uuid>:<level>) and re-run: ---');
  for (const d of notInAdminQueue) console.log(`  UNRESOLVED\t${d.row.stance.full_name}\t${d.row.stance.topic_key}\tvalue=${d.row.stance.value}`);
}
console.log(`\nwrote ${join(DIR, 'publish-report.json')}`);

// ---------------------------------------------------------------- apply
if (!APPLY) {
  console.log('\n(dry-run — pass --apply to write answers/context/evidence and review-queue rows)');
  await pool.end();
  // ⚠ Do NOT process.exit() here. This runs after the fetch session above (createVerificationFetchSession /
  // createPageFetcher), and Node's fetch keeps pooled sockets alive for a moment after the last
  // request — exiting hard while they are closing can trip a libuv assertion on some platforms
  // that replaces our exit code with a wrong one (`UV_HANDLE_CLOSING`, src/win/async.c). That is
  // exactly what verify-quotes.mjs (backend/scripts/verify-quotes.mjs) hit for real on a live wave.
  // A gate whose exit code can be overwritten at teardown is not a gate, so set exitCode and let
  // the loop drain naturally, with an unref'd backstop so a wedged socket still cannot hang CI.
  process.exitCode = 0;
  setTimeout(() => process.exit(process.exitCode ?? 0), 5000).unref();
} else {
  console.log('\n=== --apply: writing to database ===');
  let pushed = 0;
  let snippetsAttempted = 0;
  let snippetsInserted = 0;
  let reviewed = 0;
  let leftDecided = 0;
  let superseded = 0;
  let refreshed = 0;
  let refreshInserted = 0;
  let refreshAttempted = 0;
  const errors: string[] = [];
  // Requirement 1: written-<batch>.json in audit-chair-evidence's shape, for the rows THIS run
  // wrote (auto-push only — a queued row is a proposal, not yet a chair; export-written-ledger.ts
  // covers those once a person approves them).
  const writtenLedgerRows: LedgerRow[] = [];
  // CA_0264 / CA_0285: until each is applied the queue has nowhere to record what it adds; rows
  // still queue, with those fields left out. Say so rather than hide it.
  const reviewColumns = queued.length ? await reviewOptionalColumns() : new Set<never>();
  if (queued.length && !(reviewColumns.has('topic_revision_id') && reviewColumns.has('season_id'))) {
    console.warn('WARN: inform.stance_research_review has no topic_revision_id/season_id yet (CA_0264 not applied) — '
      + `${queued.length} queued row(s) will not record their ladder revision; the review page will show them as "ladder revision unknown"`);
  }
  if (queued.length && !(reviewColumns.has('served_revision_id') && reviewColumns.has('queue_reasons') && reviewColumns.has('evidence_type'))) {
    console.warn('WARN: inform.stance_research_review has no served_revision_id/queue_reasons/evidence_type yet (CA_0285 not applied) — '
      + `${queued.length} queued row(s) will not record why they were queued; the review page will show "reasons not recorded"`);
  }

  for (const d of bucket('auto-push')) {
    const { row, pid, tid } = d;
    // decidePublish never returns auto-push for a blank; refuse one anyway rather than write a 0 unseen.
    if (row.stance.value === 0) {
      errors.push(`PUSH ${row.stance.full_name}/${row.stance.topic_key}: a blank is never auto-pushed — skipped`);
      continue;
    }
    if (!pid || !tid) {
      errors.push(`PUSH ${row.stance.full_name}/${row.stance.topic_key}: ${!pid ? 'no politician_id' : 'topic_key not in the open season'} — skipped`);
      continue;
    }
    // I6: the answer, its context and its snippets commit together or not at all. Before this, a
    // failure after the answer write left a value with no reasoning, and nothing re-ran it.
    const evRows = buildEvidenceRowsForInsert({ row, politicianId: pid, topicId: tid, batchId: BATCH_ID });
    // R3: pool.connect() runs INSIDE the try — a connect failure (pool exhausted, a network blip) is
    // then a per-row error like any other; the review loop and SUMMARY below still run for the rest
    // of the batch. Before this, `c` was assigned before the try, so a rejected connect() threw
    // straight out of the for-loop body, uncaught, and killed the whole --apply run after however
    // many rows had already pushed.
    let c: PoolClient | undefined;
    try {
      c = await pool.connect();
      await c.query('BEGIN');
      await writeVerifiedStance({
        politicianId: pid, topicId: tid, value: row.stance.value as number,
        reasoning: row.stance.reasoning, sources: row.verifiedSources.map((s) => s.url), editorId: EDITOR_ID,
        ...(NAMED_SEASON ? { seasonId: season.id } : {}),
      }, c);
      const inserted = await accumulateEvidence(evRows, c, NAMED_SEASON ? { seasonId: season.id } : {});
      // The pair may already carry a PENDING queue row from an earlier review-only --apply of this
      // same batch. Retire it in the SAME transaction as the write that answered it, or the queue
      // keeps asking a person to approve what is already published.
      superseded += await supersedePublishedReviewRows({
        politicianId: pid, topicId: tid, value: row.stance.value as number,
        seasonId: NAMED_SEASON ? season.id : openSeasonId, resolvedBy: EDITOR_ID,
      }, c);
      await c.query('COMMIT');
      pushed++; snippetsAttempted += evRows.length; snippetsInserted += inserted;
      writtenLedgerRows.push({
        politician_id: pid, topic_id: tid, chair_after: row.stance.value as number, season_id: openSeasonId,
      });
      console.log(`  PUSHED ${row.stance.full_name}/${row.stance.topic_key} value=${row.stance.value} (snippets inserted ${inserted} of ${evRows.length})`);
    } catch (e: any) {
      await c?.query('ROLLBACK').catch(() => undefined);
      errors.push(`PUSH ${row.stance.full_name}/${row.stance.topic_key}: ${e.message}`
        + (c ? ' — rolled back, nothing written for this row' : ' — could not open a connection, nothing written for this row'));
    } finally {
      c?.release();
    }
  }

  // Refresh (stanceRefresh.ts): rewrite the context row and evidence of a same-value pair, one transaction each; the
  // old reasoning, sources and evidence go to refresh-undo-<batch>.jsonl first. The value is never written. Not
  // queued for review: the person's approval of the value stands, and this batch's yes covers the new wording.
  const runId = randomUUID();
  const undoPath = join(DIR, `refresh-undo-${BATCH_ID}.jsonl`);
  for (const d of bucket('refresh')) {
    const { row, pid, tid } = d;
    const plan = refreshPlans.get(row);
    if (!pid || !tid || !plan) { errors.push(`REFRESH ${row.stance.full_name}/${row.stance.topic_key}: no plan — skipped`); continue; }
    let c: PoolClient | undefined;
    try {
      c = await pool.connect();
      const r = await applyRefresh(c, {
        politicianId: pid, topicId: tid, seasonId: openSeasonId, value: row.stance.value as number, plan,
        editorId: EDITOR_ID as string, batchId: BATCH_ID, undoPath, runId,
      });
      refreshed++; refreshInserted += r.inserted; refreshAttempted += r.attempted;
      // A refreshed chair's evidence changed: audit-chair-evidence --check reads it like a write. A blank has no chair.
      if ((row.stance.value as number) > 0) {
        writtenLedgerRows.push({ politician_id: pid, topic_id: tid, chair_after: row.stance.value as number, season_id: openSeasonId });
      }
      console.log(`  REFRESHED ${row.stance.full_name}/${row.stance.topic_key} value=${row.stance.value} (${plan.changed.join(', ')}; `
        + `snippets inserted ${r.inserted} of ${r.attempted}, rewritten ${plan.change.length}, removed ${plan.remove.length})`);
    } catch (e: any) {
      errors.push(`REFRESH ${row.stance.full_name}/${row.stance.topic_key}: ${e.message}`);
    } finally {
      c?.release();
    }
  }

  for (const d of queued) {
    const { row, pid, tid } = d;
    // CA_0303: a queued blank needs somewhere to record its reason, or the reviewer sees a bare 0.
    if (isBlankRow(row.stance) && !reviewColumns.has('proposed_blank_reason')) {
      errors.push(`REVIEW ${row.stance.full_name}/${row.stance.topic_key}: a blank cannot be queued until CA_0303 `
        + '(inform.stance_research_review.proposed_blank_reason) is applied — not queued');
      continue;
    }
    try {
      // R7: --re-researched stamps a queued row only when it is actually a re-research attempt
      // (a below-threshold row) — NOT every queued row. Under review-all (the default) most queued
      // rows are ordinary review rows (review-all-mode, value-change, statement-evidence, …), never
      // re-researched at all; stamping all of them re_research_attempted=true misled the reviewer UI
      // into showing "Re-research attempted" on a row nobody had re-researched.
      const reResearchAttempted = RE_RESEARCHED && reasonsOf(d).includes('below-threshold');
      const wrote = await upsertReviewRow(buildReviewRowForInsert({
        row, politicianId: pid, topicId: pid ? tid : null, batchId: BATCH_ID,
        threshold: THRESHOLD, reResearchAttempted,
        // The bundle's revision — equal to the open pin here, since the I7 check above exits on drift.
        topicRevisionId: bundleRevisionByKey.get(normTopic(row.stance.topic_key)) ?? null,
        seasonId: openSeasonId,
        // C1: the served revision whose text the researcher read (also drift-checked above).
        servedRevisionId: bundleServedByKey.get(normTopic(row.stance.topic_key)) ?? null,
        // I2: why this row is in the queue, so the reviewer can see it.
        queueReasons: reasonsOf(d),
        handOpened: checkedByHand.get(row),
      }), { columns: reviewColumns });
      if (!wrote) {
        // I1: this batch's row for the pair was already resolved or rejected by a person.
        leftDecided++;
        console.log(`  LEFT ALONE ${row.stance.full_name}/${row.stance.topic_key} — already decided in the review queue`);
        continue;
      }
      reviewed++;
      console.log(`  REVIEW ${row.stance.full_name}/${row.stance.topic_key}${pid ? '' : ' (unresolved_politician — NOT in the admin queue)'}`);
      // No citations are written for a queued row (ruling 2026-09-22, R1): accumulateEvidence
      // attaches a snippet to the pair's newest published context row, and citations render with
      // no batch filter — so a snippet for a PROPOSED value would show under whatever stance is
      // displayed right now, before anyone approves. The review row already stores every snippet
      // with its verdict (buildReviewRowForInsert, above) — resolveResearchReview writes the
      // machine-verified ones on approval.
    } catch (e: any) {
      errors.push(`REVIEW ${row.stance.full_name}/${row.stance.topic_key}: ${e.message}`);
    }
  }

  const ledgerPath = join(DIR, `written-${BATCH_ID}.json`);
  writeFileSync(ledgerPath, JSON.stringify(buildLedgerFile(writtenLedgerRows), null, 2));
  console.log(`\nwrote ${ledgerPath} (${writtenLedgerRows.length} row(s) written this run)`);

  // C118: stamp EVERY politician in the batch, not just the ones this run wrote a chair for — a
  // row queued for review, or a value=null ("insufficient evidence") row, still means the person
  // was researched. Taken from stances.csv (csvNames/idByName, resolved above from allStances),
  // never from what got pushed.
  const batchPoliticianIds = politicianIdsInBatch(csvNames, idByName);
  // A draft-season run does NOT stamp "researched" on the person: that flag is read by the live
  // research queue and coverage, and the research is not in any published season yet.
  if (batchPoliticianIds.length && !NAMED_SEASON) {
    // C118: this stamp is deliberately unconditional on whether any row above pushed, was queued,
    // or errored — it records that these people were RESEARCHED this run, not that anything was
    // WRITTEN for them. A research timestamp with zero answers is still a legitimate result (see the
    // file header), so this UPDATE must not be made to depend on push/queue success. It is a single
    // atomic statement — one UPDATE over the whole id array — precisely so a partial failure earlier
    // in this function can never leave some of the batch stamped and the rest not.
    await pool.query(
      `UPDATE essentials.politicians SET last_stances_researched_at = NOW() WHERE id = ANY($1::uuid[])`,
      [batchPoliticianIds],
    );
  }

  console.log(
    `\nSUMMARY: pushed=${pushed} (snippets inserted=${snippetsInserted} of ${snippetsAttempted} attempted) `
    + `refreshed=${refreshed} (snippets inserted=${refreshInserted} of ${refreshAttempted}) `
    + `superseded(queue rows this push answered)=${superseded} `
    + `reviewed=${reviewed} left-alone(already decided)=${leftDecided} not-in-admin-queue=${notInAdminQueue.length} `
    + `stamped=${NAMED_SEASON ? 0 : batchPoliticianIds.length} errors=${errors.length}`,
  );
  if (snippetsInserted < snippetsAttempted) {
    console.log(`  ${snippetsAttempted - snippetsInserted} snippet(s) were not inserted; each one is named above `
      + '("evidence NOT stored", or a party label or a menu). Run'
      + ' stage5/check-explained.ts ("no stored quote") before you go on.');
  }
  if (notInAdminQueue.length) {
    console.log(`  ${notInAdminQueue.length} row(s) saved as unresolved_politician are NOT in the admin queue — see the list above; rebuild the bundle with those people and re-run.`);
  }
  if (errors.length) {
    errors.forEach((e) => console.log('  ' + e));
    process.exitCode = 1;
  }
  await pool.end();
}
