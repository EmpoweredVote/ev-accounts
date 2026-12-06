// Mike Bohacek — Indiana Senate District 8 (Michiana Shores). Pilot batch 2, 2026-11-29.
// OWED on 2026-12-01 (LegiScan): SB 159 (2018 session, filed Dec 2017) co-author line; his 2027 medical
// marijuana bill number once filed; his HB 1032 (2025) vote.
const MJ = 'https://www.indianasenaterepublicans.com/bohacek-to-propose-legislation-to-legalize-medical-marijuana-in-indiana';
const SB159 = 'https://www.indianasenaterepublicans.com/sens-ruckelshaus-and-bohacek-file-redistricting-reform-bill';
const SB1_FINAL = 'https://news.yahoo.com/heres-every-indiana-state-senator-024949727.html';
const SB1_AMEND = 'https://news.yahoo.com/heres-every-senator-voted-proposal-171459564.html';

const SWEEP = 'This pass read every press release listed on Bohacek\'s official Senate page and searched Indiana news coverage, and found no authored bill, vote on a single-subject instrument or statement of his that answers this question. His sponsorships and floor votes have not yet been checked against LegiScan (owed once the query quota resets on 2026-12-01).';
const OWN_WORDS_ONLY = 'At the state level this topic can be seated only by the member\'s own words (no state lever). ' + SWEEP;

const blanks = {
  'ai-regulation': SWEEP, 'campaign-finance': SWEEP, 'childcare': SWEEP, 'climate-change': SWEEP, 'data-centers': SWEEP,
  'deportation': OWN_WORDS_ONLY, 'economic-development': SWEEP, 'fossil-fuels': SWEEP, 'growth-and-development': SWEEP,
  'healthcare': SWEEP, 'homelessness': SWEEP, 'housing': SWEEP, 'jail-capacity': SWEEP, 'judicial-criminal-justice': SWEEP,
  'medicare/aid': SWEEP + ' His 2024 column urging FSSA to postpone lower Medicaid rates for autism (ABA) therapy is about one reimbursement rate, not how the programs should be funded or structured.',
  'misinformation': SWEEP, 'religious-freedom': SWEEP, 'rent-regulation': SWEEP, 'same-sex-marriage': SWEEP,
  'school-vouchers': SWEEP, 'social-security': OWN_WORDS_ONLY, 'tariffs': OWN_WORDS_ONLY, 'taxes': SWEEP,
  'trans-athletes': SWEEP, 'transportation-priorities': SWEEP, 'ukraine-support': OWN_WORDS_ONLY, 'voting-rights': SWEEP,
  '2020-election': SWEEP, 'border-security': OWN_WORDS_ONLY, 'education-curriculum': SWEEP,
  'education-library-books': SWEEP, 'education-gender-identity': SWEEP, 'education-equity-programs': SWEEP,
  'education-school-police': SWEEP, 'education-charter-authorization': SWEEP, 'education-school-budget': SWEEP,
  'education-ai': SWEEP, 'defense-spending': OWN_WORDS_ONLY, 'military-intervention': OWN_WORDS_ONLY, 'gun-policy': SWEEP,
  'israel-military-aid': OWN_WORDS_ONLY, 'minimum-wage': SWEEP, 'ranked-choice-voting': SWEEP,
  'civil-rights': SWEEP + ' He co-authored the 2019 bias-crimes bill; a sentencing enhancement for crimes motivated by bias does not answer what role government should play in addressing inequality.',
};

export default {
  full_name: 'Mike Bohacek',
  rows: [
    {
      topic_key: 'cannabis-policy', value: 2, evidence_type: 'statement',
      reasoning: 'In May 2026 Bohacek announced 2027 legislation "that would legalize medical marijuana in Indiana", with parameters for medical use and distribution by healthcare professionals, and said "This proposed legislation would not legalize the use of recreational marijuana. Many of our state\'s current laws regarding the use of marijuana would remain in place". Medical-only legalization with existing law otherwise kept is the chair "Allow cannabis only for medical use, available to patients with a physician\'s authorization." The bill is not yet filed, so this rests on his own words.',
      sources: [MJ],
      evidence: [
        { url: MJ, from: 'STATEHOUSE (May 11, 2026)', to: 'could help people throughout the state who are suffering find some relief."' },
        { url: MJ, from: '"This proposed legislation would not legalize', to: 'who may have medical exemptions.' },
      ],
      quote_text: 'This proposed legislation would not legalize the use of recreational marijuana. Many of our state\'s current laws regarding the use of marijuana would remain in place, with some adjustments to account for those who may have medical exemptions.',
      quote_deidentified: 'This proposed legislation would not legalize the use of recreational marijuana. Many of our state\'s current laws regarding the use of marijuana would remain in place, with some adjustments to account for those who may have medical exemptions.',
      editor_note: 'Answers how cannabis should be regulated by drawing the line at medical use: the planned bill legalizes medical marijuana while keeping recreational use illegal, which matches his medical-only stance on file. Verbatim from his own Senate press release, no edits.',
    },
    {
      topic_key: 'redistricting', value: 2, evidence_type: 'record',
      reasoning: 'Bohacek co-filed Senate Bill 159 (filed December 2017) to "create a nine-member redistricting commission, with members appointed by each of the four caucuses as well as five at-large members selected from a pool of applicants" to draw the maps. A commission with equal appointees from each party\'s caucuses plus independent members is closest to the chair "independent redistricting commissions with equal representation from both major parties." Reviewer note: the bill keeps final approval with the General Assembly, which is less independent than the chair text; he is a co-author, not the lead author, and the sponsor line is owed from LegiScan (quota resets 2026-12-01).',
      sources: [SB159],
      evidence: [{ url: SB159, from: 'STATEHOUSE (Dec. 18, 2017)', to: 'how we can make redistricting more effective here in the state of Indiana.”' }],
    },
    {
      topic_key: 'abortion', value: 0, blank_reason: 'direction-only',
      reasoning: 'Bohacek voted no on the July 2022 amendment to strip the rape and incest exceptions from Senate Bill 1, and no on the final concurrence of the near-total ban. The first rules out a ban with no exceptions; the second shows he did not back the enacted ban, but a no vote can come from either side (senators who wanted a stricter ban also voted no), and no statement found says what limit he would set.',
      sources: [SB1_AMEND, SB1_FINAL],
      evidence: [
        { url: SB1_AMEND, from: 'Here\'s how every senator voted on the amendment.', to: 'Mike Bohacek, R-Michiana Shores' },
        { url: SB1_FINAL, from: 'A closer look at the Senate votes:', to: 'Mike Bohacek, R-Michiana Shores' },
      ],
    },
    ...Object.entries(blanks).map(([topic_key, reasoning]) => ({ topic_key, value: 0, blank_reason: 'no-evidence', reasoning })),
  ],
};
