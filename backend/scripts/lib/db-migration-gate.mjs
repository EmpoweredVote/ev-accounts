/**
 * The pure half of the db-migration workflow (.github/workflows/db-migration.yml): which file a run may touch,
 * which write path it takes, what reaches the PUBLIC comment, and how an apply finds the rehearsal it must equal.
 * No network, no database; db-migration-gate.test.ts covers every rule.
 *
 * Design: docs/superpowers/specs/2026-12-10-db-approval-workflow-design.md, Phase 1, rules R1-R4, and Chris's rule of
 * 2026-12-12: only a write that touches member data waits for him; every other write goes ahead once the checks pass.
 *   R1 one change per run          pickRehearsal / pickSlot refuse zero files or more than one
 *   R2 apply equals rehearsal      rehearsalMarker / findRehearsal: an apply refuses unless a rehearsal comment
 *                                  posted by this workflow recorded a passing dry run of the same path and sha256
 *   R3 one write at a time         the workflow's concurrency group (not here)
 *   R4 nothing private in logs     privateMode / privateLines: a migration naming member data posts counts and
 *                                  pass/fail lines only, and its raw output never reaches the log
 *   route                          routeFor: `member` (environment db-write-member, Chris approves) when the SQL
 *                                  names member data, uses a construct whose reach cannot be read from the text,
 *                                  or the rehearsal measured a read or write of a member or platform table;
 *                                  `public` (environment db-write, no human step) otherwise
 */
import path from 'node:path';
import { MEMBER_DATA_SCHEMAS, MEMBER_DATA_TABLES, memberDataNames } from './member-data.mjs';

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
  /^\s+touched: (none|unknown \(\w+\)|[\w.]+\(seq=\d+ idx=\d+ ins=\d+ upd=\d+ del=\d+\)(, [\w.]+\(seq=\d+ idx=\d+ ins=\d+ upd=\d+ del=\d+\))*)$/,
];
export function privateLines(raw) {
  const kept = String(raw).split('\n').filter((l) => PRIVATE_KEEP.some((re) => re.test(l)));
  return kept.join('\n');
}

/**
 * Schemas that belong to the platform (Supabase), not to this app's public data. A migration that reads or writes a
 * table in one takes the member route: none of them is member data by name, but none is ours to change unseen
 * either. `auth` and `vault` are in MEMBER_DATA_SCHEMAS already.
 */
export const PLATFORM_SCHEMAS = Object.freeze([
  'storage', 'realtime', 'supabase_functions', 'supabase_migrations', 'graphql', 'graphql_public', 'net', 'cron',
  'pgsodium', 'extensions',
]);

/**
 * Constructs whose reach cannot be read from the SQL text, or that change who can read what. Each sends a migration
 * to the member route (Chris approves). Measured 2026-12-12 on the 436 migrations CA_05xx-07xx and CC_03xx-04xx:
 * see the test file for the count. GRANT, REVOKE and CREATE POLICY on a named table are NOT here: they are in most
 * new-table migrations, and when they name member data the member-data check already catches them.
 */
export const ROUTE_CONSTRUCTS = Object.freeze([
  { re: /\bEXECUTE\b(?!\s+(?:ON|FUNCTION|PROCEDURE)\b)/i,
    why: 'dynamic SQL (EXECUTE): the tables it builds a statement for cannot be read from the text' },
  { re: /\b(?:CREATE|ALTER|DROP)\s+(?:ROLE|USER)\b|\bSET\s+(?:LOCAL\s+|SESSION\s+)?ROLE\b|\bSESSION\s+AUTHORIZATION\b/i,
    why: 'creates, changes or assumes a database role' },
  { re: /\bALTER\s+DEFAULT\s+PRIVILEGES\b/i, why: 'changes the privileges every future table gets' },
  { re: /\bALL\s+(?:TABLES|SEQUENCES|FUNCTIONS|ROUTINES)\s+IN\s+SCHEMA\b/i,
    why: 'grants or revokes on every table in a schema, member tables included' },
  { re: /\b(?:DISABLE|NO\s+FORCE)\s+ROW\s+LEVEL\s+SECURITY\b/i, why: 'turns row-level security off' },
  { re: /\bALTER\s+SYSTEM\b|\bCREATE\s+EXTENSION\b|\bCREATE\s+SERVER\b|\bFOREIGN\s+DATA\s+WRAPPER\b|\bdblink\w*\s*\(|\blo_(?:import|export)\b|\bpg_read_(?:binary_)?file\b|\bset_config\s*\(/i,
    why: 'reaches outside ordinary tables (server settings, extensions, files, other databases, session settings)' },
  { re: /\bCOPY\b[^;]*\b(?:TO|FROM)\s+(?:PROGRAM\b|STDOUT\b|STDIN\b|')/, why: 'COPY to or from outside the database' },
]);

/** A platform schema named as a relation (`storage.objects`), after URLs and host names are taken out of the text. */
function platformNames(text) {
  const clean = String(text).replace(/https?:\/\/\S+/g, ' ').replace(/\b[\w-]+(?:\.[\w-]+)*\.(?:co|com|org|io|net|gov|edu|vote|in)\b/g, ' ');
  const out = new Set();
  for (const schema of PLATFORM_SCHEMAS) {
    const re = new RegExp(`(^|[^A-Za-z0-9_$."])"?${schema}"?\\s*\\.\\s*"?[A-Za-z_]`, 'i');
    if (re.test(clean)) out.add(`${schema}.*`);
  }
  return [...out];
}

/**
 * The `touched:` line of `dry-run-migration.mjs --touched`, parsed. Returns null when the output has no such line,
 * 'unknown' when the measurement failed, else [{ schema, table, seq, idx, ins, upd, del }].
 */
export function parseTouched(raw) {
  const line = String(raw ?? '').split('\n').map((l) => l.trim()).filter((l) => l.startsWith('touched: ')).at(-1);
  if (!line) return null;
  const rest = line.slice('touched: '.length);
  if (rest === 'none') return [];
  if (rest.startsWith('unknown')) return 'unknown';
  const out = [];
  for (const m of rest.matchAll(/([\w]+)\.([\w]+)\(seq=(\d+) idx=(\d+) ins=(\d+) upd=(\d+) del=(\d+)\)/g)) {
    out.push({ schema: m[1], table: m[2], seq: +m[3], idx: +m[4], ins: +m[5], upd: +m[6], del: +m[7] });
  }
  return out;
}

/**
 * The write path. `texts` are the migration and its read-back query; `touched` is parseTouched's answer for the
 * rehearsal, or undefined before there is one (the plan reads the text only). Returns { route, reasons }.
 * 🔴 Fails toward `member`: a missing or failed measurement is a reason, never a pass.
 */
export function routeFor({ texts, touched }) {
  const reasons = [];
  const names = privateMode(...texts);
  if (names.length) reasons.push(`names member data: ${names.join(', ')}`);
  for (const t of texts.filter(Boolean)) {
    for (const c of ROUTE_CONSTRUCTS) if (c.re.test(t) && !reasons.includes(c.why)) reasons.push(c.why);
  }
  const plat = [...new Set(texts.filter(Boolean).flatMap(platformNames))];
  if (plat.length) reasons.push(`names a platform schema: ${plat.join(', ')}`);
  if (touched !== undefined) {
    if (touched === null) reasons.push('the rehearsal did not report which tables it touched');
    else if (touched === 'unknown') reasons.push('the rehearsal could not measure which tables it touched');
    else {
      const member = new Set(MEMBER_DATA_TABLES);
      for (const t of touched) {
        const q = `${t.schema}.${t.table}`;
        const what = t.ins + t.upd + t.del > 0 ? 'wrote' : 'read';
        if (member.has(q) || MEMBER_DATA_SCHEMAS.includes(t.schema)) reasons.push(`the rehearsal ${what} member data: ${q}`);
        else if (PLATFORM_SCHEMAS.includes(t.schema)) reasons.push(`the rehearsal ${what} a platform table: ${q}`);
      }
    }
  }
  return { route: reasons.length ? 'member' : 'public', reasons };
}

/**
 * Files that stop a PR from merging on its own. 🔴 The workflow merges with no human review, so the PR may carry
 * nothing but the one migration and its read-back query (and the draft the slot step renamed away). Code, workflow,
 * data or docs changes go through a person, even when the migration beside them is fine.
 */
export function autoMergeBlockers(files, { path: p, verifyPath }) {
  const allowed = new Set([p, verifyPath].filter(Boolean));
  return files.filter((f) => !allowed.has(f.filename) && !(f.status === 'removed' && PENDING_RE.test(f.filename)))
    .map((f) => `${f.filename} (${f.status})`);
}

/** The draft read-back query that travels with a draft: backend/scripts/verify/<CA_|CC_|>PENDING_<name>.verify.sql. */
export function pendingVerifyPathFor(ns, name) {
  return `backend/scripts/verify/${ns ? `${ns}_` : ''}PENDING_${name}.verify.sql`;
}

/** Logins GitHub reports for people who can push here. A PR from anyone else is refused before any secret is used. */
export const TRUSTED_ASSOCIATIONS = Object.freeze(['OWNER', 'MEMBER', 'COLLABORATOR']);

/** The kill switch: `db:pause` on this PR, or on any open issue or PR in the repo, stops every apply and merge. */
export const PAUSE_LABEL = 'db:pause';
export function pausedBy({ prLabels = [], openPaused = [] }) {
  if (prLabels.some((l) => (l.name ?? l) === PAUSE_LABEL)) return 'this PR carries `db:pause`';
  if (openPaused.length) return `\`db:pause\` is on ${openPaused.map((i) => `#${i.number}`).join(', ')}`;
  return null;
}

/**
 * R2: the marker a rehearsal comment carries. Only this workflow's comments (github-actions[bot]) count. `route` is
 * the write path the rehearsal measured; a marker without one (posted before 2026-12-12) reads as `member`.
 */
export function rehearsalMarker({ path: p, sha256, ok, route, headSha, runId }) {
  return `<!-- db-migration:rehearsal path="${p}" sha256="${sha256}" result="${ok ? 'ok' : 'failed'}" ` +
    `route="${route === 'public' ? 'public' : 'member'}" head="${headSha}" run="${runId}" -->`;
}

const MARKER_RE = /<!-- db-migration:rehearsal path="([^"]+)" sha256="([0-9a-f]{64})" result="(ok|failed)"(?: route="(public|member)")? head="([^"]*)" run="([^"]*)" -->/;
export function parseRehearsalMarker(body) {
  const m = MARKER_RE.exec(String(body ?? ''));
  return m ? { path: m[1], sha256: m[2], result: m[3], route: m[4] ?? 'member', headSha: m[5], runId: m[6] } : null;
}

const fromThisWorkflow = (c) => c.user?.login === 'github-actions[bot]' && c.user?.type === 'Bot';

/** Every rehearsal comment on a PR, oldest first: [{ url, createdAt, path, sha256, result, route, headSha, runId }]. */
export function rehearsalHistory(comments) {
  return comments.filter(fromThisWorkflow)
    .map((c) => ({ c, m: parseRehearsalMarker(c.body) }))
    .filter(({ m }) => m)
    .map(({ c, m }) => ({ url: c.html_url, createdAt: c.created_at, body: c.body, ...m }));
}

/**
 * The passing rehearsal an apply (or a review) must equal, or null. Give sha256 to pin the file, headSha to pin the
 * PR head the rehearsal ran at; the newest match wins.
 */
export function findRehearsal(comments, { path: p, sha256, headSha }) {
  const hits = rehearsalHistory(comments).filter((h) => h.path === p && h.result === 'ok'
    && (sha256 === undefined || h.sha256 === sha256) && (headSha === undefined || h.headSha === headSha));
  return hits.length ? hits.at(-1) : null;
}

/** Has this workflow already posted a rehearsal (passing or not) for this PR head? */
export function rehearsedAt(comments, headSha) {
  return rehearsalHistory(comments).some((h) => h.headSha === headSha);
}

/** The apply comments on a PR: [{ path, sha256, result }]. */
const APPLY_RE = /<!-- db-migration:apply path="([^"]+)" sha256="([0-9a-f]{64})" result="(applied|not-applied)" -->/;
export function applyHistory(comments) {
  return comments.filter(fromThisWorkflow).map((c) => APPLY_RE.exec(c.body ?? ''))
    .filter(Boolean).map((m) => ({ path: m[1], sha256: m[2], result: m[3] }));
}

/** The marker of the agent review, so a head is reviewed once. */
export function reviewMarker({ headSha, sha256, result }) {
  return `<!-- db-migration:review head="${headSha}" sha256="${sha256}" result="${result}" -->`;
}
const REVIEW_RE = /<!-- db-migration:review head="([0-9a-f]{40})" sha256="([0-9a-f]{64})" result="(pass|doubt)" -->/;
export function reviewedAt(comments, headSha) {
  return comments.filter(fromThisWorkflow).some((c) => REVIEW_RE.exec(c.body ?? '')?.[1] === headSha);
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

/** A short key for a refusal's text, so an automatic run does not post the same refusal on every push. */
export function refusalKey(title, refusals) {
  let h = 0;
  for (const ch of `${title}\n${refusals.join('\n')}`) h = (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0;
  return h.toString(16);
}
export function alreadyRefused(comments, key) {
  return comments.filter(fromThisWorkflow).some((c) => (c.body ?? '').includes(`<!-- db-migration:refused key="${key}" -->`));
}

export function renderRefusal({ title, refusals, runUrl }) {
  return [
    `<!-- db-migration:refused key="${refusalKey(title, refusals)}" -->`,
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

function routeLines(route, reasons) {
  if (route === 'public') return ['- Write path: **public data** (environment `db-write`, no human step).'];
  return ['- Write path: **member** (environment `db-write-member`; Chris merges and approves the apply), because:',
    ...reasons.map((r) => `  - ${r}`)];
}

export function renderRehearsal({ path: p, sha256, verifyPath, status, raw, priv, route, reasons = [], headSha, runId, runUrl }) {
  const ok = status === 0;
  const out = [
    rehearsalMarker({ path: p, sha256, ok, route, headSha, runId }),
    `### Rehearsal ${ok ? 'passed' : 'FAILED'} — \`${p}\``,
    '',
    `- sha256: \`${sha256}\``,
    `- PR head: \`${headSha}\``,
  ];
  if (verifyPath) out.push(`- Read-back query: \`${verifyPath}\``);
  out.push('- Ran in one transaction that was rolled back. Production is unchanged.');
  if (ok) out.push(...routeLines(route, reasons));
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
  out.push('');
  if (!ok) out.push('Next: fix the migration and push. Every push to this PR rehearses it again.');
  else if (route === 'public') {
    out.push('Next, with no human step: when CI passes, three reviewer agents read the migration and this rehearsal. If all ' +
      'three agree, this PR merges and the migration is applied to production (environment `db-write`). Add the label ' +
      '`db:pause` to this PR, or to any open issue, to stop that.');
  } else {
    out.push('Next: the reviewer agents still read it, but this PR does not merge on its own. Chris merges it, and the apply ' +
      'then waits for his approval on `db-write-member`.');
  }
  out.push('');
  out.push(`[Run](${runUrl})`);
  return capped(out.join('\n'), runUrl);
}

export function renderApply({ path: p, sha256, dryStatus, dryRaw, applyStatus, applyRaw, priv, rehearsalUrl, runUrl, routeRefusal = [] }) {
  const applied = applyStatus === 0;
  const title = dryStatus !== 0 ? 'NOT APPLIED — the dry run failed'
    : routeRefusal.length ? 'NOT APPLIED — the dry run touched member data, and this was the public-data path'
      : applied ? 'APPLIED' : 'APPLY FAILED — rolled back';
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
  if (routeRefusal.length) {
    out.push('');
    out.push('The apply did not run. The dry run just before it measured:');
    for (const r of routeRefusal) out.push(`- ${r}`);
    out.push('Rehearse it again (push to a PR); it will take the member path, which Chris approves.');
  } else if (dryStatus === 0) {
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
    '- 🔴 Pull before your next commit. GitHub starts no CI run for a commit this workflow pushes, so this head has no ' +
      '`ci ok` until the next push, and nothing merges before that. Push your next change (for example the read-back query) to start it.',
  ];
  if (otherMentions.length) {
    out.push('- These files still mention the placeholder; update them yourself:');
    for (const m of otherMentions) out.push(`  - \`${m}\``);
  }
  out.push('');
  out.push('Next: the same run rehearses the renamed file now; its result follows in the next comment.');
  out.push('');
  out.push(`[Run](${runUrl})`);
  return out.join('\n');
}
