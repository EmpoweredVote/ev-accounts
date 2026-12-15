import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { memberDataReferences, memberDataNames, MEMBER_DATA_TABLES } from './member-data.mjs';
import {
  checkLookupFile, wrapWithCap, formatCell, markdownTable, renderComment, firstWord, CELL_CAP, COMMENT_CAP, ROW_CAP,
} from './lookup.mjs';

// Why: db-lookup.yml posts query results on a PUBLIC repo's PRs. These tests pin what a lookup may contain before it
// ever connects, and how its rows are written.

describe('memberDataReferences', () => {
  const refused: Array<[string, string]> = [
    ['SELECT * FROM app_auth.sessions', 'app_auth.*'],
    ['select * from "app_auth"."users"', 'app_auth.*'],
    ['SELECT email FROM auth.users', 'auth.*'],
    ['SELECT * FROM vault.decrypted_secrets', 'vault.*'],
    ['SELECT id FROM public.users', 'public.users'],
    ['SELECT id FROM users WHERE id = 1', 'public.users'],
    ['SELECT 1 FROM essentials.offices o JOIN users u ON true', 'public.users'],
    ['SELECT 1 FROM essentials.offices o, users u', 'public.users'],
    ['SELECT * FROM inform.compass_responses', 'inform.compass_responses'],
    ['SELECT * FROM "inform"."compass_user_lenses"', 'inform.compass_user_lenses'],
    ['SELECT * FROM compass_lens_alert_acks', 'inform.compass_lens_alert_acks'],
    // Inside a string or comment still counts: dynamic SQL can read it.
    ["SELECT format('SELECT * FROM %s', 'app_auth.users')", 'app_auth.*'],
    ['-- reads app_auth.users\nSELECT 1', 'app_auth.*'],
  ];
  for (const [sql, name] of refused) {
    it(`finds ${name} in: ${sql.replace(/\n/g, ' ')}`, () => {
      expect(memberDataNames(sql)).toContain(name);
    });
  }

  const allowed = [
    'SELECT id, full_name FROM essentials.politicians WHERE id = 1',
    'SELECT o.title FROM essentials.offices o JOIN essentials.office_current_holder och ON och.office_id = o.id',
    // Look-alikes: a column called users_count, a schema whose name ends in auth, a table whose name starts with users.
    'SELECT users_count FROM essentials.governments',
    'SELECT * FROM essentials.oauth_x',
    'SELECT * FROM essentials.users_archive',
    'SELECT * FROM inform.compass_topics',
  ];
  for (const sql of allowed) {
    it(`finds nothing in: ${sql}`, () => {
      expect(memberDataReferences(sql)).toEqual([]);
    });
  }

  it('lists the same member-data tables as the read-only check asserts unreadable', () => {
    // check-ci-login-readonly.mjs imports MEMBER_DATA_TABLES; this pins that it still does, so the two cannot drift.
    const src = readFileSync(path.join(__dirname, '..', 'check-ci-login-readonly.mjs'), 'utf8');
    expect(src).toMatch(/import \{[^}]*MEMBER_DATA_TABLES[^}]*\} from '\.\/lib\/member-data\.mjs'/);
    expect(MEMBER_DATA_TABLES).toContain('public.users');
  });
});

describe('checkLookupFile', () => {
  it('passes a plain read', () => {
    const r = checkLookupFile('a.sql', '-- seats\nSELECT 1 AS one;\nWITH x AS (SELECT 2) SELECT * FROM x;');
    expect(r.refusals).toEqual([]);
    expect(r.statements).toHaveLength(2);
  });

  it('refuses app_auth with a message that says why', () => {
    const r = checkLookupFile('bad.sql', 'SELECT count(*) FROM app_auth.users');
    expect(r.refusals).toHaveLength(1);
    expect(r.refusals[0]).toMatch(/member data \(app_auth\.\*\)/);
    expect(r.refusals[0]).toMatch(/public/);
    expect(r.refusals[0]).toMatch(/ev_ci_read/);
  });

  for (const sql of [
    'UPDATE essentials.offices SET title = title',
    'DELETE FROM essentials.offices',
    'INSERT INTO essentials.offices DEFAULT VALUES',
    'SET search_path = app_x',
    'EXPLAIN ANALYZE SELECT 1',
    'DO $$ BEGIN END $$',
    'CREATE TEMP TABLE t AS SELECT 1',
    'BEGIN',
    'COPY essentials.offices TO STDOUT',
  ]) {
    it(`refuses a non-read: ${sql}`, () => {
      const r = checkLookupFile('w.sql', sql);
      expect(r.refusals.join(' ')).toMatch(/a lookup runs only SELECT, WITH, VALUES, TABLE/);
    });
  }

  it('refuses set_config()', () => {
    expect(checkLookupFile('s.sql', "SELECT set_config('search_path', 'x', true)").refusals.join(' ')).toMatch(/set_config/);
  });

  it('refuses an empty file and too many statements', () => {
    expect(checkLookupFile('e.sql', '-- nothing\n').refusals.join(' ')).toMatch(/no statement/);
    expect(checkLookupFile('m.sql', 'SELECT 1;'.repeat(11)).refusals.join(' ')).toMatch(/limit is 10/);
  });

  it('reads the first word past leading comments', () => {
    expect(firstWord('/* a */ -- b\n  select 1')).toBe('SELECT');
  });
});

describe('wrapWithCap', () => {
  it('asks for one row more than the cap, and survives a trailing comment', () => {
    const w = wrapWithCap('SELECT 1 -- trailing', 200);
    expect(w).toMatch(/LIMIT 201$/);
    expect(w).toMatch(/-- trailing\n\)/);
  });
});

describe('formatting', () => {
  it('shows truncation and escapes pipes and newlines', () => {
    const long = 'x'.repeat(CELL_CAP + 7);
    expect(formatCell(long)).toBe(`${'x'.repeat(CELL_CAP)}…[+7 chars]`);
    expect(formatCell('a|b\nc')).toBe('a\\|b ⏎ c');
    expect(formatCell(null)).toBe('∅');
    expect(formatCell({ a: 1 })).toBe('{"a":1}');
  });

  it('keeps two columns with the same name', () => {
    expect(markdownTable(['id', 'id'], [[1, 2]])).toBe('| id | id |\n| --- | --- |\n| 1 | 2 |');
  });

  it('states a capped result and a refusal', () => {
    const body = renderComment({
      prNumber: 7, headSha: 'abcdef1234567890', runUrl: 'https://x/run', login: 'ev_ci_read', timeout: '30s',
      files: [
        { name: 'backend/lookups/a.sql', sha256: 'f'.repeat(64),
          statements: [{ title: 'SELECT 1', fields: ['n'], rows: Array.from({ length: ROW_CAP }, (_, i) => [i]), capped: true, error: null }] },
        { name: 'backend/lookups/b.sql', refusals: ['b names member data'] },
      ],
    });
    expect(body).toMatch(/200\+ rows — showing the first 200/);
    expect(body).toMatch(/REFUSED — nothing in this file was run/);
    expect(body.startsWith('<!-- db-lookup -->')).toBe(true);
  });

  it('cuts at the comment cap and says so', () => {
    const rows = Array.from({ length: ROW_CAP }, () => ['y'.repeat(CELL_CAP)]);
    const files = Array.from({ length: 3 }, (_, k) => ({
      name: `f${k}.sql`, statements: [{ title: 'SELECT', fields: ['c'], rows, capped: false, error: null }],
    }));
    const body = renderComment({ prNumber: 1, headSha: 'a', runUrl: 'u', login: 'ev_ci_read', timeout: '30s', files });
    expect(body.length).toBeLessThanOrEqual(COMMENT_CAP);
    expect(body).toMatch(/Cut at 60000 characters/);
  });
});
