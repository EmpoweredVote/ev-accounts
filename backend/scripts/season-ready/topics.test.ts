/** season:ready, per-topic readiness from files (spec 2026-12-12 §9.2 items 0–5). */
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { utimesSync } from 'node:fs';
import { auditOk, evaluateSeason, readScorecard, recommendationOf, topicReadiness } from './topics.js';
import { applied, batch, code, decision, earlyCheck, item, put, queue, report, REV, SEASON, snapTopic, tempRoot } from './testkit.js';

const OWN_WORDS = (topics: string[]) =>
  `---\nid: stage5.own-words-hold\nstatus: active\n---\n- **Ruling:** hold.\n` + topics.map((t) => `- **Retired for \`${t}\`** (date): ok.\n`).join('');

function keptTopic(research: string, key: string) {
  decision(research, key, 'keep', { audit: { revision_id: REV(1), line: 'seat rate 80%, blanks clear' } });
  queue(research, key, ['ks']);
  batch(research, key, 'ks-01');
  report(research, key);
}

function changedTopic(research: string, key: string, rev = REV(2)) {
  decision(research, key, 'change');
  applied(research, key, rev);
  queue(research, key, ['ks']);
  batch(research, key, 'ks-01');
}

const T0 = 1_800_000_000; // seconds
const at = (p: string, t: number) => utimesSync(p, t, t);

const ctx = (research: string, items = [] as ReturnType<typeof item>[]) => ({
  researchRoot: research, season: SEASON, items, ownWordsRuling: join(research, 'own-words.md'),
});

describe('topic readiness (§9.2)', () => {
  it('a kept topic with a new-people run and no early check is ready', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    const t = topicReadiness(snapTopic('aa', 1, REV(1)), ctx(r.research));
    expect(t.reasons).toEqual([]);
    expect(t.ready).toBe(true);
    expect(t.decision?.decision).toBe('keep');
    expect(t.facts.doesntFitShare).toBe('14.0%');
  });

  it('a changed topic without an early check is not ready', () => {
    const r = tempRoot();
    changedTopic(r.research, 'bb');
    report(r.research, 'bb');
    const t = topicReadiness(snapTopic('bb', 2, REV(2)), ctx(r.research));
    expect(t.ready).toBe(false);
    expect(t.reasons.join('\n')).toMatch(/early check/);
  });

  it('a changed topic with a passed early check and its full report is ready', () => {
    const r = tempRoot();
    changedTopic(r.research, 'bb');
    earlyCheck(r.research, 'bb', 'ks', 'Continue');
    report(r.research, 'bb');
    const t = topicReadiness(snapTopic('bb', 2, REV(2)), ctx(r.research));
    expect(t.reasons).toEqual([]);
  });

  it('a changed topic whose pin is not the applied Stage 4 revision is not ready', () => {
    const r = tempRoot();
    changedTopic(r.research, 'bb', REV(2));
    earlyCheck(r.research, 'bb', 'ks', 'Continue');
    report(r.research, 'bb');
    const t = topicReadiness(snapTopic('bb', 2, REV(1)), ctx(r.research));
    expect(t.reasons.join('\n')).toMatch(/pin/);
  });

  it('an open `blocks: topic` item makes it not ready; a `blocks: none` item does not', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    const none = topicReadiness(snapTopic('aa', 1), ctx(r.research, [item('row-held.aa.ks.x', { unit: 'ks' })]));
    expect(none.ready).toBe(true);
    const t = topicReadiness(snapTopic('aa', 1), ctx(r.research, [item('proposal.aa.x', { blocks: 'topic' })]));
    expect(t.ready).toBe(false);
    expect(t.reasons.join('\n')).toMatch(/proposal\.aa\.x/);
    const all = topicReadiness(snapTopic('aa', 1), ctx(r.research, [item('proposal.all.y', { topic: 'all', blocks: 'topic' })]));
    expect(all.ready).toBe(false);
  });

  it('a retired topic is ignored', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    decision(r.research, 'cc', 'retire');
    const s = evaluateSeason({ ...ctx(r.research), snapshot: { season_id: SEASON.id, topics: [snapTopic('aa', 1)] }, scorecard: null });
    expect(s.topics.map((t) => t.key)).toEqual(['aa']);
    expect(s.retired.map((t) => t.key)).toEqual(['cc']);
    expect(s.topics.every((t) => t.ready)).toBe(true);
  });

  it('a retired topic still pinned in the draft season is not ready', () => {
    const r = tempRoot();
    decision(r.research, 'cc', 'retire');
    const t = topicReadiness(snapTopic('cc', 3), ctx(r.research));
    expect(t.ready).toBe(false);
    expect(t.reasons.join('\n')).toMatch(/retired/);
  });

  it('a topic with no answered decision is not ready', () => {
    const r = tempRoot();
    const t = topicReadiness(snapTopic('dd', 4), ctx(r.research));
    expect(t.reasons[0]).toMatch(/no season-3-decision\.json/);
    decision(r.research, 'dd', 'keep', { by: 'a runner' });
    expect(topicReadiness(snapTopic('dd', 4), ctx(r.research)).reasons.join('\n')).toMatch(/Chris/);
  });

  it('a queue unit not written is not ready unless a non-blocking item holds it', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    queue(r.research, 'aa', ['ks', 'mo', 'tn']);
    batch(r.research, 'aa', 'tn-01');
    const t = topicReadiness(snapTopic('aa', 1), ctx(r.research));
    expect(t.reasons).toEqual(['2. mo: no batch written in this season']);
    const held = topicReadiness(snapTopic('aa', 1), ctx(r.research, [item('fault.aa.mo.x', { unit: 'mo' })]));
    expect(held.reasons).toEqual([]);
    expect(held.facts.units.find((u) => u.unit === 'mo')?.status).toMatch(/held by fault\.aa\.mo\.x/);
    const blocking = topicReadiness(snapTopic('aa', 1), ctx(r.research, [item('batch-held.aa.mo.x', { unit: 'mo', blocks: 'batch' })]));
    expect(blocking.reasons.join('\n')).toMatch(/mo: no batch written/);
  });

  it('approval is read from the review rows: a batch with no approval file is shown, and pending rows gate', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    batch(r.research, 'aa', 'ks-02', { approved: false });
    const ok = topicReadiness(snapTopic('aa', 1, REV(1), {}, { resolved: 3 }), ctx(r.research));
    expect(ok.reasons).toEqual([]);
    expect(ok.facts.units[0].status).toMatch(/no approval file in ks-02/);
    const pending = topicReadiness(snapTopic('aa', 1, REV(1), {}, { pending: 3 }), ctx(r.research));
    expect(pending.reasons.join('\n')).toMatch(/3 pending review row/);
  });

  it('a batch of another season does not count as written', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    queue(r.research, 'aa', ['mo']);
    batch(r.research, 'aa', 'mo-01', { season: '99999999-9999-4999-8999-999999999999' });
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons.join('\n')).toMatch(/mo: no batch written/);
  });

  it('a kept topic whose doesn\'t-fit share is over the bar reopens its decision', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    report(r.research, 'aa', 40, 164);
    const t = topicReadiness(snapTopic('aa', 1), ctx(r.research));
    expect(t.reasons.join('\n')).toMatch(/over the early check's bar/);
  });

  it('a kept topic whose pin is not the one the audit measured is not ready', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    expect(topicReadiness(snapTopic('aa', 1, REV(7)), ctx(r.research)).reasons.join('\n')).toMatch(/audit measured/);
  });

  it('pending review rows not covered by row-held items make it not ready', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    const t = topicReadiness(snapTopic('aa', 1, REV(1), {}, { pending: 2, resolved: 4 }), ctx(r.research, [
      item('row-held.aa.ks.ks-01-p1', { unit: 'ks', people: ['p1'] }),
    ]));
    expect(t.reasons.join('\n')).toMatch(/2 pending review row\(s\).*1 row-held/);
    const ok = topicReadiness(snapTopic('aa', 1, REV(1), {}, { pending: 2 }), ctx(r.research, [
      item('row-held.aa.ks.ks-01-p1', { unit: 'ks', people: ['p1'] }),
      item('row-held.aa.ks.ks-01-pending', { unit: 'ks', what: 'ks-01: the read-back counts 1 more pending review row(s) than approve.txt explains' }),
    ]));
    expect(ok.reasons).toEqual([]);
  });

  it('an empty publish-report.json in a written batch is not ready (final review 2026-12-15)', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    batch(r.research, 'aa', 'ks-01', { publish: [] });
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons.join('\n')).toMatch(/publish-report\.json is an empty list/);
  });

  it('a failed audit or a seat with no verified source in a written batch is not ready', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    batch(r.research, 'aa', 'ks-01', { audit: 'FAIL: row 3 cites nothing\n' });
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons.join('\n')).toMatch(/audit/);
    batch(r.research, 'aa', 'ks-01', { publish: [{ value: 4, verified_sources: [] }] });
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons.join('\n')).toMatch(/verified source/);
  });

  it('a fresh audit-check.txt (newer than every write, with its OK line) replaces the per-batch audit files', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    const b = batch(r.research, 'aa', 'ks-01', { audit: 'FAIL: 5 of 19 row(s) seat a chair on reasoning that names nothing.\n' });
    const a = join(r.research, 's3-prep-aa', 'stage5', 'audit-check.txt');
    put(a, 'OK: all 32 valued row(s) name an instrument, act or vote.\n');
    at(join(b, 'stage5-write-apply.txt'), T0);
    at(a, T0 + 60);
    const t = topicReadiness(snapTopic('aa', 1), ctx(r.research));
    expect(t.reasons).toEqual([]);
    expect(t.facts.audit).toMatch(/passes/);
    put(a, 'OK: all 30 valued row(s)\nFAIL: 2 of 32 row(s) seat a chair on reasoning that names nothing.\n');
    at(a, T0 + 60);
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons.join('\n')).toMatch(/audit-check\.txt has a FAIL or ERROR/);
  });

  it('a stale audit-check.txt (older than a write) is not used: the per-batch audit files are read', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    const b = batch(r.research, 'aa', 'ks-01', { audit: 'FAIL: 5 of 19 row(s) seat a chair on reasoning that names nothing.\n' });
    const a = join(r.research, 's3-prep-aa', 'stage5', 'audit-check.txt');
    put(a, 'OK: all 32 valued row(s) name an instrument, act or vote.\n');
    at(a, T0);
    at(join(b, 'stage5-write-apply.txt'), T0 + 60);
    const t = topicReadiness(snapTopic('aa', 1), ctx(r.research));
    expect(t.reasons.join('\n')).toMatch(/ks-01: audit-output\.txt/);
    expect(t.facts.audit).toMatch(/older than a write/);
    // stale, and the per-batch file passes: ready
    batch(r.research, 'aa', 'ks-01');
    at(join(b, 'stage5-write-apply.txt'), T0 + 60);
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons).toEqual([]);
  });

  it('an audit output fails on FAIL or ERROR anywhere, and needs its OK line', () => {
    expect(auditOk('OK: all 3 valued row(s)\n')).toBe(true);
    expect(auditOk('OK: all 3 valued row(s)\n  something FAILED to load\n')).toBe(false);
    expect(auditOk('OK: all 3 valued row(s)\nERROR: connection refused\n')).toBe(false);
    expect(auditOk('OK: all 0 valued row(s)\n')).toBe(false);
    expect(auditOk('3 rows checked\n')).toBe(false);
    expect(auditOk(null)).toBe(false);
  });

  it('add: the pin must be the applied Stage 4 revision, and the early check and full report must exist', () => {
    const r = tempRoot();
    decision(r.research, 'nw', 'add');
    queue(r.research, 'nw', ['ks']);
    batch(r.research, 'nw', 'ks-01');
    const none = topicReadiness(snapTopic('nw', 5, REV(3)), ctx(r.research)).reasons.join('\n');
    expect(none).toMatch(/1\. add: no Stage 4 file records an APPLIED revision/);
    expect(none).toMatch(/3\. add: the early check has not passed/);
    expect(none).toMatch(/3\. add: the full report/);
    applied(r.research, 'nw', REV(3));
    earlyCheck(r.research, 'nw', 'ks', 'Continue');
    report(r.research, 'nw');
    expect(topicReadiness(snapTopic('nw', 5, REV(3)), ctx(r.research)).reasons).toEqual([]);
    expect(topicReadiness(snapTopic('nw', 5, REV(1)), ctx(r.research)).reasons.join('\n')).toMatch(/1\. add: the draft season pins/);
  });

  it('change with a passed early check but no report.md is not ready', () => {
    const r = tempRoot();
    changedTopic(r.research, 'bb');
    earlyCheck(r.research, 'bb', 'ks', 'Continue');
    const t = topicReadiness(snapTopic('bb', 2, REV(2)), ctx(r.research));
    expect(t.reasons).toEqual(['3. change: the full report (stage5/report.md) is not written']);
  });

  it('keep with an empty queue file has no new people: items 2, 3 and the audit pass', () => {
    const r = tempRoot();
    decision(r.research, 'kk', 'keep', { audit: { revision_id: REV(1) } });
    queue(r.research, 'kk', []);
    const t = topicReadiness(snapTopic('kk', 6, REV(1), {}, {}), ctx(r.research));
    expect(t.reasons).toEqual([]);
    expect(t.facts.noNewPeople).toBe(true);
    // a missing queue file still fails
    const r2 = tempRoot();
    decision(r2.research, 'kk', 'keep', { audit: { revision_id: REV(1) } });
    expect(topicReadiness(snapTopic('kk', 6, REV(1), {}, {}), ctx(r2.research)).reasons.join('\n')).toMatch(/2\. no Stage 5 queue/);
    // a changed topic with an empty queue is not "no new people"
    const r3 = tempRoot();
    changedTopic(r3.research, 'cc');
    queue(r3.research, 'cc', []);
    expect(topicReadiness(snapTopic('cc', 7, REV(2)), ctx(r3.research)).reasons.join('\n')).toMatch(/2\. the Stage 5 queue lists no unit/);
  });

  it('"no new people" needs every sign to agree: header-only queue, no written batch, no draft rows', () => {
    const kk = (research: string) => decision(research, 'kk', 'keep', { audit: { revision_id: REV(1) } });
    const zero = () => snapTopic('kk', 6, REV(1), {}, {});
    // emptied file without its header: does not parse, not ready
    const a = tempRoot(); kk(a.research);
    put(join(a.research, 's3-prep-kk', 'stage5', 'STATE-QUEUE.md'), '# State queue\n\n(placeholder)\n');
    const ta = topicReadiness(zero(), ctx(a.research));
    expect(ta.facts.noNewPeople).toBe(false);
    expect(ta.reasons.join('\n')).toMatch(/does not parse: no `\| Order \| State \| xx \|` header row/);
    // header only, but a batch of this season is written
    const b = tempRoot(); kk(b.research); queue(b.research, 'kk', []); batch(b.research, 'kk', 'ks-01');
    const tb = topicReadiness(zero(), ctx(b.research));
    expect(tb.facts.noNewPeople).toBe(false);
    expect(tb.ready).toBe(false);
    expect(tb.reasons.join('\n')).toMatch(/lists no unit, but the topic has written batches or draft-season rows/);
    // header only, but the draft season holds outcomes for the topic
    const c = tempRoot(); kk(c.research); queue(c.research, 'kk', []);
    const tc = topicReadiness(snapTopic('kk', 6, REV(1), { seated: 4 }, {}), ctx(c.research));
    expect(tc.facts.noNewPeople).toBe(false);
    expect(tc.ready).toBe(false);
    // ...or review rows
    expect(topicReadiness(snapTopic('kk', 6, REV(1), {}, { resolved: 1 }), ctx(c.research)).ready).toBe(false);
    // header only and nothing else: ready, and the page facts say why
    const d = tempRoot(); kk(d.research); queue(d.research, 'kk', []);
    const td = topicReadiness(zero(), ctx(d.research));
    expect(td.reasons).toEqual([]);
    expect(td.facts.noNewPeople).toBe(true);
    expect(td.facts.noNewPeopleWhy).toMatch(/0 outcomes and 0 review rows; roster/);
  });

  it('a decision with empty words fails item 0', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    decision(r.research, 'aa', 'keep', { words: '  ' });
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons.join('\n')).toMatch(/0\. season-3-decision\.json: Chris's words are empty/);
  });

  it('reads the recommendation line of the full report', () => {
    expect(recommendationOf('# r\n\n**Recommendation:** ship the rungs as they are.\n')).toBe('ship the rungs as they are.');
    expect(recommendationOf('# r\nno such line\n')).toBe(null);
  });

  it('reads the blind check from the own-words ruling, not from blind-check/result.md', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    put(join(r.research, 's3-prep-aa', 'stage5', 'blind-check', 'result.md'), 'FAILED run 2\n');
    put(join(r.research, 'own-words.md'), OWN_WORDS(['aa']));
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).facts.blindCheck).toBe('passed');
    put(join(r.research, 'own-words.md'), OWN_WORDS(['zz']));
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).facts.blindCheck).toBe('hold still on');
  });

  it('lists reader-settled bills with each reader\'s quote', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    const q = join(r.research, 's3-prep-aa', 'stage5', 'bill-readers', 'KS-HB-1');
    put(join(q, 'reader-1.json'), JSON.stringify({ bill: 'KS-HB-1', answer: 'rung 4', quote: 'shall be recognized', rulings: [] }));
    put(join(q, 'reader-2.json'), JSON.stringify({ bill: 'KS-HB-1', answer: 'rung 4', quote: 'issued by another jurisdiction', rulings: [] }));
    put(join(r.research, 's3-prep-aa', 'stage5', 'bill-table-ks.json'), JSON.stringify({ topic_key: 'aa', bills: {
      'KS-HB-1': { rung: 4, settled_by: 'readers', answered: 'readers agree: rung 4', quotes: q },
      'KS-HB-2': { rung: 2, settled_by: 'Chris Andrews', answered: 'his words' },
    } }));
    put(join(r.research, 's3-prep-aa', 'stage5', 'bill-table-ks.json.bak-old'), '{"bills": {"KS-HB-9": {"settled_by": "readers"}}}');
    const t = topicReadiness(snapTopic('aa', 1), ctx(r.research));
    expect(t.facts.readerBills.map((b) => b.bill)).toEqual(['KS-HB-1']);
    expect(t.facts.readerBills[0].quotes).toEqual(['shall be recognized', 'issued by another jurisdiction']);
  });

  it('seats for the sample are this season\'s seated codes only', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    code(r.research, 'aa', 'p1');
    code(r.research, 'aa', 'p2', { outcome: 'doesnt-fit', value: '0' });
    code(r.research, 'aa', 'p3', { season: '99999999-9999-4999-8999-999999999999' });
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).facts.seats.map((s) => s.id)).toEqual(['p1']);
  });
});

describe('readScorecard: Chris\'s items (final review 2026-12-15)', () => {
  it('counts each proposal once across runs and adds the proposals to the questions', () => {
    const r = tempRoot(); const f = join(r.research, 'sc.tsv');
    put(f, ['date\ttopic\tquestions\tproposal_ids\twaits_5min\tweighted_units\thours',
      '2026-12-01\taa\t2\tp.one,p.two\t0\t1\t1', '2026-12-02\taa\t1\tp.two\t0\t1\t1', '2026-12-03\tbb\t0\t\t0\t1\t1'].join('\n') + '\n');
    const s = readScorecard(f)!;
    expect(s.questions).toBe(3);
    expect(s.proposals).toBe(2);   // p.two is in two rows (raised in one run, answered in the next)
    expect(s.chrisItems).toBe(5);
  });
});
