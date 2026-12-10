/**
 * The transition fields have now drifted TWICE, in opposite layers, and both times every test was
 * green. CC_0341 added them to one read path and not the others; transitionDisplay.ts answered
 * that by making the MAPPING single-source. A measurement on 2026-12-07 then found the browse paths calling that
 * mapper faithfully over rows whose query never joined office_next_term — a correct mapper with
 * nothing to map. Karen Ruth Bass showed "-> Nithya Raman" on an address search and plain "Bass"
 * on browse and on her own profile.
 *
 * So these tests pin the CALLERS, not the fragment: a test that only checked
 * SEAT_TRANSITION_SELECT_SQL would have passed throughout both incidents.
 */
import { vi, describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./cache.js', () => ({
  cache: {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined),
  },
}));

import { pool } from './db.js';
import { SEAT_TRANSITION_SELECT_SQL, SEAT_TRANSITION_JOINS_SQL } from './transitionQuery.js';
import {
  getPoliticiansByArea,
  getPoliticiansByGovernmentList,
  getStatewideOfficials,
  getFederalOfficials,
} from './essentialsBrowseService.js';
import { getPoliticianById } from './essentialsService.js';

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, rel), 'utf-8');

describe('the fragments agree with each other', () => {
  it('selects only from the three tables the joins bring in', () => {
    const aliases = new Set(
      [...SEAT_TRANSITION_SELECT_SQL.matchAll(/^\s*(?:to_char\()?([a-z_]+)\./gm)].map((m) => m[1])
    );
    expect([...aliases].sort()).toEqual(['inc', 'ont', 'opw']);
    for (const alias of aliases) {
      expect(SEAT_TRANSITION_JOINS_SQL, `the joins must define ${alias}`).toMatch(
        new RegExp(`\\b${alias}\\b ON `)
      );
    }
  });

  it('keeps every join LEFT — an inner one would empty almost every result', () => {
    const joins = SEAT_TRANSITION_JOINS_SQL.split('\n')
      .filter((l) => !l.trim().startsWith('--'))
      .filter((l) => /JOIN/.test(l));
    expect(joins).toHaveLength(3);
    for (const line of joins) expect(line.trim()).toMatch(/^LEFT JOIN /);
  });

  it('puts no condition on the next-term join beyond the office key — see the is_vacant trap', () => {
    const line = SEAT_TRANSITION_JOINS_SQL.split('\n').find((l) =>
      l.includes('essentials.office_next_term')
    );
    expect(line?.trim()).toBe('LEFT JOIN essentials.office_next_term ont ON ont.office_id = o.id');
  });

  it('formats both dates in SQL, because a raw date column stringifies to "Thu Jan 14"', () => {
    expect(SEAT_TRANSITION_SELECT_SQL).toContain("to_char(ont.term_start, 'YYYY-MM-DD') AS incoming_on");
    expect(SEAT_TRANSITION_SELECT_SQL).toContain(
      "to_char(opw.election_date, 'YYYY-MM-DD') AS pending_election_date"
    );
  });

  it('names every column transitionDisplay.mapTransitionFields reads', () => {
    const mapper = read('./transitionDisplay.ts');
    const columns = [...mapper.matchAll(/row\.([a-z_]+)/g)].map((m) => m[1]);
    const needed = columns.filter((c) => !c.startsWith('group_'));
    expect(needed.length).toBeGreaterThan(4);
    for (const column of new Set(needed)) {
      expect(SEAT_TRANSITION_SELECT_SQL, `${column} is read by the mapper`).toContain(`AS ${column}`);
    }
  });

  it('leaves seat_group out — it is a fact about a body, not about a person', () => {
    expect(SEAT_TRANSITION_SELECT_SQL).not.toContain('group_id');
    expect(SEAT_TRANSITION_JOINS_SQL).not.toContain('district_seat_group');
  });
});

describe('no read path hand-rolls these columns any more', () => {
  const files = fs
    .readdirSync(__dirname)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'transitionQuery.ts');

  it('only transitionQuery.ts writes the transition SELECT', () => {
    const offenders = files.filter((f) => read('./' + f).includes('AS incoming_holder_id'));
    expect(offenders).toEqual([]);
  });

  it('only transitionQuery.ts writes the office_next_term join', () => {
    // The ARRIVING lateral in getPoliticianById is the one legitimate other use: it asks the
    // opposite question (what is this person about to hold) and joins FROM the politician.
    const offenders = files.filter((f) => {
      const src = read('./' + f);
      return src
        .split('\n')
        .some((l) => /LEFT JOIN essentials\.office_next_term/.test(l));
    });
    expect(offenders).toEqual([]);
  });

  it('every query that selects the fragment also joins it', () => {
    for (const f of files) {
      const src = read('./' + f);
      const selects = src.split('${SEAT_TRANSITION_SELECT_SQL}').length - 1;
      const joins = src.split('${SEAT_TRANSITION_JOINS_SQL}').length - 1;
      expect(joins, `${f}: ${selects} selects but ${joins} joins`).toBe(selects);
    }
  });
});

describe('the browse paths ISSUE the join — the half the browse paths were missing', () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
    vi.mocked(pool.query).mockImplementation((async (sql: unknown) => {
      const text = typeof sql === 'string' ? sql : String((sql as { text?: string })?.text ?? '');
      if (/version/i.test(text)) return { rows: [{ version: '7' }] } as never;
      if (/seed_geo_id/i.test(text)) {
        return {
          rows: [
            { seed_geo_id: '0644000', seed_mtfcc: 'G4110', pairs: [{ geo_id: '0644000', mtfcc: 'G4110' }] },
          ],
        } as never;
      }
      return { rows: [] } as never;
    }) as never);
  });

  const sqlIssued = () =>
    vi
      .mocked(pool.query)
      .mock.calls.map(([sql]) => (typeof sql === 'string' ? sql : String((sql as { text?: string })?.text ?? '')));

  const cases: Array<[string, () => Promise<unknown>]> = [
    ['browse/by-area', () => getPoliticiansByArea('0644000', 'G4110')],
    ['browse/by-government-list', () => getPoliticiansByGovernmentList(['0644000'], 'CA')],
    ['browse/states/:st/officials', () => getStatewideOfficials('CA')],
    ['the federal list', () => getFederalOfficials()],
    ['politicians/:id', () => getPoliticianById('00000000-0000-0000-0000-000000000000')],
  ];

  for (const [name, run] of cases) {
    it(`${name} selects the successor and joins office_next_term`, async () => {
      await run().catch(() => undefined);
      const withTransition = sqlIssued().filter((s) => s.includes('AS incoming_holder_name'));
      expect(withTransition.length, `${name} issued no query selecting the successor`).toBeGreaterThan(0);
      for (const sql of withTransition) {
        expect(sql).toContain('LEFT JOIN essentials.office_next_term ont ON ont.office_id = o.id');
        expect(sql).toContain('LEFT JOIN essentials.politicians inc ON inc.id = ont.politician_id');
      }
    });
  }
});

describe('getPoliticianById keeps the two opposite questions apart', () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
    vi.mocked(pool.query).mockResolvedValue({ rows: [] } as never);
  });

  it('does not let the ARRIVING lateral reuse the alias of the successor join', async () => {
    await getPoliticianById('00000000-0000-0000-0000-000000000000').catch(() => undefined);
    const sql = vi
      .mocked(pool.query)
      .mock.calls.map(([s]) => (typeof s === 'string' ? s : ''))
      .find((s) => s.includes('arriving_office_title'));
    expect(sql, 'the profile query should have been issued').toBeDefined();
    // A second `ont` inside the lateral is legal SQL that silently shadows the outer one — the
    // exact way "who is succeeding this person" could start answering "what are they taking".
    expect(sql).toContain('FROM essentials.office_next_term arr_ont');
    expect(sql).not.toContain('FROM essentials.office_next_term ont');
  });

  it('returns the successor fields through the shared mapper, not a hand-written copy', () => {
    const src = read('./essentialsService.ts');
    const start = src.indexOf('export async function getPoliticianById');
    const body = src.slice(start, src.indexOf('export interface ChamberSummary', start));
    expect(body).toContain('...mapTransitionFields(row)');
    expect(body).not.toMatch(/incoming_holder_name:\s*row\./);
  });
});
