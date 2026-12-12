/**
 * The pure half of scripts/run-lookup.mjs: what a lookup file may contain, and how its results are written into a
 * PR comment. No database here, so every rule is unit-tested (lookup.test.ts).
 *
 * A lookup is a read-only query a cloud session cannot run itself (the sandbox cannot reach Postgres), committed
 * under backend/lookups/ and run by .github/workflows/db-lookup.yml as `ev_ci_read`. The results are posted on the
 * PR, and the repo is PUBLIC, so the comment is published to anyone.
 */
import { splitSqlStatements, bigTablesMentioned } from './big-table-plan-guard.mjs';
import { memberDataNames, MEMBER_DATA_SCHEMAS, MEMBER_DATA_TABLES } from './member-data.mjs';

export const ROW_CAP = 200;
export const MAX_STATEMENTS_PER_FILE = 10;
export const MAX_FILES = 5;
export const CELL_CAP = 300;
/** GitHub refuses a comment over 65,536 characters; stay under it with room for the header and footer. */
export const COMMENT_CAP = 60000;

const READ_WORDS = ['SELECT', 'WITH', 'VALUES', 'TABLE'];

/** The statement with its leading comments and whitespace removed. */
function codeStart(stmt) {
  let s = stmt;
  for (;;) {
    const t = s.replace(/^\s+/, '');
    if (t.startsWith('--')) { const j = t.indexOf('\n'); s = j === -1 ? '' : t.slice(j + 1); continue; }
    if (t.startsWith('/*')) { const j = t.indexOf('*/'); s = j === -1 ? '' : t.slice(j + 2); continue; }
    return t;
  }
}

export function firstWord(stmt) {
  return (codeStart(stmt).match(/^([A-Za-z]+)/)?.[1] ?? '').toUpperCase();
}

/** First line of the statement's code, for a heading. */
export function statementTitle(stmt, max = 120) {
  const line = codeStart(stmt).split('\n')[0].trim();
  return line.length > max ? `${line.slice(0, max)}…` : line;
}

/**
 * Check one lookup file. Returns { statements, refusals }: run only when refusals is empty.
 *
 * Refused, before any connection:
 *   - member data (app_auth, auth, vault, public.users, the compass lens and response tables) named anywhere,
 *     comments and strings included — ev_ci_read cannot read them either, but this says why;
 *   - a statement that is not a plain read (SELECT, WITH, VALUES, TABLE). The transaction is READ ONLY and the
 *     login cannot write anyway; this keeps a lookup to what can be wrapped in the row cap;
 *   - set_config(), which is how a SELECT changes a setting;
 *   - more than MAX_STATEMENTS_PER_FILE statements, or none.
 */
export function checkLookupFile(name, sql) {
  const refusals = [];
  const member = memberDataNames(sql);
  if (member.length) {
    refusals.push(
      `${name} names member data (${member.join(', ')}). This repo is public and lookups post their results on the PR, ` +
      `so a lookup may not touch ${[...MEMBER_DATA_SCHEMAS.map((s) => `${s}.*`), ...MEMBER_DATA_TABLES].join(', ')}. ` +
      '`ev_ci_read` cannot read them either (checked on every run by check-ci-login-readonly.mjs). ' +
      'Member data is read on Chris\'s machine, never in a public log.',
    );
  }
  const statements = splitSqlStatements(sql);
  if (!statements.length) refusals.push(`${name} holds no statement.`);
  if (statements.length > MAX_STATEMENTS_PER_FILE) {
    refusals.push(`${name} holds ${statements.length} statements; the limit is ${MAX_STATEMENTS_PER_FILE} per file.`);
  }
  statements.forEach((stmt, i) => {
    const w = firstWord(stmt);
    if (!READ_WORDS.includes(w)) {
      refusals.push(`${name} statement ${i + 1} starts with ${w || '(nothing)'}; a lookup runs only ${READ_WORDS.join(', ')}.`);
    }
    if (/\bset_config\s*\(/i.test(stmt)) refusals.push(`${name} statement ${i + 1} calls set_config(); a lookup may not change settings.`);
  });
  return { statements, refusals };
}

/** The statement, wrapped so the database returns at most cap + 1 rows (the extra row says "there were more"). */
export function wrapWithCap(stmt, cap = ROW_CAP) {
  // A trailing comment would swallow the closing parenthesis, so end the inner text on a newline.
  return `SELECT * FROM (\n${stmt}\n) AS lookup LIMIT ${cap + 1}`;
}

/** One cell as markdown table text. Truncation is SHOWN, never silent (verification.md: a cut display makes fake duplicates). */
export function formatCell(v) {
  if (v === null || v === undefined) return '∅';
  let s;
  if (v instanceof Date) s = v.toISOString();
  else if (typeof v === 'object') s = JSON.stringify(v);
  else s = String(v);
  if (s.length > CELL_CAP) s = `${s.slice(0, CELL_CAP)}…[+${s.length - CELL_CAP} chars]`;
  return s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ⏎ ');
}

/** `rows` are arrays (pg rowMode 'array'), so two columns with one name both survive. */
export function markdownTable(fields, rows) {
  if (!fields.length) return '_(no columns)_';
  const head = `| ${fields.map(formatCell).join(' | ')} |`;
  const rule = `| ${fields.map(() => '---').join(' | ')} |`;
  const body = rows.map((r) => `| ${fields.map((_, i) => formatCell(r[i])).join(' | ')} |`);
  return [head, rule, ...body].join('\n');
}

/**
 * The comment body. `files` is [{ name, sha256, refusals, statements: [{ title, fields, rows, capped, error, plan }] }].
 * Cut to COMMENT_CAP, and the cut is stated.
 */
export function renderComment({ files, prNumber, headSha, runUrl, login, timeout, cap = COMMENT_CAP }) {
  const out = [];
  out.push('<!-- db-lookup -->');
  out.push(`### Database lookup — PR #${prNumber} at \`${String(headSha).slice(0, 12)}\``);
  out.push('');
  out.push(`Runs as \`${login}\` (read-only login) in a READ ONLY transaction, statement_timeout ${timeout}, ` +
    `at most ${ROW_CAP} rows per statement. [Run log](${runUrl}).`);
  for (const f of files) {
    out.push('');
    out.push(`#### \`${f.name}\``);
    if (f.sha256) out.push(`sha256 \`${f.sha256}\``);
    if (f.refusals?.length) {
      out.push('');
      out.push('**REFUSED — nothing in this file was run.**');
      for (const r of f.refusals) out.push(`- ${r}`);
      continue;
    }
    f.statements.forEach((s, i) => {
      out.push('');
      out.push(`**${i + 1}.** \`${s.title.replace(/`/g, "'")}\``);
      if (s.plan) out.push(`_${s.plan}_`);
      if (s.error) {
        out.push(`**FAILED:** ${s.error}`);
        return;
      }
      const n = s.rows.length;
      out.push(s.capped ? `${n}+ rows — showing the first ${n}; the rest were not read.` : `${n} row${n === 1 ? '' : 's'}`);
      if (n) {
        out.push('');
        out.push(markdownTable(s.fields, s.rows));
      }
    });
  }
  let body = out.join('\n');
  if (body.length > cap) {
    const note = `\n\n**Cut at ${cap} characters** (GitHub's comment limit). The full results are on the run's ` +
      `summary page: [run](${runUrl}).`;
    body = body.slice(0, cap - note.length) + note;
  }
  return body;
}

export { bigTablesMentioned };
