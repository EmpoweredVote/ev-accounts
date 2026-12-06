// Fady Qaddoura — Indiana Senate District 30 (Indianapolis). Pilot batch 2, 2026-11-29.
// OWED on 2026-12-01 (LegiScan): SB 394 (2025) primary-sponsor line; his 2026 bills by number
// (charter accountability, Marion County firearms, CCDF restoration); his HB 1296 (2022) vote.
const SB394 = 'https://indianasenatedemocrats.org/senator-fady-qaddouras-tax-bill-394-heard-in-committee/';
const AGENDA26 = 'https://indianasenatedemocrats.org/sen-qaddoura-announces-bills-for-2026-legislative-agenda-to-lower-costs-for-hoosier-families/';
const HB1296 = 'https://indianasenatedemocrats.org/qaddoura-statement-on-the-passage-of-hb-1296/';

const SWEEP = 'This pass read Qaddoura\'s official Senate press releases (2022 HB 1296 statement, 2025 SB 394 and SB 317 releases, 2026 SB 85 release and 2026 agenda) and searched Indiana news coverage, and found no authored bill, vote on a single-subject instrument or statement of his that answers this question. His sponsorships and floor votes have not yet been checked against LegiScan (owed once the query quota resets on 2026-12-01).';
const OWN_WORDS_ONLY = 'At the state level this topic can be seated only by the member\'s own words (no state lever). ' + SWEEP;

const blanks = {
  'abortion': SWEEP, 'ai-regulation': SWEEP, 'campaign-finance': SWEEP, 'civil-rights': SWEEP, 'climate-change': SWEEP,
  'deportation': OWN_WORDS_ONLY, 'economic-development': SWEEP, 'fossil-fuels': SWEEP, 'growth-and-development': SWEEP,
  'healthcare': SWEEP + ' His medical-debt bills (SB 317 of 2025, SB 85 of 2026) limit garnishment and liens and require payment plans; they regulate debt collection, not who provides or pays for coverage.',
  'homelessness': SWEEP, 'housing': SWEEP, 'jail-capacity': SWEEP, 'judicial-criminal-justice': SWEEP,
  'medicare/aid': SWEEP, 'misinformation': SWEEP, 'redistricting': SWEEP, 'religious-freedom': SWEEP,
  'rent-regulation': SWEEP, 'same-sex-marriage': SWEEP, 'school-vouchers': SWEEP, 'social-security': OWN_WORDS_ONLY,
  'tariffs': OWN_WORDS_ONLY, 'trans-athletes': SWEEP, 'transportation-priorities': SWEEP, 'ukraine-support': OWN_WORDS_ONLY,
  'voting-rights': SWEEP, '2020-election': SWEEP, 'border-security': OWN_WORDS_ONLY, 'education-curriculum': SWEEP,
  'education-library-books': SWEEP, 'education-gender-identity': SWEEP, 'education-equity-programs': SWEEP,
  'education-school-police': SWEEP, 'education-school-budget': SWEEP, 'education-ai': SWEEP, 'cannabis-policy': SWEEP,
  'defense-spending': OWN_WORDS_ONLY, 'military-intervention': OWN_WORDS_ONLY, 'israel-military-aid': OWN_WORDS_ONLY,
  'minimum-wage': SWEEP, 'ranked-choice-voting': SWEEP,
};

export default {
  full_name: 'Fady Qaddoura',
  rows: [
    {
      topic_key: 'taxes', value: 3, evidence_type: 'record',
      reasoning: 'Qaddoura authored Senate Bill 394 (2025), described as offering "tax relief to those who need it most while balancing fiscal responsibility": property-tax caps for seniors and families under $400,000, a full exemption for disabled veterans, larger personal exemptions below $400,000, a refundable renter credit, a first-time homebuyer credit and sales-tax holidays, while opposing the broad 2025 property-tax cuts (SB 1) as a threat to school and local funding. His 2026 agenda repeats targeted property-tax cuts for low-income families, veterans and seniors. Narrow, targeted relief inside the existing system is the chair "Keep the current tax system mostly as-is, with targeted adjustments — closing loopholes or granting narrow relief"; nothing found raises rates on high earners or cuts the main rates. His primary-sponsor line on SB 394 is owed from LegiScan (quota resets 2026-12-01).',
      sources: [SB394, AGENDA26],
      evidence: [
        { url: SB394, from: 'State Senator Fady Qaddoura\'s (D-Indianapolis) Senate Bill (SB) 394', to: 'increases personal exemptions for families making less than $400,000 annually' },
        { url: SB394, from: '"With a biennial budget of more than $46 billion', to: 'without harming local services such as public safety," said Qaddoura.' },
        { url: AGENDA26, from: 'State Senator Fady Qaddoura (D-Indianapolis) unveiled his bills', to: 'support tenants via tax credits.' },
      ],
    },
    {
      topic_key: 'gun-policy', value: 0, blank_reason: 'direction-only',
      reasoning: 'Qaddoura opposed HB 1296 (2022), the permitless-carry law, and his 2026 agenda would let the Marion County council adopt firearms rules stricter than state law. Opposing permitless carry and seeking local authority rule out the loosening chairs, but neither says whether he would ban assault-style weapons, require universal background checks, or go further.',
      sources: [HB1296, AGENDA26],
      evidence: [
        { url: HB1296, from: 'Today, the Indiana Senate passed the Conference Committee Report for HB 1296', to: 'the supermajority seems insistent on exacerbating the issue.”' },
        { url: AGENDA26, from: 'Public Safety Allows Marion County', to: 'to reduce violent crimes and protect Hoosiers.' },
      ],
    },
    {
      topic_key: 'childcare', value: 0, blank_reason: 'adjacent-chairs',
      reasoning: 'Qaddoura\'s 2026 agenda would "Restore eligibility and funding for childcare (CCDF) and On My Way Pre-K families and providers", and his SB 394 (2025) would appropriate $140 million for childcare for more than 20,000 children. Funding means-tested subsidies fits both "Significantly expanding subsidies and provider grants to make childcare affordable for low- and middle-income families" and "Offering targeted tax credits and subsidies for families below a set income threshold"; the amounts found do not separate them.',
      sources: [AGENDA26],
      evidence: [{ url: AGENDA26, from: 'Affordability Package Medical debt relief bill', to: 'On My Way Pre-K families and providers.' }],
    },
    {
      topic_key: 'data-centers', value: 0, blank_reason: 'direction-only',
      reasoning: 'Qaddoura\'s 2026 agenda would revoke the 50-year sales-tax exemption for data centers and freeze utility rate increases for three years. Ending the tax incentive rules out the welcoming chairs, but it neither bars utilities from passing data-center costs to households nor sets impact reviews or a moratorium, so no chair is pinned.',
      sources: [AGENDA26],
      evidence: [{ url: AGENDA26, from: 'Incentivize first-time homebuyers', to: 'sales tax exemption to data centers.' }],
    },
    {
      topic_key: 'education-charter-authorization', value: 0, blank_reason: 'direction-only',
      reasoning: 'Qaddoura\'s 2026 charter bill would bar "diverting state and local funds from traditional schools to charters", revoke the $1 building-sale law and stop state funding for charters with under 100 students. That is about charter funding and accountability, not about how often new charters should be approved, so it leans against charters without pinning a chair.',
      sources: [AGENDA26],
      evidence: [{ url: AGENDA26, from: 'Public Education Comprehensive charter schools', to: 'inefficient charters with less than 100 students.' }],
    },
    ...Object.entries(blanks).map(([topic_key, reasoning]) => ({ topic_key, value: 0, blank_reason: 'no-evidence', reasoning })),
  ],
};
