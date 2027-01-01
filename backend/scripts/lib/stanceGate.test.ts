import { describe, it, expect } from 'vitest';
import { checkStanceRow, checkBatch, toStanceRows, PARTY_NAMES, PARTY_NOUNS_ANY_CASE, GATE_CHECK_IDS,
  checkBlankExaminedFallback, canonicalUrl, extractInstrumentIdentifiers, canonicalizeInstrumentId, officialBillPageIdentifiers, PHOTO_PAGE_NOTE,
  type ResearchRow, type BundleTopic, type BundlePolitician } from './stanceGate.js';

const SNIP = 'Representative Jane Doe voted yes on HB 1001 in 2025 because she believes every '
  + 'Hoosier family deserves affordable coverage and lower prescription costs at the pharmacy counter today';
const topic = (topic_key: string, scope: Partial<BundleTopic>): BundleTopic => ({
  topic_id: `id-${topic_key}`, topic_key, topic_revision_id: `rev-${topic_key}`, question_number: 1,
  title: topic_key, question_text: '?', stances: [1, 2, 3, 4, 5].map((value) => ({ value, text: `rung ${value}` })),
  applies_federal: true, applies_state: true, applies_local: true, applies_judicial: false, applies_school: false, ...scope,
});
const HEALTH = topic('healthcare', { applies_local: false });
const RENT = topic('rent-regulation', { applies_federal: false, applies_state: false });
const JANE: BundlePolitician = { full_name: 'Jane Doe', politician_id: 'p1', level: 'state', race_id: 'r1' };
const good: ResearchRow = {
  full_name: 'Jane Doe', topic_key: 'healthcare', value: 2, evidence_type: 'record',
  reasoning: 'Voted YES on HB 1001 (2025), which expands the public option.', source_urls: ['https://a.gov/x'],
};
const ev = [{ full_name: 'Jane Doe', topic_key: 'healthcare', source_url: 'https://a.gov/x', snippet: SNIP, snippet_index: 0 }];
const ids = (row: ResearchRow, o: { topic?: BundleTopic | undefined; politician?: BundlePolitician | undefined; evidence?: typeof ev } = {}) =>
  checkStanceRow(row, {
    topic: 'topic' in o ? o.topic : HEALTH,
    politician: 'politician' in o ? o.politician : JANE,
    evidence: o.evidence ?? ev,
  }).map((f) => f.check_id).sort();

describe('checkStanceRow — clean rows', () => {
  it('passes a record row that names its instrument and backs its source with a snippet', () => {
    expect(ids(good)).toEqual([]);
  });
  it('sends a clean statement row to human review and flags nothing else', () => {
    expect(ids({ ...good, evidence_type: 'statement', reasoning: 'Said at the 2026 forum she backs a public option.' }))
      .toEqual(['statement-needs-review']);
  });
  it('does not gate an explicit insufficient-evidence row (value null)', () => {
    expect(ids({ ...good, value: null, source_urls: [] })).toEqual([]);
  });
});

describe('checkStanceRow — every planted defect is caught (positive controls)', () => {
  it.each([
    ['value-out-of-range', { value: 7 }],
    ['no-source', { source_urls: [] as string[] }],
    ['evidence-type-invalid', { evidence_type: 'vibes' }],
    ['record-no-instrument', { reasoning: 'She is a strong supporter of expanding coverage.' }],
    ['party-inference', { reasoning: 'Voted YES on HB 1001; as a Republican she follows the caucus.' }],
    ['reasoning-empty', { reasoning: '' }],
    ['ballotpedia-only', { source_urls: ['https://ballotpedia.org/Jane_Doe'] }],
    ['source-no-path', { source_urls: ['https://a.gov'] }],
    ['pointer-only-source', { source_urls: ['https://www.vote411.org/ballot/jane-doe'] }],
    ['instrument-not-cited', { reasoning: 'Voted YES on HB 1001 (2025) and also cited SB 42 in floor remarks.' }],
    ['quote-not-in-snippet', { reasoning: 'Voted YES on HB 1001 (2025), saying "this expands coverage for every single family in our state."' }],
  ])('%s', (want, patch) => {
    expect(ids({ ...good, ...patch })).toContain(want);
  });
  it('source-without-snippet', () => {
    expect(ids({ ...good, source_urls: ['https://a.gov/x', 'https://b.gov/y'] })).toEqual(['source-without-snippet']);
  });
  it('snippet-too-short', () => {
    expect(ids(good, { evidence: [{ ...ev[0], snippet: 'Jane Doe voted yes on HB 1001.' }] })).toEqual(['snippet-too-short']);
  });
  it('a page that is now only a photo: the exact note, on a blank, on the two ruled addresses only', () => {
    const url = 'https://prochoicecalifornia.org/endorsement/fiona-ma/';
    const blank: ResearchRow = { ...good, value: 0, evidence_type: 'blank', blank_reason: 'direction-only', reasoning: 'These words name no rung.', source_urls: [url] };
    const at = (row: ResearchRow, source_url: string, snippet: string) => ids({ ...row, source_urls: [source_url] }, { evidence: [{ ...ev[0], source_url, snippet }] });
    expect(at(blank, url, PHOTO_PAGE_NOTE)).toEqual([]);
    expect(at(blank, url, `${PHOTO_PAGE_NOTE}.`)).toContain('snippet-too-short');
    expect(at(blank, 'https://prochoicecalifornia.org/endorsement/other/', PHOTO_PAGE_NOTE)).toContain('snippet-too-short');
    expect(at(good, url, PHOTO_PAGE_NOTE)).toContain('snippet-too-short');
  });
  it('snippet-page-code: a snippet of page markup or of unreadable characters is not a passage', () => {
    // Hawaii hi-01 (2026-11-21): a bill text saved from Word was read raw, the placed quote was style code
    // ("mso-..."), and then text in the wrong character set. Both passed every check; a person saw them.
    const long = 'Jane Doe voted yes on HB 1001, the measure that requires a background check before every private sale of a firearm in the state, and said on the floor that she had backed the same rule in each of the last three sessions.';
    for (const bad of [
      `<p class=MsoNormal style='margin-left:.5in'>${long}</p>`,
      `mso-style-name:"Regular" mso-pagination:none ${long}`,
      `${long} font-family:"Courier New";text-indent:-.25in`,
      long.replace('requires', 'requires \uFFFD'),
    ]) expect(ids(good, { evidence: [{ ...ev[0], snippet: bad }] })).toEqual(['snippet-page-code']);
    // The words of a law may hold these marks without being page code.
    for (const fine of [long, `${long} A person under 21 (<21 years) may not; see s. 134-2 & 134-7; "font" is not a style.`,
      `[H.R. 625 Introduced in House (IH)] <DOC> 118th CONGRESS 1st Session H. R. 625 ${long}`])
      expect(ids(good, { evidence: [{ ...ev[0], snippet: fine }] })).toEqual([]);
  });
  it('a canonical roll-call line on a House roll-call XML is not held to the snippet length', () => {
    const url = 'https://clerk.house.gov/evs/2025/roll102.xml';
    const line = 'House roll call 102 (2025), H R 22, On Passage: Doe (IN) voted Yea.';
    const row = { ...good, reasoning: 'Voted YES on H.R. 22 (2025).', source_urls: [url] };
    expect(ids(row, { evidence: [{ ...ev[0], source_url: url, snippet: line }] })).toEqual([]);
    // The same short line on any other page is still too short.
    expect(ids(good, { evidence: [{ ...ev[0], snippet: line }] })).toContain('snippet-too-short');
  });
  describe('a saved official record line', () => {
    const url = 'https://legislature.idaho.gov/sessioninfo/2023/legislation/h1001/';
    const line = 'Official record ID 67th Legislature 1st Regular Session 2023 H1001 (House, 2023-03-07): "Doe" (Jane Doe, District 33A) voted Yea.';
    const at = (u: string, snippet: string) => ids({ ...good, source_urls: [u] }, { evidence: [{ ...ev[0], source_url: u, snippet }] });
    it('is checked field by field by the verifier, not by length', () => { expect(at(url, line)).toEqual([]); });
    it('is still held to the length on a site that is not official', () => {
      expect(at('https://example.com/votes/1', line)).toContain('snippet-too-short');
    });
    it('names the address as the fault when a canonical line sits on an http address, and only then', () => {
      const what = (u: string, snippet: string) => checkStanceRow({ ...good, source_urls: [u] },
        { topic: HEALTH, politician: JANE, evidence: [{ ...ev[0], source_url: u, snippet }] })
        .filter((f) => f.check_id === 'snippet-too-short').map((f) => f.what);
      expect(what(url.replace('https:', 'http:'), line)).toEqual([expect.stringContaining('must be https')]);
      expect(what(url, 'Jane Doe voted yes on HB 1001.')).toEqual([expect.not.stringContaining('must be https')]);
    });
    it("is checked by the verifier when it is a governor's signature", () => {
      const signed = 'Official record ID 2023 Regular Session H1001: Signed by the Governor on 2023-03-07.';
      expect(at(url, signed)).toEqual([]); expect(at('https://example.com/votes/1', signed)).toContain('snippet-too-short');
    });
    it('is still held to the length when it is not in the canonical form', () => {
      expect(at(url, line.replace('voted Yea', 'liked it'))).toContain('snippet-too-short');
    });
    it('names its bill for the reasoning, by its own bill field', () => {
      const short = line.replace('H1001', 'H179');
      const say = (n: string, l = short, u = url) => ids({ ...good, source_urls: [u], reasoning: `Voted YES on HB ${n} (2023).` },
        { evidence: [{ ...ev[0], source_url: u, snippet: l }] });
      expect(say('179')).toEqual([]);
      expect(say('17')).toContain('instrument-not-cited');
      expect(say('1790')).toContain('instrument-not-cited');
      expect(say('179', short, 'https://example.com/votes/1')).toContain('instrument-not-cited');
    });
    it('reads a voters\' petition by its number', () => {
      const mi = 'Official record MI 2025-2026 Regular Session IP1 (House, 2026-08-25): "Doe" (Jane Doe, District 1) voted Yea.';
      const u = 'https://www.legislature.mi.gov/documents/2025-2026/Journal/House/htm/2026-HJ-08-25-062.htm';
      const say = (reasoning: string) => ids({ ...good, source_urls: [u], reasoning }, { evidence: [{ ...ev[0], source_url: u, snippet: mi }] });
      expect(say('Voted for Initiative Petition 1 (2026).')).toEqual([]);
      expect(say('Voted for Initiative Petition 2 (2026).')).toContain('instrument-not-cited');
    });
    it('reads a Massachusetts docket number, and never a bare "HD 815", which is also a House district', () => {
      const ma = 'Official record MA 191st General Court HD815 (House): "Jane Doe" (Jane Doe, First Essex, District 1) is listed as a sponsor.';
      const u = 'https://malegislature.gov/Bills/191/HD815';
      const say = (reasoning: string) => ids({ ...good, source_urls: [u], reasoning }, { evidence: [{ ...ev[0], source_url: u, snippet: ma }] });
      expect(say('Sponsored House Docket No. 815 (2019).')).toEqual([]);
      expect(say('Sponsored House Docket No. 816 (2019).')).toContain('instrument-not-cited');
      expect(say('Sponsored Senate Docket No. 815 (2019).')).toContain('instrument-not-cited');
      expect(say('Represents HD 815 and backs it.')).toContain('record-no-instrument');
    });
  });
  it('a canonical LegiScan line on a LegiScan bill URL is not held to the snippet length', () => {
    const url = 'https://legiscan.com/IN/bill/HB1001/2025';
    const line = 'LegiScan IN 2025 Regular Session HB1001: Jane Doe is listed as a primary sponsor.';
    const row = { ...good, reasoning: 'Primary sponsor of HB 1001 (2025).', source_urls: [url] };
    expect(ids(row, { evidence: [{ ...ev[0], source_url: url, snippet: line }] })).toEqual([]);
    expect(ids(good, { evidence: [{ ...ev[0], snippet: line }] })).toContain('snippet-too-short');
  });
  it('a canonical Indiana roll-call line on an iga.in.gov roll-call PDF is not held to the snippet length', () => {
    const url = 'https://iga.in.gov/pdf-documents/124/2025/senate/bills/SB0010/rollcalls/SB0010.340_H.pdf';
    const line = 'Indiana House roll call 340 (2025), SB 10 - Culp - 3rd Reading: Doe voted Yea.';
    const row = { ...good, reasoning: 'Voted YES on SB 10 (2025).', source_urls: [url] };
    expect(ids(row, { evidence: [{ ...ev[0], source_url: url, snippet: line }] })).toEqual([]);
    expect(ids(good, { evidence: [{ ...ev[0], snippet: line }] })).toContain('snippet-too-short');
  });
  it('a canonical state roll-call line on le.utah.gov is not held to the snippet length', () => {
    const url = 'https://le.utah.gov/DynaBill/svotes.jsp?sessionid=2025GS&voteid=138&house=H';
    const line = 'Utah House roll call 138 (2025GS), HB 133 - 3rd Reading Final Passage (2025-02-04): Doe, J. voted Yea.';
    const row = { ...good, reasoning: 'Voted YES on HB 133 (2025).', source_urls: [url] };
    expect(ids(row, { evidence: [{ ...ev[0], source_url: url, snippet: line }] })).toEqual([]);
    // The same short line on any other page is still too short.
    expect(ids(good, { evidence: [{ ...ev[0], snippet: line }] })).toContain('snippet-too-short');
  });
  it('a canonical action-agenda line on a clerk action agenda is not held to the snippet length', () => {
    const url = 'https://broward.legistar1.com/broward/meetings/2022/10/1115_M_County_Commission_22-10-25_Action_Agenda.pdf';
    const line = 'Action agenda 2022-10-25, Ordinance No. 2022-41: Jane Doe was recorded Present and the vote was 7-0.';
    const row = { ...good, reasoning: 'Enacted Ordinance No. 2022-41 (2022).', source_urls: [url] };
    expect(ids(row, { evidence: [{ ...ev[0], source_url: url, snippet: line }] })).toEqual([]);
    // The same short line on any other page is still too short.
    expect(ids(good, { evidence: [{ ...ev[0], snippet: line }] })).toContain('snippet-too-short');
  });

  it('topic-not-in-season', () => {
    expect(ids({ ...good, topic_key: 'no-such-topic' }, { topic: undefined })).toEqual(['topic-not-in-season']);
  });
  it('topic-out-of-scope', () => {
    expect(ids({ ...good, topic_key: 'rent-regulation' }, { topic: RENT, evidence: [] })).toContain('topic-out-of-scope');
  });
  it('topic-out-of-scope at the school level: only an explicit school topic passes (CA_0256)', () => {
    const board: BundlePolitician = { ...JANE, level: 'school' };
    const EDU = topic('education-library-books', { applies_federal: false, applies_school: true });
    const VOUCHERS = topic('school-vouchers', { applies_local: false });
    expect(ids({ ...good, topic_key: 'education-library-books' }, { topic: EDU, politician: board, evidence: [] }))
      .not.toContain('topic-out-of-scope');
    expect(ids({ ...good, topic_key: 'school-vouchers' }, { topic: VOUCHERS, politician: board, evidence: [] }))
      .toContain('topic-out-of-scope');
    // A local-applicable topic with no school row is still out of scope for a school board.
    expect(ids({ ...good, topic_key: 'rent-regulation' }, { topic: RENT, politician: board, evidence: [] }))
      .toContain('topic-out-of-scope');
  });
  it('level-unknown is HIGH (I3): a community-college or mis-typed school board never reaches the queue', () => {
    const f = checkStanceRow(good, { topic: HEALTH, politician: { ...JANE, level: null }, evidence: ev });
    expect(f).toEqual([expect.objectContaining({ check_id: 'level-unknown', severity: 'high' })]);
  });
  it('unknown-politician', () => {
    expect(ids(good, { politician: undefined })).toContain('unknown-politician');
  });
});

// I1 (final review 2026-09-24): evidence.csv joins by (name, topic), not by URL, so it can carry a URL the
// row does not cite. Those URLs are flagged, and the pointer / Ballotpedia checks see them too.
describe('checkStanceRow — evidence URLs the row does not cite (I1)', () => {
  const stale = { ...ev[0], source_url: 'https://www.vote411.org/ballot/jane-doe', snippet_index: 1 };
  it('flags an evidence URL that is not one of the row sources, and a VOTE411 one as pointer-only', () => {
    const f = checkStanceRow(good, { topic: HEALTH, politician: JANE, evidence: [...ev, stale] });
    expect(f.map((x) => [x.check_id, x.severity])).toEqual(expect.arrayContaining([
      ['evidence-url-not-cited', 'high'], ['pointer-only-source', 'high'],
    ]));
  });
  it('flags ballotpedia-only when every EVIDENCE url is Ballotpedia even though the row cites a primary source', () => {
    const bp = { ...ev[0], source_url: 'https://ballotpedia.org/Jane_Doe' };
    expect(ids(good, { evidence: [bp] })).toEqual(expect.arrayContaining(['ballotpedia-only', 'evidence-url-not-cited']));
  });
  it('a quote or an instrument found only in an uncited snippet does not satisfy the citation checks', () => {
    const elsewhere = { ...ev[0], source_url: 'https://other.gov/z', snippet: `${SNIP} and SB 42 too` };
    const row = { ...good, reasoning: 'Voted YES on HB 1001 (2025) and SB 42.' };
    expect(ids(row, { evidence: [...ev, elsewhere] })).toEqual(expect.arrayContaining(['evidence-url-not-cited', 'instrument-not-cited']));
  });
  it('a clean row with only cited evidence gets neither finding', () => {
    expect(ids(good)).not.toContain('evidence-url-not-cited');
  });
});

describe('refusals still refuse', () => {
  it('lower-case "democratic process" is not a party tell', () => {
    expect(PARTY_NAMES.test('protects the democratic process')).toBe(false);
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 to protect the democratic process.' })).toEqual([]);
  });

  // Fix round 1 (Important, false positive), narrowed in fix round 2 (controller ruling): ONLY the
  // fixed legal phrase "republican form of government" (the Article IV Guarantee Clause wording)
  // is not a party tell. Round 1 also excluded bare "republican government", which let real party
  // mentions through ("the republican government of the state", "under republican government,
  // taxes fell") — bare "republican government" is ambiguous (it can mean a GOP-led government,
  // not a form of government), and a missed party mention costs more than an extra row sent back
  // to research, so it is deliberately flagged, not excluded (see the "still flagged" test below).
  it('"a republican form of government" (the fixed legal phrase) is not a party tell', () => {
    expect(PARTY_NOUNS_ANY_CASE.test('supports a republican form of government')).toBe(false);
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) because he supports a republican form of government.' })).toEqual([]);
  });

  // Fix round 1 (Minor, pre-existing): a country name is not a party tell.
  it('"the Democratic Republic of the Congo" (a country name) is not a party tell', () => {
    expect(PARTY_NAMES.test('aid to the Democratic Republic of the Congo')).toBe(false);
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) to fund aid to the Democratic Republic of the Congo.' })).toEqual([]);
  });

  // Both exclusions are narrow: the ordinary party tells they sit next to still flag — including,
  // as of fix round 2, bare "republican government" (deliberately NOT excluded; see above).
  it('"a lifelong republican", "Republicans in the chamber", "Democratic nominee", "as a Democrat" and bare "republican government" are still flagged', () => {
    expect(PARTY_NOUNS_ANY_CASE.test('a lifelong republican')).toBe(true);
    expect(PARTY_NOUNS_ANY_CASE.test('Republicans in the chamber')).toBe(true);
    expect(PARTY_NAMES.test('Democratic nominee')).toBe(true);
    expect(PARTY_NOUNS_ANY_CASE.test('the Federalist view of republican government')).toBe(true);
    expect(PARTY_NOUNS_ANY_CASE.test('the republican government of the state')).toBe(true);
    expect(PARTY_NOUNS_ANY_CASE.test('criticized how the republican government of Texas handled it')).toBe(true);
    expect(PARTY_NOUNS_ANY_CASE.test('the republicans government relies on')).toBe(true);
    expect(PARTY_NOUNS_ANY_CASE.test('under republican government, taxes fell')).toBe(true);
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) as a lifelong republican.' })).toContain('party-inference');
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025); Democratic nominee for the seat.' })).toContain('party-inference');
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) as a Democrat.' })).toContain('party-inference');
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) as a lifelong democrat.' })).toContain('party-inference');
    // Party tags and colours (RULINGS.md "Party labels never reach a reader", 2026-10-29).
    for (const t of ['Voted YES on HB 1001 (2025), as did Sen. Risch (R-Idaho).', 'Voted YES on HB 1001 (2025) (D-GA).',
      'Voted YES on HB 1001 (2025) like Smith (R).', 'Voted YES on HB 1001 (2025), as red states did.']) {
      expect(ids({ ...good, reasoning: t }), t).toContain('party-inference');
    }
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) on D-Day.' })).not.toContain('party-inference');
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025), citing the Federalist view of republican government.' })).toContain('party-inference');
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) to describe the republican government of the state.' })).toContain('party-inference');
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025): under republican government, taxes fell.' })).toContain('party-inference');
  });
});

// R6: lowercase party NOUNS ("democrat", "republican", "gop") are a party tell in any case — unlike
// the adjective "democratic", which PARTY_NAMES deliberately keeps case-sensitive (see the block
// comment above PARTY_NAMES).
describe('PARTY_NOUNS_ANY_CASE — lowercase party nouns', () => {
  it('matches the noun in any case; the adjective and unrelated words do not match', () => {
    expect(PARTY_NOUNS_ANY_CASE.test('a lifelong democrat')).toBe(true);
    expect(PARTY_NOUNS_ANY_CASE.test('protects the democratic process')).toBe(false);
    expect(PARTY_NOUNS_ANY_CASE.test('the Republic of Texas')).toBe(false);
    expect(PARTY_NOUNS_ANY_CASE.test('as a Democrat')).toBe(true);
  });
  it('a lowercase party noun in reasoning is party-inference', () => {
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) as a lifelong democrat.' })).toContain('party-inference');
  });
  it('"the democratic process" alone is still not party-inference', () => {
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) to protect the democratic process.' })).toEqual([]);
  });
  it('capitalized "Democrat" (already covered by PARTY_NAMES) is still party-inference', () => {
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025) as a Democrat.' })).toContain('party-inference');
  });
});

describe('reasoning-empty', () => {
  it('flags whitespace-only reasoning too (trimmed)', () => {
    expect(ids({ ...good, reasoning: '   ' })).toContain('reasoning-empty');
  });
  it('does not flag a short but non-empty reasoning', () => {
    expect(ids({ ...good, reasoning: 'Yes.' })).not.toContain('reasoning-empty');
  });
});

describe('ballotpedia-only (C57)', () => {
  it('does not flag a row with one ballotpedia source alongside another', () => {
    const urls = ['https://ballotpedia.org/Jane_Doe', 'https://a.gov/x'];
    expect(ids({ ...good, source_urls: urls }, { evidence: [ev[0], { ...ev[0], source_url: 'https://ballotpedia.org/Jane_Doe' }] }))
      .not.toContain('ballotpedia-only');
  });
  it('flags every source on a ballotpedia subdomain too', () => {
    expect(ids({ ...good, source_urls: ['https://www.ballotpedia.org/Jane_Doe'] })).toContain('ballotpedia-only');
  });
});

describe('ballotpedia-non-survey (ruling 2026-11-02)', () => {
  const blank: ResearchRow = { ...good, value: 0, evidence_type: 'blank', blank_reason: 'no-evidence', reasoning: 'Nothing on the topic.' };
  it('flags a Ballotpedia bio, election or news page beside a primary source', () => {
    for (const bp of ['https://ballotpedia.org/Jane_Doe', 'https://ballotpedia.org/Indiana_elections,_2026',
      'https://news.ballotpedia.org/2026/05/01/x/']) {
      expect(ids({ ...good, source_urls: ['https://a.gov/x', bp] }, { evidence: [ev[0], { ...ev[0], source_url: bp }] }))
        .toContain('ballotpedia-non-survey');
    }
  });
  it('flags it on a blank row too, where ballotpedia-only does not run', () => {
    const bp = 'https://ballotpedia.org/Jane_Doe';
    const got = ids({ ...blank, source_urls: [bp] }, { evidence: [{ ...ev[0], source_url: bp }] });
    expect(got).toContain('ballotpedia-non-survey');
    expect(got).not.toContain('ballotpedia-only');
  });
  it('flags a Ballotpedia page that is only on the evidence side', () => {
    expect(ids(good, { evidence: [ev[0], { ...ev[0], source_url: 'https://ballotpedia.org/Jane_Doe' }] })).toContain('ballotpedia-non-survey');
  });
  it('does not flag a Candidate Connection survey link', () => {
    const cc = 'https://ballotpedia.org/Jane_Doe#Campaign_themes';
    expect(ids({ ...good, source_urls: ['https://a.gov/x', cc] }, { evidence: [ev[0], { ...ev[0], source_url: cc }] }))
      .not.toContain('ballotpedia-non-survey');
  });
});

describe('source-no-path (C58)', () => {
  it('does not flag a source URL that has a path', () => {
    expect(ids(good)).not.toContain('source-no-path');
  });
  it('flags a bare domain with only a trailing slash', () => {
    expect(ids({ ...good, source_urls: ['https://a.gov/'] })).toContain('source-no-path');
  });
});

describe('pointer-only-source', () => {
  it('does not flag lwvlac.org — left out per the task-6 brief, open question for the program owner', () => {
    expect(ids({ ...good, source_urls: ['https://lwvlac.org/jane-doe'] }, { evidence: [{ ...ev[0], source_url: 'https://lwvlac.org/jane-doe' }] }))
      .not.toContain('pointer-only-source');
  });
  it('flags thevoterguide.org the same as vote411.org', () => {
    expect(ids({ ...good, source_urls: ['https://www.thevoterguide.org/candidate/jane-doe'] })).toContain('pointer-only-source');
  });
});

describe('instrument-not-cited (C68) — spacing/case variants match', () => {
  const snippetWith = (bill: string) => `Representative Jane Doe voted yes on ${bill} in 2025 because she believes every `
    + 'Hoosier family deserves affordable coverage and lower prescription costs at the pharmacy counter today';
  it.each([
    ['H.B. 1001', 'HB1001'],
    ['HB1001', 'H.B. 1001'],
    ['HB 1001', 'HB1001'],
    // South Carolina: a coder's "HB 3594" against the LegiScan line's "H3594" (one-letter store type).
    ['HB 3594', 'H3594'],
    ['H 3594', 'HB 3594'],
  ])('reasoning "%s" matches a snippet spelled "%s"', (reasoningForm, snippetForm) => {
    const row = { ...good, reasoning: `Voted YES on ${reasoningForm} (2025), which expands the public option.` };
    const customEv = [{ ...ev[0], snippet: snippetWith(snippetForm) }];
    expect(ids(row, { evidence: customEv })).not.toContain('instrument-not-cited');
  });
  it('a different number still fires after the House "B" is dropped', () => {
    const row = { ...good, reasoning: 'Voted YES on HB 3594 (2024), which expands the public option.' };
    const customEv = [{ ...ev[0], snippet: snippetWith('H3595') }];
    expect(ids(row, { evidence: customEv })).toContain('instrument-not-cited');
  });
  // Philadelphia prints the SAME bill as "Bill #250568" and "Bill No. 250568". Matching the whole
  // phrase would canonicalize those to "bill250568" and "billno250568" and raise the finding on a row
  // whose snippet names the very bill its reasoning does, so only the digits are extracted.
  it.each([
    ['Bill #250568', 'Bill No. 250568'],
    ['Bill No. 250568', 'Bill #250568'],
    ['Bill No.250568', 'Bill #250568'],
  ])('Philadelphia reasoning "%s" matches a snippet spelled "%s"', (reasoningForm, snippetForm) => {
    const row = { ...good, reasoning: `Signed ${reasoningForm}, authorising $800 million in H.O.M.E. bonds.` };
    const customEv = [{ ...ev[0], snippet: snippetWith(snippetForm) }];
    expect(ids(row, { evidence: customEv })).not.toContain('instrument-not-cited');
  });
  // 🔴 A SIGNED ORDER SHOUTS ITS OWN HEADING. The PDF heads itself "EXECUTIVE ORDER NO. 7-25" while
  // prose writes "Executive Order No. 7-25", and extraction runs on the RAW snippet — so without the
  // /i flag the one line that carries the number is invisible and the finding fires on a row citing
  // the order itself. That happened on Parker/homelessness-response before the flag was added.
  it.each([
    ['Executive Order No. 7-25', 'EXECUTIVE ORDER NO. 7-25'],
    ['Executive Order No. 7-25', 'Executive Order 7-25'],
    ['Executive Order 3-25', 'executive order no. 3-25'],
  ])('executive-order reasoning "%s" matches a snippet spelled "%s"', (reasoningForm, snippetForm) => {
    const row = { ...good, reasoning: `Signed ${reasoningForm}, which orders 1,000 new shelter beds.` };
    const customEv = [{ ...ev[0], snippet: snippetWith(snippetForm) }];
    expect(ids(row, { evidence: customEv })).not.toContain('instrument-not-cited');
  });
  it('still flags an executive order the snippets do not name', () => {
    const row = { ...good, reasoning: 'Signed Executive Order No. 7-25, which orders 1,000 new shelter beds.' };
    const customEv = [{ ...ev[0], snippet: snippetWith('Executive Order No. 5-25') }];
    expect(ids(row, { evidence: customEv })).toContain('instrument-not-cited');
  });
  // ⚠ NOT SOLVED, PINNED SO IT IS NOT MISTAKEN FOR A BUG LATER: leading zeros are different
  // identifiers. Philadelphia's index lists "07-25" and the signed order says "7-25".
  it('treats 07-25 and 7-25 as different orders (leading zeros are not normalized)', () => {
    const row = { ...good, reasoning: 'Signed Executive Order No. 7-25, which orders 1,000 new shelter beds.' };
    const customEv = [{ ...ev[0], snippet: snippetWith('Executive Order No. 07-25') }];
    expect(ids(row, { evidence: customEv })).toContain('instrument-not-cited');
  });
  it('still flags a Philadelphia bill the snippets do not name', () => {
    const row = { ...good, reasoning: 'Signed Bill #250568, authorising $800 million in H.O.M.E. bonds.' };
    const customEv = [{ ...ev[0], snippet: snippetWith('Bill #250999') }];
    expect(ids(row, { evidence: customEv })).toContain('instrument-not-cited');
  });
  it('does not apply to a bare "Act" or "voted yes" — no identifier named, nothing to cross-check', () => {
    const row = { ...good, reasoning: 'Voted YES on the Clean Water Act (2025), which expands protections.' };
    expect(ids(row, { evidence: [{ ...ev[0], snippet: snippetWith('the Clean Water Act') }] })).not.toContain('instrument-not-cited');
  });

  // Fix round 1 (Important, false negative): canonical("HB 1001") = "hb1001" is a SUBSTRING of
  // canonical("HB 10010") = "hb10010", so comparing the identifier against the whole canonicalized
  // snippet with .includes() let a snippet naming only HB 10010 wrongly satisfy a citation to HB 1001.
  // Fixed by extracting the snippet's OWN identifier mentions and comparing them for equality.
  it('still flags HB 1001 when the snippet names only HB 10010 (no false negative from a shared prefix)', () => {
    const row = { ...good, reasoning: 'Voted YES on HB 1001 (2025), which expands the public option.' };
    const customEv = [{ ...ev[0], snippet: snippetWith('HB 10010') }];
    expect(ids(row, { evidence: customEv })).toContain('instrument-not-cited');
  });
  it('still matches HB1001 against a snippet spelled H.B. 1001 (regression, not just a one-way check)', () => {
    const row = { ...good, reasoning: 'Voted YES on HB1001 (2025), which expands the public option.' };
    const customEv = [{ ...ev[0], snippet: snippetWith('H.B. 1001') }];
    expect(ids(row, { evidence: customEv })).not.toContain('instrument-not-cited');
  });
  it('matches a snippet mention immediately followed by a period, at the end of a sentence ("HB 1001.")', () => {
    const row = { ...good, reasoning: 'Voted YES on HB 1001 (2025), which expands the public option.' };
    const snippet = 'Representative Jane Doe expanded coverage for every Hoosier family this year by voting for HB 1001. '
      + 'She has said lower prescription costs at the pharmacy counter remain her top priority today';
    expect(ids(row, { evidence: [{ ...ev[0], snippet }] })).not.toContain('instrument-not-cited');
  });
});

describe('instrument-not-cited: federal spellings (2026-10-07)', () => {
  const clerk = 'Roll Call 102 | Bill Number: H. R. 22 Share XML View | HTML View Apr 10, 2025, 11:21 AM | 119th Congress, 1st Session Vote Question: On Passage SAVE Act Vote Type: Yea-And-Nay Status: Passed VOTES yea: 220 Houchin';
  const e = [{ ...ev[0], snippet: clerk }];
  it('reads the Clerk\'s "H. R. 22" as H.R. 22', () =>
    expect(ids({ ...good, reasoning: 'Voted for H.R. 22 (119th), the SAVE Act.' }, { evidence: e })).not.toContain('instrument-not-cited'));
  it('reads "H. J. RES. 44" as H.J.Res. 44, and still flags a bill the snippets do not show', () => {
    const j = [{ ...ev[0], snippet: clerk.replace('H. R. 22', 'H. J. RES. 44') }];
    expect(ids({ ...good, reasoning: 'Voted Yea on H.J.Res. 44 (118th).' }, { evidence: j })).not.toContain('instrument-not-cited');
    expect(ids({ ...good, reasoning: 'Voted Yea on H.J.Res. 45 (118th).' }, { evidence: j })).toContain('instrument-not-cited');
  });
});

describe('federal bills written without dots (2026-12-02)', () => {
  // The record script's first federal run wrote "HR 1674 (2025)" and "HJRES 44 (2023)": 273 rows failed
  // record-no-instrument in gun-policy federal-06-finish, and "HJRES 44" was also read as a bare "HJRES".
  it('reads each as one identifier, never a bare HJRES or SJRES', () => {
    expect(extractInstrumentIdentifiers('HJRES 44 (2023)')).toEqual(['HJRES 44']);
    expect(extractInstrumentIdentifiers('SJRES 20 (2023)')).toEqual(['SJRES 20']);
    expect(extractInstrumentIdentifiers('HR 8 (2023)')).toEqual(['HR 8']);
  });
  it('folds the dotted and undotted spellings together', () => {
    for (const [a, b] of [['HJRES 44', 'H.J.Res. 44'], ['SJRES 20', 'S.J.Res. 20'], ['HR 8', 'H.R. 8'], ['HJRES 44', 'H. J. RES. 44']])
      expect(canonicalizeInstrumentId(a), a).toBe(canonicalizeInstrumentId(b));
  });
  it('reads a court or rulemaking paper the same in the reasoning and on the page (border-security)', () => {
    const ids = (t: string) => extractInstrumentIdentifiers(t).map(canonicalizeInstrumentId);
    expect(ids('Mullin v. RAICES, No. 26-239, U.S. Supreme Court')).toEqual(ids('No. 26-239 In the Supreme Court of the United States'));
    // The opinion itself prints an en dash and the day of the argument (campaign-finance, 2027-01-01).
    expect(ids('FOR THE SIXTH CIRCUIT No. 24–621. Argued December 9, 2025')).toEqual(ids('a suit (No. 24-621, U.S. Supreme Court)'));
    expect(ids('No. 24–621')).toEqual([]);
    expect(ids('Mullin v. RAICES, No. 26-239, U.S. Supreme Court')).toEqual(['no26239']);
    expect(ids('No. 26-239')).toEqual([]);
    // cases heard together, under one heading (same-sex-marriage step 39)
    expect(ids('Nos. 14-556, 14-562, 14-571, 14-574 IN THE Supreme Court of the United States')).toEqual(['no14556', 'no14562', 'no14571', 'no14574']);
    expect(ids('Nos. 14-556, 14-562, 14-571, 14-574')).toEqual([]);
    expect(ids('Nos. 14-556, 14-562 of the docket. In the Supreme Court')).toEqual([]);
    expect(ids('Indiana v. Mayorkas, No. 1:23-cv-00106')).toEqual(ids('Case 1:23-cv-00106-CRH Document 1'));
    expect(ids('88 Fed. Reg. 11,704')).toHaveLength(1);
    expect(ids('HOUSE RESOLUTION NO.283')).toEqual(ids('HR 283 (2024)'));
    expect(ids('House Resolution 5')).not.toContain('hr5');
  });
  it('reads a federal order, docket and rule the same in the reasoning and on the page (fossil-fuels step 30)', () => {
    const ids = (t: string) => extractInstrumentIdentifiers(t).map(canonicalizeInstrumentId);
    expect(ids('withdraw Executive Order 14008')).toEqual(ids('EXECUTIVE ORDER NO. 14008'));
    expect(ids('withdraw Executive Order 14008')).toEqual(['14008']);
    expect(ids('withdraw Executive Order 14008')).not.toEqual(ids('Executive Order 14153'));
    expect(ids('(Docket no. BOEM-2025-0015)')).toEqual(ids('docket BOEM-2025-0015'));
    expect(ids('docket BOEM-2025-0015')).not.toEqual(ids('docket BOEM-2025-0483'));
    expect(ids('89 Fed. Reg. 38712')).toEqual(ids('89 Fed. Reg. 38,712'));
  });
  it('reads South Dakota\'s enrolled heading "House Bill No. 1215" (abortion step 29)', () => {
    const ids = (s: string) => extractInstrumentIdentifiers(s).map(canonicalizeInstrumentId);
    expect(ids('Secretary of the Senate House Bill No. 1215 File No. ____')).toEqual(ids('House Bill 1215'));
    expect(ids('Senate Bill No. 72 File No. ____')).toEqual(['sb72']);
    expect(ids('Bill No. 1215')).toEqual([]);
  });
  it('reads a Nebraska bill, with or without the space', () => {
    expect(extractInstrumentIdentifiers('signed LB 574 (2023)')).toEqual(['LB 574']);
    expect(canonicalizeInstrumentId('LB574')).toBe(canonicalizeInstrumentId('LB 574'));
    expect(extractInstrumentIdentifiers('150 lb 5 of them, and the LB passed')).toEqual([]);
    expect(extractInstrumentIdentifiers('cosponsored ACR 229 (2026)')).toEqual(['ACR 229']);
    expect(canonicalizeInstrumentId('ACR229')).toBe(canonicalizeInstrumentId('ACR 229'));
    expect(extractInstrumentIdentifiers('sponsored AJR 10 (2023)')).toEqual(['AJR 10']);
    expect(canonicalizeInstrumentId('AJR10')).toBe(canonicalizeInstrumentId('AJR 10'));
  });
  it('reads a memorial\'s number (Washington)', () => expect(extractInstrumentIdentifiers('co-sponsored HJM 4003 (2025)')).toEqual(['HJM 4003']));
  it('still reads Michigan\'s letter-named HJR B', () => expect(extractInstrumentIdentifiers('MI HJR B (2025)')).toEqual(['HJR B']));
  it('passes a record row that names its bill either way', () => {
    for (const r of ['Sponsored HR 1674 (2025).', 'Sponsored H.R. 1674 (2025).', 'Sponsored HJRES 44 (2023).', 'Sponsored H.J.Res. 44 (2023).', 'Sponsored SJRES 20 (2023).'])
      expect(ids({ ...good, reasoning: r }), r).not.toContain('record-no-instrument');
  });
  it('reads a Puerto Rico bill in the Spanish form its own pages print (abortion, 2026-12-28)', () => {
    const ids = (t: string) => extractInstrumentIdentifiers(t).map(canonicalizeInstrumentId);
    expect(ids('P. de la C. 1084 8 DE NOVIEMBRE DE 2021 Presentado por la representante')).toEqual(['hb1084']);
    expect(ids('Proyecto de la Cámara (PC1084)')).toEqual(['hb1084']);
    expect(ids('El Proyecto del Senado 693 (segundo informe), es considerado')).toEqual(['sb693']);
    expect(ids('P. del S. 693')).toEqual(['sb693']);
    expect(ids('House Bill 1084')).toContain('hb1084');
    // our official-record line writes the id of the bill page, closed up (campaign-finance pr-01, 2026-12-31)
    expect(ids('Official record PR 2021-2024 PS341 (Senate):')).toEqual(['sb341']);
    expect(ids('Official record PR 2021-2024 PC699 (House):')).toEqual(['hb699']);
    expect(ids('under PC 699 of the Penal Code, HTTPS443')).toEqual([]);
    // another chamber's bill of the same number is another bill, and a joint resolution is not a bill
    expect(ids('P. del S. 1084')).not.toContain('hb1084');
    expect(ids('R. C. de la C. 353')).toEqual([]);
  });

  it('matches the Clerk vote line "S J RES 80" and a LegiScan US roll call of HJR38 (fossil-fuels fed-01, 2026-12-23)', () => {
    const clerk = [{ ...ev[0], source_url: 'https://clerk.house.gov/evs/2025/roll296.xml', snippet: 'House roll call 296 (2025), S J RES 80, On Passage: Craig (MN) voted Nay.' }];
    expect(ids({ ...good, source_urls: [clerk[0].source_url], reasoning: 'Voted No on S.J.Res. 80 (2025).' }, { evidence: clerk })).not.toContain('instrument-not-cited');
    expect(ids({ ...good, source_urls: [clerk[0].source_url], reasoning: 'Voted No on S.J.Res. 8 (2025).' }, { evidence: clerk })).toContain('instrument-not-cited');
    const ls = [{ ...ev[0], source_url: 'https://legiscan.com/US/rollcall/HJR38/id/575979', snippet: 'LegiScan US 115th Congress HJR38, roll call 575979 (Senate, 2017-02-02, "Passed Senate without amendment RC# 43"): Ron Johnson voted Yea.' }];
    expect(ids({ ...good, source_urls: [ls[0].source_url], reasoning: 'Voted Yes on H.J.Res. 38 (2017).' }, { evidence: ls })).not.toContain('instrument-not-cited');
    expect(ids({ ...good, source_urls: [ls[0].source_url], reasoning: 'Voted Yes on S.J.Res. 38 (2017).' }, { evidence: ls })).toContain('instrument-not-cited');
    // a House bill is HB at LegiScan and H.R. in Congress; LegiScan's HR is a simple resolution
    expect(officialBillPageIdentifiers('https://legiscan.com/US/rollcall/HB1121/id/1').map(canonicalizeInstrumentId)).toEqual(['hr1121']);
    expect(officialBillPageIdentifiers('https://legiscan.com/US/rollcall/HR5/id/1').map(canonicalizeInstrumentId)).toEqual(['hres5']);
    expect(officialBillPageIdentifiers('https://legiscan.com/MI/rollcall/HJR38/id/1')).toEqual([]);
    // the bill's own page, for a sponsorship (abortion step 16, 2026-12-24)
    expect(officialBillPageIdentifiers('https://legiscan.com/US/bill/HB784/2019').map(canonicalizeInstrumentId)).toEqual(['hr784']);
    expect(officialBillPageIdentifiers('https://legiscan.com/US/bill/SB160/2019').map(canonicalizeInstrumentId)).toEqual(['s160']);
    expect(officialBillPageIdentifiers('https://legiscan.com/US/bill/HR36/2017').map(canonicalizeInstrumentId)).toEqual(['hres36']);
    expect(officialBillPageIdentifiers('https://legiscan.com/MI/bill/HB784/2019')).toEqual([]);
  });
  it('reads the bill from a Massachusetts bill page or PDF address (2026-12-23), and no other page there', () => {
    const at = (p: string) => officialBillPageIdentifiers(`https://malegislature.gov/${p}`).map(canonicalizeInstrumentId);
    expect(at('Bills/193/S2528.pdf')).toEqual(['s2528']);
    expect(at('Bills/194/H3598')).toEqual(['h3598']);
    expect(at('Bills/194/H3598/Cosponsor')).toEqual([]);
    expect(at('RollCall/193/HouseRollCall135.pdf')).toEqual([]);
  });
  it('matches the Clerk\'s "H. J. RES. 44" to a reasoning\'s "HJRES 44", and still flags HJRES 45', () => {
    const j = [{ ...ev[0], snippet: 'Roll Call 102 | Bill Number: H. J. RES. 44 | 118th Congress Vote Question: On Passage' }];
    expect(ids({ ...good, reasoning: 'Voted Yea on HJRES 44 (2023).' }, { evidence: j })).not.toContain('instrument-not-cited');
    expect(ids({ ...good, reasoning: 'Voted Yea on HJRES 45 (2023).' }, { evidence: j })).toContain('instrument-not-cited');
  });
});

describe('instrument-not-cited: Michigan spellings (2026-10-30)', () => {
  const snip = (t: string) => [{ ...ev[0], snippet: `${t} Michigan Legislature Skip to content Michigan Compiled Laws Complete Through PA 114 of 2026 bill documents sponsors history` }];
  it('reads the official "Senate Bill 303 of 2021" heading as SB 303', () =>
    expect(ids({ ...good, reasoning: 'Voted Yea on MI SB 303 (2021).' }, { evidence: snip('Senate Bill 303 of 2021 -') })).not.toContain('instrument-not-cited'));
  it('reads a letter-named joint resolution: "HJR B" names an instrument and matches "House Joint Resolution B" or LegiScan "HJRB"', () => {
    const row = { ...good, reasoning: 'Co-sponsor of MI HJR B (2025) as filed.' };
    expect(ids(row, { evidence: snip('House Joint Resolution B of 2025 -') })).not.toContain('record-no-instrument');
    expect(ids(row, { evidence: snip('House Joint Resolution B of 2025 -') })).not.toContain('instrument-not-cited');
    expect(ids(row, { evidence: snip('LegiScan MI 103rd Legislature HJRB: Jane Doe is listed as a cosponsor.') })).not.toContain('instrument-not-cited');
    expect(ids(row, { evidence: snip('House Joint Resolution C of 2025 -') })).toContain('instrument-not-cited');
  });
  it('still tells SB 303 from SB 3030', () =>
    expect(ids({ ...good, reasoning: 'Voted Yea on SB 303 (2021).' }, { evidence: snip('Senate Bill 3030 of 2021 -') })).toContain('instrument-not-cited'));
});

describe('instrument-not-cited: Georgia Senate Resolutions (2026-10-31)', () => {
  const snip = (t: string) => [{ ...ev[0], snippet: `${t} Georgia General Assembly bill documents sponsors history status` }];
  it('reads "SR 838" as an instrument and matches LegiScan "SR838" or the heading "Senate Resolution 838"', () => {
    const row = { ...good, reasoning: 'Co-sponsor of GA SR 838 (2026) as filed.' };
    expect(ids(row, { evidence: snip('LegiScan GA 2025-2026 Regular Session SR838: Jane Doe is listed as a primary sponsor.') })).not.toContain('record-no-instrument');
    expect(ids(row, { evidence: snip('LegiScan GA 2025-2026 Regular Session SR838: Jane Doe is listed as a primary sponsor.') })).not.toContain('instrument-not-cited');
    expect(ids(row, { evidence: snip('Senate Resolution 838 -') })).not.toContain('instrument-not-cited');
    expect(ids(row, { evidence: snip('Senate Resolution 8380 -') })).toContain('instrument-not-cited');
  });
  it('does not read a name suffix ("Sr.") as a resolution', () =>
    expect(ids({ ...good, reasoning: 'John Doe Sr. voted Yea on HB 1001 (2025).' }, { evidence: [{ ...ev[0], snippet: `${'HB 1001'} roll call Yea John Doe` }] })).not.toContain('instrument-not-cited'));
});

describe('instrument-not-cited: Mississippi roll-call headings (2026-11-05)', () => {
  const snip = (t: string) => [{ ...ev[0], snippet: `${t} by the following vote: Yeas--Doe, Roe. Total--2.` }];
  it('reads the official heading "S. B. No. 2548" / "H. B. No. 586" as SB 2548 / HB 586', () => {
    const row = { ...good, reasoning: 'Voted Yea on SB 2548 (2009) and HB 586 (2021).' };
    expect(ids(row, { evidence: snip('YEAS AND NAYS On S. B. No. 2548. H. B. No. 586 passed') })).not.toContain('instrument-not-cited');
  });
  it('still tells SB 254 from "S. B. No. 2548"', () =>
    expect(ids({ ...good, reasoning: 'Voted Yea on SB 254 (2009).' }, { evidence: snip('YEAS AND NAYS On S. B. No. 2548.') })).toContain('instrument-not-cited'));
});

describe('instrument-not-cited: South Dakota 2018-2019 text headings (2026-11-17)', () => {
  const snip = (t: string) => [{ ...ev[0], snippet: `${t} Introduced by: Representatives Dennert, Brunner and Randolph FOR AN ACT ENTITLED, An Act to provide` }];
  it('reads "HOUSE BILL NO. 1041" / "SENATE BILL NO. 47" as HB 1041 / SB 47', () => {
    expect(ids({ ...good, reasoning: 'Sponsored HB 1041 (2019).' }, { evidence: snip('HOUSE BILL NO. 1041') })).not.toContain('instrument-not-cited');
    expect(ids({ ...good, reasoning: 'Sponsored SB 47 (2019).' }, { evidence: snip('SENATE BILL NO. 47') })).not.toContain('instrument-not-cited');
  });
  it('reads "HOUSE BILL No. 1675" (Pennsylvania, Indiana) and "H.B. NO. 1704" (Hawaii), and tells other numbers apart', () => {
    expect(ids({ ...good, reasoning: 'Sponsored HB 1675 (2013).' }, { evidence: snip('HOUSE BILL No. 1675') })).not.toContain('instrument-not-cited');
    expect(ids({ ...good, reasoning: 'Sponsored House Bill 1704 (2024).' }, { evidence: snip('H.B. NO. 1704') })).not.toContain('instrument-not-cited');
    expect(ids({ ...good, reasoning: 'Sponsored HB 167 (2013).' }, { evidence: snip('HOUSE BILL No. 1675') })).toContain('instrument-not-cited');
    expect(ids({ ...good, reasoning: 'Sponsored HB 170 (2024).' }, { evidence: snip('H.B. NO. 1704') })).toContain('instrument-not-cited');
  });
  it('still tells HB 104 from "HOUSE BILL NO. 1041"', () =>
    expect(ids({ ...good, reasoning: 'Sponsored HB 104 (2019).' }, { evidence: snip('HOUSE BILL NO. 1041') })).toContain('instrument-not-cited'));
});

describe('instrument-not-cited: Nevada text headings (2026-11-21)', () => {
  const snip = (t: string) => [{ ...ev[0], snippet: `${t}–ASSEMBLYMAN HAFEN PREFILED JANUARY 26, 2021 Referred to Committee on Judiciary` }];
  it('reads "ASSEMBLY BILL NO. 80" as AB 80', () =>
    expect(ids({ ...good, reasoning: 'Sponsored AB 80 (2021).' }, { evidence: snip('ASSEMBLY BILL NO. 80') })).not.toContain('instrument-not-cited'));
  it('still tells AB 8 from "ASSEMBLY BILL NO. 80"', () =>
    expect(ids({ ...good, reasoning: 'Sponsored AB 8 (2021).' }, { evidence: snip('ASSEMBLY BILL NO. 80') })).toContain('instrument-not-cited'));
  // Washington's bill texts head the bill "SENATE BILL 6476" in capitals with no "NO." (wa-04-rr5h, 2026-11-22).
  it('reads "SENATE BILL 6476" / "HOUSE BILL 1240" as SB 6476 / HB 1240', () => {
    expect(ids({ ...good, reasoning: 'Co-sponsored SB 6476 (2017).' }, { evidence: snip('SENATE BILL 6476 State of Washington By Senators Wagoner, Short') })).not.toContain('instrument-not-cited');
    expect(ids({ ...good, reasoning: 'Sponsored HB 1240 (2023).' }, { evidence: snip('HOUSE BILL 1240 State of Washington') })).not.toContain('instrument-not-cited');
  });
  it('still tells SB 647 from "SENATE BILL 6476"', () =>
    expect(ids({ ...good, reasoning: 'Co-sponsored SB 647 (2017).' }, { evidence: snip('SENATE BILL 6476 State of Washington') })).toContain('instrument-not-cited'));
});

describe('instrument-not-cited: Maine text headings (2026-12-01)', () => {
  const snip = (t: string) => [{ ...ev[0], snippet: `${t} H.P. 698 House of Representatives, March 9, 2023 Presented by Representative BOYER of Poland.` }];
  it('reads "Legislative Document No. 1103" as LD 1103', () =>
    expect(ids({ ...good, reasoning: 'Co-sponsored LD 1103 (2023).' }, { evidence: snip('Legislative Document No. 1103') })).not.toContain('instrument-not-cited'));
  it('still tells LD 110 from "Legislative Document No. 1103"', () =>
    expect(ids({ ...good, reasoning: 'Co-sponsored LD 110 (2023).' }, { evidence: snip('Legislative Document No. 1103') })).toContain('instrument-not-cited'));
});

describe('instrument-not-cited: Ohio bill headings (2026-11-06)', () => {
  const snip = (t: string) => [{ ...ev[0], snippet: `${t} General Assembly Regular Session 2025-2026 Representative Doe` }];
  it('reads "Sub. S. J. R. No. 10" and "(Substitute House Bill Number 458)" as SJR 10 and HB 458', () => {
    const row = { ...good, reasoning: 'Voted Yea on SJR 10 (2026) and HB 458 (2022).' };
    expect(ids(row, { evidence: snip('As Adopted by the House Sub. S. J. R. No. 10 (Substitute House Bill Number 458)') })).not.toContain('instrument-not-cited');
  });
  it('matches the dotted forms a coder writes ("S.J.R. 10", "H.C.R. 18") to LegiScan "SJR10" / "HCR18"', () => {
    const row = { ...good, reasoning: 'Voted Yea on S.J.R. 10 (2026); co-sponsor of H.C.R. 18 (2024).' };
    expect(ids(row, { evidence: snip('LegiScan OH SJR10, roll call 1 (House): Jane Doe voted Yea. LegiScan OH HCR18: Jane Doe is listed as a cosponsor.') })).not.toContain('instrument-not-cited');
    expect(ids(row, { evidence: snip('LegiScan OH SJR10, roll call 1 (House): Jane Doe voted Yea.') })).toContain('instrument-not-cited');
  });
  it('reads "Senate Joint Resolution Number 10" and "House Concurrent Resolution 18"', () => {
    const row = { ...good, reasoning: 'Voted Yea on SJR 10 (2026) and HCR 18 (2024).' };
    expect(ids(row, { evidence: snip('(Substitute Senate Joint Resolution Number 10) House Concurrent Resolution 18') })).not.toContain('instrument-not-cited');
  });
  it('still tells SJR 1 from "S. J. R. No. 10"', () =>
    expect(ids({ ...good, reasoning: 'Voted Yea on SJR 1 (2026).' }, { evidence: snip('Sub. S. J. R. No. 10') })).toContain('instrument-not-cited'));
});

describe('quote-not-in-snippet (C69)', () => {
  it('does not flag a quote that appears verbatim (normalized) in a cited snippet', () => {
    const row = { ...good, reasoning: 'Voted YES on HB 1001 (2025), saying "she believes every Hoosier family deserves affordable coverage"' };
    expect(ids(row)).not.toContain('quote-not-in-snippet');
  });
  it('does not flag a quote shorter than 4 words — a stance label, not a claimed utterance', () => {
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025); called it "good policy".' })).not.toContain('quote-not-in-snippet');
  });
  it("does not flag a quote of the topic's own served rung text (codebook V6: cite the rung by its text)", () => {
    const T = { ...HEALTH, stances: [1, 2, 3, 4, 5].map((value) => ({ value, text: `Require every family to carry rung ${value} coverage by law` })) };
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025), which matches "require every family to carry rung 2 coverage".' }, { topic: T })).not.toContain('quote-not-in-snippet');
    expect(ids({ ...good, reasoning: 'Voted YES on HB 1001 (2025), saying "require every family to carry rung 9 coverage".' }, { topic: T })).toContain('quote-not-in-snippet');
  });
  it('flags curly quotes the same as straight quotes', () => {
    const row = { ...good, reasoning: 'Voted YES on HB 1001 (2025), saying “this is a total fabrication nobody actually said.”' };
    expect(ids(row)).toContain('quote-not-in-snippet');
  });
});

describe('checkBatch / toStanceRows', () => {
  it('matches rows to topics, people and evidence by name (case-insensitive)', () => {
    const f = checkBatch([{ ...good, full_name: 'jane doe' }], [HEALTH], [JANE], ev);
    expect(f).toEqual([]);
  });
  it('carries the bundle politician_id into verifier rows', () => {
    expect(toStanceRows([good], [HEALTH], [JANE])).toEqual([
      { full_name: 'Jane Doe', politician_id: 'p1', topic_key: 'healthcare', value: 2, reasoning: good.reasoning, evidence_type: 'record', source_urls: good.source_urls },
    ]);
  });

  // I4: build-stance-topic-bundle dedupes politicians.json by id, not by name — two distinct
  // people can share a full_name in one bundle, and neither polByName (last-match-wins) nor a
  // per-row politician_id can tell them apart.
  const JANE2: BundlePolitician = { full_name: 'Jane Doe', politician_id: 'p2', level: 'state', race_id: 'r2' };
  it('flags a name shared by two bundle politicians as ambiguous-politician (high)', () => {
    const f = checkBatch([good], [HEALTH], [JANE, JANE2], ev);
    expect(f).toEqual([
      expect.objectContaining({
        full_name: 'Jane Doe', topic_key: 'healthcare', check_id: 'ambiguous-politician', severity: 'high',
      }),
    ]);
  });
  it('writes politician_id \'\' for an ambiguous name, even though one namesake would otherwise match', () => {
    expect(toStanceRows([good], [HEALTH], [JANE, JANE2])).toEqual([
      { full_name: 'Jane Doe', politician_id: '', topic_key: 'healthcare', value: 2, reasoning: good.reasoning, evidence_type: 'record', source_urls: good.source_urls },
    ]);
  });

  // L3: one person listed twice in politicians.json (same id — e.g. given by --race and by
  // --politician) is one person, not two namesakes.
  it('does not call one person listed twice (same politician_id) ambiguous', () => {
    expect(checkBatch([good], [HEALTH], [JANE, { ...JANE, race_id: null }], ev)).toEqual([]);
    expect(toStanceRows([good], [HEALTH], [JANE, { ...JANE, race_id: null }])[0].politician_id).toBe('p1');
  });
});

// I3: one normalizer (normName / normTopic / stanceKey from researchVerifier) for gate and verifier.
describe('checkBatch / toStanceRows — shared normalizer', () => {
  it('matches a trailing-space, odd-case name and topic to the bundle and to its evidence', () => {
    const row = { ...good, full_name: 'jane  doe ', topic_key: 'Healthcare' };
    expect(checkBatch([row], [HEALTH], [JANE], [{ ...ev[0], full_name: 'Jane Doe ' }])).toEqual([]);
  });
  it('writes the bundle politician\'s canonical full_name into stances rows', () => {
    expect(toStanceRows([{ ...good, full_name: 'jane doe ' }], [HEALTH], [JANE])).toEqual([
      { full_name: 'Jane Doe', politician_id: 'p1', topic_key: 'healthcare', value: 2, reasoning: good.reasoning, evidence_type: 'record', source_urls: good.source_urls },
    ]);
  });
  it('keeps the row\'s own spelling when it matched no bundle politician', () => {
    expect(toStanceRows([{ ...good, full_name: 'Someone Else' }], [HEALTH], [JANE])[0]).toMatchObject({ full_name: 'Someone Else', politician_id: '' });
  });

  // R4: same idea as full_name, for topic_key.
  it('writes the bundle topic\'s canonical topic_key into stances rows', () => {
    expect(toStanceRows([{ ...good, topic_key: 'Healthcare ' }], [HEALTH], [JANE])).toEqual([
      { full_name: 'Jane Doe', politician_id: 'p1', topic_key: 'healthcare', value: 2, reasoning: good.reasoning, evidence_type: 'record', source_urls: good.source_urls },
    ]);
  });
  it('keeps the row\'s own topic_key spelling when it matched no bundle topic', () => {
    expect(toStanceRows([{ ...good, topic_key: 'no-such-topic' }], [HEALTH], [JANE])[0]).toMatchObject({ topic_key: 'no-such-topic' });
  });
});

// C1: two research rows proposing a value for one (person, topic) pair.
describe('checkBatch — duplicate-row', () => {
  it('flags BOTH rows of a duplicated pair high, even when the spellings differ only in case/space', () => {
    const f = checkBatch([good, { ...good, full_name: 'jane doe ', value: 3 }], [HEALTH], [JANE], ev);
    expect(f).toEqual([
      expect.objectContaining({ full_name: 'Jane Doe', topic_key: 'healthcare', check_id: 'duplicate-row', severity: 'high' }),
      expect.objectContaining({ full_name: 'jane doe ', topic_key: 'healthcare', check_id: 'duplicate-row', severity: 'high' }),
    ]);
  });
  // R5: a value=null sibling is not itself a proposal, but it still counts toward the pair's row
  // total — verifyEvidence joins evidence by (name, topic), not by row, so a blank row's sources
  // could otherwise verify the scored row's snippets uncounted. The null row gets no finding of
  // its own; the scored row is flagged.
  it('a value=null row with a scored sibling for the same pair still flags the scored row duplicate-row', () => {
    const f = checkBatch([good, { ...good, value: null, source_urls: [] }], [HEALTH], [JANE], ev);
    expect(f).toEqual([
      expect.objectContaining({ full_name: 'Jane Doe', topic_key: 'healthcare', check_id: 'duplicate-row', severity: 'high' }),
    ]);
  });
  it('does not flag the same person on two different topics', () => {
    const rent = { ...good, topic_key: 'housing' };
    const f = checkBatch([good, rent], [HEALTH, topic('housing', {})], [JANE],
      [...ev, { ...ev[0], topic_key: 'housing' }]);
    expect(f.map((x) => x.check_id)).not.toContain('duplicate-row');
  });
});

describe('GATE_CHECK_IDS', () => {
  it('lists every check the gate emits, including duplicate-row', () => {
    expect(GATE_CHECK_IDS).toContain('duplicate-row');
    expect(new Set(GATE_CHECK_IDS).size).toBe(GATE_CHECK_IDS.length);
  });
});

describe('a blank — value 0 with a codebook V6 reason (spec 2026-10-07 §3.2)', () => {
  const blank: ResearchRow = {
    ...good, value: 0, blank_reason: 'direction-only', evidence_type: 'blank',
    reasoning: 'Blank (direction-only). HB 1001 shows support but cannot tell rung 1 from rung 2; "the two rungs differ only in scope" here.',
  };
  it('passes a clean blank: no instrument-not-cited, no quote-not-in-snippet, no record checks', () => {
    expect(ids(blank)).toEqual([]);
  });
  it('0 without a reason is still value-out-of-range (high)', () => {
    const f = checkStanceRow({ ...blank, blank_reason: null }, { topic: HEALTH, politician: JANE, evidence: ev });
    expect(f.find((x) => x.check_id === 'value-out-of-range')).toMatchObject({ severity: 'high' });
  });
  it('refuses a reason that is not one of the six, and a reason beside a chair', () => {
    expect(ids({ ...blank, blank_reason: 'looked-hard' })).toContain('blank-reason-invalid');
    expect(ids({ ...good, blank_reason: 'no-evidence' })).toContain('blank-reason-invalid');
  });
  it("a blank's evidence_type must be blank, and blank is not a chair's evidence_type", () => {
    expect(ids({ ...blank, evidence_type: 'record' })).toContain('evidence-type-invalid');
    expect(ids({ ...good, evidence_type: 'blank' })).toContain('evidence-type-invalid');
  });
  it('a no-evidence blank may cite nothing', () => {
    expect(ids({ ...blank, blank_reason: 'no-evidence', source_urls: [] }, { evidence: [] })).toEqual([]);
  });
  it('still runs party-inference and the source checks on the examined sources', () => {
    expect(ids({ ...blank, reasoning: 'Blank; she votes with the Republican caucus.' })).toContain('party-inference');
    expect(ids({ ...blank, source_urls: ['https://a.gov/x', 'https://b.gov/y'] })).toContain('source-without-snippet');
    expect(ids({ ...blank, source_urls: ['https://vote411.org/x'] }, { evidence: [] })).toContain('pointer-only-source');
  });
  it('carries blank_reason into stances.csv rows', () => {
    expect(toStanceRows([blank], [HEALTH], [JANE])[0]).toMatchObject({ value: 0, blank_reason: 'direction-only', evidence_type: 'blank' });
  });
  it('the new check ids are ones verify-stance-research accepts from gate-findings.json', () => {
    expect(GATE_CHECK_IDS).toEqual(expect.arrayContaining(['blank-reason-invalid', 'blank-unexamined-fallback']));
  });
});

describe('blank-unexamined-fallback — a blank removes a visible chair only after its sources were examined (ruling Q3)', () => {
  const row = { full_name: 'Jane Doe', topic_key: 'healthcare', source_urls: ['https://www.a.gov/x/', 'https://c.gov/z'] };
  const all = () => true;
  it('passes when every fallback source that still loads was examined (scheme/www/slash do not matter)', () => {
    expect(checkBlankExaminedFallback({ row, displayedValue: 3, fallbackSources: ['http://a.gov/x'], fetchable: all })).toBeNull();
  });
  it('fires (high) for a fallback source the coder did not examine', () => {
    const f = checkBlankExaminedFallback({ row, displayedValue: 3, fallbackSources: ['https://a.gov/x', 'https://s1.gov/vote'], fetchable: all });
    expect(f).toMatchObject({ check_id: 'blank-unexamined-fallback', severity: 'high' });
    expect(f!.what).toContain('https://s1.gov/vote');
    expect(f!.what).not.toContain('https://a.gov/x ');
  });
  it('does not require summary sites, which can never seat a chair (ruling 2026-10-29)', () => {
    const summary = ['https://www.ontheissues.org/House/Jane_Doe.htm', 'https://en.wikipedia.org/wiki/Jane_Doe',
      'https://ballotpedia.org/Jane_Doe', 'https://www.lcv.org/congressional-scorecard/moc/jane-doe/', 'https://www.govtrack.us/congress/members/jane_doe/1'];
    expect(checkBlankExaminedFallback({ row, displayedValue: 2, fallbackSources: summary, fetchable: all })).toBeNull();
    // Her own site and a record still have to be examined.
    expect(checkBlankExaminedFallback({ row, displayedValue: 2, fallbackSources: [...summary, 'https://janedoe.com/issues'], fetchable: all })!.what)
      .toContain('https://janedoe.com/issues');
  });
  it('does not require a fallback source that no longer loads', () => {
    expect(checkBlankExaminedFallback({ row, displayedValue: 3, fallbackSources: ['https://dead.gov/gone'], fetchable: () => false })).toBeNull();
  });
  it('fires for a no-evidence blank that examined nothing while the chair cites a live page', () => {
    expect(checkBlankExaminedFallback({ row: { ...row, source_urls: [] }, displayedValue: 2, fallbackSources: ['https://s1.gov/a'], fetchable: all }))
      .toMatchObject({ check_id: 'blank-unexamined-fallback' });
  });
  it('canonicalUrl ignores scheme, www, a trailing slash and the fragment, but keeps the query', () => {
    expect(canonicalUrl('https://www.A.gov/x/#top')).toBe(canonicalUrl('http://a.gov/x'));
    expect(canonicalUrl('https://a.gov/x?id=1')).not.toBe(canonicalUrl('https://a.gov/x?id=2'));
  });
});

describe('instrument-not-cited: South Carolina bare bill numbers (2026-11-10)', () => {
  const snip = (t: string) => [{ ...ev[0], snippet: `${t} South Carolina General Assembly bill documents sponsors history status` }];
  it('reads "H 3003" as an instrument and matches LegiScan "H3003" or the journal "H. 3003"', () => {
    const row = { ...good, reasoning: 'Co-sponsor of SC H 3003 (2011) as filed.' };
    expect(ids(row, { evidence: snip('LegiScan SC 119th General Assembly H3003: Jane Doe is listed as a sponsor.') })).not.toContain('record-no-instrument');
    expect(ids(row, { evidence: snip('LegiScan SC 119th General Assembly H3003: Jane Doe is listed as a sponsor.') })).not.toContain('instrument-not-cited');
    expect(ids(row, { evidence: snip('H. 3003 -- Reps. Doe and Roe: A BILL TO AMEND') })).not.toContain('instrument-not-cited');
    expect(ids(row, { evidence: snip('LegiScan SC 119th General Assembly H3030: Jane Doe is listed as a sponsor.') })).toContain('instrument-not-cited');
  });
  it('reads a bare "S 108" as naming an instrument, and matches LegiScan "S0108"', () => {
    const row = { ...good, reasoning: 'Co-sponsor of SC S 108 (2022) as filed.' };
    expect(ids(row, { evidence: snip('LegiScan SC 124th General Assembly S0108: Jane Doe is listed as a sponsor.') })).not.toContain('record-no-instrument');
    expect(ids(row, { evidence: snip('LegiScan SC 124th General Assembly S0108: Jane Doe is listed as a sponsor.') })).not.toContain('instrument-not-cited');
  });
  it('Colorado: a vote line printing HB23-1219 cites the HB 1219 the reasoning names (co-01)', () => {
    const row = { ...good, reasoning: 'Voted no on HB 1219 (2023), the waiting-period bill.' };
    const line = 'Colorado House vote 24468 (2023A), HB23-1219 - Third reading - Bill (2023-03-01): Jane Doe voted No.';
    expect(ids(row, { evidence: snip(line) })).not.toContain('instrument-not-cited');
    expect(ids({ ...row, reasoning: 'Voted no on HB 1220 (2023).' }, { evidence: snip(line) })).toContain('instrument-not-cited');
  });
  it('Colorado: "SB 25-003" with a space reads as SB 3 (co-01)', () => {
    const row = { ...good, reasoning: 'Voted no on the type ban in SB 25-003 (2025).' };
    const line = 'Colorado Senate vote 22250 (2025A), SB25-003 - Third reading - Bill (2025-02-18): Jane Doe voted No.';
    expect(ids(row, { evidence: snip(line) })).not.toContain('instrument-not-cited');
    expect(ids(row, { evidence: snip(line.replace('SB25-003', 'SB25-004')) })).toContain('instrument-not-cited');
  });
  it('Colorado: a sponsorship cited on the bill page leg.colorado.gov/bills/hb25-1164 cites HB 1164 (co-01)', () => {
    const page = 'https://leg.colorado.gov/bills/hb25-1164';
    const row = { ...good, reasoning: 'Co-sponsored HB 1164 (2025), the carry bill.', source_urls: [page] };
    const sponsors = 'Rep. C. Richardson | Rep. J. Doe | Rep. T. Winter Co-Sponsor (None) Quick Links';
    expect(ids(row, { evidence: [{ ...ev[0], source_url: page, snippet: sponsors }] })).not.toContain('instrument-not-cited');
    expect(ids({ ...row, reasoning: 'Co-sponsored HB 1165 (2025).' }, { evidence: [{ ...ev[0], source_url: page, snippet: sponsors }] })).toContain('instrument-not-cited');
    // Another host's address, or a vote page's #fragment, stands for nothing.
    const other = 'https://example.com/bills/hb25-1164';
    expect(ids({ ...row, source_urls: [other] }, { evidence: [{ ...ev[0], source_url: other, snippet: sponsors }] })).toContain('instrument-not-cited');
    const vote = 'https://leg.colorado.gov/bill_votes/22181#HB25-1164';
    expect(ids({ ...row, source_urls: [vote] }, { evidence: [{ ...ev[0], source_url: vote, snippet: sponsors }] })).toContain('instrument-not-cited');
  });
  it('congress.gov: a sponsorship cited on the bill page cites the number the page never prints (border-security)', () => {
    const list = 'Rep. Fitzpatrick, Brian K. [PA-1], Rep. Rose, John W. [TN-6], Rep. Doe, Jane [TX-31], Rep. Reschenthaler, Guy [PA-14], '
      + 'Rep. Meuser, Daniel [PA-9], Rep. Smith, Jason [MO-8], Rep. Long, Billy [MO-7]';
    const at = (reasoning: string, url: string) => ids({ ...good, reasoning, source_urls: [url] },
      { evidence: [{ ...ev[0], source_url: url, snippet: list }] });
    const B = 'https://www.congress.gov/bill/117th-congress';
    expect(at('Co-sponsored H.R. 1259 (2021).', `${B}/house-bill/1259`)).toEqual([]);
    expect(at('Co-sponsored S. 4022 (2022).', `${B}/senate-bill/4022/cosponsors`)).toEqual([]);
    expect(at('Co-sponsored H.Res. 676 (2021).', `${B}/house-resolution/676`)).toEqual([]);
    expect(at('Co-sponsored S.J.Res. 41 (2021).', `${B}/senate-joint-resolution/41`)).toEqual([]);
    // Another number, the other chamber, another kind of measure, and another host are not that bill.
    expect(at('Co-sponsored H.R. 125 (2021).', `${B}/house-bill/1259`)).toEqual(['instrument-not-cited']);
    expect(at('Co-sponsored S. 1259 (2021).', `${B}/house-bill/1259`)).toEqual(['instrument-not-cited']);
    expect(at('Co-sponsored H.R. 676 (2021).', `${B}/house-resolution/676`)).toEqual(['instrument-not-cited']);
    expect(at('Co-sponsored H.R. 1259 (2021).', 'https://example.org/bill/117th-congress/house-bill/1259')).toEqual(['instrument-not-cited']);
  });
});

describe('state resolutions headed in capitals with "NO." (2020-election, 2026-12-23)', () => {
  const ids = (t: string) => extractInstrumentIdentifiers(t).map(canonicalizeInstrumentId);
  it('reads the Michigan and Pennsylvania headings as the short form a coder writes', () => {
    expect(ids('HOUSE RESOLUTION NO. 325 Reps. Arbit')).toContain('hr325');
    expect(ids('HOUSE RESOLUTION No. 7 Session of 2021')).toContain('hr7');
    expect(ids('SENATE RESOLUTION NO.3 Senators Hollier')).toContain('sr3');
    expect(ids('SENATE CONCURRENT RESOLUTION NO. 3 Senators')).toContain('scr3');
    expect(ids('2021 SENATE RESOLUTION 3 January 21, 2021')).toContain('sr3');
    expect(ids('HOUSE CONCURRENT RESOLUTION 2033')).toContain('hcr2033');
    expect(ids('House Resolution No. 2 100TH GENERAL ASSEMBLY')).toContain('hr2');
  });
  it('never reads a House resolution without "No." as the federal bill H.R.', () => {
    expect(ids('House Resolution 5')).not.toContain('hr5');
    expect(ids('HOUSE RESOLUTION 5')).not.toContain('hr5');
    expect(ids('H. RES. 5')).not.toContain('hr5');
  });
});

describe('Wisconsin page titles: "2025 Assembly Bill 325"', () => {
  const ids = (t: string) => extractInstrumentIdentifiers(t).map(canonicalizeInstrumentId);
  it('reads the spelled-out Assembly bill as the AB number', () => {
    expect(ids('2025 Assembly Bill 325 Skip navigation Home')).toContain('ab325');
  });
  it('keeps a longer number apart, and reads no bill without a number', () => {
    expect(ids('2025 Assembly Bill 3250')).not.toContain('ab325');
    expect(ids('the Assembly Bill Drafting Manual')).toEqual([]);
  });
});
