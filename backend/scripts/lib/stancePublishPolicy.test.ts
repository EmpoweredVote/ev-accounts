import { describe, it, expect } from 'vitest';
import { decidePublish, type PolicyInput } from './stancePublishPolicy.js';
import { planRefresh, textOnlyPlan } from './stanceRefresh.js';
import type { GateFinding } from './stanceGate.js';

const f = (check_id: GateFinding['check_id'], severity: GateFinding['severity']): GateFinding =>
  ({ full_name: 'Jane Doe', topic_key: 'healthcare', check_id, severity, what: '' });
// autoPushEnabled: true so the precedence tests below keep asserting what they asserted before
// review-all mode existed; the review-all tests at the end pin the default.
const base: PolicyInput = {
  proposedValue: 2, verifiedSourceCount: 1, threshold: 1, gateFindings: [],
  politicianResolved: true, existingOpenSeasonValue: null, displayedValue: null, autoPushEnabled: true,
};

describe('decidePublish', () => {
  it('auto-pushes only a clean, verified, NEW record row', () => {
    expect(decidePublish(base)).toEqual({ action: 'auto-push' });
  });
  it('routes an unresolved politician to review when that is the only high finding', () => {
    expect(decidePublish({ ...base, politicianResolved: false, gateFindings: [f('unknown-politician', 'high')] }))
      .toEqual({ action: 'review', reasons: ['unresolved-politician'] });
  });
  it('sends an unresolved politician with another high finding back to research, not review', () => {
    expect(decidePublish({ ...base, politicianResolved: false, gateFindings: [f('no-source', 'high')] }))
      .toEqual({ action: 're-research', reasons: ['gate-high'] });
  });
  it('sends any high gate finding back to research — before the verifier count is even considered', () => {
    expect(decidePublish({ ...base, verifiedSourceCount: 0, gateFindings: [f('party-inference', 'high')] }))
      .toEqual({ action: 're-research', reasons: ['gate-high'] });
  });
  it('sends an unverified row back to research', () => {
    expect(decidePublish({ ...base, verifiedSourceCount: 0 })).toEqual({ action: 're-research', reasons: ['below-threshold'] });
  });
  it('holds a row whose rung-carrying page did not verify, though another page did (border-security, 2026-12-23)', () => {
    const held = { action: 're-research', reasons: ['rung-page-unverified'] };
    expect(decidePublish({ ...base, rungPage: 'unproven' })).toEqual(held);
    // also a refresh, which would drop the unproven page from the stored row
    expect(decidePublish({ ...base, existingOpenSeasonValue: 2, rungPage: 'unproven',
      storedContext: { changed: ['sources'], summaryWritten: false, pendingReview: false } })).toEqual(held);
    expect(decidePublish({ ...base, verifiedSourceCount: 0, rungPage: 'unproven' })).toEqual({ action: 're-research', reasons: ['below-threshold'] });
    expect(decidePublish({ ...base, rungPage: 'proven' })).toEqual({ action: 'auto-push' });
    expect(decidePublish({ ...base, rungPage: 'by-hand' })).toEqual({ action: 'review', reasons: ['rung-page-checked-by-hand'] });
  });
  it('treats a matching open-season value as a no-op', () => {
    expect(decidePublish({ ...base, existingOpenSeasonValue: 2 })).toEqual({ action: 'unchanged' });
  });
  it('never changes an existing open-season value without a human', () => {
    expect(decidePublish({ ...base, existingOpenSeasonValue: 4 })).toEqual({ action: 'review', reasons: ['value-change'] });
  });
  it('treats an editor blank (0) as an existing value — re-seating it is an editor call', () => {
    expect(decidePublish({ ...base, existingOpenSeasonValue: 0 })).toEqual({ action: 'review', reasons: ['value-change'] });
  });
  // C43/D3: a scope finding is recorded in its own bucket, not folded into re-research.
  it('routes a topic-out-of-scope finding to out-of-scope, not re-research', () => {
    expect(decidePublish({ ...base, gateFindings: [f('topic-out-of-scope', 'high')] })).toEqual({ action: 'out-of-scope' });
  });
  it('routes to out-of-scope even alongside another high finding', () => {
    expect(decidePublish({ ...base, gateFindings: [f('topic-out-of-scope', 'high'), f('party-inference', 'high')] }))
      .toEqual({ action: 'out-of-scope' });
  });
  it('routes to out-of-scope even when the politician has not resolved', () => {
    expect(decidePublish({ ...base, politicianResolved: false, gateFindings: [f('topic-out-of-scope', 'high')] }))
      .toEqual({ action: 'out-of-scope' });
  });
  it('queues statement evidence for review, accumulating other reasons', () => {
    expect(decidePublish({ ...base, existingOpenSeasonValue: 5,
      gateFindings: [f('statement-needs-review', 'medium'), f('level-unknown', 'medium')] }))
      .toEqual({ action: 'review', reasons: ['statement-evidence', 'gate-medium', 'value-change'] });
  });
});

// Ruling 2026-09-22: nothing auto-publishes until the Plan 2 chair-fit classifier exists.
describe('decidePublish — review-all mode (autoPushEnabled false, the default)', () => {
  const reviewAll: PolicyInput = { ...base, autoPushEnabled: false };
  it('queues a new clean row that would otherwise auto-push, with reason review-all-mode', () => {
    expect(decidePublish(reviewAll)).toEqual({ action: 'review', reasons: ['review-all-mode'] });
  });
  it('auto-pushes the same row only when the run opted in', () => {
    expect(decidePublish({ ...reviewAll, autoPushEnabled: true })).toEqual({ action: 'auto-push' });
  });
  it('leaves every earlier decision unchanged — review-all only replaces auto-push', () => {
    expect(decidePublish({ ...reviewAll, gateFindings: [f('topic-out-of-scope', 'high')] }))
      .toEqual({ action: 'out-of-scope' });
    expect(decidePublish({ ...reviewAll, politicianResolved: false, gateFindings: [f('unknown-politician', 'high')] }))
      .toEqual({ action: 'review', reasons: ['unresolved-politician'] });
    expect(decidePublish({ ...reviewAll, gateFindings: [f('party-inference', 'high')] }))
      .toEqual({ action: 're-research', reasons: ['gate-high'] });
    expect(decidePublish({ ...reviewAll, verifiedSourceCount: 0 })).toEqual({ action: 're-research', reasons: ['below-threshold'] });
    expect(decidePublish({ ...reviewAll, existingOpenSeasonValue: 2 })).toEqual({ action: 'unchanged' });
    expect(decidePublish({ ...reviewAll, existingOpenSeasonValue: 4 })).toEqual({ action: 'review', reasons: ['value-change'] });
    expect(decidePublish({ ...reviewAll, gateFindings: [f('statement-needs-review', 'medium')] }))
      .toEqual({ action: 'review', reasons: ['statement-evidence'] });
    expect(decidePublish({ ...reviewAll, gateFindings: [f('level-unknown', 'medium')] }))
      .toEqual({ action: 'review', reasons: ['gate-medium'] });
  });
});

// Ruling 2026-09-24: a row that would change what voters see now always goes to a person.
describe('decidePublish — replaces-published-chair', () => {
  it('an S1 chair shown as the fallback (no S2 row), proposing a different value → review, even with --auto-push', () => {
    for (const autoPushEnabled of [true, false]) {
      expect(decidePublish({ ...base, autoPushEnabled, existingOpenSeasonValue: null, displayedValue: 4 }))
        .toEqual({ action: 'review', reasons: ['replaces-published-chair'] });
    }
  });
  it('an S1 blank (0) shown as the fallback counts as a published chair too', () => {
    expect(decidePublish({ ...base, displayedValue: 0 })).toEqual({ action: 'review', reasons: ['replaces-published-chair'] });
  });
  // Decision (documented in stancePublishPolicy.ts): the same chair as the S1 fallback is NOT
  // `unchanged`. No S2 row exists, so the write creates one — new reasoning and citations, judged
  // against S2's served text — and that row replaces what voters see. A person approves the carry.
  it('the SAME value as the S1 fallback → review with replaces-published-chair, not unchanged', () => {
    expect(decidePublish({ ...base, proposedValue: 4, displayedValue: 4 }))
      .toEqual({ action: 'review', reasons: ['replaces-published-chair'] });
  });
  it('a matching OPEN-season value stays unchanged (displayed equals it)', () => {
    expect(decidePublish({ ...base, proposedValue: 4, existingOpenSeasonValue: 4, displayedValue: 4 }))
      .toEqual({ action: 'unchanged' });
  });
  it('a different OPEN-season value keeps value-change and adds nothing else', () => {
    expect(decidePublish({ ...base, existingOpenSeasonValue: 4, displayedValue: 4 }))
      .toEqual({ action: 'review', reasons: ['value-change'] });
  });
  it('no displayed value → the behaviour before the ruling', () => {
    expect(decidePublish({ ...base, displayedValue: null })).toEqual({ action: 'auto-push' });
    expect(decidePublish({ ...base, displayedValue: null, autoPushEnabled: false }))
      .toEqual({ action: 'review', reasons: ['review-all-mode'] });
  });
  it('combines with other review reasons, and gate-high still wins', () => {
    expect(decidePublish({ ...base, displayedValue: 3, gateFindings: [f('statement-needs-review', 'medium')] }))
      .toEqual({ action: 'review', reasons: ['statement-evidence', 'replaces-published-chair'] });
    expect(decidePublish({ ...base, displayedValue: 3, gateFindings: [f('no-source', 'high')] }))
      .toEqual({ action: 're-research', reasons: ['gate-high'] });
  });
});

describe('decidePublish — a blank (spec 2026-10-07 §3.3)', () => {
  const blank: PolicyInput = { ...base, proposedValue: 0 };
  it('voters see nothing and the open season holds nothing → unchanged (ruling Q1: write nothing)', () => {
    expect(decidePublish(blank)).toEqual({ action: 'unchanged' });
    expect(decidePublish({ ...blank, displayedValue: 0 })).toEqual({ action: 'unchanged' });
  });
  it('voters see a Season 1 chair → review, blank-replaces-published-chair', () => {
    expect(decidePublish({ ...blank, displayedValue: 3 }))
      .toEqual({ action: 'review', reasons: ['blank-replaces-published-chair'] });
  });
  it('the open season holds a chair → review, value-change + blank-replaces-published-chair', () => {
    expect(decidePublish({ ...blank, existingOpenSeasonValue: 2, displayedValue: 2 }))
      .toEqual({ action: 'review', reasons: ['value-change', 'blank-replaces-published-chair'] });
  });
  it('the open season already holds 0 → unchanged', () => {
    expect(decidePublish({ ...blank, existingOpenSeasonValue: 0, displayedValue: 0 })).toEqual({ action: 'unchanged' });
  });
  it('--auto-push never writes a blank, in any of the four cases', () => {
    for (const [ex, shown] of [[null, null], [null, 3], [2, 2], [0, 0]] as const) {
      expect(decidePublish({ ...blank, autoPushEnabled: true, existingOpenSeasonValue: ex, displayedValue: shown }).action)
        .not.toBe('auto-push');
    }
  });
  it('a blank that would remove a chair with no verified source goes back below-threshold', () => {
    expect(decidePublish({ ...blank, displayedValue: 3, verifiedSourceCount: 0 }))
      .toEqual({ action: 're-research', reasons: ['below-threshold'] });
  });
  it('a high finding (blank-unexamined-fallback) sends the blank back to research', () => {
    expect(decidePublish({ ...blank, displayedValue: 3, gateFindings: [f('blank-unexamined-fallback', 'high')] }))
      .toEqual({ action: 're-research', reasons: ['gate-high'] });
  });
  it('carries a medium finding as gate-medium', () => {
    expect(decidePublish({ ...blank, displayedValue: 3, gateFindings: [f('source-no-path', 'medium')] }))
      .toEqual({ action: 'review', reasons: ['gate-medium', 'blank-replaces-published-chair'] });
  });
});

describe('human-saved own-site copies (ruling 2026-10-07)', () => {
  const saved = { ...base, verifiedSourceCount: 0, humanSavedSourceCount: 1 };
  it('a row supported ONLY by a saved copy is reviewed, never auto-pushed — even with --auto-push', () => {
    expect(decidePublish({ ...saved, autoPushEnabled: true })).toEqual({ action: 'review', reasons: ['human-saved-source'] });
    expect(decidePublish({ ...saved, autoPushEnabled: false })).toEqual({ action: 'review', reasons: ['human-saved-source'] });
  });
  it('a saved copy does not lift a row that is still short after counting it', () => {
    expect(decidePublish({ ...saved, threshold: 2 })).toEqual({ action: 're-research', reasons: ['below-threshold'] });
  });
  it('a row that clears the threshold on machine verification alone is unaffected', () => {
    expect(decidePublish({ ...base, humanSavedSourceCount: 3 })).toEqual({ action: 'auto-push' });
  });
  it('no saved copy keeps today\'s below-threshold behaviour', () => {
    expect(decidePublish({ ...base, verifiedSourceCount: 0 })).toEqual({ action: 're-research', reasons: ['below-threshold'] });
  });
  it('a high gate finding still wins', () => {
    expect(decidePublish({ ...saved, gateFindings: [f('no-source', 'high')] })).toEqual({ action: 're-research', reasons: ['gate-high'] });
  });
});

// Refresh (runner, 2026-12-01: "we should allow rewrites of evidence or summaries even if the stance itself did not
// change"). The value already stored equals the proposed one, but the reasoning, sources or evidence differ: the row is
// refreshed — never re-valued. A row that holds a written position summary, or that a person still has to decide in
// the review queue, is left alone and says why.
describe('decidePublish — refresh of an unchanged value', () => {
  const same: PolicyInput = { ...base, existingOpenSeasonValue: 2, displayedValue: 2, autoPushEnabled: false };
  const stored = (over: Partial<NonNullable<PolicyInput['storedContext']>> = {}): PolicyInput['storedContext'] =>
    ({ changed: ['reasoning'], summaryWritten: false, pendingReview: false, ...over });

  it('same value, new reasoning → refresh, naming what changed', () => {
    expect(decidePublish({ ...same, storedContext: stored({ changed: ['reasoning', 'sources', 'evidence'] }) }))
      .toEqual({ action: 'refresh', changed: ['reasoning', 'sources', 'evidence'], reasons: [] });
  });
  it('is a refresh in review-all mode and with --auto-push alike (the batch yes covers it)', () => {
    for (const autoPushEnabled of [true, false]) {
      expect(decidePublish({ ...same, autoPushEnabled, storedContext: stored() }).action).toBe('refresh');
    }
  });
  it('nothing differs → unchanged, as before', () => {
    expect(decidePublish({ ...same, storedContext: stored({ changed: [] }) })).toEqual({ action: 'unchanged' });
  });
  it('no stored context row → unchanged: a refresh never creates a row', () => {
    expect(decidePublish({ ...same, storedContext: null })).toEqual({ action: 'unchanged' });
    expect(decidePublish(same)).toEqual({ action: 'unchanged' });
  });
  it('🔴 a row holding a written position summary is never refreshed (Stage 7b owns its reasoning)', () => {
    expect(decidePublish({ ...same, storedContext: stored({ summaryWritten: true }) }))
      .toEqual({ action: 'unchanged', reasons: ['summary-written'] });
  });
  it('🔴 --text-only writes a reasoning-only refresh, and leaves every other row alone (a page that failed to load)', () => {
    const t: PolicyInput = { ...same, textOnly: true };
    const alone = { action: 'unchanged', reasons: ['text-only'] };
    expect(decidePublish({ ...t, storedContext: stored() })).toEqual({ action: 'refresh', changed: ['reasoning'], reasons: [] });
    expect(decidePublish({ ...t, storedContext: stored({ changed: ['reasoning', 'evidence'] }) })).toEqual(alone);
    expect(decidePublish({ ...t, storedContext: stored({ changed: ['sources'] }) })).toEqual(alone);
    expect(decidePublish({ ...t, verifiedSourceCount: 0, storedContext: stored() })).toEqual(alone); // below-threshold would be queued
    expect(decidePublish({ ...t, proposedValue: 3, storedContext: stored() })).toEqual(alone); // value-change would be queued
    expect(decidePublish({ ...t, storedContext: stored({ summaryWritten: true }) })).toEqual({ action: 'unchanged', reasons: ['summary-written'] });
  });
  it('a pair with a pending review row is left to the person deciding it', () => {
    expect(decidePublish({ ...same, storedContext: stored({ pendingReview: true }) }))
      .toEqual({ action: 'unchanged', reasons: ['pending-review'] });
    expect(decidePublish({ ...same, storedContext: stored({ pendingReview: true, summaryWritten: true }) }))
      .toEqual({ action: 'unchanged', reasons: ['summary-written', 'pending-review'] });
  });
  it('carries medium gate findings along for the preview; they do not stop a refresh', () => {
    expect(decidePublish({ ...same, gateFindings: [f('statement-needs-review', 'medium'), f('level-unknown', 'medium')], storedContext: stored() }))
      .toEqual({ action: 'refresh', changed: ['reasoning'], reasons: ['statement-evidence', 'gate-medium'] });
  });
  it('🔴 a different value is still value-change review — refresh never moves a value', () => {
    expect(decidePublish({ ...same, existingOpenSeasonValue: 4, displayedValue: 4, storedContext: stored() }))
      .toEqual({ action: 'review', reasons: ['value-change'] });
  });
  it('the same chair as an older season\'s fallback is still review (there is no open-season row to refresh)', () => {
    expect(decidePublish({ ...same, existingOpenSeasonValue: null, displayedValue: 2, storedContext: stored() }))
      .toEqual({ action: 'review', reasons: ['replaces-published-chair'] });
  });
  it('a defective or unverified row is never refreshed', () => {
    expect(decidePublish({ ...same, gateFindings: [f('no-source', 'high')], storedContext: stored() }))
      .toEqual({ action: 're-research', reasons: ['gate-high'] });
    expect(decidePublish({ ...same, verifiedSourceCount: 0, storedContext: stored() }))
      .toEqual({ action: 're-research', reasons: ['below-threshold'] });
    expect(decidePublish({ ...same, gateFindings: [f('topic-out-of-scope', 'high')], storedContext: stored() }))
      .toEqual({ action: 'out-of-scope' });
  });
  it('a stored blank (0) proposed again with new reasoning → refresh; a blank with nothing stored stays unchanged', () => {
    const blank: PolicyInput = { ...same, proposedValue: 0, existingOpenSeasonValue: 0, displayedValue: 0 };
    expect(decidePublish({ ...blank, storedContext: stored() })).toEqual({ action: 'refresh', changed: ['reasoning'], reasons: [] });
    expect(decidePublish({ ...blank, existingOpenSeasonValue: null, displayedValue: null, storedContext: null }))
      .toEqual({ action: 'unchanged' });
    expect(decidePublish({ ...blank, storedContext: stored({ summaryWritten: true }) }))
      .toEqual({ action: 'unchanged', reasons: ['summary-written'] });
  });
});

describe('textOnlyPlan — --text-only keeps the stored sources and evidence', () => {
  const ev = (source_url: string, snippet: string) => ({ id: source_url, source_url, snippet_index: 0, snippet, batch_id: 'w2' });
  const stored = { reasoning: 'He said "it was fair", which meets the clause.', sources: ['https://a.gov/1', 'https://b.gov/2'],
    summary_sha256: null, evidence: [ev('https://a.gov/1', 'it was fair'), ev('https://b.gov/2', 'more')] };
  // b.gov did not load this time, so the batch offers one source fewer.
  const proposed = (reasoning: string) => ({ reasoning, sources: ['https://a.gov/1'], evidence: [ev('https://a.gov/1', 'it was fair')] });
  const LADDER = ['Joe Biden won, and the election was fair.'];

  it('🔴 a page that failed to load costs no source and no snippet; ladder wording may be added', () => {
    const p = planRefresh(stored, proposed('Lee said “it was fair.” That matches "Joe Biden won, and the election was fair."'));
    expect(p.changed).toEqual(['reasoning', 'sources', 'evidence']);
    expect(p.remove).toHaveLength(1);
    expect(textOnlyPlan(p, LADDER)).toMatchObject({ changed: ['reasoning'], sources: stored.sources, add: [], change: [], remove: [] });
  });
  it('🔴 a quotation changed, added or dropped → the plan is not touched, so the row is left alone', () => {
    for (const r of ['Lee said "it was unfair".', 'Lee said "it was fair" and "more".', 'Lee called it fair.']) {
      const p = planRefresh(stored, proposed(r));
      expect(textOnlyPlan(p, LADDER)).toBe(p);
    }
  });
  it('nothing reworded → nothing to write', () => {
    const p = planRefresh(stored, proposed(stored.reasoning));
    expect(textOnlyPlan(p, LADDER)).toBe(p);
  });
});

describe('planRefresh — what a refresh would change', () => {
  const ev = (source_url: string, snippet_index: number, snippet: string, batch_id = 'mn-01', id = `${source_url}#${snippet_index}`) =>
    ({ id, source_url, snippet_index, snippet, batch_id });
  const stored = {
    reasoning: 'Sponsored SF 3631 (2025).', sources: ['https://a', 'https://b'], summary_sha256: null,
    evidence: [ev('https://a', 1, 'span a'), ev('https://b', 2, 'span b')],
  };
  const proposed = {
    reasoning: 'Sponsored SF 3631 (2025).', sources: ['https://b', 'https://a'],
    evidence: [{ source_url: 'https://a', snippet_index: 1, snippet: 'span a' }, { source_url: 'https://b', snippet_index: 2, snippet: 'span b' }],
  };

  it('identical content (sources in another order) → nothing changed', () => {
    expect(planRefresh(stored, proposed).changed).toEqual([]);
  });
  it('new reasoning only → reasoning', () => {
    const p = planRefresh(stored, { ...proposed, reasoning: 'Sponsored SF 1429 and SF 4847 (2025).' });
    expect(p.changed).toEqual(['reasoning']);
    expect(p.oldReasoning).toBe('Sponsored SF 3631 (2025).');
  });
  it('whitespace at the ends is not a change', () => {
    expect(planRefresh(stored, { ...proposed, reasoning: '  Sponsored SF 3631 (2025).\n' }).changed).toEqual([]);
  });
  it('a blank\'s stored "researched on" date is not a change; its body or reason is', () => {
    const b = (reason: string, date: string, body: string) => `Blank in Season 3 (${reason}) — researched on ${date}. ${body}`;
    const s = { ...stored, reasoning: b('no-evidence', '2026-11-19', 'No act on the ladder.') };
    expect(planRefresh(s, { ...proposed, reasoning: b('no-evidence', '2026-12-01', 'No act on the ladder.') }).changed).toEqual([]);
    expect(planRefresh(s, { ...proposed, reasoning: b('no-evidence', '2026-12-01', 'No act; SF 733 has no rung.') }).changed).toEqual(['reasoning']);
    expect(planRefresh(s, { ...proposed, reasoning: b('direction-only', '2026-12-01', 'No act on the ladder.') }).changed).toEqual(['reasoning']);
  });
  it('evidence: adds the new, rewrites a changed span, removes what the new reasoning no longer cites', () => {
    const p = planRefresh(stored, {
      reasoning: stored.reasoning, sources: ['https://a', 'https://c'],
      evidence: [{ source_url: 'https://a', snippet_index: 1, snippet: 'span a, longer' }, { source_url: 'https://c', snippet_index: 1, snippet: 'span c' }],
    });
    expect(p.changed).toEqual(['sources', 'evidence']);
    expect(p.add.map((e) => e.source_url)).toEqual(['https://c']);
    expect(p.change).toEqual([{ id: 'https://a#1', source_url: 'https://a', snippet_index: 1, oldSnippet: 'span a', newSnippet: 'span a, longer' }]);
    expect(p.remove.map((e) => e.id)).toEqual(['https://b#2']);
    expect(p.sources).toEqual(['https://a', 'https://c']);
  });
  // Both prefixes: 'human-review-' is the one used until 2026-12-27.
  it.each(['quote-checked-1234', 'human-review-1234'])('🔴 a citation added by hand (%s) is kept, and its URL stays in sources', (batch) => {
    const human = ev('https://h', 0, 'the exact words', batch);
    const p = planRefresh({ ...stored, sources: [...stored.sources, 'https://h'], evidence: [...stored.evidence, human] }, proposed);
    expect(p.remove).toEqual([]);
    expect(p.keptHuman.map((e) => e.id)).toEqual(['https://h#0']);
    expect(p.sources).toEqual(['https://b', 'https://a', 'https://h']);
    expect(p.changed).toEqual([]);
  });

  // DE-338: 290 people had the quoted words added by script. The batch of a re-code never proposes them, because the name rule refuses them.
  describe('🔴 words a repair script stored', () => {
    const said = 'Lee wrote "we counted every ballot twice and found nothing" in a letter [2].';
    const words = ev('https://letter', 3, 'To the board: we counted every ballot twice and found nothing. Thank you.', 'words-not-stored-2026-12-28');
    const repaired = { ...stored, reasoning: said, sources: [...stored.sources, 'https://letter'], evidence: [...stored.evidence, words] };

    it.each(['words-not-stored-2026-12-28', 'words-not-stored-2026-12-28b', '2020-e70-w1', '2020-e71-w1', '2020-e65-quotes', 'ab-quotes-39b',
      'hr24-z35-quotes', 'hw-2', 'hw-3', 'rcv-w333-2', 'quote-speaker-3'])('are kept with their address while the explanation quotes them (%s)', (batch) => {
      const p = planRefresh({ ...repaired, evidence: [...stored.evidence, { ...words, batch_id: batch }] },
        { ...proposed, reasoning: 'Reworded: ' + said });
      expect(p.remove).toEqual([]);
      expect(p.keptRepaired.map((e) => e.id)).toEqual(['https://letter#3']);
      expect(p.sources).toEqual(['https://b', 'https://a', 'https://letter']); // at the end: the text counts sources as [1], [2]
      expect(p.changed).toEqual(['reasoning']);
    });
    it('the same batch written again changes nothing', () => {
      expect(planRefresh(repaired, { ...proposed, reasoning: said }).changed).toEqual([]);
    });
    it('are not called hand-checked', () => {
      expect(planRefresh(repaired, { ...proposed, reasoning: said }).keptHuman).toEqual([]);
    });
    it('go when the old explanation quoted them and the new one does not', () => {
      const p = planRefresh(repaired, { ...proposed, reasoning: 'Lee said "the machines were tested in public" at a meeting.' });
      expect(p.remove.map((e) => e.id)).toEqual(['https://letter#3']);
      expect(p.keptRepaired).toEqual([]);
      expect(p.sources).toEqual(['https://b', 'https://a']);
    });
    it('stay when the old explanation did not quote them either: a script cannot tell what they stand for', () => {
      const old = 'Lee signed a letter that defended the count.';
      expect(planRefresh({ ...repaired, reasoning: old }, { ...proposed, reasoning: old + ' It is from 2020.' }).keptRepaired).toHaveLength(1);
    });
    it('go when the batch itself now brings a passage of that page that holds them', () => {
      const p = planRefresh(repaired, { ...proposed, reasoning: said, sources: [...proposed.sources, 'https://letter'],
        evidence: [...proposed.evidence, { source_url: 'https://letter', snippet_index: 7, snippet: `Ann Lee. ${words.snippet}` }] });
      expect(p.remove.map((e) => e.id)).toEqual(['https://letter#3']);
      expect(p.add.map((e) => e.snippet_index)).toEqual([7]);
    });
    it('do not push out a new passage that carries the same page and number: it gets the next free number, and stays there', () => {
      const batch = { ...proposed, reasoning: said, sources: [...proposed.sources, 'https://letter'],
        evidence: [...proposed.evidence, { source_url: 'https://letter', snippet_index: 3, snippet: 'Signed by Ann Lee' }] };
      const p = planRefresh(repaired, batch);
      expect(p.keptRepaired).toHaveLength(1);
      expect(p.add).toEqual([{ source_url: 'https://letter', snippet_index: 4, snippet: 'Signed by Ann Lee' }]);
      const after = { ...repaired, evidence: [...repaired.evidence, ev('https://letter', 4, 'Signed by Ann Lee', 'mn-02')] };
      expect(planRefresh(after, batch).changed).toEqual([]);
    });
    it('an ordinary batch keeps no protection by a similar name', () => {
      for (const batch of ['2020-e70-w10', 'hw-1', 'my-words-not-stored-1']) {
        const p = planRefresh({ ...repaired, evidence: [...stored.evidence, { ...words, batch_id: batch }] }, { ...proposed, reasoning: said });
        expect(p.remove.map((e) => e.id)).toEqual(['https://letter#3']);
      }
    });
  });
});
