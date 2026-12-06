// Matt Pierce — Indiana House District 61 (Bloomington). Pilot batch 2, 2026-11-29.
// Tier-1 source: LWV candidate forum, 2026-03-23, On the Record (transcript file in
// data/stance-research/otr-transcripts/politician/matt-pierce/). Snippets below are copied from it verbatim.
// OWED on 2026-12-01 (LegiScan): his feed-in-tariff bills (climate-change), any civil-rights bill adding
// sexual orientation / gender identity he co-authored (same-sex-marriage chair 1 clause), his Dec 2025
// LSA-map amendment to HB 1032, and his sponsorship list.
const OTR = 'https://ontherecord.empowered.vote/meetings/9d4c9fdb-cbec-4d10-b0a5-3455c6db752d';
const IPM_REDIST = 'https://www.ipm.org/news/2025-12-04/redistricting-bill-moves-towards-house-passage-despite-democrats-attempt-to-stall';

const T = {
  econ: 'Well, I think if you get back to the Indiana Economic Development Corporation, one of the biggest problems is they just got into this mindset of we\'re going to get the Fortune 500 company to come build a big factory here because we\'re going to give them these tremendous benefits. We will outbid the corporate welfare that we\'ll give to the people to get them here. And they ignored the ability of the small businesses, the startups right here.',
  econ2: 'And so I think that we need to redirect our efforts so that small businesses, that business that is prospering and it needs to get to the next level but it needs some help to get there, how do we help them do that? And then... We have to make sure that that assistance gets out across the state.',
  schools: 'affordable housing which we know is a big issue accessible and affordable health care is another thing people are crying out for we need to support our public schools not private schools we shouldn\'t be diverting our money away from our public schools we need to defend academic freedom and free speech on the IU campus',
  climate: 'And so I served for a long time on the Environmental Affairs Committee, and then I had an opportunity to become the ranking member, Democratic member of the Utilities Committee. And I\'ve been a relentless advocate for renewable energy and moving us to a clean energy economy.',
  climate2: 'And so I\'m doing everything I can to push us to promote solar, rooftop solar. I fought the net metering law that kind of destroyed the economics of people being able to afford rooftop solar and become more independent and save money on their own energy bills on top of it.',
  marriage: 'And we went through year after year. of having to fight off this effort to take the so-called Defense of Marriage Act and put it in the state constitution. And I\'m proud that at the time, the Democrats were in the majority. I was the chair of the Courts and Criminal Code Committee, and that constitutional amendment passed out of the Senate was sent to my committee, and I killed it.',
  vote: 'Yeah, I think it\'s going to take a lot of education, particularly because, you know, over my objections, the Republicans adopted a law which took away the right of the student ID to be used as a voter ID, even though it met every exact.',
};

const SWEEP = 'This pass read Pierce\'s 2026 League of Women Voters forum transcript on On the Record and searched Indiana news coverage, and found no authored bill, vote on a single-subject instrument or statement of his that answers this question. His sponsorships and floor votes have not yet been checked against LegiScan (owed once the query quota resets on 2026-12-01).';
const OWN_WORDS_ONLY = 'At the state level this topic can be seated only by the member\'s own words (no state lever). ' + SWEEP;

const blanks = {
  'abortion': SWEEP, 'ai-regulation': SWEEP, 'campaign-finance': SWEEP, 'childcare': SWEEP, 'civil-rights': SWEEP,
  'data-centers': SWEEP, 'deportation': OWN_WORDS_ONLY, 'fossil-fuels': SWEEP, 'growth-and-development': SWEEP,
  'healthcare': SWEEP, 'homelessness': SWEEP, 'housing': SWEEP, 'jail-capacity': SWEEP,
  'judicial-criminal-justice': SWEEP, 'medicare/aid': SWEEP, 'misinformation': SWEEP, 'religious-freedom': SWEEP,
  'rent-regulation': SWEEP, 'social-security': OWN_WORDS_ONLY, 'tariffs': OWN_WORDS_ONLY, 'taxes': SWEEP,
  'trans-athletes': SWEEP, 'transportation-priorities': SWEEP, 'ukraine-support': OWN_WORDS_ONLY, '2020-election': SWEEP,
  'border-security': OWN_WORDS_ONLY, 'education-curriculum': SWEEP, 'education-library-books': SWEEP,
  'education-gender-identity': SWEEP, 'education-equity-programs': SWEEP, 'education-school-police': SWEEP,
  'education-charter-authorization': SWEEP, 'education-school-budget': SWEEP, 'education-ai': SWEEP,
  'cannabis-policy': SWEEP, 'defense-spending': OWN_WORDS_ONLY, 'military-intervention': OWN_WORDS_ONLY,
  'gun-policy': SWEEP, 'israel-military-aid': OWN_WORDS_ONLY, 'minimum-wage': SWEEP, 'ranked-choice-voting': SWEEP,
};

export default {
  full_name: 'Matt Pierce',
  rows: [
    {
      topic_key: 'economic-development', value: 2, evidence_type: 'statement',
      reasoning: 'At a 2026 League of Women Voters forum Pierce faulted the Indiana Economic Development Corporation for a mindset of luring "the Fortune 500 company" with "tremendous benefits" and "corporate welfare" while it "ignored the ability of the small businesses, the startups right here", and said "we need to redirect our efforts so that small businesses" get help to reach the next level, across the state. Backing small and local businesses while rejecting large incentives for outside employers is the chair "Help small and local businesses grow, but don\'t offer subsidies to attract large outside companies."',
      sources: [OTR],
      evidence: [{ url: OTR, literal: T.econ }, { url: OTR, literal: T.econ2 }],
      quote_text: T.econ2,
      quote_deidentified: T.econ2,
      editor_note: 'Answers how the state should support economic development with a concrete lever: redirect the state\'s economic development effort to helping existing small businesses grow, statewide. It matches his chair on file, which favours local businesses over incentives for large outside firms. Verbatim from a 2026 candidate forum transcript, no edits.',
    },
    {
      topic_key: 'school-vouchers', value: 0, blank_reason: 'adjacent-chairs',
      reasoning: 'Pierce said "we need to support our public schools not private schools we shouldn\'t be diverting our money away from our public schools". That opposes vouchers, but it fits both "Eliminating voucher programs that divert taxpayer money from public schools" and "Opposing voucher programs and blocking their expansion, without moving to eliminate existing ones"; he did not say whether existing vouchers should end.',
      sources: [OTR],
      evidence: [{ url: OTR, literal: T.schools }],
    },
    {
      topic_key: 'climate-change', value: 0, blank_reason: 'direction-only',
      reasoning: 'Pierce calls himself "a relentless advocate for renewable energy", says he pushes rooftop solar, fought the law that cut net metering, and filed feed-in-tariff bills letting renewable producers sell into the grid. That is strongly pro-clean-energy, but it does not separate mandates with deadlines from subsidies and public investment or from grid access reform; the feed-in-tariff bills themselves have not been read yet (owed from LegiScan).',
      sources: [OTR],
      evidence: [{ url: OTR, literal: T.climate }, { url: OTR, literal: T.climate2 }],
    },
    {
      topic_key: 'same-sex-marriage', value: 0, blank_reason: 'compound-partial',
      reasoning: 'As House Courts committee chair Pierce refused a hearing to the proposed constitutional ban on same-sex marriage ("I killed it"), which evidences support for marriage equality. The chair "Guarantee same-sex couples full legal equality — equal marriage plus protection from discrimination (such as in jobs and housing)" also needs the job and housing protections, which this pass has not found in his record, so it cannot separate that chair from "Guarantee same-sex marriage the same benefits and protections as any other marriage".',
      sources: [OTR],
      evidence: [{ url: OTR, literal: T.marriage }],
    },
    {
      topic_key: 'redistricting', value: 0, blank_reason: 'direction-only',
      reasoning: 'Pierce has repeatedly moved amendments for a nonpartisan redistricting system, in December 2025 one in which nonpartisan legislative staff would draw the maps. Staff-drawn maps that the legislature still enacts are not "independent citizens\' commissions with no elected officials involved at any level", nor a commission "with equal representation from both major parties", and no other chair describes them. It rules out partisan drawing only.',
      sources: [IPM_REDIST],
      evidence: [{ url: IPM_REDIST, from: '“The eyes are upon us for the moment.', to: 'Pierce urged lawmakers to “break the fever.”' }],
    },
    {
      topic_key: 'voting-rights', value: 0, blank_reason: 'direction-only',
      reasoning: 'Pierce opposed the 2025 law that ended student IDs as voter identification. Indiana already requires photo ID, and objecting to narrowing the accepted IDs does not say which identification rule he would set.',
      sources: [OTR],
      evidence: [{ url: OTR, literal: T.vote }],
    },
    ...Object.entries(blanks).map(([topic_key, reasoning]) => ({ topic_key, value: 0, blank_reason: 'no-evidence', reasoning })),
  ],
};
