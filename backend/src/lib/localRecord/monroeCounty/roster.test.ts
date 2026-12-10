// checkRoster: the members a meeting's masthead prints must be exactly the members seated on the meeting date.
// Terms are built from names.json's termStart (the office_terms rows CA_0708 wrote), as the job reads them.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { NameFile, TermSpan } from '../names.js';
import { parseCountyMinutes } from './minutes.js';
import { checkRoster } from './roster.js';
import type { MastheadMember } from './types.js';

const file = JSON.parse(
  readFileSync(new URL('../../../../data/local-record/monroe-county-in/names.json', import.meta.url), 'utf8'),
) as { city: string; members: { key: string; politicianId: string; termStart: string; termEnd: string | null; variants: string[] }[] };
const names: NameFile = { city: file.city, members: file.members.map((m) => ({ politicianId: m.politicianId, onboardId: null, variants: m.variants })) };
const terms: TermSpan[] = file.members.map((m) => ({ politicianId: m.politicianId, start: m.termStart, end: m.termEnd }));
const load = (n: string) => readFileSync(new URL(`./__fixtures__/${n}.txt`, import.meta.url), 'utf8');

const person = (fullName: string): MastheadMember => ({ fullName, surname: fullName.split(' ').at(-1)!, title: null });
/** The 2025-01-14 masthead, read from the scan as an image (names.json `mastheads`). */
const JAN_14 = ['Trent Deckard', 'Jennifer Crossley', 'Marty Hawk', 'David G. Henry', 'Peter Iversen', 'Kate Wiltz'].map(person);

describe('checkRoster', () => {
  it.each(['2025-02-11', '2025-04-22', '2026-05-12', '2026-07-14', '2026-07-28'])('%s: the printed masthead is the seated council', (d) => {
    const p = parseCountyMinutes(load(d));
    expect(checkRoster(d, p.masthead, names, terms)).toEqual([]);
  });

  it('2025-01-14: six members and "Vacant"; Feitl starts 2025-01-19, so the seat is empty and that is right', () => {
    expect(checkRoster('2025-01-14', JAN_14, names, terms)).toEqual([]);
  });

  it('2025-01-14 printed with Feitl (she was not yet seated): refused, naming her', () => {
    expect(checkRoster('2025-01-14', [...JAN_14, person('Liz Feitl')], names, terms)).toEqual([
      'Liz Feitl: printed in the masthead, but no term on 2025-01-14',
    ]);
  });

  it('a seated member missing from the masthead: refused, naming them', () => {
    const p = parseCountyMinutes(load('2026-07-14'));
    const noHenry = p.masthead.filter((m) => m.surname !== 'Henry');
    expect(checkRoster('2026-07-14', noHenry, names, terms)).toEqual([
      'David G. Henry (0be7d42f-9363-40ad-bbc5-733c862f4395): seated on 2026-07-14, but not printed in the masthead',
    ]);
  });

  it('2027: a successor printed in place of Deckard, whose term is still open in the database: refused both ways', () => {
    const p = parseCountyMinutes(load('2026-07-14'));
    const succeeded = [...p.masthead.filter((m) => m.surname !== 'Deckard'), person('Pat Successor')];
    expect(checkRoster('2027-01-12', succeeded, names, terms)).toEqual([
      'Pat Successor: printed in the masthead, but unknown_name: no listed variant matches "Pat Successor"',
      'Trent Deckard (db4e6911-9dbb-430e-831c-08be094fd637): seated on 2027-01-12, but not printed in the masthead',
    ]);
  });
});
