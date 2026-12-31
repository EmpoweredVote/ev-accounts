/**
 * chair-evidence-patterns.mjs — the lexical tests audit-chair-evidence.mjs gates on.
 *
 * Extracted from that script 2026-09-08 so the patterns can be pinned by a test. They had been
 * widened five times with no regression cover, and the sixth widening was prompted by a FALSE FAIL
 * on eleven rows that each named an adopted resolution. A detector nobody can test is a detector
 * nobody can trust — see scripts/lib/chair-evidence-patterns.test.ts.
 *
 * ⚠ Behaviour is unchanged apart from the documented sixth widening. The rationale below is the
 * original, moved intact: it records what each alternative admits and, more usefully, what it
 * refuses. Read it before adding one.
 */

// Does the reasoning name something that can distinguish ONE chair from its neighbour — a bill, an
// act, an ordinance, a recorded vote? A description of direction cannot.
// ⚠ MUNICIPAL VOCABULARY (added 2026-08-13, mig 1738). The original pattern was built for state
// legislatures and could not see a single thing a CITY COUNCIL does — 14 of the 31 California rows
// named a real instrument it scored as "directional only". The additions are deliberately NARROW,
// because the point is never that a word appears:
//   · "Resolution No." / "Ordinance No." require the NUMBER, so a numbered adopted instrument
//     passes and a passing mention of "the sanctuary ordinance" does not.
//   · "referral approved/adopted/considered" requires the referral to have been ACTED ON. Berkeley
//     referrals carry no number, and an unqualified "referral" would have admitted the withdrawn
//     item this very migration had to remove (2025-03-11 Item 15, "removed from the agenda").
// ⚠ WIDENED TWICE, EACH TIME ONLY ALONGSIDE ROWS ALREADY VERIFIED BY READING THE SOURCE.
// The original list was STATE-LEGISLATURE shaped and could not see a city council's vocabulary at
// all; mig 1738 added the municipal terms, requiring a NUMBER so that an unadopted referral could not
// sneak through. Mig 1740 adds the two forms a MAYOR's record takes, for the same reason:
//   · `Measure \d+\.\d+` — a numbered measure inside an adopted municipal plan. San Diego's 2022
//     Climate Action Plan is Gloria's actual instrument (he proposed and signed it; the Council
//     adopted it unanimously), and its commitments live in numbered measures such as Measure 1.1
//     "phase out 45% of natural gas usage from existing buildings by 2030". The decimal is required
//     precisely so that vague prose, or a bare ballot "Measure A", cannot satisfy it.
//   · `O-#####` / `R-######` — San Diego's ordinance and resolution numbering, e.g. Ordinance
//     O-21528 N.S. (Climate Action Plan Consistency Regulations) and Resolution R-316659.
// ⚠ WIDENED A THIRD TIME (2026-08-19, Travis County wave), for the vocabulary of a COUNTY
// COMMISSIONERS COURT. The pattern was state-legislature shaped, then learned city councils (1738)
// and mayors (1740); it still could not see a single thing a county does. Two additions, both
// deliberately narrow and both copying the shape of an existing rule:
//   · `Proposition [A-Z0-9]{1,3}` — a LETTERED/NUMBERED ballot proposition. This is the "Measure A"
//     objection answered rather than repeated: the identifier is required, so vague prose cannot
//     pass, and the rows it admits are county propositions actually put to and carried at an
//     election (Travis County Proposition A, Nov 2024, 59.43%). A county's budget-and-ballot
//     instruments have no bill number; this is the identifier they do have.
//   · `Commissioners Court (approved|adopted|voted)` — requires the BODY TO HAVE ACTED, exactly the
//     test already applied to `referrals? (approved|adopted|considered)`. An unqualified
//     "Commissioners Court" would have admitted every passing mention of the body and is not used.
// ⚠ WHAT THIS WIDENING DELIBERATELY DOES NOT RESCUE. Five rows in the same verified wave still fail,
//    and that is the correct result, not an oversight: a diversion steering committee, a solar
//    installation programme, an early-case-review process and a campaign platform are PROGRAMMES,
//    not instruments. They may well be sound evidence, but they are not the thing this gate tests,
//    and inventing lexical hooks for them would make passing mean nothing.
// 🔑 The point of the gate is that PASSING MEANS SOMETHING. All three widenings were paired with rows whose
//    instruments had been read in the source document, and in each case the recorded proof is that the
//    debt fell by exactly the number of rows touched — never more.
// ⚠ WIDENED A FOURTH TIME (2026-08-24, NC stance campaign), for two FALSE NEGATIVES measured on the
// three-person NC pilot — rows whose evidence was read at the source and confirmed, which this gate
// nevertheless failed. Same discipline as the three widenings above: narrow, identifier-bearing, and
// paired with rows already verified by reading the instrument.
//   · `(House|Senate) Bill \d` — North Carolina numbers its bills `H 509` / `S 467`, not `HB 509`, so
//     an NC citation written in house style was invisible here. The fix requires the CHAMBER WORD and
//     the number rather than admitting a bare `H\d`, which would match far too much ordinary prose.
//     Verified rows: H509 Right to Reproductive Freedom Act and H20 Fair Maps Act (operative text read
//     on ncleg.gov), H1189 Datacenter Transparency Act (moratorium text read), H1229.
//   · `S.L. 20NN-NNN` — a North Carolina SESSION LAW, the identifier an enacted bill carries after
//     ratification. Verified row: Mayfield's Aye on H951/S.L. 2021-165.
//   · CASE. The pattern was case-sensitive, so `Voted Aye` and `Senate Roll Call S-464` both failed
//     while `voted AYE` and `roll call` passed. That is an accident of transcription, not a
//     difference in evidence. Only the vote/roll-call alternatives are made case-tolerant — the whole
//     regex is NOT given an `i` flag, because `\bAct\b` would then match the ordinary verb "act" and
//     passing would stop meaning anything.
// ⚠ WIDENED A FIFTH TIME (2026-09-08, Senate gun-policy pass), for a whole COHORT of false negatives:
// U.S. SENATE bills. The pattern had `\bH\.R\.` from the start but never its Senate sibling, and named
// a federal statute only when the title carried the word `Act`. So every row citing a Senate bill by
// number, and every named federal statute whose title is a `Ban of <year>` rather than an `Act`,
// scored "directional only" — including the LIVE CC_0074 rows (Padilla, Schiff, "the Assault Weapons
// Ban of 2025") and all 42 Assault Weapons Ban rows of CC_0078, each verified at source by
// verify-reresearch-rows (every distinctive term present in the cited bill text). Two additions, both
// narrow and identifier-bearing, both paired with rows already verified by reading the instrument:
//   · `S. <number>` — a U.S. Senate bill, the sibling of `\bH\.R\.`. The negative lookbehind
//     `(?<![A-Za-z]\.)` keeps it from firing on a preceding initialism or middle initial, so
//     `U.S. 2024` and `Angus S. King` do NOT match while `S. 1531` and `S.1531` do. A digit is
//     required, exactly so a bare middle initial cannot pass. Verified rows: CC_0078's S. 1531 / S. 25
//     / S. 3214 cohort.
//   · `Ban of <year>` — a named federal statute whose short title ends in a ban and a year rather
//     than "Act", e.g. "Assault Weapons Ban of 2025" (S. 1531) and "Assault Weapons Ban of 2023"
//     (S. 25). The capitalised `Ban` and the four-digit year are both required, so ordinary prose
//     ("a ban of some kind") cannot satisfy it. Verified rows: the same cohort, whose reasoning names
//     the ban by its exact short title, present in the cited bill text.
// ⚠ WIDENED A SIXTH TIME (2026-09-08, Miami-Dade transportation pass), for a FLORIDA COUNTY BOARD.
// The pattern learned city councils (1738), mayors (1740), a commissioners court (Travis) and the
// U.S. Senate (CC_0078), and still could not see a single thing the Miami-Dade Board of County
// Commissioners does. `\bR-\d{5,6}\b` was San Diego-shaped and requires five or six digits, so
// `R-551-26` — three digits and a two-digit year — never matched. Measured: 8 of the 11 attributed
// Miami-Dade rows in the open season scored "directional only" while every one of them names an
// adopted resolution by number. One addition, identifier-bearing, paired with rows already verified
// by reading the instrument:
//   · `R-<1-4 digits>-<2 digits>` — a Miami-Dade County resolution, e.g. R-551-26 (the RTCBPA
//     density bonus), R-992-25 (first-and-last-mile transit) and R-446-25 (the standardised master
//     development agreement). Both the `R-` prefix and the two-part number are required.
// ⚠ WHAT THIS DELIBERATELY DOES NOT ADMIT: the county ORDINANCE form, a bare `25-59` / `26-51`.
//    Two digits, a hyphen and two more digits is a date range, a score and a code section as often
//    as it is an instrument, and admitting it would make passing mean nothing. It costs nothing
//    here: every Miami-Dade row that names an ordinance also names a resolution, so all 11 pass on
//    the rule above. Cite the resolution number alongside the ordinance and the gate can see it.
// ⚠ WIDENED A SEVENTH TIME (2026-10-22, voting-rights Season 3 re-audit), for the bill numbering of
// WYOMING, IOWA and MINNESOTA, which call a bill a "File": Senate File 190 / SF0190 / SF 413, House File
// 590 / HF 1830. The re-audit of the carried voting-rights seats (CA_0318) failed a Wyoming senator's row
// as "directional only" while its reasoning named SF0190, the bill he was chief sponsor of, read at
// wyoleg.gov. Two additions, both identifier-bearing:
//   · `(Senate|House) File <number>` — the chamber word and the number, exactly as `(House|Senate)
//     Bill \d` above. A bare "file" never passes.
//   · `SF<number>` / `HF<number>` — upper case, a number of 1–4 digits that ENDS the token, so Wyoming's
//     zero-padded `SF0190` passes while "SF 49ers" and lower-case prose do not.
// ⚠ EIGHTH WIDENING (2026-10-22, voting-rights Season 3 run). The Massachusetts General Court prints
// its bills as `H.4359` / `S.2554` — a chamber letter, a period and the number with no space. The
// pattern saw `S. 1383` (the federal form below) but not `H.4359`, so a row naming "H.4359 House
// Amendment #7" failed as "names no instrument". Admitted: `H.` + 3-5 digits, no space, which is the
// printed form. `S.` + digits was already admitted. Refused: `H. Smith`, `H. 12` (a spaced short
// number reads as a section or a page as often as a bill).
// ⚠ NINTH WIDENING (2026-10-28, Knight Philadelphia slice). PHILADELPHIA numbers its council
// legislation as a six-digit `Bill No. 250568` / `Bill #250568` — a two-digit year followed by a
// four-digit sequence — and nothing in this pattern saw it. Mayor Parker’s housing row failed
// `record-no-instrument` while its reasoning named Bill #250568, the ordinance authorising $800
// million in H.O.M.E. bonds, read at phlcouncil.com.
// 🔴 THE CHEAP WAY THROUGH THIS GATE WAS ALREADY OPEN, AND IT IS WORSE. A bare `Ordinance`
// matches below, so a row could pass by DROPPING the number and keeping the generic word — and a
// bare `Ordinance` is not identifier-bearing, so stanceGate never checks it against the snippets.
// Admitting the number makes the gate STRICTER for these rows, not looser: `instrument-not-cited`
// then has something it can look up.
// One addition, identifier-bearing:
//   · `Bill No. <6 digits>` / `Bill #<6 digits>` — the word "Bill", a "No." or "#", and exactly six
//     digits. Refused: a bare six-digit number (an id, a dollar figure or a zip+4 fragment as often
//     as a bill) and "Bill 250568" with no marker at all.
// ⚠ TENTH WIDENING (2026-10-28, Knight Philadelphia slice). AN EXECUTIVE ORDER IS A MAYOR’S
// PRIMARY INSTRUMENT AND THIS PATTERN HAD NO FORM FOR ONE. Nothing above matches "Executive Order
// No. 7-25", so every mayor in the corpus was unseatable on their own orders — the gap is general,
// not Philadelphian. Found on Mayor Parker’s homelessness-response row, seated on EO 7-25 ("One
// Philly Response to Ending Street Homelessness", signed 2025-12-19), whose Section 1 orders the
// Office of Homeless Services to "provide financial support to operate 1,000 new shelter beds … by
// January 31, 2026". That is operative, not a study directive, so C47 does not refuse it.
// One addition, identifier-bearing:
//   · `Executive Order [No.] <1-4 digits>-<2 digits>` — the words "Executive Order" are REQUIRED, so
//     the bare `7-25` that the R- form below deliberately refuses stays refused here too.
// 🔴 LEADING ZEROS ARE A REAL HAZARD HERE AND ARE NOT SOLVED. Philadelphia’s own index lists
//    "07-25" while the signed PDF heads itself "EXECUTIVE ORDER NO. 7-25", and
//    canonicalizeInstrumentId collapses those to "725" and "0725" — different identifiers. Write the
//    order in reasoning EXACTLY as the snippet you cite spells it, or instrument-not-cited fires on a
//    row whose source names the very order its reasoning does.
// Michigan letter-named joint resolutions (2026-10-30), identifier-bearing: `HJR B` / `HJRB` / `House Joint
// Resolution B` (copied to stanceGate.ts INSTRUMENT_IDENTIFIER_PATTERNS). Georgia Senate Resolutions (2026-10-31): `SR 838` /
// `SR838` (LegiScan) / `Senate Resolution 838` (copied there too). Case-sensitive, so a name suffix "Sr." never matches.
// ⚠ ELEVENTH WIDENING (2026-11-06, ruled by Chris Andrews after voting-rights Stage 5 Ohio). OHIO writes its bills
// DOTTED — `H.B. 472`, `Sub. S.B. 293`, `S.J.R. 10`, `H.C.R. 18` — and this pattern saw only `HB 472`, so 144 Ohio
// rows had to be respelled by hand in overrides.json before they passed. It also never saw a NUMBERED `HJR`, `HCR`
// or `SCR` at all (only `SJR` and Michigan's lettered `HJR B`): the "HJR joins the list of vocabulary this gate
// cannot read" note in 2026-10-22-repair-marker-remainder/RE-READ.md. Done in its own change, with its tests, not in
// the pass that failed the rows. Three additions, all identifier-bearing — a number is required in each:
//   · `H.B. <n>` / `S.B. <n>` (a period after EACH letter, an optional `No.`), e.g. Mississippi's `H. B. No. 586`.
//   · `H.J.R.` / `S.J.R.` / `H.C.R.` / `S.C.R.` + number, the same shape.
//   · `HJR` / `SJR` / `HCR` / `SCR` + number, undotted.
// Refused: `H.B. Fuller` and `S.C.R. Smith` (no number), `H. Smith`. stanceGate's INSTRUMENT_IDENTIFIER_PATTERNS
// already had all three forms, so nothing needs copying there.
// ⚠ TWELFTH WIDENING (2026-12-02, gun-policy federal Stage 5). The record script's first federal run wrote
// `HR 1674 (2025)` and `HJRES 44 (2023)`, and this pattern saw neither (`\bH\.R\.` needs the dots), so 273 rows of
// federal-06-finish failed record-no-instrument and were respelled by hand. It also never saw the dotted
// `H.J.Res. 44` at all. billName now writes the dotted form; this is the safety net for a coder who writes it bare.
// Three additions, all identifier-bearing — a number is required in each:
//   · `HR <n>`, undotted (`\bHR\s?\d`). Refused: "the HR department".
//   · `H.J.Res. <n>` / `H. J. RES. <n>` / `HJRES <n>`, and the same for `S.J.Res.`.
// The Michigan letter form `HJR B` no longer reads the `ES` of `HJRES` as a letter, so a bare `HJRES` with no
// number is refused. stanceGate's INSTRUMENT_IDENTIFIER_PATTERNS takes the same two changes.
// ⚠ FOURTEENTH WIDENING (2026-12-11, ruling record-kind.federal-resolutions, answer B). A federal simple or
// concurrent resolution can seat a chair when it states an act on the ladder, and the record script now writes it as
// Congress prints it (billName): `H.Res. 5`, `S.Res. 682`, `H.Con.Res. 14`, `S.Con.Res. 3`. This pattern saw none of
// them, so a sponsorship line failed record-no-instrument. One addition, identifier-bearing — a number is required:
//   · `H.Res. <n>` / `H. RES. <n>` / `HRES <n>`, and `H.Con.Res.` / `HCONRES`, and the same for S.
// Refused: "the S.Res. was agreed to", "HRES rules apply" (no number). stanceGate's INSTRUMENT_IDENTIFIER_PATTERNS
// takes the Senate forms; its case-insensitive H pattern already read the House ones.
// ⚠ THIRTEENTH WIDENING (2026-12-03, Indianapolis municipal slice). INDIANAPOLIS NUMBERS ITS COUNCIL
// LEGISLATION BY PROPOSAL, and that is the identifier its own record is keyed on: the City-County
// Council's public API searches, returns and links everything by `proposal_number` + year, and the
// filed PDF heads itself "PROPOSAL NO. 30, 2026". An ordinance or resolution number is assigned only
// if and when the thing PASSES — so a sponsorship cited on a proposal that failed, which is exactly
// what C37 says sponsorship evidences (the bill AS FILED), has no other number to give.
// Found on Jesse Brown's `data-centers` row, seated on Proposal No. 30, 2026, which he initiated and
// drafted: its Section 1 asks data center developers to drop non-disclosure agreements and seek
// Community Benefit Agreements, Section 2 discourages local tax abatements, and Section 3 says the
// Council "would prefer to avoid the need for a total moratorium". Operative, not a study directive,
// so C47 does not refuse it. The proposal FAILED 11-13-1; the sponsorship still stands as evidence.
// One addition, identifier-bearing — BOTH the number and the year are required:
//   · `Proposal No. <1-4 digits>, <year>`, also accepting "(2026)" or a plain space before the year.
// 🔴 The year is required ON PURPOSE. A bare "Proposal No. 30" is a committee paper, an RFP response
//    or an agenda line as often as it is a council instrument, and admitting it would make passing
//    this gate mean less. Refused: `Proposal No. 30` with no year, and a bare `Proposal`.
// ⚠ FIFTEENTH WIDENING (2026-12-23, fossil-fuels Stage 5 Washington). A legislature's joint or concurrent MEMORIAL is
// its sponsors' stated position and can seat a chair when its resolved clauses state one (codebook V4), and Washington
// numbers it `HJM 4003`. 20 seats that rest on that sponsorship failed record-no-instrument. One addition, a number required:
//   · `HJM` / `SJM` / `HCM` / `SCM` + number. Refused: "the HJM passed". stanceGate's INSTRUMENT_IDENTIFIER_PATTERNS takes it too.
// ⚠ SIXTEENTH WIDENING (2026-12-23, border-security signed papers). A filing or a rulemaking comment an attorney general
// signed is a record (codebook V3, Q8), and none of its numbers was read here: 29 seats failed record-no-instrument while
// each named its paper. Three additions, each the number the paper itself prints; a bare "No. 26-239" stays refused:
//   · `No. 26-239, U.S. Supreme Court` · `No. 1:23-cv-00106` (a federal district court) · `88 Fed. Reg. 11,704`.
// stanceGate's INSTRUMENT_IDENTIFIER_PATTERNS takes all three, so the snippet must show the number too.
// "No. 155, Original": a case on the U.S. Supreme Court's original docket, as the filing prints it (2020-election).
// ⚠ SEVENTEENTH WIDENING (2026-12-24, abortion Stage 5). Nebraska's one-chamber legislature numbers every bill `LB 574`, and
// a governor's signature on it was refused as naming no bill. One addition, capitals and a number required:
//   · `LB` + 1-4 digits. Refused: "lb 574", "the LB passed", "150 lb 5". stanceGate's INSTRUMENT_IDENTIFIER_PATTERNS takes it too.
// ⚠ EIGHTEENTH WIDENING (2026-12-27, fossil-fuels step 30). A letter or an order an official signed is a record (codebook V3,
// Q8), and three numbers such a paper prints were not read here: 6 of 10 seats failed record-no-instrument while the paper
// each rests on names its order, docket or rule. Three additions, a number required in each:
//   · `Executive Order 14008` (the President's; five digits) · `BOEM-2025-0483` (the federal offshore leasing docket)
//   · `89 Fed. Reg. 38712` (as the White House prints it, without the comma).
// Refused: "an executive order", "Executive Order 14" and a bare "2025-0483". A letter that prints no number stays refused:
// write it as `statement`. stanceGate's INSTRUMENT_IDENTIFIER_PATTERNS takes all three, so the snippet must show the number.
// ⚠ NINETEENTH WIDENING (2026-12-27, abortion step 40). Wisconsin, Nevada, New Jersey and California number a lower-house
// joint resolution `AJR 10`; only `SJR` / `HJR` were read, so 18 seats resting on one sponsorship failed record-no-instrument.
// One addition, capitals and a number required: `AJR` + 1-4 digits. Refused: "the AJR passed", "ajr 10". stanceGate's
// INSTRUMENT_IDENTIFIER_PATTERNS takes it too.
// ⚠ TWENTIETH WIDENING (2026-12-30, same-sex-marriage step 36). California numbers a proposed constitutional amendment
// `ACA 5` or `SCA 1`; neither was read, so a sponsorship of one failed record-no-instrument. One addition, capitals and a
// number of 1-3 digits required: `ACA` / `SCA` + number. Refused: "the ACA was repealed", "ACA 2010" (the health law and
// its year). stanceGate's INSTRUMENT_IDENTIFIER_PATTERNS takes it too.
// ⚠ TWENTY-FIRST WIDENING (2026-12-30, campaign-finance step 31). A law proposed by a voters' petition gets a floor vote in
// Michigan, and its only name there is "Initiative Petition 1": 67 seats on that roll call failed record-no-instrument.
// One addition, a number AND a year required: `Initiative Petition 1 (2026)`. Refused: "signed the initiative petition",
// "Initiative Petition 1" with no year. stanceGate's INSTRUMENT_IDENTIFIER_PATTERNS takes it too, and folds it to "ip1".
// ⚠ TWENTY-SECOND WIDENING (2026-12-31, school-vouchers step 28). California numbers a lower-house concurrent resolution
// `ACR 229`; only `HCR` / `SCR` were read, so two seats resting on one sponsorship failed record-no-instrument.
// One addition, capitals and a number required: `ACR` + 1-4 digits. Refused: "the ACR passed", "acr 229". stanceGate's
// INSTRUMENT_IDENTIFIER_PATTERNS takes it too.
export const NAMES_INSTRUMENT =
  /(\bHB\s?\d|\bSB\s?\d|\b(?:House|Senate) Docket No\.\s?\d{1,5}\b|\b(?:House|Senate) Bill \d{1,4}\b|\bS\.L\. 20\d{2}-\d{1,4}\b|\bH\.R\.|\bS\.J\.Res|\bAB-?\s?\d|\bLD\s?\d|\bLB\s?\d{1,4}\b|\bSJR\s?\d|\bA[CJ]R\s?\d{1,4}\b|\b[AS]CA\s?\d{1,3}\b|\bInitiative Petition \d{1,3} \(20\d{2}\)|\b[HS]JR(?!ES\b)\s?[A-Z]{1,2}\b|\bHR\s?\d|\b[HS]\.?\s?J\.?\s?(?:Res|RES)\.?\s?\d|\b[HS]\.?\s?(?:Con\.?\s?|CON\.?\s?)?(?:Res|RES)\.?\s?\d|\b(?:House|Senate) Joint Resolution [A-Z]{1,2}\b|\bSR\s?\d{1,4}\b|\bSenate Resolution \d{1,4}\b|\bAct\b|\bOrdinance\b|[Vv]oted (YES|Yes|NO|No|Yea|YEA|Nay|NAY|AYE|Aye)|[Rr]oll [Cc]all|Chapter \d|Resolution No\.|Ordinance No\.|referrals? (approved|adopted|considered)|recorded roll call|Measure \d+\.\d+|\bO-\d{4,5}\b|\bR-\d{5,6}\b|\bProposition [A-Z0-9]{1,3}\b|Commissioners Court (approved|adopted|voted)|(?<![A-Za-z]\.)\bS\.\s?\d{1,4}\b|\bBan of (?:19|20)\d{2}\b|\bR-\d{1,4}-\d{2}\b|\b(?:Senate|House) File (?:No\. )?\d{1,4}\b|\b[SH]F\s?\d{1,4}\b|\bH\.\d{3,5}\b|(?<![A-Za-z]\.)\b[HS] \d{2,4}\b|\bBill (?:No\.\s?|#)\d{6}\b|\bExecutive Order (?:No\.\s?)?\d{1,4}-\d{2}\b|\b[HS]\.\s?B\.\s?(?:No\.\s?)?\d{1,4}\b|\b[HS]\.\s?[JC]\.\s?R\.\s?(?:No\.\s?)?\d{1,4}\b|\b[HS][JC]R\s?\d{1,4}\b|\b[HS][JC]M\s?\d{1,4}\b|\bProposal No\.\s?\d{1,4}[,\s(]+20\d{2}\b|\bNo\.\s?\d{1,3}, Original\b|\bNo\. \d{2}-\d{1,5}, U\.S\. Supreme Court\b|\bNo\. \d:\d{2}-cv-\d{5}\b|\b\d{2,3} Fed\. Reg\. \d{1,3}(?:,?\d{3})?\b|\bExecutive Order (?:No\.\s?)?1\d{4}\b|\bBOEM-20\d{2}-\d{4}\b)/;
// A source that could carry such an instrument, as opposed to a bio or an aggregator profile.
export const INSTRUMENT_SRC =
  /(legislature|mgaleg|leginfo|congress\.gov|govtrack|clerk\.house|senate\.gov\/legislative|\/bill|\/legislation|rollcall|roll_call|ordinance|agenda|minutes|\.pdf|capitol|legiscan)/i;
