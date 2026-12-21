/**
 * ladder-health.ts — Stage 5 ladder health, after EVERY batch (STAGE5.md §5a). No database, no model.
 *
 *   npx tsx scripts/stage5/ladder-health.ts --profile <abs stage5>/topic-profile.json --batch <label>
 *        [--units federal,state:xx,…] [--themes <abs themes.json>] [--store <abs store>] [--append] [--file]
 *        [--batch-units state:xx] [--date YYYY-MM-DD] [--print-people]
 *   npx tsx scripts/stage5/ladder-health.ts --profile <…> --backfill [--append]
 *
 * Reads the roster, every code, every `bill-table-<xx>.json` in the stage5 folder (not .part/.agent/.bak copies),
 * the source store's findings and instruments, and `one-person-cases.tsv` when there is one. It measures, over the
 * units named (default: every unit with a code):
 *   a. unplaced — the early check's measure and bar (stage5Report.summarise / earlyCheck), unchanged;
 *   b. conflicts — people with counted Yes acts on both sides of the profile's `sides` (hard / adjacent pairs, the
 *      bill pair behind each), and seats against a one-sided record;
 *   c. nuance drift — per table: null rows, their `why` themes, flags, per-vote splits; and the share of Yes acts that
 *      land on a null row;
 *   d. the trend — `--append` adds one dated row to `<stage5>/ladder-health.tsv`.
 * `--batch-units` also judges the batch's own units alone (scope `batch`, proposals only; 30 people with evidence and 5
 * people per count at least), so one state where the ladder fails is not diluted by the states before it.
 * Writes `<stage5>/ladder-health/<date>-<batch>.md` (the report) and `…-people.tsv` (EVERY person scanned, with the
 * verdict and the reason; ids only). `--file`: when a bar is crossed, it writes `…-proposal.md` (SKILL.md "How to ask
 * for a ruling") and adds a `decision` item to the topic's waiting list (waiting.py); the item blocks the topic only
 * when a RULED bar is crossed (the early-check rule), else `blocks none` until Chris rules the proposed bars.
 * `--backfill` orders the units by their first code's date and writes one cumulative row per unit (the trend so far);
 * with --append it refuses to touch an existing ladder-health.tsv.
 *
 * Exit 0 = healthy; 3 = some codes failed their check; 4 = a ruled bar (stop, as the early check); 5 = a proposed bar
 * only (proposal filed with --file; coding goes on); 1 = bad input.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliFlagError, flag as readFlag, hasFlag } from '../lib/cliEnv.js';
import { PersonFindingsSchema, storePaths } from '../lib/sourceStore.js';
import { checkCode, Stage5CodeSchema, type Stage5Code } from '../lib/stage5Code.js';
import { parseRosterTsv, type RosterRow } from '../lib/stage5Roster.js';
import { parseUnit } from '../lib/stage5Find.js';
import { APART_CLASSES, summarise, ThemesSchema, type Themes } from '../lib/stage5Report.js';
import { CASES_FILE, readHolds } from '../lib/stage5OnePerson.js';
import type { RuleBill, RuleBillRow } from '../lib/stage5RecordRule.js';
import { instrumentIndex } from './coder-io.js';
import {
  BARS, barsCrossed, firstGapShare, HEALTH_COLUMNS, healthExit, healthRow, judgePerson, parseSides, personActs, rowTsv,
  tableDrift, innerRungs, GAP_THEMES, offQuestionFrom, type BarHit, type HealthFinding, type Measure, type PersonLine, type TableDrift,
} from '../lib/stage5LadderHealth.js';

const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const flag = (n: string) => readFlag(process.argv, n);
const abs = (n: string, p: string | undefined) => {
  if (p && !isAbsolute(p)) throw new CliFlagError(`${n} must be an absolute path: ${p}`);
  return p;
};

type Row = RuleBillRow & { why?: string; settled_by?: string };
const unitOf = (r: RosterRow) => (r.level === 'federal' ? 'federal' : `${r.level}:${(r.state ?? '').toLowerCase()}`);
const TABLE = /^bill-table-([a-z]{2})\.json$/;

interface Loaded {
  topic: string; research: string; stage5: string; sides: ReturnType<typeof parseSides>; season: number;
  roster: RosterRow[]; codes: Map<string, Stage5Code>; failed: Map<string, string>; tables: Map<string, Record<string, Row>>;
  merged: Record<string, Row>; findings: (pid: string) => HealthFinding[]; bill: (id: string) => RuleBill | undefined;
  holds: Map<string, string[]>; codedAt: Map<string, string>; extraOff?: RegExp;
}

function load(profileFile: string, store: string): Loaded {
  const profile = JSON.parse(readFileSync(profileFile, 'utf8'));
  const topic: string = profile.topic_key; const stage5: string = profile.stage5 ?? dirname(profileFile);
  const research: string = profile.research ?? dirname(stage5);
  if (!profile.sides) throw new CliFlagError(`${profileFile}: no "sides" (e.g. "1,2,3/4,5"): the conflict measure reads the ladder's two sides from it`);
  const sides = parseSides(profile.sides);
  const config = JSON.parse(readFileSync(join(stage5, 'coder-config.json'), 'utf8'));
  const roster = parseRosterTsv(readFileSync(join(stage5, 'roster.tsv'), 'utf8'));
  const onRoster = new Set(roster.map((r) => r.politician_id));
  const pf = new Map<string, ReturnType<typeof readPf>>();
  const personFile = (pid: string) => { if (!pf.has(pid)) pf.set(pid, readPf(store, pid)); return pf.get(pid)!; };
  const findingsRaw = (pid: string) => personFile(pid).findings as HealthFinding[];
  const codes = new Map<string, Stage5Code>(); const failed = new Map<string, string>(); const codedAt = new Map<string, string>();
  const dir = join(stage5, 'codes');
  for (const name of existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.json')).sort() : []) {
    const parsed = Stage5CodeSchema.safeParse(JSON.parse(readFileSync(join(dir, name), 'utf8')));
    if (!parsed.success) { failed.set(name.slice(0, -5), 'schema'); continue; }
    const c = parsed.data;
    if (c.topic_key !== topic || !onRoster.has(c.politician_id) || name !== `${c.politician_id}.json`) continue;
    const real = checkCode(c, personFile(c.politician_id));
    if (real.length) { failed.set(c.politician_id, real.join('; ')); continue; }
    codes.set(c.politician_id, c); codedAt.set(c.politician_id, c.coded_at);
  }
  const tables = new Map<string, Record<string, Row>>(); const merged: Record<string, Row> = {};
  for (const name of readdirSync(stage5).filter((n) => TABLE.test(n)).sort()) {
    const t = JSON.parse(readFileSync(join(stage5, name), 'utf8'));
    if (t.topic_key && t.topic_key !== topic) throw new CliFlagError(`${name}: topic_key ${t.topic_key}, not ${topic}`);
    tables.set(TABLE.exec(name)![1], t.bills);
    for (const [id, row] of Object.entries(t.bills as Record<string, Row>)) {
      if (merged[id] && JSON.stringify(merged[id].rung) !== JSON.stringify(row.rung)) throw new CliFlagError(`${id}: two tables give it different rungs`);
      merged[id] = row;
    }
  }
  const index = instrumentIndex(store); const billCache = new Map<string, RuleBill | undefined>();
  const bill = (id: string) => {
    if (!billCache.has(id)) {
      const rel = index.get(id);
      if (!rel) billCache.set(id, undefined);
      else {
        const j = JSON.parse(readFileSync(join(store, 'instruments', rel), 'utf8'));
        billCache.set(id, { inStore: true, multi: (j.single_subject ?? []).some((s: { season: number; verdict: string }) => s.season === config.season && s.verdict === 'multi'), tallies: (j.votes ?? []).map((v: { yes: number; no: number }) => ({ yes: v.yes, no: v.no })) });
      }
    }
    return billCache.get(id);
  };
  const cases = join(stage5, CASES_FILE);
  const holds = existsSync(cases) ? readHolds(cases) : new Map<string, string[]>();
  return { topic, research, stage5, sides, season: config.season, roster, codes, failed, tables, merged, findings: findingsRaw, bill, holds, codedAt, extraOff: offQuestionFrom(profile.triage?.no_rung_kinds) };
}

function readPf(store: string, pid: string) {
  const f = storePaths(store).findings(pid);
  return existsSync(f) ? PersonFindingsSchema.parse(JSON.parse(readFileSync(f, 'utf8'))) : { politician_id: pid, findings: [], searches: [] };
}

interface Run { m: Measure; lines: (PersonLine & { conflict: ReturnType<typeof judgePerson>['conflict'] })[]; perUnit: Map<string, Record<string, number>>; gapBills: Map<string, number> }

function measure(L: Loaded, units: Set<string> | null, themes?: Themes): Run {
  const roster = L.roster.filter((r) => !units || units.has(unitOf(r)));
  const codes = roster.map((r) => L.codes.get(r.politician_id)).filter((c): c is Stage5Code => !!c);
  const summary = summarise(roster, codes, themes);
  const lines: Run['lines'] = []; const perUnit = new Map<string, Record<string, number>>(); const gapBills = new Map<string, number>();
  let yesCounted = 0, yesOnNull = 0, yesOnGap = 0, gapOnly = 0, gapOnlyUnplaced = 0, hard = 0, adj = 0, against = 0, cUnplaced = 0, held = 0, waitingConflicts = 0;
  const tabled = new Map<string, number>(); const untabled = new Map<string, number>(); const unitsSeen = new Set<string>();
  for (const r of roster) {
    const u = unitOf(r); const pid = r.politician_id; const code = L.codes.get(pid);
    const acts = personActs(L.findings(pid), L.topic, L.merged, L.bill, L.extraOff);
    const j = judgePerson(pid, u, code, acts, L.sides, L.holds.get(pid), APART_CLASSES, L.failed.has(pid));
    if (j.verdict === 'not-coded' && !acts.counted.length && !acts.onNull.length) continue; // not reached yet: not scanned
    unitsSeen.add(u);
    lines.push(j);
    const pu = perUnit.get(u) ?? {}; perUnit.set(u, pu);
    pu[j.verdict] = (pu[j.verdict] ?? 0) + 1;
    yesCounted += acts.counted.length; yesOnNull += acts.onNull.length;
    pu.yes = (pu.yes ?? 0) + acts.counted.length; pu.yesNull = (pu.yesNull ?? 0) + acts.onNull.length;
    tabled.set(u, (tabled.get(u) ?? 0) + acts.counted.length + acts.onNull.length + acts.gated);
    untabled.set(u, (untabled.get(u) ?? 0) + acts.untabled.length);
    // A conflict counts toward the share only for a person the summary counts (a code that passed) or a held person;
    // one with acts and no code yet is waiting, reported apart.
    // The share's numerator stays inside its denominator: a nay-only or gate doesn't-fit is outside both (early-check rule).
    const apart = code?.outcome === 'doesnt-fit' && !!code.blank_class && APART_CLASSES.has(code.blank_class);
    const counts = ((!!code && !L.failed.has(pid)) || (!!L.holds.get(pid)?.length && !code)) && !apart;
    if (j.conflict && !counts && !apart) waitingConflicts++;
    if (j.conflict && counts) { if (j.conflict.kind === 'hard') hard++; else adj++; if (code?.outcome !== 'seated') cUnplaced++; }
    const gap = acts.onNull.filter((a) => GAP_THEMES.has(a.theme)).length;
    yesOnGap += gap;
    if (counts && !acts.counted.length && gap) {
      gapOnly++; if (code?.outcome !== 'seated') gapOnlyUnplaced++;
      for (const k of new Set(acts.onNull.filter((a) => GAP_THEMES.has(a.theme)).map((a) => `${a.bill} (${a.theme})`))) gapBills.set(k, (gapBills.get(k) ?? 0) + 1);
    }
    pu.gapOnly = (pu.gapOnly ?? 0) + (counts && !acts.counted.length && gap ? 1 : 0);
    if (j.verdict === 'seat-vs-record') against++;
    if (L.holds.get(pid)?.length && !code) held++;
  }
  const blindUnits = [...unitsSeen].filter((u) => !(tabled.get(u) ?? 0) && (untabled.get(u) ?? 0) > 0).sort();
  const tableKeys = new Set([...unitsSeen].map((u) => (u === 'federal' ? 'us' : u.split(':')[1])));
  const drift: TableDrift[] = [...L.tables].filter(([k]) => !units || tableKeys.has(k)).map(([k, t]) => tableDrift(k, t, L.extraOff));
  return {
    m: { summary, scanned: lines.length, coded: codes.length, held, conflictHard: hard, conflictAdjacent: adj, conflictUnplaced: cUnplaced, conflictWaiting: waitingConflicts, seatVsRecord: against, yesCounted, yesOnNull, yesOnGap, gapOnly, gapOnlyUnplaced, blindUnits, drift },
    lines, perUnit, gapBills,
  };
}

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');

function report(L: Loaded, batch: string, unitsLabel: string, run: Run, hits: BarHit[], date: string): string {
  const { m } = run; const s = m.summary; const ev = s.withEvidence; const [i0, i1] = innerRungs(L.sides);
  const conflicts = run.lines.filter((l) => l.conflict);
  const pairCount = new Map<string, { n: number; kind: string }>();
  for (const l of conflicts) for (const p of l.conflict!.pairs) {
    const k = `${p.a.bill} r${p.a.rung} × ${p.b.bill} r${p.b.rung}`;
    const e = pairCount.get(k) ?? { n: 0, kind: p.kind }; e.n++; pairCount.set(k, e);
  }
  const billCount = new Map<string, number>();
  for (const l of conflicts) for (const k of new Set(l.conflict!.pairs.flatMap((p) => [`${p.a.bill} r${p.a.rung}`, `${p.b.bill} r${p.b.rung}`]))) billCount.set(k, (billCount.get(k) ?? 0) + 1);
  const outcomeOf = new Map<string, number>();
  for (const l of conflicts) outcomeOf.set(l.outcome, (outcomeOf.get(l.outcome) ?? 0) + 1);
  const out = [
    `# Ladder health — ${L.topic} — ${batch} (${date})`, '',
    `Units: ${unitsLabel}. Sides from the profile: ${L.sides[0].join(',')} | ${L.sides[1].join(',')} (inner rungs ${i0} and ${i1}).`, '',
    hits.length ? `**BARS CROSSED:** ${hits.map((h) => `${h.scope === 'batch' ? 'batch ' : ''}${h.bar}${h.ruled ? ' (ruled)' : ' (proposed)'}: ${h.detail}`).join('; ')}.` : '**No bar crossed.**', '',
    '## a. Unplaced (the early check, unchanged)', '',
    `Doesn't fit ${s.barDoesntFit} of ${ev} people with on-topic evidence (${pct(s.barDoesntFit, ev)}); bar 1 in 5 (ruled). Reported apart (nay-only, gate): ${s.overall.doesntFit - s.barDoesntFit}. Held, no code (one-person cases): ${m.held}. Codes that failed checkCode (not counted): ${[...run.lines].filter((l) => l.verdict === 'code-failed').length}.`,
    `Seated ${s.overall.seated}, doesn't fit ${s.overall.doesntFit}, no stance ${s.overall.noStance}. Seats per rung: ${Object.entries(s.perRung).sort().map(([r, n]) => `${r}: ${n}`).join(' · ') || 'none'}.`,
    `Starter tags (a cheap theme signal; the theme bar needs a theme pass): ${Object.entries(s.tags).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n} (${pct(n, ev)})`).join(' · ') || 'none'}.`,
    s.themes.length ? `Themes: ${s.themes.map((t) => `${t.name} ${t.count} (${pct(t.count, ev)})`).join(' · ')}.` : 'No theme file given: the theme bar was not measured.', '',
    '## b. Conflicting rung evidence', '',
    `People with counted Yes acts on both sides: ${m.conflictHard + m.conflictAdjacent} of ${ev} (${pct(m.conflictHard + m.conflictAdjacent, ev)}) — hard ${m.conflictHard}, adjacent (${i0}×${i1} only) ${m.conflictAdjacent}. Unresolved (the code leaves them unseated): ${m.conflictUnplaced} (${pct(m.conflictUnplaced, ev)}); reconciled by the code (seated, under a topic ruling or the coder's reading): ${m.conflictHard + m.conflictAdjacent - m.conflictUnplaced}. Waiting for a code (not in the share): ${m.conflictWaiting}. Proposed bars: all both-sides 1 in 20, unresolved 1 in 50.`,
    `Their codes: ${[...outcomeOf].sort((a, b) => b[1] - a[1]).map(([o, n]) => `${o} ${n}`).join(' · ') || 'none'}.`,
    `Seated against a one-sided record (own words or the coder over the record): ${m.seatVsRecord}.`,
    `Units with Yes acts but no bill table (blind to conflicts and drift): ${m.blindUnits.join(', ') || 'none'}.`, '',
    'Bills behind the conflicts (people in a both-sides record with a Yes on the bill, most first):', '',
    ...[...billCount].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `- ${k} — ${n}`), '',
    'Bill pairs behind the conflicts (people per pair, most first; every pair per person is in the people file):', '',
    ...[...pairCount].sort((a, b) => b[1].n - a[1].n).slice(0, 15).map(([k, v]) => `- ${k} — ${v.n} (${v.kind})`),
    pairCount.size > 15 ? `- … ${pairCount.size - 15} more pairs` : '', '',
    '## c. Nuance drift (bill tables)', '',
    `Yes acts on null rows: ${m.yesOnNull} of ${m.yesCounted + m.yesOnNull} (${pct(m.yesOnNull, m.yesCounted + m.yesOnNull)}); on ladder-gap rows (two-way, direction only, unthemed 'other'): ${m.yesOnGap} (${pct(m.yesOnGap, m.yesCounted + m.yesOnNull)}). Off-question, restated and broad-bill rows are null by design and say nothing about the rungs. The themes are keyword buckets over each row's why (plus the profile's no-rung kinds): a growing 'other' is the cue to read the rows.`,
    `People whose only counted-or-null Yes acts are on ladder-gap rows (no rung act at all): ${m.gapOnly} of ${ev} (${pct(m.gapOnly, ev)}), ${m.gapOnlyUnplaced} of them not seated. Proposed bars: 1 in 20 people, or a 10-point rise in the ladder-gap share of Yes acts over the first batch.`, '',
    '| table | rows | null | null % | two-way | direction only | other | broad bill | restated/copy | off-question | flagged | per-vote | settled by readers/checker |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...m.drift.map((d) => `| ${d.table} | ${d.rows} | ${d.nullRows} | ${pct(d.nullRows, d.rows)} | ${d.themes['two-way'] ?? 0} | ${d.themes['direction-only'] ?? 0} | ${d.themes.other ?? 0} | ${d.themes['broad-bill'] ?? 0} | ${d.themes['restated-or-copy'] ?? 0} | ${d.themes['off-question'] ?? 0} | ${d.flagged} | ${d.perVote} | ${d.settledByReaders} |`), '',
    'Ladder-gap rows behind the gap-only people (people per row, most first): read these rows first; a misread row is the D64 kind of fault, a real gap is a rung question.', '',
    ...[...run.gapBills].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `- ${k} — ${n}`), '',
    '## Per unit', '',
    '| unit | scanned | placed | unplaced (no conflict) | apart | conflict hard | conflict adj | seat vs record | no stance | gap-only people | Yes on null % |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...[...run.perUnit].sort(([a], [b]) => a.localeCompare(b)).map(([u, c]) => {
      const n = (k: string) => c[k] ?? 0; const all = Object.entries(c).filter(([k]) => !['yes', 'yesNull', 'gapOnly'].includes(k)).reduce((x, [, v]) => x + v, 0);
      return `| ${u} | ${all} | ${n('placed')} | ${n('unplaced')} | ${n('unplaced-apart')} | ${n('conflict-hard')} | ${n('conflict-adjacent')} | ${n('seat-vs-record')} | ${n('no-stance')} | ${n('gapOnly')} | ${pct(n('yesNull'), n('yes') + n('yesNull'))} |`;
    }), '',
  ];
  return out.join('\n');
}

function proposal(L: Loaded, batch: string, hits: BarHit[], run: Run, reportPath: string, date: string): string {
  const pairs = new Map<string, number>();
  for (const l of run.lines) for (const p of l.conflict?.pairs ?? []) { const k = `${p.a.bill} (rung ${p.a.rung}) and ${p.b.bill} (rung ${p.b.rung})`; pairs.set(k, (pairs.get(k) ?? 0) + 1); }
  const top = [...pairs].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return [
    `# Ladder proposal — ${L.topic} — ladder health after ${batch} (${date})`, '',
    'A settled ladder is provisional (STAGE5.md §5a): a crossed bar reopens it with the cases. Ask one plain question per bar, each with a recommendation (SKILL.md "How to ask for a ruling").', '',
    ...hits.map((h, i) => [
      `> **Q${i + 1} — ${BARS[h.bar].title}${h.scope === 'batch' ? ` in ${batch}` : ''}: does the ladder need a change?** ${h.ruled ? '(ruled bar)' : '(proposed bar: Chris has not ruled it yet)'}`,
      `> What crossed it: ${h.detail}.`,
      h.bar.startsWith('conflict') ? `> The bill pairs most often behind it: ${top.map(([k, n]) => `${k} — ${n} people`).join('; ') || 'none'}.` : '',
      h.bar.startsWith('drift') ? `> The bill rows most often behind it (people whose only Yes acts are on them): ${[...run.gapBills].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${k} — ${n}`).join('; ') || 'none'}.` : '',
      '> Reading A: the rungs hold; the conflicts or null rows are bill readings or one-person cases (settle the bills, hold the people).',
      '> Reading B: the rungs miss a real position (a rung change, a split, or a new rung), back to Stage 2 for the affected rungs.',
      '> **Recommend:** <SESSION WRITES: A or B, because … — read the cases in the report first>. Cost: <SESSION WRITES: people who stay blank or move>.', '',
    ].filter(Boolean).join('\n')),
    `The cases (every person, ids only): ${reportPath.replace(/\.md$/, '-people.tsv')}. The report: ${reportPath}.`, '',
  ].join('\n');
}

function main(): number {
  const profileFile = abs('--profile', flag('--profile'));
  if (!profileFile) throw new CliFlagError('usage: ladder-health.ts --profile <abs topic-profile.json> --batch <label> [options] (see the file header)');
  const store = abs('--store', flag('--store')) ?? join(backendDir, 'data', 'source-store');
  const L = load(profileFile, store);
  const date = flag('--date') ?? new Date().toISOString().slice(0, 10);
  const themesFile = abs('--themes', flag('--themes'));
  const themes = themesFile ? ThemesSchema.parse(JSON.parse(readFileSync(themesFile, 'utf8'))) : undefined;
  const tsvPath = join(L.stage5, 'ladder-health.tsv');
  const outDir = join(L.stage5, 'ladder-health'); mkdirSync(outDir, { recursive: true });
  const append = hasFlag(process.argv, '--append');

  if (hasFlag(process.argv, '--backfill')) {
    if (append && existsSync(tsvPath)) throw new CliFlagError(`${tsvPath} exists: --backfill writes only a new file`);
    const first = new Map<string, string>();
    for (const r of L.roster) { const t = L.codedAt.get(r.politician_id); const u = unitOf(r); if (t && (!first.has(u) || t < first.get(u)!)) first.set(u, t); }
    const order = [...first].sort((a, b) => a[1].localeCompare(b[1]));
    const so = new Set<string>(); const rows: string[] = [HEALTH_COLUMNS.join('\t')]; let base: number | undefined;
    console.log(`backfill: ${order.length} units in order of their first code`);
    for (const [u, t] of order) {
      so.add(u);
      const run = measure(L, so);
      const share = run.m.yesCounted + run.m.yesOnNull ? run.m.yesOnGap / (run.m.yesCounted + run.m.yesOnNull) : undefined;
      if (base === undefined && share !== undefined) base = share;
      const hits = [...barsCrossed(run.m, base), ...barsCrossed(measure(L, new Set([u])).m, undefined, 'batch')];
      const row = healthRow(t.slice(0, 10), `backfill:${u}`, `${so.size} units`, run.m, hits);
      rows.push(rowTsv(row));
      console.log(`${t.slice(0, 10)} +${u.padEnd(9)} ev ${String(row.with_evidence).padStart(5)} unplaced ${row.unplaced_share || '-'} conflict ${row.conflict_hard}/${row.conflict_adjacent} (${row.conflict_share || '-'}) gap-only ${row.gap_only} (${row.gap_only_share || '-'}) gap-yes ${row.yes_on_gap_share || '-'} bars ${row.bars}`);
    }
    const dest = append ? tsvPath : join(outDir, `backfill-${date}.tsv`);
    writeFileSync(dest, rows.join('\n') + '\n');
    console.log(`wrote ${dest}`);
    return 0;
  }

  const batch = flag('--batch');
  if (!batch || !/^[a-z0-9][a-z0-9:._-]*$/i.test(batch)) throw new CliFlagError('--batch <label> is required (e.g. ms, federal, table-ms-d64)');
  const unitsFlag = flag('--units');
  const units = unitsFlag ? new Set(unitsFlag.split(',').map((u) => { const x = parseUnit(u.trim()); return x.level === 'federal' ? 'federal' : `${x.level}:${x.state!.toLowerCase()}`; })) : null;
  const run = measure(L, units, themes);
  const base = existsSync(tsvPath) ? firstGapShare(readFileSync(tsvPath, 'utf8')) : undefined;
  const batchUnitsFlag = flag('--batch-units');
  const batchUnits = batchUnitsFlag ? new Set(batchUnitsFlag.split(',').map((u) => { const x = parseUnit(u.trim()); return x.level === 'federal' ? 'federal' : `${x.level}:${x.state!.toLowerCase()}`; })) : null;
  const batchRun = batchUnits ? measure(L, batchUnits, themes) : undefined;
  const hits = [...barsCrossed(run.m, base), ...(batchRun ? barsCrossed(batchRun.m, undefined, 'batch') : [])];
  const stem = join(outDir, `${date}-${batch.replace(/:/g, '-')}`);
  writeFileSync(`${stem}.md`, report(L, batch, unitsFlag ?? 'all coded', run, hits, date));
  const peopleTsv = ['politician_id\tunit\tverdict\toutcome\treason', ...run.lines.map((l) => [l.pid, l.unit, l.verdict, l.outcome, l.reason.replace(/[\t\n]+/g, ' ')].join('\t'))].join('\n') + '\n';
  writeFileSync(`${stem}-people.tsv`, peopleTsv);
  if (hasFlag(process.argv, '--print-people')) process.stdout.write(peopleTsv);
  const row = healthRow(date, batch, unitsFlag ?? 'all', run.m, hits);
  if (append) {
    if (!existsSync(tsvPath)) writeFileSync(tsvPath, HEALTH_COLUMNS.join('\t') + '\n');
    else firstGapShare(readFileSync(tsvPath, 'utf8')); // header check
    appendFileSync(tsvPath, rowTsv(row) + '\n');
  }
  const verdicts = new Map<string, number>();
  for (const l of run.lines) verdicts.set(l.verdict, (verdicts.get(l.verdict) ?? 0) + 1);
  if (batchRun) console.log(`batch ${batchUnitsFlag} alone: ev ${batchRun.m.summary.withEvidence}, unplaced ${batchRun.m.summary.barDoesntFit}, both-sides ${batchRun.m.conflictHard + batchRun.m.conflictAdjacent} (unresolved ${batchRun.m.conflictUnplaced}), gap-only ${batchRun.m.gapOnly}`);
  console.log(`ladder health ${L.topic} ${batch}: scanned ${run.m.scanned} (${[...verdicts].map(([k, v]) => `${k} ${v}`).join(', ')})`);
  console.log(`unplaced ${row.unplaced}/${row.with_evidence} (${row.unplaced_share}); conflicts hard ${row.conflict_hard}, adjacent ${row.conflict_adjacent} (${row.conflict_share}); seat-vs-record ${row.seat_vs_record}; Yes on null rows ${row.yes_on_null}/${Number(row.yes_counted) + Number(row.yes_on_null)}, on ladder-gap rows ${row.yes_on_gap} (${row.yes_on_gap_share}); gap-only people ${row.gap_only} (${row.gap_only_share}); blind units ${row.blind_units}`);
  console.log(hits.length ? `BARS: ${hits.map((h) => `${h.scope === 'batch' ? 'batch ' : ''}${h.bar}${h.ruled ? '' : ' (proposed)'}: ${h.detail}`).join(' | ')}` : 'no bar crossed');
  console.log(`wrote ${stem}.md, ${stem}-people.tsv${append ? `, a row in ${tsvPath}` : ''}`);
  if (hits.length && hasFlag(process.argv, '--file')) {
    writeFileSync(`${stem}-proposal.md`, proposal(L, batch, hits, batchRun && hits.every((h) => h.scope === 'batch') ? batchRun : run, `${stem}.md`, date));
    const ruled = hits.some((h) => h.ruled);
    const oneState = batchUnits?.size === 1 ? [...batchUnits][0].split(':')[1] : undefined;
    const id = execFileSync('python3', ['-I', join(backendDir, 'scripts', 'stage5', 'waiting.py'), 'add', '--research', L.research, '--kind', 'decision', '--topic', L.topic,
      ...(oneState ? ['--unit', oneState] : []), '--short', `ladder-health-${batch.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`, '--blocks', ruled ? 'topic' : 'none',
      '--what', `Ladder health after ${batch}: ${hits.map((h) => `${h.bar}${h.ruled ? '' : ' (proposed bar)'}: ${h.detail}`).join('; ')}. Cases and questions: ${stem}-proposal.md`,
      '--answer-with', `Chris rules on ${stem}-proposal.md (keep the rungs, or change them with the cases); then re-run ladder-health.ts`], { encoding: 'utf8' }).trim();
    console.log(`filed ${stem}-proposal.md and waiting item ${id} (blocks ${ruled ? 'topic' : 'none'})`);
  }
  return healthExit(hits, run.lines.filter((l) => l.verdict === 'code-failed').length);
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(e instanceof CliFlagError ? e.message : e);
  process.exitCode = 1;
}
