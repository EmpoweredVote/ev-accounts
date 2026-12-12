import { describe, expect, it } from 'vitest';
import type { CoderFinding } from './stage5CoderInputs.js';
import { billName, decideRecord, wordsFor, type RuleBill, type RuleBillRow, type RuleInput } from './stage5RecordRule.js';
import { canonicalizeInstrumentId, checkStanceRow, extractInstrumentIdentifiers, type BundlePolitician, type BundleTopic, type ResearchRow } from './stanceGate.js';
import { storeIdToken, strangeBills } from './stage5Ingest.js';
import { NAMES_INSTRUMENT } from './chair-evidence-patterns.mjs';

// Ruling record-kind.federal-resolutions (answer B, 2026-12-11): a federal simple or concurrent resolution
// (H.Res., S.Res., H.Con.Res., S.Con.Res.) seats a chair when it states an act on the ladder, and is refused when it
// does not. Before this change the record script spelled them "HRES 5 (2023)" and "SRES 682 (2024)", which the
// stance gate could not read: a sponsorship line failed record-no-instrument, and "S.Res. 682" was not read as a
// bill at all, so instrument-not-cited could not check it against its source.
//
// "States an act on the ladder" is the bill table's rung, the same as for any bill: a resolution whose table row
// gives a rung is counted, and one whose row gives none is not. These controls run both through the whole path:
// decideRecord → wordsFor → the stance gate.

const table: Record<string, RuleBillRow> = {
  // States a ladder act (hypothetical text, written for the control).
  'US-HRES-5-2023': { rung: 3, deciding_words: 'calls for a background check on every buyer', why: 'States rung 3.' },
  'US-SRES-682-2024': { rung: 3, deciding_words: 'calls for a background check on every buyer' },
  'US-HCONRES-14-2023': { rung: 3, deciding_words: 'calls for a background check on every buyer' },
  'US-SCONRES-3-2023': { rung: 3, deciding_words: 'calls for a background check on every buyer' },
  // States no ladder act: an honorary resolution.
  'US-HRES-6-2023': { rung: null, why: 'Honors a day of remembrance; it states no act on the ladder.' },
};
const bills: Record<string, RuleBill> = Object.fromEntries(Object.keys(table).map((k) => [k, { inStore: true, multi: false, tallies: [{ yes: 260, no: 160 }] }]));
let n = 0;
const sponsor = (bill: string): CoderFinding => ({ id: `s${++n}`, kind: 'record', url: 'u', date: '2023', date_precision: 'year', instrument_id: bill, act: 'sponsor', note: `sponsor of ${bill}.` });
const yea = (bill: string, date: string): CoderFinding => ({
  id: `v${++n}`, kind: 'record', url: 'u', date, date_precision: 'day', instrument_id: bill, act: 'yea', motion: 'On Agreeing to the Resolution', gate: 'none',
  note: `US Senate, ${date}: yea (tally 60–38); census gate: none.`,
});
const input = (findings: CoderFinding[]): RuleInput => ({
  findings, plainIds: new Set(findings.map((f) => f.id)), table, bill: (id) => bills[id], sides: [[1, 2, 3], [4, 5]], billPrefix: 'US-',
  office: 'U.S. Representative', named: false,
});
const rungText = (r: number) => ({ 3: 'Add limits on buying a gun.' } as Record<number, string>)[r];

const TOPIC: BundleTopic = {
  topic_id: 'id-gun-policy', topic_key: 'gun-policy', topic_revision_id: 'rev', question_number: 1, title: 'gun-policy', question_text: '?',
  stances: [1, 2, 3, 4, 5].map((value) => ({ value, text: `rung ${value}` })),
  applies_federal: true, applies_state: true, applies_local: false, applies_judicial: false, applies_school: false,
};
const PAT: BundlePolitician = { full_name: 'Pat Example', politician_id: 'p1', level: 'federal', race_id: 'r1' };
const gate = (reasoning: string, snippet: string) => {
  const row: ResearchRow = { full_name: 'Pat Example', topic_key: 'gun-policy', value: 3, evidence_type: 'record', reasoning, source_urls: ['https://www.congress.gov/x'] };
  return checkStanceRow(row, { topic: TOPIC, politician: PAT, evidence: [{ full_name: 'Pat Example', topic_key: 'gun-policy', source_url: 'https://www.congress.gov/x', snippet, snippet_index: 0 }] })
    .map((f) => f.check_id);
};

describe('federal simple and concurrent resolutions: seated when they state a ladder act (passing control)', () => {
  it.each([
    ['US-HRES-5-2023', 'H.Res. 5 (2023)', 'H.Res.5 - Calling for a background check on every buyer. 118th Congress (2023-2024). Sponsor: Pat Example.'],
    ['US-HCONRES-14-2023', 'H.Con.Res. 14 (2023)', 'H.Con.Res.14 - Calling for a background check on every buyer. 118th Congress. Sponsor: Pat Example.'],
    ['US-SCONRES-3-2023', 'S.Con.Res. 3 (2023)', 'S.Con.Res.3 - Calling for a background check on every buyer. 118th Congress. Sponsor: Pat Example.'],
  ])('a sponsorship of %s is seated, written "%s", and the gate passes it', (id, name, snippet) => {
    const d = decideRecord(input([sponsor(id)])).decision!;
    expect(d).toMatchObject({ outcome: 'seated', value: 3 });
    const w = wordsFor(d, table, rungText)!;
    expect(w.reasoning).toContain(`Sponsored ${name}.`);
    const flags = gate(w.reasoning, snippet);
    expect(flags).not.toContain('record-no-instrument');
    expect(flags).not.toContain('instrument-not-cited');
  });

  it('a Senate vote on S.Res. 682 is read as that resolution, and the gate tells it from S.Res. 683', () => {
    const d = decideRecord(input([yea('US-SRES-682-2024', '2024-05-09')])).decision!;
    expect(d).toMatchObject({ outcome: 'seated', value: 3 });
    const w = wordsFor(d, table, rungText)!;
    expect(w.reasoning).toContain('Voted Yes on S.Res. 682 (2024)');
    expect(extractInstrumentIdentifiers(w.reasoning).map(canonicalizeInstrumentId)).toContain('sres682');
    expect(gate(w.reasoning, 'S.Res.682 - A resolution calling for a background check on every buyer. Agreed to in the Senate.')).not.toContain('instrument-not-cited');
    expect(gate(w.reasoning, 'S.Res.683 - A resolution designating a week. Agreed to in the Senate.')).toContain('instrument-not-cited');
  });
});

describe('federal simple resolution that states no ladder act: refused (refused control)', () => {
  it('an honorary H.Res. is not seated, and the blank names it as Congress prints it', () => {
    const d = decideRecord(input([sponsor('US-HRES-6-2023')])).decision!;
    expect(d.outcome).toBe('doesnt-fit');
    const w = wordsFor(d, table, rungText)!;
    // Refused for the right reason: the table gives it no position on the ladder, not that its name is unreadable.
    expect(w.open_note).toContain('Sponsored H.Res. 6 (2023)');
    expect(w.reasoning).toContain('the bill table gives H.Res. 6 (2023) no position on the ladder');
  });
});

describe('the spellings each reader must take', () => {
  it.each([
    ['US-HRES-5-2023', 'H.Res. 5 (2023)'],
    ['US-SRES-682-2024', 'S.Res. 682 (2024)'],
    ['US-HCONRES-14-2023', 'H.Con.Res. 14 (2023)'],
    ['US-SCONRES-3-2023', 'S.Con.Res. 3 (2023)'],
  ])('billName(%s) is %s', (id, want) => expect(billName(id)).toBe(want));

  it('NAMES_INSTRUMENT sees each resolution, dotted, spaced or bare, with its number', () => {
    for (const s of ['Sponsored H.Res. 5 (2023).', 'Sponsored S.Res. 682 (2024).', 'Sponsored H.Con.Res. 14 (2023).', 'Sponsored S.Con.Res. 3 (2023).',
      'Sponsored HRES 5.', 'Sponsored SRES 682.', 'Sponsored HCONRES 14.', 'Sponsored SCONRES 3.', 'H. RES. 5', 'S. CON. RES. 3']) {
      expect(NAMES_INSTRUMENT.test(s), s).toBe(true);
    }
  });
  it('NAMES_INSTRUMENT still refuses the words with no number', () => {
    for (const s of ['a simple resolution was debated', 'the S.Res. was agreed to', 'HRES rules apply', 'the H.Con.Res. passed']) {
      expect(NAMES_INSTRUMENT.test(s), s).toBe(false);
    }
  });
  it('the gate reads each one as one identifier, and folds every spelling to the store token', () => {
    for (const [text, id] of [['S.Res. 682', 'US-SRES-682-2024'], ['SRES 682', 'US-SRES-682-2024'], ['S. RES. 682', 'US-SRES-682-2024'],
      ['S.Con.Res. 3', 'US-SCONRES-3-2023'], ['SCONRES 3', 'US-SCONRES-3-2023'], ['H.Res. 5', 'US-HRES-5-2023'], ['H.Con.Res. 14', 'US-HCONRES-14-2023']] as const) {
      const got = extractInstrumentIdentifiers(text);
      expect(got, text).toHaveLength(1);
      expect(canonicalizeInstrumentId(got[0]), text).toBe(storeIdToken(id));
    }
  });
  it('the ingest check knows a resolution the person holds, and names one they do not', () => {
    const us = { ids: new Set(['US-SRES-682-2024', 'US-SCONRES-3-2023']), tokens: new Set(['sres682', 'sconres3']) };
    expect(strangeBills('Voted Yes on S.Res. 682 (2024) and sponsored S.Con.Res. 3 (2023).', us)).toEqual([]);
    expect(strangeBills('Voted Yes on S.Res. 683 (2024).', us)).toEqual(['S.Res. 683']);
  });
});
