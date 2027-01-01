import { describe, it, expect } from 'vitest';
import { loadRoster, fillOfficeTitles, formatRosterTsv, parseRosterTsv, rosterCounts, TERM_AHEAD_DAYS, type RosterGap, type RosterRow } from './stage5Roster.js';

// One fake database. Each query in loadRoster starts with a `-- stage5:<name>` tag, so the fake answers
// by tag rather than by matching SQL text.
type Rows = Record<string, any[]>;
function fakeQuery(rows: Rows) {
  const seen: { tag: string; params: unknown[] }[] = [];
  const q = async (sql: string, params: unknown[] = []) => {
    const tag = /--\s*stage5:([a-z-]+)/.exec(sql)?.[1] ?? '?';
    seen.push({ tag, params });
    return { rows: rows[tag] ?? [] };
  };
  return { q, seen };
}

const state = (o: string, chamber = 'c-house') => ({ office_id: o, chamber_id: chamber, district_type: 'STATE_LOWER', is_judicial: false, district_label: 'HD 1', office_labels: ['Representative', 'House'], state: 'IN' });
const federal = (o: string) => ({ office_id: o, chamber_id: 'c-us-house', district_type: 'NATIONAL_LOWER', is_judicial: false, district_label: 'IN-1', office_labels: ['Representative', 'US House'], state: 'IN' });
const local = (o: string) => ({ office_id: o, chamber_id: 'c-council', district_type: 'LOCAL', is_judicial: false, district_label: 'Ward 1', office_labels: ['Council Member', 'City Council'], state: 'IN' });

const base: Rows = { roles: [{ role_scope: 'federal' }, { role_scope: 'state' }] };

async function run(rows: Rows) {
  const gaps: RosterGap[] = [];
  const { q, seen } = fakeQuery({ ...base, ...rows });
  const roster = await loadRoster(q, 'voting-rights', (g) => gaps.push(g), { asOf: '2026-10-22' });
  return { roster, gaps, seen };
}

describe('loadRoster', () => {
  it('lists a person whose term starts soon, once, at the higher level (416 people appeared only on the day, 2027-01-01)', async () => {
    const { roster, seen } = await run({
      sitting: [{ politician_id: 'p1', full_name: 'A One', ...state('o1') }],
      starting: [
        { politician_id: 'p2', full_name: 'B Two', term_start: '2026-11-01', ...state('o2') },
        { politician_id: 'p2', full_name: 'B Two', term_start: '2026-11-05', ...federal('o-fed') },
        { politician_id: 'p1', full_name: 'A One', term_start: '2026-11-05', ...state('o1') },   // a second term: still sitting
        { politician_id: 'p3', full_name: 'C Three', term_start: '2026-11-05', ...local('o3') }, // the topic is not asked here
      ],
    });
    expect(roster.map((r) => [r.politician_id, r.scope, r.level, r.office_id])).toEqual([['p2', 'candidate', 'federal', 'o-fed'], ['p1', 'sitting', 'state', 'o1']]);
    expect(seen.find((s) => s.tag === 'starting')?.params).toEqual(['2026-10-22', TERM_AHEAD_DAYS]);
  });

  it('gives a person with two offices one row, at the higher level', async () => {
    const { roster } = await run({ sitting: [
      { politician_id: 'p1', full_name: 'A One', ...state('o-state') },
      { politician_id: 'p1', full_name: 'A One', ...federal('o-fed') },
    ] });
    expect(roster).toHaveLength(1);
    expect(roster[0]).toMatchObject({ politician_id: 'p1', level: 'federal', office_id: 'o-fed', scope: 'sitting' });
  });

  it('marks a sitting official who is an active candidate for their seat as both, not leaving', async () => {
    const { roster } = await run({
      sitting: [{ politician_id: 'p1', full_name: 'A One', ...state('o1') }],
      candidates: [{ candidate_id: 'rc1', politician_id: 'p1', full_name: 'A One', race_id: 'r1', ...state('o1') }],
      upcoming: [{ office_id: 'o1', chamber_id: 'c-house', candidates: 2 }],
    });
    expect(roster).toHaveLength(1);
    expect(roster[0]).toMatchObject({ scope: 'both', leaving: 'no', race_ids: ['r1'] });
  });

  it('marks a sitting official whose seat is up, with candidates on file, and who is not one, as leaving', async () => {
    const { roster } = await run({
      sitting: [{ politician_id: 'p1', full_name: 'A One', ...state('o1') }],
      upcoming: [{ office_id: 'o1', chamber_id: 'c-house', candidates: 2 }],
    });
    expect(roster[0].leaving).toBe('yes');
  });

  it('says unknown when the seat has a race but no candidates on file (the ballot is not loaded)', async () => {
    const { roster } = await run({
      sitting: [{ politician_id: 'p1', full_name: 'A One', ...state('o1') }],
      upcoming: [{ office_id: 'o1', chamber_id: 'c-house', candidates: 0 }],
    });
    expect(roster[0].leaving).toBe('unknown');
  });

  it('says unknown, not "staying", when the seat has no race on file (partial race data)', async () => {
    const { roster } = await run({
      sitting: [{ politician_id: 'p1', full_name: 'A One', ...state('o1') }],
      upcoming: [{ office_id: 'o2', chamber_id: 'c-house', candidates: 3 }],
    });
    expect(roster[0].leaving).toBe('unknown');
  });

  it('says unknown when the chamber has no upcoming races on file', async () => {
    const { roster } = await run({ sitting: [{ politician_id: 'p1', full_name: 'A One', ...state('o1') }] });
    expect(roster[0].leaving).toBe('unknown');
  });

  it('reports an active candidate with no politician record as a gap, with no row', async () => {
    const { roster, gaps } = await run({
      candidates: [{ candidate_id: 'rc9', politician_id: null, full_name: 'B Nine', race_id: 'r9', ...state('o9') }],
    });
    expect(roster).toHaveLength(0);
    expect(gaps).toEqual([expect.objectContaining({ kind: 'candidate-no-politician', id: 'rc9' })]);
  });

  it('drops a level the topic is not asked at, as a gap', async () => {
    const { roster, gaps } = await run({ sitting: [{ politician_id: 'p5', full_name: 'C Five', ...local('o5') }] });
    expect(roster).toHaveLength(0);
    expect(gaps).toEqual([expect.objectContaining({ kind: 'level-out-of-scope', id: 'p5' })]);
  });

  it('reports an office whose level is unknown as a gap', async () => {
    const { roster, gaps } = await run({ sitting: [{ politician_id: 'p6', full_name: 'D Six', ...state('o6'), district_type: 'WEIRD' }] });
    expect(roster).toHaveLength(0);
    expect(gaps).toEqual([expect.objectContaining({ kind: 'no-level', id: 'p6' })]);
  });

  it('adds a challenger as a candidate-only row', async () => {
    const { roster } = await run({
      candidates: [{ candidate_id: 'rc2', politician_id: 'p2', full_name: 'E Two', race_id: 'r2', ...federal('o-fed') }],
    });
    expect(roster).toEqual([expect.objectContaining({ politician_id: 'p2', scope: 'candidate', level: 'federal', leaving: 'no', race_ids: ['r2'] })]);
  });

  it('adds a winner who has not taken office yet, once, and as a candidate row (border-security, 2026-12-27)', async () => {
    const won = { candidate_id: 'rc3', politician_id: 'p3', full_name: 'G Three', active: true, race_id: 'r3', ...federal('o-fed') };
    const { roster, seen } = await run({ winners: [won, { ...won, race_id: 'r4' }] });
    expect(roster).toEqual([expect.objectContaining({ politician_id: 'p3', scope: 'candidate', level: 'federal', leaving: 'no', race_ids: ['r3', 'r4'] })]);
    // The election is past, so the window looks back from --as-of; a December run still sees November.
    expect(seen.find((s) => s.tag === 'winners')?.params).toEqual(['2026-10-22']);
  });

  it('leaves the row of a sitting official who won again as it was', async () => {
    const { roster } = await run({
      sitting: [{ politician_id: 'p1', full_name: 'A One', ...state('o1') }],
      winners: [{ candidate_id: 'rc1', politician_id: 'p1', full_name: 'A One', active: true, race_id: 'r1', ...federal('o-fed') }],
    });
    expect(roster).toEqual([expect.objectContaining({ politician_id: 'p1', scope: 'sitting', level: 'state', leaving: 'unknown', race_ids: [] })]);
  });

  it('reports a winner with no record, or with an inactive one, as a gap', async () => {
    const { roster, gaps } = await run({ winners: [
      { candidate_id: 'rc8', politician_id: null, full_name: 'H Eight', active: null, race_id: 'r8', ...state('o8') },
      { candidate_id: 'rc9', politician_id: 'p9', full_name: 'I Nine', active: false, race_id: 'r9', ...state('o9') },
    ] });
    expect(roster).toHaveLength(0);
    expect(gaps).toEqual([
      expect.objectContaining({ kind: 'winner-no-politician', id: 'rc8' }),
      expect.objectContaining({ kind: 'winner-inactive', id: 'p9' }),
    ]);
  });

  it('treats an empty district state as no state', async () => {
    const { roster } = await run({ sitting: [{ politician_id: 'p7', full_name: 'F Seven', ...federal('o7'), state: '' }] });
    expect(roster[0].state).toBeNull();
  });

  it('passes the topic key and the as-of date to the database', async () => {
    const { seen } = await run({});
    expect(seen.find((s) => s.tag === 'roles')?.params).toEqual(['voting-rights']);
    expect(seen.find((s) => s.tag === 'candidates')?.params).toEqual(['2026-10-22', '2027-01-01']);
    expect(seen.find((s) => s.tag === 'upcoming')?.params).toEqual(['2026-10-22', '2027-01-01']);
  });
});

describe('roster tsv', () => {
  const rows: RosterRow[] = [
    { politician_id: 'p1', full_name: 'A One', office_id: 'o1', level: 'state', state: 'IN', scope: 'both', leaving: 'no', race_ids: ['r1', 'r2'], office: 'State Auditor' },
    { politician_id: 'p2', full_name: 'E Two', office_id: null, level: 'federal', state: null, scope: 'candidate', leaving: 'no', race_ids: [], office: '' },
  ];

  it('round-trips', () => {
    const text = formatRosterTsv(rows);
    expect(text.split('\n')[0]).toBe('politician_id\tfull_name\toffice_id\tlevel\tstate\tscope\tleaving\trace_ids\toffice');
    expect(parseRosterTsv(text)).toEqual(rows);
  });

  it('still reads a roster written before the office column', () => {
    const old = 'politician_id\tfull_name\toffice_id\tlevel\tstate\tscope\tleaving\trace_ids\np1\tA One\to1\tstate\tIN\tboth\tno\tr1\n';
    const [r] = parseRosterTsv(old);
    expect(r).toMatchObject({ politician_id: 'p1', race_ids: ['r1'] });
    expect(r.office).toBeUndefined();
  });

  it('writes the office title, else the chamber name', async () => {
    const { roster } = await run({ sitting: [{ politician_id: 'p9', full_name: 'Nine', ...state('o9') }] });
    expect(roster[0].office).toBe('Representative');
  });

  it('counts by level, state, scope and leaving', () => {
    const c = rosterCounts(rows);
    expect(c.byLevel).toMatchObject({ state: 1, federal: 1 });
    expect(c.byState).toEqual({ IN: 1, '(none)': 1 });
    expect(c.byScope).toEqual({ sitting: 0, candidate: 1, both: 1 });
    expect(c.leaving).toEqual({ yes: 0, no: 2, unknown: 0 });
  });
});

describe('fillOfficeTitles', () => {
  // Lessons 2026-12-16 gun-policy 5-3 and 2026-12-17: a roster built before 2026-11-12 had the office column added later,
  // mostly blank (7,332 of 10,671 gun-policy rows), and the record-only pass refused those people mid-round.
  const H = 'politician_id\tfull_name\toffice_id\tlevel\tstate\tscope\tleaving\trace_ids\toffice';
  const text = [H, 'p1\tAnn\to-1\tstate\tWA\tsitting\tyes\t\t', 'p2\tBob\to-2\tstate\tME\tboth\tno\tr-9\tSenator', 'p3\tCy\to-3\tlocal\tIN\tsitting\tunknown\t\t', 'p4\tDee\t\tstate\tIN\tcandidate\tno\tr-1\t'].join('\n') + '\n';
  it('fills only blank titles from the office title, else the chamber name, and keeps every other byte', async () => {
    const { q, seen } = fakeQuery({ 'office-titles': [{ office_id: 'o-1', office_labels: ['State Representative (Position 2)', 'House'] }, { office_id: 'o-3', office_labels: [null, 'City Council'] }] });
    const r = await fillOfficeTitles(q, text);
    expect(seen.map((s) => s.tag)).toEqual(['office-titles']);
    expect(seen[0].params).toEqual([['o-1', 'o-3']]);
    expect(r.filled).toBe(2);
    expect(r.blank).toBe(1);
    expect(r.text).toBe(text.replace('yes\t\t\n', 'yes\t\tState Representative (Position 2)\n').replace('unknown\t\t\n', 'unknown\t\tCity Council\n'));
  });
  it('asks nothing when no title is blank', async () => {
    const { q, seen } = fakeQuery({});
    const full = [H, 'p2\tBob\to-2\tstate\tME\tboth\tno\tr-9\tSenator'].join('\n') + '\n';
    const r = await fillOfficeTitles(q, full);
    expect(seen).toEqual([]);
    expect(r).toEqual({ text: full, filled: 0, blank: 0 });
  });
});
