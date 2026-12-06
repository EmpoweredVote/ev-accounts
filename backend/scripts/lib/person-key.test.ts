import { describe, expect, it } from 'vitest';
import { personKeys, surname, firstToken, findPairs, isSplit, rowState } from './person-key.mjs';

const shares = (a: Parameters<typeof personKeys>[0], b: Parameters<typeof personKeys>[0]) =>
  personKeys(a).some((k) => personKeys(b).includes(k));

describe('personKeys — the real pairs it must propose', () => {
  it('leading middle initial inside last_name (Pearson, CA_0267/CA_0270)', () => {
    expect(shares({ first_name: 'Justin', last_name: 'J. Pearson' }, { first_name: 'Justin', last_name: 'Pearson' })).toBe(true);
  });
  it('nickname vs formal first name (Klein, CA_0270)', () => {
    expect(shares({ first_name: 'Matthew', last_name: 'D. Klein' }, { first_name: 'Matt', last_name: 'Klein' })).toBe(true);
  });
  it('suffix on one row only (Morales, CA_0182)', () => {
    expect(shares({ first_name: 'Eloy', last_name: 'Morales Jr.' }, { first_name: 'Eloy', last_name: 'Morales' })).toBe(true);
  });
  it('curly vs straight apostrophe (Thomas, CA_0227)', () => {
    expect(shares({ first_name: 'N’Kiyla', last_name: 'Thomas' }, { first_name: "N'Kiyla", last_name: 'Thomas' })).toBe(true);
  });
  it('preferred_name and alternate_names count', () => {
    expect(shares({ first_name: 'Kimberley', last_name: 'Driscoll', alternate_names: ['Kim Driscoll'] },
      { first_name: 'Kim', last_name: 'Driscoll' })).toBe(true);
    expect(shares({ first_name: 'Robert', last_name: 'Smith', preferred_name: 'Rusty' },
      { first_name: 'Rusty', last_name: 'Smith' })).toBe(true);
  });
  it('"chris" meets both Christopher and Christine', () => {
    expect(shares({ first_name: 'Chris', last_name: 'Lee' }, { first_name: 'Christopher', last_name: 'Lee' })).toBe(true);
    expect(shares({ first_name: 'Chris', last_name: 'Lee' }, { first_name: 'Christine', last_name: 'Lee' })).toBe(true);
  });
});

describe('personKeys — what it must not join', () => {
  it('different surnames', () => {
    expect(shares({ first_name: 'Matt', last_name: 'Klein' }, { first_name: 'Matt', last_name: 'Kline' })).toBe(false);
  });
  it('different given names outside one nickname group', () => {
    expect(shares({ first_name: 'Christopher', last_name: 'Lee' }, { first_name: 'Christine', last_name: 'Lee' })).toBe(false);
  });
});

describe('pieces', () => {
  it('firstToken drops initials and quoted nicknames', () => {
    expect(firstToken('Justin J.')).toBe('justin');
    expect(firstToken('Wendell "Wells"')).toBe('wendell');
    expect(firstToken('J. Robert')).toBe('robert');
  });
  it('surname keeps a single-token name', () => {
    expect(surname('Jr.')).toBe('jr');
    expect(surname('de la Cruz')).toBe('de la cruz');
  });
});

describe('findPairs', () => {
  const row = (id: string, first_name: string, last_name: string, st: string, extra: Record<string, unknown> = {}) =>
    ({ id, first_name, last_name, st, fec: [] as string[], seated: false, answers: 0, ...extra });

  it('pairs a Klein-shaped name in one state, not across states', () => {
    const got = findPairs([row('a', 'Matthew', 'D. Klein', 'mn'), row('b', 'Matt', 'Klein', 'mn'), row('c', 'Matt', 'Klein', 'wi')]);
    expect([...got.keys()]).toEqual(['a|b']);
  });
  it('pairs a row with no state on name alone', () => {
    expect([...findPairs([row('a', 'Ann', 'Lee', ''), row('b', 'Ann', 'Lee', 'ca')]).keys()]).toEqual(['a|b']);
  });
  it('pairs a shared FEC id whatever the names', () => {
    const got = findPairs([row('a', 'Ann', 'Lee', 'ca', { fec: ['fec_house:H1'] }), row('b', 'Bo', 'Kim', 'tx', { fec: ['fec_house:H1'] })]);
    expect([...got.get('a|b')!.why]).toEqual(['SHARED_FEC']);
  });
  it('isSplit: seat on one row, answers only on the other', () => {
    const p = findPairs([row('a', 'Ann', 'Lee', 'ca', { seated: true }), row('b', 'Ann', 'Lee', 'ca', { answers: 4 })]).get('a|b')!;
    expect(isSplit(p)).toBe(true);
  });

  // Richard Barrera, 2026-10-08: the seated San Diego Unified trustee row held no answers and no
  // candidacies; a second row held both his 2026 Superintendent races. The gate reported
  // "0 split pairs needing a look" while this sat in its own baseline.
  it('isSplit: seat on one row, CANDIDACIES only on the other (the Barrera shape)', () => {
    const p = findPairs([
      row('a', 'Richard', 'Barrera', 'ca', { seated: true }),
      row('b', 'Richard', 'Barrera', 'ca', { cands: 2 }),
    ]).get('a|b')!;
    expect(isSplit(p)).toBe(true);
  });

  // The shape counting candidacies additively would have wrongly flagged: an incumbent who is not
  // on the ballot beside a same-named challenger who is. That is two different people behaving
  // normally, and it is 21 of the 61 pairs on production.
  it('isSplit: an incumbent WITH answers beside a same-named challenger is not a split', () => {
    const p = findPairs([
      row('a', 'Ann', 'Lee', 'ca', { seated: true, answers: 6 }),
      row('b', 'Ann', 'Lee', 'ca', { cands: 1 }),
    ]).get('a|b')!;
    expect(isSplit(p)).toBe(false);
  });

  it('isSplit: both rows empty is not a split — there is nothing on the wrong row', () => {
    const p = findPairs([row('a', 'Ann', 'Lee', 'ca', { seated: true }), row('b', 'Ann', 'Lee', 'ca')]).get('a|b')!;
    expect(isSplit(p)).toBe(false);
  });

  it('isSplit: a caller that never selects cands keeps the old answers-only behaviour', () => {
    const noCands = (id: string, extra: Record<string, unknown>) =>
      ({ id, first_name: 'Ann', last_name: 'Lee', st: 'ca', fec: [] as string[], seated: false, answers: 0, ...extra });
    const p = findPairs([noCands('a', { seated: true }), noCands('b', { answers: 2 })]).get('a|b')!;
    expect(isSplit(p)).toBe(true);
  });
});

/**
 * A row's state is the state the duplicate-people gate compares it in. It came only from a current seat
 * or a race row, so it went blank on the day a term ended — and a blank matches every state. That made
 * two false alarms on master: Jeffrey Adams (#1674, 2026-11-30) and Kathy Hogan ~ Kate Hogan (#1845,
 * 2026-12-06). The third fallback is the state of the person's most recent ENDED office term.
 */
describe('rowState — where a row is compared', () => {
  it('prefers the current seat, then the newest race, then the newest ended term; lower case', () => {
    expect(rowState({ seat_st: 'IN', cand_st: 'oh', past_st: 'ky' })).toBe('in');
    expect(rowState({ seat_st: null, cand_st: 'OH', past_st: 'ky' })).toBe('oh');
    expect(rowState({ seat_st: null, cand_st: null, past_st: 'ND' })).toBe('nd');
    expect(rowState({ seat_st: '', cand_st: '', past_st: '' })).toBe('');
    expect(rowState({ seat_st: null, cand_st: null, past_st: null })).toBe('');
  });

  const raw = (id: string, first_name: string, last_name: string, seat_st: string | null, cand_st: string | null, past_st: string | null) => {
    const r = { id, first_name, last_name, seat_st, cand_st, past_st, fec: [] as string[], seated: !!seat_st, answers: 0 };
    return { ...r, st: rowState(r) };
  };

  it('a term that just ended keeps its state: the Kathy Hogan (ND, term closed) ~ Kate Hogan (MA) shape does NOT pair', () => {
    const kathy = raw('a', 'Kathy', 'Hogan', null, null, 'ND');
    const kate = raw('b', 'Kate', 'Hogan', 'MA', null, null);
    // Tamper check: the names must meet, or "no pair" would prove nothing about state.
    expect(personKeys(kathy).some((k) => personKeys(kate).includes(k))).toBe(true);
    expect([...findPairs([kathy, kate]).keys()]).toEqual([]);
  });
  it('an ended term in the SAME state as a same-named row still pairs', () => {
    expect([...findPairs([raw('a', 'Kathy', 'Hogan', null, null, 'ND'), raw('b', 'Kate', 'Hogan', 'ND', null, null)]).keys()]).toEqual(['a|b']);
  });
  it('a row with no seat, no race and no past term still pairs on name alone', () => {
    expect([...findPairs([raw('a', 'Kathy', 'Hogan', null, null, null), raw('b', 'Kate', 'Hogan', 'MA', null, null)]).keys()]).toEqual(['a|b']);
  });
});
