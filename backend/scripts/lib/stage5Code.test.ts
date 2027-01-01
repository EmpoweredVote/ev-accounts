import { describe, it, expect } from 'vitest';
import { checkCode, Stage5CodeSchema, type Stage5Code } from './stage5Code.js';
import { findingId, type Finding, type PersonFindings } from './sourceStore.js';

const PID = '11111111-1111-4111-8111-111111111111';
const prov = { fetched_by: 't', fetched_at: '2026-10-22T00:00:00Z', method: 'webfetch' as const };
const mk = (f: Omit<Finding, 'id' | 'provenance' | 'topic_keys' | 'date_precision'>): Finding => {
  const base = { ...f, date_precision: 'day' as const, topic_keys: ['voting-rights'], provenance: prov };
  return { id: findingId(base), ...base } as Finding;
};
const words = mk({ kind: 'own-words', url: 'https://x.example/a', date: '2026-09-01', passage: 'Show ID to vote.', note: 'n', subjects: ['voter ID at the polls'] });
const vote = mk({ kind: 'record', url: 'https://x.example/b', date: '2011-04-12', instrument_id: 'IN-SB-483-2011', act: 'yea', motion: 'final passage', note: 'n', subjects: ['voter ID at the polls'] });
const local = mk({ kind: 'record', url: 'https://x.example/c', date: '2024-02-01', act: 'yea', local_record: true, note: 'n', subjects: ['voter ID at the polls'] });

const searched = { topic_key: 'voting-rights', season: 3, subjects: ['voter ID'], places: ['site'], found: 0, at: '2026-10-22T00:00:00Z', by: 't' };
const person = (findings: Finding[], searches = [searched]): PersonFindings => ({ politician_id: PID, findings, searches });

const code = (over: Partial<Stage5Code>): Stage5Code => ({
  politician_id: PID, topic_key: 'voting-rights', season: 3, season_id: 's', revision_id: 'r',
  outcome: 'seated', value: 4, reasoning: 'Sponsored a strict photo-ID law.', tags: [], finding_ids: [vote.id],
  evidence_basis: 'record', codebook: '0.6', coded_by: 'coder', coded_at: '2026-10-22T00:00:00Z', ...over,
} as Stage5Code);

describe('checkCode', () => {
  it('refuses a coding time that has not come yet, so a later quote check is never read as an older one', () => {
    const now = new Date('2026-12-30T09:00:00Z');
    expect(checkCode(code({ coded_at: '2026-12-30T15:00:00Z' }), person([vote]), now)).toEqual([expect.stringMatching(/^coded_at 2026-12-30T15:00:00Z is in the future/)]);
    expect(checkCode(code({ coded_at: '2026-12-30T08:59:00Z' }), person([vote]), now)).toEqual([]);
  });
  it('accepts a valid code of each outcome', () => {
    expect(checkCode(code({}), person([vote]))).toEqual([]);
    expect(checkCode(code({ outcome: 'doesnt-fit', value: undefined, open_note: 'Backs ID but names no rung act.', tags: ['direction-only'], finding_ids: [words.id], evidence_basis: 'own-words', blank_class: 'wording' }), person([words]))).toEqual([]);
    expect(checkCode(code({ outcome: 'no-stance', value: undefined, finding_ids: [], evidence_basis: undefined, reasoning: 'Searched site, OTR, Ballotpedia; nothing on the subject.' }), person([]))).toEqual([]);
  });

  it('needs a value for a seat', () => {
    expect(checkCode(code({ value: undefined }), person([vote]))).toEqual([expect.stringMatching(/value/)]);
  });

  it('refuses a rung the ladder does not have', () => {
    const v = { ...vote, topic_keys: ['2020-election'] }; const p = person([v]);
    expect(checkCode(code({ topic_key: '2020-election', value: 4 }), p)).toEqual([]);
    expect(checkCode(code({ topic_key: '2020-election', value: 5 }), p)).toEqual([expect.stringMatching(/4 rungs/)]);
    expect(checkCode(code({ value: 5 }), person([vote]))).toEqual([]);
  });

  it('refuses a value on anything but a seat', () => {
    expect(checkCode(code({ outcome: 'doesnt-fit', open_note: 'x', evidence_basis: 'record' }), person([vote])).join()).toMatch(/value/);
  });

  it('needs an open note for doesnt-fit', () => {
    expect(checkCode(code({ outcome: 'doesnt-fit', value: undefined, open_note: '  ' }), person([vote])).join()).toMatch(/open note/);
  });

  it('refuses a cited finding that is not in the person file', () => {
    expect(checkCode(code({ finding_ids: ['f'.repeat(64)] }), person([vote])).join()).toMatch(/not in the findings/);
  });

  it('needs at least one finding for a seat or a doesnt-fit', () => {
    expect(checkCode(code({ finding_ids: [] }), person([vote])).join()).toMatch(/at least one finding/);
  });

  it('refuses a seat that rests on local records alone', () => {
    expect(checkCode(code({ finding_ids: [local.id] }), person([local])).join()).toMatch(/local record never seats alone/);
    expect(checkCode(code({ finding_ids: [local.id, words.id], evidence_basis: 'joint' }), person([local, words]))).toEqual([]);
  });

  it('accepts a local record beside a letter the person signed, never beside the letter of a bill signing (guns step 67, ruling S121)', () => {
    const letter = mk({ kind: 'record', url: 'https://x.example/letter.pdf', date: '2022-06-08', act: 'signed', passage: 'Ban them.', note: 'n', subjects: ['voter ID at the polls'] });
    expect(checkCode(code({ finding_ids: [local.id, letter.id] }), person([local, letter]))).toEqual([]);
    const law = mk({ kind: 'record', url: 'https://x.example/law', date: '2022-06-08', act: 'signed', instrument_id: 'IN-SB-1-2022', note: 'n', subjects: ['voter ID at the polls'] });
    expect(checkCode(code({ finding_ids: [local.id, law.id] }), person([local, law])).join()).toMatch(/local record never seats alone/);
  });

  it("lets the body's own numbered ordinance seat alone only where the body sets the rules (ruling local.lr1)", () => {
    const f = (motion: string, act: 'yea' | 'nay' | 'sponsor' = 'yea', topic = 'fossil-fuels') => ({ ...local, motion, act, topic_keys: [topic] }) as Finding;
    const try1 = (x: Finding, topic = 'fossil-fuels') => checkCode(code({ topic_key: topic, value: 1, finding_ids: [x.id] }), person([x])).join();
    expect(try1(f('Los Angeles Ordinance No. 187709: no new oil or gas wells'))).toBe('');
    expect(try1(f('Resolution R-314089 on Ordinance No. 12'))).toMatch(/never seats alone/);
    expect(try1(f('Position on offshore drilling'))).toMatch(/never seats alone/);
    expect(try1(f('Los Angeles Ordinance No. 187709', 'nay'))).toMatch(/never seats alone/);
    expect(try1(f('Los Angeles Ordinance No. 187709', 'yea', 'voting-rights'), 'voting-rights')).toMatch(/never seats alone/);
    expect(try1(f('San Fernando Ordinance No. 1727: limit on gifts raised', 'yea', 'campaign-finance'), 'campaign-finance')).toBe('');
    // Sponsoring the body's own ordinance is an act of theirs like a Yes; sponsoring a position is not.
    expect(try1(f('St. Louis Ordinance No. 71922 (Board Bill 95): limits on gifts for one more office', 'sponsor', 'campaign-finance'), 'campaign-finance')).toBe('');
    expect(try1(f('Berkeley Resolution No. 71700-N.S.: support for a state bill', 'sponsor', 'campaign-finance'), 'campaign-finance')).toMatch(/never seats alone/);
    // A resolution counts only when it is on the list of those that set the rule themselves (local.lr2), each read in full.
    expect(try1(f('Carson Resolution No. 20-175: no limit on gifts to candidates for city office', 'yea', 'campaign-finance'), 'campaign-finance')).toBe('');
    expect(try1(f('Carson Resolution No. 20-1750: support for a state bill', 'yea', 'campaign-finance'), 'campaign-finance')).toMatch(/never seats alone/);
    expect(try1(f('Carson Resolution No. 20-175: no limit on gifts', 'nay', 'campaign-finance'), 'campaign-finance')).toMatch(/never seats alone/);
    expect(try1(f('Carson Resolution No. 20-175: no limit on gifts'))).toMatch(/never seats alone/);
    // One listed ordinance has no number on any paper of the city, so its file number stands for it; no other unnumbered text passes.
    expect(try1(f('Commerce ordinance, file 14-2926: limit on campaign gifts', 'yea', 'campaign-finance'), 'campaign-finance')).toBe('');
    expect(try1(f('Commerce ordinance, file 14-29260: limit on campaign gifts', 'yea', 'campaign-finance'), 'campaign-finance')).toMatch(/never seats alone/);
    expect(try1(f('Commerce ordinance: limit on campaign gifts', 'yea', 'campaign-finance'), 'campaign-finance')).toMatch(/never seats alone/);
  });

  it('needs own words beside any local record a seat cites', () => {
    expect(checkCode(code({ finding_ids: [local.id, vote.id] }), person([local, vote])).join()).toMatch(/own words/);
  });

  it('refuses a cited finding that is not on this topic', () => {
    const other = { ...vote, topic_keys: ['abortion'] };
    expect(checkCode(code({ finding_ids: [other.id] }), person([other])).join()).toMatch(/not on voting-rights/);
  });

  it('needs evidence_basis to match the cited kinds', () => {
    expect(checkCode(code({ evidence_basis: 'own-words' }), person([vote])).join()).toMatch(/evidence_basis/);
    expect(checkCode(code({ finding_ids: [vote.id, words.id], evidence_basis: 'joint' }), person([vote, words]))).toEqual([]);
  });

  it('refuses no-stance without a search for this topic and season', () => {
    const c = code({ outcome: 'no-stance', value: undefined, finding_ids: [], evidence_basis: undefined });
    expect(checkCode(c, person([], [{ ...searched, season: 2 }])).join()).toMatch(/no search/);
  });

  it('refuses no-stance when on-topic findings are on file', () => {
    const c = code({ outcome: 'no-stance', value: undefined, finding_ids: [], evidence_basis: undefined });
    expect(checkCode(c, person([vote])).join()).toMatch(/findings on file/);
  });

  it('refuses source-gap on a doesnt-fit, and tags on a seat', () => {
    expect(checkCode(code({ outcome: 'doesnt-fit', value: undefined, open_note: 'x', blank_class: 'source-gap' }), person([vote])).join()).toMatch(/source-gap/);
    expect(checkCode(code({ tags: ['between-rungs'] }), person([vote])).join()).toMatch(/tags/);
  });
});

describe('Stage5CodeSchema', () => {
  it('accepts half values and refuses out-of-range ones', () => {
    expect(Stage5CodeSchema.safeParse(code({ value: 2.5 })).success).toBe(true);
    expect(Stage5CodeSchema.safeParse(code({ value: 2.3 })).success).toBe(false);
    expect(Stage5CodeSchema.safeParse(code({ value: 6 })).success).toBe(false);
  });
  it('reads a missing tags list as no tags', () => {
    const { tags: _t, ...rest } = code({});
    const r = Stage5CodeSchema.safeParse(rest);
    expect(r.success && r.data.tags).toEqual([]);
  });
  it('reads a missing finding_ids list as none cited', () => {
    const { finding_ids: _f, ...rest } = code({ outcome: 'no-stance', value: undefined, evidence_basis: undefined });
    const r = Stage5CodeSchema.safeParse(rest);
    expect(r.success && r.data.finding_ids).toEqual([]);
  });
  it('refuses an unknown tag', () => {
    expect(Stage5CodeSchema.safeParse(code({ tags: ['nonsense' as never] })).success).toBe(false);
  });
  it('checks shows_side: doesnt-fit only, and never against a direction-only tag', () => {
    const fit = { outcome: 'doesnt-fit' as const, value: undefined, open_note: 'Backs ID but names no kind.', finding_ids: [words.id], evidence_basis: 'own-words' as const, blank_class: 'wording' as const };
    expect(checkCode(code({ ...fit, tags: ['unnamed-position'], shows_side: true }), person([words]))).toEqual([]);
    expect(checkCode(code({ ...fit, tags: ['direction-only'], shows_side: false }), person([words])).join()).toMatch(/shows_side/);
    expect(checkCode(code({ shows_side: true }), person([vote])).join()).toMatch(/shows_side/);
  });
});
