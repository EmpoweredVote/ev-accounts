/**
 * The decision behind `npm run db:apply-public` (scripts/apply-public-migration.mjs): may a Mac session apply this
 * migration without asking Chris?
 *
 * Chris's rule (2026-12-12): only writes that touch MEMBER DATA need his yes. Public civic data (votes, terms, offices,
 * bills, sources) goes ahead when its checks pass. The automatic GitHub pipeline (db-migration.yml) is switched off
 * (no API credits for its review step), so data changes are applied from Chris's Mac, through this gate.
 *
 * It reuses the workflow's router (routeFor), which fails toward `member`: a name, construct or measured table it
 * cannot clear sends the migration to Chris. Two passes, like the workflow:
 *   1. text   — before connecting: the migration and its read-back query, read as text.
 *   2. measured — after the dry run: the `touched:` line (every table the rolled-back transaction read or wrote).
 */
import { routeFor, parseTouched } from './db-migration-gate.mjs';

/** Pass 1. Returns { ok, reasons }. */
export function textGate({ sql, verify }) {
  const r = routeFor({ texts: [sql, verify] });
  return { ok: r.route === 'public', reasons: r.reasons };
}

/** Pass 2. `dryStatus` is the dry run's exit code, `dryOutput` its stdout+stderr. Returns { ok, reasons }. */
export function measuredGate({ sql, verify, dryStatus, dryOutput }) {
  if (dryStatus !== 0) return { ok: false, reasons: [`the dry run failed (exit ${dryStatus}); nothing was applied`] };
  const r = routeFor({ texts: [sql, verify], touched: parseTouched(dryOutput) });
  return { ok: r.route === 'public', reasons: r.reasons };
}
