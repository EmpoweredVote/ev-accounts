/**
 * check-explained — after a write, does everyone researched on a topic have what a reader needs? (STAGE5 step 7.16;
 * Chris Andrews, 2026-12-22: a blank with evidence says what the evidence is, why it fits no rung, and cites it; a blank
 * with no evidence says the person was researched.)
 *
 *   npx tsx --env-file=.env scripts/stage5/check-explained.ts --topic <key> [--codes <stage5>/codes] [--list]
 *
 * Reads the draft season only, and writes nothing.
 *   seated      an answer, an explanation in plain words (no rung number or other working word of ours), a source and a
 *               stored quote (a row in politician_context_evidence)
 *   doesnt-fit  an explanation with at least one source, or beside a passage of their own words, which carries its
 *               source (section 7b writes it; the profile shows only text that passed its checks). A passage alone
 *               is not enough: it does not say why the words fit no rung. The two gaps are counted apart
 *               Neither this nor no-stance may still have a rung in the draft (one person on healthcare, 2026-12-30).
 *   no-stance   nothing more: the profile prints "We researched <name> and found no public stance" from the outcome
 * Every outcome is also refused while it cites a page, or shows a passage, whose finding was taken out of use in the source
 * store (`set_aside`) and no finding in use has that page: 38 draft rows quoted removed voter-guide answers (2026-12-24).
 * --codes also compares the draft with the newest code files, because a recode can sit unsaved for days (9 gun-policy
 * people, 2026-12-22). It names a different outcome or rung, and a draft row with no code file; it also
 * names the people coded but not in the draft (over 40: with --list), which is normal before a unit's write and needs a
 * reason for each person when a topic closes.
 * It also names a person with "nothing found" whose own words are on file under this topic and are not in the code file's
 * `seen_finding_ids`: a step of another topic filed them, and the row stayed as it was (8 border-security people, 2026-12-26).
 * Read the words and code the person again; words that say nothing on the topic go in `seen_finding_ids`.
 * A person with a result whose own words were filed after the code was made is printed as READ AGAIN, not as a fault: the
 * words may have been read since, or may move the person (6 people on abortion, 4 moved, 2026-12-26).
 * A person placed on their own words, when none of the words the explanation quotes is among the stored quotes, is printed as
 * WORDS NOT STORED, not as a fault: the reader would see a page's header or footer as the evidence (19 of 53 people had only
 * such rows on education-library-books, 2026-12-27). Store the words themselves, exact and from the cited page.
 * With --codes, a placed person whose code file rests on own words from a page that is not among the sources is printed as PAGE LEFT
 * OUT, and the exit code is 1: the approval drops a page the verifier cannot open, and WORDS NOT STORED stays silent when another quote is
 * stored (7 people on healthcare, one placed by the lost page alone, 2027-01-01). Store its words and add its address.
 * Last it runs `saved_pages.py check`: a topic does not close while a page it saved is missing from the shared store (PAGES).
 * Exit 0: all fine. Exit 1: someone lacks it (--list prints the ids). Exit 2: bad arguments, or nobody to check.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { officeWords } from '../lib/stage5RecordRule.js';
import { storePaths } from '../lib/sourceStore.js';
import { wordsNotStored } from '../../src/lib/wordsNotStored.js';

export interface ExplainedRow {
  politician_id: string; outcome: string; has_answer: boolean; has_explanation: boolean; sources: number; passages: number; quotes?: number; reasoning?: string | null;
}

/** What is missing for one person, or null. An outcome this check does not know is a problem, never a pass. */
export function missing(r: ExplainedRow): string | null {
  if (r.outcome === 'seated') {
    if (!r.has_answer) return 'seated: no answer row (written but not approved?)';
    if (!r.has_explanation) return 'seated: no explanation';
    if (!(r.sources > 0)) return 'seated: no source';
    // A text and a link are not enough: a repair that removed website menus left people without any quote (DE-256).
    if (!((r.quotes ?? 0) > 0)) return 'seated: no stored quote (politician_context_evidence)';
    return officeWords(r.reasoning ?? '') ? 'seated: the explanation uses our working words (a rung, the ladder, "counted act")' : null;
  }
  // The outcome is written before the blank is approved: a blank left pending keeps the older rung beside a text that denies it.
  if (r.has_answer && (r.outcome === 'doesnt-fit' || r.outcome === 'no-stance')) return `${r.outcome}: the draft still holds a rung (a blank that waits for approval?)`;
  if (r.outcome === 'doesnt-fit') {
    // A quotation alone does not say why it fits no rung (Chris Andrews, 2026-12-22): 193 people passed on one, 2026-12-23.
    if (!r.has_explanation) return r.passages > 0 ? 'doesnt-fit: a quotation but no reason why it fits no rung (section 7b)' : 'doesnt-fit: no explanation of the evidence (section 7b)';
    return r.sources > 0 || r.passages > 0 ? null : 'doesnt-fit: an explanation with no source';
  }
  return r.outcome === 'no-stance' ? null : `unknown outcome ${r.outcome}`;
}

export { wordsNotStored };

/** The last line and the exit code. */
export function verdict(n: { missing: number; differ: number; leftOut: number; lost: string | null }): { line: string; code: 0 | 1 } {
  const line = n.missing ? (n.differ ? 'NOT DONE: the draft and the code files differ' : 'NOT EXPLAINED')
    : n.leftOut ? 'NOT DONE: everyone is explained, but a page that a placement rests on is not among its sources (PAGE LEFT OUT)'
      : n.lost ? 'NOT DONE: everyone is explained, but pages are missing from the store' : null;
  return line ? { line, code: 1 } : { line: 'OK: everyone is explained', code: 0 };
}

/** What the page check's answer means here: null when nothing holds the topic open. `code` null: it could not run. */
export function pagesProblem(code: number | null): string | null {
  if (code === 0) return null;
  if (code === 1) return 'PAGES  a page of this topic is not in the shared store, or has no address (SOURCE-STORE.md "Web pages")';
  return `PAGES  the page check gave no answer (exit ${code ?? 'none'}), so nothing shows that this topic's pages are saved`;
}

type AsideFinding = { id: string; url: string };
const page = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, '').replace(/#.*$/, '').replace(/\/$/, '').toLowerCase();
/** What a draft row still quotes from findings taken out of use, or null. `store` is the person's findings file. */
export function quotesSetAside(
  r: { source_urls: string[]; passage_findings: string[] },
  store: { findings: AsideFinding[]; set_aside?: { finding: AsideFinding }[] } | null,
): string | null {
  const aside = store?.set_aside ?? [];
  if (!aside.length) return null;
  const inUse = new Set(store!.findings.map((f) => page(f.url)));
  const gone = new Set(aside.map((a) => page(a.finding.url)).filter((u) => !inUse.has(u)));
  if (r.source_urls.some((u) => gone.has(page(u)))) return 'cites a page whose finding was set aside';
  const ids = new Set(aside.map((a) => a.finding.id));
  return r.passage_findings.some((i) => ids.has(i)) ? 'shows a passage whose finding was set aside' : null;
}

type FiledFinding = { id: string; kind: string; topic_keys: string[] };
/** "Nothing found", while the store holds the person's own words on this topic that no coder has seen; or null. */
export function unreadWords(r: { outcome: string }, store: { findings: FiledFinding[] } | null, topic: string, seen: string[]): string | null {
  if (r.outcome !== 'no-stance') return null;
  const known = new Set(seen);
  return (store?.findings ?? []).some((f) => f.kind === 'own-words' && f.topic_keys.includes(topic) && !known.has(f.id))
    ? 'nothing found, but own words filed under this topic were never read by its coder' : null;
}

type DatedFinding = FiledFinding & { provenance?: { fetched_at?: string } };
/** True for a person with a result whose own words on this topic were filed after the code was made, and are neither seen nor cited by it. */
export function laterWords(store: { findings: DatedFinding[] } | null, topic: string, code: SavedCode): boolean {
  if (code.outcome === 'no-stance' || !code.coded_at) return false;
  const known = new Set([...(code.seen_finding_ids ?? []), ...(code.finding_ids ?? [])]);
  const coded = Date.parse(code.coded_at);
  return (store?.findings ?? []).some((f) => f.kind === 'own-words' && f.topic_keys.includes(topic) && !known.has(f.id)
    && Date.parse(f.provenance?.fetched_at ?? '') > coded);
}

/** Pages of own words the code file rests on that the placement does not cite. */
export function pagesLeftOut(r: { outcome: string; source_urls: string[] }, store: { findings: (FiledFinding & { url: string })[] } | null, code: SavedCode): string[] {
  if (r.outcome !== 'seated') return [];
  const [cited, sources] = [new Set(code.finding_ids ?? []), new Set(r.source_urls)];
  return [...new Set((store?.findings ?? []).filter((f) => f.kind === 'own-words' && cited.has(f.id) && !sources.has(f.url)).map((f) => f.url))];
}

export interface SavedCode { outcome: string; value?: number | null; seen_finding_ids?: string[]; finding_ids?: string[]; coded_at?: string }
/** How the draft differs from the person's newest code file, or null. `saved` is null when there is no code file. */
export function codeMismatch(r: { outcome: string; value: number | null }, saved: SavedCode | null): string | null {
  if (!saved) return 'in the draft with no code file';
  const label = (o: string, v: number | null | undefined) => (o === 'seated' ? `seated ${v}` : o);
  const [draft, file] = [label(r.outcome, r.value), label(saved.outcome, saved.value)];
  return draft === file ? null : `draft ${draft}, code file ${file}`;
}

/** People with a code file and no row in the draft. Normal before a unit's write; at the end of a topic each one needs a reason. */
export function codedNotInDraft(coded: string[], inDraft: string[]): string[] {
  const have = new Set(inDraft);
  return coded.filter((i) => !have.has(i)).sort();
}

// @draft-reads: ADMIN-ONLY — a runner's check of the draft season; never shown to a voter.
// @zero-scope: counts-blanks — a blank answer row (value 0) is what this check looks for.
const SQL = `SELECT res.politician_id::text, res.outcome, (a.politician_id IS NOT NULL AND a.value <> 0) AS has_answer, a.value::float8 AS value,
    CASE WHEN res.outcome = 'doesnt-fit' THEN coalesce(x.summary_sha256 = encode(sha256(convert_to(x.reasoning, 'UTF8')), 'hex'), false)
         ELSE coalesce(btrim(x.reasoning), '') <> '' END AS has_explanation, coalesce(cardinality(x.sources), 0)::int AS sources, coalesce(x.sources, '{}') AS source_urls, x.reasoning,
    ARRAY(SELECT w.finding_id::text FROM inform.own_words_passages w
      WHERE w.politician_id = res.politician_id AND w.topic_id = res.topic_id AND w.season_id = res.season_id) AS passage_findings,
    (SELECT count(*)::int FROM inform.own_words_passages w
      WHERE w.politician_id = res.politician_id AND w.topic_id = res.topic_id AND w.season_id = res.season_id) AS passages,
    (SELECT count(*)::int FROM inform.politician_context_evidence e
      WHERE e.politician_id = res.politician_id AND e.topic_id = res.topic_id AND e.season_id = res.season_id) AS quotes,
    ARRAY(SELECT e.snippet FROM inform.politician_context_evidence e
      WHERE e.politician_id = res.politician_id AND e.topic_id = res.topic_id AND e.season_id = res.season_id) AS snippets,
    EXISTS (SELECT 1 FROM inform.stance_research_review v WHERE v.politician_id = res.politician_id AND v.topic_id = res.topic_id
      AND v.season_id = res.season_id AND v.status = 'resolved' AND v.evidence_type = 'statement') AS statement
  FROM inform.topic_research_outcomes res
  LEFT JOIN inform.politician_answers a ON a.politician_id = res.politician_id AND a.topic_id = res.topic_id AND a.season_id = res.season_id
  LEFT JOIN inform.politician_context x ON x.politician_id = res.politician_id AND x.topic_id = res.topic_id AND x.season_id = res.season_id
 WHERE res.topic_id = $1 AND res.season_id = $2 AND res.politician_id IS NOT NULL ORDER BY res.politician_id`;

/** Options this tool does not have. A copy without --codes ignored it, and the run read as "no differences" (2026-12-22). */
export function unknownOptions(args: string[]): string[] {
  return args.filter((a) => a.startsWith('--') && !['--topic', '--codes', '--list'].includes(a));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const extra = unknownOptions(process.argv.slice(2));
  if (extra.length) { console.error(`check-explained: no such option ${extra.join(', ')}; nothing was checked`); process.exit(2); }
  const { flag, topicId, draftSeasonId } = await import('./batch-db.js');
  const { pool } = await import('../../src/lib/db.js');
  const topic = flag('--topic', 'check-explained.ts --topic <key> [--codes <dir>] [--list]');
  const codesDir = process.argv.includes('--codes') ? flag('--codes', 'check-explained.ts --topic <key> --codes <stage5>/codes') : null;
  const { rows } = await pool.query<ExplainedRow & { value: number | null; source_urls: string[]; passage_findings: string[]; snippets: string[]; statement: boolean }>(SQL, [await topicId(topic), await draftSeasonId()]);
  await pool.end();
  if (!rows.length) { console.error(`${topic}: nobody researched in the draft season, so nothing was checked`); process.exit(2); }
  const bad = new Map<string, string[]>();
  for (const r of rows) { const m = missing(r); if (m) bad.set(m, [...(bad.get(m) ?? []), r.politician_id]); }
  const store = storePaths(join(fileURLToPath(new URL('../../', import.meta.url)), 'data', 'source-store'));
  for (const r of rows) {
    if (!r.source_urls.length && !r.passage_findings.length) continue;
    const f = store.findings(r.politician_id);
    const text = existsSync(f) ? readFileSync(f, 'utf8') : '';
    const m = text.includes('"set_aside"') ? quotesSetAside(r, JSON.parse(text)) : null;
    if (m) bad.set(m, [...(bad.get(m) ?? []), r.politician_id]);
  }
  const furniture = rows.filter(wordsNotStored).map((r) => r.politician_id);
  if (furniture.length) {
    console.log(`WORDS NOT STORED ${furniture.length}  placed on own words, but no words the explanation quotes are among the stored quotes`);
    if (furniture.length <= 40 || process.argv.includes('--list')) for (const i of furniture) console.log(`  ${i}`);
  }
  let unsaved = 0;
  const later: string[] = [];
  const leftOut: string[] = [];
  if (codesDir) {
    const files = readdirSync(codesDir).filter((f) => f.endsWith('.json'));
    if (!files.length) { console.error(`${codesDir}: no code files, so nothing was compared`); process.exit(2); }
    const codes = new Map(files.map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(codesDir, f), 'utf8')) as SavedCode]));
    for (const r of rows) {
      const m = codeMismatch(r, codes.get(r.politician_id) ?? null);
      if (m) { unsaved++; bad.set(m, [...(bad.get(m) ?? []), r.politician_id]); }
      const file = store.findings(r.politician_id);
      const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
      const u = text.includes(`"${topic}"`) ? unreadWords(r, JSON.parse(text), topic, codes.get(r.politician_id)?.seen_finding_ids ?? []) : null;
      if (u) bad.set(u, [...(bad.get(u) ?? []), r.politician_id]);
      const code = codes.get(r.politician_id);
      if (code && text.includes(`"${topic}"`) && laterWords(JSON.parse(text), topic, code)) later.push(r.politician_id);
      if (code && text) for (const u of pagesLeftOut(r, JSON.parse(text), code)) leftOut.push(`${r.politician_id}  ${u}`);
    }
    if (later.length) {
      console.log(`READ AGAIN ${later.length}  a result, and own words filed after the code was made (read them, or add them to seen_finding_ids)`);
      if (later.length <= 40 || process.argv.includes('--list')) for (const i of later) console.log(`  ${i}`);
    }
    if (leftOut.length) {
      console.log(`PAGE LEFT OUT ${leftOut.length}  placed on own words from a page that is not among the sources (store the words and add the address)`);
      if (leftOut.length <= 40 || process.argv.includes('--list')) for (const i of leftOut) console.log(`  ${i}`);
    }
    const waiting = codedNotInDraft([...codes.keys()], rows.map((r) => r.politician_id));
    console.log(`compared with ${files.length} code files: ${unsaved} differ; ${waiting.length} coded but not in the draft`);
    // Named, not only counted: 14 people waited two days behind a number nobody opened (abortion, 2026-12-26).
    if (waiting.length <= 40 || process.argv.includes('--list')) for (const i of waiting) console.log(`  NOT IN THE DRAFT  ${i}`);
    else console.log('  add --list to print them');
  }
  const n = (o: string) => rows.filter((r) => r.outcome === o).length;
  console.log(`${topic}: ${rows.length} researched (seated ${n('seated')}, doesnt-fit ${n('doesnt-fit')}, no-stance ${n('no-stance')})`);
  for (const [m, ids] of bad) { console.log(`${m.startsWith('draft ') || m.startsWith('in the draft') ? 'DIFFERS' : 'MISSING'} ${ids.length}  ${m}`); if (process.argv.includes('--list')) for (const i of ids) console.log(`  ${i}`); }
  const pages = spawnSync('python3', ['-I', fileURLToPath(new URL('./saved_pages.py', import.meta.url)), 'check', '--topic', topic], { encoding: 'utf8' });
  console.log(`${pages.stdout ?? ''}${pages.stderr ?? ''}`.trim());
  const lost = pagesProblem(pages.status);
  if (lost) console.log(lost);
  const end = verdict({ missing: bad.size, differ: unsaved, leftOut: leftOut.length, lost });
  console.log(end.line);
  process.exit(end.code);
}
