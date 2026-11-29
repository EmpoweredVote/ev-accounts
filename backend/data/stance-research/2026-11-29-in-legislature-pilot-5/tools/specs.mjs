// Pilot batch 5, 2026-11-29: Spencer Deery (Senate), Chris Campbell and Jeffrey Thompson (House).
// Build one person with: WHO=deery|campbell|thompson node tools/build.mjs tools/specs.mjs
// OWED on 2026-12-01 (LegiScan): Deery's HB 1041 (2025) Senate sponsor line; Campbell's SB 285 (2024) and
// SB 197 (2025) House votes and HB 1238 author line; Thompson's HB 1001 (2023, 2025) author lines.
// ⚠ Deery's iVoterGuide answers sit far from his name on the page (header and abortion answer only), so the
// verifier's 500-character name-proximity test will likely fail them: expect `below-threshold` review.
const IVG = 'https://ivoterguide.com/candidate/61082/race/15385/election/891';
const CAMPBELL_SB285 = 'https://www.indianahousedemocrats.org/news/campbell-strongly-opposes-bill-criminalizing-homelessness';
const CAMPBELL_SB197 = 'https://indianahousedemocrats.org/news/campbell-homeless-lives-matter-too';
const CHALK25 = 'https://www.chalkbeat.org/indiana/2025/04/24/vouchers-for-all-start-in-2026-budget-year/';
const WFYI23 = 'https://www.wfyi.org/news/articles/house-gop-unveils-budget-proposal-including-big-eduction-increases-and-accelerated-tax-cuts';

const STATE_TOPICS = ['abortion', 'ai-regulation', 'campaign-finance', 'childcare', 'civil-rights', 'climate-change',
  'data-centers', 'deportation', 'economic-development', 'fossil-fuels', 'growth-and-development', 'healthcare',
  'homelessness', 'housing', 'jail-capacity', 'judicial-criminal-justice', 'medicare/aid', 'misinformation',
  'redistricting', 'religious-freedom', 'rent-regulation', 'same-sex-marriage', 'school-vouchers', 'social-security',
  'tariffs', 'taxes', 'trans-athletes', 'transportation-priorities', 'ukraine-support', 'voting-rights', '2020-election',
  'border-security', 'education-curriculum', 'education-library-books', 'education-gender-identity',
  'education-equity-programs', 'education-school-police', 'education-charter-authorization', 'education-school-budget',
  'education-ai', 'cannabis-policy', 'defense-spending', 'military-intervention', 'gun-policy', 'israel-military-aid',
  'minimum-wage', 'ranked-choice-voting'];
const OWN_WORDS = new Set(['deportation', 'social-security', 'tariffs', 'ukraine-support', 'border-security',
  'defense-spending', 'military-intervention', 'israel-military-aid']);
const sweep = (read) => `This pass read ${read}, the earlier source-store findings for this member, and Indiana news coverage, and found no authored bill, vote on a single-subject instrument or statement that answers this question. Sponsorships and floor votes have not yet been checked against LegiScan (owed once the query quota resets on 2026-12-01).`;
function build(full_name, read, rows) {
  const have = new Set(rows.map((r) => r.topic_key));
  const s = sweep(read);
  for (const k of STATE_TOPICS) if (!have.has(k)) rows.push({ topic_key: k, value: 0, blank_reason: 'no-evidence',
    reasoning: OWN_WORDS.has(k) ? 'At the state level this topic can be seated only by the member\'s own words (no state lever). ' + s : s });
  return { full_name, rows };
}
const IVG_NOTE = ' Source: his answers to the iVoterGuide candidate questionnaire shown on his profile for the November 2026 State Senate District 23 race (a candidate\'s own published answers to a fixed questionnaire).';

export const deery = build('Spencer Deery', 'Deery\'s iVoterGuide questionnaire answers', [
  {
    topic_key: 'same-sex-marriage', value: 5, evidence_type: 'statement',
    reasoning: 'Deery answered "Strongly Agree" to the statement "Marriage is a God-ordained, sacred and legal union of one man and one woman. No government has the authority to alter this definition", and "Disagree" to adding gender identity as a protected class. Holding that marriage is legally only between one man and one woman and that no government may change that is the chair "Make same-sex marriage illegal and define marriage as only between one man and one woman."' + IVG_NOTE,
    sources: [IVG],
    evidence: [{ url: IVG, from: 'Marriage is a God-ordained', to: 'fundamentally racist. Strongly Disagree' }],
  },
  {
    topic_key: 'religious-freedom', value: 4, evidence_type: 'statement',
    reasoning: 'Deery answered "Strongly Disagree" to "Individuals and businesses should be required to provide services even if it would violate their moral and/or religious beliefs", and said he struggles to think of any circumstance that would justify the government closing churches. Exempting people and businesses from service requirements that conflict with their beliefs is the chair "protect religious freedom and allow faith-based exemptions from laws that conflict with sincere religious beliefs." He says nothing about religious organizations\' hiring autonomy, which the chair above needs.' + IVG_NOTE,
    sources: [IVG],
    evidence: [{ url: IVG, from: 'RELIGIOUS LIBERTY Individuals and businesses', to: 'such an infringement on religious liberty.' }],
  },
  {
    topic_key: 'abortion', value: 0, blank_reason: 'adjacent-chairs',
    reasoning: 'Deery says government "should defend the lives of the innocent and the preborn" and that "A mother whose life is seriously endangered by a pregnancy should be able to consult God for guidance, rather than have her future dictated by the government" — a life exception and no other. A ban with only a life exception sits between "ban abortion except in cases of rape, incest, or a serious risk to the mother\'s life" and "ban abortion in all cases, with no exceptions"; he names no rape or incest exception, and his life exception rules out "no exceptions". He took office after the 2022 ban, so he cast no vote on it.' + IVG_NOTE,
    sources: [IVG],
    evidence: [{ url: IVG, from: 'RIGHT TO LIFE Under what circumstances', to: 'rather than have her future dictated by the government.' }],
  },
  {
    topic_key: 'voting-rights', value: 0, blank_reason: 'compound-partial',
    reasoning: 'Deery answered "Strongly Disagree" that people should be able to vote without photo identification, and supports requiring identification to apply online for an absentee ballot. The chair "Require photo ID in person and an ID number on every mail ballot" needs an ID number on the mail ballot itself; ID to apply online for one is a narrower rule, so only the photo-ID clause is evidenced.' + IVG_NOTE,
    sources: [IVG],
    evidence: [{ url: IVG, from: 'ELECTIONS AND VOTING People should be able', to: 'apply online for an absentee ballot.' }],
  },
  {
    topic_key: 'gun-policy', value: 0, blank_reason: 'adjacent-chairs',
    reasoning: 'Deery says "the right for law abiding citizens to carry firearms should not be infringed" and opposes letting victims sue dealers and manufacturers. That fits both "Add no new restrictions, and at most loosen rules on carrying" and "Repeal major gun restrictions and let adults carry a firearm without a permit"; Indiana had already ended its permit requirement, and he names no restriction to repeal.' + IVG_NOTE,
    sources: [IVG],
    evidence: [{ url: IVG, from: '2ND AMENDMENT What restrictions', to: 'sue firearms dealers and manufacturers. Strongly Disagree' }],
  },
]);

export const campbell = build('Chris Campbell', 'Campbell\'s House caucus releases', [
  {
    topic_key: 'homelessness', value: 0, blank_reason: 'adjacent-chairs',
    reasoning: 'Campbell voted against Senate Bill 285 (2024) and opposed Senate Bill 197 (2025), each making public camping or sleeping a Class C misdemeanor, saying "Criminalizing street camping is a demeaning and dehumanizing approach" and that the money should instead "expand access to our shelters and rehab centers". That rules out criminal penalties, but both "Decriminalizing public sleeping and camping in public spaces" and "Allowing enforcement only when adequate shelter beds are available, with citations diverting people to services" are non-criminal, and she does not say whether any civil enforcement is acceptable.',
    sources: [CAMPBELL_SB285, CAMPBELL_SB197],
    evidence: [
      { url: CAMPBELL_SB285, from: 'Today, Feb. 24, State Rep. Chris Campbell', to: 'not one that just locks them up out of sight.”' },
      { url: CAMPBELL_SB197, from: 'Today, April 14, the Indiana House majority passed Senate Bill 197', to: 'People experiencing homelessness matter too.”' },
    ],
  },
]);

export const thompson = build('Jeffrey Thompson', 'Thompson\'s House caucus releases and statements', [
  {
    topic_key: 'school-vouchers', value: 5, evidence_type: 'statement',
    reasoning: 'As chair of House Ways and Means, Thompson wrote the 2023 budget that opened vouchers to families of four earning up to about $220,000 ("We want those families to have the best choice they can have"), and in 2025 the House budget writers he led "wanted to see vouchers open to all" from 2026; on the final budget, which makes all families eligible from June 2026, he said "We’ll be able to do that in the second year and give those parents the choice that I think they deserve". Eligibility for every family is the chair "Providing universal vouchers so that education funding follows the student to any school — public, private, or religious — chosen by the family". The budgets are multi-subject bills, so the chair rests on his words, not a vote.',
    sources: [CHALK25, WFYI23],
    evidence: [
      { url: CHALK25, from: 'Delaying the voucher expansion to the second year', to: 'at a media briefing on Wednesday.' },
      { url: WFYI23, from: 'House Republicans want to allow families of four', to: 'where their children should go,” Thompson said.' },
    ],
  },
]);

export default { deery, campbell, thompson }[process.env.WHO];
