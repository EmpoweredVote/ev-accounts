// Sponsor reader for Bloomington Common Council meeting packets.
//
// Pure text parsing of a packet's layout text (`minutesTextFromPdf`). A packet names who sponsored an item in four
// places, and only these count (never a mover, seconder or presenter):
//   1. an amendment form: "Ordinance #: 2026-22" / "Amendment #: 01" / "Submitted by: Cm. Piedmont-Smith"
//      (also "Legislation: Resolution 2026-23" / "Amendment: 01" / "Sponsor: CM Piedmont-Smith");
//   2. an agenda line: "Council Sponsor: CM Rollo" under "A. Ordinance 2026-38 - ..." or under a sub-item
//      "i. Proposed Amendment 01 to Ordinance 2026-27" (a packet-only reader; the memo reader is not used here);
//   3. the reasonable-condition table: "RC #  Council Sponsor  Topic ..." with rows "6  CM Flaherty  Sustainability";
//   4. a sponsor sentence: "This Reasonable Condition 05 is sponsored by Councilmember Zulich.", or a synopsis heading
//      read by `sponsorSentencesWithItems`.
// Later steps resolve names to people, so a wrong name here reaches voters: an unread item is always better than a
// guessed one. A form or row that cannot be tied to its item gets itemNumber null (the caller raises an exception).
import { itemNumberFor, twoDigits } from './minutes.js';
import { COUNCIL_TITLE, ITEM_HEADING, readNames, sponsorSentencesWithItems, type DocumentSponsorSentence } from './sponsors.js';

export interface IgnoredSponsorLine {
  /**
   * nested: a sub-amendment ("Am. 01 to Am. 03"); no_title: a submitter with no council title; withdrawn: a withdrawn
   * condition; not_applicable: "Council Sponsor: N/A ...". None of these gives a row.
   */
  reason: 'nested' | 'no_title' | 'withdrawn' | 'not_applicable';
  line: string;
}

/** One sponsor entry of a packet, with where it was read and how its bill was proven. */
export interface PacketSponsorSentence extends DocumentSponsorSentence {
  /**
   * form: an amendment form's names line; table: a condition-table row; agenda: a "Council Sponsor:" line; sentence: a
   * sponsor sentence (a synopsis, "This Amendment 01 is sponsored by ...": text a packet reprints from minutes).
   */
  origin: 'form' | 'table' | 'agenda' | 'sentence';
  /**
   * own: the bill is the form's own "Ordinance #:" / "Resolution #:" line or the condition table's own title;
   * fallback: anything else (the nearest heading, the agenda block, a sentence's form). null when there is no bill.
   */
  proof: 'own' | 'fallback' | null;
  /**
   * same_label: the file ties this label and these names to two bills, and this entry's bill is not its own line (its
   * itemNumber is then null). names_differ: two entries proven by their own lines name different members for this
   * bill and label (the itemNumber is kept so the disagreement can be named; it is never a row).
   */
  held?: 'same_label' | 'names_differ';
  /**
   * A form's names line: its index in `text.split('\n')` (the text read). Used to find the PDF page the line is on, and
   * the form's own Synopsis. Not set for the other origins.
   */
  line?: number;
}

export interface PacketSponsors {
  found: PacketSponsorSentence[];
  ignored: IgnoredSponsorLine[];
}

const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim();
/** A list bullet before a form line. U+F0B7 is the Symbol-font bullet some 2025 forms print (meeting file 15924). */
const BULLET = String.raw`(?:[●•▪◦\uf0b7]\s*)?`;

/** "Amendment #: 01", "Amendment: 01", "Amendment No.: 3", "● Amendment #: Amendment 05". The value is group 1. */
const FORM_HEADER = new RegExp(String.raw`^${BULLET}Amendment\s*(?:#|No\.?)?\s*:\s*(.*)$`, 'i');
/** "Submitted by: Cm. X", "Submitted By: CM X", "Sponsor: CM X". The value is group 1. */
const NAMES_LINE = new RegExp(String.raw`^${BULLET}(?:Submitted\s+by|Sponsors?)\s*:\s*(.*)$`, 'i');
/** A form's own item line: "Ordinance #:", "Ord. #:", "Appropriation Ord. #:", "Resolution #:", "Legislation:". */
const ITEM_LINE = new RegExp(
  String.raw`^${BULLET}(Appropriation\s+Ord(?:inance|\.)?|Ord(?:inance|\.)?|Resolution|Res\.?|Legislation)\s*(?:#|No\.?)?\s*:\s*(.*)$`,
  'i',
);
/** A condition form's own number line ("Reasonable Condition Number: 5", "RC # 03"): bounds a sentence's form. */
const RC_NUMBER_LINE = new RegExp(
  String.raw`^${BULLET}(?:Reasonable\s+Condition\s*(?:#|No\.?|Number)?\s*:?|RC\s*#?)\s*0*(\d{1,3})$`,
  'i',
);
/** How many non-blank lines a form's header block spans before and after its "Amendment #:" line. */
const FORM_REACH_BEFORE = 3;
const FORM_REACH_AFTER = 6;

/** "Appropriation Ord.", "Ord.", "Res." and the like as the type names `itemNumberFor` knows. */
function itemType(word: string): string | null {
  const w = word.toLowerCase();
  if (w.startsWith('app')) return 'Appropriation Ordinance';
  if (w.startsWith('ord')) return 'Ordinance';
  if (w.startsWith('res')) return 'Resolution';
  return null;
}

/**
 * The item an item line names, or null when it names none, two numbers, or two types that disagree. The number must
 * end at a space or the line's end: "Resolution #: 10-12-2022" is a date, not Res 10-12. Forms before 2024 print a
 * two-digit year ("Ordinance #: 21-06"); the number is kept as printed, the form the minutes give ("Ord 21-06").
 */
function itemFromLine(line: string): string | null {
  const m = ITEM_LINE.exec(line);
  if (!m) return null;
  const labelType = /^legislation$/i.test(m[1]) ? null : itemType(m[1]);
  // "Appropriation Ord. #: Appropriation Ord. #: 2026-02": the label printed twice.
  const value = m[2].replace(/^(?:(?:Appropriation\s+)?(?:Ordinance|Ord\.?|Resolution|Res\.?)\s*(?:#|No\.?)?\s*:\s*)+/i, '');
  const v = /^(?:(Appropriation\s+Ordinance|Appropriation\s+Ord\.?|Ordinance|Ord\.?|Resolution|Res\.?)\s*(?:No\.?\s*|#\s*)?)?(\d{2}(?:\d{2})?-\d{1,3})(?=\s|$)/i.exec(
    value,
  );
  if (!v) return null;
  // A value naming a second number ("2024-04 / 2024-05", "19-03; 19-04") does not say which bill the form is.
  if (/(?:^|[^\d-])\d{2}(?:\d{2})?-\d{1,3}(?!\d)/.test(value.slice(v.index + v[0].length))) return null;
  const valueType = v[1] ? itemType(v[1]) : null;
  if (labelType && valueType && labelType !== valueType) return null;
  const type = valueType ?? labelType;
  return type ? itemNumberFor(type, v[2]) : null;
}

/**
 * A line that starts an agenda or list block: "A. ...", "a. ...", "iv. ...", "6. ..." or "7.2. ...". A block start
 * that is not a readable item or amendment ends a search for the item above.
 */
const BLOCK_START = /^\s*(?:[A-Za-z]|[ivx]+|\d+(?:\.\d+)*)\.\s/;
/** How many lines above a form or condition table its fallback item heading may be. */
const HEADING_REACH = 40;

/**
 * The fallback item of a form with no item line of its own, or of a condition table with no title: the nearest
 * stand-alone item heading above it. The walk stops with null at a form (its "Amendment #:" or item line), another
 * condition table header, any other block start, or after HEADING_REACH lines: past those, the heading belongs to
 * something else.
 */
function boundedHeadingAbove(lines: string[], i: number): string | null {
  for (let j = i - 1; j >= Math.max(0, i - HEADING_REACH); j--) {
    const h = ITEM_HEADING.exec(lines[j]);
    if (h) return itemNumberFor(h[1], h[2]);
    if (!lines[j]) continue;
    if (FORM_HEADER.test(lines[j]) || ITEM_LINE.test(lines[j]) || BLOCK_START.test(lines[j]) || isTableHeader(lines, j)) return null;
  }
  return null;
}

/** "App Ord 22-01", "Ordinance 2026-18", "Res. 21-01" anywhere in a line (the longest type is tried first). */
const ITEM_REF = /\b(App(?:ropriation)?\.?\s+Ord(?:inance|\.)?|Ord(?:inance|\.)?|Res(?:olution|\.)?)\s+(?:No\.?\s*|#\s*)?(\d{2}(?:\d{2})?-\d{1,3})\b/gi;
/** How many non-blank lines after a form's names line its own text is checked for the item it names. */
const BODY_REACH = 12;
const fullYear = (n: string): string => n.replace(/^(\d{2})-/, '20$1-');

/**
 * True when the lines after a form's names line (up to the next form) name the item's number as another kind of
 * item: an "Ordinance #:" form whose text amends "App Ord 22-01".
 */
function bodyNamesOtherType(lines: string[], namesAt: number, itemNumber: string): boolean {
  const at = itemNumber.lastIndexOf(' ');
  const prefix = itemNumber.slice(0, at);
  const number = fullYear(itemNumber.slice(at + 1));
  for (const j of near(lines, namesAt, 1, BODY_REACH)) {
    if (FORM_HEADER.test(lines[j])) break;
    for (const m of lines[j].matchAll(ITEM_REF)) {
      const type = itemType(m[1]);
      const other = type ? itemNumberFor(type, m[2]) : null;
      if (other && fullYear(m[2]) === number && other.slice(0, other.lastIndexOf(' ')) !== prefix) return true;
    }
  }
  return false;
}

/** Indexes of the next `reach` non-blank lines from `i` (not counting `i`), walking in `step` direction. */
function near(lines: string[], i: number, step: 1 | -1, reach: number): number[] {
  const out: number[] = [];
  for (let j = i + step; j >= 0 && j < lines.length && out.length < reach; j += step) if (lines[j]) out.push(j);
  return out;
}

/** A short line that is only a name ("Rollo", "and Piedmont-Smith"): the rest of a name list that wrapped. */
const isNameOnly = (line: string): boolean =>
  /^(?:(?:and|&)\s+)?[A-Z][A-Za-z'’-]*(?:\s+[A-Z][A-Za-z'’-]*){0,2}$/.test(line) && readNames(`CM ${line}`).names.length > 0;
/** A names line that stops on a bare title, "and" or a comma: the name went on to the next line. */
const DANGLING = /(?:^|\s)(?:CMs?\.?|Cms?\.?|Councilmembers?|and|&)$|,$/;

const sponsors = (names: string[]) => names.map((printed) => ({ printed, role: 'sponsor' as const }));

// ---- 1. amendment forms ------------------------------------------------------------------------------------------

function readForms(lines: string[], found: PacketSponsorSentence[], ignored: IgnoredSponsorLine[]): void {
  lines.forEach((line, i) => {
    const header = FORM_HEADER.exec(line);
    if (!header) return;
    const value = header[1].trim();
    // A sub-amendment ("Am. 01 to Am. 03", "Sub-amendment A") has no label in the record: never a row.
    if (/\bto\b/i.test(value) || /sub-?\s*amendment/i.test(value)) {
      ignored.push({ reason: 'nested', line });
      return;
    }
    const num = /^(?:Am(?:endment)?\.?\s*)?(?:#|No\.?)?\s*(\d{1,3})\b/i.exec(value);
    if (!num) return;
    const label = `Amendment ${twoDigits(num[1])}`;

    // The header block: a few lines after "Amendment #:", up to the next form ...
    const after: number[] = [];
    for (const j of near(lines, i, 1, FORM_REACH_AFTER)) {
      if (FORM_HEADER.test(lines[j])) break;
      after.push(j);
    }
    // ... and a few before it ("Ordinance #: 2026-22" is printed above), not reaching back into the previous form.
    const before: number[] = [];
    for (const j of near(lines, i, -1, FORM_REACH_BEFORE)) {
      if (FORM_HEADER.test(lines[j]) || NAMES_LINE.test(lines[j])) break;
      before.push(j);
    }
    const namesAt = after.find((j) => NAMES_LINE.test(lines[j]));
    if (namesAt === undefined) return;

    // The item: the form's own item line; else the nearest item heading above the form; nothing else.
    const own = [...before, ...after.filter((j) => j < namesAt)].find((j) => ITEM_LINE.test(lines[j]));
    // "Appropriation" alone on the line above "Ordinance #: 22-01" is the same label, wrapped (meeting file 10926).
    const wrapped = own !== undefined && /^Appropriation$/i.test(lines[near(lines, own, -1, 1)[0] ?? -1] ?? '');
    const found1 = own !== undefined ? itemFromLine(`${wrapped ? 'Appropriation ' : ''}${lines[own]}`) : boundedHeadingAbove(lines, i);
    // The form's own text must not name the same number as another kind of item: "Ordinance #: 22-01" over
    // "1. App Ord 22-01 shall be amended" does not prove which bill it is (Ord 22-01 is another bill).
    const itemNumber = found1 !== null && bodyNamesOtherType(lines, namesAt, found1) ? null : found1;
    const proof = itemNumber === null ? null : own !== undefined ? ('own' as const) : ('fallback' as const);

    let sentence = lines[namesAt];
    let rest = NAMES_LINE.exec(sentence)![1].trim();
    // A list that stops on "and", "&", a comma or a bare title went on: join the next non-blank line when it is only
    // a name. A list still dangling after that is incomplete, and an incomplete list is never read (as agendaLines).
    if (DANGLING.test(rest)) {
      const next = lines[near(lines, namesAt, 1, 1)[0] ?? -1];
      if (!next || !isNameOnly(next)) return;
      rest = `${rest} ${next}`;
      sentence = `${sentence} ${next}`;
      if (DANGLING.test(rest)) return;
    }
    if (!COUNCIL_TITLE.test(`${rest} `)) {
      ignored.push({ reason: 'no_title', line: sentence });
      return;
    }
    const read = readNames(rest, { commaList: true });
    if (!read.names.length) return;
    found.push({ label, sentence, names: sponsors(read.names), placeholder: false, itemNumber, origin: 'form', proof, line: namesAt });
  });
}

// ---- 3. the reasonable-condition table ---------------------------------------------------------------------------

/** "RC #  Council Sponsor  ..." on one line, or "R  Council ..." over "C  Sponsor ..." (a narrow first column). */
function isTableHeader(lines: string[], i: number): boolean {
  if (/\bRC\b.*\bCouncil\s+Sponsor/i.test(lines[i])) return true;
  const next = near(lines, i, 1, 1)[0];
  return /^R\s+Council\b/.test(lines[i]) && next !== undefined && /^C\s+Sponsor\b/.test(lines[next]);
}

const TABLE_TITLE =
  /^Reasonable\s+Conditions?\s+(?:(?:for|to|on)\s+)?(Appropriation Ordinance|Ordinance|Resolution)\s+(?:No\.?\s*)?(\d{4}-\d{1,3})\b/i;
/** A table row: its RC number, then the sponsor cell starting with a council title. */
const ROW = /^(\s*)(\d{1,2})\s+(CMs?\.?|Cms?\.?|Councilmembers?)(?=\s|$)/;
/** How many non-blank lines below the header the first row may start. */
const FIRST_ROW_REACH = 4;

/** The column cell that starts at `col` (one either side allowed) in a layout line, up to the next 3-space gap. */
function cellAt(raw: string, col: number): string {
  for (const c of [col, col - 1, col + 1]) {
    if (c < 0 || c >= raw.length || raw[c] === ' ' || (c > 0 && raw[c - 1] !== ' ')) continue;
    return raw.slice(c).split(/\s{3,}/)[0].trim();
  }
  return '';
}

function readTables(raw: string[], lines: string[], found: PacketSponsorSentence[], ignored: IgnoredSponsorLine[]): void {
  for (let h = 0; h < lines.length; h++) {
    if (!lines[h] || !isTableHeader(lines, h)) continue;
    // The table's item: its own title just above the header ("Reasonable Conditions Ordinance 2026-06:"); else the
    // nearest item heading above it, within the same bounds as a form's.
    const titleAt = near(lines, h, -1, FORM_REACH_BEFORE).find((j) => TABLE_TITLE.test(lines[j]));
    const title = titleAt !== undefined ? TABLE_TITLE.exec(lines[titleAt]) : null;
    const itemNumber = title ? itemNumberFor(title[1], title[2]) : boundedHeadingAbove(lines, h);
    const proof = itemNumber === null ? null : title ? ('own' as const) : ('fallback' as const);

    // Rows run from the first row to the first later line that starts at the left edge and is not a row.
    const firstRow = near(lines, h, 1, FIRST_ROW_REACH).find((j) => ROW.test(raw[j]));
    if (firstRow === undefined) continue;
    let end = firstRow + 1;
    while (end < raw.length && !(lines[end] && !ROW.test(raw[end]) && /^\s{0,3}\S/.test(raw[end]))) end++;
    const rows: number[] = [];
    for (let j = firstRow; j < end; j++) if (ROW.test(raw[j])) rows.push(j);

    rows.forEach((r, k) => {
      const m = ROW.exec(raw[r])!;
      const block = raw.slice(r, k + 1 < rows.length ? rows[k + 1] : end);
      // A withdrawn condition was never voted as itself: no row (P3). Any "withdrawn" in the row's cells counts.
      if (/\bwithdrawn\b/i.test(block.join(' '))) {
        ignored.push({ reason: 'withdrawn', line: lines[r] });
        return;
      }
      // The sponsor cell, with the lines it wraps onto ("CM" over "Flaherty"). A piece that starts in lower case is a
      // word broken without a hyphen ("Rosenbarg" over "er"): the name cannot be read as printed, so nothing is.
      const col = m[0].length - m[3].length;
      const pieces = [cellAt(raw[r], col), ...block.slice(1).map((l) => cellAt(l, col)).filter(Boolean)];
      if (pieces.slice(1).some((p) => /^[a-z]/.test(p))) return;
      const cell = collapse(pieces.join(' '));
      // A sponsor cell that ends on "and", "&", a comma or a bare title lost its last name: not read.
      if (DANGLING.test(cell)) return;
      const read = readNames(cell, { commaList: true });
      if (!read.names.length) return;
      const n = Number(m[2]);
      found.push({
        // The quote is the row as printed: every line of it, trimmed, in the order the text holds them.
        label: `Reasonable Condition ${n}`, sentence: collapse(block.join(' ')), names: sponsors(read.names), placeholder: false, itemNumber,
        origin: 'table', proof,
      });
    });
    h = end - 1;
  }
}

// ---- 4. sponsor sentences that carry their own label -------------------------------------------------------------
//
// "This Reasonable Condition 05 is sponsored by Councilmember Zulich." is a form's synopsis under a bare "Synopsis"
// heading, which `sponsorSentencesWithItems` (it needs "<Label> Synopsis:") does not read.

const SELF = /\bThis\s+(Amendment|Reasonable\s+Condition|RC)\s+#?\s*0*(\d{1,3})\s+(?:is|was)\s+(co-?)?sponsored\s+by\s/i;
/** A period that ends the sentence: not one after a title abbreviation or a single initial. */
const SENTENCE_END = /(?<!(?:^|\s)(?:Cms?|CMs?|Mr|Ms|Mrs|Dr|St|[A-Z]))\.(?=\s|$)/;
/** How far above a sentence (non-blank lines) its form's item line may be. */
const SENTENCE_REACH = 25;

function selfLabelledSentences(lines: string[], found: PacketSponsorSentence[]): void {
  lines.forEach((line, i) => {
    const m = SELF.exec(line);
    if (!m) return;
    const amendment = /^amendment$/i.test(m[1]);
    const label = amendment ? `Amendment ${twoDigits(m[2])}` : `Reasonable Condition ${Number(m[2])}`;
    const text = collapse([line.slice(m.index), ...near(lines, i, 1, 3).map((j) => lines[j])].join(' '));
    const stop = SENTENCE_END.exec(text);
    if (!stop) return;
    const sentence = text.slice(0, stop.index + 1);
    const read = readNames(sentence.slice(SELF.exec(sentence)!.index + SELF.exec(sentence)![0].length));
    if (!read.names.length) return;
    // The item: the item line of the sentence's own form, above it; else null. The search stops at another form: an
    // amendment or condition number line for another number, or a second submitter line.
    let itemNumber: string | null = null;
    let submitters = 0;
    for (const j of near(lines, i + 1, -1, SENTENCE_REACH)) {
      const l = lines[j];
      const header = FORM_HEADER.exec(l);
      const rc = RC_NUMBER_LINE.exec(l);
      if (header || rc) {
        const num = header ? /\d{1,3}/.exec(header[1])?.[0] : rc![1];
        if (!num || Number(num) !== Number(m[2]) || Boolean(header) !== amendment) break;
      }
      if (NAMES_LINE.test(l) && ++submitters > 1) break;
      if (ITEM_LINE.test(l)) {
        itemNumber = itemFromLine(l);
        break;
      }
    }
    // No fallback to the nearest item heading: a condition form prints its item as "● Ordinance 2026-06 to Amend ...",
    // and the nearest stand-alone heading above was another item in meeting files 16568 (App Ord 2025-11) and 16726
    // (Res 2026-07). With no item line of its own, the sentence's item is not proved.
    const role = m[3] ? ('cosponsor' as const) : ('sponsor' as const);
    found.push({
      label, sentence, names: read.names.map((printed) => ({ printed, role })), placeholder: false, itemNumber,
      origin: 'sentence', proof: itemNumber === null ? null : 'fallback',
    });
  });
}

// ---- 2. agenda "Council Sponsor:" lines ---------------------------------------------------------------------------
//
// A packet agenda prints each item as a lettered line, "A. Ordinance 2026-38 - Amending Title 16 ..." (the title may
// wrap), and an amendment to it as a roman sub-item, "i. Proposed Amendment 01 to Ordinance 2026-27". The
// "Council Sponsor:" line below either belongs to that block. The memo reader `councilSponsorHeadings` needs a
// stand-alone "Ordinance 2026-38" line, so on a packet agenda it proved no item; it stays unchanged for memoranda.

const SPONSOR_LINE = /Council\s+(Co-?\s*)?Sponsors?(?:\s*[:\-\u2013\u2014]\s*|\s+(?=N\/A\b))/i;
/** "A. Ordinance 2026-38 - Amending ...": an item block. */
const AGENDA_ITEM = /^\s*[A-Z]\.\s+(Appropriation Ordinance|Ordinance|Resolution)\s+(?:No\.?\s*)?(\d{2,4}-\d{1,3})\b/;
/** How many non-blank lines above a sponsor line its block start may be (title lines, a page break's footer). */
const AGENDA_REACH = 12;
/** "i. Proposed Amendment 01 to Ordinance 2026-27": an amendment block with its own label and item. */
const AGENDA_AMENDMENT =
  /^\s*[ivx]+\.\s+Proposed Amendment\s+#?(\d+)\s+to\s+(Appropriation Ordinance|Ordinance|Resolution)\s+(\d{4}-\d{1,3})/;

/** Sponsor lines of a packet agenda: tied to the nearest block start above, with no other sponsor line between. */
function agendaLines(source: string[], found: PacketSponsorSentence[]): void {
  const lines: string[] = [];
  for (const l of source.filter(Boolean)) {
    // The marker itself can wrap: "... Council" / "Sponsor: CM Stosberg".
    if (lines.length && /\bCouncil$/.test(lines[lines.length - 1]) && /^(?:Co-?\s*)?Sponsors?\s*[:\-\u2013\u2014]/i.test(l)) {
      lines[lines.length - 1] += ` ${l}`;
    } else lines.push(l);
  }
  lines.forEach((line, i) => {
    const m = SPONSOR_LINE.exec(line);
    if (!m) return;
    let rest = line.slice(m.index + m[0].length).trim();
    // "N/A", "None" or nothing: no council sponsor (N/A and None are listed by `notApplicable`).
    if (!rest || /^(?:N\/A|none)\b/i.test(rest)) return;
    let label: string | null = null;
    let itemNumber: string | null = null;
    let readable = false;
    // The nearest block start above. Only a lettered item line, a "Proposed Amendment" sub-item or a stand-alone item
    // heading is readable; any other block start ("B. The Mayor ...", "a. Public Works ...", "6. Legislation ...")
    // gives nothing, and so does reaching another sponsor line or the reach limit.
    for (const j of near(lines, i, -1, AGENDA_REACH)) {
      if (SPONSOR_LINE.test(lines[j])) break;
      const am = AGENDA_AMENDMENT.exec(lines[j]);
      const item = AGENDA_ITEM.exec(lines[j]) ?? ITEM_HEADING.exec(lines[j]);
      if (am) {
        label = `Amendment ${twoDigits(am[1])}`;
        itemNumber = itemNumberFor(am[2], am[3]);
        readable = itemNumber !== null;
      } else if (item) {
        itemNumber = itemNumberFor(item[1], item[2]);
        readable = itemNumber !== null;
      }
      if (am || item || BLOCK_START.test(lines[j])) break;
    }
    if (!readable) return;
    let sentence = line.slice(m.index);
    const next = lines[i + 1];
    if (DANGLING.test(rest)) {
      if (!next || !isNameOnly(next)) return;
      rest = `${rest} ${next}`;
      sentence = `${sentence} ${next}`;
      if (DANGLING.test(rest)) return;
    }
    const read = readNames(rest, { commaList: true });
    if (!read.names.length) return;
    const role = m[1] ? ('cosponsor' as const) : ('sponsor' as const);
    found.push({
      label, sentence, names: read.names.map((printed) => ({ printed, role })), placeholder: false, itemNumber,
      origin: 'agenda', proof: 'fallback',
    });
  });
}

/** "Council Sponsor: N/A" and "None" give no row; they are listed here. */
const NOT_APPLICABLE = /Council\s+(?:Co-?\s*)?Sponsors?(?:\s*[:\-\u2013\u2014]\s*|\s+)(?:N\/A|none)\b/i;

function notApplicable(lines: string[], ignored: IgnoredSponsorLine[]): void {
  lines.forEach((line, i) => {
    // The marker can wrap: "... Council" / "Sponsor: N/A ...".
    const joined = /\bCouncil$/.test(line) && lines[i + 1] ? `${line} ${lines[i + 1]}` : line;
    const m = NOT_APPLICABLE.exec(joined);
    if (m && m.index < line.length) ignored.push({ reason: 'not_applicable', line: joined.slice(m.index) });
  });
}

// ---- all together ------------------------------------------------------------------------------------------------

/**
 * Two entries are one when they name the same proved item, label and names. Item-less entries are never merged:
 * nothing proves they are the same subject (one agenda prints "Council Sponsor: CM Stosberg" for three subjects).
 */
const dedupeKey = (s: PacketSponsorSentence): string | null =>
  s.itemNumber === null
    ? null
    : [s.itemNumber, s.label ?? '', s.names.map((n) => `${n.printed}/${n.role}`).sort().join('+')].join('|');

/** Every sponsor a packet's text names, and the sponsor lines it deliberately did not read. */
export function packetSponsorSentences(text: string): PacketSponsors {
  const raw = text.replace(/[\u200b\u00ad]/g, '').split('\n');
  const lines = raw.map(collapse);
  const found: PacketSponsorSentence[] = [];
  const ignored: IgnoredSponsorLine[] = [];
  readForms(lines, found, ignored);
  readTables(raw, lines, found, ignored);
  selfLabelledSentences(lines, found);
  agendaLines(lines, found);
  // "<Label> Synopsis:" sentences. `sponsorSentencesWithItems` also returns the memo reader's Council Sponsor lines;
  // those are the only entries it gives with no label, and the packet agenda reader above replaces them.
  found.push(
    ...sponsorSentencesWithItems(text)
      .filter((s) => s.label !== null && !s.placeholder && s.names.length > 0)
      .map((s) => ({ ...s, origin: 'sentence' as const, proof: s.itemNumber === null ? null : ('fallback' as const) })),
  );
  notApplicable(lines, ignored);

  // One entry per item, label and names; it is proven by its own line when any copy is.
  const seen = new Map<string, PacketSponsorSentence>();
  const unique: PacketSponsorSentence[] = [];
  for (const s of found) {
    const key = dedupeKey(s);
    const first = key === null ? undefined : seen.get(key);
    if (first) {
      if (s.proof === 'own') first.proof = 'own';
      continue;
    }
    const copy = { ...s };
    if (key !== null) seen.set(key, copy);
    unique.push(copy);
  }
  const names = (s: PacketSponsorSentence) => s.names.map((n) => `${n.printed}/${n.role}`).sort().join('+');
  const tied = (s: PacketSponsorSentence) => s.label !== null && s.itemNumber !== null;
  const hold = new Set<PacketSponsorSentence>();
  // One label with the same names tied to two different items in one file. An entry whose bill is its own line (a
  // form's "Ordinance #:", a table's title) keeps it: three "Amendment 01" forms by one member on three bills are
  // three amendments. Any other entry in the group does not say which bill is right, so it is not tied.
  const items = new Map<string, Set<string>>();
  const groupKey = (s: PacketSponsorSentence) => `${s.label}|${names(s)}`;
  for (const s of unique.filter(tied)) items.set(groupKey(s), (items.get(groupKey(s)) ?? new Set<string>()).add(s.itemNumber as string));
  for (const s of unique.filter(tied)) if ((items.get(groupKey(s))?.size ?? 0) > 1 && s.proof !== 'own') hold.add(s);
  // Two own-line entries for one bill and label that name different members: the file contradicts itself, so neither
  // is a row, whether or not each name resolves.
  const ownNames = new Map<string, Set<string>>();
  const billKey = (s: PacketSponsorSentence) => `${s.itemNumber}|${s.label}`;
  const own = unique.filter((x) => tied(x) && x.proof === 'own' && !hold.has(x));
  for (const s of own) ownNames.set(billKey(s), (ownNames.get(billKey(s)) ?? new Set<string>()).add(names(s)));
  const differ = new Set(own.filter((s) => (ownNames.get(billKey(s))?.size ?? 0) > 1));
  // A held entry becomes a no_item exception rather than a row on the wrong bill.
  const resolved = unique.map((s) => (hold.has(s) ? { ...s, itemNumber: null, proof: null, held: 'same_label' as const }
    : differ.has(s) ? { ...s, held: 'names_differ' as const } : s));
  return { found: resolved, ignored };
}
