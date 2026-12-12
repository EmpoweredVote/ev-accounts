/** season:ready, per-topic readiness from files (spec 2026-12-12 §9.2 items 0–5). */
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { evaluateSeason, topicReadiness } from './topics.js';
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

  it('a failed audit or a seat with no verified source in a written batch is not ready', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    batch(r.research, 'aa', 'ks-01', { audit: 'FAIL: row 3 cites nothing\n' });
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons.join('\n')).toMatch(/audit/);
    batch(r.research, 'aa', 'ks-01', { publish: [{ value: 4, verified_sources: [] }] });
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons.join('\n')).toMatch(/verified source/);
  });

  it('a topic-wide audit-check.txt replaces the per-batch audit files, both ways', () => {
    const r = tempRoot();
    keptTopic(r.research, 'aa');
    batch(r.research, 'aa', 'ks-01', { audit: 'FAIL: 5 of 19 row(s) seat a chair on reasoning that names nothing.\n' });
    const a = join(r.research, 's3-prep-aa', 'stage5', 'audit-check.txt');
    put(a, 'OK: all 32 valued row(s) name an instrument, act or vote.\n');
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons).toEqual([]);
    put(a, 'OK: all 30 valued row(s)\nFAIL: 2 of 32 row(s) seat a chair on reasoning that names nothing.\n');
    expect(topicReadiness(snapTopic('aa', 1), ctx(r.research)).reasons.join('\n')).toMatch(/audit-check\.txt/);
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
