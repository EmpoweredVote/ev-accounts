/**
 * leadershipDrift — the check that `essentials.legislative_leadership_roles` still names who actually holds each
 * congressional leadership role. Job `leadership-drift` (src/jobs/registry.ts), Render cron ev-jobs-leadership-drift
 * (EmpoweredVote/ev-infra render.yaml), scheduled daily but RUN only on the days `isRunDay` names (schedule.ts):
 * Mondays, daily January 1-21 of an odd year, and daily for two weeks after a federal general election.
 *
 * It WRITES only what is settled, under the six rules in plan.ts (2026-11-29): two official sources that agree
 * outrank congress-legislators, one official source needs congress-legislators to agree, the wording must come from
 * a known pattern, the person must resolve cleanly, and a broken or blank page stops the run (an office site holds
 * only its own roles). It never deletes: a change ends the old row and inserts a new one, in one transaction with a
 * post-check. Everything else is held and mailed for a person. Between those writes it only reads.
 *
 * Writes are committed only with LEADERSHIP_DRIFT_APPLY=1. Without it the same writes run and are rolled back (a dry
 * run), and the mail says what would have been written. scripts/leadership-drift-rehearse.ts runs the write path on
 * production data with planted faults, always rolled back.
 *
 * Sources: congress-legislators (bioguide ids, party); the chambers' official pages senate.gov (bioguide ids from its
 * photos), house.gov and clerk.house.gov (partial); and the office sites in officeSites.ts (each partial). Each page
 * is asserted to look like what it should before it is trusted: a 200 can be an error page.
 *
 * Local boards (localBodies.ts, 2026-11-30): the same run also keeps the officers of the LA County Board of
 * Supervisors (Chair, Chair Pro Tem) and the Bloomington Common Council (President, Vice President, Parliamentarian)
 * current, under their own agreement rules (localPlan.ts) and in their own transaction, after the federal write.
 *
 * Mail: like job-health (CA_0332), to JOB_HEALTH_ALERT_TO, else ADMIN_EMAIL: every write (rule 6), every hold, stop
 * and difference. Silent on a clean week. Throws (non-zero exit, so Render's own failure email fires) when the
 * database cannot be read, when a write fails (after mailing it), or when the mail cannot be sent. Every compared role
 * is logged. Every finished run writes one row to ops.job_run_log (CA_0446), which job-health reads: no run in 8
 * days, or an implausible number of our rows, is a problem there.
 */
import { pool } from '../db.js';
import { sendEmail } from '../emailService.js';
import { executeChanges, readOurFullRows, resolvePeople, type ExecChange } from './execute.js';
import { OFFICE_SITES, readOfficeSite } from './officeSites.js';
import { decidePeople, planChanges, type Hold, type OurFullRow, type PersonRecord, type PlannedInsert, type RoleChange } from './plan.js';
import { isRunDay } from './schedule.js';
import {
  BLOOMINGTON_ONBOARD_URL,
  LA_AGENDAS_URL,
  LOCAL_BODIES,
  listRegularAgendas,
  readAgendaCover,
  readOnboardRoster,
  type BodyKey,
  type LocalReading,
  type OfficerDoc,
} from './localBodies.js';
import { executeLocalChanges, readBodyHolders, readLocalRows, readPriorReading } from './localExecute.js';
import { decideLocalPeople, planLocal, type BodyHolder, type LocalHold, type LocalRow, type PriorReading, type ResolvedLocalChange } from './localPlan.js';
import {
  CLERK_URL,
  CONGRESS_LEGISLATORS_URL,
  HOUSE_URL,
  KIND_LABEL,
  SENATE_URL,
  compare,
  formatRow,
  linkToRoster,
  readClerkPage,
  readCongressLegislators,
  readHousePage,
  readSenatePage,
  type Comparison,
  type Finding,
  type SourceReading,
} from './rules.js';

/** A browser's whole request shape: government WAFs score the header set, not the User-Agent alone (root CLAUDE.md). */
export const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"macOS"',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

/** Read our current federal rows in a READ ONLY transaction. Throws on any database failure: no verdict without our side. */
export async function readOurRows(): Promise<OurFullRow[]> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const rows = await readOurFullRows(client);
    await client.query('ROLLBACK');
    return rows;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

/** Rule 5's lookups, read-only. */
async function resolveWithPool(inserts: PlannedInsert[]): Promise<Map<string, PersonRecord>> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const m = await resolvePeople(client, inserts);
    await client.query('ROLLBACK');
    return m;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

/** One transaction: write, post-check, then COMMIT when applying or ROLLBACK for a dry run. Any failure rolls back. */
async function executeWithPool(changes: ExecChange[], apply: boolean): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const done = await executeChanges(client, changes);
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    return done;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

export type Fetcher = (url: string) => Promise<{ status: number; text: string }>;

const defaultFetch: Fetcher = async (url) => {
  const res = await fetch(url, { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(60_000) });
  const text = await res.text();
  const declared = Number(res.headers.get('content-length') ?? NaN);
  // A truncated body is a 200 that lies. Only checkable when the body was not compressed in transit.
  if (Number.isFinite(declared) && !res.headers.get('content-encoding') && Buffer.byteLength(text) < declared) {
    throw new Error(`truncated body: ${Buffer.byteLength(text)} of ${declared} bytes`);
  }
  return { status: res.status, text };
};

async function readSource(
  fetcher: Fetcher,
  url: string,
  read: (text: string, url: string) => SourceReading,
  blank: () => SourceReading,
): Promise<SourceReading> {
  try {
    const { status, text } = await fetcher(url);
    if (status !== 200) return { ...blank(), blind: `HTTP ${status}` };
    return read(text, url);
  } catch (e) {
    return { ...blank(), blind: `fetch failed: ${(e as Error).message}` };
  }
}

export async function readAllSources(fetcher: Fetcher = defaultFetch): Promise<SourceReading[]> {
  const blank = (source: string, url: string, chambers: Array<'house' | 'senate'>, complete: boolean) => (): SourceReading => ({
    source, url, chambers, complete, roles: [], excluded: [], unmapped: [],
  });
  const official = (r: () => SourceReading) => () => ({ ...r(), official: true });
  const main = await Promise.all([
    readSource(fetcher, CONGRESS_LEGISLATORS_URL, readCongressLegislators, blank('congress-legislators', CONGRESS_LEGISLATORS_URL, ['house', 'senate'], true)),
    readSource(fetcher, SENATE_URL, readSenatePage, official(blank('senate.gov', SENATE_URL, ['senate'], true))),
    readSource(fetcher, HOUSE_URL, readHousePage, official(blank('house.gov', HOUSE_URL, ['house'], true))),
    readSource(fetcher, CLERK_URL, readClerkPage, official(blank('clerk.house.gov', CLERK_URL, ['house'], false))),
  ]);
  // Office sites read "Democratic Leader" as Majority or Minority by the chamber's own page.
  const majority = { senate: main[1].majority ?? null, house: main[2].majority ?? null };
  const sites = await Promise.all(
    OFFICE_SITES.map((site) =>
      readSource(
        fetcher,
        site.url,
        (text) => ({ ...readOfficeSite(site, text, majority[site.chamber]), official: true }),
        () => ({
          source: site.source, url: site.url, chambers: [site.chamber], complete: false, roles: [], excluded: [], unmapped: [],
          covers: site.covers, official: true,
        }),
      ),
    ),
  );
  // Name-only holders get a bioguide id when exactly one member of the chamber matches (identity only).
  return linkToRoster([...main, ...sites]);
}

/**
 * The local bodies' sources (localBodies.ts). LA County: the agenda listing, then the two newest regular agendas.
 * Bloomington: the OnBoard roster. A failed fetch or a page that does not look right is that body's blind reading.
 */
export async function readLocalSources(fetcher: Fetcher = defaultFetch): Promise<LocalReading[]> {
  const get = async (url: string): Promise<string> => {
    const { status, text } = await fetcher(url);
    if (status !== 200) throw new Error(`HTTP ${status} from ${url}`);
    return text;
  };
  const la = async (): Promise<LocalReading> => {
    const r: LocalReading = { body: 'la-county-bos', docs: [], unmapped: [] };
    try {
      const agendas = listRegularAgendas(await get(LA_AGENDAS_URL)).slice(0, 2);
      if (agendas.length < 2) return { ...r, blind: `the agenda listing links ${agendas.length} regular agendas, not 2 or more` };
      for (const a of agendas) {
        const doc = readAgendaCover(await get(a.url), a.url);
        if ('blind' in doc) return { ...r, blind: `${a.meeting} agenda: ${doc.blind}` };
        r.docs.push(doc);
      }
      return r;
    } catch (e) {
      return { ...r, blind: `fetch failed: ${(e as Error).message}` };
    }
  };
  const bloomington = async (): Promise<LocalReading> => {
    try {
      return readOnboardRoster(await get(BLOOMINGTON_ONBOARD_URL), BLOOMINGTON_ONBOARD_URL, LOCAL_BODIES[1]);
    } catch (e) {
      return { body: 'bloomington-council', docs: [], unmapped: [], blind: `fetch failed: ${(e as Error).message}` };
    }
  };
  return Promise.all([la(), bloomington()]);
}

/** Our local rows, each body's seated members, and Bloomington's reading from a week ago, in one READ ONLY transaction. */
async function readLocalSideWithPool(now: Date): Promise<{ ours: LocalRow[]; holders: Map<BodyKey, BodyHolder[]>; priors: Partial<Record<BodyKey, PriorReading | null>> }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const ours = await readLocalRows(client);
    const holders = await readBodyHolders(client);
    const priors: Partial<Record<BodyKey, PriorReading | null>> = {};
    for (const b of LOCAL_BODIES) if (b.rule === 'two-weekly-runs') priors[b.key] = await readPriorReading(client, b.key, now);
    await client.query('ROLLBACK');
    return { ours, holders, priors };
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

async function executeLocalWithPool(changes: ResolvedLocalChange[], apply: boolean): Promise<string[]> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const done = await executeLocalChanges(client, changes);
    await client.query(apply ? 'COMMIT' : 'ROLLBACK');
    return done;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

/** Test seams for the local half. Every field defaults to the real database / network. */
export interface LocalOptions {
  fetcher?: Fetcher;
  ourRows?: LocalRow[];
  holders?: Map<BodyKey, BodyHolder[]>;
  priors?: Partial<Record<BodyKey, PriorReading | null>>;
  execute?: (changes: ResolvedLocalChange[], apply: boolean) => Promise<string[]>;
}

export interface LocalResult {
  readings: LocalReading[];
  ours: LocalRow[];
  written: string[];
  holds: LocalHold[];
  notes: string[];
  evidence: string[];
  writeError?: string;
}

/** The local half of a run: read, plan (localPlan.ts), resolve, write. Throws only when our side cannot be read. */
export async function runLocalCheck(opts: LocalOptions, apply: boolean, now: Date, log: (l: string) => void): Promise<LocalResult> {
  const side = opts.ourRows
    ? { ours: opts.ourRows, holders: opts.holders ?? new Map(), priors: opts.priors ?? {} }
    : await readLocalSideWithPool(now);
  const readings = await readLocalSources(opts.fetcher);
  log(`[leadership-drift] local ours: ${side.ours.length} current rows (${side.ours.map((r) => `${r.title}: ${r.fullName}`).join('; ')})`);
  for (const r of readings) {
    log(`[leadership-drift] local source ${r.body}: ${r.blind ? `NO VERDICT (${r.blind})` : r.docs.map((d: OfficerDoc) => `${d.what}: ${Object.entries(d.officers).map(([k, v]) => `${k} ${v}`).join(', ')}`).join(' | ')}`);
  }
  const plan = planLocal(LOCAL_BODIES, readings, side.ours, side.priors, now);
  const decided = decideLocalPeople(plan, opts.holders ?? side.holders);
  const holds = [...plan.holds, ...decided.holds];
  let written: string[] = [];
  let writeError: string | undefined;
  if (decided.changes.length) {
    try {
      written = await (opts.execute ?? executeLocalWithPool)(decided.changes, apply);
    } catch (e) {
      writeError = (e as Error).message;
      log(`[leadership-drift] LOCAL WRITE FAILED, rolled back: ${writeError}`);
    }
  }
  const evidence = decided.changes.map((c) => `${c.title}: ${c.evidence}`);
  for (const e of evidence) log(`[leadership-drift] LOCAL CHANGE ${e}`);
  for (const w of written) log(`[leadership-drift] ${apply ? 'WROTE' : 'DRY RUN, would write'}: ${w}`);
  for (const h of holds) log(`[leadership-drift] LOCAL HELD ${h.title}: ${h.reason}`);
  for (const n of plan.notes) log(`[leadership-drift] LOCAL NOTE ${n}`);
  return { readings, ours: side.ours, written, holds, notes: plan.notes, evidence: writeError ? [] : evidence, writeError };
}

/** What a finished run read, for job-health (ops.job_run_log, CA_0446). */
export interface RunRecord {
  ok: boolean;
  metrics: Record<string, unknown>;
}

async function recordRunWithPool(r: RunRecord): Promise<void> {
  await pool.query(`INSERT INTO ops.job_run_log (job, ok, metrics) VALUES ('leadership-drift', $1, $2::jsonb)`, [r.ok, JSON.stringify(r.metrics)]);
}

export interface LeadershipDriftResult extends Comparison {
  ours: OurFullRow[];
  sources: SourceReading[];
  /** Rows written (or, in a dry run, that would have been written). */
  written: string[];
  applied: boolean;
  holds: Hold[];
  stop?: string;
  writeError?: string;
  emailed: boolean;
}

export interface LeadershipDriftOptions {
  fetcher?: Fetcher;
  /** Replaces the database read (tests). */
  ourRows?: OurFullRow[];
  resolve?: (inserts: PlannedInsert[]) => Promise<Map<string, PersonRecord>>;
  execute?: (changes: ExecChange[], apply: boolean) => Promise<string[]>;
  /** Commit the writes. Default: LEADERSHIP_DRIFT_APPLY === '1'. Off, the writes run and are rolled back (dry run). */
  apply?: boolean;
  today?: Date;
  log?: (line: string) => void;
  send?: typeof sendEmail;
  /** Write the run-log row (default: ops.job_run_log). */
  recordRun?: (r: RunRecord) => Promise<void>;
  /** The local bodies (localBodies.ts): test seams, or false to skip them. */
  local?: LocalOptions | false;
}

/**
 * The scheduled entry point (src/jobs/registry.ts). Render starts it daily; it runs the check only on the days
 * `isRunDay` names, unless LEADERSHIP_DRIFT_FORCE_RUN=1 (a manual run from the Render dashboard).
 */
export async function runLeadershipDriftJob(now = new Date()): Promise<LeadershipDriftResult | null> {
  const day = isRunDay(now);
  if (!day.run && process.env.LEADERSHIP_DRIFT_FORCE_RUN !== '1') {
    console.info(`[leadership-drift] ${now.toISOString().slice(0, 10)} is not a run day (${day.why}); nothing read, nothing written`);
    return null;
  }
  console.info(`[leadership-drift] run day: ${day.run ? day.why : 'forced by LEADERSHIP_DRIFT_FORCE_RUN=1'}`);
  return runLeadershipDriftCheck({ today: now });
}

export async function runLeadershipDriftCheck(opts: LeadershipDriftOptions = {}): Promise<LeadershipDriftResult> {
  const log = opts.log ?? ((l: string) => console.info(l));
  const send = opts.send ?? sendEmail;
  const now = opts.today ?? new Date();
  const apply = opts.apply ?? process.env.LEADERSHIP_DRIFT_APPLY === '1';

  // Our side first: a dead database is a failed run, not "no drift".
  const ours = opts.ourRows ?? (await readOurRows());
  if (ours.length === 0) throw new Error('[leadership-drift] read 0 current federal leadership rows; refusing to compare against nothing');
  const sources = await readAllSources(opts.fetcher);
  const result = compare(
    ours.map((r) => ({ chamber: r.chamber, title: r.title, bioguide: r.bioguide, fullName: r.fullName })),
    sources,
  );

  log(`[leadership-drift] ours: ${ours.length} current federal rows (house ${ours.filter((r) => r.chamber === 'house').length}, senate ${ours.filter((r) => r.chamber === 'senate').length})`);
  for (const s of sources) {
    log(
      `[leadership-drift] source ${s.source}: ${s.blind ? `NO VERDICT (${s.blind})` : `${s.roles.length} roles, ${s.excluded.length} excluded, ${s.unmapped.length} unmapped`}`,
    );
    for (const e of s.excluded) log(`[leadership-drift]   excluded on purpose (campaign committee): ${e.label} — ${e.holder.name}`);
  }
  for (const r of result.rows) log(`[leadership-drift] ${formatRow(r)}`);
  for (const n of result.staleNotes) log(`[leadership-drift] STALE ${n}`);

  // What may be written (rules 1-5).
  const plan = planChanges(ours, sources, now);
  let holds: Hold[] = [...plan.holds];
  let written: string[] = [];
  let writeError: string | undefined;
  const writtenKeys = new Set<string>();
  if (plan.stop) {
    log(`[leadership-drift] STOP: ${plan.stop}`);
  } else if (plan.changes.length) {
    const people = await (opts.resolve ?? resolveWithPool)(plan.changes.flatMap((c) => c.inserts));
    const parties = sources.find((s) => s.source === 'congress-legislators')?.partyByBioguide ?? {};
    const decided = decidePeople(plan, people, parties);
    holds = [...holds, ...decided.holds];
    if (decided.changes.length) {
      try {
        written = await (opts.execute ?? executeWithPool)(decided.changes, apply);
        for (const c of decided.changes) writtenKeys.add(`${c.chamber}|${c.title}`);
      } catch (e) {
        writeError = (e as Error).message;
        log(`[leadership-drift] WRITE FAILED, rolled back: ${writeError}`);
      }
    }
    for (const c of decided.changes) log(`[leadership-drift] CHANGE ${c.chamber} ${c.title} — ${c.evidence}`);
  }
  for (const w of written) log(`[leadership-drift] ${apply ? 'WROTE' : 'DRY RUN, would write'}: ${w}`);
  for (const h of holds) log(`[leadership-drift] HELD ${h.chamber} ${h.title}: ${h.reason}`);

  // A difference the job has just written is reported as a change, not again as a difference to check.
  const findings = result.findings.filter((f) => !(apply && f.chamber && f.title && writtenKeys.has(`${f.chamber}|${f.title}`)));
  for (const f of findings) log(`[leadership-drift] FINDING ${KIND_LABEL[f.kind]}: ${f.text}`);

  // The local bodies run after the federal write, in their own transaction: a failure there never undoes Congress.
  const local = opts.local === false ? null : await runLocalCheck(opts.local ?? {}, apply, now, log);
  log(
    `[leadership-drift] compared ${result.rows.length} roles — ${findings.length} finding(s), ${written.length} row(s) ${apply ? 'written' : 'in the dry run'}, ${holds.length} held` +
      (plan.stop ? ', STOPPED' : '') + (writeError ? ', WRITE FAILED' : ''),
  );

  const base = { ...result, findings, ours, sources, written, applied: apply && written.length > 0, holds, stop: plan.stop, writeError };
  const metrics = {
    ours_rows: ours.length,
    ours_house: ours.filter((r) => r.chamber === 'house').length,
    ours_senate: ours.filter((r) => r.chamber === 'senate').length,
    roles_compared: result.rows.length,
    sources: Object.fromEntries(sources.map((s) => [s.source, s.blind ? null : s.roles.length])),
    findings: findings.length,
    written: written.length,
    applied: apply,
    held: holds.length,
    stopped: !!plan.stop,
    write_failed: !!writeError,
    ...(local && {
      local_rows: local.ours.length,
      local_written: local.written.length,
      local_held: local.holds.length,
      local_write_failed: !!local.writeError,
      // What each body's source said this run. Bloomington's next run compares with this (two weekly runs).
      local: Object.fromEntries(local.readings.filter((r) => !r.blind && r.docs[0]).map((r) => [r.body, r.docs[0].officers])),
    }),
  };
  const recordRun = opts.recordRun ?? recordRunWithPool;
  // Rule 6: every write is mailed, even a clean one. So is every hold, stop and difference.
  const localReport = !!local && (local.written.length > 0 || local.holds.length > 0 || local.notes.length > 0 || !!local.writeError);
  if (!findings.length && !written.length && !holds.length && !plan.stop && !writeError && !localReport) {
    await recordRun({ ok: true, metrics });
    return { ...base, emailed: false };
  }

  const to = (process.env.JOB_HEALTH_ALERT_TO || process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);
  if (to.length === 0) throw new Error('[leadership-drift] something to report but neither JOB_HEALTH_ALERT_TO nor ADMIN_EMAIL is set');
  const parts = [
    writeError || local?.writeError ? 'write failed' : '',
    written.length + (local?.written.length ?? 0)
      ? `${written.length + (local?.written.length ?? 0)} row${written.length + (local?.written.length ?? 0) === 1 ? '' : 's'} ${apply ? 'written' : 'in a dry run'}`
      : '',
    holds.length || plan.stop || local?.holds.length ? `${holds.length + (plan.stop ? 1 : 0) + (local?.holds.length ?? 0)} held` : '',
    findings.length ? `${findings.length} difference${findings.length === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  const federalReport = !!(findings.length || written.length || holds.length || plan.stop || writeError);
  const subject = `${federalReport && localReport ? 'Leadership' : localReport ? 'Local board leadership' : 'Congressional leadership'}: ${parts.join(', ')}`;
  const sent = await send({
    to, subject,
    html: renderEmail({
      findings, written, apply, holds, stop: plan.stop, writeError, staleNotes: result.staleNotes,
      changes: plan.changes.filter((c) => writtenKeys.has(`${c.chamber}|${c.title}`)),
      local: localReport ? local! : undefined,
    }, now),
  });
  await recordRun({ ok: sent && !writeError && !local?.writeError, metrics: { ...metrics, emailed: sent } });
  if (!sent) throw new Error(`[leadership-drift] there was something to report but the alert email was not sent`);
  log(`[leadership-drift] emailed ${to.join(', ')}`);
  if (writeError) throw new Error(`[leadership-drift] write failed and was rolled back: ${writeError}`);
  if (local?.writeError) throw new Error(`[leadership-drift] local write failed and was rolled back: ${local.writeError}`);
  return { ...base, emailed: true };
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ul = (items: string[]) => `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join('\n')}</ul>`;

export interface EmailParts {
  findings: Finding[];
  written: string[];
  apply: boolean;
  holds: Hold[];
  stop?: string;
  writeError?: string;
  changes: Array<Pick<RoleChange, 'chamber' | 'title' | 'evidence' | 'staleNote'>>;
  /** Roles where two official sources outrank a stale congress-legislators. */
  staleNotes?: string[];
  /** The local bodies' part, when it has something to report. */
  local?: Pick<LocalResult, 'written' | 'holds' | 'notes' | 'evidence' | 'writeError'>;
}

function renderLocal(l: NonNullable<EmailParts['local']>, apply: boolean): string {
  const out: string[] = ['<h3>Local boards (LA County Board of Supervisors, Bloomington Common Council)</h3>'];
  if (l.writeError) out.push(`<p><strong>The local write failed and was rolled back; nothing changed.</strong> ${escapeHtml(l.writeError)}</p>`);
  if (l.written.length) {
    out.push(apply ? '<p><strong>Changes written</strong> (old rows ended, never deleted):</p>' : '<p><strong>DRY RUN — nothing was written.</strong> The job would write:</p>');
    out.push(ul(l.written));
    out.push('<p>What the sources said:</p>' + ul(l.evidence));
  }
  if (l.holds.length) out.push('<p><strong>Held for a person</strong> (not written):</p>' + ul(l.holds.map((h) => `${h.title}: ${h.reason}`)));
  if (l.notes.length) out.push('<p>For information:</p>' + ul(l.notes));
  if (l.holds.length) {
    out.push(`<p>A hold that says "waiting" clears itself: LA County needs two agendas in a row to agree, Bloomington needs
the same roster on two runs a week apart. Anything else: confirm the officers on the board's agenda cover
(bos.lacounty.gov/board-meeting-agendas) or the council roster (bloomington.in.gov/onboard/committees/1/members),
then end the old row and insert the new one in a migration, with the operator's OK.</p>`);
  }
  return out.join('\n');
}

export function renderEmail(p: EmailParts, now: Date): string {
  const out: string[] = [
    `<p>The congressional leadership check (${now.toISOString()}) compared <code>essentials.legislative_leadership_roles</code>
with congress-legislators, senate.gov, house.gov, clerk.house.gov and the leaders' own office sites.</p>`,
  ];
  if (p.writeError) {
    out.push(`<p><strong>The write failed and was rolled back; nothing changed.</strong> ${escapeHtml(p.writeError)}</p>`);
  }
  if (p.written.length) {
    out.push(
      p.apply
        ? '<p><strong>Changes written</strong> (the sources agreed; old rows ended, never deleted):</p>'
        : '<p><strong>DRY RUN — nothing was written.</strong> With <code>LEADERSHIP_DRIFT_APPLY=1</code> the job would write:</p>',
    );
    out.push(ul(p.written));
    out.push('<p>What each source said:</p>' + ul(p.changes.map((c) => `${c.title}: ${c.evidence}`)));
    const stale = p.changes.filter((c) => c.staleNote);
    if (stale.length) {
      out.push(
        '<p><strong>congress-legislators was stale</strong> on these; two official sources that agree outrank it, so the official answer was used:</p>' +
          ul(stale.map((c) => `${c.title}: ${c.staleNote}`)),
      );
    }
  }
  if (p.stop) out.push(`<p><strong>Stopped, nothing written:</strong> ${escapeHtml(p.stop)}</p>`);
  if (p.holds.length) out.push('<p><strong>Held for a person</strong> (not written):</p>' + ul(p.holds.map((h) => `${h.title}: ${h.reason}`)));
  const groups = new Map<string, Finding[]>();
  for (const f of p.findings) groups.set(KIND_LABEL[f.kind], [...(groups.get(KIND_LABEL[f.kind]) ?? []), f]);
  for (const [label, fs] of groups) out.push(`<p><strong>${escapeHtml(label)}</strong></p>\n${ul(fs.map((f) => f.text))}`);
  if (p.holds.length || p.stop || p.findings.length) {
    out.push(`<p><strong>The fix for anything held:</strong> confirm who holds each role on the official page
(senate.gov/senators/leadership.htm, house.gov/leadership, clerk.house.gov), then write a migration like <code>CA_0444</code>:
end the old rows (<code>is_current = false</code>, <code>end_date</code>) and load the new holders by bioguide id, cross-checked
against the official sources, with a post-verify that names each holder. Get the operator's OK before applying it. A title
that matches no wording pattern needs a pattern or a named exception in <code>titling.ts</code>
(backend/src/lib/leadershipDrift/). An office site that went blind needs its reader updated in <code>officeSites.ts</code>.</p>`);
  }
  const otherStale = (p.staleNotes ?? []).filter((n) => !p.changes.some((c) => n.startsWith(`${c.title}:`)));
  if (otherStale.length) {
    out.push('<p>For information — congress-legislators is out of date here, and our table already matches the official sources:</p>' + ul(otherStale));
  }
  if (p.local) out.push(renderLocal(p.local, p.apply));
  out.push('<p>The Render log of ev-jobs-leadership-drift lists every role compared, not only these.</p>');
  return out.join('\n');
}
