// Parser for CivicPlus-hosted municipal council minutes (AgendaCenter/ViewFile/Minutes).
//
// WHAT THIS IS FOR
// ----------------
// Triage, not evidence. It reads one meeting's extracted text and returns a structured
// record of the meeting: who was on the roll, what numbered instruments were considered,
// what each instrument was TITLED, who filed it, who moved it, who seconded it, and how
// the vote came out.
//
// It exists because of a measured failure. In the Brewer pass the decisive instrument
// (2026-A004, the Village Partnership Initiative BUILD match) was missed on a first read
// because an ACTION line carries no topic words -- "moved that the order have passage"
// says nothing about transportation. Pairing every ACTION line with ITS OWN item title is
// the whole fix, and it is mechanical.
//
// WHAT THIS IS NOT FOR
// --------------------
// Nothing this module returns is citable on its own. Snippets are still cut by hand from
// the same text, still have to carry the member's name inside the proximity window, and
// still go through stance-gate / audit-chair-evidence / verify-stance-research unchanged.
// `deriveAffirmative` in particular returns a DERIVED fact (member voted yes because they
// were on the roll and the vote was unanimous). That derivation is sound arithmetic but it
// is not a quotation, and seating a chair from it would need an operator ruling that does
// not exist today. It is reported so a human can see it, never so a script can cite it.

const MONTHS =
  'January|February|March|April|May|June|July|August|September|October|November|December';

const TITLE_WORDS = String.raw`(?:Deputy\s+Mayor|Mayor|Councilor|Councilour|Council\s+Member|Alderman|Alderwoman|Commissioner|Trustee|Selectman|Chair|Chairman|Chairwoman|Vice\s+Chair)`;

// A surname as it appears after a title: "Phanthay", "O'Halloran", "LaBree Daniels".
const SURNAME = String.raw`[A-Z][A-Za-z'’‘\-]+(?:\s+[A-Z][A-Za-z'’‘\-]+)?`;

const ITEM_ID = String.raw`\d{4}-[A-Z]\d{1,4}`;

/** Collapse whitespace the way the verification pipeline does before matching. */
export function collapse(text) {
  return String(text).replace(/\s+/g, ' ').trim();
}

function titledName(raw) {
  const m = new RegExp(`^(${TITLE_WORDS})\\s+(${SURNAME})$`).exec(raw.trim());
  if (!m) return { title: null, surname: raw.trim() };
  return { title: m[1].replace(/\s+/g, ' '), surname: m[2].trim() };
}

/** Last whitespace-separated token of a name, which is what lastNameOf() uses. */
function lastToken(name) {
  const parts = String(name).trim().split(/\s+/);
  return parts[parts.length - 1] || '';
}

/**
 * Full names of the body's members, from the statutory notice CivicPlus minutes carry:
 *   "TO: Soubanh Phanthay, Michele LaBree Daniels, ... and Jenn Morin; MEMBERS OF THE
 *    BREWER CITY COUNCIL."
 * Returns [] when the notice is absent -- several CivicPlus cities omit it, and then the
 * roll call's surnames are all the document gives.
 */
export function parseRoster(collapsed) {
  const m = /\bTO:\s*(.+?);\s*MEMBERS OF THE\b/i.exec(collapsed);
  if (!m) return [];
  return m[1]
    // ", and " has to be one separator: splitting on the comma first strips the name to
    // "and Rosalind Quillfeather", which then fails the capitalisation filter and drops
    // the last member of the body silently.
    .split(/\s*,\s*and\s+|\s*,\s*|\s+and\s+/)
    .map((s) => s.trim())
    .filter((s) => /^[A-Z]/.test(s) && s.split(/\s+/).length >= 2)
    .map((fullName) => ({ fullName, surname: lastToken(fullName) }));
}

/**
 * The clerk's roll call: "Councilor Phanthay-present  Councilor O'Halloran-absent".
 * Returns [{ title, surname, status }]. status is 'present' | 'absent' | 'excused'.
 */
export function parseRollCall(collapsed) {
  const start = /called the roll[:\s]/i.exec(collapsed);
  if (!start) return [];
  const tail = collapsed.slice(start.index);
  const stop = /\b(declared that a quorum|quorum was present|City Manager)\b/i.exec(tail);
  const window = stop ? tail.slice(0, stop.index) : tail.slice(0, 900);
  const re = new RegExp(
    `(${TITLE_WORDS})\\s+(${SURNAME}?)\\s*[-–—]\\s*(present|absent|excused)`,
    'gi',
  );
  const out = [];
  let m;
  while ((m = re.exec(window)) !== null) {
    out.push({
      title: m[1].replace(/\s+/g, ' '),
      surname: m[2].trim(),
      status: m[3].toLowerCase(),
    });
  }
  return out;
}

/**
 * The ACTION line that disposes of an item:
 *   "ACTION: Councilor Kimball moved that the order have passage. Councilor Daniels
 *    seconded the motion. The motion passed with a vote of 4 to 0."
 * Abstentions are recorded in the same sentence and are captured.
 */
export function parseAction(itemText, baseOffset = 0) {
  const at = /\bACTION:\s*/i.exec(itemText);
  if (!at) return null;
  const body = itemText.slice(at.index);

  const moved = new RegExp(
    `ACTION:\\s*(${TITLE_WORDS})\\s+(${SURNAME}?)\\s+moved\\b`,
    'i',
  ).exec(body);
  const seconded = new RegExp(
    `(${TITLE_WORDS})\\s+(${SURNAME}?)\\s+seconded the motion`,
    'i',
  ).exec(body);
  const outcome = /The motion (passed|failed)([^.]*)\./i.exec(body);

  let tally = null;
  let unanimous = false;
  const abstained = [];
  if (outcome) {
    const rest = outcome[2] || '';
    const nums = /with a vote of\s+(\d+)\s+to\s+(\d+)/i.exec(rest);
    if (nums) tally = { yes: Number(nums[1]), no: Number(nums[2]) };
    if (/unanimous/i.test(rest)) unanimous = true;
    const absRe = new RegExp(`(${TITLE_WORDS})\\s+(${SURNAME}?)\\s+abstained`, 'gi');
    let a;
    while ((a = absRe.exec(rest)) !== null) abstained.push(a[2].trim());
  }

  const endRel = outcome ? outcome.index + outcome[0].length : body.length;
  return {
    movedBy: moved ? titledName(`${moved[1]} ${moved[2]}`).surname : null,
    movedByTitle: moved ? moved[1].replace(/\s+/g, ' ') : null,
    secondedBy: seconded ? titledName(`${seconded[1]} ${seconded[2]}`).surname : null,
    secondedByTitle: seconded ? seconded[1].replace(/\s+/g, ' ') : null,
    result: outcome ? outcome[1].toLowerCase() : null,
    tally,
    unanimous,
    abstained,
    offset: baseOffset + at.index,
    text: body.slice(0, endRel).trim(),
  };
}

/**
 * Numbered items, read from the item BODY rather than the agenda listing at the top of
 * the document. The two are told apart structurally: an agenda line reads
 * "(2026-B026) RESOLVE Establish Vision Zero", while the body reads
 * "2026-B026 July 28, 2026 TITLE: RESOLVE, ...". Anchoring on the bare id finds the
 * agenda and yields a span tens of thousands of characters long; that was a real bug.
 *
 * Offsets are into the COLLAPSED text, which is what the verifier matches against, so
 * they can be used directly to cut a candidate snippet.
 */
export function parseItems(collapsed, roster = []) {
  const re = new RegExp(
    `\\b(${ITEM_ID})\\s+((?:${MONTHS})\\s+\\d{1,2},\\s+\\d{4})\\s+TITLE:\\s*`,
    'g',
  );
  const starts = [];
  let m;
  while ((m = re.exec(collapsed)) !== null) {
    starts.push({ id: m[1], dateLabel: m[2], start: m.index, bodyStart: m.index + m[0].length });
  }
  const items = starts.map((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].start : collapsed.length;
    const text = collapsed.slice(s.start, end);
    const body = collapsed.slice(s.bodyStart, end);

    const titleM = /^(.*?)(?=\s+Filed\s|\s+WHEREAS\b|\s+ACTION:|$)/s.exec(body);
    const title = titleM ? titleM[1].replace(/\s+/g, ' ').trim() : '';

    const filedM = new RegExp(
      `Filed\\s+((?:${MONTHS})\\s+\\d{1,2},\\s+\\d{4})\\s+By\\s+([A-Z][A-Za-z'’\\-]+(?:\\s+[A-Z][A-Za-z'’\\-]+){1,3})`,
    ).exec(body);

    // The filer runs straight into the instrument's first word -- "By Michele LaBree
    // Daniels WHEREAS, ..." -- and a greedy capture swallows it. Keep only the longest
    // prefix that is a name the document itself lists on the body's roster. With no
    // roster (some CivicPlus cities omit the TO: notice) keep the raw capture and let
    // the reader judge it; never invent a name that is not in the text.
    let filedBy = filedM ? filedM[2].trim() : null;
    if (filedBy && roster.length > 0) {
      const tokens = filedBy.split(/\s+/);
      let matched = null;
      for (let n = tokens.length; n >= 2; n -= 1) {
        const candidate = tokens.slice(0, n).join(' ');
        if (roster.some((r) => r.fullName === candidate)) {
          matched = candidate;
          break;
        }
      }
      filedBy = matched;
    }

    return {
      id: s.id,
      dateLabel: s.dateLabel,
      title,
      filedOn: filedM ? filedM[1] : null,
      filedBy,
      start: s.start,
      end,
      length: text.length,
      action: parseAction(text, s.start),
      text,
    };
  });
  return applyConsentCalendar(items);
}

/**
 * A consent calendar is disposed of by ONE motion covering every item in the block:
 *   "ACTION: Councilor O'Halloran moved that the orders on the consent calendar have
 *    passage and that the resolve be adopted. Councilor Daniels seconded the motion."
 *
 * Left alone, the parser hangs that motion on whichever item it happens to fall inside
 * and reports the rest as having no ACTION line. Both halves are wrong, and the first is
 * the dangerous one: it reads as though that member moved THAT order specifically.
 *
 * So the block's motion is copied onto every item it covers and marked
 * scope: 'consent-calendar'. A mover who swept a block of unrelated items through in one
 * motion has not told you what they think of any one of them -- treat those acts as
 * procedural, the way a presiding officer's acts are treated.
 */
function applyConsentCalendar(items) {
  for (let i = 0; i < items.length; i += 1) {
    const action = items[i].action;
    if (!action) continue;
    if (!/consent calendar/i.test(action.text)) {
      action.scope = 'item';
      continue;
    }
    action.scope = 'consent-calendar';
    // Walk back over the items this one motion carried: the contiguous run immediately
    // before it that the parser found no ACTION line for.
    for (let j = i - 1; j >= 0 && items[j].action === null; j -= 1) {
      items[j].action = { ...action, inherited: true };
    }
  }
  return items;
}

/** Meeting kind and date from the caption CivicPlus puts at the head of the minutes. */
export function parseMeetingHeader(collapsed) {
  const head = collapsed.slice(0, 600);
  const kind = /\b(Special|Regular|Workshop|Emergency)\s+Meeting\b/i.exec(head);
  const date = new RegExp(`\\b(?:${MONTHS})\\s+\\d{1,2},\\s+\\d{4}`).exec(head);
  return {
    kind: kind ? kind[1].toLowerCase() : null,
    date: date ? date[0] : null,
  };
}

/** Parse a whole meeting. `text` is the extracted PDF text, raw or collapsed. */
export function parseMinutes(text) {
  const collapsed = collapse(text);
  const roster = parseRoster(collapsed);
  const roll = parseRollCall(collapsed);
  const bySurname = new Map(roster.map((r) => [r.surname.toLowerCase(), r.fullName]));
  const resolved = roll.map((r) => ({
    ...r,
    fullName: bySurname.get(lastToken(r.surname).toLowerCase()) || null,
  }));
  return {
    ...parseMeetingHeader(collapsed),
    roster,
    roll: resolved,
    items: parseItems(collapsed, roster),
    length: collapsed.length,
  };
}

/**
 * Who the record shows voting in the affirmative, DERIVED from the roll plus the tally.
 *
 * This is arithmetic over the document, not a quotation of it. It is sound when the
 * minutes record attendance explicitly, record abstentions explicitly (CivicPlus minutes
 * do both), and the stated tally equals the number present less abstainers.
 *
 * `citable` is ALWAYS false. Two reasons, and neither is a formality:
 *   1. The member's name is not in the item. Citing them would mean quoting the roll call
 *      instead, which is the attendance-span shortcut the Fort Lauderdale ruling forbids.
 *   2. A yes vote on a consent-calendar item proves the SIDE, not the RUNG. Even a perfect
 *      derivation does not tell you where on a ladder someone sits.
 * Use it to decide what is worth reading, and to tell a real absence from a silent yes.
 */
export function deriveAffirmative(meeting, item) {
  const action = item && item.action;
  if (!action || action.result !== 'passed') {
    return { members: [], citable: false, confident: false, derivation: 'motion did not pass, or no ACTION line' };
  }
  const present = meeting.roll.filter((r) => r.status === 'present');
  if (present.length === 0) {
    return { members: [], citable: false, confident: false, derivation: 'no roll call in this document' };
  }
  const abstainers = new Set(action.abstained.map((s) => lastToken(s).toLowerCase()));
  const yes = present.filter((r) => !abstainers.has(lastToken(r.surname).toLowerCase()));

  let confident = false;
  let derivation;
  if (action.tally) {
    confident = action.tally.no === 0 && action.tally.yes === yes.length;
    derivation = `${present.length} present, ${abstainers.size} abstained, recorded ${action.tally.yes} to ${action.tally.no}`;
    if (!confident) derivation += ' -- tally does not reconcile with the roll, do not rely on it';
  } else if (action.unanimous) {
    confident = true;
    derivation = `${present.length} present, ${abstainers.size} abstained, recorded as a unanimous vote`;
  } else {
    derivation = 'passed with no recorded tally and no unanimity statement';
  }

  return {
    members: confident ? yes.map((r) => r.fullName || r.surname) : [],
    citable: false,
    confident,
    derivation,
  };
}

/**
 * The triage view: one row per (member, item) where the member took a NAMED act on the
 * record -- filed, moved or seconded it. Those are the acts whose attribution survives
 * the name-proximity rule, because the member's name sits inside the item's own text.
 *
 * `titleAndAction` is the field that matters. Reading it is what catches an instrument
 * whose ACTION line is silent about the subject.
 */
export function namedActs(meeting, { source = null } = {}) {
  const rows = [];
  const bySurname = new Map(
    meeting.roster.map((r) => [r.surname.toLowerCase(), r.fullName]),
  );
  const resolve = (surname) =>
    (surname && bySurname.get(lastToken(surname).toLowerCase())) || surname || null;

  for (const item of meeting.items) {
    const consent = Boolean(item.action && item.action.scope === 'consent-calendar');
    const acts = [];
    if (item.filedBy) {
      // A consent-calendar filing is a CLERK'S ROTATION, not authorship. Measured in
      // Brewer: on consent items the filer differs from the previous item's filer
      // 190 times out of 192 (99.0%) -- a round robin down the agenda, with the period
      // changing when a member is absent. The same members file executive-session
      // orders, website renewals and surplus-property disposals, which nobody holds a
      // position on. On FLOOR items the pattern inverts: the filer is the member who
      // then moves it, 46 times out of 57 (80.7%). That is sponsorship.
      //
      // Treating a consent filing as evidence is the Broward action-agenda error in
      // another document shape, and it cost one false lead before this was measured.
      acts.push({
        role: consent ? 'filed-consent-rotation' : 'filed',
        who: item.filedBy,
        weak: consent,
      });
    }
    if (item.action && item.action.movedBy)
      acts.push({ role: consent ? 'moved-consent-block' : 'moved', who: resolve(item.action.movedBy), weak: consent });
    if (item.action && item.action.secondedBy)
      acts.push({ role: consent ? 'seconded-consent-block' : 'seconded', who: resolve(item.action.secondedBy), weak: consent });
    for (const act of acts) {
      rows.push({
        source,
        meetingDate: meeting.date,
        itemId: item.id,
        role: act.role,
        // A block motion, and a consent-calendar filing, attribute no position.
        procedural: act.weak,
        // The strongest signal these minutes carry: the member brought the item to the
        // floor and then moved it themselves, stepping outside the consent rotation.
        sponsored:
          !consent &&
          Boolean(item.filedBy) &&
          Boolean(item.action && item.action.movedBy) &&
          lastToken(item.filedBy).toLowerCase() ===
            lastToken(item.action.movedBy).toLowerCase(),
        member: act.who,
        title: item.title,
        result: item.action ? item.action.result : null,
        itemStart: item.start,
        itemLength: item.length,
        actionOffset: item.action ? item.action.offset : null,
        titleAndAction: `${item.id} ${item.title}${item.action ? ` || ${item.action.text}` : ''}`,
      });
    }
  }
  return rows;
}
