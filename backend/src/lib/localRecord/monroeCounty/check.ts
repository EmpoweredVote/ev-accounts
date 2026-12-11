// Checks one Monroe County roll call against itself and against the masthead of the same minutes.
//
// The minutes print each vote twice over: once per member line, and once as a tally plus the bracketed names of
// the members who did not vote Yes. Those are independent reads, so they must agree. Every gate runs and every
// failure is reported, so a test can see which gate a fault tripped (see check.test.ts, "tamper controls").
import type {
  CountyAttendance,
  CountyCheckException,
  CountyCheckResult,
  CountyRollCall,
  CountyVote,
  MastheadMember,
} from './types.js';

const lastWord = (name: string): string => name.trim().split(/\s+/).at(-1)!;

const sameSet = (a: string[], b: string[]): boolean =>
  a.length === b.length && [...a].sort().join('\u0000') === [...b].sort().join('\u0000');

/**
 * @param attendance the "Members" block of the same minutes. When given, the members expected on the roll are every
 *   member it lists minus those out of the room at the vote (`departedBefore`: printed "Not Present" and not yet
 *   joined, or left and not yet returned); otherwise the whole masthead minus those.
 */
export function checkRollCall(
  rc: CountyRollCall,
  masthead: MastheadMember[],
  attendance?: CountyAttendance[],
): CountyCheckResult {
  const exceptions: CountyCheckException[] = [];
  const fail = (cause: CountyCheckException['cause'], detail: string) => exceptions.push({ cause, detail });

  // 1. Names: every printed surname maps to exactly one masthead member, and no member votes twice.
  const resolved: { member: MastheadMember; vote: CountyVote }[] = [];
  let allResolved = true;
  for (const v of rc.votes) {
    const matches = masthead.filter((m) => m.surname === v.nameAsPrinted);
    if (matches.length === 0) {
      allResolved = false;
      fail('unknown_name', `"${v.nameAsPrinted}" matches no masthead member`);
    } else if (matches.length > 1) {
      allResolved = false;
      fail('ambiguous_name', `"${v.nameAsPrinted}" matches ${matches.map((m) => m.fullName).join(', ')}`);
    } else {
      resolved.push({ member: matches[0], vote: v.vote });
    }
  }
  const seen = new Set<string>();
  for (const r of resolved) {
    if (seen.has(r.member.fullName)) fail('duplicate_member', `${r.member.fullName} has two lines`);
    seen.add(r.member.fullName);
  }

  // 2. Tally: per-member counts equal the printed tally, the Passes included when the line prints a fourth number.
  const count = (side: CountyVote) => rc.votes.filter((v) => v.vote === side).length;
  const counted = { yes: count('yes'), no: count('no'), abstain: count('abstain'), pass: count('pass') };
  const { tally, passCount } = rc.result;
  if (
    counted.yes !== tally.yes || counted.no !== tally.no || counted.abstain !== tally.abstain ||
    (passCount !== null && counted.pass !== passCount)
  ) {
    const four = (a: number, b: number, c: number, d: number | null) => `${a}-${b}-${c}${d === null ? '' : `-${d}`}`;
    fail(
      'tally_mismatch',
      `lines count ${four(counted.yes, counted.no, counted.abstain, passCount === null ? null : counted.pass)}, ` +
        `printed ${four(tally.yes, tally.no, tally.abstain, passCount)}`,
    );
  }
  // 2b. "Pass" (scans only so far). Written as not voting ONLY when the printed tally counts the Passes apart, as a
  //     fourth number: 2026-08-25 "4-0-2-1 [Hawk - Pass; Henry, Wiltz — Abstain]". Where the clerk prints three numbers
  //     the Pass sits in one of them (2025-10-14 "5-0-1 [Wiltz]" with Wiltz Pass; 2026-02-10 "4-1-1 [Hawk-Pass;
  //     Wiltz-No]"): the printed record counts it as an abstention, and we do not overrule it. Ruling: Chris, PR #2195.
  if (counted.pass > 0 && passCount === null) {
    fail('pass_not_counted', `${counted.pass} printed Pass, and the tally prints no fourth number counting the Passes`);
  }

  // 3. Brackets. On a passed motion they name everyone who did not vote Yes (07-28 item 8M prints "6-0-1 abstained;
  //    Majority [Henry]" for an abstention; 2025-04-08 prints "5-1-1; Majority [Hawk] [Henry]"). On a failed motion the
  //    clerk has printed both sides: 2026-05-12 8I "Motion Failed; 1-5; Majority [Iversen]" names the one Yes, and
  //    2025-04-22 "Motion Failed; 2-5; Majority [Crossley, Feitl, Iversen, Hawk, Henry]" names the five No. So a
  //    failed motion's bracket must be exactly one whole side: everyone not voting No, or everyone not voting Yes.
  const names = (pred: (v: CountyVote) => boolean) => rc.votes.filter((v) => v.vote !== 'absent' && pred(v.vote)).map((v) => v.nameAsPrinted);
  const notYes = names((v) => v !== 'yes');
  const notNo = names((v) => v !== 'no');
  const bracket = rc.result.bracketNames;
  const accepted = rc.result.outcome === 'passed' ? [notYes] : [notNo, notYes];
  const matches = bracket === null ? accepted.some((side) => side.length === 0) : accepted.some((side) => sameSet(bracket, side));
  // 3b. Labels ("[Henry- Abstain]"): each labelled name's own line must print that vote. A second printed read of
  //     the same vote, so an OCR slip in either the line or the label fails here instead of becoming a vote.
  const labels = rc.result.bracketLabels;
  if (bracket && labels) {
    bracket.forEach((name, k) => {
      const lines = rc.votes.filter((v) => v.nameAsPrinted === name);
      const want = labels[k].toLowerCase().replace(/ed$/, '');
      if (lines.length === 1 && lines[0].printed.toLowerCase() !== want) {
        fail('bracket_mismatch', `bracket labels ${name} "${labels[k]}", the line prints "${lines[0].printed}"`);
      }
    });
  }
  if (!matches) {
    fail(
      'bracket_mismatch',
      `bracket ${bracket === null ? 'not printed' : `[${bracket.join(', ')}]`}, lines not Yes: [${notYes.join(', ')}]` +
        (rc.result.outcome === 'failed' ? `, lines not No: [${notNo.join(', ')}]` : ''),
    );
  }

  // 4. Members: the roll holds exactly those present. Runs only once every name resolved, because an unresolved name
  //    would also read as a missing member and hide which gate the fault belongs to.
  if (allResolved) {
    const present = (attendance?.length ? attendance.map((a) => lastWord(a.nameAsPrinted)) : masthead.map((m) => m.surname))
      .filter((s) => !rc.departedBefore.includes(s));
    const onRoll = rc.votes.map((v) => v.nameAsPrinted);
    if (!sameSet(present, onRoll)) {
      const missing = present.filter((s) => !onRoll.includes(s));
      const extra = onRoll.filter((s) => !present.includes(s));
      fail(
        'member_count_mismatch',
        `${onRoll.length} on the roll, ${present.length} expected; missing [${missing.join(', ')}], extra [${extra.join(', ')}]`,
      );
    }
  }

  // 5. Outcome: the printed words agree with the printed numbers.
  if (/^unanimous$/i.test(rc.result.label) && (tally.no > 0 || tally.abstain > 0 || (passCount ?? 0) > 0)) {
    fail('outcome_conflict', `"${rc.result.label}" printed with ${tally.no} No, ${tally.abstain} Abstain and ${passCount ?? 0} Pass`);
  } else if (rc.result.outcome === 'passed' && tally.yes <= tally.no) {
    fail('outcome_conflict', `"passed" printed on ${tally.yes}-${tally.no}`);
  }

  return exceptions.length ? { ok: false, exceptions } : { ok: true, votes: resolved };
}
