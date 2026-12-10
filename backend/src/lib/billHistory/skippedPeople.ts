/**
 * skippedPeople — the list of past votes the bill-history loaders skipped, and whose they are ("auto-fill on add",
 * Chris's ruling 2026-12-09, bill-history follow-ups run 2 decision 1).
 *
 * The rule (ADR 0010 § 5): we create no politician row for a former legislator who holds no office we track. A loader
 * skips such a person's votes and sponsorships. This module keeps those skips in one checked-in file,
 * backend/data/bill-history/skipped-people.tsv (one row per person per session per loader), so that when a migration
 * (or the weekly seat sync) later adds or links that person, their past votes load from the list:
 *
 *   - findPending: list rows whose source id (Open States person id, LegiScan people_id) now has a TRUSTED id-map row
 *     ('seat', 'id_crosswalk', 'manual', on one politician) and whose session holds none of that person's votes
 *     (or, for a row with no votes, none of their sponsorships). Those are "pending".
 *   - planFills: the loader commands that fill them, Open States first (the base of every session), then the LegiScan
 *     step of the same session (supplement: add-only; disk-loaded session: --only-people).
 *
 * Why a checked-in TSV and not a table: the list is written by people running loaders on a Mac and read by a script
 * and by the weekly `member-ids` job; a file is reviewed in the PR that changes it, needs no migration, grants or RLS,
 * and the job already reads files from data/bill-history (session-crosswalk.tsv). It holds names and seats that the
 * legislatures and LegiScan publish, nothing private.
 *
 * Sessions the weekly LegiScan job owns are not in the list: that job re-plans its sessions when the id map changes.
 */

export type Loader = 'openstates-import' | 'legiscan-supplement' | 'legiscan-disk-import';
export const LOADER_ORDER: Loader[] = ['openstates-import', 'legiscan-supplement', 'legiscan-disk-import'];

export interface SkippedRow {
  state: string;
  /** Whose id personId is: 'openstates' (ocd-person/…) or 'legiscan' (people_id). Also the id-map id_type. */
  source: 'openstates' | 'legiscan';
  loader: Loader;
  /** essentials.legislative_sessions.id the loader writes into. */
  sessionId: string;
  /** The session as the loader takes it: the Open States identifier (openstates-import, supplement) or the LegiScan id. */
  session: string;
  legiscanSession: string;
  /** Extra loader flags the session's own load used (e.g. --no-chamber, --chamber lower). */
  flags: string;
  personId: string;
  name: string;
  /** Chamber or role and district, as the source gives them. */
  role: string;
  district: string;
  votes: number;
  sponsorships: number;
  /** The loader's skip reason (not_held, name_only, two_people). */
  reason: string;
  /** The report the row was read from (relative to .planning/research/bill-history). */
  report: string;
}

const COLUMNS: (keyof SkippedRow)[] = ['state', 'source', 'loader', 'sessionId', 'session', 'legiscanSession', 'flags',
  'personId', 'name', 'role', 'district', 'votes', 'sponsorships', 'reason', 'report'];
const HEADER = [
  '# Skipped past votes, and whose they are (backend/src/lib/billHistory/skippedPeople.ts; bill-history run 2, decision 1).',
  '# One row per person per session per loader. Built by scripts/bill-history/skipped-people.ts build from the loaders\' reports.',
  '# When a migration or the seat sync links one of these ids, run: npx tsx scripts/bill-history/fill-on-add.ts (dry run first).',
  COLUMNS.join('\t'),
];

const sortKey = (r: SkippedRow) => [r.state, LOADER_ORDER.indexOf(r.loader), r.session, r.source, r.personId].join('\u0001');

export function formatSkippedList(rows: SkippedRow[]): string {
  const lines = [...rows].sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0)).map((r) =>
    COLUMNS.map((c) => {
      const v = String(r[c] ?? '');
      if (/[\t\n\r]/.test(v)) throw new Error(`skipped-people: a tab or newline in ${c} of ${r.state} ${r.session} ${r.personId}`);
      return v;
    }).join('\t'));
  return [...HEADER, ...lines].join('\n') + '\n';
}

export function parseSkippedList(text: string): SkippedRow[] {
  const out: SkippedRow[] = [];
  const lines = text.split('\n').filter((l) => l.length && !l.startsWith('#'));
  const [head, ...body] = lines;
  if (head !== COLUMNS.join('\t')) throw new Error('skipped-people: the header row is not the expected columns');
  body.forEach((l, i) => {
    const f = l.split('\t');
    if (f.length !== COLUMNS.length) throw new Error(`skipped-people: line ${i + 1} has ${f.length} columns, not ${COLUMNS.length}`);
    const r = Object.fromEntries(COLUMNS.map((c, k) => [c, f[k]])) as unknown as SkippedRow;
    r.votes = Number(r.votes);
    r.sponsorships = Number(r.sponsorships);
    out.push(r);
  });
  return out;
}

const groupKey = (r: SkippedRow) => `${r.loader}|${r.state}|${r.session}|${r.sessionId}|${r.legiscanSession}`;

/** A report replaces every row of the sessions it covers; rows of other sessions stay. */
export function mergeLists(existing: SkippedRow[], incoming: SkippedRow[]): SkippedRow[] {
  const covered = new Set(incoming.map(groupKey));
  return [...existing.filter((r) => !covered.has(groupKey(r))), ...incoming];
}

// ---------- rows from reports ----------

interface ReportPerson { peopleId: number | string; name: string; role?: string; district?: string; reason: string; votes: number; sponsorships: number }
export interface SupplementReport {
  state: string; identifier: string; legiscanSession: number | string; sessionId: string; mode: string;
  ignoreChamber?: boolean; pairedOnly?: boolean; foldedFrom?: string | null; storedTotalsUnknown?: boolean; carryOver?: boolean;
  skippedPeople: ReportPerson[];
}

export function supplementFlags(r: Pick<SupplementReport, 'ignoreChamber' | 'pairedOnly' | 'foldedFrom' | 'storedTotalsUnknown' | 'carryOver' | 'legiscanSession'>): string {
  const f: string[] = [];
  if (r.ignoreChamber) f.push('--no-chamber');
  if (r.foldedFrom) f.push('--legiscan-session', String(r.legiscanSession), '--folded-from', r.foldedFrom);
  if (r.pairedOnly) f.push('--paired-only');
  if (r.storedTotalsUnknown) f.push('--stored-totals-unknown');
  if (r.carryOver) f.push('--carry-over');
  return f.join(' ');
}

export function rowsFromSupplementReport(r: SupplementReport, report: string): SkippedRow[] {
  if (r.mode === 'control') throw new Error(`${report}: a control report plans a tampered session; not a list source`);
  const flags = supplementFlags(r);
  return (r.skippedPeople ?? []).filter((p) => p.votes + p.sponsorships > 0).map((p) => ({
    state: r.state, source: 'legiscan', loader: 'legiscan-supplement', sessionId: r.sessionId, session: r.identifier,
    legiscanSession: String(r.legiscanSession), flags, personId: String(p.peopleId), name: p.name, role: p.role ?? '',
    district: p.district ?? '', votes: p.votes, sponsorships: p.sponsorships, reason: p.reason, report,
  }));
}

interface UnmatchedPerson { personId: string; name: string; reason: string; votes: number; sponsorships: number }
export interface OpenStatesPlanReport { identifier: string; status: string; unmatched: UnmatchedPerson[] }

/** Open States unmatched people with a person id (a name-only row can never be filled by id). */
export function rowsFromOpenStatesPlans(state: string, plans: OpenStatesPlanReport[], sessionIds: Map<string, string>,
  seats: Map<string, { role: string; district: string }>, report: string): SkippedRow[] {
  const out: SkippedRow[] = [];
  for (const p of plans) {
    if (p.status !== 'load') continue;
    const people = (p.unmatched ?? []).filter((u) => u.personId.startsWith('ocd-person/') && u.votes + u.sponsorships > 0);
    if (!people.length) continue;
    const sessionId = sessionIds.get(p.identifier);
    if (!sessionId) throw new Error(`${state} ${p.identifier}: no session row in the database for this Open States session`);
    for (const u of people) {
      const seat = seats.get(u.personId);
      out.push({ state, source: 'openstates', loader: 'openstates-import', sessionId, session: p.identifier, legiscanSession: '',
        flags: '', personId: u.personId, name: u.name, role: seat?.role ?? '', district: seat?.district ?? '', votes: u.votes,
        sponsorships: u.sponsorships, reason: u.reason, report });
    }
  }
  return out;
}

export interface DiskImportReport {
  state: string;
  sessions: { identifier: string; unmatched: UnmatchedPerson[] }[];
  leads?: { peopleId: number | string; role?: string; district?: string }[];
}

export function rowsFromDiskImportReport(r: DiskImportReport, sessionIds: Map<string, string>, flags: string, report: string): SkippedRow[] {
  const seat = new Map((r.leads ?? []).map((l) => [String(l.peopleId), l]));
  const out: SkippedRow[] = [];
  for (const s of r.sessions) {
    const people = (s.unmatched ?? []).filter((u) => u.votes + u.sponsorships > 0);
    if (!people.length) continue;
    const sessionId = sessionIds.get(s.identifier);
    if (!sessionId) throw new Error(`${r.state} LegiScan ${s.identifier}: no session row in the database`);
    for (const u of people) {
      const l = seat.get(String(u.personId));
      out.push({ state: r.state, source: 'legiscan', loader: 'legiscan-disk-import', sessionId, session: s.identifier,
        legiscanSession: s.identifier, flags, personId: String(u.personId), name: u.name, role: l?.role ?? '',
        district: l?.district ?? '', votes: u.votes, sponsorships: u.sponsorships, reason: u.reason, report });
    }
  }
  return out;
}

/**
 * A disk-loaded session's people linked AFTER its load whose votes it still lacks. A fresh dry run counts them as held, so
 * they appear in no skipped list (WI 2020S1 Chris Taylor, IN 2017-2023 Alting and Barrett, found 2026-12-09). The build
 * adds them from the dataset's own vote counts and the stored votes by politician (reason `linked_not_loaded`).
 */
export function linkedNotLoadedRows(a: {
  state: string; session: string; sessionId: string; flags: string; report: string;
  people: { peopleId: string; name: string; role: string; district: string; votes: number }[];
  bridge: Map<string, string>; storedVotes: Map<string, number>;
}): SkippedRow[] {
  return a.people.filter((p) => p.votes > 0 && a.bridge.has(p.peopleId) && !((a.storedVotes.get(a.bridge.get(p.peopleId)!) ?? 0) > 0)).map((p) => ({
    state: a.state, source: 'legiscan', loader: 'legiscan-disk-import', sessionId: a.sessionId, session: a.session,
    legiscanSession: a.session, flags: a.flags, personId: p.peopleId, name: p.name, role: p.role, district: p.district,
    votes: p.votes, sponsorships: 0, reason: 'linked_not_loaded', report: a.report,
  }));
}

// ---------- who is pending ----------

export const TRUSTED_METHODS = ['seat', 'id_crosswalk', 'manual'];
export interface IdMapRow { idType: string; idValue: string; politicianId: string; method: string }
/** Stored rows of one politician in one session (key `${politicianId}|${sessionId}`). */
export interface StoredCounts { votes: number; legiscanVotes: number; links: number }
export interface Pending { row: SkippedRow; politicianId: string; legiscanVotes: number }

/** The trusted bridge: (id_type:id_value) -> the one politician it names. An id on two politicians is no link. */
export function trustedBridge(idMap: IdMapRow[]): Map<string, string> {
  const by = new Map<string, Set<string>>();
  for (const m of idMap) {
    if (!TRUSTED_METHODS.includes(m.method)) continue;
    const k = `${m.idType}:${m.idValue}`;
    const s = by.get(k) ?? new Set<string>();
    s.add(m.politicianId);
    by.set(k, s);
  }
  const out = new Map<string, string>();
  for (const [k, s] of by) if (s.size === 1) out.set(k, [...s][0]);
  return out;
}

/**
 * Sorts the list. With `only` (`id_type:id_value` keys), takes only those people and calls every row of theirs pending
 * (a re-run is add-only); without it, a row is pending when its person is linked and the session holds none of their
 * votes (none of their sponsorships, for a row with no votes).
 */
export function findPending(rows: SkippedRow[], idMap: IdMapRow[], stored: Map<string, StoredCounts>, only?: Set<string>) {
  const bridge = trustedBridge(idMap);
  const pending: Pending[] = [], loaded: Pending[] = [], waiting: SkippedRow[] = [];
  for (const row of rows) {
    const key = `${row.source}:${row.personId}`;
    if (only && !only.has(key)) continue;
    const politicianId = bridge.get(key);
    if (!politicianId) { waiting.push(row); continue; }
    const s = stored.get(`${politicianId}|${row.sessionId}`) ?? { votes: 0, legiscanVotes: 0, links: 0 };
    const p = { row, politicianId, legiscanVotes: s.legiscanVotes };
    const isLoaded = row.votes > 0 ? s.votes > 0 : s.links > 0;
    if (only || !isLoaded) pending.push(p); else loaded.push(p);
  }
  return { pending, loaded, waiting };
}

// ---------- the fill commands ----------

export interface FillContext {
  datasets: string; extracts: string; outDir: string; apply: boolean;
  crosswalk: { state: string; identifier: string; startYear: number }[];
}
export interface FillCommand { loader: Loader; state: string; session: string; args: string[] }

/** Open States loads we never re-run, with why. */
function openStatesRefusal(state: string, session: string, ctx: FillContext): string | null {
  const cw = ctx.crosswalk.find((c) => c.state === state && c.identifier === session);
  if (state === 'MD' && cw && cw.startYear >= 2020 && cw.startYear <= 2024) {
    return 'an Open States load here writes the dump\'s old roll-call dates back (CA_0673-0676 re-dated them); fill by hand';
  }
  if (state === 'SD') return 'South Dakota needs the convert.py --override-routes file for its lead sponsors; run openstates-import by hand with it';
  return null;
}

export function planFills(pending: Pending[], ctx: FillContext): { commands: FillCommand[]; refused: string[] } {
  const groups = new Map<string, Pending[]>();
  for (const p of pending) {
    // A folded special (VA 2021 + LegiScan 1828) is a second LegiScan run in the same session: keyed apart.
    const k = `${p.row.state}|${p.row.session}|${LOADER_ORDER.indexOf(p.row.loader)}|${p.row.loader === 'openstates-import' ? '' : p.row.legiscanSession}`;
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  const keys = [...groups.keys()].sort((a, b) => {
    const [sa, ea, la, xa] = a.split('|'), [sb, eb, lb, xb] = b.split('|');
    return sa !== sb ? (sa < sb ? -1 : 1) : ea !== eb ? (ea < eb ? -1 : 1) : la !== lb ? Number(la) - Number(lb) : xa < xb ? -1 : xa > xb ? 1 : 0;
  });
  const commands: FillCommand[] = [];
  const refused: string[] = [];
  const mode = ctx.apply ? 'apply' : 'dry';
  const uniq = (xs: string[]) => [...new Set(xs)];
  const extraFlags = (f: string) => (f ? f.split(' ') : []);
  for (const k of keys) {
    const ps = groups.get(k)!;
    const { state, session, loader, flags } = ps[0].row;
    if (loader === 'openstates-import') {
      const why = openStatesRefusal(state, session, ctx);
      if (why) { refused.push(`${state} ${session}: ${why} (${uniq(ps.map((p) => p.politicianId)).join(',')})`); continue; }
      const base = ['scripts/bill-history/openstates-import.ts', '--state', state, '--extract', `${ctx.extracts}/${state.toLowerCase()}`, '--sessions', session];
      // A person the session already holds from a LegiScan supplement gets no Open States votes (a second row per roll call).
      const withVotes = uniq(ps.filter((p) => p.legiscanVotes === 0).map((p) => p.politicianId));
      const noVotes = uniq(ps.filter((p) => p.legiscanVotes > 0).map((p) => p.politicianId)).filter((id) => !withVotes.includes(id));
      for (const [ids, extra] of [[withVotes, []], [noVotes, ['--no-votes']]] as [string[], string[]][]) {
        if (!ids.length) continue;
        commands.push({ loader, state, session, args: [...base, '--only-people', ids.join(','), ...extra, ...(ctx.apply ? ['--apply'] : [])] });
      }
    } else if (loader === 'legiscan-supplement') {
      // Add-only: it writes every trusted person's missing rows, so one run per session covers everyone.
      const out = `${ctx.outDir}/legiscan-supplement-${state}-${session.replace(/[^A-Za-z0-9_.-]/g, '_')}-${ps[0].row.legiscanSession}.${mode}.json`;
      commands.push({ loader, state, session, args: ['scripts/bill-history/legiscan-supplement.ts', '--state', state, '--identifier', session,
        '--datasets', ctx.datasets, ...extraFlags(flags), '--out', out, ...(ctx.apply ? ['--apply'] : [])] });
    } else {
      commands.push({ loader, state, session, args: ['scripts/bill-history/legiscan-disk-import.ts', '--state', state, '--datasets', ctx.datasets,
        '--sessions', session, ...extraFlags(flags), '--only-people', uniq(ps.map((p) => p.politicianId)).join(','), ...(ctx.apply ? ['--apply'] : [])] });
    }
  }
  return { commands, refused };
}
