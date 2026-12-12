#!/usr/bin/env node
/**
 * db-migration-gate — the steps of .github/workflows/db-migration.yml that hold no secret: decide what a run may
 * touch (R1, R2), tell the approver what they are approving, and write the PR comments (R4). The rules themselves
 * are in lib/db-migration-gate.mjs, unit-tested; this file only gathers facts from git and the GitHub API.
 *
 * 🔴 NEVER GIVE THIS SCRIPT A DATABASE URL. It runs in the plan job, before any approval, and in the report steps.
 *
 * Subcommands (from backend/; inputs come from the environment so a PR title can never reach a shell):
 *   plan-rehearse   env PR                       -> outputs path, verify_path, sha256, head_sha, private
 *   plan-slot       env PR                       -> outputs ns, name, pending_path, head_ref, head_sha, author_*
 *   plan-apply      env APPLY_PATH, APPLY_SHA256 -> outputs pr, rehearsal_url, private
 *   render-rehearsal / render-apply / render-slot   -> write the comment for a finished step
 *   slotted-path    env SLOT, NAME               -> print backend/migrations/<slot>_<name>.sql
 *   fill            env FILE, NS, SLOT, NAME     -> replace the placeholder in a draft, print the count
 * Every plan-* writes COMMENT_FILE (a refusal, or the "waiting for approval" note) and exits 1 on a refusal.
 * Common env: GH_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL, GITHUB_OUTPUT, RUN_URL, COMMENT_FILE.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  pickRehearsal, pickSlot, toolChanges, privateMode, findRehearsal, checkApplyInputs, fillPlaceholder,
  renderRefusal, renderWaiting, renderRehearsal, renderApply, renderSlot, verifyPathFor, slottedPath,
} from './lib/db-migration-gate.mjs';

const env = process.env;
const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

function output(values) {
  const lines = Object.entries(values).map(([k, v]) => `${k}=${String(v ?? '').replace(/[\r\n]/g, ' ')}`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
  for (const l of lines) console.log(`  ${l}`);
}

function comment(body) {
  if (!env.COMMENT_FILE) throw new Error('COMMENT_FILE is not set');
  writeFileSync(env.COMMENT_FILE, body);
}

async function gh(route) {
  const url = `${env.GITHUB_API_URL || 'https://api.github.com'}/repos/${env.GITHUB_REPOSITORY}/${route}`;
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (!r.ok) throw new Error(`GitHub API ${route}: HTTP ${r.status}`);
  return r.json();
}

async function ghAll(route) {
  const all = [];
  for (let page = 1; page <= 30; page += 1) {
    const sep = route.includes('?') ? '&' : '?';
    const batch = await gh(`${route}${sep}per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

/** A file's text at a commit, or null if it is not there. The commit must be fetched already. */
function showAt(commit, file) {
  try {
    return execFileSync('git', ['show', `${commit}:${file}`], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
}

async function loadPr(number) {
  if (!/^\d+$/.test(String(number ?? ''))) throw new Error(`PR number "${number}" is not a number`);
  const pr = await gh(`pulls/${number}`);
  const refusals = [];
  if (pr.head?.repo?.full_name !== env.GITHUB_REPOSITORY) {
    refusals.push(`PR #${number} comes from ${pr.head?.repo?.full_name ?? 'a deleted fork'}, not ${env.GITHUB_REPOSITORY}. ` +
      'Database runs take PRs from this repository\'s own branches only.');
  }
  if (pr.state !== 'open') refusals.push(`PR #${number} is ${pr.state}. Rehearse and take slots on open PRs.`);
  const files = await ghAll(`pulls/${number}/files`);
  return { pr, files, refusals };
}

function refuse(title, refusals) {
  comment(renderRefusal({ title, refusals, runUrl: env.RUN_URL }));
  console.error(`REFUSED: ${title}`);
  for (const r of refusals) console.error(`  - ${r}`);
  process.exit(1);
}

async function planRehearse() {
  const { pr, files, refusals } = await loadPr(env.PR);
  const pick = pickRehearsal(files);
  refusals.push(...pick.refusals);
  if (refusals.length) refuse(`Rehearsal for PR #${env.PR}`, refusals);
  const headSha = pr.head.sha;
  const sql = showAt(headSha, pick.path);
  if (sql === null) refuse(`Rehearsal for PR #${env.PR}`, [`${pick.path} could not be read at ${headSha}.`]);
  const verify = pick.verifyPath ? showAt(headSha, pick.verifyPath) : null;
  const priv = privateMode(sql, verify);
  const tools = toolChanges(files);
  const sum = sha256(sql);
  output({ path: pick.path, verify_path: pick.verifyPath ?? '', sha256: sum, head_sha: headSha, private: priv.length ? '1' : '0' });
  comment(renderWaiting({
    kind: 'Rehearsal (dry run, rolled back)', environment: 'db-rehearse', path: pick.path, sha256: sum,
    verifyPath: pick.verifyPath, priv, tools, runUrl: env.RUN_URL,
    extra: [`PR head: \`${headSha}\``, pick.verifyPath ? null : `No read-back query (add \`${verifyPathFor(pick.path)}\` to see the end state).`].filter(Boolean),
  }));
}

async function planSlot() {
  const { pr, files, refusals } = await loadPr(env.PR);
  const pick = pickSlot(files, pr.user?.login);
  refusals.push(...pick.refusals);
  if (refusals.length) refuse(`Slot for PR #${env.PR}`, refusals);
  const who = `${pr.user.id}+${pr.user.login}@users.noreply.github.com`;
  output({
    ns: pick.ns, name: pick.name, pending_path: pick.pendingPath, head_ref: pr.head.ref, head_sha: pr.head.sha,
    author_login: pr.user.login, author_email: who, purpose: `${pr.title} (PR #${pr.number})`,
  });
  comment(renderWaiting({
    kind: `Slot in ${pick.ns || 'the shared sequence'}`, environment: 'db-rehearse', path: pick.pendingPath,
    tools: toolChanges(files), runUrl: env.RUN_URL,
    extra: [`Reserved for: ${who} (the PR's author, ${pr.user.login})`, `Branch: \`${pr.head.ref}\` at \`${pr.head.sha}\``,
      'Writes one row to steward.migration_slots and one commit to the branch. Touches no other table.'],
  }));
}

async function planApply() {
  const p = env.APPLY_PATH;
  const inputSha = (env.APPLY_SHA256 ?? '').trim();
  const abs = path.join(repoRoot, p ?? '');
  const fileSha = p && !p.includes('..') && existsSync(abs) ? sha256(readFileSync(abs, 'utf8')) : null;
  const refusals = checkApplyInputs({ ref: env.GITHUB_REF, path: p, inputSha, fileSha });
  if (refusals.length) refuse(`Apply of ${p}`, refusals);

  // The PR that added the file: the oldest master commit touching it, then the PR that commit belongs to.
  const commits = await ghAll(`commits?path=${encodeURIComponent(p)}&sha=${env.GITHUB_SHA}`);
  const added = commits.at(-1);
  const prs = added ? await gh(`commits/${added.sha}/pulls`) : [];
  const pr = prs.find((x) => x.merged_at && x.base?.ref === 'master');
  if (!pr) refuse(`Apply of ${p}`, [`No merged PR into master added ${p}, so there is no rehearsal to compare against.`]);
  output({ pr: pr.number });

  const comments = await ghAll(`issues/${pr.number}/comments`);
  const reh = findRehearsal(comments, { path: p, sha256: inputSha });
  if (!reh) {
    refuse(`Apply of ${p}`, [`R2, apply equals rehearsal: PR #${pr.number} has no passing rehearsal comment from this workflow ` +
      `for ${p} with sha256 ${inputSha}. Add the label \`db:rehearse\` to a PR carrying exactly this file first.`]);
  }
  const text = readFileSync(abs, 'utf8');
  const priv = privateMode(text);
  output({ rehearsal_url: reh.url, private: priv.length ? '1' : '0' });
  comment(renderWaiting({
    kind: 'Apply to production', environment: 'db-write', path: p, sha256: inputSha, priv, tools: [], runUrl: env.RUN_URL,
    extra: [`Equal to the [rehearsal](${reh.url}) by sha256, checked by the job.`,
      'After approval: the dry run runs again, and the apply runs only if it passes.'],
  }));
}

function readRaw(name) {
  return existsSync(env[name] ?? '') ? readFileSync(env[name], 'utf8') : '(no output)';
}

const commands = {
  'plan-rehearse': planRehearse,
  'plan-slot': planSlot,
  'plan-apply': planApply,
  'render-rehearsal': async () => {
    const sql = readFileSync(path.join(repoRoot, env.MIGRATION_PATH), 'utf8');
    const verify = env.VERIFY_PATH ? readFileSync(path.join(repoRoot, env.VERIFY_PATH), 'utf8') : null;
    if (sha256(sql) !== env.EXPECTED_SHA256) throw new Error('the rehearsed file is not the planned file (sha256 differs)');
    comment(renderRehearsal({
      path: env.MIGRATION_PATH, sha256: env.EXPECTED_SHA256, verifyPath: env.VERIFY_PATH || null,
      status: Number(env.DRY_STATUS), raw: readRaw('DRY_RAW'), priv: privateMode(sql, verify),
      headSha: env.HEAD_SHA, runId: env.GITHUB_RUN_ID, runUrl: env.RUN_URL,
    }));
  },
  'render-apply': async () => {
    const sql = readFileSync(path.join(repoRoot, env.APPLY_PATH), 'utf8');
    comment(renderApply({
      path: env.APPLY_PATH, sha256: env.APPLY_SHA256, dryStatus: Number(env.DRY_STATUS), dryRaw: readRaw('DRY_RAW'),
      applyStatus: env.APPLY_STATUS === '' ? null : Number(env.APPLY_STATUS), applyRaw: readRaw('APPLY_RAW'),
      priv: privateMode(sql), rehearsalUrl: env.REHEARSAL_URL, runUrl: env.RUN_URL,
    }));
  },
  'render-slot': async () => {
    comment(renderSlot({
      slot: env.SLOT, who: env.AUTHOR_EMAIL, pendingPath: env.PENDING_PATH, finalPath: env.FINAL_PATH,
      replaced: Number(env.REPLACED), otherMentions: (env.OTHER_MENTIONS ?? '').split('\n').filter(Boolean), runUrl: env.RUN_URL,
    }));
  },
  'slotted-path': async () => {
    console.log(slottedPath(env.SLOT, env.NAME));
  },
  fill: async () => {
    const r = fillPlaceholder(readFileSync(env.FILE, 'utf8'), env.NS, env.SLOT, env.NAME);
    writeFileSync(env.FILE, r.text);
    console.log(r.count);
  },
};

const cmd = commands[process.argv[2]];
if (!cmd) {
  console.error(`usage: db-migration-gate.mjs <${Object.keys(commands).join('|')}>`);
  process.exit(2);
}
try {
  await cmd();
} catch (err) {
  console.error(`db-migration-gate ${process.argv[2]}: ${err.message}`);
  process.exit(2);
}
