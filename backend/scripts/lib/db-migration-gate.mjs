/**
 * The pure half of the db-migration workflow (.github/workflows/db-migration.yml): which file a run may touch,
 * what the approver is told, what reaches the PUBLIC comment, and how the apply finds the rehearsal it must equal.
 * No network, no database; db-migration-gate.test.ts covers every rule.
 *
 * Design: docs/superpowers/specs/2026-12-10-db-approval-workflow-design.md, Phase 1, rules R1-R4:
 *   R1 one change per run          pickRehearsal / pickSlot refuse zero files or more than one
 *   R2 apply equals rehearsal      rehearsalMarker / findRehearsal: the apply refuses unless a rehearsal comment
 *                                  posted by this workflow recorded a passing dry run of the same path and sha256
 *   R3 one write at a time         the workflow's concurrency group (not here)
 *   R4 nothing private in logs     privateMode / privateLines: a migration naming member data posts counts and
 *                                  pass/fail lines only, and its raw output never reaches the log
 */
import path from 'node:path';
import { memberDataNames } from './member-data.mjs';

export const COMMENT_CAP = 60000;

/** A migration the workflow may rehearse or apply: a .sql file directly in backend/migrations/. */
export const MIGRATION_RE = /^backend\/migrations\/[^/]+\.sql$/;
/** A numbered one (CA_0812_x.sql, CC_0101_x.sql, 1853_x.sql); the same shape scripts/lib/migration-slots.mjs reads. */
export const NUMBERED_RE = /^(?:([A-Za-z][A-Za-z0-9]{0,7})_)?(\d+)_/;
/**
 * A draft waiting for a slot: CA_PENDING_<name>.sql, CC_PENDING_<name>.sql, or PENDING_<name>.sql (the shared
 * sequence), anywhere under backend/ (onboard-jurisdiction keeps it next to the body's SCOUT.md).
 */
export const PENDING_RE = /^backend\/(?:[^/]+\/)*(?:(CA|CC)_)?PENDING_([a-z0-9_]+)\.sql$/;

/**
 * Who may take a slot in which namespace. CLAUDE.md: Chris Andrews -> CA_, Chris Cantrell -> CC_, and never resolve
 * a namespace by the first name. Keyed on the GitHub login of the PR's author, which is not a first name.
 */
export const AUTHOR_NAMESPACES = Object.freeze({
  chrisandrewsedu: 'CA',
  EmpoweredChris: 'CC',
  Kades: 'CC',
});

/** Files a PR can change that alter what runs with the write login. The approver is told when any changed. */
export const TOOL_PATHS = [
  /^\.github\/workflows\//,
  /^backend\/scripts\/(?!verify\/)/,
  /^backend\/package(-lock)?\.json$/,
  /^backend\/\.node-version$/,
];

const LIVE = new Set(['added', 'modified', 'renamed', 'copied', 'changed']);

/** The read-back query a migration may carry, rehearsed with --verify. */
export function verifyPathFor(migrationPath) {
  return `backend/scripts/verify/${path.basename(migrationPath, '.sql')}.verify.sql`;
}

/**
 * R1 for a rehearsal. `files` is the PR's file list ([{ filename, status }], GitHub's pulls/{n}/files shape).
 * Returns { path, verifyPath|null, refusals }.
 */
export function pickRehearsal(files) {
  const live = files.filter((f) => LIVE.has(f.status));
  const migrations = live.filter((f) => MIGRATION_RE.test(f.filename)).map((f) => f.filename);
  const pending = live.filter((f) => PENDING_RE.test(f.filename)).map((f) => f.filename);
  const refusals = [];
  if (!migrations.length) {
    refusals.push(pending.length
      ? `This PR has a draft without a number (${pending.join(', ')}). Take a slot first: add the label \`db:slot\`.`
      : 'This PR adds or changes no migration under backend/migrations/.');
  } else if (migrations.length > 1) {
    refusals.push(`R1, one change per run: this PR adds or changes ${migrations.length} migrations (${migrations.join(', ')}). ` +
      'Rehearse and apply one migration per PR.');
  }
  const unnumbered = migrations.filter((m) => !NUMBERED_RE.test(path.basename(m)));
  if (migrations.length === 1 && unnumbered.length) {
    refusals.push(`${unnumbered[0]} has no slot number. Name it from the allocator (label \`db:slot\` for a *_PENDING_* draft).`);
  }
  const one = migrations.length === 1 ? migrations[0] : null;
  const verifyPath = one && live.some((f) => f.filename === verifyPathFor(one)) ? verifyPathFor(one) : null;
  return { path: one, verifyPath, refusals };
}

/**
 * R1 for a slot, plus the author rule. Returns { ns, name, pendingPath, refusals }; ns '' is the shared sequence.
 */
export function pickSlot(files, authorLogin) {
  const pending = files.filter((f) => LIVE.has(f.status) && PENDING_RE.test(f.filename)).map((f) => f.filename);
  const refusals = [];
  if (!pending.length) {
    refusals.push('This PR adds no draft named CA_PENDING_<name>.sql, CC_PENDING_<name>.sql or PENDING_<name>.sql under backend/.');
    return { ns: null, name: null, pendingPath: null, refusals };
  }
  if (pending.length > 1) {
    refusals.push(`R1, one change per run: this PR adds ${pending.length} drafts (${pending.join(', ')}). One slot per run, one migration per PR.`);
    return { ns: null, name: null, pendingPath: null, refusals };
  }
  const [, prefix, name] = PENDING_RE.exec(pending[0]);
  const ns = prefix ?? '';
  const own = AUTHOR_NAMESPACES[authorLogin];
  if (ns && !own) {
    refusals.push(`The PR's author, ${authorLogin}, is not in AUTHOR_NAMESPACES (backend/scripts/lib/db-migration-gate.mjs), ` +
      `so nothing says ${ns}_ is theirs. Add the login there, or use the shared sequence (PENDING_<name>.sql).`);
  } else if (ns && own !== ns) {
    refusals.push(`The draft asks for ${ns}_, but the PR's author ${authorLogin} writes ${own}_ (CLAUDE.md: Andrews -> CA_, ` +
      `Cantrell -> CC_; decide the author before the number). Rename the draft to ${own}_PENDING_${name}.sql.`);
  }
  return { ns, name, pendingPath: pending[0], refusals };
}

/** The steward's answer for a slot: `CA_0812`, `CC_0101`, or a bare number for the shared sequence. */
export const SLOT_RE = /^(?:(CA|CC)_\d{4,}|\d+)$/;

/** The final path of a draft once its slot is known: backend/migrations/<slot>_<name>.sql. */
export function slottedPath(slot, name) {
  if (!SLOT_RE.test(slot)) throw new Error(`"${slot}" is not a slot the steward prints`);
  return `backend/migrations/${slot}_${name}.sql`;
}

/**
 * The draft's text with its placeholder replaced. Returns { text, count }.
 *   CA_/CC_: every `CA_PENDING` not inside a longer word -> `CA_0812` (so `CA_PENDING_x` -> `CA_0812_x`, and
 *            `source = 'CA_PENDING'` -> `'CA_0812'`, the convention onboard-jurisdiction uses).
 *   shared:  only `PENDING_<name>` -> `<slot>_<name>`. A bare PENDING is an ordinary word (a status value), so it is
 *            never replaced on its own.
 */
export function fillPlaceholder(text, ns, slot, name) {
  if (!SLOT_RE.test(slot)) throw new Error(`"${slot}" is not a slot the steward prints`);
  if (!ns && !name) throw new Error('a shared-sequence draft needs its name to find the placeholder');
  const token = ns ? `${ns}_PENDING` : `PENDING_${name}`;
  const repl = ns ? slot : `${slot}_${name}`;
  const re = new RegExp(`(?<![A-Za-z0-9])${token}(?![A-Za-z0-9])`, 'g');
  let count = 0;
  const out = text.replace(re, () => { count += 1; return repl; });
  return { text: out, count };
}

/** The changed files that alter what runs with the write login. */
export function toolChanges(files) {
  return files.filter((f) => TOOL_PATHS.some((re) => re.test(f.filename))).map((f) => f.filename);
}

/** R4: does this text name member data? Returns the names, empty when it does not. */
export function privateMode(...texts) {
  return [...new Set(texts.filter(Boolean).flatMap((t) => memberDataNames(t)))];
}

/**
 * R4: the lines of the dry-run / apply tools' output that are counts or pass/fail, and nothing else. Error
 * messages, NOTICEs and VERIFY tables can carry row values, so they are dropped, not redacted.
 */
const PRIVATE_KEEP = [
  /^DRY RUN (OK|FAILED) — \S+$/,
  /^\s+(stmt\d+:[A-Z ]+=\d+\s*)+$/,
  /^\s+all assertions inside the migration passed against real data$/,
  /^\s+ROLLED BACK — prod is unchanged\.$/,
  /^\s+read guard( \(verify\))?: [\w ,;()"'.:-]+$/,
  /^REFUSED — \S+$/,
  /^APPLIED — \S+$/,
  /^FAILED — \S+$/,
  /^\s+ROLLED BACK, prod unchanged\.$/,
];
export function privateLines(raw) {
  const kept = String(raw).split('\n').filter((l) => PRIVATE_KEEP.some((re) => re.test(l)));
  return kept.join('\n');
}

/** R2: the marker a rehearsal comment carries. Only this workflow's comments (github-actions[bot]) count. */
export function rehearsalMarker({ path: p, sha256, ok, headSha, runId }) {
  return `<!-- db-migration:rehearsal path="${p}" sha256="${sha256}" result="${ok ? 'ok' : 'failed'}" head="${headSha}" run="${runId}" -->`;
}

const MARKER_RE = /<!-- db-migration:rehearsal path="([^"]+)" sha256="([0-9a-f]{64})" result="(ok|failed)" head="([^"]*)" run="([^"]*)" -->/;
export function parseRehearsalMarker(body) {
  const m = MARKER_RE.exec(String(body ?? ''));
  return m ? { path: m[1], sha256: m[2], result: m[3], headSha: m[4], runId: m[5] } : null;
}

/** The rehearsal comment the apply must equal, or null. `comments` are GitHub issue comments. */
export function findRehearsal(comments, { path: p, sha256 }) {
  const hits = comments
    .filter((c) => c.user?.login === 'github-actions[bot]' && c.user?.type === 'Bot')
    .map((c) => ({ c, m: parseRehearsalMarker(c.body) }))
    .filter(({ m }) => m && m.path === p && m.sha256 === sha256 && m.result === 'ok');
  return hits.length ? { url: hits.at(-1).c.html_url, ...hits.at(-1).m } : null;
}

/** R2 for an apply's inputs, before anything else is looked at. */
export function checkApplyInputs({ ref, path: p, inputSha, fileSha }) {
  const refusals = [];
  if (ref !== 'refs/heads/master') refusals.push(`An apply runs only from master; this run is on ${ref}.`);
  if (!MIGRATION_RE.test(p ?? '')) refusals.push(`"${p}" is not a .sql file directly in backend/migrations/.`);
  if (!/^[0-9a-f]{64}$/.test(inputSha ?? '')) refusals.push('The sha256 input is not 64 lowercase hex characters. Copy it from the rehearsal comment.');
  if (MIGRATION_RE.test(p ?? '') && fileSha === null) refusals.push(`${p} does not exist on master. Merge the PR first.`);
  if (fileSha && /^[0-9a-f]{64}$/.test(inputSha ?? '') && fileSha !== inputSha) {
    refusals.push(`R2, apply equals rehearsal: ${p} on master has sha256 ${fileSha}, not ${inputSha}. ` +
      'The file changed after it was rehearsed. Rehearse it again on a PR, merge, and apply with the new sha256.');
  }
  return refusals;
}

function capped(body, runUrl) {
  if (body.length <= COMMENT_CAP) return body;
  const note = `\n\n**Cut at ${COMMENT_CAP} characters** (GitHub's comment limit). The full output is in the [run log](${runUrl}).`;
  return body.slice(0, COMMENT_CAP - note.length) + note;
}

function fence(text) {
  return ['```', String(text).replace(/```/g, "'''").trimEnd(), '```'].join('\n');
}

export function renderRefusal({ title, refusals, runUrl }) {
  return [
    '<!-- db-migration:refused -->',
    `### ${title} — REFUSED`,
    '',
    'Nothing touched the database.',
    '',
    ...refusals.map((r) => `- ${r}`),
    '',
    `[Run](${runUrl})`,
  ].join('\n');
}

/** Posted when a run reaches its approval gate, so the approver reads the facts on the PR, not in the log. */
export function renderWaiting({ kind, environment, path: p, sha256, verifyPath, priv, tools, runUrl, extra = [] }) {
  const out = [
    `<!-- db-migration:waiting kind="${kind}" -->`,
    `### ${kind} is waiting for approval on \`${environment}\``,
    '',
  ];
  if (p) out.push(`- File: \`${p}\``);
  if (sha256) out.push(`- sha256: \`${sha256}\``);
  if (verifyPath) out.push(`- Read-back query: \`${verifyPath}\``);
  out.push(...extra.map((e) => `- ${e}`));
  if (priv?.length) out.push(`- R4: names member data (${priv.join(', ')}). Only counts and pass/fail lines will be posted; the log gets nothing.`);
  if (tools?.length) {
    out.push('');
    out.push(`🔴 **This PR changes files that decide what runs with the write login.** Read them before approving:`);
    for (const t of tools) out.push(`  - \`${t}\``);
  } else {
    out.push('- This PR changes no workflow, script or package file.');
  }
  out.push('');
  out.push(`Approve or reject: [run](${runUrl}) → **Review deployments**.`);
  return out.join('\n');
}

export function renderRehearsal({ path: p, sha256, verifyPath, status, raw, priv, headSha, runId, runUrl }) {
  const ok = status === 0;
  const out = [
    rehearsalMarker({ path: p, sha256, ok, headSha, runId }),
    `### Rehearsal ${ok ? 'passed' : 'FAILED'} — \`${p}\``,
    '',
    `- sha256: \`${sha256}\``,
    `- PR head: \`${headSha}\``,
  ];
  if (verifyPath) out.push(`- Read-back query: \`${verifyPath}\``);
  out.push('- Ran in one transaction that was rolled back. Production is unchanged.');
  out.push('');
  if (priv?.length) {
    out.push(`R4: this migration names member data (${priv.join(', ')}), so only counts and pass/fail lines are shown, and the ` +
      'run log holds none of the output.');
    out.push('');
    out.push(fence(privateLines(raw) || '(no count or pass/fail line was printed)'));
    if (!ok) out.push('\nThe error text is withheld because it can quote row values. Read it by running the dry run on Chris\'s machine.');
  } else {
    out.push(fence(raw));
  }
  if (ok) {
    out.push('');
    out.push('To apply after this PR merges: Actions → **db migration** → Run workflow on `master`, action `apply`, with');
    out.push(`path \`${p}\` and sha256 \`${sha256}\`.`);
  }
  out.push('');
  out.push(`[Run](${runUrl})`);
  return capped(out.join('\n'), runUrl);
}

export function renderApply({ path: p, sha256, dryStatus, dryRaw, applyStatus, applyRaw, priv, rehearsalUrl, runUrl }) {
  const applied = applyStatus === 0;
  const title = dryStatus !== 0 ? 'NOT APPLIED — the dry run failed' : applied ? 'APPLIED' : 'APPLY FAILED — rolled back';
  const show = (raw) => fence(priv?.length ? (privateLines(raw) || '(no count or pass/fail line was printed)') : raw);
  const out = [
    `<!-- db-migration:apply path="${p}" sha256="${sha256}" result="${dryStatus === 0 && applied ? 'applied' : 'not-applied'}" -->`,
    `### ${title} — \`${p}\``,
    '',
    `- sha256: \`${sha256}\` (equal to the [rehearsal](${rehearsalUrl}))`,
    '',
    '**Dry run, again, just before the apply:**',
    show(dryRaw),
  ];
  if (dryStatus === 0) {
    out.push('');
    out.push('**Apply:**');
    out.push(show(applyRaw));
  }
  if (priv?.length) out.push(`\nR4: names member data (${priv.join(', ')}); only counts and pass/fail lines are shown.`);
  out.push('');
  out.push(`[Run](${runUrl})`);
  return capped(out.join('\n'), runUrl);
}

export function renderSlot({ slot, who, pendingPath, finalPath, replaced, otherMentions, runUrl }) {
  const out = [
    '<!-- db-migration:slot -->',
    `### Reserved \`${slot}\` for ${who}`,
    '',
    `- Renamed \`${pendingPath}\` → \`${finalPath}\` and replaced ${replaced} placeholder(s) inside it, in one commit on this branch.`,
    '- 🔴 Pull before your next commit. A commit pushed by this workflow starts no CI run, so CI runs on your next push.',
  ];
  if (otherMentions.length) {
    out.push('- These files still mention the placeholder; update them yourself:');
    for (const m of otherMentions) out.push(`  - \`${m}\``);
  }
  out.push('');
  out.push('Next: add the label `db:rehearse` to dry-run it.');
  out.push('');
  out.push(`[Run](${runUrl})`);
  return out.join('\n');
}
