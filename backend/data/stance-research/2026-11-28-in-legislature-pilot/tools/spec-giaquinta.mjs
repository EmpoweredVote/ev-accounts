// Philip Giaquinta — Indiana House District 80, House Minority Leader. Pilot pass 2026-11-28.
// OWED on 2026-12-01 (LegiScan): his sponsored bills (LegiScan people id 5569) — look for an authored
// minimum-wage, redistricting-commission or cannabis bill; his SB 1 (2022 ss) and HB 1608 (2023) votes.
// Lead not usable: the 2024 agenda speech ($15 minimum wage) is a dead URL with no archived copy.
const ABORT = 'https://indianahousedemocrats.org/news-media/giaquinta-statement-on-house-passage-of-abortion-ban';
const MJ = 'https://web.archive.org/web/20230929103842/https://indianahousedemocrats.org/news-media/republicans-reject-marijuana-legalization-in-indiana';
const TAX = 'https://www.indianahousedemocrats.org/news/giaquinta-statement-on-thompson-amendment-36-to-senate-bill-1';

const SWEEP = 'This pilot pass read the House caucus press releases on GiaQuinta (current site and archived copies) and searched Indiana news coverage, and found no authored bill, vote on a single-subject instrument or statement of his that answers this question. His sponsorships and floor votes have not yet been checked against LegiScan (owed once the query quota resets on 2026-12-01).';
const OWN_WORDS_ONLY = 'At the state level this topic can be seated only by the member\'s own words (no state lever). ' + SWEEP;
const MW = SWEEP + ' A $15 minimum wage appears in reporting on his caucus\'s 2024 agenda, but the speech itself is no longer online, and $15 alone would not separate a fixed higher floor from one indexed to living costs.';

const blanks = {
  'ai-regulation': SWEEP, 'campaign-finance': SWEEP, 'childcare': SWEEP, 'civil-rights': SWEEP, 'climate-change': SWEEP,
  'data-centers': SWEEP, 'deportation': OWN_WORDS_ONLY, 'economic-development': SWEEP, 'fossil-fuels': SWEEP,
  'growth-and-development': SWEEP, 'healthcare': SWEEP, 'homelessness': SWEEP, 'housing': SWEEP,
  'jail-capacity': SWEEP, 'judicial-criminal-justice': SWEEP, 'medicare/aid': SWEEP, 'misinformation': SWEEP,
  'redistricting': SWEEP, 'religious-freedom': SWEEP, 'rent-regulation': SWEEP, 'same-sex-marriage': SWEEP,
  'school-vouchers': SWEEP, 'social-security': OWN_WORDS_ONLY, 'tariffs': OWN_WORDS_ONLY, 'trans-athletes': SWEEP,
  'transportation-priorities': SWEEP, 'ukraine-support': OWN_WORDS_ONLY, 'voting-rights': SWEEP, '2020-election': SWEEP,
  'border-security': OWN_WORDS_ONLY, 'education-curriculum': SWEEP, 'education-library-books': SWEEP,
  'education-gender-identity': SWEEP, 'education-equity-programs': SWEEP, 'education-school-police': SWEEP,
  'education-charter-authorization': SWEEP, 'education-school-budget': SWEEP, 'education-ai': SWEEP,
  'defense-spending': OWN_WORDS_ONLY, 'military-intervention': OWN_WORDS_ONLY, 'gun-policy': SWEEP,
  'israel-military-aid': OWN_WORDS_ONLY, 'minimum-wage': MW, 'ranked-choice-voting': SWEEP,
};

export default {
  full_name: 'Philip Giaquinta',
  rows: [
    {
      topic_key: 'abortion', value: 0, blank_reason: 'direction-only',
      reasoning: 'On the House passage of the 2022 abortion ban (Senate Bill 1) GiaQuinta said "I stand against any policy that would further police or control your right to choose." That opposes the ban, which rules out the ban chairs, but names no gestational limit, so it does not separate legal-at-every-stage from legal-through-the-second-trimester or the first-trimester chair.',
      sources: [ABORT],
      evidence: [{ url: ABORT, from: '“To the fearful Hoosiers', to: 'control your right to choose.' }],
    },
    {
      topic_key: 'cannabis-policy', value: 0, blank_reason: 'adjacent-chairs',
      reasoning: 'After a 2023 legalization proposal failed, GiaQuinta said "legalizing marijuana" would "bring Indiana into the 21st Century and boost our economy" and help medical users. Support for legalization with an economic payoff fits both "Legalize recreational cannabis and regulate it through a licensed, taxed commercial market" and the minimal-restriction chair, and he named neither licensing nor taxation.',
      sources: [MJ],
      evidence: [{ url: MJ, from: 'Indiana House Democratic Leader Phil GiaQuinta', to: 'medical marijuana can change lives.' }],
    },
    {
      topic_key: 'taxes', value: 0, blank_reason: 'direction-only',
      reasoning: 'GiaQuinta opposed the 2025 property-tax bill (Senate Bill 1) as "a tax hike in disguise" that gives businesses a break while "working Hoosiers get crumbs". Objecting to who bears local income tax does not say whether he would raise taxes on high earners, hold the system as it is, or cut rates, so no chair is pinned.',
      sources: [TAX],
      evidence: [{ url: TAX, from: '"Let\'s be real: Senate Bill 1 is a tax hike in disguise.', to: 'working Hoosiers get crumbs.' }],
    },
    ...Object.entries(blanks).map(([topic_key, reasoning]) => ({ topic_key, value: 0, blank_reason: 'no-evidence', reasoning })),
  ],
};
