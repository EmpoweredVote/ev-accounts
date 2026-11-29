// Pilot batch 8, 2026-11-29: Carey Hamilton, Cherrish Pryor (House), Rodney Pol (Senate).
// Build one person with: WHO=hamilton|pryor|pol node tools/build.mjs tools/specs.mjs
// OWED on 2026-12-01 (LegiScan): Pryor's HB 1326 author line (confirm the session year: 2022 by the release's
// own timeline); Hamilton's community-solar bills (HB 1193 of 2024, HB 1581 of 2025, HB 1084 of 2026) read
// together; Pol's sponsorship list.
const PRYOR_HOUSING = 'https://indianahousedemocrats.org/news-media/pryor-affordable-housing-should-be-prioritized-by-general-assembly';
const HAMILTON_CEF = 'https://www.indianahousedemocrats.org/news/hamilton-amendment-to-reduce-hoosier-utility-bills-struck-down';
const OTR_JUD = 'https://ontherecord.empowered.vote/meetings/ff03d33d-4cb1-437b-bfea-1a4f8462035a';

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

export const hamilton = build('Carey Hamilton', 'Hamilton\'s House caucus releases', [
  {
    topic_key: 'climate-change', value: 0, blank_reason: 'direction-only',
    reasoning: 'Hamilton\'s clean-energy record is pro-renewable throughout: an amendment to HB 1002 (2026) to allow local "Community Energy Facilities" generating or storing power from solar, wind or batteries, community-solar and plug-in-solar bills, opposition to ending net metering, and a bill to drop the extra registration fee on electric vehicles. Allowing community solar is closest to "Speed up clean energy by cutting permitting red tape and upgrading the grid", but nothing found says whether she would stop there or back mandates or major subsidies, so it shows direction, not a chair. (Treated the same as Matt Pierce\'s feed-in-tariff record, batch 2.) Her climate commission bill is a study.',
    sources: [HAMILTON_CEF],
    evidence: [{ url: HAMILTON_CEF, from: 'State Rep. Carey Hamilton (D-Indianapolis) offered an amendment', to: 'require fewer transmission lines.' }],
  },
]);

export const pryor = build('Cherrish Pryor', 'Pryor\'s House caucus releases', [
  {
    topic_key: 'civil-rights', value: 2, evidence_type: 'record',
    reasoning: 'Pryor authored House Bill 1326, which "would have prohibited discrimination in appraisals and lending based on an applicant\'s race, religion, sex, disability, familial status and national origin", presenting it as a response to "redlining and discriminatory appraisal practices" that put African American Hoosiers at greater risk of housing insecurity. A new anti-discrimination rule aimed at systemic practices is the chair "strengthen civil rights enforcement and address systemic discrimination"; nothing found mandates racial-equity requirements across institutions, the chair above it. The author line is owed from LegiScan (quota resets 2026-12-01).',
    sources: [PRYOR_HOUSING],
    evidence: [{ url: PRYOR_HOUSING, from: 'Historic practices such as redlining', to: 'but never received a hearing.' }],
  },
]);

export const pol = build('Rodney Pol', 'Pol\'s Senate caucus releases and his 2026 Senate Judiciary remarks on On the Record', [
  {
    topic_key: 'homelessness', value: 0, blank_reason: 'direction-only',
    reasoning: 'Explaining his vote on the 2026 statewide public-camping bill, Pol said people "tagged with a $500 ticket that they\'re sleeping on the streets" could not pay it and that the bill shifts costs onto courts, public safety and rural communities, while saying its aim is good. Objecting to fines on cost and practicality grounds leans away from the penalty chairs but does not say what rule he would set, so no chair is pinned.',
    sources: [OTR_JUD],
    evidence: [{ url: OTR_JUD, literal: 'We\'re going to be expending more dollars in the court system. And ultimately, I keep on running into this idea of you can\'t squeeze blood from a turnip in both the court\'s public safety and then from the individual. The folks that would be tagged with a $500 ticket that they\'re sleeping on the streets, obviously, they\'re not going to be able to pay for that.' }],
  },
]);

export default { hamilton, pryor, pol }[process.env.WHO];
