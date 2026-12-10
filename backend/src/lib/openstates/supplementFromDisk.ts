/**
 * supplementFromDisk.ts — LegiScan supplement from disk for a session Open States holds (ADR 0010 § 3a, "LegiScan
 * supplement from disk", bill-history task 91). Script: scripts/bill-history/legiscan-supplement.ts (also reached as
 * `openstates-merge.ts --supplement-from-disk`).
 *
 * The § 3a merge (mergeHeld.ts) runs one way: a session we hold from LegiScan gets Open States as its base. The Phase 4
 * sessions (2017 on) are the other way round: Open States rows are stored, and LegiScan's rows exist only in a dataset
 * folder on disk. This plans what § 3a's merge would have kept, with the roles reversed: the stored rows of every source
 * other than LegiScan are FIXED; the dataset's rows (diskHistory.ts planDiskSession: trusted people only, corrections and
 * session person routes applied) are CANDIDATES. Pure: no database, no files. Never deletes, never overwrites.
 *
 * Bills: the cross-source key (mergeBillKey: § 2 billKey after the state's alias), one to one or the session is refused.
 *   A LegiScan bill with a stored twin writes its votes on that row; a null stored sponsor may be filled and missing
 *   cosponsor links added (mergeHeld.ts planAddOnlySponsors rules). A LegiScan bill with no stored twin is inserted
 *   (`source = 'legiscan'`, `legiscan-<bill_id>`), as the merge inserts an Open States bill with no LegiScan twin: the
 *   key pairs one to one, so it is not a second row of a held bill. Florida: LegiScan files a Senate committee's proposed
 *   bill that was never filed as an SB under the SB's number (`S7104` for SPB 7104, FL 2019); where the stored session holds
 *   `SPB <n>` and no `SB <n>`, that LegiScan bill is refused (`spb_shadow`, listed), and the session is refused if it
 *   carries a roll call. Pennsylvania: LegiScan holds HR 2332 (2019-2020) with no history and the title of HB 2332; a
 *   LegiScan-only bill with no history whose title is that of a paired bill of the same number is refused (`type_shadow`).
 *   South Carolina: LegiScan holds S1579 (2019-2020) with the summary and introduction date of S 1079, a number the
 *   legislature never used that session; a LegiScan-only bill with the summary and introduction date of exactly one paired
 *   bill of the same type is refused (`summary_shadow`).
 *   Virginia: LegiScan's 2017 dataset carries 242 bills of the 2016 session (introduced 2015-2016, every roll call 2016), which
 *   pair nothing because a biennium's bills share one number series; a LegiScan-only bill introduced before the crosswalk row's
 *   first year and before the earliest paired bill's introduction (so not one of this session's prefiled bills) is refused with
 *   all its roll calls (`prior_session`, listed): it is the earlier session's.
 *   With --carry-over (VA's second-year datasets repeat the first year's roll calls on carried bills under new ids), every
 *   LegiScan roll call dated before the first year is refused whole (`prior_session`): the previous session's own run offers it.
 *   Tennessee (SPECIAL_SERIES_FROM): LegiScan's General Assembly dataset also holds the extraordinary sessions' bills (numbered
 *   from 7001, 8001, 9001), which Open States holds as sessions of their own (111S1, 111S2, 112S2, 112S3; 112S1 not at all).
 *   On the regular session such a bill is refused with all its roll calls (`special_series`, listed) before any shadow rule
 *   sees it (TN 112 HJR 7005 has HJR 54's summary and date and is a real 112S1 resolution), and a roll call on a regular bill
 *   dated inside a held special's dates is refused (`special_window`: TN 111 SB 1, 2, 5 on 2020-08-12 are 111S2's).
 *   Virginia, a special session folded into the regular one (`foldedFrom`, --folded-from): LegiScan keeps VA 2021 Special
 *   Session I apart (1828) and repeats the regular session's roll calls on continued bills in it under new ids; a roll call
 *   dated before the special began is refused (`before_special`).
 *   TERM_DATED_STATES (TN): a roll call dated before the session row's first year or after its last day is another
 *   assembly's (`outside_term`; TN 111 HB 1490 2018-02-12, SB 280 2015-03-31), as the Open States import leaves it out.
 * Roll calls (the first rule that fits decides):
 *   listed_copy  roll-call-copies.tsv lists it as a copy.
 *   no_date      no date to pair on.
 *   ls_twin      another LegiScan roll call agrees on bill, date, chamber, totals and question (its "RC #" aside), and the
 *                file has not decided the pair `real`.
 *   supplement   the merge's exact pass (rollCallPairing.ts) pairs it with a stored roll call: Open States stands. Virginia
 *                (ACTION_TEXT_STATES): LIS's action text, which both sources carry, pairs first, and two differing texts
 *                never pair (Open States' House floor totals leave out the Speaker: VA 2022 HB 1060's LegiScan block vote
 *                paired Open States' Passage #2 on totals). Where one side's text carries no tally (Open States'
 *                VA 2017-2019 questions), the core text (tally aside) pairs next, one roll call a side (VA 2019 SJ 292:
 *                "Agreed to by Senate (38-Y 0-N)" had paired "Engrossment reconsidered by Senate" on totals; CA_0692). A member
 *                with a stored vote on that roll call is not written (Open States holds it; a different value is listed as
 *                a disagreement, Open States wins); a member without one is written (the "members missing" supplement).
 *                With `storedTotalsUnknown` (opt-in; KY 2020RS-2024RS, where the Open States dump gives no counts and every
 *                stored roll call is 0-0), a stored roll call whose totals are unknown (rollCallPairing.ts totalsUnknown) is
 *                paired first by pairUnknownTotals: same bill, date and chamber, no member disagreement, LegiScan holding at
 *                least half its members, its yeas and nays inside LegiScan's totals, its members LegiScan does not hold
 *                within the members LegiScan lists with no trusted id (`lsListed`), and the match unique both ways in its
 *                same-day group, or the pair listed in roll-call-pairs.tsv (`decidedPairs`, read on the record: KY same-day
 *                votes with the same members). Such a pair is `supplement` (`by: 'members'`); every other one goes on to the
 *                passes below.
 *   os_disagree  an exact pair on which two or more members held by both sides disagree: the pair may be the wrong one of a
 *                same-tally group (TX 86th SB 21, 2019-04-09: 9 of 15 members opposite, the values of another roll call that
 *                day), so no member is added to it; its disagreements are listed. One member's difference stays `supplement`.
 *   os_loose     the merge's loose passes pair it (same totals within 3 days; same date, other totals). The merge would
 *                hold the Open States roll call back; it is already stored, so writing this could count a vote twice.
 *   os_near      an unpaired stored roll call of the same bill within 3 days (chamber compatible): the same reason.
 *   write        none of the above: written whole (with --paired-only refused instead: `unpaired`).
 * Per member: a row the session already holds (`held`, a re-run) and a carry-over repeat (carryOver.ts) are not written.
 * Virginia (ACTION_TEXT_STATES) also: a member who holds a stored row on the same bill and day whose action text, tally set
 * aside ("with amendments" read as "with amendment"), equals the LegiScan question's (`core_held`: LegiScan keeps another
 * record of the same LIS vote, or Open States' 2017-2019 question carries no tally; 9x VA superseded copies, 2026-12-09).
 * Every doubt refuses: a refusal only delays a gain; a wrong write counts a vote twice.
 *
 * Storage: a written row is the row the § 3a merge keeps for a LegiScan vote: `source = 'legiscan'`, external_vote_id
 * `legiscan-<roll_call_id>`, LegiScan's question, totals, date and result, on the session's bill row. On a paired roll call
 * the Open States rows of the members it holds and the LegiScan rows of the members it lacks sit side by side under their
 * own roll-call ids, one row per member, exactly as a merged session stores them.
 */
import { termVerdict, type BillPlan, type SessionPlan, type VotePlan } from './billHistory.js';
import { writeSubjectsAndQueue } from './billHistoryWrite.js';
import { aliasNumber, lsChamber, mergeBillKey, planAddOnlySponsors, questionSansRc, type LsBillRow, type SponsorAddOnlyPlan } from './mergeHeld.js';
import { ACTION_TEXT_STATES, actionText, coarse, coreText, disagreementCount, groupRollCalls, pairRollCalls, pairUnknownTotals, type Chamber, type RollCall } from './rollCallPairing.js';
import { isCarryRepeat, type CarryOverFilter } from '../legiscan/carryOver.js';

export interface StoredBill { id: string; externalId: string; number: string; source: string; sponsorId: string | null; cosponsorIds: string[] }
export interface StoredVote {
  id: string; politicianId: string; billId: string; externalVoteId: string; position: string; voteDate: string | null;
  yeaCount: number; nayCount: number; voteQuestion: string; source: string;
}

export type SupplementRule = 'listed_copy' | 'no_date' | 'ls_twin' | 'os_loose' | 'os_near' | 'os_disagree' | 'os_holds' | 'members_missing' | 'held' | 'core_held' | 'carry_repeat' | 'prior_session' | 'special_series' | 'special_window' | 'outside_term' | 'unpaired' | 'before_special';
export type RollCallDecision = 'write' | 'supplement' | 'listed_copy' | 'no_date' | 'ls_twin' | 'os_loose' | 'os_near' | 'os_disagree' | 'prior_session' | 'special_series' | 'special_window' | 'outside_term' | 'unpaired' | 'before_special';

/**
 * States whose LegiScan General Assembly dataset also holds the assembly's extraordinary sessions, which Open States (and the
 * crosswalk) hold as sessions of their own, and the bill number from which a bill is an extraordinary session's. Tennessee
 * numbers each extraordinary session's bills from 7001, 8001 and 9001 (HB 7001, SJR 8005, SB 9014); its regular bills stay
 * under 3,100 (Open States 110-114).
 */
export const SPECIAL_SERIES_FROM: Readonly<Record<string, number>> = { TN: 7000 };

export interface SupplementInput {
  state: string;
  storedBills: StoredBill[];
  /** Every stored vote row of the session, every source. Rows with source 'legiscan' are an earlier run's (held). */
  storedVotes: StoredVote[];
  /** planDiskSession's bills and votes. */
  lsBills: BillPlan[];
  lsVotes: VotePlan[];
  /** Pair without the chamber (LegiScan names none: NV, ME). */
  ignoreChamber: boolean;
  /** roll-call-copies.tsv, this LegiScan session: copy ids, and pairs decided real (`a|b`, both orders). */
  lsCopies?: ReadonlySet<string>;
  lsReal?: ReadonlySet<string>;
  /** Carry-over states (CARRY_OVER_STATES): the previous session's held member votes. */
  carry?: CarryOverFilter;
  /** The crosswalk row's first year: a LegiScan-only bill introduced before it belongs to an earlier session (`prior_session`). */
  firstYear?: number;
  /** --carry-over (VA): a LegiScan roll call dated before `firstYear` repeats the previous session's and is refused whole. */
  refuseBeforeFirstYear?: boolean;
  /**
   * A special session LegiScan keeps apart while Open States folds it into this row's session (VA 2021 Special Session I,
   * LegiScan 1828, inside Open States "2021"): the day the special began. LegiScan's special dataset repeats the regular
   * session's roll calls on continued bills under new ids; every roll call dated before this day is refused
   * (`before_special`): the regular session's own dataset offers it.
   */
  foldedFrom?: string;
  /**
   * A regular session whose dataset also holds its assembly's extraordinary sessions (SPECIAL_SERIES_FROM): a bill numbered
   * `seriesFrom` or above is refused with its roll calls (`special_series`), and a roll call on another bill dated inside a
   * held special session's dates is refused (`special_window`; LegiScan TN 111 files 2020-08-12's 111S2 roll calls under
   * SB 1, SB 2 and SB 5). Both belong to the special's own session.
   */
  specials?: { seriesFrom: number; windows: ReadonlyArray<{ session: string; start: string; end: string }> };
  /**
   * TERM_DATED_STATES (TN): the session row's start and end dates. A roll call dated before the start's year or after the end
   * is another assembly's (billHistory.ts termVerdict, as the Open States import leaves its copies out): `outside_term`.
   */
  term?: { start: string | null; end: string | null };
  /**
   * --paired-only: a roll call no stored roll call pairs (it would be written whole) is refused (`unpaired`); only members
   * missing from a paired roll call are written. TN 111/112: 8 of 16 such roll calls are not votes on the bill LegiScan files
   * them under (capitol.tn.gov bill histories), as in TX (9x-tx-senate-wrong-bill); a pair with Open States vouches for the bill.
   */
  pairedOnly?: boolean;
  /** Pair stored roll calls with unknown totals (0-0, members voted) on their members (pairUnknownTotals). Opt-in. */
  storedTotalsUnknown?: boolean;
  /** LegiScan roll call id -> how many members it lists, trusted or not (the dataset's vote file). For storedTotalsUnknown. */
  lsListed?: ReadonlyMap<string, number>;
  /** roll-call-pairs.tsv, this LegiScan session: stored id -> LegiScan id, read on the record. For storedTotalsUnknown only:
   *  a same-day group the members cannot separate pairs as listed, if the pair still passes every member check. */
  decidedPairs?: ReadonlyMap<string, string>;
  /** CONTROL ONLY: rules switched off, to watch the control fail. Never set on a real run (the script refuses --apply). */
  disable?: ReadonlySet<SupplementRule>;
  /** Roll calls legiscan-corrections.tsv marks `wrong_bill` (planDiskSession's `wrongBill`): dropped from the plan, so their
   *  stored rows (written before the correction) are listed apart as `storedLsWrongBill`, left for a keyed clean-up, and do not
   *  make --apply refuse. */
  wrongBill?: ReadonlySet<string>;
}

export interface VoteAdd { vote: VotePlan; billRef: { storedBillId: string } | { newBill: string } }
export interface SupplementDisagreement { politicianId: string; bill: string; date: string | null; osRollCall: string; lsRollCall: string; osVote: string; lsVote: string }

export interface SupplementPlan {
  newBills: BillPlan[];
  /** LegiScan bills with no stored twin that are not inserted (FL `spb_shadow`: the stored SPB of the same number). */
  refusedBills: Array<{ externalId: string; number: string; reason: 'spb_shadow' | 'type_shadow' | 'summary_shadow' | 'prior_session' | 'special_series'; stored: string }>;
  matchedBills: number;
  sponsors: SponsorAddOnlyPlan;
  sponsorDiffers: Array<{ billId: string; stored: string; legiscan: string }>;
  voteAdds: VoteAdd[];
  rollCalls: Map<string, { decision: RollCallDecision; against?: string; by?: 'members' }>;
  disagreements: SupplementDisagreement[];
  /** Stored LegiScan rows no candidate names (an earlier run wrote them; the dataset or the id map changed since). */
  storedLsNotPlanned: string[];
  /** Stored LegiScan rows of `wrong_bill` roll calls (`roll call|politician`): known wrong, left for the clean-up. */
  storedLsWrongBill: string[];
  counts: {
    lsBills: number; lsVotes: number; lsRollCalls: number; baseRollCalls: number;
    byDecision: Record<RollCallDecision, number>; refusedVotes: number;
    osHolds: number; held: number; coreHeld: number; carryRepeat: number; adds: number; addsOnPaired: number; addsWhole: number; pairedCollisionGroups: number;
    /** storedTotalsUnknown: roll calls paired on their members, and stored unknown-total roll calls refused by that rule (by reason). */
    pairedByMembers: number; unknownTotalsRefused: Record<string, number>;
  };
}

/**
 * The dataset's years against the crosswalk row's: equal, or — a special session only — inside them. The crosswalk row
 * keeps the Open States dump's years (billHistory.ts checks them), and a special can span the biennium there while LegiScan
 * gives the year it sat (PA 2023-2024S1 = LegiScan 2045, "2023 Special Session #1", 2023-2023, sine die). A regular
 * dataset one year longer than a one-year row fits only when the dataset's roll calls all fall in the row's year (TX 86, 87).
 */
export function datasetYearsFit(
  entry: { year_start: number; year_end?: number; special?: number }, cw: { startYear: number; endYear: number },
  voteYears?: { first: number; last: number } | null,
): boolean {
  const end = entry.year_end ?? entry.year_start;
  if (entry.year_start === cw.startYear && end === cw.endYear) return true;
  if (entry.special === 1) return entry.year_start >= cw.startYear && end <= cw.endYear && entry.year_start <= end;
  // A regular biennial dataset over a one-year row (TX: the Legislature meets in odd years; LegiScan's 86th is 2019-2020,
  // the dump's 2019): only when the row starts the biennium and every roll call of the dataset falls in the row's year.
  return cw.startYear === cw.endYear && entry.year_start === cw.startYear && end === cw.startYear + 1 &&
    !!voteYears && voteYears.first >= cw.startYear && voteYears.last <= cw.endYear;
}

const days = (a: string | null, b: string | null) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000 : Infinity);

export function planSupplement(inp: SupplementInput): SupplementPlan {
  const { state } = inp;
  const off = inp.disable ?? new Set<SupplementRule>();
  const on = (r: SupplementRule) => !off.has(r);

  // --- Bills: one to one on the merge key where both sides hold it.
  const storedByKey = new Map<string, StoredBill[]>();
  for (const b of inp.storedBills) { const k = mergeBillKey(state, b.number); storedByKey.set(k, [...(storedByKey.get(k) ?? []), b]); }
  const lsByKey = new Map<string, BillPlan[]>();
  for (const b of inp.lsBills) { const k = mergeBillKey(state, b.number); lsByKey.set(k, [...(lsByKey.get(k) ?? []), b]); }
  const billRow = new Map<string, VoteAdd['billRef']>(); // LegiScan bill external id -> its row
  const newBills: BillPlan[] = [];
  const refusedBills: SupplementPlan['refusedBills'] = [];
  const notOneToOne: string[] = [];
  const matched: Array<[BillPlan, StoredBill]> = [];
  const pendingNew: BillPlan[] = [];
  const numberOf = (num: string) => Number(/(\d+)\s*$/.exec(num)?.[1] ?? NaN);
  const specialIds = new Set<string>();
  for (const [k, ls] of lsByKey) {
    if (on('special_series') && inp.specials) {
      const sp = ls.filter((b) => numberOf(b.number) >= inp.specials!.seriesFrom);
      for (const b of sp) { refusedBills.push({ externalId: b.externalId, number: b.number, reason: 'special_series', stored: `number ${inp.specials.seriesFrom} or above: an extraordinary session's` }); specialIds.add(b.externalId); }
      if (sp.length === ls.length) continue;
      if (sp.length) throw new Error(`${state}: bill key ${k} holds both regular and extraordinary-session numbers`);
    }
    const st = storedByKey.get(k) ?? [];
    if (ls.length > 1 || st.length > 1) { if (st.length) notOneToOne.push(`${k} (stored ${st.length}, LegiScan ${ls.length})`); else if (ls.length > 1) notOneToOne.push(`${k} (LegiScan ${ls.length})`); continue; }
    const spb = state === 'FL' && !st.length ? /^S0*(\d+)$/.exec(ls[0].number.toUpperCase().replace(/\s+/g, '')) : null;
    const spbStored = spb ? storedByKey.get(mergeBillKey(state, `SPB ${spb[1]}`)) : undefined;
    if (spbStored?.length === 1) { refusedBills.push({ externalId: ls[0].externalId, number: ls[0].number, reason: 'spb_shadow', stored: spbStored[0].number }); continue; }
    if (!st.length) { pendingNew.push(ls[0]); continue; }
    matched.push([ls[0], st[0]]);
    billRow.set(ls[0].externalId, { storedBillId: st[0].id });
  }
  // `type_shadow` (PA 2019-2020 HR 2332): a LegiScan-only bill with no history whose title is a paired LegiScan bill's of
  // the same number under another type is LegiScan's second record of that bill, not a bill of its own.
  const digits = (num: string) => /(\d+)\s*$/.exec(num)?.[1]?.replace(/^0+/, '') ?? null;
  const titleKey = (t: string | null | undefined) => (t ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const typeOf = (num: string) => num.toUpperCase().replace(/[\s\d]+$/, '').replace(/\s+/g, '');
  // The session's own prefiling starts no later than its earliest paired bill: a bill introduced before that and before the
  // row's first year is not a prefiled bill of this session.
  const pairedIntro = matched.map(([lb]) => lb.introducedAt).filter((d): d is string => !!d).sort()[0] ?? null;
  for (const b of pendingNew) {
    // `prior_session` (VA 2017): LegiScan files bills carried over from the previous session (introduced and voted 2015-2016)
    // in the next one's dataset; Virginia numbers a biennium's bills in one series, so they pair nothing here. Not this session's.
    if (on('prior_session') && inp.firstYear && b.introducedAt && Number(b.introducedAt.slice(0, 4)) < inp.firstYear
      && pairedIntro !== null && b.introducedAt < pairedIntro) {
      refusedBills.push({ externalId: b.externalId, number: b.number, reason: 'prior_session', stored: `introduced ${b.introducedAt}` }); continue;
    }
    const twin = b.introducedAt === null && titleKey(b.title)
      ? matched.filter(([lb]) => digits(lb.number) === digits(b.number) && titleKey(lb.title) === titleKey(b.title)) : [];
    if (twin.length === 1) { refusedBills.push({ externalId: b.externalId, number: b.number, reason: 'type_shadow', stored: twin[0][1].number }); continue; }
    // `summary_shadow` (SC 2019-2020 S1579): a LegiScan-only bill with the summary and introduction date of exactly one paired
    // LegiScan bill of the same type is LegiScan's second record of that bill under another number.
    const sumTwin = b.summary && b.introducedAt
      ? matched.filter(([lb]) => typeOf(lb.number) === typeOf(b.number) && lb.introducedAt === b.introducedAt && titleKey(lb.summary) === titleKey(b.summary)) : [];
    if (sumTwin.length === 1) { refusedBills.push({ externalId: b.externalId, number: b.number, reason: 'summary_shadow', stored: sumTwin[0][1].number }); continue; }
    newBills.push(b); billRow.set(b.externalId, { newBill: b.externalId });
  }
  const priorIds = new Set(refusedBills.filter((b) => b.reason === 'prior_session').map((b) => b.externalId));
  const refusedIds = new Set(refusedBills.filter((b) => b.reason !== 'prior_session' && b.reason !== 'special_series').map((b) => b.externalId));
  const onRefused = inp.lsVotes.find((v) => refusedIds.has(v.billExternalId));
  if (onRefused) { const b = refusedBills.find((x) => x.externalId === onRefused.billExternalId)!; throw new Error(`${state}: LegiScan ${b.number} stands for the stored ${b.stored} and has roll call ${onRefused.externalVoteId}: refused`); }
  if (notOneToOne.length) throw new Error(`${state}: bill key not one to one: ${notOneToOne.slice(0, 10).join('; ')}${notOneToOne.length > 10 ? ' …' : ''}`);

  // Sponsors: fill a null stored sponsor, add missing cosponsor links; a different sponsor is kept and listed.
  const asLsRow = (b: StoredBill): LsBillRow => ({ id: b.id, externalId: b.externalId, number: b.number, sponsorId: b.sponsorId, cosponsorIds: b.cosponsorIds });
  const fills: Array<[string, string]> = [];
  const cos: Array<[string, string]> = [];
  const sponsorDiffers: SupplementPlan['sponsorDiffers'] = [];
  for (const [lb, sb] of matched) {
    if (lb.sponsorId && !sb.sponsorId) fills.push([sb.id, lb.sponsorId]);
    else if (lb.sponsorId && sb.sponsorId && lb.sponsorId !== sb.sponsorId) sponsorDiffers.push({ billId: sb.id, stored: sb.sponsorId, legiscan: lb.sponsorId });
    for (const pid of new Set(lb.cosponsorIds)) cos.push([sb.id, pid]);
  }
  const sponsors = planAddOnlySponsors({ lsBills: matched.map(([, sb]) => asLsRow(sb)), cosponsors: cos, sponsorFills: fills });

  // --- Roll calls. Base: stored rows of every source but LegiScan, chamber from the stored question's first word.
  const storedNumber = new Map(inp.storedBills.map((b) => [b.id, b.number]));
  const baseRows = inp.storedVotes.filter((r) => r.source !== 'legiscan');
  for (const r of baseRows) if (!storedNumber.has(r.billId)) throw new Error(`${state}: stored vote ${r.id} names bill ${r.billId}, which is not in the session`);
  const baseRc = groupRollCalls(baseRows, (r) => r.externalVoteId, (r) => ({
    id: r.externalVoteId, bill: mergeBillKey(state, storedNumber.get(r.billId)!), date: r.voteDate, chamber: lsChamber(r.voteQuestion),
    yea: r.yeaCount, nay: r.nayCount, question: r.voteQuestion,
  }), (r) => r.politicianId, (r) => r.position);
  const lsBillNumber = new Map(inp.lsBills.map((b) => [b.externalId, b.number]));
  const priorRc = new Set(inp.lsVotes.filter((v) => priorIds.has(v.billExternalId)).map((v) => v.externalVoteId));
  const specialRc = new Set(inp.lsVotes.filter((v) => specialIds.has(v.billExternalId)).map((v) => v.externalVoteId));
  for (const v of inp.lsVotes) if (!lsBillNumber.has(v.billExternalId)) throw new Error(`${state}: LegiScan vote ${v.externalVoteId} names bill ${v.billExternalId}, which is not in the dataset plan`);
  const lsAll = groupRollCalls(inp.lsVotes, (r) => r.externalVoteId, (r) => ({
    id: r.externalVoteId, bill: mergeBillKey(state, lsBillNumber.get(r.billExternalId)!), date: r.voteDate, chamber: lsChamber(r.voteQuestion),
    yea: r.yeaCount, nay: r.nayCount, question: r.voteQuestion,
  }), (r) => r.politicianId, (r) => r.position);
  if (!inp.ignoreChamber) {
    const none = [...lsAll.values()].filter((r) => r.chamber === null).length;
    if (none) throw new Error(`${state}: ${none} LegiScan roll call(s) name no chamber; run without the chamber (--no-chamber)`);
  }

  const decisions = new Map<string, { decision: RollCallDecision; against?: string; by?: 'members' }>();
  const lsCopies = inp.lsCopies ?? new Set<string>();
  const lsReal = inp.lsReal ?? new Set<string>();
  const twinKey = (r: RollCall) => [r.bill, r.date ?? '', inp.ignoreChamber ? '*' : r.chamber ?? '', r.yea, r.nay, questionSansRc(r.question)].join('|');
  const byTwin = new Map<string, string[]>();
  for (const r of lsAll.values()) if (!lsCopies.has(r.id)) byTwin.set(twinKey(r), [...(byTwin.get(twinKey(r)) ?? []), r.id]);
  const live = new Map<string, RollCall>();
  for (const r of lsAll.values()) {
    if (priorRc.has(r.id) || (on('prior_session') && inp.refuseBeforeFirstYear && inp.firstYear && r.date && Number(r.date.slice(0, 4)) < inp.firstYear)) {
      decisions.set(r.id, { decision: 'prior_session' }); continue;
    }
    if (on('before_special') && inp.foldedFrom && r.date && r.date < inp.foldedFrom) { decisions.set(r.id, { decision: 'before_special' }); continue; }
    if (on('outside_term') && inp.term && termVerdict(inp.term.start, inp.term.end, r.date) !== 'keep') { decisions.set(r.id, { decision: 'outside_term' }); continue; }
    if (specialRc.has(r.id)) { decisions.set(r.id, { decision: 'special_series' }); continue; }
    const win = on('special_window') && r.date ? inp.specials?.windows.find((w) => w.start <= r.date! && r.date! <= w.end) : undefined;
    if (win) { decisions.set(r.id, { decision: 'special_window', against: win.session }); continue; }
    if (on('listed_copy') && lsCopies.has(r.id)) { decisions.set(r.id, { decision: 'listed_copy' }); continue; }
    if (on('no_date') && !r.date) { decisions.set(r.id, { decision: 'no_date' }); continue; }
    const twin = (byTwin.get(twinKey(r)) ?? []).find((t) => t !== r.id && !lsReal.has(`${r.id}|${t}`));
    if (on('ls_twin') && twin) { decisions.set(r.id, { decision: 'ls_twin', against: twin }); continue; }
    live.set(r.id, r);
  }

  const exactOf = new Map<string, RollCall>(); // LegiScan id -> stored roll call
  const pairedBase = new Set<string>();
  // storedTotalsUnknown: stored 0-0 roll calls pair on their members first; what pairs leaves the exact and loose passes.
  const byMembers = new Set<string>();
  const unknownTotalsRefused: Record<string, number> = {};
  let restBase = baseRc, restLive = live;
  if (inp.storedTotalsUnknown) {
    const u = pairUnknownTotals(baseRc, live, { ignoreChamber: inp.ignoreChamber, listed: inp.lsListed, decided: inp.decidedPairs });
    for (const r of u.refused.values()) unknownTotalsRefused[r] = (unknownTotalsRefused[r] ?? 0) + 1;
    for (const p of u.pairs) { exactOf.set(p.b.id, p.a); pairedBase.add(p.a.id); byMembers.add(p.b.id); }
    restBase = new Map([...baseRc].filter(([id]) => !pairedBase.has(id)));
    restLive = new Map([...live].filter(([id]) => !byMembers.has(id)));
  }
  // ACTION_TEXT_STATES (VA): LIS's action text pairs first, and two known texts that differ never pair (rollCallPairing.ts).
  const text = ACTION_TEXT_STATES.has(state) ? (r: RollCall) => actionText(r.question) : undefined;
  const core = text ? (r: RollCall) => coreText(r.question) : undefined; // VA 2017-2019: Open States questions carry no tally
  const pairing = pairRollCalls(restBase, restLive, { ignoreChamber: inp.ignoreChamber, text, core });
  for (const p of pairing.pairs) {
    if (p.pass === 'exact' || p.pass === 'text' || p.pass === 'core') { exactOf.set(p.b.id, p.a); pairedBase.add(p.a.id); continue; }
    if (on('os_loose')) decisions.set(p.b.id, { decision: 'os_loose', against: p.a.id });
  }
  const unpairedBase = [...baseRc.values()].filter((o) => !pairedBase.has(o.id));
  for (const l of live.values()) {
    if (decisions.has(l.id)) continue;
    const o = exactOf.get(l.id);
    if (o && byMembers.has(l.id)) { decisions.set(l.id, { decision: 'supplement', against: o.id, by: 'members' }); continue; }
    if (o) { decisions.set(l.id, { decision: on('os_disagree') && disagreementCount(o, l) >= 2 ? 'os_disagree' : 'supplement', against: o.id }); continue; }
    const near = on('os_near') ? unpairedBase.find((b) => b.bill === l.bill && days(b.date, l.date) <= 3
      && (inp.ignoreChamber || b.chamber === null || l.chamber === null || b.chamber === l.chamber)) : undefined;
    decisions.set(l.id, near ? { decision: 'os_near', against: near.id } : inp.pairedOnly ? { decision: 'unpaired' } : { decision: 'write' });
  }

  // --- Member votes.
  const storedLsKeys = new Set(inp.storedVotes.filter((r) => r.source === 'legiscan').map((r) => `${r.externalVoteId}|${r.politicianId}`));
  const voteAdds: VoteAdd[] = [];
  const disagreements: SupplementDisagreement[] = [];
  const candKeys = new Set<string>();
  let osHolds = 0, held = 0, coreHeld = 0, carryRepeat = 0, refusedVotes = 0, addsOnPaired = 0;
  // ACTION_TEXT_STATES (VA): bill|day|member|core text of every stored row. A member who holds one is not written on a LegiScan
  // roll call of the same core text (another record of the same LIS vote: "with amendment" beside "with amendments", or a
  // stored Open States question with no tally that the pairing could not reach). `core_held`.
  const coreKey = (billId: string, date: string | null, pid: string, q: string) => {
    const c = coreText(q); return date && c ? `${billId}|${date.slice(0, 10)}|${pid}|${c.replace(/ with amendments\b/g, ' with amendment')}` : null;
  };
  const storedCore = new Set<string>();
  if (text) for (const r of inp.storedVotes) { const k = coreKey(r.billId, r.voteDate, r.politicianId, r.voteQuestion); if (k) storedCore.add(k); }
  for (const v of inp.lsVotes) {
    const key = `${v.externalVoteId}|${v.politicianId}`;
    candKeys.add(key);
    const d = decisions.get(v.externalVoteId)!;
    if (d.decision === 'os_disagree') {
      const os = exactOf.get(v.externalVoteId)!.votes.get(v.politicianId);
      if (os !== undefined && coarse(os) !== coarse(v.position)) disagreements.push({ politicianId: v.politicianId, bill: exactOf.get(v.externalVoteId)!.bill, date: v.voteDate, osRollCall: d.against!, lsRollCall: v.externalVoteId, osVote: os, lsVote: v.position });
      if (os !== undefined) { osHolds++; continue; }
    }
    if (d.decision !== 'write' && d.decision !== 'supplement') { refusedVotes++; continue; }
    if (d.decision === 'supplement') {
      const o = exactOf.get(v.externalVoteId)!;
      const os = o.votes.get(v.politicianId);
      if (os !== undefined && on('os_holds')) {
        osHolds++;
        if (coarse(os) !== coarse(v.position)) disagreements.push({ politicianId: v.politicianId, bill: o.bill, date: v.voteDate, osRollCall: o.id, lsRollCall: v.externalVoteId, osVote: os, lsVote: v.position });
        continue;
      }
      if (os === undefined && !on('members_missing')) { refusedVotes++; continue; }
    }
    if (on('held') && storedLsKeys.has(key)) { held++; continue; }
    if (text && on('core_held')) {
      const ref = billRow.get(v.billExternalId);
      const k = ref && 'storedBillId' in ref ? coreKey(ref.storedBillId, v.voteDate, v.politicianId, v.voteQuestion) : null;
      if (k && storedCore.has(k)) { coreHeld++; continue; }
    }
    if (on('carry_repeat') && inp.carry && isCarryRepeat(inp.carry, v.politicianId, aliasNumber(state, v.billNumber), v.voteDate, v.voteQuestion, v.yeaCount, v.nayCount)) { carryRepeat++; continue; }
    voteAdds.push({ vote: v, billRef: billRow.get(v.billExternalId)! });
    if (d.decision === 'supplement') addsOnPaired++;
  }
  const wrongBill = inp.wrongBill ?? new Set<string>();
  const isWrongBill = (k: string) => wrongBill.has(k.slice(0, k.lastIndexOf('|')));
  const storedLsNotPlanned = [...storedLsKeys].filter((k) => !candKeys.has(k) && !isWrongBill(k));
  const storedLsWrongBill = [...storedLsKeys].filter((k) => !candKeys.has(k) && isWrongBill(k)).sort();

  const byDecision = { write: 0, supplement: 0, listed_copy: 0, no_date: 0, ls_twin: 0, os_loose: 0, os_near: 0, os_disagree: 0, prior_session: 0, special_series: 0, special_window: 0, outside_term: 0, unpaired: 0, before_special: 0 } as Record<RollCallDecision, number>;
  for (const d of decisions.values()) byDecision[d.decision]++;
  return {
    newBills, refusedBills, matchedBills: matched.length, sponsors, sponsorDiffers, voteAdds, rollCalls: decisions, disagreements, storedLsNotPlanned, storedLsWrongBill,
    counts: {
      lsBills: inp.lsBills.length, lsVotes: inp.lsVotes.length, lsRollCalls: lsAll.size, baseRollCalls: baseRc.size, byDecision, refusedVotes,
      osHolds, held, coreHeld, carryRepeat, adds: voteAdds.length, addsOnPaired, addsWhole: voteAdds.length - addsOnPaired, pairedCollisionGroups: pairing.collisionGroups,
      pairedByMembers: byMembers.size, unknownTotalsRefused,
    },
  };
}

export type { Chamber };

// ---------------------------------------------------------------------------------------------------------------
// Rows and writer. Every inserted row gets its id here, before anything is written, so the run's output file is the
// rollback (a keyed delete). The writer runs inside the caller's transaction and only inserts (ON CONFLICT DO NOTHING)
// or fills a NULL sponsor_id; every statement checks its row count and throws on a mismatch (a row already held).
// ---------------------------------------------------------------------------------------------------------------

export interface SupplementRows {
  bills: Array<BillPlan & { id: string }>;
  sponsorFills: Array<[string, string]>;
  cosponsors: Array<{ id: string; billId: string; politicianId: string }>;
  votes: Array<{
    id: string; politicianId: string; billId: string; externalVoteId: string; voteQuestion: string; position: string;
    voteDate: string | null; result: string; yeaCount: number; nayCount: number;
  }>;
}

export function supplementRows(plan: SupplementPlan, newId: () => string): SupplementRows {
  const bills = plan.newBills.map((b) => ({ ...b, id: newId() }));
  const newRow = new Map(bills.map((b) => [b.externalId, b.id]));
  const rowOf = (ref: VoteAdd['billRef']) => ('storedBillId' in ref ? ref.storedBillId : newRow.get(ref.newBill)!);
  const cosponsors = [
    ...plan.sponsors.cosponsorAdds.map(([billId, politicianId]) => ({ id: newId(), billId, politicianId })),
    ...bills.flatMap((b) => b.cosponsorIds.map((politicianId) => ({ id: newId(), billId: b.id, politicianId }))),
  ];
  const votes = plan.voteAdds.map(({ vote: v, billRef }) => ({
    id: newId(), politicianId: v.politicianId, billId: rowOf(billRef), externalVoteId: v.externalVoteId, voteQuestion: v.voteQuestion,
    position: v.position, voteDate: v.voteDate, result: v.result, yeaCount: v.yeaCount, nayCount: v.nayCount,
  }));
  return { bills, sponsorFills: plan.sponsors.sponsorFills, cosponsors, votes };
}

type Query = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
const BATCH = 5000;
const parts = <T>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / BATCH) }, (_, i) => xs.slice(i * BATCH, (i + 1) * BATCH));

export interface SupplementWriteResult { bills: number; sponsorsFilled: number; cosponsors: number; votes: number; subjectsAdded: number; queued: number }

export async function writeSupplement(
  query: Query, sessionId: string, jurisdiction: string, identifier: string, newBills: BillPlan[], rows: SupplementRows,
): Promise<SupplementWriteResult> {
  const check = (res: { rowCount?: number | null }, want: number, what: string) => {
    if ((res.rowCount ?? 0) !== want) throw new Error(`${identifier}: ${what}: wrote ${res.rowCount ?? 0} of ${want} (a row already held: the supplement never overwrites)`);
  };
  for (const p of parts(rows.bills)) {
    check(await query(
      `INSERT INTO essentials.legislative_bills
         (id, external_id, number, title, summary, raw_status, status_label, sponsor_id, introduced_at, passed_at, signed_at, url, session_id, jurisdiction, source)
       SELECT v.*, $13::uuid, $14::text, 'legiscan'
         FROM unnest($1::uuid[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::uuid[], $9::timestamptz[], $10::timestamptz[], $11::timestamptz[], $12::text[])
           AS v(id, external_id, number, title, summary, raw_status, status_label, sponsor_id, introduced_at, passed_at, signed_at, url)
       ON CONFLICT (external_id, jurisdiction) DO NOTHING`,
      [p.map((b) => b.id), p.map((b) => b.externalId), p.map((b) => b.number), p.map((b) => b.title), p.map((b) => b.summary), p.map((b) => b.rawStatus),
        p.map((b) => b.statusLabel), p.map((b) => b.sponsorId), p.map((b) => b.introducedAt), p.map((b) => b.passedAt), p.map((b) => b.signedAt), p.map((b) => b.url),
        sessionId, jurisdiction]), p.length, 'new LegiScan bills');
  }
  for (const p of parts(rows.sponsorFills)) {
    check(await query(
      `UPDATE essentials.legislative_bills b SET sponsor_id = v.p FROM unnest($1::uuid[], $2::uuid[]) AS v(id, p)
        WHERE b.id = v.id AND b.sponsor_id IS NULL AND b.session_id = $3::uuid`,
      [p.map(([b]) => b), p.map(([, pid]) => pid), sessionId]), p.length, 'sponsor fills');
  }
  for (const p of parts(rows.cosponsors)) {
    check(await query(
      `INSERT INTO essentials.legislative_bill_cosponsors (id, bill_id, politician_id)
       SELECT v.id, v.b, v.p FROM unnest($1::uuid[], $2::uuid[], $3::uuid[]) AS v(id, b, p)
       ON CONFLICT (bill_id, politician_id) DO NOTHING`,
      [p.map((c) => c.id), p.map((c) => c.billId), p.map((c) => c.politicianId)]), p.length, 'cosponsor links');
  }
  // Member votes in politician order (fewer index pages touched, ADR 0010 § 7).
  const votes = [...rows.votes].sort((a, b) => a.politicianId.localeCompare(b.politicianId) || a.externalVoteId.localeCompare(b.externalVoteId));
  for (const p of parts(votes)) {
    check(await query(
      `INSERT INTO essentials.legislative_votes
         (id, politician_id, bill_id, session_id, external_vote_id, vote_question, position, vote_date, result, yea_count, nay_count, source)
       SELECT v.id, v.p, v.b, $11::uuid, v.e, v.q, v.pos, v.d, v.res, v.y, v.n, 'legiscan'
         FROM unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::text[], $5::text[], $6::text[], $7::date[], $8::text[], $9::int[], $10::int[])
           AS v(id, p, b, e, q, pos, d, res, y, n)
       ON CONFLICT (politician_id, bill_id, session_id, external_vote_id) DO NOTHING`,
      [p.map((v) => v.id), p.map((v) => v.politicianId), p.map((v) => v.billId), p.map((v) => v.externalVoteId), p.map((v) => v.voteQuestion),
        p.map((v) => v.position), p.map((v) => v.voteDate), p.map((v) => v.result), p.map((v) => v.yeaCount), p.map((v) => v.nayCount), sessionId]),
    p.length, 'member votes');
  }
  // Subjects and topic queue for the new bills only (LegiScan's subjects, the disk loader's queue reason).
  const sub = { identifier, status: 'load', session: { source: 'legiscan' }, bills: newBills } as unknown as SessionPlan;
  const sq = newBills.length ? await writeSubjectsAndQueue(query, sub, new Map(rows.bills.map((b) => [b.externalId, b.id]))) : { subjectsAdded: 0, queued: 0 };
  return { bills: rows.bills.length, sponsorsFilled: rows.sponsorFills.length, cosponsors: rows.cosponsors.length, votes: rows.votes.length, subjectsAdded: sq.subjectsAdded, queued: sq.queued };
}
