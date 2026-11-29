// Item headings (number and title) printed in Bloomington council minutes, memoranda and packet agendas.
//
// A heading read here can become a bill row on a politician's public record when the city's legislation feed does
// not list the item, so the reader is strict: a title is returned only when it is printed whole and cleanly
// bounded. Anything doubtful gives `title: null` (the caller then raises an exception for a person). Title text is
// never completed or corrected; it is the printed text with its line breaks joined and its spaces collapsed.
import { FOOTER, itemNumberFor, layoutRows, type Row } from './minutes.js';

export interface ItemHeading {
  /** The record's item number as printed, normalised only by `itemNumberFor` ("Ord 21-05", "Ord 2025-41"). */
  itemNumber: string;
  /** The printed title, or null when the heading has a number but no clean title. */
  title: string | null;
  form: 'margin' | 'numbered' | 'agenda';
  /** The heading text as printed (lines joined), for the report. */
  line: string;
}

const ITEM_TYPE = String.raw`(Appropriation Ordinance|Ordinance|Resolution)`;
// A two- or four-digit year only: a three-digit year is a misread, and would file under the wrong session.
const ITEM_NUM = String.raw`((?:\d{2}|\d{4})-\d{1,3})`;
/** A printed time stamp: "[8:33pm]", "[7:38 pm]". */
const TIME_STAMP = /\s*\[\d{1,2}:\d{2}\s*[ap]\.?m\.?\]/i;
/** A printed page number on a line of its own. */
const PAGE_NUMBER = /^\s*\d{1,3}\s*$/;
/** Words a title does not end on: a title that does is cut off (a page break, a lost line). */
const DANGLING_WORD =
  /\b(?:of|the|and|or|to|a|an|for|in|on|by|with|from|at|as|its|re|entitled|titled|regarding|amending|concerning)$/i;
/** "Council Sponsor: CM Rollo", "Council Sponsor - N/A", "Sponsor: CM Stosberg": printed after a title, never part of it. */
const SPONSOR = /\bCouncil\s+(?:Co-?\s*)?Sponsors?\b|\b(?:Co-?\s*)?Sponsors?\s*[:\-–—]/i;
/** A sentence boundary inside the text ("… ordinance. The council …"): narrative, not a title. */
const SENTENCE_BREAK = /[a-z]{2}[.!?]\s+[A-Z]/;

/** Join wrapped lines; a line ending in a hyphen after a letter or digit joins with no space ("Boxman-" "Mitchell"). */
function joinLines(lines: string[]): string {
  let s = '';
  for (const l of lines.map((x) => x.trim())) {
    if (!l) continue;
    if (!s) s = l;
    else if (/[A-Za-z0-9]-$/.test(s)) s += l;
    else s += ' ' + l;
  }
  return s.replace(/\s+/g, ' ').trim();
}

/** Words a small number may follow inside a title ("Title 8", "Rezoning 7 Acres", "District 4 Seat"). */
const NUMBER_WORDS =
  /^(?:titles?|chapters?|sections?|articles?|amendments?|phases?|lots?|lodge|local|districts?|numbers?|no|units?|rezon(?:e|ing)|areas?|schedules?|wards?|routes?|seats?|parts?|items?|exhibits?|attachments?|appendix|stage|tier|block|of|and|or|to|for|the|by|with|from|than|about|over|under|at|in|on|year|years|days?|months?|weeks?)$/i;

/**
 * A word processor's tracked-change note ("Deleted: . T", "Formatted: Font: Bold"). A document that prints one may
 * also print deleted words as plain text, so none of its headings gives a title.
 */
const TRACKED_CHANGE = /\b(?:Deleted|Inserted|Formatted|Commented|Moved \((?:insertion|deletion)\)):/;
const withoutTitles = (headings: ItemHeading[]): ItemHeading[] => headings.map((h) => ({ ...h, title: null }));

/** Count of a character in a string. */
const count = (s: string, ch: string) => s.split(ch).length - 1;

/**
 * Signs of a bad text layer (a scanned page read by OCR, or tracked changes printed in the margin) or a heading that
 * ran into other text: a square bracket (an unread time stamp such as "[7:47pn"), unbalanced parentheses or quotes,
 * runs of stray marks (".'.'."), or a digit glued between a letter and a quote ("PersonneI1'").
 */
function looksGarbled(t: string): boolean {
  if (/[[\]{}|<>\\~^_=#@]/.test(t)) return true;
  if (count(t, '(') !== count(t, ')') || count(t, '“') !== count(t, '”') || count(t, '"') % 2 !== 0) return true;
  if (/[.,;:'’`]{2,}/.test(t.replace(/\.\.\./g, '')) || /[A-Za-z]\d['’"]/.test(t)) return true;
  // Punctuation standing alone ("To Amend T: , 8 of the"), a stray lower-case letter ("Entitled "Boundaries" t
  // Expand"), or a word processor's tracked-change note read into the margin ("Deleted: . T").
  if (/\s[.,;:](?=\s|$)/.test(t) || /(?:^|\s)[b-z](?=\s|$)/.test(t)) return true;
  if (TRACKED_CHANGE.test(t)) return true;
  // A lone page number or footnote mark read into the middle of a title: "Expenditures Not 3 Otherwise Appropriated".
  for (const m of t.matchAll(/\b([A-Za-z]+) \d{1,2} [A-Z][a-z]/g)) if (!NUMBER_WORDS.test(m[1])) return true;
  return false;
}

/** The joined title, or null when it is empty or does not look whole (cut off, or a sentence of narrative). */
function cleanTitle(lines: string[]): string | null {
  // Trailing asterisks are footnote marks, not title text; asterisks inside a title stay.
  const t = joinLines(lines).replace(/\s*\*+$/, '');
  if (!t) return null;
  if (/[-–—,;:(&/]$/.test(t) || DANGLING_WORD.test(t)) return null;
  if (/\.$/.test(t) || SENTENCE_BREAK.test(t)) return null;
  if (looksGarbled(t)) return null;
  // "(cont'd)" repeats a heading; it is never proof of a title.
  if (/\(cont['’]?d\)/i.test(t)) return null;
  // A title line that starts with an item number ("Ordinance 2026-07 To Amend …") repeats or names another heading.
  if (/^(?:Appropriation )?(?:Ordinance|Resolution)\s+(?:No\.?\s*)?\d/i.test(t)) return null;
  return t;
}

/** Stands in for a page header or footer line in `rowsWithPageBreaks`; it never occurs in real text. */
const PAGE_BREAK = '\u0000page-break';
const isPageBreak = (r: Row | undefined) => !!r && !r.blank && r.body.trim() === PAGE_BREAK;

/**
 * Layout rows with each page header or footer line replaced by a page-break row (body text `PAGE_BREAK`, no margin),
 * so a heading never runs across a page break and a title cut by one can be told from a title that ended.
 */
function rowsWithPageBreaks(text: string): Row[] {
  return layoutRows(
    text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((l) => (FOOTER.test(l.replace(/\u200b/g, '')) ? PAGE_BREAK : l))
      .join('\n'),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Margin form (two-column minutes, 2020-2022): "Ordinance 21-05 - To Amend Title" / "8 of the …" / "… [8:33pm]"
// ---------------------------------------------------------------------------------------------------------------

const MARGIN_START = new RegExp(String.raw`^(Appropriation )?(Ordinance|Resolution) (?:No\.? ?)?${ITEM_NUM}(?:\s*[-–—])+\s*`);
/**
 * A margin cell that starts another heading: another item heading ("Resolution 21-06 - …"), a bare or continued
 * item heading ("Ordinance 21-05", "Ordinance 21-05  (cont'd)"), or a vote heading. A title line that only starts
 * with another item's number ("Resolution 23-22, Which …") is part of the title.
 */
const isOtherMarginHeading = (cell: string) =>
  MARGIN_START.test(cell) ||
  /^Vote to\b/.test(cell) ||
  new RegExp(String.raw`^(?:Appropriation )?(?:Ordinance|Resolution) (?:No\.? ?)?\d{2,4}-\d{1,3}\s*(?:\(cont['’]d\))?$`, 'i').test(cell);
/** A margin note: "Council questions:", "Council comment:  (cont'd)". "… - Re:" is part of a title. */
const isMarginNote = (cell: string) => /:\s*(?:\(cont['’]d\))?$/i.test(cell) && !/\bRe:$/i.test(cell);

function marginHeadings(rows: Row[]): ItemHeading[] {
  const out: ItemHeading[] = [];
  rows.forEach((row, i) => {
    if (row.blank) return;
    const m = MARGIN_START.exec(row.margin);
    if (!m) return;
    const itemNumber = itemNumberFor(m[1] ? 'Appropriation Ordinance' : m[2], m[3]);
    if (!itemNumber) return;
    const printed: string[] = [row.margin];
    const title: string[] = [];
    let cell = row.margin.slice(m[0].length);
    // True when the heading ends at its printed time stamp with nothing after it. Every whole margin heading in the
    // 2020-2022 minutes does; one that stops anywhere else (a blank line, a page break, a margin note, the next
    // heading) was often cut short in real minutes, so it gives no title.
    let stamped = false;
    for (let j = i; ; ) {
      const stamp = TIME_STAMP.exec(cell);
      if (stamp) {
        title.push(cell.slice(0, stamp.index));
        stamped = cell.slice(stamp.index + stamp[0].length).trim() === '';
        break;
      }
      title.push(cell);
      j += 1;
      const next = rows[j];
      // The margin paragraph ends at a blank line (or a page break), a line with no margin text, a margin note or
      // another heading.
      if (!next || next.blank || !next.margin) break;
      if (isOtherMarginHeading(next.margin) || isMarginNote(next.margin)) break;
      cell = next.margin;
      printed.push(cell);
    }
    out.push({ itemNumber, title: stamped ? cleanTitle(title) : null, form: 'margin', line: joinLines(printed) });
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Numbered form (minutes and memoranda, 2023 on): "6.1. Ordinance 2025-41", then the title on the next lines
// ---------------------------------------------------------------------------------------------------------------

const ONE_ITEM = String.raw`(?:Appropriation )?(?:Ordinance|Resolution) (?:No\.? ?)?\d{2,4}-\d{1,3}`;
/** "6.1. Ordinance 2025-41", "7.4 Resolution 2026-18", "6.4. Ordinance 2026-08, Ordinance 2026-09". */
const NUMBERED = new RegExp(String.raw`^\s*\d+\.(?:\d+\.?)*\s+(${ONE_ITEM}(?:(?:,\s*|,? and )${ONE_ITEM})*)(.*)$`);
/** A line that starts like a numbered agenda heading ("7. LEGISLATION …", "6.2. Ordinance …", "2 Entitled …", "8."). */
const ANY_NUMBERED = /^\s*[1-9]\d?(?:\.\d+)*(?:\.?\s+[A-Z]|\.\s*$)/;
/**
 * A real numbered heading: a dotted number, then an item type, an upper-case word ("7. LEGISLATION FOR …"), or
 * nothing ("8."). "2 Entitled …" or "12 Acres …" is a wrapped title line, not a heading.
 */
const REAL_NUMBERED = /^\s*\d+\.(?:\d+\.?)*(?:\s+(?:Appropriation|Ordinance|Resolution)\b|\s+[A-Z]{2,}\b|\s*$)/;
/** A line of the motion paragraph that follows a title. */
const MOTION_WORDS = /\b(?:moved|seconded|roll call)\b/i;
/** More title lines than this is not a title. */
const MAX_TITLE_LINES = 6;

function numberedTitle(rows: Row[], from: number): string | null {
  let j = from;
  // The title may follow the heading directly or after blank lines (memoranda print a blank line between). A page
  // break or page number before it: no title.
  while (j < rows.length) {
    const r = rows[j];
    if (r.blank || !r.body.trim()) j += 1;
    else break;
  }
  const lines: string[] = [];
  for (; j < rows.length; j++) {
    const r = rows[j];
    if (r.blank) {
      // A blank line ends the title, unless the page ends right after it (a page number or footer): the title may go
      // on over the page break.
      let k = j + 1;
      while (k < rows.length && (rows[k].blank || !(rows[k] as { body: string }).body.trim())) k += 1;
      const after = rows[k];
      if (after && !after.blank && (isPageBreak(after) || PAGE_NUMBER.test(after.body))) return null;
      break;
    }
    const body = r.body.trim();
    if (!body) continue;
    // A page break or page number inside or right after the heading: the title may run onto the next page. No title.
    if (isPageBreak(r) || PAGE_NUMBER.test(body)) return null;
    if (MOTION_WORDS.test(body)) break;
    if (ANY_NUMBERED.test(body)) {
      // A real heading ends the title. A line that only starts like one ("2 Entitled …") is a wrapped title line; one
      // that is unclear ("2. Entitled things") gives no title rather than a cut one.
      if (REAL_NUMBERED.test(body)) break;
      if (/^\s*\d+\./.test(body)) return null;
    }
    // Memoranda print the sponsor right after the title on its last line: "… for the Year 2026 Council Sponsor - N/A".
    const sponsor = SPONSOR.exec(body);
    if (sponsor) {
      lines.push(body.slice(0, sponsor.index));
      break;
    }
    lines.push(body);
    if (lines.length > MAX_TITLE_LINES) return null;
  }
  return cleanTitle(lines);
}

function numberedHeadings(rows: Row[]): ItemHeading[] {
  const out: ItemHeading[] = [];
  rows.forEach((row, i) => {
    if (row.blank) return;
    const m = NUMBERED.exec(row.body);
    if (!m) return;
    const rest = m[2].trim();
    // Only a heading line that names the item(s) and nothing else (or a time stamp, or a dash and a title on the
    // same line) is a heading. "1. Ordinance 21-06, Section 1, shall be amended …" in an amendment form is a list item,
    // and "(cont'd)" repeats a heading.
    const sameLineTitle = /^[-–—]/.test(rest);
    const clean = rest === '' || rest.replace(TIME_STAMP, '').trim() === '';
    if (!clean && !sameLineTitle) return;
    const items = [...m[1].matchAll(new RegExp(String.raw`${ITEM_TYPE} (?:No\.? ?)?${ITEM_NUM}`, 'g'))]
      .map((x) => itemNumberFor(x[1], x[2]))
      .filter((x): x is string => x !== null);
    if (!items.length) return;
    // A title on the heading line itself may wrap into the lines below: no title.
    // A shared title is not proof for either item.
    const title = clean && items.length === 1 ? numberedTitle(rows, i + 1) : null;
    const line = row.body.replace(/\s+/g, ' ').trim();
    for (const itemNumber of items) out.push({ itemNumber, title, form: 'numbered', line });
  });
  return out;
}

/**
 * Item headings of approved minutes or a clerk's memorandum (layout text): margin headings, then numbered headings,
 * each in document order.
 */
export function minutesHeadings(text: string): ItemHeading[] {
  const rows = rowsWithPageBreaks(text);
  const found = [...marginHeadings(rows), ...numberedHeadings(rows)];
  return TRACKED_CHANGE.test(text) ? withoutTitles(found) : found;
}

// ---------------------------------------------------------------------------------------------------------------
// Agenda form (packet agendas): "A. Ordinance 2026-38 - Amending Title 16 of the …"
// ---------------------------------------------------------------------------------------------------------------

/** "A. Ordinance 2026-38 - Amending …" (the `AGENDA_ITEM` shape of packets.ts, with the title after the dash). */
const AGENDA_LINE = new RegExp(String.raw`^\s*[A-Z]\.\s+${ITEM_TYPE}\s+(?:No\.?\s*)?${ITEM_NUM}\b(?:(?:\s*[-–—])+\s*(.*))?(.*)$`);
/** A line that starts like a lettered, roman-numbered or numbered agenda line ("S. Walnut Street" does too). */
const AGENDA_BLOCK = /^\s*(?:[A-Z]|[ivx]+|\d+)\.\s/;
/**
 * A real agenda block start: a lettered item naming legislation or a memo ("B. Ordinance …", "B. A Memo from …"), a
 * roman-numbered sub-item ("i. Proposed Amendment 01 …"), or a numbered section ("7. Legislation for …").
 */
const REAL_AGENDA_BLOCK =
  /^\s*(?:[A-Z]\.\s+(?:Appropriation|Ordinance|Resolution|A Memo|Memo|Proposed|Reports?|Councilmembers|The Mayor|Council Committees|Public)\b|[ivx]+\.\s+\S|\d+\.\s+[A-Z])/;

/** Item headings of a packet agenda (layout text): the lettered item lines, in order. */
export function agendaHeadings(text: string): ItemHeading[] {
  const lines = text.replace(/\u200b/g, '').replace(/\r\n?/g, '\n').split('\n');
  const out: ItemHeading[] = [];
  lines.forEach((l, i) => {
    const m = AGENDA_LINE.exec(l);
    if (!m) return;
    const itemNumber = itemNumberFor(m[1], m[2]);
    if (!itemNumber) return;
    const printed = [l];
    const title: string[] = [];
    // "B. Ordinance 2026-39 (cont'd)" repeats a heading.
    if (/^\s*\(cont/i.test(m[4])) return;
    const hasDash = m[3] !== undefined;
    // A page-bottom note ("*Members of the public may speak …") right under the title: the title may go on over the
    // page break, so no title.
    let pageNote = false;
    const sameLineSponsor = hasDash ? SPONSOR.exec(m[3]) : null;
    if (hasDash) title.push(sameLineSponsor ? m[3].slice(0, sameLineSponsor.index) : m[3]);
    // True when the title stops somewhere that does not prove it ended: a page break, or a wrapped line that only
    // starts like an agenda item ("S. Walnut Street …", "W. Cory Drive …").
    let cut = false;
    for (let j = i + 1; j < lines.length && !sameLineSponsor; j++) {
      const next = lines[j];
      if (/^\s*\*/.test(next)) {
        pageNote = true;
        break;
      }
      if (FOOTER.test(next) || PAGE_NUMBER.test(next)) {
        cut = true;
        break;
      }
      if (!next.trim()) {
        // The page ends right after the blank line (a page number or footer): the title may go on over the break.
        const after = lines.slice(j + 1).find((x) => x.trim());
        if (after !== undefined && (PAGE_NUMBER.test(after) || FOOTER.test(after))) cut = true;
        break;
      }
      if (AGENDA_BLOCK.test(next)) {
        if (!REAL_AGENDA_BLOCK.test(next)) cut = true;
        break;
      }
      const sponsor = SPONSOR.exec(next);
      if (sponsor) {
        // "Council Sponsor: …" on its own line ends the title; printed after title text on the same line, it is cut off.
        printed.push(next.slice(0, sponsor.index));
        title.push(next.slice(0, sponsor.index));
        break;
      }
      printed.push(next);
      title.push(next);
    }
    // No dash after the number, or other text right after it: no clean title.
    const clean = hasDash && m[4].trim() === '' && !pageNote && !cut;
    out.push({ itemNumber, title: clean ? cleanTitle(title) : null, form: 'agenda', line: joinLines(printed) });
  });
  return TRACKED_CHANGE.test(text) ? withoutTitles(out) : out;
}
