/**
 * approve.ts — admin approval of a meeting's reviewed speaker identities, in one transaction:
 * pending merges -> proposed identities -> duplicate-name check -> optional publish.
 * Any refusal rolls back everything, including merges.
 *
 * The duplicate-name rule mirrors on-the-record `duplicate_named_speakers` (src/review.py: names
 * normalized lower/strip; non_speaker/unidentified are placeholders, skipped by label) plus
 * the publish_meeting exemption for groups that were all resolved via the Congressional Record.
 */
import { pool } from '../db.js';
import { applyMerge } from './merge.js';

export interface ApproveOptions { publish: boolean; forceGate: boolean; actor: string }
export type ApproveResult =
  | { ok: true; approvedLabels: string[]; mergesApplied: number; status: string; forcedGate: boolean; skippedMerges: string[]; unappliedLabels: string[] }
  | { ok: false; code: 'GATE_BLOCKED'; verdict: string | null; unreviewedLabels: string[] }
  | { ok: false; code: 'DUPLICATE_NAMES'; groups: Record<string, string[]> };

interface ReviewRow {
  label: string;
  speaker_status: 'unidentified' | 'non_speaker' | null;
  display_name: string | null;
  politician_id: string | null;
  politician_slug: string | null;
  local_slug: string | null;
}

// Names the pipeline gives unreviewed placeholder speakers (review.py); not identities, so never duplicates.
const PLACEHOLDER_NAMES = new Set(['unidentified speaker', 'non-speaker']);

/** The public name of a marked speaker: the same placeholders on-the-record's review.py writes
 *  (mark_unidentified / mark_non_speaker). A NULL name makes the public page show the raw label. */
const MARKED_NAME = { unidentified: 'Unidentified Speaker', non_speaker: 'Non-speaker' } as const;

export async function approveMeeting(meetingId: string, opts: ApproveOptions): Promise<ApproveResult> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: meetingRows } = await client.query<{ status: string; processing_metadata: { gate_verdict?: string | null } | null }>(
      `SELECT status, processing_metadata FROM meetings.meetings WHERE id = $1 FOR UPDATE`,
      [meetingId]
    );
    if (meetingRows.length === 0) throw new Error('Meeting not found');
    let status = meetingRows[0].status;
    const verdict = meetingRows[0].processing_metadata?.gate_verdict ?? null;

    // 1. Pending merges, oldest first. A merge whose labels no longer exist (or are already one) is
    // skipped and its row deleted: applied rows are replayed by an on-the-record re-publish, so a row
    // must only be marked applied when the merge really happened.
    const { rows: merges } = await client.query<{ id: string; source_label: string; target_label: string }>(
      `SELECT id, source_label, target_label FROM meetings.pending_merges
        WHERE meeting_id = $1 AND applied_at IS NULL ORDER BY proposed_at FOR UPDATE`,
      [meetingId]
    );
    let mergesApplied = 0;
    const skippedMerges: string[] = [];
    // Merges applied in this run (source -> target), so later merges follow a label that was folded away.
    const folded = new Map<string, string>();
    const resolve = (label: string): string => {
      let cur = label;
      for (let i = 0; i <= folded.size && folded.has(cur); i++) cur = folded.get(cur)!;
      return cur;
    };
    for (const m of merges) {
      const source = resolve(m.source_label);
      const target = resolve(m.target_label);
      let usable = source !== target;
      if (usable) {
        const { rows } = await client.query<{ label: string }>(
          `SELECT label FROM meetings.speakers WHERE meeting_id = $1 AND label = ANY($2)`,
          [meetingId, [source, target]]
        );
        usable = rows.length === 2;
      }
      if (!usable) {
        skippedMerges.push(m.source_label);
        await client.query(`DELETE FROM meetings.pending_merges WHERE id = $1`, [m.id]);
        continue;
      }
      await applyMerge(client, meetingId, source, target);
      // applyMerge marks rows by label pair; a chained row (A->B run as A->C) needs marking by id.
      await client.query(`UPDATE meetings.pending_merges SET applied_at = now() WHERE id = $1`, [m.id]);
      folded.set(source, target);
      mergesApplied++;
    }

    // 2. Proposed reviews are complete identity snapshots; write them as-is.
    const { rows: reviews } = await client.query<ReviewRow>(
      `SELECT label, speaker_status, display_name, politician_id, politician_slug, local_slug
         FROM meetings.speaker_reviews WHERE meeting_id = $1 AND status = 'proposed' ORDER BY label FOR UPDATE`,
      [meetingId]
    );
    const approvedLabels: string[] = [];
    const unappliedLabels: string[] = [];
    for (const r of reviews) {
      const { rows: sp } = await client.query<{ id: string }>(
        `SELECT id FROM meetings.speakers WHERE meeting_id = $1 AND label = $2 LIMIT 1`,
        [meetingId, r.label]
      );
      if (sp.length === 0) {
        unappliedLabels.push(r.label);
        continue;
      }
      // A marked speaker (unidentified / non_speaker) carries no identity: links are NULL and the
      // review row's name is NULL. The speaker and its segments get the placeholder name.
      const marked = r.speaker_status !== null;
      const name = marked ? null : r.display_name;
      const publicName = r.speaker_status !== null ? MARKED_NAME[r.speaker_status] : name;
      const politicianId = marked ? null : r.politician_id;
      const localSlug = marked ? null : r.local_slug;
      let slug = marked ? null : r.politician_slug;
      if (politicianId && !slug) {
        const { rows } = await client.query<{ slug: string | null }>(
          `SELECT slug FROM essentials.politicians WHERE id = $1 LIMIT 1`,
          [politicianId]
        );
        slug = rows[0]?.slug ?? null;
      }
      if (localSlug) {
        // speakers.local_slug references local_people.slug; make sure the row exists. Never touch role.
        await client.query(
          `INSERT INTO meetings.local_people (slug, name) VALUES ($1, $2)
           ON CONFLICT (slug) DO UPDATE SET name = COALESCE(meetings.local_people.name, EXCLUDED.name)`,
          [localSlug, name ?? localSlug]
        );
      }
      await client.query(
        `UPDATE meetings.speakers
            SET display_name = $1, politician_id = $2, politician_slug = $3, local_slug = $4,
                id_method = 'human_review', confidence = 1.0
          WHERE id = $5`,
        [publicName, politicianId, slug, localSlug, sp[0].id]
      );
      await client.query(
        `UPDATE meetings.segments SET speaker_name = $1, politician_slug = $2 WHERE meeting_id = $3 AND speaker_id = $4`,
        [publicName, slug, meetingId, sp[0].id]
      );
      // The review row keeps exactly what was written (filled slug, cleared links when marked), so a
      // later pipeline re-publish from speaker_reviews does not blank or resurrect anything.
      await client.query(
        `UPDATE meetings.speaker_reviews
            SET status = 'approved', approved_by = $1, approved_at = now(), updated_at = now(),
                display_name = $2, politician_id = $3, politician_slug = $4, local_slug = $5
          WHERE meeting_id = $6 AND label = $7`,
        [opts.actor, name, politicianId, slug, localSlug, meetingId, r.label]
      );
      approvedLabels.push(r.label);
    }

    // 3. Duplicate-name check over the resulting speakers.
    const { rows: all } = await client.query<{ label: string; display_name: string | null; id_method: string | null }>(
      `SELECT label, display_name, id_method FROM meetings.speakers WHERE meeting_id = $1`,
      [meetingId]
    );
    const { rows: marked } = await client.query<{ label: string }>(
      `SELECT label FROM meetings.speaker_reviews WHERE meeting_id = $1 AND speaker_status IS NOT NULL`,
      [meetingId]
    );
    const markedLabels = new Set(marked.map((m) => m.label));
    const byName = new Map<string, typeof all>();
    for (const s of all) {
      const key = s.display_name?.trim().toLowerCase();
      if (!key || PLACEHOLDER_NAMES.has(key) || markedLabels.has(s.label)) continue;
      byName.set(key, [...(byName.get(key) ?? []), s]);
    }
    const groups: Record<string, string[]> = {};
    for (const [key, list] of byName) {
      if (list.length > 1 && list.some((s) => s.id_method !== 'congressional_record')) {
        groups[key] = list.map((s) => s.label).sort();
      }
    }
    if (Object.keys(groups).length > 0) {
      await client.query('ROLLBACK');
      return { ok: false, code: 'DUPLICATE_NAMES', groups };
    }

    // 4. Publish. A meeting with no gate_verdict at all (older, non-floor) counts as pass. A 'review'
    // verdict asks for a person to check the meeting; an approval in which every speaker has an
    // approved review row (step 2 has just approved the proposed ones) is that check, so it publishes
    // without forceGate. Any other verdict ('failed') still needs forceGate. forcedGate is true only
    // when the override was what let the meeting publish.
    let forcedGate = false;
    if (opts.publish) {
      let gatePassed = verdict === null || verdict === 'pass';
      let unreviewedLabels: string[] = [];
      if (verdict === 'review') {
        const { rows } = await client.query<{ label: string }>(
          `SELECT s.label FROM meetings.speakers s
            WHERE s.meeting_id = $1
              AND NOT EXISTS (SELECT 1 FROM meetings.speaker_reviews r
                               WHERE r.meeting_id = s.meeting_id AND r.label = s.label AND r.status = 'approved')
            ORDER BY s.label`,
          [meetingId]
        );
        unreviewedLabels = rows.map((r) => r.label);
        gatePassed = unreviewedLabels.length === 0;
      }
      if (!gatePassed && !opts.forceGate) {
        await client.query('ROLLBACK');
        return { ok: false, code: 'GATE_BLOCKED', verdict, unreviewedLabels };
      }
      forcedGate = !gatePassed;
      await client.query(`UPDATE meetings.meetings SET status = 'published', updated_at = now() WHERE id = $1`, [meetingId]);
      status = 'published';
    }

    await client.query('COMMIT');
    return { ok: true, approvedLabels, mergesApplied, status, forcedGate, skippedMerges, unappliedLabels };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
