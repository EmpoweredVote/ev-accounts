// Pilot batch 3, 2026-11-29: three House members. One file builds all three specs.
// Usage: node build.mjs specs.mjs?who=lucas  (build.mjs imports the default export; see wrappers below)
// OWED on 2026-12-01 (LegiScan): HB 1077 (2022) sponsor lines for all three (Smaltz author, Lucas and
// Lehman co-authors); Lucas HB 1106 (2018), HB 1028 (2021) and HB 1146 (2024); Smaltz HB 1032 (2025, 1st
// special/2026 session numbering — check); their sponsorship lists.
const HB1077 = {
  lucas: 'https://www.indianahouserepublicans.com/news/press-releases/lucas-constitutional-carry-bill-supporting-hoosier-gun-owners-advances-to-senate/',
  smaltz: 'https://www.indianahouserepublicans.com/news/press-releases/smaltz-s-lawful-carry-bill-supporting-hoosier-gun-owners-advances-to-senate/',
  lehman: 'https://www.indianahouserepublicans.com/news/press-releases/lehman-lawful-carry-bill-co-authored-by-lehman-advances-to-the-senate/',
};
const LUCAS_MJ = 'https://www.wthr.com/article/news/politics/indiana-state-representative-files-bill-to-legalize-medical-marijuana/531-86f81d04-9255-48e0-a6c8-a6d9640e62ab';
const AX_1202 = 'https://www.axios.com/local/indianapolis/2025/12/02/indiana-redistricting-bill-politics-racial-gerrymandering';
const AX_1204 = 'https://www.axios.com/local/indianapolis/2025/12/04/indiana-redistricting-bill-author-wants-congress-end-redistricting';
const LEHMAN_ID = 'https://www.yahoo.com/news/college-ids-voting-parental-rights-100044448.html';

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

const sweep = (name) => `This pass read ${name}'s House caucus press releases, the earlier source-store findings for him, and Indiana news coverage, and found no authored bill, vote on a single-subject instrument or statement of his that answers this question. His sponsorships and floor votes have not yet been checked against LegiScan (owed once the query quota resets on 2026-12-01).`;

const gun = (key, name, role, quoteFrom, quoteTo) => ({
  topic_key: 'gun-policy', value: 5, evidence_type: 'record',
  reasoning: `${name} ${role} House Bill 1077 (2022), which as filed and as passed by the House would let adults who are legally eligible for a carry permit "carry a handgun without first having to obtain government permission". Permitless carry is the chair "Repeal major gun restrictions and let adults carry a firearm without a permit." HB 1077 was a permitless-carry bill from filing, unlike the 2022 bill that became the enacted carry law, which was filed on another subject and changed by amendment. The sponsor line is owed from LegiScan (quota resets 2026-12-01).`,
  sources: [HB1077[key]],
  evidence: [{ url: HB1077[key], from: quoteFrom, to: quoteTo }],
});

function build(full_name, name, rows) {
  const have = new Set(rows.map((r) => r.topic_key));
  const s = sweep(name);
  for (const k of STATE_TOPICS) if (!have.has(k)) rows.push({ topic_key: k, value: 0, blank_reason: 'no-evidence',
    reasoning: OWN_WORDS.has(k) ? 'At the state level this topic can be seated only by the member\'s own words (no state lever). ' + s : s });
  return { full_name, rows };
}

export const lucas = build('Jim Lucas', 'Lucas', [
  gun('lucas', 'Lucas', 'co-authored', 'STATEHOUSE (Jan. 12, 2022)', 'who can and cannot own a gun in Indiana," said Lucas'),
  {
    topic_key: 'cannabis-policy', value: 0, blank_reason: 'adjacent-chairs',
    reasoning: 'Lucas filed House Bill 1106 (2018) to legalize medical marijuana with licensed "cultivation, dispensing and use" for people with serious medical conditions, and later medical bills (HB 1026 of 2021, HB 1146 of 2024); reporting also credits him with a 2021 decriminalization bill (HB 1028), not yet confirmed from the record. Medical legalization alone is "Allow cannabis only for medical use", but decriminalizing possession for everyone goes past "only" medical, and a medical market is not "keep commercial sales illegal". Until his bills are read together the two chairs cannot be separated.',
    sources: [LUCAS_MJ],
    evidence: [{ url: LUCAS_MJ, from: 'INDIANAPOLIS (WTHR)', to: 'offering them a better quality of life!"' }],
  },
]);

export const smaltz = build('Ben Smaltz', 'Smaltz', [
  gun('smaltz', 'Smaltz', 'authored', 'STATEHOUSE (Jan. 11, 2022)', 'acts on this important bill this session."'),
  {
    topic_key: 'redistricting', value: 0, blank_reason: 'record-vs-statement-conflict',
    reasoning: 'Smaltz carried House Bill 1032 (2025), a mid-cycle congressional map he said was "specifically drawn for political advantage", which on its own is the chair "the party that controls the state legislature without outside interference." But in the same week he said repeatedly that he would like Congress to "fix" the situation and end the redistricting arms race, which asks for exactly the outside rule that chair excludes. Record and own words point different ways.',
    sources: [AX_1202, AX_1204],
    evidence: [
      { url: AX_1202, from: 'The other side: Rep. Ben Smaltz', to: 'other than what created a political advantage."' },
      { url: AX_1204, from: 'State of play: Rep. Ben Smaltz', to: '" specifically drawn for political advantage. "' },
    ],
  },
]);

export const lehman = build('Matt Lehman', 'Lehman', [
  gun('lehman', 'Lehman', 'co-authored', 'STATEHOUSE (Jan. 11, 2022)', 'ensuring citizens the right to self-defense."'),
  {
    topic_key: 'voting-rights', value: 0, blank_reason: 'direction-only',
    reasoning: 'Defending the 2025 bill that ended college IDs as voter identification, Lehman said "I don\'t think it\'s too much to ask if you are going to vote to have one of these", holding up his driver\'s license. That supports a photo-ID requirement, but Indiana already requires photo ID and ID numbers on mail ballots, and nothing he said separates photo ID with an affidavit option, the mail-ballot ID chair, or documentary proof of citizenship.',
    sources: [LEHMAN_ID],
    evidence: [{ url: LEHMAN_ID, from: 'But Rep. Matt Lehman, R-Berne', to: 'to have one of these."' }],
  },
]);

export default { lucas, smaltz, lehman }[process.env.WHO];
