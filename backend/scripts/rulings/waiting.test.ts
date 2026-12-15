/** `npm run waiting`: one list of what waits on Chris, read from waiting.jsonl, open proposals and one-person groups. */
import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collect, runWaiting } from './waiting.js';

const NOW = new Date('2026-12-12T12:00:00Z');

/** A research root in a temp folder: never the real ~/Documents/GitHub/.planning/research. */
function root() {
  const base = mkdtempSync(join(tmpdir(), 'waiting-'));
  const research = join(base, 'research');
  const repoRoot = join(base, 'repo-rulings');
  mkdirSync(join(research, 's3-prep-aa', 'stage5'), { recursive: true });
  mkdirSync(join(research, 's3-prep-bb'), { recursive: true });
  mkdirSync(repoRoot, { recursive: true });
  return { research, repoRoot };
}

const item = (id: string, over: Record<string, unknown> = {}) =>
  JSON.stringify({
    id, kind: id.split('.')[0], topic: id.split('.')[1], unit: 'xx', blocks: 'none', what: `what ${id}`, answer_with: `answer ${id}`,
    people: [], bills: [], at: '2026-12-10T12:00:00Z', closed: null, ...over,
  });

function list(dir: string, lines: string[]) {
  writeFileSync(join(dir, 'waiting.jsonl'), lines.join('\n') + '\n');
}

const proposal = (id: string, kind: string, topic: string, namesPeople: boolean, question: string) =>
  `---\nid: ${id}\ntitle: ${id}\nquestion: ${question}\nkind: ${kind}\nsection: ''\norder: 0\nscope:\n  topics:\n    - ${topic}\nroles: []\n` +
  `names_instruments: false\nnames_people: ${namesPeople}\nstatus: proposed\nproposal:\n  readings:\n    - 'A: x'\n  recommend: A\n  cost: none\n  searched: find x\n  nearest: []\n---\n- **Question:** ${question}\n`;

function args(r: { research: string; repoRoot: string }, ...more: string[]) {
  return ['--research-root', r.research, '--repo-root', r.repoRoot, ...more];
}

function run(argv: string[]) {
  let out = '';
  const code = runWaiting(argv, (s) => { out += s; }, NOW);
  return { code, out };
}

describe('npm run waiting', () => {
  it('lists blocking items first within each topic, with id, age, what it blocks and the answer command', () => {
    const r = root();
    list(join(r.research, 's3-prep-aa'), [
      item('row-held.aa.xx.r1', { at: '2026-12-01T12:00:00Z' }),
      item('batch-held.aa.xx.xx-01', { blocks: 'batch', at: '2026-12-11T12:00:00Z' }),
      item('question.aa.xx.q1', { blocks: 'leg', at: '2026-12-09T12:00:00Z' }),
    ]);
    list(join(r.research, 's3-prep-bb'), [item('fault.bb.all.f1', { blocks: 'step', unit: null })]);
    const { code, out } = run(args(r));
    expect(code).toBe(0);
    const aa = out.slice(out.indexOf('## aa'), out.indexOf('## bb'));
    const at = (id: string) => aa.indexOf(id);
    expect(at('batch-held.aa.xx.xx-01')).toBeGreaterThan(-1);
    expect(at('question.aa.xx.q1')).toBeLessThan(at('row-held.aa.xx.r1'));
    expect(at('batch-held.aa.xx.xx-01')).toBeLessThan(at('row-held.aa.xx.r1'));
    const line = aa.split('\n').find((l) => l.includes('row-held.aa.xx.r1'))!;
    expect(line).toContain('11 d');
    expect(line).toContain('blocks none');
    expect(line).toContain('answer row-held.aa.xx.r1');
    expect(aa.split('\n').find((l) => l.includes('batch-held.aa.xx.xx-01'))).toContain('blocks batch');
    expect(out).toContain('## bb');
    expect(out).toMatch(/2 blocking/);
  });

  it('hides an item whose last line is closed, and shows one opened again', () => {
    const r = root();
    const closed = { at: '2026-12-11T00:00:00Z', by: 'Chris Andrews', how: 'fixed' };
    list(join(r.research, 's3-prep-aa'), [
      item('fault.aa.xx.f1'), item('fault.aa.xx.f1', { closed }),
      item('fault.aa.xx.f2'), item('fault.aa.xx.f2', { closed }), item('fault.aa.xx.f2'),
    ]);
    const { out } = run(args(r));
    expect(out).not.toContain('fault.aa.xx.f1');
    expect(out).toContain('fault.aa.xx.f2');
    expect(collect({ researchRoot: r.research, repoRoot: r.repoRoot, now: NOW }).items.map((i) => i.id)).toEqual(['fault.aa.xx.f2']);
  });

  it('merges open proposals and one-person groups, by person id, and never prints a question that names a person', () => {
    const r = root();
    const local = join(r.research, 'rulings-local', 'proposals');
    mkdirSync(local, { recursive: true });
    writeFileSync(join(local, 'ladder.aa.rung-4.md'), proposal('ladder.aa.rung-4', 'ladder', 'aa', false, 'Is rung 4 the loosening side?'));
    writeFileSync(join(local, 'one-person.aa.coders-disagree.md'), proposal('one-person.aa.coders-disagree', 'coding', 'aa', true, 'Where does Ann Able sit?'));
    const old = new Date('2026-12-02T12:00:00Z');
    utimesSync(join(local, 'ladder.aa.rung-4.md'), old, old);
    writeFileSync(join(r.research, 's3-prep-aa', 'stage5', 'one-person-cases.md'), [
      '# One-person cases (aa)', '', '2 case row(s) in 1 group(s).', '',
      '## coders-disagree (2 people)', '', '| Date | Person | Unit | Findings | Side A | Side B | From |', '| --- | --- | --- | --- | --- | --- | --- |',
      '| 2026-12-05 | pid-1 | xx | f1 | 2 / a | 4 / b | coder |', '| 2026-12-07 | pid-2 | yy | f2 | 2 / a | 4 / b | coder |', '',
    ].join('\n'));
    const { items } = collect({ researchRoot: r.research, repoRoot: r.repoRoot, now: NOW });
    const byId = new Map(items.map((i) => [i.id, i]));
    expect(byId.get('ladder.aa.rung-4')).toMatchObject({ kind: 'proposal', topic: 'aa', blocks: 'topic', age_days: 10 });
    expect(byId.get('ladder.aa.rung-4')!.answer_with).toMatch(/npm run rulings .*-- answer ladder\.aa\.rung-4 /);
    expect(byId.get('one-person.aa.coders-disagree')).toMatchObject({ kind: 'proposal', blocks: 'none' });
    const group = items.find((i) => i.kind === 'one-person')!;
    expect(group).toMatchObject({ id: 'one-person-group.aa.coders-disagree', topic: 'aa', blocks: 'none', people: ['pid-1', 'pid-2'], age_days: 7 });
    expect(group.answer_with).toContain('one_person.py group --stage5');
    const { out } = run(args(r));
    expect(out).toContain('Is rung 4 the loosening side?');
    expect(out).not.toContain('Ann Able');
    expect(out.indexOf('ladder.aa.rung-4')).toBeLessThan(out.indexOf('one-person-group.aa.coders-disagree'));
  });

  it('--json prints the same items for the tracker; --topic keeps that topic and "all"', () => {
    const r = root();
    list(join(r.research, 's3-prep-aa'), [item('batch-held.aa.xx.xx-01', { blocks: 'batch', people: ['pid-1'] })]);
    list(join(r.research, 's3-prep-bb'), [item('fault.bb.xx.f1', { blocks: 'step' }), item('decision.all.all.keep', { topic: 'all', blocks: 'topic' })]);
    const { code, out } = run(args(r, '--json'));
    expect(code).toBe(0);
    const j = JSON.parse(out);
    expect(j).toMatchObject({ research_root: r.research, open: 3, blocking: 3 });
    expect(j.topics.map((t: { topic: string }) => t.topic)).toEqual(['all', 'aa', 'bb']);
    expect(j.topics[1]).toMatchObject({ topic: 'aa', open: 1, blocking: 1 });
    expect(j.topics[1].items[0]).toMatchObject({
      id: 'batch-held.aa.xx.xx-01', kind: 'batch-held', topic: 'aa', unit: 'xx', blocks: 'batch', what: 'what batch-held.aa.xx.xx-01',
      answer_with: 'answer batch-held.aa.xx.xx-01', people: ['pid-1'], bills: [], at: '2026-12-10T12:00:00Z', age_days: 2, source: join(r.research, 's3-prep-aa', 'waiting.jsonl'),
    });
    const f = JSON.parse(run(args(r, '--json', '--topic', 'bb')).out);
    expect(f.topics.map((t: { topic: string }) => t.topic)).toEqual(['all', 'bb']);
  });

  it('reads the research root own waiting.jsonl too (the grouped keep decision of a season, topic "all")', () => {
    const r = root();
    list(r.research, [item('decision.all.all.season-4-keep', { topic: 'all', unit: null, blocks: 'none' })]);
    const j = JSON.parse(run(args(r, '--json')).out);
    expect(j.topics.map((t: { topic: string }) => t.topic)).toEqual(['all']);
    expect(j.topics[0].items[0]).toMatchObject({ id: 'decision.all.all.season-4-keep', kind: 'decision', source: join(r.research, 'waiting.jsonl') });
  });

  it('counts an item under two topics once in the totals', () => {
    const r = root();
    const local = join(r.research, 'rulings-local', 'proposals');
    mkdirSync(local, { recursive: true });
    writeFileSync(join(local, 'ladder.two.md'), proposal('ladder.two', 'ladder', 'aa', false, 'Two topics?').replace('    - aa\n', '    - aa\n    - bb\n'));
    const j = JSON.parse(run(args(r, '--json')).out);
    expect(j.topics.map((t: { topic: string; open: number }) => [t.topic, t.open])).toEqual([['aa', 1], ['bb', 1]]);
    expect(j).toMatchObject({ open: 1, blocking: 1 });
  });

  it('reports a list line it cannot read instead of dropping it silently, and still exits 0', () => {
    const r = root();
    writeFileSync(join(r.research, 's3-prep-aa', 'waiting.jsonl'), item('fault.aa.xx.f1') + '\nnot json\n');
    const { code, out } = run(args(r));
    expect(code).toBe(0);
    expect(out).toContain('fault.aa.xx.f1');
    expect(out).toMatch(/cannot read.*line 2/);
  });
});
