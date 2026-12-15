/**
 * season:ready, per-topic readiness from files (spec docs/superpowers/specs/2026-12-12-stance-skills-running-without-chris-design.md
 * §9.2 items 0–5, with the keep / change / add branches of §9.0). Reads only files under the research root, the
 * own-words ruling, the list (waiting.ts) and the database snapshot it is handed (db.ts); it writes nothing.
 *
 *  0. `s3-prep-<key>/season-<n>-decision.json` exists, its decision is keep|change|retire|add and Chris Andrews or
 *     Chris Cantrell gave it, with his words. A retired topic is not in the season: when it is no longer pinned it is
 *     only listed; while it is still pinned it is not ready.
 *  1. change/add: the pin is the newest revision a Stage 4 file records as APPLIED (`stage4*` / `*.sql` header).
 *     keep: the pin is the revision the audit measured (`audit.revision_id`, else the one uuid in `audit`).
 *  2. Every unit of the Stage 5 queue (`stage5/STATE-QUEUE.md`, else the desk folder's STATE-QUEUE-<key>.md) has a
 *     batch of THIS season (`write/<xx>-NN/season.json`) written (`stage5-write-apply.txt` has its outcomes line), or
 *     the unit is held by an open list item of the topic and unit that blocks nothing. Approval is read from the
 *     database in item 5 (no pending review row left unexplained), not from files: early batches were approved in
 *     bulk and carry no approval file of their own (voting-rights, gun-policy). A batch with no approval file is shown
 *     on the page.
 *     A kept topic has no new people (items 2, 3 and the audit hold) only when its queue file parses with its header
 *     row and lists no unit, no batch of this season is written, and the snapshot holds 0 outcomes and 0 review rows.
 *     A queue file without its header row does not parse: not ready.
 *  3. change/add: the early check passed (topic-profile.json `early_check_passed`, else an early-check*.md says
 *     **Continue.** and the newest is no STOP: auto_yes.py's reading) and `stage5/report.md` is written. keep: no early
 *     check; the doesn't-fit share of `stage5/report.md` is shown and one over the bar (more than 1 in 5) reopens the
 *     decision.
 *  4. No open list item of the topic (or of "all") blocks anything.
 *  5. The snapshot's `pending` review rows are all covered by open row-held items (one per person, or the count a
 *     "N more pending" item names); the audit passes: `stage5/audit-check.txt` (audit-chair-evidence.mjs --check over
 *     the topic's draft seats, saved with 2>&1) when it is newer than every written batch's stage5-write-apply.txt
 *     and has an "OK: all N" line (N > 0) and no FAIL/ERROR (a fresh one with FAIL/ERROR fails the topic); otherwise
 *     every written batch's audit-output.txt must have that line and no FAIL/ERROR; no publish-report.json row of a written batch is a seat (value not 0)
 *     without a verified source, and a written batch's publish-report.json is not empty.
 * Shown, not gated: the blind check for own-words seats (the "Retired for `<key>`" line of the active ruling
 * stage5.own-words-hold, the source auto_yes.py reads; blind-check/result.md can be stale), seat rates, the
 * reader-settled bills, the sample's pools.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'csv-parse/sync';
import type { Item } from '../rulings/waiting.js';
import type { Snapshot, SnapshotTopic } from './db.js';

export type DecisionKind = 'keep' | 'change' | 'retire' | 'add';
export type Decision = { decision: DecisionKind; by: string; at: string; words: string; audit: unknown };
export type Ctx = { researchRoot: string; season: { id: string; number: number }; items: Item[]; ownWordsRuling: string };
export type Seat = { id: string; rung: string; quote: string; sources: string[]; name: string | null };
export type Summary = { id: string; pid: string; batch: string; text: string; name: string | null };
export type ReaderBill = { bill: string; table: string; answered: string; rung: unknown; quotes: string[]; quotesDir: string };
export type Unit = { unit: string; status: string };
export type Facts = {
  auditLine: string | null;
  seatRateBefore: string | null;
  seatRateNow: string | null;
  doesntFitShare: string | null;
  recommendation: string | null;
  noNewPeople: boolean;
  noNewPeopleWhy: string | null;
  earlyCheck: string;
  fullReport: boolean;
  blindCheck: 'passed' | 'hold still on';
  audit: string;
  readerBills: ReaderBill[];
  seats: Seat[];
  summaries: Summary[];
  units: Unit[];
  outcomes: Record<string, number>;
  review: Record<string, number>;
  held: number;
  roster: number | null;
  openItems: Item[];
};
export type TopicState = {
  key: string;
  topic_id: string | null;
  pin: string | null;
  decision: Decision | null;
  ready: boolean;
  reasons: string[];
  facts: Facts;
};
/**
 * `proposals` counts distinct proposal ids over every row: a run row lists the proposal files changed in its window, so
 * one proposal raised in one run and answered in another is in two rows. `chrisItems` is the spec §10 headline:
 * questions plus those proposals (Chris 2026-12-15, after the final review).
 */
export type ScorecardTotals = { rows: number; byTopic: Record<string, number>; questions: number; proposals: number; chrisItems: number; waits: number; weightedUnits: number; hours: number };
export type SeasonInput = Ctx & { snapshot: Snapshot; scorecard: string | null; problems?: string[] };
export type SeasonState = {
  input: SeasonInput;
  season: { id: string; number: number };
  topics: TopicState[];
  retired: { key: string; decision: Decision }[];
  outside: { key: string; decision: Decision }[];
  reasons: string[];
  items: Item[];
  scorecard: ScorecardTotals | null;
  ready: boolean;
};

const CHRIS = new Set(['Chris Andrews', 'Chris Cantrell']);
const KINDS = new Set(['keep', 'change', 'retire', 'add']);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const BAR = 0.2; // the early check's doesn't-fit bar: more than 1 in 5 (ruled 2026-10-22, STAGE5.md §5)
/** The saved output (stdout and stderr) of `audit-chair-evidence.mjs --check` over the topic's draft-season seats. When
 * present it is item 5's audit and replaces the per-batch audit-output.txt files (an early batch's output stays FAIL
 * after a later re-run fixed its rows, so the per-batch files over-report). */
export const AUDIT_CHECK = 'audit-check.txt';
const DESK_DIR = 'process-efficiency-2026-11'; // next_step.py's DESK_DIR: where NEXT.md reads STATE-QUEUE-<key>.md

const read = (p: string) => (existsSync(p) ? readFileSync(p, 'utf8') : null);
const dirs = (p: string) => (existsSync(p) ? readdirSync(p).filter((d) => statSync(join(p, d)).isDirectory()).sort() : []);
const files = (p: string) => (existsSync(p) ? readdirSync(p).filter((d) => statSync(join(p, d)).isFile()).sort() : []);
function readJson(p: string): any {
  const t = read(p);
  if (t === null) return undefined;
  try { return JSON.parse(t); } catch { return null; }
}

export const prepDir = (root: string, key: string) => join(root, `s3-prep-${key}`);
export const decisionPath = (root: string, key: string, n: number) => join(prepDir(root, key), `season-${n}-decision.json`);

/** The decision file, or a reason it does not count. */
export function readDecision(root: string, key: string, n: number): { decision: Decision | null; problem: string | null } {
  const p = decisionPath(root, key, n);
  const d = readJson(p);
  if (d === undefined) return { decision: null, problem: `no season-${n}-decision.json: the topic has no review decision (§9.0)` };
  if (!d || typeof d !== 'object') return { decision: null, problem: `season-${n}-decision.json does not read as JSON` };
  if (!KINDS.has(d.decision)) return { decision: null, problem: `season-${n}-decision.json: decision ${JSON.stringify(d.decision)} is not keep, change, retire or add` };
  const dec: Decision = { decision: d.decision, by: String(d.by ?? ''), at: String(d.at ?? ''), words: String(d.words ?? ''), audit: d.audit ?? null };
  if (!CHRIS.has(dec.by)) return { decision: dec, problem: `season-${n}-decision.json: the decision was not answered by Chris Andrews or Chris Cantrell` };
  if (!dec.words.trim()) return { decision: dec, problem: `season-${n}-decision.json: Chris's words are empty` };
  return { decision: dec, problem: null };
}

function auditRevision(audit: unknown): string | null {
  if (audit && typeof audit === 'object' && typeof (audit as any).revision_id === 'string') return (audit as any).revision_id.toLowerCase();
  const all = JSON.stringify(audit ?? '').match(new RegExp(UUID.source, 'gi')) ?? [];
  const uniq = [...new Set(all.map((u) => u.toLowerCase()))];
  return uniq.length === 1 ? uniq[0] : null;
}

function auditLine(audit: unknown): string | null {
  if (typeof audit === 'string') return audit;
  if (audit && typeof audit === 'object' && typeof (audit as any).line === 'string') return (audit as any).line;
  return null;
}

/** [{date, rev, file}] from every Stage 4 file's "APPLIED … <uuid>" header line ("NOT APPLIED" never counts). */
export function appliedRevisions(root: string, key: string) {
  const out: { date: string; rev: string; file: string }[] = [];
  const base = prepDir(root, key);
  for (const d of dirs(base).filter((x) => /^stage4/.test(x))) {
    for (const f of files(join(base, d)).filter((x) => x.endsWith('.sql'))) {
      for (const l of read(join(base, d, f))!.split('\n').slice(0, 60)) {
        if (!/^--.*\bAPPLIED\b/.test(l) || /\bNOT APPLIED\b/.test(l)) continue;
        const u = UUID.exec(l);
        if (!u) continue;
        out.push({ date: /\b(\d{4}-\d\d-\d\d)\b/.exec(l)?.[1] ?? '', rev: u[0].toLowerCase(), file: `${d}/${f}` });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.file.localeCompare(b.file));
}

/** [order, xx, stopped] from a STATE-QUEUE.md table (desk.py queue_rows). */
/** The queue's units, and whether its table header row (`| Order | State | xx | …`) is there; null when no file. */
export function queueUnits(root: string, key: string): { units: string[]; header: boolean } | null {
  for (const q of [join(prepDir(root, key), 'stage5', 'STATE-QUEUE.md'), join(root, DESK_DIR, `STATE-QUEUE-${key}.md`)]) {
    const t = read(q);
    if (t === null) continue;
    const out: string[] = [];
    let header = false;
    for (const line of t.split('\n')) {
      const c = line.split('|').map((x) => x.trim());
      if (c.length > 4 && /^order$/i.test(c[1]) && /^xx$/i.test(c[3])) header = true;
      if (c.length > 4 && /^[a-z]{2}$/.test(c[3]) && (/^\d+$/.test(c[1]) || c[1].includes('🛑')) && !out.includes(c[3])) out.push(c[3]);
    }
    return { units: out, header };
  }
  return null;
}

/** A file any of these names in a batch says its review rows were approved (desk.py, approve-batch.ts, older runs). */
const APPROVED = ['approve.txt', 'approve.log', 'review-apply.txt', 'readback-2.txt', 'readback-2.log', 'readback-approved.txt'];

type Batch = { name: string; dir: string; written: boolean; approved: boolean };

/** The write batches of THIS season (season.json id), in name order. */
function seasonBatches(stage5: string, seasonId: string): Batch[] {
  const w = join(stage5, 'write');
  return dirs(w).flatMap((name) => {
    const dir = join(w, name);
    const s = readJson(join(dir, 'season.json'));
    if (!s || s.id !== seasonId) return [];
    const written = /^outcomes:/m.test(read(join(dir, 'stage5-write-apply.txt')) ?? '');
    const approved = APPROVED.some((f) => existsSync(join(dir, f)));
    return [{ name, dir, written, approved }];
  });
}

const unitPrefixes = (xx: string) => (xx === 'us' ? ['us', 'federal'] : [xx]);
const ofUnit = (b: Batch, xx: string) => unitPrefixes(xx).some((p) => new RegExp(`^${p}-\\d`).test(b.name));

function earlyCheckPassed(stage5: string): { passed: boolean; detail: string } {
  const prof = readJson(join(stage5, 'topic-profile.json'));
  if (prof && prof.early_check_passed === true) return { passed: true, detail: 'topic-profile.json: early_check_passed is true' };
  const reps = files(stage5).filter((f) => /^early-check.*\.md$/.test(f))
    .map((f) => ({ f, t: read(join(stage5, f))!, m: statSync(join(stage5, f)).mtimeMs }))
    .sort((a, b) => a.m - b.m || a.f.localeCompare(b.f));
  if (!reps.length) return { passed: false, detail: 'no early-check report' };
  const v = (t: string) => (t.includes('**Continue.**') ? 'pass' : t.includes('**STOP') ? 'stop' : 'none');
  const passed = reps.filter((r) => v(r.t) === 'pass');
  const newest = reps[reps.length - 1];
  if (passed.length && v(newest.t) !== 'stop') return { passed: true, detail: `${passed[passed.length - 1].f} says Continue; the newest report (${newest.f}) is no STOP` };
  return { passed: false, detail: passed.length ? `the newest report (${newest.f}) says STOP` : 'no early-check report says Continue' };
}

function readerBills(stage5: string): ReaderBill[] {
  const out: ReaderBill[] = [];
  for (const f of files(stage5).filter((x) => /^bill-table-[a-z]{2}(-[a-z0-9]+)?\.json$/.test(x) && !/\.part|\.agent/.test(x))) {
    const t = readJson(join(stage5, f));
    const bills = t && typeof t === 'object' ? t.bills : null;
    if (!bills || typeof bills !== 'object') continue;
    for (const [bill, r] of Object.entries<any>(bills)) {
      if (!r || r.settled_by !== 'readers') continue;
      const dir = typeof r.quotes === 'string' ? r.quotes : '';
      const quotes = [1, 2].map((n) => {
        const a = dir ? readJson(join(dir, `reader-${n}.json`)) : undefined;
        return a && typeof a.quote === 'string' ? a.quote : `(reader-${n}.json not readable)`;
      });
      out.push({ bill, table: f, answered: String(r.answered ?? ''), rung: r.rung ?? null, quotes, quotesDir: dir });
    }
  }
  return out.sort((a, b) => a.bill.localeCompare(b.bill));
}

/** politician id → name, from files under the research root only (the batches' politicians.json, the roster). */
function names(stage5: string): Map<string, string> {
  const m = new Map<string, string>();
  const roster = read(join(stage5, 'roster.tsv'));
  if (roster) {
    const [h, ...rows] = roster.split('\n');
    const cols = h.split('\t');
    const pi = cols.indexOf('politician_id'), ni = cols.indexOf('full_name');
    if (pi >= 0 && ni >= 0) for (const r of rows) { const c = r.split('\t'); if (c[pi] && c[ni]) m.set(c[pi], c[ni]); }
  }
  for (const b of dirs(join(stage5, 'write'))) {
    const p = readJson(join(stage5, 'write', b, 'politicians.json'));
    if (Array.isArray(p)) for (const x of p) if (x && x.politician_id && x.full_name) m.set(String(x.politician_id), String(x.full_name));
  }
  return m;
}

/** politician id → source links, from this season's batches' research.csv (names matched through politicians.json). */
function sourceLinks(batches: Batch[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const b of batches) {
    const pol = readJson(join(b.dir, 'politicians.json'));
    const csv = read(join(b.dir, 'research.csv'));
    if (!Array.isArray(pol) || csv === null) continue;
    const id = new Map<string, string>(pol.filter((x: any) => x && x.full_name).map((x: any) => [String(x.full_name), String(x.politician_id)]));
    let rows: Record<string, string>[];
    try { rows = parse(csv, { columns: true, skip_empty_lines: true, relax_column_count: true }); } catch { continue; }
    for (const r of rows) {
      const pid = id.get(r.full_name);
      if (!pid) continue;
      out.set(pid, Object.keys(r).filter((k) => /^source_url_\d+$/.test(k)).map((k) => r[k]).filter(Boolean));
    }
  }
  return out;
}

function seats(stage5: string, seasonId: string, nm: Map<string, string>, links: Map<string, string[]>): Seat[] {
  const d = join(stage5, 'codes');
  return files(d).filter((f) => f.endsWith('.json')).flatMap((f) => {
    const c = readJson(join(d, f));
    if (!c || c.outcome !== 'seated' || c.season_id !== seasonId) return [];
    const id = String(c.politician_id);
    return [{ id, rung: String(c.value ?? ''), quote: String(c.reasoning ?? ''), sources: links.get(id) ?? [], name: nm.get(id) ?? null }];
  });
}

/** Summaries with two passing Claude checks on their exact text (auto_yes.py two-claude-checks), every batch. */
function checkedSummaries(stage5: string, nm: Map<string, string>): Summary[] {
  const root = join(stage5, 'summaries');
  const out: Summary[] = [];
  for (const b of dirs(root)) {
    const jl = read(join(root, b, 'summaries.jsonl'));
    if (jl === null) continue;
    const pass = new Map<string, Set<string>>();
    const cdir = join(root, b, 'claude-checks');
    for (const f of files(cdir).filter((x) => x.endsWith('.json'))) {
      const v = readJson(join(cdir, f));
      const list = Array.isArray(v) ? v : v ? [v] : [];
      list.forEach((c: any, i: number) => {
        if (!c || c.family !== 'claude') return;
        const ok = c.verdict === 'pass' && (c.sentences ?? []).every((s: any) => s?.verdict !== 'fail');
        if (!ok) return;
        const who = c.checker || `claude-subagent:${f.slice(0, -5)}${list.length > 1 ? `#${i + 1}` : ''}`;
        const k = `${c.politician_id}|${c.text_sha256}`;
        pass.set(k, (pass.get(k) ?? new Set()).add(who));
      });
    }
    for (const l of jl.split('\n')) {
      if (!l.trim()) continue;
      let r: any;
      try { r = JSON.parse(l); } catch { continue; }
      if (!r?.politician_id || typeof r.text !== 'string') continue;
      const sha = r.sha256 ?? createHash('sha256').update(r.text).digest('hex');
      if ((pass.get(`${r.politician_id}|${sha}`)?.size ?? 0) < 2) continue;
      out.push({ id: `${b}/${r.politician_id}`, pid: String(r.politician_id), batch: b, text: r.text, name: nm.get(String(r.politician_id)) ?? null });
    }
  }
  return out;
}

function ownWordsRetired(rulingPath: string, key: string): boolean {
  const t = read(rulingPath);
  if (!t) return false;
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(t);
  if (!fm || !/^status:\s*active\s*$/m.test(fm[1])) return false;
  return t.includes(`**Retired for \`${key}\`**`);
}

function totalRate(diag: string | null): string | null {
  if (!diag) return null;
  const row = diag.split('\n').find((l) => /^\|\s*\*\*total\*\*\s*\|/.test(l));
  if (!row) return null;
  const c = row.split('|').map((x) => x.replace(/\*/g, '').trim());
  return c[4] || null;
}

/** The full report's plain recommendation line (STAGE5.md §6), e.g. "**Recommendation:** ship the rungs as they are". */
export function recommendationOf(report: string | null): string | null {
  const m = report ? /^[\s>*-]*\**Recommendation\**\s*:?\s*\**\s*(.+)$/im.exec(report) : null;
  return m ? m[1].replace(/\*+$/, '').trim() || null : null;
}

/** An audit-chair-evidence.mjs output passes: an "OK: all N" line with N > 0, and no line with FAIL or ERROR anywhere. */
export const auditFails = (a: string) => /FAIL|ERROR/.test(a);
export const auditOk = (a: string | null) => a !== null && Number(/OK: all (\d+)/.exec(a)?.[1] ?? '0') > 0 && !auditFails(a);

/** How many pending review rows the open row-held items of a topic account for. */
function rowHeldCover(items: Item[]): number {
  return items.filter((i) => i.kind === 'row-held').reduce((n, i) => {
    if (i.people.length) return n + i.people.length;
    const m = /(\d+) more pending/.exec(i.what);
    return n + (m ? Number(m[1]) : 1);
  }, 0);
}

export function topicReadiness(snap: SnapshotTopic | { key: string; topic_id?: string; revision_id?: string; outcomes?: Record<string, number>; review?: Record<string, number> }, ctx: Ctx): TopicState {
  const { key } = snap;
  const root = ctx.researchRoot;
  const stage5 = join(prepDir(root, key), 'stage5');
  const pin = snap.revision_id ? snap.revision_id.toLowerCase() : null;
  const reasons: string[] = [];
  const own = ctx.items.filter((i) => i.topic === key || i.topic === 'all');
  const mine = ctx.items.filter((i) => i.topic === key);
  const batches = seasonBatches(stage5, ctx.season.id);
  const nm = names(stage5);
  const report = read(join(stage5, 'report.md'));
  const df = report ? /Doesn't fit is (\d+) of (\d+) people with on-topic evidence \(([\d.]+%)\)/.exec(report) : null;
  const ec = earlyCheckPassed(stage5);
  const rosterText = read(join(stage5, 'roster.tsv'));
  const facts: Facts = {
    auditLine: null,
    seatRateBefore: totalRate(read(join(prepDir(root, key), 'stage0a', 'diagnosis.md'))),
    seatRateNow: report ? /Seat rate: ([\d.]+%) of everyone researched/.exec(report)?.[1] ?? null : null,
    doesntFitShare: df ? df[3] : null,
    recommendation: recommendationOf(report),
    noNewPeople: false,
    noNewPeopleWhy: null,
    earlyCheck: ec.detail,
    fullReport: report !== null,
    blindCheck: ownWordsRetired(ctx.ownWordsRuling, key) ? 'passed' : 'hold still on',
    audit: '',
    readerBills: readerBills(stage5),
    seats: seats(stage5, ctx.season.id, nm, sourceLinks(batches)),
    summaries: checkedSummaries(stage5, nm),
    units: [],
    outcomes: (snap as SnapshotTopic).outcomes ?? {},
    review: (snap as SnapshotTopic).review ?? {},
    held: new Set(mine.flatMap((i) => i.people)).size,
    roster: rosterText === null ? null : rosterText.split('\n').filter((l) => l.trim()).length - 1,
    openItems: own,
  };
  const state: TopicState = { key, topic_id: (snap as SnapshotTopic).topic_id ?? null, pin, decision: null, ready: false, reasons, facts };

  // 0. the review decision
  const { decision, problem } = readDecision(root, key, ctx.season.number);
  state.decision = decision;
  facts.auditLine = decision ? auditLine(decision.audit) : null;
  if (problem) reasons.push(`0. ${problem}`);
  if (decision?.decision === 'retire') {
    reasons.push('0. retired by Chris, but still pinned in the draft season');
    return state;
  }
  const kind = problem ? null : decision?.decision ?? null;

  // 1. the pin
  if (kind === 'keep') {
    const want = auditRevision(decision!.audit);
    if (!want) reasons.push('1. keep: the decision\'s audit names no revision id, so the pin cannot be compared with the one the audit measured');
    else if (want !== pin) reasons.push(`1. keep: the draft season pins ${pin}, not ${want}, the revision the audit measured`);
  } else if (kind === 'change' || kind === 'add') {
    const ap = appliedRevisions(root, key);
    const newest = ap[ap.length - 1];
    if (!newest) reasons.push(`1. ${kind}: no Stage 4 file records an APPLIED revision`);
    else if (newest.rev !== pin) reasons.push(`1. ${kind}: the draft season pins ${pin}, not ${newest.rev}, the revision ${newest.file} records as applied`);
  }

  // 2. every queue unit written and approved, or held by an item that blocks nothing
  const q = queueUnits(root, key);
  const units = q && q.header ? q.units : null;
  const total = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  // "No new people" (a kept topic skips items 2, 3 and the audit) only when every sign agrees: the queue file parses
  // with its header and lists no unit, no batch of this season is written, and the draft season holds no outcome and
  // no review row for the topic. Anything else is a normal kept topic.
  const noNewPeople = kind === 'keep' && units !== null && units.length === 0 && !batches.some((b) => b.written)
    && total(facts.outcomes) === 0 && total(facts.review) === 0;
  facts.noNewPeople = noNewPeople;
  if (noNewPeople) facts.noNewPeopleWhy = `the queue file has its header and no unit, no batch of this season is written, and the draft season holds 0 outcomes and 0 review rows; roster ${facts.roster ?? 'not on file'}`;
  if (q === null) reasons.push('2. no Stage 5 queue (stage5/STATE-QUEUE.md)');
  else if (!q.header) reasons.push('2. the Stage 5 queue file does not parse: no `| Order | State | xx |` header row');
  else if (!q.units.length && !noNewPeople) reasons.push('2. the Stage 5 queue lists no unit' + (kind === 'keep' ? ', but the topic has written batches or draft-season rows, so it is not "no new people"' : ''));
  for (const xx of units ?? []) {
    const bs = batches.filter((b) => ofUnit(b, xx));
    const written = bs.filter((b) => b.written);
    const noFile = written.filter((b) => !b.approved);
    const holder = mine.find((i) => (i.unit ?? '').toLowerCase() === xx && i.blocks === 'none');
    let status: string;
    let why: string | null = null;
    if (!written.length) { status = 'not written'; why = `${xx}: no batch written in this season`; }
    else status = `written (${written.map((b) => b.name).join(', ')})` + (noFile.length ? `; no approval file in ${noFile.map((b) => b.name).join(', ')} (item 5 reads approval from the review rows)` : '; approved');
    if (why && holder) { status += `; held by ${holder.id} (blocks nothing)`; why = null; }
    facts.units.push({ unit: xx, status });
    if (why) reasons.push(`2. ${why}`);
  }

  // 3. early check and full report (change/add); the new-people share (keep)
  if (kind === 'change' || kind === 'add') {
    if (!ec.passed) reasons.push(`3. ${kind}: the early check has not passed (${ec.detail})`);
    if (!report) reasons.push(`3. ${kind}: the full report (stage5/report.md) is not written`);
  } else if (kind === 'keep' && !noNewPeople) {
    if (!df) reasons.push('3. keep: stage5/report.md gives no doesn\'t-fit share for the new-people run');
    else if (Number(df[1]) / Math.max(1, Number(df[2])) > BAR) {
      const item = mine.find((i) => i.kind === 'decision');
      reasons.push(`3. keep: the new-people run's doesn't-fit share, ${df[3]}, is over the early check's bar (1 in 5): the decision reopens` +
        (item ? ` (${item.id})` : ' (no decision item is filed yet)'));
    }
  }

  // 4. no open blocking item
  for (const i of own.filter((x) => x.blocks !== 'none')) reasons.push(`4. open item ${i.id} blocks ${i.blocks}`);

  // 5. review rows, audit, verified sources
  const pending = facts.review.pending ?? 0;
  const cover = rowHeldCover(mine);
  if (pending > cover) reasons.push(`5. ${pending} pending review row(s) in the draft season, and ${cover} row-held item(s) explain them`);
  const written = batches.filter((x) => x.written);
  const wholePath = join(stage5, AUDIT_CHECK);
  const whole = read(wholePath);
  // accepted only when newer than every written batch's write output (a later write makes it stale)
  const fresh = whole !== null && written.every((b) => statSync(wholePath).mtimeMs > statSync(join(b.dir, 'stage5-write-apply.txt')).mtimeMs);
  let perBatch = true;
  if (noNewPeople) { facts.audit = 'no new people (queue empty): no audit owed'; perBatch = false; }
  else if (whole !== null && fresh && auditFails(whole)) {
    facts.audit = `${AUDIT_CHECK}: FAILS`;
    reasons.push(`5. stage5/${AUDIT_CHECK} has a FAIL or ERROR line (audit-chair-evidence.mjs --check)`);
    perBatch = false;
  } else if (whole !== null && fresh && auditOk(whole)) { facts.audit = `${AUDIT_CHECK}: passes (newer than every write)`; perBatch = false; }
  else facts.audit = whole === null ? `no ${AUDIT_CHECK}: each written batch's audit-output.txt read instead`
    : `${AUDIT_CHECK} is ${fresh ? 'without an "OK: all N" line' : 'older than a write'}: each written batch's audit-output.txt read instead`;
  for (const b of written) {
    const a = read(join(b.dir, 'audit-output.txt'));
    if (perBatch && !auditOk(a)) reasons.push(`5. ${b.name}: audit-output.txt ${a === null ? 'is missing' : 'has no "OK: all N" line (N > 0), or a FAIL or ERROR line'} (audit-chair-evidence.mjs)`);
    const pr = readJson(join(b.dir, 'publish-report.json'));
    if (!Array.isArray(pr)) { reasons.push(`5. ${b.name}: publish-report.json is missing or not a list`); continue; }
    // a written batch wrote people, so its report has rows: an empty list read nothing (final review 2026-12-15)
    if (!pr.length) { reasons.push(`5. ${b.name}: publish-report.json is an empty list: the batch is written, so the verifier's report examined no row`); continue; }
    const bare = pr.filter((r: any) => r && r.value != null && Number(r.value) !== 0 && !(Array.isArray(r.verified_sources) && r.verified_sources.length));
    if (bare.length) reasons.push(`5. ${b.name}: ${bare.length} seat(s) in publish-report.json without a verified source`);
  }

  state.ready = reasons.length === 0;
  return state;
}

export function readScorecard(path: string | null): ScorecardTotals | null {
  const t = path ? read(path) : null;
  if (t === null) return null;
  const [h, ...rows] = t.split('\n').filter((l) => l.trim());
  const cols = h.split('\t');
  const at = (r: string[], c: string) => r[cols.indexOf(c)] ?? '';
  const num = (v: string) => (v && !Number.isNaN(Number(v)) ? Number(v) : 0);
  const s: ScorecardTotals = { rows: 0, byTopic: {}, questions: 0, proposals: 0, chrisItems: 0, waits: 0, weightedUnits: 0, hours: 0 };
  const proposalIds = new Set<string>();
  for (const l of rows) {
    const r = l.split('\t');
    s.rows++;
    const topic = at(r, 'topic');
    s.byTopic[topic] = (s.byTopic[topic] ?? 0) + 1;
    s.questions += num(at(r, 'questions'));
    for (const id of at(r, 'proposal_ids').split(',')) if (id.trim()) proposalIds.add(id.trim());
    s.waits += num(at(r, 'waits_5min'));
    s.weightedUnits += num(at(r, 'weighted_units'));
    s.hours += num(at(r, 'hours'));
  }
  s.proposals = proposalIds.size;
  s.chrisItems = s.questions + s.proposals;
  return s;
}

export function evaluateSeason(input: SeasonInput): SeasonState {
  const ctx: Ctx = input;
  const pinned = new Set(input.snapshot.topics.map((t) => t.key));
  const topics = input.snapshot.topics.map((t) => topicReadiness(t, ctx));
  const retired: SeasonState['retired'] = [];
  const outside: SeasonState['outside'] = [];
  const root = input.researchRoot;
  const prep = existsSync(root) ? readdirSync(root).filter((d) => d.startsWith('s3-prep-')).map((d) => d.slice('s3-prep-'.length)).sort() : [];
  for (const key of prep.filter((k) => !pinned.has(k))) {
    const { decision } = readDecision(root, key, input.season.number);
    if (!decision) continue; // an old research folder with no decision for this season: not in it
    (decision.decision === 'retire' ? retired : outside).push({ key, decision });
  }
  const reasons: string[] = [];
  for (const p of input.problems ?? []) reasons.push(`the list cannot be read: ${p}`);
  if (!topics.length) reasons.push('the draft season pins no topic');
  const scorecard = readScorecard(input.scorecard);
  if (!scorecard) reasons.push(`no scorecard (${input.scorecard ?? 'none given'}): the season needs a row for every run`);
  else for (const t of topics) if (!scorecard.byTopic[t.key]) reasons.push(`the scorecard has no row for ${t.key}`);
  return {
    input,
    season: input.season,
    topics,
    retired,
    outside,
    reasons,
    items: input.items,
    scorecard,
    ready: !reasons.length && topics.every((t) => t.ready),
  };
}
