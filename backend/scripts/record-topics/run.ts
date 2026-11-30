#!/usr/bin/env tsx
/**
 * Run the record-topics job by hand (the same code the ev-jobs-legiscan chain runs). Settings come from env:
 *
 *   cd backend && RECORD_TOPICS_JURISDICTIONS="indiana,place:%" RECORD_TOPICS_MODEL_PUBLISH=1 \
 *     RECORD_TOPICS_MAX_MODEL_CALLS=5000 npx tsx scripts/record-topics/run.ts
 *
 * See src/lib/recordTopics/job.ts for every RECORD_TOPICS_* variable. RECORD_TOPICS_DRY_RUN=1 writes nothing.
 */
import 'dotenv/config';
import { pool } from '../../src/lib/db.js';
import { runRecordTopics } from '../../src/lib/recordTopics/job.js';

try { console.log(JSON.stringify(await runRecordTopics())); } finally { await pool.end(); }
