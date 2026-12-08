/**
 * chamberPersonFixes.ts — a member vote Open States ties to the right name in the WRONG chamber (task 71, 2026-12-08).
 *
 * Hawaii 2025: the dump prints "Lee, C." (Sen. Chris Lee) as two voters, "Lee" and "C.", and ties "Lee" to Rep. Mike Lee
 * (ocd-person/12d661c2…) on 771 Senate committee roll calls; on one House Finance roll call it prints "Lee, M." as "Lee"
 * and "M" and ties "Lee" to Chris Lee. The legislature's record names "Lee, C." on the Senate roll calls (HB 235 TCA
 * 2025-03-18, WAM 2025-04-01, conference 2025-04-25; GM 502 LBT 2025-03-07; GM 727 LBT 2025-04-04) and "Lee, M." on the
 * House Finance committee. A House member never votes in a Senate committee, so the chamber decides the person.
 * Indiana 2024 (task 72): the dump ties the House's bare "Johnson" (Rep. Blake Johnson) to Sen. Tyler Johnson on 309 House
 * roll calls, and the Senate's (Tyler) to Blake on 4; each chamber had one Johnson (iga.in.gov roll-call PDFs).
 *
 * Why not name_overrides.json: its label form is never read for a voter Open States tied to a person, and its person form
 * swaps the person in every chamber (Mike Lee's 607 House committee votes are his). Why not a general rule ("a voter
 * seated in the other chamber is refused"): its dry run over every loaded session (task 71) would also refuse 51,728
 * held WA and SD votes, and OH's 92, that are right, because Open States' memberships are missing or wrongly dated for members who
 * changed chamber (WA 29,759; SD 21,969; OH 92, task 72: Cutrona moved chamber on 2024-06-26). So each fix is one reviewed row of
 * backend/data/bill-history/chamber-person-fixes.tsv, with the record it was read from.
 *
 * Read by planOpenStatesImport (billHistory.ts), so openstates-import.ts and openstates-merge.ts both apply it, after the
 * routes file and the state's size rule: a member vote of `session` on a roll call of `chamber` whose person is
 * `from_person` is planned under `to_person`. A row that moves no vote of a planned session stops the plan (stale).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface ChamberPersonFix {
  state: string;
  /** The Open States session identifier (`2025`). */
  session: string;
  /** The roll call's chamber as the planner sets it (organization, then the state's size rule). */
  chamber: 'upper' | 'lower';
  fromPerson: string;
  toPerson: string;
  /** The legislature's record the fix was read from (a URL). */
  evidence: string;
  checked: string;
  note: string;
}

export const CHAMBER_FIXES_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/bill-history/chamber-person-fixes.tsv');
const HEADER = ['state', 'session', 'chamber', 'from_person', 'to_person', 'evidence', 'checked', 'note'];
const PERSON = /^ocd-person\/[0-9a-f-]{36}$/;

/** Parse the file. Refuses a malformed row and two rows for one (state, session, chamber, from_person). */
export function parseChamberPersonFixes(text: string): ChamberPersonFix[] {
  const lines = text.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  if (!lines.length) return [];
  if (lines[0].split('\t').join('\t') !== HEADER.join('\t')) throw new Error(`chamber-person-fixes: header must be ${HEADER.join(', ')}`);
  const out: ChamberPersonFix[] = [];
  const seen = new Set<string>();
  for (const [i, line] of lines.slice(1).entries()) {
    const f = line.split('\t');
    const where = `chamber-person-fixes line ${i + 2}`;
    if (f.length !== HEADER.length) throw new Error(`${where}: ${f.length} fields, want ${HEADER.length}`);
    const [state, session, chamber, fromPerson, toPerson, evidence, checked, note] = f;
    if (!/^[A-Z]{2}$/.test(state)) throw new Error(`${where}: state ${state}`);
    if (!session) throw new Error(`${where}: no session`);
    if (chamber !== 'upper' && chamber !== 'lower') throw new Error(`${where}: chamber must be upper or lower, got ${chamber}`);
    if (!PERSON.test(fromPerson) || !PERSON.test(toPerson) || fromPerson === toPerson) throw new Error(`${where}: from_person and to_person must be two ocd-person ids`);
    if (!/^https?:\/\//.test(evidence)) throw new Error(`${where}: evidence must be the legislature's record (a URL)`);
    const k = `${state}|${session}|${chamber}|${fromPerson}`;
    if (seen.has(k)) throw new Error(`${where}: ${k} is listed twice`);
    seen.add(k);
    out.push({ state, session, chamber, fromPerson, toPerson, evidence, checked, note });
  }
  return out;
}

export function loadChamberPersonFixes(file = CHAMBER_FIXES_FILE): ChamberPersonFix[] {
  return fs.existsSync(file) ? parseChamberPersonFixes(fs.readFileSync(file, 'utf8')) : [];
}

/**
 * The person a fix puts on a member vote, or the person itself. `used` counts the votes each fix moved (key = the fix).
 */
export function fixedPerson(fixes: ChamberPersonFix[], state: string, session: string, chamber: string | null, personId: string | null,
  used?: Map<ChamberPersonFix, number>): string | null {
  if (!personId || !chamber) return personId;
  const f = fixes.find((x) => x.state === state && x.session === session && x.chamber === chamber && x.fromPerson === personId);
  if (!f) return personId;
  used?.set(f, (used.get(f) ?? 0) + 1);
  return f.toPerson;
}
