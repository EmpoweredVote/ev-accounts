import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CASE_HEADER, OLD_RELEASED_HEADER, RELEASED_HEADER, readHolds, splitHeld } from '../lib/stage5OnePerson.js';
import { generatedCoderRulings } from '../rulings/sheets.js';

const BACKEND = join(__dirname, '..', '..');
const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const caseRow = (pid: string, cause = 'yes-both-sides-of-middle') => `2026-12-11\t${pid}\txx\t${cause}\tf1\tr2|Yes on XX-HB-2-2025\tr4|Yes on XX-HB-1-2025\tbill_table`;

/**
 * A stage5 folder in which both A and B have a record finding on a bill the table and store do not hold: without a
 * hold, each goes to the Opus lane (lane missing-bill) and is coded. `cases` is the one-person-cases.tsv content.
 */
function fixture(cases?: string, released?: string) {
  const s5 = mkdtempSync(join(tmpdir(), 'op-hold-'));
  const store = join(s5, 'store');
  mkdirSync(join(store, 'findings'), { recursive: true }); mkdirSync(join(store, 'instruments'), { recursive: true });
  for (const pid of [A, B]) {
    writeFileSync(join(store, 'findings', `${pid}.json`), JSON.stringify({ politician_id: pid, searches: [], findings: [{
      id: `${pid}-1`, kind: 'record', url: 'https://x.gov/1', date: '2025-01-01', date_precision: 'day', instrument_id: 'XX-HB-9-2025',
      act: 'yea', note: 'Voted Yea.', subjects: ['s'], topic_keys: ['tp'], provenance: { fetched_by: 't', fetched_at: '2026-01-01T00:00:00Z', method: 'api' },
    }] }));
  }
  writeFileSync(join(s5, 'coder-config.json'), JSON.stringify({ topic_key: 'tp', season: 3, season_id: 'S', revision_id: 'R', codebook: 'c', date: '2026-12-11',
    ladder_text: '1. one\n2. two\n3. three\n4. four\n5. five', evidence_basis_by_level: { state: 'record' } }));
  writeFileSync(join(s5, 'coder-rulings.md'), generatedCoderRulings('# Rulings\n'));
  writeFileSync(join(s5, 'roster.tsv'), `politician_id\tfull_name\toffice\tlevel\tstate\tscope\n${A}\tAnn Able\tState Representative\tstate\txx\tstate:xx\n${B}\tBo Best\tState Representative\tstate\txx\tstate:xx\n`);
  writeFileSync(join(s5, 'ids.txt'), `${A}\n${B}\n`);
  writeFileSync(join(s5, 'bill-table-xx.json'), JSON.stringify({ topic_key: 'tp', bills: {} }));
  if (cases !== undefined) writeFileSync(join(s5, 'one-person-cases.tsv'), cases);
  if (released !== undefined) writeFileSync(join(s5, 'one-person-released.tsv'), released);
  return { s5, store };
}

function plan(s5: string, store: string) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'scripts/stage5/record-script.ts', 'plan', '--config', join(s5, 'coder-config.json'),
    '--rulings', join(s5, 'coder-rulings.md'), '--roster', join(s5, 'roster.tsv'), '--ids', join(s5, 'ids.txt'), '--unit', 'state:xx',
    '--bill-table', join(s5, 'bill-table-xx.json'), '--sides', '1,2/4,5', '--name', 'xx-rec', '--out', join(s5, 'briefs'), '--store', store],
  { cwd: BACKEND, encoding: 'utf8' });
}

function coderInputs(s5: string, store: string) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'scripts/stage5/coder-inputs.ts', '--config', join(s5, 'coder-config.json'),
    '--rulings', join(s5, 'coder-rulings.md'), '--roster', join(s5, 'roster.tsv'), '--ids', join(s5, 'ids.txt'), '--unit', 'state:xx',
    '--name', 'xx', '--out', join(s5, 'code-briefs'), '--coded-dir', join(s5, 'coded'), '--store', store],
  { cwd: BACKEND, encoding: 'utf8' });
}

describe('one-person cases hold the person (spec 6.4)', () => {
  it('record-script plan: a person with a case is not coded or seated, and is listed as held with the cause', () => {
    const { s5, store } = fixture(`${CASE_HEADER}\n${caseRow(A)}\n`);
    const r = plan(s5, store);
    expect(r.status, r.stderr).toBe(0);
    const f = (x: string) => readFileSync(join(s5, 'briefs', `xx-rec-${x}`), 'utf8');
    expect(f('coder-ids.txt')).not.toContain(A);
    expect(f('opus-ids.txt')).toContain(B);                       // the other person is coded as before
    expect(f('lanes.tsv')).not.toContain(A);
    expect(existsSync(join(s5, 'briefs', 'script-codes', `${A}.json`))).toBe(false);
    expect(f('held.tsv')).toBe(`politician_id\tcauses\n${A}\tyes-both-sides-of-middle\n`);
    expect(r.stdout).toMatch(/held, one-person cases .*1 .*yes-both-sides-of-middle/);
  });

  it('coder-inputs: a held person is in no batch and is in the held list', () => {
    const { s5, store } = fixture(`${CASE_HEADER}\n${caseRow(A, 'coders-disagree')}\n`);
    const r = coderInputs(s5, store);
    expect(r.status, r.stderr).toBe(0);
    const briefs = join(s5, 'code-briefs');
    const ids = readdirSync(briefs).filter((n) => n.endsWith('.ids.txt')).map((n) => readFileSync(join(briefs, n), 'utf8')).join('\n');
    expect(ids).toContain(B);
    expect(ids).not.toContain(A);
    expect(readFileSync(join(briefs, 'xx-held.tsv'), 'utf8')).toBe(`politician_id\tcauses\n${A}\tcoders-disagree\n`);
  });

  it('no cases file: no holds; a malformed one: an error, nothing planned', () => {
    let { s5, store } = fixture();
    expect(plan(s5, store).status).toBe(0);
    expect(readFileSync(join(s5, 'briefs', 'xx-rec-coder-ids.txt'), 'utf8')).toContain(A);
    ({ s5, store } = fixture(`${CASE_HEADER}\n2026-12-11\t${A}\txx\tcause\n`));
    const r = plan(s5, store);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/one-person-cases\.tsv line 2: 4 columns, not 8/);
    expect(existsSync(join(s5, 'briefs', 'xx-rec-coder-ids.txt'))).toBe(false);
  });

  it('a summary case does not hold: summary-checkers-disagree is not a seat cause (the summary is withheld instead)', () => {
    const { s5, store } = fixture(`${CASE_HEADER}\n${caseRow(A, 'summary-checkers-disagree')}\n`);
    expect(plan(s5, store).status).toBe(0);
    expect(readFileSync(join(s5, 'briefs', 'xx-rec-coder-ids.txt'), 'utf8')).toContain(A);
    expect(readFileSync(join(s5, 'briefs', 'xx-rec-held.tsv'), 'utf8')).toBe('politician_id\tcauses\n');
  });

  it('the shared fixture: the TS rule gives what one_person.py held gives (check_tools checks the Python side)', () => {
    const dir = join(__dirname, 'fixtures', 'one-person-holds');
    const want = JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as { held: Record<string, string[]>; warn_causes: string[] };
    const warnings: string[] = [];
    const got = readHolds(join(dir, 'one-person-cases.tsv'), (m) => warnings.push(m));
    expect(Object.fromEntries(got)).toEqual(want.held);
    for (const c of want.warn_causes) expect(warnings.join('\n')).toContain(c);
  });

  it('a release covers the rows it counted, by position: a row added after it holds again, even on the same day (I2)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'op-again-'));
    const cases = join(dir, 'one-person-cases.tsv');
    const rel = `${RELEASED_HEADER}\n2026-12-11\t${A}\tfresh-vs-saved-code\tone-person.tp.fresh-vs-saved-code\t1\n`;
    writeFileSync(join(dir, 'one-person-released.tsv'), rel);
    writeFileSync(cases, `${CASE_HEADER}\n${caseRow(A, 'fresh-vs-saved-code')}\n`);
    expect(readHolds(cases).size).toBe(0);
    // the same case, found again the same day after the release (a re-code that still disagrees): row 2 > rows 1
    writeFileSync(cases, `${CASE_HEADER}\n${caseRow(A, 'fresh-vs-saved-code')}\n${caseRow(A, 'fresh-vs-saved-code')}\n`);
    expect(readHolds(cases).get(A)).toEqual(['fresh-vs-saved-code']);
    // a later release that counted both rows releases both
    writeFileSync(join(dir, 'one-person-released.tsv'), `${rel}2026-12-11\t${A}\tfresh-vs-saved-code\tone-person.tp.fresh-vs-saved-code\t2\n`);
    expect(readHolds(cases).size).toBe(0);
  });

  it('an old 4-column release file (released by date) is refused with its own message', () => {
    const dir = mkdtempSync(join(tmpdir(), 'op-old-'));
    const cases = join(dir, 'one-person-cases.tsv');
    writeFileSync(cases, `${CASE_HEADER}\n${caseRow(A)}\n`);
    writeFileSync(join(dir, 'one-person-released.tsv'), `${OLD_RELEASED_HEADER}\n2026-12-12\t${A}\tyes-both-sides-of-middle\tone-person.tp.yes-both-sides-of-middle\n`);
    expect(() => readHolds(cases)).toThrow(/old release file \(4 columns, released by date\)/);
    writeFileSync(join(dir, 'one-person-released.tsv'), `${RELEASED_HEADER}\n2026-12-12\t${A}\tyes-both-sides-of-middle\tone-person.tp.yes-both-sides-of-middle\tmany\n`);
    expect(() => readHolds(cases)).toThrow(/rows "many" is not a whole number/);
  });

  it('a released cause no longer holds; another unreleased cause still does', () => {
    const dir = mkdtempSync(join(tmpdir(), 'op-rel-'));
    const cases = join(dir, 'one-person-cases.tsv');
    writeFileSync(cases, `${CASE_HEADER}\n${caseRow(A)}\n${caseRow(B)}\n${caseRow(B, 'fresh-vs-saved-code')}\n`);  // both releases counted all 3 rows
    writeFileSync(join(dir, 'one-person-released.tsv'), `${RELEASED_HEADER}\n2026-12-12\t${A}\tyes-both-sides-of-middle\tone-person.tp.yes-both-sides-of-middle\t3\n2026-12-12\t${B}\tyes-both-sides-of-middle\tone-person.tp.yes-both-sides-of-middle\t3\n`);
    const { kept, held } = splitHeld([A, B], readHolds(cases));
    expect(kept).toEqual([A]);
    expect(held).toEqual([{ pid: B, causes: ['fresh-vs-saved-code'] }]);
  });

  it('coder-inputs and record-script refuse a coder-rulings.md with no generated banner, or edited by hand (I1)', () => {
    for (const [label, text] of [
      ['no banner', '# Rulings\n'],
      ['edited', generatedCoderRulings('# Rulings\n') + '- [one-person.tp.x] a line typed by hand\n'],
    ] as const) {
      const { s5, store } = fixture();
      writeFileSync(join(s5, 'coder-rulings.md'), text);
      for (const r of [plan(s5, store), coderInputs(s5, store)]) {
        expect(r.status, label).not.toBe(0);
        expect(r.stderr, label).toMatch(label === 'no banner' ? /has no generated banner/ : /was edited by hand/);
      }
      expect(existsSync(join(s5, 'briefs', 'xx-rec-coder-ids.txt'))).toBe(false);
      expect(existsSync(join(s5, 'code-briefs'))).toBe(false);
    }
  });
});
