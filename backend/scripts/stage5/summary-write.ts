/**
 * summary-write.ts — position summaries, step 4: decide which summaries passed every check and, only on the
 * runner's explicit yes, write them into the draft season's politician_context rows (plan 2026-11-22-position-
 * summaries, task 8).
 *
 *   npx tsx scripts/stage5/summary-write.ts --profile <stage5>/topic-profile.json --batch <name>
 *     [--check-db] [--apply (--yes "<runner's words>" | --auto <batch>/auto-yes-summary-write.json)] [--editor-id <uuid>] [--unit <xx>]
 *
 * The check set for each summary is one JSON file per Claude check in `<batch>/claude-checks/` (an object or an array;
 * a missing `checker` is filled with "claude-subagent:<file name>" and a missing `at` with the file's mtime; each must
 * pass SummaryCheckSchema and be family 'claude'), plus `<batch>/checks.jsonl` if present (old GPT and Gemini checks).
 * Required: two Claude checks with different checker names, both passing (`REQUIRED`, `missingChecks`); summary-assemble
 * writes their prompts as `checker/<id>.md` (-> `<id>.1.json`) and `checker/<id>.2.md` (-> `<id>.2.json`). Any failed
 * sentence of any check present holds the summary; a Claude fail makes it `failed`. Before a summary is trusted, its
 * text is re-hashed with `shownSha256`; a stored sha256 that differs refuses the row. Every check, of every family,
 * must give a verdict on every sentence: a check that skips sentence k is a failed check ("claude check skipped
 * sentence k"). The code file (`<stage5>/codes/<politician_id>.json`) is re-read: a row whose code outcome, seat value
 * or file sha256 differs from what summary-assemble recorded is held ("code changed since check").
 *
 * Dry run (default): writes PREVIEW.md (table, then each passed summary with numbered sources) and held.md (each held
 * or failed person, every failing sentence, every checker's reason) and prints the all-pass rate (both Claude checks
 * present and passing, no other check failing) and how often the two Claude checks agree (summary-level pass/fail),
 * plus each outside family's agreement with Claude where it checked anything. PREVIEW.md carries both. No database
 * writes; the only file outside the batch it touches is `<stage5>/one-person-cases.tsv` (withheld, below).
 * Apply: needs `--yes` with the runner's words; the season must be the draft one (assertDraftSeason). In ONE
 * transaction: SELECT each passed person's current reasoning/sources, append them to `old-context.jsonl`, then
 * `UPDATE ... WHERE politician_id, topic_id, season_id`. A person with no context row in the season is refused, except a
 * doesnt-fit person whose outcome the database records for this season and who has no answer for the topic in any
 * season, or whose newest answer is already a blank (value 0; 2026-12-23): for them it INSERTs the blank answer (value 0) and the context row with the checked summary, needs
 * `--editor-id`, and records each pair first in `created-rows.jsonl` (ruling 2026-12-01). A summary never creates a seat.
 * A bare site root never replaces the row's own precise link to that site, and a write that would leave a row with
 * only bare roots is refused (lib/bareSource.ts; CI's PRIMARY_SITE_NO_PATH went red twice for one row). In the same way
 * a plain Ballotpedia page never replaces the row's link to the survey section, and a seat is never left on plain
 * Ballotpedia pages alone (CI's BALLOTPEDIA_ONLY, red for 11 hours on 2026-12-27).
 * Check-db (`--check-db`, no `--yes`): the same transaction and checks, then ROLLBACK; it writes no write-log file, but
 * like every run it writes the reports and appends any withheld summary to `one-person-cases.tsv`.
 * Withheld (spec 2026-12-11 section 6.4): when one Claude check passes a summary and the other fails it, and no other
 * check failed, the summary is `withheld`: treated as not shown, nothing is written for it, and it never stops the run.
 * Each is appended as a one-person case (`one_person.py add --cause summary-checkers-disagree`, unit `--unit`, default the
 * batch name) to `<stage5>/one-person-cases.tsv`; `review.md` is the case's evidence file. A ruling line in
 * `rulings.jsonl` still releases one exact text. If the case cannot be recorded, the run fails (exit 1) before any write.
 * Auto (stance-skills project 2, spec 2026-12-12 §5.2): `--apply --auto <log>` in place of `--yes`, on auto_yes.py's
 * summary-write check set. Refused, before any query and before the reports are rewritten (PREVIEW.md and held.md
 * are hashed in the log), unless the log passes verifyAutoLog (scripts/lib/autoYes.ts) and --editor-id is the
 * automatic writer's own (env EV_AUTO_EDITOR_ID); then the season must be the draft one (assertDraftSeason).
 * write-log.jsonl's `yes` records `auto: summary-write <sha256 of the log>`, never a person's words.
 * Exit 2: bad arguments. Exit 1: refused.
 */
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertDraftSeason } from '../lib/stage5Write.js';
import { checkAuto } from '../lib/autoYes.js';
import { brokenSources, isBareRoot, keepPreciseSources, onlyPlainBallotpedia, wouldBecomeBare } from '../lib/bareSource.js';
import { shownSha256 } from '../lib/stage5QuoteCheck.js';
import { resolveSeasonTarget } from '../lib/seasonTarget.js';
import { SummaryCheckSchema, agreementRate, missingChecks, summaryVerdict, type SummaryCheck } from '../lib/stage5Summary.js';
import { parseArgs } from './coder-io.js';
import { readCodeRecord, type CodeRecord } from './summary-assemble.js';

type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }>;
type Family = SummaryCheck['family'];
/**
 * Two independent Claude checks on the same text, both passing (runner, 2026-12-01: "do two claude checks instead").
 * A family named twice needs two checks with different `checker` names (`missingChecks`). GPT and Gemini checks in
 * checks.jsonl are still read: any fail there holds the summary, but neither is required.
 */
export const REQUIRED: Family[] = ['claude', 'claude'];

export interface SummaryRow {
  politician_id: string; topic_key: string; text: string; sha256: string; sources: string[]; cites: string[][]; sentences?: string[];
  /** Written by summary-assemble: the code the summary was checked against. A row without them is held. */
  code_outcome?: string; code_value?: number | null; code_sha256?: string;
}
/** The code file as it is now, for one person. */
export type CodeLookup = (politicianId: string) => CodeRecord | { error: string };
type OutsideFamily = Exclude<Family, 'claude'>;
export type FamilyAgreement = Record<Family, { agree: number; both: number }>;
interface PersonRow { politician_id: string; name?: string; outcome?: string }
export interface Batch { dir: string; summaries: SummaryRow[]; checks: SummaryCheck[]; people: Map<string, PersonRow>; problems: string[]; rulings: RunnerRuling[] }
export type Verdict = 'passed' | 'held' | 'failed' | 'withheld';
export interface Evaluated {
  summary: SummaryRow; verdict: Verdict; allAgree: boolean; problems: string[]; checks: SummaryCheck[];
  /** Chris's ruling (rulings.jsonl) that released or failed a withheld summary, if any. */
  ruling?: RunnerRuling;
}

/**
 * A ruling on a summary the two Claude checks disagreed on (`withheld`), one line of `<batch>/rulings.jsonl`.
 * It counts only for the exact text (`text_sha256`) and only on a `withheld` row; it never turns a `failed` or `held`
 * row into a pass. If any ruling for the text says fail, the row fails.
 */
export const RunnerRulingSchema = z.object({
  politician_id: z.string().min(1), text_sha256: z.string().min(1),
  decision: z.enum(['pass', 'fail']), reason: z.string().min(1), at: z.string().datetime(),
}).strict();
export type RunnerRuling = z.infer<typeof RunnerRulingSchema>;

const readJsonl = (path: string) => readFileSync(path, 'utf8').split('\n').filter((l) => l.trim());

/** Read the batch: summaries, people (optional), checks.jsonl and claude-checks/*.json. Bad check files are listed in `problems`, never trusted. */
export function loadBatch(dir: string): Batch {
  const problems: string[] = [];
  const summaries = readJsonl(join(dir, 'summaries.jsonl')).map((l) => JSON.parse(l) as SummaryRow);
  const people = new Map<string, PersonRow>();
  if (existsSync(join(dir, 'people.json'))) {
    for (const p of JSON.parse(readFileSync(join(dir, 'people.json'), 'utf8')) as PersonRow[]) people.set(p.politician_id, p);
  }
  const checks: SummaryCheck[] = [];
  const take = (v: unknown, where: string) => {
    const p = SummaryCheckSchema.safeParse(v);
    if (p.success) { checks.push(p.data); return p.data; }
    problems.push(`${where}: not a valid check (${p.error.issues[0]?.message ?? 'schema'})`);
    return null;
  };
  const cf = join(dir, 'checks.jsonl');
  if (existsSync(cf)) {
    readJsonl(cf).forEach((l, i) => {
      let v: unknown;
      try { v = JSON.parse(l); } catch { problems.push(`checks.jsonl line ${i + 1}: not JSON`); return; }
      take(v, `checks.jsonl line ${i + 1}`);
    });
  }
  const cdir = join(dir, 'claude-checks');
  if (existsSync(cdir)) {
    for (const f of readdirSync(cdir).filter((n) => n.endsWith('.json')).sort()) {
      let v: unknown;
      try { v = JSON.parse(readFileSync(join(cdir, f), 'utf8')); } catch { problems.push(`claude-checks/${f}: not JSON`); continue; }
      // The checker template gives no `checker` or `at`; fill those two (never `family`) before validating.
      // A missing `checker` is named after the file (and the item, in an array), so two files count as two checks.
      const mtime = statSync(join(cdir, f)).mtime.toISOString();
      const items = Array.isArray(v) ? v : [v];
      for (const [i, raw] of items.entries()) {
        const auto = `claude-subagent:${f.replace(/\.json$/, '')}${items.length > 1 ? `#${i + 1}` : ''}`;
        const item = raw && typeof raw === 'object' && !Array.isArray(raw)
          ? { ...(raw as Record<string, unknown>), checker: (raw as any).checker ?? auto, at: (raw as any).at ?? mtime }
          : raw;
        const before = checks.length;
        const c = take(item, `claude-checks/${f}`);
        if (c && c.family !== 'claude') { checks.length = before; problems.push(`claude-checks/${f}: family is ${c.family}, not claude`); }
      }
    }
  }
  const rulings: RunnerRuling[] = [];
  const rf = join(dir, 'rulings.jsonl');
  if (existsSync(rf)) {
    readJsonl(rf).forEach((l, i) => {
      let v: unknown;
      try { v = JSON.parse(l); } catch { problems.push(`rulings.jsonl line ${i + 1}: not JSON`); return; }
      const p = RunnerRulingSchema.safeParse(v);
      if (p.success) rulings.push(p.data); else problems.push(`rulings.jsonl line ${i + 1}: not a valid ruling (${p.error.issues[0]?.message ?? 'schema'})`);
    });
  }
  return { dir, summaries, checks, people, problems, rulings };
}

const failedCheck = (c: SummaryCheck) => c.verdict === 'fail' || c.sentences.some((x) => x.verdict === 'fail');

/**
 * A check must give a verdict on every sentence of the summary (indexes exactly 0..n-1), whatever its family — the
 * outside checks are held to it by `toCheck`, and this holds the Claude check to it too. A check that skips a sentence
 * (or names one the summary does not have) becomes a failed check, with one failing entry per gap.
 */
export function requireCoverage(c: SummaryCheck, n: number): SummaryCheck {
  const have = new Set(c.sentences.map((x) => x.index));
  const missing = Array.from({ length: n }, (_, k) => k).filter((k) => !have.has(k));
  const extra = c.sentences.filter((x) => x.index >= n);
  if (!missing.length && !extra.length) return c;
  return {
    ...c, verdict: 'fail', sentences: [
      ...c.sentences,
      ...missing.map((k) => ({ index: k, verdict: 'fail' as const, reason: `${c.family} check skipped sentence ${k + 1}` })),
      ...extra.map((x) => ({ index: x.index, verdict: 'fail' as const, reason: `${c.family} check names sentence ${x.index + 1}, which the summary does not have` })),
    ],
  };
}

/** Why a row's code record no longer matches the code file; null when it matches. */
function codeDrift(s: SummaryRow, codeNow: CodeLookup): string | null {
  if (s.code_outcome === undefined || s.code_value === undefined || s.code_sha256 === undefined) {
    return 'code changed since check: the row carries no code record (re-run summary-assemble); row held';
  }
  const now = codeNow(s.politician_id);
  if ('error' in now) return `code changed since check: the code file is ${now.error}; row held`;
  const diffs: string[] = [];
  if (now.code_outcome !== s.code_outcome) diffs.push(`outcome ${s.code_outcome} -> ${now.code_outcome}`);
  if (now.code_value !== s.code_value) diffs.push(`value ${s.code_value} -> ${now.code_value}`);
  if (now.code_sha256 !== s.code_sha256) diffs.push('code file bytes');
  return diffs.length ? `code changed since check (${diffs.join(', ')}); row held` : null;
}

/**
 * One verdict per summary. A row whose stored sha256 is not the hash of its text is refused (held, with the reason).
 * With `codeNow`, a row whose code file changed since it was assembled (outcome, value or bytes) is held.
 */
export function evaluate(summaries: SummaryRow[], checks: SummaryCheck[], required: Family[], topicKey?: string, codeNow?: CodeLookup, rulings: RunnerRuling[] = []): Evaluated[] {
  const count = new Map<string, number>();
  for (const s of summaries) count.set(`${s.politician_id}|${s.topic_key}`, (count.get(`${s.politician_id}|${s.topic_key}`) ?? 0) + 1);
  return summaries.map((s) => {
    const problems: string[] = [];
    if (topicKey !== undefined && s.topic_key !== topicKey) problems.push(`topic_key ${s.topic_key} is not ${topicKey}; row refused`);
    const n = count.get(`${s.politician_id}|${s.topic_key}`) ?? 1;
    if (n > 1) problems.push(`duplicate: ${n} rows for this person and topic; every one refused`);
    const real = shownSha256(s.text);
    if (real !== s.sha256) problems.push(`stored sha256 ${s.sha256} is not the hash of the text (${real}); row refused`);
    if (codeNow) { const d = codeDrift(s, codeNow); if (d) problems.push(d); }
    const nSentences = s.cites?.length ?? splitSentences(s.text).length;
    const mine = checks
      .filter((c) => c.politician_id === s.politician_id && c.topic_key === s.topic_key && c.text_sha256 === real)
      .map((c) => requireCoverage(c, nSentences));
    let verdict: Verdict = problems.length ? 'held' : summaryVerdict(mine, real, required);
    // The two Claude checks disagree and nothing else failed: withheld, not shown, and listed as a one-person case
    // (spec 6.4). review.md is the case's evidence; a rulings.jsonl line can still release this exact text.
    const claude = mine.filter((c) => c.family === 'claude');
    if (verdict === 'failed' && claude.some(failedCheck) && claude.some((c) => !failedCheck(c))
      && !mine.some((c) => c.family !== 'claude' && failedCheck(c)) && missingChecks(mine, required).length === 0) verdict = 'withheld';
    let ruling: RunnerRuling | undefined;
    if (verdict === 'withheld') {
      const mineR = rulings.filter((r) => r.politician_id === s.politician_id && r.text_sha256 === real);
      ruling = mineR.find((r) => r.decision === 'fail') ?? mineR.find((r) => r.decision === 'pass');
      if (ruling) verdict = ruling.decision === 'pass' ? 'passed' : 'failed';
    }
    const allAgree = problems.length === 0 && missingChecks(mine, required).length === 0 && !mine.some(failedCheck);
    return { summary: s, verdict, allAgree, problems, checks: mine, ...(ruling ? { ruling } : {}) };
  });
}

/** Split a summary's text at each closing `[n]` + punctuation, so a failing sentence index can be shown as words. */
export function splitSentences(text: string): string[] {
  return text.split(/(?<=\[[\d,\s]+\][.!?])\s+/).filter(Boolean);
}

/**
 * `claude`: among summaries with two or more Claude checks on the text, how many got the same summary-level verdict
 * from every one of them (the checker's consistency; a flip is a disagreement). `gpt` / `gemini`: among summaries with
 * a Claude check and a check of that family, how many give the same summary-level verdict.
 */
export function familyAgreement(ev: Evaluated[]): FamilyAgreement {
  const verdictOf = (cs: SummaryCheck[], f: Family) => {
    const x = cs.filter((c) => c.family === f);
    return x.length === 0 ? null : x.some(failedCheck) ? 'fail' : 'pass';
  };
  const out: FamilyAgreement = { claude: { agree: 0, both: 0 }, gpt: { agree: 0, both: 0 }, gemini: { agree: 0, both: 0 } };
  for (const e of ev) {
    const cl = e.checks.filter((c) => c.family === 'claude');
    if (new Set(cl.map((c) => c.checker)).size < 2) continue;
    out.claude.both += 1;
    if (new Set(cl.map((c) => failedCheck(c))).size === 1) out.claude.agree += 1;
  }
  for (const f of ['gpt', 'gemini'] as const) {
    for (const e of ev) {
      const cl = verdictOf(e.checks, 'claude'); const o = verdictOf(e.checks, f);
      if (cl === null || o === null) continue;
      out[f].both += 1;
      if (cl === o) out[f].agree += 1;
    }
  }
  return out;
}

const pct = (a: number, b: number) => `${((a / b) * 100).toFixed(0)}%`;
const LABEL: Record<OutsideFamily, string> = { gpt: 'GPT', gemini: 'Gemini' };
/**
 * "the two Claude checks agree on 2 of 3 (67%)", then each outside family that checked anything:
 * "GPT agrees with Claude on 1 of 3 (33%)".
 */
export function familyAgreementText(fa: FamilyAgreement): string {
  const parts = [fa.claude.both
    ? `the two Claude checks agree on ${fa.claude.agree} of ${fa.claude.both} (${pct(fa.claude.agree, fa.claude.both)})`
    : 'the two Claude checks agree on 0 of 0 (no summary has both)'];
  for (const f of ['gpt', 'gemini'] as const) {
    if (fa[f].both) parts.push(`${LABEL[f]} agrees with Claude on ${fa[f].agree} of ${fa[f].both} (${pct(fa[f].agree, fa[f].both)})`);
  }
  return parts.join('; ');
}

export function writeReports(dir: string, b: Batch, ev: Evaluated[], topicKey: string): { agreement: number; familyAgreement: FamilyAgreement; passed: number; held: number; failed: number; withheld: number } {
  const name = (id: string) => b.people.get(id)?.name ?? id;
  const outcome = (id: string) => b.people.get(id)?.outcome ?? '';
  const agreement = agreementRate(ev.map((e) => ({ all_agree: e.allAgree })));
  const fa = familyAgreement(ev);
  const passed = ev.filter((e) => e.verdict === 'passed');
  const notPassed = ev.filter((e) => e.verdict === 'held' || e.verdict === 'failed');
  const withheld = ev.filter((e) => e.verdict === 'withheld');
  const table = ['| Person | Outcome | Verdict | Every check agrees |', '| --- | --- | --- | --- |',
    ...ev.map((e) => `| ${name(e.summary.politician_id)} | ${outcome(e.summary.politician_id)} | ${e.verdict} | ${e.allAgree ? 'yes' : 'no'} |`)].join('\n');
  const preview = [
    `# Position summaries to write: ${topicKey}`, '',
    `${passed.length} of ${ev.length} passed every check. All-pass rate ${(agreement * 100).toFixed(0)}% (both Claude checks present and passing, and no other check failing).`, '',
    `Verdict agreement, per summary: ${familyAgreementText(fa)}.`, '', table, '',
    ...passed.flatMap((e) => [
      `## ${name(e.summary.politician_id)}`, '', ...(e.ruling ? [`(The checks disagreed; Chris ruled pass: ${e.ruling.reason})`, ''] : []), e.summary.text, '',
      ...e.summary.sources.map((u, i) => `${i + 1}. ${u}`), '',
    ]),
  ].join('\n');
  writeFileSync(join(dir, 'PREVIEW.md'), preview);

  const heldMd = [`# Held and failed summaries: ${topicKey}`, '', `${notPassed.length} of ${ev.length}.`, '',
    ...notPassed.flatMap((e) => {
      const sents = e.summary.sentences ?? splitSentences(e.summary.text);
      const lines = [`## ${name(e.summary.politician_id)} (${e.summary.politician_id}) — ${e.verdict}`, '', e.summary.text, ''];
      for (const p of e.problems) lines.push(`- PROBLEM: ${p}`);
      for (const m of missingChecks(e.checks, REQUIRED)) lines.push(`- ${m}`);
      for (const c of e.checks) {
        lines.push(`- ${c.checker} (${c.family}): ${c.verdict}`);
        for (const s of c.sentences) {
          lines.push(`  - sentence ${s.index + 1} ${s.verdict}${s.verdict === 'fail' && sents[s.index] ? ` — "${sents[s.index]}"` : ''}: ${s.reason}`);
        }
      }
      return [...lines, ''];
    })].join('\n');
  writeFileSync(join(dir, 'held.md'), heldMd);

  // review.md: the evidence for each withheld summary (the two Claude checks disagreed). Per sentence any check failed,
  // every check's verdict and reason. Each is also a one-person case (one-person-cases.tsv); nothing is written for it.
  const reviewMd = [`# Withheld summaries (the two Claude checks disagreed): ${topicKey}`, '',
    `${withheld.length} of ${ev.length}. Each is not shown, and is listed in one-person-cases.tsv (cause summary-checkers-disagree).`,
    'To release one text later, Chris adds one line per person to `rulings.jsonl` in this folder and the dry run is run',
    'again. A ruling counts only for this exact text.', '',
    ...withheld.flatMap((e) => {
      const sents = e.summary.sentences ?? splitSentences(e.summary.text);
      const lines = [`## ${name(e.summary.politician_id)} (${e.summary.politician_id})`, '', e.summary.text, ''];
      const failing = [...new Set(e.checks.flatMap((c) => c.sentences.filter((x) => x.verdict === 'fail').map((x) => x.index)))].sort((a, z) => a - z);
      for (const k of failing) {
        lines.push(`- sentence ${k + 1}: "${sents[k] ?? ''}"`);
        for (const c of e.checks) {
          const x = c.sentences.find((y) => y.index === k);
          lines.push(`  - ${c.checker}: ${x?.verdict ?? 'no verdict'} — ${x?.reason ?? ''}`);
        }
      }
      lines.push('', '```', JSON.stringify({ politician_id: e.summary.politician_id, text_sha256: shownSha256(e.summary.text), decision: 'pass|fail', reason: '<why>', at: '<ISO time>' }), '```', '');
      return lines;
    })].join('\n');
  writeFileSync(join(dir, 'review.md'), reviewMd);
  return { agreement, familyAgreement: fa, passed: passed.length, held: ev.filter((e) => e.verdict === 'held').length, failed: ev.filter((e) => e.verdict === 'failed').length, withheld: withheld.length };
}

const BASELINE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data', 'stance-source-baseline.json');

/**
 * `<politician_id>:<topic_id>:<season_id>` of the one-page sites recorded as exceptions. topic-stage5-write.ts already
 * honoured them; this write did not, so a person got an outcome and no explanation (homelessness-response, 2026-12-28).
 */
export function recordedBareSites(): Set<string> {
  const baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as { rows: Record<string, string[]> };
  return new Set(baseline.rows.PRIMARY_SITE_NO_PATH ?? []);
}

export interface WriteResult { written: string[]; created: string[]; refused: { politician_id: string; reason: string }[] }

/**
 * The write, in one transaction. Season re-checked inside (held FOR SHARE). Old reasoning/sources are selected for every
 * passed person and appended to old-context.jsonl before the first UPDATE. A person with no context row is refused,
 * except a `doesnt-fit` person (ruling 2026-12-01): when the database records that same outcome for this season and
 * the person has no answer for the topic in any season (or their newest one is a blank), the write creates their blank answer (value 0) and a context
 * row carrying the checked summary, recorded first in created-rows.jsonl. A person with an older answer belongs to the
 * review queue; a summary never creates a seat. `commit: false` (--check-db) runs the same statements, writes no file
 * and ends in ROLLBACK.
 */
export async function applyWrite(q: Query, o: { rows: Evaluated[]; topicKey: string; seasonId: string; dir: string; editorId?: string; commit?: boolean; runId?: string; bareAllowed?: ReadonlySet<string> }): Promise<WriteResult> {
  const commit = o.commit ?? true;
  const written: string[] = [];
  const created: string[] = [];
  const refused: WriteResult['refused'] = [];
  await q('BEGIN');
  try {
    const { rows: sr } = await q('SELECT status FROM inform.seasons WHERE id = $1 FOR SHARE', [o.seasonId]);
    if (sr[0]?.status !== 'draft') throw new Error(`season ${o.seasonId} is no longer a draft (${sr[0]?.status ?? 'missing'}); nothing written`);
    const { rows: tr } = await q('SELECT id::text AS id FROM inform.compass_topics WHERE topic_key = $1', [o.topicKey]);
    if (tr.length !== 1) throw new Error(`topic "${o.topicKey}" not found in inform.compass_topics; nothing written`);
    const topicId = tr[0].id as string;
    const { rows: pr } = await q('SELECT topic_revision_id::text AS topic_revision_id FROM inform.season_questions WHERE season_id = $1 AND topic_id = $2', [o.seasonId, topicId]);
    if (pr.length !== 1) throw new Error(`season ${o.seasonId} pins topic "${o.topicKey}" ${pr.length} times, not once; nothing written`);
    const revisionId = pr[0].topic_revision_id as string;

    const todo: { e: Evaluated; sources: string[]; old: { reasoning: string | null; sources: string[] | null } }[] = [];
    const toCreate: Evaluated[] = [];
    for (const e of o.rows) {
      const pid = e.summary.politician_id;
      const { rows } = await q(
        'SELECT reasoning, sources FROM inform.politician_context WHERE politician_id = $1 AND topic_id = $2 AND season_id = $3',
        [pid, topicId, o.seasonId]);
      const refuse = (reason: string) => refused.push({ politician_id: pid, reason });
      // A stored finding can carry a bare site root; never let it overwrite the precise link the row already has.
      const sources = keepPreciseSources(e.summary.sources, rows[0]?.sources ?? null);
      const broken = brokenSources(sources);
      if (broken.length > 0) { refuse(`a source is not one plain address (${broken.join(' ; ')}); correct it in the finding and the summary`); continue; }
      if (wouldBecomeBare(sources, rows[0]?.sources ?? null) && !o.bareAllowed?.has(`${pid}:${topicId}:${o.seasonId}`)) {
        refuse(`every source is a bare site address (${sources.filter(isBareRoot).join(', ')}); cite the page or section that carries the words. `
          + 'If the site has only one page, add the row to data/stance-source-baseline.json (PRIMARY_SITE_NO_PATH) through a PR first');
        continue;
      }
      if (e.summary.code_outcome === 'seated' && onlyPlainBallotpedia(sources)) {
        refuse(`every source is a plain Ballotpedia page (${sources.join(', ')}); if the words are the person's own survey answer (check-survey-passages.ts), link the section: <page>#Campaign_themes. If not, cite the record behind it`);
        continue;
      }
      if (rows.length > 0) { todo.push({ e, sources, old: rows[0] }); continue; }
      if (e.summary.code_outcome !== 'doesnt-fit') { refuse('no context row in the draft season (a summary never creates a seat)'); continue; }
      const { rows: or } = await q(
        'SELECT outcome FROM inform.topic_research_outcomes WHERE politician_id = $1 AND topic_id = $2 AND season_id = $3',
        [pid, topicId, o.seasonId]);
      if (or[0]?.outcome !== 'doesnt-fit') { refuse(`no context row, and the database outcome for this season is ${or[0]?.outcome ?? 'missing'}, not doesnt-fit; write the code first`); continue; }
      // @zero-scope: counts-blanks — a 0 is a blank voters already see. Only a rung needs the review queue: the queue
      // itself writes nothing for a blank over a blank (stancePublishPolicy.decideBlank), which left these people with none.
      const { rows: ar } = await q(
        `SELECT a.value::float8 AS value, a.season_id = $3 AS in_draft
           FROM inform.politician_answers a JOIN inform.seasons s ON s.id = a.season_id
          WHERE a.politician_id = $1 AND a.topic_id = $2 ORDER BY s.number DESC LIMIT 1`, [pid, topicId, o.seasonId]);
      if (ar.length > 0 && (ar[0].in_draft || Number(ar[0].value) !== 0)) { refuse('no context row, but the person has an answer for this topic in some season; that goes through the review queue'); continue; }
      if (!o.editorId) { refuse('no context row; creating the blank rows needs --editor-id <uuid>'); continue; }
      toCreate.push(e);
    }
    const savedAt = new Date().toISOString();
    if (commit && todo.length) {
      appendFileSync(join(o.dir, 'old-context.jsonl'), todo.map(({ e, old }) => JSON.stringify({
        saved_at: savedAt, politician_id: e.summary.politician_id, topic_id: topicId, season_id: o.seasonId,
        reasoning: old.reasoning, sources: old.sources,
      }) + '\n').join(''));
    }
    if (commit && toCreate.length) {
      appendFileSync(join(o.dir, 'created-rows.jsonl'), toCreate.map((e) => JSON.stringify({
        run_id: o.runId ?? null, saved_at: savedAt, politician_id: e.summary.politician_id, topic_id: topicId, season_id: o.seasonId,
        topic_revision_id: revisionId, created: ['politician_answers', 'politician_context'],
      }) + '\n').join(''));
    }
    for (const { e, sources } of todo) {
      const r = await q(
        `UPDATE inform.politician_context
            SET reasoning = $4, sources = $5::text[], summary_sha256 = $6, updated_at = now()
          WHERE politician_id = $1 AND topic_id = $2 AND season_id = $3`,
        [e.summary.politician_id, topicId, o.seasonId, e.summary.text, sources, e.summary.sha256]);
      if (r.rowCount !== 1) throw new Error(`UPDATE for ${e.summary.politician_id} changed ${r.rowCount ?? 0} rows; nothing written`);
      written.push(e.summary.politician_id);
    }
    for (const e of toCreate) {
      const pid = e.summary.politician_id;
      // @zero-scope: writes a blank (value 0), never a position; displays and averages exclude it.
      const a = await q(
        `INSERT INTO inform.politician_answers (politician_id, topic_id, season_id, value, topic_revision_id, editor_id)
         VALUES ($1, $2, $3, 0, $4, $5)`,
        [pid, topicId, o.seasonId, revisionId, o.editorId]);
      if (a.rowCount !== 1) throw new Error(`answer INSERT for ${pid} added ${a.rowCount ?? 0} rows; nothing written`);
      const c = await q(
        `INSERT INTO inform.politician_context (politician_id, topic_id, season_id, reasoning, sources, summary_sha256, topic_revision_id, editor_id)
         VALUES ($1, $2, $3, $4, $5::text[], $6, $7, $8)`,
        [pid, topicId, o.seasonId, e.summary.text, e.summary.sources, e.summary.sha256, revisionId, o.editorId]);
      if (c.rowCount !== 1) throw new Error(`context INSERT for ${pid} added ${c.rowCount ?? 0} rows; nothing written`);
      created.push(pid);
    }
    await q(commit ? 'COMMIT' : 'ROLLBACK');
  } catch (err) {
    await q('ROLLBACK');
    throw err;
  }
  return { written, created, refused };
}

export interface RunResult extends WriteResult { applied: boolean; checkedDb: boolean; passed: number; held: number; failed: number; withheld: number; cases: { added: number; listed: number }; agreement: number; familyAgreement: FamilyAgreement; problems: string[] }

const ONE_PERSON = join(dirname(fileURLToPath(import.meta.url)), 'one_person.py');

/**
 * Append each withheld summary as a one-person case (cause summary-checkers-disagree): python3 -I one_person.py add,
 * an argument list, no shell. Any failure throws, so the run stops before any write and no case is lost silently.
 */
export function addWithheldCases(stage5: string, unit: string, rows: Evaluated[]): { added: number; listed: number } {
  let added = 0; let listed = 0;
  for (const e of rows.filter((x) => x.verdict === 'withheld')) {
    const sents = e.summary.sentences ?? splitSentences(e.summary.text);
    const sha = shownSha256(e.summary.text).slice(0, 12);
    const side = (code: 'pass' | 'fail', cs: SummaryCheck[]) => `${code}|` + cs.map((c) => {
      const bad = c.sentences.filter((x) => x.verdict === 'fail');
      return `${c.checker}: ` + (bad.length ? bad.map((x) => `sentence ${x.index + 1} "${(sents[x.index] ?? '').slice(0, 120)}": ${x.reason}`).join('; ') : 'every sentence shown');
    }).join(' / ') + ` (text ${sha})`;
    const claude = e.checks.filter((c) => c.family === 'claude');
    const findings = [...new Set((e.summary.cites ?? []).flat())].join(',');
    const args = ['-I', ONE_PERSON, 'add', '--stage5', stage5, '--person', e.summary.politician_id, '--unit', unit,
      '--cause', 'summary-checkers-disagree', '--findings', findings,
      '--sides', side('pass', claude.filter((c) => !failedCheck(c))), side('fail', claude.filter(failedCheck)), '--from', 'summary-write'];
    let out: string;
    try {
      out = execFileSync('python3', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      const x = err as { status?: number; stderr?: string; message: string };
      throw new Error(`could not add ${e.summary.politician_id} to one-person-cases.tsv (one_person.py exit ${x.status ?? '?'}: ${(x.stderr || x.message).replace(/\s+/g, ' ').trim()}); nothing written`, { cause: err });
    }
    if (out.startsWith('added')) added += 1; else listed += 1;
  }
  return { added, listed };
}

/**
 * What allows an --apply: the runner's words, or (`auto`) auto_yes.py's summary-write log for this batch, checked
 * with no database: the log (verifyAutoLog) and the automatic writer's editor id. Throws when nothing allows it.
 */
export function allowApply(o: { apply?: boolean; checkDb?: boolean; yes?: string; auto?: string; editorId?: string }, dir: string): string | undefined {
  if (o.auto !== undefined) {
    if (o.yes !== undefined) throw new Error('--auto acts on auto_yes.py\'s checks, not on a person\'s words: pass --auto or --yes, not both; nothing written');
    if (!o.apply || o.checkDb) throw new Error('--auto allows --apply only (not --check-db, not a dry run); nothing written');
    const r = checkAuto({ logPath: o.auto, sets: ['summary-write'], baseDir: dir, editorId: o.editorId });
    if (!r.ok) throw new Error(`--auto refused; nothing written:\n- ${r.problems.join('\n- ')}`);
    return r.recorded;
  }
  if (o.apply && !(o.yes ?? '').trim()) throw new Error('--apply needs --yes "<the runner\'s words>" or --auto <auto_yes.py log>; nothing written');
  return o.apply ? o.yes : undefined;
}

export async function run(o: { profile: string; batch: string; q?: Query; apply?: boolean; yes?: string; auto?: string; editorId?: string; checkDb?: boolean; unit?: string }): Promise<RunResult> {
  const profile = JSON.parse(readFileSync(o.profile, 'utf8')) as { topic_key: string; stage5: string };
  const dir = join(profile.stage5, 'summaries', o.batch);
  // Before the reports are rewritten: PREVIEW.md and held.md are among the files an auto log hashes.
  const allowedBy = allowApply(o, dir);
  const b = loadBatch(dir);
  const ev = evaluate(b.summaries, b.checks, REQUIRED, profile.topic_key, (pid) => readCodeRecord(join(profile.stage5, 'codes', `${pid}.json`)), b.rulings);
  const rep = writeReports(dir, b, ev, profile.topic_key);
  // Before any write: a withheld summary that cannot be recorded as a case stops the run.
  const cases = addWithheldCases(profile.stage5, o.unit ?? o.batch, ev);
  let result: WriteResult = { written: [], created: [], refused: [] };
  if (o.checkDb && !o.apply) {
    if (!o.q) throw new Error('--check-db needs a database connection');
    const season = await resolveSeasonTarget('draft', o.q);
    assertDraftSeason(season);
    result = await applyWrite(o.q, { rows: ev.filter((e) => e.verdict === 'passed'), topicKey: profile.topic_key, seasonId: season.id, dir, editorId: o.editorId, commit: false, bareAllowed: recordedBareSites() });
  } else if (o.apply) {
    if (!o.q) throw new Error('--apply needs a database connection');
    const season = await resolveSeasonTarget('draft', o.q);
    assertDraftSeason(season);
    // created-rows.jsonl is written before the INSERTs, so a rolled-back run leaves lines there; only a run_id that
    // write-log.jsonl also carries (written after COMMIT) names rows that exist. An undo trusts nothing else.
    const runId = randomUUID();
    result = await applyWrite(o.q, { rows: ev.filter((e) => e.verdict === 'passed'), topicKey: profile.topic_key, seasonId: season.id, dir, editorId: o.editorId, runId, bareAllowed: recordedBareSites() });
    appendFileSync(join(dir, 'write-log.jsonl'), JSON.stringify({ run_id: runId, at: new Date().toISOString(), yes: allowedBy, written: result.written, created: result.created, refused: result.refused }) + '\n');
  }
  return { ...result, applied: !!o.apply, checkedDb: !!o.checkDb && !o.apply, ...rep, cases, problems: b.problems };
}

async function main(argv: string[]): Promise<void> {
  const { flags } = parseArgs(argv);
  const last = (k: string) => flags.get(k)?.[flags.get(k)!.length - 1];
  const profile = last('profile'); const batch = last('batch');
  if (!profile || !batch) { console.error('usage: summary-write.ts --profile <topic-profile.json> --batch <name> [--check-db] [--apply (--yes "<runner\'s words>" | --auto <log>)] [--editor-id <uuid>] [--unit <xx>]'); process.exit(2); }
  const apply = flags.has('apply');
  const checkDb = flags.has('check-db');
  const editorId = last('editor-id');
  const unit = last('unit');
  const auto = flags.has('auto') ? (last('auto') ?? '') : undefined;
  const yes = last('yes');
  if (apply || checkDb || auto !== undefined) {
    // The whole --auto refusal (log, editor id) and the --yes check, before any database connection.
    try {
      const prof = JSON.parse(readFileSync(profile, 'utf8')) as { stage5: string };
      allowApply({ apply, checkDb, yes, auto, editorId }, join(prof.stage5, 'summaries', batch));
    } catch (e) { console.error((e as Error).message); process.exit(1); }
    const { pool } = await import('../../src/lib/db.js');
    const client = await pool.connect();
    const q: Query = (sql, params) => client.query(sql, params as unknown[]);
    try { await finish(await run({ profile, batch, q, apply, yes, auto, editorId, checkDb, unit })); } finally { client.release(); await pool.end(); }
    return;
  }
  await finish(await run({ profile, batch, unit }));
}

/** The run's one-line tally: counts, the all-pass rate, how often the two Claude checks agree, and any outside family's agreement. */
export function summaryLine(r: Pick<RunResult, 'passed' | 'held' | 'failed' | 'agreement' | 'familyAgreement'> & { withheld?: number }): string {
  return `passed ${r.passed}, held ${r.held}, failed ${r.failed}, withheld ${r.withheld ?? 0} (checks disagree: one-person cases, not shown); all-pass rate ${(r.agreement * 100).toFixed(0)}%; ${familyAgreementText(r.familyAgreement)}`;
}

function finish(r: RunResult): void {
  for (const p of r.problems) console.log(`WARNING: ${p}`);
  console.log(summaryLine(r));
  if (r.withheld) console.log(`one-person cases: ${r.cases.added} added, ${r.cases.listed} already listed (one-person-cases.tsv; evidence in review.md)`);
  if (r.applied || r.checkedDb) {
    const would = r.checkedDb ? 'would ' : '';
    console.log(`${would}update ${r.written.length}: ${r.written.join(', ')}`);
    console.log(`${would}create blank rows for ${r.created.length}: ${r.created.join(', ')}`);
    for (const x of r.refused) console.log(`REFUSED ${x.politician_id}: ${x.reason}`);
    if (r.checkedDb) console.log('check-db: rolled back; nothing written to the database.');
  } else console.log('dry run: nothing written to the database. See PREVIEW.md, held.md and review.md.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error((e as Error).message); process.exit(1); });
}
