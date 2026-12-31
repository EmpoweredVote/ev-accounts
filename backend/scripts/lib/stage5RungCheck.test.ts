import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Finding } from './sourceStore.js';
import type { Stage5Code } from './stage5Code.js';
import { loadRungContext, namesBill, rungCarrier, rungProblem, rungProven } from './stage5RungCheck.js';

const PID = '11111111-1111-4111-8111-111111111111';
let S: string;
beforeEach(() => { S = mkdtempSync(join(tmpdir(), 'rung-check-')); writeFileSync(join(S, 'topic-profile.json'), JSON.stringify({ sides: '1,2,3/4,5' })); });
afterEach(() => { rmSync(S, { recursive: true, force: true }); });
const table = (bills: Record<string, object>, f = 'bill-table-nc.json') => writeFileSync(join(S, f), JSON.stringify({ topic_key: 't', bills }));
const code = (value: number | undefined, over: object = {}) => ({ politician_id: PID, topic_key: 't', outcome: 'seated', value, ...over }) as Stage5Code;
const act = (bill: string, over: object = {}) => ({ kind: 'record', act: 'sponsor', instrument_id: bill, url: `https://x/${bill}`, topic_keys: ['t'], ...over }) as unknown as Finding;
const words = { kind: 'own-words', url: 'https://x/words' } as unknown as Finding;
const letter = { kind: 'record', act: 'signed', url: 'https://x/letter.pdf' } as unknown as Finding;
const problem = (c: Stage5Code, cited: Finding[]) => rungProblem(c, cited, loadRungContext(S));
const reading = (dir: string, bill: string, answer: string, at: string) => {
  mkdirSync(join(S, dir), { recursive: true });
  const f = join(S, dir, 'decisions.jsonl');
  writeFileSync(f, `${JSON.stringify({ bill, answer, g0: { kind: 'agree', answers: [answer, answer] } })}\n`);
  utimesSync(f, new Date(at), new Date(at));
};

describe('rungProblem', () => {
  it('stops a code whose rung no cited bill holds (11 senators on rung 3 for a rung 2 bill, 2026-12-23)', () => {
    table({ 'NC-S-210-2023': { rung: 2 } });
    expect(problem(code(3), [act('NC-S-210-2023')])).toMatch(/no cited bill stands there \(NC-S-210-2023 rung 2\)/);
    expect(problem(code(2), [act('NC-S-210-2023')])).toBeNull();
  });
  it('stops it too when another cited bill holds the rung, because the furthest act on a side decides', () => {
    table({ 'NC-S-210-2023': { rung: 2 }, 'NC-H-1-2023': { rung: 3 }, 'NC-H-9-2023': { rung: 4 } });
    expect(problem(code(3), [act('NC-S-210-2023'), act('NC-H-1-2023')])).toMatch(/goes further \(NC-S-210-2023 rung 2\)/);
    expect(problem(code(2), [act('NC-S-210-2023'), act('NC-H-1-2023')])).toBeNull();
    expect(problem(code(3), [act('NC-H-1-2023'), act('NC-H-9-2023')])).toBeNull(); // the other side is a ruling's matter
  });
  it('reads the upper side the other way round', () => {
    table({ 'NC-H-1-2023': { rung: 4 }, 'NC-H-2-2023': { rung: 5 } });
    expect(problem(code(4), [act('NC-H-1-2023'), act('NC-H-2-2023')])).toMatch(/goes further \(NC-H-2-2023 rung 5\)/);
  });
  it('stops a bill whose table row differs from a later reading, until the row is settled', () => {
    table({ 'NC-S-210-2023': { rung: 3 } });
    reading('live-1/run', 'NC-S-210-2023', 'rung 2', '2026-12-17T00:00:00Z');
    expect(problem(code(3), [act('NC-S-210-2023')])).toMatch(/two readers read it as rung 2/);
    table({ 'NC-S-210-2023': { rung: 3, settled_at: '2026-12-18T00:00:00Z' } });
    expect(problem(code(3), [act('NC-S-210-2023')])).toBeNull();
  });
  it('never takes an altered test bill for a reading', () => {
    table({ 'NC-S-210-2023': { rung: 3 } });
    reading('live-1/canary/run', 'NC-S-210-2023', 'rung 2', '2026-12-17T00:00:00Z');
    expect(problem(code(3), [act('NC-S-210-2023')])).toBeNull();
  });
  it('treats a letter the person signed like own words, and a signed bill like a vote (guns step 67)', () => {
    table({ 'NC-B-1-2023': { rung: 3 } });
    expect(problem(code(2), [act('NC-B-1-2023'), letter])).toBeNull();
    expect(problem(code(2), [act('NC-B-1-2023', { act: 'signed' })])).toMatch(/no cited bill stands there/);
  });
  it('does not judge what it cannot tell: own words, no table row, a per-vote row, a No vote, a gated vote', () => {
    table({ 'NC-A-1-2023': { rung: 2 }, 'NC-B-1-2023': { rung: 2, per_vote: {} } });
    expect(problem(code(3), [act('NC-A-1-2023'), words])).toBeNull();
    expect(problem(code(3), [act('NC-A-1-2023'), act('NC-Z-1-2023')])).toBeNull();
    expect(problem(code(3), [act('NC-B-1-2023')])).toBeNull();
    expect(problem(code(4), [act('NC-A-1-2023', { act: 'nay' })])).toBeNull();
    expect(problem(code(4), [act('NC-A-1-2023', { act: 'yea', gate_by_topic: { t: 'near-unanimous' } })])).toBeNull();
    expect(problem(code(undefined, { outcome: 'doesnt-fit' }), [act('NC-A-1-2023')])).toBeNull();
  });
  it('a backup table is not read', () => {
    table({ 'NC-A-1-2023': { rung: 2 } }); table({ 'NC-A-1-2023': { rung: 3 } }, 'bill-table-nc.json.bak');
    expect(problem(code(2), [act('NC-A-1-2023')])).toBeNull();
  });
  it('an exception needs a reason, and covers the bill or the person', () => {
    table({ 'NC-A-1-2023': { rung: 5 }, 'NC-B-1-2023': { rung: 4 } });
    const cited = [act('NC-A-1-2023'), act('NC-B-1-2023')];
    expect(problem(code(4), cited)).toMatch(/goes further/);
    writeFileSync(join(S, 'rung-check-ok.tsv'), 'NC-A-1-2023\tfloor votes on it place nobody (ruling x)\n');
    expect(problem(code(4), cited)).toBeNull();
    writeFileSync(join(S, 'rung-check-ok.tsv'), `${PID}\tthe licence rule\n`);
    expect(problem(code(4), cited)).toBeNull();
    writeFileSync(join(S, 'rung-check-ok.tsv'), 'NC-A-1-2023\n');
    expect(() => loadRungContext(S)).toThrow(/reason/);
  });
});

describe('rungCarrier', () => {
  const carrier = (c: Stage5Code, cited: Finding[]) => rungCarrier(c, cited, loadRungContext(S));
  it('names the bills at the rung, not the others', () => {
    table({ 'NC-A-1-2023': { rung: 2 }, 'NC-B-1-2023': { rung: 3 } });
    expect(carrier(code(2), [act('NC-A-1-2023'), act('NC-B-1-2023')])).toEqual({ bills: ['NC-A-1-2023'], pages: ['https://x/NC-A-1-2023'] });
  });
  it('names the own words when no cited bill stands at the rung', () => {
    table({ 'NC-B-1-2023': { rung: 3 } });
    expect(carrier(code(2), [act('NC-B-1-2023'), words])).toEqual({ bills: [], pages: ['https://x/words'] });
  });
  it('names the signed letter when no cited bill stands at the rung', () => {
    table({ 'NC-B-1-2023': { rung: 3 } });
    expect(carrier(code(2), [act('NC-B-1-2023'), letter])).toEqual({ bills: [], pages: ['https://x/letter.pdf'] });
  });
  it('names every Yes act and own words when the table cannot say which one holds the rung', () => {
    expect(carrier(code(2), [act('NC-Z-1-2023'), words])).toEqual({ bills: ['NC-Z-1-2023'], pages: ['https://x/NC-Z-1-2023', 'https://x/words'] });
  });
  it("names the page of a Yes on the body's own ordinance where a city sets the rules (local.lr1), and nowhere else", () => {
    // A council member's motion for an oil ordinance carried rung 4; only the signed tax memo beside it was named, so the seat was held (2026-12-29).
    const vote = { kind: 'record', act: 'yea', local_record: true, motion: 'File 18-0032: Ordinance No. ORD-18-0002, two oil sites', url: 'https://x/ordinance' } as unknown as Finding;
    const oil = code(4, { topic_key: 'fossil-fuels' });
    expect(carrier(oil, [vote])).toEqual({ bills: [], pages: ['https://x/ordinance'] });
    expect(carrier(oil, [vote, letter])!.pages).toContain('https://x/ordinance');
    expect(carrier(code(4), [vote])).toBeNull();
    expect(carrier(oil, [{ ...vote, motion: 'File 1: a resolution on oil' } as Finding])).toBeNull();
    expect(carrier(oil, [{ ...vote, act: 'nay' } as Finding])).toBeNull();
  });
  it('is null when another kind of act may carry it', () => {
    table({ 'NC-B-1-2023': { rung: 3, per_vote: {} } });
    expect(carrier(code(2), [act('NC-B-1-2023'), act('NC-C-1-2023', { act: 'other' })])).toBeNull();
    expect(carrier(code(2), [act('NC-C-1-2023', { act: 'nay' })])).toBeNull();
  });
});

describe('rungProven', () => {
  it('another page that verified does not prove the rung (border-security, 2026-12-23)', () => {
    const c = { bills: [], pages: ['https://news.example/their-words'] };
    expect(rungProven(c, [{ url: 'https://other.example/page', lines: ['something else'] }])).toBe(false);
    expect(rungProven(c, [{ url: 'https://web.archive.org/web/2021id_/http://www.news.example/their-words/', lines: [] }])).toBe(true);
  });
  it('a bill is proven by a verified line or address that names it, never by another bill', () => {
    const c = { bills: ['US-HJRES-104-2025'], pages: [] };
    expect(rungProven(c, [{ url: 'https://clerk.house.gov/evs/2025/roll224.xml', lines: ['Rep. Lee voted Yea on H.J.Res. 104'] }])).toBe(true);
    expect(rungProven(c, [{ url: 'https://www.congress.gov/bill/119th-congress/house-joint-resolution/104', lines: [] }])).toBe(true);
    expect(rungProven(c, [{ url: 'https://www.congress.gov/bill/119th-congress/house-joint-resolution/1045', lines: ['H.R. 104'] }])).toBe(false);
  });
  it('reads the ways states print a number', () => {
    expect(namesBill('https://legiscan.com/MS/rollcall/HB1510/id/1180308', 'MS-HB-1510-2022')).toBe(true);
    expect(namesBill('https://malegislature.gov/Bills/194/H5595', 'MA-HB-5595-2026')).toBe(true);
    expect(namesBill('Am. Sub. H. B. No. 99', 'OH-HB-99-2021')).toBe(true);
    expect(namesBill('https://leg.example/bills/hb23-1242', 'CO-HB-1242-2023')).toBe(true);
    expect(namesBill('https://leg.colorado.gov/bill_votes/22096#SB25-003', 'CO-SB25-003-2025')).toBe(true);
    expect(namesBill('https://legiscan.com/US/bill/HB12/2023', 'US-HR-12-2023')).toBe(true);
    expect(namesBill('https://leg.example/bills/hb23-1242', 'CO-HB-23-2023')).toBe(false);
    // An older id has no hyphen before the number (ranked-choice voting, 2026-12-31).
    expect(namesBill('Official record UT 2017 General Session HB349 (House, 2017-03-03): "Peterson, J." voted Yea.', 'UT-HB349-2017')).toBe(true);
    expect(namesBill('Official record UT 2017 General Session HB348 (House, 2017-03-03): "Peterson, J." voted Yea.', 'UT-HB349-2017')).toBe(false);
    expect(namesBill('Official record UT 2017 General Session SB349 (Senate, 2017-03-03): "Hillyard" voted Yea.', 'UT-HB349-2017')).toBe(false);
  });
});
