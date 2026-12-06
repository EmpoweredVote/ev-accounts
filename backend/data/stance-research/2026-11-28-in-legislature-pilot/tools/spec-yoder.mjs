// Shelli Yoder — Indiana Senate District 40, Senate Minority Leader. Pilot pass 2026-11-28.
// OWED on 2026-12-01 (LegiScan): SB 208 (2024) sponsor line (primary sponsor); HB 1041 (2025) Senate roll
// call 334 (2025-04-03, 42-6; saved copy in 2026-09-25-shadow-yoder shows Yoder Nay); her SB 1 (2022 ss)
// votes; and a sponsor search for her childcare-funding bills.
const AGENDA24 = 'https://indianasenatedemocrats.org/senator-yoders-2024-legislative-agenda-hoosiers-deserve-to-thrive-in-place-and-personhood/';
const LETTER = 'https://indianasenatedemocrats.org/open-letter-from-senator-shelli-yoder-on-the-indiana-abortion-ban/';
const WVPE = 'https://www.wvpe.org/wvpe-news/2026-04-24/senate-minority-leader-criticizes-new-laws-during-legislative-recap-in-goshen';
const WFYI_SB2 = 'https://www.wfyi.org/health/2025-02-18/indiana-senate-passes-medicaid-hip-overhaul-despite-concerns-about-access-coverage';
const ICC_IMM = 'https://indianacapitalchronicle.com/2026/01/27/immigration-enforcement-bill-clears-indiana-senate-amid-national-ice-controversy/';
const ICC_SB10 = 'https://indianacapitalchronicle.com/2025/04/08/senate-sends-vote-center-study-student-id-voting-ban-income-tax-cuts-to-governor/';
const CHALK_1041 = 'https://www.chalkbeat.org/indiana/2022/5/24/23140195/indiana-transgender-girls-youth-sports-ban-holcomb-veto-override/';
const CHILDCARE = 'https://indianasenatedemocrats.org/senator-shelli-yoder-demands-action-on-fssa-child-care-waitlist/';
const REDIST = 'https://indianasenatedemocrats.org/indiana-is-not-a-political-playground-for-dc-politicians-yoder-criticizes-mid-decade-redistricting-effort/';

const SWEEP = 'This pilot pass read Yoder\'s official Senate press releases (caucus pages 1-4 and her 2024 legislative agenda) and searched Indiana news coverage, and found no authored bill, vote on a single-subject instrument or statement of hers that answers this question. Her sponsorships and floor votes have not yet been checked against LegiScan (owed once the query quota resets on 2026-12-01).';
const OWN_WORDS_ONLY = 'At the state level this topic can be seated only by the member\'s own words (no state lever). ' + SWEEP;

const blanks = {
  'ai-regulation': SWEEP, 'campaign-finance': SWEEP, 'civil-rights': SWEEP, 'climate-change': SWEEP + ' Her 2022 bill SB 170 (divest the state pension fund from the largest fossil fuel reserve holders) is about pension investments, not how far government should push clean energy.',
  'economic-development': SWEEP, 'fossil-fuels': SWEEP + ' SB 170 (2022), her pension-divestment bill, does not say how much fossil fuel should be produced, which is what every chair answers.',
  'growth-and-development': SWEEP, 'healthcare': SWEEP, 'homelessness': SWEEP, 'housing': SWEEP,
  'jail-capacity': SWEEP, 'judicial-criminal-justice': SWEEP, 'misinformation': SWEEP, 'religious-freedom': SWEEP,
  'rent-regulation': SWEEP, 'same-sex-marriage': SWEEP, 'social-security': OWN_WORDS_ONLY, 'tariffs': OWN_WORDS_ONLY,
  'taxes': SWEEP, 'transportation-priorities': SWEEP, 'ukraine-support': OWN_WORDS_ONLY, '2020-election': SWEEP,
  'border-security': OWN_WORDS_ONLY, 'education-curriculum': SWEEP, 'education-library-books': SWEEP,
  'education-gender-identity': SWEEP, 'education-equity-programs': SWEEP, 'education-school-police': SWEEP,
  'education-charter-authorization': SWEEP, 'education-school-budget': SWEEP, 'education-ai': SWEEP,
  'cannabis-policy': SWEEP, 'defense-spending': OWN_WORDS_ONLY, 'military-intervention': OWN_WORDS_ONLY,
  'gun-policy': SWEEP, 'israel-military-aid': OWN_WORDS_ONLY, 'minimum-wage': SWEEP, 'ranked-choice-voting': SWEEP,
};

export default {
  full_name: 'Shelli Yoder',
  rows: [
    {
      topic_key: 'abortion', value: 2, evidence_type: 'record',
      reasoning: 'Yoder authored SB 208 (2024), which "Repeals most provisions of SB1 from the 2022 Special Session that banned abortion" and "lessens time limits on the procedure". The bill as filed (SB0208.01.INTR, iga.in.gov) allows abortion on the physician\'s judgment until the earlier of viability or 20 weeks after fertilization, and after that only when the physician certifies it is necessary to prevent a substantial risk to the woman. A limit at viability with a health exception after it is the chair "keep abortion legal through the second trimester, and after that only to protect the mother\'s health"; the bill keeps a limit, so it is not the no-limit chair. Her 2024 open letter says "every individual has a natural right to their own body" but names no gestational limit. Her primary-sponsor line on SB 208 is owed from LegiScan (quota resets 2026-12-01).',
      sources: [AGENDA24, LETTER],
      evidence: [
        { url: AGENDA24, from: 'An Overview of Senator Yoder’s Bills:', to: 'removes the 8-week limitation on the use of abortion inducing drugs.' },
        { url: LETTER, from: 'And we must ask ourselves: When does this stop?', to: 'stripped away by the hands of politicians?' },
      ],
    },
    {
      topic_key: 'trans-athletes', value: 0, blank_reason: 'direction-only',
      reasoning: 'Yoder opposed Indiana\'s 2022 ban on transgender girls in girls\' K-12 sports, calling the override vote "hateful and discriminatory", and the saved Senate roll call for HB 1041 (2025, college women\'s teams, passed 42-6) lists her as voting Nay. Opposing a ban rules out the most restrictive chairs but does not say whether eligibility should be unrestricted, documentation-based or case by case. Direction only.',
      sources: [CHALK_1041],
      evidence: [{ url: CHALK_1041, from: '“It makes no sense to me that we’ve assembled today', to: 'make children feel bad about themselves.”' }],
    },
    {
      topic_key: 'childcare', value: 0, blank_reason: 'adjacent-chairs',
      reasoning: 'Yoder called the state\'s waitlist for need-based child care vouchers (CCDF and On My Way Pre-K) "a moral failure and a fiscal disaster" and urged the 2025 budget to "ensure every child has access to the care and education they deserve". That fits both "Significantly expanding subsidies and provider grants to make childcare affordable for low- and middle-income families" and "Establishing publicly funded universal childcare", and nothing she said separates them.',
      sources: [CHILDCARE],
      evidence: [{ url: CHILDCARE, from: '“This waitlist is a moral failure and a fiscal disaster,”', to: 'That’s not just unfair—it’s absurd.”' }],
    },
    {
      topic_key: 'school-vouchers', value: 0, blank_reason: 'direction-only',
      reasoning: 'Yoder said making vouchers universal "has been disruptive to public schools and teachers" and that "If we are going to be a universal school choice state, then every school must be held to the same accountability and transparency standards". That is critical of the expansion but asks for accountability, not for ending, freezing or capping vouchers, so it does not pick among the chairs that oppose them.',
      sources: [WVPE],
      evidence: [{ url: WVPE, from: 'Yoder also said making school vouchers universal', to: 'drawing applause from the audience.' }],
    },
    {
      topic_key: 'data-centers', value: 0, blank_reason: 'direction-only',
      reasoning: 'Asked whether she would support a two-year moratorium on data centers, Yoder said "a blanket \'no,\' I think, gives us one more permission to step out of the importance of being engaged". That rules out the moratorium chair but says nothing about cost allocation, impact reviews or incentives, so no chair is pinned.',
      sources: [WVPE],
      evidence: [{ url: WVPE, from: 'When asked whether she’d support a two-year moratorium', to: 'the importance of being engaged,” Yoder added.' }],
    },
    {
      topic_key: 'medicare/aid', value: 0, blank_reason: 'direction-only',
      reasoning: 'Yoder opposed the 2025 Medicaid and Healthy Indiana Plan overhaul (SB 2), saying it was "designed to make it harder for people to access care". Opposing cuts rules out the scale-back chairs but does not show whether she would hold programs steady, expand eligibility, or go further; Medicare itself is federal.',
      sources: [WFYI_SB2],
      evidence: [{ url: WFYI_SB2, from: 'Yoder said SB 2 increase barriers', to: 'before we vote on Senate Bill 2."' }],
    },
    {
      topic_key: 'voting-rights', value: 0, blank_reason: 'direction-only',
      reasoning: 'Yoder opposed Senate Bill 10 (2025), which ended the use of public college IDs as voter identification, asking "where is the fraud? … Where is the abuse of student IDs in our elections?" Indiana already requires photo ID, and objecting to narrowing the accepted IDs does not say which identification rule she would set.',
      sources: [ICC_SB10],
      evidence: [{ url: ICC_SB10, from: 'Sen. Blake Doriot, R-Goshen, reported two sets of changes', to: 'Shelli Yoder, D-Bloomington, asked.' }],
    },
    {
      topic_key: 'deportation', value: 0, blank_reason: 'no-evidence',
      reasoning: 'Yoder\'s found statements on immigration are about the 2026 bill requiring local cooperation with federal immigration enforcement: jail holds, custody time and local costs. That is a question about local cooperation, not about whom the government should deport, so it does not answer this ladder. At the state level only her own words could seat it.',
      sources: [ICC_IMM],
      evidence: [{ url: ICC_IMM, from: '“County jails across the state are already full,”', to: 'left to absorb costs and fallout.' }],
    },
    {
      topic_key: 'redistricting', value: 0, blank_reason: 'direction-only',
      reasoning: 'Yoder\'s 2025 statement calls mid-decade redistricting "for partisan gain" reckless and says "redistricting happens after the census". That rejects drawing by whichever party controls the legislature at will, but says nothing about who should draw the maps (commission, bipartisan committee or legislature), so no chair is pinned.',
      sources: [REDIST],
      evidence: [{ url: REDIST, from: '“Indiana’s redistricting process exists to protect', to: 'erodes the foundation of fair representation.' }],
    },
    ...Object.entries(blanks).map(([topic_key, reasoning]) => ({ topic_key, value: 0, blank_reason: 'no-evidence', reasoning })),
  ],
};
