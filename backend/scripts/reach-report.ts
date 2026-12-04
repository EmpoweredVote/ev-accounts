/**
 * Reach report for funders (ev-cto decision 0043).
 *
 *   npm run reach:report --prefix backend                  # shareable: counts under 5 shown as "<5"
 *   npm run reach:report --prefix backend -- --internal    # exact counts, for EV only
 *   npm run reach:report --prefix backend -- --month 2026-12
 *
 * Two figures, never mixed:
 *   1. MEMBERS by state and county — real people. Each account counted once: a Connected profile's county
 *      (connect.connected_profiles), else a basic account's (inform.account_jurisdictions, CA_0368). Counties come
 *      from the address the member saved; no address is read here, only the stored county name.
 *      ⚠ Includes EV's own team and test accounts; say so, or subtract them, when you report.
 *   2. VISITS by state and city — page loads that looked up a location, including ad-blocked visitors
 *      (ops.visitor_reach_daily, CA_0465). Not people: one browser can make many visits. Location from an IP is
 *      approximate (reliable for state, usually right for city).
 *
 * Read-only, small tables only (no aggregate over the big tables).
 */
import pg from 'pg';
import { loadReachData, reachMarkdown } from '../src/lib/reachReport.js';

const args = process.argv.slice(2);
const internal = args.includes('--internal');
const monthArg = args[args.indexOf('--month') + 1];
const month = args.includes('--month') && /^\d{4}-\d{2}$/.test(monthArg ?? '') ? monthArg! : null;
if (args.includes('--month') && !month) {
  console.error('--month needs YYYY-MM');
  process.exit(2);
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  console.log(reachMarkdown(await loadReachData(db, month), { internal, month }));
} finally {
  await db.end();
}
