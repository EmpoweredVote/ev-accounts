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
import { markdownTable, shown, stateFromCountyFips } from '../src/lib/reachReport.js';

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
  // Counties by their Census code, never the stored county_name: that column holds "Monroe County Treasurer" for
  // Indiana members (seen 2026-12-04). The official name comes from the county boundary (mtfcc G4020) and the
  // state from the code's first two digits.
  const byCounty = await db.query<{ county_geo_id: string | null; members: number; new_in_month: number }>(
    `WITH m AS (
       SELECT cp.user_id, cp.county_geo_id, cp.created_at AS since
         FROM connect.connected_profiles cp
       UNION ALL
       SELECT aj.user_id, aj.county_geo_id, aj.resolved_at
         FROM inform.account_jurisdictions aj
        WHERE NOT EXISTS (SELECT 1 FROM connect.connected_profiles cp WHERE cp.user_id = aj.user_id)
     )
     SELECT m.county_geo_id,
            count(*)::int AS members,
            count(*) FILTER (WHERE $1::text IS NOT NULL AND to_char(m.since, 'YYYY-MM') = $1)::int AS new_in_month
       FROM m JOIN public.users u ON u.id = m.user_id
      GROUP BY 1`,
    [month],
  );
  const ids = byCounty.rows.map((r) => r.county_geo_id).filter((x): x is string => !!x);
  const names = await db.query<{ geo_id: string; name: string }>(
    `SELECT DISTINCT ON (geo_id) geo_id, name FROM essentials.geofence_boundaries
      WHERE mtfcc = 'G4020' AND geo_id = ANY($1::text[]) ORDER BY geo_id`,
    [ids],
  );
  const nameOf = new Map(names.rows.map((r) => [r.geo_id, r.name]));
  const members = {
    rows: byCounty.rows
      .map((r) => ({
        state: r.county_geo_id ? stateFromCountyFips(r.county_geo_id) : '?',
        county: r.county_geo_id ? nameOf.get(r.county_geo_id) ?? `county ${r.county_geo_id}` : '(no county saved)',
        members: r.members,
        new_in_month: r.new_in_month,
      }))
      .sort((a, b) => b.members - a.members || a.state.localeCompare(b.state) || a.county.localeCompare(b.county)),
  };

  const visits = await db.query<{ month: string; state: string; city: string; visits: number }>(
    `SELECT to_char(day, 'YYYY-MM') AS month,
            CASE WHEN country = 'US' THEN coalesce(nullif(region, ''), '?') ELSE 'Outside the US' END AS state,
            CASE WHEN country = 'US' THEN coalesce(nullif(city, ''), '?') ELSE '' END AS city,
            sum(visits)::int AS visits
       FROM ops.visitor_reach_daily
      WHERE $1::text IS NULL OR to_char(day, 'YYYY-MM') = $1
      GROUP BY 1, 2, 3 ORDER BY 1 DESC, 4 DESC`,
    [month],
  );
  const range = await db.query<{ first: string | null; last: string | null }>(
    `SELECT min(day)::text AS first, max(day)::text AS last FROM ops.visitor_reach_daily`,
  );

  const out: string[] = [];
  out.push(`# EV reach report${month ? ` — ${month}` : ''}`);
  out.push(internal ? '_Internal: exact counts. Do not share as is._' : '_Shareable: counts under 5 are shown as "<5"._');
  out.push('');
  out.push('## Members by state and county');
  out.push('Real people with an account and a saved address. Each account counted once. Includes EV team and test accounts.');
  out.push('');
  const memberTotal = members.rows.reduce((a, r) => a + r.members, 0);
  out.push(
    markdownTable(
      month ? ['State', 'County', 'Members', `New in ${month}`] : ['State', 'County', 'Members'],
      members.rows.map((r) =>
        month
          ? [r.state, r.county, shown(r.members, internal), shown(r.new_in_month, internal)]
          : [r.state, r.county, shown(r.members, internal)],
      ),
    ),
  );
  out.push('');
  const noCounty = members.rows.filter((r) => r.county === '(no county saved)').reduce((a, r) => a + r.members, 0);
  out.push(`Total members with a county: ${(memberTotal - noCounty).toLocaleString('en-US')} (plus ${shown(noCounty, internal)} without a saved address)`);
  out.push('');
  out.push('## Visits by state and city');
  out.push(
    `Page loads that looked up an approximate location, including ad-blocked visitors. Not people. Counted since ${range.rows[0]?.first ?? '—'} (latest ${range.rows[0]?.last ?? '—'}).`,
  );
  out.push('');
  out.push(
    markdownTable(
      ['Month', 'State', 'City', 'Visits'],
      visits.rows.map((r) => [r.month, r.state, r.city, shown(r.visits, internal)]),
    ),
  );
  console.log(out.join('\n'));
} finally {
  await db.end();
}
