// A short readable label for a county roll call, made from the motion sentence the minutes print before it
// ("Feitl moved to approve Resolution 2026-23B, Part 2 Approval of ... Wiltz seconded." -> "Approve Resolution
// 2026-23B"). The label is what a voter reads as the question; the verbatim sentence is kept with the write for
// audit (run.ts `motion`, and the bill summary). Chris's ruling, 2026-12-10 (PR #2149).
//
// The rules, in order:
//   0. A motion to split the motion is procedure: the roll call after it is labelled from its agenda heading.
//   1. Take the clause after "<Name> moved to", up to the seconder (and everything after it).
//   2. "open for discussion and (possible) approval of" is a motion to approve; "open for discussion and the second
//      reading and approval of" adds " on second reading"; a bare "open for discussion" is "Open discussion on".
//   3. A numbered Ordinance or Resolution right after the verb: "<Verb> Ordinance 2026-17".
//   4. A department's request: "<Verb> <Department> request: <kind>[ of $N]", the amount only when the clause prints
//      exactly one.
//   5. Anything else: the clause up to its first comma, colon or semicolon.
// Every label is cut to MAX_LABEL characters at a word.

export const MAX_LABEL = 90;

const MONEY = /\$\d{1,3}(?:,\d{3})*(?:\.\d+)?/g;

/** What a department asked for, first match wins. `amount`: say "of $N" when the clause prints one amount. */
const REQUEST_KINDS: { re: RegExp; kind: string; amount: boolean }[] = [
  { re: /overtime transfer freeze/i, kind: 'exemption from the overtime transfer freeze', amount: false },
  { re: /hiring freeze/i, kind: 'exemption from the hiring freeze', amount: false },
  { re: /fund-to-fund transfer/i, kind: 'fund-to-fund transfer', amount: true },
  { re: /de-?\s?appropriat/i, kind: 'de-appropriation', amount: true },
  { re: /category transfer/i, kind: 'category transfer', amount: true },
  { re: /in-?\s?house transfer/i, kind: 'in-house transfer', amount: true },
  { re: /additional appropriations\b/i, kind: 'additional appropriations', amount: false },
  { re: /additional appropriation\b/i, kind: 'additional appropriation', amount: true },
  { re: /\bappropriate\b/i, kind: 'appropriation', amount: true },
  { re: /salary ordinance/i, kind: 'salary ordinance change', amount: false },
  { re: /job descriptions?\b/i, kind: 'job description', amount: false },
  { re: /new position/i, kind: 'new position', amount: false },
];

/** Motions about how to vote, not what to vote on. */
const PROCEDURAL = /^split the motion\b/i;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function cut(s: string): string {
  if (s.length <= MAX_LABEL) return s;
  const room = s.slice(0, MAX_LABEL - 3);
  const at = room.lastIndexOf(' ');
  return `${(at > 0 ? room.slice(0, at) : room).replace(/[\s,;:.-]+$/, '')}...`;
}

const SMALL = new Set(['of', 'and', 'the', 'as', 'for', 'to', 'in', 'on', 'a', 'an']);
function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => (i > 0 && SMALL.has(w) ? w : cap(w)))
    .join(' ');
}

/** The clause the member moved, without the mover, the seconder or anything printed after the seconder. */
function clauseOf(sentence: string): string {
  let s = sentence.replace(/\s+/g, ' ').trim();
  s = s.replace(/^[A-Z][A-Za-z'’-]+ moved to\s+/, '');
  s = s.replace(/\.\s+[A-Z][A-Za-z'’-]+ second(?:ed)?\b[\s\S]*$/, '');
  return s.replace(/[.\s]+$/, '');
}

export function motionLabel(sentence: string | null, heading: string | null): string {
  if (!sentence) {
    const h = (heading ?? '').split(/\s+[–-]\s+|,/)[0].trim();
    return h ? cut(`Vote on ${titleCase(h)}`) : 'Vote (motion not printed)';
  }
  const clause = clauseOf(sentence);
  // Procedure, never the question of the roll call that follows it (2026-07-14 item 6A): label from the heading.
  if (PROCEDURAL.test(clause)) return motionLabel(null, heading);

  let verb: string;
  let rest: string;
  let suffix = '';
  let m: RegExpExecArray | null;
  if ((m = /^open for discussion and the second reading and approval(?: of)?,?\s+/i.exec(clause))) {
    verb = 'Approve';
    suffix = ' on second reading';
    rest = clause.slice(m[0].length);
  } else if ((m = /^open for discussion and (?:possible )?approval(?: of)?,?\s+/i.exec(clause))) {
    verb = 'Approve';
    rest = clause.slice(m[0].length);
  } else if ((m = /^open for discussion\s+/i.exec(clause))) {
    verb = 'Open discussion on';
    rest = clause.slice(m[0].length);
  } else {
    const sp = clause.indexOf(' ');
    verb = cap(sp < 0 ? clause : clause.slice(0, sp));
    rest = sp < 0 ? '' : clause.slice(sp + 1);
  }

  const doc = /^(?:the )?(Ordinance|Resolution) (\d{4}-\d+[A-Z]?)\b/i.exec(rest);
  if (doc) return cut(`${verb} ${cap(doc[1].toLowerCase())} ${doc[2]}${suffix}`);

  const req = /^(?:of )?(?:the )?([A-Z][^,]{0,50}?)(?:['’]s|['’])? (?:request\b|in Fund\b)/.exec(rest);
  if (req) {
    const dept = req[1].replace(/['’]s?$/, '');
    const k = REQUEST_KINDS.find((x) => x.re.test(rest));
    if (!k) return cut(`${verb} ${dept} request${suffix}`);
    const amounts = [...new Set(rest.match(MONEY) ?? [])];
    const amount = k.amount && amounts.length === 1 ? ` of ${amounts[0]}` : '';
    return cut(`${verb} ${dept} request: ${k.kind}${amount}${suffix}`);
  }

  const plain = rest.split(/[,:;]/)[0].trim();
  return cut(`${verb}${plain ? ` ${plain}` : ''}${suffix}`);
}
