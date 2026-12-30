import { describe, it, expect } from 'vitest';
import {
  actClaimProblems, pronounProblems, gateAndSubjectProblems, billTextProblems, buildSummary, lintSummary, summaryVerdict, agreementRate, SummaryDraftSchema, SummaryCheckSchema,
  type SummaryDraft, type SummaryCheck,
} from './stage5Summary.js';
import { shownSha256 } from './stage5QuoteCheck.js';
import type { Finding } from './sourceStore.js';
import type { Stage5Code } from './stage5Code.js';

const PID = '11111111-1111-4111-8111-111111111111';
function finding(id: string, url: string): Finding {
  return {
    id, kind: 'own-words', url, date: '2024-01-01', date_precision: 'day', passage: 'p', note: 'n',
    subjects: ['s'], topic_keys: ['gun-policy'], provenance: {} as Finding['provenance'],
  } as Finding;
}
const f1 = finding('f1', 'https://a.example/one');
const f2 = finding('f2', 'https://b.example/two');
const f3 = finding('f3', 'https://a.example/one/#frag');
const f4 = finding('f4', 'https://c.example/four');
const code = { politician_id: PID, topic_key: 'gun-policy' } as Stage5Code;
const ctx = (findings: Finding[]) => ({ findings, code, sides: '1,2,3/4,5' });
const draft = (sentences: { text: string; cites: string[] }[]): SummaryDraft => ({ politician_id: PID, topic_key: 'gun-policy', sentences });
const two = (a = 'A.', b = 'B.', ca = ['f1'], cb = ['f2']) => draft([{ text: a, cites: ca }, { text: b, cites: cb }]);
/** two() behind an opening line, the shape the lint requires of a summary of two or more sentences. */
const led = (a = 'A.', b = 'B.', ca = ['f1'], cb = ['f2']): SummaryDraft =>
  ({ ...two(a, b, ca, cb), sentences: [{ text: 'He leans one way.', lead: true }, ...two(a, b, ca, cb).sentences] });

describe('buildSummary', () => {
  it('numbers by first use and places markers before closing punctuation', () => {
    const r = buildSummary(two('A.', 'B.', ['f2'], ['f1', 'f2']), [f1, f2]);
    expect(r.text).toBe('A [1]. B [2, 1].');
    expect(r.sources).toEqual([f2.url, f1.url]);
    expect(r.sha256).toBe(shownSha256(r.text));
  });
  it('gives two findings on one URL one number', () => {
    const r = buildSummary(draft([{ text: 'A.', cites: ['f1'] }, { text: 'B.', cites: ['f3'] }]), [f1, f3]);
    expect(r.sources).toHaveLength(1);
    expect(r.text).toBe('A [1]. B [1].');
    const s = buildSummary(draft([{ text: 'A.', cites: ['f1', 'f3'] }, { text: 'B.', cites: ['f1'] }]), [f1, f3]);
    expect(s.text).toBe('A [1]. B [1].');
  });
  it('throws on a cite it cannot find', () => {
    expect(() => buildSummary(two(), [f1])).toThrow(/f2/);
  });
});

describe('lintSummary', () => {
  const fs = [f1, f2, f3, f4];
  it('requires an opening line once a summary has two or more sentences (ruling 6)', () => {
    expect(lintSummary(two(), ctx(fs)).join(' ')).toMatch(/opens with a plain-direction line/);
    expect(lintSummary(draft([{ text: 'A.', cites: ['f1'] }]), ctx(fs))).toEqual([]);
  });
  it('is clean for a good draft', () => { expect(lintSummary(led(), ctx(fs))).toEqual([]); });
  it('refuses a cite not in the person\'s findings', () => {
    expect(lintSummary(led('A.', 'B.', ['f1'], ['zzz']), ctx(fs)).join(' ')).toMatch(/zzz/);
  });
  it('refuses a sentence with no cites', () => {
    expect(lintSummary(led('A.', 'B.', ['f1'], []), ctx(fs)).join(' ')).toMatch(/no citation/i);
  });
  it('refuses 0 or 6 sentences and accepts 1 (ruling 2026-11-22: one finding is often enough)', () => {
    const s = { text: 'A.', cites: ['f1'] };
    expect(lintSummary(draft([]), ctx(fs)).join(' ')).toMatch(/1.5 sentences/);
    expect(lintSummary(draft([s]), ctx(fs))).toEqual([]);
    expect(lintSummary(draft(Array(6).fill(s)), ctx(fs)).join(' ')).toMatch(/1.5 sentences/);
    expect(lintSummary(draft([{ text: 'Lead.', lead: true } as never, ...Array(4).fill(s)]), ctx(fs))).toEqual([]);
  });
  it('refuses an entry holding two sentences, accepts abbreviations', () => {
    expect(lintSummary(led('It passed. Then it failed.'), ctx(fs)).join(' ')).toMatch(/more than one sentence/);
    expect(lintSummary(led('The U.S. Senate passed it.'), ctx(fs))).toEqual([]);
    expect(lintSummary(led('Sen. Smith spoke, e.g. Dr. Jones agreed.'), ctx(fs))).toEqual([]);
  });
  it('reads a middle initial as part of a name, not a sentence end', () => {
    expect(lintSummary(led('Danica A. Roem voted for A.', 'Richard H. Stuart voted for B.'), ctx(fs))).toEqual([]);
    expect(lintSummary(led('J.D. Diggs voted for A.', 'Bob voted for B.'), ctx(fs))).toEqual([]);
    expect(lintSummary(led('He voted for it. She voted for B.'), ctx(fs)).join()).toMatch(/more than one sentence/);
    // a first name written short is not a sentence end (Wm. Weston J. Newton, South Carolina)
    expect(lintSummary(led('Wm. Weston J. Newton voted for it.'), ctx(fs)).join()).not.toMatch(/more than one sentence/);
  });
  it('reads "Roe v. Wade" as one name, not a sentence end (abortion, 2026-12-26)', () => {
    expect(lintSummary(led('Smith backs the Roe v. Wade standard.'), ctx(fs)).join()).not.toMatch(/more than one sentence/);
    expect(lintSummary(led('Smith backs Roe v. Wade. Jones does not.'), ctx(fs)).join()).toMatch(/more than one sentence/);
  });
  it('refuses a cited quotation that ends in its own full stop (border-security, 2026-12-27)', () => {
    expect(lintSummary(led('Smith wrote: "We must secure the border."'), ctx(fs)).join()).toMatch(/full stop inside the quotation mark/);
    expect(lintSummary(led('Smith wrote: “We must secure the border.”'), ctx(fs)).join()).toMatch(/full stop inside the quotation mark/);
    expect(lintSummary(led('Smith wrote: "We must secure the border".'), ctx(fs)).join()).not.toMatch(/full stop inside/);
    expect(lintSummary(led('Smith spoke of "Washington, D.C."'), ctx(fs)).join()).not.toMatch(/full stop inside/);
  });
  it('refuses the word rung and a rung number', () => {
    expect(lintSummary(led('Holds rung 3.'), ctx(fs)).join(' ')).toMatch(/rung/i);
    expect(lintSummary(led('Sits on the ladder.'), ctx(fs)).join(' ')).toMatch(/ladder/i);
  });
  it('refuses a party name', () => {
    expect(lintSummary(led('Joined the Republican caucus.'), ctx(fs)).join(' ')).toMatch(/party/i);
  });
  it('refuses "often" with 2 distinct cites and passes with 3', () => {
    expect(lintSummary(led('He often votes yes.', 'B.', ['f1', 'f2']), ctx(fs)).join(' ')).toMatch(/often/);
    expect(lintSummary(led('He often votes yes.', 'B.', ['f1', 'f2', 'f4']), ctx(fs))).toEqual([]);
  });
  it('refuses "more than once" with 1 cite', () => {
    expect(lintSummary(led('She said so more than once.', 'B.', ['f1']), ctx(fs)).join(' ')).toMatch(/more than once/);
    expect(lintSummary(led('She said so more than once.', 'B.', ['f1', 'f2']), ctx(fs))).toEqual([]);
  });
  it('accepts only this person\'s findings when 40+ are supplied', () => {
    const many = Array.from({ length: 45 }, (_, i) => finding(`g${i}`, `https://x.example/${i}`));
    const mine = [...many, f1, f2];
    expect(lintSummary(led(), ctx(mine))).toEqual([]);
    expect(lintSummary(led('A.', 'B.', ['g44'], ['g0']), ctx(many)).join(' ')).toBe('');
    expect(lintSummary(led('A.', 'B.', ['f1'], ['f2']), ctx(many)).join(' ')).toMatch(/f1/);
  });
});

describe('schemas', () => {
  it('parse', () => {
    expect(SummaryDraftSchema.parse(two()).sentences).toHaveLength(2);
    const c = { politician_id: PID, topic_key: 't', text_sha256: 'x', checker: 'c', family: 'gpt', sentences: [], verdict: 'pass', at: '2026-11-22T10:00:00-05:00' };
    expect(SummaryCheckSchema.parse(c).family).toBe('gpt');
    expect(() => SummaryCheckSchema.parse({ ...c, at: '2026-11-22' })).toThrow();
  });
});

describe('summaryVerdict', () => {
  const mk = (family: SummaryCheck['family'], verdict: 'pass' | 'fail', sha = 'S'): SummaryCheck => ({
    politician_id: PID, topic_key: 't', text_sha256: sha, checker: 'x', family, sentences: [], verdict, at: '2026-11-22T10:00:00Z',
  });
  const req: SummaryCheck['family'][] = ['claude', 'gpt'];
  it('passes when all required pass on the sha', () => { expect(summaryVerdict([mk('claude', 'pass'), mk('gpt', 'pass')], 'S', req)).toBe('passed'); });
  it('holds on any fail', () => { expect(summaryVerdict([mk('claude', 'pass'), mk('gpt', 'fail')], 'S', req)).toBe('held'); });
  it('ignores another sha, so a missing family holds', () => {
    expect(summaryVerdict([mk('claude', 'pass'), mk('gpt', 'pass', 'OTHER')], 'S', req)).toBe('held');
  });
  it('treats a failing sentence as a fail even when the top verdict passes', () => {
    const bad = { ...mk('gpt', 'pass'), sentences: [{ index: 0, verdict: 'fail' as const, reason: 'x' }] };
    expect(summaryVerdict([mk('claude', 'pass'), bad], 'S', req)).toBe('held');
    const badClaude = { ...mk('claude', 'pass'), sentences: [{ index: 1, verdict: 'fail' as const, reason: 'x' }] };
    expect(summaryVerdict([badClaude, mk('gpt', 'pass')], 'S', req)).toBe('failed');
  });
  it('does not let a re-run on the same text clear an earlier fail', () => {
    const g1 = { ...mk('gpt', 'fail'), at: '2026-11-22T10:00:00Z' };
    const g2 = { ...mk('gpt', 'pass'), at: '2026-11-22T11:00:00Z' };
    expect(summaryVerdict([mk('claude', 'pass'), g1, g2], 'S', req)).toBe('held');
  });
  it('schema refuses pass with a failing sentence', () => {
    const c = { ...mk('gpt', 'pass'), sentences: [{ index: 0, verdict: 'fail', reason: 'x' }] };
    expect(() => SummaryCheckSchema.parse(c)).toThrow();
  });
  it('a family named twice in required needs two checks by different checkers', () => {
    const two: SummaryCheck['family'][] = ['claude', 'claude'];
    const a = { ...mk('claude', 'pass'), checker: 'claude-a' };
    const b = { ...mk('claude', 'pass'), checker: 'claude-b' };
    expect(summaryVerdict([a], 'S', two)).toBe('held');
    expect(summaryVerdict([a, { ...a, at: '2026-11-22T11:00:00Z' }], 'S', two)).toBe('held');
    expect(summaryVerdict([a, b], 'S', two)).toBe('passed');
    expect(summaryVerdict([a, { ...b, text_sha256: 'OTHER' }], 'S', two)).toBe('held');
    expect(summaryVerdict([a, { ...b, verdict: 'fail' }], 'S', two)).toBe('failed');
  });
  it('fails when claude fails', () => { expect(summaryVerdict([mk('claude', 'fail'), mk('gpt', 'pass')], 'S', req)).toBe('failed'); });
});

describe('agreementRate', () => {
  it('is the share that agree', () => {
    expect(agreementRate([{ all_agree: true }, { all_agree: false }, { all_agree: true }, { all_agree: true }])).toBe(0.75);
    expect(agreementRate([])).toBe(0);
  });
});

// Ruling 2026-11-22 (runner): a summary reads as one paragraph about the person — an opening line in plain words
// with no marker, then acts grouped by what they did, each part carrying its own markers.
describe('lead line and parts', () => {
  const fs = [f1, f2, f4];
  const lead = (text: string) => ({ text, lead: true as const });
  const parts = (...p: [string, string[]][]) => ({ parts: p.map(([text, cites]) => ({ text, cites })) });
  const d = (...sentences: unknown[]) => ({ politician_id: PID, topic_key: 'gun-policy', sentences }) as SummaryDraft;

  it('renders a marker after each part, moving a trailing comma after the marker', () => {
    const r = buildSummary(d(parts(['He voted to end the license requirement,', ['f1']], ['to honor more licenses', ['f2']], ['and to repeal the silencer ban.', ['f4']])), fs);
    expect(r.text).toBe('He voted to end the license requirement [1], to honor more licenses [2] and to repeal the silencer ban [3].');
    expect(r.sentences).toEqual([r.text]);
    expect(r.cites).toEqual([['f1', 'f2', 'f4']]);
  });
  it('renders the lead with no marker and gives it every cite in the summary', () => {
    const r = buildSummary(d(lead('He has voted to loosen limits on guns.'), { text: 'He voted for A.', cites: ['f2'] }, parts(['He backed B', ['f1']], ['and C.', ['f4']])), fs);
    expect(r.text).toBe('He has voted to loosen limits on guns. He voted for A [1]. He backed B [2] and C [3].');
    expect(r.sentences).toEqual(['He has voted to loosen limits on guns.', 'He voted for A [1].', 'He backed B [2] and C [3].']);
    expect(r.cites).toEqual([['f2', 'f1', 'f4'], ['f2'], ['f1', 'f4']]);
    expect(r.sources).toEqual([f2.url, f1.url, f4.url]);
  });
  it('lints a good lead-and-parts draft clean', () => {
    expect(lintSummary(d(lead('He has often voted to loosen limits on guns.'), parts(['He voted for A,', ['f1']], ['B', ['f2']], ['and C.', ['f4']])), ctx(fs))).toEqual([]);
  });
  it('refuses a lead that is not first, a lead alone, a lead with cites, and a part with no cite', () => {
    expect(lintSummary(d({ text: 'A.', cites: ['f1'] }, lead('Lead.')), ctx(fs)).join()).toMatch(/opening line must be the first/);
    expect(lintSummary(d(lead('Lead.')), ctx(fs)).join()).toMatch(/opening line needs at least one cited sentence after it/);
    expect(lintSummary(d({ text: 'Lead.', lead: true, cites: ['f1'] }, { text: 'A.', cites: ['f1'] }), ctx(fs)).join()).toMatch(/opening line carries no cites/);
    expect(lintSummary(d(parts(['A', ['f1']], ['and B.', []])), ctx(fs)).join()).toMatch(/part 2: no citation/);
  });
  it('refuses a sentence with both text and parts, and markers inside a part', () => {
    expect(lintSummary(d({ text: 'A.', cites: ['f1'], parts: [{ text: 'A.', cites: ['f1'] }] }), ctx(fs)).join()).toMatch(/either text or parts/);
    expect(lintSummary(d(parts(['A [1]', ['f1']], ['and B.', ['f2']])), ctx(fs)).join()).toMatch(/citation markers/);
  });
  it('counts a quantity word in the lead against every cite in the summary', () => {
    expect(lintSummary(d(lead('He often voted for gun bills.'), { text: 'A.', cites: ['f1'] }, { text: 'B.', cites: ['f2'] }), ctx(fs)).join()).toMatch(/"often" with 2/);
  });
  it('counts sentences in a lead-plus-parts summary, lead included, 1-5', () => {
    const s = { text: 'A.', cites: ['f1'] };
    expect(lintSummary(d(lead('L.'), s, s, s, s, s), ctx(fs)).join()).toMatch(/1-5 sentences; this has 6/);
  });
});

describe('actClaimProblems: "sponsored" or "voted" must match the cited findings', () => {
  const rec = (id: string, bill: string, act: string): Finding => ({
    id, kind: 'record', url: `https://example.gov/${bill}`, date: '2024-01-01', date_precision: 'day', act, instrument_id: bill,
    note: 'n', subjects: ['s'], topic_keys: ['gun-policy'], provenance: {} as Finding['provenance'],
  } as Finding);
  const fs = [rec('v1', 'XX-HB-1-2024', 'yea'), rec('s1', 'XX-HB-1-2024', 'sponsor'), rec('v2', 'XX-HB-2-2024', 'yea'),
    rec('s3', 'XX-HB-3-2024', 'sponsor'), rec('o4', 'XX-HB-4-2024', 'signed'), finding('w5', 'https://example.com/s')];
  const one = (parts: { text: string; cites: string[] }[]) => actClaimProblems({ politician_id: 'p', topic_key: 'gun-policy', sentences: [{ parts }] }, fs);

  it('refuses "co-sponsored and voted for" of a bill with a vote only, and of a later part that inherits it', () => {
    expect(one([{ text: 'He co-sponsored and voted for bills to do A', cites: ['v1', 's1', 'v2'] }, { text: 'and to do B.', cites: ['s3'] }])).toEqual([
      'sentence 1, part 1: says the person sponsored XX-HB-2-2024, but its cited findings show only a vote; cite the sponsorship finding or say only "voted"',
      'sentence 1, part 2: says the person voted on XX-HB-3-2024, but its cited findings show only a sponsorship; cite the vote finding or say only "sponsored"',
    ]);
    expect(one([{ text: 'He was an author of, and in the Senate voted for, a bill to do A.', cites: ['v2'] }])).toHaveLength(1);
  });

  it('passes it when every bill has both findings, and passes a single claim that matches', () => {
    expect(one([{ text: 'He co-sponsored and voted for a bill to do A', cites: ['v1', 's1'] }, { text: 'and co-sponsored a bill to do C.', cites: ['s3'] }])).toEqual([]);
    expect(one([{ text: 'He voted for bills to do A', cites: ['v1'] }, { text: 'and to do B.', cites: ['v2'] }])).toEqual([]);
  });

  it('refuses a single claim the findings do not show', () => {
    expect(one([{ text: 'He co-sponsored a bill to do B.', cites: ['v2'] }])).toHaveLength(1);
    expect(one([{ text: 'He voted against a bill to do C.', cites: ['s3'] }])).toHaveLength(1);
  });

  it('keeps an aside to its own part: the parts after still inherit the sentence verb', () => {
    expect(one([{ text: 'He voted for a bill to do B,', cites: ['v2'] }, { text: 'for a bill he co-sponsored to do A,', cites: ['v1', 's1'] },
      { text: 'and for a bill to do B again.', cites: ['v2'] }])).toEqual([]);
    expect(one([{ text: 'He voted for a bill to do A,', cites: ['v1'] }, { text: 'and for a bill to do B, which he co-sponsored.', cites: ['v2'] }])).toHaveLength(1);
  });

  it('leaves to the checker what code cannot decide', () => {
    // Two separate claims in one part: which bill each is about is not in the draft.
    expect(one([{ text: 'He voted for one in 2022 and co-sponsored one in 2024.', cites: ['v2', 's3'] }])).toEqual([]);
    expect(one([{ text: 'He co-sponsored and voted for A, and voted for a similar bill.', cites: ['v1', 's1', 'v2'] }])).toEqual([]);
    // After an unclear part nothing is inherited.
    expect(one([{ text: 'He voted for one and co-sponsored one', cites: ['v2', 's3'] }, { text: 'and to do C.', cites: ['s3'] }])).toEqual([]);
    // An act that is neither, a statement, and a part with no act word.
    expect(one([{ text: 'He voted for a bill to do D.', cites: ['o4'] }])).toEqual([]);
    expect(one([{ text: 'He said he voted for gun rights.', cites: ['w5'] }])).toEqual([]);
    expect(one([{ text: 'A bill to do C.', cites: ['s3'] }])).toEqual([]);
  });

  it('is part of lintSummary', () => {
    const draft: SummaryDraft = { politician_id: 'p', topic_key: 'gun-policy', sentences: [{ text: 'He co-sponsored a bill to do B.', cites: ['v2'] }] };
    expect(lintSummary(draft, { findings: fs, code: { outcome: 'doesnt-fit' } as Stage5Code, sides: '1,2,3/4,5' }).join(' ')).toContain('says the person sponsored XX-HB-2-2024');
  });
});

describe('the closing "why no position" sentence of a doesnt-fit summary', () => {
  const blank = { ...code, outcome: 'doesnt-fit' } as Stage5Code;
  const why = { text: 'That shows a direction, not how far he would go.', why: true };
  const withWhy = (...sentences: SummaryDraft['sentences']): SummaryDraft => ({ politician_id: PID, topic_key: 'gun-policy', sentences });
  const one = { text: 'A.', cites: ['f1'] };
  const lint = (d: SummaryDraft, c = blank) => lintSummary(d, { findings: [f1, f2], code: c, sides: '1,2,3/4,5' });
  it('is required once, last, without cites; one cited sentence still needs no opening line', () => {
    expect(lint(withWhy(one, why))).toEqual([]);
    expect(lint(withWhy(one)).join(' ')).toMatch(/ends with one "why" sentence/);
    expect(lint(withWhy(why, one)).join(' ')).toMatch(/must be the last sentence/);
    expect(lint(withWhy(one, { ...why, cites: ['f1'] })).join(' ')).toMatch(/carries no cites/);
    expect(lint(withWhy(one, { ...why, text: 'It fits no rung.' })).join(' ')).toMatch(/ladder wording/);
  });
  it('is refused on a seated summary', () => {
    expect(lint(withWhy(one, why), { ...code, outcome: 'seated' } as Stage5Code).join(' ')).toMatch(/only a doesnt-fit summary/);
  });
  it('renders with no marker and rests on every cited finding', () => {
    const r = buildSummary(withWhy(one, why), [f1, f2]);
    expect(r.text).toBe('A [1]. That shows a direction, not how far he would go.');
    expect(r.cites).toEqual([['f1'], ['f1']]);
  });
});

describe('gateAndSubjectProblems: a subject-only bill and a gated vote called a position', () => {
  const rec = (id: string, bill: string, gate?: string): Finding => ({
    id, kind: 'record', url: `https://example.gov/${bill}`, date: '2024-01-01', date_precision: 'day', act: 'yea', instrument_id: bill,
    note: 'n', subjects: ['s'], topic_keys: ['gun-policy'], provenance: {} as Finding['provenance'],
    ...(gate ? { gate_by_topic: { 'gun-policy': gate } } : {}),
  } as Finding);
  const fs = [rec('v1', 'XX-HB-1-2024'), rec('g2', 'XX-HB-2-2024', 'near-unanimous'), rec('m3', 'XX-HB-3-2024', 'multi-subject'),
    rec('g4', 'XX-HB-4-2024', 'near-unanimous'), { ...rec('s4', 'XX-HB-4-2024'), act: 'sponsor' } as Finding, finding('w5', 'https://example.com/s')];
  const one = (text: string, cites: string[]) => gateAndSubjectProblems({ politician_id: 'p', topic_key: 'gun-policy', sentences: [{ text, cites }] }, fs);

  it('refuses a bill named only by its subject', () => {
    for (const t of ['She voted for a 2024 bill relating to firearms.', 'He voted for two firearms bills.', 'He voted for a bill on guns.',
      'He voted for SB 1, a gun bill, in 2024.', 'He also voted for a 2017 bill on handguns']) {
      expect(one(t, ['v1']), t).toEqual([expect.stringMatching(/sentence 1: describes a bill only by its subject/)]);
    }
  });
  it('lets a subject phrase pass when the bill is also described, or when only a statement is cited', () => {
    for (const t of ['He voted for a bill on guns in schools.', 'She co-sponsored a concealed firearms bill, which lowered the carry age to 18.',
      'He voted for a firearms bill to end the waiting period.', 'He voted for a bill to ban bump stocks.']) {
      expect(one(t, ['v1']), t).toEqual([]);
    }
    expect(one('Presenting her gun bills, she said guns harm families.', ['w5'])).toEqual([]);
  });
  it('refuses a gated vote called support, backing or a position', () => {
    for (const [t, c] of [['She voted in support of the bill to ban X.', ['g2']], ['He backed a bill to allow Y.', ['m3']],
      ['Her support for the bill to ban X shows in her vote.', ['g2']]] as const) {
      expect(one(t, [...c]), t).toEqual([expect.stringMatching(/calls a gated vote \((near-unanimous|multi-subject)\)/)]);
    }
  });
  it('lets a gated vote pass when the words describe the other voters, the bill is not gated, or a sponsorship is also cited', () => {
    expect(one('He voted against a bill on machine guns that nearly all senators supported.', ['g2'])).toEqual([]);
    expect(one('He voted for a bill to ban X, which passed without opposition.', ['g2'])).toEqual([]);
    expect(one('She voted in support of the bill to ban X.', ['v1'])).toEqual([]);
    expect(one('She voted in support of the bill to ban X.', ['g4', 's4'])).toEqual([]);
  });
});

describe('billTextProblems: a bill described with no stored text (Ruling 8, 2026-12-01)', () => {
  const rec = (id: string, bill: string, act = 'yea'): Finding => ({
    id, kind: 'record', url: `https://example.gov/${bill}`, date: '2025-01-01', date_precision: 'day', act, instrument_id: bill,
    note: 'n', subjects: ['s'], topic_keys: ['voting-rights'], provenance: {} as Finding['provenance'],
  } as Finding);
  const fs = [rec('t1', 'UT-HB-300-2025'), rec('n2', 'UT-SB-9-2025'), rec('n3', 'UT-HB-7-2025', 'sponsor'), finding('w4', 'https://example.com/s')];
  const has = (id: string) => id === 'UT-HB-300-2025';
  const one = (text: string, cites: string[]) => billTextProblems({ politician_id: 'p', topic_key: 'voting-rights', sentences: [{ text, cites }] }, fs, has);

  it('refuses a description of a bill whose text is not stored', () => {
    for (const t of ['She voted for a bill to require ID on mail ballots.', 'He voted for SB 9, which ends signature-only voting.',
      'He co-sponsored a bill requiring proof of citizenship.', 'She voted to end the signature-only option.',
      'He voted against SB 9, a bill that would bar drop boxes.']) {
      expect(one(t, ['n2']), t).toEqual([expect.stringMatching(/^sentence 1: describes UT-SB-9-2025, but no text of that bill is stored/)]);
    }
    expect(one('He sponsored a bill to bar drop boxes.', ['n3'])).toEqual([expect.stringMatching(/UT-HB-7-2025/)]);
  });
  it('lets a part pass that only names the bill, cites a bill with text, or cites only a statement', () => {
    expect(one('She voted for SB 9 in 2025.', ['n2'])).toEqual([]);
    expect(one('She voted for a bill to require the last four digits of an ID.', ['t1'])).toEqual([]);
    expect(one('She said a bill to require ID would keep voters out.', ['w4'])).toEqual([]);
  });
  it('names each textless bill once when a part cites one with text and one without', () => {
    expect(one('He voted for bills to require ID and to end drop boxes.', ['t1', 'n2'])).toEqual([expect.stringMatching(/UT-SB-9-2025/)]);
  });
});

describe('pronounProblems and the surname Her', () => {
  const d = (text: string): SummaryDraft => ({ politician_id: 'p', topic_key: 'gun-policy', sentences: [{ text, cites: ['f1'] }] }) as SummaryDraft;
  it('lets the surname through for that person only', () => {
    expect(pronounProblems(d('In the House, Her sponsored a bill.'), 'Kaohly Her')).toEqual([]);
    expect(pronounProblems(d('Her sponsored a bill.'), 'Mary Lee')).toHaveLength(1);
    expect(pronounProblems(d('Her sponsored a bill.'))).toHaveLength(1);
  });
  it('still refuses a real pronoun about a person named Her, even after the surname', () => {
    expect(pronounProblems(d('Her voted for her bill.'), 'Kaohly Her')[0]).toMatch(/pronoun "her"/);
    expect(pronounProblems(d('Her said she would vote yes.'), 'Kaohly Her')[0]).toMatch(/pronoun "she"/);
  });
});
