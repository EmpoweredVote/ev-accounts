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
import { cliUsage } from '../../src/lib/recordTopics/cliCall.js';

try { console.log(JSON.stringify(await runRecordTopics())); } finally {
  // What the run cost (CLI caller only). listPriceUsd is the API list price of the same tokens, a yardstick for the
  // share of the plan's limit; the subscription is not charged it.
  if (cliUsage.calls) console.log(`[record-topics] CLI usage: ${JSON.stringify(cliUsage)}`);
  await pool.end();
}
