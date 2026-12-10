import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import {
  BIG_TABLES,
  splitSqlStatements,
  statementKind,
  bigTablesMentioned,
  planWholeTableReads,
  parseGuardArgs,
  runGuardedSql,
} from './big-table-plan-guard.mjs';
import { stripOwnTransaction } from './migration-file-guards.mjs';

// Why this exists: run-3 migration CA_0704 built a temp table through `session_id IN (SELECT ... FROM temp)`, which the
// planner could not push into idx_leg_votes_session. Each of its 4 runs (2 dry runs, a tamper control, the apply)
// full-scanned essentials.legislative_votes: ~22 GB of the daily Disk IO budget. The fixtures below are REAL plans
// (EXPLAIN (FORMAT JSON, VERBOSE), never ANALYZE) taken from prod on 2026-12-10 inside a rolled-back transaction.

const FIX = path.join(__dirname, '__fixtures__', 'big-table-plan-guard');
const plan = (name: string) => JSON.parse(readFileSync(path.join(FIX, name), 'utf8'));
const MIGRATIONS = path.join(__dirname, '..', '..', 'migrations');

// Leading key of every index on legislative_votes, as pg_get_indexdef(indexrelid, 1, true) gave it on 2026-12-10.
const LEADS = new Map<string, string>([
  ['essentials.legislative_votes|legislative_votes_pkey', 'id'],
  ['essentials.legislative_votes|idx_leg_vote', 'politician_id'],
  ['essentials.legislative_votes|idx_leg_votes_session', 'session_id'],
  ['essentials.legislative_votes|idx_leg_votes_roll_call_id', 'roll_call_id'],
]);

describe('BIG_TABLES', () => {
  it('lists the five tables CLAUDE.md names, schema-qualified', () => {
    expect([...BIG_TABLES].sort()).toEqual([
      'essentials.legislative_votes',
      'transparent_motivations.contributions',
      'treasury.budget_categories',
      'treasury.budgets',
      'treasury.transactions',
    ]);
  });
});

describe('splitSqlStatements', () => {
  it('splits on top-level semicolons only', () => {
    expect(splitSqlStatements('SELECT 1; SELECT 2;\nSELECT 3')).toEqual(['SELECT 1', 'SELECT 2', 'SELECT 3']);
  });

  it('keeps semicolons inside strings, quoted identifiers and comments', () => {
    const sql = `SELECT 'a;b', 'it''s; fine' AS "x;y"; -- note; here\nSELECT /* c; /* nested; */ d; */ 2;`;
    const out = splitSqlStatements(sql);
    expect(out).toHaveLength(2);
    expect(out[0]).toBe(`SELECT 'a;b', 'it''s; fine' AS "x;y"`);
    expect(out[1]).toContain('nested; */ d; */ 2');
  });

  it('keeps a DO block whole, with tagged and untagged dollar quotes', () => {
    const sql = `DO $$ BEGIN RAISE NOTICE 'x;'; PERFORM 1; END $$;\n` +
      `CREATE FUNCTION f() RETURNS int LANGUAGE plpgsql AS $fn$ BEGIN RETURN (SELECT $q$;$q$::int); END $fn$;\nSELECT 2;`;
    const out = splitSqlStatements(sql);
    expect(out).toHaveLength(3);
    expect(out[0]).toMatch(/^DO \$\$.*END \$\$$/s);
    expect(out[1]).toMatch(/\$fn\$$/);
  });

  it('does not read $1 or an identifier with a $ as a dollar quote', () => {
    expect(splitSqlStatements('PREPARE p AS SELECT $1; SELECT a$b$ FROM t; SELECT 3')).toHaveLength(3);
  });

  it('handles backslash escapes in E strings only', () => {
    expect(splitSqlStatements(`SELECT E'a\\';b'; SELECT 2`)).toHaveLength(2);
    // In a standard string a backslash is an ordinary character, so the quote after it closes the string.
    expect(splitSqlStatements(`SELECT 'a\\'; SELECT 2`)).toEqual([`SELECT 'a\\'`, 'SELECT 2']);
  });

  it('drops pieces that are only whitespace or comments', () => {
    expect(splitSqlStatements('-- header only;\n;\n/* x */;\nSELECT 1;\n-- trailing')).toEqual(['SELECT 1']);
  });

  it('splits every migration in the repo into pieces that each start with a SQL command word', () => {
    // A mis-split cuts a statement in the middle, and the second half then starts with something that is not a command
    // (a column, a closing paren, THEN, ...). This reads all 3,000+ migrations, so a quoting case nobody thought of
    // shows up here rather than as a syntax error on prod.
    const COMMANDS = new Set([
      'SELECT', 'WITH', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'VALUES', 'TABLE', 'CREATE', 'ALTER', 'DROP', 'DO',
      'GRANT', 'REVOKE', 'COMMENT', 'SET', 'RESET', 'TRUNCATE', 'ANALYZE', 'VACUUM', 'REFRESH', 'NOTIFY', 'LOCK',
      'SAVEPOINT', 'RELEASE', 'ROLLBACK', 'BEGIN', 'COMMIT', 'END', 'REINDEX', 'CLUSTER', 'DISCARD', 'SECURITY',
      'IMPORT', 'CALL', 'EXPLAIN', 'LISTEN', 'PREPARE', 'EXECUTE', 'DEALLOCATE', 'COPY', 'REASSIGN', 'CHECKPOINT',
    ]);
    const odd: string[] = [];
    let files = 0;
    for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith('.sql'))) {
      files += 1;
      const sql = stripOwnTransaction(readFileSync(path.join(MIGRATIONS, f), 'utf8'));
      for (const s of splitSqlStatements(sql)) {
        const word = (s.replace(/^(\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)+/, '').match(/^\(*\s*([A-Za-z]+)/)?.[1] ?? '').toUpperCase();
        if (!COMMANDS.has(word)) odd.push(`${f}: ${s.slice(0, 80).replace(/\s+/g, ' ')}`);
      }
    }
    expect(files).toBeGreaterThan(3000);
    expect(odd).toEqual([]);
  });
});

describe('statementKind', () => {
  it.each([
    ['SELECT 1', 'explain'],
    ['-- c\nWITH x AS (SELECT 1) SELECT * FROM x', 'explain'],
    ['INSERT INTO t VALUES (1)', 'explain'],
    ['update t set a = 1', 'explain'],
    ['DELETE FROM t', 'explain'],
    ['(SELECT 1) UNION (SELECT 2)', 'explain'],
    ['CREATE TEMP TABLE x ON COMMIT DROP AS SELECT 1', 'explain'],
    ['CREATE TABLE x AS (SELECT 1)', 'explain'],
    ['CREATE MATERIALIZED VIEW m AS SELECT 1', 'explain'],
    ['CREATE TEMP TABLE x (a int, b int GENERATED ALWAYS AS (a + 1) STORED)', 'other'],
    ['CREATE INDEX i ON t (a)', 'other'],
    ['DO $$ BEGIN END $$', 'do'],
    ['do language plpgsql $$ BEGIN END $$', 'do'],
    ['GRANT SELECT ON t TO ev_api', 'other'],
    ['REFRESH MATERIALIZED VIEW m', 'other'],
  ])('%s -> %s', (sql, kind) => {
    expect(statementKind(sql)).toBe(kind);
  });
});

describe('bigTablesMentioned', () => {
  it('finds schema-qualified names, quoted or not, and nothing in a longer name', () => {
    expect(bigTablesMentioned('SELECT 1 FROM essentials.legislative_votes v')).toEqual(['essentials.legislative_votes']);
    expect(bigTablesMentioned('FROM "treasury"."budgets" b')).toEqual(['treasury.budgets']);
    expect(bigTablesMentioned('FROM essentials.legislative_votes_archive')).toEqual([]);
    // A migration's header comment names tables all the time (CA_0704's did); only code counts.
    expect(bigTablesMentioned('-- IO: one read of essentials.legislative_votes\nCREATE TEMP TABLE t (a int)')).toEqual([]);
    expect(bigTablesMentioned('/* essentials.legislative_votes */ SELECT 1')).toEqual([]);
    expect(bigTablesMentioned('FROM treasury.budget_categories c JOIN treasury.budgets b ON true').sort())
      .toEqual(['treasury.budget_categories', 'treasury.budgets']);
  });
});

describe('planWholeTableReads (real prod plans)', () => {
  it('REFUSES CA_0704\'s temp-table build: session_id IN (SELECT ... FROM temp) became a Seq Scan', () => {
    const hits = planWholeTableReads(plan('ca0704-rows-subquery.json'), LEADS);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ table: 'essentials.legislative_votes', node: 'Seq Scan' });
  });

  it('PASSES the same statement with a literal session_id list (Bitmap Index Scan on idx_leg_votes_session)', () => {
    expect(planWholeTableReads(plan('ca0704-rows-literal-sessions.json'), LEADS)).toEqual([]);
  });

  it('PASSES a count by session_id (Index Only Scan led by session_id)', () => {
    expect(planWholeTableReads(plan('count-by-session.json'), LEADS)).toEqual([]);
  });

  it('REFUSES an index scan whose condition is not on the index\'s leading column (all of idx_leg_vote)', () => {
    const hits = planWholeTableReads(plan('filter-on-non-indexed-column.json'), LEADS);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ table: 'essentials.legislative_votes', node: 'Index Only Scan', index: 'idx_leg_vote' });
  });

  it('REFUSES an unfiltered count (a parallel Seq Scan)', () => {
    const hits = planWholeTableReads(plan('count-whole-table.json'), LEADS);
    expect(hits).toHaveLength(1);
    expect(hits[0].node).toBe('Seq Scan');
  });
});

describe('planWholeTableReads (shapes)', () => {
  const scan = (extra: Record<string, unknown>) => [{ Plan: { 'Node Type': 'Aggregate', Plans: [extra] } }];

  it('refuses an index scan with no index condition (a full index walk, e.g. for ORDER BY)', () => {
    const hits = planWholeTableReads(scan({
      'Node Type': 'Index Scan', 'Relation Name': 'legislative_votes', Schema: 'essentials', 'Index Name': 'legislative_votes_pkey',
    }), LEADS);
    expect(hits).toHaveLength(1);
    expect(hits[0].reason).toMatch(/no index condition/);
  });

  it('refuses a Bitmap Index Scan that is not led by its index\'s first column, under its heap scan', () => {
    const hits = planWholeTableReads(scan({
      'Node Type': 'Bitmap Heap Scan', 'Relation Name': 'legislative_votes', Schema: 'essentials',
      Plans: [{ 'Node Type': 'Bitmap Index Scan', 'Index Name': 'idx_leg_vote', 'Index Cond': '(legislative_votes.session_id = $1)' }],
    }), LEADS);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ node: 'Bitmap Index Scan', index: 'idx_leg_vote' });
  });

  it('does not read a leading-column name on the RIGHT of a condition as a lead', () => {
    const hits = planWholeTableReads(scan({
      'Node Type': 'Index Scan', 'Relation Name': 'legislative_votes', Schema: 'essentials', 'Index Name': 'idx_leg_vote',
      'Index Cond': '(v.session_id = x.politician_id)',
    }), LEADS);
    expect(hits).toHaveLength(1);
  });

  it('passes a parameterised inner index scan led by the first column', () => {
    expect(planWholeTableReads(scan({
      'Node Type': 'Index Scan', 'Relation Name': 'legislative_votes', Schema: 'essentials', 'Index Name': 'idx_leg_vote',
      'Index Cond': '((v.politician_id = p.id) AND (v.bill_id = b.id))',
    }), LEADS)).toEqual([]);
  });

  it('ignores a Seq Scan on a table that is not on the list, and a TABLESAMPLE scan on one that is', () => {
    expect(planWholeTableReads(scan({ 'Node Type': 'Seq Scan', 'Relation Name': 'politicians', Schema: 'essentials' }), LEADS)).toEqual([]);
    expect(planWholeTableReads(scan({ 'Node Type': 'Sample Scan', 'Relation Name': 'legislative_votes', Schema: 'essentials' }), LEADS)).toEqual([]);
  });

  it('refuses a Seq Scan on every listed table', () => {
    for (const t of BIG_TABLES) {
      const [schema, rel] = t.split('.');
      expect(planWholeTableReads(scan({ 'Node Type': 'Seq Scan', 'Relation Name': rel, Schema: schema }), LEADS)).toHaveLength(1);
    }
  });

  it('refuses an index whose leading key it cannot look up, rather than passing it', () => {
    const hits = planWholeTableReads(scan({
      'Node Type': 'Index Scan', 'Relation Name': 'budgets', Schema: 'treasury', 'Index Name': 'idx_new', 'Index Cond': '(id = 1)',
    }), LEADS);
    expect(hits).toHaveLength(1);
    expect(hits[0].reason).toMatch(/leading key/);
  });
});

describe('parseGuardArgs', () => {
  it('defaults to a 30 s timeout and no override, and leaves the other arguments alone', () => {
    expect(parseGuardArgs(['m.sql', '--verify', 'v.sql'])).toEqual({
      allowReason: null, statementTimeout: '30s', rest: ['m.sql', '--verify', 'v.sql'],
    });
  });

  it('takes the override with its reason, and a timeout', () => {
    expect(parseGuardArgs(['--allow-big-table-read', 'one-off audit', 'm.sql', '--statement-timeout', '10min'])).toEqual({
      allowReason: 'one-off audit', statementTimeout: '10min', rest: ['m.sql'],
    });
  });

  it('refuses an override without a reason, and a malformed timeout', () => {
    expect(() => parseGuardArgs(['m.sql', '--allow-big-table-read'])).toThrow(/reason/);
    expect(() => parseGuardArgs(['--allow-big-table-read', '--statement-timeout', 'm.sql'])).toThrow(/reason/);
    expect(() => parseGuardArgs(['m.sql', '--statement-timeout', 'soon'])).toThrow(/statement-timeout/);
  });

  it('accepts 0 (no timeout) and plain milliseconds', () => {
    expect(parseGuardArgs(['--statement-timeout', '0']).statementTimeout).toBe('0');
    expect(parseGuardArgs(['--statement-timeout', '45000']).statementTimeout).toBe('45000');
  });
});

// A fake client: records every statement, answers EXPLAIN from a table of plans.
function fakeClient(plans: Record<string, unknown>, opts: { explainFails?: RegExp } = {}) {
  const sent: string[] = [];
  return {
    sent,
    executed: () => sent.filter((s) => !/^(EXPLAIN|SAVEPOINT|RELEASE|ROLLBACK TO)/.test(s)),
    async query(text: string) {
      sent.push(text);
      if (text.startsWith('EXPLAIN')) {
        if (opts.explainFails?.test(text)) throw new Error('syntax error at or near "INTO"');
        const key = Object.keys(plans).find((k) => text.includes(k));
        return { rows: [{ 'QUERY PLAN': key ? plans[key] : [{ Plan: { 'Node Type': 'Result' } }] }] };
      }
      return { command: text.split(/\s+/)[0].toUpperCase(), rowCount: 1, rows: [] };
    },
  };
}

describe('runGuardedSql', () => {
  const SEQ = [{ Plan: { 'Node Type': 'Seq Scan', 'Relation Name': 'legislative_votes', Schema: 'essentials' } }];
  const quiet = { log: () => {}, warn: () => {} };

  it('refuses BEFORE running the statement whose plan reads a whole big table, after running those before it', async () => {
    const c = fakeClient({ 'FROM essentials.legislative_votes': SEQ });
    const sql = 'CREATE TEMP TABLE t (a int); INSERT INTO t VALUES (1); CREATE TEMP TABLE r AS SELECT * FROM essentials.legislative_votes; DELETE FROM t;';
    await expect(runGuardedSql(c, sql, { indexLeads: LEADS, ...quiet })).rejects.toThrow(/REFUSED.*essentials\.legislative_votes/s);
    expect(c.executed()).toEqual(['CREATE TEMP TABLE t (a int)', 'INSERT INTO t VALUES (1)']);
  });

  it('wraps every EXPLAIN in a savepoint, so a failed EXPLAIN cannot abort the transaction', async () => {
    const c = fakeClient({}, { explainFails: /INTO v/ });
    const r = await runGuardedSql(c, 'SELECT 1 INTO v FROM essentials.politicians; SELECT 2;', { indexLeads: LEADS, ...quiet });
    expect(c.sent.filter((s) => /^ROLLBACK TO SAVEPOINT/.test(s))).toHaveLength(1);
    expect(c.executed()).toEqual(['SELECT 1 INTO v FROM essentials.politicians', 'SELECT 2']);
    expect(r.notExplained).toBe(1);
  });

  it('with the override, runs the statement and records it', async () => {
    const c = fakeClient({ 'FROM essentials.legislative_votes': SEQ });
    const warns: string[] = [];
    const r = await runGuardedSql(c, 'SELECT count(*) FROM essentials.legislative_votes;', {
      indexLeads: LEADS, allowReason: 'yearly audit', log: () => {}, warn: (s: string) => warns.push(s),
    });
    expect(c.executed()).toEqual(['SELECT count(*) FROM essentials.legislative_votes']);
    expect(r.overridden).toHaveLength(1);
    expect(warns.join('\n')).toMatch(/OVERRIDE.*--allow-big-table-read.*yearly audit/s);
  });

  it('warns loudly on a DO block that names a big table, and runs it (only the timeout guards it)', async () => {
    const c = fakeClient({});
    const warns: string[] = [];
    const r = await runGuardedSql(c, 'DO $$ BEGIN PERFORM 1 FROM essentials.legislative_votes LIMIT 1; END $$;', {
      indexLeads: LEADS, log: () => {}, warn: (s: string) => warns.push(s),
    });
    expect(c.sent.some((s) => s.startsWith('EXPLAIN'))).toBe(false);
    expect(warns.join('\n')).toMatch(/NOT PLAN-CHECKED.*DO block.*essentials\.legislative_votes.*statement_timeout/s);
    expect(r.unchecked).toHaveLength(1);
    expect(c.executed()).toHaveLength(1);
  });

  it('returns one result per statement, in order', async () => {
    const c = fakeClient({});
    const r = await runGuardedSql(c, 'SELECT 1; UPDATE t SET a = 1;', { indexLeads: LEADS, ...quiet });
    expect(r.results.map((x: { command: string }) => x.command)).toEqual(['SELECT', 'UPDATE']);
    expect(r.checked).toBe(2);
  });
});
