/** Role sheets, the generated coder-rulings.md, and the annex check. Temp dirs only: never a real stage5 folder. */
import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { annexGaps, coderSheet, roleSheet, writeCoderRulings } from './sheets.js';
import { repoGitRoot, type Ruling } from './store.js';

function mk(id: string, over: Partial<Ruling> = {}): Ruling {
  return {
    id,
    title: id.toUpperCase(),
    question: `Question ${id}?`,
    kind: 'coding',
    section: 'coding-rulings',
    order: 1,
    scope: { topics: 'all' },
    roles: ['coder'],
    names_instruments: false,
    names_people: false,
    coder_line: `Line for ${id}.`,
    status: 'active',
    body: `- **Ruling:** FULL BODY of ${id}.\n\n`,
    root: 'repo',
    path: `${id}.md`,
    ...over,
  };
}
const tmp = () => mkdtempSync(join(tmpdir(), 'sheets-'));

describe('annexGaps', () => {
  it('annexGaps reports a topic ruling missing from its annex', () => {
    const dir = tmp();
    writeFileSync(join(dir, 'gun.md'), '# gun\n\n## Hard cases\nThe rule gun.have is here.\n\n## Reading: lost rule\nx\n');
    const rs = [
      mk('gun.have', { scope: { topics: ['gun'] } }),
      mk('gun.missing', { scope: { topics: ['gun'] }, title: 'Missing one' }),
    ];
    const gaps = annexGaps(rs, dir);
    expect(gaps.some((g) => g.includes('gun.missing'))).toBe(true);
    expect(gaps.some((g) => g.includes('gun.have'))).toBe(false);
    expect(gaps.some((g) => g.includes('Reading: lost rule'))).toBe(true);
  });
});

describe('coderSheet', () => {
  it('coder sheet puts a state-scoped ruling under {state:xx}', () => {
    const out = coderSheet(
      [mk('a'), mk('oh1', { scope: { topics: 'all', states: ['oh'] } }), mk('fed', { scope: { topics: 'all', levels: ['federal'] } })],
      't',
    );
    const secs = out.split(/(?=^## )/m);
    const find = (tag: string) => secs.find((s) => s.split('\n')[0].endsWith(tag))!;
    expect(find('{state:oh}')).toContain('[oh1]');
    expect(find('{state:oh}')).not.toContain('[a]');
    expect(find('{all}')).toContain('[a]');
    expect(find('{all}')).not.toContain('[oh1]');
    expect(find('{federal}')).toContain('[fed]');
    expect(find('{all}')).not.toContain('[fed]');
  });

  it('coder sheet carries coder_line, not body', () => {
    const out = coderSheet([mk('a')], 't');
    expect(out).toContain('- [a] Line for a.');
    expect(out).not.toContain('FULL BODY');
  });

  it('coder sheet keeps this topic only and skips ruled-out statuses', () => {
    const out = coderSheet(
      [mk('mine', { scope: { topics: ['t'] } }), mk('other', { scope: { topics: ['u'] } }), mk('old', { status: 'replaced', replaced_by: 'mine' })],
      't',
    );
    expect(out).toContain('[mine]');
    expect(out).not.toContain('[other]');
    expect(out).not.toContain('[old]');
  });
});

describe('roleSheet', () => {
  it('drafter sheet omits names_instruments rulings', () => {
    const rs = [
      mk('ok', { roles: ['drafter'], names_instruments: false }),
      mk('blind', { roles: ['drafter'], names_instruments: true }),
    ];
    const out = roleSheet(rs, 'drafter', { full: true });
    expect(out).toContain('FULL BODY of ok');
    expect(out).not.toContain('FULL BODY of blind');
  });

  it('role sheet says so when no ruling carries the role', () => {
    expect(roleSheet([mk('a')], 'drafter', { full: true })).toContain('No ruling carries the `drafter` role yet');
  });

  it('role sheet takes only all-topic active rulings of that role, with full text', () => {
    const rs = [
      mk('r1', { roles: ['researcher'] }),
      mk('r2', { roles: ['researcher'], scope: { topics: ['x'] } }),
      mk('r3', { roles: ['researcher'], status: 'proposed' }),
    ];
    const out = roleSheet(rs, 'researcher', { full: true });
    expect(out).toContain('FULL BODY of r1');
    expect(out).not.toContain('r2');
    expect(out).not.toContain('r3');
  });
});

describe('writeCoderRulings', () => {
  it('writeCoderRulings appends coder-notes.md unchanged', () => {
    const d = tmp();
    const notes = '## My note {all}\nKeep   this  EXACT.\n';
    writeFileSync(join(d, 'coder-notes.md'), notes);
    writeCoderRulings(d, 't', [mk('a')]);
    const out = readFileSync(join(d, 'coder-rulings.md'), 'utf8');
    expect(out.startsWith('<!-- generated')).toBe(true);
    expect(out.endsWith(notes)).toBe(true);
    expect(out).toContain('- [a] Line for a.');
    writeCoderRulings(d, 't', [mk('a')]); // rebuilding its own output is fine
  });

  it('writeCoderRulings refuses a hand-edited file', () => {
    const d = tmp();
    writeCoderRulings(d, 't', [mk('a')]);
    const f = join(d, 'coder-rulings.md');
    writeFileSync(f, readFileSync(f, 'utf8') + '\nA hand edit.\n');
    expect(() => writeCoderRulings(d, 't', [mk('a')])).toThrow(/coder-notes\.md/);
    expect(readFileSync(f, 'utf8')).toContain('A hand edit.');
  });

  it('writeCoderRulings refuses an existing file with no banner', () => {
    const d = tmp();
    writeFileSync(join(d, 'coder-rulings.md'), '## Hand written {all}\n- x\n');
    expect(() => writeCoderRulings(d, 't', [mk('a')])).toThrow(/coder-notes\.md/);
  });

  it('writeCoderRulings refuses when the local root is absent, with no replaced_by involved', () => {
    const d = tmp();
    expect(() => writeCoderRulings(d, 't', [mk('a')], { localPresent: false })).toThrow(/--repo-only/);
    expect(() => writeCoderRulings(d, 't', [mk('a')], { localPresent: false, repoOnly: true })).not.toThrow();
    expect(() => writeCoderRulings(d, 't', [mk('a')], { localPresent: true })).not.toThrow();
  });

  it('writeCoderRulings refuses to write local rulings inside the public repo', () => {
    const pub = tmp();
    const inside = join(pub, 'stage5');
    const rs = [mk('loc', { root: 'local', names_people: true })];
    expect(() => writeCoderRulings(inside, 't', rs, { localPresent: true, publicRoot: pub })).toThrow(/public/);
    expect(() => writeCoderRulings(tmp(), 't', rs, { localPresent: true, publicRoot: pub })).not.toThrow();
    // repo-only rulings may be written anywhere, even inside the repo
    expect(() => writeCoderRulings(join(pub, 's2'), 't', [mk('a')], { localPresent: true, publicRoot: pub })).not.toThrow();
  });

  it('coder sheet puts the standing template text first, every sentence verbatim', () => {
    const tpl = readFileSync(join(repoGitRoot(), '.claude/skills/season-topic-prep/templates/stage5-coder-rulings-standing.md'), 'utf8');
    const out = coderSheet([mk('a')], 't', tpl);
    expect(out.startsWith(tpl)).toBe(true);
    const flat = out.replace(/\s+/g, ' ');
    const sentences = tpl.replace(/^## .*$/m, '').split(/(?<=[.:])\s+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    expect(sentences.length).toBeGreaterThan(8);
    for (const sn of sentences) expect(flat).toContain(sn);
  });

  it('coder sheet leaves local-only rulings off the state and federal sheets', () => {
    const out = coderSheet([mk('a'), mk('loc', { scope: { topics: 'all', levels: ['local'] } })], 't');
    expect(out).toContain('[a]');
    expect(out).not.toContain('[loc]');
  });

  it('coder sheet names the ruling when its coder_line is missing', () => {
    expect(() => coderSheet([mk('bad', { coder_line: undefined })], 't')).toThrow(/bad.*coder_line/);
  });
});
