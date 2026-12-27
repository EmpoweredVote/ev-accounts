/**
 * stancePublishPolicy — the one place that decides whether a researched stance may be written
 * without a human. Pure and tested, so an unattended (scheduled) run makes exactly the decision
 * an interactive one does.
 *
 * Only a NEW, record-evidenced, gate-clean, page-verified row CAN auto-publish — and even that row
 * goes to a person unless the run opted in with `autoPushEnabled` (verify-stance-research.ts
 * `--auto-push`). Everything else is either sent back to research (defective) or queued for a
 * person (inform.stance_research_review).
 *
 * Review-all is the default (ruling 2026-09-22, "nothing auto-publishes"): the gate proves a row
 * cites a real page and names an instrument, but nothing yet proves the evidence fits the CHAIR
 * rather than just the direction. Until the Plan 2 chair-fit classifier exists, a person approves
 * every stance — and those decisions are the labeled set that classifier is trained and measured on.
 *
 * A BLANK (proposedValue 0, spec 2026-10-07-season2-blank-review-design.md §3.3) never auto-pushes:
 * a blank either replaces a chair voters see — a person decides that — or changes nothing.
 *
 * REFRESH (runner, 2026-12-01: "we should allow rewrites of evidence or summaries even if the stance itself did not
 * change"). When the target season already holds the proposed value but the stored reasoning, sources or evidence
 * differ (a re-code reworded the reasoning or cites other findings for the same seat), the row is `refresh`: the
 * context row and its evidence are rewritten and the value is never touched (scripts/lib/stanceRefresh.ts). It is not
 * queued for review: the value a person approved stands, and the batch's own yes (STAGE5.md step 13) covers the new
 * wording. Two cases stay `unchanged` and say why: a row holding a written position summary (`summary-written`;
 * Stage 7b's summary-write.ts owns that reasoning), and a pair a person still has to decide in the review queue
 * (`pending-review`). A refresh only ever follows the checks a write needs (scope, gate-high, threshold), so a
 * defective or unverified row is never refreshed.
 */
import type { GateFinding } from './stanceGate.js';

export type ReviewReason =
  | 'unresolved-politician' | 'statement-evidence' | 'gate-medium' | 'value-change' | 'review-all-mode'
  | 'replaces-published-chair' | 'blank-replaces-published-chair' | 'human-saved-source' | 'rung-page-checked-by-hand';
export type ReReason = 'gate-high' | 'below-threshold' | 'rung-page-unverified';
/** What a refresh rewrites: the context row's reasoning, its sources, or its evidence snippets. */
export type RefreshField = 'reasoning' | 'sources' | 'evidence';
/** Why a row whose content differs is still left unchanged. */
export type KeepReason = 'summary-written' | 'pending-review' | 'text-only';
export type Decision =
  | { action: 'auto-push' }
  | { action: 'unchanged'; reasons?: KeepReason[] }
  // Same value, different reasoning/sources/evidence: rewrite the context row and evidence, never the value.
  // `reasons` carries medium gate findings for the preview only; they do not stop a refresh.
  | { action: 'refresh'; changed: RefreshField[]; reasons: ReviewReason[] }
  | { action: 'review'; reasons: ReviewReason[] }
  | { action: 're-research'; reasons: ReReason[] }
  // C43/D3: a scope finding is not a research defect — re-researching the same (person, topic) pair
  // cannot fix it, because the office simply does not hold this question. Recorded, never re-queued.
  | { action: 'out-of-scope' };

export interface PolicyInput {
  /** 1-5 = a chair; 0 = a blank (stance-gate admits 0 only with a codebook V6 blank_reason). */
  proposedValue: number;
  verifiedSourceCount: number;
  threshold: number;
  gateFindings: GateFinding[];
  politicianResolved: boolean;
  /** Value already stored in the OPEN season; null = none. A 0 is an editor's blank and counts. */
  existingOpenSeasonValue: number | null;
  /**
   * What VOTERS SEE for this pair now (ruling 2026-09-24): the newest PUBLISHED season's answer,
   * null when there is none or the open season does not ask the topic — the same resolution as the
   * review page's "Voters see now" (seasonService.DISPLAYED_VALUES_SQL). A 0 is a blank and counts.
   * With an open-season value it equals that value; without one it is an older season's chair
   * (the Season 1 fallback) that a write here would replace.
   */
  displayedValue: number | null;
  /**
   * The run explicitly opted in to unattended publishing (`--auto-push`). False = review-all: a row
   * that would otherwise auto-push is queued with reason 'review-all-mode'. Never read from an env
   * var — it must be a deliberate per-run choice.
   */
  autoPushEnabled: boolean;
  /**
   * Own-site sources that failed machine verification but have a person-saved copy containing a
   * snippet (ruling 2026-10-07). They never count in verifiedSourceCount. Default 0.
   */
  humanSavedSourceCount?: number;
  /**
   * Did a source that carries the RUNG verify (stage5RungCheck.rungProven)? `unproven`: other pages of the row verified,
   * but nothing that places the person did, so the row is held (border-security, 2026-12-23: such a row was reported
   * ready for review). `by-hand`: the same, and a person opened the page (--rung-page-checked). Absent: it cannot be told.
   */
  rungPage?: 'proven' | 'unproven' | 'by-hand';
  /**
   * The target season's stored context row for this pair, compared with what this batch would write
   * (stanceRefresh.planRefresh). Read only when the stored value equals the proposed one. null/absent = no context
   * row: nothing to refresh, and a refresh never creates one.
   */
  storedContext?: StoredContextState | null;
  /**
   * The run rewords stored reasoning and nothing else (`--text-only`): only a refresh whose one change is the
   * reasoning is written. A page that fails to load during the run would otherwise drop its source and snippets from
   * the stored row, or queue the seat as below-threshold (2020-election, 2026-12-23: 18 of 407 rows in one dry run).
   */
  textOnly?: boolean;
}

export interface StoredContextState {
  /** What differs between the stored row and this batch's row; empty = nothing to refresh. */
  changed: RefreshField[];
  /** The row's summary_sha256 is the hash of its text: a Stage 7b position summary stands there (isWrittenSummary). */
  summaryWritten: boolean;
  /** A `pending` review row exists for the pair in this season. */
  pendingReview: boolean;
}

/** The value is unchanged: refresh the stored content when it differs, unless a summary or a pending review owns it. */
function unchangedOrRefresh(i: PolicyInput, reasons: ReviewReason[]): Decision {
  const s = i.storedContext;
  if (!s || s.changed.length === 0) return { action: 'unchanged' };
  const keep: KeepReason[] = [];
  if (s.summaryWritten) keep.push('summary-written');
  if (s.pendingReview) keep.push('pending-review');
  if (keep.length) return { action: 'unchanged', reasons: keep };
  return { action: 'refresh', changed: [...s.changed], reasons };
}

/** The medium gate findings as review reasons (statement evidence first). */
function mediumReasons(i: PolicyInput): ReviewReason[] {
  const reasons: ReviewReason[] = [];
  if (i.gateFindings.some((f) => f.check_id === 'statement-needs-review')) reasons.push('statement-evidence');
  if (i.gateFindings.some((f) => f.severity === 'medium' && f.check_id !== 'statement-needs-review')) reasons.push('gate-medium');
  return reasons;
}

/**
 * Ruling 2026-10-07 (rule 2): a row that clears the threshold ONLY by counting human-saved copies is
 * always reviewed — never auto-pushed, whatever the run's flags — and says why. Stated as an explicit
 * rule so a later change to the threshold logic cannot let such a row through.
 */
const supportedOnlyByHumanSaved = (i: PolicyInput): boolean =>
  i.verifiedSourceCount < i.threshold
  && (i.humanSavedSourceCount ?? 0) > 0
  && i.verifiedSourceCount + (i.humanSavedSourceCount ?? 0) >= i.threshold;

export function decidePublish(i: PolicyInput): Decision {
  const d = decideWrite(i);
  if (!i.textOnly || d.action === 'unchanged') return d;
  const reasoningOnly = d.action === 'refresh' && d.changed.every((c) => c === 'reasoning');
  return reasoningOnly ? d : { action: 'unchanged', reasons: ['text-only'] };
}

function decideWrite(i: PolicyInput): Decision {
  // C43/D3: checked first and unconditionally. A scope finding means the OFFICE does not hold this
  // question — not that the evidence is bad — so it is never folded into the generic gate-high
  // re-research bucket (which invites re-queuing the same pair) and never blocked on the politician
  // resolving first (an out-of-scope topic is out of scope whether or not the person is known).
  if (i.gateFindings.some((f) => f.check_id === 'topic-out-of-scope')) return { action: 'out-of-scope' };
  if (!i.politicianResolved) {
    // Unresolved → review, so a person can link the right record — but only when that is ALL
    // that is wrong. Any other high finding means the research itself is defective, and an
    // unresolved-politician review queue is not the place to fix a bad citation or a party
    // inference (ruling 2026-09-22, R2).
    const otherHigh = i.gateFindings.some((f) => f.severity === 'high' && f.check_id !== 'unknown-politician');
    return otherHigh ? { action: 're-research', reasons: ['gate-high'] } : { action: 'review', reasons: ['unresolved-politician'] };
  }
  if (i.gateFindings.some((f) => f.severity === 'high')) return { action: 're-research', reasons: ['gate-high'] };
  if (i.proposedValue === 0) return decideBlank(i);
  if (supportedOnlyByHumanSaved(i)) return { action: 'review', reasons: ['human-saved-source'] };
  if (i.verifiedSourceCount < i.threshold) return { action: 're-research', reasons: ['below-threshold'] };
  // Before the refresh, which would drop the unproven page and its passage from the stored row.
  if (i.rungPage === 'unproven') return { action: 're-research', reasons: ['rung-page-unverified'] };
  if (i.existingOpenSeasonValue !== null && i.existingOpenSeasonValue === i.proposedValue) return unchangedOrRefresh(i, mediumReasons(i));
  // Ruling 2026-09-24: a row that would change what voters see now is never written without a
  // person, even with --auto-push. With no open-season value, a displayed value can only be an
  // older season's chair (or blank) shown as the fallback — and the write REPLACES it, because the
  // new open-season row wins the read path's newest-season collapse, bringing new reasoning and
  // citations with it. That holds even when the proposed chair EQUALS the displayed one: the S1 row
  // was evidenced against S1's ladder, and carrying it into S2 is a new claim against S2's served
  // text, so a same-value carry is `review`, not `unchanged` (`unchanged` is kept for a matching
  // OPEN-season value, where nothing voters see would move).
  const replacesFallback = i.existingOpenSeasonValue === null && i.displayedValue !== null;

  const reasons = mediumReasons(i);
  // 🔴 A value already in the open season is never changed without a human — including a 0 (blank).
  if (i.existingOpenSeasonValue !== null) reasons.push('value-change');
  if (replacesFallback) reasons.push('replaces-published-chair');
  if (i.rungPage === 'by-hand') reasons.push('rung-page-checked-by-hand');
  if (reasons.length) return { action: 'review', reasons };
  // Every check passed. Review-all (the default) still sends it to a person — see the header.
  return i.autoPushEnabled ? { action: 'auto-push' } : { action: 'review', reasons: ['review-all-mode'] };
}

/**
 * A blank (spec §3.3, operator ruling 2026-10-07 Q1: a blank where voters see nothing writes nothing).
 *
 *   voters see nothing (no row, or a blank) and the open season holds nothing → unchanged
 *   the open season already holds 0                                            → unchanged (or refresh)
 *   voters see an older season's chair (the fallback)                          → review
 *   the open season holds a chair                                              → review (value-change)
 *
 * `unchanged` writes nothing: the run's research stamp (C118) still records that the person was
 * researched. The threshold applies only to a blank that would change what voters see — a blank
 * that removes a chair must name the sources it examined, and its context row cites them.
 */
function decideBlank(i: PolicyInput): Decision {
  if (i.existingOpenSeasonValue === 0) {
    return unchangedOrRefresh(i, i.gateFindings.some((f) => f.severity === 'medium') ? ['gate-medium'] : []);
  }
  const showsChair = i.displayedValue !== null && i.displayedValue !== 0;
  if (i.existingOpenSeasonValue === null && !showsChair) return { action: 'unchanged' };
  if (supportedOnlyByHumanSaved(i)) return { action: 'review', reasons: ['human-saved-source', 'blank-replaces-published-chair'] };
  if (i.verifiedSourceCount < i.threshold) return { action: 're-research', reasons: ['below-threshold'] };
  const reasons: ReviewReason[] = [];
  if (i.gateFindings.some((f) => f.severity === 'medium')) reasons.push('gate-medium');
  if (i.existingOpenSeasonValue !== null) reasons.push('value-change');
  reasons.push('blank-replaces-published-chair');
  return { action: 'review', reasons };
}
