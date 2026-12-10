/**
 * sessionPersonRoutes.test.ts — a reviewed per-session route for a LegiScan people_id (task 87). What it pins:
 *   - the file parses, and a malformed or duplicated row is refused;
 *   - bridgeFromPeople credits a routed id to the route's politician in ITS session, even though the id map names someone
 *     else, and never pairs the routed people record by seat nor writes an id-map row for it;
 *   - in any other session the id map's row still decides (MO 2169: 23316 is Donnie Brown's own 2025 record);
 *   - the checked-in file holds the MO 2239 row.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const queryMock = vi.hoisted(() => vi.fn());
vi.mock('../db.js', () => ({ pool: { query: (...a: unknown[]) => queryMock(...a) } }));
vi.mock('./client.js', () => ({ legiscanQuery: vi.fn() }));

const { parseSessionPersonRoutes, loadSessionPersonRoutes, applySessionPersonRoutes } = await import('./sessionPersonRoutes.js');
const { bridgeFromPeople } = await import('./importer.js');

const HEADER = 'legiscan_session_id\tstate\tpeople_id\tlegiscan_record\tto_politician_id\tto_name\tevidence\tchecked\tnote';
const DONNIE = 'a625f249-b668-43dd-ac58-5322c38a3502';
const CHRIS = '8891787b-53b6-48b9-8b6f-afbcfc1a3bf5';
const row = (over: Partial<Record<'sid' | 'pid' | 'to' | 'url' | 'checked', string>> = {}) =>
  [over.sid ?? '2239', 'MO', over.pid ?? '23316', 'Donnie Brown (Rep HD-149)', over.to ?? CHRIS, 'Chris Brown (Rep HD-016)',
    over.url ?? 'https://documents.house.mo.gov/billtracking/bills261/jrnpdf/jrn028.pdf', over.checked ?? '2026-12-08', 'note'].join('\t');

describe('parseSessionPersonRoutes', () => {
  it('parses a row and skips comments', () => {
    const r = parseSessionPersonRoutes(`# c\n${HEADER}\n${row()}\n`);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ legiscanSessionId: 2239, peopleId: 23316, toPoliticianId: CHRIS });
  });
  it('refuses a bad header, a non-uuid target, a non-URL evidence, a bad date and a duplicate', () => {
    expect(() => parseSessionPersonRoutes(`x\ty\n${row()}`)).toThrow(/header/);
    expect(() => parseSessionPersonRoutes(`${HEADER}\n${row({ to: 'Chris Brown' })}`)).toThrow(/uuid/);
    expect(() => parseSessionPersonRoutes(`${HEADER}\n${row({ url: 'the journal' })}`)).toThrow(/URL/);
    expect(() => parseSessionPersonRoutes(`${HEADER}\n${row({ checked: 'today' })}`)).toThrow(/date/);
    expect(() => parseSessionPersonRoutes(`${HEADER}\n${row()}\n${row()}`)).toThrow(/twice/);
  });
  it('the checked-in file routes MO 2239 people_id 23316 to Chris Brown', () => {
    const r = loadSessionPersonRoutes().filter((x) => x.legiscanSessionId === 2239 && x.peopleId === 23316);
    expect(r.map((x) => x.toPoliticianId)).toEqual([CHRIS]);
  });
  it('applySessionPersonRoutes touches only its session', () => {
    const routes = parseSessionPersonRoutes(`${HEADER}\n${row()}`);
    const m = new Map([[23316, DONNIE]]);
    expect(applySessionPersonRoutes(m, routes, 2169)).toHaveLength(0);
    expect(m.get(23316)).toBe(DONNIE);
    expect(applySessionPersonRoutes(m, routes, 2239)).toHaveLength(1);
    expect(m.get(23316)).toBe(CHRIS);
  });
});

describe('bridgeFromPeople with a session route', () => {
  const writes: string[] = [];
  beforeEach(() => {
    writes.length = 0;
    queryMock.mockReset();
    queryMock.mockImplementation(async (sql: string) => {
      // The id map names Donnie Brown for 23316 and Chris Brown for 22386, as on production.
      if (/^\s*SELECT id_value, politician_id FROM essentials.legislative_politician_id_map/.test(sql)) {
        return { rows: [{ id_value: '23316', politician_id: DONNIE }, { id_value: '22386', politician_id: CHRIS }] };
      }
      if (/^\s*SELECT/.test(sql)) return { rows: [] };
      writes.push(sql);
      return { rows: [], rowCount: 0 };
    });
  });
  const people = [
    { people_id: 23316, name: 'Donnie Brown', first_name: 'Donnie', role: 'Rep', district: 'HD-149' },
    { people_id: 22386, name: 'Chris Brown', first_name: 'Chris', role: 'Rep', district: 'HD-016' },
  ];
  const routes = parseSessionPersonRoutes(`${HEADER}\n${row()}`);

  it('in the routed session, 23316 goes to Chris Brown and nothing is written', async () => {
    const { bridge } = await bridgeFromPeople(people, 2239, 'MO', false, routes);
    expect(bridge.get(23316)).toBe(CHRIS);
    expect(bridge.get(22386)).toBe(CHRIS);
    expect(writes).toEqual([]);
  });
  it('in another session, the id map decides: 23316 stays Donnie Brown', async () => {
    const { bridge } = await bridgeFromPeople(people, 2169, 'MO', false, routes);
    expect(bridge.get(23316)).toBe(DONNIE);
  });
  it('a routed id with no id-map row is not paired by seat and gets no id-map row', async () => {
    queryMock.mockImplementation(async (sql: string) => {
      // Donnie Brown held HD-149 and has a trusted Open States id: without the route, the seat rule pairs 23316 with him.
      if (/^\s*SELECT s\.pid/.test(sql)) return { rows: [{ pid: DONNIE, full_name: 'Donnie Brown', ch: 'lower', label: '149', tail: '', trusted_os: true }] };
      if (/^\s*SELECT/.test(sql)) return { rows: [] };
      writes.push(sql);
      return { rows: [], rowCount: 0 };
    });
    const without = await bridgeFromPeople([people[0]], 2239, 'MO', true, []);
    expect(without.bridge.get(23316)).toBe(DONNIE); // the seat rule's answer, which the route must override
    const { bridge, unmatched } = await bridgeFromPeople([people[0]], 2239, 'MO', false, routes);
    expect(bridge.get(23316)).toBe(CHRIS);
    expect(unmatched).toEqual([]);
    expect(writes).toEqual([]);
  });
});
