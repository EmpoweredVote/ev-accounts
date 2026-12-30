import { describe, expect, it } from 'vitest';
import { daysBefore, loadFollowUps, missingParts, NEW_OFFICEHOLDER_SQL, profileGapSummary, type FollowUp, type ProfileGap } from './officeholderProfiles.js';

const person = (id: string, over: Partial<ProfileGap> = {}): ProfileGap => ({
  politician_id: id, full_name: id, state: 'ca', district_type: 'LOCAL', office: 'Council', since: '2026-12-10',
  has_photo: false, has_contact: false, ...over,
});
const waiver = (over: Partial<FollowUp> = {}): FollowUp => ({
  politician_id: 'a', name: 'a', missing: ['photo'], why: 'logo only', checked: '2026-12-22', recheck: '2027-01-22', ...over,
});

describe('missingParts', () => {
  it('lists what is absent', () => {
    expect(missingParts(person('a'), [], '2026-12-22')).toEqual(['photo', 'contact']);
    expect(missingParts(person('a', { has_photo: true, has_contact: true }), [], '2026-12-22')).toEqual([]);
  });
  it('honours a waiver for that person and part only, and only until its recheck day', () => {
    expect(missingParts(person('a'), [waiver()], '2026-12-22')).toEqual(['contact']);
    expect(missingParts(person('b'), [waiver()], '2026-12-22')).toEqual(['photo', 'contact']);
    expect(missingParts(person('a'), [waiver()], '2027-01-22')).toEqual(['photo', 'contact']);
  });
});

describe('profileGapSummary', () => {
  it('is null when every profile is complete or waived', () => {
    expect(profileGapSummary([person('a', { has_contact: true })], [waiver()], '2026-12-22')).toBeNull();
  });
  it('is one line with counts, however many people', () => {
    const people = Array.from({ length: 400 }, (_, i) => person(`p${i}`, { state: ['ca', 'me', 'fl', 'pa', 'nd', 'tn'][i % 6], has_contact: i % 2 === 0 }));
    const line = profileGapSummary(people, [], '2026-12-22')!;
    expect(line).toContain('400 people');
    expect(line).toContain('400 without a photo, 200 without contact details');
    expect(line).toContain('1 more');
    expect(line).not.toContain('\n');
  });
});

describe('the query and the follow-up file', () => {
  it('leaves out re-elections and people not in office today', () => {
    expect(NEW_OFFICEHOLDER_SQL).toMatch(/NOT EXISTS \(SELECT 1 FROM essentials\.office_terms t0/);
    expect(NEW_OFFICEHOLDER_SQL).toContain('t.term_end >= CURRENT_DATE');
  });
  it('dates people by when they took office, never by when we entered the row', () => {
    expect(NEW_OFFICEHOLDER_SQL).toContain('t.term_start AS since');
    expect(NEW_OFFICEHOLDER_SQL).not.toContain('created_at');
  });
  it('every follow-up names its gap, its reason and a later recheck day', () => {
    for (const f of loadFollowUps()) {
      expect(f.politician_id).toMatch(/^[0-9a-f-]{36}$/);
      expect(f.missing.length).toBeGreaterThan(0);
      expect(f.why).not.toBe('');
      expect(f.recheck > f.checked).toBe(true);
    }
  });
  it('counts days back', () => expect(daysBefore(new Date('2026-12-22T10:00:00Z'), 7)).toBe('2026-12-15'));
});
