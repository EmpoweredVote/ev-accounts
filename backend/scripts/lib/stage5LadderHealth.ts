/**
 * stage5LadderHealth.ts — Stage 5 ladder health, measured after EVERY batch (Chris Andrews, 2026-12-21: "part of the
 * skill [must] constantly evaluate the ladder based on data … as we add more bills we find more nuances and we have
 * to make sure that doesn't make it so a lot of people … aren't placed or have conflicting rung actions").
 *
 * The early check (stage5Report.ts) runs once, after federal and two or three states. Bills added later were never
 * measured against the ladder again. This module measures four things over the people coded so far:
 *
 *  a. UNPLACED — the early check's own measure, unchanged: doesn't fit over the people with on-topic evidence, with
 *     the nay-only and gate cases reported apart (ruled bar: more than 1 in 5).
 *  b. CONFLICTS — people whose own Yes acts (Yea votes, sponsorships, authorships, signatures, counted as the record
 *     script counts them) sit on BOTH SIDES of the ladder. The sides come from the topic profile (`sides`, e.g.
 *     "1,2,3/4,5"), never from an assumed polarity or an assumed middle rung. Within one side the record script seats
 *     the outer rung (stage5RecordRule: "the furthest rung is the outer one"), so two Yes acts on one side can both be
 *     true; across the split they cannot, unless a topic ruling names the pair. A pair is ADJACENT when both rungs
 *     are the inner rungs next to the split (gun-policy 3 and 4), and HARD otherwise (gun-policy 1-2 against 4-5, or 3
 *     against 5). Topic rulings reconcile named pairs of both kinds (gun-policy: the licence rule for 3 x 4; the
 *     court-singled-out ruling for 3 x 5; ruling D for a fee-only 4 beside a type ban), and only a coder reading the
 *     acts can apply them, so the measure also reports what the code did: a conflict the code SEATED was reconciled;
 *     one left unseated (two-sided doesn't fit, held) is UNRESOLVED, the case Chris named. Also counted: a SEAT
 *     AGAINST THE RECORD, a seated code on one side while every counted Yes act of the person is on the other (own
 *     words or a coder overriding the record).
 *  c. NUANCE DRIFT — per bill table, the rows the ladder cannot read (rung null), open flags, per-vote splits, the
 *     themes of the null rows' `why` (two-way, direction only, restated law, off the ladder's question, other), and
 *     the share of the batch's Yes acts that land on a null row.
 *  d. TREND — one dated row per batch in `<stage5>/ladder-health.tsv`, and the bars each row crosses.
 *
 * Pure: no files, no clock.
 */
import type { Stage5Code } from './stage5Code.js';
import { perVoteEntry, sponsorGate, type RuleBill, type RuleBillRow } from './stage5RecordRule.js';
import type { CoderFinding } from './stage5CoderInputs.js';
import type { Stage5Summary } from './stage5Report.js';

export type Sides = readonly [readonly number[], readonly number[]];

/** "1,2,3/4,5" -> [[1,2,3],[4,5]]. Two disjoint lists of whole rungs, as record-script.ts reads `--sides`. */
export function parseSides(s: string): Sides {
  const parts = s.split('/').map((p) => p.split(',').map((x) => Number(x.trim())));
  if (parts.length !== 2 || parts.some((p) => !p.length || p.some((n) => !Number.isInteger(n)))) throw new Error(`sides "${s}": two rung lists, e.g. 1,2,3/4,5`);
  if (parts[0].some((n) => parts[1].includes(n))) throw new Error(`sides "${s}": a rung is on both sides`);
  return [parts[0], parts[1]];
}

/** The two rungs next to the split: the pair, one from each side, closest in number. */
export function innerRungs(sides: Sides): [number, number] {
  let best: [number, number] = [sides[0][0], sides[1][0]];
  for (const a of sides[0]) for (const b of sides[1]) if (Math.abs(a - b) < Math.abs(best[0] - best[1])) best = [a, b];
  return best;
}

export const sideOf = (sides: Sides, r: number): 0 | 1 | undefined => (sides[0].includes(r) ? 0 : sides[1].includes(r) ? 1 : undefined);

/** A finding as the measure reads it: the store's fields the record script reads (CoderFinding plus the gate map). */
export type HealthFinding = CoderFinding & { gate_by_topic?: Record<string, string>; topic_keys?: string[] };

export interface YesAct { bill: string; rung: number; act: string; finding: string; date: string }

export interface PersonActs {
  /** Counted Yes acts on a row with a rung. */
  counted: YesAct[];
  /** Counted Yes acts (ungated) on a table row whose rung is null, with the row's `why` theme (DRIFT_THEMES). */
  onNull: { bill: string; finding: string; theme: string }[];
  /** Yes acts left out by a gate (multi-subject, near-unanimous, census gate). */
  gated: number;
  /** Yes acts on an instrument no loaded bill table holds (the measure is blind to them). */
  untabled: string[];
}

const YES = new Set(['yea', 'sponsor', 'author', 'signed']);
const SPONSOR = new Set(['sponsor', 'author', 'signed']);

/** A Yea on a motion to kill the bill is a No, and a Nay on it a Yes (_against.py `act_for_bill`). */
export function actForBill(f: Pick<HealthFinding, 'act' | 'against_bill'>): string | undefined {
  if (f.against_bill && (f.act === 'yea' || f.act === 'nay')) return f.act === 'yea' ? 'nay' : 'yea';
  return f.act;
}

/**
 * The person's Yes acts on the topic, read as the record script reads them: a vote's census gate (`gate_by_topic`),
 * a sponsorship's gate from the bill (multi-subject, or every floor vote near-unanimous), and a `per_vote.votes`
 * entry the vote fits exactly. Local records and acts with no instrument are skipped (they never seat alone).
 */
export function personActs(findings: HealthFinding[], topic: string, table: Readonly<Record<string, RuleBillRow>>, bill: (id: string) => RuleBill | undefined, extraOff?: RegExp): PersonActs {
  const out: PersonActs = { counted: [], onNull: [], gated: 0, untabled: [] };
  for (const f of findings) {
    if (f.kind !== 'record' || !f.instrument_id || f.local_record) continue;
    if (f.topic_keys && !f.topic_keys.includes(topic)) continue;
    const act = actForBill(f);
    if (!act || !YES.has(act)) continue;
    const row = table[f.instrument_id];
    if (!row) { out.untabled.push(f.instrument_id); continue; }
    const b = bill(f.instrument_id);
    const gate = SPONSOR.has(act) ? (b ? sponsorGate(b) : 'none') : (f.gate_by_topic?.[topic] ?? f.gate ?? 'none');
    if (gate !== 'none') { out.gated++; continue; }
    const exact = perVoteEntry(f, row);
    const rung = exact ? exact.rung : row.rung;
    if (rung === null) { out.onNull.push({ bill: f.instrument_id, finding: f.id, theme: whyTheme((row as { why?: string }).why, extraOff) }); continue; }
    out.counted.push({ bill: f.instrument_id, rung, act, finding: f.id, date: f.date });
  }
  return out;
}

export type PairKind = 'hard' | 'adjacent';
export interface ConflictPair { a: YesAct; b: YesAct; kind: PairKind }
export interface Conflict { kind: PairKind; pairs: ConflictPair[] }

/** Yes acts on both sides of the split: every cross-side pair (one per bill pair), HARD if any pair is hard. */
export function conflictOf(acts: YesAct[], sides: Sides): Conflict | null {
  const [i0, i1] = innerRungs(sides);
  const s0 = acts.filter((a) => sideOf(sides, a.rung) === 0);
  const s1 = acts.filter((a) => sideOf(sides, a.rung) === 1);
  if (!s0.length || !s1.length) return null;
  const pairs: ConflictPair[] = [];
  const seen = new Set<string>();
  for (const a of s0) for (const b of s1) {
    const k = `${a.bill}|${b.bill}`;
    if (seen.has(k)) continue;
    seen.add(k);
    pairs.push({ a, b, kind: a.rung === i0 && b.rung === i1 ? 'adjacent' : 'hard' });
  }
  return { kind: pairs.some((p) => p.kind === 'hard') ? 'hard' : 'adjacent', pairs };
}

/** A seated code whose side differs from every counted Yes act's side (the record is one-sided, the seat is not). */
export function seatAgainstRecord(code: Pick<Stage5Code, 'outcome' | 'value'> | undefined, acts: YesAct[], sides: Sides): YesAct[] {
  if (code?.outcome !== 'seated' || code.value === undefined || !acts.length) return [];
  const lo = sideOf(sides, Math.floor(code.value)); const hi = sideOf(sides, Math.ceil(code.value));
  const seat = lo === hi ? lo : undefined; // a half seat across the split has no side
  if (seat === undefined) return [];
  const actSides = new Set(acts.map((a) => sideOf(sides, a.rung)));
  return actSides.size === 1 && !actSides.has(seat) ? acts : [];
}

export type Verdict =
  | 'conflict-hard' | 'conflict-adjacent' | 'seat-vs-record' | 'unplaced' | 'unplaced-apart' | 'held' | 'placed'
  | 'no-stance' | 'not-coded' | 'code-failed';

export interface PersonLine { pid: string; unit: string; verdict: Verdict; outcome: string; reason: string }

/** One person's verdict and the reason, in plain words (ids and bill ids only, never a name). */
export function judgePerson(pid: string, unit: string, code: Stage5Code | undefined, acts: PersonActs, sides: Sides, held: string[] | undefined, apartClasses: ReadonlySet<string>, failed: boolean): PersonLine & { conflict: Conflict | null; against: YesAct[] } {
  const conflict = conflictOf(acts.counted, sides);
  const against = conflict ? [] : seatAgainstRecord(code, acts.counted, sides);
  const outcome = failed ? 'code-failed' : held?.length && !code ? 'held' : code ? `${code.outcome}${code.value !== undefined ? ` ${code.value}` : ''}${code.blank_class ? ` (${code.blank_class})` : ''}` : 'not-coded';
  const list = (xs: YesAct[]) => xs.map((a) => `${a.bill} r${a.rung} ${a.act}`).join(', ');
  const tail = `${acts.counted.length} counted Yes, ${acts.onNull.length} on null rows (${acts.onNull.filter((a) => GAP_THEMES.has(a.theme)).length} ladder-gap), ${acts.gated} gated, ${acts.untabled.length} untabled`;
  let verdict: Verdict; let reason: string;
  if (conflict) {
    verdict = conflict.kind === 'hard' ? 'conflict-hard' : 'conflict-adjacent';
    reason = `Yes acts on both sides: ${conflict.pairs.map((p) => `${p.a.bill} r${p.a.rung} x ${p.b.bill} r${p.b.rung} (${p.kind})`).join('; ')}`;
  } else if (against.length) {
    verdict = 'seat-vs-record'; reason = `seated ${code!.value}, every counted Yes is on the other side: ${list(against)}`;
  } else if (failed) { verdict = 'code-failed'; reason = 'the code fails checkCode: not counted'; }
  else if (held?.length && !code) { verdict = 'held'; reason = `one-person hold: ${held.join(', ')}`; }
  else if (!code) { verdict = 'not-coded'; reason = 'no code yet'; }
  else if (code.outcome === 'doesnt-fit') {
    const apart = !!code.blank_class && apartClasses.has(code.blank_class);
    verdict = apart ? 'unplaced-apart' : 'unplaced';
    reason = apart ? `doesn't fit, ${code.blank_class}: outside the bar` : `doesn't fit${code.blank_class ? ` (${code.blank_class})` : ''}${code.tags.length ? ` [${code.tags.join(',')}]` : ''}`;
  } else if (code.outcome === 'no-stance') { verdict = 'no-stance'; reason = 'nothing on the topic found'; }
  else { verdict = 'placed'; reason = `seated ${code.value}, one-sided or no record`; }
  return { pid, unit, verdict, outcome, reason: `${reason} | ${tail}`, conflict, against };
}

// ---------- c. nuance drift ----------

/**
 * Themes of a null row's `why`, first match wins. Keyword buckets, so a new kind shows as a growing "other". The
 * topic's own no-rung kinds (profile `triage.no_rung_kinds`) are added to off-question by `offQuestionFrom`.
 */
export const DRIFT_THEMES: readonly [string, RegExp][] = [
  ['two-way', /both ways|two-way|opposite direction|moves both|both sides|each a rung act|net (effect )?is not plain|too mixed|mixed/i],
  ['broad-bill', /multi-subject|one piece of|broad (elections? )?bill|small (piece|part) of a (large|broad)|\bset the state budget\b/i],
  ['direction-only', /direction only|direction-only|\bside only\b|shows the \w+ing side|shows a direction|direction at most|leans|a direction/i],
  ['restated-or-copy', /restat|a copy|copies|already (the )?law|federal law already|no change|unchanged|brings? forward|reprints?|codif/i],
  ['off-question', /dealer|maker|tax|insurance|storage|report|study|grant|training|programme|program|notice|police|officer|sentence|crime|penalt|court|procedure|ammunition|fee they|business|not about|off (the|this) question|no rung act|sets no|names no|for no ID|no ID rule|fits no rung|neither sets nor|out of scope|outside (the|this) question/i],
];

/** The topic's no-rung kinds as one off-question pattern: its comma- or "or"-separated phrases of 5 letters or more. */
export function offQuestionFrom(noRungKinds: string | undefined): RegExp | undefined {
  const parts = (noRungKinds ?? '').split(/,|\bor\b|\band\b|\(|\)/).map((x) => x.trim().replace(/^(a|an|the|who may)\s+/i, '')).filter((x) => x.length >= 5);
  return parts.length ? new RegExp(parts.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i') : undefined;
}

/** The theme of a null row's `why`. `extraOff` (offQuestionFrom) is tried after the fixed themes, before "other". */
export const whyTheme = (why: string | undefined, extraOff?: RegExp) =>
  DRIFT_THEMES.find(([, re]) => re.test(why ?? ''))?.[0] ?? (extraOff?.test(why ?? '') ? 'off-question' : 'other');

export const GAP_THEMES = new Set(['two-way', 'direction-only', 'other']);

export interface TableDrift {
  table: string; rows: number; nullRows: number; flagged: number; perVote: number; settledByReaders: number;
  themes: Record<string, number>;
}

export function tableDrift(name: string, table: Readonly<Record<string, RuleBillRow & { why?: string; settled_by?: string }>>, extraOff?: RegExp): TableDrift {
  const d: TableDrift = { table: name, rows: 0, nullRows: 0, flagged: 0, perVote: 0, settledByReaders: 0, themes: {} };
  for (const row of Object.values(table)) {
    d.rows++;
    if ((row.flag ?? '').trim()) d.flagged++;
    if (row.per_vote) d.perVote++;
    if (row.settled_by === 'readers' || row.settled_by === 'checker') d.settledByReaders++;
    if (row.rung === null) {
      d.nullRows++;
      const theme = whyTheme(row.why, extraOff);
      d.themes[theme] = (d.themes[theme] ?? 0) + 1;
    }
  }
  return d;
}

// ---------- d. the row, the bars, the trend ----------

export const HEALTH_COLUMNS = [
  'date', 'batch', 'units', 'scanned', 'coded', 'with_evidence', 'unplaced', 'unplaced_share', 'apart', 'held',
  'conflict_hard', 'conflict_adjacent', 'conflict_share', 'conflict_unplaced', 'conflict_waiting', 'seat_vs_record', 'blind_units',
  'yes_counted', 'yes_on_null', 'yes_on_gap', 'yes_on_gap_share', 'gap_only', 'gap_only_share', 'table_rows', 'null_rows', 'null_share', 'two_way', 'direction_only',
  'flagged', 'bars',
] as const;
export type HealthRow = Record<(typeof HEALTH_COLUMNS)[number], string | number>;

/**
 * The bars. `ruled` bars are Chris's (RULINGS.md "The Stage 5 early-check bar", 2026-10-22). The others are
 * PROPOSALS for Chris (2026-12-21), set from the gun-policy and voting-rights numbers in
 * .planning/research/ladder-health-2026-12-21/RESULTS.md; they do not stop coding until he rules them.
 */
export const BARS = {
  unplaced: { share: 0.2, ruled: true, title: 'Too many people with on-topic evidence fit no rung', words: "doesn't fit over 1 in 5 of the people with on-topic evidence" },
  theme: { share: 0.1, ruled: true, title: 'One theme holds too many of the people who fit no rung', words: 'one theme over 1 in 10 of the people with on-topic evidence' },
  conflict: { share: 0.05, ruled: false, title: 'Many records have Yes acts on both sides of the ladder', words: 'people with Yes acts on both sides of the ladder over 1 in 20 of the people with on-topic evidence' },
  conflictUnresolved: { share: 0.02, batchShare: 0.1, ruled: false, title: 'Both-sides records the code leaves unseated', words: 'people with Yes acts on both sides whom the code leaves unseated (two-sided doesn\'t fit, held) over 1 in 50 of the people with on-topic evidence' },
  drift: { share: 0.05, batchShare: 0.1, ruled: false, title: 'People whose only Yes acts are on bills the ladder cannot read', words: 'people whose only Yes acts are on bill rows the ladder cannot read for a ladder reason (two-way, direction only, unthemed) over 1 in 20 of the people with on-topic evidence' },
  driftRise: { points: 0.1, ruled: false, title: 'Bills the ladder cannot read are growing', words: 'the share of Yes acts on such rows rises 10 points or more above the first batch measured' },
} as const;
export type BarName = keyof typeof BARS;

export interface BarHit { bar: BarName; scope: 'topic' | 'batch'; ruled: boolean; detail: string }

/** A batch is judged on its own only with this many people with evidence, and a share counts only from this many people. */
export const BATCH_MIN_PEOPLE = 30;
export const BATCH_MIN_COUNT = 5;

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export interface Measure {
  summary: Stage5Summary;
  scanned: number; coded: number; held: number;
  conflictHard: number; conflictAdjacent: number; conflictUnplaced: number; seatVsRecord: number;
  /** People with both-sides acts and no code yet (not in the share). */
  conflictWaiting: number;
  yesCounted: number; yesOnNull: number;
  /** Yes acts on null rows whose theme points at the ladder (GAP_THEMES). */
  yesOnGap: number;
  /** Counted people whose only ungated Yes acts on tabled bills are on ladder-gap null rows (no rung act at all). */
  gapOnly: number; gapOnlyUnplaced: number;
  blindUnits: string[];
  drift: TableDrift[];
}

/**
 * The bars crossed. scope `topic`: everyone coded so far (the early check's population). scope `batch`: the batch's own
 * units alone, so one state where the ladder fails is not diluted by the states before it (gun-policy 2026-12-21: no
 * topic bar crossed, while Kansas alone had 23 both-sides records of 164 and Minnesota 34 ladder-gap misfits of 198).
 * A batch hit is always a proposal (ruled: false): the ruled bars were set for the topic.
 */
export function barsCrossed(m: Measure, firstGapShare?: number, scope: 'topic' | 'batch' = 'topic'): BarHit[] {
  const hits: BarHit[] = [];
  const ev = m.summary.withEvidence;
  if (scope === 'batch' && ev < BATCH_MIN_PEOPLE) return hits;
  const enough = (n: number) => scope === 'topic' || n >= BATCH_MIN_COUNT;
  const push = (bar: BarName, ruled: boolean, detail: string) => hits.push({ bar, scope, ruled: scope === 'topic' && ruled, detail: scope === 'batch' ? `this batch alone: ${detail}` : detail });
  if (ev) {
    const u = m.summary.barDoesntFit / ev;
    if (u > BARS.unplaced.share && enough(m.summary.barDoesntFit)) push('unplaced', true, `doesn't fit ${m.summary.barDoesntFit} of ${ev} (${pct(u)}), over 1 in 5`);
    for (const t of m.summary.themes) if (t.share !== null && t.share > BARS.theme.share && enough(t.count)) push('theme', true, `theme "${t.name}" ${t.count} of ${ev} (${pct(t.share)}), over 1 in 10`);
    const both = m.conflictHard + m.conflictAdjacent;
    // A batch is not judged on raw both-sides records: a topic ruling can reconcile a whole state's pairs (Tennessee:
    // 29 of 131, all seated under the court-singled-out ruling). It is judged on the ones the code leaves unseated.
    if (scope === 'topic' && both / ev > BARS.conflict.share && enough(both)) push('conflict', false, `both-sides records ${both} of ${ev} (${pct(both / ev)}), over 1 in 20`);
    const un = scope === 'topic' ? BARS.conflictUnresolved.share : BARS.conflictUnresolved.batchShare;
    if (m.conflictUnplaced / ev > un && enough(m.conflictUnplaced)) push('conflictUnresolved', false, `unresolved both-sides records ${m.conflictUnplaced} of ${ev} (${pct(m.conflictUnplaced / ev)}), over 1 in ${Math.round(1 / un)}`);
    const dr = scope === 'topic' ? BARS.drift.share : BARS.drift.batchShare;
    if (m.gapOnly / ev > dr && enough(m.gapOnly)) push('drift', false, `${m.gapOnly} of ${ev} people (${pct(m.gapOnly / ev)}) have Yes acts only on ladder-gap null rows, over 1 in ${Math.round(1 / dr)}`);
  }
  const acts = m.yesCounted + m.yesOnNull;
  if (acts && firstGapShare !== undefined && scope === 'topic') {
    const n = m.yesOnGap / acts;
    if (n - firstGapShare >= BARS.driftRise.points) push('driftRise', false, `ladder-gap share of Yes acts ${pct(n)}, ${((n - firstGapShare) * 100).toFixed(1)} points above the first batch (${pct(firstGapShare)})`);
  }
  return hits;
}

export function healthRow(date: string, batch: string, units: string, m: Measure, hits: BarHit[]): HealthRow {
  const ev = m.summary.withEvidence;
  const acts = m.yesCounted + m.yesOnNull;
  const sum = (k: 'rows' | 'nullRows' | 'flagged') => m.drift.reduce((s, d) => s + d[k], 0);
  const theme = (k: string) => m.drift.reduce((s, d) => s + (d.themes[k] ?? 0), 0);
  const share = (a: number, b: number) => (b ? (a / b).toFixed(4) : '');
  return {
    date, batch, units, scanned: m.scanned, coded: m.coded, with_evidence: ev, unplaced: m.summary.barDoesntFit,
    unplaced_share: share(m.summary.barDoesntFit, ev), apart: m.summary.overall.doesntFit - m.summary.barDoesntFit, held: m.held,
    conflict_hard: m.conflictHard, conflict_adjacent: m.conflictAdjacent, conflict_share: share(m.conflictHard + m.conflictAdjacent, ev),
    conflict_unplaced: m.conflictUnplaced, conflict_waiting: m.conflictWaiting, seat_vs_record: m.seatVsRecord, blind_units: m.blindUnits.join(',') || '-',
    yes_counted: m.yesCounted, yes_on_null: m.yesOnNull, yes_on_gap: m.yesOnGap, yes_on_gap_share: share(m.yesOnGap, acts),
    gap_only: m.gapOnly, gap_only_share: share(m.gapOnly, ev),
    table_rows: sum('rows'), null_rows: sum('nullRows'), null_share: share(sum('nullRows'), sum('rows')),
    two_way: theme('two-way'), direction_only: theme('direction-only'), flagged: sum('flagged'),
    bars: hits.length ? hits.map((h) => `${h.scope === 'batch' ? 'batch-' : ''}${h.bar}${h.ruled ? '' : '(proposed)'}`).join(',') : '-',
  };
}

export const rowTsv = (r: HealthRow) => HEALTH_COLUMNS.map((c) => String(r[c]).replace(/[\t\r\n]+/g, ' ')).join('\t');

/** The first measured batch's ladder-gap share of Yes acts, from the existing file's rows (for the rise bar). */
export function firstGapShare(tsv: string | undefined): number | undefined {
  if (!tsv) return undefined;
  const lines = tsv.split('\n').filter((l) => l.trim());
  if (lines[0] !== HEALTH_COLUMNS.join('\t')) throw new Error(`ladder-health.tsv: header must be: ${HEALTH_COLUMNS.join(' ')}`);
  for (const l of lines.slice(1)) {
    const v = l.split('\t')[HEALTH_COLUMNS.indexOf('yes_on_gap_share')];
    if (v) return Number(v);
  }
  return undefined;
}

/** Exit: 4 a ruled bar (the early-check rule: stop coding and writes); 5 only proposed bars (filed, coding goes on); 3 failed codes; 0. */
export function healthExit(hits: BarHit[], failedCodes: number): number {
  if (hits.some((h) => h.ruled)) return 4;
  if (hits.length) return 5;
  return failedCodes ? 3 : 0;
}
