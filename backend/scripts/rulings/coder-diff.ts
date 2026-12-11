/**
 * coder-diff: the control for converting a hand-written Stage 5 `coder-rulings.md` into the generated one
 * (spec §8 step 5; plan Task 6). Nothing a coder read may be lost.
 *
 *   npm run rulings -- coder-diff <old coder-rulings.md> <new coder-rulings.md> [--bill-table <json>]…
 *
 * Prints every non-empty, non-heading line of the old file that appears neither as a whole line of the new file
 * nor as a bill's `question` or `answered` in a given bill table. Exit 1 when it prints any line.
 *
 * - Every section is checked: `{all}`, `{federal}`, `{state:xx}`, and untagged ones too, because the coder brief
 *   (`filterRulings`) reads an untagged section as `{all}`.
 * - Heading lines (`#`…) are not compared: the generated sheet has its own headings. A converted section's
 *   heading disappears; list those for the reader separately.
 * - A line matches whole, after trimming and after removing the `[<ruling id>] ` the generated sheet puts after
 *   a bullet's `- `, AND under the same scope: the scope a coder reads it under, as `filterRulings` decides it (an
 *   inline bullet tag such as `- {state:mo} `, else the section's tag; untagged = `{all}`; a bullet's indented
 *   continuation lines share its scope). So a line moved under a narrower or wider tag is reported, and a bullet
 *   whose inline tag moved onto the generated section that now holds it is not.
 */
import { readFileSync } from 'node:fs';
import { flagAll } from './store.js';

const ID_PREFIX = /^- \[[a-z0-9][a-z0-9.-]*\] /;
const TAG = /\s*\{((?:all|federal|state:[a-zA-Z, ]+))\}\s*$/;
const INLINE_TAG = /^- \{((?:all|federal|state:[a-zA-Z, ]+))\}\s*/;
const norm = (line: string) => {
  const t = line.trim();
  return ID_PREFIX.test(t) ? `- ${t.replace(ID_PREFIX, '')}` : t;
};
const isHeading = (line: string) => /^#{1,6}\s/.test(line);
const scopeKey = (tag: string | undefined) => {
  const t = (tag ?? 'all').trim().toLowerCase();
  const m = /^state:(.+)$/.exec(t);
  return m ? `state:${m[1].split(',').map((x) => x.trim()).sort().join(',')}` : t;
};

/** Every non-empty, non-heading line with the scope a coder reads it under: `{ line, key: scope + "\u0000" + text }`. */
function scopedLines(text: string): { line: string; key: string }[] {
  const out: { line: string; key: string }[] = [];
  let section = scopeKey(undefined);
  let bullet: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    if (isHeading(line)) {
      section = scopeKey(TAG.exec(line)?.[1]);
      bullet = null;
      continue;
    }
    if (!line.trim()) {
      bullet = null;
      continue;
    }
    let scope: string;
    let body = line;
    if (/^- /.test(line)) {
      const m = INLINE_TAG.exec(line);
      bullet = m ? scopeKey(m[1]) : section;
      if (m) body = `- ${line.slice(m[0].length)}`;
      scope = bullet;
    } else if (/^\s+\S/.test(line) && bullet !== null) {
      scope = bullet;
    } else {
      bullet = null;
      scope = section;
    }
    out.push({ line: line.trim(), key: `${scope}\u0000${norm(body)}` });
  }
  return out;
}

function billTableLines(paths: string[]): Set<string> {
  const out = new Set<string>();
  for (const p of paths) {
    const t = JSON.parse(readFileSync(p, 'utf8')) as { bills?: Record<string, { question?: unknown; answered?: unknown }> };
    for (const row of Object.values(t.bills ?? {})) {
      for (const v of [row.question, row.answered]) {
        if (typeof v !== 'string' || !v.trim()) continue;
        out.add(norm(v));
        for (const l of v.split(/\r?\n/)) if (l.trim()) out.add(norm(l));
      }
    }
  }
  return out;
}

/** The old file's lines that the new file (or a bill table) no longer carries, in the old file's order. */
export function coderDiff(oldText: string, newText: string, billTables: string[]): string[] {
  const have = new Set(scopedLines(newText).map((l) => l.key));
  const bills = billTableLines(billTables);
  const out: string[] = [];
  for (const { line, key } of scopedLines(oldText)) {
    const text = key.slice(key.indexOf('\u0000') + 1);
    if (!have.has(key) && !bills.has(text) && !bills.has(norm(line))) out.push(line);
  }
  return out;
}

export function runCoderDiff(args: string[]): number {
  const pos: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--bill-table') i++;
    else pos.push(args[i]);
  }
  if (pos.length !== 2) throw new Error('usage: rulings coder-diff <old coder-rulings.md> <new coder-rulings.md> [--bill-table <json>]…');
  const lost = coderDiff(readFileSync(pos[0], 'utf8'), readFileSync(pos[1], 'utf8'), flagAll(args, '--bill-table'));
  for (const l of lost) console.log(l);
  return lost.length ? 1 : 0;
}
