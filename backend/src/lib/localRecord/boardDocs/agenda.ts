// BoardDocs detailed agenda (POST <site>/Board.nsf/PRINT-AgendaDetailed?open): every item, and under "Motion &
// Voting" the vote the clerk entered in BoardDocs' own motion form (`div.motion`).
//
// The run uses these blocks only as a second record of the votes, to check the minutes against: every agenda vote
// must be one of the minutes' votes. The minutes, not the agenda, are what the run writes, because the agenda
// misses votes (MCCSC: a vote taken under a discussion item, and the parts of a split motion, have no block) and
// pastes text (the words "Final Resolution: Motion Carries" inside an item's body, 2025-04-22 and 2026-07-28).
// So only the structured block is read here, never the item body.
//
// A consent agenda prints one vote, and BoardDocs copies that block onto every consent item; one motion covering
// several items does the same (MCCSC 2025-07-22 items 5.01 and 5.02, one vote in the minutes). So neighbouring
// blocks that print the same mover, seconder, result and positions are read as one vote, and consent copies that
// differ are reported, not merged. The agenda cannot tell that apart from two motions that happen to print the same
// block (2026-10-27 items 5.05 and 5.06: two votes in the minutes, one here). The cost is in the cross-check only:
// it cannot notice minutes that leave out one of two such votes. Nothing is written from the agenda.
import * as cheerio from 'cheerio';
import { htmlLines } from './html.js';
import { MOTION, MOTION_NO_SECOND, NAMES, RESULT, namesWithNotes, outcomeOf, voteOf, type BdVote } from './minutes.js';

export interface AgendaVote {
  /** "3.01" etc.: every item that printed this block (several for a consent agenda). */
  items: string[];
  /** The item's subject line, number removed, of the first item that printed the block. */
  title: string;
  consent: boolean;
  mover: string | null;
  seconder: string | null;
  result: string | null;
  outcome: 'passed' | 'failed' | null;
  votes: { nameAsPrinted: string; vote: BdVote }[];
  /** The block's lines, for audit and for telling copies apart. */
  text: string;
}

export interface AgendaParse {
  /** Every item read, in order. */
  items: { number: string; title: string; type: string | null }[];
  votes: AgendaVote[];
  /** Consent copies that do not print the same vote, and block lines that look like a vote and were not read. */
  problems: string[];
}

const SUBJECT = /^(\d+(?:\.\d+)*)\s+(.*)$/;

export function parseBoardAgenda(html: string): AgendaParse {
  const $ = cheerio.load(html, null, false);
  const out: AgendaParse = { items: [], votes: [], problems: [] };
  // The item that printed the latest block, and the item read just before this one: only neighbours are merged.
  let lastItem: string | null = null;
  let prevNumber: string | null = null;

  $('.item').each((_, el) => {
    const item = $(el);
    const field = (name: string) =>
      item
        .find('dl.row')
        .filter((_i, dl) => $(dl).find('dt').first().text().trim() === name)
        .first()
        .find('dd')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
    const subject = field('Subject');
    const m = SUBJECT.exec(subject);
    const number = m ? m[1] : subject;
    const title = m ? m[2] : subject;
    const type = field('Type') || null;
    out.items.push({ number, title, type });

    item.find('div.motion').each((_j, mo) => {
      const v = readBlock(htmlLines($.html(mo)), number, title, type, out.problems);
      const last = out.votes.at(-1);
      // A run of items voted at once prints the same block on each: the consent agenda always, other items when one
      // motion covers several (MCCSC 2025-07-22 items 5.01 and 5.02; 2026-01-06 items 3.10 to 3.13). See the header
      // for what this costs.
      if (last && lastItem === prevNumber && sameVote(last, v)) {
        last.items.push(number);
        lastItem = number;
        return;
      }
      if (last && last.consent && v.consent && lastItem === prevNumber) {
        out.problems.push(`consent item ${number} prints a different vote from item ${last.items[0]}: ${JSON.stringify(v.text)}`);
      }
      out.votes.push(v);
      lastItem = number;
    });
    prevNumber = number;
  });
  return out;
}

function readBlock(lines: string[], number: string, title: string, type: string | null, problems: string[]): AgendaVote {
  const v: AgendaVote = {
    items: [number], title, consent: /consent/i.test(type ?? ''), mover: null, seconder: null, result: null, outcome: null, votes: [], text: lines.join('\n'),
  };
  for (const line of lines) {
    let m: RegExpExecArray | null;
    if ((m = NAMES.exec(line))) {
      for (const n of namesWithNotes(m[2])) v.votes.push({ nameAsPrinted: n.name, vote: voteOf(m[1]) });
    } else if ((m = MOTION.exec(line)) || (m = MOTION_NO_SECOND.exec(line))) {
      v.mover = m[1].trim();
      v.seconder = m[2]?.trim() ?? null;
    } else if ((m = RESULT.exec(line))) {
      v.result = m[1];
      v.outcome = outcomeOf(m[1]);
    } else if (/^(?:yea|aye|nay|abstain)/i.test(line)) {
      problems.push(`item ${number}: a vote line not read: ${JSON.stringify(line)}`);
    }
  }
  return v;
}

/** Two blocks print the same vote: same mover, seconder, result and the same name on each side (order aside). */
function sameVote(a: AgendaVote, b: AgendaVote): boolean {
  const key = (v: AgendaVote) =>
    `${v.mover}|${v.seconder}|${v.result}|${v.votes.map((x) => `${x.vote}:${x.nameAsPrinted}`).sort().join(',')}`;
  return key(a) === key(b);
}
