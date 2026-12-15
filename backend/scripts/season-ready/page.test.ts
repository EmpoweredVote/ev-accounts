/** season:ready, the approval page (spec §9.1): SEASON.md and one page per topic. */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { evaluateSeason } from './topics.js';
import { writePages } from './page.js';
import { applied, batch, code, decision, earlyCheck, item, put, queue, report, REV, SEASON, snapTopic, tempRoot } from './testkit.js';

function season(research: string, items = [] as ReturnType<typeof item>[]) {
  decision(research, 'kept', 'keep', { audit: { revision_id: REV(1), line: 'seat rate 80%' } });
  queue(research, 'kept', ['ks']);
  batch(research, 'kept', 'ks-01', { names: { p1: 'Jane Example' } });
  report(research, 'kept');
  code(research, 'kept', 'p1', { reasoning: "Yea on HB 1: 'shall be recognized'" });
  decision(research, 'changed', 'change');
  applied(research, 'changed', REV(2));
  queue(research, 'changed', ['ks']);
  batch(research, 'changed', 'ks-01');
  earlyCheck(research, 'changed', 'ks', 'Continue');
  report(research, 'changed');
  const q = join(research, 's3-prep-changed', 'stage5', 'bill-readers', 'KS-HB-1');
  put(join(q, 'reader-1.json'), JSON.stringify({ bill: 'KS-HB-1', answer: 'rung 4', quote: 'first quote', rulings: [] }));
  put(join(q, 'reader-2.json'), JSON.stringify({ bill: 'KS-HB-1', answer: 'rung 4', quote: 'second quote', rulings: [] }));
  put(join(research, 's3-prep-changed', 'stage5', 'bill-table-ks.json'), JSON.stringify({ bills: {
    'KS-HB-1': { rung: 4, settled_by: 'readers', answered: 'readers agree: rung 4', quotes: q },
  } }));
  decision(research, 'gone', 'retire');
  return evaluateSeason({
    researchRoot: research, season: SEASON, items, ownWordsRuling: join(research, 'none.md'), scorecard: null,
    snapshot: { season_id: SEASON.id, topics: [snapTopic('changed', 2, REV(2)), snapTopic('kept', 1, REV(1))] },
  });
}

describe('the approval page', () => {
  it('writes SEASON.md and one page per topic, and lists kept topics apart from changed ones', () => {
    const r = tempRoot();
    const s = season(r.research);
    const w = writePages(s, r.out);
    const page = readFileSync(join(r.out, 'SEASON.md'), 'utf8');
    expect(w.season).toBe(join(r.out, 'SEASON.md'));
    expect(existsSync(join(r.out, 'topics', 'kept.md'))).toBe(true);
    expect(existsSync(join(r.out, 'topics', 'changed.md'))).toBe(true);
    const kept = page.slice(page.indexOf('### Kept'), page.indexOf('### Changed'));
    expect(kept).toMatch(/kept/);
    expect(kept).not.toMatch(/\bchanged\b.*ready/);
    expect(page.slice(page.indexOf('### Changed'))).toMatch(/changed/);
    expect(page).toMatch(/### Retired[\s\S]*gone/);
    expect(page).toMatch(/Kept 1 · changed 1 · added 0 · retired 1/);
  });

  it('a topic key with a slash is one file, not a folder', () => {
    const r = tempRoot();
    const s = season(r.research);
    s.topics.push({ ...s.topics[0], key: 'medicare/aid' });
    writePages(s, r.out);
    expect(existsSync(join(r.out, 'topics', 'medicare_aid.md'))).toBe(true);
    expect(existsSync(join(r.out, 'topics', 'medicare'))).toBe(false);
  });

  it('lists the draft-read checks under "checks you confirm by eye", by exact command, and does not gate on them', () => {
    const r = tempRoot();
    writePages(season(r.research), r.out);
    const page = readFileSync(join(r.out, 'SEASON.md'), 'utf8');
    const eye = page.slice(page.indexOf('## Checks you confirm by eye'));
    expect(eye).toMatch(/does \*\*not\*\* gate on them/);
    expect(eye).toContain('`npm run check:answer-seasons --prefix backend`');
    expect(eye).toContain('`npm test --prefix backend -- src/lib/draftSeasonWrites.test.ts`');
  });

  it('shows the full report\'s recommendation, "no new people" for an empty keep queue, and who removed an unpinned topic', () => {
    const r = tempRoot();
    const s = season(r.research);
    put(join(r.research, 's3-prep-changed', 'stage5', 'report.md'), "Doesn't fit is 1 of 50 people with on-topic evidence (2.0%).\n\n**Recommendation:** ship the rungs as they are.\n");
    decision(r.research, 'dropped', 'keep');
    decision(r.research, 'quiet', 'keep', { audit: { revision_id: REV(1) } });
    queue(r.research, 'quiet', []);
    const input = { ...s.input, snapshot: { ...s.input.snapshot, topics: [...s.input.snapshot.topics, snapTopic('quiet', 9, REV(1), {}, {})] } };
    writePages(evaluateSeason(input), r.out);
    expect(readFileSync(join(r.out, 'topics', 'changed.md'), 'utf8')).toMatch(/recommendation: ship the rungs as they are\./);
    expect(readFileSync(join(r.out, 'topics', 'quiet.md'), 'utf8')).toMatch(/no new people \(queue empty\): .*0 outcomes and 0 review rows; roster/);
    expect(readFileSync(join(r.out, 'topics', 'kept.md'), 'utf8')).not.toMatch(/no new people/);
    expect(readFileSync(join(r.out, 'SEASON.md'), 'utf8')).toMatch(/dropped: a keep decision, and no pin in the draft season · removed by: not recorded/);
  });

  it('lists every reader-settled bill with each reader\'s quote, on the topic page and the season page', () => {
    const r = tempRoot();
    writePages(season(r.research), r.out);
    const tp = readFileSync(join(r.out, 'topics', 'changed.md'), 'utf8');
    expect(tp).toMatch(/KS-HB-1/);
    expect(tp).toMatch(/first quote/);
    expect(tp).toMatch(/second quote/);
    expect(readFileSync(join(r.out, 'SEASON.md'), 'utf8')).toMatch(/Bills the readers decided[\s\S]*KS-HB-1/);
  });

  it('names come only from files under the research root', () => {
    const r = tempRoot();
    writePages(season(r.research), r.out);
    const tp = readFileSync(join(r.out, 'topics', 'kept.md'), 'utf8');
    expect(tp).toMatch(/Jane Example/);
    // a seat with no name in the research root is shown by id, never by a guessed name
    const r2 = tempRoot();
    const s2 = season(r2.research);
    put(join(r2.research, 's3-prep-kept', 'stage5', 'write', 'ks-01', 'politicians.json'), '[]');
    writePages(evaluateSeason(s2.input), r2.out);
    expect(readFileSync(join(r2.out, 'topics', 'kept.md'), 'utf8')).not.toMatch(/Jane Example/);
  });

  it('writes the seed before the draw, states the method, and draws the same seats on a re-run', () => {
    const r = tempRoot();
    const s = season(r.research);
    writePages(s, r.out);
    const seed = readFileSync(join(r.out, 'topics', 'kept.sample-seed.txt'), 'utf8').trim();
    const tp = readFileSync(join(r.out, 'topics', 'kept.md'), 'utf8');
    expect(tp).toContain(seed);
    expect(tp).toMatch(/sha256\(seed \+ id\)/);
    writePages(s, r.out);
    expect(readFileSync(join(r.out, 'topics', 'kept.md'), 'utf8')).toBe(tp);
  });

  it('shows why a topic is not ready and marks each open item "blocks" or "stays blank this season"', () => {
    const r = tempRoot();
    const s = season(r.research, [item('proposal.kept.x', { blocks: 'topic' }), item('one-person.kept.y')]);
    writePages(s, r.out);
    const page = readFileSync(join(r.out, 'SEASON.md'), 'utf8');
    expect(page).toMatch(/\*\*Not ready\.\*\*/);
    expect(page).toMatch(/kept: not ready[\s\S]*proposal\.kept\.x/);
    // §9.0 Q2: the page never proposes taking a not-ready topic out of the season
    expect(page).not.toMatch(/remove (it|the topic|this topic)|season-composition/i);
    const tp = readFileSync(join(r.out, 'topics', 'kept.md'), 'utf8');
    expect(tp).toMatch(/proposal\.kept\.x · blocks/);
    expect(tp).toMatch(/one-person\.kept\.y · stays blank this season/);
  });
});
