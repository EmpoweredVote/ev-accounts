/**
 * stage5Roster.ts — who Stage 5 researches for one topic (season-topic-prep, design §4 and §5 step 1).
 *
 * Everyone in scope, one row per person: sitting officials at the levels the topic is asked at
 * (`inform.compass_topic_roles`), plus active candidates in upcoming races at those levels, plus the winners of
 * the last general election who do not sit yet: after election day they are no longer live candidates, and until they
 * take office they hold no seat, so both lists missed them (333 people on border-security, 2026-12-27). Also everyone whose
 * term on file starts within TERM_AHEAD_DAYS: many offices have no race on file, or were filled by appointment. Without them
 * 416 people had no result on any finished topic the moment their terms began (2027-01-01). A person who
 * holds two offices, or who sits and also runs, is ONE row (office_current_holder is politician-rooted
 * here and fans out, so the highest-level office is chosen in code). Nothing is dropped silently: an
 * active candidate with no politician record, an office whose level is unknown, and a level the topic is
 * not asked at are each reported through `onGap`.
 *
 * `leaving` says whether a sitting official is on their way out: `no` when they are a live candidate in an
 * upcoming race; `yes` only when their own seat has an upcoming race with live candidates on file and they
 * are not one of them; `unknown` otherwise. Race data is partial (2026-10-22: Massachusetts has 200 state
 * races on file and 4 candidates; Indiana 7 races), so a seat with no race on file, or a race with no
 * candidates loaded, says nothing. `unknown` gets the full search, so the error falls on the safe side.
 * Read-only.
 */
import { levelForDistrict, type Level, rolesForSeason, type TopicRoleRow } from '../../src/lib/topicApplicability.js';

/** How far ahead a term on file counts. January oaths run until late in the month, and research takes weeks. */
export const TERM_AHEAD_DAYS = 45;

type Query = (sql: string, params?: unknown[]) => Promise<{ rows: any[] }>;

export type RosterRow = {
  politician_id: string;
  full_name: string;
  office_id: string | null;
  level: Level;
  state: string | null;
  scope: 'sitting' | 'candidate' | 'both';
  leaving: 'yes' | 'no' | 'unknown';
  race_ids: string[];
  /** The office's title ("State Auditor"), so a coder knows what the seat can act on. Absent in rosters built
   *  before 2026-11-12, whose header has no `office` column. */
  office?: string;
};

export type RosterGap = { kind: 'candidate-no-politician' | 'winner-no-politician' | 'winner-inactive' | 'no-level' | 'level-out-of-scope'; id: string; note: string };

const LEVEL_RANK: Record<Level, number> = { federal: 5, state: 4, judicial: 3, local: 2, school: 1 };
const LEVELS: Level[] = ['federal', 'state', 'judicial', 'local', 'school'];

type OfficeFields = {
  office_id: string | null; chamber_id: string | null; district_type: string | null; is_judicial: boolean | null;
  district_label: string | null; office_labels: (string | null)[] | null; state: string | null;
};

/** The office's own title, else its chamber's name. */
const titleOf = (r: OfficeFields): string => (r.office_labels ?? []).find((x) => x && x.trim())?.trim() ?? '';

const levelOf = (r: OfficeFields): Level | null =>
  levelForDistrict(r.district_type ?? null, r.is_judicial ?? null, r.district_label ?? null, r.office_labels ?? []);

export async function loadRoster(
  q: Query, topicKey: string, onGap: (g: RosterGap) => void, opts: { asOf?: string; before?: string } = {},
): Promise<RosterRow[]> {
  const asOf = opts.asOf ?? new Date().toISOString().slice(0, 10);
  // Only this cycle counts (the 2026-11-03 general and its December runoffs): a 2027 municipal race on file must
  // not make a sitting official "leaving" and so never searched.
  const before = opts.before ?? '2027-01-01';
  const roles = await q(
    `-- stage5:roles
     SELECT r.role_scope FROM inform.compass_topic_roles r JOIN inform.compass_topics t ON t.id = r.topic_id
      WHERE t.topic_key = $1`,
    [topicKey],
  );
  // Stage 5 prepares the draft season, so a level that joins when it opens is researched now.
  const asked = new Set<string>(rolesForSeason(topicKey, roles.rows as TopicRoleRow[], 'draft').map((r) => r.role_scope));

  const officeCols = `o.id::text AS office_id, o.chamber_id::text AS chamber_id, d.district_type, d.is_judicial,
            d.label AS district_label, ARRAY[o.title, c.name] AS office_labels, upper(d.state) AS state`;
  const officeJoins = `LEFT JOIN essentials.districts d ON d.id = o.district_id
       LEFT JOIN essentials.chambers c ON c.id = o.chamber_id`;

  // Politician-rooted: one row per (person, office) here; the highest level is chosen below.
  const sitting = await q(
    `-- stage5:sitting
     SELECT och.politician_id::text AS politician_id, p.full_name, ${officeCols}
       FROM essentials.office_current_holder och
       JOIN essentials.politicians p ON p.id = och.politician_id
       JOIN essentials.offices o ON o.id = och.office_id
       ${officeJoins}
      WHERE och.politician_id IS NOT NULL`,
  );
  const candidates = await q(
    `-- stage5:candidates
     SELECT rc.id::text AS candidate_id, rc.politician_id::text AS politician_id, rc.full_name, r.id::text AS race_id, ${officeCols}
       FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id
       JOIN essentials.elections e ON e.id = r.election_id
       LEFT JOIN essentials.offices o ON o.id = r.office_id
       ${officeJoins}
      WHERE rc.candidate_status = 'active' AND essentials.is_live_candidate(rc.candidate_status, rc.result)
        AND e.election_date >= $1::date AND e.election_date < $2::date`,
    [asOf, before],
  );
  // Winners not seated yet. 120 days covers a November election until the last January and February oaths; a primary
  // win is not a seat.
  const winners = await q(
    `-- stage5:winners
     SELECT rc.id::text AS candidate_id, rc.politician_id::text AS politician_id, coalesce(p.full_name, rc.full_name) AS full_name,
            p.is_active AS active, r.id::text AS race_id, ${officeCols}
       FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id
       JOIN essentials.elections e ON e.id = r.election_id
       LEFT JOIN essentials.politicians p ON p.id = rc.politician_id
       LEFT JOIN essentials.offices o ON o.id = r.office_id
       ${officeJoins}
      WHERE rc.result = 'won' AND e.election_type <> 'primary'
        AND e.election_date < $1::date AND e.election_date >= $1::date - 120`,
    [asOf],
  );
  const starting = await q(
    `-- stage5:starting
     SELECT ot.politician_id::text AS politician_id, p.full_name, ot.term_start::text AS term_start, ${officeCols}
       FROM essentials.office_terms ot
       JOIN essentials.politicians p ON p.id = ot.politician_id
       JOIN essentials.offices o ON o.id = ot.office_id
       ${officeJoins}
      WHERE p.is_active AND ot.term_start > $1::date AND ot.term_start <= $1::date + $2::int -- @term-start-ok: only terms still to begin; undated terms are already in the sitting query
      ORDER BY ot.term_start, ot.politician_id`,
    [asOf, TERM_AHEAD_DAYS],
  );
  const upcoming = await q(
    `-- stage5:upcoming
     SELECT r.office_id::text AS office_id,
            count(rc.id) FILTER (WHERE rc.candidate_status = 'active'
                                   AND essentials.is_live_candidate(rc.candidate_status, rc.result))::int AS candidates
       FROM essentials.races r
       JOIN essentials.elections e ON e.id = r.election_id
       LEFT JOIN essentials.race_candidates rc ON rc.race_id = r.id
      WHERE e.election_date >= $1::date AND e.election_date < $2::date AND r.office_id IS NOT NULL
      GROUP BY r.office_id`,
    [asOf, before],
  );
  // Seats whose upcoming race has live candidates on file: only for these can "not on the ballot" mean leaving.
  const ballotKnown = new Set<string>(upcoming.rows.filter((r) => Number(r.candidates) > 0).map((r) => r.office_id));

  const byPerson = new Map<string, RosterRow & { _rank: number }>();
  const candidacies = new Map<string, { race_id: string; office_id: string | null }[]>();

  const place = (id: string, name: string, r: OfficeFields) => {
    const level = levelOf(r);
    if (!level) { onGap({ kind: 'no-level', id, note: `${name}: office ${r.office_id ?? '(none)'} has no known level` }); return null; }
    if (!asked.has(level)) { onGap({ kind: 'level-out-of-scope', id, note: `${name}: ${level} is not asked on this topic` }); return null; }
    return level;
  };

  for (const r of sitting.rows) {
    const level = place(r.politician_id, r.full_name, r);
    if (!level) continue;
    const old = byPerson.get(r.politician_id);
    if (old && old._rank >= LEVEL_RANK[level]) continue;
    byPerson.set(r.politician_id, {
      politician_id: r.politician_id, full_name: r.full_name, office_id: r.office_id, level, state: r.state || null,
      scope: 'sitting', leaving: 'unknown', race_ids: [], office: titleOf(r), _rank: LEVEL_RANK[level],
    });
  }

  for (const r of candidates.rows) {
    if (!r.politician_id) {
      onGap({ kind: 'candidate-no-politician', id: r.candidate_id, note: `${r.full_name}: active candidate in race ${r.race_id} with no politician record` });
      continue;
    }
    const list = candidacies.get(r.politician_id) ?? [];
    list.push({ race_id: r.race_id, office_id: r.office_id });
    candidacies.set(r.politician_id, list);
    const existing = byPerson.get(r.politician_id);
    if (existing) continue;
    const level = place(r.politician_id, r.full_name, r);
    if (!level) continue;
    byPerson.set(r.politician_id, {
      politician_id: r.politician_id, full_name: r.full_name, office_id: r.office_id, level, state: r.state || null,
      scope: 'candidate', leaving: 'no', race_ids: [], office: titleOf(r), _rank: LEVEL_RANK[level],
    });
  }

  const won = new Map<string, Set<string>>();
  for (const r of winners.rows) {
    if (!r.politician_id) {
      onGap({ kind: 'winner-no-politician', id: r.candidate_id, note: `${r.full_name}: won race ${r.race_id}, no politician record (a re-elected official may be here under the same name)` });
      continue;
    }
    if (won.has(r.politician_id)) { won.get(r.politician_id)!.add(r.race_id); continue; }
    if (byPerson.has(r.politician_id)) continue;
    if (r.active === false) {
      onGap({ kind: 'winner-inactive', id: r.politician_id, note: `${r.full_name}: won race ${r.race_id}, but the record is inactive; look for a second record of the same person` });
      continue;
    }
    const level = place(r.politician_id, r.full_name, r);
    if (!level) continue;
    won.set(r.politician_id, new Set([r.race_id]));
    byPerson.set(r.politician_id, {
      politician_id: r.politician_id, full_name: r.full_name, office_id: r.office_id, level, state: r.state || null,
      scope: 'candidate', leaving: 'no', race_ids: [], office: titleOf(r), _rank: LEVEL_RANK[level],
    });
  }

  const early = new Set<string>();
  for (const r of starting.rows) {
    const old = byPerson.get(r.politician_id);
    if (old && !early.has(r.politician_id)) continue;
    const level = place(r.politician_id, r.full_name, r);
    if (!level || (old && old._rank >= LEVEL_RANK[level])) continue;
    early.add(r.politician_id);
    byPerson.set(r.politician_id, {
      politician_id: r.politician_id, full_name: r.full_name, office_id: r.office_id, level, state: r.state || null,
      scope: 'candidate', leaving: 'no', race_ids: [], office: titleOf(r), _rank: LEVEL_RANK[level],
    });
  }

  const out: RosterRow[] = [];
  for (const row of byPerson.values()) {
    const runs = candidacies.get(row.politician_id) ?? [];
    row.race_ids = [...new Set([...runs.map((c) => c.race_id), ...(won.get(row.politician_id) ?? [])])].sort();
    if (row.scope === 'sitting') {
      if (runs.length) row.scope = 'both';
      if (runs.length) row.leaving = 'no';
      else if (row.office_id && ballotKnown.has(row.office_id)) row.leaving = 'yes';
      else row.leaving = 'unknown';
    }
    const { politician_id, full_name, office_id, level, state, scope, leaving, race_ids, office } = row;
    out.push({ politician_id, full_name, office_id, level, state, scope, leaving, race_ids, office });
  }
  return out.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || (a.state ?? '').localeCompare(b.state ?? '') || a.full_name.localeCompare(b.full_name));
}

// ---- tsv --------------------------------------------------------------------------------------

export const ROSTER_COLUMNS = ['politician_id', 'full_name', 'office_id', 'level', 'state', 'scope', 'leaving', 'race_ids', 'office'] as const;
/** The header before the `office` column (2026-11-12); still read, so older rosters keep working. */
const OLD_COLUMNS = ROSTER_COLUMNS.slice(0, 8);

const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ');

export function formatRosterTsv(rows: RosterRow[]): string {
  const lines = rows.map((r) => [r.politician_id, clean(r.full_name), r.office_id ?? '', r.level, r.state ?? '', r.scope, r.leaving, r.race_ids.join(','), clean(r.office ?? '')].join('\t'));
  return [ROSTER_COLUMNS.join('\t'), ...lines].join('\n') + '\n';
}

export function parseRosterTsv(text: string): RosterRow[] {
  const lines = text.split('\n').filter((l) => l.trim());
  const withOffice = lines[0] === ROSTER_COLUMNS.join('\t');
  if (!withOffice && lines[0] !== OLD_COLUMNS.join('\t')) throw new Error(`roster.tsv: header must be: ${ROSTER_COLUMNS.join(' ')}`);
  return lines.slice(1).map((line, i) => {
    const c = line.split('\t');
    const [politician_id, full_name, office_id, level, state, scope, leaving, race_ids, office] = c;
    if (!LEVELS.includes(level as Level)) throw new Error(`roster.tsv line ${i + 2}: bad level "${level}"`);
    if (!['sitting', 'candidate', 'both'].includes(scope)) throw new Error(`roster.tsv line ${i + 2}: bad scope "${scope}"`);
    if (!['yes', 'no', 'unknown'].includes(leaving)) throw new Error(`roster.tsv line ${i + 2}: bad leaving "${leaving}"`);
    return {
      politician_id, full_name, office_id: office_id || null, level: level as Level, state: state || null,
      scope: scope as RosterRow['scope'], leaving: leaving as RosterRow['leaving'], race_ids: race_ids ? race_ids.split(',') : [],
      ...(withOffice ? { office: office ?? '' } : {}),
    };
  });
}

/** Fill blank `office` titles from the offices table by office_id (title, else chamber name), for a roster built before
 *  the column existed or one whose titles were added by hand. Nothing else changes: same rows, same order. Returns the
 *  new text, how many it filled, and how many stay blank (no office_id, or an office with no title or chamber). */
export async function fillOfficeTitles(q: Query, text: string): Promise<{ text: string; filled: number; blank: number }> {
  const rows = parseRosterTsv(text);
  const want = [...new Set(rows.filter((r) => !r.office?.trim() && r.office_id).map((r) => r.office_id!))];
  if (!want.length && rows.every((r) => r.office?.trim())) return { text, filled: 0, blank: 0 };
  const titles = new Map<string, string>();
  if (want.length) {
    const res = await q(`-- stage5:office-titles
      SELECT o.id::text AS office_id, ARRAY[o.title, c.name] AS office_labels
        FROM essentials.offices o LEFT JOIN essentials.chambers c ON c.id = o.chamber_id
       WHERE o.id = ANY($1::uuid[])`, [want]);
    for (const r of res.rows) titles.set(r.office_id, titleOf(r));
  }
  let filled = 0;
  for (const r of rows) {
    if (r.office?.trim()) continue;
    const t = r.office_id ? titles.get(r.office_id) ?? '' : '';
    r.office = t;
    if (t) filled += 1;
  }
  return { text: formatRosterTsv(rows), filled, blank: rows.filter((r) => !r.office?.trim()).length };
}

export function rosterCounts(rows: RosterRow[]) {
  const byLevel = Object.fromEntries(LEVELS.map((l) => [l, 0])) as Record<Level, number>;
  const byState: Record<string, number> = {};
  const byScope = { sitting: 0, candidate: 0, both: 0 };
  const leaving = { yes: 0, no: 0, unknown: 0 };
  for (const r of rows) {
    byLevel[r.level]++;
    const s = r.state ?? '(none)';
    byState[s] = (byState[s] ?? 0) + 1;
    byScope[r.scope]++;
    leaving[r.leaving]++;
  }
  return { byLevel, byState, byScope, leaving };
}
