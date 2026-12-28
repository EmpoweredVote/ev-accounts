import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// @ts-expect-error — plain .mjs helper, no types
import { CHECKS, postApplyReport, touchesPeopleOrSeats } from './post-apply-checks.mjs';

const SEATING = "SELECT essentials.seat_officeholder('a', 'b', '2026-11-09', 's');";

describe('touchesPeopleOrSeats', () => {
  it.each([
    ['a seating', SEATING],
    ['a vacancy', "SELECT essentials.vacate_office('a', '2026-11-09', 's');"],
    ['a new person', 'INSERT INTO essentials.politicians (id) VALUES (1);'],
    ['a detached seat (CC_0533)', 'UPDATE essentials.offices SET district_id = NULL WHERE id = 1;'],
    ['a write inside a DO block', 'DO $$ BEGIN DELETE FROM essentials.office_terms WHERE id = 1; END $$;'],
    ['quoted and unqualified names', 'UPDATE "essentials"."chambers" SET a = 1; '],
    ['a table with no schema', 'update only offices set a = 1;'],
    ['an FEC link', 'INSERT INTO transparent_motivations.politician_sources (id) VALUES (1);'],
  ])('sees %s', (_name, sql) => expect(touchesPeopleOrSeats(sql)).toBe(true));

  it.each([
    ['a read', 'SELECT * FROM essentials.politicians;'],
    ['a write quoted in a comment', '-- UPDATE essentials.offices SET a = 1\n/* DELETE FROM essentials.offices */ SELECT 1;'],
    ['a table whose name only starts the same', 'INSERT INTO essentials.politicians_archive (id) VALUES (1);'],
    ['the same name in another schema', 'UPDATE treasury.districts SET a = 1;'],
    ['a stance write', 'UPDATE inform.politician_answers SET value = 1;'],
  ])('ignores %s', (_name, sql) => expect(touchesPeopleOrSeats(sql)).toBe(false));
});

describe('postApplyReport', () => {
  it('runs nothing when the migration touches neither', async () => {
    const run = vi.fn();
    expect((await postApplyReport('SELECT 1;', { run })).join('\n')).toContain('not needed');
    expect(run).not.toHaveBeenCalled();
  });

  it('runs every check and says OK', async () => {
    const run = vi.fn().mockResolvedValue({ code: 0, output: 'fine' });
    const text = (await postApplyReport(SEATING, { run })).join('\n');
    expect(run.mock.calls.map((c) => c[0])).toEqual(CHECKS.map((c: { script: string }) => c.script));
    expect(text).not.toContain('🔴');
  });

  it('says the migration IS applied, and shows the finding, when one check is red', async () => {
    const run = async (s: string) => (s.includes('duplicate') ? { code: 1, output: 'Mallory Cook' } : { code: 0, output: '' });
    const text = (await postApplyReport(SEATING, { run })).join('\n');
    expect(text).toContain('THE MIGRATION IS APPLIED');
    expect(text).toContain('Mallory Cook');
    expect(text).toContain('live check OK: check:body-completeness');
  });

  it('reports a check that could not run, and does not throw', async () => {
    const run = async () => { throw new Error('spawn failed'); };
    const text = (await postApplyReport(SEATING, { run })).join('\n');
    expect(text).toContain('did not finish');
    expect(text).toContain('spawn failed');
  });

  it('names scripts that exist', () => {
    for (const c of CHECKS) expect(existsSync(path.resolve(__dirname, '../..', c.script))).toBe(true);
  });
});
