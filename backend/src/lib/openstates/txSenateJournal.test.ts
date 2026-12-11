import { describe, expect, it } from 'vitest';
import {
  buildTxSenateLabels, buildTxSenateSupplement, parseLabelMap, parseTxSenateJournalDay, questionFor, type JournalDay,
} from './txSenateJournal.js';

// The Texas Senate Journal's HTML (journals.senate.texas.gov/SJRNL/<leg>/HTML/<file>.HTM): one <div class="textpara">
// per paragraph; a section heading is centred and wholly bold; bill references in the text are bold.
const P = (t: string) => `<div class="textpara" style="text-indent:2em;line-height:120%;text-align:justify;padding-left:0em;padding-right:0em">${t}</div><br>`;
const H = (t: string) => `<div class="textpara" style="text-indent:0em;line-height:120%;text-align:center;padding-left:0em;padding-right:0em"><b>${t}</b></div><br>`;
const C = (t: string) => `<div class="textpara" style="text-indent:0em;line-height:120%;text-align:center;padding-left:0em;padding-right:0em">${t}</div><br>`;
const page = (title: string, ...paras: string[]) =>
  `<html><head><title xmlns="">${title}</title></head><body><div class="container" xmlns="">${paras.join('\n')}</div></body></html>`;
const TITLE = 'Tuesday, April 18, 2017 - 41st Day';
const ROSTER = ['Ames', 'Burr', 'Cole', 'Diaz', 'Taylor of Collin'];

describe('parseTxSenateJournalDay', () => {
  it('reads the date from the title, each record vote with its lists, and its bill from the section heading', () => {
    const day = parseTxSenateJournalDay(page(TITLE,
      H('SENATE BILL 1345 ON THIRD READING'),
      P('Senator Watson moved that Senate Rule 7.18 and the Constitutional Rule requiring bills to be read on three several days be suspended and that <b>SB&nbsp;1345</b> be placed on its third reading and final passage.'),
      P('The motion prevailed by the following vote:&nbsp;&nbsp;Yeas&nbsp;3, Nays&nbsp;1.'),
      P('Nays:&nbsp;&nbsp;Cole.'),
      P('Absent-excused:&nbsp;&nbsp;Taylor of Collin.'),
      P('The bill was read third time and was passed by the following vote:&nbsp;&nbsp;Yeas&nbsp;3, Nays&nbsp;1.  (Same as previous roll call)'),
    ), '85RSJ04-18-F.HTM');
    expect(day.date).toBe('2017-04-18');
    expect(day.votes).toHaveLength(2);
    const [a, b] = day.votes;
    expect(a).toMatchObject({ seq: 1, bill: 'SB 1345', billFrom: 'context', yea: 3, nay: 1, pnv: null, sameAsPrevious: false });
    expect(a.lists).toEqual({ Nays: ['Cole'], 'Absent-excused': ['Taylor of Collin'] });
    expect(a.motion).toMatch(/three several days be suspended/);
    expect(b).toMatchObject({ seq: 2, bill: 'SB 1345', billFrom: 'section', yea: 3, nay: 1, sameAsPrevious: true });
    expect(b.lists).toEqual({});
  });

  it('takes the motion from the nearest paragraph that moves it, past the bill caption printed after it', () => {
    const day = parseTxSenateJournalDay(page(TITLE,
      H('SENATE BILL 10 ON SECOND READING'),
      P('Senator Ames moved to suspend the regular order of business to take up for consideration <b>SB&nbsp;10</b> at this time on its second reading:'),
      P('<b>SB 10</b>, Relating to reporting requirements.'),
      P('The motion prevailed by the following vote:&nbsp;&nbsp;Yeas&nbsp;5, Nays&nbsp;0.'),
    ), 'x.HTM');
    expect(day.votes[0].motion).toMatch(/^Senator Ames moved to suspend the regular order of business/);
    expect(questionFor(day.votes[0].sentence, day.votes[0].motion).question).toBe('Senate: Rules suspended-Regular order of business');
  });

  it('is not a record vote: a viva voce vote with "deemed" exceptions', () => {
    const day = parseTxSenateJournalDay(page(TITLE,
      H('SENATE BILL 1345 ON SECOND READING'),
      P('The bill was read second time and was passed to engrossment by a viva voce vote.'),
      P('All Members are deemed to have voted "Yea" on the passage to engrossment except as follows:'),
      P('Nays:&nbsp;&nbsp;Hall.'),
    ), 'x.HTM');
    expect(day.votes).toHaveLength(0);
  });

  it('reads a Present-not voting count in the tally', () => {
    const day = parseTxSenateJournalDay(page(TITLE,
      H('HOUSE BILL 7 ON THIRD READING'),
      P('The bill was read third time and was passed by the following vote:&nbsp;&nbsp;Yeas&nbsp;3, Nays&nbsp;0, Present-not voting&nbsp;1.'),
      P('Present-not voting:&nbsp;&nbsp;Diaz.'),
    ), 'x.HTM');
    expect(day.votes[0]).toMatchObject({ bill: 'HB 7', yea: 3, nay: 0, pnv: 1 });
    expect(day.votes[0].lists).toEqual({ 'Present-not voting': ['Diaz'] });
  });

  it('keeps the section bill across a chair note and statutory headings (centred, not bold)', () => {
    const day = parseTxSenateJournalDay(page(TITLE,
      H('COMMITTEE SUBSTITUTE HOUSE BILL 4 ON SECOND READING'),
      H('(Senator Hughes in Chair)'),
      C('SUBCHAPTER C. CAUSE OF ACTION'),
      C('A BILL TO BE ENTITLED'),
      P('The bill was read second time and was passed to third reading by the following vote:&nbsp;&nbsp;Yeas&nbsp;5, Nays&nbsp;0.'),
    ), 'x.HTM');
    expect(day.votes[0]).toMatchObject({ bill: 'HB 4', billFrom: 'section', heading: 'COMMITTEE SUBSTITUTE HOUSE BILL 4 ON SECOND READING' });
  });

  it('takes the bill named in the vote context under a heading that names none, and refuses a vote that names no bill or several', () => {
    const day = parseTxSenateJournalDay(page(TITLE,
      H('POINT OF ORDER WITHDRAWN'),
      P('The amendment to <b>CSSB&nbsp;4</b> was read and was adopted by the following vote:&nbsp;&nbsp;Yeas&nbsp;5, Nays&nbsp;0.'),
      H('NOMINEES CONFIRMED'),
      P('The following nominees, as reported by the Committee on Nominations, were confirmed by the following vote:&nbsp;&nbsp;Yeas&nbsp;5, Nays&nbsp;0.'),
      H('SENATE BILL 810 WITH HOUSE AMENDMENTS'),
      P('Senator Ames moved to suspend Senate Rule 12.03 so that <b>SB&nbsp;810</b> and <b>SB&nbsp;1784</b> may be considered.'),
      P('The motion prevailed by the following vote:&nbsp;&nbsp;Yeas&nbsp;5, Nays&nbsp;0.'),
    ), 'x.HTM');
    expect(day.votes.map((v) => [v.bill, v.billFrom, v.refusal])).toEqual([
      ['SB 4', 'context', null],
      [null, null, 'no_bill'],
      [null, null, 'several_bills'],
    ]);
  });

  it('refuses a vote whose context names one bill and whose section heading names another', () => {
    const day = parseTxSenateJournalDay(page(TITLE,
      H('SENATE BILL 1 ON THIRD READING'),
      P('The amendment to <b>SB&nbsp;2</b> was read and was adopted by the following vote:&nbsp;&nbsp;Yeas&nbsp;5, Nays&nbsp;0.'),
    ), 'x.HTM');
    expect(day.votes[0]).toMatchObject({ bill: null, refusal: 'bill_conflict' });
  });

  it('starts a new context after each vote: an earlier vote\'s bill reference does not carry over', () => {
    const day = parseTxSenateJournalDay(page(TITLE,
      H('SENATE RULE 5.14 SUSPENDED'),
      P('The amendment to <b>SB&nbsp;2</b> was read and was adopted by the following vote:&nbsp;&nbsp;Yeas&nbsp;5, Nays&nbsp;0.'),
      P('The motion prevailed by the following vote:&nbsp;&nbsp;Yeas&nbsp;5, Nays&nbsp;0.'),
    ), 'x.HTM');
    expect(day.votes.map((v) => v.refusal)).toEqual([null, 'no_bill']);
  });

  it('throws on a page with no dated title', () => {
    expect(() => parseTxSenateJournalDay('<html><body></body></html>', 'x.HTM')).toThrow(/title/);
  });
});

describe('questionFor', () => {
  it('names the usual motions as LegiScan does, prefixed with the chamber, and reads the outcome', () => {
    expect(questionFor('The motion prevailed', 'Senator W moved that Senate Rule 7.18 and the Constitutional Rule requiring bills to be read on three several days be suspended')).toEqual({ question: 'Senate: Three day rule suspended', passed: 1 });
    expect(questionFor('The motion was lost', 'Senator W moved that Senate Rule 7.18 and the Constitutional Rule requiring bills to be read on three several days be suspended')).toEqual({ question: 'Senate: Motion to suspend three day rule fails', passed: 0 });
    expect(questionFor('The bill was read third time and was passed', '')).toEqual({ question: 'Senate: Read 3rd time and passed', passed: 1 });
    expect(questionFor('The motion to suspend the regular order of business prevailed', '')).toEqual({ question: 'Senate: Rules suspended-Regular order of business', passed: 1 });
    expect(questionFor('The amendment to CSSB 4 was read and failed of adoption', '')).toEqual({ question: 'Senate: The amendment to CSSB 4 was read and failed of adoption', passed: 0 });
    expect(questionFor('On motion of Senator Perry, Floor Amendment No. 5 was tabled', '')).toEqual({ question: 'Senate: On motion of Senator Perry, Floor Amendment No. 5 was tabled', passed: 1 });
  });
});

const day = (votes: Array<Partial<JournalDay['votes'][number]>>, file = '85RSJ04-18-F.HTM'): JournalDay => ({
  file, date: '2017-04-18',
  votes: votes.map((v, i) => ({
    seq: i + 1, heading: 'SENATE BILL 1 ON THIRD READING', bill: 'SB 1', billFrom: 'section', refusal: null, sentence: 'The bill was read third time and was passed',
    motion: '', yea: 0, nay: 0, pnv: null, lists: {}, sameAsPrevious: false, ...v,
  })),
});

describe('buildTxSenateSupplement', () => {
  const base = 'https://journals.senate.texas.gov/SJRNL/85R/HTML/';
  it('keeps two senators of one surname apart by the initial the journal prints (89R "A. Hinojosa" and "J. Hinojosa")', () => {
    // 89RSJ04-28-F.HTM #rv67 (SB 1395 amendment): J. Hinojosa yea, A. Hinojosa nay. Keyed on the surname, the two would merge.
    const roster = ['A. Hinojosa', 'Ames', 'Burr', 'J. Hinojosa'];
    const r = buildTxSenateSupplement([day([{ yea: 3, nay: 1, lists: { Nays: ['A. Hinojosa'] } }])], { roster, state: 'TX', session: '89', baseUrl: base, fetchedAt: 'x' });
    expect(r.supplement.bills['SB 1'][0].groups).toEqual({ Yea: ['Ames', 'Burr', 'J. Hinojosa'], Nay: ['A. Hinojosa'], 'Absent or not voting': [] });
    const p = parseTxSenateJournalDay(page(TITLE, H('SENATE BILL 1 ON THIRD READING'),
      P('The bill was read third time and was passed by the following vote:&nbsp;&nbsp;Yeas&nbsp;3, Nays&nbsp;1.'), P('Nays:&nbsp;&nbsp;A. Hinojosa.')), 'x.HTM');
    expect(p.votes[0].lists).toEqual({ Nays: ['A. Hinojosa'] });
  });

  it('infers the ayes (roster less nays, absentees and present-not-voting) and checks them against the printed tally', () => {
    const r = buildTxSenateSupplement([day([{ yea: 3, nay: 1, lists: { Nays: ['Cole'], 'Absent-excused': ['Taylor of Collin'] } }])], { roster: ROSTER, state: 'TX', session: '85', baseUrl: base, fetchedAt: '2026-12-09' });
    const rc = r.supplement.bills['SB 1'][0];
    expect(rc).toMatchObject({ url: `${base}85RSJ04-18-F.HTM#rv1`, date: '2017-04-18', chamber: 'S', yea: 3, nay: 1, absent: 1, passed: 1, question: 'Senate: Read 3rd time and passed' });
    expect(rc.groups).toEqual({ Yea: ['Ames', 'Burr', 'Diaz'], Nay: ['Cole'], 'Absent or not voting': ['Taylor of Collin'] });
    expect(r.votes[0]).toMatchObject({ how: 'inferred', status: 'ok' });
  });

  it('refuses an inferred vote whose ayes do not equal the printed yeas (a member the journal does not list)', () => {
    const r = buildTxSenateSupplement([day([{ yea: 3, nay: 1, lists: { Nays: ['Cole'] } }])], { roster: ROSTER, state: 'TX', session: '85', baseUrl: base, fetchedAt: 'x' });
    expect(r.supplement.bills).toEqual({});
    expect(r.votes[0]).toMatchObject({ status: 'totals', how: 'inferred' });
  });

  it('uses a printed Yeas list as it stands, and checks it too', () => {
    const ok = buildTxSenateSupplement([day([{ yea: 2, nay: 2, lists: { Yeas: ['Ames', 'Burr'], Nays: ['Cole', 'Diaz'], Absent: ['Taylor of Collin'] } }])], { roster: ROSTER, state: 'TX', session: '85', baseUrl: base, fetchedAt: 'x' });
    expect(ok.votes[0]).toMatchObject({ how: 'listed', status: 'ok' });
    expect(ok.supplement.bills['SB 1'][0].groups.Yea).toEqual(['Ames', 'Burr']);
    const bad = buildTxSenateSupplement([day([{ yea: 3, nay: 2, lists: { Yeas: ['Ames', 'Burr'], Nays: ['Cole', 'Diaz'] } }])], { roster: ROSTER, state: 'TX', session: '85', baseUrl: base, fetchedAt: 'x' });
    expect(bad.votes[0].status).toBe('totals');
  });

  it('refuses a label outside the roster, a member in two groups, and a present-not-voting count that differs', () => {
    const opts = { roster: ROSTER, state: 'TX', session: '85', baseUrl: base, fetchedAt: 'x' };
    expect(buildTxSenateSupplement([day([{ yea: 4, nay: 1, lists: { Nays: ['Zed'] } }])], opts).votes[0].status).toBe('unknown_label');
    expect(buildTxSenateSupplement([day([{ yea: 3, nay: 1, lists: { Nays: ['Cole'], Absent: ['Cole'] } }])], opts).votes[0].status).toBe('two_groups');
    expect(buildTxSenateSupplement([day([{ yea: 4, nay: 0, pnv: 2, lists: { 'Present-not voting': ['Diaz'] } }])], opts).votes[0].status).toBe('totals');
  });

  it('copies the previous record vote of the page for "(Same as previous roll call)", only when the tallies agree', () => {
    const opts = { roster: ROSTER, state: 'TX', session: '85', baseUrl: base, fetchedAt: 'x' };
    const prev = { yea: 4, nay: 1, lists: { Nays: ['Cole'] }, sentence: 'The motion prevailed', motion: 'requiring bills to be read on three several days be suspended' };
    const r = buildTxSenateSupplement([day([prev, { yea: 4, nay: 1, sameAsPrevious: true }])], opts);
    expect(r.votes.map((v) => [v.how, v.status])).toEqual([['inferred', 'ok'], ['same_as_previous', 'ok']]);
    expect(r.supplement.bills['SB 1'][1].groups.Nay).toEqual(['Cole']);
    expect(r.supplement.bills['SB 1'].map((x) => x.question)).toEqual(['Senate: Three day rule suspended', 'Senate: Read 3rd time and passed']);
    expect(buildTxSenateSupplement([day([prev, { yea: 3, nay: 2, sameAsPrevious: true }])], opts).votes[1].status).toBe('same_differs');
    expect(buildTxSenateSupplement([day([{ yea: 4, nay: 1, sameAsPrevious: true }])], opts).votes[0].status).toBe('no_previous');
    // the previous vote's bill refusal does not stop the copy of its member lists
    const r2 = buildTxSenateSupplement([day([{ ...prev, bill: null, billFrom: null, refusal: 'no_bill' }, { yea: 4, nay: 1, sameAsPrevious: true }])], opts);
    expect(r2.votes.map((v) => v.status)).toEqual(['no_bill', 'ok']);
  });

  it('lists a vote refused for its bill and keeps it out of the supplement', () => {
    const r = buildTxSenateSupplement([day([{ yea: 5, nay: 0, bill: null, billFrom: null, refusal: 'several_bills' }])], { roster: ROSTER, state: 'TX', session: '85', baseUrl: base, fetchedAt: 'x' });
    expect(r.supplement.bills).toEqual({});
    expect(r.votes[0].status).toBe('several_bills');
  });
});

describe('labels', () => {
  const tsv = [
    'state\tsession\tchamber\tlabel\topenstates_person_id\tname\tdistrict\tlrl_member_id\tofficial_url\tchecked_on',
    'TX\t85\tS\tAmes\tocd-person/a\tAnn Ames\t1\t11\thttps://lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID=11\t2026-12-09',
    'TX\t85\tS\tTaylor of Collin\tocd-person/t\tVan Taylor\t8\t5675\thttps://lrl.texas.gov/legeLeaders/members/memberDisplay.cfm?memberID=5675\t2026-12-09',
  ].join('\n');

  it('parses the hand-checked label map strictly', () => {
    expect(parseLabelMap(tsv)).toHaveLength(2);
    expect(() => parseLabelMap(tsv.replace('ocd-person/a', 'Ann'))).toThrow(/openstates_person_id/);
    expect(() => parseLabelMap(`${tsv}\n${tsv.split('\n')[1]}`)).toThrow(/twice/);
    expect(() => parseLabelMap(tsv.replace('https://lrl', 'http://lrl'))).toThrow(/https/);
  });

  it('writes one override label per printed label, counts its votes, and leaves an unmapped label unlinked', () => {
    const sup = buildTxSenateSupplement([day([{ yea: 3, nay: 1, lists: { Nays: ['Cole'], Absent: ['Taylor of Collin'] } }])], { roster: ROSTER, state: 'TX', session: '85', baseUrl: 'https://x/', fetchedAt: 'x' }).supplement;
    const labels = buildTxSenateLabels(sup, parseLabelMap(tsv), { supplementSha256: 's', nameOverridesSha256: 'n', extract: 'e' });
    expect(labels).toMatchObject({ state: 'TX', session: '85', supplement_sha256: 's', name_overrides_sha256: 'n' });
    const ames = labels.labels.find((l) => l.label === 'Ames')!;
    expect(ames).toMatchObject({ chamber: 'S', person_id: 'ocd-person/a', kind: 'override', seated: true, roster_agrees: true, override_key: 'TX:85:S:Ames', votes: 1, shared_person: [] });
    expect(labels.labels.find((l) => l.label === 'Cole')).toMatchObject({ person_id: null, kind: null, votes: 1 });
    expect(labels.labels.map((l) => l.label)).toEqual(['Ames', 'Burr', 'Cole', 'Diaz', 'Taylor of Collin']);
  });

  it('marks two labels that give one person as shared (the loader refuses both)', () => {
    const two = `${tsv}\nTX\t85\tS\tBurr\tocd-person/a\tAnn Ames\t1\t11\thttps://lrl.texas.gov/x\t2026-12-09`;
    const sup = buildTxSenateSupplement([day([{ yea: 3, nay: 1, lists: { Nays: ['Cole'], Absent: ['Taylor of Collin'] } }])], { roster: ROSTER, state: 'TX', session: '85', baseUrl: 'https://x/', fetchedAt: 'x' }).supplement;
    const labels = buildTxSenateLabels(sup, parseLabelMap(two), { supplementSha256: 's', nameOverridesSha256: 'n', extract: 'e' });
    expect(labels.labels.find((l) => l.label === 'Ames')!.shared_person).toEqual(['Burr']);
  });
});
