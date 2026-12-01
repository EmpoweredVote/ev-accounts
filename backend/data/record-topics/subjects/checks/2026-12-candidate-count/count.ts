/**
 * Check 1 repeated on subject tags (plan §5.7, handoff step 7). For each person and each Compass topic asked at the
 * person's level in the open season, run the same CANDIDATES_SQL as candidate-record-items.ts (no --widen: subject-
 * tagged items only) and count candidates by the item's level. Read-only.
 *
 *   cd backend && npx tsx data/record-topics/subjects/checks/2026-12-candidate-count/count.ts <people.json> <out.json>
 * people.json: [{ "id": "<uuid>", "name": "...", "level": "federal"|"state"|"local" }]
 */
import 'dotenv/config';
import fs from 'node:fs';
import { pool } from '../../../../../src/lib/db.js';
import { servedRevisionLateral } from '../../../../../src/lib/seasonService.js';
import { CANDIDATES_SQL, jurisdictionLevel, type Candidate } from '../../../../../src/lib/recordTopics/candidates.js';
import { resolveSeasonTarget } from '../../../../../scripts/lib/seasonTarget.js';

const [peopleFile, out] = process.argv.slice(2);
const people: Array<{ id: string; name: string; level: string }> = JSON.parse(fs.readFileSync(peopleFile, 'utf8'));
try {
  await pool.query('SET default_transaction_read_only = on');
  const season = await resolveSeasonTarget('open', (q, p) => pool.query(q, p));
  const scope: Record<string, string> = { federal: 'federal', state: 'state', local: 'local' };
  // Saved after each person; a re-run skips people already in the file.
  const results: any[] = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')).results : [];
  for (const person of people) {
    if (results.some((r) => r.id === person.id)) continue;
    const { rows: topics } = await pool.query(
      `SELECT t.id::text AS topic_id, t.topic_key, eff.version
         FROM inform.season_questions sq
         JOIN inform.compass_topics t ON t.id = sq.topic_id
         JOIN inform.compass_topic_roles r ON r.topic_id = t.id AND r.role_scope = $2
        CROSS JOIN ${servedRevisionLateral('sq.topic_revision_id', 'eff')}
        WHERE sq.season_id = $1 ORDER BY t.topic_key`, [season.id, scope[person.level]]);
    for (const t of topics) {
      const { rows } = await pool.query(CANDIDATES_SQL, [person.id, t.topic_id, t.version, false]);
      const byLevel: Record<string, number> = {};
      for (const c of rows as Candidate[]) { const l = jurisdictionLevel(c.jurisdiction); byLevel[l] = (byLevel[l] ?? 0) + 1; }
      results.push({ person: person.name, id: person.id, level: person.level, topic: t.topic_key, topic_id: t.topic_id,
        total: rows.length, byLevel, bills: (rows as Candidate[]).map((c) => c.bill_id) });
    }
    fs.writeFileSync(out, JSON.stringify({ season: season.number, results }, null, 1) + '\n');
    console.log(`${person.name}: ${topics.length} topics`);
  }
} finally { await pool.end(); }
