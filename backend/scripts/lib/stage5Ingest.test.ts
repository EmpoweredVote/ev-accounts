import { describe, expect, it } from 'vitest';
import { checkAtIngest, finalizeCode, unseenFindings, labelsIn, rungTextsFromLadder, storeIdToken, strangeBills, personBills, unsourcedQuotes, type CodeHeader } from './stage5Ingest.js';
import type { PersonFindings } from './sourceStore.js';

const PID = '11111111-1111-4111-8111-111111111111';
const header: CodeHeader = { topic_key: 'gun-policy', season: 3, season_id: 'S', revision_id: 'R', codebook: '0.6' };
const prov = { fetched_by: 'test', fetched_at: '2026-11-01T00:00:00Z', method: 'api' as const };
const vote = {
  id: 'a'.repeat(64), kind: 'record' as const, url: 'https://legis.example/hb1324', date: '2026-03-06', date_precision: 'day' as const,
  instrument_id: 'GA-HB-1324-2025', act: 'yea' as const, motion: 'Passage', gate_by_topic: { 'gun-policy': 'none' },
  note: 'GA House passage: yea.', subjects: ['state silencer ban repealed'], topic_keys: ['gun-policy'], provenance: prov,
};
const words = {
  id: 'b'.repeat(64), kind: 'own-words' as const, url: 'https://campaign.example/issues', date: '2026-01-01', date_precision: 'month' as const,
  passage: 'I will always defend the right of law-abiding citizens to carry without a permit.',
  note: 'Campaign issues page; says "carry without a permit" in the heading.', subjects: ['permitless carry'], topic_keys: ['gun-policy'], provenance: prov,
};
const otherTopic = { ...words, id: 'c'.repeat(64), passage: 'Photo ID keeps elections secure.', topic_keys: ['voting-rights'] };
const pf: PersonFindings = { politician_id: PID, findings: [vote, words, otherTopic], searches: [{ topic_key: 'gun-policy', season: 3, subjects: [], places: ['web'], found: 2, at: '2026-11-01', by: 'x' }] };
const instruments = new Map([['GA-HB-1324-2025', { title: 'HB1324: Crimes and offenses; possessing a silencer; repeal prohibition', operative_text: 'Code Section 16-11-122, relating to possession of a silencer, is repealed in its entirety.' }]]);
const ladder = '   Question: "How should the government regulate firearms?"\n   4. Make carrying a gun easier, such as honoring carry permits from other states.\n   5. Repeal laws that require a permit or registration for a gun, such as the permit to carry.';
const ctx = { instruments, rungTexts: rungTextsFromLadder(ladder) };

const seat = (reasoning: string, ids = [vote.id]) => finalizeCode(
  { politician_id: PID, outcome: 'seated', value: 5, reasoning, finding_ids: ids }, header, pf, new Date('2026-11-12T10:00:00Z'));

describe('finalizeCode', () => {
  it('takes season fields from the header, sets coded_at, and computes evidence_basis from the cited kinds', () => {
    const c = finalizeCode({ politician_id: PID, outcome: 'seated', value: 5, reasoning: 'x', finding_ids: [vote.id, words.id], evidence_basis: 'record', season: 9, coded_at: '2099-01-01' }, header, pf, new Date('2026-11-12T10:00:00Z'));
    expect(c.evidence_basis).toBe('joint');
    expect(c.season).toBe(3);
    expect(c.coded_at).toBe('2026-11-12T10:00:00.000Z');
    expect(c.coded_by).toBe('stage5-coder');
    expect(finalizeCode({ politician_id: PID, outcome: 'seated', value: 5, reasoning: 'x', finding_ids: [words.id] }, header, pf, new Date()).evidence_basis).toBe('own-words');
  });
  it('records every on-topic finding on file at coding time, whatever the coder sends', () => {
    const c = finalizeCode({ politician_id: PID, outcome: 'no-stance', reasoning: 'x', seen_finding_ids: ['z'] }, header, pf, new Date());
    expect(c.seen_finding_ids).toEqual([vote.id, words.id].sort());
  });
  it('leaves evidence_basis out of a no-stance code', () => {
    const c = finalizeCode({ politician_id: PID, outcome: 'no-stance', reasoning: 'searched', evidence_basis: 'record' }, header, pf, new Date());
    expect(c.evidence_basis).toBeUndefined();
  });
});

describe('checkAtIngest', () => {
  it('passes a clean seat', () => {
    expect(checkAtIngest(seat('A Yea on HB 1324 (2025), which repeals the silencer ban: "relating to possession of a silencer, is repealed in its entirety". That is "Repeal laws that require a permit or registration for a gun".'), pf, ctx)).toEqual([]);
  });
  it('refuses a bill the person has no finding on', () => {
    const p = checkAtIngest(seat('A Yea on HB 1324, like the Yea votes on HB 51 and SB 2.'), pf, ctx);
    expect(p.filter((x) => x.includes('not in this person'))).toHaveLength(2);
  });
  it('refuses a store id from another state named as an example', () => {
    expect(checkAtIngest(seat('A Yea on GA-HB-1324-2025, read like TX-SB-1596-2025.'), pf, ctx).join()).toContain('TX-SB-1596-2025');
  });
  it('refuses annex labels, and does not also report them as bills', () => {
    const p = checkAtIngest(seat('Under S3 and R5-AZ, a Yea on HB 1324 is a rung 5 act (C2 does not apply).'), pf, ctx);
    expect(p.filter((x) => x.includes('label'))).toHaveLength(3);
    expect(p.some((x) => x.includes('not in this person'))).toBe(false);
  });
  it('refuses a quote found in no cited source, and accepts one from a cited passage, a quoted note span or an ellipsis edit', () => {
    expect(checkAtIngest(seat('He voted "to abolish every gun permit in the state" on HB 1324.'), pf, ctx).join()).toContain('quote marks');
    const ok = seat('She wrote "defend the right of law-abiding citizens to carry", and the page heads it "carry without a permit" … "is repealed in its entirety".', [vote.id, words.id]);
    expect(checkAtIngest(ok, pf, ctx)).toEqual([]);
    expect(checkAtIngest(seat('The bill says "Code Section 16-11-122 ... is repealed in its entirety".'), pf, ctx)).toEqual([]);
  });
  it('does not take a quote from a finding the code does not cite, and names that finding', () => {
    expect(checkAtIngest(seat('A Yea on HB 1324; she wrote "defend the right of law-abiding citizens".'), pf, ctx).join()).toContain(`finding ${'b'.repeat(12)}…, which the code does not cite`);
  });
  it('accepts a rung quoted with an ellipsis', () => {
    expect(checkAtIngest(seat('That is rung 5, "Repeal laws that require a permit ... such as the permit to carry".'), pf, ctx)).toEqual([]);
  });
  it('still runs checkCode', () => {
    const c = finalizeCode({ politician_id: PID, outcome: 'seated', reasoning: 'HB 1324', finding_ids: [vote.id] }, header, pf, new Date());
    expect(checkAtIngest(c, pf, ctx)).toContain('a seat needs a value');
  });
});

describe('helpers', () => {
  it('reads labels but never a bill', () => {
    expect(labelsIn('S1, S8, Q4, C37, H12, R8, R5-L and R5-AZ; not S. 2747, S 1496, SB 204, H 3003, V4.1, MA-ACTS-C135-2024 or MA-S-1677-2025.'))
      .toEqual(['S1', 'S8', 'Q4', 'C37', 'H12', 'R8', 'R5-L', 'R5-AZ']);
  });
  it('reads a numbered ruling label like R4-2', () => {
    expect(labelsIn('Under R4-2 this holds, and R4-1 settles the rest.')).toEqual(['R4-2', 'R4-1']);
    expect(labelsIn('R4-2.')).toEqual(['R4-2']);
    expect(labelsIn('(R12-3)')).toEqual(['R12-3']);
    expect(labelsIn('R4-2, R4-3; R4-4')).toEqual(['R4-2', 'R4-3', 'R4-4']);
  });
  it('still reads no bill, store id, section number, year or decimal as a label', () => {
    for (const s of [
      'IN-HB-1084-2024', 'MA-H-4135-AMDT-4-2023', 'VA-HB-5020-SP1-2020', 'HB 1084', 'H.B. 1084',
      'Section 4-2', 'sec. 12-3', '§ 35-1', 'IC 35-47-2-1', 'V4.1', '4.2', '3-1', 'R4.2', 'R4-2.5',
      'R4-2025', 'R4-123', 'R123-1', 'XR4-2', 'R4-2-1', '#R4-2', 'Q3-24', 'H1-25', 'S2-1',
    ]) expect(labelsIn(s), s).toEqual([]);
  });
  it('turns a store id into the gate token', () => {
    expect(storeIdToken('GA-HB-1324-2025')).toBe('hb1324');
    expect(storeIdToken('MA-H-4135-AMDT-4-2023')).toBe('h4135');
    expect(storeIdToken('CO-SB25-003-2025')).toBe('sb3');
    expect(strangeBills('Voted Yes on SB 3 (2025).', { ids: new Set(['CO-SB25-003-2025']), tokens: new Set([storeIdToken('CO-SB25-003-2025')!]) })).toEqual([]);
    expect(storeIdToken('MA-ACTS-C135-2024')).toBeNull();
  });
  it('knows a person\'s bills from ids, titles and notes', () => {
    const b = personBills(pf, 'gun-policy', instruments);
    expect(strangeBills('HB 1324, H.B. 1324, HB1324 and GA-HB-1324-2025', b)).toEqual([]);
    expect(strangeBills('HB 13240', b)).toEqual(['HB 13240']);
  });
  it('matches "HB 3594" to a one-letter store id (SC-H-3594-2024)', () => {
    const sc = { ids: new Set(['SC-H-3594-2024', 'SC-S-109-2023']), tokens: new Set(['h3594', 's109']) };
    expect(strangeBills('HB 3594, H. 3594, H 3594, SB 109 and S. 109', sc)).toEqual([]);
    expect(strangeBills('HB 3096 and SB 110', sc)).toEqual(['HB 3096', 'SB 110']);
  });
  it('reads a federal bill a coder writes without dots (2026-12-02)', () => {
    // federal-06-finish: "HJRES 44 (2023)" was read as the bare token "HJRES" and the code was sent back.
    const us = { ids: new Set(['US-HJRES-44-2023', 'US-SJRES-20-2023', 'US-HR-8-2023']), tokens: new Set(['hjres44', 'sjres20', 'hr8']) };
    expect(storeIdToken('US-HJRES-44-2023')).toBe('hjres44');
    expect(strangeBills('Sponsored HJRES 44 (2023).', us)).toEqual([]);
    expect(strangeBills('Voted Yes on SJRES 20 (2023).', us)).toEqual([]);
    expect(strangeBills('Voted Yes on HR 8 (2023).', us)).toEqual([]);
    expect(strangeBills('Sponsored H.J.Res. 44 (2023), S.J.Res. 20 and H.R. 8.', us)).toEqual([]);
  });
  it('still reports a federal bill the person does not hold', () => {
    const us = { ids: new Set(['US-HJRES-44-2023']), tokens: new Set(['hjres44']) };
    expect(strangeBills('Sponsored HJRES 99 (2023).', us)).toEqual(['HJRES 99']);
    expect(strangeBills('Voted Yes on SJRES 21.', us)).toEqual(['SJRES 21']);
  });
  it('ignores quotes under four words and quotes of the ladder', () => {
    expect(unsourcedQuotes('a "ghost gun" and "honoring carry permits from other states"', [], rungTextsFromLadder(ladder))).toEqual([]);
  });
});

describe('a stored bill that keeps its change marks', () => {
  // Maryland, Kentucky and Utah texts carry {+added+} and [-struck-] marks on every line, so an exact quote of the bill
  // as passed was refused for 160 of 230 people (education-library-books, 2026-12-23).
  const marked = '{+(3) MATERIALS MAY NOT BE EXCLUDED OR REMOVED FROM THE+}\n {+CATALOGUE OF A SCHOOL LIBRARY+} [-may be removed at once-] for students{+, unless+} asked.';
  it('finds a quote that runs across the marks', () => {
    expect(unsourcedQuotes('It says "MATERIALS MAY NOT BE EXCLUDED OR REMOVED FROM THE CATALOGUE OF A SCHOOL LIBRARY".', [marked], [])).toEqual([]);
    expect(unsourcedQuotes('It says "A SCHOOL LIBRARY for students, unless asked".', [marked], [])).toEqual([]);
  });
  it('still refuses words the bill does not hold, and still finds struck words only as stored', () => {
    expect(unsourcedQuotes('It says "MATERIALS MAY BE REMOVED FROM THE CATALOGUE".', [marked], [])).toHaveLength(1);
    expect(unsourcedQuotes('It says "A SCHOOL LIBRARY may be removed at once for students".', [marked], [])).toHaveLength(1);
  });
});

describe('unseenFindings', () => {
  const code = (extra: Record<string, unknown>) => ({ ...finalizeCode({ politician_id: PID, outcome: 'seated', value: 5, reasoning: 'x', finding_ids: [vote.id] }, header, pf, new Date('2026-11-12T10:00:00Z')), ...extra });
  const late = { ...words, id: 'd'.repeat(64), provenance: { ...prov, fetched_at: '2026-11-20T00:00:00Z' } };
  const early = { ...words, id: 'e'.repeat(64) };
  const now: PersonFindings = { ...pf, findings: [...pf.findings, late, early, { ...otherTopic, id: 'f'.repeat(64), provenance: late.provenance }] };
  it('with a seen list: every on-topic finding not on it, whatever its date', () => {
    const r = unseenFindings(code({}), now, 'gun-policy');
    expect(r.method).toBe('seen-list');
    expect(r.findings.map((f) => f.id).sort()).toEqual([late.id, early.id].sort());
  });
  it('without one (older codes): on-topic findings fetched after coded_at', () => {
    const { seen_finding_ids: _s, ...old } = code({});
    const r = unseenFindings(old as never, now, 'gun-policy');
    expect(r.method).toBe('fetched-after');
    expect(r.findings.map((f) => f.id)).toEqual([late.id]);
  });
  it('finds nothing when the store has not changed', () => {
    expect(unseenFindings(code({}), pf, 'gun-policy').findings).toEqual([]);
  });
});
