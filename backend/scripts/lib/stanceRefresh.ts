/**
 * stanceRefresh — rewrite a stored context row and its evidence when the stance VALUE is unchanged
 * (stancePublishPolicy `refresh`; runner, 2026-12-01: "we should allow rewrites of evidence or summaries even if the
 * stance itself did not change").
 *
 * Why: a re-code that keeps a seat (or a blank) but rewords the reasoning, or cites other findings for the same seat,
 * used to be `unchanged` — the verifier wrote nothing, so politician_context kept the old reasoning and citations
 * (gun-policy mn-03-stale, 2026-12-01: 11 re-coded people, 0 rows refreshed).
 *
 *   planRefresh   pure: what differs between the stored row and this batch's row (reasoning, sources, evidence).
 *   applyRefresh  one transaction per pair: re-checks the value and the stored row, appends the old content to the
 *                 undo file, then updates the context row, rewrites/removes/adds evidence. Never touches the value.
 *
 * Rules:
 * - 🔴 Never the value. The answer row is locked and must still hold the proposed value, or nothing is written.
 * - 🔴 Never a written position summary. A row whose summary_sha256 is the hash of its own reasoning belongs to Stage 7b
 *   (summary-write.ts); the policy leaves it `unchanged` (summary-written) and applyRefresh repeats the guard. A hash
 *   of some OTHER text is left over from a blank a seat has since replaced (approval rewrites the reasoning and not the
 *   hash): the row is no summary, it is refreshed, and the hash is cleared (24 fossil-fuels seats, 2026-12-24).
 * - Never creates a row: no stored context row = nothing to refresh.
 * - A person's human-verified citation (batch `quote-checked-…`, before 2026-12-27 `human-review-…`, written on approval) is kept, and its URL stays in
 *   `sources`.
 * - Words a repair script stored (`isScriptRepaired`) are kept too, with their address at the end of `sources`: the batch never
 *   proposes them, because the verifier's name rule refuses them (DE-338). When the old explanation quoted them and the new one does
 *   not, they go like any other quote: they were stored only to back that quotation, and a reader would see words and an address the
 *   text no longer speaks of. They are named in the preview and saved in the undo file. When the old explanation did not quote them
 *   either (it only described the paper), nothing here can tell, so they stay.
 * - Undo: before any write, one JSON line goes to the undo file with the old reasoning, sources and every evidence row
 *   removed or rewritten (all columns); a second line with `committed: true` follows the COMMIT. Only a run_id with a
 *   committed line names a change that happened.
 */
import { appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { plain, quotesStored } from '../../src/lib/wordsNotStored.js';
import type { RefreshField } from './stancePublishPolicy.js';
import { accumulateEvidence, type EvidenceInsertRow } from '../../src/lib/researchEvidenceService.js';
import type { Queryable } from '../../src/lib/seasonService.js';

export interface StoredEvidence {
  id: string;
  source_url: string;
  snippet_index: number;
  snippet: string;
  batch_id: string | null;
  verified_at?: string | null;
  source_date?: string | null;
  source_date_precision?: string | null;
}
export interface StoredContext {
  reasoning: string | null;
  sources: string[] | null;
  summary_sha256: string | null;
  evidence: StoredEvidence[];
}
export interface ProposedEvidence { source_url: string; snippet_index: number; snippet: string }
export interface ProposedContext { reasoning: string; sources: string[]; evidence: ProposedEvidence[] }

export interface RefreshPlan {
  changed: RefreshField[];
  oldReasoning: string | null;
  oldSources: string[];
  /** The reasoning and sources the row will hold after the refresh. */
  reasoning: string;
  sources: string[];
  add: ProposedEvidence[];
  change: { id: string; source_url: string; snippet_index: number; oldSnippet: string; newSnippet: string }[];
  remove: StoredEvidence[];
  keptHuman: StoredEvidence[];
  /** Words a repair script stored that this batch keeps. */
  keptRepaired: StoredEvidence[];
}

/** A citation added by hand on approval (resolveResearchReview): never removed by a refresh. `human-review-` is the prefix
 * used until 2026-12-27; many rows still carry it. */
export const isHumanVerified = (e: StoredEvidence): boolean => /^(quote-checked|human-review)-/.test(e.batch_id ?? '');

/** Every script that stores missing words by hand writes this batch_id prefix (STAGE5.md step 16). */
const REPAIR_PREFIX = 'words-not-stored-';
/** Repairs written before the prefix was the rule (2026-12-27 and 28). Do not add to this list: use the prefix. */
const OLDER_REPAIRS = new Set(['2020-e65-quotes', '2020-e70-w1', '2020-e71-w1', 'ab-quotes-39b', 'hr24-z35-quotes', 'hw-2', 'hw-3',
  'quote-speaker-3', 'rcv-w333-2']);
/** Words a script stored from our copy of the page. Not hand-checked: nobody read them again on approval. */
export const isScriptRepaired = (e: StoredEvidence): boolean =>
  (e.batch_id ?? '').startsWith(REPAIR_PREFIX) || OLDER_REPAIRS.has(e.batch_id ?? '');

// A blank's context opens "Blank in Season N (reason) — researched on YYYY-MM-DD." (resolveResearchReview). The date
// is when the row was written, not part of what it says, so it is not a change.
const BLANK_DATE = /^(Blank in Season \d+ \([^)]*\) — researched on )\d{4}-\d{2}-\d{2}\./;
const comparable = (r: string | null): string => (r ?? '').trim().replace(BLANK_DATE, '$1<date>.');

const key = (e: { source_url: string; snippet_index: number }) => `${e.source_url}\u0000${e.snippet_index}`;

export function planRefresh(stored: StoredContext, proposed: ProposedContext): RefreshPlan {
  const oldSources = stored.sources ?? [];
  const keptHuman = stored.evidence.filter(isHumanVerified);
  const keptRepaired = stored.evidence.filter((e) => isScriptRepaired(e)
    && !proposed.evidence.some((p) => p.source_url === e.source_url && plain(p.snippet).includes(plain(e.snippet)))
    && !(quotesStored(stored.reasoning, [e.snippet]) && !quotesStored(proposed.reasoning, [e.snippet])));
  const machine = stored.evidence.filter((e) => !isHumanVerified(e) && !keptRepaired.includes(e));
  const storedByKey = new Map(machine.map((e) => [key(e), e]));
  // A kept repair can hold the page and number of a new passage, and the table would drop the new one without an error: give it the number it
  // already has in the draft, or the next free one on that page.
  const taken = new Set(keptRepaired.map(key));
  const used = new Set([...stored.evidence, ...proposed.evidence].map(key));
  const evidence = proposed.evidence.map((p) => {
    if (!taken.has(key(p))) return p;
    let n = machine.find((e) => e.source_url === p.source_url && e.snippet === p.snippet)?.snippet_index;
    if (n === undefined) for (n = p.snippet_index + 1; used.has(key({ ...p, snippet_index: n })); n++);
    used.add(key({ ...p, snippet_index: n }));
    return { ...p, snippet_index: n };
  });
  const proposedKeys = new Set(evidence.map(key));

  const add: ProposedEvidence[] = [];
  const change: RefreshPlan['change'] = [];
  for (const p of evidence) {
    const s = storedByKey.get(key(p));
    if (!s) add.push(p);
    else if (s.snippet !== p.snippet) {
      change.push({ id: s.id, source_url: p.source_url, snippet_index: p.snippet_index, oldSnippet: s.snippet, newSnippet: p.snippet });
    }
  }
  const remove = machine.filter((e) => !proposedKeys.has(key(e)));

  const keptUrls = new Set([...keptHuman, ...keptRepaired].map((e) => e.source_url));
  const sources = [...new Set([...proposed.sources, ...oldSources.filter((u) => keptUrls.has(u))])];

  const changed: RefreshField[] = [];
  if (comparable(stored.reasoning) !== comparable(proposed.reasoning)) changed.push('reasoning');
  const a = new Set(oldSources);
  if (a.size !== new Set(sources).size || sources.some((u) => !a.has(u))) changed.push('sources');
  if (add.length || change.length || remove.length) changed.push('evidence');

  return {
    changed, oldReasoning: stored.reasoning, oldSources, reasoning: proposed.reasoning, sources,
    add, change, remove, keptHuman, keptRepaired,
  };
}

const quotations = (r: string | null): string => ((r ?? '').replace(/[“”]/g, '"').match(/"[^"]*"/g) ?? [])
  .map((q) => q.slice(1, -1).replace(/[’‘]/g, "'").replace(/[.,;:\s]+$/, '')).filter(Boolean).sort().join('\u0000');

/**
 * `--text-only`: keep the stored sources and evidence exactly as they are and change the reasoning alone. Only when
 * the new reasoning quotes the same passages as the stored one (`allowed` = ladder wording, which is ours and may be
 * added); otherwise the plan comes back as it was, and the policy leaves the row alone.
 */
export function textOnlyPlan(p: RefreshPlan, allowed: string[] = []): RefreshPlan {
  const ours = new Set(allowed.map((a) => quotations(`"${a}"`)));
  const own = (r: string | null) => quotations(r).split('\u0000').filter((q) => !ours.has(q)).join('\u0000');
  if (!p.changed.includes('reasoning') || own(p.oldReasoning) !== own(p.reasoning)) return p;
  return { ...p, changed: ['reasoning'], sources: p.oldSources, add: [], change: [], remove: [] };
}

/** The row holds a Stage 7b position summary: its hash is the hash of the text it holds now (the test voters' page uses). */
export function isWrittenSummary(ctx: { reasoning: string | null; summary_sha256: string | null }): boolean {
  return ctx.summary_sha256 !== null && ctx.reasoning !== null
    && ctx.summary_sha256 === createHash('sha256').update(ctx.reasoning, 'utf8').digest('hex');
}

type Client = Queryable;

export interface ApplyRefreshArgs {
  politicianId: string;
  topicId: string;
  seasonId: string;
  value: number;
  plan: RefreshPlan;
  editorId: string;
  batchId: string;
  undoPath: string;
  runId: string;
}

/**
 * Write one refresh, in one transaction on `c`. Throws (after ROLLBACK) when the value, the stored reasoning or the
 * summary guard no longer match what was planned. Returns how many evidence rows were inserted (an insert can be
 * dropped by the table's unique index; accumulateEvidence names each one it did not store, DE-326).
 */
export async function applyRefresh(c: Client, a: ApplyRefreshArgs): Promise<{ inserted: number; attempted: number }> {
  const { plan } = a;
  const pair = [a.politicianId, a.topicId, a.seasonId];
  await c.query<any>('BEGIN');
  try {
    const ans = await c.query<any>(
      `SELECT value FROM inform.politician_answers WHERE politician_id = $1 AND topic_id = $2 AND season_id = $3 FOR UPDATE`, pair);
    if (ans.rows.length !== 1 || Number(ans.rows[0].value) !== a.value) {
      throw new Error(`the stored value is ${ans.rows[0]?.value ?? 'missing'}, not ${a.value}; a refresh never changes a value — nothing written`);
    }
    const ctx = await c.query<any>(
      `SELECT reasoning, sources, summary_sha256 FROM inform.politician_context
        WHERE politician_id = $1 AND topic_id = $2 AND season_id = $3 FOR UPDATE`, pair);
    if (ctx.rows.length !== 1) throw new Error('no context row to refresh — nothing written');
    if (isWrittenSummary(ctx.rows[0])) throw new Error('the row now holds a position summary (summary_sha256 matches its text) — nothing written');
    const staleHash: string | null = ctx.rows[0].summary_sha256;
    if (ctx.rows[0].reasoning !== plan.oldReasoning) throw new Error('the stored reasoning changed since the dry run — nothing written; run it again');

    appendFileSync(a.undoPath, JSON.stringify({
      run_id: a.runId, saved_at: new Date().toISOString(), batch_id: a.batchId,
      politician_id: a.politicianId, topic_id: a.topicId, season_id: a.seasonId, value: a.value, changed: plan.changed,
      old: { reasoning: plan.oldReasoning, sources: plan.oldSources, summary_sha256: staleHash },
      removed_evidence: plan.remove, rewritten_evidence: plan.change.map((x) => ({ id: x.id, source_url: x.source_url, snippet_index: x.snippet_index, snippet: x.oldSnippet })),
    }) + '\n');

    const upd = await c.query<any>(
      `UPDATE inform.politician_context
          SET reasoning = $4, sources = $5::text[], editor_id = $6, summary_sha256 = NULL, updated_at = now()
        WHERE politician_id = $1 AND topic_id = $2 AND season_id = $3 AND reasoning IS NOT DISTINCT FROM $7
          AND summary_sha256 IS NOT DISTINCT FROM $8`,
      [...pair, plan.reasoning, plan.sources, a.editorId, plan.oldReasoning, staleHash]);
    if (upd.rowCount !== 1) throw new Error(`context UPDATE changed ${upd.rowCount ?? 0} rows, not 1 — nothing written`);

    if (plan.remove.length) {
      const del = await c.query<any>(
        `DELETE FROM inform.politician_context_evidence
          WHERE id::text = ANY($4::text[]) AND politician_id = $1 AND topic_id = $2 AND season_id = $3`,
        [...pair, plan.remove.map((e) => e.id)]);
      if (del.rowCount !== plan.remove.length) throw new Error(`evidence DELETE removed ${del.rowCount ?? 0} of ${plan.remove.length} rows — nothing written`);
    }
    for (const x of plan.change) {
      const r = await c.query<any>(
        `UPDATE inform.politician_context_evidence SET snippet = $5, batch_id = $6, verified_at = now()
          WHERE id::text = $4 AND politician_id = $1 AND topic_id = $2 AND season_id = $3 AND snippet = $7`,
        [...pair, x.id, x.newSnippet, a.batchId, x.oldSnippet]);
      if (r.rowCount !== 1) throw new Error(`evidence UPDATE ${x.source_url} #${x.snippet_index} changed ${r.rowCount ?? 0} rows — nothing written`);
    }
    const rows: EvidenceInsertRow[] = plan.add.map((e) => ({
      politician_id: a.politicianId, topic_id: a.topicId, source_url: e.source_url, snippet: e.snippet,
      snippet_index: e.snippet_index, batch_id: a.batchId,
    }));
    const inserted = await accumulateEvidence(rows, c, { seasonId: a.seasonId });
    await c.query<any>('COMMIT');
    appendFileSync(a.undoPath, JSON.stringify({ run_id: a.runId, politician_id: a.politicianId, topic_id: a.topicId, committed: true }) + '\n');
    return { inserted, attempted: rows.length };
  } catch (err) {
    await c.query<any>('ROLLBACK').catch(() => undefined);
    throw err;
  }
}
