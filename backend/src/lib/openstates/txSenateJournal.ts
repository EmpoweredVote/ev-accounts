/**
 * txSenateJournal.ts — read the Texas Senate Journal's record votes into a `tx-legislature` supplement (ADR 0010 § 4,
 * "Loading a legislature's roll calls"), for the 85th Regular Session (2017), whose Senate votes no source we trust
 * holds: Open States has the session empty and LegiScan files about a quarter of its Senate record votes under another
 * bill (bill-history 9x TX wrong-bill, step 4; Chris's decision 4 of follow-ups run 2, 2026-12-09).
 *
 * Input: the journal's own HTML pages (journals.senate.texas.gov/SJRNL/<leg>/HTML/<leg>SJ<mm>-<dd>-F[n].HTM), one per
 * sitting, already saved on disk. Pure: no network, no database.
 *
 * What the journal prints, and how it is read:
 *   - One <div class="textpara"> per paragraph. A section heading is centred AND wholly bold ("SENATE BILL 1345 ON THIRD
 *     READING", "NOMINEES CONFIRMED"); "(Senator X in Chair)" is a chair note, not a section. Centred text that is not bold
 *     ("A BILL TO BE ENTITLED", "SUBCHAPTER C. …") is a bill's own text printed in an amendment or report: never a section.
 *   - A record vote is a paragraph with "by the following vote: Yeas n, Nays m[, Present-not voting k]." It is followed by
 *     the paragraphs "Yeas: …", "Nays: …", "Absent: …", "Absent-excused: …", "Present-not voting: …" that apply, or by
 *     "(Same as previous roll call)" in the vote paragraph itself. A viva voce vote ("deemed to have voted Yea … except")
 *     prints no tally and is not a record vote: it is not read.
 *   - The ayes are printed ("Yeas: …") on a divided vote and left out otherwise. Chris (decision 4, 2026-12-09): inferred
 *     ayes count as votes: the roster less the named nays, absentees (Absent, Absent-excused) and present-not-voting. Every
 *     vote, inferred or printed, must give exactly the printed tally (yeas, nays, present-not-voting), or it is refused.
 *   - The bill: the bills named in bold in the vote's own context (the paragraphs since the last section heading or the
 *     previous vote, and the vote paragraph) and the bill of the section heading. One bill named in the context that is
 *     the section's bill, or one bill under a heading naming none (a "POINT OF ORDER" inside a bill's debate): that bill.
 *     None named: the section's bill. Several named (a rule suspension for a list of bills), none at all, or a context bill
 *     that differs from the section's bill: refused and listed, never guessed.
 */
import type { LabelRow, LabelsFile, Supplement, SupplementRollCall } from './legislatureHistory.js';

export type ListName = 'Yeas' | 'Nays' | 'Absent' | 'Absent-excused' | 'Present-not voting';
const LIST_NAMES: readonly ListName[] = ['Yeas', 'Nays', 'Absent', 'Absent-excused', 'Present-not voting'];

export type BillRefusal = 'no_bill' | 'several_bills' | 'bill_conflict';

export interface JournalVote {
  /** 1-based order of the record vote on its page. */
  seq: number;
  /** The section heading in force (the last centred, wholly bold heading that is not a chair note). */
  heading: string | null;
  /** "SB 1345" (a committee substitute is the bill itself), or null when refused. */
  bill: string | null;
  billFrom: 'context' | 'section' | null;
  refusal: BillRefusal | null;
  /** The vote paragraph up to "by the following vote". */
  sentence: string;
  /** The motion the vote decides: the nearest paragraph since the last vote that moves one, else the paragraph before. */
  motion: string;
  yea: number;
  nay: number;
  /** "Present-not voting" printed in the tally, or null when the tally prints none. */
  pnv: number | null;
  lists: Partial<Record<ListName, string[]>>;
  sameAsPrevious: boolean;
}

export interface JournalDay { file: string; date: string; votes: JournalVote[] }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The journal is ASCII with numeric entities, &nbsp; and &amp;. */
export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
const plain = (html: string) => decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

interface Para { centred: boolean; heading: boolean; text: string; refs: string[] }

function paragraphs(html: string): Para[] {
  const out: Para[] = [];
  for (const m of html.matchAll(/<div class="textpara" style="([^"]*)">([\s\S]*?)<\/div>/g)) {
    const inner = m[2].trim();
    const centred = /text-align:\s*center/.test(m[1]);
    const text = plain(inner);
    const wholeBold = /^<b>[\s\S]*<\/b>$/.test(inner) && !/<\/b>[\s\S]*<b>/.test(inner);
    const refs = [...inner.matchAll(/<b>([\s\S]*?)<\/b>/g)].map((b) => plain(b[1]));
    out.push({ centred, heading: centred && wholeBold && !/^\(.*\bin Chair\)$/.test(text), text, refs });
  }
  return out;
}

const SHORT: Record<string, string> = {
  'SENATE BILL': 'SB', 'HOUSE BILL': 'HB', 'SENATE JOINT RESOLUTION': 'SJR', 'HOUSE JOINT RESOLUTION': 'HJR',
  'SENATE CONCURRENT RESOLUTION': 'SCR', 'HOUSE CONCURRENT RESOLUTION': 'HCR', 'SENATE RESOLUTION': 'SR', 'HOUSE RESOLUTION': 'HR',
};
const HEADING_BILL = /^(?:VOTES? RECONSIDERED ON |MOTION TO PLACE |CONFERENCE COMMITTEE REPORT ON )?(?:COMMITTEE SUBSTITUTE )?(SENATE|HOUSE) (BILL|JOINT RESOLUTION|CONCURRENT RESOLUTION|RESOLUTION) (\d+)\b/;
const REF_BILL = /^(?:CS)?(SB|HB|SJR|HJR|SCR|HCR|SR|HR) (\d+)$/;
const TALLY = /by the following vote:\s*Yeas (\d+), Nays (\d+)(?:, Present-not voting (\d+))?/;
const LIST = /^(Yeas|Nays|Absent|Absent-excused|Present-not voting):\s*(.*?)\.?$/;

function headingBill(text: string): string | null {
  const m = HEADING_BILL.exec(text);
  return m ? `${SHORT[`${m[1]} ${m[2]}`]} ${m[3]}` : null;
}

/** One journal page: its date (from the title) and its record votes, in order. Throws on a page with no dated title. */
export function parseTxSenateJournalDay(html: string, file: string): JournalDay {
  const t = /<title[^>]*>\s*\w+, (\w+) (\d{1,2}), (\d{4})/.exec(html);
  const month = t ? MONTHS.indexOf(t[1]) + 1 : 0;
  if (!t || month < 1) throw new Error(`${file}: no dated <title> ("Weekday, Month d, yyyy")`);
  const date = `${t[3]}-${String(month).padStart(2, '0')}-${t[2].padStart(2, '0')}`;
  const ps = paragraphs(html);
  const votes: JournalVote[] = [];
  let heading: string | null = null;
  let sectionBill: string | null = null;
  let context: Para[] = [];
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (p.heading) { heading = p.text; sectionBill = headingBill(p.text); context = []; continue; }
    if (p.centred) continue;
    const m = TALLY.exec(p.text);
    if (!m) { context.push(p); continue; }
    const named = new Set<string>();
    for (const q of [...context, p]) for (const r of q.refs) { const b = REF_BILL.exec(r); if (b) named.add(`${b[1]} ${b[2]}`); }
    let bill: string | null = null, billFrom: JournalVote['billFrom'] = null, refusal: BillRefusal | null = null;
    if (named.size > 1) refusal = 'several_bills';
    else if (named.size === 1) {
      const only = [...named][0];
      if (sectionBill && sectionBill !== only) refusal = 'bill_conflict';
      else { bill = only; billFrom = 'context'; }
    } else if (sectionBill) { bill = sectionBill; billFrom = 'section'; }
    else refusal = 'no_bill';
    const lists: JournalVote['lists'] = {};
    let j = i + 1;
    for (; j < ps.length && !ps[j].centred; j++) {
      const l = LIST.exec(ps[j].text);
      if (!l) break;
      const name = l[1] as ListName;
      if (lists[name]) throw new Error(`${file}: vote ${votes.length + 1} prints "${name}:" twice`);
      lists[name] = l[2].split(',').map((x) => x.trim()).filter(Boolean);
    }
    // The motion: the nearest paragraph since the last vote or heading that moves one ("Senator X moved …", "On motion of …");
    // a bill's caption is often printed between it and the vote. Otherwise the paragraph just before the vote.
    const mover = [...context].reverse().find((q) => /\bmoved\b|\bOn motion of\b/.test(q.text));
    const motion = (mover ?? context[context.length - 1])?.text ?? '';
    votes.push({
      seq: votes.length + 1, heading, bill, billFrom, refusal, sentence: p.text.slice(0, m.index).replace(/\s+$/, ''), motion,
      yea: Number(m[1]), nay: Number(m[2]), pnv: m[3] === undefined ? null : Number(m[3]), lists, sameAsPrevious: /\(Same as previous roll call\)/.test(p.text),
    });
    context = [];
    i = j - 1;
  }
  return { file, date, votes };
}

/**
 * The stored question: LegiScan's words for the usual motions (so the two sources read alike on a member page), the
 * journal's own sentence otherwise; always prefixed "Senate: " (the chamber, as legislature-import reads it back).
 */
export function questionFor(sentence: string, motion: string): { question: string; passed: 0 | 1 } {
  const failed = /\b(was lost|failed|fails)\b/i.test(sentence);
  const passed: 0 | 1 = failed ? 0 : 1;
  const s = sentence.replace(/\s+/g, ' ').trim();
  const both = `${motion} ${s}`;
  let q: string;
  if (/^The motion\b/.test(s) && /three several days be suspended/.test(both)) q = failed ? 'Motion to suspend three day rule fails' : 'Three day rule suspended';
  else if (/suspend the regular order of business/.test(both) && /^The motion\b/.test(s)) q = failed ? 'Motion to suspend the regular order of business fails' : 'Rules suspended-Regular order of business';
  else if (/^The bill was read third time and was passed$/.test(s)) q = 'Read 3rd time and passed';
  else if (/^The bill was read second time and was passed to engrossment$/.test(s)) q = 'Read 2nd time & passed to engrossment';
  else if (/^The bill was read second time and was passed to third reading$/.test(s)) q = 'Read 2nd time & passed to 3rd reading';
  else if (/^The motion\b/.test(s) && /moved to concur in the House amendments?\b/.test(motion)) q = failed ? 'Motion to concur in House amendment(s) fails' : 'Senate concurs in House amendment(s)';
  else if (/the Conference Committee Report was adopted$/.test(s)) q = 'Senate adopts conference committee report';
  else q = s.length > 300 ? `${s.slice(0, 297)}...` : s;
  return { question: `Senate: ${q}`, passed };
}

export type VoteStatus = 'ok' | BillRefusal | 'totals' | 'unknown_label' | 'two_groups' | 'same_differs' | 'no_previous' | 'same_and_lists';

export interface BuiltVote {
  id: string;
  file: string;
  seq: number;
  date: string;
  bill: string | null;
  sentence: string;
  yea: number;
  nay: number;
  how: 'listed' | 'inferred' | 'same_as_previous';
  status: VoteStatus;
  detail?: string;
}

export interface BuildOptions {
  /** Every member's printed label for the session (the Senate: 31). */
  roster: readonly string[];
  state: string;
  session: string;
  /** The journal folder's address; a roll call's url is `${baseUrl}${file}#rv<seq>`. */
  baseUrl: string;
  fetchedAt: string;
}

interface Resolved { yeas: string[]; nays: string[]; out: string[]; how: BuiltVote['how'] }

/** The record votes of a session's pages as a legislature supplement, every vote checked against its printed tally. */
export function buildTxSenateSupplement(days: readonly JournalDay[], o: BuildOptions): { supplement: Supplement; votes: BuiltVote[] } {
  const roster = new Set(o.roster);
  const bills: Record<string, SupplementRollCall[]> = {};
  const built: BuiltVote[] = [];
  for (const d of days) {
    let prev: { v: JournalVote; r: Resolved | null } | null = null;
    for (const v of d.votes) {
      const id = `${o.baseUrl}${d.file}#rv${v.seq}`;
      const rec = (status: VoteStatus, how: BuiltVote['how'], detail?: string) => {
        built.push({ id, file: d.file, seq: v.seq, date: d.date, bill: v.bill, sentence: v.sentence, yea: v.yea, nay: v.nay, how, status, ...(detail ? { detail } : {}) });
      };
      let lists = v.lists;
      let how: BuiltVote['how'] = lists.Yeas ? 'listed' : 'inferred';
      let r: Resolved | null = null;
      let status: VoteStatus = 'ok';
      let detail: string | undefined;
      if (v.sameAsPrevious) {
        how = 'same_as_previous';
        if (Object.keys(lists).length) status = 'same_and_lists';
        else if (!prev || !prev.r) status = 'no_previous';
        else if (prev.v.yea !== v.yea || prev.v.nay !== v.nay || (prev.v.pnv ?? 0) !== (v.pnv ?? 0)) { status = 'same_differs'; detail = `previous ${prev.v.yea}-${prev.v.nay}`; }
        else r = prev.r;
        lists = {};
      }
      if (!v.sameAsPrevious) {
        const named = LIST_NAMES.flatMap((n) => lists[n] ?? []);
        const unknown = named.filter((x) => !roster.has(x));
        const twice = named.filter((x, i) => named.indexOf(x) !== i);
        if (unknown.length) { status = 'unknown_label'; detail = unknown.join(', '); }
        else if (twice.length) { status = 'two_groups'; detail = twice.join(', '); }
        else {
          const nays = lists.Nays ?? [];
          const out = [...(lists.Absent ?? []), ...(lists['Absent-excused'] ?? []), ...(lists['Present-not voting'] ?? [])];
          const others = new Set([...nays, ...out]);
          const yeas = lists.Yeas ?? o.roster.filter((x) => !others.has(x));
          const pnv = (lists['Present-not voting'] ?? []).length;
          if (yeas.length !== v.yea || nays.length !== v.nay || (v.pnv !== null && pnv !== v.pnv)) {
            status = 'totals'; detail = `read ${yeas.length}-${nays.length}${v.pnv !== null ? `-${pnv}` : ''}, printed ${v.yea}-${v.nay}${v.pnv !== null ? `-${v.pnv}` : ''}`;
          } else r = { yeas: [...yeas].sort(), nays: [...nays].sort(), out: [...out].sort(), how };
        }
      }
      prev = { v, r: r && status === 'ok' ? r : null };
      if (status === 'ok' && v.refusal) status = v.refusal;
      rec(status, how, detail);
      if (status !== 'ok' || !r || !v.bill) continue;
      const { question, passed } = questionFor(v.sentence, v.motion);
      (bills[v.bill] ??= []).push({
        url: id, date: d.date, motion: v.motion.length > 500 ? `${v.motion.slice(0, 497)}...` : v.motion, question, chamber: 'S',
        yea: r.yeas.length, nay: r.nays.length, absent: r.out.length, passed,
        groups: { Yea: r.yeas, Nay: r.nays, 'Absent or not voting': r.out },
      });
    }
  }
  return { supplement: { state: o.state, session: o.session, source: `${o.baseUrl} (Senate Journal, read by txSenateJournal.ts)`, fetched_at: o.fetchedAt, bills }, votes: built };
}

// ---------------------------------------------------------------- labels

export interface LabelMapRow {
  state: string; session: string; chamber: string; label: string; openstatesPersonId: string; name: string; district: string;
  lrlMemberId: string; officialUrl: string; checkedOn: string;
}
const MAP_HEADER = ['state', 'session', 'chamber', 'label', 'openstates_person_id', 'name', 'district', 'lrl_member_id', 'official_url', 'checked_on'];

/** The hand-checked label map (data/bill-history/tx-senate-labels.tsv). Strict: a malformed row throws. */
export function parseLabelMap(text: string): LabelMapRow[] {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() && !l.startsWith('#'));
  if (lines[0]?.split('\t').join('|') !== MAP_HEADER.join('|')) throw new Error(`label map: header must be ${MAP_HEADER.join(' | ')}`);
  const seen = new Set<string>();
  return lines.slice(1).map((line, i) => {
    const f = line.split('\t').map((x) => x.trim());
    const where = `label map row ${i + 2}`;
    if (f.length !== MAP_HEADER.length) throw new Error(`${where}: ${f.length} fields`);
    const [state, session, chamber, label, openstatesPersonId, name, district, lrlMemberId, officialUrl, checkedOn] = f;
    if (!/^ocd-person\/[0-9a-z-]+$/.test(openstatesPersonId)) throw new Error(`${where}: openstates_person_id must be an ocd-person id`);
    if (!/^https:\/\//.test(officialUrl)) throw new Error(`${where}: official_url must be https`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkedOn)) throw new Error(`${where}: checked_on must be a date`);
    if (chamber !== 'S' && chamber !== 'H') throw new Error(`${where}: chamber ${chamber}`);
    const key = `${state}|${session}|${chamber}|${label}`;
    if (seen.has(key)) throw new Error(`${where}: ${label} listed twice`);
    seen.add(key);
    return { state, session, chamber, label, openstatesPersonId, name, district, lrlMemberId, officialUrl, checkedOn };
  });
}

/**
 * The labels file legislature-import.ts reads: one row per printed label of the supplement, kind `override` (a hand-checked
 * link: the Legislative Reference Library's member record for the seat and the Open States person of that seat) for a
 * label the map holds, no link otherwise. Two labels giving one person are marked shared (the loader refuses both).
 */
export function buildTxSenateLabels(sp: Supplement, map: readonly LabelMapRow[], o: { supplementSha256: string; nameOverridesSha256: string | null; extract: string }): LabelsFile {
  const votes = new Map<string, number>();
  const chamberOf = new Map<string, string>();
  for (const rcs of Object.values(sp.bills)) for (const rc of rcs) for (const names of Object.values(rc.groups)) for (const n of names) {
    votes.set(`${rc.chamber}|${n}`, (votes.get(`${rc.chamber}|${n}`) ?? 0) + 1); chamberOf.set(`${rc.chamber}|${n}`, rc.chamber);
  }
  const rows = map.filter((r) => r.state === sp.state && r.session === sp.session);
  const byKey = new Map(rows.map((r) => [`${r.chamber}|${r.label}`, r]));
  const labels: LabelRow[] = [...votes.keys()].sort().map((k) => {
    const chamber = chamberOf.get(k)!;
    const label = k.slice(k.indexOf('|') + 1);
    const r = byKey.get(k);
    const shared = r ? rows.filter((x) => x !== r && x.chamber === chamber && x.openstatesPersonId === r.openstatesPersonId && votes.has(`${chamber}|${x.label}`)).map((x) => x.label) : [];
    return {
      chamber, label, person_id: r?.openstatesPersonId ?? null, person_name: r?.name ?? null, kind: r ? 'override' : null, seated: r ? true : null,
      roster_agrees: r ? true : null, override_key: `${sp.state}:${sp.session}:${chamber}:${label}`, votes: votes.get(k)!, shared_person: shared,
    };
  });
  return { state: sp.state, session: sp.session, supplement_sha256: o.supplementSha256, name_overrides_sha256: o.nameOverridesSha256, extract: o.extract, labels };
}
