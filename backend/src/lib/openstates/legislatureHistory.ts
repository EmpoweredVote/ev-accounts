/**
 * legislatureHistory.ts — plan the roll calls read from a legislature's own site (Task 5.x supplements) for the
 * database, and run the two-source gate on them (Task 5.b; ADR 0010 § 4 and its 2026-12-05 amendment).
 *
 * Input, per session:
 *   - the supplement `supplements/<ST>/<session>.json` written by fetch-legislature-rollcalls.ts (two official
 *     documents already agree on each roll call: the bill's own vote list and the roll call's own page);
 *   - the labels file `supplements/<ST>/<session>.labels.json` written by `convert.py --labels-only`: for each printed
 *     voter label, the Open States person convert.py links it to and HOW (override, dump_link, roster, bridge, …);
 *   - the session's HOLDER rows: the bills and roll calls of the source that holds the session (`openstates` or
 *     `legiscan`), from the database or from an importer's --emit folder.
 *
 * Rules carried out here:
 *   - `<st>-legislature` never holds a session and never writes a bill. Each supplement roll call is PAIRED with the
 *     holder's roll calls (rollCallPairing.ts). A paired roll call is only compared (the gate). A roll call the holder
 *     lacks is a FILL: its votes are written on the holder's bill.
 *   - The gate: any member who votes differently on a paired roll call, any member one side has and the other lacks
 *     when both sides know that person, any pair found only by "totals differ", and any fill that sits near an
 *     unpaired holder roll call of the same bill and chamber (or of no known chamber: a holder copy whose chamber is
 *     unknown cannot pair, so it would be written twice; SD 2026-12-07; a roll call labelled a committee's is not one),
 *     stops the session, unless a row of the settled file
 *     (data/bill-history/legislature-settled.tsv) records the official page's value and that value is the
 *     supplement's. A settled value that is the holder's means our reader is wrong: the session stays stopped.
 *   - People: a label becomes a person only through an ACCEPTED link (acceptLabel), then only through ONE politician
 *     named by a trusted `openstates` row of the id map (seat, id_crosswalk, manual; ADR 0009). Never by name. Every
 *     other label is skipped and counted by reason.
 *   - Party is never read: the supplement and the labels file carry none.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import { billKey } from '../legiscanSeatCheck.js';
import type { MemberIdResolution } from '../memberIds.js';
import { coarse, pairRollCalls, type Chamber, type PairPass, type RollCall } from './rollCallPairing.js';
import { SIZE_RULES } from './billHistory.js';

// ---------------------------------------------------------------- input files

export interface SupplementRollCall {
  url: string;
  date: string | null;
  motion: string;
  question: string;
  /** The chamber that voted: H (or A) / S. */
  chamber: string;
  yea: number;
  nay: number;
  absent: number;
  passed: number;
  /** Printed labels under each group: Yea, Nay, "Absent or not voting". */
  groups: Record<string, string[]>;
  /**
   * Read only to pair with the holder's roll call, never filled: a roll call the record prints in the bill's section but
   * whose own caption names no bill (AK 34: a motion to adjourn that LegiScan files under HB 53). Paired, it is compared and
   * clears the near check for the fills beside it; unpaired, it is counted (fill.pairOnlyUnpaired) and not written.
   */
  pairOnly?: boolean;
}

export interface Supplement {
  state: string;
  session: string;
  source: string;
  fetched_at: string;
  bills: Record<string, SupplementRollCall[]>;
}

export type LabelKind = 'override' | 'ms_rule' | 'dump_link' | 'bridge' | 'roster' | 'full_name';

export interface LabelRow {
  chamber: string;
  label: string;
  person_id: string | null;
  person_name: string | null;
  kind: LabelKind | null;
  /** A membership seats the person in this chamber during the session (true), in another (false), or says nothing (null). */
  seated: boolean | null;
  /** The roster rule alone (family name + initial among the session's roster) gives the same person. */
  roster_agrees: boolean | null;
  override_key: string;
  votes: number;
  /** Other labels of this session and chamber that give the same person. */
  shared_person: string[];
}

export interface LabelsFile {
  state: string;
  session: string;
  supplement_sha256: string;
  name_overrides_sha256: string | null;
  /** nameOverridesStateSha256 of the state, when the writer recorded it (fu6 on); then the only name file check. */
  name_overrides_state_sha256?: string | null;
  extract: string;
  labels: LabelRow[];
}

export const sha256File = (file: string): string | null =>
  (fs.existsSync(file) ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') : null);

/**
 * The fingerprint of ONE state's entries of name_overrides.json (keys "<ST>:…"; notes, "_…", and other states left
 * out): sha256 of the JSON array of [key, value] pairs sorted by key, compact, UTF-8. convert.py computes the same value
 * (name_overrides_state_sha256) and writes it into each routes and labels file. A file is stale when its state's
 * entries change, not when another state's do: before fu6 one MS entry staled all 19 other states' routes files.
 * Null when the file is missing.
 */
export function nameOverridesStateSha256(file: string, state: string): string | null {
  if (!fs.existsSync(file)) return null;
  const all = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  const byCodePoint = (a: string, b: string): number => {
    const x = Array.from(a), y = Array.from(b);
    for (let i = 0; i < Math.min(x.length, y.length); i++) {
      if (x[i] !== y[i]) return x[i].codePointAt(0)! - y[i].codePointAt(0)!;
    }
    return x.length - y.length;
  };
  const pairs = Object.keys(all).filter((k) => k.startsWith(`${state}:`)).sort(byCodePoint).map((k) => [k, all[k]]);
  return crypto.createHash('sha256').update(Buffer.from(JSON.stringify(pairs), 'utf8')).digest('hex');
}

/**
 * Why a file written by convert.py is stale against this name_overrides.json, or null when it is current. A file that
 * names its state's fingerprint is compared on that alone; an older file, on the whole file's bytes.
 */
export function nameOverridesStaleReason(
  rec: { name_overrides_sha256?: string | null; name_overrides_state_sha256?: string | null },
  overridesFile: string, state: string,
): string | null {
  if (rec.name_overrides_state_sha256 != null) {
    return rec.name_overrides_state_sha256 === nameOverridesStateSha256(overridesFile, state)
      ? null : `written for other ${state} entries of name_overrides.json (stale)`;
  }
  return rec.name_overrides_sha256 === sha256File(overridesFile) ? null : 'written for other name_overrides.json bytes (stale)';
}

/** The supplement groups, and the position each is stored as (normalizeVoteCast's words). */
export const GROUP_POSITION: Record<string, string> = { Yea: 'yea', Nay: 'nay', 'Absent or not voting': 'not_voting' };

/**
 * Read a supplement and its labels file, and refuse stale links: the labels file must name this supplement's bytes
 * and this name_overrides.json (its state's entries when the file names their fingerprint, else its bytes). Throws; never guesses.
 */
export function readSupplementAndLabels(supplementFile: string, labelsFile: string, overridesFile: string): { supplement: Supplement; labels: LabelsFile } {
  const supplement = JSON.parse(fs.readFileSync(supplementFile, 'utf8')) as Supplement;
  if (!fs.existsSync(labelsFile)) throw new Error(`${labelsFile}: missing. Run convert.py <extract> --labels-only first.`);
  const labels = JSON.parse(fs.readFileSync(labelsFile, 'utf8')) as LabelsFile;
  if (labels.state !== supplement.state || labels.session !== supplement.session) {
    throw new Error(`${labelsFile}: names ${labels.state} ${labels.session}, the supplement ${supplement.state} ${supplement.session}`);
  }
  if (labels.supplement_sha256 !== sha256File(supplementFile)) throw new Error(`${labelsFile}: written for other supplement bytes (stale). Re-run convert.py --labels-only.`);
  const stale = nameOverridesStaleReason(labels, overridesFile, labels.state);
  if (stale) throw new Error(`${labelsFile}: ${stale}. Re-run convert.py --labels-only.`);
  return { supplement, labels };
}

// ---------------------------------------------------------------- labels → people

export type LabelRefusal = 'no_link' | 'shared_person' | 'not_seated' | 'kind_bridge' | 'kind_ms_rule' | 'kind_full_name';
export type LabelVerdict = { ok: true; how: 'override' | 'dump_link' | 'roster' | 'bridge_roster_agree' } | { ok: false; reason: LabelRefusal };

/**
 * Accepted kinds (Chris, 2026-12-05): a hand-checked override; Open States' own link of this label in this session
 * (dump_link); the roster rule. A dump_link or roster link also needs a membership seating the person in this
 * chamber during the session. No label is accepted when another label of the session and chamber gives the same
 * person. And (Chris, 2026-12-06) a bridge whose person is seated in the chamber and is also the roster rule's own
 * answer: two independent links agree. `strictKinds` turns that off (the 2026-12-05 rule alone).
 */
export function acceptLabel(row: LabelRow, opts: { strictKinds?: boolean } = {}): LabelVerdict {
  if (!row.person_id || !row.kind) return { ok: false, reason: 'no_link' };
  if (row.shared_person.length) return { ok: false, reason: 'shared_person' };
  if (row.kind === 'override') return { ok: true, how: 'override' };
  if (row.kind === 'dump_link' || row.kind === 'roster') return row.seated === true ? { ok: true, how: row.kind } : { ok: false, reason: 'not_seated' };
  if (row.kind === 'bridge') {
    if (!opts.strictKinds && row.seated === true && row.roster_agrees === true) return { ok: true, how: 'bridge_roster_agree' };
    return { ok: false, reason: 'kind_bridge' };
  }
  return { ok: false, reason: row.kind === 'ms_rule' ? 'kind_ms_rule' : 'kind_full_name' };
}

/**
 * A holder roll call the state's size rule labelled a committee vote ("House Committee: …", billHistory.ts
 * rollCallBySize) is never the same event as a record vote too big for a committee. SD's record holds consent
 * calendars (one floor roll call passing several bills, Vote/68609 31-0 on 11 bills) that Open States lacks; each sits
 * a day or two after the bill's committee vote, so without this every one stops the gate as a "near" holder vote.
 * A state with no size rule is unchanged.
 */
export function committeeNotFloor(state: string, holderQuestion: string, recordVoters: number): boolean {
  const rule = SIZE_RULES[state];
  return !!rule && /^(?:House |Senate )?Committee: /.test(holderQuestion) && recordVoters > Math.max(rule.committeeMax, rule.lowerCommitteeMax ?? -1);
}

/**
 * Seats per chamber, for a state whose holder rows can carry no chamber (TX 85th Regular: LegiScan's House questions,
 * "Read 3rd time RV#735", name none, so every House roll call near a Senate Journal vote on the same bill stopped the
 * gate; follow-ups run 2, 2026-12-09). A holder roll call of unknown chamber whose yeas and nays together exceed the
 * supplement chamber's seats cannot be that chamber's vote. A state not listed is unchanged.
 */
export const CHAMBER_SEATS: Record<string, { upper: number; lower: number }> = {
  TX: { upper: 31, lower: 150 },
};

/** True when a holder roll call of unknown chamber is too big to be a vote of the supplement's chamber. */
export function tooBigForChamber(state: string, supplementChamber: Chamber, holderYea: number, holderNay: number): boolean {
  const seats = CHAMBER_SEATS[state];
  return !!seats && !!supplementChamber && holderYea + holderNay > seats[supplementChamber];
}

/**
 * States whose record prints a caption both sources share, used to break ties when pairing (rollCallPairing.ts `core`).
 * Alaska (34th, 2026-12-09): party-line amendment votes share tally AND members (19-21, the same 40 names), so the holder's
 * roll call pairs with whichever twin comes first by id, and the fill would carry the other amendment's caption and page.
 * The Journal prints "Second Reading / Amendment No. 18"; LegiScan's question is "House: Second Reading Amendment No. 18"
 * (381 of 383 paired captions agree once a trailing "?" the Senate Journal prints is dropped). A caption that differs still
 * pairs on the tally (ranked after an equal caption).
 */
export const CAPTION_KEY_STATES: Record<string, (question: string) => string | null> = {
  AK: (q) => q.replace(/^(House|Senate):\s*/, '').replace(/\?\s*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() || null,
};

// ---------------------------------------------------------------- the settled file

export interface SettledRow {
  state: string;
  session: string;
  rollCall: string;
  politicianId: string;
  kind: 'member' | 'presence';
  supplementValue: string;
  holderValue: string;
  officialValue: string;
  officialUrl: string;
  readOn: string;
}

const SETTLED_HEADER = ['state', 'session', 'roll_call', 'politician_id', 'kind', 'supplement_value', 'holder_value', 'official_value', 'official_url', 'read_on', 'note'];

/** Parse the settled file strictly: a malformed row throws. */
export function parseSettled(text: string): SettledRow[] {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() && !l.startsWith('#'));
  if (lines[0]?.split('\t').join('|') !== SETTLED_HEADER.join('|')) throw new Error(`settled: header must be ${SETTLED_HEADER.join(' | ')}`);
  const seen = new Set<string>();
  return lines.slice(1).map((line, i) => {
    const f = line.split('\t').map((x) => x.trim());
    const where = `settled row ${i + 2}`;
    if (f.length !== SETTLED_HEADER.length) throw new Error(`${where}: ${f.length} fields`);
    const [state, session, rollCall, politicianId, kind, supplementValue, holderValue, officialValue, officialUrl, readOn] = f;
    if (kind !== 'member' && kind !== 'presence') throw new Error(`${where}: kind ${kind}`);
    if (!/^https:\/\//.test(officialUrl)) throw new Error(`${where}: an official https url is required`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(readOn)) throw new Error(`${where}: read_on must be a date`);
    if (!/^[0-9a-f-]{36}$/.test(politicianId)) throw new Error(`${where}: politician_id`);
    const key = `${state}|${session}|${rollCall}|${politicianId}|${kind}`;
    if (seen.has(key)) throw new Error(`${where}: listed twice`);
    seen.add(key);
    return { state, session, rollCall, politicianId, kind, supplementValue, holderValue, officialValue, officialUrl, readOn } as SettledRow;
  });
}

// ---------------------------------------------------------------- the plan

export interface HolderBill { externalId: string; number: string; /** The database row id; null when read from an --emit folder. */ rowId: string | null }
export interface HolderVote { politicianId: string; externalVoteId: string; position: string; voteDate: string | null; yeaCount: number; nayCount: number; voteQuestion: string; billNumber: string; chamber: Chamber }

export interface LegislaturePlanInput {
  source: string;
  supplement: Supplement;
  labels: LabelsFile;
  /** Open States person id → trusted / untrusted politicians (resolveMemberIds('openstates', …)). */
  people: Map<string, MemberIdResolution>;
  holderBills: HolderBill[];
  holderVotes: HolderVote[];
  settled: SettledRow[];
  strictKinds?: boolean;
}

export interface FillVote {
  politicianId: string;
  billExternalId: string;
  billRowId: string | null;
  externalVoteId: string;
  voteQuestion: string;
  position: string;
  voteDate: string | null;
  result: string;
  yeaCount: number;
  nayCount: number;
}

export type GateKind = 'member' | 'presence' | 'totals_differ' | 'near_unpaired_holder';
export interface GateFinding {
  kind: GateKind;
  rollCall: string;
  holderRollCall: string | null;
  bill: string;
  date: string | null;
  politicianId: string | null;
  label: string | null;
  supplementValue: string;
  holderValue: string;
  /** settled: the official value is the supplement's; reader_wrong: it is the holder's; open: no settled row. */
  status: 'settled' | 'reader_wrong' | 'open';
}

export type MemberSkip = LabelRefusal | 'not_held' | 'name_only' | 'two_people';

export interface LegislaturePlan {
  source: string;
  identifier: string;
  rollCalls: number;
  memberVotes: number;
  labels: { total: number; accepted: Record<string, number>; refused: Record<string, number>; refusedList: Array<{ chamber: string; label: string; person: string | null; kind: string | null; reason: LabelRefusal; votes: number }> };
  /** Member votes not planned for the gate or the fill, by reason. */
  skipped: Record<string, number>;
  pairing: { paired: number; byPass: Record<PairPass, number>; collisionGroups: number; holderRollCalls: number; supplementOnly: number; holderOnly: number };
  gate: { ok: boolean; compared: number; findings: GateFinding[]; settledUnused: SettledRow[]; uncheckablePresence: number; labelChecks: Array<{ label: string; chamber: string; compared: number; couldShowWrongLink: number }>; labelsNeverCompared: number };
  fill: { votes: FillVote[]; rollCalls: number; rollCallsNoHeldVoter: number; pairOnlyUnpaired: number; listed: Array<{ rollCall: string; bill: string; date: string | null; chamber: string; yea: number; nay: number; heldVoters: number }> };
  refusedBills: Array<{ bill: string; rollCalls: number; why: string }>;
}

const chamberOf = (c: string): Chamber => (c === 'H' || c === 'A' ? 'lower' : c === 'S' ? 'upper' : null);

/** Plan one session. Reads nothing: every input is given. */
export function planLegislatureSession(input: LegislaturePlanInput): LegislaturePlan {
  const { source, supplement: sp, labels, people, settled } = input;
  if (!/^[a-z]{2}-legislature$/.test(source) || source !== `${sp.state.toLowerCase()}-legislature`) throw new Error(`source ${source} is not ${sp.state.toLowerCase()}-legislature`);

  // --- Labels.
  const verdict = new Map<string, LabelVerdict>();
  const labelRow = new Map<string, LabelRow>();
  const accepted: Record<string, number> = {};
  const refused: Record<string, number> = {};
  const refusedList: LegislaturePlan['labels']['refusedList'] = [];
  for (const r of labels.labels) {
    const k = `${r.chamber}|${r.label}`;
    const v = acceptLabel(r, { strictKinds: input.strictKinds });
    verdict.set(k, v);
    labelRow.set(k, r);
    if (v.ok) accepted[v.how] = (accepted[v.how] ?? 0) + 1;
    else { refused[v.reason] = (refused[v.reason] ?? 0) + 1; refusedList.push({ chamber: r.chamber, label: r.label, person: r.person_name, kind: r.kind, reason: v.reason, votes: r.votes }); }
  }

  // --- Supplement roll calls, members resolved to politicians.
  const skipped: Record<string, number> = {};
  const skip = (why: MemberSkip) => { skipped[why] = (skipped[why] ?? 0) + 1; };
  const urlCount = new Map<string, number>();
  for (const rcs of Object.values(sp.bills)) for (const rc of rcs) urlCount.set(rc.url, (urlCount.get(rc.url) ?? 0) + 1);
  // An id carries "#<bill>" only while the supplement lists its roll call under several bills, so a supplement that grows
  // (SD consent calendars, 2026-12-07) would rename a roll call an earlier fill stored without it, and the writer, which
  // upserts on the id, would load it twice. The id our own earlier fill stored for a bill and roll call is kept.
  const earlierId = new Map<string, Set<string>>();
  for (const v of input.holderVotes) {
    if (!v.externalVoteId.startsWith(`${source}:`)) continue;
    const bill = billKey(v.billNumber);
    const url = v.externalVoteId.slice(source.length + 1).replace(new RegExp(`#${bill.replace(/[^A-Za-z0-9]/g, '\\$&')}$`), '');
    const k = `${bill}|${url}`;
    if (!earlierId.has(k)) earlierId.set(k, new Set());
    earlierId.get(k)!.add(v.externalVoteId);
  }
  interface SupRc { rc: RollCall; raw: SupplementRollCall; billLabel: string; labelOf: Map<string, string> }
  const sup = new Map<string, SupRc>();
  let memberVotes = 0;
  /** Politicians the supplement side names anywhere in the session (to tell "absent here" from "unknown to us"). */
  const supKnown = new Set<string>();
  for (const [billLabel, rcs] of Object.entries(sp.bills)) {
    for (const raw of rcs) {
      const extra = Object.keys(raw.groups).filter((g) => !(g in GROUP_POSITION));
      if (extra.length) throw new Error(`${raw.url}: unknown group(s) ${extra.join(', ')}`);
      const counted = [raw.groups.Yea?.length ?? 0, raw.groups.Nay?.length ?? 0, raw.groups['Absent or not voting']?.length ?? 0];
      if (counted.join('-') !== [raw.yea, raw.nay, raw.absent].join('-')) throw new Error(`${raw.url}: members listed ${counted.join('-')} are not the tally ${raw.yea}-${raw.nay}-${raw.absent}`);
      const bill = billKey(billLabel);
      const earlier = earlierId.get(`${bill}|${raw.url}`);
      if (earlier && earlier.size > 1) throw new Error(`${raw.url} on ${billLabel}: an earlier fill stored it under ${earlier.size} ids (${[...earlier].join(', ')})`);
      const id = earlier ? [...earlier][0] : `${source}:${raw.url}${(urlCount.get(raw.url) ?? 0) > 1 ? `#${bill}` : ''}`;
      const rc: RollCall = { id, bill, date: raw.date, chamber: chamberOf(raw.chamber), yea: raw.yea, nay: raw.nay, question: raw.question || raw.motion, votes: new Map() };
      const labelOf = new Map<string, string>();
      for (const [group, names] of Object.entries(raw.groups)) {
        for (const name of names) {
          memberVotes++;
          const v = verdict.get(`${raw.chamber}|${name}`);
          if (!v) throw new Error(`${raw.url}: label ${raw.chamber} "${name}" is not in the labels file (stale)`);
          if (!v.ok) { skip(v.reason); continue; }
          const res = people.get(labelRow.get(`${raw.chamber}|${name}`)!.person_id!);
          if (!res || (!res.trusted.length && !res.untrusted.length)) { skip('not_held'); continue; }
          if (res.trusted.length > 1) { skip('two_people'); continue; }
          if (!res.trusted.length) { skip('name_only'); continue; }
          const pid = res.trusted[0];
          if (rc.votes.has(pid)) throw new Error(`${raw.url}: two labels give politician ${pid}`);
          rc.votes.set(pid, GROUP_POSITION[group]);
          labelOf.set(pid, name);
          supKnown.add(pid);
        }
      }
      if (sup.has(id)) throw new Error(`${id}: listed twice`);
      sup.set(id, { rc, raw, billLabel, labelOf });
    }
  }

  // --- Holder roll calls.
  const holderRc = new Map<string, RollCall>();
  const holderKnown = new Set<string>();
  for (const v of input.holderVotes) {
    if (v.externalVoteId.startsWith(`${source}:`)) continue; // our own earlier fill is not the holder
    let rc = holderRc.get(v.externalVoteId);
    if (!rc) {
      rc = { id: v.externalVoteId, bill: billKey(v.billNumber), date: v.voteDate, chamber: v.chamber, yea: v.yeaCount, nay: v.nayCount, question: v.voteQuestion, votes: new Map() };
      holderRc.set(v.externalVoteId, rc);
    }
    rc.votes.set(v.politicianId, v.position);
    holderKnown.add(v.politicianId);
  }

  // --- Pairing and the gate.
  const supRcs = new Map([...sup].map(([k, s]) => [k, s.rc]));
  const captionKey = CAPTION_KEY_STATES[sp.state];
  const pairing = pairRollCalls(supRcs, holderRc, captionKey ? { core: (r) => captionKey(r.question) } : {});
  const findings: GateFinding[] = [];
  const settledUsed = new Set<SettledRow>();
  const settle = (f: Omit<GateFinding, 'status'>): GateFinding => {
    if (f.kind === 'member' || f.kind === 'presence') {
      const s = settled.find((x) => x.state === sp.state && x.session === sp.session && x.rollCall === f.rollCall.slice(source.length + 1)
        && x.politicianId === f.politicianId && x.kind === f.kind && x.supplementValue === f.supplementValue && x.holderValue === f.holderValue);
      if (s) {
        settledUsed.add(s);
        return { ...f, status: s.officialValue === f.supplementValue ? 'settled' : 'reader_wrong' };
      }
    }
    return { ...f, status: 'open' };
  };
  let compared = 0, uncheckablePresence = 0;
  const pairedOf = new Map<string, number>();
  const couldShow = new Map<string, number>();
  for (const p of pairing.pairs) {
    const s = sup.get(p.a.id)!;
    if (p.pass === 'totals_differ') {
      findings.push(settle({ kind: 'totals_differ', rollCall: p.a.id, holderRollCall: p.b.id, bill: p.a.bill, date: p.a.date, politicianId: null, label: null,
        supplementValue: `${p.a.yea}-${p.a.nay}`, holderValue: `${p.b.yea}-${p.b.nay}` }));
    }
    for (const [pid, pos] of p.a.votes) {
      const label = s.labelOf.get(pid) ?? null;
      const lk = `${s.raw.chamber}|${label}`;
      const h = p.b.votes.get(pid);
      if (h === undefined) {
        if (holderKnown.has(pid)) findings.push(settle({ kind: 'presence', rollCall: p.a.id, holderRollCall: p.b.id, bill: p.a.bill, date: p.a.date, politicianId: pid, label, supplementValue: pos, holderValue: 'missing' }));
        else uncheckablePresence++;
        continue;
      }
      compared++;
      pairedOf.set(lk, (pairedOf.get(lk) ?? 0) + 1);
      if (coarse(pos) !== coarse(h)) findings.push(settle({ kind: 'member', rollCall: p.a.id, holderRollCall: p.b.id, bill: p.a.bill, date: p.a.date, politicianId: pid, label, supplementValue: coarse(pos), holderValue: coarse(h) }));
      // Could a wrong link have shown here? Only if someone else on this roll call voted differently.
      if ([...p.a.votes.values()].some((x) => coarse(x) !== coarse(pos))) couldShow.set(lk, (couldShow.get(lk) ?? 0) + 1);
    }
    for (const pid of p.b.votes.keys()) {
      if (p.a.votes.has(pid)) continue;
      if (supKnown.has(pid)) findings.push(settle({ kind: 'presence', rollCall: p.a.id, holderRollCall: p.b.id, bill: p.a.bill, date: p.a.date, politicianId: pid, label: null, supplementValue: 'missing', holderValue: coarse(p.b.votes.get(pid)!) }));
      else uncheckablePresence++;
    }
  }

  // --- Fill: supplement roll calls the holder lacks, on the holder's bill.
  const billsByKey = new Map<string, HolderBill[]>();
  for (const b of input.holderBills) { const k = billKey(b.number); billsByKey.set(k, [...(billsByKey.get(k) ?? []), b]); }
  const holderFree = [...pairing.freeB].map((id) => holderRc.get(id)!);
  const fillVotes: FillVote[] = [];
  const listed: LegislaturePlan['fill']['listed'] = [];
  const refusedBills = new Map<string, { rollCalls: number; why: string }>();
  let fillRollCalls = 0, fillNoHeld = 0, pairOnlyUnpaired = 0;
  const days = (a: string | null, b: string | null) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000 : Infinity);
  for (const id of pairing.freeA) {
    const s = sup.get(id)!;
    if (s.raw.pairOnly) { pairOnlyUnpaired++; continue; }
    const near = holderFree.find((h) => h.bill === s.rc.bill && (h.chamber === s.rc.chamber || (h.chamber === null && !/\bCommittee\b/i.test(h.question))) && days(h.date, s.rc.date) <= 3
      && !committeeNotFloor(sp.state, h.question, s.rc.yea + s.rc.nay)
      && !(h.chamber === null && tooBigForChamber(sp.state, s.rc.chamber, h.yea, h.nay)));
    if (near) {
      findings.push({ kind: 'near_unpaired_holder', rollCall: id, holderRollCall: near.id, bill: s.rc.bill, date: s.rc.date, politicianId: null, label: null,
        supplementValue: `${s.rc.yea}-${s.rc.nay} ${s.rc.date}`, holderValue: `${near.yea}-${near.nay} ${near.date}`, status: 'open' });
      continue;
    }
    const bills = billsByKey.get(s.rc.bill) ?? [];
    if (bills.length !== 1) {
      const r = refusedBills.get(s.billLabel) ?? { rollCalls: 0, why: bills.length ? `${bills.length} holder bills have this number` : 'the holder has no bill with this number' };
      r.rollCalls++;
      refusedBills.set(s.billLabel, r);
      continue;
    }
    listed.push({ rollCall: id, bill: s.billLabel, date: s.rc.date, chamber: s.raw.chamber, yea: s.rc.yea, nay: s.rc.nay, heldVoters: s.rc.votes.size });
    if (!s.rc.votes.size) { fillNoHeld++; continue; }
    fillRollCalls++;
    for (const [pid, pos] of s.rc.votes) {
      fillVotes.push({ politicianId: pid, billExternalId: bills[0].externalId, billRowId: bills[0].rowId, externalVoteId: id, voteQuestion: s.rc.question,
        position: pos, voteDate: s.rc.date, result: s.raw.passed === 1 ? 'passed' : 'failed', yeaCount: s.rc.yea, nayCount: s.rc.nay });
    }
  }
  fillVotes.sort((a, b) => a.politicianId.localeCompare(b.politicianId) || a.externalVoteId.localeCompare(b.externalVoteId));

  const settledHere = settled.filter((x) => x.state === sp.state && x.session === sp.session);
  const settledUnused = settledHere.filter((x) => !settledUsed.has(x));
  const byPass = { core: 0, exact: 0, date_differs: 0, totals_differ: 0 } as Record<PairPass, number>;
  for (const p of pairing.pairs) byPass[p.pass]++;
  const labelChecks = [...pairedOf].map(([k, n]) => ({ chamber: k.split('|')[0], label: k.slice(k.indexOf('|') + 1), compared: n, couldShowWrongLink: couldShow.get(k) ?? 0 }));
  const acceptedLabels = [...verdict.values()].filter((v) => v.ok).length;

  return {
    source, identifier: sp.session, rollCalls: sup.size, memberVotes,
    labels: { total: labels.labels.length, accepted, refused, refusedList },
    skipped,
    pairing: { paired: pairing.pairs.length, byPass, collisionGroups: pairing.collisionGroups, holderRollCalls: holderRc.size, supplementOnly: pairing.freeA.size, holderOnly: pairing.freeB.size },
    gate: {
      ok: findings.every((f) => f.status === 'settled') && settledUnused.length === 0,
      compared, findings, settledUnused, uncheckablePresence, labelChecks, labelsNeverCompared: pairing.pairs.length ? acceptedLabels - labelChecks.length : 0,
    },
    fill: { votes: fillVotes, rollCalls: fillRollCalls, rollCallsNoHeldVoter: fillNoHeld, pairOnlyUnpaired, listed },
    refusedBills: [...refusedBills].map(([bill, r]) => ({ bill, ...r })),
  };
}
