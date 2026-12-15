#!/usr/bin/env node
/**
 * db-migration-review — the agent review step of .github/workflows/db-migration.yml. Three reviewers read one
 * migration PR and vote (lib/db-migration-review.mjs). Writes RESULT_FILE (JSON) for `db-migration-gate.mjs decide`,
 * which merges the PR or labels it `needs-chris`. This script merges nothing and posts nothing.
 *
 * 🔴 NEVER GIVE THIS SCRIPT A DATABASE URL. It holds ANTHROPIC_API_KEY (environment db-review) and the job's
 * GITHUB_TOKEN, nothing else. The migration is read from git at the planned head, never run.
 *
 * Env: PR, HEAD_SHA, MIGRATION_PATH, VERIFY_PATH, EXPECTED_SHA256, RESULT_FILE, ANTHROPIC_API_KEY, GH_TOKEN,
 *      GITHUB_REPOSITORY.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';

import { ghAll, gh } from './lib/github-rest.mjs';
import { findRehearsal, rehearsalHistory } from './lib/db-migration-gate.mjs';
import {
  REVIEWERS, REVIEW_MODEL, REVIEW_SCHEMA, combineVerdicts, firstErrorLine, readVerdict, systemPrompt, userContent,
} from './lib/db-migration-review.mjs';

const env = process.env;
const showAt = (file) => execFileSync('git', ['show', `${env.HEAD_SHA}:${file}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function finish(result) {
  writeFileSync(env.RESULT_FILE, JSON.stringify(result, null, 2));
  console.log(`review: ${result.vote.pass ? 'PASS' : 'NOT PASSED'}`);
  for (const r of result.vote.reasons) console.log(`  - ${r}`);
}

async function ask(client, reviewer, content) {
  try {
    const resp = await client.beta.messages.create({
      model: REVIEW_MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'high', format: { type: 'json_schema', schema: REVIEW_SCHEMA } },
      system: systemPrompt(reviewer),
      messages: [{ role: 'user', content }],
    });
    if (resp.stop_reason === 'refusal') {
      return { ok: false, problem: `the model declined (${resp.stop_details?.category ?? 'no category'})` };
    }
    if (resp.stop_reason === 'max_tokens') return { ok: false, problem: 'the answer was cut off at max_tokens' };
    const text = resp.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return readVerdict(text);
  } catch (err) {
    // The status and type only: an API error message is ours, but keep the comment short and free of request detail.
    return { ok: false, problem: `the API call failed (${err?.status ?? ''} ${err?.name ?? 'error'})`.replace(/\s+/g, ' ') };
  }
}

const migration = showAt(env.MIGRATION_PATH);
const sum = createHash('sha256').update(migration).digest('hex');
if (sum !== env.EXPECTED_SHA256) {
  finish({ answers: [], vote: { pass: false, reasons: [`${env.MIGRATION_PATH} at ${env.HEAD_SHA} is not the rehearsed file (sha256 differs)`] } });
  process.exit(0);
}
if (!env.ANTHROPIC_API_KEY) {
  finish({ answers: [], vote: { pass: false, reasons: ['ANTHROPIC_API_KEY is not set in the environment `db-review`, so no reviewer ran'] } });
  process.exit(0);
}

const verify = env.VERIFY_PATH ? showAt(env.VERIFY_PATH) : null;
const pr = await gh(`pulls/${env.PR}`);
const comments = await ghAll(`issues/${env.PR}/comments`);
const reh = findRehearsal(comments, { path: env.MIGRATION_PATH, sha256: sum, headSha: env.HEAD_SHA });
if (!reh) {
  finish({ answers: [], vote: { pass: false, reasons: [`no passing rehearsal of this file at ${env.HEAD_SHA}`] } });
  process.exit(0);
}
const history = rehearsalHistory(comments).map((h) => ({ ...h, firstError: h.result === 'failed' ? firstErrorLine(h.body) : null }));
const content = userContent({
  path: env.MIGRATION_PATH, migration, verifyPath: env.VERIFY_PATH, verify, rehearsal: reh.body, history,
  prTitle: pr.title, prBody: pr.body,
});

const client = new Anthropic();
const answers = await Promise.all(REVIEWERS.map(async (r) => ({ id: r.id, verdict: await ask(client, r, content) })));
finish({ answers, vote: combineVerdicts(answers), rehearsalUrl: reh.url });
