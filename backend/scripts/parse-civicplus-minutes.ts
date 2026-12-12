// Read CivicPlus council minutes and print the triage view: every numbered item with its
// own title, its ACTION line, and the members who took a named act on it.
//
// This is a READING QUEUE. Nothing it prints is citable. Snippets are still cut by hand
// and still go through stance-gate, audit-chair-evidence and verify-stance-research.
//
// Usage:
//   tsx scripts/parse-civicplus-minutes.ts --url <minutes url> [--url ...]
//   tsx scripts/parse-civicplus-minutes.ts --dir <folder of extracted .txt>
//   ... [--member <surname>] [--grep <regex over title>] [--json] [--votes]
//
// --url fetches through the same session the verifier uses, so the printed offsets are
// offsets into the text the verifier will match against, and can be used directly to cut
// a candidate snippet.

import 'dotenv/config';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  parseMinutes,
  namedActs,
  deriveAffirmative,
} from './lib/civicplusMinutes.mjs';

type Args = {
  urls: string[];
  dirs: string[];
  member: string | null;
  grep: RegExp | null;
  json: boolean;
  votes: boolean;
};

function parseArgs(argv: string[]): Args {
  const a: Args = { urls: [], dirs: [], member: null, grep: null, json: false, votes: false };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--url') a.urls.push(argv[++i]);
    else if (flag === '--dir') a.dirs.push(argv[++i]);
    else if (flag === '--member') a.member = argv[++i];
    else if (flag === '--grep') a.grep = new RegExp(argv[++i], 'i');
    else if (flag === '--json') a.json = true;
    else if (flag === '--votes') a.votes = true;
  }
  return a;
}

async function loadSources(args: Args): Promise<Array<{ label: string; text: string }>> {
  const out: Array<{ label: string; text: string }> = [];
  for (const dir of args.dirs) {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      if (!statSync(full).isFile() || !/\.txt$/i.test(name)) continue;
      // pdftotext on Windows emits cp1252, and decoding that as UTF-8 silently turns
      // curly quotes and soft hyphens into U+FFFD -- which would then look like a
      // corrupt extraction. Decode as UTF-8, and fall back only if that actually broke.
      const buf = readFileSync(full);
      let text = buf.toString('utf8');
      if (text.includes('�')) text = buf.toString('latin1');
      out.push({ label: name, text });
    }
  }
  if (args.urls.length > 0) {
    const { createVerificationFetchSession } = await import('../src/lib/verificationFetch.js');
    const session = createVerificationFetchSession();
    for (const url of args.urls) {
      try {
        out.push({ label: url, text: await session.fetch(url) });
      } catch (err) {
        // A fetch that fails is reported and skipped. It is never replaced with anything.
        console.error(`FETCH FAILED ${url}: ${(err as Error).message}`);
        process.exitCode = 1;
      }
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.urls.length === 0 && args.dirs.length === 0) {
    console.error('Give at least one --url or --dir.');
    process.exit(2);
  }

  const sources = await loadSources(args);
  const allRows: ReturnType<typeof namedActs> = [];
  const meetings: Array<{ label: string; meeting: ReturnType<typeof parseMinutes> }> = [];

  for (const src of sources) {
    const meeting = parseMinutes(src.text);
    meetings.push({ label: src.label, meeting });
    allRows.push(...namedActs(meeting, { source: src.label }));
  }

  let rows = allRows;
  if (args.member) {
    const needle = args.member.toLowerCase();
    rows = rows.filter((r) => (r.member || '').toLowerCase().includes(needle));
  }
  if (args.grep) rows = rows.filter((r) => args.grep!.test(r.titleAndAction));

  if (args.json) {
    console.log(JSON.stringify({ meetings: meetings.map((m) => ({ ...m, meeting: { ...m.meeting, items: m.meeting.items.map(({ text: _text, ...rest }) => rest) } })), rows }, null, 2));
    return;
  }

  for (const { label, meeting } of meetings) {
    const present = meeting.roll.filter((r) => r.status === 'present').map((r) => r.surname);
    const absent = meeting.roll.filter((r) => r.status !== 'present').map((r) => `${r.surname}(${r.status})`);
    console.log(`\n=== ${label} — ${meeting.kind ?? '?'} meeting, ${meeting.date ?? '?'} — ${meeting.items.length} item(s)`);
    console.log(`    roll: present ${present.join(', ') || '(none parsed)'}${absent.length ? ` | ${absent.join(', ')}` : ''}`);
    for (const item of meeting.items) {
      if (args.grep && !args.grep.test(`${item.id} ${item.title}`)) continue;
      const act = item.action;
      console.log(`  ${item.id}  [${item.start}..${item.end}]  ${item.title.slice(0, 150)}`);
      if (item.filedBy) console.log(`      filed by ${item.filedBy}${item.filedOn ? ` on ${item.filedOn}` : ''}`);
      if (act) {
        console.log(
          `      ${act.scope === 'consent-calendar' ? 'CONSENT BLOCK (procedural) ' : ''}` +
            `moved ${act.movedBy ?? '?'} / seconded ${act.secondedBy ?? '?'} -> ${act.result ?? '?'}` +
            `${act.tally ? ` ${act.tally.yes}-${act.tally.no}` : act.unanimous ? ' unanimous' : ''}` +
            `${act.abstained.length ? ` (abstained: ${act.abstained.join(', ')})` : ''}  @${act.offset}`,
        );
      } else {
        console.log('      no ACTION line in this item');
      }
      if (args.votes) {
        const d = deriveAffirmative(meeting, item);
        console.log(`      DERIVED (not citable): ${d.derivation}${d.members.length ? ` -> ${d.members.join(', ')}` : ''}`);
      }
    }
  }

  // Split the count. A block motion sweeping a consent calendar is procedural and says
  // nothing about any one item in it; reporting it alongside a real motion would inflate
  // the queue with acts that cannot seat anything.
  const substantive = rows.filter((r) => !r.procedural);
  const byMember = new Map<string, { filed: number; moved: number; seconded: number; procedural: number }>();
  const bump = (m: string, k: 'filed' | 'moved' | 'seconded' | 'procedural') => {
    const e = byMember.get(m) ?? { filed: 0, moved: 0, seconded: 0, procedural: 0 };
    e[k] += 1;
    byMember.set(m, e);
  };
  for (const r of rows) {
    if (r.procedural) bump(r.member ?? '?', 'procedural');
    else bump(r.member ?? '?', r.role as 'filed' | 'moved' | 'seconded');
  }
  console.log(
    `\n--- named acts across ${meetings.length} meeting(s): ${substantive.length} item-specific, ` +
      `${rows.length - substantive.length} procedural (consent-block)`,
  );
  console.log('     filed  moved  2nd  | procedural  member');
  for (const [member, e] of [...byMember.entries()].sort(
    (a, b) => b[1].filed + b[1].moved + b[1].seconded - (a[1].filed + a[1].moved + a[1].seconded),
  )) {
    console.log(
      `    ${String(e.filed).padStart(6)}${String(e.moved).padStart(7)}${String(e.seconded).padStart(5)}  |` +
        `${String(e.procedural).padStart(11)}  ${member}`,
    );
  }
  console.log('\nNothing above is evidence. It is a reading queue.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
