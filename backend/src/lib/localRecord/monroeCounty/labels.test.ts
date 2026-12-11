// motionLabel: a short readable label for a roll call, made from the printed motion sentence (Chris, 2026-12-10:
// "Approve Resolution 2026-23B", not "Roll call 01"). Every expected label below is for a real sentence from the
// fixtures, copied verbatim.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_LABEL, motionLabel } from './labels.js';
import { parseCountyMinutes } from './minutes.js';

const CASES: [string, string][] = [
  ['Feitl moved to approve Resolution 2026-23B, Part 2 Approval of Tax Abatement for Scientia, LLC. Wiltz seconded.', 'Approve Resolution 2026-23B'],
  ['Henry moved to approve Ordinance 2026-17. Iversen seconded.', 'Approve Ordinance 2026-17'],
  ['Iversen moved to deny Ordinance 2026-17. Wiltz seconded.', 'Deny Ordinance 2026-17'],
  [
    'Iversen moved to open for discussion and the second reading and approval of Ordinance 2026-17 fixing terms and conditions for the purchase of land, and read it into record. Deckard seconded.',
    'Approve Ordinance 2026-17 on second reading',
  ],
  ['Iversen moved to open for discussion Resolution 2025-05 Opposing Indiana Senate Bill 1. Deckard seconded.', 'Open discussion on Resolution 2025-05'],
  ['Deckard moved to adopt the Resolution as amended. Iversen seconded.', 'Adopt the Resolution as amended'],
  [
    'Feitl moved to table items 8H and 8I, the Auditor’s additional appropriation and de-appropriation requests, indefinitely. Deckard seconded.',
    'Table items 8H and 8I',
  ],
  [
    'Feitl moved to approve the Highway Department’s in Fund 4920-0000, Westside Economic Development TIF, for an additional appropriation of $200,000 in the Services Category. Henry seconded.',
    'Approve Highway Department request: additional appropriation of $200,000',
  ],
  [
    'Feitl moved to approve the Board of Commissioners’ request in Fund 1186-0000, Rainy Day, for an additional appropriation of one million six hundred and five thousand four hundred and sixty-four dollars and 84 cents ($1,605,464.84) in the Capital Category. Deckard seconded.',
    'Approve Board of Commissioners request: additional appropriation of $1,605,464.84',
  ],
  [
    'Iversen moved to open for discussion and possible approval of the Treasurer’s request to be exempt from the hiring freeze and be allowed to hire in Fund 1000-0003, County General-Treasurer, one full-time Collections Deputy. Deckard seconded.',
    'Approve Treasurer request: exemption from the hiring freeze',
  ],
  [
    'Iversen moved to open for discussion and possible approval of Probation’s request to be exempt from the hiring freeze and be allowed to hire four (4) full-time Probation Officer positions in Fund 1000-0226, County General-Probation, and two (2) full-time Probation Officer positions. Deckard seconded.',
    'Approve Probation request: exemption from the hiring freeze',
  ],
  [
    'Iversen moved to approve the Health Department’s request in Fund 8104-9626, Public Health Emergency Preparedness Grant, for a category transfer of $1,998.91 from the Services Category to the Supplies Category. Deckard seconded.',
    'Approve Health Department request: category transfer of $1,998.91',
  ],
  [
    'Iversen moved to approve the Sheriff Office’s request in Fund 1000-0005, County General-Sheriff, to de- appropriate $13,500 in the Personnel Category. Deckard seconded.',
    'Approve Sheriff Office request: de-appropriation of $13,500',
  ],
  [
    'Iversen moved to approve the Youth Services Bureau’s request in Fund 9111-9627, 1503 YSB Grant, to approve additional appropriations of $48,150.23 in the Personnel Category, and $1,000 in the Services Category, for a total appropriation of $49,150.23. Deckard seconded.',
    'Approve Youth Services Bureau request: additional appropriations',
  ],
  [
    'Iversen moved to approve the Health Department’s request to amend the 2026 Salary Ordinance to add in Fund 1159-0000, Health Fund, account line 10190, Clinical Assistant, COMOT B, 35 Hours, Non-Exempt level. Deckard seconded.',
    'Approve Health Department request: salary ordinance change',
  ],
  [
    'Iversen moved to approve the Highway Department’s request for a fund-to-fund transfer of cash in the amount of $4,000 from Fund 1169-0000, Local Road and Street to 8190-0000, Fairfax Road Safety Improvement. Deckard seconded.',
    'Approve Highway Department request: fund-to-fund transfer of $4,000',
  ],
  // More than one amount: the kind alone, never one of the amounts.
  [
    'Iversen moved to approve the Health Department’s request in Fund 8112-9626, STD Strengthening Prevention Grant, a category transfer of $164.99 from the Supplies Category, $15,533.77 from the Services Category and $12,500 from the Capital Category for a total appropriation of $28,198.76 into the Personnel Category. Deckard seconded.',
    'Approve Health Department request: category transfer',
  ],
  [
    'Iversen moved to approve the Health Department’s request in Fund 1161-9625, Local Public Health Services, a de-appropriation of $54,367.40 in the Personnel Category and in Fund 1161-9626, Local Public Health Services, a de-appropriation of $19,727.60 in the Personnel Category. Deckard seconded.',
    'Approve Health Department request: de-appropriation',
  ],
  [
    'Iversen moved to approve the Health Department’s request in Fund 1159-0000, Health Fund the creation of account lines 26997, COVID Supplies, and 26800 VAXCARE Supplies and to simultaneously appropriate $783,202.06 in the Supplies category. Deckard seconded.',
    'Approve Health Department request: appropriation of $783,202.06',
  ],
  ['Iversen moved to reclassify the Health Services Director position to an SO at $36 hourly. Deckard second.', 'Reclassify the Health Services Director position to an SO at $36 hourly'],
  [
    'Feitl moved to approve the following consent agenda items for July 14th: A. The Health Department’s request in Fund 8112-9626, STD Strengthening Prevention Grant, for a category transfer of $956.65 from the Supplies Category to the Services Category. Deckard seconded.',
    'Approve the following consent agenda items for July 14th',
  ],
  // Extra sentences between the motion and "seconded" are not part of the label.
  [
    'Iversen moved to approve the request to amend the 2025 Salary Ordinance in Fund 1161-0000, Local Public Health Services Fund, account line 10177, Health Services Director, from a PAT D; 35 Hour to an EXE A; 40 Hour position. As a reminder this is the second reading for this request due to the lack of a unanimous vote on April 8th. Deckard seconded.',
    'Approve the request to amend the 2025 Salary Ordinance in Fund 1161-0000',
  ],
];

describe('motionLabel', () => {
  it.each(CASES)('%s', (sentence, label) => {
    expect(motionLabel(sentence, 'ANY HEADING')).toBe(label);
  });

  it('a roll call with no printed motion is labelled from its agenda heading', () => {
    expect(motionLabel(null, 'LEGAL DEPARTMENT – 5:10 pm')).toBe('Vote on Legal Department');
    expect(motionLabel(null, null)).toBe('Vote (motion not printed)');
  });

  it('a motion to split is procedure, not the question: the roll call after it is labelled from its agenda heading', () => {
    // 2026-07-14: the roll call "on item 6A" follows "Hawk moved to split the motion into two votes." It is the vote on
    // consent item A, not on splitting.
    expect(motionLabel('Hawk moved to split the motion into two votes. Deckard seconded.', 'HEALTH DEPARTMENT, Lori Kelley')).toBe(
      'Vote on Health Department',
    );
  });

  it('a long plain motion is cut at a word, within the limit', () => {
    const l = motionLabel(
      'Feitl moved to approve that Monroe County officially accepts responsibility for the post-closure care on behalf of the Waste Reduction District of Monroe County pursuant to Indiana Administrative Code 329-IAC- 39-3. Henry seconded.',
      null,
    );
    expect(l.length).toBeLessThanOrEqual(MAX_LABEL);
    expect(l).toBe('Approve that Monroe County officially accepts responsibility for the post-closure care...');
  });
});

describe('motionLabel over every roll call in the digital fixtures', () => {
  const dir = new URL('./__fixtures__/', import.meta.url);
  const files = readdirSync(dir).filter((f) => /^\d{4}-\d{2}-\d{2}\.txt$/.test(f));
  const rows = files.flatMap((f) =>
    parseCountyMinutes(readFileSync(new URL(f, dir), 'utf8')).rollCalls.map((rc) => ({
      f, item: rc.agendaItem, label: motionLabel(rc.motion?.sentence ?? null, rc.agendaHeading),
    })),
  );

  it('reads all 109 roll calls', () => expect(rows).toHaveLength(109));

  it('every label is short, starts with a capital verb, and never names the mover or says "Roll call"', () => {
    const bad = rows.filter(
      (r) => !r.label || r.label.length > MAX_LABEL || !/^[A-Z]/.test(r.label) || /\bmoved\b|seconded|^Roll call/i.test(r.label)
        || /^(Crossley|Iversen|Deckard|Feitl|Hawk|Henry|Wiltz)\b/.test(r.label),
    );
    expect(bad).toEqual([]);
  });
});
