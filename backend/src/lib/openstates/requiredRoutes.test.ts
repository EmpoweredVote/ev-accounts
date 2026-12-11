/**
 * Bill-history follow-ups run 4, T1: a session whose stored rows came through a `convert.py --override-routes` file is
 * refused by every Open States writer unless a routes file holding that session's rows is passed
 * (backend/data/bill-history/required-routes.tsv). Run 3 filled 820 ND and 1,790 MI lead sponsors that way; a re-run
 * without the file writes NULL over them.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { planOpenStatesImport, type PlanOptions } from './billHistory.js';
import { parseCrosswalk } from './crosswalk.js';
import type { OverrideRoutes } from './overrideRoutes.js';
import { checkRequiredRoutes, loadRequiredRoutes, parseRequiredRoutes, REQUIRED_ROUTES_PATH, type RequiredRoute } from './requiredRoutes.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(HERE, '__fixtures__', 'mini');
const BACKEND = path.resolve(HERE, '../../..');
const CROSSWALK = [
  'state\topenstates_identifier\tclassification\tstart_year\tend_year\tlegiscan_session_id\theld_by\tnote',
  'WA\t2019-2020\tprimary\t2019\t2020\tnone\topenstates\t',
  'WA\t2023-2024\tprimary\t2023\t2024\t2027\tlegiscan\theld by LegiScan',
].join('\n');
const query: PlanOptions['query'] = async (sql) => {
  if (sql.includes('legislative_sessions')) return { rows: [] };
  if (sql.includes('legislative_politician_id_map')) return { rows: [] };
  throw new Error(`unexpected query: ${sql}`);
};
const HEADER = 'state\topenstates_identifier\tneeds\troutes_file\treason';
const LEADS_ROW: RequiredRoute = { state: 'WA', identifier: '2019-2020', needs: 'leads', routesFile: 'x/wa-routes.json', reason: 'CA_9999: 12 lead sponsors from the record' };
const ROUTES_ROW: RequiredRoute = { ...LEADS_ROW, needs: 'routes', reason: 'CA_9998: 3 sponsors moved by name_overrides.json' };

const plan = (o: Partial<PlanOptions>) => planOpenStatesImport({
  state: 'WA', extractDir: FIXTURE, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query, ...o,
});
const leadsFor = (session: string): OverrideRoutes => ({ votes: {}, sponsorships: {}, leads: { sp9: { session, bill: 'HB 1' } } });
const voteFor = (session: string): OverrideRoutes => ({ votes: { p4: { session, from: null, to: 'ocd-person/D', by: 'label' } }, sponsorships: {} });

describe('required-routes.tsv is parsed strictly', () => {
  it('reads rows and skips # comments', () => {
    const rows = parseRequiredRoutes(['# a note', HEADER, 'ND\t65\tleads\tf.json\tCA_0718: 186 leads'].join('\n'));
    expect(rows).toEqual([{ state: 'ND', identifier: '65', needs: 'leads', routesFile: 'f.json', reason: 'CA_0718: 186 leads' }]);
  });
  it('refuses an unknown need, a missing reason, a wrong header and a repeated session', () => {
    expect(() => parseRequiredRoutes([HEADER, 'ND\t65\tsome\tf.json\tr'].join('\n'))).toThrow(/needs/);
    expect(() => parseRequiredRoutes([HEADER, 'ND\t65\tleads\tf.json\t'].join('\n'))).toThrow(/reason/);
    expect(() => parseRequiredRoutes(['state\tid', 'ND\t65'].join('\n'))).toThrow(/header/);
    expect(() => parseRequiredRoutes([HEADER, 'ND\t65\tleads\tf.json\tr', 'ND\t65\troutes\tf.json\tr'].join('\n'))).toThrow(/twice/);
  });
});

describe('the checked-in registry names the sessions run 3 left a trap in', () => {
  const rows = loadRequiredRoutes();
  const need = (st: string, id: string) => rows.find((r) => r.state === st && r.identifier === id)?.needs;
  it('ND 65th-67S1 and MI 2017-2020 need their lead-sponsor routes files (CA_0718, CA_0721)', () => {
    for (const id of ['65', '66', '67', '67S1']) expect(need('ND', id), `ND ${id}`).toBe('leads');
    for (const id of ['2017-2018', '2019-2020']) expect(need('MI', id), `MI ${id}`).toBe('leads');
    expect(rows.find((r) => r.state === 'ND' && r.identifier === '65')!.routesFile).toMatch(/followups\/nd\/fu6-statefp\/nd-routes\.json$/);
    expect(rows.find((r) => r.state === 'MI' && r.identifier === '2019-2020')!.routesFile).toMatch(/followups\/mi\/fu6-statefp\/mi-routes\.json$/);
  });
  it('SD 2018-2024 leads (task 39), UT 2026 (CA_0610) and NV 82/83 (task 64)', () => {
    for (const id of ['2018', '2019', '2020', '2021', '2022', '2023', '2024']) expect(need('SD', id), `SD ${id}`).toBe('leads');
    expect(need('UT', '2026')).toBe('routes');
    expect(need('NV', '82')).toBe('routes');
    expect(need('NV', '83')).toBe('routes');
  });
  it('every row names a session the crosswalk holds for Open States', async () => {
    const { loadCrosswalk } = await import('./crosswalk.js');
    const cw = loadCrosswalk();
    for (const r of rows) {
      const c = cw.find((x) => x.state === r.state && x.identifier === r.identifier);
      expect(c?.heldBy, `${r.state} ${r.identifier}`).toMatch(/^openstates/);
    }
  });
});

describe('checkRequiredRoutes', () => {
  it('names the session, the flag and the file to pass when no routes file is given', () => {
    expect(() => checkRequiredRoutes({ state: 'WA', identifiers: ['2019-2020'], registry: [LEADS_ROW] }))
      .toThrow(/WA 2019-2020 needs --override-routes[\s\S]*CA_9999[\s\S]*Pass --override-routes x\/wa-routes\.json/);
  });
  it('refuses a routes file that holds no lead for a `leads` session, though it holds other rows of it', () => {
    expect(() => checkRequiredRoutes({ state: 'WA', identifiers: ['2019-2020'], routes: voteFor('2019-2020'), registry: [LEADS_ROW] }))
      .toThrow(/no lead sponsor/);
    expect(() => checkRequiredRoutes({ state: 'WA', identifiers: ['2019-2020'], routes: leadsFor('2023-2024'), registry: [LEADS_ROW] }))
      .toThrow(/no lead sponsor/);
    expect(() => checkRequiredRoutes({ state: 'WA', identifiers: ['2019-2020'], routes: leadsFor('2019-2020'), registry: [LEADS_ROW] })).not.toThrow();
  });
  it('refuses a routes file with no row of a `routes` session', () => {
    expect(() => checkRequiredRoutes({ state: 'WA', identifiers: ['2019-2020'], routes: voteFor('2023-2024'), registry: [ROUTES_ROW] }))
      .toThrow(/no row/);
    expect(() => checkRequiredRoutes({ state: 'WA', identifiers: ['2019-2020'], routes: voteFor('2019-2020'), registry: [ROUTES_ROW] })).not.toThrow();
  });
  it('leaves sessions and states the registry does not list alone', () => {
    expect(() => checkRequiredRoutes({ state: 'WA', identifiers: ['2023-2024'], registry: [LEADS_ROW] })).not.toThrow();
    expect(() => checkRequiredRoutes({ state: 'OR', identifiers: ['2019-2020'], registry: [LEADS_ROW] })).not.toThrow();
  });
  it('a deliberate run without the file needs a written reason', () => {
    for (const waiver of ['', '   ', 'test']) {
      expect(() => checkRequiredRoutes({ state: 'WA', identifiers: ['2019-2020'], registry: [LEADS_ROW], waiver })).toThrow(/reason/);
    }
    expect(checkRequiredRoutes({ state: 'WA', identifiers: ['2019-2020'], registry: [LEADS_ROW], waiver: 'control run, dry: plan without leads' }))
      .toEqual([expect.stringMatching(/WA 2019-2020/)]);
  });
});

describe('the planner refuses before it reads the dump or the database', () => {
  it('refuses a run over a listed session without a routes file, and plans it with one', async () => {
    await expect(plan({ requiredRoutes: [ROUTES_ROW] })).rejects.toThrow(/WA 2019-2020[\s\S]*--override-routes/);
    const [p] = await plan({ requiredRoutes: [ROUTES_ROW], routes: voteFor('2019-2020') });
    expect(p.status).toBe('load');
  });
  it('checks only the sessions it will plan: a LegiScan-held session it skips is not refused', async () => {
    const held: RequiredRoute = { ...ROUTES_ROW, identifier: '2023-2024' };
    const plans = await plan({ sessions: ['2023-2024'], requiredRoutes: [held] });
    expect(plans[0].status).toBe('skip_held');
    await expect(plan({ sessions: ['2023-2024'], requiredRoutes: [held], includeHeld: true })).rejects.toThrow(/WA 2023-2024/);
  });
  it('reads the checked-in registry by default', async () => {
    // ND 65 is listed; the extract folder does not exist, so only the registry check can refuse first.
    await expect(planOpenStatesImport({
      state: 'ND', extractDir: path.join(os.tmpdir(), 'no-such-extract'), sessions: ['65'],
      crosswalk: parseCrosswalk(['state\topenstates_identifier\tclassification\tstart_year\tend_year\tlegiscan_session_id\theld_by\tnote',
        'ND\t65\tprimary\t2017\t2017\tnone\topenstates\t'].join('\n')), query,
    })).rejects.toThrow(/ND 65[\s\S]*nd-routes\.json/);
  });
});

describe('each writer exits non-zero with the message (no database reached)', () => {
  const tsx = path.join(BACKEND, 'node_modules', '.bin', 'tsx');
  const env = {
    PATH: process.env.PATH ?? '', HOME: os.tmpdir(), NODE_ENV: 'test',
    DATABASE_URL: 'postgres://nobody:nothing@127.0.0.1:1/none', SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_ANON_KEY: 'x',
    SUPABASE_SERVICE_ROLE_KEY: 'x', READRANK_TOKEN_SECRET: 'x', ADMIN_INGEST_TOKEN: 'x',
  };
  const run = (script: string, args: string[]) => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'req-routes-')); // no .env here: dotenv finds nothing
    return spawnSync(tsx, [path.join(BACKEND, 'scripts', 'bill-history', script), ...args], { cwd, env, encoding: 'utf8', timeout: 60_000 });
  };
  const extract = path.join(os.tmpdir(), 'no-such-extract', 'extracts', '2026-11', 'nd');
  it.each([
    ['openstates-import.ts', ['--state', 'ND', '--extract', extract, '--sessions', '65,66']],
    ['bill-copies-cleanup.ts', ['--state', 'ND', '--extract', extract, '--sessions', '67']],
    ['openstates-merge.ts', ['--state', 'MI', '--extract', extract, '--identifier', '2019-2020']],
  ])('%s', (script, args) => {
    const r = run(script, args);
    expect(r.status, r.stderr + r.stdout).not.toBe(0);
    expect(r.stderr).toMatch(/needs --override-routes/);
    expect(r.stderr).toMatch(/--without-required-routes/);
  }, 90_000);
  it('openstates-import.ts refuses an empty written reason', () => {
    const r = run('openstates-import.ts', ['--state', 'ND', '--extract', extract, '--sessions', '65', '--without-required-routes', ' ']);
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/reason/);
  }, 90_000);
});

it('REQUIRED_ROUTES_PATH is the checked-in file', () => {
  expect(REQUIRED_ROUTES_PATH).toBe(path.join(BACKEND, 'data', 'bill-history', 'required-routes.tsv'));
  expect(fs.existsSync(REQUIRED_ROUTES_PATH)).toBe(true);
});
