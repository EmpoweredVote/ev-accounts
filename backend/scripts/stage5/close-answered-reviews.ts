/**
 * close-answered-reviews.ts — close pending review rows of the DRAFT season that a newer answer has replaced, so that
 * nobody approves an old value later (fossil-fuels step 44, 2026-12-27: 35 of 36 left over from batches that waited for
 * a blind check; abortion had closed 32 by hand).
 *
 *   npx tsx --env-file=.env scripts/stage5/close-answered-reviews.ts --topic <key> --stage5 <abs dir> [--apply --editor-id <uuid> --step "<topic step N, date>"]
 *
 * A row is closed (status `superseded`, with a note that names the newer batch) only when every condition of `failing` holds:
 * the draft holds one answer, text and outcome for the person, equal to the code file, newer than the row, on the ladder
 * revision the season uses now, and approved in a later batch (or, for a person who fits no rung, explained by a written
 * summary). Every row is printed with what it fails; a row that fails anything stays pending. The draft's answers are
 * never changed. Without --apply it rolls back. --apply first writes <stage5>/closed-reviews-<time>.json, the rows as
 * they were. A row of another season is always kept.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { refuseWriteInSlimSession } from '../lib/noWriteGuard.js';

export interface PendingRow { id: string; politician_id: string; full_name_raw: string; batch_id: string; season_id: string | null; proposed_value: string | number | null; created_at: Date }
export interface Live {
  seasonId: string; revisionId: string;
  answers: { value: string | number; topic_revision_id: string | null }[];
  contexts: { reasoning: string; updated_at: Date; topic_revision_id: string | null; summary_sha256: string | null }[];
  outcomes: { outcome: string }[];
  approved: { batch_id: string; proposed_value: string | number | null; created_at: Date }[];
  code: { outcome: string; value?: number; reasoning?: string } | null;
}

/** The later batches whose approved value is the live one. */
export function answeringBatches(row: PendingRow, l: Live): string[] {
  const live = l.answers.length === 1 ? Number(l.answers[0].value) : NaN;
  return l.approved.filter((a) => a.batch_id !== row.batch_id && a.created_at > row.created_at && a.proposed_value !== null && Number(a.proposed_value) === live).map((a) => a.batch_id);
}

/** The conditions this row does not meet; empty means it may be closed. */
export function failing(row: PendingRow, l: Live): string[] {
  const [a, x, o] = [l.answers[0], l.contexts[0], l.outcomes[0]];
  const bad: string[] = [];
  if (row.season_id !== l.seasonId) bad.push('another season');
  if (l.answers.length !== 1 || l.contexts.length !== 1 || l.outcomes.length !== 1) return [...bad, 'no single answer in the draft'];
  if (a.topic_revision_id !== l.revisionId || x.topic_revision_id !== l.revisionId) bad.push('answer on an older ladder revision');
  if (!l.code) return [...bad, 'no code file'];
  const noRung = l.code.outcome === 'doesnt-fit';
  if (o.outcome !== l.code.outcome || !(noRung || l.code.outcome === 'seated')) bad.push('outcome differs from the code file');
  const live = Number(a.value);
  if (noRung ? live !== 0 : !(live > 0 && live === l.code.value)) bad.push('value differs from the code file');
  if (noRung ? !x.summary_sha256 : x.reasoning.trim() !== (l.code.reasoning ?? '').trim()) bad.push(noRung ? 'no written explanation' : 'text differs from the code file');
  if (!(x.updated_at > row.created_at)) bad.push('the text is not newer than the row');
  if (!answeringBatches(row, l).length && !(noRung && x.summary_sha256)) bad.push('no later batch approved this value');
  return bad;
}

const USAGE = 'usage: close-answered-reviews.ts --topic <key> --stage5 <abs dir> [--apply --editor-id <uuid> --step "<topic step N, date>"]';

async function main(): Promise<void> {
  refuseWriteInSlimSession('close-answered-reviews');
  const { topicId, draftSeasonId, flag } = await import('./batch-db.js');
  const topic = flag('--topic', USAGE); const stage5 = flag('--stage5', USAGE); const apply = process.argv.includes('--apply');
  const editor = apply ? flag('--editor-id', USAGE) : ''; const step = apply ? flag('--step', USAGE) : 'dry run';
  const { pool } = await import('../../src/lib/db.js');
  const [t, n] = [await topicId(topic), await draftSeasonId()];
  const c = await pool.connect();
  try {
    await c.query('BEGIN'); await c.query("SET LOCAL statement_timeout = '30s'");
    const rev = (await c.query('SELECT topic_revision_id::text AS id FROM inform.season_questions WHERE season_id = $1 AND topic_id = $2', [n, t])).rows;
    if (rev.length !== 1) throw new Error(`the draft season holds ${rev.length} ladder revisions of ${topic}, expected 1`);
    const rows: PendingRow[] = (await c.query("SELECT * FROM inform.stance_research_review WHERE topic_id = $1 AND status = 'pending' ORDER BY batch_id, full_name_raw FOR UPDATE", [t])).rows;
    const ids = [...new Set(rows.map((r) => r.politician_id))];
    const get = async (table: string, extra = '') => (await c.query(`SELECT * FROM inform.${table} WHERE topic_id = $1 AND season_id = $2 AND politician_id = ANY($3::uuid[]) ${extra}`, [t, n, ids])).rows;
    const [ans, ctx, out, app] = [await get('politician_answers'), await get('politician_context'), await get('topic_research_outcomes'), await get('stance_research_review', "AND status = 'resolved'")];
    const close: PendingRow[] = [];
    for (const r of rows) {
      const own = <T>(list: T[]) => list.filter((x) => (x as { politician_id: string }).politician_id === r.politician_id);
      const f = join(stage5, 'codes', `${r.politician_id}.json`);
      const l: Live = { seasonId: n, revisionId: rev[0].id, answers: own(ans), contexts: own(ctx), outcomes: own(out), approved: own(app), code: existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null };
      const bad = failing(r, l); const by = answeringBatches(r, l).join(', ') || 'written explanation';
      console.log(bad.length ? 'KEEP ' : 'CLOSE', r.batch_id, '|', r.full_name_raw, '| proposed', r.proposed_value, '| draft', l.answers[0]?.value ?? 'none', '|', bad.length ? bad.join('; ') : `answered by ${by}`);
      if (bad.length) continue;
      const q = await c.query("UPDATE inform.stance_research_review SET status = 'superseded', resolved_at = now(), resolved_by = $2, notes = COALESCE(notes || ' | ', '') || $3 WHERE id = $1 AND status = 'pending'",
        [r.id, editor || null, `Closed in ${step}: a newer answer for this person is already in the draft season (${by}). Never approved. Nothing in the draft was changed.`]);
      if (q.rowCount !== 1) throw new Error(`${r.full_name_raw}: ${q.rowCount} rows closed, expected 1`);
      close.push(r);
    }
    if (apply && close.length) writeFileSync(join(stage5, `closed-reviews-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify(close, null, 1), { flag: 'wx' });
    await c.query(apply ? 'COMMIT' : 'ROLLBACK');
    console.log(`${rows.length} pending, ${close.length} ${apply ? 'closed' : 'would close (rolled back)'}, ${rows.length - close.length} kept`);
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); await pool.end(); }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error((e as Error).message); process.exit(1); });
