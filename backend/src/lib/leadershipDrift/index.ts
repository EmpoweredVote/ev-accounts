/**
 * leadershipDrift — the weekly check that `essentials.legislative_leadership_roles` still names who actually holds
 * each congressional leadership role. Job `leadership-drift` (src/jobs/registry.ts), Render cron
 * ev-jobs-leadership-drift (EmpoweredVote/ev-infra render.yaml).
 *
 * It WRITES only what two sources agree on, under the six rules in plan.ts (agreed 2026-11-29): congress-legislators
 * AND the chamber's official page must name the same person, the title must be one CA_0443/CA_0444 worded, the person
 * must resolve cleanly, and a broken or blank source stops the run. It never deletes: a change ends the old row and
 * inserts a new one, in one transaction with a post-check. Everything else is held and mailed for a person, who writes
 * a migration like CA_0444 — because congress-legislators alone can stay wrong for months (it kept Kevin Hern as House
 * Republican Policy Committee Chair for 7 months after Jay Obernolte replaced him).
 *
 * Writes are committed only with LEADERSHIP_DRIFT_APPLY=1. Without it the same writes run and are rolled back (a dry
 * run), and the mail says what would have been written. scripts/leadership-drift-rehearse.ts runs the write path on
 * production data with planted faults, always rolled back.
 *
 * Sources: congress-legislators (bioguide ids), and the official pages senate.gov (bioguide ids from its photos),
 * house.gov and clerk.house.gov (names only; the clerk panel is partial). Each page is asserted to look like a
 * leadership list before it is trusted: a 200 can be an error page.
 *
 * Mail: like job-health (CA_0332), to JOB_HEALTH_ALERT_TO, else ADMIN_EMAIL: every write (rule 6), every hold, stop
 * and difference. Silent on a clean week. Throws (non-zero exit, so Render's own failure email fires) when the
 * database cannot be read, when a write fails (after mailing it), or when the mail cannot be sent. Every compared role
 * is logged, not only the differences.
 */
import { pool } from '../db.js';
import { sendEmail } from '../emailService.js';
import { executeChanges, readOurFullRows, resolvePeople, type ExecChange } from './execute.js';
import { decidePeople, planChanges, type Hold, type OurFullRow, type PersonRecord } from './plan.js';
import {
  CLERK_URL,
  CONGRESS_LEGISLATORS_URL,
  HOUSE_URL,
  KIND_LABEL,
  SENATE_URL,
  compare,
  formatRow,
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
async function resolveWithPool(bioguides: string[]): Promise<Map<string, PersonRecord>> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const m = await resolvePeople(client, bioguides);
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
  return Promise.all([
    readSource(fetcher, CONGRESS_LEGISLATORS_URL, readCongressLegislators, blank('congress-legislators', CONGRESS_LEGISLATORS_URL, ['house', 'senate'], true)),
    readSource(fetcher, SENATE_URL, readSenatePage, blank('senate.gov', SENATE_URL, ['senate'], true)),
    readSource(fetcher, HOUSE_URL, readHousePage, blank('house.gov', HOUSE_URL, ['house'], true)),
    readSource(fetcher, CLERK_URL, readClerkPage, blank('clerk.house.gov', CLERK_URL, ['house'], false)),
  ]);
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
  resolve?: (bioguides: string[]) => Promise<Map<string, PersonRecord>>;
  execute?: (changes: ExecChange[], apply: boolean) => Promise<string[]>;
  /** Commit the writes. Default: LEADERSHIP_DRIFT_APPLY === '1'. Off, the writes run and are rolled back (dry run). */
  apply?: boolean;
  today?: Date;
  log?: (line: string) => void;
  send?: typeof sendEmail;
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
  for (const a of result.accepted) log(`[leadership-drift] ACCEPTED ${a}`);

  // What may be written (rules 1-5).
  const plan = planChanges(ours, sources, now);
  let holds: Hold[] = [...plan.holds];
  let written: string[] = [];
  let writeError: string | undefined;
  const writtenKeys = new Set<string>();
  if (plan.stop) {
    log(`[leadership-drift] STOP: ${plan.stop}`);
  } else if (plan.changes.length) {
    const bioguides = [...new Set(plan.changes.flatMap((c) => c.inserts.map((i) => i.holder.bioguide!).filter(Boolean)))];
    const people = await (opts.resolve ?? resolveWithPool)(bioguides);
    const decided = decidePeople(plan, people);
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
  log(
    `[leadership-drift] compared ${result.rows.length} roles — ${findings.length} finding(s), ${written.length} row(s) ${apply ? 'written' : 'in the dry run'}, ${holds.length} held` +
      (plan.stop ? ', STOPPED' : '') + (writeError ? ', WRITE FAILED' : ''),
  );

  const base = { ...result, findings, ours, sources, written, applied: apply && written.length > 0, holds, stop: plan.stop, writeError };
  // Rule 6: every write is mailed, even a clean one. So is every hold, stop and difference.
  if (!findings.length && !written.length && !holds.length && !plan.stop && !writeError) return { ...base, emailed: false };

  const to = (process.env.JOB_HEALTH_ALERT_TO || process.env.ADMIN_EMAIL || '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);
  if (to.length === 0) throw new Error('[leadership-drift] something to report but neither JOB_HEALTH_ALERT_TO nor ADMIN_EMAIL is set');
  const parts = [
    writeError ? 'write failed' : '',
    written.length ? `${written.length} row${written.length === 1 ? '' : 's'} ${apply ? 'written' : 'in a dry run'}` : '',
    holds.length || plan.stop ? `${holds.length + (plan.stop ? 1 : 0)} held` : '',
    findings.length ? `${findings.length} difference${findings.length === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  const subject = `Congressional leadership: ${parts.join(', ')}`;
  const sent = await send({
    to, subject,
    html: renderEmail({ findings, written, apply, holds, stop: plan.stop, writeError, changes: plan.changes.filter((c) => writtenKeys.has(`${c.chamber}|${c.title}`)) }, now),
  });
  if (!sent) throw new Error(`[leadership-drift] there was something to report but the alert email was not sent`);
  log(`[leadership-drift] emailed ${to.join(', ')}`);
  if (writeError) throw new Error(`[leadership-drift] write failed and was rolled back: ${writeError}`);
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
  changes: Array<{ chamber: string; title: string; evidence: string }>;
}

export function renderEmail(p: EmailParts, now: Date): string {
  const out: string[] = [
    `<p>The weekly congressional leadership check (${now.toISOString()}) compared <code>essentials.legislative_leadership_roles</code>
with congress-legislators, senate.gov, house.gov and clerk.house.gov.</p>`,
  ];
  if (p.writeError) {
    out.push(`<p><strong>The write failed and was rolled back; nothing changed.</strong> ${escapeHtml(p.writeError)}</p>`);
  }
  if (p.written.length) {
    out.push(
      p.apply
        ? '<p><strong>Changes written</strong> (both sources agreed; old rows ended, never deleted):</p>'
        : '<p><strong>DRY RUN — nothing was written.</strong> With <code>LEADERSHIP_DRIFT_APPLY=1</code> the job would write:</p>',
    );
    out.push(ul(p.written));
    out.push('<p>What each source said:</p>' + ul(p.changes.map((c) => `${c.title}: ${c.evidence}`)));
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
against both sources, with a post-verify that names each holder. Get the operator's OK before applying it. A new title needs
its wording added to <code>TITLE_META</code> (backend/src/lib/leadershipDrift/plan.ts). A congress-legislators entry that is
simply out of date can be recorded in <code>ACCEPTED_DISAGREEMENTS</code> (rules.ts) so it is not mailed again.</p>`);
  }
  out.push('<p>The Render log of ev-jobs-leadership-drift lists every role compared, not only these.</p>');
  return out.join('\n');
}
