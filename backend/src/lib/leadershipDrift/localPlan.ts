/**
 * leadershipDrift/localPlan — decide what the job may write for the local bodies in localBodies.ts. Pure.
 *
 * The rules (rulings 2026-11-30; each has a control in localPlan.test.ts):
 *  L1. Settled only. LA County: the two newest regular agendas name the same officers. Bloomington: this run's
 *      OnBoard reading equals the reading of a run at least six days earlier (two weekly runs). A first sighting is
 *      held and mailed ("seen once, waiting").
 *  L2. Never delete, and end only what is ours: a change ends the old row (is_current = false, end_date) and inserts
 *      a new one. Only this body's CA_0442 row, or a row this job wrote, is ever ended (`ownsLocalRow`).
 *  L3. A blind source holds every role of its body. A title with two current rows is held.
 *  L4. Clean person match (decideLocalPeople): the new officer must be exactly one current holder of a seat on that
 *      body (office_current_holder in the body's chambers). A new member not yet seated in our data is held.
 */
import { namesMatch } from './rules.js';
import { LOCAL_SOURCE_TAG, ownsLocalRow, type BodyKey, type LocalBody, type LocalReading } from './localBodies.js';

export interface LocalRow {
  id: string;
  politicianId: string | null;
  title: string;
  source: string | null;
  fullName: string;
}

export interface LocalInsert {
  title: string;
  name: string;
  startDate: string;
  source: string;
}

export interface LocalChange {
  body: BodyKey;
  title: string;
  membershipRole: string;
  ends: Array<{ row: LocalRow; endDate: string }>;
  insert: LocalInsert;
  evidence: string;
}

export interface LocalHold {
  body: BodyKey;
  title: string;
  reason: string;
}

export interface LocalPlan {
  changes: LocalChange[];
  holds: LocalHold[];
  /** Bodies whose reading is settled this run (their membership roles are synced when one of their titles changes). */
  settled: Map<BodyKey, Record<string, string>>;
  notes: string[];
}

/** For two-weekly-runs: the officers a run at least six days earlier read (from ops.job_run_log), or null. */
export interface PriorReading {
  finishedAt: string;
  officers: Record<string, string>;
}

const sameOfficers = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && namesMatch(a[k], b[k]));
};
const show = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ');

/** What a body's reading settles to, or why it does not. */
export function settleReading(
  body: LocalBody,
  reading: LocalReading,
  prior: PriorReading | null,
): { officers: Record<string, string>; startDate: string; evidence: string; sourceText: string } | { pending: string } {
  if (reading.blind) return { pending: `no verdict from the source (${reading.blind})` };
  if (body.rule === 'two-agendas') {
    const [newest, older] = reading.docs;
    if (!newest || !older) return { pending: 'fewer than two agendas could be read' };
    if (!sameOfficers(newest.officers, older.officers)) {
      return { pending: `the ${newest.what} names ${show(newest.officers)}, but the ${older.what} names ${show(older.officers)}; waiting for a second agenda to agree` };
    }
    return {
      officers: newest.officers,
      // The older agenda is the earlier date both vouch for: the officers held office by the day it was posted.
      startDate: older.asOf!,
      evidence: `${older.what} and ${newest.what} both name ${show(newest.officers)}`,
      sourceText: `bos.lacounty.gov agendas ${older.asOf}, ${newest.asOf}`,
    };
  }
  const now = reading.docs[0];
  if (!now) return { pending: 'the roster could not be read' };
  if (!prior) return { pending: `the OnBoard roster names ${show(now.officers)}; no run six or more days ago read it yet` };
  if (!sameOfficers(now.officers, prior.officers)) {
    return { pending: `the OnBoard roster names ${show(now.officers)} today, but ${show(prior.officers)} on ${prior.finishedAt.slice(0, 10)}; waiting for next week's run to agree` };
  }
  return {
    officers: now.officers,
    startDate: prior.finishedAt.slice(0, 10),
    evidence: `the OnBoard roster named ${show(now.officers)} on ${prior.finishedAt.slice(0, 10)} and again today`,
    sourceText: `OnBoard committees/1 ${prior.finishedAt.slice(0, 10)}, today`,
  };
}

export function planLocal(
  bodies: LocalBody[],
  readings: LocalReading[],
  ours: LocalRow[],
  priors: Partial<Record<BodyKey, PriorReading | null>>,
  today: Date,
): LocalPlan {
  const plan: LocalPlan = { changes: [], holds: [], settled: new Map(), notes: [] };
  const todayYmd = today.toISOString().slice(0, 10);
  for (const body of bodies) {
    const reading = readings.find((r) => r.body === body.key);
    if (!reading) {
      for (const role of body.roles) plan.holds.push({ body: body.key, title: role.title, reason: 'the source was not read' });
      continue;
    }
    for (const u of reading.unmapped) plan.notes.push(`${body.label}: the source names an office we do not track — ${u}`);
    const s = settleReading(body, reading, priors[body.key] ?? null);
    // What the newest document says, for roles that already match (no hold needed when ours agrees with it).
    const latest = reading.docs[0]?.officers ?? {};
    if ('officers' in s) plan.settled.set(body.key, s.officers);
    for (const role of body.roles) {
      const rows = ours.filter((r) => r.title === role.title);
      if (rows.length > 1) {
        plan.holds.push({ body: body.key, title: role.title, reason: `${rows.length} current rows (${rows.map((r) => r.fullName).join(', ')}); a person must decide which is right` });
        continue;
      }
      const row = rows[0];
      if ('pending' in s) {
        // Ours still matching the newest document is not a hold; anything else is.
        if (!reading.blind && latest[role.label] && row && namesMatch(row.fullName, latest[role.label])) continue;
        plan.holds.push({ body: body.key, title: role.title, reason: s.pending });
        continue;
      }
      const name = s.officers[role.label];
      if (!name) {
        plan.notes.push(`${body.label}: the source names no ${role.label}; ${row ? `our row (${row.fullName}) left as is` : 'we hold none either'}`);
        continue;
      }
      if (row && namesMatch(row.fullName, name)) continue;
      if (row && !ownsLocalRow(body, row)) {
        plan.holds.push({ body: body.key, title: role.title, reason: `the sources name ${name}, but our row (${row.fullName}, source "${row.source}") is not this job's to end` });
        continue;
      }
      plan.changes.push({
        body: body.key,
        title: role.title,
        membershipRole: role.membershipRole,
        ends: row ? [{ row, endDate: s.startDate }] : [],
        insert: { title: role.title, name, startDate: s.startDate, source: `${s.sourceText} ${LOCAL_SOURCE_TAG(todayYmd)}` },
        evidence: `${s.evidence}${row ? `; ours said ${row.fullName}` : '; we held no row'}`,
      });
    }
  }
  return plan;
}

/** Rule L4's facts: for each body, its current seat holders (from office_current_holder). */
export interface BodyHolder {
  politicianId: string;
  fullName: string;
}

export interface ResolvedLocalChange extends LocalChange {
  politicianId: string;
  dbName: string;
}

export function decideLocalPeople(
  plan: LocalPlan,
  holders: Map<BodyKey, BodyHolder[]>,
): { changes: ResolvedLocalChange[]; holds: LocalHold[] } {
  const out: ResolvedLocalChange[] = [];
  const holds: LocalHold[] = [];
  for (const c of plan.changes) {
    const matches = (holders.get(c.body) ?? []).filter((h) => namesMatch(h.fullName, c.insert.name));
    if (matches.length !== 1) {
      holds.push({
        body: c.body, title: c.title,
        reason: `${c.insert.name} matches ${matches.length} current members of the body in our data${matches.length ? ` (${matches.map((m) => m.fullName).join(', ')})` : ' (not yet seated here?)'}`,
      });
      continue;
    }
    out.push({ ...c, politicianId: matches[0].politicianId, dbName: matches[0].fullName });
  }
  // One person cannot take two offices of one body in a run: hold both.
  const count = new Map<string, number>();
  for (const c of out) count.set(`${c.body}|${c.politicianId}`, (count.get(`${c.body}|${c.politicianId}`) ?? 0) + 1);
  const kept = out.filter((c) => {
    if (count.get(`${c.body}|${c.politicianId}`) === 1) return true;
    holds.push({ body: c.body, title: c.title, reason: `${c.dbName} resolves for more than one office of the body in this run` });
    return false;
  });
  return { changes: kept, holds };
}
