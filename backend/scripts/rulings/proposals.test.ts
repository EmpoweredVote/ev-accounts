/** Proposals: a question becomes a store file, Chris answers it once, and an accepted one becomes a ruling. */
import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { activate, answer, openProposals, propose, runProposals } from './proposals.js';
import { loadStore, parseRuling, validate } from './store.js';

function roots() {
  const base = mkdtempSync(join(tmpdir(), 'rulings-prop-'));
  const repoRoot = join(base, 'repo');
  const localRoot = join(base, 'local');
  mkdirSync(repoRoot);
  mkdirSync(localRoot);
  return { repoRoot, localRoot };
}
const ruling = (id: string, extra = '', section = 'coding-rulings', order = 1) =>
  `---\nid: ${id}\ntitle: ${id}\nquestion: Q ${id}?\nkind: coding\nsection: ${section}\norder: ${order}\nscope:\n  topics: all\nroles:\n  - drafter\nnames_instruments: false\nnames_people: false\nstatus: active\n${extra}---\n- **Ruling:** x.\n`;
const base = (over: Record<string, unknown> = {}) => ({
  id: 'p-one',
  question: 'Does a resolution seat a chair?',
  kind: 'coding' as const,
  topic: 'all' as const,
  quote: 'The house resolves.',
  readings: ['A: yes', 'B: no'],
  recommend: 'B because it is not law. Cost: 3 rows stay blank.',
  cost: '3 rows stay blank',
  searched: 'find "resolution seat chair"',
  nearest: [{ id: 'x', why: 'covers bills, not resolutions' }],
  namesPeople: false,
  namesInstruments: false,
  ...over,
});
const acc = (over = {}) => ({ decision: 'accept' as const, words: 'Yes, B.', by: 'Chris Andrews' as const, section: 'coding-rulings', date: '2026-12-12', ...over });

describe('propose', () => {
  it('writes a proposed file under <localRoot>/proposals and it loads and validates', () => {
    const r = roots();
    const p = propose(base(), r.localRoot);
    expect(p).toBe(join(r.localRoot, 'proposals', 'p-one.md'));
    const { rulings } = loadStore(r);
    expect(rulings).toHaveLength(1);
    expect(rulings[0].status).toBe('proposed');
    expect(rulings[0].proposal?.searched).toContain('resolution');
    expect(validate(rulings).filter((x) => !x.warning)).toEqual([]);
  });
  it('refuses any field still holding a <SESSION WRITES …> placeholder (one_person.py group prints them)', () => {
    const P = '<SESSION WRITES reading A>';
    const cases: Record<string, unknown>[] = [
      { question: P }, { title: P }, { quote: P }, { readings: ['A: yes', P] }, { recommend: P }, { cost: P }, { searched: P },
      { nearest: [{ id: '<SESSION WRITES the nearest ruling as id', why: 'why, or none>' }] }, { nearest: [{ id: 'x', why: `see ${P}` }] },
    ];
    for (const over of cases) {
      const r = roots();
      expect(() => propose(base(over), r.localRoot), JSON.stringify(over)).toThrow(/SESSION WRITES/);
      expect(existsSync(join(r.localRoot, 'proposals', 'p-one.md'))).toBe(false);
    }
  });
  it('names_instruments is the proposer\'s answer, and accept keeps it (I4)', () => {
    for (const ni of [true, false]) {
      const r = roots();
      propose(base({ namesInstruments: ni }), r.localRoot, r.repoRoot);
      expect(loadStore(r).rulings[0].names_instruments).toBe(ni);
      const out = answer('p-one', acc(), r);
      expect(parseRuling(readFileSync(out, 'utf8'), out, 'repo').names_instruments).toBe(ni);
    }
    const r = roots();
    expect(() => propose(base({ namesInstruments: undefined }), r.localRoot, r.repoRoot)).toThrow(/namesInstruments must be true or false/);
  });

  it('the command refuses a propose without --names-instruments true|false; nothing written', () => {
    const r = roots();
    const args = ['--id', 'p-cli', '--question', 'Q?', '--kind', 'coding', '--topic', 'all', '--reading', 'A: a', '--recommend', 'A',
      '--cost', 'none', '--searched', 'find q', '--nearest', 'none', '--names-people', 'false', '--repo-root', r.repoRoot, '--local-root', r.localRoot];
    expect(() => runProposals('propose', args)).toThrow(/--names-instruments must be true or false/);
    expect(() => runProposals('propose', [...args, '--names-instruments', 'yes'])).toThrow(/--names-instruments must be true or false/);
    expect(existsSync(join(r.localRoot, 'proposals', 'p-cli.md'))).toBe(false);
    expect(runProposals('propose', [...args, '--names-instruments', 'true'])).toBe(0);
    expect(loadStore(r).rulings.find((x) => x.id === 'p-cli')?.names_instruments).toBe(true);
  });

  it('without searched is refused', () => {
    const r = roots();
    expect(() => propose(base({ searched: '  ' }), r.localRoot)).toThrow(/searched/);
    expect(existsSync(join(r.localRoot, 'proposals', 'p-one.md'))).toBe(false);
  });
  it('nearest "none" is written as an empty list; an empty array is refused', () => {
    const r = roots();
    propose(base({ nearest: 'none' }), r.localRoot);
    expect(loadStore(r).rulings[0].proposal?.nearest).toEqual([]);
    expect(() => propose(base({ id: 'p-two', nearest: [] }), r.localRoot)).toThrow(/nearest/);
  });
  it('refuses a bad id, a bad kind and a duplicate id', () => {
    const r = roots();
    expect(() => propose(base({ id: 'Bad Id' }), r.localRoot)).toThrow(/id/);
    expect(() => propose(base({ kind: 'nope' }), r.localRoot)).toThrow(/kind/);
    propose(base(), r.localRoot);
    expect(() => propose(base(), r.localRoot)).toThrow(/exists/);
  });
  it('a question or quote with YAML-hostile text round-trips', () => {
    const r = roots();
    propose(base({ question: 'Is "a: b" # not a comment?', quote: "it's: \"quoted\"" }), r.localRoot);
    const got = loadStore(r).rulings[0];
    expect(got.question).toBe('Is "a: b" # not a comment?');
    expect(got.proposal?.quote).toBe("it's: \"quoted\"");
  });
});

describe('answer', () => {
  it('accept moves a no-names proposal into the repo root in its section, last order + 1', () => {
    const r = roots();
    writeFileSync(join(r.repoRoot, 'a.md'), ruling('a', '', 'coding-rulings', 4));
    writeFileSync(join(r.repoRoot, 'b.md'), ruling('b', '', 'other-section', 9));
    propose(base(), r.localRoot);
    const out = answer('p-one', acc(), r);
    expect(out).toBe(join(r.repoRoot, 'p-one.md'));
    expect(existsSync(join(r.localRoot, 'proposals', 'p-one.md'))).toBe(false);
    const { rulings } = loadStore(r);
    const got = rulings.find((x) => x.id === 'p-one')!;
    expect(got.root).toBe('repo');
    expect(got.status).toBe('active');
    expect(got.section).toBe('coding-rulings');
    expect(got.order).toBe(5);
    expect(got.ruled).toEqual({ date: '2026-12-12', by: 'Chris Andrews', source: 'proposal p-one' });
    expect(got.body).toContain('Does a resolution seat a chair?');
    expect(got.body).toContain('Yes, B.');
    expect(rulings.filter((x) => x.id === 'p-one')).toHaveLength(1);
    expect(validate(rulings).filter((x) => !x.warning)).toEqual([]);
  });
  it('accept without a section is refused and nothing moves', () => {
    const r = roots();
    propose(base(), r.localRoot);
    expect(() => answer('p-one', acc({ section: undefined }), r)).toThrow(/section/);
    expect(existsSync(join(r.localRoot, 'proposals', 'p-one.md'))).toBe(true);
    expect(existsSync(join(r.repoRoot, 'p-one.md'))).toBe(false);
  });
  it('accept keeps a names_people proposal in the local root, out of proposals/', () => {
    const r = roots();
    propose(base({ namesPeople: true }), r.localRoot);
    // A local ruling never sits in a coder-brief section (RULINGS.md does not carry it): stage5-topic-coder-rulings.
    expect(() => answer('p-one', acc(), r)).toThrow(/local-root ruling must not sit in a section of the coder brief/);
    const out = answer('p-one', acc({ section: 'stage5-topic-coder-rulings' }), r);
    expect(out.startsWith(r.localRoot)).toBe(true);
    expect(existsSync(join(r.localRoot, 'proposals', 'p-one.md'))).toBe(false);
    expect(existsSync(join(r.repoRoot, 'p-one.md'))).toBe(false);
    const got = loadStore(r).rulings.find((x) => x.id === 'p-one')!;
    expect(got.root).toBe('local');
    expect(got.status).toBe('active');
  });
  it('accept with takesEffectWith is waiting', () => {
    const r = roots();
    propose(base(), r.localRoot);
    answer('p-one', acc({ takesEffectWith: 'rev-9' }), r);
    const got = loadStore(r).rulings.find((x) => x.id === 'p-one')!;
    expect([got.status, got.takes_effect_with]).toEqual(['waiting', 'rev-9']);
  });
  it('a coder role needs a coder line; with one the ruling validates', () => {
    const r = roots();
    propose(base(), r.localRoot);
    expect(() => answer('p-one', acc({ roles: ['coder'] }), r)).toThrow(/coder/);
    expect(existsSync(join(r.localRoot, 'proposals', 'p-one.md'))).toBe(true);
    answer('p-one', acc({ roles: ['coder'], coderLine: 'Resolutions do not seat.' }), r);
    expect(validate(loadStore(r).rulings).filter((x) => !x.warning)).toEqual([]);
  });
  it('an accept that fails validation (same question as an active ruling) leaves the proposal in place', () => {
    const r = roots();
    writeFileSync(join(r.repoRoot, 'z.md'), ruling('z').replace('Q z?', 'Does a resolution seat a chair?'));
    propose(base(), r.localRoot);
    expect(() => answer('p-one', acc(), r)).toThrow(/same question/);
    expect(existsSync(join(r.localRoot, 'proposals', 'p-one.md'))).toBe(true);
    expect(existsSync(join(r.repoRoot, 'p-one.md'))).toBe(false);
  });
  it('refuse sets status refused and the answer, and stays local', () => {
    const r = roots();
    propose(base(), r.localRoot);
    answer('p-one', { decision: 'refuse', words: 'No.', by: 'Chris Cantrell', date: '2026-12-12' }, r);
    const got = loadStore(r).rulings[0];
    expect(got.status).toBe('refused');
    expect(got.answer).toMatchObject({ decision: 'refuse', words: 'No.', by: 'Chris Cantrell', date: '2026-12-12' });
    expect(got.root).toBe('local');
  });
  it('answer twice is refused (refused file, and accepted-and-moved file)', () => {
    const r = roots();
    propose(base(), r.localRoot);
    answer('p-one', { decision: 'refuse', words: 'No.', by: 'Chris Andrews' }, r);
    expect(() => answer('p-one', acc(), r)).toThrow(/already answered|not open/);
    propose(base({ id: 'p-two', question: 'Another?' }), r.localRoot);
    answer('p-two', acc(), r);
    expect(() => answer('p-two', acc({ words: 'Changed my mind' }), r)).toThrow(/already answered|not open/);
    expect(readFileSync(join(r.repoRoot, 'p-two.md'), 'utf8')).not.toContain('Changed my mind');
  });
  it('answer by "the runner" is refused and the file is untouched', () => {
    const r = roots();
    const p = propose(base(), r.localRoot);
    const before = readFileSync(p, 'utf8');
    expect(() => answer('p-one', acc({ by: 'the runner' as never }), r)).toThrow(/Chris Andrews/);
    expect(readFileSync(p, 'utf8')).toBe(before);
  });
  it('already with an unknown id is refused; with an active id it closes without a ruling', () => {
    const r = roots();
    writeFileSync(join(r.repoRoot, 'a.md'), ruling('a'));
    writeFileSync(join(r.repoRoot, 'w.md'), ruling('w').replace('status: active', 'status: waiting\ntakes_effect_with: r1'));
    propose(base(), r.localRoot);
    const a = (alreadyId?: string) =>
      answer('p-one', { decision: 'already', alreadyId, words: 'See a.', by: 'Chris Andrews', date: '2026-12-12' }, r);
    expect(() => a(undefined)).toThrow(/alreadyId|already/);
    expect(() => a('nope')).toThrow(/nope/);
    expect(() => a('w')).toThrow(/active/);
    a('a');
    const got = loadStore(r).rulings.find((x) => x.id === 'p-one')!;
    expect(got.status).toBe('refused');
    expect(got.answer?.already_id).toBe('a');
    expect(got.root).toBe('local');
  });
  it('an unknown proposal id is refused', () => {
    const r = roots();
    expect(() => answer('ghost', acc(), r)).toThrow(/ghost/);
  });
});

describe('activate', () => {
  it('flips only the matching waiting rulings and keeps the rest of the file byte for byte', () => {
    const r = roots();
    const w = (id: string, rev: string) => ruling(id).replace('status: active', `status: waiting\ntakes_effect_with: ${rev}`);
    writeFileSync(join(r.repoRoot, 'w1.md'), w('w1', 'rev-1'));
    writeFileSync(join(r.repoRoot, 'w2.md'), w('w2', 'rev-2'));
    writeFileSync(join(r.repoRoot, 'a.md'), ruling('a'));
    writeFileSync(join(r.localRoot, 'w3.md'), w('w3', 'rev-1'));
    expect(activate('rev-1', r).sort()).toEqual(['w1', 'w3']);
    const by = (id: string) => loadStore(r).rulings.find((x) => x.id === id)!;
    expect([by('w1').status, by('w2').status, by('a').status, by('w3').status]).toEqual(['active', 'waiting', 'active', 'active']);
    expect(readFileSync(join(r.repoRoot, 'w1.md'), 'utf8')).toBe(w('w1', 'rev-1').replace('status: waiting', 'status: active'));
    expect(activate('rev-1', r)).toEqual([]);
  });
});

describe('open', () => {
  it('lists only proposed, grouped by topic', () => {
    const r = roots();
    propose(base(), r.localRoot);
    propose(base({ id: 'p-two', question: 'Second?', topic: 'gun-policy' }), r.localRoot);
    propose(base({ id: 'p-three', question: 'Third?' }), r.localRoot);
    answer('p-three', { decision: 'refuse', words: 'No', by: 'Chris Andrews' }, r);
    writeFileSync(join(r.repoRoot, 'a.md'), ruling('a'));
    const md = openProposals(r);
    expect(md).toContain('p-one');
    expect(md).toContain('p-two');
    expect(md).not.toContain('p-three');
    expect(md).not.toContain('`a`');
    expect(md).toMatch(/## all \(1\)/);
    expect(md).toMatch(/## gun-policy \(1\)/);
    expect(openProposals(roots())).toMatch(/No open proposals/);
  });
});

it('parseRuling reads what propose wrote', () => {
  const r = roots();
  const p = propose(base(), r.localRoot);
  expect(parseRuling(readFileSync(p, 'utf8'), p, 'local').id).toBe('p-one');
});
