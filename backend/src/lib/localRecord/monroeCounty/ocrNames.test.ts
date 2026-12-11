// Closed-list name matching (ocrNames.ts). The two refusals Chris asked for are tamper controls: a name two edits
// away, and a name one edit from two members, must both be refused.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { NameFile, TermSpan } from '../names.js';
import { closedListMatcher, matchClosedList, ocrEditDistance, seatedMembers, type ClosedMember } from './ocrNames.js';

const file = JSON.parse(readFileSync(new URL('../../../../data/local-record/monroe-county-in/names.json', import.meta.url), 'utf8')) as {
  city: NameFile['city'];
  members: { key: string; politicianId: string; variants: string[]; termStart: string; termEnd: string | null }[];
};
const names: NameFile = { city: file.city, members: file.members.map((m) => ({ politicianId: m.politicianId, onboardId: null, variants: m.variants })) };
const terms: TermSpan[] = file.members.map((m) => ({ politicianId: m.politicianId, start: m.termStart, end: m.termEnd }));
const id = (key: string) => file.members.find((m) => m.key === key)!.politicianId;
const council = seatedMembers(names, terms, '2026-08-25');

describe('ocrEditDistance', () => {
  it('ignores case and treats l, I, 1 and !/l as the same glyph', () => {
    expect(ocrEditDistance('lversen', 'Iversen')).toBe(0);
    expect(ocrEditDistance('Feit!', 'Feitl')).toBe(0);
    expect(ocrEditDistance('Fe1tl', 'Feitl')).toBe(0);
    expect(ocrEditDistance('HAWK', 'Hawk')).toBe(0);
  });
  it('counts every other difference as one edit', () => {
    expect(ocrEditDistance('Feit', 'Feitl')).toBe(1);
    expect(ocrEditDistance('Wiltx', 'Wiltz')).toBe(1);
    expect(ocrEditDistance('Hwak', 'Hawk')).toBe(2);
    expect(ocrEditDistance('Liz  Feitl', 'Liz Feitl')).toBe(0);
  });
});

describe('matchClosedList against the council seated on 2026-08-25', () => {
  it('reads one-glyph OCR slips as the one member they are near', () => {
    expect(matchClosedList('Feit!', council, 'surname')).toMatchObject({ ok: true, id: id('feitl'), name: 'Feitl' });
    expect(matchClosedList('Feit', council, 'surname')).toMatchObject({ ok: true, id: id('feitl'), name: 'Feitl', distance: 1 });
    expect(matchClosedList('Peter lversen', council, 'full')).toMatchObject({ ok: true, id: id('iversen'), name: 'Peter Iversen' });
    expect(matchClosedList('Liz Feit', council, 'full')).toMatchObject({ ok: true, id: id('feitl'), name: 'Liz Feitl' });
    expect(matchClosedList('David Henry', council, 'full')).toMatchObject({ ok: true, id: id('henry'), name: 'David Henry' });
  });

  it('control: a name two edits from a member is refused', () => {
    expect(matchClosedList('Hwak', council, 'surname')).toEqual({ ok: false, reason: 'none', within: [] });
    expect(matchClosedList('Liz Fe', council, 'full')).toMatchObject({ ok: false, reason: 'none' });
  });

  it('control: a name one edit from two members is refused, even when it is exact for one of them', () => {
    const two: ClosedMember[] = [
      { id: 'a', names: ['Marty Hawk', 'Hawk'] },
      { id: 'b', names: ['Ann Hank', 'Hank'] },
    ];
    expect(matchClosedList('Hawk', two, 'surname')).toEqual({ ok: false, reason: 'ambiguous', within: ['a', 'b'] });
    expect(matchClosedList('Hauk', two, 'surname')).toEqual({ ok: false, reason: 'ambiguous', within: ['a', 'b'] });
  });

  it('compares a surname only with one-word variants, and a full name only with longer ones', () => {
    expect(matchClosedList('Hawk', council, 'full')).toMatchObject({ ok: false, reason: 'none' });
    expect(matchClosedList('Marty Hawk', council, 'surname')).toMatchObject({ ok: false, reason: 'none' });
  });
});

describe('seatedMembers: the closed list is the council on the meeting date, nobody else', () => {
  it('leaves out a member whose term has not started (Feitl took her seat on 2025-01-19)', () => {
    const jan14 = seatedMembers(names, terms, '2025-01-14');
    expect(jan14.map((m) => m.id)).not.toContain(id('feitl'));
    expect(jan14).toHaveLength(6);
    // control: on that date her name is refused, not matched to her
    expect(matchClosedList('Feitl', jan14, 'surname')).toMatchObject({ ok: false, reason: 'none' });
    expect(matchClosedList('Feitl', seatedMembers(names, terms, '2025-01-28'), 'surname')).toMatchObject({ ok: true });
  });
});

describe('closedListMatcher', () => {
  it('keeps every read, refusals included', () => {
    const m = closedListMatcher(council);
    expect(m.matchName('Feit!', 'vote', 12)).toBe('Feitl');
    expect(m.matchName('Hwak', 'vote', 13)).toBeNull();
    expect(m.reads).toEqual([
      { kind: 'vote', line: 12, printed: 'Feit!', read: 'Feitl', distance: 0, refused: null },
      { kind: 'vote', line: 13, printed: 'Hwak', read: null, distance: null, refused: 'none' },
    ]);
  });
});
