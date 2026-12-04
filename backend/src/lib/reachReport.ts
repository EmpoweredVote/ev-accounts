/**
 * Reach report helpers (ev-cto decision 0043). See scripts/reach-report.ts.
 *
 * 🔴 Figures that leave EV hide every count under 5 (SMALL_CELL): a small town's row in one month can point at one
 * household. Totals are left exact; a reader could subtract the shown rows from a total to recover a hidden one, so
 * share either the rows or the total for a small area, not both.
 */
export const SMALL_CELL = 5;

export function shown(n: number, internal: boolean): string {
  if (!internal && n > 0 && n < SMALL_CELL) return `<${SMALL_CELL}`;
  return n.toLocaleString('en-US');
}

export function markdownTable(header: string[], rows: string[][]): string {
  if (rows.length === 0) return '_No data yet._';
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), `|${header.map(() => '---').join('|')}|`, ...rows.map(line)].join('\n');
}

const STATE_FIPS: Record<string, string> = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL',
  '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME',
  '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH',
  '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND', '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI',
  '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT', '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI',
  '56': 'WY', '60': 'AS', '66': 'GU', '69': 'MP', '72': 'PR', '78': 'VI',
};

/** USPS state code from a 5-digit county FIPS code ('18105' → 'IN'); '?' when unknown. */
export function stateFromCountyFips(geoId: string): string {
  return STATE_FIPS[geoId.slice(0, 2)] ?? '?';
}

// ── Data and rendering, shared by scripts/reach-report.ts and the monthly email job (reachReportJob.ts) ──────────

interface Queryable {
  query<T = unknown>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface ReachData {
  members: Array<{ state: string; county: string; members: number; new_in_month: number }>;
  visits: Array<{ month: string; state: string; city: string; visits: number }>;
  range: { first: string | null; last: string | null };
}

export interface ReachOptions {
  internal: boolean;
  month: string | null;
}

const NO_COUNTY = '(no county saved)';

/** Read-only, small tables only. */
export async function loadReachData(db: Queryable, month: string | null): Promise<ReachData> {
  // Counties by their Census code, never the stored county_name (it held "Monroe County Treasurer" for Indiana
  // members until CA_0466). The official name comes from the county boundary (mtfcc G4020), the state from the code.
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
  const members = byCounty.rows
    .map((r) => ({
      state: r.county_geo_id ? stateFromCountyFips(r.county_geo_id) : '?',
      county: r.county_geo_id ? nameOf.get(r.county_geo_id) ?? `county ${r.county_geo_id}` : NO_COUNTY,
      members: r.members,
      new_in_month: r.new_in_month,
    }))
    .sort((a, b) => b.members - a.members || a.state.localeCompare(b.state) || a.county.localeCompare(b.county));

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
  return { members, visits: visits.rows, range: range.rows[0] ?? { first: null, last: null } };
}

interface Section {
  heading: string;
  note: string;
  header: string[];
  rows: string[][];
  footer?: string;
}

function sections(d: ReachData, o: ReachOptions): Section[] {
  const total = d.members.reduce((a, r) => a + r.members, 0);
  const noCounty = d.members.filter((r) => r.county === NO_COUNTY).reduce((a, r) => a + r.members, 0);
  return [
    {
      heading: 'Members by state and county',
      note: 'Real people with an account and a saved address. Each account counted once. Includes EV team and test accounts.',
      header: o.month ? ['State', 'County', 'Members', `New in ${o.month}`] : ['State', 'County', 'Members'],
      rows: d.members.map((r) =>
        o.month
          ? [r.state, r.county, shown(r.members, o.internal), shown(r.new_in_month, o.internal)]
          : [r.state, r.county, shown(r.members, o.internal)],
      ),
      footer: `Total members with a county: ${(total - noCounty).toLocaleString('en-US')} (plus ${shown(noCounty, o.internal)} without a saved address). This total includes EV team and test accounts: subtract them before sharing it outside EV.`,
    },
    {
      heading: 'Visits by state and city',
      note: `Page loads that looked up an approximate location, including ad-blocked visitors. Not people. Counted since ${d.range.first ?? '—'} (latest ${d.range.last ?? '—'}).`,
      header: ['Month', 'State', 'City', 'Visits'],
      rows: d.visits.map((r) => [r.month, r.state, r.city, shown(r.visits, o.internal)]),
    },
  ];
}

function title(o: ReachOptions): string {
  return `EV reach report${o.month ? ` — ${o.month}` : ''}`;
}

function audience(o: ReachOptions): string {
  return o.internal ? 'Internal: exact counts. Do not share as is.' : 'Shareable: counts under 5 are shown as "<5".';
}

export function reachMarkdown(d: ReachData, o: ReachOptions): string {
  const out = [`# ${title(o)}`, `_${audience(o)}_`];
  for (const s of sections(d, o)) {
    out.push('', `## ${s.heading}`, s.note, '', markdownTable(s.header, s.rows));
    if (s.footer) out.push('', s.footer);
  }
  return out.join('\n');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function reachHtml(d: ReachData, o: ReachOptions): string {
  const cell = 'style="border:1px solid #ccc;padding:4px 8px;text-align:left"';
  const parts = [`<h2>${esc(title(o))}</h2>`, `<p><em>${esc(audience(o))}</em></p>`];
  for (const s of sections(d, o)) {
    parts.push(`<h3>${esc(s.heading)}</h3>`, `<p>${esc(s.note)}</p>`);
    if (s.rows.length === 0) parts.push('<p><em>No data yet.</em></p>');
    else
      parts.push(
        `<table style="border-collapse:collapse"><tr>${s.header.map((h) => `<th ${cell}>${esc(h)}</th>`).join('')}</tr>` +
          s.rows.map((r) => `<tr>${r.map((c) => `<td ${cell}>${esc(c)}</td>`).join('')}</tr>`).join('') +
          '</table>',
      );
    if (s.footer) parts.push(`<p>${esc(s.footer)}</p>`);
  }
  return parts.join('\n');
}
