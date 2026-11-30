// Pilot batch 7, 2026-11-29: Timothy Wesco, Joanna King, Peggy Mayfield (all House).
// Build one person with: WHO=wesco|king|mayfield node tools/build.mjs tools/specs.mjs
// OWED on 2026-12-01 (LegiScan): Wesco's SB 101 (2015) House sponsor line and his vote on SB 50 (2015, the
// RFRA "fix"); Wesco and Mayfield's HB 1296 (2022) conference votes; King's HB 1041 (2025) co-author line.
// ⚠ King's questionnaire answer sits ~1,500 characters from her name on the page; expect the verifier's
// name-proximity test to send that row to review as below-threshold (same as Deery, batch 5).
// ⚠ Mayfield's gun statement is from March 2021, before her current term: expect statement-out-of-cycle.
const WESCO_RFRA = 'https://www.indianahouserepublicans.com/news/press-releases/rep.-wesco-applauds-passage-of-religious-freedom-bill/';
const KING_IVG = 'https://ivoterguide.com/candidate/29659/race/30698/election/1456';
const MAYFIELD_CARRY = 'https://www.indianahouserepublicans.com/news/press-releases/morgan-county-legislators-support-bill-removing-roadblock-for-lawful-gun-owners/';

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

export const wesco = build('Timothy Wesco', 'Wesco\'s House caucus releases', [
  {
    topic_key: 'religious-freedom', value: 4, evidence_type: 'record',
    reasoning: 'Wesco sponsored Senate Bill 101 (2015), Indiana\'s Religious Freedom Restoration Act, in the House, saying "I sponsored Senate Bill 101 because I believe that the same standard of judicial review that exists at the federal level and in 30 other states including Illinois, Michigan, Ohio, and Kentucky should also be applied in Indiana". That standard lets a person claim an exemption from a law that substantially burdens their religious exercise unless the government shows a compelling interest — the chair "protect religious freedom and allow faith-based exemptions from laws that conflict with sincere religious beliefs." Reviewer note: the 2015 follow-up law barred using RFRA as a defense for discrimination; his vote on it is owed from LegiScan and could pull this toward a lower chair.',
    sources: [WESCO_RFRA],
    evidence: [{ url: WESCO_RFRA, from: '“I sponsored Senate Bill 101', to: 'free religious exercise of all of its citizens.”' }],
  },
]);

export const king = build('Joanna King', 'King\'s iVoterGuide questionnaires (2026 primary and an earlier campaign)', [
  {
    topic_key: 'same-sex-marriage', value: 5, evidence_type: 'statement',
    reasoning: 'In her questionnaire for the May 2026 primary King marked "Agree" with "Governments should define marriage as between one man and one woman; no other definition of marriage should be legalized or supported with taxpayer or public funds", and "Strongly Disagree" with adding sexual orientation and gender identity to non-discrimination laws. A legal definition of marriage as one man and one woman, with no other marriage legalized, is the chair "Make same-sex marriage illegal and define marriage as only between one man and one woman." Source: her answers to the iVoterGuide candidate questionnaire.',
    sources: [KING_IVG],
    evidence: [{ url: KING_IVG, from: 'RELIGIOUS LIBERTY Governments should define marriage', to: 'supported with taxpayer or public funds. Agree' }],
  },
  {
    topic_key: 'abortion', value: 0, blank_reason: 'direction-only',
    reasoning: 'King marked "Strongly Agree" with "Human life begins at conception and deserves legal protection at every stage until natural death". That supports a ban, but she names no exceptions either way, so it cannot separate a ban with rape, incest and life exceptions from a ban with none; reading "no exceptions" into the silence would be inference from silence.',
    sources: [KING_IVG],
    evidence: [{ url: KING_IVG, from: 'RIGHT TO LIFE Human life begins at conception', to: 'protecting the lives of the most vulnerable.' }],
  },
]);

export const mayfield = build('Peggy Mayfield', 'Mayfield\'s House caucus releases', [
  {
    topic_key: 'gun-policy', value: 5, evidence_type: 'statement',
    reasoning: 'Backing the House\'s 2021 lawful-carry bill, which "would allow law-abiding Hoosier adults to carry a firearm without having to first obtain a government-issued license", Mayfield said there was "no need for this duplication and the financial burden it imposes upon lawful citizens". Carrying without a permit is the chair "Repeal major gun restrictions and let adults carry a firearm without a permit." The statement is from March 2021, before her current term, and she is not named as an author, so this rests on her words and needs review for its age.',
    sources: [MAYFIELD_CARRY],
    evidence: [{ url: MAYFIELD_CARRY, from: 'STATEHOUSE (March 17, 2021)', to: 'who want to exercise their constitutional right."' }],
  },
]);

export default { wesco, king, mayfield }[process.env.WHO];
