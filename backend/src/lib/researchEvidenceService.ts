/**
 * researchEvidenceService — helpers for the stance research verification pipeline.
 * Pure data-shaping functions (buildEvidenceRowsForInsert, buildReviewRowForInsert)
 * plus DB-executing functions (accumulateEvidence, upsertReviewRow).
 */

import type { VerifiedRow } from './researchVerifier.js';
import type { HandOpenedMark } from './humanSavedCopy.js';
// A value import is safe: researchVerifier imports nothing (no db.js), unlike seasonService below.
import { normalizeText, MIN_SNIPPET_WORDS } from './researchVerifier.js';
import { isRollCallXmlUrl, parseRollCallLine } from './rollCallEvidence.js';
import { isLegiscanUrl, parseLegiscanLine } from './legiscanEvidence.js';
import { isIgaRollCallUrl, parseIgaRollCallLine } from './igaRollCallEvidence.js';
import { isMaRollCallUrl, parseMaRollCallLine } from './maRollCallEvidence.js';
import { isStateRollCallUrl, parseStateRollCallLine } from './stateRollCallEvidence.js';
import { isOfficialHost, isOfficialLine, parseOfficialLine, parseSignedLine } from './officialRecordEvidence.js';
import { BLANK_REASONS, isBlankReason } from './blankReasons.js';
import { namesParty } from './partyLabels.js';
import { menuLike } from './menuText.js';
import { wordsNotStored } from './wordsNotStored.js';
// Type-only: erased at runtime, so it does not pull db.js in before a test's mock (see below).
import type { Queryable } from './seasonService.js';

export interface EvidenceInsertRow {
  politician_id: string;
  topic_id: string;
  source_url: string;
  snippet: string;
  snippet_index: number;
  batch_id: string;
  /**
   * CA_0301: when the person said or did what this source cites, with its precision. Set only by
   * the coder pipeline (scripts/lib/coderQueue.ts); absent/null everywhere else = unknown.
   */
  source_date?: string | null;
  source_date_precision?: 'day' | 'month' | 'year' | null;
}

export interface ReviewInsertRow {
  batch_id: string;
  politician_id: string | null;
  full_name_raw: string;
  topic_id: string | null;
  topic_key: string;
  proposed_value: number | null;
  proposed_reasoning: string;
  evidence: unknown;
  verified_source_count: number;
  threshold: number;
  status: 'pending' | 'unresolved_politician';
  re_research_attempted: boolean;
  /**
   * The ladder revision (bundle topics.json topic_revision_id) this row was researched against,
   * and the season open at queue time (CA_0264). null = not known — approval then allows the row
   * but flags it as "ladder revision unknown".
   */
  topic_revision_id: string | null;
  season_id: string | null;
  /**
   * CA_0285 (not applied yet; written only once the columns exist — see reviewOptionalColumns).
   * served_revision_id: the SERVED revision (ADR 0006) whose rung text the researcher was shown.
   * queue_reasons: why decidePublish queued the row (statement-evidence, gate-medium, value-change,
   *   review-all-mode, unresolved-politician, below-threshold).
   * evidence_type: record | statement, from research.csv.
   */
  served_revision_id: string | null;
  queue_reasons: string[] | null;
  evidence_type: string | null;
  /** CA_0303: codebook V6 blank reason when proposed_value is 0 (a blank); null for a chair. */
  proposed_blank_reason: string | null;
}

/**
 * The text a verified snippet may be PUBLISHED as (I6, ruling 2026-09-24): its matched on-page
 * span, never the researcher's full snippet. null = no publishable span, so it is not a citation.
 */
function publishableSpan(snip: { matchedSpan?: string }): string | null {
  const t = snip.matchedSpan?.trim();
  return t ? t : null;
}

export function buildEvidenceRowsForInsert(args: {
  row: VerifiedRow;
  politicianId: string;
  topicId: string;
  batchId: string;
}): EvidenceInsertRow[] {
  const out: EvidenceInsertRow[] = [];
  for (const src of args.row.verifiedSources) {
    for (const snip of src.snippets) {
      const span = publishableSpan(snip);
      if (snip.verdict.verdict === 'verified' && span) {
        out.push({
          politician_id: args.politicianId,
          topic_id: args.topicId,
          source_url: src.url,
          // I6: the matched span only — the snippet's unmatched words are never published.
          snippet: span,
          snippet_index: snip.snippet_index,
          batch_id: args.batchId,
        });
      }
    }
  }
  return out;
}

function snippetsForJsonb(verifiedSources: VerifiedRow['verifiedSources'], failedSources: VerifiedRow['failedSources']) {
  const all = [...verifiedSources, ...failedSources];
  return all.map((s) => ({
    url: s.url,
    // Ruling 2026-10-07: a human-saved own-site copy is shown to the reviewer, never verified from.
    ...(s.humanSaved ? { human_saved: s.humanSaved } : {}),
    snippets: s.snippets.map((snip) => ({
      snippet_index: snip.snippet_index,
      snippet: snip.snippet,
      verdict: snip.verdict.verdict,
      // I6: stored beside the full snippet; approval publishes this, never `snippet`.
      matched_span: snip.verdict.verdict === 'verified' ? publishableSpan(snip) ?? undefined : undefined,
      reason:
        snip.verdict.verdict === 'url_broken' || snip.verdict.verdict === 'robots_disallowed'
          ? snip.verdict.reason
          : undefined,
    })),
  }));
}

export function buildReviewRowForInsert(args: {
  row: VerifiedRow;
  politicianId: string | null;
  topicId: string | null;
  batchId: string;
  threshold: number;
  reResearchAttempted: boolean;
  /** The bundle's topic_revision_id for this row's topic (topics.json). */
  topicRevisionId?: string | null;
  /** The open season's id at queue time. */
  seasonId?: string | null;
  /** The bundle's served_revision_id for this row's topic (topics.json). */
  servedRevisionId?: string | null;
  /** decidePublish's reasons for queueing this row. */
  queueReasons?: string[] | null;
  /** A draft blank's old source pages, checked by hand and never requested (ruling 2026-12-24). A record only. */
  handOpened?: ({ url: string } & HandOpenedMark)[];
}): ReviewInsertRow {
  return {
    batch_id: args.batchId,
    politician_id: args.politicianId,
    full_name_raw: args.row.stance.full_name,
    topic_id: args.topicId,
    topic_key: args.row.stance.topic_key,
    proposed_value: args.row.stance.value,
    proposed_reasoning: args.row.stance.reasoning,
    evidence: [
      ...snippetsForJsonb(args.row.verifiedSources, args.row.failedSources),
      // No snippet, so approval never publishes it and never counts it as a source.
      ...(args.handOpened ?? []).map(({ url, opened_on, sha256 }) => ({ url, hand_opened: { opened_on, sha256 }, snippets: [] })),
    ],
    verified_source_count: args.row.verifiedSources.length,
    threshold: args.threshold,
    status: args.politicianId === null ? 'unresolved_politician' : 'pending',
    re_research_attempted: args.reResearchAttempted,
    topic_revision_id: args.topicRevisionId ?? null,
    season_id: args.seasonId ?? null,
    served_revision_id: args.servedRevisionId ?? null,
    queue_reasons: args.queueReasons ?? null,
    evidence_type: args.row.stance.evidence_type?.trim() || null,
    proposed_blank_reason: args.row.stance.value === 0 ? args.row.stance.blank_reason?.trim() || null : null,
  };
}

/** DE-326: a dropped quote was never named, and 17 people had a position with no quote. A re-run of the same batch also prints this. */
function warnNotStored(politicianId: string, topicId: string, url: string, index: number): void {
  console.warn(`evidence NOT stored: politician ${politicianId}, topic ${topicId}, ${url} #${index}. A row with that page and index exists `
    + 'for this season, or the season has no context row. Check that the season shows a quote.');
}

/**
 * Accumulate evidence for a (politician, topic) — inserts each snippet once, deduped by the table's unique index.
 * Never deletes existing rows; safe to re-run with the same or updated batches.
 *
 * Returns the number of rows ACTUALLY inserted (sum of rowCount), which can be fewer than
 * `rows.length`: a snippet already stored at that (page, snippet_index) is skipped by ON CONFLICT DO NOTHING, and each
 * skip is logged. DE-326: the index has the season since CA_0821, so an older season's row no longer
 * blocks a new season's quote. The inserts name no index on purpose: the old column list fails with 42P10.
 *
 * Pass `db` (a transaction client) to write inside the caller's transaction; defaults to pool.
 *
 * A snippet carrying a party label is skipped, never edited, and never reaches voters (RULINGS.md "Party labels
 * never reach a reader": the builder picks a label-free stretch of the page, or the snippet is dropped). Each
 * skip is logged, and is not counted as inserted. A snippet that is only a website menu is skipped the same way (DE-256).
 */
export async function accumulateEvidence(
  rows: EvidenceInsertRow[], db?: Queryable, opts: { seasonId?: string } = {},
): Promise<number> {
  if (rows.length === 0) return 0;
  // Imported lazily alongside pool, NOT at module scope. This module is loaded
  // by tests that mock './db.js', and a static import of seasonService pulls
  // db.js in before the mock is installed — which broke collection of
  // researchEvidenceService.test.ts the first time this predicate was added.
  const runner: Queryable = db ?? (await import('./db.js')).pool;
  const { SEASON_IS_PUBLISHED } = await import('./seasonService.js');
  let inserted = 0;
  for (const r of rows) {
    if (namesParty(r.snippet)) {
      console.warn(`accumulateEvidence: skipped a snippet with a party label (${r.politician_id}, ${r.source_url} #${r.snippet_index}); pick a label-free stretch`);
      continue;
    }
    if (menuLike(r.snippet)) {
      console.warn(`accumulateEvidence: skipped a snippet that is only a website menu (${r.politician_id}, ${r.source_url} #${r.snippet_index}); if the page has no other snippet, add its words with approve-batch --hand-quote`);
      continue;
    }
    // CA_0301's columns are named only when the row carries a date, so a row without one writes
    // the same SQL as before that migration.
    const dated = r.source_date ? { cols: ', source_date, source_date_precision', vals: ', $7::date, $8' } : { cols: '', vals: '' };
    const params: unknown[] = [r.politician_id, r.topic_id, r.source_url, r.snippet, r.snippet_index, r.batch_id];
    if (r.source_date) params.push(r.source_date, r.source_date_precision ?? null);
    // `opts.seasonId` pins the evidence to ONE named season's context row — research pre-staged into
    // a DRAFT season, whose context the "newest published season" pick can never see. The evidence
    // row then carries the draft season_id, and the voter citations read excludes it until the
    // season opens (compassService.getPoliticianCitations). Without it: unchanged.
    const res = opts.seasonId
      ? await runner.query(
        `INSERT INTO inform.politician_context_evidence
           (politician_id, topic_id, season_id, source_url, snippet, snippet_index, batch_id${dated.cols})
         SELECT $1, $2, c.season_id, $3, $4, $5, $6${dated.vals}
           FROM inform.politician_context c
          WHERE c.politician_id = $1 AND c.topic_id = $2 AND c.season_id = $${params.length + 1}::uuid
         ON CONFLICT DO NOTHING`,
        [...params, opts.seasonId],
      )
      : await runner.query(
      // season_id comes from the context row this evidence supports. The FK from
      // evidence to context has always required that row to exist, so this
      // subselect cannot come up empty for a row that would have inserted before.
      // Newest season, so evidence attaches to the current reading of the topic.
      `INSERT INTO inform.politician_context_evidence
         (politician_id, topic_id, season_id, source_url, snippet, snippet_index, batch_id${dated.cols})
       SELECT $1, $2, c.season_id, $3, $4, $5, $6${dated.vals}
         FROM inform.politician_context c
         JOIN inform.seasons s ON s.id = c.season_id AND ${SEASON_IS_PUBLISHED}
        WHERE c.politician_id = $1 AND c.topic_id = $2
        ORDER BY s.number DESC
        LIMIT 1
       ON CONFLICT DO NOTHING`,
      params,
    );
    if (res.rowCount === 0) warnNotStored(r.politician_id, r.topic_id, r.source_url, r.snippet_index);
    inserted += res.rowCount ?? 0;
  }
  return inserted;
}

// ── Read / resolve helpers (used by admin review UI) ─────────────────────────

export interface ResearchReviewRow {
  id: string;
  batchId: string;
  politicianId: string | null;
  fullNameRaw: string;
  topicId: string | null;
  topicKey: string;
  /** 1-5 = a chair; 0 = a blank, with proposedBlankReason (CA_0303). */
  proposedValue: number | null;
  proposedReasoning: string;
  /** CA_0303: the codebook V6 reason for a proposed blank. null for a chair, or before CA_0303. */
  proposedBlankReason: string | null;
  evidence: Array<{
    url: string;
    /** CA_0301: the source's date, coder-pipeline rows only (scripts/lib/coderQueue.ts). */
    date?: string | null;
    date_precision?: 'day' | 'month' | 'year' | null;
    /** A person-saved copy of this own-site page exists; reviewer information only (humanSavedCopy.ts). */
    human_saved?: { sha256: string; snippets_found: number[]; snippets_total: number };
    /** An old rung's source page checked by hand on that date, not by the program (draft blanks only). */
    hand_opened?: HandOpenedMark;
    snippets: Array<{
      snippet_index: number;
      snippet: string;
      verdict: string;
      reason?: string;
      /** I6: the matched on-page span — the only text approval publishes. Absent on rows queued before 2026-09-24. */
      matched_span?: string;
    }>;
  }>;
  verifiedSourceCount: number;
  threshold: number;
  status: string;
  reResearchAttempted: boolean;
  createdAt: string;
  /**
   * The pair's value in the OPEN season — what approving this row would replace. null = none.
   * A 0 is an editor's blank and is returned as 0, not hidden (see CURRENT_VALUE_SQL).
   */
  currentValue: number | null;
  /**
   * I2: what VOTERS SEE for this pair right now — the newest PUBLISHED season's answer (the read
   * path's collapse, seasonService.newestAnswerLateral), which is the Season 1 chair when the open
   * season holds none. value 0 = a blank (no chair shown). null = nothing shown, including a topic the
   * open season does not ask. `text` is that rung on the OPEN season's served ladder — what voters
   * read (N1); `historyText` is the same rung on the ladder the answer was recorded against. Approving this row replaces what voters see, even when currentValue is null.
   */
  displayed: {
    value: number; seasonNumber: number; text: string | null; historyText: string | null;
    /** The displayed answer's own context reasoning (CA_0303 review: what a blank would remove). */
    reasoning: string | null;
  } | null;
  /** CA_0285: why the row was queued, and its evidence class. null = not recorded (legacy, or before CA_0285). */
  queueReasons: string[] | null;
  evidenceType: string | null;
  /** CA_0285: the served revision the researcher was shown. null = not recorded. */
  servedRevisionId: string | null;
  /** CA_0292: the three coders' unanimous chair. null = not a coder-pipeline row. */
  consensusValue: number | null;
  /** CA_0301: the tier evidenceTier.ts computed for consensusValue at queue time. null = none. */
  evidenceTier: 'corroborated' | 'single-source' | null;
  /** The served revision of the open season's current pin — the rung text voters read now. */
  openServedRevisionId: string | null;
  /** The ladder revision the row was researched against (CA_0264). null = unknown (legacy row). */
  topicRevisionId: string | null;
  /** The season open when the row was queued (CA_0264). null = unknown (legacy row). */
  seasonId: string | null;
  /** 'draft' = pre-staged into a season that has not opened (hidden from voters until it does). null = unknown. */
  targetSeasonStatus: 'draft' | 'open' | null;
  /** The open season's CURRENT pin for this topic. null = no open season, or it no longer asks the topic. */
  openTopicRevisionId: string | null;
  /**
   * true = the row was queued before CA_0264 stored a revision, so nobody can say which ladder it
   * answers. Approval is allowed; the page says "ladder revision unknown (queued before 2026-09-24)".
   */
  ladderRevisionUnknown: boolean;
  /**
   * true = the row's revision is known and is NOT the open season's current pin. Approval refuses
   * it (CONFLICT): the value answers a sentence the open season no longer asks.
   */
  ladderChanged: boolean;
  /**
   * The body/chamber of the politician's CURRENT office (task 5) — e.g. "State Senate", or the
   * office title when there is no chamber (a mayor, an executive seat). null when the politician
   * holds no current office, or the row has no politician_id yet (unresolved_politician).
   * Computed via a DISTINCT-ON-deduped join (CLAUDE.md: a politician-rooted
   * essentials.office_current_holder join fans out over two offices one person holds), so this is
   * ONE deliberately chosen office per politician, never a second result row.
   */
  bodyLabel: string | null;
}

/** One rung of a ladder, read from the versioned source (never the frozen `compass_stances`). */
export interface LadderRung {
  value: number;
  text: string;
}

/**
 * The full ladder text for one `compass_topic_revisions` row: the question and its five rungs,
 * read from `inform.compass_topic_revisions` / `inform.compass_stance_revisions` — the versioned
 * source `check:ladder-text` requires (never the frozen `compass_topics.question_text` /
 * `compass_stances.text`, which CA_0012 stopped maintaining).
 */
export interface LadderInfo {
  /** The SERVED revision whose text this is (ADR 0006) — not the pin. */
  revisionId: string;
  /** The pin it was resolved from. */
  pinRevisionId: string;
  questionText: string;
  rungs: LadderRung[];
  /**
   * true = the row's OWN revision is unknown (a legacy row, queued before CA_0264), so this is the
   * open season's CURRENT pin shown instead, labelled accordingly by the caller. false = this is
   * the exact revision the row was researched against.
   */
  usingOpenPin: boolean;
}

/** The refusal message for a row whose ladder was re-pinned after it was researched. */
export const LADDER_CHANGED_MESSAGE = 'the ladder changed since this row was researched — re-research it';

/**
 * The season a review row WRITES to: its own season when that is a DRAFT season (research
 * pre-staged before the season opened), else the open season — exactly the behaviour before
 * `--season` existed, including for a row queued in an earlier open season (it still compares with,
 * and writes to, the season open now). `r.season_id` is the CA_0264 column.
 */
const ROW_DRAFT_SEASON_ID_SQL = `(SELECT d.id FROM inform.seasons d WHERE d.id = r.season_id AND d.status = 'draft')`;
/** The season JOIN predicate on alias `s`: the row's draft season, else the open season. */
const TARGET_SEASON_PREDICATE_SQL = `(s.id = ${ROW_DRAFT_SEASON_ID_SQL}
       OR (${ROW_DRAFT_SEASON_ID_SQL} IS NULL AND s.status = 'open'))`;

/**
 * The (politician, topic) pair's stored value in the target season (the open season, or the draft
 * season a row was pre-staged into), as a scalar subselect on
 * `r` (inform.stance_research_review). At most one row: one open season (seasons_one_open) and
 * one answer per (politician, topic, season).
 */
// @draft-reads: ADMIN-ONLY — the review queue is an editor surface; it reads the season a row writes to, draft included.
const CURRENT_VALUE_SQL = `
  -- @zero-scope: counts-blanks — the reviewer must see that an editor blanked this row.
  (SELECT a.value
     FROM inform.politician_answers a
     JOIN inform.seasons s ON s.id = a.season_id AND ${TARGET_SEASON_PREDICATE_SQL}
    WHERE a.politician_id = r.politician_id AND a.topic_id = r.topic_id) AS current_value`;

/**
 * The review reads' joins, built lazily: seasonService is imported dynamically in this module
 * (a static import pulls db.js in before the tests' mock is installed), so these cannot be
 * module-scope constants.
 *
 *   open_pin / open_eff — the open season's CURRENT pin for the row's topic and its SERVED
 *     revision (ADR 0006). At most one row: one open season, season_questions' PK (season_id,
 *     topic_id). Names NO CA_0264/CA_0285 column: the row's own ids come through `r.*`, so these
 *     reads work before those migrations are applied (undefined → null = "unknown").
 *   shown / shown_eff / shown_sr — I2: what voters see now. newestAnswerLateral is the read path's
 *     own collapse (newest PUBLISHED season), so a pair with only a Season 1 answer shows the S1
 *     chair, and an S2 value-0 blank shows as the blank it is — never the S1 chair behind it.
 */
async function reviewReadJoins(): Promise<string> {
  const { servedRevisionLateral, newestAnswerLateral } = await import('./seasonService.js');
  // @draft-reads: ADMIN-ONLY — the review queue is an editor surface; `open_pin` is the season a row writes to, draft included.
  return `
  LEFT JOIN LATERAL (
    SELECT sq.topic_revision_id, s.status AS season_status
      FROM inform.season_questions sq
      JOIN inform.seasons s ON s.id = sq.season_id AND ${TARGET_SEASON_PREDICATE_SQL}
     WHERE sq.topic_id = r.topic_id
  ) open_pin ON true
  -- A DRAFT season's pin may be an approved, not-yet-published revision (ADR 0006): it counts as
  -- served for a draft row only. An open season's served text stays published/superseded.
  LEFT JOIN ${servedRevisionLateral('open_pin.topic_revision_id', 'open_eff', { includeApprovedWhen: "open_pin.season_status = 'draft'" })} ON true
  -- @zero-scope: counts-blanks — a 0 here is a blank voters see; the reviewer must see it as one.
  ${newestAnswerLateral('r.politician_id', 'r.topic_id', 'shown')}
  -- N1 (re-review 2026-09-24): voters read the displayed value against the OPEN season's served
  -- ladder (getCompassTopics keys stances on the promoted topic's effective revision), NOT against
  -- the ladder of the season the answer was written in. So the rung text comes from open_eff.
  LEFT JOIN inform.compass_stance_revisions shown_sr
    ON shown_sr.topic_revision_id = open_eff.id AND shown_sr.value = shown.value
  -- History only: the same value's text on the ladder the answer was recorded against.
  LEFT JOIN ${servedRevisionLateral('shown.topic_revision_id', 'shown_eff')} ON true
  LEFT JOIN inform.compass_stance_revisions shown_hist_sr
    ON shown_hist_sr.topic_revision_id = shown_eff.id AND shown_hist_sr.value = shown.value
  -- CA_0303 review: the displayed chair's own reasoning (same season as the answer voters see), so a
  -- reviewer weighing a blank sees what it would remove.
  LEFT JOIN inform.politician_context shown_ctx
    ON shown_ctx.politician_id = r.politician_id AND shown_ctx.topic_id = r.topic_id
   AND shown_ctx.season_id = shown.season_id`;
}

const REVIEW_READ_COLUMNS = `
  open_pin.topic_revision_id::text AS open_topic_revision_id,
  open_eff.id::text AS open_served_revision_id,
  open_pin.season_status AS target_season_status,
  -- A topic the open season does not ask is not on the voter compass at all: nothing is shown.
  CASE WHEN open_pin.topic_revision_id IS NULL THEN NULL ELSE shown.value END AS shown_value,
  shown.season_number AS shown_season_number, shown_sr.text AS shown_text,
  shown_hist_sr.text AS shown_history_text, shown_ctx.reasoning AS shown_reasoning`;

/**
 * The row's politician's CURRENT office body/chamber (task 5, list-view cohort grouping).
 *
 * 🔴 A politician-rooted join into `essentials.office_current_holder` fans out — the view is one
 * row per OFFICE, and the exclusion constraint on `office_terms` cannot see one person holding
 * TWO offices (see CLAUDE.md, "Officeholder occupancy"). So this is a `DISTINCT ON
 * (och.politician_id)` subquery, deduped to ONE office per politician BEFORE it ever joins `r` —
 * the same fix `essentialsService.ts` uses for the identical shape (`getPoliticians`).
 * `COALESCE(ch.name, o.title)`: most offices sit in a chamber ("State Senate", "City Council");
 * a single-holder office (mayor, a statewide executive seat) has no chamber, so its own title is
 * the body. A vacant office is deprioritized (`is_vacant NULLS LAST`) but not excluded — the
 * subquery is keyed on the politician who WON it, and CLAUDE.md warns that a stale `is_vacant`
 * flag can sit beside a live term either way.
 */
const BODY_JOIN_SQL = `
  LEFT JOIN (
    SELECT DISTINCT ON (och.politician_id)
           och.politician_id, COALESCE(ch.name, o.title) AS body_label
      FROM essentials.office_current_holder och
      JOIN essentials.offices o ON o.id = och.office_id
      LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
     ORDER BY och.politician_id, o.is_vacant NULLS LAST, o.id
  ) body ON body.politician_id = r.politician_id`;

const nullable = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

function mapReviewRow(row: any): ResearchReviewRow {
  return {
    id: row.id,
    batchId: row.batch_id,
    politicianId: row.politician_id,
    fullNameRaw: row.full_name_raw,
    topicId: row.topic_id,
    topicKey: row.topic_key,
    proposedValue: row.proposed_value,
    proposedReasoning: row.proposed_reasoning,
    proposedBlankReason: nullable(row.proposed_blank_reason),
    evidence: row.evidence ?? [],
    verifiedSourceCount: row.verified_source_count,
    threshold: row.threshold,
    status: row.status,
    reResearchAttempted: row.re_research_attempted,
    createdAt: row.created_at,
    // numeric comes back from pg as a string.
    currentValue: row.current_value === null || row.current_value === undefined ? null : Number(row.current_value),
    displayed: row.shown_value === null || row.shown_value === undefined ? null : {
      value: Number(row.shown_value),
      seasonNumber: Number(row.shown_season_number),
      text: nullable(row.shown_text),
      historyText: nullable(row.shown_history_text),
      reasoning: nullable(row.shown_reasoning),
    },
    queueReasons: Array.isArray(row.queue_reasons) ? row.queue_reasons.map(String) : null,
    evidenceType: nullable(row.evidence_type),
    ...ladderState(nullable(row.topic_revision_id), nullable(row.open_topic_revision_id),
      nullable(row.served_revision_id), nullable(row.open_served_revision_id)),
    seasonId: nullable(row.season_id),
    targetSeasonStatus: row.target_season_status === 'draft' ? 'draft' : row.target_season_status === 'open' ? 'open' : null,
    bodyLabel: nullable(row.body_label),
    consensusValue: row.consensus_value === null || row.consensus_value === undefined ? null : Number(row.consensus_value),
    evidenceTier: row.evidence_tier === 'corroborated' || row.evidence_tier === 'single-source' ? row.evidence_tier : null,
  };
}

/**
 * Does a ladder recorded at research time still match the open season's? Pure; shared by the
 * verifier's batch drift check and the review row's ladderState, so the two compare the same way.
 *
 *   pin    — must be equal (a re-pin, or a topic the open season dropped, is a different question).
 *   served — compared only when BOTH sides know it. A clarifying publish moves the served text
 *            without moving the pin, and research is judged against served text (C1), so a known
 *            served id that differs is a change. An unknown one (a row queued before CA_0285) is
 *            not evidence of a change, and falls back to the pin comparison alone.
 */
export function ladderMatches(
  recorded: { pin: string | null; served: string | null },
  open: { pin: string | null; served: string | null },
): boolean {
  if (recorded.pin === null || recorded.pin !== open.pin) return false;
  if (recorded.served !== null && recorded.served !== open.served) return false;
  return true;
}

/**
 * The row's ladder against the open season's. Pure, so the cases are testable alone:
 *   known + matches   → approvable;
 *   known + different → ladderChanged (a re-pin, a dropped topic, or a served-text publish since);
 *   unknown (null)    → ladderRevisionUnknown, approvable with the flag shown.
 */
export function ladderState(
  topicRevisionId: string | null, openTopicRevisionId: string | null,
  servedRevisionId: string | null = null, openServedRevisionId: string | null = null,
) {
  return {
    topicRevisionId,
    openTopicRevisionId,
    servedRevisionId,
    openServedRevisionId,
    ladderRevisionUnknown: topicRevisionId === null,
    ladderChanged: topicRevisionId !== null && !ladderMatches(
      { pin: topicRevisionId, served: servedRevisionId },
      { pin: openTopicRevisionId, served: openServedRevisionId }),
  };
}

export async function listPendingResearchReview(): Promise<ResearchReviewRow[]> {
  const { pool } = await import('./db.js');
  const { rows } = await pool.query(
    `SELECT r.*, ${CURRENT_VALUE_SQL}, ${REVIEW_READ_COLUMNS}, body.body_label
       FROM inform.stance_research_review r
       ${await reviewReadJoins()}
       ${BODY_JOIN_SQL}
      WHERE r.status = 'pending'
      ORDER BY r.full_name_raw, r.topic_key`,
  );
  return rows.map(mapReviewRow);
}

export async function getResearchReviewById(id: string): Promise<ResearchReviewRow | null> {
  const { pool } = await import('./db.js');
  const { rows } = await pool.query(
    `SELECT r.*, ${CURRENT_VALUE_SQL}, ${REVIEW_READ_COLUMNS}, body.body_label
       FROM inform.stance_research_review r
       ${await reviewReadJoins()}
       ${BODY_JOIN_SQL}
      WHERE r.id = $1`,
    [id],
  );
  return rows[0] ? mapReviewRow(rows[0]) : null;
}

/**
 * The SERVED ladder text for a pin (C1, final review 2026-09-24): the question and five rungs of
 * the latest published/superseded revision of the pin's version (ADR 0006) — the words voters read,
 * which on 13 of 60 open-season topics are not the pin's own. Read only from the versioned source
 * (`check:ladder-text`'s gate; see LadderInfo). null when the pin serves nothing, or the served
 * revision does not carry exactly five rungs — a partial ladder must not be shown as the ladder.
 */
async function fetchLadder(
  pinRevisionId: string, usingOpenPin: boolean, draftSeasonId: string | null = null,
): Promise<LadderInfo | null> {
  const { pool } = await import('./db.js');
  const { servedRevisionLateral } = await import('./seasonService.js');
  // A row pre-staged into a DRAFT season reads that pin's approved, not-yet-published revision as served.
  const approved = draftSeasonId
    ? { includeApprovedWhen: "EXISTS (SELECT 1 FROM inform.seasons ds WHERE ds.id = $2::uuid AND ds.status = 'draft')" }
    : {};
  const { rows } = await pool.query<{ served_id: string; question_text: string; value: number; text: string }>(
    `SELECT eff.id::text AS served_id, eff.question_text, s.value, s.text
       FROM ${servedRevisionLateral('$1::uuid', 'eff', approved)}
       JOIN inform.compass_stance_revisions s ON s.topic_revision_id = eff.id
      ORDER BY s.value`,
    draftSeasonId ? [pinRevisionId, draftSeasonId] : [pinRevisionId],
  );
  if (rows.length !== 5) return null;
  return {
    revisionId: rows[0].served_id,
    pinRevisionId,
    questionText: rows[0].question_text,
    rungs: rows.map((r) => ({ value: r.value, text: r.text })),
    usingOpenPin,
  };
}

/**
 * The single-row read used by the admin DETAIL page (task 5, requirement 1): the review row plus
 * its ladder text. Deliberately a second function, not a `ladder` field folded into
 * `getResearchReviewById` — that function is also called by `resolveResearchReview` on every
 * approval, and an approval never needs to read the ladder wording, only compare its id (see
 * `ladderState`). Keeping the ladder fetch out of the shared function keeps that comparison at
 * its original one query.
 *
 * Reads the row's OWN revision when known; falls back to the open season's current pin
 * (`openTopicRevisionId`) for a legacy row (`ladderRevisionUnknown`), labelled `usingOpenPin` so
 * the page can say so ("(open season's ladder — this row's revision is unknown)"). null when
 * neither is known (no open season, or the open season does not ask this topic either).
 */
export async function getResearchReviewWithLadder(
  id: string,
): Promise<(ResearchReviewRow & { ladder: LadderInfo | null }) | null> {
  const row = await getResearchReviewById(id);
  if (!row) return null;
  const revisionForLadder = row.topicRevisionId ?? row.openTopicRevisionId;
  const ladder = revisionForLadder
    ? await fetchLadder(revisionForLadder, row.topicRevisionId === null,
      row.targetSeasonStatus === 'draft' ? row.seasonId : null)
    : null;
  return { ...row, ladder };
}

/**
 * A blank's context reasoning: it says it is a blank, the season, the reason and when the research was done
 * (spec 2026-10-07 §3.6). One format for approval (resolveResearchReview) and refresh (scripts/lib/stanceRefresh.ts),
 * which compares two of these ignoring the date.
 */
export function blankContextReasoning(seasonNumber: number | string, blankReason: string, researchedAt: string | Date, reasoning: string): string {
  const researched = new Date(researchedAt).toISOString().slice(0, 10);
  return `Blank in Season ${seasonNumber} (${blankReason}) — researched on ${researched}. ${reasoning}`;
}

/**
 * Write one stance (answer + its public "why") into the OPEN season. The only stance write path
 * for research: verify-stance-research --apply and the review queue both call this.
 * Answer and context are written together on purpose — reasoning must never lag the value.
 * Throws if the open season wrote nothing (no open season, or topic not in its question set).
 *
 * Pass `db` (a transaction client) so the answer, the context and the caller's evidence commit
 * or roll back together; defaults to pool. Without a transaction a failure after the answer
 * write leaves a value with no reasoning — and nothing re-runs it (I6).
 */
export async function writeVerifiedStance(args: {
  politicianId: string; topicId: string; value: number; reasoning: string; sources: string[]; editorId: string | null;
  /**
   * Write into this NAMED season (open or draft) instead of the open one — research pre-staged
   * before a season opens. A draft season's rows are hidden from voters (SEASON_IS_PUBLISHED).
   * Omitted = the open season, byte for byte as before.
   */
  seasonId?: string;
}, db?: Queryable): Promise<void> {
  // Dynamic imports: a static import pulls db.js in before this file's tests install their mock.
  const runner: Queryable = db ?? (await import('./db.js')).pool;
  const {
    UPSERT_ANSWER_SQL, UPSERT_CONTEXT_SQL, UPSERT_ANSWER_IN_SEASON_SQL, UPSERT_CONTEXT_IN_SEASON_SQL, assertWritten,
  } = await import('./seasonService.js');
  const ans = args.seasonId
    ? await runner.query(UPSERT_ANSWER_IN_SEASON_SQL, [args.politicianId, args.topicId, args.value, args.editorId, args.seasonId])
    : await runner.query(UPSERT_ANSWER_SQL, [args.politicianId, args.topicId, args.value, args.editorId]);
  await assertWritten(ans.rowCount ?? 0, args.topicId, args.seasonId);
  const ctx = args.seasonId
    ? await runner.query(UPSERT_CONTEXT_IN_SEASON_SQL,
      [args.politicianId, args.topicId, args.reasoning, args.sources, args.editorId, args.seasonId])
    : await runner.query(UPSERT_CONTEXT_SQL,
      [args.politicianId, args.topicId, args.reasoning, args.sources, args.editorId]);
  await assertWritten(ctx.rowCount ?? 0, args.topicId, args.seasonId);
}

/**
 * Retire any PENDING review row that an --auto-push has just answered.
 *
 * 🔴 WHY IT EXISTS (2026-10-28): the auto-push loop wrote the answer, its context and its
 * snippets and never touched inform.stance_research_review — only the queue loop writes there.
 * Run `--apply` first and `--apply --auto-push` second (the ordinary shape of "queue it, look at
 * it, then publish it") and the pair's queue row stays `pending` with its value already live. 17
 * rows reached that state across three batches and had to be superseded by hand. A reviewer
 * opening the queue was being asked to approve what was already published, and nothing in the
 * code said which rows those were.
 *
 * 🔑 MATCHED ON THE VALUE, NOT JUST THE PAIR. A pending row proposing a DIFFERENT chair for the
 * same (politician, topic, season) is a real disagreement with what was just published — it is a
 * `value-change` proposal now, and a person still has to see it. Only a row proposing exactly
 * what was written has been answered by the write.
 *
 * Idempotent: a second run supersedes nothing, because the rows are no longer `pending`.
 *
 * @returns how many rows were superseded.
 */
export async function supersedePublishedReviewRows(args: {
  politicianId: string; topicId: string; value: number; seasonId?: string; resolvedBy: string | null;
}, db?: Queryable, opts: { seasonColumn?: boolean } = {}): Promise<number> {
  const runner: Queryable = db ?? (await import('./db.js')).pool;
  // season_id is CA_0264's and may not exist yet (OPTIONAL_REVIEW_COLUMNS). Without it the match
  // is (politician, topic, value) — one season narrower than ideal, never wider, so it can only
  // fail to supersede a row, never supersede one it should have left alone. `seasonColumn` lets a
  // caller state it instead of probing, the same way upsertReviewRow takes `ladderColumns`.
  const hasSeason = opts.seasonColumn ?? (await reviewOptionalColumns()).has('season_id');
  const scoped = hasSeason && args.seasonId !== undefined;
  const { rowCount } = await runner.query(
    `UPDATE inform.stance_research_review
        SET status = 'superseded', resolved_at = now(), resolved_by = $4,
            notes = COALESCE(notes || ' | ', '')
                    || 'Superseded: published by verify-stance-research --auto-push with this same value.'
      WHERE status = 'pending'
        AND politician_id = $1 AND topic_id = $2 AND proposed_value = $3
        ${scoped ? 'AND season_id = $5' : ''}`,
    scoped
      ? [args.politicianId, args.topicId, args.value, args.resolvedBy, args.seasonId]
      : [args.politicianId, args.topicId, args.value, args.resolvedBy],
  );
  return rowCount ?? 0;
}

/**
 * Approval input validation (2026-09-23 polish pass), defence in depth: the route already
 * rejects a shape it doesn't like with a 400, but this function is also reachable directly (a
 * script, a future caller), so a blank/whitespace entry (`['']`) or a non-http(s) string
 * (mailto:, javascript:, a bare word) must not slip through and count as a citation below. Keeps
 * only entries that parse as an http: or https: URL.
 */
function cleanHumanVerifiedUrls(urls: string[]): string[] {
  return urls
    .map((u) => u.trim())
    .filter((u) => u.length > 0)
    .filter((u) => {
      try {
        const parsed = new URL(u);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    });
}

/** The snippet of a hand-checked page when the checker gave no words. A note, never a quote. It says what was done, not who did
 * it: a session may open the page itself (Chris Andrews, 2026-12-27). Rows written before then say "Human verified". */
export const HUMAN_VERIFIED_NOTE = '[Quote checked]';

/**
 * Approve a queued review row: write its stance, then its machine-verified citations, then any
 * human-verified URLs, then mark it resolved.
 *
 * Citations are written HERE, on approval, not when the row was queued (ruling 2026-09-22, R1)
 * — verify-stance-research.ts's queue loop stores every snippet with its verdict in the review
 * row's `evidence` jsonb and stops there. Writing them at queue time would render a snippet for
 * a still-PROPOSED value under whatever stance is displayed right now (getPoliticianCitations
 * has no batch filter), which for a `value-change` row is a different chair than the one being
 * proposed, and for a pair whose only context row predates this season lands on a closed one.
 *
 * Refuses (code CONFLICT → 409) a row that is not `pending` — an approval must never rewrite a
 * row somebody already resolved or rejected — and (code INCOMPLETE → 422) a row with no
 * machine-verified and no human-verified source: a stance cannot be published without a citation.
 *
 * The stance write, both evidence writes and the status UPDATE run in ONE transaction on one
 * client (I6): either the row is approved with its value, reasoning and citations, or nothing is
 * written and it stays pending.
 *
 * One exception to "no citation, no stance", and only on request: `opts.unverifiableBlankNote` lets a queued
 * BLANK be approved with no source when its old sources cannot be verified (runner ruling 2026-10-31, "Write a
 * blank for all 26": OnTheIssues or Wikipedia only, a page that no longer loads, or a page with no passage the
 * verifier can tie to the person). It applies only to a proposed blank approved as a blank, queued below the
 * threshold — so the verifier's blank-unexamined-fallback check, a high finding that keeps a row out of the
 * queue, has already passed: every old source that still loads is among the blank's cited pages. The note is
 * appended to the review row's notes. stage5/approve-batch.ts --unverifiable-blank is the caller; the admin
 * route never passes it.
 *
 * `opts.humanQuotes`: the exact words the checker saw on a hand-checked page. They are stored as the page's snippet, which
 * the profile prints; without them the snippet is only the note HUMAN_VERIFIED_NOTE. Refused (INCOMPLETE): a page that is not
 * in `humanVerifiedUrls`, empty words, or words with a party label. stage5/approve-batch.ts --hand-quote is the caller.
 *
 * Also refuses (CONFLICT → 409, LADDER_CHANGED_MESSAGE) a row whose stored ladder revision is known
 * and is not the open season's current pin for the topic (CA_0264): the proposed value answers a
 * sentence the open season no longer asks. A legacy row (revision NULL, queued before CA_0264) is
 * allowed, and the result says so (`ladderRevisionUnknown`) so the caller can show it.
 */
export async function resolveResearchReview(
  id: string,
  resolvedBy: string,
  humanVerifiedUrls: string[] = [],
  valueOverride?: number | null,
  reasoningOverride?: string,
  blankReasonOverride?: string,
  opts: { unverifiableBlankNote?: string; humanQuotes?: { url: string; snippet: string }[] } = {},
): Promise<{ ladderRevisionUnknown: boolean }> {
  // Lazy, for the same reason as accumulateEvidence above: a static import of
  // seasonService drags db.js in before the test mock is installed.
  const { pool } = await import('./db.js');
  const { SEASON_IS_PUBLISHED } = await import('./seasonService.js');
  const row = await getResearchReviewById(id);
  if (!row) throw Object.assign(new Error('Not found'), { code: 'NOT_FOUND' });
  if (row.status !== 'pending') {
    throw Object.assign(
      new Error(`Review row is ${row.status}, not pending — only a pending row can be approved`),
      { code: 'CONFLICT' });
  }
  if (row.ladderChanged) {
    throw Object.assign(new Error(LADDER_CHANGED_MESSAGE), { code: 'CONFLICT' });
  }

  // Same defence-in-depth reasoning as cleanHumanVerifiedUrls above: the route already rejects a
  // non-integer or out-of-range valueOverride with a 400, but a direct caller could still pass one.
  if (valueOverride !== undefined && valueOverride !== null
    && (!Number.isInteger(valueOverride) || valueOverride < 0 || valueOverride > 5)) {
    throw Object.assign(new Error('valueOverride must be an integer 0-5 (0 = blank)'), { code: 'INCOMPLETE' });
  }

  // Task 5, requirement 3: a reviewer who changes the CHAIR must also write why — the public
  // "why this position?" text is the reasoning, and it must never assert the OLD chair's rationale
  // for a DIFFERENT value. Only checked when the value actually changes: re-approving the
  // proposed value with the proposed reasoning untouched is the ordinary case and needs no edit.
  if (valueOverride !== undefined && valueOverride !== null && valueOverride !== row.proposedValue) {
    const trimmedOverride = (reasoningOverride ?? '').trim();
    if (trimmedOverride === '' || trimmedOverride === row.proposedReasoning.trim()) {
      throw Object.assign(
        new Error('valueOverride differs from the proposed value — reasoningOverride must be present and explain the new value'),
        { code: 'INCOMPLETE' });
    }
  }

  const finalValue = valueOverride !== undefined && valueOverride !== null ? valueOverride : row.proposedValue;
  const finalReasoning = reasoningOverride || row.proposedReasoning;

  if (!row.politicianId || !row.topicId || finalValue === null) {
    throw Object.assign(new Error('Row is missing politician_id, topic_id, or value'), { code: 'INCOMPLETE' });
  }

  // A blank (spec 2026-10-07-season2-blank-review-design.md §3.6): the queued blank's own reason,
  // or — when a reviewer blanks a proposed chair — the reason they give. Never a bare 0.
  const blankReason = finalValue !== 0 ? null
    : (blankReasonOverride?.trim() || (row.proposedValue === 0 ? row.proposedBlankReason : null));
  if (finalValue === 0 && !isBlankReason(blankReason)) {
    throw Object.assign(
      new Error(`a blank needs a blank reason — one of ${BLANK_REASONS.join(', ')}`), { code: 'INCOMPLETE' });
  }

  const cleanedHumanVerifiedUrls = cleanHumanVerifiedUrls(humanVerifiedUrls);
  const humanSnippet = new Map(cleanedHumanVerifiedUrls.map((u) => [u, HUMAN_VERIFIED_NOTE]));
  for (const quote of opts.humanQuotes ?? []) {
    const url = quote.url.trim(), words = quote.snippet.trim();
    const problem = !humanSnippet.has(url) ? 'its page is not hand-checked' : !words ? 'it is empty'
      : namesParty(words) ? 'it carries a party label; pick a label-free stretch' : null;
    if (problem) throw Object.assign(new Error(`a hand-checked quote was refused: ${problem} (${url})`), { code: 'INCOMPLETE' });
    humanSnippet.set(url, words);
  }

  // I6 (ruling 2026-09-24): a machine-verified snippet is published as its matched on-page span,
  // never as the researcher's full snippet. The span was derived at verification time (matchedSpan)
  // and is stored beside the snippet; here it is re-checked against the snippet it came from. A
  // verified snippet with no valid span (a row queued before 2026-09-24) is NOT a citation — its
  // page is not re-fetched on approval, so nothing can say which of its words were on the page.
  // A roll-call or LegiScan line is checked as validStoredSpan's canonical-line case.
  const publishable = (url: string, s: ResearchReviewRow['evidence'][number]['snippets'][number]): string | null =>
    s.verdict === 'verified' ? validStoredSpan(s.snippet, s.matched_span, url) : null;

  // All sources to attach: machine-verified + human-verified (deduped)
  const machineVerifiedUrls = row.evidence
    .filter((e) => e.snippets.some((s) => publishable(e.url, s) !== null))
    .map((e) => e.url);
  const allSources = [...new Set([...machineVerifiedUrls, ...cleanedHumanVerifiedUrls])];
  const unverifiableNote = opts.unverifiableBlankNote?.trim() || null;
  if (unverifiableNote && !(finalValue === 0 && row.proposedValue === 0
    && (row.queueReasons ?? []).includes('below-threshold'))) {
    throw Object.assign(
      new Error('unverifiableBlankNote applies only to a proposed blank, approved as a blank, queued below the threshold'),
      { code: 'INCOMPLETE' });
  }
  if (allSources.length === 0 && !unverifiableNote) {
    throw Object.assign(
      new Error('No verified or human-verified source — a stance cannot be published without a citation'),
      { code: 'INCOMPLETE' });
  }

  // Machine-verified snippets, written on approval (R1) — AFTER writeVerifiedStance, so the
  // open-season context row exists and accumulateEvidence's "newest published season" pick lands
  // on it. ON CONFLICT DO NOTHING (inside accumulateEvidence) makes this safe to re-run even for a
  // review row an older build already wrote snippets for at queue time.
  const politicianId = row.politicianId;
  const topicId = row.topicId;
  const machineVerifiedRows: EvidenceInsertRow[] = row.evidence.flatMap((e) =>
    e.snippets
      .filter((s) => publishable(e.url, s) !== null)
      .map((s) => ({
        politician_id: politicianId,
        topic_id: topicId,
        source_url: e.url,
        snippet: publishable(e.url, s) as string,
        snippet_index: s.snippet_index,
        batch_id: row.batchId,
        source_date: e.date ?? null,
        source_date_precision: e.date ? e.date_precision ?? null : null,
      })));
  // CA_0300: the tier is published only for the chair the coders tested. A reviewer who approves a
  // different chair publishes none — and a re-approval always overwrites, so a tier from an earlier
  // approval of another chair cannot survive.
  const tierToPublish = row.consensusValue !== null && row.consensusValue === finalValue ? row.evidenceTier : null;
  const batchId = `quote-checked-${id}`;
  // A row pre-staged into a DRAFT season writes THERE (its answer, context and evidence), never into
  // the open season; every other row keeps the open-season behaviour. Voters see none of it until the
  // season opens (SEASON_IS_PUBLISHED on every voter read).
  const draftSeasonId = row.targetSeasonStatus === 'draft' ? row.seasonId : null;
  const evidenceOpts = draftSeasonId ? { seasonId: draftSeasonId } : {};

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // A blank's context says it is one, the season, when the research was done and why (§3.6).
    // The open season's number, read in this transaction: the label must name the season the
    // value-0 row lands in.
    let contextReasoning = finalReasoning;
    if (finalValue === 0) {
      const { rows: open } = await client.query<{ number: number }>(
        draftSeasonId
          ? `SELECT number FROM inform.seasons WHERE id = $1::uuid AND status = 'draft'`
          : `SELECT number FROM inform.seasons WHERE status = 'open'`,
        draftSeasonId ? [draftSeasonId] : []);
      contextReasoning = blankContextReasoning(open[0]?.number ?? '?', blankReason as string, row.createdAt, finalReasoning);
    }

    // Season-aware write (answer + context together); see writeVerifiedStance. An UPSERT: an open-season
    // chair already there is UPDATEd to 0, never deleted (season2-prestage correction 2026-09-23), and
    // the closed Season 1 row is not touched — the read path's newest-season collapse hides it.
    await writeVerifiedStance({
      politicianId, topicId, value: finalValue,
      reasoning: contextReasoning, sources: allSources, editorId: resolvedBy,
      ...(draftSeasonId ? { seasonId: draftSeasonId } : {}),
    }, client);

    await accumulateEvidence(machineVerifiedRows, client, evidenceOpts);

    // DE-338: the verifier refuses the quoted words when no name stands near them, and the voter would see only a header. Say so now.
    if (wordsNotStored({ outcome: finalValue === 0 ? 'blank' : 'seated', statement: row.evidenceType === 'statement', reasoning: finalReasoning,
      snippets: [...machineVerifiedRows.map((r) => r.snippet), ...humanSnippet.values()] })) {
      const dropped = row.evidence.flatMap((e) => [...new Set(e.snippets.filter((s) => publishable(e.url, s) === null).map((s) => `${e.url} (${s.verdict})`))]);
      console.warn(`WORDS NOT STORED: ${row.fullNameRaw}, ${row.topicKey}: none of the words the explanation quotes is among the stored quotes. `
        + `Passages not stored: ${dropped.join('; ') || 'none'}. Store the exact words from our copy of the page (STAGE5.md step 16).`);
    }

    // Only rows that carry a tier, or that could be overwriting one, name the CA_0300 column — so a
    // legacy row's approval writes the same SQL it always did.
    if (row.consensusValue !== null) {
      await client.query(
        `UPDATE inform.politician_context c
            SET evidence_tier = $3
           FROM inform.seasons s
          WHERE s.id = c.season_id AND ${draftSeasonId ? 's.id = $4::uuid' : "s.status = 'open'"}
            AND c.politician_id = $1 AND c.topic_id = $2`,
        draftSeasonId ? [politicianId, topicId, tierToPublish, draftSeasonId] : [politicianId, topicId, tierToPublish],
      );
    }

    // Write human-verified URLs to politician_context_evidence so they appear in citations
    for (const url of cleanedHumanVerifiedUrls) {
      if (draftSeasonId) {
        // A DRAFT-season row: the evidence attaches to that season's own context row.
        const put = await client.query(
          `INSERT INTO inform.politician_context_evidence
             (politician_id, topic_id, season_id, source_url, snippet, snippet_index, batch_id)
           SELECT $1, $2, c.season_id, $3, $4, 0, $5
             FROM inform.politician_context c
            WHERE c.politician_id = $1 AND c.topic_id = $2 AND c.season_id = $6::uuid
           ON CONFLICT DO NOTHING`,
          [politicianId, topicId, url, humanSnippet.get(url), batchId, draftSeasonId],
        );
        if (put.rowCount === 0) warnNotStored(politicianId, topicId, url, 0);
        continue;
      }
      const put = await client.query(
        // Same season derivation as accumulateEvidence above.
        `INSERT INTO inform.politician_context_evidence
           (politician_id, topic_id, season_id, source_url, snippet, snippet_index, batch_id)
         SELECT $1, $2, c.season_id, $3, $4, 0, $5
           FROM inform.politician_context c
           JOIN inform.seasons s ON s.id = c.season_id AND ${SEASON_IS_PUBLISHED}
          WHERE c.politician_id = $1 AND c.topic_id = $2
          ORDER BY s.number DESC
          LIMIT 1
         ON CONFLICT DO NOTHING`,
        [politicianId, topicId, url, humanSnippet.get(url), batchId],
      );
      if (put.rowCount === 0) warnNotStored(politicianId, topicId, url, 0);
    }

    // I5: only a row still pending may be resolved. The status check above ran before this
    // transaction, so a concurrent approve/reject can land in between; 0 rows here means someone
    // else decided the row first, and the throw rolls back this approval's stance write with it.
    const upd = await client.query(
      `UPDATE inform.stance_research_review
       SET status = 'resolved', resolved_at = NOW(), resolved_by = $2
       WHERE id = $1 AND status = 'pending'`,
      [id, resolvedBy],
    );
    if ((upd.rowCount ?? 0) !== 1) {
      throw Object.assign(
        new Error('Review row is no longer pending — another decision landed first; nothing was written'),
        { code: 'CONFLICT' });
    }
    if (unverifiableNote && allSources.length === 0) {
      await client.query(
        `UPDATE inform.stance_research_review SET notes = concat_ws(E'\\n', notes, $2::text) WHERE id = $1`,
        [id, unverifiableNote],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    // A failed ROLLBACK (broken connection) must not mask the error that caused it.
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
  return { ladderRevisionUnknown: row.ladderRevisionUnknown };
}

/**
 * Reject a pending review row.
 *
 * 🔴 I5: ONLY A PENDING ROW. Without `AND status = 'pending'`, rejecting a row someone had already
 * RESOLVED flipped it to rejected while the stance it published stayed live — and
 * export-written-ledger.ts selects `status = 'resolved'`, so that published chair silently left the
 * audit. 0 rows is loud: NOT_FOUND (→ 404) when the id names nothing, CONFLICT (→ 409) otherwise.
 */
export async function rejectResearchReview(id: string, resolvedBy: string, notes?: string): Promise<void> {
  const { pool } = await import('./db.js');
  const res = await pool.query(
    `UPDATE inform.stance_research_review
     SET status = 'rejected', resolved_at = NOW(), resolved_by = $2, notes = COALESCE($3, notes)
     WHERE id = $1 AND status = 'pending'`,
    [id, resolvedBy, notes ?? null],
  );
  if ((res.rowCount ?? 0) === 1) return;
  const { rows } = await pool.query<{ status: string }>(
    'SELECT status FROM inform.stance_research_review WHERE id = $1', [id]);
  if (rows.length === 0) throw Object.assign(new Error('Not found'), { code: 'NOT_FOUND' });
  throw Object.assign(
    new Error(`Review row is ${rows[0].status}, not pending — only a pending row can be rejected`),
    { code: 'CONFLICT' });
}

/**
 * A stored span is publishable only if it is still what matchedSpan guarantees: at least
 * MIN_SNIPPET_WORDS words, and a contiguous run of the snippet it was derived from (normalized).
 * Defence in depth against a hand-edited evidence jsonb. null = not publishable.
 *
 * One exception, the roll-call lane (rollCallEvidence.ts): its canonical line is about 14 words
 * ("House roll call 102 (2025), H R 22, On Passage: Jack (GA) voted Yea."), checked field by field
 * against the Clerk XML rather than as a run of page text. It is publishable when `url` is a
 * House roll-call XML URL, the span still parses as a canonical line, and it is the whole snippet —
 * exactly what the verifier stores for that lane. The LegiScan lane (legiscanEvidence.ts) is the
 * same case for a LegiScan bill or roll-call URL and its canonical line, and the Indiana roll-call lane
 * (igaRollCallEvidence.ts) for an iga.in.gov roll-call PDF and its line, and the Massachusetts House
 * roll-call lane (maRollCallEvidence.ts) for a malegislature.gov roll-call PDF and its line. Every other short span is
 * still refused.
 */
export function validStoredSpan(snippet: string, span: string | undefined, url?: string): string | null {
  const t = span?.trim();
  if (!t) return null;
  if (url !== undefined && isRollCallXmlUrl(url) && parseRollCallLine(t) && snippet.trim() === t) return t;
  if (url !== undefined && isLegiscanUrl(url) && parseLegiscanLine(t) && snippet.trim() === t) return t;
  if (url !== undefined && isIgaRollCallUrl(url) && parseIgaRollCallLine(t) && snippet.trim() === t) return t;
  if (url !== undefined && isMaRollCallUrl(url) && parseMaRollCallLine(t) && snippet.trim() === t) return t;
  // A legislature's own roll-call page (le.utah.gov svotes.jsp), the Open States path.
  if (url !== undefined && isStateRollCallUrl(url) && parseStateRollCallLine(t) && snippet.trim() === t) return t;
  // A saved official vote, sponsor list or governor's signature (officialRecordEvidence.ts). Such a line never falls through to the
  // word-run rule below, which knows neither the site nor the form.
  if (isOfficialLine(t)) return url !== undefined && isOfficialHost(url) && (parseOfficialLine(t) ?? parseSignedLine(t)) && snippet.trim() === t ? t : null;
  // Same normalizer as the verifier, padded so the run must sit on whole words.
  const norm = (x: string) => ` ${normalizeText(x)} `;
  const words = normalizeText(t).split(' ').filter(Boolean).length;
  if (words < MIN_SNIPPET_WORDS) return null;
  return norm(snippet).includes(norm(t)) ? t : null;
}

/**
 * Review-row columns added after the table was created, and the migration that adds each. The
 * queue write names only the ones that exist, so the code runs unchanged before and after each
 * apply (as Task 4 did for CA_0264).
 */
export const OPTIONAL_REVIEW_COLUMNS = {
  topic_revision_id: 'CA_0264', season_id: 'CA_0264',
  served_revision_id: 'CA_0285', queue_reasons: 'CA_0285', evidence_type: 'CA_0285',
  proposed_blank_reason: 'CA_0303',
} as const;
export type OptionalReviewColumn = keyof typeof OPTIONAL_REVIEW_COLUMNS;

let optionalColumnsProbe: Promise<ReadonlySet<OptionalReviewColumn>> | null = null;

/**
 * Which OPTIONAL_REVIEW_COLUMNS inform.stance_research_review carries. Probed once per process and
 * cached; a FAILED probe is not cached (it used to be — a rejected promise stayed in the cache and
 * failed every later call in the process).
 */
export function reviewOptionalColumns(): Promise<ReadonlySet<OptionalReviewColumn>> {
  optionalColumnsProbe ??= (async () => {
    const { pool } = await import('./db.js');
    const { rows } = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'inform' AND table_name = 'stance_research_review'
          AND column_name = ANY($1::text[])`,
      [Object.keys(OPTIONAL_REVIEW_COLUMNS)],
    );
    return new Set(rows.map((r) => r.column_name as OptionalReviewColumn));
  })().catch((err) => { optionalColumnsProbe = null; throw err; });
  return optionalColumnsProbe;
}

/** CA_0264's topic_revision_id + season_id both exist. The verifier WARNs when false. */
export async function reviewLadderColumnsExist(): Promise<boolean> {
  const c = await reviewOptionalColumns();
  return c.has('topic_revision_id') && c.has('season_id');
}

/** CA_0285's served_revision_id + queue_reasons + evidence_type all exist. The verifier WARNs when false. */
export async function reviewReasonColumnsExist(): Promise<boolean> {
  const c = await reviewOptionalColumns();
  return c.has('served_revision_id') && c.has('queue_reasons') && c.has('evidence_type');
}

/**
 * Idempotent upsert into the review queue keyed on (batch_id, politician_id-or-name, topic_key).
 *
 * 🔴 The DO UPDATE touches only rows still UNDECIDED (pending / unresolved_politician). Without
 * that guard, re-running a batch reset a row a person had already rejected or resolved back to
 * `pending` (it copies EXCLUDED.status) — resurrecting a decision (I1).
 *
 * Writes each OPTIONAL_REVIEW_COLUMNS column that exists (a re-run refreshes them on an undecided
 * row, like every other research field). Pass `opts.columns` to skip the probe (the verifier
 * probes once and warns); `opts.ladderColumns` is the older boolean form for CA_0264's pair only.
 *
 * Returns true when a row was inserted or updated, false when the existing row was already
 * decided and was left alone.
 */
export async function upsertReviewRow(
  row: ReviewInsertRow,
  opts: { ladderColumns?: boolean; columns?: ReadonlySet<OptionalReviewColumn> } = {},
): Promise<boolean> {
  const { pool } = await import('./db.js');
  const present: ReadonlySet<OptionalReviewColumn> = opts.columns
    ?? (opts.ladderColumns === undefined ? await reviewOptionalColumns()
      : new Set<OptionalReviewColumn>(opts.ladderColumns ? ['topic_revision_id', 'season_id'] : []));
  const params: unknown[] = [
    row.batch_id, row.politician_id, row.full_name_raw, row.topic_id, row.topic_key,
    row.proposed_value, row.proposed_reasoning, JSON.stringify(row.evidence),
    row.verified_source_count, row.threshold, row.status, row.re_research_attempted,
  ];
  // Fixed order, so the SQL for a given set of columns is always the same text.
  const extra = (Object.keys(OPTIONAL_REVIEW_COLUMNS) as OptionalReviewColumn[]).filter((c) => present.has(c));
  const cast: Record<OptionalReviewColumn, string> = {
    topic_revision_id: '', season_id: '', served_revision_id: '', queue_reasons: '::text[]', evidence_type: '',
    proposed_blank_reason: '',
  };
  const placeholders = extra.map((c) => {
    params.push(row[c]);
    return `$${params.length}${cast[c]}`;
  });
  const res = await pool.query(
    `INSERT INTO inform.stance_research_review
       (batch_id, politician_id, full_name_raw, topic_id, topic_key,
        proposed_value, proposed_reasoning, evidence,
        verified_source_count, threshold, status, re_research_attempted${extra.length ? `,\n        ${extra.join(', ')}` : ''})
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12${placeholders.length ? `, ${placeholders.join(', ')}` : ''})
     ON CONFLICT (batch_id, COALESCE(politician_id::text, full_name_raw), topic_key)
     DO UPDATE SET
       proposed_value = EXCLUDED.proposed_value,
       proposed_reasoning = EXCLUDED.proposed_reasoning,
       evidence = EXCLUDED.evidence,
       verified_source_count = EXCLUDED.verified_source_count,
       threshold = EXCLUDED.threshold,
       status = EXCLUDED.status,
       re_research_attempted = EXCLUDED.re_research_attempted${extra.map((c) => `,\n       ${c} = EXCLUDED.${c}`).join('')}
     WHERE inform.stance_research_review.status IN ('pending', 'unresolved_politician')`,
    params,
  );
  return (res.rowCount ?? 0) > 0;
}
