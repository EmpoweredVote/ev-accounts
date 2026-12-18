/**
 * Model calls through the local Claude Code CLI (`claude -p`) instead of the API: the model work is billed to the
 * operator's Claude subscription, so it runs on a machine that is logged in to Claude Code, never on Render
 * (ruling 2026-11-29, Chris Andrews: "we can't use the API, we need to use our subscription").
 *
 * One CLI call codes a BATCH of bills: process start-up costs seconds, and the codebook (the system prompt) is
 * sent once per batch instead of once per bill. Each bill is numbered in the prompt and answered with that number;
 * a bill the answer leaves out comes back as an error for that bill alone and stays queued.
 *
 * 🔴 The child process is started WITHOUT ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN. `dotenv` loads backend/.env
 * into this process, and the CLI prefers an API key over the subscription login when it sees one, which would bill
 * the API silently. Settings, MCP servers and tools are all switched off, and it runs in the OS temp directory so
 * no project CLAUDE.md is read.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Codes several bills in one call. Returns one JSON answer string per input, or an Error for that bill. */
export type BatchCall = (system: string, schema: Record<string, unknown>, users: string[]) => Promise<Array<string | Error>>;

/** The plan's usage limit (HTTP 429 from the CLI). The job stops at the first one instead of failing every batch. */
export class UsageLimitError extends Error {}

/** Running totals for this process, printed by scripts/record-topics/run.ts so a run's cost to the plan is visible. */
export const cliUsage = { calls: 0, inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, listPriceUsd: 0 };

/**
 * The running token count for the job's "page done" line, so a long run shows its cost while it runs and not only at
 * the end (a stopped or crashed run never prints its final usage line). Empty when no CLI call has run (the Render
 * run, or a page with nothing for the model).
 */
export function cliUsageSoFar(u: typeof cliUsage = cliUsage): string {
  if (!u.calls) return '';
  const m = (n: number) => `${(n / 1e6).toFixed(1)}M`;
  const total = u.inputTokens + u.cacheReadTokens + u.cacheWriteTokens + u.outputTokens;
  return `; tokens so far ${m(total)} (cache read ${m(u.cacheReadTokens)}, cache write ${m(u.cacheWriteTokens)}, ` +
    `output ${m(u.outputTokens)}, fresh ${m(u.inputTokens)}) in ${u.calls} calls`;
}

export function batchSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const one = schema as { properties: Record<string, unknown>; required: string[] };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['answers'],
    properties: {
      answers: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['n', ...one.required],
          properties: { n: { type: 'integer' }, ...one.properties },
        },
      },
    },
  };
}

/** `noun` names the items ('bill' by default; the CRS subject-map proposer passes 'term'). */
export function batchPrompt(users: string[], noun = 'bill'): string {
  const Noun = noun[0].toUpperCase() + noun.slice(1);
  return [
    `Code each of the ${users.length} ${noun}s below on its own, exactly as you would code it alone.`,
    `Return one answer per ${noun} in "answers", with "n" set to that ${noun}'s position below (1, 2, 3 …),`,
    `not to any number in its text.`,
    '',
    ...users.map((u, i) => `### ${Noun} ${i + 1}\n${u}\n`),
  ].join('\n');
}

/** Splits a batch answer back into per-bill answer strings, in input order. */
export function splitBatchAnswer(raw: unknown, count: number): Array<string | Error> {
  const answers = (raw as { answers?: Array<Record<string, unknown>> })?.answers;
  if (!Array.isArray(answers)) return Array.from({ length: count }, () => new Error('batch answer has no answers array'));
  const byN = new Map<number, Record<string, unknown>>();
  for (const a of answers) if (typeof a.n === 'number' && !byN.has(a.n)) byN.set(a.n, a);
  // One bill, one answer: nothing to match, so take it whatever "n" says. Haiku sometimes copies the bill's own
  // number into "n" (HR 7632 came back as n = 7632), which used to fail the bill on every retry (2026-12-02).
  if (count === 1 && answers.length === 1 && !byN.has(1)) byN.set(1, answers[0]);
  return Array.from({ length: count }, (_, i) => {
    const a = byN.get(i + 1);
    if (!a) return new Error(`bill ${i + 1} missing from the batch answer`);
    const { n: _n, ...rest } = a;
    return JSON.stringify(rest);
  });
}

function runCli(args: string[], input: string, timeoutMs: number): Promise<string> {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.CLAUDE_CLI ?? 'claude', args, { env, cwd: os.tmpdir(), stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(new Error(`claude -p timed out after ${timeoutMs} ms`)); }, timeoutMs);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        let limit = false;
        try { const j = JSON.parse(out); limit = j.api_error_status === 429 || /hit your .*limit/i.test(String(j.result)); } catch { /* not JSON */ }
        if (limit) reject(new UsageLimitError(`usage limit: ${(() => { try { return String(JSON.parse(out).result); } catch { return out; } })().slice(0, 200)}`));
        else reject(new Error(`claude -p exited ${code}: ${(err || out).slice(0, 300)}`));
      }
      else resolve(out);
    });
    child.stdin.end(input);
  });
}

export function claudeCliBatchCall(model: string, timeoutMs = 300_000, noun = 'bill'): BatchCall {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'record-topics-'));
  let lastSystem = '', systemFile = '';
  return async (system, schema, users) => {
    if (system !== lastSystem) {
      systemFile = path.join(dir, `system-${Date.now()}.txt`);
      fs.writeFileSync(systemFile, system);
      lastSystem = system;
    }
    const out = await runCli([
      '-p', '--model', model, '--system-prompt-file', systemFile, '--tools', '', '--strict-mcp-config',
      '--setting-sources', '', '--no-session-persistence', '--output-format', 'json',
      '--json-schema', JSON.stringify(batchSchema(schema)),
    ], batchPrompt(users, noun), timeoutMs);
    const j = JSON.parse(out) as {
      is_error?: boolean; result?: string; api_error_status?: number; structured_output?: unknown; total_cost_usd?: number;
      usage?: { input_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number; output_tokens?: number };
    };
    cliUsage.calls++;
    cliUsage.inputTokens += j.usage?.input_tokens ?? 0;
    cliUsage.cacheReadTokens += j.usage?.cache_read_input_tokens ?? 0;
    cliUsage.cacheWriteTokens += j.usage?.cache_creation_input_tokens ?? 0;
    cliUsage.outputTokens += j.usage?.output_tokens ?? 0;
    cliUsage.listPriceUsd += j.total_cost_usd ?? 0;
    if (j.is_error && j.api_error_status === 429) throw new UsageLimitError(`usage limit: ${String(j.result).slice(0, 200)}`);
    if (j.is_error) throw new Error(`claude -p error: ${String(j.result).slice(0, 300)}`);
    return splitBatchAnswer(j.structured_output, users.length);
  };
}
