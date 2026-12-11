/**
 * billCopies.ts — one bill that the Open States dump holds under two bill objects (task 75, 2026-12-08).
 *
 * Indiana 2024: a re-scrape on 2024-11-01 added every resolution of the session again as a second bill object with the
 * short identifier ("SJ 19", "SC 17", "HJ 3", "HC 2") beside the one scraped in 2023-24 ("SJR 19", "SCR 17", "HJR 3",
 * "HCR 2"): 79 pairs. Both objects of a pair cite one page of the legislature
 * (https://iga.in.gov/legislative/2024/resolutions/senate/joint/19), have the same title and the same sponsors (person
 * ids), and iga.in.gov itself files SJR 19 as "SJ0019": one resolution. Loaded as they were, each resolution was stored
 * twice (586 cosponsor links twice), and five roll calls the two objects both carry were stored twice (SJR 19 and
 * SCR 17 Senate, HJR 3, SCR 7 and SCR 10 House: 270 member votes). Four House roll calls only the short object carries
 * (HC 2, 3, 4 and 5, 2024-01-16: 272 member votes) are real roll calls the long object lacks.
 *
 * Why a reviewed list and not a rule: a rule "two bill objects of a session that cite the same source URL are one bill"
 * matches, over every extract we load (2026-11 dump, 21 states), IN 2024 (79 pairs) and IN 2025 (2), but also 2,112
 * groups in Mississippi (the source there is an author's page, shared by every bill of that author), the whole of
 * ND 68/69 and NV 84 (a list page), and SD 2022 HJR 1 / HJR 5001. So each pair is one row of
 * backend/data/bill-history/bill-copies.tsv, with the legislature's page it was read from.
 *
 * Read by planOpenStatesImport (billHistory.ts), so openstates-import.ts and openstates-merge.ts both apply it. For a
 * row of a planned session the planner:
 *   - refuses unless the extract holds exactly one bill object of each identifier in that session, with the same title
 *     and the same source URLs (non-empty);
 *   - if the two objects list person sponsors differently (person id or primary flag), refuses unless every sponsorship of
 *     the copy that resolves to a member we hold is one of the kept bill's, with the same primary flag: dropping the copy
 *     must lose no sponsorship we would store. South Dakota 2022 (task 85): the dump's HJR 1, the pre-filed number of
 *     HJR 5001 (scraped 2022-01-08, never updated after 2022-01-11), lists 14 of HJR 5001's 31 sponsors;
 *   - plans only the kept bill (its own title, subjects, sponsors: the kept bill's plan is unchanged);
 *   - moves each roll call of the copy to the kept bill. One with a twin on the kept bill (same date, chamber, motion,
 *     every count and every voter, and the same roll-call source URL) is the same roll call and is left out. One whose
 *     source URL a kept roll call cites, but whose data differ, stops the plan. Any other is a roll call only the copy
 *     carries, and is planned on the kept bill;
 *   - refuses a row that names a bill this extract does not hold in a planned session (stale or mistyped).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface BillCopy {
  state: string;
  /** The Open States session identifier (`2024`). */
  session: string;
  /** The bill identifier as the dump prints it, of the object left out (`SJ 19`). */
  copyBill: string;
  /** The bill identifier of the object kept (`SJR 19`). */
  keptBill: string;
  /** The legislature's page both objects cite (a URL). */
  evidence: string;
  checked: string;
  note: string;
  /**
   * The session of the kept bill, when it is not the copy's (`kept_session`, optional 8th column; ND 2021: the dump files
   * the 21 bills of the 2021 special session under the regular session 67 too). A copy across sessions is only left out:
   * it must carry no roll call (moving a roll call across sessions is refused), and when the kept session is planned in the
   * same run its bill must be one object there (titles are not compared: the two scrapes title it differently).
   */
  keptSession?: string;
}

export const BILL_COPIES_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/bill-history/bill-copies.tsv');
const HEADER = ['state', 'session', 'copy_bill', 'kept_bill', 'evidence', 'checked', 'note'];
/** The header with the optional `kept_session` column; a row may then leave it out (same session). */
const HEADER_KEPT_SESSION = [...HEADER, 'kept_session'];

/** Parse the file. Refuses a malformed row, a bill listed twice, and a bill listed both as a copy and as kept. */
export function parseBillCopies(text: string): BillCopy[] {
  const lines = text.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  if (!lines.length) return [];
  const withKept = lines[0] === HEADER_KEPT_SESSION.join('\t');
  if (!withKept && lines[0] !== HEADER.join('\t')) throw new Error(`bill-copies: header must be ${HEADER_KEPT_SESSION.join(', ')} (kept_session optional)`);
  const out: BillCopy[] = [];
  const copies = new Set<string>();
  const kept = new Set<string>();
  for (const [i, line] of lines.slice(1).entries()) {
    const f = line.split('\t');
    const where = `bill-copies line ${i + 2}`;
    if (f.length !== HEADER.length && !(withKept && f.length === HEADER_KEPT_SESSION.length)) throw new Error(`${where}: ${f.length} fields, want ${HEADER.length}${withKept ? ` or ${HEADER_KEPT_SESSION.length}` : ''}`);
    const [state, session, copyBill, keptBill, evidence, checked, note] = f;
    const keptSession = f[7]?.trim() || undefined;
    if (!/^[A-Z]{2}$/.test(state)) throw new Error(`${where}: state ${state}`);
    if (!session) throw new Error(`${where}: no session`);
    if (keptSession === session) throw new Error(`${where}: kept_session equals session; leave it empty`);
    if (!copyBill.trim() || !keptBill.trim() || (copyBill === keptBill && !keptSession)) throw new Error(`${where}: copy_bill and kept_bill must be two bill identifiers`);
    if (!/^https?:\/\//.test(evidence)) throw new Error(`${where}: evidence must be the legislature's page (a URL)`);
    const c = `${state}|${session}|${copyBill}`, k = `${state}|${keptSession ?? session}|${keptBill}`;
    if (copies.has(c)) throw new Error(`${where}: ${c} is listed twice as a copy`);
    if (kept.has(k)) throw new Error(`${where}: ${k} is listed twice as kept`);
    copies.add(c); kept.add(k);
    out.push({ state, session, copyBill, keptBill, evidence, checked, note, ...(keptSession ? { keptSession } : {}) });
  }
  for (const r of out) {
    if (kept.has(`${r.state}|${r.session}|${r.copyBill}`)) throw new Error(`bill-copies: ${r.state} ${r.session} ${r.copyBill} is listed both as a copy and as kept`);
  }
  return out;
}

export function loadBillCopies(file = BILL_COPIES_FILE): BillCopy[] {
  return fs.existsSync(file) ? parseBillCopies(fs.readFileSync(file, 'utf8')) : [];
}

/** A source URL as two scrapes of one page compare: scheme dropped, repeated slashes collapsed, no trailing slash. */
export const sourceKey = (url: string): string => url.trim().replace(/^https?:\/\//i, '').replace(/\/{2,}/g, '/').replace(/\/$/, '');
