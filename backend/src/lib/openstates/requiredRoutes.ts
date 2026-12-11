/**
 * requiredRoutes.ts — sessions whose stored rows came through a `convert.py --override-routes` file, and so must be
 * planned with one (backend/data/bill-history/required-routes.tsv; bill-history follow-ups run 4, T1).
 *
 * The importer reads a routes file's rows (overrideRoutes.ts) and writes each bill's sponsor from the plan. A run over
 * such a session WITHOUT the file plans no lead where the file named one, and writes NULL over the stored lead (North
 * Dakota 65th-67S1: 820 leads, CA_0718; Michigan 2017-2020: 1,790, CA_0721), or plans a vote or sponsorship under the
 * person the dump wrongly names (a second row beside the routed one). planOpenStatesImport calls checkRequiredRoutes
 * for every session it will plan, before it reads the dump or the database, so openstates-import.ts,
 * openstates-merge.ts and bill-copies-cleanup.ts all refuse such a run.
 *
 * `needs`:
 *   leads   the routes file must name at least one lead sponsor (`leads`) of the session.
 *   routes  the routes file must hold at least one vote, sponsorship or lead row of the session.
 * A routes file written before the current name_overrides.json is already refused as stale by readOverrideRoutes
 * (its name_overrides_sha256), and one for another extract likewise; this check adds that the file is one for THIS
 * session's kind of rows (an older ND file without leads holds ND 65 votes and would otherwise pass).
 *
 * A deliberate run without the file (a control, a dry run to see the plan without the routes) passes
 * `--without-required-routes "<written reason>"`: the reason must be at least MIN_REASON characters, and it is printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OverrideRoutes } from './overrideRoutes.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** src/lib/openstates → backend/data/bill-history (also right from dist/lib/openstates). */
export const REQUIRED_ROUTES_PATH = path.resolve(HERE, '../../../data/bill-history/required-routes.tsv');
export const WAIVER_FLAG = '--without-required-routes';
export const MIN_REASON = 20;

export interface RequiredRoute {
  state: string;
  /** The Open States session identifier. */
  identifier: string;
  needs: 'leads' | 'routes';
  /** The reviewed routes file the session was last written with (path from ~/Documents/GitHub), named in the refusal. */
  routesFile: string;
  /** Why: the migration or PR that wrote the routed rows, and what a run without the file would do. */
  reason: string;
}

const HEADER = ['state', 'openstates_identifier', 'needs', 'routes_file', 'reason'];

/** Strict: a malformed row throws, because a dropped row would let a run blank the session it names. */
export function parseRequiredRoutes(text: string): RequiredRoute[] {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() && !l.startsWith('#'));
  if (!lines.length || lines[0] !== HEADER.join('\t')) throw new Error(`required-routes.tsv: the header must be ${HEADER.join(' | ')}`);
  const out: RequiredRoute[] = [];
  const seen = new Set<string>();
  for (const line of lines.slice(1)) {
    const f = line.split('\t');
    if (f.length !== HEADER.length) throw new Error(`required-routes.tsv: ${f.length} columns, not ${HEADER.length}: ${line}`);
    const [state, identifier, needs, routesFile, reason] = f.map((x) => x.trim());
    if (!/^[A-Z]{2}$/.test(state) || !identifier) throw new Error(`required-routes.tsv: bad state or session: ${line}`);
    if (needs !== 'leads' && needs !== 'routes') throw new Error(`required-routes.tsv: needs must be leads or routes, not ${needs}: ${line}`);
    if (!routesFile) throw new Error(`required-routes.tsv: no routes file named: ${line}`);
    if (!reason) throw new Error(`required-routes.tsv: no reason given: ${line}`);
    const key = `${state} ${identifier}`;
    if (seen.has(key)) throw new Error(`required-routes.tsv: ${key} is listed twice`);
    seen.add(key);
    out.push({ state, identifier, needs, routesFile, reason });
  }
  return out;
}

export function loadRequiredRoutes(file = REQUIRED_ROUTES_PATH): RequiredRoute[] {
  return parseRequiredRoutes(fs.readFileSync(file, 'utf8'));
}

export class RequiredRoutesError extends Error {}

/**
 * The listed sessions among `identifiers` the routes file does not cover. Throws (RequiredRoutesError) when any is
 * uncovered, unless `waiver` is a written reason (MIN_REASON characters or more); then returns the problems, which the
 * caller prints. Returns [] when every listed session is covered.
 */
export function checkRequiredRoutes(o: { state: string; identifiers: string[]; routes?: OverrideRoutes; registry: RequiredRoute[]; waiver?: string }): string[] {
  const problems: string[] = [];
  for (const id of o.identifiers) {
    const r = o.registry.find((x) => x.state === o.state && x.identifier === id);
    if (!r) continue;
    const why = `${r.state} ${r.identifier} needs --override-routes (backend/data/bill-history/required-routes.tsv: ${r.reason})`;
    if (!o.routes) {
      problems.push(`${why}. No routes file was given. Pass --override-routes ${r.routesFile} (rebuilt with convert.py --override-routes if name_overrides.json changed since).`);
      continue;
    }
    const leads = Object.values(o.routes.leads ?? {}).some((l) => l.session === id);
    const rows = leads || [o.routes.votes, o.routes.sponsorships].some((m) => Object.values(m ?? {}).some((x) => x.session === id));
    if (r.needs === 'leads' && !leads) {
      problems.push(`${why}. The routes file given names no lead sponsor of ${id}: it is not the file the leads came from. Pass ${r.routesFile} or a rebuild of it.`);
    } else if (r.needs === 'routes' && !rows) {
      problems.push(`${why}. The routes file given holds no row of ${id}. Pass ${r.routesFile} or a rebuild of it.`);
    }
  }
  if (!problems.length) return [];
  if (o.waiver !== undefined) {
    if (o.waiver.trim().length < MIN_REASON) {
      throw new RequiredRoutesError(`${WAIVER_FLAG} needs a written reason of at least ${MIN_REASON} characters (got ${JSON.stringify(o.waiver)}).`);
    }
    return problems;
  }
  throw new RequiredRoutesError(`refused:\n  ${problems.join('\n  ')}\n  A deliberate run without it: ${WAIVER_FLAG} "<written reason>".`);
}
