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
    section: 'stage5-topic-coder-rulings',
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
      [mk('a', { scope: { topics: ['t'] } }), mk('oh1', { scope: { topics: ['t'], states: ['oh'] } }), mk('fed', { scope: { topics: ['t'], levels: ['federal'] } })],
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
    const out = coderSheet([mk('a', { scope: { topics: ['t'] } })], 't');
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
    const rs = [mk('a', { scope: { topics: ['t'] } })];
    writeCoderRulings(d, 't', rs);
    const out = readFileSync(join(d, 'coder-rulings.md'), 'utf8');
    expect(out.startsWith('<!-- generated')).toBe(true);
    expect(out.endsWith(notes)).toBe(true);
    expect(out).toContain('- [a] Line for a.');
    writeCoderRulings(d, 't', rs); // rebuilding its own output is fine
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
    const rs = [mk('loc', { root: 'local', names_people: true, scope: { topics: ['t'] } })];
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

  it('the standing text does not say a site the person runs is not their own words (stage5.person-run-sites)', () => {
    // Until 2026-12-23 it still called all third-person text "not own words", against the ruling of that day.
    const tpl = readFileSync(join(repoGitRoot(), '.claude/skills/season-topic-prep/templates/stage5-coder-rulings-standing.md'), 'utf8').replace(/\s+/g, ' ');
    expect(tpl).not.toMatch(/third-person text[^.]*not own words/);
    expect(tpl).toMatch(/A site the person runs [^.]*is own words even in the third person/);
  });

  it('coder sheet leaves local-only rulings off the state and federal sheets', () => {
    const out = coderSheet([mk('a', { scope: { topics: ['t'] } }), mk('loc', { scope: { topics: ['t'], levels: ['local'] } })], 't');
    expect(out).toContain('[a]');
    expect(out).not.toContain('[loc]');
  });

  it('coder sheet carries only rulings scoped to its topic: all-topic rulings stay off (size cap, 2026-12-11)', () => {
    // A coder reads the all-topic rulings in the RULINGS.md parts its brief names (stage5RulingsParts.ts).
    const out = coderSheet([mk('general'), mk('mine', { scope: { topics: ['t'] } }), mk('both', { scope: { topics: ['t', 'u'] } })], 't');
    expect(out).not.toContain('[general]');
    expect(out).toContain('[mine]');
    expect(out).toContain('[both]');
    expect(out).toContain('## Topic rulings (generated) {all}');
  });

  it('coder sheet says so when no ruling is scoped to the topic', () => {
    const out = coderSheet([mk('general')], 't');
    expect(out).toContain('## Topic rulings (generated) {all}');
    expect(out).toContain('No ruling is scoped to this topic yet');
    expect(out).not.toContain('[general]');
  });

  it('coder sheet leaves off a topic ruling the brief already reads in RULINGS.md (no double read, 2026-12-11)', () => {
    const out = coderSheet(
      [
        mk('reading', { section: 'topic-scoped-readings', title: 't — a reading', scope: { topics: ['t'] } }),
        mk('other-topic-title', { section: 'topic-scoped-readings', title: 'u — a reading', scope: { topics: ['t'] } }),
        mk('coding', { section: 'coding-rulings', scope: { topics: ['t'] } }),
        mk('s5', { section: 'stage5-topic-coder-rulings', title: 't — from the coder sheet', scope: { topics: ['t'] } }),
      ],
      't',
    );
    expect(out).not.toContain('[reading]'); // in the brief's "Topic-scoped readings" part for t
    expect(out).not.toContain('[coding]'); // "Coding rulings" is a brief part
    expect(out).toContain('[other-topic-title]'); // a "u — " entry is not in t's part, so the sheet must carry it
    expect(out).toContain('[s5]'); // its section is not a brief part
  });

  it('a local-root ruling is never "in the brief": RULINGS.md does not carry it, so the sheet must (I8)', () => {
    const out = coderSheet(
      [
        mk('local-reading', { root: 'local', section: 'topic-scoped-readings', title: 't — a local reading', scope: { topics: ['t'] } }),
        mk('local-coding', { root: 'local', section: 'coding-rulings', scope: { topics: ['t'] } }),
      ],
      't',
    );
    expect(out).toContain('[local-reading]');
    expect(out).toContain('[local-coding]');
  });

  it('coder sheet names the ruling when its coder_line is missing', () => {
    expect(() => coderSheet([mk('bad', { coder_line: undefined, scope: { topics: ['t'] } })], 't')).toThrow(/bad.*coder_line/);
  });
});
