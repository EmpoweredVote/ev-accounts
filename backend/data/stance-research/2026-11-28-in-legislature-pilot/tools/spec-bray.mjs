// Rodric D Bray — Indiana Senate District 37 (Senate President Pro Tem through 2026).
// Pilot pass 2026-11-28. Record rows still OWE their LegiScan roll-call line (quota resets 2026-12-01):
//   abortion  -> SB 1 (2022 1st special session): Senate concurrence 2022-08-05, and the Young amendment
//                to strip the rape/incest exceptions (failed 18-28, late July 2022)
//   gun-policy -> HB 1296 (2022) Senate final vote / concurrence
//   education-gender-identity -> HB 1608 (2023) Senate third reading / concurrence (2023-04-10)
const IIB = 'https://www.insideindianabusiness.com/articles/qa-with-rod-bray-senates-top-leader-talks-legal-experience-decriminalizing-marijuana';
const OWN_TAX = 'https://www.indianasenaterepublicans.com/2026-bray-legislative-updates';
const FORTUNE = 'https://fortune.com/2022/08/06/indiana-becomes-first-state-to-approve-abortion-ban-post-roe/';
const SB1_FINAL = 'https://news.yahoo.com/heres-every-indiana-state-senator-024949727.html';
const SB1_AMEND = 'https://news.yahoo.com/heres-every-senator-voted-proposal-171459564.html';
const SEA1_STMT ='https://www.indianasenaterepublicans.com/statement-from-senate-president-pro-tem-rodric-bray-sea1';
const OPED_GUN = 'https://www.indianasenaterepublicans.com/op-ed-protecting-second-amendment-rights';
const HEA1296 = 'https://news.yahoo.com/gov-holcomb-signs-bill-eliminating-231200616.html';
const ICC_1608 = 'https://indianacapitalchronicle.com/2023/04/11/senate-passes-bill-requiring-school-notify-parents-of-transgender-student-requests/';
const CHALK_1041 = 'https://www.chalkbeat.org/indiana/2022/5/24/23140195/indiana-transgender-girls-youth-sports-ban-holcomb-veto-override/';
const REDIST_1118 = 'https://www.indianasenaterepublicans.com/senate-president-pro-tem-rodric-bray-regarding-redrawing-indiana-s-congressional-maps-mid-cycle';
const REDIST_1211 = 'https://www.indianasenaterepublicans.com/statement-from-senate-president-pro-tem-rodric-bray-on-house-bill-1032';

const SWEEP = 'This pilot pass read the list of press releases on Bray\'s official Senate page and his 2026 legislative update and searched Indiana news coverage, and found no vote on a single-subject instrument, authored bill or statement of his that answers this question. His floor votes have not yet been checked against LegiScan (owed once the query quota resets on 2026-12-01).';
const OWN_WORDS_ONLY = 'At the state level this topic can be seated only by the member\'s own words (no state lever). ' + SWEEP;

const blanks = {
  'ai-regulation': SWEEP, 'campaign-finance': SWEEP, 'civil-rights': SWEEP, 'climate-change': SWEEP,
  'data-centers': SWEEP, 'deportation': OWN_WORDS_ONLY, 'economic-development': SWEEP, 'fossil-fuels': SWEEP,
  'growth-and-development': SWEEP, 'healthcare': SWEEP, 'homelessness': SWEEP, 'housing': SWEEP,
  'jail-capacity': SWEEP, 'judicial-criminal-justice': SWEEP, 'medicare/aid': SWEEP, 'misinformation': SWEEP,
  'religious-freedom': SWEEP, 'rent-regulation': SWEEP, 'same-sex-marriage': SWEEP,
  'social-security': OWN_WORDS_ONLY, 'tariffs': OWN_WORDS_ONLY, 'transportation-priorities': SWEEP,
  'ukraine-support': OWN_WORDS_ONLY, 'voting-rights': SWEEP, '2020-election': SWEEP, 'border-security': OWN_WORDS_ONLY,
  'education-curriculum': SWEEP, 'education-library-books': SWEEP, 'education-equity-programs': SWEEP,
  'education-school-police': SWEEP, 'education-charter-authorization': SWEEP, 'education-school-budget': SWEEP,
  'education-ai': SWEEP, 'defense-spending': OWN_WORDS_ONLY, 'military-intervention': OWN_WORDS_ONLY,
  'israel-military-aid': OWN_WORDS_ONLY, 'minimum-wage': SWEEP, 'ranked-choice-voting': SWEEP,
};

export default {
  full_name: 'Rodric D Bray',
  rows: [
    {
      topic_key: 'cannabis-policy', value: 3, evidence_type: 'statement',
      reasoning: 'In an April 2025 Indiana Lawyer interview Bray said he is "unconvinced that legalizing marijuana and saying this is an okay product is good for the state of Indiana", and that "it would be a smart move, based on where we are in that space right now, that we decriminalize small amounts of marijuana", suggesting it could be "an infraction or something like that". Ending criminal penalties for small possession while opposing legalization of the product is the chair "Remove criminal penalties for personal possession, replacing them with civil fines, but keep commercial sales illegal." He framed it as his own view, not his caucus\'s, and said it was "something I would consider", so the chair rests on his words, not a vote.',
      sources: [IIB],
      evidence: [{ url: IIB, from: 'With regard to marijuana, it', to: 'That’s something I would consider.' }],
      quote_text: 'I think that it would be a smart move, based on where we are in that space right now, that we decriminalize small amounts of marijuana. I don’t think that needs to be criminal at this point. Maybe it’s an infraction or something like that, because people are obviously buying it legally in other parts of the country, can’t possess it when you come back here.',
      quote_deidentified: 'I think that it would be a smart move, based on where we are in that space right now, that we decriminalize small amounts of marijuana. I don’t think that needs to be criminal at this point. Maybe it’s an infraction or something like that, because people are obviously buying it legally in other parts of the country, can’t possess it when you come back here.',
      editor_note: 'Answers how cannabis should be regulated with a concrete lever: make small-amount possession a non-criminal infraction, which matches the decriminalize-but-not-legalize stance on file. Verbatim from an Indiana Lawyer interview, no edits.',
    },
    {
      topic_key: 'taxes', value: 4, evidence_type: 'statement',
      reasoning: 'On his own Senate page Bray writes that he "supported a plan to cut Indiana\'s income tax to one of the lowest rates in the country", the 2023 law that lowers the rate every year until it reaches 2.9% in 2027, plus property-tax relief in 2025. Cutting the main income-tax rate every resident pays is the chair "Cut taxes broadly, including the main rates most people pay". Nothing he wrote calls for shrinking what government does, so the next chair up is not evidenced.',
      sources: [OWN_TAX],
      evidence: [{ url: OWN_TAX, from: 'That\'s why I\'ve supported many new laws', to: 'among the lowest rates in the country.' }],
    },
    {
      topic_key: 'abortion', value: 4, evidence_type: 'record',
      reasoning: 'Bray voted yes on concurrence with Senate Bill 1 (2022 special session), which bans abortion "except in the cases of rape, incest or to protect the life of the pregnant person", and days earlier voted no on the amendment to strip the rape and incest exceptions (a yes vote there was the vote to restrict further). After the final vote he called the law "a huge opportunity" to build on. Backing the ban while keeping its rape, incest and life exceptions is the chair "ban abortion except in cases of rape, incest, or a serious risk to the mother\'s life", and his vote against the no-exceptions amendment rules out the chair above it. Both votes are from the Indianapolis Star\'s published roll calls; the LegiScan roll-call lines are a further check once the quota resets (2026-12-01).',
      sources: [SB1_FINAL, SB1_AMEND, FORTUNE],
      evidence: [
        { url: SB1_FINAL, from: 'Here\'s how every member of the Indiana Senate voted', to: 'Rodric Bray, R-Martinsville' },
        { url: SB1_AMEND, from: 'Here\'s how every senator voted on the amendment.', to: 'Rodric Bray, R-Martinsville' },
        { url: FORTUNE, from: 'Rep. Renee Pack speaks before', to: 'to protect the life of the pregnant person.' },
        { url: FORTUNE, from: '“Happy to be completed with this', to: 'as we go forward from here.”' },
      ],
    },
    {
      topic_key: 'gun-policy', value: 5, evidence_type: 'record',
      reasoning: 'House Bill 1296 (2022) ended Indiana\'s license requirement to carry a handgun, so anyone who could lawfully carry with a permit may carry without one. Bray\'s own 2018 op-ed says "I fully support the Second Amendment and believe Hoosiers have the right to carry a gun", and that he authored Senate Bill 237 to lengthen the carry license and let license holders buy guns without a background check at every purchase. Permitless carry is the chair "Repeal major gun restrictions and let adults carry a firearm without a permit." His roll-call vote on HB 1296 is owed a LegiScan line (quota resets 2026-12-01); note he held the same idea back in 2021, citing police opposition.',
      sources: [HEA1296, OPED_GUN],
      evidence: [
        { url: HEA1296, from: 'Starting in July, anyone who legally could carry', to: 'unless they had done so to purchase a handgun.' },
        { url: OPED_GUN, from: 'By State Sen. Rodric Bray', to: 'every time a gun was purchased.' },
      ],
    },
    {
      topic_key: 'education-gender-identity', value: 4, evidence_type: 'record',
      reasoning: 'House Bill 1608 (2023) requires schools to tell parents within five business days when a student asks to change a name or pronouns. Bray\'s Senate removed the earlier requirement that schools get parental consent first; he told reporters lawmakers weighed acrimonious divorces in removing that language. Mandatory notification without consent is the chair "Require staff to notify parents whenever a student asks to be treated as a different gender at school", and dropping consent rules out the written-permission chair above it. The bill also bans human sexuality instruction through grade 3, so it is not single-subject; his roll-call vote is owed a LegiScan line (quota resets 2026-12-01).',
      sources: [ICC_1608],
      evidence: [{ url: ICC_1608, from: 'House Bill 1608 would require schools', to: 'in removing that language.' }],
    },
    {
      topic_key: 'trans-athletes', value: 0, blank_reason: 'direction-only',
      reasoning: 'The 2022 veto override of House Enrolled Act 1041 (Senate 32-15) bans transgender girls from girls\' K-12 teams, but the law "doesn\'t prevent transgender boys from playing on boys sports teams". The chair "require transgender athletes to compete only on teams matching their biological sex" covers every transgender athlete, so the bill is narrower than that chair, and no other chair describes it. His own vote is also not yet confirmed. Direction only.',
      sources: [CHALK_1041],
      evidence: [{ url: CHALK_1041, from: 'The veto was overridden largely on party lines', to: 'nor does it affect college sports.' }],
    },
    {
      topic_key: 'redistricting', value: 0, blank_reason: 'no-evidence',
      reasoning: 'Bray\'s statements on the 2025 mid-cycle map (House Bill 1032, defeated in the Senate) say only that he and many in his caucus "do not feel that redrawing our Congressional districts mid-cycle is the best way" to keep a congressional majority. That is about timing and tactics. Neither statement says who should draw districts or under what rules, which is the question every chair answers.',
      sources: [REDIST_1118, REDIST_1211],
      evidence: [
        { url: REDIST_1118, from: '"However, many in my caucus', to: 'give President Trump another Republican in Congress.' },
        { url: REDIST_1211, from: 'STATEHOUSE (Dec. 11, 2025)', to: 'to achieve that outcome.' },
      ],
    },
    {
      topic_key: 'school-vouchers', value: 0, blank_reason: 'no-evidence',
      reasoning: 'Indiana made Choice Scholarships universal in the 2025 budget (HEA 1001), but a budget is not a single-subject instrument, and the coverage found reports Bray\'s Senate first leaving universal eligibility out over cost and then accepting it in conference. No statement of Bray\'s found says which chair he holds. ' + SWEEP,
    },
    {
      topic_key: 'childcare', value: 0, blank_reason: 'direction-only',
      reasoning: 'Bray\'s own page says he supported laws "to reduce regulations and make it easier for more child care centers to open" and a new employer-based child care tax credit. That leans away from publicly funded universal childcare but describes none of the five chairs: an employer credit is neither a targeted family subsidy nor a no-subsidy market. Direction only.',
      sources: [OWN_TAX],
      evidence: [{ url: OWN_TAX, from: 'Access to affordable child care is another issue', to: 'employer-based child care tax credit .' }],
    },
    ...Object.entries(blanks).map(([topic_key, reasoning]) => ({ topic_key, value: 0, blank_reason: 'no-evidence', reasoning })),
  ],
};
