#!/usr/bin/env node
/**
 * db-migration-gate — the steps of .github/workflows/db-migration.yml that hold no database secret: decide what a run
 * is and what it may touch (R1, R2, the write path), merge a reviewed PR, start the apply, and write the PR comments
 * (R4). The rules themselves are in lib/db-migration-gate.mjs, unit-tested; this file gathers facts from git and the
 * GitHub API and acts on them.
 *
 * 🔴 NEVER GIVE THIS SCRIPT A DATABASE URL. It runs in the plan job, in the review job and in the report steps.
 *
 * Subcommands (from backend/; inputs come from the environment so a PR title can never reach a shell):
 *   plan             read the event (GITHUB_EVENT_NAME, GITHUB_EVENT_PATH) and decide the run's mode:
 *                    none | slot | rehearse | review | apply | sweep, with the outputs the later jobs need
 *   check-review     env PR, HEAD_SHA: mode=review if that head is rehearsed, green in CI and not yet reviewed
 *   decide           env PR, HEAD_SHA, MIGRATION_PATH, VERIFY_PATH, EXPECTED_SHA256, ROUTE, ROUTE_REASONS, RESULT_FILE:
 *                    merge and start the apply, or label `needs-chris`; writes the review comment
 *   sweep            start the one oldest piece of missed work (an apply, a review, a rehearsal), if nothing is running
 *   render-rehearsal / render-apply / render-slot   write the comment for a finished step
 *   route            env MIGRATION_PATH, VERIFY_PATH, DRY_RAW: the write path a dry run measured
 *   private          env MIGRATION_PATH, VERIFY_PATH: print 1 if either names member data (R4), else 0
 *   slotted-path     env SLOT, NAME               print backend/migrations/<slot>_<name>.sql
 *   fill             env FILE, NS, SLOT, NAME     replace the placeholder in a draft, print the count
 * A refusal writes COMMENT_FILE and sets mode=none; an automatic run does not repeat a refusal already on the PR.
 * Common env: GH_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL, GITHUB_OUTPUT, RUN_URL, COMMENT_FILE.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { gh, ghAll, graphql } from './lib/github-rest.mjs';
import {
  pickRehearsal, pickSlot, privateMode, findRehearsal, checkApplyInputs, fillPlaceholder, routeFor, parseTouched,
  renderRefusal, renderWaiting, renderRehearsal, renderApply, renderSlot, slottedPath, rehearsedAt, reviewedAt,
  reviewMarker, applyHistory, alreadyRefused, refusalKey, autoMergeBlockers, pausedBy, pendingVerifyPathFor,
  MIGRATION_RE, PENDING_RE, TRUSTED_ASSOCIATIONS, PAUSE_LABEL,
} from './lib/db-migration-gate.mjs';
import { renderReview } from './lib/db-migration-review.mjs';

const env = process.env;
const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const WORKFLOW = 'db-migration.yml';
const NEEDS_CHRIS = 'needs-chris';
/** Merged PRs older than this are never applied by the sweep: before it, migrations were applied from Chris's Mac. */
const SWEEP_SINCE = '2026-12-12T00:00:00Z';

function output(values) {
  const lines = Object.entries(values).map(([k, v]) => `${k}=${String(v ?? '').replace(/[\r\n]/g, ' ')}`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
  for (const l of lines) console.log(`  ${l}`);
}

function comment(body) {
  if (!env.COMMENT_FILE) throw new Error('COMMENT_FILE is not set');
  writeFileSync(env.COMMENT_FILE, body);
}

/** Thrown to stop a subcommand once its outputs are written. Not an error. */
class Done extends Error {}
function none(reason) {
  output({ mode: 'none' });
  console.log(`nothing to do: ${reason}`);
  throw new Done();
}

/** A file's text at a commit, or null if it is not there. Fetches the commit first if it is missing. */
function showAt(commit, file) {
  try {
    execFileSync('git', ['cat-file', '-e', `${commit}^{commit}`], { cwd: repoRoot, stdio: 'ignore' });
  } catch {
    execFileSync('git', ['fetch', '--no-tags', '--depth=1', 'origin', commit], { cwd: repoRoot, stdio: 'ignore' });
  }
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
  if (!TRUSTED_ASSOCIATIONS.includes(pr.author_association)) {
    refusals.push(`PR #${number} was opened by ${pr.user?.login}, whose association with this repository is ` +
      `${pr.author_association}. Database runs take PRs from people who can push here only.`);
  }
  const files = await ghAll(`pulls/${number}/files`);
  return { pr, files, refusals };
}

const touchesMigrations = (files) => files.some((f) => MIGRATION_RE.test(f.filename) || PENDING_RE.test(f.filename));

/** Refuse: write the refusal comment (unless an automatic run already posted this exact one) and stop. */
async function refuse(title, refusals, { pr, auto }) {
  console.error(`REFUSED: ${title}`);
  for (const r of refusals) console.error(`  - ${r}`);
  if (auto && pr && alreadyRefused(await ghAll(`issues/${pr}/comments`), refusalKey(title, refusals))) {
    none('the same refusal is already on the PR');
  }
  comment(renderRefusal({ title, refusals, runUrl: env.RUN_URL }));
  output({ mode: 'none', pr: pr ?? '' });
  throw new Done();
}

async function openPaused() {
  return (await gh(`issues?state=open&labels=${encodeURIComponent(PAUSE_LABEL)}&per_page=20`)) ?? [];
}

/** The newest `ci ok` check on a commit: 'success', another conclusion or status, or null if it has not reported. */
async function ciOk(sha) {
  const r = await gh(`commits/${sha}/check-runs?check_name=${encodeURIComponent('ci ok')}&per_page=20`);
  const runs = (r.check_runs ?? []).filter((c) => c.app?.slug === 'github-actions')
    .sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)));
  if (!runs.length) return null;
  return runs[0].status === 'completed' ? runs[0].conclusion : runs[0].status;
}

// ── plan ────────────────────────────────────────────────────────────────────────────────────────────────────────

async function planRehearse(n, { auto }) {
  const { pr, files, refusals } = await loadPr(n);
  if (auto && !touchesMigrations(files)) none(`PR #${n} adds no migration`);
  if (pr.state !== 'open') refusals.push(`PR #${n} is ${pr.state}. Rehearse open PRs.`);
  const pick = pickRehearsal(files);
  refusals.push(...pick.refusals);
  if (refusals.length) await refuse(`Rehearsal for PR #${n}`, refusals, { pr: n, auto });
  const headSha = pr.head.sha;
  if (auto && rehearsedAt(await ghAll(`issues/${n}/comments`), headSha)) none(`head ${headSha} is already rehearsed`);
  const sql = showAt(headSha, pick.path);
  if (sql === null) await refuse(`Rehearsal for PR #${n}`, [`${pick.path} could not be read at ${headSha}.`], { pr: n, auto });
  const verify = pick.verifyPath ? showAt(headSha, pick.verifyPath) : null;
  output({
    mode: 'rehearse', pr: n, path: pick.path, verify_path: pick.verifyPath ?? '', sha256: sha256(sql), head_sha: headSha,
    private: privateMode(sql, verify).length ? '1' : '0',
  });
}

async function planSlot(n, { auto }) {
  const { pr, files, refusals } = await loadPr(n);
  if (pr.state !== 'open') refusals.push(`PR #${n} is ${pr.state}. Take slots on open PRs.`);
  const pick = pickSlot(files, pr.user?.login);
  refusals.push(...pick.refusals);
  if (refusals.length) await refuse(`Slot for PR #${n}`, refusals, { pr: n, auto });
  const verifyPending = pendingVerifyPathFor(pick.ns, pick.name);
  output({
    mode: 'slot', pr: n, ns: pick.ns, name: pick.name, pending_path: pick.pendingPath,
    verify_pending_path: files.some((f) => f.filename === verifyPending && f.status !== 'removed') ? verifyPending : '',
    head_ref: pr.head.ref, head_sha: pr.head.sha, author_login: pr.user.login,
    author_email: `${pr.user.id}+${pr.user.login}@users.noreply.github.com`, purpose: `${pr.title} (PR #${pr.number})`,
  });
}

/** An automatic event on an open PR: take a slot for a draft, rehearse a numbered migration, or do nothing. */
async function planAuto(n) {
  const live = (await ghAll(`pulls/${n}/files`)).filter((f) => f.status !== 'removed');
  if (live.some((f) => PENDING_RE.test(f.filename))) return planSlot(n, { auto: true });
  if (live.some((f) => MIGRATION_RE.test(f.filename))) return planRehearse(n, { auto: true });
  return none(`PR #${n} adds no migration and no draft`);
}

/** Is this PR head ready for the agent review? Used by `plan` (after CI) and by `check-review` (after a rehearsal). */
async function planReview(n, { headSha }) {
  const { pr, files, refusals } = await loadPr(n);
  if (refusals.length || pr.state !== 'open') none(`PR #${n} is not an open PR from this repository`);
  if (headSha && pr.head.sha !== headSha) none(`PR #${n} moved on to ${pr.head.sha}`);
  const pick = pickRehearsal(files);
  if (pick.refusals.length) none(`PR #${n}: ${pick.refusals[0]}`);
  const comments = await ghAll(`issues/${n}/comments`);
  const reh = findRehearsal(comments, { path: pick.path, headSha: pr.head.sha });
  if (!reh) none(`no passing rehearsal at ${pr.head.sha}`);
  if (reviewedAt(comments, pr.head.sha)) none(`${pr.head.sha} is already reviewed`);
  const ci = await ciOk(pr.head.sha);
  if (ci !== 'success') none(`ci ok on ${pr.head.sha} is ${ci ?? 'not reported'}; the review starts when CI passes`);
  const sql = showAt(pr.head.sha, pick.path);
  const verify = pick.verifyPath ? showAt(pr.head.sha, pick.verifyPath) : null;
  const stat = routeFor({ texts: [sql, verify] });
  const route = reh.route === 'public' && stat.route === 'public' ? 'public' : 'member';
  const reasons = [...stat.reasons, ...(reh.route === 'public' ? [] : ['the rehearsal took the member path'])];
  output({
    mode: 'review', pr: n, path: pick.path, verify_path: pick.verifyPath ?? '', sha256: reh.sha256, head_sha: pr.head.sha,
    route, route_reasons: JSON.stringify(reasons),
  });
}

/**
 * An apply. From a dispatch (`path` and `sha256` given) or from a merged PR (`fromPr`: the path is the PR's one
 * migration and the sha256 its last passing rehearsal). R2 either way; the write path from both the text on master
 * and the rehearsal's measurement, whichever is stricter.
 */
async function planApply({ path: givenPath, sha256: givenSha, fromPr, auto }) {
  // A merged PR is applied from its merge commit; a dispatch from the master commit it ran on.
  const where = fromPr ? (await gh(`pulls/${fromPr}`)).merge_commit_sha : env.GITHUB_SHA;
  let p = givenPath;
  let inputSha = (givenSha ?? '').trim();
  if (fromPr) {
    const pick = pickRehearsal(await ghAll(`pulls/${fromPr}/files`));
    if (pick.refusals.length) none(`merged PR #${fromPr}: ${pick.refusals[0]}`);
    p = pick.path;
    const reh = findRehearsal(await ghAll(`issues/${fromPr}/comments`), { path: p });
    if (!reh) none(`merged PR #${fromPr} has no passing rehearsal of ${p} (applied the old way, or never rehearsed)`);
    inputSha = reh.sha256;
  }
  const master = MIGRATION_RE.test(p ?? '') ? showAt(where, p) : null;
  const fileSha = master !== null ? sha256(master) : null;
  const refusals = checkApplyInputs({ ref: env.GITHUB_REF, path: p, inputSha, fileSha });
  if (refusals.length) await refuse(`Apply of ${p}`, refusals, { pr: fromPr, auto });

  let pr = fromPr;
  if (!pr) {
    // The PR that added the file: the oldest master commit touching it, then the merged PR that commit belongs to.
    const commits = await ghAll(`commits?path=${encodeURIComponent(p)}&sha=${where}`);
    const added = commits.at(-1);
    const prs = added ? await gh(`commits/${added.sha}/pulls`) : [];
    pr = prs.find((x) => x.merged_at && x.base?.ref === 'master')?.number;
    if (!pr) await refuse(`Apply of ${p}`, [`No merged PR into master added ${p}, so there is no rehearsal to compare against.`], { auto });
  }
  const comments = await ghAll(`issues/${pr}/comments`);
  const reh = findRehearsal(comments, { path: p, sha256: inputSha });
  if (!reh) {
    await refuse(`Apply of ${p}`, [`R2, apply equals rehearsal: PR #${pr} has no passing rehearsal comment from this workflow ` +
      `for ${p} with sha256 ${inputSha}. Push the file to a PR so it is rehearsed first.`], { pr, auto });
  }
  const tried = applyHistory(comments).filter((a) => a.path === p && a.sha256 === inputSha);
  if (tried.some((a) => a.result === 'applied')) none(`${p} (${inputSha.slice(0, 12)}) is already applied, see PR #${pr}`);
  if (auto && tried.length) none(`${p} already had an apply attempt that failed; a person decides what next (PR #${pr})`);
  const prData = await gh(`pulls/${pr}`);
  const paused = pausedBy({ prLabels: prData.labels ?? [], openPaused: await openPaused() });
  if (paused) {
    await refuse(`Apply of ${p}`, [`Paused: ${paused}. Nothing was applied. Remove the label; the sweep then starts the apply within the hour.`],
      { pr, auto: true });
  }
  const stat = routeFor({ texts: [master] });
  const route = reh.route === 'public' && stat.route === 'public' ? 'public' : 'member';
  const reasons = [...stat.reasons, ...(reh.route === 'public' ? [] : ['its rehearsal took the member path'])];
  output({
    mode: 'apply', pr, path: p, sha256: inputSha, ref: where, rehearsal_url: reh.url,
    private: privateMode(master).length ? '1' : '0', route,
  });
  if (route === 'member') {
    comment(renderWaiting({
      kind: 'Apply to production (member data)', environment: 'db-write-member', path: p, sha256: inputSha,
      priv: privateMode(master), tools: [], runUrl: env.RUN_URL,
      extra: [`Equal to the [rehearsal](${reh.url}) by sha256, checked by the job.`, ...reasons.map((r) => `Member path: ${r}`),
        'After approval: the dry run runs again, and the apply runs only if it passes.'],
    }));
  }
}

async function plan() {
  const event = env.GITHUB_EVENT_NAME;
  const payload = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
  if (event === 'pull_request_target') {
    const n = payload.pull_request.number;
    const action = payload.action;
    if (action === 'closed') {
      if (!payload.pull_request.merged) none('closed without merging');
      return planApply({ fromPr: n, auto: true });
    }
    if (action === 'labeled') {
      if (payload.label?.name === 'db:rehearse') return planRehearse(n, { auto: false });
      if (payload.label?.name === 'db:slot') return planSlot(n, { auto: false });
      return none(`label ${payload.label?.name} is not this workflow's`);
    }
    if (['opened', 'synchronize', 'reopened'].includes(action)) return planAuto(n);
    return none(`pull_request_target ${action}`);
  }
  if (event === 'workflow_run') {
    const run = payload.workflow_run;
    if (run.event !== 'pull_request' || run.conclusion !== 'success') none(`CI ${run.event} run ended ${run.conclusion}`);
    let n = run.pull_requests?.[0]?.number;
    if (!n) {
      const owner = env.GITHUB_REPOSITORY.split('/')[0];
      n = (await gh(`pulls?state=open&head=${encodeURIComponent(`${owner}:${run.head_branch}`)}`))?.[0]?.number;
    }
    if (!n) none(`no open PR for ${run.head_branch}`);
    return planReview(n, { headSha: run.head_sha });
  }
  if (event === 'workflow_dispatch') {
    const i = payload.inputs ?? {};
    if (i.action === 'rehearse') return planRehearse(i.pr, { auto: false });
    if (i.action === 'slot') return planSlot(i.pr, { auto: false });
    if (i.action === 'review') return planReview(i.pr, {});
    if (i.action === 'apply') return planApply({ path: i.path, sha256: i.sha256, auto: false });
    if (i.action === 'sweep') return output({ mode: 'sweep' });
    return none(`unknown action ${i.action}`);
  }
  if (event === 'schedule') return output({ mode: 'sweep' });
  return none(`event ${event}`);
}

// ── decide (after the review) ─────────────────────────────────────────────────────────────────────────────────

async function dispatch(inputs) {
  await gh(`actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', body: { ref: 'master', inputs } });
}

async function decide() {
  const result = JSON.parse(readFileSync(env.RESULT_FILE, 'utf8'));
  const n = env.PR;
  const head = env.HEAD_SHA;
  const p = env.MIGRATION_PATH;
  const routeReasons = JSON.parse(env.ROUTE_REASONS || '[]');
  const pr = await gh(`pulls/${n}`);
  const files = await ghAll(`pulls/${n}/files`);
  const blockers = [];
  if (!result.vote.pass) blockers.push('the agent review did not pass (see the table)');
  if (env.ROUTE !== 'public') blockers.push(`member data, so Chris merges it and approves the apply: ${routeReasons.join('; ')}`);
  if (pr.head.sha !== head) blockers.push(`the PR moved on to ${pr.head.sha} after the review started`);
  if (pr.state !== 'open') blockers.push(`the PR is ${pr.state}`);
  const extra = autoMergeBlockers(files, { path: p, verifyPath: env.VERIFY_PATH || null });
  if (extra.length) blockers.push(`it changes more than the migration and its read-back query: ${extra.join(', ')}`);
  if ((pr.labels ?? []).some((l) => l.name === NEEDS_CHRIS)) blockers.push(`it carries \`${NEEDS_CHRIS}\``);
  const paused = pausedBy({ prLabels: pr.labels ?? [], openPaused: await openPaused() });
  if (paused) blockers.push(`paused: ${paused}`);
  const ci = await ciOk(head);
  if (ci !== 'success') blockers.push(`ci ok is ${ci ?? 'not reported'}`);

  let next;
  if (!blockers.length) {
    try {
      if (pr.draft) {
        await graphql('mutation($id: ID!) { markPullRequestReadyForReview(input: { pullRequestId: $id }) { pullRequest { isDraft } } }',
          { id: pr.node_id });
      }
      await gh(`pulls/${n}/merge`, { method: 'PUT', body: { merge_method: 'squash', sha: head, commit_title: `${pr.title} (#${n})` } });
      await dispatch({ action: 'apply', path: p, sha256: env.EXPECTED_SHA256 });
      next = `**Merged by this workflow**, and the apply has started (environment \`db-write\`). Its result is posted here. ` +
        `[Runs](${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/workflows/${WORKFLOW})`;
    } catch (err) {
      blockers.push(`merging or starting the apply failed: ${err.message}`);
    }
  }
  if (blockers.length) {
    await gh(`issues/${n}/labels`, { method: 'POST', body: { labels: [NEEDS_CHRIS] } })
      .catch((e) => console.error(`could not add ${NEEDS_CHRIS}: ${e.message}`));
    next = [`**Not merged.** Labelled \`${NEEDS_CHRIS}\` because:`, ...blockers.map((b) => `- ${b}`), '',
      'Every push rehearses and reviews again; remove the label as well once the reason is fixed.'].join('\n');
  }
  comment(renderReview({
    marker: reviewMarker({ headSha: head, sha256: env.EXPECTED_SHA256, result: result.vote.pass ? 'pass' : 'doubt' }),
    path: p, headSha: head, answers: result.answers, vote: result.vote, next, runUrl: env.RUN_URL,
  }));
  output({ merged: blockers.length ? '0' : '1' });
}

// ── sweep ─────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Missed work, one item per sweep, because GitHub keeps one pending run per concurrency group and a second would
 * cancel the first. Order: an apply (a merged PR whose passing rehearsal was never applied), then a review (a green,
 * rehearsed head nobody reviewed), then a rehearsal or a slot (an open PR whose head was never rehearsed).
 */
async function sweep() {
  const paused = await openPaused();
  if (paused.length) none(`paused by ${paused.map((i) => `#${i.number}`).join(', ')}`);
  let busy = 0;
  for (const status of ['in_progress', 'queued', 'waiting', 'pending']) {
    const r = await gh(`actions/workflows/${WORKFLOW}/runs?status=${status}&per_page=20`);
    busy += (r.workflow_runs ?? []).filter((w) => String(w.id) !== String(env.GITHUB_RUN_ID)).length;
  }
  if (busy) none(`${busy} other run(s) of this workflow are in progress or waiting`);

  const merged = (await gh('pulls?state=closed&sort=updated&direction=desc&per_page=50'))
    .filter((x) => x.merged_at && x.merged_at >= SWEEP_SINCE && x.base?.ref === 'master'
      && !(x.labels ?? []).some((l) => l.name === NEEDS_CHRIS))
    .sort((a, b) => a.merged_at.localeCompare(b.merged_at));
  for (const x of merged) {
    const pick = pickRehearsal(await ghAll(`pulls/${x.number}/files`));
    if (pick.refusals.length) continue;
    const comments = await ghAll(`issues/${x.number}/comments`);
    const reh = findRehearsal(comments, { path: pick.path });
    if (!reh || applyHistory(comments).some((a) => a.path === pick.path)) continue;
    console.log(`sweep: apply ${pick.path} from PR #${x.number}`);
    await dispatch({ action: 'apply', path: pick.path, sha256: reh.sha256 });
    return output({ mode: 'none', started: `apply #${x.number}` });
  }

  const open = (await gh('pulls?state=open&sort=updated&direction=asc&per_page=100'))
    .filter((x) => x.head?.repo?.full_name === env.GITHUB_REPOSITORY && TRUSTED_ASSOCIATIONS.includes(x.author_association)
      && !(x.labels ?? []).some((l) => l.name === NEEDS_CHRIS || l.name === PAUSE_LABEL));
  const todo = {};
  for (const x of open) {
    const files = await ghAll(`pulls/${x.number}/files`);
    if (!touchesMigrations(files)) continue;
    const comments = await ghAll(`issues/${x.number}/comments`);
    // A refusal newer than any rehearsal of this head: the PR needs a change, not a retry.
    const bot = comments.filter((c) => c.user?.login === 'github-actions[bot]');
    if (/<!-- db-migration:refused /.test(bot.at(-1)?.body ?? '')) continue;
    const pick = pickRehearsal(files);
    if (!pick.refusals.length) {
      const reh = findRehearsal(comments, { path: pick.path, headSha: x.head.sha });
      if (reh && !todo.review && !reviewedAt(comments, x.head.sha) && (await ciOk(x.head.sha)) === 'success') todo.review = x.number;
      if (!todo.rehearse && !rehearsedAt(comments, x.head.sha)) todo.rehearse = x.number;
    } else if (!todo.slot && !pickSlot(files, x.user?.login).refusals.length) {
      todo.slot = x.number;
    }
  }
  for (const action of ['review', 'rehearse', 'slot']) {
    if (todo[action]) {
      console.log(`sweep: ${action} PR #${todo[action]}`);
      await dispatch({ action, pr: String(todo[action]) });
      return output({ mode: 'none', started: `${action} #${todo[action]}` });
    }
  }
  return none('no missed work');
}

// ── reports ───────────────────────────────────────────────────────────────────────────────────────────────────

function readRaw(name) {
  return existsSync(env[name] ?? '') ? readFileSync(env[name], 'utf8') : '(no output)';
}

/** The write path from the migration's text plus the `touched:` line of the dry run in DRY_RAW. */
function measuredRoute(file = env.MIGRATION_PATH) {
  const sql = readFileSync(path.join(repoRoot, file), 'utf8');
  const verify = env.VERIFY_PATH ? readFileSync(path.join(repoRoot, env.VERIFY_PATH), 'utf8') : null;
  return { sql, verify, ...routeFor({ texts: [sql, verify], touched: parseTouched(readRaw('DRY_RAW')) }) };
}

const commands = {
  plan,
  'check-review': () => planReview(env.PR, { headSha: env.HEAD_SHA }),
  decide,
  sweep,
  route: async () => {
    const r = measuredRoute(env.MIGRATION_PATH);
    output({ route: r.route, route_reasons: JSON.stringify(r.reasons) });
  },
  'render-rehearsal': async () => {
    const r = measuredRoute();
    if (sha256(r.sql) !== env.EXPECTED_SHA256) throw new Error('the rehearsed file is not the planned file (sha256 differs)');
    comment(renderRehearsal({
      path: env.MIGRATION_PATH, sha256: env.EXPECTED_SHA256, verifyPath: env.VERIFY_PATH || null,
      status: Number(env.DRY_STATUS), raw: readRaw('DRY_RAW'), priv: privateMode(r.sql, r.verify),
      route: r.route, reasons: r.reasons, headSha: env.HEAD_SHA, runId: env.GITHUB_RUN_ID, runUrl: env.RUN_URL,
    }));
  },
  'render-apply': async () => {
    const sql = readFileSync(path.join(repoRoot, env.APPLY_PATH), 'utf8');
    comment(renderApply({
      path: env.APPLY_PATH, sha256: env.APPLY_SHA256, dryStatus: Number(env.DRY_STATUS), dryRaw: readRaw('DRY_RAW'),
      applyStatus: env.APPLY_STATUS === '' ? null : Number(env.APPLY_STATUS), applyRaw: readRaw('APPLY_RAW'),
      priv: privateMode(sql), rehearsalUrl: env.REHEARSAL_URL, runUrl: env.RUN_URL,
      routeRefusal: JSON.parse(env.ROUTE_REFUSAL || '[]'),
    }));
  },
  'render-slot': async () => {
    comment(renderSlot({
      slot: env.SLOT, who: env.AUTHOR_EMAIL, pendingPath: env.PENDING_PATH, finalPath: env.FINAL_PATH,
      replaced: Number(env.REPLACED), otherMentions: (env.OTHER_MENTIONS ?? '').split('\n').filter(Boolean), runUrl: env.RUN_URL,
    }));
  },
  private: async () => {
    const texts = [env.MIGRATION_PATH, env.VERIFY_PATH].filter(Boolean).map((f) => readFileSync(path.join(repoRoot, f), 'utf8'));
    console.log(privateMode(...texts).length ? '1' : '0');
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
  if (!(err instanceof Done)) {
    console.error(`db-migration-gate ${process.argv[2]}: ${err.message}`);
    process.exit(2);
  }
}
