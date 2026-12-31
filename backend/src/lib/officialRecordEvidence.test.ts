import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/officialRecords.json' with { type: 'json' };
import { formatOfficialLine, formatSignedLine, isOfficialHost, printsDate, printsSignature, loadOfficialRecords, membersFor, officialLinesFor, parseOfficialLine, verifyOfficialLine,
  type OfficialMember, type OfficialRecord, type OfficialRecordsFile, type OfficialSide } from './officialRecordEvidence.js';
import { verifyEvidence } from './researchVerifier.js';

/* The Texas page is the Senate Journal's own words for SB 921, March 28, 2023, cut to the day's heading and the vote. The California page
 * is the same vote's rows from the Legislature's data, one line per member. Rosters are every member of the chamber in that session. */
type Fix = { f: OfficialRecordsFile; pages: Record<string, string> };
const fresh = (): Fix => structuredClone({ f: fixture.file, pages: fixture.pages }) as unknown as Fix;
const load = ({ f, pages }: Fix) => loadOfficialRecords(JSON.stringify(f), async (n) => {
  if (!(n in pages)) throw new Error('no such file');
  return { bytes: Buffer.from(pages[n]), text: pages[n] };
});
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const rec = (x: Fix, bill: string) => x.f.records.find((r) => r.bill === bill) as OfficialRecord;
const roster = (x: Fix, bill: string) => x.f.rosters[rec(x, bill).roster];
const member = (x: Fix, bill: string, last: string) => roster(x, bill).find((m) => m.last_name === last) as OfficialMember;
const line = (r: OfficialRecord, m: OfficialMember, printed: string, voted: OfficialSide = 'Yea') => formatOfficialLine({
  state: r.state, session: r.session, bill: r.bill, chamber: r.chamber, date: r.date, printed, member: m.name, district: m.district, act: { voted } });
const PARKER = 'aaaaaaaa-0000-4000-8000-000000000001';
/** Tan Parker, linked by the test itself so no case depends on which links the fixture holds. */
function parker() {
  const x = fresh(); const m = member(x, 'SB921', 'Parker'); m.politician_id = PARKER;
  return { x, r: rec(x, 'SB921'), m, who: { fullName: 'Tan Parker', lastName: 'Parker', politicianId: PARKER } };
}
const check = (v: ReturnType<typeof verifyOfficialLine>) => (v.verdict === 'official_record_refused' ? v.check : v.verdict);

describe('official record lines', () => {
  it('accepts a real Yes voter, and writes the same line it accepts', async () => {
    const { x, r, m, who } = parker();
    const L = await load(x);
    expect(check(verifyOfficialLine(line(r, m, 'Parker'), r.url, L, who))).toBe('verified');
    expect(officialLinesFor(L, who)).toEqual([{ url: r.url, line: line(r, m, 'Parker') }]);
    expect(formatOfficialLine(parseOfficialLine(line(r, m, 'Parker'))!)).toBe(line(r, m, 'Parker'));
  });

  it.each(['Alvarado', 'Gutierrez', 'Menéndez', 'Zaffirini', 'Miles', 'Johnson'])('refuses Yes for %s, who voted No', async (last) => {
    const x = fresh(); const r = rec(x, 'SB921');
    const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const m = roster(x, 'SB921').find((q) => plain(q.last_name) === plain(last))!; m.politician_id = PARKER;
    const p = r.printed.find((q) => membersFor(q.name, roster(x, 'SB921')).includes(m))!;
    expect(p.side).toBe('Nay');
    const L = await load(x); const who = { fullName: m.name, lastName: m.last_name, politicianId: PARKER };
    expect(check(verifyOfficialLine(line(r, m, p.name, 'Nay'), r.url, L, who))).toBe('verified');
    expect(check(verifyOfficialLine(line(r, m, p.name), r.url, L, who))).toBe('side');
  });

  it('refuses a member of the other chamber with the same surname', async () => {
    const x = fresh(); const r = rec(x, 'SB921'); const senator = member(x, 'SB921', 'King');
    const house = (fixture.otherChamber as OfficialMember[]).find((m) => m.last_name === 'King' && m.name !== senator.name)!;
    expect(house).toBeTruthy();
    const who = { fullName: house.name, lastName: 'King', politicianId: PARKER };
    senator.politician_id = 'aaaaaaaa-0000-4000-8000-000000000002';
    expect(check(verifyOfficialLine(line(r, senator, 'King'), r.url, await load(x), who))).toBe('linked-person');
    // A wrong link does not help: the name is the senator's.
    senator.politician_id = PARKER;
    expect(check(verifyOfficialLine(line(r, senator, 'King'), r.url, await load(x), who))).toBe('person-name');
    expect(check(verifyOfficialLine(line(r, house, 'King'), r.url, await load(x), who))).toBe('line-member');
  });

  it('refuses a shared surname, and accepts it once the page prints an initial or a district', async () => {
    const { x, r, m, who } = parker();
    roster(x, 'SB921').push({ ...m, name: 'Ann Parker', first_name: 'Ann', nickname: undefined, middle_name: undefined, district: '99', politician_id: undefined });
    expect(membersFor('Parker', roster(x, 'SB921'))).toHaveLength(2);
    expect(check(verifyOfficialLine(line(r, m, 'Parker'), r.url, await load(x), who))).toBe('one-member');
    for (const printed of ['Parker, T.', 'T. Parker', 'Tan Parker', `Parker, ${m.district}th`, `Parker of the ${m.district}th`]) {
      const y = structuredClone(x); const ry = rec(y, 'SB921');
      ry.printed.find((p) => p.name === 'Parker')!.name = printed;
      y.pages[ry.file] = y.pages[ry.file].replace('Parker', printed); ry.sha256 = sha(y.pages[ry.file]);
      expect(check(verifyOfficialLine(line(ry, m, printed), ry.url, await load(y), who)), printed).toBe('verified');
    }
  });

  it('accepts two members printed the same way only when both cast the same vote', async () => {
    const { x, r, m, who } = parker();
    roster(x, 'SB921').push({ ...m, name: 'Tom Parker', first_name: 'Tom', nickname: undefined, middle_name: undefined, district: '99', politician_id: undefined });
    const other = r.printed.find((p) => p.side === 'Yea' && p.name !== 'Parker')!;
    const was = other.name; roster(x, 'SB921').splice(roster(x, 'SB921').findIndex((q) => membersFor(was, [q]).length), 1);
    r.printed.find((p) => p.name === 'Parker')!.name = 'T. Parker'; other.name = 'T. Parker';
    x.pages[r.file] = x.pages[r.file].replace('Parker', 'T. Parker').replace(was, 'T. Parker'); r.sha256 = sha(x.pages[r.file]);
    expect(membersFor('T. Parker', roster(x, 'SB921'))).toHaveLength(2);
    const L = await load(x);
    expect(check(verifyOfficialLine(line(r, m, 'T. Parker'), r.url, L, who))).toBe('verified');
    // One line, though the page has two entries that fit (Kansas, 2026-12-30): two equal lines read as two answers.
    expect(officialLinesFor(L, who)).toEqual([{ url: r.url, line: line(r, m, 'T. Parker') }]);
    // Three members the name can be, and two votes: no longer certain.
    roster(x, 'SB921').push({ ...m, name: 'Ted Parker', first_name: 'Ted', nickname: undefined, middle_name: undefined, district: '98', politician_id: undefined });
    expect(check(verifyOfficialLine(line(r, m, 'T. Parker'), r.url, await load(x), who))).toBe('one-member');
    roster(x, 'SB921').pop();
    // The two votes differ: refused.
    const nay = r.printed.find((p) => p.side === 'Nay')!; other.side = 'Nay'; nay.side = 'Yea';
    expect(check(verifyOfficialLine(line(r, m, 'T. Parker'), r.url, await load(x), who))).toBe('one-member');
  });

  it('accepts a former name only when it is on file for the linked person', async () => {
    const { x, r, m, who } = parker(); const L = await load(x);
    const now = { ...who, fullName: 'Tan Keshel', lastName: 'Keshel' };
    expect(check(verifyOfficialLine(line(r, m, 'Parker'), r.url, L, now))).toBe('person-name');
    expect(check(verifyOfficialLine(line(r, m, 'Parker'), r.url, L, { ...now, otherNames: [{ fullName: 'Tan Parker', lastName: 'Parker' }] }))).toBe('verified');
    // A former name does not stand in for the link.
    expect(check(verifyOfficialLine(line(r, m, 'Parker'), r.url, L, { ...now, politicianId: 'aaaaaaaa-0000-4000-8000-000000000009', otherNames: [{ fullName: 'Tan Parker', lastName: 'Parker' }] }))).toBe('linked-person');
  });

  it('refuses a former namesake: Gene Mullin voted, Kevin Mullin did not', async () => {
    const x = fresh(); const r = rec(x, 'AB1294'); const gene = member(x, 'AB1294', 'Mullin');
    expect(gene.first_name).toBe('Gene');
    const p = r.printed.find((q) => /Mullin/.test(q.name))!;
    gene.politician_id = PARKER; // the wrong link our data once held
    const who = { fullName: 'Kevin Mullin', lastName: 'Mullin', politicianId: PARKER };
    const L = await load(x);
    expect(check(verifyOfficialLine(line(r, gene, p.name, p.side), r.url, L, { ...who, fullName: 'Gene Mullin' }))).toBe('verified');
    expect(check(verifyOfficialLine(line(r, gene, p.name, p.side), r.url, L, who))).toBe('person-name');
  });

  it('refuses a tampered page, and a page re-hashed after a name was cut from it', async () => {
    const { x, r, m, who } = parker();
    const before = x.pages[r.file]; x.pages[r.file] = before.replace('Parker', 'Barker');
    expect(x.pages[r.file]).not.toBe(before);
    expect(check(verifyOfficialLine(line(r, m, 'Parker'), r.url, await load(x), who))).toBe('page-hash');
    r.sha256 = sha(x.pages[r.file]);
    expect(check(verifyOfficialLine(line(r, m, 'Parker'), r.url, await load(x), who))).toBe('record-integrity');
  });

  it('refuses a record whose names do not add up to the printed totals', async () => {
    const x = fresh(); const r = rec(x, 'SB921'); const m = member(x, 'SB921', 'Miles'); m.politician_id = PARKER;
    const p = r.printed.find((q) => q.name === 'Miles')!; expect(p.side).toBe('Nay'); p.side = 'Yea';
    expect(check(verifyOfficialLine(line(r, m, 'Miles'), r.url, await load(x), { fullName: m.name, lastName: 'Miles', politicianId: PARKER }))).toBe('record-integrity');
  });

  it('refuses with a reason: no file, unreadable page, unknown address, wrong date, unlinked person, name not printed', async () => {
    const { x, r, m, who } = parker(); const L = await load(x); const ok = line(r, m, 'Parker');
    expect(check(verifyOfficialLine(ok, r.url, null, who))).toBe('records-file');
    expect(check(verifyOfficialLine(ok, `${r.url}#x`, L, who))).toBe('known-url');
    expect(check(verifyOfficialLine(ok.replace(r.date!, '2023-03-29'), r.url, L, who))).toBe('record-match');
    expect(check(verifyOfficialLine(ok.replace('SB921', 'SB922'), r.url, L, who))).toBe('record-match');
    expect(check(verifyOfficialLine(ok.replace('"Parker"', '"Tan"'), r.url, L, who))).toBe('name-printed');
    expect(check(verifyOfficialLine(ok, r.url, L, { ...who, politicianId: 'someone-else' }))).toBe('linked-person');
    delete x.pages[r.file];
    expect(check(verifyOfficialLine(ok, r.url, await load(x), who))).toBe('page-hash');
    const y = parker(); y.r.url = 'https://legiscan.com/TX/bill/SB921/2023';
    expect(check(verifyOfficialLine(ok, y.r.url, await load(y.x), who))).toBe('known-url');
    const z = parker(); (z.m as unknown as Record<string, string>).party = 'X';
    expect(check(verifyOfficialLine(ok, r.url, await load(z.x), who))).toBe('records-file');
  });

  it('knows an official address', () => {
    expect(isOfficialHost('https://journals.senate.texas.gov/x')).toBe(true);
    expect(isOfficialHost('https://billstatus.ls.state.ms.us/x')).toBe(true);
    expect(isOfficialHost('https://sutra.oslpr.org/medidas/138577')).toBe(true); // Puerto Rico's Office of Legislative Services
    for (const u of ['https://sutra.oslpr.org.example.com/x', 'https://xoslpr.org/x', 'https://www.oslpr.org/x']) expect(isOfficialHost(u)).toBe(false);
    for (const u of ['http://capitol.texas.gov/x', 'https://texas.gov.example.com/x', 'https://openstates.org/x']) expect(isOfficialHost(u)).toBe(false);
  });
});

describe('official lines in verifyEvidence', () => {
  const run = async (withFile: boolean, snippet?: string) => {
    const { x, r, m, who } = parker(); const fetched: string[] = [];
    const text = 'https://capitol.texas.gov/text'; const quote = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty a b c d e f';
    const res = await verifyEvidence({
      stanceRows: [{ full_name: 'Tan Parker', politician_id: who.politicianId, topic_key: 't', value: 5, reasoning: '', source_urls: [r.url, text] }],
      evidenceRows: [{ full_name: 'Tan Parker', topic_key: 't', source_url: r.url, snippet: snippet ?? line(r, m, 'Parker'), snippet_index: 1 },
        { full_name: 'Tan Parker', topic_key: 't', source_url: text, snippet: quote, snippet_index: 2 }],
      fetcher: async (u) => { fetched.push(u); return { ok: true, text: quote }; }, threshold: 1,
      politicianNames: { 'Tan Parker': who }, officialRecords: withFile ? await load(x) : undefined });
    return { res, fetched, url: r.url, text };
  };
  it('stores the official page, never fetches it live, and still checks the bill quote for the name', async () => {
    const { res, fetched, url, text } = await run(true);
    expect(res.pushable[0].verifiedSources.map((s) => s.url)).toEqual([url]);
    expect(res.pushable[0].failedSources[0].snippets[0].verdict.verdict).toBe('name_not_present');
    expect(fetched).toEqual([text]);
  });
  it('sends the row back when there is no official-records file or the line is malformed', async () => {
    expect((await run(false)).res.pushable).toHaveLength(0);
    expect((await run(true, 'Official record says Parker voted Yea.')).res.pushable).toHaveLength(0);
  });

  describe('the date of the vote', () => {
    /** The Texas page with its printed date changed, and the record's hash with it. */
    const dated = (text: string) => {
      const p = parker(); p.x.pages[p.r.file] = p.x.pages[p.r.file].replace('March 28, 2023', text); p.r.sha256 = sha(p.x.pages[p.r.file]); return p;
    };
    const judge = async (p: ReturnType<typeof parker>) => check(verifyOfficialLine(line(p.r, p.m, 'Parker'), p.r.url, await load(p.x), p.who));
    it('starts from a page that prints it', () => { const { x, r } = parker(); expect(x.pages[r.file]).toContain('March 28, 2023'); });
    it.each(['Mar. 28, 2023', '3/28/2023', '03-28-23', '2023-03-28', '20230328', '2023 Session: 03/28'])('reads "%s"', async (t) => { expect(await judge(dated(t))).toBe('verified'); });
    // Ohio, 2026: our stored vote dates were a day late, and nothing compared them with the page.
    it.each(['March 27, 2023', 'March 29, 2023', 'March 28, 2022', '13/28/2023', '3/281/2023', '03/28', 'no date'])('refuses a page that prints "%s"', async (t) => {
      expect(await judge(dated(t))).toBe('page-date');
    });
    it('accepts a second saved official page that prints the date and the bill, and nothing less', async () => {
      const second = (text: string, o: { url?: string; sha256?: string } = {}) => {
        const p = dated('no date'); p.x.pages['h.txt'] = text;
        p.r.date_page = { url: o.url ?? 'https://capitol.texas.gov/history', file: 'h.txt', sha256: o.sha256 ?? sha(text) }; return judge(p);
      };
      expect(await second('S.B. 921 history: 03/28/2023 Passed')).toBe('verified');
      expect(await second('S.B. 921 history: 03/29/2023 Passed')).toBe('page-date');
      expect(await second('S.B. 9210 history: 03/28/2023 Passed')).toBe('page-date');
      expect(await second('S.B. 921 history: 03/28/2023 Passed', { url: 'https://example.com/h' })).toBe('page-date');
      expect(await second('S.B. 921 history: 03/28/2023 Passed', { sha256: sha('x') })).toBe('page-date');
    });
  });
});

/* The words are Idaho's own bill pages for S 1374 of 2024 and H 206 of 2019. */
describe('a governor\'s signature on a saved official page', () => {
  const U = 'https://legislature.idaho.gov/sessioninfo/2024/legislation/S1374/';
  const S1374 = '03/22 Reported delivered to Governor at 4:40 p.m. on 03/21/24 03/27 Signed by Governor on 03/27/24 Session Law Chapter 206 Effective: 07/01/2024';
  const H206 = 'Delivered to Governor at 10:15 a.m. on April 1, 2019 Reported Signed by Governor on April 2, 2019 Session Law Chapter 273';
  const go = async (o: { text?: string; bill?: string; date?: string; line?: string; terms?: { state: string; start: string | null; end: string | null }[]; hash?: string } = {}) => {
    const text = o.text ?? S1374;
    const r = { state: 'ID', session: '2024 Regular Session', bill: 'S1374', chamber: 'Senate', date: o.date ?? '2024-03-27', act: 'signed',
      url: U, file: 'p', sha256: o.hash ?? sha(text), printed: [], roster: '' } as OfficialRecord;
    const L = await load({ f: { version: 1, records: [r], rosters: {} }, pages: { p: text } });
    const who = { fullName: 'Brad Little', lastName: 'Little', politicianId: PARKER, governorTerms: o.terms ?? [{ state: 'ID', start: '2019-01-07', end: null }] };
    return { v: check(verifyOfficialLine(o.line ?? formatSignedLine(r), U, L, who)), lines: officialLinesFor(L, who) };
  };
  it('accepts the governor of that day, and writes the same line it accepts', async () => {
    const r = await go();
    expect(r.v).toBe('verified');
    expect(r.lines).toEqual([{ url: U, line: 'Official record ID 2024 Regular Session S1374: Signed by the Governor on 2024-03-27.' }]);
    expect((await go({ text: H206, date: '2019-04-02' })).v).toBe('verified');
  });
  it('reads the words a Maryland chapter law ends with, and refuses another day or a law with no signature', () => {
    // HB 785 of 2024, chapter 129, 2026-12-24
    const reads = (text: string) => printsSignature(text, '2024-04-25');
    expect(reads('take effect July 1, 2024. Approved by the Governor, April 25, 2024. \u2013 13 \u2013')).toBe(true);
    expect(reads('Approved by the Governor, May 9, 2024. Introduced April 25, 2024.')).toBe(false);
    expect(reads('Enacted under Article II, \u00a7 17(c) of the Maryland Constitution, April 25, 2024.')).toBe(false);
    expect(reads('Not approved by the Governor, April 25, 2024.')).toBe(false);
  });
  it('reads the row of a Massachusetts bill history, where the day stands first, and never the day of the row before', () => {
    // H.5595 of 2026, chapter 188, 2026-12-26
    const H5595 = '7/31/2026 Senate Enacted and laid before the Governor 8/10/2026 Executive Signed by the Governor, Chapter 188 of the Acts of 2026';
    expect(printsSignature(H5595, '2026-08-10')).toBe(true);
    expect(printsSignature(H5595, '2026-07-31')).toBe(false);
    expect(printsSignature(H5595.replace('Signed by', 'Returned by'), '2026-08-10')).toBe(false);
    expect(printsSignature(H5595.replace('Executive Signed', 'Senate Not signed'), '2026-08-10')).toBe(false);
  });
  it("reads Utah's history row: the day, then Governor Signed", () => {
    const HB374 = "3/14/2022 House/ to Governor Executive Branch - Governor 3/24/2022 Governor Signed Lieutenant Governor's office for filing";
    expect(printsSignature(HB374, '2022-03-24')).toBe(true);
    expect(printsSignature(HB374, '2022-03-14')).toBe(false);
    expect(printsSignature(HB374.replace('Governor Signed', 'Governor Vetoed'), '2022-03-24')).toBe(false);
    expect(printsSignature(HB374.replace('Governor Signed', 'Lieutenant Governor Signed'), '2022-03-24')).toBe(false);
  });
  it('reads two letters after a surname as the given names, in order (Oregon prints "Smith DB")', () => {
    const m = (first_name: string, middle_name: string, last_name: string): OfficialMember => ({ name: `${first_name} ${last_name}`, first_name, middle_name, last_name, district: 'not listed' });
    const house = [m('David', 'Brock', 'Smith'), m('Gregory', 'V', 'Smith'), m('Daniel', '', 'Bonham')];
    expect(membersFor('Rep Smith DB', house)).toEqual([house[0]]);
    expect(membersFor('Rep Smith BD', house)).toEqual([]);
    expect(membersFor('Rep Smith GV', house)).toEqual([house[1]]);
    expect(membersFor('Rep Bonham DB', house)).toEqual([]);
  });
  it('reads the day South Dakota\'s governor signed, not the day the Senate read the letter (2026-12-30)', () => {
    const SB12 = '{"StatusText":"Delivered to the Governor","ActionDate":"2025-02-12T14:00:00-06:00","ActionDate2":"2025-02-12"},{"StatusText":"Signed by the Governor","ActionCommittee":{"Name":"Senate"},"ActionDate":"2025-02-19T14:00:00-06:00","ActionDate2":"2025-02-18","Vote":null}';
    expect(printsSignature(SB12, '2025-02-18')).toBe(true);
    expect(printsSignature(SB12, '2025-02-19')).toBe(false);
    expect(printsSignature(SB12, '2025-02-12')).toBe(false);
  });

  it('reads the weekday Kansas prints before the day, and Oregon\'s list, where the day stands first (2026-12-30)', () => {
    const HB2054 = 'Thu, Apr 10, 2025 House Approved by Governor on Tuesday, April 8, 2025 House Enrolled and presented to Governor on Monday, March 31, 2025';
    expect(printsSignature(HB2054, '2025-04-08')).toBe(true);
    expect(printsSignature(HB2054, '2025-04-10')).toBe(false);
    expect(printsSignature(HB2054, '2025-03-31')).toBe(false);
    expect(printsSignature(HB2054.replace('Approved by', 'Vetoed by'), '2025-04-08')).toBe(false);
    const HB4024 = '{"ActionDate":"2024-03-07T21:05:03","ActionText":"President signed.","VoteText":null},{"ActionDate":"2024-03-20T15:37:54","ActionText":"Governor signed.","VoteText":null}';
    expect(printsSignature(HB4024, '2024-03-20')).toBe(true);
    expect(printsSignature(HB4024, '2024-03-07')).toBe(false);
    expect(printsSignature(HB4024.replace('Governor signed', 'Governor vetoed'), '2024-03-20')).toBe(false);
  });
  it("reads Iowa's history row: the day, Signed by Governor, the journal page", () => {
    const HF68 = 'January 24, 2023 Reported correctly enrolled, signed by Speaker and President, and sent to Governor. H.J. 177 . January 24, 2023 Signed by Governor . H.J. 177 . May 24, 2023 Fiscal note .';
    expect(printsSignature(HF68, '2023-01-24')).toBe(true);
    expect(printsSignature(HF68, '2023-05-24')).toBe(false);
    expect(printsSignature(HF68.replace('Signed by Governor', 'Vetoed by Governor'), '2023-01-24')).toBe(false);
  });

  it("reads Louisiana's history row: month and day, chamber, Signed by the Governor, with the year in the heading", () => {
    const SB313 = '2024 Regular Session SB313 06/19 S Effective date: See Act. 06/19 S Signed by the Governor. Becomes Act No. 1. 05/31 S 69 Sent to the Governor by the Secretary of the Senate.';
    expect(printsSignature(SB313, '2024-06-19')).toBe(true);
    expect(printsSignature(SB313, '2024-05-31')).toBe(false);
    expect(printsSignature(SB313, '2023-06-19')).toBe(false);
    expect(printsSignature(SB313.replace('Signed by the Governor. Becomes', 'Vetoed by the Governor. Becomes'), '2024-06-19')).toBe(false);
  });

  it("reads Colorado's history row: the day, the location Governor, then Governor Signed", () => {
    const SB14 = 'Bill history (14) Date Location Action 04/07/2025 Governor Governor Signed 03/28/2025 Governor Sent to the Governor 03/28/2025 House Signed by the Speaker of the House';
    expect(printsSignature(SB14, '2025-04-07')).toBe(true);
    expect(printsSignature(SB14, '2025-03-28')).toBe(false);
    expect(printsSignature(SB14.replace('Governor Signed', 'Governor Vetoed'), '2025-04-07')).toBe(false);
    expect(printsSignature(SB14.replace('Governor Governor Signed', 'Lieutenant Governor Governor Signed'), '2025-04-07')).toBe(false);
  });
  it.each([
    ['a governor of another state', { terms: [{ state: 'TX', start: '2019-01-07', end: null }] }, 'governor-then'],
    ['someone who took office later', { terms: [{ state: 'ID', start: '2024-03-28', end: null }] }, 'governor-then'],
    ['a term with no start date', { terms: [{ state: 'ID', start: null, end: null }] }, 'governor-then'],
    ['someone who was never governor', { terms: [] }, 'governor-then'],
    ['the day it was delivered, not signed', { date: '2024-03-21' }, 'page-date'],
    ['a page with no signature', { text: S1374.replace('Signed by Governor on', 'Vetoed by Governor on') }, 'page-date'],
    ['a page signed by the Speaker', { text: S1374.replace('Signed by Governor', 'Signed by Speaker') }, 'page-date'],
    ['a changed page', { hash: 'x' }, 'page-hash'],
    ['another bill', { line: 'Official record ID 2024 Regular Session S1375: Signed by the Governor on 2024-03-27.' }, 'record-match'],
  ])('refuses %s', async (_, o, why) => {
    const r = await go(o); expect(r.v).toBe(why);
    if (why !== 'record-match') expect(r.lines).toEqual([]);
  });
});

describe('a state printed beside a name (House Clerk roll calls)', () => {
  // Roll 678 of 2008 prints "Davis (IL)" and "Davis (KY)" where two members share a surname.
  const m = (first_name: string, last_name: string, district: string): OfficialMember => ({ name: `${first_name} ${last_name}`, first_name, last_name, district });
  const house = [m('Danny', 'Davis', 'IL-7'), m('Geoff', 'Davis', 'KY-4'), m('Lincoln', 'Davis', 'TN'), m('Steve', 'Cohen', 'TN')];
  it('means the member from that state', () => {
    expect(membersFor('Davis (IL)', house).map((x) => x.name)).toEqual(['Danny Davis']);
    expect(membersFor('Davis, Lincoln (TN)', house).map((x) => x.name)).toEqual(['Lincoln Davis']);
  });
  it('fits nobody from another state, and nobody whose state the roster does not hold', () => {
    expect(membersFor('Davis (CA)', house)).toEqual([]);
    expect(membersFor('Davis (IL)', [m('Danny', 'Davis', '7')])).toEqual([]);
  });
  it('leaves a bare surname meaning every member of that name', () => expect(membersFor('Davis', house)).toHaveLength(3));
});

describe('a town printed beside a name (Maine roll calls)', () => {
  // House roll call 145 of 2025 prints "BOYER of Cape Elizabeth" (Yea) and "BOYER of Poland" (Nay).
  const m = (first_name: string, last_name: string, district: string, place?: string): OfficialMember => ({ name: `${first_name} ${last_name}`, first_name, last_name, district, ...(place ? { place } : {}) });
  const house = [m('David', 'Boyer', '87', 'Poland'), m('Michelle', 'Boyer', '123', 'Cape Elizabeth'), m('Stephen', 'Wood', '92', 'Greene'), m('Peter', 'Wood', '81')];
  it('means the member from that town', () => {
    expect(membersFor('BOYER of Poland', house).map((x) => x.name)).toEqual(['David Boyer']);
    expect(membersFor('BOYER of Cape Elizabeth', house).map((x) => x.name)).toEqual(['Michelle Boyer']);
  });
  it('fits nobody whose town is another one, and rules out nobody whose town the roster does not hold', () => {
    expect(membersFor('BOYER of Portland', house)).toEqual([]);
    expect(membersFor('WOOD of Norway', house).map((x) => x.name)).toEqual(['Peter Wood']);
    expect(membersFor('WOOD of Greene', house)).toHaveLength(2);
  });
  it('leaves a bare surname meaning every member of that name', () => expect(membersFor('Boyer', house)).toHaveLength(2));
});

describe('printsDate', () => {
  it('reads the date the House Clerk prints on an old roll call, 12-Jul-1996', () => {
    expect(printsDate('<action-date>12-Jul-1996</action-date>', '1996-07-12')).toBe(true);
    expect(printsDate('<action-date>12-Jul-1996</action-date>', '1996-07-02')).toBe(false);
    expect(printsDate('<action-date>12-Jun-1996</action-date>', '1996-07-12')).toBe(false);
  });
});
