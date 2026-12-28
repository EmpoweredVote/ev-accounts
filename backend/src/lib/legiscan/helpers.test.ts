import { describe, it, expect } from 'vitest';
import {
  getNameVariants, normalizeBillStatus, normalizeVoteCast, pickSessionDatasets, specialsNotInCrosswalk,
  sessionName, parseIsoDate, jurisdictionFor, committeeChamber, isCommitteeRecord, STATE_NAMES,
  type DatasetListEntry,
} from './helpers.js';

const ds = (year_start: number, year_end: number, special = 0): DatasetListEntry => ({
  session_id: year_start * 10 + special, year_start, year_end, special, dataset_hash: 'h', access_key: 'k',
});

describe('pickSessionDatasets', () => {
  it('takes the two newest regular sessions and ignores special sessions', () => {
    const picks = pickSessionDatasets([ds(2021, 2022), ds(2025, 2026), ds(2023, 2024), ds(2025, 2025, 1)]);
    expect(picks.map((p) => [p.label, p.dataset.year_start])).toEqual([['current', 2025], ['previous', 2023]]);
  });
  it('honours a wanted subset', () => {
    const picks = pickSessionDatasets([ds(2025, 2026), ds(2023, 2024)], ['current']);
    expect(picks).toHaveLength(1);
    expect(picks[0].label).toBe('current');
  });
  it('returns nothing when there is no regular session', () => {
    expect(pickSessionDatasets([ds(2025, 2025, 1)])).toEqual([]);
  });
});

describe('specialsNotInCrosswalk (the weekly check for special sessions we do not load)', () => {
  // ds(year, year, 1) has session_id year*10+1.
  const list = [ds(2021, 2022), ds(2023, 2024), ds(2025, 2026), ds(2022, 2022, 1), ds(2024, 2024, 1), ds(2025, 2025, 1), ds(2026, 2026, 1)];
  it('lists the special sessions in the years the job covers that no crosswalk row names, oldest first', () => {
    expect(specialsNotInCrosswalk(list, new Set()).map((d) => d.session_id)).toEqual([20241, 20251, 20261]);
  });
  it('leaves out a special session a crosswalk row names by its LegiScan id', () => {
    expect(specialsNotInCrosswalk(list, new Set([20251])).map((d) => d.session_id)).toEqual([20241, 20261]);
  });
  it('lists nothing for a state with no regular session (no window) or no special session', () => {
    expect(specialsNotInCrosswalk([ds(2025, 2025, 1)], new Set())).toEqual([]);
    expect(specialsNotInCrosswalk([ds(2025, 2026), ds(2023, 2024)], new Set())).toEqual([]);
  });
});

describe('names and jurisdictions', () => {
  it('formats session names the way the existing rows are named', () => {
    expect(sessionName('California', { year_start: 2025, year_end: 2026 })).toBe('2025-2026 California Regular Session');
    expect(sessionName('Indiana', { year_start: 2026, year_end: 2026 })).toBe('2026 Indiana Regular Session');
  });
  it('uses lower-case full names as the jurisdiction (matches existing rows)', () => {
    expect(jurisdictionFor('CA')).toBe('california');
    expect(jurisdictionFor('NC')).toBe('north carolina');
  });
  it('knows every state we hold legislators for', () => {
    for (const s of ['AZ','CA','CO','FL','GA','IN','KS','KY','MA','MD','ME','MI','MN','MO','MS','NC','ND','NV','OH','OR','PA','SC','SD','TN','TX','UT','VA','WA','WI']) {
      expect(STATE_NAMES[s]).toBeTruthy();
    }
  });
  it('expands nicknames both ways', () => {
    expect(getNameVariants('Dave')).toEqual(expect.arrayContaining(['dave', 'david']));
    expect(getNameVariants('David')).toEqual(expect.arrayContaining(['david', 'dave']));
    // Kansas prints Rep. Chip VanHouden as Charles (member id rep_vanhouden_charles_1)
    expect(getNameVariants('Chip')).toEqual(expect.arrayContaining(['charles']));
    expect(getNameVariants('Zed')).toEqual(['zed']);
    // LegiScan prints Sen. Bernie Sanders as "Bernard Sanders" (people_id 9434), 2026-12-02.
    expect(getNameVariants('Bernie')).toEqual(expect.arrayContaining(['bernie', 'bernard']));
    expect(getNameVariants('Bernard')).toEqual(expect.arrayContaining(['bernard', 'bernie']));
    // LegiScan prints PA Sen. Art Haywood as "Arthur Haywood" (people_id 16957), 2026-12-23.
    expect(getNameVariants('Art')).toEqual(expect.arrayContaining(['art', 'arthur']));
    // LegiScan prints MI Sen. Sam Singh as "Samir Singh" (people_id 14536), 2026-12-24; "Samuel" stays matched too.
    expect(getNameVariants('Sam')).toEqual(expect.arrayContaining(['sam', 'samuel', 'samir']));
    expect(getNameVariants('Samir')).toEqual(['samir', 'sam']);
    // LegiScan prints NC Rep. Phil Shepard as "Phillip" (2026-11-06); "Philip" stays matched too.
    expect(getNameVariants('Phil')).toEqual(expect.arrayContaining(['phil', 'philip', 'phillip']));
    expect(getNameVariants('Phillip')).toEqual(expect.arrayContaining(['phillip', 'phil']));
    // LegiScan prints WI Reps. Clint Anderson and Priscilla Prado as "Clinton" and "Pricilla" (2026-11-10).
    expect(getNameVariants('Clint')).toEqual(expect.arrayContaining(['clint', 'clinton']));
    expect(getNameVariants('Priscilla')).toEqual(expect.arrayContaining(['priscilla', 'pricilla']));
    expect(getNameVariants('Janice')).toEqual(expect.arrayContaining(['janice', 'janince']));
    // gun-policy MN, 2026-11-19: the Legislature's member list names Lucille Rehm, Kimberly C Hicks, Peter Johnson and
    // Patricia Anderson, and prints "Lucy", "Kim", "Pete" and "Patti" as their known names; the roster holds the known names
    expect(getNameVariants('Lucy')).toEqual(expect.arrayContaining(['lucy', 'lucille']));
    expect(getNameVariants('Kimberly')).toEqual(expect.arrayContaining(['kimberly', 'kim']));
    expect(getNameVariants('Pete')).toEqual(expect.arrayContaining(['pete', 'peter']));
    expect(getNameVariants('Patti')).toEqual(expect.arrayContaining(['patti', 'patricia']));
  });
});

describe('normalizers', () => {
  it('maps LegiScan status integers', () => {
    expect(normalizeBillStatus(1)).toBe('Introduced');
    expect(normalizeBillStatus(8)).toBe('Signed');
    expect(normalizeBillStatus(7)).toBe('Passed');
  });
  it('falls back to the last action text', () => {
    expect(normalizeBillStatus(undefined, 'Vetoed by Governor')).toBe('Vetoed');
    expect(normalizeBillStatus(undefined, '')).toBe('Introduced');
  });
  it('normalizes vote text; unknown text is not_voting', () => {
    expect(normalizeVoteCast('Yea')).toBe('yea');
    expect(normalizeVoteCast(' NAY ')).toBe('nay');
    expect(normalizeVoteCast('NV')).toBe('not_voting');
    expect(normalizeVoteCast('Excused')).toBe('not_voting');
    expect(normalizeVoteCast(undefined)).toBe('not_voting');
  });
  it('maps committee chambers', () => {
    expect(committeeChamber('H')).toBe('house');
    expect(committeeChamber('s')).toBe('senate');
    expect(committeeChamber('J')).toBe('joint');
  });
  it("maps an Assembly ('A': California, Nevada, Wisconsin) to the lower chamber, not joint", () => {
    expect(committeeChamber('A')).toBe('house');
    expect(committeeChamber('a')).toBe('house');
  });
  it('leaves an unknown chamber code unknown instead of calling it joint', () => {
    expect(committeeChamber('')).toBeNull();
    expect(committeeChamber(undefined)).toBeNull();
    expect(committeeChamber('X')).toBeNull();
  });
  it('tells a committee-as-sponsor people record from a legislator', () => {
    // Shapes copied from the California 2025-2026 dataset (people/19386.json and a member's file).
    expect(isCommitteeRecord({ people_id: 19386, name: 'Education', first_name: '', last_name: '', committee_sponsor: 1, committee_id: 477 })).toBe(true);
    expect(isCommitteeRecord({ people_id: 1, first_name: 'A', last_name: 'B', committee_sponsor: 0, committee_id: 0 })).toBe(false);
    expect(isCommitteeRecord({ people_id: 2, first_name: 'A', last_name: 'B', committee_id: '455' })).toBe(true);
    expect(isCommitteeRecord({ people_id: 3, first_name: 'A', last_name: 'B' })).toBe(false);
  });
  it('accepts only real ISO dates', () => {
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('2026-02-26')).toBe('2026-02-26');
    expect(parseIsoDate('Feb 26')).toBeNull();
    expect(parseIsoDate(undefined)).toBeNull();
  });
});
