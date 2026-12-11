/**
 * stage5RulingsParts.ts — the parts of the season-topic-prep RULINGS.md a Stage 5 coder reads.
 *
 * A coder brief used to tell every coder to read the whole rulebook (59 KB), which then sat in each coder's
 * conversation for every later turn (measured 2026-12-01..03: 163 coder sessions, about 43M tokens re-read).
 * A coder needs the opening lines, "Coding rulings", "Stage 5 rulings" and its own topic's entries under
 * "Topic-scoped readings" (decided 2026-12-03, Chris Andrews). Ladder, census, process rulings and other
 * topics' readings govern other stages. This computes those parts as line ranges of the file as it stands
 * when the brief is built, so a ruling added later moves the ranges with it.
 *
 * It throws when a section it needs is missing or renamed: a brief that pointed at nothing would look fine.
 */

import { GENERATED_BANNER } from '../rulings/render.js';

export interface RulingsPart { from: number; to: number; label: string }

/** The RULINGS.md `## ` sections a Stage 5 coder brief includes (the topic one only in part; see briefIncludesEntry). */
export const BRIEF_SECTIONS = ['Coding rulings', 'Stage 5 rulings', 'Topic-scoped readings'] as const;
const NEEDED = BRIEF_SECTIONS;

/**
 * Whether the brief includes a `### <entryTitle>` entry of the `## <sectionTitle>` section, for this topic.
 * "Coding rulings" and "Stage 5 rulings" are read whole; in "Topic-scoped readings" only `<topic> — ` entries.
 * The generated coder sheet uses this to leave off what a coder already reads here (sheets.ts).
 */
export function briefIncludesEntry(sectionTitle: string, entryTitle: string, topicKey: string): boolean {
  if (sectionTitle === 'Coding rulings' || sectionTitle === 'Stage 5 rulings') return true;
  if (sectionTitle === 'Topic-scoped readings') return entryTitle.startsWith(`${topicKey} — `);
  return false;
}

export function rulingsParts(md: string, topicKey: string): RulingsPart[] {
  const lines = md.split('\n');
  // drop a trailing empty line from a final newline so ranges end on real text
  const last = lines.length - (lines[lines.length - 1] === '' ? 1 : 0);
  const h2: { line: number; title: string }[] = [];
  lines.forEach((l, i) => { const m = l.match(/^## (.+)$/); if (m) h2.push({ line: i + 1, title: m[1].trim() }); });
  const endOf = (start: number) => { const next = h2.find((h) => h.line > start); return (next ? next.line : last + 1) - 1; };
  const find = (title: string) => {
    const h = h2.find((x) => x.title === title);
    if (!h) throw new Error(`RULINGS.md has no "## ${title}" section — the coder brief cannot name its parts`);
    return h;
  };
  for (const t of NEEDED) find(t);
  if (!h2.length) throw new Error('RULINGS.md has no "## " sections');

  // RULINGS.md is generated: its line 1 is the build's banner, which is for editors, never for a coder.
  const first = lines[0] === GENERATED_BANNER ? 2 : 1;
  const parts: RulingsPart[] = [{ from: first, to: h2[0].line - 1, label: 'the opening' }];
  for (const t of ['Coding rulings', 'Stage 5 rulings']) { const h = find(t); parts.push({ from: h.line, to: endOf(h.line), label: `"${t}"` }); }

  const ts = find('Topic-scoped readings'); const tsEnd = endOf(ts.line);
  const h3: number[] = [];
  for (let i = ts.line; i < tsEnd; i++) if (/^### /.test(lines[i])) h3.push(i + 1);
  parts.push({ from: ts.line, to: (h3[0] ?? tsEnd + 1) - 1, label: '"Topic-scoped readings" (its opening)' });
  h3.forEach((start, k) => {
    if (!briefIncludesEntry('Topic-scoped readings', lines[start - 1].slice(4), topicKey)) return;
    const to = (h3[k + 1] ?? tsEnd + 1) - 1;
    parts.push({ from: start, to, label: `"${lines[start - 1].slice(4).trim()}"` });
  });
  // trim trailing blank lines off each range
  for (const p of parts) while (p.to > p.from && lines[p.to - 1].trim() === '') p.to--;
  return parts;
}

/** The sentence the coder brief carries in its {{RULINGS_PARTS}} slot. */
export function rulingsPartsText(md: string, topicKey: string): string {
  const parts = rulingsParts(md, topicKey);
  const topic = parts.filter((p) => p.label.startsWith('"' + topicKey + ' — '));
  const list = parts.map((p) => `lines ${p.from}–${p.to} (${p.label})`).join('; ');
  return `${list}.${topic.length ? '' : ` There is no topic-scoped reading for ${topicKey}.`}`;
}
