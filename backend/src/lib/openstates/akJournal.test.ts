import { describe, expect, it } from 'vitest';
import {
  buildAkJournalLabels, buildAkJournalSupplement, normalizeName, outcomeOf, parseAkJournalWindow, parseAkLabelMap, resolvePrinted,
  type AkWindow,
} from './akJournal.js';

// The Alaska Journal window (www.akleg.gov/basis/Journal/Pages/34?Chamber=H&Bill=HB110&Page=01600): the bill's part of the
// day's Journal as preformatted text. Each page starts with a bold header; the caption block, the bold tally and the lists.
const hdr = (date: string, ch: 'House' | 'Senate', page: number) =>
  `<B>${date}                     ${ch} Journal                      <a name='${page}'></a>Page ${page}</B>`;
const win = (...lines: string[]) =>
  `<html><head><title>Alaska State Legislature</title></head><body><h1>2026-02-11 House Journal</h1><pre>\n${lines.join('\n')}\n</pre></body></html>`;
const bill = (b: string) => `<a name='${b.replace(' ', '')}' href='/basis/Bill/Detail/34?Root=${b.replace(' ', '')}'>${b}</a>`;

const AM2 = [
  hdr('2026-02-11', 'House', 1600),
  'The question being:  &quot;Shall Amendment No. 2 be adopted?&quot;  The roll',
  'was taken with the following result:',
  '',
  `${bill('HB 110')} am`,
  'Second Reading',
  'Amendment No. 2',
  '',
  '<B>YEAS:  3   NAYS:  2   EXCUSED:  1   ABSENT:  0 </B>',
  '',
  'Yeas:  Allard, D. Nelson, St.',
  'Clair',
  '',
  'Nays:  Carrick, G.Nelson',
  '',
  'Excused:  Frier',
  '',
  'And so, Amendment No. 2 was not adopted.',
  '',
];
const PASSAGE = [
  `${bill('HB 110')} am`,
  'Third Reading',
  'Final Passage',
  '',
  '<B>YEAS:  5   NAYS:  0   EXCUSED:  1   ABSENT:  0 </B>',
  '',
  'Yeas:  Allard, Carrick, D.Nelson,',
  hdr('2026-02-11', 'House', 1601),
  'G.Nelson, St. Clair',
  '',
  'Excused:  Frier',
  '',
  'And so, HB 110 am passed the House.',
];

const MAP_TSV = [
  'state\tsession\tchamber\tlabel\topenstates_person_id\tname\tdistrict\tseat_from\tseat_to\talso_printed\tofficial_url\tchecked_on',
  'AK\t34\tH\tAllard\tocd-person/a1\tJamie Allard\t23\t2025-01-21\t\t\thttps://www.akleg.gov/basis/Member/Detail/34?code=alr\t2026-12-09',
  'AK\t34\tH\tCarrick\tocd-person/c1\tAshley Carrick\t35\t2025-01-21\t\t\thttps://www.akleg.gov/basis/Member/Detail/34?code=cai\t2026-12-09',
  'AK\t34\tH\tD.Nelson\tocd-person/d1\tDavid Nelson\t18\t2025-01-21\t\t\thttps://www.akleg.gov/basis/Member/Detail/34?code=ned\t2026-12-09',
  'AK\t34\tH\tG.Nelson\tocd-person/g1\tGarret Nelson\t29\t2025-12-30\t\t\thttps://www.akleg.gov/basis/Member/Detail/34?code=neg\t2026-12-09',
  'AK\t34\tH\tSt. Clair\tocd-person/s1\tSteve St. Clair\t26\t2025-12-30\t\t\thttps://www.akleg.gov/basis/Member/Detail/34?code=stc\t2026-12-09',
  'AK\t34\tH\tFrier\tocd-person/f1\tRobyn Niayuq Frier\t40\t2025-01-21\t\tBurke\thttps://www.akleg.gov/basis/Member/Detail/34?code=frb\t2026-12-09',
  'AK\t34\tH\tTilton\tocd-person/t1\tCathy Tilton\t26\t2025-01-21\t2025-11-28\t\thttps://www.akleg.gov/basis/Member/Detail/34?code=TTN\t2026-12-09',
  'AK\t34\tS\tTilton\tocd-person/t1\tCathy Tilton\tM\t2025-11-29\t\t\thttps://www.akleg.gov/basis/Member/Detail/34?code=TTN\t2026-12-09',
  'AK\t34\tS\tShower\t\tMike Shower\tO\t2025-01-21\t2025-11-28\t\thttps://www.akleg.gov/basis/Journal/Pages/34?Chamber=S&Bill=HB69&Page=00797\t2026-12-09',
].join('\n');
const MAP = parseAkLabelMap(MAP_TSV);
const OPTS = { state: 'AK', session: '34', legislature: 34, fetchedAt: '2026-12-09' };
const w = (file: string, html: string, date = '2026-02-11'): AkWindow => ({ file, bill: 'HB110', chamber: 'H', date, html });

describe('parseAkJournalWindow', () => {
  it('reads the page, date, caption, tally, wrapped lists and the outcome of each roll call', () => {
    const rcs = parseAkJournalWindow(win(...AM2, ...PASSAGE));
    expect(rcs).toHaveLength(2);
    const [a, b] = rcs;
    expect(a).toMatchObject({ page: 1600, date: '2026-02-11', chamber: 'H', billLine: 'HB 110 am', bill: 'HB 110', caption: 'Second Reading Amendment No. 2', outcome: 'failed' });
    expect(a.tally).toEqual({ Yeas: 3, Nays: 2, Excused: 1, Absent: 0 });
    expect(a.lists).toEqual({ Yeas: ['Allard', 'D.Nelson', 'St. Clair'], Nays: ['Carrick', 'G.Nelson'], Excused: ['Frier'], Absent: [] });
    // A list broken by a page header goes on after it; the page in force is the tally line's.
    expect(b).toMatchObject({ page: 1600, caption: 'Third Reading Final Passage', outcome: 'passed' });
    expect(b.lists.Yeas).toEqual(['Allard', 'Carrick', 'D.Nelson', 'G.Nelson', 'St. Clair']);
  });

  it('takes the bill from a committee-substitute bill line, and drops the "?" the Senate Journal prints after an amendment number', () => {
    const [rc] = parseAkJournalWindow(win(hdr('2026-06-19', 'Senate', 3056), `SCS ${bill('CSHB 381')}(FIN)`, 'Second Reading', 'Amendment No. 2?', '',
      '<B>YEAS:  1   NAYS:  0   EXCUSED:  0   ABSENT:  0 </B>', '', 'Yeas:  Tilton', '', 'And so, Amendment No. 2 was adopted.'));
    expect(rc).toMatchObject({ chamber: 'S', billLine: 'SCS CSHB 381(FIN)', bill: 'HB 381', caption: 'Second Reading Amendment No. 2', outcome: 'passed' });
  });

  it('reads a sponsor substitute bill line and a Senate passage sentence naming the bill in capitals', () => {
    const [rc] = parseAkJournalWindow(win(hdr('2025-05-10', 'House', 1120), `CSSS${bill('HB 13')}(CRA)`, 'Third Reading', 'Final Passage', '',
      '<B>YEAS:  1   NAYS:  0   EXCUSED:  0   ABSENT:  0 </B>', '', 'Yeas:  Allard', '',
      'and so, SENATE CS FOR CS FOR HOUSE BILL NO. 13(FIN) am S passed the', 'Senate.'));
    expect(rc).toMatchObject({ bill: 'HB 13', outcome: 'passed', outcomeText: 'SENATE CS FOR CS FOR HOUSE BILL NO. 13(FIN) am S passed the Senate' });
  });

  it('refuses a page that is not a Journal window', () => {
    expect(() => parseAkJournalWindow('<html><body>Not found</body></html>')).toThrow(/no <pre> block/);
  });
});

describe('outcomeOf / normalizeName', () => {
  it('reads the "And so" sentence', () => {
    expect(outcomeOf('Amendment No. 2 was not adopted')).toBe('failed');
    expect(outcomeOf('the motion failed')).toBe('failed');
    expect(outcomeOf('lacking the required 30 votes, the appropriations from the constitutional budget reserve fund were not adopted')).toBe('failed');
    expect(outcomeOf('the effective date clause was adopted')).toBe('passed');
    expect(outcomeOf('the House concurred in the Senate amendment, thus adopting')).toBe('passed');
    expect(outcomeOf('CSHB 16(STA) am S passed the Senate')).toBe('passed');
    expect(outcomeOf('the Speaker spoke')).toBeNull();
  });
  it('folds "D. Nelson" to "D.Nelson"', () => {
    expect(normalizeName(' D.  Nelson ')).toBe('D.Nelson');
    expect(normalizeName('St. Clair')).toBe('St. Clair');
  });
});

describe('resolvePrinted', () => {
  it('reads plain "Nelson" as the one Nelson seated that day, and refuses it when two sit', () => {
    expect(resolvePrinted('Nelson', 'H', '2025-04-15', MAP)).toEqual({ ok: true, label: 'D.Nelson' });
    expect(resolvePrinted('Nelson', 'H', '2026-02-11', MAP)).toEqual({ ok: false, why: 'ambiguous_label' });
    expect(resolvePrinted('G.Nelson', 'H', '2026-02-11', MAP)).toEqual({ ok: true, label: 'G.Nelson' });
  });
  it('reads an earlier printed name, keeps chambers apart and checks the seat dates', () => {
    expect(resolvePrinted('Burke', 'H', '2025-04-15', MAP)).toEqual({ ok: true, label: 'Frier' });
    expect(resolvePrinted('Tilton', 'H', '2025-04-15', MAP)).toEqual({ ok: true, label: 'Tilton' });
    expect(resolvePrinted('Tilton', 'H', '2026-02-11', MAP)).toEqual({ ok: false, why: 'not_seated' });
    expect(resolvePrinted('Tilton', 'S', '2026-02-11', MAP)).toEqual({ ok: true, label: 'Tilton' });
    expect(resolvePrinted('G.Nelson', 'H', '2025-04-15', MAP)).toEqual({ ok: false, why: 'not_seated' });
    expect(resolvePrinted('Clair', 'H', '2026-02-11', MAP)).toEqual({ ok: false, why: 'unknown_label' });
  });
});

describe('parseAkLabelMap', () => {
  it('reads an unheld member as a label with no person, and refuses a bad row', () => {
    expect(MAP.find((r) => r.label === 'Shower')).toMatchObject({ openstatesPersonId: null, seatTo: '2025-11-28' });
    expect(MAP.find((r) => r.label === 'Frier')!.alsoPrinted).toEqual(['Burke']);
    expect(() => parseAkLabelMap(MAP_TSV.replace('ocd-person/a1', 'a1'))).toThrow(/ocd-person/);
    expect(() => parseAkLabelMap(MAP_TSV.replace('2025-01-21\t2025-11-28\t\thttps://www.akleg.gov/basis/Member', '2025-01-21\t2024-11-28\t\thttps://www.akleg.gov/basis/Member'))).toThrow(/seat_to before/);
  });
});

describe('buildAkJournalSupplement', () => {
  it('writes each roll call with its address, question, groups and outcome', () => {
    const { supplement, votes } = buildAkJournalSupplement([w('H-HB110-2026-02-11.html', win(...AM2, ...PASSAGE))], MAP, OPTS);
    expect(votes.map((v) => v.status)).toEqual(['ok', 'ok']);
    const rcs = supplement.bills['HB 110'];
    expect(rcs).toHaveLength(2);
    expect(rcs[0]).toEqual({
      url: 'https://www.akleg.gov/basis/Journal/Pages/34?Chamber=H&Bill=HB110&Page=01600#rc1', date: '2026-02-11',
      motion: 'Second Reading Amendment No. 2', question: 'House: Second Reading Amendment No. 2', chamber: 'H',
      yea: 3, nay: 2, absent: 1, passed: 0,
      groups: { Yea: ['Allard', 'D.Nelson', 'St. Clair'], Nay: ['Carrick', 'G.Nelson'], 'Absent or not voting': ['Frier'] },
    });
    expect(rcs[1]).toMatchObject({ url: 'https://www.akleg.gov/basis/Journal/Pages/34?Chamber=H&Bill=HB110&Page=01600#rc2', passed: 1, yea: 5 });
    expect(supplement).toMatchObject({ state: 'AK', session: '34', fetched_at: '2026-12-09' });
  });

  it('reads a roll call two overlapping windows both print once', () => {
    const { supplement, votes } = buildAkJournalSupplement([
      w('H-HB110-2026-02-11-p1600.html', win(...AM2, ...PASSAGE)),
      w('H-HB110-2026-02-11.html', win(...AM2)),
    ], MAP, OPTS);
    expect(votes).toHaveLength(2);
    expect(supplement.bills['HB 110']).toHaveLength(2);
  });

  it('refuses a list whose length is not its printed total (control: one name dropped)', () => {
    const dropped = AM2.map((l) => (l.startsWith('Nays:') ? 'Nays:  Carrick' : l));
    const { supplement, votes } = buildAkJournalSupplement([w('x.html', win(...dropped))], MAP, OPTS);
    expect(votes[0]).toMatchObject({ status: 'list_length', detail: 'Nays printed 2 listed 1' });
    expect(supplement.bills).toEqual({});
  });

  it('refuses a name it cannot read as one seated member, a name listed twice, another bill and no outcome', () => {
    const run = (lines: string[], bill = 'HB110') => buildAkJournalSupplement([{ ...w('x.html', win(...lines)), bill }], MAP, OPTS).votes[0];
    expect(run(AM2.map((l) => l.replace('Nays:  Carrick, G.Nelson', 'Nays:  Carrick, Nelson')))).toMatchObject({ status: 'ambiguous_label', detail: 'Nelson' });
    expect(run(AM2.map((l) => l.replace('Nays:  Carrick, G.Nelson', 'Nays:  Carrick, Kopp')))).toMatchObject({ status: 'unknown_label', detail: 'Kopp' });
    expect(run(AM2.map((l) => l.replace('Nays:  Carrick, G.Nelson', 'Nays:  Carrick, Allard')))).toMatchObject({ status: 'twice', detail: 'Allard' });
    expect(run(AM2, 'HB111')).toMatchObject({ status: 'other_bill', detail: 'HB 110' });
    expect(run(AM2.map((l) => (l.startsWith('And so') ? 'The Speaker spoke.' : l)))).toMatchObject({ status: 'no_outcome' });
  });

  it('keeps a roll call whose caption names no bill (a motion to adjourn) as pair-only, under the window\'s bill', () => {
    const lines = AM2.map((l) => (l.startsWith('<a name') ? 'Adjourn to 10:30 a.m., April 14' : l)).filter((l) => l !== 'Second Reading' && l !== 'Amendment No. 2');
    const { supplement, votes } = buildAkJournalSupplement([w('x.html', win(...lines))], MAP, OPTS);
    expect(votes[0]).toMatchObject({ status: 'pair_only', caption: 'Adjourn to 10:30 a.m., April 14' });
    expect(supplement.bills.HB110[0]).toMatchObject({ pairOnly: true, question: 'House: Adjourn to 10:30 a.m., April 14', yea: 3 });
    expect(buildAkJournalSupplement([w('x.html', win(...AM2))], MAP, OPTS).supplement.bills['HB 110'][0].pairOnly).toBeUndefined();
  });

  it('reads 2025 names: plain "Nelson" as David Nelson and "Burke" as Rep. Frier', () => {
    const lines = [
      hdr('2025-04-15', 'House', 765), `${bill('HB 110')} am`, 'Second Reading', 'Amendment No. 2', '',
      '<B>YEAS:  3   NAYS:  1   EXCUSED:  1   ABSENT:  0 </B>', '', 'Yeas:  Allard, Nelson, Tilton', '', 'Nays:  Carrick', '',
      'Excused:  Burke', '', 'And so, Amendment No. 2 was not adopted.',
    ];
    const { supplement, votes } = buildAkJournalSupplement([w('x.html', win(...lines), '2025-04-15')], MAP, OPTS);
    expect(votes[0].status).toBe('ok');
    expect(supplement.bills['HB 110'][0].groups).toEqual({ Yea: ['Allard', 'D.Nelson', 'Tilton'], Nay: ['Carrick'], 'Absent or not voting': ['Frier'] });
    // Control for the seat-date rule: with Garret Nelson seated from the start, "Nelson" cannot be read.
    const both = parseAkLabelMap(MAP_TSV.replace('Garret Nelson\t29\t2025-12-30', 'Garret Nelson\t29\t2025-01-21'));
    expect(buildAkJournalSupplement([w('x.html', win(...lines), '2025-04-15')], both, OPTS).votes[0]).toMatchObject({ status: 'ambiguous_label', detail: 'Nelson' });
  });
});

describe('buildAkJournalLabels', () => {
  it('links each mapped label as a hand-checked override and leaves an unheld member unlinked', () => {
    const sp = {
      state: 'AK', session: '34', source: 'x', fetched_at: '2026-12-09',
      bills: { 'HB 69': [{ url: 'u', date: '2025-04-11', motion: 'm', question: 'q', chamber: 'S', yea: 1, nay: 0, absent: 1, passed: 1, groups: { Yea: ['Tilton'], Nay: [], 'Absent or not voting': ['Shower'] } }] },
    };
    const lf = buildAkJournalLabels(sp, MAP, { supplementSha256: 'a', nameOverridesSha256: 'b', extract: 'e' });
    expect(lf.labels).toEqual([
      { chamber: 'S', label: 'Shower', person_id: null, person_name: null, kind: null, seated: null, roster_agrees: null, override_key: 'AK:34:S:Shower', votes: 1, shared_person: [] },
      { chamber: 'S', label: 'Tilton', person_id: 'ocd-person/t1', person_name: 'Cathy Tilton', kind: 'override', seated: true, roster_agrees: true, override_key: 'AK:34:S:Tilton', votes: 1, shared_person: [] },
    ]);
  });
});
