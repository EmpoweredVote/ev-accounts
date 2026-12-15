/** `npm run season:ready`: exit 0 ready, 1 not ready (each reason printed), 2 usage. */
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runSeasonReady } from './cli.js';
import { batch, code, decision, put, queue, report, REV, SEASON, TOPIC_ID, tempRoot } from './testkit.js';

function fakeDb(pin = REV(1)) {
  const calls: { sql: string; params: unknown[] }[] = [];
  return {
    calls,
    query: async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      if (sql.includes('FROM inform.seasons')) return { rows: [{ id: SEASON.id, number: SEASON.number, name: 'Season 3', status: 'draft' }] };
      if (sql.includes('inform.season_questions')) return { rows: [{ topic_id: TOPIC_ID(1), key: 'aa', revision_id: pin }] };
      if (sql.includes('inform.topic_research_outcomes')) return { rows: [{ topic_id: TOPIC_ID(1), outcome: 'seated', n: 2 }] };
      return { rows: [] };
    },
  };
}

function readyRoot() {
  const r = tempRoot();
  decision(r.research, 'aa', 'keep', { audit: { revision_id: REV(1) } });
  queue(r.research, 'aa', ['ks']);
  batch(r.research, 'aa', 'ks-01', { names: { p1: 'Jane Example' } });
  report(r.research, 'aa');
  code(r.research, 'aa', 'p1');
  put(join(r.research, 'scorecard.tsv'),
    'date\ttopic\tstage\tunit\tsessions\tweighted_units\thours\tquestions\tproposal_ids\twaits_5min\tin_scope\tplaced\tblank\tone_person\tlessons\n' +
    '2026-12-10\taa\t5\tks\t1\t12.5\t3\t1\t\t0\t30\t20\t10\t0\t1\n');
  return r;
}

async function run(args: string[], db = fakeDb()) {
  let out = '';
  const code = await runSeasonReady(args, { query: db.query, write: (s) => { out += s; } });
  return { code, out, db };
}

const base = (r: ReturnType<typeof tempRoot>) => ['--research-root', r.research, '--out', r.out, '--repo-root', r.repoRoot];

describe('season:ready', () => {
  it('exit 2 without --season, or with an unknown flag', async () => {
    const r = tempRoot();
    expect((await run(base(r))).code).toBe(2);
    expect((await run(['--season', 'draft', '--bogus', ...base(r)])).code).toBe(2);
  });

  it('exit 0 when every topic is ready; writes SEASON.md and the topic pages; prints no name', async () => {
    const r = readyRoot();
    const { code, out } = await run(['--season', 'draft', ...base(r)]);
    expect(out).toMatch(/ready/i);
    expect(code).toBe(0);
    expect(existsSync(join(r.out, 'SEASON.md'))).toBe(true);
    expect(readFileSync(join(r.out, 'topics', 'aa.md'), 'utf8')).toMatch(/Jane Example/);
    expect(out).not.toMatch(/Jane Example/);
  });

  it('exit 1 when a topic is not ready, printing each reason', async () => {
    const r = readyRoot();
    const { code, out } = await run(['--season', 'draft', ...base(r)], fakeDb(REV(9)));
    expect(code).toBe(1);
    expect(out).toMatch(/aa: not ready/);
    expect(out).toMatch(/audit measured/);
  });

  it('the season is not ready when the scorecard has no row for a topic', async () => {
    const r = readyRoot();
    put(join(r.research, 'scorecard.tsv'), 'date\ttopic\n');
    const { code, out } = await run(['--season', 'draft', ...base(r)]);
    expect(code).toBe(1);
    expect(out).toMatch(/scorecard/);
  });

  it('--write-record inserts the record with the sha256 of SEASON.md when ready', async () => {
    const r = readyRoot();
    const { code, db } = await run(['--season', 'draft', '--write-record', ...base(r)]);
    expect(code).toBe(0);
    const ins = db.calls.filter((c) => /^\s*INSERT/i.test(c.sql));
    expect(ins).toHaveLength(1);
    const sha = createHash('sha256').update(readFileSync(join(r.out, 'SEASON.md'))).digest('hex');
    expect(ins[0].params[0]).toBe(SEASON.id);
    expect(ins[0].params[1]).toBe('season:ready');
    expect(ins[0].params[2]).toBe(sha);
    expect(JSON.parse(String(ins[0].params[3])).topics[0].revision_id).toBe(REV(1));
  });

  it('--write-record writes nothing when the season is not ready', async () => {
    const r = readyRoot();
    const { code, db } = await run(['--season', 'draft', '--write-record', ...base(r)], fakeDb(REV(9)));
    expect(code).toBe(1);
    expect(db.calls.filter((c) => /^\s*INSERT/i.test(c.sql))).toHaveLength(0);
  });
});
