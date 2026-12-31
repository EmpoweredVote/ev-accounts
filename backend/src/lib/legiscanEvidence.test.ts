import { describe, expect, it } from 'vitest';
import {
  createLegiscanRecordFetcher, formatLegiscanLine, heldGovernorship, isLegiscanUrl, legiscanLinesFor, parseLegiscanLine, verifyLegiscanLine,
  withLegiscanRecords, type LegiscanQuery,
} from './legiscanEvidence.js';
import { verifyEvidence, type EvidenceRow, type PageFetcher, type StanceRow } from './researchVerifier.js';

const BILL_URL = 'https://legiscan.com/TX/bill/HB5337/2025';
const RC_URL = 'https://legiscan.com/TX/rollcall/SB16/id/1532789';
const SPECIAL_URL = 'https://legiscan.com/TX/bill/HB5337/2025/X1';
const SESSION = { session_id: 2160, state_id: 43, year_start: 2025, year_end: 2026, special: 0, session_name: '89th Legislature Regular Session' };
const person = (people_id: number, first: string, last: string, extra: Record<string, unknown> = {}) => ({
  people_id, name: `${first} ${last}`, first_name: first, middle_name: '', last_name: last, suffix: '', nickname: '',
  // Shaped like LegiScan's records, party fields included: they must never survive the fetcher.
  party: 'R', party_id: '2', role: 'Rep', district: 'HD-001', ...extra,
});

// Answers for a fake LegiScan API, shaped like getSessionList / getMasterListRaw / getBill /
// getRollCall / getSessionPeople responses.
function fakeApi(): { query: LegiscanQuery; calls: string[] } {
  const calls: string[] = [];
  const special = { ...SESSION, session_id: 2221, special: 1, year_end: 2025, session_name: '89th Legislature 1st Special Session' };
  const bills: Record<number, unknown> = {
    1916334: { bill_id: 1916334, state: 'TX', bill_number: 'HB5337', session: SESSION, url: BILL_URL,
      state_link: 'https://capitol.texas.gov/BillLookup/History.aspx?LegSess=89R&Bill=HB5337',
      // IN SB 10 of 2025, 2026-10-31: the history prints the signing, never the governor's name.
      history: [{ date: '2025-06-20', chamber: 'H', action: 'Sent to the Governor' },
        { date: '2025-06-22', chamber: 'H', action: 'Signed by the Governor' }, { date: '2025-06-22', chamber: 'H', action: 'Effective on 9/1/25' }],
      sponsors: [
        { ...person(24086, 'Carrie', 'Isaac'), sponsor_type_id: 1, sponsor_order: 1, committee_sponsor: 0 },
        { ...person(5848, 'Gary', 'Gates'), sponsor_type_id: 2, sponsor_order: 2, committee_sponsor: 0 },
        { ...person(9001, 'Terri', 'Leo-Wilson'), sponsor_type_id: 2, sponsor_order: 3, committee_sponsor: 0 },
        { ...person(9002, 'John', 'Bucy', { suffix: 'III' }), sponsor_type_id: 2, sponsor_order: 4, committee_sponsor: 0 },
        // NC records, 2026-10-30: a two-word last_name printed as one ("Jennifer Balkcom"), and a member
        // listed under the given name he goes by ("A. Reece Pyrtle, Jr." in our roster).
        { ...person(24196, 'Jennifer', 'Capps Balkcom', { name: 'Jennifer Balkcom' }), sponsor_type_id: 2, sponsor_order: 5, committee_sponsor: 0 },
        { ...person(22946, 'Reece', 'Pyrtle'), sponsor_type_id: 2, sponsor_order: 6, committee_sponsor: 0 },
        // IN records, 2026-10-30: "Ron Alting" is printed "Ronnie Alting"; "J.D. Prescott" is first_name John,
        // nickname "J.D.".
        { ...person(5621, 'Ronnie', 'Alting', { middle_name: 'J.' }), sponsor_type_id: 2, sponsor_order: 7, committee_sponsor: 0 },
        { ...person(20013, 'John', 'Prescott', { nickname: 'J.D.' }), sponsor_type_id: 2, sponsor_order: 8, committee_sponsor: 0 },
        // GA records, 2026-10-31: LegiScan misspells Timothy Bearden's surname "Beardon" (SB 86 of 2009).
        { ...person(3398, 'Timothy', 'Beardon'), sponsor_type_id: 2, sponsor_order: 9, committee_sponsor: 0 },
        // VA, TX and MA records, 2026-11-04 (gun-policy held people): "JJ Singh" is first_name "J.J.";
        // "Jose Manuel Lozano" is first_name "J. M."; Josh, Sal and Cynthia are printed Joshua, Salvatore, Cindy.
        { ...person(26302, 'J.J.', 'Singh', { nickname: 'Jas' }), sponsor_type_id: 2, sponsor_order: 10, committee_sponsor: 0 },
        { ...person(11346, 'J. M.', 'Lozano', { name: 'J.M. Lozano' }), sponsor_type_id: 2, sponsor_order: 11, committee_sponsor: 0 },
        { ...person(24971, 'Joshua', 'Thomas', { middle_name: 'E.' }), sponsor_type_id: 2, sponsor_order: 12, committee_sponsor: 0 },
        { ...person(12439, 'Salvatore', 'DiDomenico', { middle_name: 'N.' }), sponsor_type_id: 2, sponsor_order: 13, committee_sponsor: 0 },
        { ...person(19410, 'Cindy', 'Friedman', { middle_name: 'F.' }), sponsor_type_id: 2, sponsor_order: 14, committee_sponsor: 0 },
        // CA records, 2026-11-13: our "Dr. Darshana R. Patel" is printed "Darshana Patel"; Tasha Boerner is
        // printed under her former surname, "Tasha Boerner Horvath".
        { ...person(27001, 'Darshana', 'Patel'), sponsor_type_id: 2, sponsor_order: 15, committee_sponsor: 0 },
        { ...person(19717, 'Tasha', 'Boerner Horvath'), sponsor_type_id: 2, sponsor_order: 16, committee_sponsor: 0 },
      ] },
    2000102: { bill_id: 2000102, state: 'TX', bill_number: 'SB16', session: SESSION, url: 'https://legiscan.com/TX/bill/SB16/2025', sponsors: [] },
    2100001: { bill_id: 2100001, state: 'TX', bill_number: 'HB5337', session: special, url: SPECIAL_URL, sponsors: [
      { ...person(5848, 'Gary', 'Gates'), sponsor_type_id: 1, sponsor_order: 1, committee_sponsor: 0 }] },
  };
  const query: LegiscanQuery = async (op, params) => {
    calls.push(`${op}:${JSON.stringify(params)}`);
    switch (op) {
      case 'getSessionList': return { status: 'OK', sessions: [SESSION, special, { ...SESSION, session_id: 2003, year_start: 2023 }] };
      case 'getMasterListRaw':
        return { status: 'OK', masterlist: params.id === '2160'
          ? { session: SESSION, 0: { bill_id: 1916334, number: 'HB5337' }, 1: { bill_id: 2000102, number: 'SB16' } }
          : { session: special, 0: { bill_id: 2100001, number: 'HB5337' } } };
      case 'getBill': return { status: 'OK', bill: bills[Number(params.id)] };
      case 'getRollCall': return { status: 'OK', roll_call: {
        roll_call_id: 1532789, bill_id: 2000102, date: '2025-04-01', desc: 'Read 3rd time', yea: 20, nay: 11, nv: 0,
        absent: 0, total: 31, passed: 1, chamber: 'S', chamber_id: 92,
        votes: [{ people_id: 11013, vote_id: 1, vote_text: 'Yea' }, { people_id: 11020, vote_id: 2, vote_text: 'Nay' }] } };
      case 'getSessionPeople': return { status: 'OK', sessionpeople: { session: SESSION, people: [
        person(11013, 'Charles', 'Perry', { role: 'Sen' }), person(11020, 'Sarah', 'Eckhardt', { role: 'Sen' })] } };
      default: throw new Error(`unexpected op ${op}`);
    }
  };
  return { query, calls };
}

const SPONSOR_LINE = 'LegiScan TX 89th Legislature Regular Session HB5337: Gary Gates is listed as a cosponsor.';
const VOTE_LINE = 'LegiScan TX 89th Legislature Regular Session SB16, roll call 1532789 (Senate, 2025-04-01, "Read 3rd time"): Sarah Eckhardt voted Nay.';

describe('legiscanEvidence lines', () => {
  it('formats and parses both line kinds, which print no party', () => {
    const s = parseLegiscanLine(SPONSOR_LINE)!;
    expect(s).toEqual({ kind: 'sponsor', state: 'TX', session: '89th Legislature Regular Session', bill: 'HB5337',
      name: 'Gary Gates', role: 'cosponsor' });
    expect(formatLegiscanLine(s)).toBe(SPONSOR_LINE);
    const v = parseLegiscanLine(VOTE_LINE)!;
    expect(v).toEqual({ kind: 'vote', state: 'TX', session: '89th Legislature Regular Session', bill: 'SB16',
      rollCallId: 1532789, chamber: 'Senate', date: '2025-04-01', motion: 'Read 3rd time', name: 'Sarah Eckhardt', vote: 'Nay' });
    expect(formatLegiscanLine(v)).toBe(VOTE_LINE);
    for (const l of [SPONSOR_LINE, VOTE_LINE]) expect(l).not.toMatch(/\b(Republican|Democrat\w*|Independent)\b|\((R|D|I)\)|\bparty\b/i);
  });
  it('parses lines on a letter-named joint resolution (MI HJRB, 2026-10-30)', () => {
    const l = 'LegiScan MI 103rd Legislature HJRB, roll call 1602971 (House, 2025-05-01, "House Third Reading: Not Adopted Roll Call #79"): Mike Harris voted Yea.';
    expect(parseLegiscanLine(l)).toMatchObject({ kind: 'vote', bill: 'HJRB', rollCallId: 1602971, name: 'Mike Harris', vote: 'Yea' });
    expect(parseLegiscanLine('LegiScan MI 103rd Legislature HJRB: Karl Bohnak is listed as a cosponsor.')).toMatchObject({ kind: 'sponsor', bill: 'HJRB' });
  });
  it('parses a motion that itself holds parentheses', () => {
    const l = VOTE_LINE.replace('"Read 3rd time"', '"Senate concurs in House amendment(s)"');
    expect(parseLegiscanLine(l)).toMatchObject({ motion: 'Senate concurs in House amendment(s)', vote: 'Nay' });
  });
  it('recognises LegiScan bill and roll-call URLs only, never the API', () => {
    expect(isLegiscanUrl(BILL_URL)).toBe(true);
    expect(isLegiscanUrl(RC_URL)).toBe(true);
    expect(isLegiscanUrl('https://legiscan.com/MI/rollcall/HJRB/id/1602971')).toBe(true);
    expect(isLegiscanUrl('https://legiscan.com/MI/bill/HJRB/2025')).toBe(true);
    expect(isLegiscanUrl('https://api.legiscan.com/?key=x&op=getBill&id=1')).toBe(false);
    expect(isLegiscanUrl('https://legiscan.com/TX/text/HB5337/id/3180471')).toBe(false);
    expect(isLegiscanUrl('https://capitol.texas.gov/BillLookup/History.aspx?LegSess=89R&Bill=HB5337')).toBe(false);
  });
});

describe('createLegiscanRecordFetcher', () => {
  it('resolves a bill URL through the session list and master list, and drops every party field', async () => {
    const { query, calls } = fakeApi();
    const text = await createLegiscanRecordFetcher(query)(BILL_URL);
    expect(text).not.toMatch(/party/i);
    const rec = JSON.parse(text);
    expect(rec.kind).toBe('bill');
    expect(rec.bills.map((b: { session_name: string }) => b.session_name)).toEqual(['89th Legislature Regular Session']);
    expect(calls.filter((c) => c.startsWith('getSessionList'))).toHaveLength(1);
  });
  it('never mixes a regular-session bill with a special-session bill of the same number', async () => {
    // Texas 2025 has an HB5337 in the regular session and another in the 1st special session.
    const f = createLegiscanRecordFetcher(fakeApi().query);
    expect(JSON.parse(await f(SPECIAL_URL)).bills.map((b: { session_name: string }) => b.session_name))
      .toEqual(['89th Legislature 1st Special Session']);
    await expect(f('https://legiscan.com/TX/bill/HB5337/2025/X9')).rejects.toThrow(/not found/);
  });
  it('caches the session list and master lists across URLs', async () => {
    const { query, calls } = fakeApi();
    const f = createLegiscanRecordFetcher(query);
    await f(BILL_URL);
    await f('https://legiscan.com/TX/bill/SB16/2025');
    expect(calls.filter((c) => c.startsWith('getSessionList'))).toHaveLength(1);
    // One master list: both URLs are regular-session pages, so the special session is never read.
    expect(calls.filter((c) => c.startsWith('getMasterListRaw'))).toHaveLength(1);
  });
  it('resolves a roll-call URL with the voters named from the session people list, no party', async () => {
    const { query } = fakeApi();
    const text = await createLegiscanRecordFetcher(query)(RC_URL);
    expect(text).not.toMatch(/party/i);
    const rec = JSON.parse(text);
    expect(rec).toMatchObject({ kind: 'rollcall', state: 'TX', bill_number: 'SB16', session_name: '89th Legislature Regular Session',
      roll_call_id: 1532789, chamber: 'S', date: '2025-04-01', desc: 'Read 3rd time' });
    expect(rec.votes).toContainEqual({ vote_text: 'Nay', person: expect.objectContaining({ name: 'Sarah Eckhardt' }) });
  });
  it('fails when the bill is not in any session that began that year', async () => {
    const { query } = fakeApi();
    await expect(createLegiscanRecordFetcher(query)('https://legiscan.com/TX/bill/HB9999/2025')).rejects.toThrow(/not found/);
  });
});

describe('verifyLegiscanLine', () => {
  const names = { fullName: 'Gary Gates', lastName: 'Gates' };
  async function record(url: string) { return createLegiscanRecordFetcher(fakeApi().query)(url); }

  it('verifies a sponsor line that matches the record', async () => {
    expect(verifyLegiscanLine(SPONSOR_LINE, BILL_URL, await record(BILL_URL), names).verdict).toBe('verified');
  });
  it('checks the session named in the line against the bill the URL names', async () => {
    const special = SPONSOR_LINE.replace('Regular Session', '1st Special Session').replace('a cosponsor', 'a primary sponsor');
    expect(verifyLegiscanLine(special, SPECIAL_URL, await record(SPECIAL_URL), names).verdict).toBe('verified');
    // The regular-session page does not hold the special-session bill.
    expect(verifyLegiscanLine(special, BILL_URL, await record(BILL_URL), names).verdict).toBe('snippet_not_found');
  });
  it('refuses a wrong role, bill, state or session', async () => {
    const rec = await record(BILL_URL);
    for (const bad of [
      SPONSOR_LINE.replace('a cosponsor', 'a primary sponsor'),
      SPONSOR_LINE.replace('HB5337', 'HB5338'),
      SPONSOR_LINE.replace('LegiScan TX', 'LegiScan OK'),
      SPONSOR_LINE.replace('89th', '88th'),
    ]) expect(verifyLegiscanLine(bad, BILL_URL, rec, names).verdict).toBe('snippet_not_found');
  });
  it("refuses a line about someone else, and a line whose name is not the politician's", async () => {
    const rec = await record(BILL_URL);
    expect(verifyLegiscanLine(SPONSOR_LINE, BILL_URL, rec, { fullName: 'Gary Gate', lastName: 'Gate' }).verdict).toBe('name_not_present');
    const isaac = 'LegiScan TX 89th Legislature Regular Session HB5337: Carrie Isaac is listed as a primary sponsor.';
    expect(verifyLegiscanLine(isaac, BILL_URL, rec, names).verdict).toBe('name_not_present');
  });
  it('accepts a hyphen, a suffix and a nickname the record spells differently', async () => {
    const rec = await record(BILL_URL);
    const leo = 'LegiScan TX 89th Legislature Regular Session HB5337: Terri Leo-Wilson is listed as a cosponsor.';
    expect(verifyLegiscanLine(leo, BILL_URL, rec, { fullName: 'Terri Leo Wilson', lastName: 'Leo Wilson' }).verdict).toBe('verified');
    const bucy = 'LegiScan TX 89th Legislature Regular Session HB5337: John Bucy is listed as a cosponsor.';
    expect(verifyLegiscanLine(bucy, BILL_URL, rec, { fullName: 'John Bucy III', lastName: 'Bucy' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(bucy, BILL_URL, rec, { fullName: 'Jack Bucy III', lastName: 'Bucy' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(bucy, BILL_URL, rec, { fullName: 'Mark Bucy', lastName: 'Bucy' }).verdict).toBe('name_not_present');
  });
  it('accepts the surname the record prints when its last_name holds two words', async () => {
    const rec = await record(BILL_URL);
    const line = 'LegiScan TX 89th Legislature Regular Session HB5337: Jennifer Balkcom is listed as a cosponsor.';
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'Jennifer Balkcom', lastName: 'Balkcom' }).verdict).toBe('verified');
    // The other word of the two is not her printed surname, and another first name still fails.
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'Jennifer Capps', lastName: 'Capps' }).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'Janet Balkcom', lastName: 'Balkcom' }).verdict).toBe('name_not_present');
  });
  it('reads past a leading initial to the given name the person goes by', async () => {
    const rec = await record(BILL_URL);
    const line = 'LegiScan TX 89th Legislature Regular Session HB5337: Reece Pyrtle is listed as a cosponsor.';
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'A. Reece Pyrtle, Jr.', lastName: 'Pyrtle' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'A. Pyrtle', lastName: 'Pyrtle' }).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'B. Ross Pyrtle', lastName: 'Pyrtle' }).verdict).toBe('name_not_present');
  });
  it('matches Ron to the record\'s Ronnie', async () => {
    const rec = await record(BILL_URL);
    const line = 'LegiScan TX 89th Legislature Regular Session HB5337: Ronnie Alting is listed as a cosponsor.';
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'Ron Alting', lastName: 'Alting' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'Ronald Alting', lastName: 'Alting' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'Don Alting', lastName: 'Alting' }).verdict).toBe('name_not_present');
  });
  it('matches a dotted pair of initials to the record\'s nickname, never to a single letter', async () => {
    const rec = await record(BILL_URL);
    const line = 'LegiScan TX 89th Legislature Regular Session HB5337: John Prescott is listed as a cosponsor.';
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'J.D. Prescott', lastName: 'Prescott' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'J. D. Prescott', lastName: 'Prescott' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'John Prescott', lastName: 'Prescott' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'J.R. Prescott', lastName: 'Prescott' }).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'J. Prescott', lastName: 'Prescott' }).verdict).toBe('name_not_present');
  });
  it('matches dotted initials printed as the first name to the initials of the given names, and nothing looser', async () => {
    const rec = await record(BILL_URL);
    const singh = 'LegiScan TX 89th Legislature Regular Session HB5337: J.J. Singh is listed as a cosponsor.';
    expect(verifyLegiscanLine(singh, BILL_URL, rec, { fullName: 'JJ Singh', lastName: 'Singh' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(singh, BILL_URL, rec, { fullName: 'J.J. Singh', lastName: 'Singh' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(singh, BILL_URL, rec, { fullName: 'J. Singh', lastName: 'Singh' }).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(singh, BILL_URL, rec, { fullName: 'John Singh', lastName: 'Singh' }).verdict).toBe('name_not_present');
    const lozano = 'LegiScan TX 89th Legislature Regular Session HB5337: J.M. Lozano is listed as a cosponsor.';
    expect(verifyLegiscanLine(lozano, BILL_URL, rec, { fullName: 'Jose Manuel Lozano', lastName: 'Lozano' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(lozano, BILL_URL, rec, { fullName: 'Jose Lozano', lastName: 'Lozano' }).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(lozano, BILL_URL, rec, { fullName: 'Juan Carlos Lozano', lastName: 'Lozano' }).verdict).toBe('name_not_present');
  });
  it('matches our dotted initials to a record that prints the first name in full and the middle initial, and nothing looser', async () => {
    // AZ records, 2026-12-24: our "J.D. Mesnard" is printed "Javan Mesnard", middle name "D.".
    const rec = await record(BILL_URL);
    const line = 'LegiScan TX 89th Legislature Regular Session HB5337: Ronnie Alting is listed as a cosponsor.'; // middle name "J."
    const fit = (fullName: string) => verifyLegiscanLine(line, BILL_URL, rec, { fullName, lastName: 'Alting' }).verdict;
    expect(fit('R.J. Alting')).toBe('verified');
    expect(fit('R. J. Alting')).toBe('verified');
    for (const no of ['J.R. Alting', 'R.D. Alting', 'R. Alting', 'T.J. Alting']) expect(fit(no)).toBe('name_not_present');
  });
  it('matches Josh, Sal and Cynthia to the record\'s Joshua, Salvatore and Cindy', async () => {
    const rec = await record(BILL_URL);
    const line = (n: string) => `LegiScan TX 89th Legislature Regular Session HB5337: ${n} is listed as a cosponsor.`;
    expect(verifyLegiscanLine(line('Joshua Thomas'), BILL_URL, rec, { fullName: 'Josh Thomas', lastName: 'Thomas' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line('Salvatore DiDomenico'), BILL_URL, rec, { fullName: 'Sal N. DiDomenico', lastName: 'DiDomenico' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line('Cindy Friedman'), BILL_URL, rec, { fullName: 'Cynthia F. Friedman', lastName: 'Friedman' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line('Joshua Thomas'), BILL_URL, rec, { fullName: 'John Thomas', lastName: 'Thomas' }).verdict).toBe('name_not_present');
  });
  it('matches a surname LegiScan is known to misspell (Bearden printed "Beardon"), and nothing looser', async () => {
    const rec = await record(BILL_URL);
    const line = 'LegiScan TX 89th Legislature Regular Session HB5337: Timothy Beardon is listed as a cosponsor.';
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'Timothy Bearden', lastName: 'Bearden' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'Thomas Bearden', lastName: 'Bearden' }).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(line, BILL_URL, rec, { fullName: 'Timothy Bearder', lastName: 'Bearder' }).verdict).toBe('name_not_present');
  });
  it('drops a title before the name, and fits a former surname only by its exact entry (CA 2026-11-13)', async () => {
    const rec = await record(BILL_URL);
    const patel = 'LegiScan TX 89th Legislature Regular Session HB5337: Darshana Patel is listed as a cosponsor.';
    expect(verifyLegiscanLine(patel, BILL_URL, rec, { fullName: 'Dr. Darshana R. Patel', lastName: 'Patel' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(patel, BILL_URL, rec, { fullName: 'Dr. Anand Patel', lastName: 'Patel' }).verdict).toBe('name_not_present');
    const tasha = 'LegiScan TX 89th Legislature Regular Session HB5337: Tasha Boerner Horvath is listed as a cosponsor.';
    expect(verifyLegiscanLine(tasha, BILL_URL, rec, { fullName: 'Tasha Boerner', lastName: 'Boerner' }).verdict).toBe('verified');
    expect(verifyLegiscanLine(tasha, BILL_URL, rec, { fullName: 'Mary Boerner', lastName: 'Boerner' }).verdict).toBe('name_not_present');
  });
  it("fits a name LegiScan prints without its apostrophe or okina (Kaiali'i Kahele, 2026-12-24)", () => {
    const sess = '89th Legislature Regular Session';
    const rec = JSON.stringify({ kind: 'bill', state: 'TX', bill_number: 'HB5337', bills: [{ session_name: sess, signed: [],
      sponsors: [{ ...person(1, 'Kaialii', 'Kahele'), sponsor_type_id: 2, sponsor_order: 1 }, { ...person(2, 'Pat', 'ONeill'), sponsor_type_id: 2, sponsor_order: 2 }] }] });
    const line = (n: string) => `LegiScan TX ${sess} HB5337: ${n} is listed as a cosponsor.`;
    for (const full of ["Kaiali'i Kahele", 'Kaiali\u2019i Kahele', 'Kaiali\u02BBi Kahele'])
      expect(legiscanLinesFor(BILL_URL, rec, { fullName: full, lastName: 'Kahele' }), full).toEqual([line('Kaialii Kahele')]);
    expect(verifyLegiscanLine(line('Pat ONeill'), BILL_URL, rec, { fullName: "Pat O'Neill", lastName: "O'Neill" }).verdict).toBe('verified');
    expect(verifyLegiscanLine(line('Kaialii Kahele'), BILL_URL, rec, { fullName: "Gil Kahele", lastName: 'Kahele' }).verdict).toBe('name_not_present');
  });
  it('takes a checked former surname (Akilah Weber Pierson, printed "Akilah Weber" before 2025) and no other person of it', () => {
    const sess = '89th Legislature Regular Session';
    const sp = (id: number, first: string, last: string) => ({ ...person(id, first, last), sponsor_type_id: 2, sponsor_order: id });
    const bill = (...sponsors: unknown[]) => JSON.stringify({ kind: 'bill', state: 'TX', bill_number: 'HB5337', bills: [{ session_name: sess, sponsors, signed: [] }] });
    const fits = (rec: string, printed: string, fullName: string, lastName: string) =>
      verifyLegiscanLine(`LegiScan TX ${sess} HB5337: ${printed} is listed as a cosponsor.`, BILL_URL, rec, { fullName, lastName }).verdict;
    const rec = bill(sp(1, 'Akilah', 'Weber'), sp(2, 'Shirley', 'Weber'), sp(3, 'Mary', 'Pierson'));
    expect(fits(rec, 'Akilah Weber', 'Akilah Weber Pierson', 'Pierson')).toBe('verified');
    expect(fits(rec, 'Shirley Weber', 'Akilah Weber Pierson', 'Pierson')).toBe('name_not_present');
    expect(fits(rec, 'Mary Pierson', 'Akilah Weber Pierson', 'Pierson')).toBe('name_not_present');
    expect(fits(rec, 'Akilah Weber', 'Akilah Jones Pierson', 'Pierson')).toBe('name_not_present');
  });

  it('takes a given name the record gets wrong only for the person checked by hand (Cassie Chambers Armstrong, printed "Casey", KY 2026)', () => {
    const sess = '89th Legislature Regular Session';
    const rec = JSON.stringify({ kind: 'bill', state: 'TX', bill_number: 'HB5337', bills: [{ session_name: sess, signed: [],
      sponsors: [{ ...person(1, 'Casey', 'Chambers Armstrong'), sponsor_type_id: 2, sponsor_order: 1 }] }] });
    const fits = (fullName: string, lastName: string) =>
      verifyLegiscanLine(`LegiScan TX ${sess} HB5337: Casey Chambers Armstrong is listed as a cosponsor.`, BILL_URL, rec, { fullName, lastName }).verdict;
    expect(fits('Cassie Chambers Armstrong', 'Armstrong')).toBe('verified');
    expect(fits('Kelly Armstrong', 'Armstrong')).toBe('name_not_present');
    expect(fits('Cassie Armstrong', 'Armstrong')).toBe('name_not_present');
  });

  it('fits a first name the record splits in two, or prints after an initial, only when no one else of that surname fits (PA 2026-12-26)', () => {
    const sess = '89th Legislature Regular Session';
    const sp = (id: number, first: string, last: string, extra: Record<string, unknown> = {}) =>
      ({ ...person(id, first, last, extra), sponsor_type_id: 2, sponsor_order: id });
    const bill = (...sponsors: unknown[]) => JSON.stringify({ kind: 'bill', state: 'TX', bill_number: 'HB5337', bills: [{ session_name: sess, sponsors, signed: [] }] });
    const line = (name: string) => `LegiScan TX ${sess} HB5337: ${name} is listed as a cosponsor.`;
    const fits = (rec: string, printed: string, fullName: string, lastName: string) => verifyLegiscanLine(line(printed), BILL_URL, rec, { fullName, lastName }).verdict;
    const rec = bill(sp(1, 'Mary', 'Isaacson', { middle_name: 'Louise' }), sp(2, 'H. Scott', 'Conklin', { name: 'Scott Conklin' }), sp(3, 'Ann', 'Lee'));
    expect(fits(rec, 'Mary Isaacson', 'MaryLouise Isaacson', 'Isaacson')).toBe('verified');
    expect(fits(rec, 'Scott Conklin', 'Scott Conklin', 'Conklin')).toBe('verified');
    // Another second name, and a bare initial, still fit no one; a second Conklin who fits makes it a guess.
    expect(fits(rec, 'Mary Isaacson', 'MaryAnn Isaacson', 'Isaacson')).toBe('name_not_present');
    expect(fits(rec, 'Scott Conklin', 'Henry Conklin', 'Conklin')).toBe('name_not_present');
    const two = bill(sp(2, 'H. Scott', 'Conklin', { name: 'Scott Conklin' }), sp(4, 'Scott', 'Conklin', { name: 'Scott A. Conklin' }));
    expect(fits(two, 'Scott Conklin', 'Scott Conklin', 'Conklin')).toBe('name_not_present');
    // Our name spells the printed initial out (Virginia, 2026-12-28); another first letter is another person.
    const va = bill(sp(5, 'H. Otto', 'Wachsmann', { name: 'H. Otto Wachsmann', suffix: 'Jr.' }), sp(3, 'Ann', 'Lee'));
    expect(fits(va, 'H. Otto Wachsmann', 'Howard Otto Wachsmann, Jr.', 'Wachsmann')).toBe('verified');
    expect(fits(va, 'H. Otto Wachsmann', 'James Otto Wachsmann', 'Wachsmann')).toBe('name_not_present');
    expect(fits(va, 'H. Otto Wachsmann', 'Howard Lee Wachsmann', 'Wachsmann')).toBe('name_not_present');
  });

  it('fits a person who goes by a middle name, only when no one else of that surname in the record fits (SC 2026-11-14)', () => {
    const sess = '89th Legislature Regular Session';
    const sp = (id: number, first: string, last: string, extra: Record<string, unknown> = {}) =>
      ({ ...person(id, first, last, extra), sponsor_type_id: 2, sponsor_order: id });
    const bill = (...sponsors: unknown[]) => JSON.stringify({ kind: 'bill', state: 'TX', bill_number: 'HB5337', bills: [{ session_name: sess, sponsors, signed: [] }] });
    const line = (name: string) => `LegiScan TX ${sess} HB5337: ${name} is listed as a cosponsor.`;
    const fits = (rec: string, printed: string, fullName: string, lastName: string) => verifyLegiscanLine(line(printed), BILL_URL, rec, { fullName, lastName }).verdict;
    const rec = bill(sp(1, 'Roy', 'Magnuson', { middle_name: 'Josiah' }), sp(2, 'William', 'Hewitt', { middle_name: 'Lee' }),
      sp(3, 'Thomas', 'Brittain', { middle_name: 'Case', nickname: 'Tom', suffix: 'Jr.' }), sp(4, 'Weston', 'Newton'), sp(5, 'Brandon', 'Newton'),
      sp(6, 'Ronnie', 'Alting', { middle_name: 'J.' }));
    expect(fits(rec, 'Roy Magnuson', 'Josiah Magnuson', 'Magnuson')).toBe('verified');
    expect(fits(rec, 'William Hewitt', 'Lee Hewitt', 'Hewitt')).toBe('verified');
    expect(fits(rec, 'Thomas Brittain', 'T. Case Brittain, Jr.', 'Brittain')).toBe('verified');
    expect(fits(rec, 'Weston Newton', 'Wm. Weston J. Newton', 'Newton')).toBe('verified');
    expect(legiscanLinesFor(BILL_URL, rec, { fullName: 'Lee Hewitt', lastName: 'Hewitt' })).toEqual([line('William Hewitt')]);
    // The other Newton is still someone else; a middle initial is never a name; the initial must fit the first name.
    expect(fits(rec, 'Brandon Newton', 'Wm. Weston J. Newton', 'Newton')).toBe('name_not_present');
    expect(fits(rec, 'Ronnie Alting', 'J. Alting', 'Alting')).toBe('name_not_present');
    expect(fits(rec, 'Thomas Brittain', 'R. Case Brittain', 'Brittain')).toBe('name_not_present');
    expect(fits(rec, 'Thomas Brittain', 'Casey Brittain', 'Brittain')).toBe('name_not_present');
    // Two people of the surname fit: the middle-name fit is refused, the first-name fit stands.
    const two = bill(sp(2, 'William', 'Hewitt', { middle_name: 'Lee' }), sp(7, 'Lee', 'Hewitt'));
    expect(fits(two, 'William Hewitt', 'Lee Hewitt', 'Hewitt')).toBe('name_not_present');
    expect(fits(two, 'Lee Hewitt', 'Lee Hewitt', 'Hewitt')).toBe('verified');
    expect(legiscanLinesFor(BILL_URL, two, { fullName: 'Lee Hewitt', lastName: 'Hewitt' })).toEqual([line('Lee Hewitt')]);
    const twoMiddles = bill(sp(2, 'William', 'Hewitt', { middle_name: 'Lee' }), sp(8, 'Robert', 'Hewitt', { middle_name: 'Lee' }));
    expect(legiscanLinesFor(BILL_URL, twoMiddles, { fullName: 'Lee Hewitt', lastName: 'Hewitt' })).toEqual([]);
  });
  it('fits a quoted nickname and a surname that is the first part of the other side (FL 2026-11-15)', () => {
    const sess = '89th Legislature Regular Session';
    const sp = (id: number, first: string, last: string, extra: Record<string, unknown> = {}) =>
      ({ ...person(id, first, last, extra), sponsor_type_id: 2, sponsor_order: id });
    const bill = (...sponsors: unknown[]) => JSON.stringify({ kind: 'bill', state: 'TX', bill_number: 'HB5337', bills: [{ session_name: sess, sponsors, signed: [] }] });
    const line = (name: string) => `LegiScan TX ${sess} HB5337: ${name} is listed as a cosponsor.`;
    const fits = (rec: string, printed: string, fullName: string, lastName: string) => verifyLegiscanLine(line(printed), BILL_URL, rec, { fullName, lastName }).verdict;
    const rec = bill(sp(1, 'Randy', 'Maggard'), sp(2, 'Toby', 'Overdorf'), sp(3, 'Demi', 'Busatta Cabrera'),
      sp(4, 'Michele', 'Rayner-Goolsby'), sp(5, 'Dianne', 'Hart', { nickname: 'Ms Dee' }), sp(6, 'Tommy', 'Wright', { middle_name: 'A.' }));
    expect(fits(rec, 'Randy Maggard', 'Randall Scott "Randy" Maggard', 'Maggard')).toBe('verified');
    expect(fits(rec, 'Toby Overdorf', 'Tobin Rogers "Toby" Overdorf', 'Overdorf')).toBe('verified');
    expect(fits(rec, 'Demi Busatta Cabrera', 'Demi Busatta', 'Busatta')).toBe('verified');
    expect(fits(rec, 'Michele Rayner-Goolsby', 'Michele K. Rayner', 'Rayner')).toBe('verified');
    expect(fits(rec, 'Dianne Hart', 'Dianne "Ms Dee" Hart-Lowman', 'Hart-Lowman')).toBe('verified');
    expect(fits(rec, 'Tommy Wright', 'Tom A. Wright', 'Wright')).toBe('verified');
    // A part surname still needs the first name; a quoted word that is not the record's name fits nothing.
    expect(fits(rec, 'Demi Busatta Cabrera', 'Maria Busatta', 'Busatta')).toBe('name_not_present');
    expect(fits(rec, 'Randy Maggard', 'Randall "Butch" Maggard', 'Maggard')).toBe('name_not_present');
    // A surname that only ends the other side's, or shares no leading word, is someone else.
    expect(fits(rec, 'Demi Busatta Cabrera', 'Demi Cabrera', 'Cabrera')).toBe('verified'); // the existing printed-surname rule
    expect(fits(bill(sp(7, 'Demi', 'Lopez Busatta')), 'Demi Lopez Busatta', 'Demi Busatta Cabrera', 'Busatta Cabrera')).toBe('name_not_present');
    // A part fit counts only when it is the one fit of that surname in the record.
    const two = bill(sp(3, 'Demi', 'Busatta Cabrera'), sp(8, 'Demi', 'Busatta'));
    expect(fits(two, 'Demi Busatta Cabrera', 'Demi Busatta', 'Busatta')).toBe('name_not_present');
    expect(fits(two, 'Demi Busatta', 'Demi Busatta', 'Busatta')).toBe('verified');
  });
  it('verifies a vote line field by field', async () => {
    const rec = await record(RC_URL);
    const sarah = { fullName: 'Sarah Eckhardt', lastName: 'Eckhardt' };
    expect(verifyLegiscanLine(VOTE_LINE, RC_URL, rec, sarah).verdict).toBe('verified');
    for (const bad of [
      VOTE_LINE.replace('voted Nay', 'voted Yea'),
      VOTE_LINE.replace('roll call 1532789', 'roll call 1532790'),
      VOTE_LINE.replace('Senate,', 'House,'),
      VOTE_LINE.replace('2025-04-01', '2025-04-02'),
      VOTE_LINE.replace('Read 3rd time', 'Read 2nd time'),
      VOTE_LINE.replace('SB16', 'SB17'),
    ]) expect(verifyLegiscanLine(bad, RC_URL, rec, sarah).verdict).toBe('snippet_not_found');
  });
  it('refuses a sponsor line on a roll-call URL and a vote line on a bill URL', async () => {
    expect(verifyLegiscanLine(SPONSOR_LINE, RC_URL, await record(RC_URL), names).verdict).toBe('snippet_not_found');
    expect(verifyLegiscanLine(VOTE_LINE, BILL_URL, await record(BILL_URL), { fullName: 'Sarah Eckhardt', lastName: 'Eckhardt' }).verdict)
      .toBe('snippet_not_found');
  });
});

describe("a governor's signing line", () => {
  const SIGNED = 'LegiScan TX 89th Legislature Regular Session HB5337: Signed by the Governor on 2025-06-22.';
  const gov = (start: string | null, end: string | null = null, state = 'TX') => ({
    fullName: 'Greg Abbott', lastName: 'Abbott', governorTerms: [{ state, start, end }] });
  async function record() { return createLegiscanRecordFetcher(fakeApi().query)(BILL_URL); }

  it('parses and formats the line', () => {
    expect(parseLegiscanLine(SIGNED)).toEqual({ kind: 'signed', state: 'TX', session: '89th Legislature Regular Session', bill: 'HB5337', date: '2025-06-22' });
    expect(formatLegiscanLine(parseLegiscanLine(SIGNED)!)).toBe(SIGNED);
  });
  it('keeps only the signing steps of the bill history', async () => {
    expect(JSON.parse(await record()).bills[0].signed).toEqual([{ date: '2025-06-22', action: 'Signed by the Governor' }]);
  });
  it("reads Utah's and Arizona's wording of the signing step, and no step that only mentions the governor", async () => {
    // UT HB 209 of 2026 and Arizona's histories, 2026-12-23. "to Governor" is the bill's delivery, a veto is the opposite act.
    const at = async (action: string) => {
      const q = fakeApi().query;
      const f = createLegiscanRecordFetcher(async (op, params) => {
        const r = structuredClone(await q(op, params));
        if (r.bill?.history) r.bill.history = [{ date: '2025-06-22', chamber: '', action }];
        return r;
      });
      return JSON.parse(await f(BILL_URL)).bills[0].signed.length;
    };
    // Maryland (HB 785 of 2024) and Florida (HB 1467 of 2022) write "Approved by": 2026-12-24.
    for (const yes of ["Governor Signed in Lieutenant Governor's office for filing", 'Governor Signed',
      'Approved by the Governor - Chapter 129', 'Approved by Governor',
      // Virginia (HB 612 of 2026): the chapter follows without a space, then the day the law starts
      'Approved by Governor-Chapter 1 (effective July 1, 2026)', 'Approved by Governor-Chapter 819 (effective 7/1/2026)',
      // Oregon (HB 4024 of 2024) ends with a full stop; Kansas (HB 2054 of 2025) prints the day in the action
      'Governor signed.', 'Approved by Governor on Tuesday, April 8, 2025',
      // Georgia (SB 221 of 2021) names the chamber the bill began in
      'Senate Date Signed by Governor', 'House Date Signed by Governor']) expect(await at(yes)).toBe(1);
    for (const no of ['House/ to Governor in Executive Branch - Governor', "Governor Vetoed in Lieutenant Governor's office for filing",
      'Senate Sent to Governor', 'Governor Did Not Sign', 'Became Law w/o Governor Signature', 'Signed by Officers and presented to Governor',
      'Vetoed by the Governor (Policy)', 'Vetoed by Governor on Tuesday, April 8, 2025', 'Approved by Governor on Tuesday, April 8, 2025 except line item',
      'Enrolled and presented to Governor on Monday, March 31, 2025', 'Approved by Governor; line item vetoes', 'Approved by Governor-Chapter 1 (effective 7/1/2026); item vetoed']) expect(await at(no)).toBe(0);
  });
  it('takes the day Kansas prints in the action, not the later day of the entry', async () => {
    const q = fakeApi().query;
    const f = createLegiscanRecordFetcher(async (op, params) => {
      const r = structuredClone(await q(op, params));
      if (r.bill?.history) r.bill.history = [{ date: '2025-06-24', chamber: '', action: 'Approved by Governor on Sunday, June 22, 2025' }];
      return r;
    });
    const rec = await f(BILL_URL);
    expect(JSON.parse(rec).bills[0].signed).toEqual([{ date: '2025-06-22', action: 'Approved by Governor on Sunday, June 22, 2025' }]);
    expect(verifyLegiscanLine(SIGNED, BILL_URL, rec, gov('2015-01-20')).verdict).toBe('verified');
    expect(verifyLegiscanLine(SIGNED.replace('2025-06-22', '2025-06-24'), BILL_URL, rec, gov('2015-01-20')).verdict).toBe('snippet_not_found');
  });
  it('verifies when a dated term as governor of that state covers the day', async () => {
    expect(verifyLegiscanLine(SIGNED, BILL_URL, await record(), gov('2015-01-20')).verdict).toBe('verified');
    expect(verifyLegiscanLine(SIGNED, BILL_URL, await record(), gov('2025-06-22', '2025-06-22')).verdict).toBe('verified');
  });
  it('refuses an undated term, a term that does not cover the day, another state, or no term', async () => {
    const rec = await record();
    expect(verifyLegiscanLine(SIGNED, BILL_URL, rec, gov(null)).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(SIGNED, BILL_URL, rec, gov('2025-07-01')).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(SIGNED, BILL_URL, rec, gov('2015-01-20', '2025-06-21')).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(SIGNED, BILL_URL, rec, gov('2015-01-20', null, 'OK')).verdict).toBe('name_not_present');
    expect(verifyLegiscanLine(SIGNED, BILL_URL, rec, { fullName: 'Gary Gates', lastName: 'Gates' }).verdict).toBe('name_not_present');
  });
  it('refuses a date or bill the history does not show', async () => {
    const rec = await record();
    expect(verifyLegiscanLine(SIGNED.replace('2025-06-22', '2025-06-20'), BILL_URL, rec, gov('2015-01-20')).verdict).toBe('snippet_not_found');
    const sb16 = await createLegiscanRecordFetcher(fakeApi().query)('https://legiscan.com/TX/bill/SB16/2025');
    expect(verifyLegiscanLine(SIGNED.replace('HB5337', 'SB16'), 'https://legiscan.com/TX/bill/SB16/2025', sb16, gov('2015-01-20')).verdict)
      .toBe('snippet_not_found');
  });
  it('is written for the governor who held office that day, and for no one else', async () => {
    const rec = await record();
    expect(legiscanLinesFor(BILL_URL, rec, gov('2015-01-20'))).toEqual([SIGNED]);
    expect(legiscanLinesFor(BILL_URL, rec, gov(null))).toEqual([]);
  });
  it('heldGovernorship needs a dated start', () => {
    expect(heldGovernorship([{ state: 'IN', start: '2025-01-13', end: null }], 'IN', '2025-04-16')).toBe(true);
    expect(heldGovernorship([{ state: 'IN', start: null, end: null }], 'IN', '2025-04-16')).toBe(false);
    expect(heldGovernorship(undefined, 'IN', '2025-04-16')).toBe(false);
  });
});

describe('legiscanLinesFor', () => {
  it('takes a name on file for the person only when the record prints that whole name, once (DE-133, 2026-12-28)', () => {
    const person = (id: number, first: string, last: string) => ({ people_id: id, name: `${first} ${last}`, first_name: first, middle_name: '', last_name: last, nickname: '' });
    const vote = (p: ReturnType<typeof person>, text: string) => ({ people_id: p.people_id, vote_text: text, person: p });
    const url = 'https://legiscan.com/VA/rollcall/HB1379/id/1236215';
    const rec = (...votes: ReturnType<typeof vote>[]) => JSON.stringify({ kind: 'rollcall', state: 'VA', session_name: '2023 Regular Session',
      bill_number: 'HB1379', roll_call_id: 1236215, chamber: 'H', date: '2023-01-26', desc: 'House: Read third time and passed House', votes });
    const me = { fullName: 'Ellen H. McLaughlin', lastName: 'McLaughlin', aliases: ['Ellen Campbell'] };
    const one = rec(vote(person(1, 'Ellen', 'Campbell'), 'Yea'), vote(person(2, 'Jeffrey', 'Campbell'), 'Nay'));
    const lines = legiscanLinesFor(url, one, me);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Ellen Campbell');
    expect(verifyLegiscanLine(lines[0], url, one, me).verdict).toBe('verified');
    // Without the name on file, with only part of it, or with a one-word name: nothing.
    expect(legiscanLinesFor(url, one, { ...me, aliases: undefined })).toEqual([]);
    expect(legiscanLinesFor(url, one, { ...me, aliases: ['Helen Campbell'] })).toEqual([]);
    expect(legiscanLinesFor(url, one, { ...me, aliases: ['Campbell'] })).toEqual([]);
    // Two people printed alike: the record does not say which, so nothing.
    expect(legiscanLinesFor(url, rec(vote(person(1, 'Ellen', 'Campbell'), 'Yea'), vote(person(3, 'Ellen', 'Campbell'), 'Nay')), me)).toEqual([]);
    // Somebody else there already fits the person's own name: that one is the person.
    const both = rec(vote(person(1, 'Ellen', 'Campbell'), 'Yea'), vote(person(4, 'Ellen', 'McLaughlin'), 'Nay'));
    expect(legiscanLinesFor(url, both, me).map((l) => l.includes('Ellen McLaughlin'))).toEqual([true]);
  });
  it("writes the politician's line on the bill the URL names, and nothing for anyone else", async () => {
    const rec = await createLegiscanRecordFetcher(fakeApi().query)(BILL_URL);
    expect(legiscanLinesFor(BILL_URL, rec, { fullName: 'Gary Gates', lastName: 'Gates' })).toEqual([SPONSOR_LINE]);
    expect(legiscanLinesFor(BILL_URL, rec, { fullName: 'Ada Lovelace', lastName: 'Lovelace' })).toEqual([]);
  });
  it('writes the vote line on a roll call', async () => {
    const rec = await createLegiscanRecordFetcher(fakeApi().query)(RC_URL);
    expect(legiscanLinesFor(RC_URL, rec, { fullName: 'Sarah Eckhardt', lastName: 'Eckhardt' })).toEqual([VOTE_LINE]);
  });
});

describe('verifyEvidence with the LegiScan lane', () => {
  it('verifies the line through withLegiscanRecords and publishes the line itself', async () => {
    const base: PageFetcher = async () => ({ ok: false, reason: 'legiscan.com is behind a bot challenge' });
    const fetcher = withLegiscanRecords(base, createLegiscanRecordFetcher(fakeApi().query));
    const stance: StanceRow = { full_name: 'Gary Gates', politician_id: 'p1', topic_key: 'voting-rights', value: 5,
      reasoning: 'Cosponsor of HB 5337 (2025).', source_urls: [BILL_URL], evidence_type: 'record' };
    const ev: EvidenceRow = { full_name: 'Gary Gates', topic_key: 'voting-rights', source_url: BILL_URL, snippet: SPONSOR_LINE, snippet_index: 1 };
    const res = await verifyEvidence({ stanceRows: [stance], evidenceRows: [ev], fetcher, threshold: 1,
      politicianNames: { 'Gary Gates': { fullName: 'Gary Gates', lastName: 'Gates' } } });
    expect(res.pushable).toHaveLength(1);
    expect(res.pushable[0].verifiedSources[0].snippets[0].matchedSpan).toBe(SPONSOR_LINE);
  });
  it('leaves every other URL to the base fetcher', async () => {
    const base: PageFetcher = async (u) => ({ ok: true, text: `base:${u}` });
    const fetcher = withLegiscanRecords(base, async () => { throw new Error('not called'); });
    expect(await fetcher('https://example.org/a')).toEqual({ ok: true, text: 'base:https://example.org/a' });
  });
});
