import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockQuery } = vi.hoisted(() => ({ mockQuery: vi.fn() }));
vi.mock('./db.js', () => ({ pool: { query: mockQuery } }));
vi.mock('./supabase.js', () => ({
  supabaseAnon: {},
  supabaseService: {},
  adminRpc: vi.fn(),
}));

import {
  getPromotedTopics, validateTopicIds,
  isNoPromotedTopicsError, NoPromotedTopicsError,
  getPoliticianAnswers, getPoliticianContext, getPoliticianContextAll,
  compareWithPoliticians, getPoliticianCitations, groupCitationRows,
  getResearchStates, getCandidateResearchStates,
} from './compassService.js';
import { SEASON_IS_PUBLISHED } from './seasonService.js';

beforeEach(() => mockQuery.mockReset());

const row = (id: string, key: string) => ({
  id, topic_key: key, title: 'T', short_title: 'T', question_text: 'Q?',
  version: 1, effective_revision_id: `rev-${id}`, fc_community_slug: null,
  judicial_role: null, is_live: true, office_scope: null,
});

// Promotion moved off `is_live` and onto the open season's question set
// (ADR 0004 §12 as corrected, ADR 0005 §4.2). These guard the two properties of
// that move that nothing else would catch.
describe('getPromotedTopics — promotion comes from the open season', () => {
  it('reads compass_topics_promoted, not compass_topics WHERE is_live', async () => {
    mockQuery.mockResolvedValue({ rows: [row('t1', 'a'), row('t2', 'b')] });
    await getPromotedTopics();

    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toContain('inform.compass_topics_promoted');
    // is_live may still be SELECTED (it stays in the response contract), but it
    // must no longer be the FILTER — that is the whole point of the repoint.
    expect(sql).not.toMatch(/WHERE[\s\S]*is_live\s*=\s*true/);
  });

  // 🔴 The failure this exists to prevent. Zero promoted topics is what "no
  // season is open" looks like — a state that really happened for a day in
  // August 2026. Returning [] renders an empty compass to every voter and
  // reports success. A view cannot raise on an empty result, so the caller must.
  it('THROWS on an empty promoted set rather than returning []', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await expect(getPromotedTopics()).rejects.toThrow(/no promoted compass topics/);
  });

  it('names the season tables in the error, so the fix is findable', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await expect(getPromotedTopics()).rejects.toThrow(/inform\.seasons/);
    await expect(getPromotedTopics()).rejects.toThrow(/season_questions/);
  });

  // created_at holds only 28 distinct values across 44 topics, and two
  // timestamps cover 10 and 8 rows. Without a tiebreaker those 18 come back in
  // whatever order the plan emits, so the compass can reorder between requests.
  it('orders by a deterministic key, not created_at alone', async () => {
    mockQuery.mockResolvedValue({ rows: [row('t1', 'a')] });
    await getPromotedTopics();

    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/ORDER BY[\s\S]*created_at\s*,\s*p\.topic_key/);
  });

  it('passes the promoted rows through unchanged', async () => {
    mockQuery.mockResolvedValue({ rows: [row('t1', 'a'), row('t2', 'b')] });
    const topics = await getPromotedTopics();

    expect(topics.map(t => t.id)).toEqual(['t1', 't2']);
    // Still in the response contract even though neither is in the view.
    expect(topics[0]).toHaveProperty('is_live');
    expect(topics[0]).toHaveProperty('office_scope');
  });

  // 🔴 ADR 0006 (Option Y). Wording follows the VERSION the season pinned — the
  // latest published/superseded revision of that version — NOT the global
  // is_current text. This guards the resolver from silently reverting to
  // is_current, which is the exact defect this repoint fixes (a season showing a
  // major it never pinned).
  it('resolves wording from the season-pinned version, not is_current', async () => {
    mockQuery.mockResolvedValue({ rows: [row('t1', 'a')] });
    await getPromotedTopics();

    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toContain('season_revision_id');                 // starts from the pin
    expect(sql).toContain('inform.compass_topic_revisions');     // resolves a revision
    expect(sql).toMatch(/status IN \('published', 'superseded'\)/); // that was live at some point
    expect(sql).toContain('effective_revision_id');              // and carries it out for stances
    // The outer query must not fall back to a global-current text source.
    expect(sql).not.toContain('compass_topics_current');
  });
});

// validateTopicIds gates a VOTER'S SELECTION (selected_topic_ids), so it asks a
// PROMOTION question — "do we ask this?" — not the politician-answer write
// question, which is seasonService.writableTopicIds. The two resolve to the same
// 44 topics today and diverge the first time a season retires a topic that still
// holds answers. They must not be merged.
describe('validateTopicIds — a voter may select what the season asks', () => {
  it('accepts ids in the promoted set', async () => {
    mockQuery.mockResolvedValue({ rows: [row('t1', 'a'), row('t2', 'b')] });
    expect(await validateTopicIds(['t1', 't2'])).toEqual([]);
  });

  it('returns exactly the ids that are not promoted', async () => {
    mockQuery.mockResolvedValue({ rows: [row('t1', 'a'), row('t2', 'b')] });
    expect(await validateTopicIds(['t1', 'nope', 't2', 'also-nope']))
      .toEqual(['nope', 'also-nope']);
  });

  it('short-circuits an empty selection without querying', async () => {
    expect(await validateTopicIds([])).toEqual([]);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  // 🔴 The gate moved off is_live. A topic can exist, be perfectly live, and
  // still not be one this season asks — that is what retirement means now.
  it('does not gate on is_live', async () => {
    mockQuery.mockResolvedValue({ rows: [row('t1', 'a')] });
    await validateTopicIds(['t1']);

    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toContain('inform.compass_topics_promoted');
    expect(sql).not.toMatch(/WHERE[\s\S]*is_live\s*=\s*true/);
  });

  // 🔴 The failure that must not be blamed on the caller. With no open season
  // the promoted set is empty, so a naive check reports every submitted id as
  // invalid — telling the voter their perfectly good selection is wrong when the
  // server is the thing that is misconfigured.
  it('raises NO_PROMOTED_TOPICS instead of calling every id invalid', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const err = await validateTopicIds(['t1', 't2']).catch((e: unknown) => e);

    expect(isNoPromotedTopicsError(err)).toBe(true);
    expect((err as NoPromotedTopicsError).code).toBe('NO_PROMOTED_TOPICS');
  });

  // The routes map on `code`, matching this codebase's existing error idiom.
  it('carries a code the routes can map to 503', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const err = await validateTopicIds(['t1']).catch((e: unknown) => e) as { code?: string };
    expect(err.code).toBe('NO_PROMOTED_TOPICS');
  });

  it('does not mistake an unrelated error for an empty promoted set', () => {
    expect(isNoPromotedTopicsError(new Error('connection terminated'))).toBe(false);
    expect(isNoPromotedTopicsError(null)).toBe(false);
  });
});

// 🔴 THESE THREE WERE POSTGREST BUILDER CALLS WITH NO SEASON PREDICATE, on
// public routes, and `npm run check:answer-seasons` could not see them — it
// matches SQL text and a builder call is not SQL text. The tests below pin the
// season collapse itself, not the mechanism, so they keep holding if the SQL is
// rewritten again.
describe('getPoliticianAnswers — one row per topic, newest season', () => {
  it('collapses to the newest season instead of returning a row per season', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianAnswers('p1');

    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/DISTINCT ON \(\s*a\.topic_id\s*\)/);
    expect(sql).toContain('inform.seasons');
    expect(sql).toMatch(/ORDER BY\s+a\.topic_id,\s*s\.number DESC/);
  });

  // The failure that made this urgent. Blanking writes value 0 into the NEW
  // season; filtering before the collapse would drop that row and let the OLD
  // season's rung survive, so the person keeps showing a position they no longer
  // hold — read against a ladder it was never an answer to.
  it('filters value 0 AFTER the collapse, so a blank in the newest season wins', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianAnswers('p1');

    const sql = mockQuery.mock.calls[0][0] as string;
    const collapseEnd = sql.indexOf(') latest');
    const zeroFilter = sql.search(/value\s*<>\s*0/);
    expect(collapseEnd).toBeGreaterThan(-1);
    expect(zeroFilter).toBeGreaterThan(collapseEnd);
  });

  // The route serves this array straight to the client, and the builder call it
  // replaces emitted JSON numbers. A string here would reach the compass as
  // `"3"` and change the wire contract.
  it('returns value as a number, as the builder call did', async () => {
    mockQuery.mockResolvedValue({ rows: [{ topic_id: 't1', value: '3' }] });
    const out = await getPoliticianAnswers('p1');
    expect(out).toEqual([{ topic_id: 't1', value: 3 }]);
  });
});

describe('getPoliticianContext — the newest season, never two rows', () => {
  // This one did not degrade quietly: `.maybeSingle()` THROWS on two rows, and
  // politician_context's PK is (politician_id, topic_id, season_id). Carrying
  // context into season 2 — step 1 of the rollout — would have 500'd the
  // voter-facing "why this position?" panel for every carried pair.
  it('takes one row by season order rather than assuming one exists', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianContext('p1', 't1');

    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toContain('inform.seasons');
    expect(sql).toMatch(/ORDER BY\s+s\.number DESC/);
    expect(sql).toMatch(/LIMIT 1/);
  });

  it('returns the newest row when the pair has one', async () => {
    mockQuery.mockResolvedValue({ rows: [{ reasoning: 'r', sources: ['u'], evidence: [] }] });
    await expect(getPoliticianContext('p1', 't1')).resolves.toEqual({ reasoning: 'r', sources: ['u'], evidence: [] });
  });

  // CA_0301. The date of each source rides along; `sources` is unchanged for old callers.
  it('returns per-source dates, scoped to the chosen row\'s own sources, as text', async () => {
    const evidence = [{ source_url: 'u', source_date: '2022-01-01', source_date_precision: 'year' }];
    mockQuery.mockResolvedValue({ rows: [{ reasoning: 'r', sources: ['u'], evidence }] });
    await expect(getPoliticianContext('p1', 't1')).resolves.toEqual({ reasoning: 'r', sources: ['u'], evidence });

    expect(mockQuery).toHaveBeenCalledTimes(1);
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toContain('politician_context_evidence');
    expect(sql).toMatch(/e\.source_url = ANY\(COALESCE\(c\.sources/);
    expect(sql).toMatch(/e\.source_date::text/);
    expect(sql).toMatch(/e\.source_date IS NOT NULL/);
    expect(sql).toMatch(/DISTINCT ON \(e\.source_url\)/);
  });

  // The route turns null into a 404, which is the documented contract for a
  // politician with no context on a topic. It must stay null, not undefined.
  it('returns null — not undefined — when there is no context', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await expect(getPoliticianContext('p1', 't1')).resolves.toBeNull();
  });
});

// Position summaries (plan 2026-11-22, Task 4). A blank (value 0) is shown ONLY when its checked summary
// is intact: politician_context.summary_sha256 equals the sha256 of the stored reasoning. The pool is mocked
// here, so these pin the SQL text and the fallback; the semantics were also run against a scratch Postgres
// (see the task report).
describe('getPoliticianContext — a blank shows its checked summary only', () => {
  const sqlOf = (i = 0) => mockQuery.mock.calls[i][0] as string;
  const SHA_MATCH = /x\.summary_sha256 = encode\(sha256\(convert_to\(x\.reasoning, 'UTF8'\)\), 'hex'\)/;

  it('serves a value-0 context whose summary_sha256 matches sha256(reasoning)', async () => {
    mockQuery.mockResolvedValue({ rows: [{ reasoning: 'summary', sources: ['u'], evidence: [] }] });
    await expect(getPoliticianContext('p1', 't1')).resolves.toEqual({ reasoning: 'summary', sources: ['u'], evidence: [] });
    // the outer guard lets a matching sha through, OR-ed with the old no-blank test
    expect(sqlOf()).toMatch(/\) x\s*WHERE x\.summary_sha256 = encode\([^]*?\) OR NOT EXISTS \(/);
    expect(sqlOf()).toMatch(SHA_MATCH);
  });

  it('hides a value-0 context whose reasoning changed after the check', async () => {
    // The hash is recomputed from the stored reasoning inside SQL, so an edit changes the left side only.
    mockQuery.mockResolvedValue({ rows: [] });
    await expect(getPoliticianContext('p1', 't1')).resolves.toBeNull();
    expect(sqlOf()).toMatch(/sha256\(convert_to\(x\.reasoning, 'UTF8'\)\)/);
    expect(sqlOf()).not.toMatch(/x\.summary_sha256 IS NOT NULL/);
  });

  it('hides a value-0 context with NULL summary_sha256 (NULL = hash is not true, so the blank guard still fires)', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await expect(getPoliticianContext('p1', 't1')).resolves.toBeNull();
    expect(sqlOf()).toMatch(/OR NOT EXISTS \([^]*?a\.season_id = x\.season_id AND a\.value = 0\)/);
  });

  it('never serves a draft-season row, even with a valid summary_sha256', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianContext('p1', 't1');
    // the sha test sits OUTSIDE the newest-season collapse, which only ever joins published seasons
    const sql = sqlOf();
    expect(sql).toContain(`JOIN inform.seasons s ON s.id = c.season_id AND ${SEASON_IS_PUBLISHED}`);
    expect(sql.indexOf('x.summary_sha256 = encode')).toBeGreaterThan(sql.indexOf(') x'));
  });

  it('leaves a seated (value > 0) row unchanged: the old NOT EXISTS test still decides it', async () => {
    mockQuery.mockResolvedValue({ rows: [{ reasoning: 'r', sources: [], evidence: [] }] });
    await expect(getPoliticianContext('p1', 't1')).resolves.toEqual({ reasoning: 'r', sources: [], evidence: [] });
    expect(sqlOf()).toMatch(/a\.season_id = x\.season_id AND a\.value = 0\)/);
  });

  it('does not expose summary_sha256 to callers', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianContext('p1', 't1');
    expect(sqlOf()).toMatch(/SELECT x\.reasoning, x\.sources, x\.evidence FROM/);
  });

  it('falls back to the legacy query when summary_sha256 is missing (42703), so a deploy before the migration works', async () => {
    mockQuery
      .mockRejectedValueOnce({ code: '42703', message: 'column c.summary_sha256 does not exist' })
      .mockResolvedValueOnce({ rows: [{ reasoning: 'r', sources: ['u'], evidence: [] }] });
    await expect(getPoliticianContext('p1', 't1')).resolves.toEqual({ reasoning: 'r', sources: ['u'], evidence: [] });
    expect(mockQuery).toHaveBeenCalledTimes(2);
    expect(sqlOf(1)).not.toContain('summary_sha256');
    expect(sqlOf(1)).toMatch(/LIMIT 1\s*\) x\s*WHERE NOT EXISTS/);
  });

  it('rethrows a 42703 about some other column, and any other error', async () => {
    mockQuery.mockRejectedValueOnce({ code: '42703', message: 'column c.nope does not exist' });
    await expect(getPoliticianContext('p1', 't1')).rejects.toMatchObject({ code: '42703' });
    mockQuery.mockReset();
    mockQuery.mockRejectedValueOnce({ code: '57014', message: 'timeout' });
    await expect(getPoliticianContext('p1', 't1')).rejects.toMatchObject({ code: '57014' });
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });
});

describe('getPoliticianContextAll — one row per topic', () => {
  it('collapses per topic to the newest season', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianContextAll('p1');

    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/DISTINCT ON \(\s*c\.topic_id\s*\)/);
    expect(sql).toContain('inform.seasons');
    expect(sql).toMatch(/ORDER BY\s+c\.topic_id,\s*s\.number DESC/);
  });

  it('passes the rows through unchanged', async () => {
    const rows = [{ topic_id: 't1', reasoning: 'r', sources: ['u'] }];
    mockQuery.mockResolvedValue({ rows });
    await expect(getPoliticianContextAll('p1')).resolves.toEqual(rows);
  });
});

// 🔴 THE HEADLINE MATCH PERCENTAGE. compareWithPoliticians was season-collapsed
// but guarded on neither side, so a blanked answer entered
// `1 - |user - politician| / 5` as rung 0 — scoring a user on rung 5 at 0% for a
// topic on which the politician simply has no seat on the new ladder.
/**
 * The user-answer query out of compareWithPoliticians' several calls.
 *
 * Located by the view name, so it moves when the view does — which is the point:
 * the suppression test below asserts on which view this is.
 */
function userAnswersSql(): string {
  return mockQuery.mock.calls
    .map((c) => c[0] as string)
    .find((s) => s.includes('compass_responses_effective'))!;
}

describe('compareWithPoliticians — a blank is not a position', () => {
  const empty = { rows: [] };

  it('excludes value 0 from the politician answers, after the collapse', async () => {
    mockQuery.mockResolvedValue(empty);
    await compareWithPoliticians('u1', ['p1']);

    const sql = mockQuery.mock.calls
      .map((c) => c[0] as string)
      .find((s) => s.includes('inform.politician_answers'))!;

    expect(sql).toMatch(/value\s*<>\s*0/);
    const collapseEnd = sql.indexOf(') latest');
    expect(collapseEnd).toBeGreaterThan(-1);
    expect(sql.search(/value\s*<>\s*0/)).toBeGreaterThan(collapseEnd);
  });

  // The user side's deleted_at filter is a different idea from value 0. Six
  // sibling queries in this file already filter both; this one filtered neither
  // zero.
  it('excludes value 0 from the user answers too', async () => {
    mockQuery.mockResolvedValue(empty);
    await compareWithPoliticians('u1', ['p1']);

    const sql = userAnswersSql();

    expect(sql).toContain('deleted_at IS NULL');
    expect(sql).toMatch(/value\s*(<>|!=)\s*0/);
  });

  // 🔴 A SUPPRESSED ANSWER MUST NOT SCORE, for the same reason a 0 must not.
  // CC_0061 calls an answer 'moved' or 'invalidated' when the rung it sits on
  // is no longer that rung — so the stored number points at a different
  // position, and `1 - |user - politician| / 5` computes a distance from a
  // coordinate the user never chose while the topic still counts in the
  // denominator. compass_responses_effective (CC_0062) is where that is dropped.
  it('reads the effective view, so a suppressed answer cannot score', async () => {
    mockQuery.mockResolvedValue(empty);
    await compareWithPoliticians('u1', ['p1']);

    const sql = userAnswersSql();

    expect(sql).toContain('inform.compass_responses_effective');
    expect(sql).not.toContain('compass_responses_current');
  });

  // The guard has to be in SQL, not in the scoring loop: a 0 that reaches
  // `sharedTopics` is already counted in the denominator.
  it('scores only the topics both sides actually hold', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ topic_id: 't1', value: '5' }] })
      .mockResolvedValueOnce({ rows: [{ topic_id: 't1', value: '5', full_name: 'A' }] });

    const [result] = await compareWithPoliticians('u1', ['p1']);
    expect(result.alignment_score).toBe(100);
    expect(result.topics).toHaveLength(1);
  });

  it.each([[5, 20], [4, 25], [null, 20]])('divides the distance by the topic\'s own %s rungs', async (rung_count, score) => {
    const far = rung_count ?? 5;
    mockQuery
      .mockResolvedValueOnce({ rows: [{ topic_id: 't1', value: '1' }] })
      .mockResolvedValueOnce({ rows: [{ topic_id: 't1', value: String(far), full_name: 'A', rung_count }] });

    const [result] = await compareWithPoliticians('u1', ['p1']);
    expect(result.alignment_score).toBe(score);
  });
});

// A blanked answer has no rung, so `cs` finds no stance text and stance_text is
// null — but groupCitationRows reads has_stance as `stance_value != null`, and 0
// is not null. The block rendered as "has a stance" with nothing to name, under
// reasoning that argues the position they no longer hold.
describe('getPoliticianCitations — a blanked stance reads as no stance', () => {
  it('nulls a zero stance value so has_stance goes false', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianCitations('p1');

    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/NULLIF\(\s*pa\.value\s*,\s*0\s*\)/);
  });
});

// Q2 (ruling 2026-10-07): voters see an empty spoke for a blank — no reasoning, no citations. Each
// public read drops a blank AFTER its newest-season collapse, never inside it (inside would serve an
// older season's reasoning for a position the person no longer holds).
describe('a blank (value 0) is hidden from every public context read (ruling Q2)', () => {
  beforeEach(() => mockQuery.mockReset());
  it('getPoliticianCitations drops the block after the pa collapse', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianCitations('p1');
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/AND \(pa\.value IS NULL OR pa\.value <> 0\)/);
    // after the LATERAL's LIMIT 1, i.e. in the outer WHERE
    expect(sql.indexOf('pa.value IS NULL OR pa.value <> 0')).toBeGreaterThan(sql.indexOf(') pa ON true'));
  });
  it('getPoliticianContext picks the newest season first, then drops it when that season answered 0', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    expect(await getPoliticianContext('p1', 't1')).toBeNull();
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/LIMIT 1\s*\) x\s*WHERE (x\.summary_sha256 = [^]*? OR )?NOT EXISTS/);
    expect(sql).toMatch(/a\.season_id = x\.season_id AND a\.value = 0/);
  });
  it('getPoliticianContextAll collapses per topic first, then drops blanked topics', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianContextAll('p1');
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/ORDER BY c\.topic_id, s\.number DESC\s*\) x\s*WHERE NOT EXISTS/);
    expect(sql).toMatch(/a\.topic_id = x\.topic_id AND a\.season_id = x\.season_id AND a\.value = 0/);
  });
});

// 🔴 SEVENTEEN OF SEASON 2'S SIXTY TOPICS ARE NOT is_live (measured 2026-09-22).
// They were created staged (is_live = false) and went live when Season 2
// OPENED, which flips no boolean. The citation reader still gated on
// `ct.is_live = true`, so a sourced stance on any of them rendered no "Why this
// position?" block — the fourth instance of the defect CC_0066 names.
describe('getPoliticianCitations — the topic set follows the answer’s season, not is_live', () => {
  // SQL comments stripped: the query explains in prose why is_live is gone, and
  // that prose must not satisfy or trip an assertion about the code.
  const citationSql = async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianCitations('p1');
    return (mockQuery.mock.calls[0][0] as string).replace(/--[^\n]*/g, '');
  };

  it('does not gate on is_live, so an open-season topic that is not is_live survives', async () => {
    expect(await citationSql()).not.toMatch(/is_live/);
  });

  // The season the block follows is pa's (the stance on display) or, with no
  // answer, pc's (the fallback context). Both LATERALs already exclude draft.
  it('admits a topic asked by the season the block follows', async () => {
    const sql = await citationSql();
    expect(sql).toMatch(
      /EXISTS\s*\(\s*SELECT 1\s+FROM inform\.season_questions sq\s+WHERE sq\.topic_id\s*=\s*pce\.topic_id\s+AND sq\.season_id\s*=\s*COALESCE\(\s*pa\.season_id\s*,\s*pc\.season_id\s*\)\s*\)/,
    );
  });

  // Found by running the query, not by these assertions: the pc LATERAL
  // selected only reasoning and sources, so pc.season_id raised 42703 on every
  // request. A mocked pool cannot see that; this pins both halves.
  it('selects the season_id the predicate reads from each LATERAL', async () => {
    const sql = await citationSql();
    expect(sql).toMatch(/SELECT a\.value, a\.season_id,/);
    expect(sql).toMatch(/SELECT c\.reasoning, c\.sources, c\.season_id\s/);
  });

  // Inside the pa LATERAL the predicate would change WHICH season wins the
  // collapse; in the outer WHERE it only decides whether the block exists.
  it('applies the predicate after every LATERAL, not inside the collapse', async () => {
    const sql = await citationSql();
    const lastLateral = sql.lastIndexOf(') pc ON true');
    expect(lastLateral).toBeGreaterThan(-1);
    expect(sql.indexOf('inform.season_questions')).toBeGreaterThan(lastLateral);
  });

  // The service adds no JS-side topic filter of its own: whatever the SQL
  // admits reaches Citations.jsx, which renders every block it is given.
  it('returns the block for such a topic, with its stance and ladder', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{
        topic_key: 'gun-policy', topic_title: 'How should the government regulate firearms?',
        topic_tension_name: 'Gun Policy', stance_value: 2,
        stance_text: 'Require universal background checks.', reasoning: 'Sponsored S.1.',
        source_url: 'https://example.gov/s1', snippet: 'I sponsored S.1.',
        verified_at: '2026-09-20', is_primary: true, served_revision_id: 'rev-gun',
      }] })
      .mockResolvedValueOnce({ rows: [
        { topic_revision_id: 'rev-gun', value: 1, text: 'Ban' },
        { topic_revision_id: 'rev-gun', value: 2, text: 'Require universal background checks.' },
      ] });

    const [block] = await getPoliticianCitations('p1');
    expect(block).toMatchObject({
      topic_key: 'gun-policy', has_stance: true, stance_value: 2,
      citations: [{ source_url: 'https://example.gov/s1', domain: 'example.gov', is_primary: true }],
    });
    expect(block.all_stances).toHaveLength(2);
  });
});

// 🔴 THE TITLE, TENSION NAME AND LADDER MUST COME FROM THE SERVED REVISION, not
// the compass_topics text columns. CA_0012 froze those; measured 2026-10-21, 22 of
// 185 citation blocks (4 topics) showed old wording — climate-change titled
// "Climate Change" over a Clean Energy ladder. ADR 0006: the revision is the one
// the ANSWER's season pinned, since an answer is locked to the ladder it was given
// against; with no answer, the context's season pin.
// DE-326: once a quote is stored per season, two published seasons can both hold the same words from the same page.
describe('groupCitationRows — one page quoted in two seasons', () => {
  const row = {
    topic_key: 'k', topic_title: 'T', topic_tension_name: 'T', stance_value: 2, stance_text: 'x', reasoning: 'r',
    source_url: 'https://a.example/p', snippet: 'the same words', verified_at: '2027-01-02', is_primary: true, source_date: null, source_date_precision: null,
  };
  it('shows the same words from the same page once, the first (newest) row', () => {
    const [b] = groupCitationRows([row, { ...row, verified_at: '2026-01-02' }]);
    expect(b.citations.map((c) => c.verified_at)).toEqual(['2027-01-02']);
  });
  it('takes the date from the repeat when the shown row has none', () => {
    const [b] = groupCitationRows([row, { ...row, source_date: '2025-01-01', source_date_precision: 'year' }]);
    expect(b.citations).toHaveLength(1);
    expect(b.citations[0]).toMatchObject({ source_date: '2025-01-01', source_date_precision: 'year' });
  });
  it('keeps other words from that page, the same words from another page, and the same words on another topic', () => {
    const blocks = groupCitationRows([row, { ...row, snippet: 'other words' }, { ...row, source_url: 'https://b.example' }, { ...row, topic_key: 'k2' }]);
    expect(blocks.map((b) => b.citations.length)).toEqual([3, 1]);
  });
});

describe('getPoliticianCitations — wording follows the served revision', () => {
  const citationSql = async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianCitations('p1');
    return (mockQuery.mock.calls[0][0] as string).replace(/--[^\n]*/g, '');
  };

  it('reads no text column from compass_topics', async () => {
    const sql = await citationSql();
    expect(sql).not.toMatch(/ct\.(question_text|short_title|title)\b/);
    expect(sql).toMatch(/COALESCE\(eff\.question_text, eff\.short_title\)\s+AS topic_title/);
    expect(sql).toMatch(/eff\.short_title\s+AS topic_tension_name/);
  });

  it('resolves through the shared servedRevisionLateral, pinned by the answer, else the context season', async () => {
    const sql = await citationSql();
    expect(sql).toContain("e.status IN ('published', 'superseded')");
    expect(sql).toMatch(/WHERE pin\.id = COALESCE\(pa\.topic_revision_id,/);
    expect(sql).toMatch(/shown_sq\.season_id = pc\.season_id AND shown_sq\.topic_id = pce\.topic_id/);
    // after both collapses, so the pin is the one of the season the block shows
    expect(sql.indexOf('WHERE pin.id = COALESCE')).toBeGreaterThan(sql.indexOf(') pc ON true'));
  });

  it('takes stance_text from that same revision, never re-resolving is_current', async () => {
    const sql = await citationSql();
    expect(sql).toMatch(/sr\.topic_revision_id = eff\.id AND sr\.value = pa\.value/);
    expect(sql).not.toMatch(/is_current/);
  });

  it('builds the ladder from each block\'s served revision id, not by topic or is_current', async () => {
    const row = (key: string, rev: string) => ({
      topic_key: key, topic_title: `${key}?`, topic_tension_name: key, stance_value: 1,
      stance_text: 'One', reasoning: 'r', source_url: 'https://a.gov/x', snippet: 's',
      verified_at: '2026-10-01', is_primary: true, served_revision_id: rev,
    });
    mockQuery
      .mockResolvedValueOnce({ rows: [row('climate-change', 'rev-c'), row('abortion', 'rev-a')] })
      .mockResolvedValueOnce({ rows: [
        { topic_revision_id: 'rev-a', value: 1, text: 'A1' },
        { topic_revision_id: 'rev-c', value: 1, text: 'C1' },
        { topic_revision_id: 'rev-c', value: 2, text: 'C2' },
      ] });

    const blocks = await getPoliticianCitations('p1');
    const ladderSql = mockQuery.mock.calls[1][0] as string;
    expect(ladderSql).not.toMatch(/is_current|compass_topics\b/);
    expect(mockQuery.mock.calls[1][1]).toEqual([['rev-c', 'rev-a']]);
    expect(blocks.find(b => b.topic_key === 'climate-change')!.all_stances.map(s => s.text)).toEqual(['C1', 'C2']);
    expect(blocks.find(b => b.topic_key === 'abortion')!.all_stances.map(s => s.text)).toEqual(['A1']);
    // internal only — the response contract is unchanged
    expect(blocks[0]).not.toHaveProperty('served_revision_id');
  });
});

// Stage 5 (spec 2026-10-22 §8): "we researched {name} and found no public stance", or their own words
// "not a position on the scale". A NEW reader, beside getPoliticianAnswers, which stays as it is: its
// consumers treat any returned value as a position.
describe('getResearchStates — Stage 5 research outcomes, newest published season', () => {
  it('collapses to the newest PUBLISHED season per topic', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getResearchStates('p1');
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toContain('inform.topic_research_outcomes');
    expect(sql).toContain(SEASON_IS_PUBLISHED);
    expect(sql).toMatch(/DISTINCT ON \(\s*ro\.topic_id\s*\)/);
    expect(sql).toMatch(/ORDER BY\s+ro\.topic_id,\s*s\.number DESC/);
    expect(mockQuery.mock.calls[0][1]).toEqual(['p1']);
  });

  // The blank filter sits OUTSIDE the collapse, so a newer seat hides an older blank.
  it('filters the outcome AFTER the collapse and carries the counts-blanks marker', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getResearchStates('p1');
    const sql = mockQuery.mock.calls[0][0] as string;
    const collapseEnd = sql.indexOf(') latest');
    const outcomeFilter = sql.search(/latest\.outcome IN \('doesnt-fit', 'no-stance'\)/);
    expect(collapseEnd).toBeGreaterThan(-1);
    expect(outcomeFilter).toBeGreaterThan(collapseEnd);
    expect(sql).toContain('@zero-scope: counts-blanks');
  });

  // The compass shows the person's NEWEST published answer in any season (getPoliticianAnswers). A seat
  // there must hide the research state even when it is OLDER than the outcome (an outcome with no answer
  // row of its own season, e.g. a blank left out of research.csv), or the two reads disagree.
  it('hides a topic the compass seats: the same newest-published-answer collapse, any season', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getResearchStates('p1');
    const sql = mockQuery.mock.calls[0][0] as string;
    const guard = sql.slice(sql.indexOf('NOT EXISTS'));
    expect(guard).toMatch(/DISTINCT ON \(\s*a\.topic_id\s*\)[\s\S]*inform\.politician_answers[\s\S]*ORDER BY\s+a\.topic_id,\s*sa\.number DESC/);
    expect(guard).toMatch(/\)\s*na\s+WHERE\s+na\.value <> 0/);
    expect(guard).not.toMatch(/number >= latest\.season_number/);
  });

  it('attaches each topic\'s passages and returns plain JSON', async () => {
    mockQuery.mockResolvedValue({ rows: [
      { topic_id: 't1', outcome: 'doesnt-fit', researched_on: '2026-10-20', passages: [
        { kind: 'own-words', passage: 'Every voter should vote by mail.', source_url: 'https://x.example/a', source_date: '2026-09-01' },
      ] },
      { topic_id: 't2', outcome: 'no-stance', researched_on: '2026-10-21', passages: null },
    ] });
    const out = await getResearchStates('p1');
    expect(out).toEqual([
      { topic_id: 't1', outcome: 'doesnt-fit', researched_on: '2026-10-20', passages: [
        { kind: 'own-words', passage: 'Every voter should vote by mail.', source_url: 'https://x.example/a', source_date: '2026-09-01' },
      ] },
      { topic_id: 't2', outcome: 'no-stance', researched_on: '2026-10-21', passages: [] },
    ]);
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toContain('inform.own_words_passages');
    expect(sql).toMatch(/w\.season_id = latest\.season_id/);
  });
});

describe('getCandidateResearchStates — via race_candidates.politician_id', () => {
  it('returns [] when the candidate has no politician', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ politician_id: null }] });
    expect(await getCandidateResearchStates('c1')).toEqual([]);
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it('returns [] for an unknown candidate', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    expect(await getCandidateResearchStates('c1')).toEqual([]);
  });

  it('reads the politician\'s research states', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ politician_id: 'p9' }] })
      .mockResolvedValueOnce({ rows: [{ topic_id: 't1', outcome: 'no-stance', researched_on: '2026-10-21', passages: [] }] });
    expect(await getCandidateResearchStates('c1')).toEqual([{ topic_id: 't1', outcome: 'no-stance', researched_on: '2026-10-21', passages: [] }]);
    expect(mockQuery.mock.calls[1][1]).toEqual(['p9']);
  });
});

// CA_0322 lands by hand after the early check; the route ships first. Until the table exists the read is
// empty, not a 500 on every profile.
describe('getResearchStates before CA_0322 is applied', () => {
  it('returns [] when the outcomes table does not exist yet (42P01)', async () => {
    mockQuery.mockRejectedValueOnce(Object.assign(new Error('relation "inform.topic_research_outcomes" does not exist'), { code: '42P01' }));
    expect(await getResearchStates('p1')).toEqual([]);
  });
  it('still throws any other error', async () => {
    mockQuery.mockRejectedValueOnce(Object.assign(new Error('boom'), { code: '57014' }));
    await expect(getResearchStates('p1')).rejects.toThrow('boom');
  });
});

// CA_0337: voters see the passage with party labels bracketed out (RULINGS.md "Party labels never reach a reader").
describe('getResearchStates and shown_text (CA_0337)', () => {
  it('serves shown_text when there is one, else the exact words', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    await getResearchStates('p1');
    const sql = mockQuery.mock.calls.at(-1)![0] as string;
    expect(sql).toContain("'passage', COALESCE(w.shown_text, w.passage)");
  });
  it('before CA_0337 is applied, falls back to the exact words on that missing column only', async () => {
    mockQuery
      .mockRejectedValueOnce(Object.assign(new Error('column w.shown_text does not exist'), { code: '42703' }))
      .mockResolvedValueOnce({ rows: [] });
    expect(await getResearchStates('p1')).toEqual([]);
    const sql = mockQuery.mock.calls.at(-1)![0] as string;
    expect(sql).toContain("'passage', w.passage,");
    expect(sql).not.toContain('shown_text');
  });
  it('does not mask another missing column', async () => {
    mockQuery.mockRejectedValueOnce(Object.assign(new Error('column w.other does not exist'), { code: '42703' }));
    await expect(getResearchStates('p1')).rejects.toThrow('w.other');
  });
});

// CC_0349: the Path B analogue of compass_responses_effective. Path A (an empowered
// candidate's own answers) has always dropped answers whose rung the live ladder
// invalidated — "it would read as a position the candidate never took". The ~33,000
// RESEARCHED answers had no such guard. These pin which reads got it and which
// deliberately did not, because a build and a screenshot both pass either way.
describe('CC_0349 — researched answers whose rung was invalidated are not displayed', () => {
  const EFFECTIVE = 'inform.politician_answers_effective';

  it('getPoliticianAnswers reads the effective view, not the base table', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianAnswers('p1');
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toContain(EFFECTIVE);
    // The base table must not be what a displayed value comes from.
    expect(sql).not.toMatch(/FROM inform\.politician_answers\s/);
    // The view is a filter, not a replacement for the season collapse.
    expect(sql).toContain(SEASON_IS_PUBLISHED);
  });

  it('compareWithPoliticians scores against the effective view', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await compareWithPoliticians('u1', ['p1']);
    const sql = mockQuery.mock.calls.map(c => c[0] as string).find(s => s.includes('essentials.politicians ep'));
    expect(sql).toBeDefined();
    expect(sql!).toContain(EFFECTIVE);
  });

  it('getPoliticianCitations pairs reasoning with an effective value', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianCitations('p1');
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toContain(EFFECTIVE);
  });

  // The other half of the rule: "did we research this person" is a different
  // question from "what rung do they show at". An invalidated answer is still
  // research that happened, so hiding it from these would overstate the gap.
  it('getResearchStates still reads the BASE table', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getResearchStates('p1');
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).not.toContain(EFFECTIVE);
  });

  // A blank suppresses by being value 0 in a newer season. Reading that guard
  // through a filtered view could let a hidden row stop suppressing.
  it('the blank-suppression guards still read the BASE table', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getPoliticianContextAll('p1');
    const sql = mockQuery.mock.calls.map(c => c[0] as string).find(s => s.includes('a.value = 0'));
    expect(sql).toBeDefined();
    expect(sql!).toMatch(/FROM inform\.politician_answers\s/);
  });
});
