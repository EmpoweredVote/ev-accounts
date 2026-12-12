import { describe, expect, it, vi } from 'vitest';

vi.mock('../db.js', () => ({ pool: { query: vi.fn() } }));

import { CANDIDATES_SQL, PERSON_ACTS_SQL, jurisdictionLevel, orderCandidates, type Candidate } from './candidates.js';
import { isForcedReread } from './job.js';
import { loadCodebook, renderBill } from './codebook.js';
import { loadSubjectList, parseLabels, rowsForDecision } from './subjects.js';

const { codebook: cb } = loadCodebook();
const { list } = loadSubjectList(undefined, cb);
const ECON = 'Economic Policy and Labor';
const econId = list.categories.find((c) => c.title === ECON)!.id;

describe('jurisdictionLevel', () => {
  it('reads the level of the item, not the person', () => {
    expect(jurisdictionLevel('federal')).toBe('federal');
    expect(jurisdictionLevel('utah')).toBe('state');
    expect(jurisdictionLevel('place:1805860')).toBe('local');
    expect(jurisdictionLevel('county:06037')).toBe('local');
    expect(jurisdictionLevel('bloomington-in')).toBe('local');
    expect(jurisdictionLevel(null)).toBe('state');
  });
});

describe('jurisdictionLevel: the scope keys the local record writes', () => {
  const MCCSC = 'ocd-division/country:us/state:in/school_district:monroe_county_community_school_corporation';
  it('reads an OCD division below the state as local (school boards and other non-council bodies)', () => {
    expect(jurisdictionLevel(MCCSC)).toBe('local');
    expect(renderBill({ jurisdiction: MCCSC, number: '2026-10-27 item 5.01', title: 'X', summary: '', subjects: [] }))
      .toContain('Body: Local governing body');
  });
  it('reads a state legislature only from a state name it knows', () => {
    expect(jurisdictionLevel('new hampshire')).toBe('state');
    expect(renderBill({ jurisdiction: 'indiana', number: 'HB1', title: 'X', summary: '', subjects: [] })).toContain('Body: Indiana state legislature');
  });
  it('refuses a key it cannot place, instead of calling it a state legislature', () => {
    for (const j of ['school_district:1800630', 'township:123', 'ocd-division/country:us/state:in', 'Indiana', 'narnia']) {
      expect(() => jurisdictionLevel(j), j).toThrow(/unknown jurisdiction/);
      expect(() => renderBill({ jurisdiction: j, number: '1', title: 'X', summary: '', subjects: [] }), j).toThrow(/unknown jurisdiction/);
    }
  });
});

describe('orderCandidates', () => {
  const c = (o: Partial<Candidate>): Candidate => ({
    bill_id: 'x', jurisdiction: 'indiana', number: 'HB1', title: '', via_subjects: ['taxes'], other_only: false, acts: [],
    verdict: null, verdict_reason: null, other_versions: null, ...o,
  });
  it('subject-tagged before Other box, recorded votes first, then most recent, then number', () => {
    const out = orderCandidates([
      c({ bill_id: 'other', other_only: true, acts: [{ act: 'vote', detail: 'Yea', on: '2026-05-01' }] }),
      c({ bill_id: 'sponsor-new', acts: [{ act: 'sponsor', detail: null, on: '2026-04-01' }] }),
      c({ bill_id: 'vote-old', acts: [{ act: 'vote', detail: 'Nay', on: '2020-01-01' }] }),
      c({ bill_id: 'vote-new', acts: [{ act: 'vote', detail: 'Yea', on: '2025-01-01' }] }),
      c({ bill_id: 'vote-new-b', number: 'HB2', acts: [{ act: 'vote', detail: 'Yea', on: '2025-01-01' }] }),
    ]);
    expect(out.map((x) => x.bill_id)).toEqual(['vote-new', 'vote-new-b', 'vote-old', 'sponsor-new', 'other']);
  });
});

describe('candidate SQL', () => {
  it('drives council votes from roll calls into votes by roll_call_id, never all of a person\'s votes', () => {
    expect(PERSON_ACTS_SQL).toMatch(/FROM essentials\.legislative_roll_calls r\s+JOIN LATERAL \(SELECT v\.position FROM essentials\.legislative_votes v\s+WHERE v\.roll_call_id = r\.id AND v\.politician_id = \$1/);
  });
  it('takes the Other box only when widened, and never a suppressed tag', () => {
    expect(CANDIDATES_SQL).toContain('($4::boolean AND t.category_id IN');
    expect(CANDIDATES_SQL).toContain("t.status <> 'suppressed'");
  });
});

describe('isForcedReread', () => {
  it('only a reread: reason forces a re-read', () => {
    expect(isForcedReread('reread:subject-added:short-term-rentals')).toBe(true);
    expect(isForcedReread('reread:subject-list-v1')).toBe(true);
    expect(isForcedReread('legiscan')).toBe(false);
    expect(isForcedReread('subject-list-v1')).toBe(false);
    expect(isForcedReread(null)).toBe(false);
  });
});

describe('parseLabels', () => {
  it('reads subject keys and OTHER:<category>, and returns what it cannot read', () => {
    expect(parseLabels(list, ['residential-zoning', `OTHER:${ECON}`, 'OTHER:Nope', 'not-a-subject'])).toEqual({
      subjectKeys: ['residential-zoning'], categoryIds: [econId], unknown: ['OTHER:Nope', 'not-a-subject'],
    });
  });
});

describe('rowsForDecision', () => {
  const by = { reviewed_by: 'Chris Andrews' };
  it('one row per target; edited marks the rows manual', () => {
    const rows = rowsForDecision(list, { subject: 'Collective bargaining', decision: 'confirm', subjects: ['unions-and-collective-bargaining'], categories: [ECON], edited: true, ...by });
    expect(rows.map((r) => [r.target_kind, r.subject_key, r.category_id, r.method, r.status])).toEqual([
      ['subject', 'unions-and-collective-bargaining', null, 'manual', 'confirmed'],
      ['category', null, econId, 'manual', 'confirmed'],
    ]);
  });
  it('a rejection is one rejected none row; ceremonial and none stand alone', () => {
    expect(rowsForDecision(list, { subject: 'X', decision: 'reject', ...by }).map((r) => [r.target_kind, r.status])).toEqual([['none', 'rejected']]);
    expect(rowsForDecision(list, { subject: 'X', decision: 'confirm', ceremonial: true, ...by })[0].target_kind).toBe('ceremonial');
  });
  it('refuses an ambiguous, unknown or unsigned decision', () => {
    expect(() => rowsForDecision(list, { subject: 'X', decision: 'confirm', none: true, subjects: ['taxes'], ...by })).toThrow(/exactly one/);
    expect(() => rowsForDecision(list, { subject: 'X', decision: 'confirm', subjects: ['nope'], ...by })).toThrow(/unknown/);
    expect(() => rowsForDecision(list, { subject: 'X', decision: 'confirm', subjects: ['taxes'], reviewed_by: '' })).toThrow(/reviewed_by/);
    expect(() => rowsForDecision(list, { subject: 'X', decision: 'confirm', ...by })).toThrow(/exactly one/);
  });
});
