/**
 * The rulings store's rules, one test per rule, each on a ruling that breaks only that rule
 * (docs/agent-rules/verification.md: a gate no control reaches is untested).
 */
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { bodyHash, loadStore, parseRuling, validate, type Ruling } from './store.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIX = join(HERE, 'fixtures');

const BODY = 'Pick the furthest act the record shows.';

function mk(over: Partial<Ruling> = {}): Ruling {
  return {
    id: 'coding.a',
    title: 'A',
    question: 'Which act wins?',
    kind: 'coding',
    section: 'Coding',
    order: 1,
    scope: { topics: 'all' },
    roles: ['drafter'],
    names_instruments: false,
    names_people: false,
    status: 'active',
    ruled: { date: '2026-10-06', by: 'Chris Andrews', source: 'x' },
    body: BODY,
    root: 'repo',
    path: 'coding.a.md',
    ...over,
  };
}

const msgs = (rs: Ruling[]) => validate(rs).map((p) => `${p.path}: ${p.message}`);

describe('validate', () => {
  it('a valid set yields no problems', () => {
    const coder = mk({
      id: 'coding.b',
      question: 'Another question?',
      path: 'coding.b.md',
      roles: ['coder'],
      coder_line: 'Pick it.',
      coder_line_hash: bodyHash(BODY),
    });
    expect(validate([mk(), coder])).toEqual([]);
  });

  it('duplicate id', () => {
    const out = msgs([mk(), mk({ path: 'other.md', question: 'Different?' })]);
    expect(out.some((m) => /duplicate id/.test(m))).toBe(true);
  });

  it('replaced_by points nowhere (local root present)', () => {
    const out = validate([mk({ status: 'replaced', replaced_by: 'nope.x' })], { localPresent: true });
    expect(out.filter((p) => !p.warning).some((p) => /replaced_by/.test(p.message))).toBe(true);
  });

  it('replaced_by points nowhere is only a warning when the local root is absent (R3)', () => {
    const out = validate([mk({ status: 'replaced', replaced_by: 'nope.x' })], { localPresent: false });
    expect(out.filter((p) => !p.warning)).toEqual([]);
    expect(out.some((p) => p.warning && /replaced_by/.test(p.message))).toBe(true);
  });

  it('replaced_by that resolves is fine', () => {
    const out = validate([
      mk({ status: 'replaced', replaced_by: 'coding.b' }),
      mk({ id: 'coding.b', path: 'b.md' }),
    ]);
    expect(out).toEqual([]);
  });

  it('names_people true in repo root', () => {
    expect(msgs([mk({ names_people: true })]).some((m) => /names_people/.test(m))).toBe(true);
    expect(validate([mk({ names_people: true, root: 'local' })])).toEqual([]);
  });

  it('names_people / names_instruments that are not real booleans', () => {
    for (const field of ['names_people', 'names_instruments']) {
      for (const bad of ['true', 'yes', undefined]) {
        const out = msgs([mk({ [field]: bad } as Partial<Ruling>)]);
        expect(out.some((m) => m.includes(field) && /boolean/.test(m))).toBe(true);
      }
    }
  });

  it('parseRuling keeps a string "true" for names_people so validate can refuse it', () => {
    const r = parseRuling(
      '---\nid: a.b\ntitle: T\nquestion: Q?\nkind: coding\nsection: S\norder: 1\nscope:\n  topics: all\nroles: [drafter]\nnames_instruments: false\nnames_people: yes\nstatus: active\n---\nB\n',
      'a.b.md',
      'repo',
    );
    expect(validate([r]).some((p) => /names_people.*boolean/.test(p.message))).toBe(true);
  });

  it('waiting without takes_effect_with', () => {
    expect(msgs([mk({ status: 'waiting' })]).some((m) => /takes_effect_with/.test(m))).toBe(true);
  });

  it('coder role without coder_line', () => {
    expect(msgs([mk({ roles: ['coder'] })]).some((m) => /coder_line/.test(m))).toBe(true);
  });

  it('coder_line_hash != bodyHash(body)', () => {
    const out = msgs([mk({ roles: ['coder'], coder_line: 'x', coder_line_hash: 'deadbeef' })]);
    expect(out.some((m) => /coder_line stale/.test(m))).toBe(true);
  });

  it('status not in enum', () => {
    expect(msgs([mk({ status: 'maybe' as never })]).some((m) => /status/.test(m))).toBe(true);
  });

  it('ruled.by not one of the two names', () => {
    const out = msgs([mk({ ruled: { date: '2026-10-06', by: 'Runner' as never, source: 'x' } })]);
    expect(out.some((m) => /ruled\.by/.test(m))).toBe(true);
  });

  it('two active rulings with the same normalised question', () => {
    const out = msgs([
      mk({ question: 'Which act wins?' }),
      mk({ id: 'coding.b', path: 'b.md', question: '  which ACT wins ' }),
    ]);
    expect(out.some((m) => /same question/.test(m))).toBe(true);
  });

  it('same question is fine when one is not active', () => {
    const out = msgs([mk(), mk({ id: 'coding.b', path: 'b.md', status: 'refused' })]);
    expect(out).toEqual([]);
  });

  it('body contains a ## or ### line', () => {
    for (const h of ['## Sub', '### Sub']) {
      const out = msgs([mk({ body: `text\n${h}\nmore` })]);
      expect(out.some((m) => /heading/.test(m) && m.startsWith('coding.a.md'))).toBe(true);
    }
  });

  it('id fails the pattern', () => {
    for (const id of ['Coding.A', 'has space', '“quoted”', '-lead']) {
      expect(msgs([mk({ id })]).some((m) => /id .*must match/.test(m))).toBe(true);
    }
  });

  it('proposed without proposal.searched', () => {
    const base = { readings: [], recommend: 'x', cost: 'y', searched: '', nearest: [] };
    expect(msgs([mk({ status: 'proposed', proposal: base })]).some((m) => /searched/.test(m))).toBe(true);
    expect(msgs([mk({ status: 'proposed' })]).some((m) => /searched/.test(m))).toBe(true);
    expect(validate([mk({ status: 'proposed', proposal: { ...base, searched: 'looked' } })])).toEqual([]);
  });
});

describe('parseRuling', () => {
  it('reads front matter and body; keeps dates as strings', () => {
    const r = parseRuling(
      '---\nid: a.b\ntitle: T\nquestion: Q?\nkind: coding\nsection: S\norder: 3\nscope:\n  topics: all\nroles: [coder]\nnames_instruments: false\nnames_people: false\nstatus: active\nruled:\n  date: 2026-10-06\n  by: Chris Andrews\n  source: s\n---\nBody text\n',
      'a.b.md',
      'repo',
    );
    expect(r.id).toBe('a.b');
    expect(r.order).toBe(3);
    expect(r.ruled?.date).toBe('2026-10-06');
    expect(r.body.trim()).toBe('Body text');
    expect(r.root).toBe('repo');
  });

  it('throws on a file with no front matter', () => {
    expect(() => parseRuling('no front matter', 'x.md', 'repo')).toThrow(/front matter/);
  });
});

describe('bodyHash', () => {
  it('is the sha256 of the trimmed body', () => {
    expect(bodyHash('  hi \n')).toBe(bodyHash('hi'));
    expect(bodyHash('hi')).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('loadStore', () => {
  it('a missing localRoot returns localPresent false and the repo rulings', () => {
    const s = loadStore({ repoRoot: join(FIX, 'repo'), localRoot: join(FIX, 'no-such-dir') });
    expect(s.localPresent).toBe(false);
    expect(s.rulings.map((r) => r.id).sort()).toEqual(['coding.furthest-act', 'coding.new-idea']);
  });

  it('reads both roots, proposals/, and skips _frame.md', () => {
    const s = loadStore({ repoRoot: join(FIX, 'repo'), localRoot: join(FIX, 'local') });
    expect(s.localPresent).toBe(true);
    expect(s.rulings.map((r) => r.id).sort()).toEqual([
      'coding.furthest-act',
      'coding.new-idea',
      'gun-policy.example',
    ]);
    expect(s.rulings.find((r) => r.id === 'gun-policy.example')?.root).toBe('local');
  });

  it('a missing repo root yields no rulings', () => {
    expect(loadStore({ repoRoot: join(FIX, 'nope') }).rulings).toEqual([]);
  });

  it('the fixture store is valid', () => {
    const s = loadStore({ repoRoot: join(FIX, 'repo'), localRoot: join(FIX, 'local') });
    expect(validate(s.rulings, { localPresent: true })).toEqual([]);
  });
});

describe('cli check', () => {
  const run = (...args: string[]) =>
    spawnSync(join(HERE, '../../node_modules/.bin/tsx'), [join(HERE, 'cli.ts'), 'check', ...args], { encoding: 'utf8', cwd: tmpdir() });

  it('an empty repo root prints checked 0 rulings and exits 0', () => {
    const empty = mkdtempSync(join(tmpdir(), 'rulings-empty-'));
    const r = run('--repo-root', empty, '--local-root', join(empty, 'none'));
    expect(r.stdout).toMatch(/^checked 0 rulings \(local root: absent\)/m);
    expect(r.status).toBe(0);
  });

  it('a problem prints path: message and exits 1', () => {
    const r = run('--repo-root', join(FIX, 'repo-bad'), '--local-root', join(FIX, 'local'));
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/coding\.furthest-act\.md: coder_line stale/);
  });
});
