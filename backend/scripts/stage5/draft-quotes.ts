/**
 * draft-quotes.ts — add, take out or replace stored quotes of ONE topic in the DRAFT season, in one transaction with an
 * undo file. For the repairs of section 16 (`WORDS NOT STORED`, `PAGE LEFT OUT`, menus stored as quotes). Healthcare
 * copied a private script for this from step to step; the copy's safety comparison read the topic from the rows it
 * added, so a run that only took rows out compared nothing and passed (2027-01-01).
 *
 *   npx tsx --env-file=.env scripts/stage5/draft-quotes.ts --topic <key> --dir <abs dir> [--apply | --undo]
 *
 * <dir>/rows.json:
 *   rows  quotes to add: {id, politician_id, source_url, snippet, snippet_index, batch_id}; batch_id starts `words-not-stored-`
 *   drop  ids of quotes to take out
 *   ev    {id, snippet} of every quote you read, each one in `drop` included; a quote that changed since stops the run
 *   src   {politician_id, url} to add at the END of a person's sources
 *   text  {politician_id, old, new}: a corrected explanation (not one with a summary_sha256: section 7b changes those)
 *
 * Without --apply everything runs and is rolled back. It never changes a position, an outcome, a past season or another
 * topic, and stops when it cannot see them. --apply writes <dir>/undo.json first; --undo puts everything back.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { refuseWriteInSlimSession } from '../lib/noWriteGuard.js';

export interface NewQuote { id: string; politician_id: string; source_url: string; snippet: string; snippet_index: number; batch_id: string }
export interface Plan {
  rows: NewQuote[]; drop: string[]; ev: { id: string; snippet: string }[];
  src: { politician_id: string; url: string }[]; text: { politician_id: string; old: string; new: string }[];
}
export interface StoredQuote { id: string; politician_id: string; source_url: string; snippet: string }
export interface StoredContext { politician_id: string; sources: string[]; reasoning: string; summary_sha256: string | null }

/** One page under one address: the scheme, "www.", a last slash and letter case of the host do not make another page. */
export function pageKey(url: string): string {
  const archived = /^https?:\/\/web\.archive\.org\/web\/(\d+)[a-z_]*\/(.+)$/i.exec(url.trim());
  if (archived) return `archive:${archived[1]}:${pageKey(archived[2])}`;
  const [, host, rest] = /^(?:https?:\/\/)?(?:www\.)?([^/?#]*)(.*)$/i.exec(url.trim()) ?? ['', '', url, ''];
  return host.toLowerCase() + rest.replace(/^(\/[^?#]*?)\/+(?=$|[?#])/, '$1').replace(/^\/(?=$)/, '');
}

/** What is wrong with the plan, in words; empty means it may run. `quotes` and `contexts` are the topic's draft rows now. */
export function planFaults(p: Plan, quotes: StoredQuote[], contexts: StoredContext[]): string[] {
  const bad: string[] = [];
  const byId = new Map(quotes.map((q) => [q.id, q]));
  const person = new Map(contexts.map((c) => [c.politician_id, c]));
  const read = new Map(p.ev.map((e) => [e.id, e.snippet]));
  const out = new Set(p.drop);
  if (!p.rows.length && !p.drop.length && !p.src.length && !p.text.length) bad.push('the plan is empty');
  for (const id of p.drop) {
    if (!byId.has(id)) bad.push(`quote ${id} is not in this topic's draft`);
    if (!read.has(id)) bad.push(`quote ${id} goes out, but its words are not under ev: read it first`);
  }
  for (const [id, words] of read) if (byId.has(id) && byId.get(id)?.snippet !== words) bad.push(`quote ${id} changed since it was read`);
  for (const r of p.rows) {
    if (!r.batch_id.startsWith('words-not-stored-')) bad.push(`new quote ${r.id}: batch_id must start words-not-stored-`);
    if (/(^|\.)votesmart\.org$/.test(pageKey(r.source_url).split(/[/?#]/)[0])) bad.push(`new quote ${r.id}: Vote Smart is a pointer, cite the page its Source link names`);
    if (byId.has(r.id)) bad.push(`new quote ${r.id}: the id is taken`);
    const cited = [...(person.get(r.politician_id)?.sources ?? []), ...p.src.filter((s) => s.politician_id === r.politician_id).map((s) => s.url)];
    if (!cited.includes(r.source_url)) bad.push(`new quote ${r.id}: its page is not among the person's sources, letter for letter`);
  }
  for (const s of p.src) {
    const c = person.get(s.politician_id);
    if (!c) bad.push(`source for ${s.politician_id}: no explanation in this topic's draft`);
    else if (c.sources.some((u) => pageKey(u) === pageKey(s.url))) bad.push(`source for ${s.politician_id}: ${s.url} is already there`);
  }
  for (const t of p.text) {
    const c = person.get(t.politician_id);
    if (c?.reasoning !== t.old) bad.push(`text of ${t.politician_id}: not the text that was read`);
    else if (c.summary_sha256) bad.push(`text of ${t.politician_id}: a written summary changes only through section 7b`);
  }
  // A cited page that had a quote keeps one.
  const at = (id: string, url: string) => `${id} ${pageKey(url)}`;
  const left = new Set([...quotes.filter((q) => !out.has(q.id)), ...p.rows].map((q) => at(q.politician_id, q.source_url)));
  const lost = new Set<string>();
  for (const q of quotes) {
    if (!out.has(q.id) || left.has(at(q.politician_id, q.source_url))) continue;
    if (person.get(q.politician_id)?.sources.some((u) => pageKey(u) === pageKey(q.source_url))) lost.add(`${q.politician_id}: ${q.source_url}`);
  }
  for (const l of lost) bad.push(`a cited page would be left without a quote: ${l}`);
  return bad;
}

export interface Watch { [part: string]: { n: number; h: string | null } }
/** What may not change. An empty part proves nothing, so it is a fault of its own. */
export function watchFaults(before: Watch, after: Watch): string[] {
  const parts = Object.keys(before);
  if (!parts.length) return ['nothing was compared'];
  return parts.flatMap((k) => (!before[k].n ? [`${k}: nothing to compare`]
    : before[k].n !== after[k]?.n || before[k].h !== after[k]?.h ? [`${k}: changed`] : []));
}

const E = 'inform.politician_context_evidence', X = 'inform.politician_context';

// @draft-reads: ADMIN-ONLY — repairs quotes of the draft season; never shown to a voter.
async function main() {
  const argv = process.argv.slice(2);
  const opt = (k: string) => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1]; };
  const [key, dir] = [opt('--topic'), opt('--dir')];
  const [apply, undo] = [argv.includes('--apply'), argv.includes('--undo')];
  if (!key || !dir || (apply && undo)) throw new Error('usage: draft-quotes.ts --topic <key> --dir <abs dir> [--apply | --undo]');
  if (apply || undo) refuseWriteInSlimSession('draft-quotes.ts');
  const undoFile = join(dir, 'undo.json');
  if (apply && existsSync(undoFile)) throw new Error(`${undoFile} exists: this plan was applied already`);
  const { pool } = await import('../../src/lib/db.js');
  const { draftSeasonId, topicId } = await import('./batch-db.js');
  const at = [await topicId(key), await draftSeasonId()];
  const db = await pool.connect();
  const q = async <T>(sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows as T[];
  try {
    await db.query('begin isolation level repeatable read');
    await db.query("set local statement_timeout = '60s'");
    const putBack = async (u: { topic_id: string; season_id: string; added: string[]; quotes: unknown[]; contexts: unknown[] }) => {
      if (u.topic_id !== at[0] || u.season_id !== at[1]) throw new Error('the undo file is of another topic or season');
      await db.query(`delete from ${E} where id = any($1::uuid[]) and topic_id = $2 and season_id = $3`, [u.added, ...at]);
      await db.query(`insert into ${E} select * from jsonb_populate_recordset(null::${E}, $1::jsonb)`, [JSON.stringify(u.quotes)]);
      await db.query(`update ${X} x set reasoning = was.reasoning, sources = was.sources, updated_at = was.updated_at
        from jsonb_populate_recordset(null::${X}, $1::jsonb) was
        where x.politician_id = was.politician_id and x.topic_id = $2 and x.season_id = $3`, [JSON.stringify(u.contexts), ...at]);
    };
    if (undo) {
      const u = JSON.parse(readFileSync(undoFile, 'utf8'));
      await putBack(u); await db.query('commit');
      console.log(`PUT BACK: ${u.quotes.length} quotes, ${u.contexts.length} explanations; ${u.added.length} added quotes removed`);
      return;
    }
    const p: Plan = { rows: [], drop: [], ev: [], src: [], text: [], ...JSON.parse(readFileSync(join(dir, 'rows.json'), 'utf8')) };
    const sum = (t: string) => `count(*)::int n, md5(string_agg(md5(${t}::text), '' order by md5(${t}::text))) h`;
    const one = async (sql: string, args: unknown[]) => (await q<{ n: number; h: string | null }>(sql, args))[0];
    const touched = [...p.src, ...p.text].map((s) => s.politician_id);
    const ids = [...p.rows.map((r) => r.id), ...p.drop];
    const watch = async (): Promise<Watch> => ({
      'positions, every season': await one(`select ${sum('a')} from inform.politician_answers a where topic_id = $1`, [at[0]]),
      'outcomes of the draft': await one(`select ${sum('r')} from inform.topic_research_outcomes r where topic_id = $1 and season_id = $2`, at),
      'explanations of everyone else': await one(`select ${sum('x')} from ${X} x where topic_id = $1 and not (season_id = $2 and politician_id = any($3::uuid[]))`, [...at, touched]),
      'every other quote': await one(`select ${sum('e')} from ${E} e where topic_id = $1 and not id = any($2::uuid[])`, [at[0], ids]),
    });
    const whole = async () => JSON.stringify([await one(`select ${sum('e')} from ${E} e where topic_id = $1`, [at[0]]), await one(`select ${sum('x')} from ${X} x where topic_id = $1`, [at[0]])]);
    const stored = await q<StoredQuote>(`select id, politician_id, source_url, snippet from ${E} where topic_id = $1 and season_id = $2`, at);
    const contexts = await q<StoredContext>(`select politician_id, sources, reasoning, summary_sha256 from ${X} where topic_id = $1 and season_id = $2`, at);
    const faults = planFaults(p, stored, contexts);
    if (faults.length) throw new Error(`NOT RUN, nothing was written:\n  ${faults.join('\n  ')}`);
    const [before, all] = [await watch(), await whole()];
    const u = {
      topic_id: at[0], season_id: at[1], added: p.rows.map((r) => r.id),
      quotes: (await q<{ j: unknown }>(`select to_jsonb(e) j from ${E} e where id = any($1::uuid[]) for update`, [p.drop])).map((r) => r.j),
      contexts: (await q<{ j: unknown }>(`select to_jsonb(x) j from ${X} x where topic_id = $1 and season_id = $2 and politician_id = any($3::uuid[]) for update`, [...at, touched])).map((r) => r.j),
    };
    const gone = await db.query(`delete from ${E} where id = any($1::uuid[]) and topic_id = $2 and season_id = $3`, [p.drop, ...at]);
    for (const s of p.src) await db.query(`update ${X} set sources = sources || $1::text, updated_at = now() where politician_id = $2 and topic_id = $3 and season_id = $4`, [s.url, s.politician_id, ...at]);
    for (const t of p.text) await db.query(`update ${X} set reasoning = $1, updated_at = now() where politician_id = $2 and topic_id = $3 and season_id = $4`, [t.new, t.politician_id, ...at]);
    const came = await db.query(`insert into ${E} (id, politician_id, topic_id, source_url, snippet, snippet_index, batch_id, season_id, verified_at)
      select id, politician_id, $2, source_url, snippet, snippet_index, batch_id, $3, now()
      from jsonb_to_recordset($1::jsonb) r(id uuid, politician_id uuid, source_url text, snippet text, snippet_index int, batch_id text)`, [JSON.stringify(p.rows), ...at]);
    if (gone.rowCount !== p.drop.length || came.rowCount !== p.rows.length) throw new Error(`took out ${gone.rowCount} of ${p.drop.length}, added ${came.rowCount} of ${p.rows.length}`);
    const wrong = watchFaults(before, await watch());
    if (wrong.length) throw new Error(`rolled back: ${wrong.join('; ')}`);
    await db.query('savepoint after_write');
    await putBack(u);
    if (await whole() !== all) throw new Error('rolled back: the undo does not restore what was there');
    await db.query('rollback to savepoint after_write');
    for (const [k, v] of Object.entries(before)) console.log(`unchanged: ${k} (${v.n})`);
    console.log(`took out ${gone.rowCount}, added ${came.rowCount}, sources added ${p.src.length}, texts corrected ${p.text.length}; the undo was tried and restores all`);
    if (apply) writeFileSync(undoFile, JSON.stringify(u));
    await db.query(apply ? 'commit' : 'rollback');
    console.log(apply ? `WRITTEN. Undo file: ${undoFile}` : 'REHEARSAL: rolled back, nothing written');
  } catch (e) { await db.query('rollback'); throw e; } finally { db.release(); await pool.end(); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
