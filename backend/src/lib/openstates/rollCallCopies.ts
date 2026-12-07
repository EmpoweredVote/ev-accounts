/**
 * rollCallCopies.ts — one roll call stored twice by one source (task 35 item 2, double-count check, 2026-12-07).
 *
 * A source can list one roll call under two ids: Open States re-scrapes a state and keeps the old vote events when the
 * state's own vote ids change (Ohio 135th: most roll calls three times), and LegiScan re-adds a roll call under a new id
 * (Nevada 2023: 267 roll calls; North Dakota 2023: 9; Maine 131st/132nd: 8, some with a wrong "RC #" in the question).
 * Readers (member pages, Stage 5) count every row, so each copy counts twice.
 *
 * 🔴 Matching data never proves a copy. Two real roll calls can agree on bill, date, chamber, motion, every total and
 * every member's vote: Nevada AB 525 on 2023-06-05 (Senate, 13-8, the 1st and the 2nd reprint), Ohio SB 163 on
 * 2020-01-29 and HB 308 on 2020-12-17 (133rd), Utah HB 115 on 2026-02-24 (two amendments, le.utah.gov vote ids 40809
 * and 40812). So a copy is decided from a witness, never from the data alone:
 *   - the legislature's own record lists fewer roll calls with that bill, date, chamber and totals than the source holds;
 *   - or both rows cite one roll call of the legislature (LegiScan `state_link`, Maine's "RC #").
 * Each decision is a row of backend/data/bill-history/roll-call-copies.tsv, with the record it was read from. The
 * tools find the candidates (identical() groups) and act only on the file: a listed copy is never written (Open States
 * planner) or is deleted (openstates-merge.ts), and a candidate the file does not decide stops a write where it would
 * double-count (see the scripts).
 *
 * Open States copies of a re-scrape carry the scrape's time: copies of one roll call were created hours or months apart
 * (Ohio 135th: 7 h at least), while two real roll calls of one bill page come from one scrape, seconds or minutes apart
 * (55 min the most seen, 21 states, extract 2026-11). That is the reason a group whose rows span several scrapes is
 * flagged as a probable copy; it is never the evidence the file records.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type CopySource = 'openstates' | 'legiscan';
export interface CopyDecision {
  state: string;
  source: CopySource;
  /** Open States: the session identifier (`135`). LegiScan: the LegiScan session id (`1981`). */
  session: string;
  /** The roll call id as stored (`ocd-vote/…`, `legiscan-<roll_call_id>`). */
  copyId: string;
  /** The roll call it duplicates; for `real`, the other roll call of the pair. */
  keptId: string;
  decision: 'copy' | 'real';
  /** The legislature's record the decision was read from. */
  evidence: string;
  checked: string;
  note: string;
}

export const COPIES_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/bill-history/roll-call-copies.tsv');
const HEADER = ['state', 'source', 'session', 'copy_id', 'kept_id', 'decision', 'evidence', 'checked', 'note'];

/** Parse the file. Refuses a malformed row, a copy listed twice, and a kept roll call that is itself listed as a copy. */
export function parseCopies(text: string): CopyDecision[] {
  const lines = text.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  if (!lines.length) return [];
  const header = lines[0].split('\t');
  if (header.join('\t') !== HEADER.join('\t')) throw new Error(`roll-call-copies: header must be ${HEADER.join(', ')}`);
  const out: CopyDecision[] = [];
  for (const [i, line] of lines.slice(1).entries()) {
    const f = line.split('\t');
    if (f.length !== HEADER.length) throw new Error(`roll-call-copies line ${i + 2}: ${f.length} fields, want ${HEADER.length}`);
    const [state, source, session, copyId, keptId, decision, evidence, checked, note] = f;
    if (!/^[A-Z]{2}$/.test(state)) throw new Error(`roll-call-copies line ${i + 2}: state ${state}`);
    if (source !== 'openstates' && source !== 'legiscan') throw new Error(`roll-call-copies line ${i + 2}: source ${source}`);
    if (decision !== 'copy' && decision !== 'real') throw new Error(`roll-call-copies line ${i + 2}: decision ${decision}`);
    if (!copyId || !keptId || copyId === keptId) throw new Error(`roll-call-copies line ${i + 2}: copy_id and kept_id must be two ids`);
    if (!/^https?:\/\//.test(evidence)) throw new Error(`roll-call-copies line ${i + 2}: evidence must be the legislature's record (a URL)`);
    out.push({ state, source, session, copyId, keptId, decision, evidence, checked, note });
  }
  const copies = out.filter((d) => d.decision === 'copy');
  const seen = new Set<string>();
  for (const d of copies) {
    const k = `${d.source}|${d.copyId}`;
    if (seen.has(k)) throw new Error(`roll-call-copies: ${d.copyId} is listed as a copy twice`);
    seen.add(k);
  }
  for (const d of copies) if (seen.has(`${d.source}|${d.keptId}`)) throw new Error(`roll-call-copies: kept roll call ${d.keptId} is itself listed as a copy`);
  return out;
}

export function loadCopies(file = COPIES_FILE): CopyDecision[] {
  return fs.existsSync(file) ? parseCopies(fs.readFileSync(file, 'utf8')) : [];
}

/** The decisions of one session of one source. */
export function sessionCopies(all: CopyDecision[], state: string, source: CopySource, session: string) {
  const mine = all.filter((d) => d.state === state && d.source === source && d.session === session);
  return {
    /** copy id → kept id */
    copies: new Map(mine.filter((d) => d.decision === 'copy').map((d) => [d.copyId, d.keptId])),
    /** unordered pairs decided real */
    real: new Set(mine.filter((d) => d.decision === 'real').flatMap((d) => [`${d.copyId}|${d.keptId}`, `${d.keptId}|${d.copyId}`])),
  };
}

/** One roll call as the candidate test sees it. */
export interface CopyCandidateInput {
  id: string;
  /** Everything that must be equal: bill, date, chamber, motion, every total. */
  key: string;
  /** voter (a name or a person id) → position. */
  voters: Map<string, string>;
  /** Open States `created_at` (ms), or null when unknown. */
  createdAt?: number | null;
}

/**
 * Every member named on both sides voted the same, and at most `renames` voters on each side are named on one side
 * only, with the same positions (a scrape that prints "District 29" for a senator, or a middle initial).
 */
export function sameVoters(a: Map<string, string>, b: Map<string, string>, renames = 2): boolean {
  const onlyA: string[] = [];
  for (const [v, p] of a) {
    const q = b.get(v);
    if (q === undefined) onlyA.push(p);
    else if (q !== p) return false;
  }
  const onlyB: string[] = [];
  for (const [v, p] of b) if (!a.has(v)) onlyB.push(p);
  if (onlyA.length > renames || onlyB.length > renames) return false;
  return onlyA.sort().join() === onlyB.sort().join();
}

export interface CopyCandidateGroup {
  ids: string[];
  /** The rows were created in more than one scrape (Open States only): a probable copy, to be checked. */
  severalScrapes: boolean;
}

/** Rows created more than this apart came from different scrapes (see the header). */
export const SCRAPE_GAP_MS = 60 * 60 * 1000;

/** Groups of two or more roll calls with one key and the same voters (connected by sameVoters). */
export function copyCandidates(rcs: CopyCandidateInput[]): CopyCandidateGroup[] {
  const byKey = new Map<string, CopyCandidateInput[]>();
  for (const r of rcs) byKey.set(r.key, [...(byKey.get(r.key) ?? []), r]);
  const out: CopyCandidateGroup[] = [];
  for (const rs of byKey.values()) {
    if (rs.length < 2) continue;
    const parent = rs.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) if (sameVoters(rs[i].voters, rs[j].voters)) parent[find(i)] = find(j);
    const comps = new Map<number, CopyCandidateInput[]>();
    rs.forEach((r, i) => comps.set(find(i), [...(comps.get(find(i)) ?? []), r]));
    for (const c of comps.values()) {
      if (c.length < 2) continue;
      const t = c.map((r) => r.createdAt).filter((x): x is number => typeof x === 'number' && Number.isFinite(x)).sort((x, y) => x - y);
      const severalScrapes = t.some((x, i) => i > 0 && x - t[i - 1] > SCRAPE_GAP_MS);
      out.push({ ids: c.map((r) => r.id).sort(), severalScrapes });
    }
  }
  return out;
}

/** The pairs of a group the file has not decided (neither one a listed copy of the group, nor the pair listed real). */
export function undecided(group: CopyCandidateGroup, decided: ReturnType<typeof sessionCopies>): string[] {
  const live = group.ids.filter((id) => !decided.copies.has(id));
  const left: string[] = [];
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    if (!decided.real.has(`${live[i]}|${live[j]}`)) left.push(`${live[i]}|${live[j]}`);
  }
  return left;
}
