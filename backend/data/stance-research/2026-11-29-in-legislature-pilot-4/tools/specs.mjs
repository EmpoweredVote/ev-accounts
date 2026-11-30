// Pilot batch 4, 2026-11-29: Susan Glick, Chris Garten (Senate), Edward Delaney (House).
// Build one person with: WHO=glick|garten|delaney node build.mjs specs.mjs
// OWED on 2026-12-01 (LegiScan): Glick's SB 1 (2022 ss) author line; Garten's SB 10 (2025) author line and
// SEA 1 (2026) votes; Delaney's sponsorship list (any background-check or assault-weapon bill).
const SB1_FINAL = 'https://news.yahoo.com/heres-every-indiana-state-senator-024949727.html';
const SB1_AMEND = 'https://news.yahoo.com/heres-every-senator-voted-proposal-171459564.html';
const PBS_SB1 = 'https://www.pbs.org/newshour/nation/indiana-senate-narrowly-passes-near-total-abortion-ban';
const DELANEY_GUN = 'https://www.indianahousedemocrats.org/news/delaney-reminds-of-the-need-for-gun-reform';
const DELANEY_IBJ = 'https://www.ibj.com/articles/rep-ed-delaney-republican-proposed-solutions-have-little-effect';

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
const sweep = (name, read) => `This pass read ${read}, the earlier source-store findings for this member, and Indiana news coverage, and found no authored bill, vote on a single-subject instrument or statement that answers this question. Sponsorships and floor votes have not yet been checked against LegiScan (owed once the query quota resets on 2026-12-01).`;
function build(full_name, read, rows) {
  const have = new Set(rows.map((r) => r.topic_key));
  const s = sweep(full_name, read);
  for (const k of STATE_TOPICS) if (!have.has(k)) rows.push({ topic_key: k, value: 0, blank_reason: 'no-evidence',
    reasoning: OWN_WORDS.has(k) ? 'At the state level this topic can be seated only by the member\'s own words (no state lever). ' + s : s });
  return { full_name, rows };
}

// Two Indianapolis Star roll calls on SB 1 (2022 special session), the same evidence as Bray's batch-1 row.
const abortion4 = (surnameLine, extra, extraSources = [], extraEvidence = []) => ({
  topic_key: 'abortion', value: 4, evidence_type: 'record',
  reasoning: `${extra}On Senate Bill 1 (2022 special session) the Indianapolis Star's published roll calls list this senator as voting yes on concurrence with the final near-total ban, and no on the amendment to strip its rape and incest exceptions (a yes vote there was the vote to restrict further). Backing a ban that keeps rape, incest and life exceptions, while voting to keep those exceptions, is the chair "ban abortion except in cases of rape, incest, or a serious risk to the mother's life", and rules out the no-exceptions chair above it.`,
  sources: [SB1_FINAL, SB1_AMEND, ...extraSources],
  evidence: [
    { url: SB1_FINAL, from: 'Here\'s how every member of the Indiana Senate voted', to: surnameLine },
    { url: SB1_AMEND, from: 'Here\'s how every senator voted on the amendment.', to: surnameLine },
    ...extraEvidence,
  ],
});

export const glick = build('Susan Glick', 'Glick\'s Senate releases and her 2026 Senate Judiciary remarks on On the Record', [
  abortion4('Sue Glick, R-LaGrange',
    'Glick authored Senate Bill 1 (2022 special session); as passed by the Senate it allowed exceptions "in cases of rape and incest", and she called its passage "a huge step forward in protecting the life of the unborn children in our state". ',
    [PBS_SB1],
    [
      { url: PBS_SB1, from: 'The bill would prohibit abortions from the time', to: 'sign a notarized affidavit attesting to the attack.' },
      { url: PBS_SB1, from: 'GOP Sen. Sue Glick of LaGrange, who authored the abortion bill', to: 'under Roe v Wade,” she added.' },
    ]),
]);

export const garten = build('Chris Garten', 'Garten\'s Senate releases and his 2026 Senate Judiciary remarks on On the Record', [
  abortion4('Chris Garten, R-Charlestown', ''),
]);

export const delaney = build('Edward Delaney', 'Delaney\'s House caucus releases and his Indianapolis Business Journal columns', [
  {
    topic_key: 'gun-policy', value: 0, blank_reason: 'adjacent-chairs',
    reasoning: 'Delaney wants to "close the loophole that allows the purchase of firearms at gun shows without a background check", the universal-background-check clause of "Allow all types of firearms, but require universal background checks on every sale." In his columns he also condemns the sale of assault weapons ("It is fine to sell an assault weapon accompanied by hundreds of bullets"), which cuts against "allow all types", but he does not call for a ban, which "Ban semi-automatic assault-style weapons, while allowing other firearms" needs. Neither chair is fully evidenced.',
    sources: [DELANEY_GUN, DELANEY_IBJ],
    evidence: [
      { url: DELANEY_GUN, from: '“As I was reminded by the passionate group', to: 'without a background check.' },
      { url: DELANEY_IBJ, from: 'As to how you handle the strong', to: 'as has our General Assembly.' },
    ],
  },
]);

export default { glick, garten, delaney }[process.env.WHO];
