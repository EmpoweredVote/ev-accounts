/**
 * vaLisFiles.ts — read the data files Virginia's new LIS publishes for a session (lis.virginia.gov/data-files, served from
 * lis.blob.core.windows.net/lisfiles/<code>/, code = year + session digit, e.g. 20251 = 2025 Regular Session) into LIS's
 * own record of each vote: which bill and day, the history text, and every member's position. From 2025 on, LIS runs only
 * on new LIS (legacylis has no 251/261 pages), so these files are the official record the run-2/run-3 VA copy audits read
 * from legacylis `+sum+` and `+vot+` pages before (ADR 0010 § 3a, "One roll call listed twice by one source").
 *
 *   HISTORY.CSV  Bill_id, History_date (m/d/yyyy), History_description ("H …" / "S …", tally "(22-Y 0-N)" at the end;
 *                a governor's or clerk's line starts with a space), History_refid (padded; a vote id when the line is a vote).
 *   VOTE.CSV     no header: vote id, then member number / position pairs. Positions: Y yea, N nay, A abstain,
 *                P present (LIS's "Rule 36"), X not voting.
 *   Members.csv  MBR_HOU (H/S), MBR_MBRNO, MBR_NAME (padded).
 *
 * One vote id can sit on several bills the same day (a block vote) and on one bill twice (two wordings of one vote): each
 * (vote id, bill, day) is one LIS vote, `listed` counts its history rows. Every doubt refuses the vote whole: an id cited
 * on two days, a member number Members.csv does not name, a position code outside Y/N/A/P/X. A vote whose counts differ
 * from the tally in its history text is kept and flagged (`tallyAgrees: false`): the file, not the text, names the voters.
 * Pure: no network, no database.
 */
import { parse } from 'csv-parse/sync';

export type LisChamber = 'H' | 'S';
export type LisPosition = 'Y' | 'N' | 'A' | 'P' | 'X';
export interface LisMember { no: string; chamber: LisChamber; name: string }
export interface LisHistoryRow { bill: string; date: string; chamber: LisChamber | null; text: string; refid: string }
export interface LisTally { y: number; n: number; a: number | null }
export interface LisVote {
  voteId: string; bill: string; date: string; chamber: LisChamber;
  /** history text of the first row citing it, chamber prefix off, spaces collapsed */
  text: string; texts: string[]; listed: number; tally: LisTally | null;
  members: { no: string; name: string; position: LisPosition }[];
  counts: Record<LisPosition, number>;
  /** null when the text prints no tally */
  tallyAgrees: boolean | null;
}
export interface LisVotesResult { votes: LisVote[]; refused: { voteId: string; why: string }[]; unreferenced: string[] }

const POSITIONS = new Set(['Y', 'N', 'A', 'P', 'X']);
const rows = (csv: string): string[][] => parse(csv, { relax_column_count: true, skip_empty_lines: true, bom: true });

export function lisDate(s: string): string {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) throw new Error(`not an LIS m/d/yyyy date: "${s}"`);
  return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

const TALLY = /\((\d+)-Y (\d+)-N(?: (\d+)-A)?\)\s*$/;
export function splitLisText(desc: string): { chamber: LisChamber | null; text: string; tally: LisTally | null } {
  const m = desc.match(/^([HS]) (.*)$/s);
  const text = (m ? m[2] : desc).replace(/\s+/g, ' ').trim();
  const t = text.match(TALLY);
  return {
    chamber: m ? (m[1] as LisChamber) : null,
    text,
    tally: t ? { y: Number(t[1]), n: Number(t[2]), a: t[3] === undefined ? null : Number(t[3]) } : null,
  };
}

export function parseLisMembers(csv: string): Map<string, LisMember> {
  const out = new Map<string, LisMember>();
  for (const r of rows(csv).slice(1)) {
    const [hou, no, name] = r.map((x) => x.trim());
    if (hou !== 'H' && hou !== 'S') throw new Error(`Members.csv: chamber "${hou}" of ${no}`);
    out.set(no, { no, chamber: hou, name });
  }
  return out;
}

export function parseLisVoteFile(csv: string): Map<string, { no: string; position: string }[]> {
  const out = new Map<string, { no: string; position: string }[]>();
  for (const r of rows(csv)) {
    const id = r[0].trim();
    const list: { no: string; position: string }[] = [];
    for (let i = 1; i + 1 < r.length; i += 2) list.push({ no: r[i].trim(), position: r[i + 1].trim() });
    if (out.has(id)) throw new Error(`VOTE.CSV: vote id ${id} twice`);
    out.set(id, list);
  }
  return out;
}

export function parseLisHistory(csv: string): LisHistoryRow[] {
  const all = rows(csv);
  if (all[0]?.[0] !== 'Bill_id') throw new Error('HISTORY.CSV: header Bill_id,History_date,History_description,History_refid expected');
  return all.slice(1).map((r) => {
    const s = splitLisText(r[2] ?? '');
    return { bill: r[0].trim(), date: lisDate(r[1]), chamber: s.chamber, text: s.text, refid: (r[3] ?? '').trim() };
  });
}

export function buildLisVotes(files: { history: string; votes: string; members: string }): LisVotesResult {
  const members = parseLisMembers(files.members);
  const voteFile = parseLisVoteFile(files.votes);
  const history = parseLisHistory(files.history).filter((h) => h.refid && voteFile.has(h.refid));
  const refused = new Map<string, string>();

  const days = new Map<string, Set<string>>();
  for (const h of history) (days.get(h.refid) ?? days.set(h.refid, new Set()).get(h.refid)!).add(h.date);
  for (const [id, d] of days) if (d.size > 1) refused.set(id, `cited on ${d.size} days: ${[...d].sort().join(', ')}`);

  const built = new Map<string, LisVote>();
  for (const h of history) {
    if (refused.has(h.refid)) continue;
    if (!h.chamber) { refused.set(h.refid, `history line names no chamber: "${h.text}"`); continue; }
    const key = `${h.refid}|${h.bill}|${h.date}`;
    const have = built.get(key);
    if (have) { have.listed += 1; have.texts.push(h.text); continue; }
    const counts: Record<LisPosition, number> = { Y: 0, N: 0, A: 0, P: 0, X: 0 };
    const list: LisVote['members'] = [];
    let why: string | null = null;
    for (const v of voteFile.get(h.refid)!) {
      const m = members.get(v.no);
      if (!m) { why = `member ${v.no} not in Members.csv`; break; }
      if (!POSITIONS.has(v.position)) { why = `position "${v.position}" of ${v.no} is not Y, N, A, P or X`; break; }
      counts[v.position as LisPosition] += 1;
      list.push({ no: v.no, name: m.name, position: v.position as LisPosition });
    }
    if (why) { refused.set(h.refid, why); continue; }
    const tally = splitLisText(`${h.chamber} ${h.text}`).tally;
    built.set(key, {
      voteId: h.refid, bill: h.bill, date: h.date, chamber: h.chamber, text: h.text, texts: [h.text], listed: 1, tally,
      members: list, counts, tallyAgrees: tally ? tally.y === counts.Y && tally.n === counts.N : null,
    });
  }
  const votes = [...built.values()].filter((v) => !refused.has(v.voteId));
  const cited = new Set(history.map((h) => h.refid));
  return {
    votes,
    refused: [...refused].map(([voteId, why]) => ({ voteId, why })),
    unreferenced: [...voteFile.keys()].filter((id) => !cited.has(id)),
  };
}
