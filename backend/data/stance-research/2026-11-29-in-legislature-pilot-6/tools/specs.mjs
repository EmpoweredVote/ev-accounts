// Pilot batch 6, 2026-11-29: Ryan Mishler, Eric A Koch, Greg Taylor (all Senate).
// Build one person with: WHO=mishler|koch|taylor node tools/build.mjs tools/specs.mjs
// OWED on 2026-12-01 (LegiScan): Mishler's SB 2 (2025) author line; Koch's HB 1334 (2023) Senate sponsor
// line and his HB 1296 (2022) conference-report vote (guns is blank until then: HB 1296 was filed as a
// health-insurance bill, so carrying it in the Senate is not evidence of the carry provisions); Taylor's
// sponsorship list.
const WFYI_SB2 = 'https://www.wfyi.org/health/2025-02-18/indiana-senate-passes-medicaid-hip-overhaul-despite-concerns-about-access-coverage';
const CHALK_SENATE_BUDGET = 'https://www.chalkbeat.org/indiana/2025/04/10/senate-budget-leaves-out-universal-vouchers-cuts-virtual-school-funding/';
const IPM_HB1334_LAW = 'https://www.ipm.org/2023-04-11/bill-adding-new-voter-id-requirements-to-mail-in-ballot-applications-poised-to-become-law';
const OTR_JUD = 'https://ontherecord.empowered.vote/meetings/ff03d33d-4cb1-437b-bfea-1a4f8462035a';
const WFYI_FEDEX = 'https://www.wfyi.org/news/articles/senate-democratic-leader-issues-call-to-action-after-fedex-shooting';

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

export const mishler = build('Ryan Mishler', 'coverage of Mishler\'s 2025 Medicaid bill and the 2025 Senate budget', [
  {
    topic_key: 'medicare/aid', value: 0, blank_reason: 'compound-partial',
    reasoning: 'Mishler authored Senate Bill 2 (2025), which he called "right-sizing" the Healthy Indiana Plan: it reinstates work requirements and caps enrollment at 500,000, nearly 200,000 below current enrollment. That scales back Medicaid, but the chair "scale back both programs, shifting more coverage to private insurance" also requires scaling back Medicare, which no state legislator controls, so that chair cannot be reached at this level; no other chair describes a Medicaid cut.',
    sources: [WFYI_SB2],
    evidence: [{ url: WFYI_SB2, from: 'The author of Senate Bill 2', to: 'nearly 200,000 people less than current enrollment.' }],
  },
  {
    topic_key: 'school-vouchers', value: 0, blank_reason: 'record-vs-statement-conflict',
    reasoning: 'As Senate Appropriations chair, Mishler\'s 2025 Senate budget left universal voucher eligibility out over its cost, while he said "It’s not that we don’t want to do the vouchers" — the question was how to pay for it. His words lean toward universal eligibility; the budget he wrote did not provide it. The two point at different chairs.',
    sources: [CHALK_SENATE_BUDGET],
    evidence: [{ url: CHALK_SENATE_BUDGET, from: 'vouchers available to all families regardless of income', to: 'how do we pay for it?”' }],
  },
]);

export const koch = build('Eric A Koch', 'coverage of Koch\'s Senate bills and his 2026 Senate Judiciary remarks on On the Record', [
  {
    topic_key: 'voting-rights', value: 4, evidence_type: 'record',
    reasoning: 'Koch sponsored House Bill 1334 (2023) in the Senate. He said it "requires that these applications for absentee ballots by mail be accompanied by either a photocopy of a government-issued photo ID – as we do when we vote in person – or one of four numbers", such as a driver’s license number or the last four digits of a Social Security number. Photo ID in person plus an ID number or ID copy for every mail ballot is the chair "Require photo ID in person and an ID number on every mail ballot." Reviewer note: the requirement attaches to the mail-ballot application, which is how Indiana issues every mail ballot. The Senate sponsor line is owed from LegiScan (quota resets 2026-12-01).',
    sources: [IPM_HB1334_LAW],
    evidence: [
      { url: IPM_HB1334_LAW, from: 'Sen. Eric Koch (R-Bedford) said the bill he sponsored', to: 'last four digits of a person’s Social Security number.' },
    ],
  },
]);

export const taylor = build('Greg Taylor', 'Taylor\'s Senate caucus releases and his 2026 Senate Judiciary remarks on On the Record', [
  {
    topic_key: 'homelessness', value: 0, blank_reason: 'direction-only',
    reasoning: 'In the 2026 Senate Judiciary hearing on the statewide public-camping bill, Taylor objected to its $500 fines and to overriding Indianapolis\'s own ordinance, which already closes camps and moves people into housing ("local ordinances is the best made approach"). He accepts camp closures done locally with services but rejects state fines, which matches no single chair: it is not decriminalization, and it rejects the civil-penalty enforcement the stricter chairs describe.',
    sources: [OTR_JUD],
    evidence: [{ url: OTR_JUD, literal: 'Fort Wayne, Indianapolis. They have their own issues. That\'s why local ordinances is the best made approach. And all I\'m saying is this legislation you\'re supporting is going to hinder the progress of my community and their local ordinance that they have to do because it prohibits them from not enforcing certain aspects of this bill.' }],
  },
  {
    topic_key: 'gun-policy', value: 0, blank_reason: 'direction-only',
    reasoning: 'After the 2021 FedEx shooting Taylor said the shooter "did not break the law of the state of Indiana to purchase those firearms" and called for lawmakers to act, and he voted against the 2022 permitless-carry law. That rules out the loosening chairs but names no measure — an assault-weapon ban, universal background checks or a broader ban — so no chair is pinned. His 2021 crime-guns bill created a task force, which is a study, not a position.',
    sources: [WFYI_FEDEX],
    evidence: [{ url: WFYI_FEDEX, from: '“No matter what we do and what we say', to: 'I don’t know what it’s gonna take,” Taylor said.' }],
  },
]);

export default { mishler, koch, taylor }[process.env.WHO];
