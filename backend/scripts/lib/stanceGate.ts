/**
 * stanceGate — deterministic checks on the STANCE side of a research batch.
 *
 * The snippet verifier (src/lib/researchVerifier.ts) proves a quoted passage is really on the
 * cited page. It does not ask whether a row cites anything at all, whether the evidence can tell
 * ONE chair from its neighbour, whether party stood in for evidence, or whether the topic is a
 * question this season asks of this office. Those are these checks. Pure — no DB, no network —
 * so every rule, and every refusal, is pinned by stanceGate.test.ts.
 *
 * Two evidence classes (operator decision 2026-09-22):
 *   record    — something done in office. Must name the instrument (NAMES_INSTRUMENT). The
 *               regex is NOT widened here: a separate lane, not a looser gate.
 *   statement — the person's own words. No instrument to name, so it goes to human review.
 *
 * A BLANK (value 0 + a codebook V6 blank_reason, evidence_type `blank`; spec
 * 2026-10-07-season2-blank-review-design.md §3.2) claims no chair, so the chair checks
 * (record-no-instrument, instrument-not-cited, quote-not-in-snippet, ballotpedia-only) do not
 * apply. Its sources are the sources the coder EXAMINED; the source checks (ballotpedia-non-survey
 * among them) and party-inference still run on them.
 */
import { NAMES_INSTRUMENT } from './chair-evidence-patterns.mjs';
import { isCandidateConnectionUrl, passageInSurveySection, withoutFragment } from './candidate-connection.mjs';
import {
  MIN_SNIPPET_WORDS, normalizeText, normName, normTopic, stanceKey, type EvidenceRow, type StanceRow,
} from '../../src/lib/researchVerifier.js';
import { BLANK_REASONS } from '../../src/lib/blankReasons.js';
import { namesPartyTagOrColour } from '../../src/lib/partyLabels.js';
import { isRollCallXmlUrl, parseRollCallLine } from '../../src/lib/rollCallEvidence.js';
import { isLegiscanUrl, parseLegiscanLine } from '../../src/lib/legiscanEvidence.js';
import { isOfficialHost, parseOfficialLine, parseSignedLine } from '../../src/lib/officialRecordEvidence.js';
import { isIgaRollCallUrl, parseIgaRollCallLine } from '../../src/lib/igaRollCallEvidence.js';
import { isMaRollCallUrl, parseMaRollCallLine } from '../../src/lib/maRollCallEvidence.js';
import { isStateRollCallUrl, parseStateRollCallLine } from '../../src/lib/stateRollCallEvidence.js';
import { isActionAgendaUrl, parseActionAgendaLine } from '../../src/lib/actionAgendaEvidence.js';
import { appliesToLevel, type Level, type TopicApplicability } from '../../src/lib/topicApplicability.js';

export interface ResearchRow {
  full_name: string;
  topic_key: string;
  value: number | null;
  reasoning: string;
  evidence_type: string;
  source_urls: string[];
  /** Codebook V6 blank reason; set exactly when value is 0 (a blank). Absent in older research.csv files. */
  blank_reason?: string | null;
}
export interface BundleTopic extends TopicApplicability {
  topic_id: string;
  topic_key: string;
  /** The open season's PIN for the topic — what an answer write records, and the drift key. */
  topic_revision_id: string;
  /**
   * The SERVED revision (ADR 0006: latest published/superseded revision of the pin's version) —
   * the revision whose question_text and stances this bundle carries, i.e. what voters read.
   */
  served_revision_id?: string;
  question_number: number;
  title: string;
  question_text: string;
  stances: { value: number; text: string }[];
  /** CA_0302: levels at which this topic is asked on own words only. Absent in bundles built before it. */
  own_words_levels?: Level[];
}
export interface BundlePolitician { full_name: string; politician_id: string; level: Level | null; race_id: string | null }
/**
 * Every check this gate can emit. Exported as a value so a reader of gate-findings.json
 * (verify-stance-research.ts) can refuse a check_id this gate never writes, rather than
 * trusting any string.
 */
export const GATE_CHECK_IDS = [
  'unknown-politician', 'ambiguous-politician', 'duplicate-row', 'value-out-of-range', 'topic-not-in-season',
  'topic-out-of-scope', 'level-unknown', 'no-source', 'source-without-snippet', 'snippet-too-short',
  'evidence-type-invalid', 'record-no-instrument', 'statement-needs-review', 'party-inference',
  'reasoning-empty', 'ballotpedia-only', 'ballotpedia-non-survey', 'source-no-path', 'pointer-only-source', 'instrument-not-cited',
  'quote-not-in-snippet', 'evidence-url-not-cited', 'blank-reason-invalid', 'blank-unexamined-fallback', 'snippet-page-code',
] as const;
export type GateCheckId = typeof GATE_CHECK_IDS[number];
export interface GateFinding {
  full_name: string; topic_key: string; check_id: GateCheckId; severity: 'high' | 'medium'; what: string;
}

// Two regexes, deliberately different case sensitivity:
//   PARTY_NAMES is case-SENSITIVE because its list includes the ADJECTIVE "Democratic", which has
//     an unrelated lowercase common-word sense ("the democratic process" = relating to democracy,
//     not the party). Capitalization is the only signal that distinguishes them, so this regex
//     must not be loosened to `/i`. It also excludes "Democratic Republic" (a negative lookahead)
//     — "the Democratic Republic of the Congo" is a country name, not a party tell; "Democratic
//     nominee" and "the Democratic caucus" are unaffected and still flagged.
//   PARTY_NOUNS_ANY_CASE (below) covers only the NOUN forms — "democrat(s)", "republican(s)",
//     "gop" — which name the party in any case: a noun has no such unrelated sense, so "a lifelong
//     democrat" is a party tell whether or not it happens to be capitalized. It excludes ONLY the
//     fixed legal phrase "republican(s) form of government" (a negative lookahead) — the Article
//     IV Guarantee Clause wording, not the party. Fix round 2 (controller ruling): the exclusion
//     was widened to bare "republican(s) government" in round 1 and that let real party mentions
//     through ("the republican government of the state", "under republican government, taxes
//     fell") — bare "republican government" is ambiguous (it can mean the GOP-led government, not
//     a form of government), and a missed party mention (false negative) costs more than an extra
//     row sent back to research (false positive), so it is deliberately NOT excluded. "a lifelong
//     republican" and "Republicans in the chamber" were never excluded and still flag.
/** Capitalised party names only: "the democratic process" is not a party tell; "Democratic nominee" is. */
export const PARTY_NAMES = /\b(Democrats?|Democratic(?!\s+Republic\b)|Republicans?|GOP|Libertarians?|Lincoln Party|Green Party)\b/;
export const PARTY_PHRASES =
  /\b(party (?:line|platform|affiliation|position)|as an? (?:conservative|liberal|progressive)|consistent with (?:her|his|their) party)\b/i;
/** The noun forms only, any case — "Republic"/"democratic process"/"republican form of government" do not match; bare "republican government" DOES match (see block comment above). */
export const PARTY_NOUNS_ANY_CASE = /\b(democrats?|republicans?(?!\s+form\s+of\s+government\b)|gop)\b/i;

const wordCount = (s: string) => normalizeText(s).split(' ').filter(Boolean).length;

// C57: mirrors check-stance-sources.mjs's BALLOTPEDIA_ONLY predicate (backend/scripts/check-stance-sources.mjs):
// a source on ballotpedia.org is a bio, not a citation. One carve-out, ruling 2026-10-07 (Chris Andrews): a
// Candidate Connection survey answer is the candidate's own words. It needs BOTH tests from
// lib/candidate-connection.mjs — the URL carries #Campaign_themes AND the cited snippet is inside that
// section of the fetched page (ctx.surveySections, keyed by page URL without fragment). The SQL check can
// only test the URL; this pre-write gate is where the page-text half is enforced. No section supplied =
// the carve-out does not apply (fails closed), so a bare anchor never waives the check by itself.
function isBallotpediaUrl(url: string): boolean {
  try { return /(^|\.)ballotpedia\.org$/i.test(new URL(url).hostname); } catch { return /ballotpedia\.org/i.test(url); }
}

// C58: mirrors check-stance-sources.mjs's PRIMARY_SITE_NO_PATH predicate (~L206-218) — a source URL that is
// a bare domain with no path. Medium, not high: a bare root belonging to the subject can still support the
// claim (see that script's comment for the measured rationale); it just needs a path for precision.
function hasNoPath(url: string): boolean {
  try {
    const u = new URL(url);
    return u.pathname === '' || u.pathname === '/';
  } catch { return false; } // an unparseable URL is a NON_URL_SOURCE-shaped problem, not this one
}

// Mirrored (not imported) from .claude/skills/research-stances/scripts/build-and-check.mjs's
// POINTER_ONLY_SOURCE: that script lives outside backend/'s tsconfig rootDir. VOTE411 answers are the
// candidate's own words, but LWV terms bar reproducing them without written permission, so they cannot be a
// cited source. lwvlac.org is deliberately left OUT — open question for the program owner (task 6 brief,
// 2026-09-23) — keep in sync with the original if it changes.
const POINTER_ONLY_SOURCE = /vote411\.org|thevoterguide\.org/i;

// Identifier-bearing subset of NAMES_INSTRUMENT (chair-evidence-patterns.mjs): the forms that NAME a
// specific instrument by number, letter or dated title, as opposed to a bare "Act"/"Ordinance", "voted
// yes", "roll call" or "Commissioners Court approved" — which say something happened but cannot themselves
// be looked up in a source's text. NAMES_INSTRUMENT is NEVER widened for this gate; if a future widening of
// NAMES_INSTRUMENT adds a new IDENTIFIER-bearing form, copy it here too (a new bare-action form needs no
// change here). Each pattern tolerates an optional period/space between the letters ("HB" / "H.B." / "HB.")
// so extraction does not depend on which spelling the reasoning happened to use; comparison against a
// snippet is done separately, by canonicalizing both sides (canonicalizeInstrumentId, below).
const INSTRUMENT_IDENTIFIER_PATTERNS: RegExp[] = [
  /\bH\.?B\.?\s?\d+\b/,
  /\bS\.?B\.?\s?\d+\b/,
  // Wisconsin pages title a bill "2025 Assembly Bill 325" (gun-policy step 57, 2026-12-27); it folds to "ab325".
  /\b(?:House|Senate|Assembly) Bill \d{1,4}\b/,
  // Mississippi roll-call PDFs head each vote "On S. B. No. 2548." / "H. B. No. 586 passed" (2026-11-05);
  // canonicalizeInstrumentId drops the "no" run after the chamber prefix, so both fold to "sb2548" / "hb586".
  // Hawaii prints "H.B. NO. 1704" on every page (voting-rights step 27, 2026-12-27).
  /\b[HS]\.\s?B\.\s?N[Oo]\.\s?\d+\b/,
  // South Dakota's 2018 and 2019 introduced texts head the bill "HOUSE BILL NO. 1041" / "SENATE BILL NO. 47" in
  // capitals (sd-01, 2026-11-17: a sponsorship cited on that text). Folds to "hb1041" / "sb47" as above.
  // Pennsylvania and Indiana print "HOUSE BILL No. 1675" (voting-rights step 27, 2026-12-27).
  /\b(?:HOUSE|SENATE) BILL N[Oo]\.\s?\d{1,4}\b/,
  // Its enrolled acts of 2005 and 2006 close with "House Bill No. 1215" (abortion step 29, 2026-12-26).
  /\b(?:House|Senate) Bill No\.\s?\d{1,4}\b/,
  // Nevada's bill texts head the bill "ASSEMBLY BILL NO. 80" / "SENATE BILL NO. 143" (nv-01, 2026-11-21: a
  // sponsorship cited on the introduced text, runner's ruling). "ASSEMBLY BILL NO. 80" folds to "ab80".
  /\bASSEMBLY BILL NO\.\s?\d{1,4}\b/,
  // Washington's bill texts head the bill "SENATE BILL 6476" / "HOUSE BILL 1240" in capitals with no "NO."
  // (wa-04-rr5h, 2026-11-22: a 2017 co-sponsorship cited on the official text, the only page that prints the
  // sponsors). Folds to "sb6476" / "hb1240" through SPELLED_OUT.
  /\b(?:HOUSE|SENATE) BILL \d{1,4}\b/,
  /\bS\.?L\.?\s?20\d{2}-\d{1,4}\b/,
  // The U.S. House Clerk prints "H. R. 22" (a space after each period) and "H. J. RES. 44" (2026-10-07).
  /\bH\.?\s?R\.?\s?\d+\b/,
  /\bH\.?\s?(?:J\.?\s?|Con\.?\s?)?Res\.?\s?\d+\b/i,
  // The Clerk's vote pages print "S J RES 80" with spaces (fossil-fuels fed-01, 2026-12-23: 357 instrument-not-cited).
  /\bS\.?\s?J\.?\s?(?:Res|RES)\.?\s?\d+\b/,
  // Congress.gov's own id spelling, undotted: "SJRES 20" (2026-12-02, gun-policy federal-06-finish). "HJRES 44" is
  // read by the case-insensitive H pattern above, and "SJRES 20" by the S.J.Res. pattern. Both fold to "sjres20" /
  // "hjres44", as storeIdToken does.
  // Senate simple and concurrent resolutions (2026-12-11, ruling record-kind.federal-resolutions): "S.Res. 682",
  // "S. CON. RES. 3", "SRES 682", "SCONRES 3"; they fold to "sres682" / "sconres3", as storeIdToken does. The House
  // forms ("H.Res. 5", "H.Con.Res. 14", "HRES 5") are read by the case-insensitive H pattern above. Case-sensitive, so
  // the word "res" after a lone "s" is never read as a bill.
  /\bS\.?\s?(?:Con\.?\s?|CON\.?\s?)?(?:Res|RES)\.?\s?\d+\b/,
  // Asymmetric on purpose: unlike HB/SB/HR above, the hyphen sits AFTER the optional periods ("A.B.-123"
  // as well as "AB-123"), because NAMES_INSTRUMENT's own AB form pairs the hyphen with the digits, not
  // with a period a reasoning-writer might also add — canonicalization strips both, so the extra
  // leniency here cannot admit anything canonicalizeInstrumentId would not already collapse to "ab123".
  /\bA\.?B\.?-?\s?\d+\b/,
  /\bLD\s?\d+\b/,
  // Nebraska's one chamber numbers every bill "LB 574", and its pages print "LB574" (abortion, 2026-12-24).
  /\bLB\s?\d{1,4}\b/,
  // An Assembly joint resolution: "AJR 10" (reasoning), "AJR10" (LegiScan) (Wisconsin, abortion, 2026-12-27).
  // And an Assembly concurrent resolution, California's "ACR 229" (school-vouchers, 2026-12-31).
  /\bA[CJ]R\s?\d{1,4}\b/,
  // A California constitutional amendment: "ACA 5" (reasoning), "ACA5" (LegiScan) (same-sex-marriage, 2026-12-30).
  /\b[AS]CA\s?\d{1,3}\b/,
  // A law proposed by a voters' petition: "Initiative Petition 1 (2026)" (reasoning), "IP1" (our official-record line)
  // (Michigan, campaign-finance, 2026-12-30). Folds to "ip1" through SPELLED_OUT.
  /\bInitiative Petition \d{1,3}\b/,
  /\bIP\d{1,3}\b/,
  // Maine's bill texts head the bill "Legislative Document No. 1103" (me-01, 2026-12-01: a sponsorship cited on the
  // bill as printed, the only page that names its sponsors). Folds to "ld1103" through SPELLED_OUT.
  /\bLegislative Document No\.\s?\d{1,4}\b/,
  // Massachusetts dockets, spelled out only: a bare "HD 815" is also a House district. Folds to "hd815" / "sd391".
  /\b(?:House|Senate) Docket No\.\s?\d{1,5}\b/,
  /\bSJR\s?\d+\b/,
  // Joint and concurrent memorials: Washington's "HJM 4003" (2026-12-23, fossil-fuels wa-01).
  /\b[HS][JC]M\s?\d+\b/,
  // Ohio (oh-01, 2026-11-06): the official texts head a bill "Sub. S. J. R. No. 10", "H. C. R. No. 18" and, on enrolled
  // copies, "(Substitute House Bill Number 458)" / "(Substitute Senate Joint Resolution Number 10)"; coders write the
  // dotted "S.J.R. 10" / "H.C.R. 18". canonicalizeInstrumentId folds the "no"/"number" run and the spelled-out
  // chamber, so all of them compare as "sjr10" / "hcr18" / "hb458".
  /\b[HS]\.\s?[JC]\.\s?R\.\s?(?:No\.\s?)?\d+\b/,
  /\b[HS][JC]R\s?\d+\b/,
  /\b(?:House|Senate) (?:Bill|Joint Resolution|Concurrent Resolution) Number \d{1,4}\b/,
  /\b(?:House|Senate) (?:Joint|Concurrent) Resolution \d{1,4}\b/,
  // Michigan names joint resolutions by letter: "HJR B" (reasoning), "HJRB" (LegiScan), "House Joint
  // Resolution B" (the official heading); canonicalizeInstrumentId folds all three to "hjrb" (2026-10-30).
  // Never the "ES" of a federal "HJRES 44" / "SJRES 20": that read a bare "HJRES" as a bill nobody holds (2026-12-02).
  /\b[HS]JR(?!ES\b)\s?[A-Z]{1,2}\b/,
  /\b(?:House|Senate) Joint Resolution [A-Z]{1,2}\b/,
  // Georgia Senate Resolutions (2026-10-31): "SR 838" (reasoning), "SR838" (LegiScan), "Senate Resolution 838"
  // (official heading); canonicalizeInstrumentId folds all three to "sr838". Case-sensitive: "Sr." never matches.
  /\bSR\s?\d+\b/,
  /\bSenate Resolution \d{1,4}\b/,
  // State resolutions as the text heads them (2020-election, 2026-12-23): "HOUSE RESOLUTION NO. 325" (Michigan),
  // "HOUSE RESOLUTION No. 7" (Pennsylvania), "House Resolution No. 2" (Missouri), "SENATE RESOLUTION 3" (Wisconsin),
  // "HOUSE CONCURRENT RESOLUTION 2033" (Arizona). A House resolution needs the "No.": without it the words would fold
  // to the federal bill "H.R. 5", which is another thing.
  /\b(?:HOUSE|House|SENATE|Senate) (?:(?:CONCURRENT|Concurrent) )?(?:RESOLUTION|Resolution) N[Oo]\.\s?\d{1,4}\b/,
  /\b(?:SENATE RESOLUTION|(?:HOUSE|SENATE) CONCURRENT RESOLUTION) \d{1,4}\b/,
  // Indianapolis numbers its council legislation by PROPOSAL (2026-12-03, Indianapolis municipal slice).
  // The council's public API keys everything on proposal_number + year, and the filed PDF heads itself
  // "PROPOSAL NO. 30, 2026" in capitals while a coder writes "Proposal No. 30, 2026" — canonicalizeInstrumentId
  // folds both to "proposalno302026". An ordinance or resolution number is assigned only on passage, so a
  // sponsorship cited on a FAILED proposal (what C37 calls the bill as filed) has no other identifier.
  // The year is required: a bare "Proposal No. 30" is an agenda line or an RFP response as often as an instrument.
  /\bProposal No\.\s?\d{1,4}[,\s(]+20\d{2}\b/i,
  /\bChapter\s?\d+\b/,
  /\bResolution No\.?\s?\d+\b/,
  /\bOrdinance No\.?\s?\d+\b/,
  /\bMeasure \d+\.\d+\b/,
  /\bO-\d{4,5}\b/,
  /\bR-\d{5,6}\b/,
  /\bProposition [A-Z0-9]{1,3}\b/,
  // Not the "S. 693" inside Puerto Rico's "P. del S. 693", which is a bill of its own Senate (2026-12-28).
  /(?<![A-Za-z]\.)(?<!\bdel )\bS\.?\s?\d{1,4}\b/,
  // South Carolina (2026-11-10): House bills are four-digit and printed bare — "H 3003" in prose, "H. 3003"
  // in the journals, "H3003" in a LegiScan line. All three canonicalize to "h3003". Four digits only, so a
  // stray "H 12" is never read as a bill.
  /(?<![A-Za-z]\.)\bH\.?\s?\d{4}\b/,
  /\bBan of (?:19|20)\d{2}\b/,
  // A case on the U.S. Supreme Court's original docket (2020-election, 2026-12-22: the brief 126 House members signed),
  // as the Court prints it on the filing: "No. 155, Original". ", Original" is required: a bare "No. 155" is anything.
  /\bNo\.\s?\d{1,3}, Original\b/,
  // Court and rulemaking papers signed by attorneys general (border-security, 2026-12-23). The Supreme Court heads a brief
  // "No. 26-239 In the Supreme Court" and a coder writes "No. 26-239, U.S. Supreme Court": the lookahead leaves the number.
  /\bNo\. \d{2}-\d{1,5}(?=,? (?:In the Supreme Court|U\.S\. Supreme Court)\b)/i,
  // The Court's own opinion prints the number with an en dash, before the day it was argued: "No. 24–621. Argued December 9"
  // (campaign-finance step 57, 2027-01-01). ". Argued" is required: a bare "No. 24–621" is anything.
  /\bNo\. \d{2}[-–]\d{1,5}(?=\. Argued )/,
  /\b\d:\d{2}-cv-\d{5}\b/i,
  /\b\d{2,3} Fed\. Reg\. \d{1,3}(?:,?\d{3})?\b/,
  // Federal papers officials signed (fossil-fuels step 30, 2026-12-27): the President's orders, "Executive Order 14008"
  // (the number alone is taken, as for a city's order below), and the offshore leasing docket, "BOEM-2025-0483".
  /(?<=\bExecutive Order (?:No\.\s?)?)1\d{4}\b/i,
  /\bBOEM-20\d{2}-\d{4}\b/,
  /\bR-\d{1,4}-\d{2}\b/,
  // Philadelphia (2026-10-28). Matched by LOOKBEHIND so only the six digits are extracted: the city
  // prints the same bill as "Bill #250568" (phlcouncil.com) and "Bill No. 250568" (Legistar), and
  // canonicalizeInstrumentId keeps letter runs — so matching the whole phrase would canonicalize
  // those two to "bill250568" and "billno250568" and raise instrument-not-cited on a row whose
  // snippet names the very bill the reasoning does. Extracting "250568" alone is identical on both
  // sides. The lookbehind still requires the "Bill" marker, so a bare six-digit number never matches.
  /(?<=\bBill (?:No\.\s?|#))\d{6}\b/,
  // Executive orders (2026-10-28). Lookbehind again, for the same reason as the Philadelphia bill
  // above: a city writes "Executive Order No. 7-25" and "Executive Order 7-25" interchangeably, and
  // keeping the words would canonicalize those to "executiveorderno725" and "executiveorder725".
  // ⚠ This does NOT normalize leading zeros: "07-25" and "7-25" remain different identifiers, so a
  // row must spell the order the way the snippet it cites spells it.
  // Case-INSENSITIVE on purpose: extraction runs on the raw snippet, and a signed order heads itself
  // "EXECUTIVE ORDER NO. 7-25" in capitals while prose writes "Executive Order 7-25". Without the flag the
  // heading that carries the number is invisible and instrument-not-cited fires on a row citing the
  // order itself. Measured on Parker/homelessness-response, 2026-10-28.
  /(?<=\bExecutive Order (?:No\.\s?)?)\d{1,4}-\d{2}\b/i,
  // Colorado (co-01, 2026-11-19): the legislature prints a bill with its session year in the number, "HB23-1219",
  // "SB25-003", "HB20B-1013". The pattern above reads only "HB23" from it, so a coder's "HB 1219" never matched the
  // vote line (329 instrument-not-cited). canonicalizeInstrumentId drops the year: "HB23-1219" is "hb1219".
  // A coder may write it with a space, "SB 25-003" (co-01): read the same.
  /\b(?:HB|SB|HCR|SCR|HJR|SJR|HR|SR) ?\d{2}[AB]?-\d{3,4}\b/,
  // Puerto Rico (abortion, 2026-12-28) prints a House bill as "P. de la C. 1084" on the bill, "Proyecto de la Cámara
  // (PC1084)" on its page, and a Senate bill as "P. del S. 693" or "Proyecto del Senado 693" in the journal; our texts
  // say "House Bill 1084". Bills only: a joint resolution ("R. C. de la C. 353") is another measure and is not read.
  /\bP\. ?(?:de la C|del S)\. ?\d{1,4}\b/,
  /\bProyecto (?:de la C[aá]mara|del Senado) (?:\(P[CS])?\d{1,4}\b/,
  // Our official-record line writes the id of the bill's page closed up: "PS341", "PC699" (campaign-finance pr-01,
  // 2026-12-31). Closed up only: "PC 699" is also a section of a penal code. Not "(PC1084)",
  // which the pattern above has read.
  /(?<!\()\bP[CS]\d{1,4}\b/,
];

/**
 * The bill a legislature's own bill page is about, read from its address. Colorado (co-01, 2026-11-19): a
 * sponsorship is cited on the bill's page, leg.colorado.gov/bills/hb25-1164, and its snippet is the sponsor
 * list, which never prints the number (18 instrument-not-cited). The page address names one bill and the page is
 * that bill's own, so the address stands for the number. Only this host and path; never a vote page's #fragment.
 * congress.gov (border-security, 2026-12-23): the same, /bill/117th-congress/house-bill/1259. The verifier's reader
 * prints the title, sponsors and summary, not the number (about 200 instrument-not-cited on one federal batch).
 */
export function officialBillPageIdentifiers(url: string): string[] {
  const us = url.trim().match(/^https?:\/\/(?:www\.)?congress\.gov\/bill\/\d+(?:st|nd|rd|th)-congress\/(house|senate)-(bill|resolution|joint-resolution|concurrent-resolution)\/(\d{1,5})(?:[/?#].*)?$/i);
  if (us) {
    const house = us[1].toLowerCase() === 'house';
    const kind = { bill: house ? 'R' : '', resolution: 'RES', 'joint-resolution': 'JRES', 'concurrent-resolution': 'CONRES' }[us[2].toLowerCase()];
    return [`${house ? 'H' : 'S'}${kind} ${us[3]}`];
  }
  // LegiScan's US pages name the bill its own way: HB is H.R., SB is S., HR is H.Res., HJR is H.J.Res. A roll-call line
  // prints only that form when the motion does not name the bill (fossil-fuels fed-01, 2026-12-23), and a sponsor line
  // always (abortion fed-us2-c16, 2026-12-24).
  const ls = url.trim().match(/^https?:\/\/(?:www\.)?legiscan\.com\/US\/(?:rollcall|bill)\/([HS])(B|R|JR|CR)(\d{1,5})\/(?:id\/\d+|\d{4})\/?$/);
  if (ls) {
    const kind = { B: ls[1] === 'H' ? 'R' : '', R: 'RES', JR: 'JRES', CR: 'CONRES' }[ls[2]];
    return [`${ls[1]}${kind} ${ls[3]}`];
  }
  // Massachusetts (education-library-books ma-01, 2026-12-23): the petitioner list on a bill's PDF, or the bill's page,
  // prints "SENATE . . . No. 2528", never "S 2528". The address names the bill: /Bills/193/S2528 or S2528.pdf.
  const ma = url.trim().match(/^https?:\/\/(?:www\.)?malegislature\.gov\/Bills\/\d+\/(HD|SD|H|S)(\d{1,5})(?:\.pdf)?\/?$/);
  if (ma) return [`${ma[1]} ${ma[2]}`];
  const m = url.trim().match(/^https?:\/\/(?:www\.)?leg\.colorado\.gov\/bills\/([a-z]{2,3}\d{2}[ab]?-\d{3,4})\/?(?:[?#].*)?$/i);
  return m ? extractInstrumentIdentifiers(m[1].toUpperCase()) : [];
}

/** Every identifier-bearing instrument mention in `text`, as raw matched substrings (may repeat). */
export function extractInstrumentIdentifiers(text: string): string[] {
  const out: string[] = [];
  for (const pattern of INSTRUMENT_IDENTIFIER_PATTERNS) {
    const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    out.push(...(text.match(re) ?? []));
  }
  // Cases the Supreme Court heard together share one heading: "Nos. 14-556, 14-562, 14-571, 14-574 In the Supreme Court"
  // (same-sex-marriage step 39, 2026-12-30: the Obergefell briefs 66 officials signed). Each number on it is read as if it
  // stood alone; the words "In the Supreme Court" (or "U.S. Supreme Court") stay required, as for one number.
  for (const m of text.matchAll(/\bNos\. (\d{2}-\d{1,5}(?:(?:,| and|, and| &) \d{2}-\d{1,5})+),? (?:In the Supreme Court|U\.S\. Supreme Court)\b/gi)) {
    out.push(...m[1].match(/\d{2}-\d{1,5}/g)!.map((n) => `No. ${n}`));
  }
  return out;
}

// Spelled-out chamber forms fold to the short form, so the official heading "Senate Bill 303" and
// "House Joint Resolution B" match a reasoning's "SB 303" and "HJR B" (Michigan, 2026-10-30).
const SPELLED_OUT: [RegExp, string][] = [
  [/^housejointresolution/, 'hjr'], [/^senatejointresolution/, 'sjr'], [/^houseconcurrentresolution/, 'hcr'], [/^senateconcurrentresolution/, 'scr'],
  [/^senateresolution/, 'sr'], [/^houseresolutionno/, 'hr'], [/^housebill/, 'hb'], [/^senatebill/, 'sb'], [/^assemblybill/, 'ab'],
  [/^legislativedocumentno/, 'ld'], [/^housedocketno/, 'hd'], [/^senatedocketno/, 'sd'], [/^initiativepetition(?=\d)/, 'ip'],
  [/^(?:pdelac|proyectodelac[aá]?mara(?:pc)?|pc)(?=\d)/, 'hb'], [/^(?:pdels|proyectodelsenado(?:ps)?|ps)(?=\d)/, 'sb'],
];

/**
 * Canonical form for comparing an instrument identifier against snippet text: normalize (case,
 * whitespace, curly quotes — normalizeText), then collapse each run of letters or digits together with no
 * separator — "H.B. 1001", "HB 1001" and "HB1001" all become "hb1001". Digits stay grouped as their own run
 * (never split), so this cannot accidentally straddle an unrelated word boundary elsewhere in the snippet.
 * A spelled-out chamber prefix folds to its short form (SPELLED_OUT), and the zero padding after a letter
 * prefix is dropped ("SB0303", LegiScan's Michigan spelling, is "sb303"). An all-digit identifier keeps its
 * zeros: the executive-order hazard in chair-evidence-patterns.mjs is not solved here.
 */
export function canonicalizeInstrumentId(text: string): string {
  const co = normalizeText(text).match(/^([a-z]{2,3}) ?\d{2}[ab]?-(\d{3,4})$/);  // Colorado "HB23-1219" (see the pattern)
  if (co) return co[1] + co[2].replace(/^0+(?=\d)/, '');
  let c = (normalizeText(text).match(/[a-z]+|\d+/g) ?? []).join('');
  for (const [re, short] of SPELLED_OUT) c = c.replace(re, short);
  c = c.replace(/^([hsa]b|sr|[hs][jc]r)(?:no|number)(?=\d)/, '$1');
  return c.replace(/^([a-z]+)0+(?=\d)/, '$1');
}

/** Text inside straight ("...") or curly (“...”) double quotes in `text`, in order, one entry per span. */
export function extractQuotedPhrases(text: string): string[] {
  return [...text.matchAll(/"([^"]+)"|“([^”]+)”/g)].map((m) => m[1] ?? m[2] ?? '');
}

/**
 * A snippet is the words a voter is shown from a source. Page markup is not words: an HTML tag, Word's style code
 * ("mso-..."), a CSS declaration, or U+FFFD, the mark a page read in the wrong character set leaves behind.
 * Hawaii hi-01 (2026-11-21): a bill text saved from Word was read raw and a placed quote was style code; once that was
 * fixed it was read as UTF-8 and printed U+FFFD. Every check passed both times, and a person saw them by eye.
 * Narrow on purpose: "<21 years", "&" and the word "font" are a law's own words, and "<DOC>" is printed in the text
 * file of every bill on congress.gov, so only the names of real HTML tags count. Over the 27,939 snippets of 54 written
 * gun-policy batches (2026-11-21) it reads 122 as page code, every one of them markup or U+FFFD.
 */
export const PAGE_CODE = /<\/?(?:p|i|b|u|a|em|strong|span|div|br|hr|font|table|tr|td|th|ul|ol|li|h[1-6]|style|script|o:p)(?:\s[^<>]*)?\/?>|\bmso-[a-z]|\b(?:font-family|font-size|text-indent|margin-(?:left|right|top|bottom)|line-height)\s*:|\uFFFD/i;

export function checkStanceRow(
  row: ResearchRow,
  ctx: {
    topic: BundleTopic | undefined; politician: BundlePolitician | undefined; evidence: EvidenceRow[];
    /** Survey-section text per Ballotpedia page (key = URL without fragment); null = page has no section. */
    surveySections?: Readonly<Record<string, string | null>>;
  },
): GateFinding[] {
  const out: GateFinding[] = [];
  const add = (check_id: GateCheckId, severity: 'high' | 'medium', what: string) =>
    out.push({ full_name: row.full_name, topic_key: row.topic_key, check_id, severity, what });

  // value=null is the researcher's explicit "insufficient evidence": nothing proposed, nothing to gate.
  if (row.value === null) return out;

  const reason = row.blank_reason?.trim() || null;
  // 0 is a blank only WITH a reason; without one it is the old meaningless 0 and stays out of range.
  const isBlank = row.value === 0 && reason !== null;
  if (!ctx.politician) add('unknown-politician', 'high', `${row.full_name} is not in politicians.json — rebuild the bundle with this person`);
  if (!isBlank && (!Number.isInteger(row.value) || row.value < 1 || row.value > 5)) {
    add('value-out-of-range', 'high', row.value === 0
      ? 'value 0 (a blank) needs a blank_reason — one of codebook V6\'s six'
      : `value ${row.value} is not an integer 1-5`);
  }
  if (reason !== null && !(BLANK_REASONS as readonly string[]).includes(reason)) {
    add('blank-reason-invalid', 'high', `blank_reason "${reason}" is not one of ${BLANK_REASONS.join(', ')}`);
  }
  if (reason !== null && row.value !== 0) {
    add('blank-reason-invalid', 'high', `blank_reason "${reason}" beside chair ${row.value} — a row is a chair or a blank, not both`);
  }
  if (row.reasoning.trim().length === 0) add('reasoning-empty', 'high', 'reasoning is empty for a scored row');

  if (!ctx.topic) {
    add('topic-not-in-season', 'high', `${row.topic_key} is not a question the open season asks — it cannot be written`);
  } else if (ctx.politician) {
    // I3 (final review 2026-09-24): HIGH, not medium. An unknown level is a community-college board
    // (outside every level) or a school board filed on a LOCAL district (re-type it first) — neither
    // may reach the review queue, where a medium finding showed only as an unexplained gate-medium.
    if (!ctx.politician.level) add('level-unknown', 'high', `office level unknown for ${row.full_name}; scope cannot be checked — fix the district type or leave this person out of the batch`);
    else if (!appliesToLevel(ctx.topic, ctx.politician.level)) add('topic-out-of-scope', 'high', `${row.topic_key} does not apply at the ${ctx.politician.level} level`);
  }

  // A blank may have examined nothing (no-evidence); whether it may then remove a chair is the
  // verifier's blank-unexamined-fallback check, which knows what voters see.
  if (row.source_urls.length === 0 && !isBlank) add('no-source', 'high', 'no source URL');
  for (const url of row.source_urls) {
    const forUrl = ctx.evidence.filter((e) => e.source_url === url);
    if (forUrl.length === 0) add('source-without-snippet', 'high', `no evidence.csv snippet for ${url}`);
    for (const e of forUrl) {
      // A canonical roll-call or LegiScan line is checked field by field by the verifier, not by length.
      if (isRollCallXmlUrl(url) && parseRollCallLine(e.snippet)) continue;
      if (isLegiscanUrl(url) && parseLegiscanLine(e.snippet)) continue;
      // A saved official vote or sponsor list (officialRecordEvidence.ts): the verifier refuses it without the page.
      if (isOfficialHost(url) && (parseOfficialLine(e.snippet) ?? parseSignedLine(e.snippet))) continue;
      if (isIgaRollCallUrl(url) && parseIgaRollCallLine(e.snippet)) continue;
      if (isMaRollCallUrl(url) && parseMaRollCallLine(e.snippet)) continue;
      // A legislature's own roll-call page (le.utah.gov svotes.jsp; stateRollCallEvidence.ts), Open States runs.
      if (isStateRollCallUrl(url) && parseStateRollCallLine(e.snippet)) continue;
      if (isActionAgendaUrl(url) && parseActionAgendaLine(e.snippet)) continue;
      if (isBlank && e.snippet === PHOTO_PAGE_NOTE && PHOTO_PAGES.has(url)) continue;
      const code = PAGE_CODE.exec(e.snippet);
      if (code) { add('snippet-page-code', 'high', `snippet ${e.snippet_index} for ${url} holds page code or an unreadable character ("${code[0].slice(0, 40)}"): the reader saved markup, not the page's words`); continue; }
      const n = wordCount(e.snippet);
      // An official line on an address that is not taken as official (http, most often) lands here. Its length is not the
      // fault, and "too short" alone sent a reader to look for a longer passage (GA SR 5, 2026-12-24).
      const why = parseOfficialLine(e.snippet) ?? parseSignedLine(e.snippet)
        ? '; this is an official-record line, so the address is the fault: it must be https on a legislature or government site' : '';
      if (n < MIN_SNIPPET_WORDS) add('snippet-too-short', 'high', `snippet ${e.snippet_index} for ${url} has ${n} words (< ${MIN_SNIPPET_WORDS})${why}`);
    }
    if (hasNoPath(url)) add('source-no-path', 'medium', `source URL has no path: ${url}`);
    if (POINTER_ONLY_SOURCE.test(url)) {
      add('pointer-only-source', 'high', `source is VOTE411 / thevoterguide.org: ${url}. LWV terms bar reproducing this without written permission, so it cannot be a cited source.`);
    }
  }
  // I1 (final review 2026-09-24): evidence.csv is joined to the row by (name, topic), not by URL, so
  // it can carry a URL the row does not cite — e.g. an old VOTE411 snippet left behind after the row
  // was re-sourced. The verifier never verifies or publishes such a URL (researchVerifier
  // url_not_cited); this flags it before the verifier runs, and the pointer / Ballotpedia checks
  // below look at BOTH URL sets, so nothing on the evidence side slips past them.
  const cited = new Set(row.source_urls);
  const evidenceUrls = [...new Set(ctx.evidence.map((e) => e.source_url.trim()).filter(Boolean))];
  for (const url of evidenceUrls) {
    if (!cited.has(url)) {
      add('evidence-url-not-cited', 'high', `evidence.csv has a snippet for ${url}, which is not one of this row's source_url_1..3 — remove it or cite it`);
      if (POINTER_ONLY_SOURCE.test(url)) {
        add('pointer-only-source', 'high', `evidence URL is VOTE411 / thevoterguide.org: ${url}. LWV terms bar reproducing this without written permission, so it cannot be a cited source.`);
      }
    }
  }
  // A Ballotpedia URL is still "only a bio" unless it is a survey deep link whose cited snippets are all
  // inside the survey section (both tests; see C57 above).
  const isBioOnlyUrl = (url: string): boolean => {
    if (!isBallotpediaUrl(url)) return false;
    if (!isCandidateConnectionUrl(url)) return true;
    const section = ctx.surveySections?.[withoutFragment(url)] ?? null;
    const snippets = ctx.evidence.filter((e) => e.source_url.trim() === url.trim());
    return !(snippets.length > 0 && snippets.every((e) => passageInSurveySection(section, e.snippet)));
  };
  // A blank claims no chair and its sources are the ones the coder EXAMINED (file header), so this chair
  // check does not apply to it. The old `!isBlank && A || B` bound the guard to A only, so a blank whose
  // evidence was all Ballotpedia was flagged anyway (Season 2 pilot, 2026-10-07: 12 blank rows).
  if (!isBlank && ((row.source_urls.length > 0 && row.source_urls.every(isBioOnlyUrl))
    || (evidenceUrls.length > 0 && evidenceUrls.every(isBioOnlyUrl)))) {
    add('ballotpedia-only', 'high', 'every source (or every evidence URL) is on ballotpedia.org — cite the underlying record, filing or report Ballotpedia draws on');
  }

  // Ruling 2026-11-02 (Chris Andrews): Ballotpedia is a source ONLY for a Candidate Connection survey answer,
  // cited as its #Campaign_themes deep link. A bio, election, measure or news page may lead the coder to a
  // record but is never cited, on any row, blanks included (Season 3 voting-rights: 10 blank rows cited a
  // Ballotpedia bio whose stored "evidence" was the site header and newsletter sign-up).
  for (const url of new Set([...row.source_urls, ...evidenceUrls])) {
    if (isBallotpediaUrl(url) && !isCandidateConnectionUrl(url)) {
      add('ballotpedia-non-survey', 'high', `${url} is a Ballotpedia page other than a Candidate Connection survey (#Campaign_themes) — use it to find the record, then cite the record`);
    }
  }

  // Only snippets on a CITED URL can satisfy the citation-control checks below: a snippet the
  // verifier will never publish cannot be the evidence a quote or an instrument points to.
  const citedEvidence = ctx.evidence.filter((e) => cited.has(e.source_url.trim()));

  if (isBlank) {
    if (row.evidence_type !== 'blank') add('evidence-type-invalid', 'high', `a blank's evidence_type must be blank, got "${row.evidence_type}"`);
  } else if (row.evidence_type === 'record') {
    if (!NAMES_INSTRUMENT.test(row.reasoning)) add('record-no-instrument', 'high', 'record evidence must name the bill, act, ordinance or recorded vote');
    // C68: citation control in the OTHER direction — naming an instrument in the reasoning is not enough;
    // it must actually appear in one of the row's cited snippets, or the citation is one-way.
    //
    // Fix round 1 (Important, false negative): comparing canonical(identifier) against
    // canonical(WHOLE SNIPPET) with .includes() had no boundary — canonical("HB 1001") = "hb1001" is
    // itself a substring of canonical("HB 10010") = "hb10010", so a snippet naming only HB 10010 wrongly
    // satisfied a reasoning citing HB 1001. Extract the snippet's OWN identifier mentions with the same
    // patterns, canonicalize each one, and compare those tokens for EQUALITY — never substring — so a
    // longer number sharing a prefix cannot satisfy a shorter one.
    const identifiers = [...new Set(extractInstrumentIdentifiers(row.reasoning).map(canonicalizeInstrumentId))];
    // South Carolina (2026-11-14): a coder's "HB 3594" is "hb3594" but the LegiScan line prints "H3594" ("h3594").
    // Same bill, so the House/Senate "B" is dropped on both sides before comparing (as strangeBills does).
    const loose = (t: string) => t.replace(/^([hs])b(?=\d)/, '$1');
    // An official record line names its bill in a field of its own ("H179" in Idaho, "HD815" in Massachusetts).
    const lineBill = (e: EvidenceRow): string[] => {
      const line = isOfficialHost(e.source_url.trim()) ? parseOfficialLine(e.snippet) ?? parseSignedLine(e.snippet) : null;
      return line ? [line.bill] : [];
    };
    const snippetIdentifierSet = new Set(
      citedEvidence.flatMap((e) => [...extractInstrumentIdentifiers(e.snippet), ...officialBillPageIdentifiers(e.source_url), ...lineBill(e)]
        .map((x) => loose(canonicalizeInstrumentId(x)))),
    );
    for (const id of identifiers) {
      if (!snippetIdentifierSet.has(loose(id))) {
        add('instrument-not-cited', 'high', `reasoning names an instrument (canonical "${id}") that does not appear in any cited snippet`);
      }
    }
  } else if (row.evidence_type === 'statement') {
    add('statement-needs-review', 'medium', "statement evidence (the person's own words) goes to human review");
  } else {
    add('evidence-type-invalid', 'high', `evidence_type "${row.evidence_type}" must be record or statement`
      + (row.evidence_type === 'blank' ? ' — blank is only for value 0 with a blank_reason' : ''));
  }

  if (PARTY_NAMES.test(row.reasoning) || PARTY_PHRASES.test(row.reasoning) || PARTY_NOUNS_ANY_CASE.test(row.reasoning)
    || namesPartyTagOrColour(row.reasoning)) {
    add('party-inference', 'high', 'reasoning names a party or partisan frame — party is never evidence');
  }

  // C69: a quoted passage in the reasoning that isn't in any cited snippet is either a wrong sentence or a
  // fabricated quote — quotation marks are a promise the words were said, and this checks the promise.
  // A quote of this topic's own served rung text is the ladder, not a claim about what the person said:
  // codebook V6 tells coders to "cite the rung by its text" (2026-10-07, first Opus-alone batch).
  const rungTexts = (ctx.topic?.stances ?? []).map((st) => normalizeText(st.text));
  const quotes = isBlank ? [] : extractQuotedPhrases(row.reasoning).filter((q) => wordCount(q) >= 4);
  for (const q of quotes) {
    const nq = normalizeText(q);
    if (rungTexts.some((t) => t.includes(nq))) continue;
    if (!citedEvidence.some((e) => normalizeText(e.snippet).includes(nq))) {
      add('quote-not-in-snippet', 'high', `reasoning quotes text not found verbatim in any cited snippet: "${q}"`);
    }
  }
  return out;
}

/**
 * How many DISTINCT people (politician_ids) in the bundle share each normalized full_name — >1
 * means the name is ambiguous. Distinct ids, not entries: one person listed twice (a --race and
 * a --politician for the same id) is still one person, and must not read as a namesake.
 */
function nameCounts(politicians: BundlePolitician[]): Map<string, number> {
  const ids = new Map<string, Set<string>>();
  for (const p of politicians) {
    const k = normName(p.full_name);
    ids.set(k, (ids.get(k) ?? new Set<string>()).add(p.politician_id));
  }
  return new Map([...ids].map(([k, set]) => [k, set.size]));
}

export function checkBatch(
  rows: ResearchRow[], topics: BundleTopic[], politicians: BundlePolitician[], evidence: EvidenceRow[],
  surveySections?: Readonly<Record<string, string | null>>,
): GateFinding[] {
  const topicByKey = new Map(topics.map((t) => [normTopic(t.topic_key), t]));
  const polByName = new Map(politicians.map((p) => [normName(p.full_name), p]));
  // I4: build-stance-topic-bundle dedupes politicians.json by id, not by name, so two distinct
  // people can share a full_name in one bundle. polByName above (last-match-wins) silently picks
  // one of them for the row's scope/level checks, and toStanceRows' per-row politician_id can
  // never tell them apart either — so a shared name is flagged here explicitly, rather than
  // letting the verifier's single-id resolution quietly resolve onto whichever namesake matched
  // last.
  const counts = nameCounts(politicians);
  // C1: two proposed values for one (person, topic) pair. Each row's snippets can "verify" the
  // other's, and both reach decidePublish — so neither may be written; the pair is re-researched
  // as ONE row (a re-research pass REPLACES a pair's rows, it never appends).
  //
  // R5: this counts EVERY row of the pair, null value or not. A value=null row is not itself a
  // second proposal (it is never flagged), but verifyEvidence joins evidence by (name, topic) —
  // not by row — so a blank sibling's source_urls still verify the scored row's snippets. Counting
  // only non-null rows let a research.csv with one blank row and one scored row for the same pair
  // pass silently while the scored row quietly borrowed the blank row's sources.
  const rowsPerPair = new Map<string, number>();
  for (const r of rows) {
    const k = stanceKey(r.full_name, r.topic_key);
    rowsPerPair.set(k, (rowsPerPair.get(k) ?? 0) + 1);
  }
  return rows.flatMap((r) => {
    const key = stanceKey(r.full_name, r.topic_key);
    const findings = checkStanceRow(r, {
      topic: topicByKey.get(normTopic(r.topic_key)),
      politician: polByName.get(normName(r.full_name)),
      evidence: evidence.filter((e) => stanceKey(e.full_name, e.topic_key) === key),
      surveySections,
    });
    const n = counts.get(normName(r.full_name)) ?? 0;
    if (n > 1) {
      findings.push({
        full_name: r.full_name, topic_key: r.topic_key, check_id: 'ambiguous-politician', severity: 'high',
        what: `${n} people in politicians.json share this name — research them in separate batches`,
      });
    }
    const dup = rowsPerPair.get(key) ?? 0;
    // Only the NON-NULL rows of a duplicated pair are flagged — a null row produces no findings
    // of its own (checkStanceRow already returns early for it, above), but it still counts toward
    // `dup` so a blank-plus-scored pair is caught too (R5).
    if (r.value !== null && dup > 1) {
      findings.push({
        full_name: r.full_name, topic_key: r.topic_key, check_id: 'duplicate-row', severity: 'high',
        what: `research.csv has ${dup} rows for this pair — keep exactly one; a re-research pass replaces the row`,
      });
    }
    return findings;
  });
}

export function toStanceRows(rows: ResearchRow[], topics: BundleTopic[], politicians: BundlePolitician[]): StanceRow[] {
  const polByName = new Map(politicians.map((p) => [normName(p.full_name), p]));
  const counts = nameCounts(politicians);
  // R4: same idea as the full_name canonicalization below, for topic_key — matched through the
  // same normTopic the gate and verifier already key on.
  const topicByKey = new Map(topics.map((t) => [normTopic(t.topic_key), t]));
  return rows.map((r) => {
    const k = normName(r.full_name);
    // Ambiguous names never carry an id — see checkBatch above. An id chosen from a name
    // collision is worse than no id: it looks resolved and can write onto the wrong namesake.
    const ambiguous = (counts.get(k) ?? 0) > 1;
    const match = ambiguous ? undefined : polByName.get(k);
    const topicMatch = topicByKey.get(normTopic(r.topic_key));
    return {
      // The bundle's canonical spelling when the row matched one person, so every downstream
      // reader (verifier, review queue, publish-report) sees one spelling for one person.
      full_name: match?.full_name ?? r.full_name,
      politician_id: match?.politician_id ?? '',
      // The bundle topic's canonical spelling when the row's key matched one (case/whitespace
      // variants collapse to the same topic_key downstream, same reasoning as full_name above).
      topic_key: topicMatch?.topic_key ?? r.topic_key,
      value: r.value,
      reasoning: r.reasoning,
      // I1: the verifier verifies only evidence on these URLs; I2: evidence_type is stored on the review row.
      evidence_type: r.evidence_type,
      source_urls: r.source_urls,
      // Only on a row that carries one, so a chair's stance row keeps its old shape.
      ...(r.blank_reason?.trim() ? { blank_reason: r.blank_reason.trim() } : {}),
    };
  });
}

/**
 * Comparable form of a URL for "did the coder examine this page": scheme, `www.`, a trailing slash
 * and the fragment do not make a different page. Unparseable input is compared as trimmed text.
 */
export function canonicalUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '');
    return `${host}${path}${u.search}`;
  } catch { return url.trim(); }
}

/**
 * Old source pages that hold only a photo now, so no passage can be copied from them (ruling 2026-12-27, Chris Andrews:
 * record these two "as 'opened, only a photo now'"). On a BLANK, that exact note stands in for the passage. The verifier
 * still finds no passage on the page, so the note counts toward nothing and the blank waits for an approval by name.
 * Add an address only with a ruling that names it.
 */
export const PHOTO_PAGE_NOTE = 'opened, only a photo now';
const PHOTO_PAGES: ReadonlySet<string> = new Set([
  'https://www.coloradosun.com/jeff-hurd/',
  'https://prochoicecalifornia.org/endorsement/fiona-ma/',
]);

/**
 * blank-unexamined-fallback (spec §3.3; operator ruling 2026-10-07 Q3): a blank may remove a chair
 * voters see only after the coder examined THAT chair's own cited sources. `fallbackSources` are the
 * displayed chair's context sources; `fetchable` says which of them still load (a dead page cannot
 * be examined, so it is not required). Pure; the verifier supplies both, because only it can read
 * what voters see and fetch the pages. Returns null when the rule is met.
 *
 * Summary sites are not required (ruling 2026-10-29, Chris Andrews): a page that only summarises a
 * person — OnTheIssues, Wikipedia, a Ballotpedia bio, LCV's scorecard, GovTrack — can never seat a
 * chair under the Season 3 codebook, so reading it cannot turn a blank into a seat. Season 1 chairs
 * often rest on such pages alone (34 of 50 on the voting-rights federal batch). A Ballotpedia
 * Candidate Connection survey is the candidate's own answer and is still required.
 */
export const SUMMARY_SITE = /^(?:[a-z0-9-]+\.)*(ontheissues\.org|wikipedia\.org|lcv\.org|govtrack\.us)$/i;
const isSummaryOnly = (url: string): boolean => {
  try {
    const host = new URL(url.trim()).hostname;
    if (SUMMARY_SITE.test(host)) return true;
    return isBallotpediaUrl(url) && !isCandidateConnectionUrl(url);
  } catch { return false; }
};

export function checkBlankExaminedFallback(args: {
  row: Pick<ResearchRow, 'full_name' | 'topic_key' | 'source_urls'>;
  displayedValue: number;
  fallbackSources: string[];
  fetchable: (url: string) => boolean;
}): GateFinding | null {
  const examined = new Set(args.row.source_urls.map(canonicalUrl));
  const missing = [...new Set(args.fallbackSources.map((u) => u.trim()).filter(Boolean))]
    .filter((u) => !examined.has(canonicalUrl(u)) && !isSummaryOnly(u) && args.fetchable(u));
  if (missing.length === 0) return null;
  return {
    full_name: args.row.full_name, topic_key: args.row.topic_key, check_id: 'blank-unexamined-fallback', severity: 'high',
    what: `this blank would remove chair ${args.displayedValue}, but the coder did not examine ${missing.length} of that chair's `
      + `cited sources that still load — add them to the batch and re-code: ${missing.join(' ')}`,
  };
}
