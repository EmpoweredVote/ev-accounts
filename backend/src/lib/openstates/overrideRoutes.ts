/**
 * overrideRoutes.ts — read the list `convert.py --override-routes` writes (task ID-8 step 6).
 *
 * name_overrides.json holds hand-checked fixes for voters and sponsors Open States did not tie to a person, or tied
 * to the wrong one (backend/scripts/stage5/openstates/README.md, "A voter Open States could not name"). Its rules —
 * label entries, person entries, the other-chamber rule, a roll call filed under the whole legislature — live in
 * convert.py alone (choose_person). convert.py writes, by Open States row id, each dump row an entry moves; the
 * importer keeps that row under the member it names (billHistory.ts). No rule is copied here.
 *
 * The file must be written for this extract and this name_overrides.json, or it is refused: a stale list would move
 * rows by entries that are gone. A file that names name_overrides_state_sha256 (convert.py, fu6 on) is checked against
 * its own state's entries only; an older file, against the whole file's bytes.
 *
 * `by: "official_list"` (ADR 0010 § 5, "A vote with no person id", amended 2026-12-07): a dump vote with no person id
 * that the legislature's own member list for the session links (convert.py official_list_person). Votes only. The file
 * names each list it read by path and sha256; the list is re-read here and the file refused when it is gone or changed.
 * A session has one list (South Dakota: an object) or one per chamber (Hawaii, Minnesota; Colorado's one list for both
 * chambers: an array). Every list named is checked.
 *
 * `leads` (South Dakota, task 39): the dump marks every SD sponsor primary, so the importer can name no lead sponsor.
 * convert.py sd_lead_row names, by sponsorship row id, the prime sponsor the bill's introduced text names (the record's
 * `sponsors` in supplements/SD/<session>.json), for bills with several primary sponsors only. The file names each
 * supplement by path and sha256 (`record_files`); it is re-read here and the file refused when it is gone or changed.
 * North Dakota (4x ND item 5): the dump names no lead (65th, 66th, 67S1 mark every sponsor primary, the 67th none);
 * convert.py nd_lead_row names the row of the one sponsor the Legislative Branch's API file marks primary
 * (ndlegis.gov/api/assembly/<n>-<year>/data/bills.json, in `record_files` with its url). On a bill whose dump marks no
 * primary person, the lead row may be non-primary (billHistory.ts).
 * Michigan (4x MI item 6): the dump marks no 2017-2018 or 2019-2020 sponsor primary; convert.py mi_lead_row names the row of
 * the LegiScan dataset's sponsor_order 1 (the dataset already on disk, ADR 0010 source order 2), the dataset named in
 * `record_files` by its hash.md5. Written with --only-people <the leads' people> --no-votes, which fills a NULL sponsor only.
 *
 * `routesToUnseated` (openstates-merge.ts --override-routes, task 64): a route whose member the extract does not seat in
 * the route's session (no membership of the legislature or a chamber whose dates overlap the session's, as convert.py
 * seat() reads it). The merge refuses the file then: a hand entry that names a member of another session, or a person
 * the dump does not hold, would put a vote under someone who did not sit.
 */
import fs from 'node:fs';
import path from 'node:path';
import { nameOverridesStaleReason, sha256File } from './legislatureHistory.js';
import { readCopyTsv } from './copyTsv.js';

export interface OverrideRoute {
  /** The Open States session identifier of the row. */
  session: string;
  /** The person Open States tied the row to, or null. The importer refuses a row the extract ties to someone else. */
  from: string | null;
  /** The person name_overrides.json names. */
  to: string;
  /** `label`: an entry for a printed name ("<ST>:<session>:<chamber>:<label>"); `person`: "<ST>:<session>:person:<id>";
   *  `official_list`: the legislature's member list for the session (votes with no person id only). */
  by: 'label' | 'person' | 'official_list';
  /** For `official_list`: the list printed the label (`label`), or the label's "Surname (First)" found the row
   *  (`first_name`), both South Dakota (Kansas: `label` too); elsewhere the label's family name alone (`surname`) or with the initials it
   *  prints (`surname_initials`) fit one row; Oregon the label as the member's full name (`full_name`); Tennessee a
   *  "Mr. Speaker <family name>" label, the row the list marks Speaker when two share the name (`speaker`); Utah a
   *  "Family, Given I." label, the family name and the given name the list prints first (`surname_given`). */
  rule?: 'label' | 'first_name' | 'surname' | 'surname_initials' | 'full_name' | 'speaker' | 'surname_given';
  /** Utah: `seat` when no Open States person fit the list row by name and the row's seat found the person (one person of
   *  the family name in the row's chamber and district during the list's year, given name starting with an initial of
   *  the row's). Kansas: the same, its list printing no district (one person of the family name with a seat in the
   *  row's chamber during the session). Absent when the names found the person. Recorded for review; the importer reads
   *  only `to`. */
  person_by?: 'seat';
}

/** South Dakota (task 39): the dump's sponsorship row of a bill's lead sponsor, as the legislature's record names it
 *  (convert.py sd_lead_row). The dump marks every SD sponsor primary, so without it the importer names no lead. */
export interface LeadRoute {
  /** The Open States session identifier of the row. */
  session: string;
  /** The bill's number, as the dump prints it (for reading the file; the row id is the key). */
  bill: string;
}

/** Row id → route. `votes` are personvote ids; `sponsorships` and `leads` billsponsorship ids. */
export interface OverrideRoutes {
  votes: Record<string, OverrideRoute>;
  sponsorships: Record<string, OverrideRoute>;
  leads?: Record<string, LeadRoute>;
}

/** Read and check a routes file. Throws on another state, another extract or other name_overrides.json bytes. */
export function readOverrideRoutes(file: string, state: string, extractDir: string, overridesFile: string): OverrideRoutes {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (j.state !== state) throw new Error(`${file}: written for ${j.state}, not ${state}`);
  const meta = JSON.parse(fs.readFileSync(path.join(extractDir, 'extract.json'), 'utf8'));
  if (j.extract_meta?.extracted_at !== meta.extracted_at || j.extract_meta?.dump !== meta.dump) {
    throw new Error(`${file}: written for another extract (${j.extract_meta?.dump} ${j.extract_meta?.extracted_at}; this one ${meta.dump} ${meta.extracted_at}). Re-run convert.py --override-routes.`);
  }
  const stale = nameOverridesStaleReason(j, overridesFile, state);
  if (stale) throw new Error(`${file}: ${stale}. Re-run convert.py --override-routes.`);
  type ListFile = { url?: string; path?: string; sha256?: string };
  const lists: Record<string, ListFile[]> = {};
  for (const [session, l] of Object.entries((j.official_lists ?? {}) as Record<string, ListFile | ListFile[]>)) {
    lists[session] = Array.isArray(l) ? l : [l];
    if (!lists[session].length) throw new Error(`${file}: the file names an empty member list for ${session}.`);
  }
  for (const [kind, rows] of Object.entries({ votes: j.votes ?? {}, sponsorships: j.sponsorships ?? {} }) as [string, Record<string, OverrideRoute>][]) {
    for (const [rowId, r] of Object.entries(rows)) {
      if (r.by !== 'official_list') continue;
      if (kind !== 'votes') throw new Error(`${file}: ${kind} row ${rowId} is linked by a member list, which links votes only.`);
      if (r.from !== null) throw new Error(`${file}: votes row ${rowId} is linked by a member list, which links only a vote with no person id.`);
      if (!lists[r.session]?.every((l) => l.path)) throw new Error(`${file}: votes row ${rowId} is linked by a member list, but the file names no member list for ${r.session}.`);
    }
  }
  for (const [session, l] of Object.entries(lists).flatMap(([s, ls]) => ls.map((x) => [s, x] as const))) {
    if (!l.path || !fs.existsSync(l.path)) throw new Error(`${file}: the member list for ${session} (${l.url}) is missing at ${l.path}. Re-run convert.py --override-routes.`);
    if (sha256File(l.path) !== l.sha256) throw new Error(`${file}: the member list for ${session} (${l.path}) changed since the file was written. Re-run convert.py --override-routes.`);
  }
  // Leads come from the legislature's record (a supplement file per session), named by path and sha256 like the lists.
  const leads = (j.leads ?? {}) as Record<string, LeadRoute>;
  const records = (j.record_files ?? {}) as Record<string, ListFile>;
  for (const [rowId, l] of Object.entries(leads)) {
    if (!records[l.session]) throw new Error(`${file}: sponsorship row ${rowId} is a lead of ${l.session}, but the file names no record for ${l.session}.`);
  }
  for (const [session, r] of Object.entries(records)) {
    if (!r.path || !fs.existsSync(r.path)) throw new Error(`${file}: the record for ${session} is missing at ${r.path}. Re-run convert.py --override-routes.`);
    if (sha256File(r.path) !== r.sha256) throw new Error(`${file}: the record for ${session} (${r.path}) changed since the file was written. Re-run convert.py --override-routes.`);
  }
  return { votes: j.votes ?? {}, sponsorships: j.sponsorships ?? {}, leads };
}

/**
 * The people the extract seats in one session: a membership of the legislature or of one of its chambers (not a
 * committee) whose dates overlap the session's, missing dates open (convert.py seat()). Throws on a session the
 * extract does not hold.
 */
export async function peopleSeatedInSession(extractDir: string, identifier: string): Promise<Set<string>> {
  const file = (t: string) => path.join(extractDir, `${t}.tsv`);
  let session: { start: string; end: string } | null = null;
  for await (const r of readCopyTsv(file('legislativesession'), ['identifier', 'start_date', 'end_date'])) {
    if (r.identifier === identifier) session = { start: r.start_date || '0000', end: r.end_date || '9999' };
  }
  if (!session) throw new Error(`${extractDir}: no session ${identifier} in the extract`);
  const chambers = new Set<string>();
  for await (const r of readCopyTsv(file('organization'), ['id', 'classification'])) {
    if (r.classification === 'lower' || r.classification === 'upper' || r.classification === 'legislature') chambers.add(r.id!);
  }
  const seated = new Set<string>();
  for await (const r of readCopyTsv(file('membership'), ['organization_id', 'person_id', 'start_date', 'end_date'])) {
    if (!r.person_id || !chambers.has(r.organization_id ?? '')) continue;
    if ((r.start_date || '0000') <= session.end && (r.end_date || '9999') >= session.start) seated.add(r.person_id);
  }
  return seated;
}

/** The routes for this session (votes and sponsorships) whose member is not in `seated`; empty when every one sits. */
export function routesToUnseated(routes: OverrideRoutes, identifier: string, seated: Set<string>): Array<{ kind: 'votes' | 'sponsorships'; rowId: string; to: string }> {
  const out: Array<{ kind: 'votes' | 'sponsorships'; rowId: string; to: string }> = [];
  for (const kind of ['votes', 'sponsorships'] as const) {
    for (const [rowId, r] of Object.entries(routes[kind] ?? {})) {
      if (r.session === identifier && !seated.has(r.to)) out.push({ kind, rowId, to: r.to });
    }
  }
  return out;
}
