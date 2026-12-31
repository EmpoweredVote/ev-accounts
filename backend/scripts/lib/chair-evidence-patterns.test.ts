import { describe, it, expect } from 'vitest';
import { NAMES_INSTRUMENT, INSTRUMENT_SRC } from './chair-evidence-patterns.mjs';

// The pattern audit-chair-evidence.mjs gates on had been widened five times with no regression
// cover at all, and the sixth widening was prompted by a FALSE FAIL: 8 of the 11 attributed
// Miami-Dade rows scored "directional only" while every one of them named an adopted resolution.
//
// So this file pins two things. First, that each documented widening still does what its comment
// claims — otherwise the next one can silently undo an earlier one. Second, and more important,
// that the REFUSALS still refuse: every widening in that file is justified by requiring an
// identifier, and a pattern that admits ordinary prose makes passing the gate meaningless.
//
// Every string below is real, taken from rows this repo has actually written or read.

describe('NAMES_INSTRUMENT — what each widening admits', () => {
  it('sees a state legislature, which is what it was built for', () => {
    expect(NAMES_INSTRUMENT.test('Voted for HB 1234 in committee')).toBe(true);
    expect(NAMES_INSTRUMENT.test('sponsored SB 90')).toBe(true);
    expect(NAMES_INSTRUMENT.test('cosponsored House Bill 509')).toBe(true);
    expect(NAMES_INSTRUMENT.test('ratified as S.L. 2021-165')).toBe(true);
  });

  it('sees a city council and a mayor (migs 1738, 1740)', () => {
    expect(NAMES_INSTRUMENT.test('adopted Resolution No. 12-345')).toBe(true);
    expect(NAMES_INSTRUMENT.test('adopted Ordinance No. 7788')).toBe(true);
    // ⚠ The rule is `referrals? (approved|adopted|considered)` — ADJACENT. "referral approved"
    // passes; "referral WAS approved" does not. Pinned as measured, not as assumed: this tripped
    // the author of this test. It is a real narrowness, so write the citation in the tight form.
    expect(NAMES_INSTRUMENT.test('the referral approved by the council')).toBe(true);
    expect(NAMES_INSTRUMENT.test('the referral was approved by the council')).toBe(false);
    expect(NAMES_INSTRUMENT.test('Measure 1.1 of the Climate Action Plan')).toBe(true);
    expect(NAMES_INSTRUMENT.test('Ordinance O-21528 N.S.')).toBe(true);
    expect(NAMES_INSTRUMENT.test('Resolution R-316659')).toBe(true);
  });

  it('sees an Indianapolis council proposal, and only with its year (Indianapolis slice)', () => {
    // Indianapolis keys its whole public record on the proposal number, and an ordinance or
    // resolution number is assigned only on passage — so a sponsorship cited on a proposal that
    // FAILED, which is exactly what C37 says sponsorship evidences, has no other identifier.
    // Real row: Jesse Brown's data-centers seat, on Proposal No. 30, 2026 (failed 11-13-1).
    expect(NAMES_INSTRUMENT.test('Initiated and drafted Proposal No. 30, 2026')).toBe(true);
    expect(NAMES_INSTRUMENT.test('asked the MDC to act in Proposal No. 237, 2026')).toBe(true);
    expect(NAMES_INSTRUMENT.test('Proposal No. 30 (2026)')).toBe(true);
    // The refusals are the point of the widening: the year is required, so an agenda line or an
    // RFP response cannot pass, and a bare "Proposal" never could.
    expect(NAMES_INSTRUMENT.test('Proposal No. 30')).toBe(false);
    expect(NAMES_INSTRUMENT.test('the proposal was adopted by the council')).toBe(false);
    expect(NAMES_INSTRUMENT.test('supported the mayor’s proposal')).toBe(false);
    // Five digits is not this council's form; refusing it keeps the number bounded.
    expect(NAMES_INSTRUMENT.test('Proposal No. 12345, 2026')).toBe(false);
  });

  it('sees a case on the Supreme Court original docket, and only with ", Original" (2020-election)', () => {
    expect(NAMES_INSTRUMENT.test('Signed the brief in Texas v. Pennsylvania, No. 155, Original')).toBe(true);
    expect(NAMES_INSTRUMENT.test('Signed the brief in Texas v. Pennsylvania')).toBe(false);
    expect(NAMES_INSTRUMENT.test('No. 155 on the list')).toBe(false);
    expect(NAMES_INSTRUMENT.test('original')).toBe(false);
  });

  it('sees a court or rulemaking paper by the number it prints, never a bare docket number (border-security)', () => {
    for (const x of ['the brief in Mullin v. RAICES, No. 26-239, U.S. Supreme Court', 'Indiana v. Mayorkas, No. 1:23-cv-00106', 'the proposed rule at 88 Fed. Reg. 11,704']) expect(NAMES_INSTRUMENT.test(x), x).toBe(true);
    for (const x of ['No. 26-239', 'signed a brief to the Supreme Court', 'the Federal Register', 'aged 26-239']) expect(NAMES_INSTRUMENT.test(x), x).toBe(false);
  });

  it('sees a federal order, docket or rule by the number it prints (fossil-fuels step 30)', () => {
    for (const x of ['asked the President to withdraw Executive Order 14008', 'Executive Order No. 14153', 'a letter on docket BOEM-2025-0483', 'the rule at 89 Fed. Reg. 38712']) expect(NAMES_INSTRUMENT.test(x), x).toBe(true);
    for (const x of ['signed an executive order', 'Executive Order 14', 'docket 2025-0483', 'a letter of 20 governors to BOEM', 'Fed. Reg. 38712']) expect(NAMES_INSTRUMENT.test(x), x).toBe(false);
  });

  it('sees a county commissioners court (Travis wave)', () => {
    expect(NAMES_INSTRUMENT.test('Travis County Proposition A carried in Nov 2024')).toBe(true);
    expect(NAMES_INSTRUMENT.test('the Commissioners Court approved the budget')).toBe(true);
  });

  it('sees the U.S. Senate (CC_0078)', () => {
    expect(NAMES_INSTRUMENT.test('cosponsored S. 1531')).toBe(true);
    expect(NAMES_INSTRUMENT.test('cosponsored S.25')).toBe(true);
    expect(NAMES_INSTRUMENT.test('the Assault Weapons Ban of 2025')).toBe(true);
    expect(NAMES_INSTRUMENT.test('voted for H.R. 8')).toBe(true);
  });

  it('sees a Massachusetts bill number — the eighth widening', () => {
    expect(NAMES_INSTRUMENT.test('Frost authored H.4359 House Amendment #7 (2022), which requires valid photo identification')).toBe(true);
    expect(NAMES_INSTRUMENT.test('voted for S.2554 on final passage')).toBe(true);
    // Refused: an initial, and a spaced short number.
    expect(NAMES_INSTRUMENT.test('as H. Smith argued in committee')).toBe(false);
    expect(NAMES_INSTRUMENT.test('see H. 12 of the report')).toBe(false);
  });

  it('sees an executive order — the tenth widening', () => {
    // A mayor's primary instrument. Parker's homelessness-response row is seated on EO 7-25.
    expect(NAMES_INSTRUMENT.test('signed Executive Order No. 7-25 on 19 December 2025')).toBe(true);
    expect(NAMES_INSTRUMENT.test('created by Executive Order 3-25')).toBe(true);
    // Refused: the words are required, so the bare number stays out — the R- form below refuses it too.
    expect(NAMES_INSTRUMENT.test('the order 7-25 took effect')).toBe(false);
    expect(NAMES_INSTRUMENT.test('between 7-25 and 8-25 of that year')).toBe(false);
  });
  it('sees a Philadelphia council bill number — the ninth widening', () => {
    // The ordinance Mayor Parker's housing row is seated on, as phlcouncil.com and Legistar each spell it.
    expect(NAMES_INSTRUMENT.test('Council approved Bill #250568, authorising $800 million in H.O.M.E. bonds')).toBe(true);
    expect(NAMES_INSTRUMENT.test('signed Bill No. 250568 on 22 January 2026')).toBe(true);
    expect(NAMES_INSTRUMENT.test('signed Bill No.250568 that afternoon')).toBe(true);
    // Refused: the marker is required, so a bare six-digit number stays out — it is an id, a dollar
    // figure or a zip+4 fragment as often as it is a bill.
    expect(NAMES_INSTRUMENT.test('the plan is budgeted at 250568 dollars')).toBe(false);
    expect(NAMES_INSTRUMENT.test('Bill 250568 passed')).toBe(false);
  });

  it('the ninth widening did not displace the eighth — both forms still match', () => {
    // Guard for a real slip: the Philadelphia alternative was first written OVER the Massachusetts
    // one rather than after it, and only this suite caught it.
    expect(NAMES_INSTRUMENT.test('Frost authored H.4359 House Amendment #7')).toBe(true);
    expect(NAMES_INSTRUMENT.test('Council approved Bill #250568')).toBe(true);
  });
  it('sees a Miami-Dade County resolution — the sixth widening', () => {
    // The three instruments the transportation and housing rows are seated on.
    expect(NAMES_INSTRUMENT.test('She is the prime sponsor of R-551-26, adopted in 2026')).toBe(true);
    expect(NAMES_INSTRUMENT.test('also the prime sponsor of R-992-25')).toBe(true);
    expect(NAMES_INSTRUMENT.test('prime sponsor of R-446-25, adopted in 2025')).toBe(true);
    // A four-digit resolution number in the same series.
    expect(NAMES_INSTRUMENT.test('co-sponsored R-1223-25')).toBe(true);
  });

  it('still sees the San Diego form the sixth widening did not replace', () => {
    // `\bR-\d{5,6}\b` and the new `\bR-\d{1,4}-\d{2}\b` are siblings, not substitutes.
    expect(NAMES_INSTRUMENT.test('Resolution R-316659 (Climate Action Plan)')).toBe(true);
  });
});

describe('NAMES_INSTRUMENT — the seventh widening ("File" states)', () => {
  it('sees a Wyoming, Iowa or Minnesota bill number', () => {
    // The CA_0318 re-audit's false fail: a Wyoming chief sponsor's row named SF0190.
    expect(NAMES_INSTRUMENT.test('chief sponsor of SF0190 (2025), read at wyoleg.gov')).toBe(true);
    expect(NAMES_INSTRUMENT.test('voted for Senate File 79')).toBe(true);
    expect(NAMES_INSTRUMENT.test('sponsored House File 590')).toBe(true);
    expect(NAMES_INSTRUMENT.test('authored HF 1830')).toBe(true);
    expect(NAMES_INSTRUMENT.test('Senate File No. 12')).toBe(true);
  });

  it('refuses a bare "file" and a token that only starts with SF', () => {
    expect(NAMES_INSTRUMENT.test('she filed a complaint with the Senate')).toBe(false);
    expect(NAMES_INSTRUMENT.test('a fan of the SF 49ers')).toBe(false);
    expect(NAMES_INSTRUMENT.test('the senate file room was closed')).toBe(false);
  });
});

describe('NAMES_INSTRUMENT — the eleventh widening (dotted bill numbers, Ohio)', () => {
  it('sees a dotted bill or resolution number', () => {
    for (const s of ['voted Yea on H.B. 472', 'sponsored Sub. S.B. 293', 'S.J.R. 10 would amend the constitution',
      'co-sponsored H.C.R. 18', 'H.J.R. 2', 'S.C.R. 7', 'On S. B. No. 2548.', 'H. B. No. 586 passed']) {
      expect(NAMES_INSTRUMENT.test(s), s).toBe(true);
    }
  });

  it('sees a numbered memorial, and refuses one with no number', () => {
    for (const s of ['HJM 4003', 'SJM8008', 'HCM 2001']) expect(NAMES_INSTRUMENT.test(s), s).toBe(true);
    for (const s of ['the HJM passed', 'HM 12 pencils', 'a memorial to Congress']) expect(NAMES_INSTRUMENT.test(s), s).toBe(false);
  });
  it('sees a numbered Nebraska bill, and refuses one with no number', () => {
    for (const s of ['LB 574', 'LB574']) expect(NAMES_INSTRUMENT.test(s), s).toBe(true);
    for (const s of ['the LB passed', 'a 150 lb 5 man', 'ALB 574']) expect(NAMES_INSTRUMENT.test(s), s).toBe(false);
  });
  it('sees a numbered HJR, HCR or SCR written without dots', () => {
    for (const s of ['HJR 2', 'HCR 18', 'SCR7', 'SJR 10']) expect(NAMES_INSTRUMENT.test(s), s).toBe(true);
  });

  it('refuses the dotted letters without a number', () => {
    for (const s of ['the H.B. Fuller company', 'a letter from S.C.R. Smith', 'H. Smith spoke against it',
      'HCR rules apply', 'the S.J.R. was debated']) {
      expect(NAMES_INSTRUMENT.test(s), s).toBe(false);
    }
  });
});

describe('NAMES_INSTRUMENT — the twelfth widening (federal bills without dots)', () => {
  it('sees a federal bill or joint resolution written with or without dots', () => {
    for (const s of ['Sponsored HR 1674 (2025).', 'Voted Yes on HR8.', 'Sponsored HJRES 44 (2023).', 'Sponsored H.J.Res. 44 (2023).',
      'Voted Yes on SJRES 20 (2023).', 'S.J.Res. 20', 'H. J. Res. 44', 'H.R. 1674']) {
      expect(NAMES_INSTRUMENT.test(s), s).toBe(true);
    }
  });

  it('refuses the letters without a number', () => {
    for (const s of ['the HR department reviewed it', 'HR rules apply', 'a joint resolution was debated']) {
      expect(NAMES_INSTRUMENT.test(s), s).toBe(false);
    }
  });
});

describe('NAMES_INSTRUMENT — what it must keep refusing', () => {
  it('refuses direction with no instrument, which is the whole point of the gate', () => {
    expect(NAMES_INSTRUMENT.test('She supports better transit and has spoken about it often.')).toBe(false);
    expect(NAMES_INSTRUMENT.test('He generally favours road building, per his campaign website.')).toBe(false);
    expect(NAMES_INSTRUMENT.test('a longstanding advocate for affordable housing')).toBe(false);
  });

  it('refuses the bare county ORDINANCE form, deliberately', () => {
    // Two digits, a hyphen and two more digits is a date range, a score and a code section as
    // often as it is an instrument. Admitting `25-59` would make passing mean nothing.
    expect(NAMES_INSTRUMENT.test('voted on 25-59 in June')).toBe(false);
    expect(NAMES_INSTRUMENT.test('the 2025-26 session')).toBe(false);
    expect(NAMES_INSTRUMENT.test('26-51 was adopted')).toBe(false);
  });

  it('refuses an R- that is not a resolution number', () => {
    expect(NAMES_INSTRUMENT.test('the R-2 zoning district applies here')).toBe(false);
    expect(NAMES_INSTRUMENT.test('rated R-13 insulation')).toBe(false);
  });

  it('refuses a middle initial or an initialism, per the CC_0078 lookbehind', () => {
    expect(NAMES_INSTRUMENT.test('Angus S. King voted with the majority')).toBe(false);
    expect(NAMES_INSTRUMENT.test('U.S. 2024 turnout was high')).toBe(false);
  });

  it('is case-sensitive on Act so the ordinary verb cannot pass', () => {
    // The regex carries no `i` flag precisely for this: `\bAct\b` must not match "they act".
    expect(NAMES_INSTRUMENT.test('the Fair Maps Act')).toBe(true);
    expect(NAMES_INSTRUMENT.test('they act on constituent concerns')).toBe(false);
  });

  it('accepts a recorded vote in either transcription case', () => {
    expect(NAMES_INSTRUMENT.test('voted AYE on the measure')).toBe(true);
    expect(NAMES_INSTRUMENT.test('Voted Yes')).toBe(true);
    expect(NAMES_INSTRUMENT.test('a Roll Call was taken')).toBe(true);
  });

  it('sees an Assembly joint resolution (nineteenth widening, 2026-12-27, abortion step 40)', () => {
    expect(NAMES_INSTRUMENT.test('as a Wisconsin state senator, Pfaff sponsored AJR 10, which would ask voters')).toBe(true);
    expect(NAMES_INSTRUMENT.test('AJR10')).toBe(true); // LegiScan's spelling
    expect(NAMES_INSTRUMENT.test('the AJR passed')).toBe(false);
    expect(NAMES_INSTRUMENT.test('ajr 10')).toBe(false);
  });

  it('sees a California constitutional amendment (twentieth widening, 2026-12-30, same-sex-marriage step 36)', () => {
    for (const x of ['was a sponsor of ACA 5 (2023), an amendment', 'ACA5', 'SCA 1 (2023)']) expect(NAMES_INSTRUMENT.test(x), x).toBe(true);
    for (const x of ['the ACA was repealed', 'ACA 2010', 'aca 5', 'SCA rules']) expect(NAMES_INSTRUMENT.test(x), x).toBe(false);
  });

  it('sees an Assembly concurrent resolution (twenty-second widening, 2026-12-31, school-vouchers step 28)', () => {
    for (const x of ['cosponsored ACR 229 (2026), a resolution', 'ACR229']) expect(NAMES_INSTRUMENT.test(x), x).toBe(true);
    for (const x of ['the ACR passed', 'acr 229', 'ACR rules', 'ACR 12345']) expect(NAMES_INSTRUMENT.test(x), x).toBe(false);
  });

  it('sees a law proposed by a voters\' petition (twenty-first widening, 2026-12-30, campaign-finance step 31)', () => {
    expect(NAMES_INSTRUMENT.test('was for Initiative Petition 1 (2026), a law proposed by voters')).toBe(true);
    for (const x of ['signed the initiative petition', 'Initiative Petition 1', 'an initiative petition 1 (2026)']) expect(NAMES_INSTRUMENT.test(x), x).toBe(false);
  });
});

describe('INSTRUMENT_SRC', () => {
  it('recognises a source that can carry an instrument', () => {
    expect(INSTRUMENT_SRC.test('https://www.congress.gov/bill/119th-congress/senate-bill/1531')).toBe(true);
    expect(INSTRUMENT_SRC.test('https://www.miamidade.gov/govaction/legistarfiles/Matters/Y2026/260764.pdf')).toBe(true);
    expect(INSTRUMENT_SRC.test('https://www.ncleg.gov/Legislation/x')).toBe(true);
  });

  it('does not mistake a bio or an aggregator profile for one', () => {
    expect(INSTRUMENT_SRC.test('https://ballotpedia.org/Raquel_Regalado')).toBe(false);
    expect(INSTRUMENT_SRC.test('https://en.wikipedia.org/wiki/Miami-Dade_County')).toBe(false);
  });
});
