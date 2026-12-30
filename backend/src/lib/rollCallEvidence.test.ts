import { describe, expect, it } from 'vitest';
import { formatRollCallLine, houseRollCallIsFor, houseRollCallTotals, houseRollCallLineFor, isRollCallXmlUrl, parseRollCallLine, verifyRollCallLine } from './rollCallEvidence.js';
import { lastNameOf } from './researchVerifier.js';
import { verifyEvidence, type EvidenceRow, type StanceRow } from './researchVerifier.js';

const URL = 'https://clerk.house.gov/evs/2024/roll345.xml';
// Shaped like the clerk's XML, whitespace collapsed as the fetcher returns it.
const XML = `<?xml version="1.0" encoding="utf-8"?> <rollcall-vote> <vote-metadata> <majority>R</majority>
<congress>118</congress> <rollcall-num>345</rollcall-num> <legis-num>H R 8281</legis-num>
<vote-question>On Passage</vote-question> <action-date>10-Jul-2024</action-date> </vote-metadata> <vote-data>
<recorded-vote> <legislator name-id="G000558" sort-field="Guthrie" unaccented-name="Guthrie" party="R" state="KY" role="legislator">Guthrie</legislator> <vote>Aye</vote> </recorded-vote>
<recorded-vote> <legislator name-id="J000032" sort-field="Jackson (IL)" unaccented-name="Jackson (IL)" party="D" state="IL" role="legislator">Jackson (IL)</legislator> <vote>No</vote> </recorded-vote>
<recorded-vote> <legislator name-id="J000304" sort-field="Jackson (TX)" unaccented-name="Jackson (TX)" party="R" state="TX" role="legislator">Jackson (TX)</legislator> <vote>Aye</vote> </recorded-vote>
</vote-data> </rollcall-vote>`;
const LINE = 'House roll call 345 (2024), H R 8281, On Passage: Guthrie (KY) voted Aye.';

describe('rollCallEvidence', () => {
  it('formats and parses the canonical line, which prints no party', () => {
    const l = parseRollCallLine(LINE)!;
    expect(l).toEqual({ rollNum: 345, year: 2024, legisNum: 'H R 8281', question: 'On Passage', surname: 'Guthrie', state: 'KY', vote: 'Aye' });
    expect(formatRollCallLine(l)).toBe(LINE);
    expect(LINE).not.toMatch(/\b(Republican|Democratic|Independent)\b|\((R|D|I)\)|\bparty\b/i);
  });
  it('recognises House roll-call XML URLs only', () => {
    expect(isRollCallXmlUrl(URL)).toBe(true);
    expect(isRollCallXmlUrl('https://clerk.house.gov/evs/2024/roll345')).toBe(false);
    expect(isRollCallXmlUrl('https://www.govinfo.gov/content/pkg/BILLS-118hr8281eh/html/BILLS-118hr8281eh.htm')).toBe(false);
  });
  it('verifies a line that matches the record field by field', () => {
    expect(verifyRollCallLine(LINE, URL, XML, 'Guthrie').verdict).toBe('verified');
  });
  it('tells two members with one surname apart by state', () => {
    const tx = 'House roll call 345 (2024), H R 8281, On Passage: Jackson (TX) voted Aye.';
    expect(verifyRollCallLine(tx, URL, XML, 'Jackson').verdict).toBe('verified');
    expect(verifyRollCallLine(tx.replace('(TX)', '(IL)'), URL, XML, 'Jackson').verdict).toBe('snippet_not_found');
  });
  it('refuses a wrong vote, bill, question, roll number or year', () => {
    for (const bad of [
      LINE.replace('voted Aye', 'voted No'),
      LINE.replace('H R 8281', 'H R 22'),
      LINE.replace('On Passage', 'On Motion to Recommit'),
      LINE.replace('roll call 345', 'roll call 346'),
      LINE.replace('(2024)', '(2025)'),
    ]) expect(verifyRollCallLine(bad, URL, XML, 'Guthrie').verdict).toBe('snippet_not_found');
  });
  it('matches a roll name the clerk prints with a first name or initial', () => {
    const xml = XML.replace('</vote-data>', '<recorded-vote> <legislator name-id="G000581" sort-field="Gonzalez, Vicente" unaccented-name="Gonzalez, Vicente" party="D" state="TX" role="legislator">Gonzalez, Vicente</legislator> <vote>Aye</vote> </recorded-vote> <recorded-vote> <legislator name-id="G000594" sort-field="Gonzales, Tony" unaccented-name="Gonzales, Tony" party="R" state="TX" role="legislator">Gonzalez, T.</legislator> <vote>No</vote> </recorded-vote> </vote-data>');
    const v = 'House roll call 345 (2024), H R 8281, On Passage: Gonzalez, Vicente (TX) voted Aye.';
    expect(verifyRollCallLine(v, URL, xml, 'Gonzalez', 'Vicente Gonzalez').verdict).toBe('verified');
    expect(verifyRollCallLine(v, URL, xml, 'Gonzalez', 'Tony Gonzalez').verdict).toBe('name_not_present');
    const t = 'House roll call 345 (2024), H R 8281, On Passage: Gonzalez, T. (TX) voted No.';
    expect(verifyRollCallLine(t, URL, xml, 'Gonzalez', 'Tony Gonzalez').verdict).toBe('verified');
    expect(verifyRollCallLine(t, URL, xml, 'Gonzalez', 'Vicente Gonzalez').verdict).toBe('name_not_present');
  });
  it('matches a roll name with an initial before the first name the member goes by', () => {
    const xml = XML.replace('</vote-data>', '<recorded-vote> <legislator name-id="F000472" sort-field="Franklin, C. Scott" unaccented-name="Franklin, C. Scott" party="R" state="FL" role="legislator">Franklin, C. Scott</legislator> <vote>Aye</vote> </recorded-vote> </vote-data>');
    const l = 'House roll call 345 (2024), H R 8281, On Passage: Franklin, C. Scott (FL) voted Aye.';
    expect(verifyRollCallLine(l, URL, xml, 'Franklin', 'Scott Franklin').verdict).toBe('verified');
    expect(verifyRollCallLine(l, URL, xml, 'Franklin', 'Lois Franklin').verdict).toBe('name_not_present');
    expect(verifyRollCallLine(l, URL, xml, 'Franklin', 'Scottie Franklin').verdict).toBe('name_not_present');
    expect(verifyRollCallLine(l.replace('Aye', 'No'), URL, xml, 'Franklin', 'Scott Franklin').verdict).toBe('snippet_not_found');
  });
  it('matches a roll name with the first name and a middle initial', () => {
    const xml = XML.replace('</vote-data>', '<recorded-vote> <legislator name-id="B001296" sort-field="Boyle, Brendan F." unaccented-name="Boyle, Brendan F." party="D" state="PA" role="legislator">Boyle, Brendan F.</legislator> <vote>No</vote> </recorded-vote> </vote-data>');
    const l = 'House roll call 345 (2024), H R 8281, On Passage: Boyle, Brendan F. (PA) voted No.';
    expect(verifyRollCallLine(l, URL, xml, 'Boyle', 'Brendan F. Boyle').verdict).toBe('verified');
    expect(verifyRollCallLine(l, URL, xml, 'Boyle', 'Brenda Boyle').verdict).toBe('name_not_present');
    expect(verifyRollCallLine(l.replace('No.', 'Aye.'), URL, xml, 'Boyle', 'Brendan F. Boyle').verdict).toBe('snippet_not_found');
  });
  it('matches a two-word surname the clerk prints whole', () => {
    const xml = XML.replace('</vote-data>', '<recorded-vote> <legislator name-id="L000273" sort-field="Leger Fernandez" unaccented-name="Leger Fernandez" party="D" state="NM" role="legislator">Leger Fernandez</legislator> <vote>No</vote> </recorded-vote> </vote-data>');
    const v = 'House roll call 345 (2024), H R 8281, On Passage: Leger Fernandez (NM) voted No.';
    expect(verifyRollCallLine(v, URL, xml, 'Fernandez', 'Teresa Leger Fernandez').verdict).toBe('verified');
    expect(verifyRollCallLine(v, URL, xml, 'Fernandez', 'Maria Fernandez').verdict).toBe('name_not_present');
    expect(verifyRollCallLine(v, URL, xml, 'Fernandez').verdict).toBe('name_not_present');
  });
  it('takes the last name before a suffix', () => {
    expect(lastNameOf('Frank Pallone, Jr.')).toBe('Pallone');
    expect(lastNameOf('Nicholas J. Begich III')).toBe('Begich');
    expect(lastNameOf('Marshall Davis Sr.')).toBe('Davis');
    expect(lastNameOf('Brett Guthrie')).toBe('Guthrie');
    expect(lastNameOf('Jr.')).toBe('Jr.');
  });
  it('takes the last name before a degree set off by a comma', () => {
    expect(lastNameOf('Timothy Reeder, MD')).toBe('Reeder');
    expect(lastNameOf('Frances Jackson, PhD')).toBe('Jackson');
    expect(lastNameOf('Grant L. Campbell, M.D.')).toBe('Campbell');
    expect(lastNameOf('A. Reece Pyrtle, Jr.')).toBe('Pyrtle');
    // Without the comma a final word is the surname, whatever it spells.
    expect(lastNameOf('Ana Do')).toBe('Do');
  });
  it("refuses a line about someone else's surname", () => {
    expect(verifyRollCallLine(LINE, URL, XML, 'Barr').verdict).toBe('name_not_present');
  });
  it('verifyEvidence verifies the line on the roll-call page and publishes the line itself', async () => {
    const stance: StanceRow = { full_name: 'Brett Guthrie', politician_id: 'p1', topic_key: 'voting-rights', value: 5,
      reasoning: 'Yea on H.R. 8281 (2024).', source_urls: [URL], evidence_type: 'record' };
    const ev: EvidenceRow = { full_name: 'Brett Guthrie', topic_key: 'voting-rights', source_url: URL, snippet: LINE, snippet_index: 1 };
    const r = await verifyEvidence({
      stanceRows: [stance], evidenceRows: [ev], threshold: 1,
      fetcher: async () => ({ ok: true, text: XML }),
      politicianNames: { 'Brett Guthrie': { fullName: 'Brett Guthrie', lastName: 'Guthrie' } },
    });
    expect(r.pushable).toHaveLength(1);
    expect(r.pushable[0].verifiedSources[0].snippets[0].matchedSpan).toBe(LINE);
  });
});

describe('houseRollCallLineFor', () => {
  it('builds the line for a member by bioguide, and the verifier accepts it', () => {
    const line = houseRollCallLineFor(XML, URL, 'J000304')!;
    expect(line).toContain('Jackson (TX) voted Aye.');
    expect(verifyRollCallLine(line, URL, XML, 'Jackson').verdict).toBe('verified');
  });
  it('picks the other Jackson by bioguide, and the verifier accepts it', () => {
    const line = houseRollCallLineFor(XML, URL, 'J000032')!;
    expect(line).toContain('Jackson (IL) voted No.');
    expect(verifyRollCallLine(line, URL, XML, 'Jackson').verdict).toBe('verified');
  });
  it('returns null when the question cannot be carried by the line format', () => {
    const xml = XML.replace('<vote-question>On Passage</vote-question>', '<vote-question>On Motion: Recommit</vote-question>');
    expect(houseRollCallLineFor(xml, URL, 'J000304')).toBeNull();
  });
  it('never prints a party', () => {
    expect(houseRollCallLineFor(XML, URL, 'G000558')).not.toMatch(/\bparty\b|\(R\)|\(D\)/);
  });
  it('returns null for a member not on the roll call', () => {
    expect(houseRollCallLineFor(XML, URL, 'X000000')).toBeNull();
  });
});

describe('houseRollCallIsFor', () => {
  it('accepts the XML of the matched bill and roll number, spaces aside', () => {
    expect(houseRollCallIsFor(XML, 'HR 8281', 345)).toBe(true);
    const hjres = XML.replace('<legis-num>H R 8281</legis-num>', '<legis-num>H J RES 44</legis-num>');
    expect(houseRollCallIsFor(hjres, 'HJRES 44', 345)).toBe(true);
  });
  it('refuses an XML whose bill differs from the matched roll call', () => {
    expect(houseRollCallIsFor(XML, 'HR 8282', 345)).toBe(false);
    expect(houseRollCallIsFor(XML, 'HJRES 8281', 345)).toBe(false);
  });
  it('refuses an XML whose roll number differs from the matched roll call', () => {
    expect(houseRollCallIsFor(XML, 'HR 8281', 346)).toBe(false);
  });
  it('refuses an XML with no bill or no roll number', () => {
    expect(houseRollCallIsFor(XML.replace('<legis-num>H R 8281</legis-num>', ''), 'HR 8281', 345)).toBe(false);
    expect(houseRollCallIsFor(XML.replace('<rollcall-num>345</rollcall-num>', ''), 'HR 8281', 345)).toBe(false);
  });
});

describe('houseRollCallTotals', () => {
  const xml = `<rollcall-vote><vote-metadata><rollcall-num>525</rollcall-num><action-date>11-Sep-2019</action-date><vote-totals>
    <totals-by-party><party>X</party><yea-total>12</yea-total><nay-total>183</nay-total></totals-by-party>
    <totals-by-vote><total-stub>Totals</total-stub><yea-total>238</yea-total><nay-total>189</nay-total><present-total>0</present-total></totals-by-vote>
    </vote-totals></vote-metadata></rollcall-vote>`;
  it('reads the date and the whole House totals, never one group\'s', () => {
    expect(houseRollCallTotals(xml)).toEqual({ date: '2019-09-11', yes: 238, no: 189 });
  });
  it('is null when the date or the totals are missing', () => {
    expect(houseRollCallTotals(xml.replace('11-Sep-2019', ''))).toBeNull();
    expect(houseRollCallTotals(xml.replace(/<totals-by-vote>[\s\S]*<\/totals-by-vote>/, ''))).toBeNull();
  });
});
