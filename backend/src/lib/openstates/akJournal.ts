/**
 * akJournal.ts — read the Alaska House and Senate Journals' roll calls into an `ak-legislature` supplement (ADR 0010 § 4,
 * "Loading a legislature's roll calls"), for roll calls the session's holder lacks. Written for the 34th Legislature
 * (2025-2026, LegiScan 2171): LegiScan holds as many roll calls per bill and day as the Journal, but some slots repeat a
 * neighbouring vote, so the vote that belongs there is missing (bill-history 9x AK 34 LegiScan copies, item B; Chris's
 * ruling 2026-12-09: fill them from the Journal).
 *
 * Input: Journal "windows" saved on disk, one per bill, chamber and day: a plain GET of
 * https://www.akleg.gov/basis/Journal/Pages/<leg>?Chamber=<H|S>&Bill=<bill>&Page=<5-digit page> returns that bill's part of
 * the day's Journal as preformatted text (<pre>…</pre>). A long debate needs a second window starting at a later page; two
 * windows of one bill-day can overlap. Pure: no network, no database.
 *
 * What the Journal prints, and how it is read:
 *   - Each page starts with a bold header "<date>  House Journal  Page <n>" (or Senate). The header gives the date and page
 *     of what follows; it can fall inside a member list (the list then goes on after it).
 *   - A roll call is the caption block (the bill line, "HB 110 am" or "SCS CSHB 381(FIN)", then the question lines, "Second
 *     Reading" / "Amendment No. 2"), the bold tally "YEAS: n NAYS: n EXCUSED: n ABSENT: n", then the lists "Yeas: …",
 *     "Nays: …", "Excused: …", "Absent: …" that apply, comma-separated and wrapped over lines ("St." / "Clair" is one name).
 *   - Every list's length must equal its printed total, every name must be a member the label map seats in that chamber on
 *     that day, and no name may appear twice: otherwise the roll call is refused and listed, never guessed.
 *   - The bill is the caption's bill line; it must be the window's bill (refused otherwise). A caption naming no bill (a
 *     motion to adjourn printed in the bill's section, which LegiScan files under that bill) is kept `pairOnly` under the
 *     window's bill: it pairs with the holder's copy and is compared, and is never filled (legislatureHistory.ts).
 *   - The outcome is the "And so, …" sentence after the lists ("And so, Amendment No. 2 was not adopted."). No such
 *     sentence, or one that says neither, refuses the roll call.
 *   - Names: the Journal prints a family name ("Kopp"), with an initial where two members share it ("D.Nelson",
 *     "G. Nelson"). The label map (data/bill-history/ak-journal-labels.tsv) gives each label its seat dates and person.
 *     A printed name is read as the one label, seated in that chamber that day, whose label, family name or earlier printed
 *     name (`also_printed`: Rep. Frier was printed "Burke" in 2025) it is. Before Garret Nelson took his seat on
 *     2025-12-30 the Journal printed David Nelson as plain "Nelson".
 */
import type { LabelRow, LabelsFile, Supplement, SupplementRollCall } from './legislatureHistory.js';

export type AkList = 'Yeas' | 'Nays' | 'Excused' | 'Absent';
const LISTS: readonly AkList[] = ['Yeas', 'Nays', 'Excused', 'Absent'];

export interface AkJournalRollCall {
  /** The Journal page the tally line is on. */
  page: number | null;
  date: string | null;
  chamber: 'H' | 'S' | null;
  /** The caption's bill line, as printed ("SCS CSHB 381(FIN)"), and its bill ("HB 381"). */
  billLine: string | null;
  bill: string | null;
  /** The caption's question lines after the bill line, joined ("Second Reading Amendment No. 2"). */
  caption: string;
  tally: Record<AkList, number>;
  lists: Record<AkList, string[]>;
  outcome: 'passed' | 'failed' | null;
  outcomeText: string | null;
}

/** The Journal's text is ASCII with &quot; &#39; &amp; &lt; &gt; &nbsp; and numeric entities. */
export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** The window's preformatted text, tags removed. Throws when the page holds no <pre> block (not a Journal window). */
export function windowText(html: string): string {
  const m = html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  if (!m) throw new Error('no <pre> block: not a Journal window');
  return decodeEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\r/g, '');
}

const HDR = /^\s*(\d{4}-\d{2}-\d{2})\s+(House|Senate) Journal\s+Page (\d+)\s*$/;
const TOT = /YEAS:\s*(\d+)\s+NAYS:\s*(\d+)\s+EXCUSED:\s*(\d+)\s+ABSENT:\s*(\d+)/;
const LAB = /^\s*(Yeas|Nays|Excused|Absent):\s*(.*)$/;
const BILL = /\b(?:CS|SS)*(HJR|SJR|HCR|SCR|HB|SB|HR|SR)\s*0*(\d+)\b/;

/** "D. Nelson" → "D.Nelson"; spaces folded. */
export function normalizeName(s: string): string {
  return s.replace(/\s+/g, ' ').trim().replace(/^([A-Z])\.\s+(?=\S)/, '$1.');
}

/** Classify an "And so, …" sentence. */
export function outcomeOf(sentence: string): 'passed' | 'failed' | null {
  const s = sentence.toLowerCase();
  if (/\b(not|failed|fail|lacking)\b/.test(s)) return 'failed';
  if (/\b(adopted|passed|concurred|rescinded|prevailed|sustained|carried|returned|referred|withdrawn|tabled|discharged|reconsidered)\b/.test(s)) return 'passed';
  return null;
}

/**
 * The first "And so, …" sentence of a text, to its full stop. A period after "No" (or "NO"), "St", "am", "Mr", "Ms" or an
 * initial is not a full stop ("Amendment No. 2 was not adopted."). Returns [whole, sentence] or null.
 */
export function andSo(text: string): [string, string] | null {
  const t = text.replace(/\s+/g, ' ');
  const m = t.match(/\band so,?\s*/i);
  if (!m) return null;
  const rest = t.slice(m.index! + m[0].length);
  const stop = /\.(?=\s|$)/g;
  let s: RegExpExecArray | null;
  while ((s = stop.exec(rest))) {
    const before = rest.slice(0, s.index);
    if (/(?:^|[\s(])(?:No|St|am|Mr|Ms|Mrs)$/i.test(before) || /(?:^|[\s(])[A-Z]$/.test(before)) continue;
    return [m[0] + before + '.', before.trim()];
  }
  return null;
}

/** Every roll call printed in one Journal window, in print order. */
export function parseAkJournalWindow(html: string): AkJournalRollCall[] {
  const raw = windowText(html).split('\n');
  // Lines with the page and date in force; page headers themselves are dropped.
  const lines: Array<{ s: string; page: number | null; date: string | null; ch: 'H' | 'S' | null }> = [];
  let page: number | null = null, date: string | null = null, ch: 'H' | 'S' | null = null;
  for (const s of raw) {
    const h = s.match(HDR);
    if (h) { date = h[1]; ch = h[2] === 'House' ? 'H' : 'S'; page = Number(h[3]); continue; }
    lines.push({ s, page, date, ch });
  }
  const out: AkJournalRollCall[] = [];
  for (let k = 0; k < lines.length; k++) {
    const m = lines[k].s.match(TOT);
    if (!m) continue;
    // Caption: the block of non-blank lines just above the tally (blank lines between are skipped).
    let j = k - 1;
    while (j >= 0 && !lines[j].s.trim()) j--;
    const cap: string[] = [];
    while (j >= 0 && lines[j].s.trim() && !TOT.test(lines[j].s) && cap.length < 6) { cap.unshift(lines[j].s.trim()); j--; }
    const bi = cap.findIndex((x) => BILL.test(x));
    const billLine = bi >= 0 ? cap[bi] : null;
    const bm = billLine?.match(BILL);
    // The Senate Journal prints a "?" after an amendment number ("Amendment No. 2?"); LegiScan's question drops it.
    const caption = (bi >= 0 ? cap.slice(bi + 1) : cap).join(' ').replace(/\s+/g, ' ').trim().replace(/(Amendment No\. \d+)\?$/, '$1');
    // Lists: a label line, then continuation lines; a blank line ends a list unless the list ends with a comma (a page
    // header broke it) or the name is cut ("St." then "Clair").
    const lists: Record<AkList, string[]> = { Yeas: [], Nays: [], Excused: [], Absent: [] };
    const buf: Partial<Record<AkList, string>> = {};
    let cur: AkList | null = null;
    let q = k + 1;
    for (; q < lines.length; q++) {
      const s = lines[q].s;
      const lm = s.match(LAB);
      if (lm) { cur = lm[1] as AkList; buf[cur] = lm[2]; continue; }
      if (!s.trim()) {
        if (cur && /(,|\bSt\.)\s*$/.test(buf[cur]!)) continue;
        if (cur) { cur = null; continue; }
        if (Object.keys(buf).length) {
          // Another list may follow after a blank line.
          const next = lines.slice(q + 1, q + 4).find((x) => x.s.trim());
          if (next && LAB.test(next.s)) continue;
          break;
        }
        continue;
      }
      if (cur) { buf[cur] += ` ${s.trim()}`; continue; }
      if (Object.keys(buf).length || TOT.test(s)) break;
    }
    for (const l of LISTS) {
      const t = buf[l]?.trim();
      lists[l] = t ? t.split(',').map(normalizeName).filter(Boolean) : [];
    }
    // Outcome: the first "and so" after the lists, before the next tally, to its first period.
    let tail = '';
    for (let r = q; r < lines.length && r < q + 40 && !TOT.test(lines[r].s); r++) tail += ` ${lines[r].s.trim()}`;
    const om = andSo(tail);
    out.push({
      page: lines[k].page, date: lines[k].date, chamber: lines[k].ch, billLine, bill: bm ? `${bm[1]} ${bm[2]}` : null, caption,
      tally: { Yeas: Number(m[1]), Nays: Number(m[2]), Excused: Number(m[3]), Absent: Number(m[4]) },
      lists, outcome: om ? outcomeOf(om[1]) : null, outcomeText: om ? om[1].trim() : null,
    });
  }
  return out;
}

// ---------------------------------------------------------------- the label map

export interface AkLabelMapRow {
  state: string; session: string; chamber: 'H' | 'S'; label: string;
  /** null: a member we hold no politician for (the label is known, its votes are skipped and counted). */
  openstatesPersonId: string | null;
  name: string; district: string; seatFrom: string; seatTo: string | null;
  /** Other names the Journal printed for this member (a name change). */
  alsoPrinted: string[];
  officialUrl: string; checkedOn: string;
}
const MAP_HEADER = ['state', 'session', 'chamber', 'label', 'openstates_person_id', 'name', 'district', 'seat_from', 'seat_to', 'also_printed', 'official_url', 'checked_on'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The hand-checked label map (data/bill-history/ak-journal-labels.tsv). Strict: a malformed row throws. */
export function parseAkLabelMap(text: string): AkLabelMapRow[] {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() && !l.startsWith('#'));
  if (lines[0]?.split('\t').join('|') !== MAP_HEADER.join('|')) throw new Error(`label map: header must be ${MAP_HEADER.join(' | ')}`);
  const seen = new Set<string>();
  return lines.slice(1).map((line, i) => {
    const f = line.split('\t').map((x) => x.trim());
    const where = `label map row ${i + 2}`;
    if (f.length !== MAP_HEADER.length) throw new Error(`${where}: ${f.length} fields`);
    const [state, session, chamber, label, pid, name, district, seatFrom, seatTo, also, officialUrl, checkedOn] = f;
    if (chamber !== 'H' && chamber !== 'S') throw new Error(`${where}: chamber ${chamber}`);
    if (pid !== '' && !/^ocd-person\/[0-9a-z-]+$/.test(pid)) throw new Error(`${where}: openstates_person_id must be an ocd-person id or empty`);
    if (!DATE.test(seatFrom) || (seatTo !== '' && !DATE.test(seatTo))) throw new Error(`${where}: seat dates`);
    if (seatTo !== '' && seatTo < seatFrom) throw new Error(`${where}: seat_to before seat_from`);
    if (!/^https:\/\//.test(officialUrl)) throw new Error(`${where}: official_url must be https`);
    if (!DATE.test(checkedOn)) throw new Error(`${where}: checked_on must be a date`);
    const key = `${state}|${session}|${chamber}|${label}|${seatFrom}`;
    if (seen.has(key)) throw new Error(`${where}: ${label} listed twice`);
    seen.add(key);
    return {
      state, session, chamber, label, openstatesPersonId: pid || null, name, district, seatFrom, seatTo: seatTo || null,
      alsoPrinted: also ? also.split(',').map((x) => x.trim()).filter(Boolean) : [], officialUrl, checkedOn,
    } as AkLabelMapRow;
  });
}

const family = (label: string) => label.replace(/^[A-Z]\./, '');
const seatedOn = (r: AkLabelMapRow, date: string) => r.seatFrom <= date && (r.seatTo === null || date <= r.seatTo);

export type NameVerdict = { ok: true; label: string } | { ok: false; why: 'unknown_label' | 'not_seated' | 'ambiguous_label' };

/** Read one printed name as a label of the map (see the header). */
export function resolvePrinted(printed: string, chamber: 'H' | 'S', date: string, map: readonly AkLabelMapRow[]): NameVerdict {
  const p = normalizeName(printed);
  const rows = map.filter((r) => r.chamber === chamber && (r.label === p || r.alsoPrinted.includes(p) || family(r.label) === p));
  if (!rows.length) return { ok: false, why: 'unknown_label' };
  const seated = rows.filter((r) => seatedOn(r, date));
  const labels = [...new Set(seated.map((r) => r.label))];
  if (!labels.length) return { ok: false, why: 'not_seated' };
  if (labels.length > 1) {
    // An exact label wins over a family-name reading ("D.Nelson" when two Nelsons sit).
    if (seated.some((r) => r.label === p)) return { ok: true, label: p };
    return { ok: false, why: 'ambiguous_label' };
  }
  return { ok: true, label: labels[0] };
}

// ---------------------------------------------------------------- the supplement

export interface AkWindow { file: string; bill: string; chamber: 'H' | 'S'; date: string; html: string }

export type AkVoteStatus = 'ok' | 'pair_only' | 'list_length' | 'unknown_label' | 'not_seated' | 'ambiguous_label' | 'twice'
  | 'other_bill' | 'other_chamber' | 'no_date' | 'no_outcome';

export interface AkVoteRead {
  id: string; file: string; bill: string; date: string | null; page: number | null; caption: string;
  tally: string; status: AkVoteStatus; detail?: string;
}

const billCode = (b: string) => b.replace(/\s+/g, '').toUpperCase();

/**
 * Build the supplement from a session's windows. Windows of one bill, chamber and day are merged in page order, and a roll
 * call two windows both print is read once (same page, caption, tally and lists; the n-th such on its page). A roll call's
 * address is the Journal window URL of its page plus its order among the bill's roll calls on that page
 * (`…/Pages/34?Chamber=H&Bill=HB110&Page=01600#rc2`).
 */
export function buildAkJournalSupplement(windows: readonly AkWindow[], map: readonly AkLabelMapRow[], o: { state: string; session: string; legislature: number; fetchedAt: string }): { supplement: Supplement; votes: AkVoteRead[] } {
  const groups = new Map<string, AkWindow[]>();
  for (const w of windows) {
    const k = `${w.chamber}|${billCode(w.bill)}|${w.date}`;
    groups.set(k, [...(groups.get(k) ?? []), w]);
  }
  const bills: Record<string, SupplementRollCall[]> = {};
  const votes: AkVoteRead[] = [];
  for (const [k, ws] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const [chamber, bill] = k.split('|') as ['H' | 'S', string, string];
    const read = ws.map((w) => ({ w, rcs: parseAkJournalWindow(w.html) }))
      .sort((a, b) => (a.rcs[0]?.page ?? Infinity) - (b.rcs[0]?.page ?? Infinity) || a.w.file.localeCompare(b.w.file));
    const seen = new Set<string>();
    const merged: Array<{ rc: AkJournalRollCall; file: string }> = [];
    for (const { w, rcs } of read) {
      const nth = new Map<string, number>();
      for (const rc of rcs) {
        const sig = JSON.stringify([rc.page, rc.caption, rc.tally, rc.lists]);
        nth.set(sig, (nth.get(sig) ?? 0) + 1);
        const key = `${sig}#${nth.get(sig)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push({ rc, file: w.file });
      }
    }
    merged.sort((a, b) => (a.rc.page ?? 0) - (b.rc.page ?? 0));
    const onPage = new Map<number | null, number>();
    for (const { rc, file } of merged) {
      onPage.set(rc.page, (onPage.get(rc.page) ?? 0) + 1);
      const pageStr = String(rc.page ?? 0).padStart(5, '0');
      const id = `https://www.akleg.gov/basis/Journal/Pages/${o.legislature}?Chamber=${chamber}&Bill=${bill}&Page=${pageStr}#rc${onPage.get(rc.page)}`;
      const tally = `${rc.tally.Yeas}-${rc.tally.Nays}-${rc.tally.Excused}-${rc.tally.Absent}`;
      const rec = (status: AkVoteStatus, detail?: string) =>
        votes.push({ id, file, bill: `${bill}`, date: rc.date, page: rc.page, caption: rc.caption, tally, status, ...(detail ? { detail } : {}) });
      if (!rc.date) { rec('no_date'); continue; }
      if (rc.chamber !== chamber) { rec('other_chamber', `printed in the ${rc.chamber ?? '?'} Journal`); continue; }
      // A caption naming no bill (a motion to adjourn) in the bill's section: read only to pair with the holder's copy.
      const pairOnly = !rc.bill;
      if (rc.bill && billCode(rc.bill) !== bill) { rec('other_bill', rc.bill); continue; }
      const short = LISTS.filter((l) => rc.lists[l].length !== rc.tally[l]);
      if (short.length) { rec('list_length', short.map((l) => `${l} printed ${rc.tally[l]} listed ${rc.lists[l].length}`).join('; ')); continue; }
      const resolved: Record<AkList, string[]> = { Yeas: [], Nays: [], Excused: [], Absent: [] };
      let bad: { why: AkVoteStatus; name: string } | null = null;
      for (const l of LISTS) for (const n of rc.lists[l]) {
        const v = resolvePrinted(n, chamber, rc.date, map);
        if (!v.ok) { bad ??= { why: v.why, name: n }; continue; }
        resolved[l].push(v.label);
      }
      if (bad) { rec(bad.why, bad.name); continue; }
      const all = LISTS.flatMap((l) => resolved[l]);
      const twice = all.filter((x, i) => all.indexOf(x) !== i);
      if (twice.length) { rec('twice', twice.join(', ')); continue; }
      if (!rc.outcome) { rec('no_outcome', rc.outcomeText ?? undefined); continue; }
      rec(pairOnly ? 'pair_only' : 'ok');
      const chamberWord = chamber === 'H' ? 'House' : 'Senate';
      (bills[rc.bill ?? bill] ??= []).push({
        url: id, date: rc.date, motion: rc.caption, question: `${chamberWord}: ${rc.caption}`, chamber,
        yea: resolved.Yeas.length, nay: resolved.Nays.length, absent: resolved.Excused.length + resolved.Absent.length,
        passed: rc.outcome === 'passed' ? 1 : 0,
        groups: { Yea: resolved.Yeas, Nay: resolved.Nays, 'Absent or not voting': [...resolved.Excused, ...resolved.Absent] },
        ...(pairOnly ? { pairOnly: true } : {}),
      });
    }
  }
  return {
    supplement: { state: o.state, session: o.session, source: `https://www.akleg.gov/basis/Journal/Pages/${o.legislature} (House and Senate Journals, read by akJournal.ts)`, fetched_at: o.fetchedAt, bills },
    votes,
  };
}

/**
 * The labels file legislature-import.ts reads: one row per label of the supplement, kind `override` (the hand-checked map:
 * the member's page on akleg.gov and the Open States person of that seat) for a label the map links, no link for a member
 * we hold no politician for. Two labels giving one person in one chamber are marked shared (the loader refuses both).
 */
export function buildAkJournalLabels(sp: Supplement, map: readonly AkLabelMapRow[], o: { supplementSha256: string; nameOverridesSha256: string | null; extract: string }): LabelsFile {
  const votes = new Map<string, number>();
  for (const rcs of Object.values(sp.bills)) for (const rc of rcs) for (const names of Object.values(rc.groups)) for (const n of names) {
    votes.set(`${rc.chamber}|${n}`, (votes.get(`${rc.chamber}|${n}`) ?? 0) + 1);
  }
  const rows = map.filter((r) => r.state === sp.state && r.session === sp.session);
  const labels: LabelRow[] = [...votes.keys()].sort().map((k) => {
    const chamber = k.slice(0, k.indexOf('|'));
    const label = k.slice(k.indexOf('|') + 1);
    const persons = [...new Set(rows.filter((x) => x.chamber === chamber && x.label === label).map((x) => x.openstatesPersonId))];
    if (persons.length !== 1) throw new Error(`label ${chamber} ${label}: ${persons.length} persons in the map`);
    const pid = persons[0];
    const r = rows.find((x) => x.chamber === chamber && x.label === label)!;
    const shared = pid ? [...new Set(rows.filter((x) => x.chamber === chamber && x.label !== label && x.openstatesPersonId === pid && votes.has(`${chamber}|${x.label}`)).map((x) => x.label))] : [];
    return {
      chamber, label, person_id: pid, person_name: pid ? r.name : null, kind: pid ? 'override' : null, seated: pid ? true : null,
      roster_agrees: pid ? true : null, override_key: `${sp.state}:${sp.session}:${chamber}:${label}`, votes: votes.get(k)!, shared_person: shared,
    };
  });
  return { state: sp.state, session: sp.session, supplement_sha256: o.supplementSha256, name_overrides_sha256: o.nameOverridesSha256, extract: o.extract, labels };
}
