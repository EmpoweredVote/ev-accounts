import { describe, expect, it } from 'vitest';
import {
  findPending, formatSkippedList, mergeLists, parseSkippedList, planFills, rowsFromDiskImportReport,
  linkedNotLoadedRows, rowsFromOpenStatesPlans, rowsFromSupplementReport, type SkippedRow,
} from './skippedPeople.js';

const S1 = '11111111-0000-0000-0000-000000000001';
const S2 = '22222222-0000-0000-0000-000000000002';
const P1 = 'aaaaaaaa-0000-0000-0000-000000000001';
const P2 = 'bbbbbbbb-0000-0000-0000-000000000002';

const row = (over: Partial<SkippedRow> = {}): SkippedRow => ({
  state: 'MO', source: 'legiscan', loader: 'legiscan-supplement', sessionId: S1, session: '2018', legiscanSession: '1500',
  flags: '--no-chamber', personId: '18098', name: 'Peter Merideth', role: 'Rep', district: 'HD-080', votes: 738,
  sponsorships: 12, reason: 'not_held', report: 'disk-gaps/mo/apply-2018.json', ...over,
});

describe('the skipped-people list file', () => {
  it('reads back exactly what it wrote, sorted, with a header', () => {
    const rows = [row({ session: '2019', sessionId: S2 }), row(), row({ source: 'openstates', loader: 'openstates-import', personId: 'ocd-person/x', legiscanSession: '', flags: '' })];
    const text = formatSkippedList(rows);
    expect(text.split('\n')[0].startsWith('#')).toBe(true);
    const back = parseSkippedList(text);
    expect(back).toHaveLength(3);
    // Fill order: Open States first, then the LegiScan loaders.
    expect(back[0].loader).toBe('openstates-import');
    expect(back.map((r) => r.session)).toEqual(['2018', '2018', '2019']);
    expect(back.find((r) => r.source === 'openstates')!.personId).toBe('ocd-person/x');
    expect(formatSkippedList(back)).toBe(text);
  });

  it('refuses a tab or a newline inside a value', () => {
    expect(() => formatSkippedList([row({ name: 'A\tB' })])).toThrow(/tab/);
  });

  it('refuses a line with the wrong number of columns', () => {
    const text = formatSkippedList([row()]).replace('Peter Merideth\t', '');
    expect(() => parseSkippedList(text)).toThrow(/columns/);
  });
});

describe('rows from the importers\' reports', () => {
  it('takes a supplement report\'s skipped people with its flags and session', () => {
    const rows = rowsFromSupplementReport({
      state: 'WI', identifier: '2019', legiscanSession: 1641, sessionId: S1, mode: 'apply', ignoreChamber: true,
      pairedOnly: false, foldedFrom: null, storedTotalsUnknown: false,
      skippedPeople: [{ peopleId: 16124, name: 'Kenneth Skowronski', role: 'Rep', district: 'HD-082', reason: 'not_held', votes: 173, sponsorships: 786 }],
    }, 'wi/apply-2019.json');
    expect(rows).toEqual([{
      state: 'WI', source: 'legiscan', loader: 'legiscan-supplement', sessionId: S1, session: '2019', legiscanSession: '1641',
      flags: '--no-chamber', personId: '16124', name: 'Kenneth Skowronski', role: 'Rep', district: 'HD-082', votes: 173,
      sponsorships: 786, reason: 'not_held', report: 'wi/apply-2019.json',
    }]);
  });

  it('carries every planner flag a supplement run used', () => {
    const [r] = rowsFromSupplementReport({
      state: 'VA', identifier: '2021', legiscanSession: 1828, sessionId: S1, mode: 'dry-run', ignoreChamber: false, pairedOnly: true,
      foldedFrom: '2021-03-31', storedTotalsUnknown: true, carryOver: true,
      skippedPeople: [{ peopleId: 1, name: 'X', role: 'Sen', district: 'SD-001', reason: 'not_held', votes: 1, sponsorships: 0 }],
    }, 'r.json');
    expect(r.flags).toBe('--legiscan-session 1828 --folded-from 2021-03-31 --paired-only --stored-totals-unknown --carry-over');
  });

  it('refuses a control report (its people are a tampered plan)', () => {
    expect(() => rowsFromSupplementReport({ state: 'WI', identifier: '2019', legiscanSession: 1, sessionId: S1, mode: 'control', skippedPeople: [] }, 'c.json')).toThrow(/control/);
  });

  it('takes Open States unmatched people that carry a person id, with seat from the extract', () => {
    const rows = rowsFromOpenStatesPlans('WI', [{
      identifier: '2017 Regular Session', status: 'load',
      unmatched: [
        { personId: 'ocd-person/ba32', name: 'Berceau', reason: 'not_held', votes: 0, sponsorships: 430 },
        { personId: 'Smith', name: 'Smith', reason: 'no_person_id', votes: 5, sponsorships: 0 },
        { personId: 'ocd-person/zero', name: 'Nobody', reason: 'not_held', votes: 0, sponsorships: 0 },
      ],
    }, { identifier: '2015 Regular Session', status: 'skip_held', unmatched: [] }], new Map([['2017 Regular Session', S1]]),
    new Map([['ocd-person/ba32', { role: 'lower', district: '77' }]]), 'wi/dry.json');
    expect(rows).toEqual([{
      state: 'WI', source: 'openstates', loader: 'openstates-import', sessionId: S1, session: '2017 Regular Session',
      legiscanSession: '', flags: '', personId: 'ocd-person/ba32', name: 'Berceau', role: 'lower', district: '77', votes: 0,
      sponsorships: 430, reason: 'not_held', report: 'wi/dry.json',
    }]);
  });

  it('refuses an Open States session it cannot place in the database', () => {
    expect(() => rowsFromOpenStatesPlans('WI', [{ identifier: '2019', status: 'load', unmatched: [{ personId: 'ocd-person/a', name: 'A', reason: 'not_held', votes: 1, sponsorships: 0 }] }],
      new Map(), new Map(), 'r')).toThrow(/2019/);
  });

  it('takes a disk-import report\'s people with the seat its leads give', () => {
    const rows = rowsFromDiskImportReport({
      state: 'TX', sessions: [{ identifier: '1429', unmatched: [{ personId: '777', name: 'Old Senator', reason: 'not_held', votes: 0, sponsorships: 9 }] }],
      leads: [{ peopleId: 777, role: 'Sen', district: 'SD-030' }],
    }, new Map([['1429', S2]]), '--chamber lower', 'tx/disk.json');
    expect(rows).toEqual([{
      state: 'TX', source: 'legiscan', loader: 'legiscan-disk-import', sessionId: S2, session: '1429', legiscanSession: '1429',
      flags: '--chamber lower', personId: '777', name: 'Old Senator', role: 'Sen', district: 'SD-030', votes: 0, sponsorships: 9,
      reason: 'not_held', report: 'tx/disk.json',
    }]);
  });

  it('a folded special (another LegiScan dataset in the same session) is its own group', () => {
    const regular = row({ legiscanSession: '1759', personId: '1' });
    const special = row({ legiscanSession: '1828', personId: '2', flags: '--legiscan-session 1828 --folded-from 2021-03-31' });
    expect(mergeLists([regular], [special]).map((r) => r.personId).sort()).toEqual(['1', '2']);
  });

  it('a disk-loaded session lists people linked after its load whose votes it lacks (a fresh dry run counts them as held)', () => {
    const rows = linkedNotLoadedRows({
      state: 'WI', session: '1737', sessionId: S2, flags: '', report: 'audit',
      people: [
        { peopleId: '13308', name: 'Chris Taylor', role: 'Rep', district: 'HD-076', votes: 2 },
        { peopleId: '15', name: 'Held And Loaded', role: 'Rep', district: 'HD-001', votes: 2 },
        { peopleId: '16', name: 'Not Linked', role: 'Rep', district: 'HD-002', votes: 2 },
        { peopleId: '17', name: 'No Votes', role: 'Rep', district: 'HD-003', votes: 0 },
      ],
      bridge: new Map([['13308', P1], ['15', P2], ['17', P1]]),
      storedVotes: new Map([[P2, 2]]),
    });
    expect(rows).toEqual([{
      state: 'WI', source: 'legiscan', loader: 'legiscan-disk-import', sessionId: S2, session: '1737', legiscanSession: '1737',
      flags: '', personId: '13308', name: 'Chris Taylor', role: 'Rep', district: 'HD-076', votes: 2, sponsorships: 0,
      reason: 'linked_not_loaded', report: 'audit',
    }]);
  });

  it('a new report replaces its own session\'s rows and keeps every other session', () => {
    const old = [row(), row({ session: '2019', sessionId: S2, personId: '5' })];
    const fresh = [row({ personId: '6' })];
    const m = mergeLists(old, fresh);
    expect(m.map((r) => `${r.session}:${r.personId}`).sort()).toEqual(['2018:6', '2019:5']);
  });
});

describe('findPending — who was added and whose votes have not loaded', () => {
  const rows = [
    row({ personId: '100', votes: 50 }),                                   // linked, loaded
    row({ personId: '200', votes: 40 }),                                   // linked, not loaded
    row({ personId: '300', votes: 30 }),                                   // not linked: waits
    row({ personId: '400', votes: 20 }),                                   // only a name row: waits
    row({ personId: '500', votes: 0, sponsorships: 7 }),                   // linked, sponsorships only, none stored
  ];
  const idMap = [
    { idType: 'legiscan', idValue: '100', politicianId: P1, method: 'manual' },
    { idType: 'legiscan', idValue: '200', politicianId: P2, method: 'seat' },
    { idType: 'legiscan', idValue: '400', politicianId: P2, method: 'name' },
    { idType: 'legiscan', idValue: '500', politicianId: P1, method: 'id_crosswalk' },
  ];
  const stored = new Map([[`${P1}|${S1}`, { votes: 50, legiscanVotes: 50, links: 0 }]]);

  it('sorts each row into loaded, pending or waiting (trusted ids only)', () => {
    const r = findPending(rows, idMap, stored);
    expect(r.loaded.map((x) => x.row.personId)).toEqual(['100']);
    expect(r.pending.map((x) => [x.row.personId, x.politicianId])).toEqual([['200', P2], ['500', P1]]);
    expect(r.waiting.map((x) => x.personId)).toEqual(['300', '400']);
  });

  it('a Open States row matches only an openstates id, never a LegiScan one of the same value', () => {
    const os = row({ source: 'openstates', loader: 'openstates-import', personId: '100' });
    expect(findPending([os], idMap, new Map()).waiting).toHaveLength(1);
  });

  it('with --ids, only those people, loaded or not', () => {
    const r = findPending(rows, idMap, stored, new Set(['legiscan:100']));
    expect(r.pending.map((x) => x.row.personId)).toEqual(['100']);
    expect(r.loaded).toHaveLength(0);
  });

  it('refuses a LegiScan id on two people (it is not a link)', () => {
    const two = [...idMap, { idType: 'legiscan', idValue: '200', politicianId: P1, method: 'manual' }];
    expect(findPending(rows, two, stored).waiting.map((x) => x.personId)).toContain('200');
  });
});

describe('planFills — the commands, dry run first', () => {
  const ctx = { datasets: '/ds', extracts: '/ex', outDir: '/out', apply: false, crosswalk: [
    { state: 'MO', identifier: '2018', startYear: 2018 }, { state: 'MD', identifier: '2021', startYear: 2021 },
    { state: 'WI', identifier: '2019', startYear: 2019 }, { state: 'SD', identifier: '2019', startYear: 2019 },
  ] };
  const p = (r: SkippedRow, politicianId: string, legiscanVotes = 0) => ({ row: r, politicianId, legiscanVotes });

  it('Open States first, then the LegiScan step of the same session; one supplement run per session', () => {
    const { commands, refused } = planFills([
      p(row({ personId: '200' }), P2),
      p(row({ personId: '500' }), P1),
      p(row({ source: 'openstates', loader: 'openstates-import', personId: 'ocd-person/a', flags: '', legiscanSession: '' }), P2),
    ], ctx);
    expect(refused).toEqual([]);
    expect(commands.map((c) => c.args.join(' '))).toEqual([
      'scripts/bill-history/openstates-import.ts --state MO --extract /ex/mo --sessions 2018 --only-people ' + P2,
      'scripts/bill-history/legiscan-supplement.ts --state MO --identifier 2018 --datasets /ds --no-chamber --out /out/legiscan-supplement-MO-2018-1500.dry.json',
    ]);
  });

  it('a folded special gets its own supplement run with its own flags and report file', () => {
    const { commands } = planFills([p(row({ state: 'VA', session: '2021', legiscanSession: '1759', flags: '' }), P1),
      p(row({ state: 'VA', session: '2021', legiscanSession: '1828', flags: '--legiscan-session 1828 --folded-from 2021-03-31' }), P2)], ctx);
    expect(commands.map((c) => c.args.slice(6).join(' '))).toEqual([
      '/ds --out /out/legiscan-supplement-VA-2021-1759.dry.json',
      '/ds --legiscan-session 1828 --folded-from 2021-03-31 --out /out/legiscan-supplement-VA-2021-1828.dry.json',
    ]);
  });

  it('--apply adds --apply and an apply report file', () => {
    const { commands } = planFills([p(row(), P2)], { ...ctx, apply: true });
    expect(commands[0].args.slice(-3)).toEqual(['--out', '/out/legiscan-supplement-MO-2018-1500.apply.json', '--apply']);
  });

  it('an Open States fill for someone the session already holds from LegiScan writes no votes (--no-votes)', () => {
    const os = (id: string) => row({ source: 'openstates', loader: 'openstates-import', personId: id, flags: '', legiscanSession: '' });
    const { commands } = planFills([p(os('a'), P1, 120), p(os('b'), P2, 0)], ctx);
    expect(commands.map((c) => c.args.slice(-3).join(' '))).toEqual([
      `2018 --only-people ${P2}`,
      `--only-people ${P1} --no-votes`,
    ]);
  });

  it('a disk-loaded session gets --only-people with the load\'s own flags', () => {
    const d = row({ state: 'TX', loader: 'legiscan-disk-import', session: '1429', legiscanSession: '1429', flags: '--chamber lower' });
    const { commands } = planFills([p(d, P1), p({ ...d, personId: '9' }, P2)], ctx);
    expect(commands.map((c) => c.args.join(' '))).toEqual([
      `scripts/bill-history/legiscan-disk-import.ts --state TX --datasets /ds --sessions 1429 --chamber lower --only-people ${P1},${P2}`,
    ]);
  });

  it('refuses Open States fills on MD 2020-2024 (old dates) and SD (needs the routes file)', () => {
    const os = (state: string, session: string) => row({ state, session, source: 'openstates', loader: 'openstates-import', personId: 'ocd-person/q', flags: '', legiscanSession: '' });
    const { commands, refused } = planFills([p(os('MD', '2021'), P1), p(os('SD', '2019'), P1), p(os('WI', '2019'), P1)], ctx);
    expect(commands).toHaveLength(1);
    expect(refused.map((r) => r.split(':')[0])).toEqual(['MD 2021', 'SD 2019']);
  });
});
