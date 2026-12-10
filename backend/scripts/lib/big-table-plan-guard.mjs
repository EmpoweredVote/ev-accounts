/**
 * The plan check and the statement timeout that the migration runners (dry-run-migration.mjs,
 * apply-migration-file.mjs) put in front of every statement they send to production.
 *
 * ── 🔴 WHY THIS EXISTS ────────────────────────────────────────────────────────────────────
 *
 * Run-3 migration CA_0704 (2026-12-10) built a temp table with
 *   `WHERE v.session_id IN (SELECT DISTINCT session_id FROM ca0704_rc)`
 * The planner cannot push a subquery over a temp table into `idx_leg_votes_session`, so it chose
 * a Seq Scan of essentials.legislative_votes. Each of the 4 runs (2 dry runs, a tamper control,
 * the apply) read the whole table: ~22 GB of E.V Backend's daily Disk IO budget (ev-cto 0038).
 * The same statement with a literal `session_id IN ('…', '…')` list plans a Bitmap Index Scan.
 * Both plans are fixtures in __fixtures__/big-table-plan-guard/.
 *
 * WHAT IT DOES. The runners used to send the whole file as ONE multi-statement query. They now
 * split it (splitSqlStatements) and send one statement at a time, inside the same transaction,
 * so the temp tables made by earlier statements exist when a later one is planned. Before each
 * statement EXPLAIN can take, it runs `EXPLAIN (FORMAT JSON, VERBOSE)` — never ANALYZE, which
 * would execute it — inside a SAVEPOINT, and refuses the run if the plan reads a whole big table
 * (planWholeTableReads):
 *   - a Seq Scan on one of BIG_TABLES (parallel or not);
 *   - an Index / Index Only / Bitmap Index Scan with no index condition, or whose condition does
 *     not touch the index's LEADING column. Postgres 17 cannot skip into the middle of a
 *     composite index, so `WHERE bill_id = …` on idx_leg_vote (politician_id, bill_id, …) walks
 *     all 3.4 GB of it (fixture filter-on-non-indexed-column.json).
 *
 * WHAT IT CANNOT SEE — and the statement timeout is the only thing that bounds these:
 *   - DO blocks. EXPLAIN cannot take one. A DO block that names a big table gets a loud
 *     `NOT PLAN-CHECKED` warning; one that names none gets a one-line note.
 *   - Reads hidden inside a function a statement calls (`SELECT essentials.some_fn()` plans as a
 *     Result node), and reads through a view the planner does not inline.
 *   - Statements EXPLAIN rejects (DDL, GRANT, SELECT … INTO, REFRESH MATERIALIZED VIEW, COPY):
 *     run unchecked; one that names a big table gets the loud warning too.
 *
 * THE OVERRIDE. `--allow-big-table-read "<reason>"` runs a refused statement anyway, prints a
 * warning naming the table and the reason, and the run's summary line records it. Use it for a
 * deliberate whole-table read, after reading CLAUDE.md "Never aggregate the big tables".
 *
 * THE TIMEOUT. `--statement-timeout <30s|10min|ms|0>` (default 30s) is a session-level
 * `SET statement_timeout` on the runner's OWN connection. Never ALTER ROLE: Supabase's own
 * internals use the postgres role.
 */

/** The tables CLAUDE.md "Never aggregate the big tables in production" names. Keep the two in step. */
export const BIG_TABLES = Object.freeze([
  'essentials.legislative_votes',
  'transparent_motivations.contributions',
  'treasury.budgets',
  'treasury.budget_categories',
  'treasury.transactions',
]);

export const DEFAULT_STATEMENT_TIMEOUT = '30s';

const IDENT_CHAR = /[A-Za-z0-9_$]/;

/**
 * The statements of a SQL script, split on top-level semicolons. A semicolon inside a string
 * ('…', E'…'), a quoted identifier ("…"), a comment (-- or nested block comments) or a
 * dollar-quoted body ($$…$$, $tag$…$tag$) does not split. Pieces that hold only whitespace and
 * comments are dropped; each piece is trimmed and keeps its own comments.
 */
export function splitSqlStatements(sql) {
  const out = [];
  let start = 0;
  let i = 0;
  const n = sql.length;
  const push = (end) => {
    const piece = sql.slice(start, end).trim();
    if (stripComments(piece).trim()) out.push(piece);
  };
  while (i < n) {
    const ch = sql[i];
    const two = sql.slice(i, i + 2);
    if (two === '--') {
      const j = sql.indexOf('\n', i);
      i = j === -1 ? n : j + 1;
    } else if (two === '/*') {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql.startsWith('/*', i)) { depth += 1; i += 2; } else if (sql.startsWith('*/', i)) { depth -= 1; i += 2; } else i += 1;
      }
    } else if (ch === "'") {
      const escapes = /[Ee]/.test(sql[i - 1] ?? '') && !IDENT_CHAR.test(sql[i - 2] ?? '');
      i += 1;
      while (i < n) {
        if (escapes && sql[i] === '\\') { i += 2; continue; }
        if (sql[i] === "'" && sql[i + 1] === "'") { i += 2; continue; }
        if (sql[i] === "'") { i += 1; break; }
        i += 1;
      }
    } else if (ch === '"') {
      const j = sql.indexOf('"', i + 1);
      i = j === -1 ? n : j + 1;
    } else if (ch === '$' && !IDENT_CHAR.test(sql[i - 1] ?? '')) {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i, i + 64));
      if (m) {
        const j = sql.indexOf(m[0], i + m[0].length);
        i = j === -1 ? n : j + m[0].length;
      } else i += 1;
    } else if (ch === ';') {
      push(i);
      i += 1;
      start = i;
    } else i += 1;
  }
  push(n);
  return out;
}

/** The statement with its comments removed (strings and dollar bodies kept as they are). */
function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

/** The statement with leading comments, whitespace and opening parens removed. */
function head(s) {
  return s.replace(/^(\s|--[^\n]*(\n|$)|\/\*[\s\S]*?\*\/|\()+/, '');
}

/**
 * 'explain' — a statement EXPLAIN can plan; 'do' — a DO block; 'other' — anything else (DDL,
 * GRANT, SET …), which is run without a plan check.
 */
export function statementKind(stmt) {
  const h = head(stmt);
  const word = (h.match(/^([A-Za-z]+)/)?.[1] ?? '').toUpperCase();
  if (word === 'DO') return 'do';
  if (['SELECT', 'WITH', 'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'VALUES', 'TABLE'].includes(word)) return 'explain';
  if (word === 'CREATE') {
    // CREATE [TEMP|UNLOGGED] TABLE … AS <query>, CREATE MATERIALIZED VIEW … AS <query>. A generated column's
    // `AS (expr)` is not a query, so require a query keyword after AS.
    const code = stripComments(h);
    if (/^CREATE\s+(?:(?:GLOBAL|LOCAL)\s+)?(?:(?:TEMP|TEMPORARY|UNLOGGED)\s+)?TABLE\b|^CREATE\s+MATERIALIZED\s+VIEW\b/i.test(code)
      && /\bAS\s*\(?\s*(SELECT|WITH|VALUES|TABLE)\b/i.test(code)) return 'explain';
  }
  return 'other';
}

/** The big tables a statement's code names (schema-qualified, quotes allowed). Comments do not count. */
export function bigTablesMentioned(text) {
  const code = stripComments(text);
  return BIG_TABLES.filter((t) => {
    const [schema, rel] = t.split('.');
    return new RegExp(`(?<![A-Za-z0-9_$])"?${schema}"?\\s*\\.\\s*"?${rel}"?(?![A-Za-z0-9_$])`, 'i').test(code);
  });
}

const isBig = (schema, rel) => BIG_TABLES.includes(`${schema}.${rel}`);

/** True when an Index Cond constrains the index's leading key (the key on the LEFT of an operator). */
function condLedBy(cond, lead) {
  if (!cond || !lead) return false;
  const bare = lead.replace(/"/g, '');
  if (/^[A-Za-z_][A-Za-z0-9_$]*$/.test(bare)) {
    return new RegExp(`\\(\\s*(?:[A-Za-z_][A-Za-z0-9_$]*\\.)?"?${bare}"?\\s*(?:=|<>|<=|>=|<|>|~|!|IS\\b|@|&)`).test(cond);
  }
  return cond.includes(bare); // an expression key, e.g. lower(link)
}

/**
 * Every node of an EXPLAIN (FORMAT JSON, VERBOSE) plan that reads a whole big table. `indexLeads`
 * maps `schema.table|index_name` to the index's leading key (loadIndexLeads). Returns
 * [{ table, node, index?, reason }]; empty means the plan is narrow.
 */
export function planWholeTableReads(planJson, indexLeads) {
  const hits = [];
  const indexHit = (table, node, n) => {
    const index = n['Index Name'];
    const cond = n['Index Cond'];
    if (!cond) { hits.push({ table, node, index, reason: `${node} on ${index} has no index condition: it walks the whole index` }); return; }
    const lead = indexLeads.get(`${table}|${index}`);
    if (!lead) { hits.push({ table, node, index, reason: `cannot look up the leading key of ${index}, so cannot tell whether ${cond} narrows it` }); return; }
    if (!condLedBy(cond, lead)) {
      hits.push({ table, node, index, reason: `${node} on ${index} is led by ${lead}, but its condition ${cond} does not constrain ${lead}: it walks the whole index` });
    }
  };
  const walk = (n, heap) => {
    if (!n || typeof n !== 'object') return;
    const type = n['Node Type'];
    const schema = n.Schema;
    const rel = n['Relation Name'];
    const big = Boolean(schema && rel && isBig(schema, rel));
    const table = big ? `${schema}.${rel}` : null;
    if (big) {
      if (type === 'Seq Scan') hits.push({ table, node: type, reason: `Seq Scan reads all of ${table}` });
      if (type === 'Index Scan' || type === 'Index Only Scan') indexHit(table, type, n);
    }
    if (type === 'Bitmap Index Scan' && heap) indexHit(heap, type, n);
    const nextHeap = type === 'Bitmap Heap Scan' ? table : (type === 'BitmapAnd' || type === 'BitmapOr') ? heap : null;
    for (const child of n.Plans ?? []) walk(child, nextHeap);
  };
  for (const root of Array.isArray(planJson) ? planJson : [planJson]) walk(root.Plan ?? root, null);
  return hits;
}

/** The leading key of every index on the big tables, keyed `schema.table|index_name`. A catalog read only. */
export async function loadIndexLeads(client) {
  const { rows } = await client.query(
    `SELECT n.nspname AS schema, c.relname AS rel, ic.relname AS index, pg_get_indexdef(i.indexrelid, 1, true) AS lead
       FROM pg_index i
       JOIN pg_class c ON c.oid = i.indrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
       JOIN pg_class ic ON ic.oid = i.indexrelid
      WHERE (n.nspname || '.' || c.relname) = ANY ($1::text[])`,
    [[...BIG_TABLES]],
  );
  return new Map(rows.map((r) => [`${r.schema}.${r.rel}|${r.index}`, String(r.lead).replace(/"/g, '')]));
}

/**
 * Pull the guard's own flags out of argv: `--allow-big-table-read <reason>` and
 * `--statement-timeout <value>`. Throws on a missing reason or a malformed value.
 */
export function parseGuardArgs(argv) {
  const rest = [];
  let allowReason = null;
  let statementTimeout = DEFAULT_STATEMENT_TIMEOUT;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--allow-big-table-read') {
      const v = argv[i + 1];
      if (!v || v.startsWith('--') || /\.sql$/i.test(v)) {
        throw new Error('--allow-big-table-read needs a reason in quotes, e.g. --allow-big-table-read "yearly audit, Chris ok 2026-12-10"');
      }
      allowReason = v;
      i += 1;
    } else if (a === '--statement-timeout') {
      const v = argv[i + 1];
      if (!v || !/^\d+(ms|s|min|h)?$/.test(v)) {
        throw new Error('--statement-timeout needs a value like 30s, 10min, 45000 (ms) or 0 (no limit)');
      }
      statementTimeout = v;
      i += 1;
    } else rest.push(a);
  }
  return { allowReason, statementTimeout, rest };
}

/** Session-level, on this connection only. Never ALTER ROLE (Supabase internals run as postgres). */
export async function setStatementTimeout(client, value) {
  if (!/^\d+(ms|s|min|h)?$/.test(value)) throw new Error(`bad statement timeout ${value}`);
  await client.query(`SET statement_timeout = '${value}'`);
}

/** A one-line hint for an error, when the error is a statement timeout; otherwise null. */
export function timeoutHint(err, value) {
  if (err?.code !== '57014') return null;
  return `a statement ran longer than the statement timeout (${value}). Check its plan first (EXPLAIN, never ANALYZE); ` +
    'if a long run is meant, re-run with --statement-timeout 10min (or 0 for none).';
}

const firstLine = (s) => stripComments(s).replace(/\s+/g, ' ').trim().slice(0, 100);

/**
 * Run a script statement by statement on `client`, which the caller has already put inside a
 * transaction. Plan-checks each statement first (see the file header). Throws on a refusal,
 * BEFORE the refused statement runs; the caller's ROLLBACK then undoes everything before it.
 *
 * opts: { indexLeads: Map, allowReason?: string|null, log?: fn, warn?: fn, label?: string }
 * Returns { results, checked, notExplained, unchecked: [...], overridden: [...] }.
 */
export async function runGuardedSql(client, sql, opts) {
  const { indexLeads, allowReason = null, log = console.log, warn = console.warn, label = 'stmt' } = opts;
  const statements = splitSqlStatements(sql);
  const results = [];
  const unchecked = [];
  const overridden = [];
  let checked = 0;
  let notExplained = 0;
  for (let k = 0; k < statements.length; k += 1) {
    const stmt = statements[k];
    const tag = `${label}${k}`;
    const kind = statementKind(stmt);
    const named = bigTablesMentioned(stmt);
    let explained = false;
    if (kind === 'explain') {
      await client.query('SAVEPOINT big_table_plan_guard');
      let planJson = null;
      try {
        const r = await client.query(`EXPLAIN (FORMAT JSON, VERBOSE) ${stmt}`);
        planJson = r.rows[0]['QUERY PLAN'];
        await client.query('RELEASE SAVEPOINT big_table_plan_guard');
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT big_table_plan_guard');
        await client.query('RELEASE SAVEPOINT big_table_plan_guard');
        notExplained += 1;
        log(`  plan ${tag}: EXPLAIN could not take it (${String(err.message).split('\n')[0]}); not plan-checked`);
      }
      if (planJson) {
        explained = true;
        checked += 1;
        const hits = planWholeTableReads(planJson, indexLeads);
        if (hits.length) {
          const why = hits.map((h) => `${h.table}: ${h.reason}`).join('; ');
          if (!allowReason) {
            throw new Error(
              `REFUSED before running ${tag} (${firstLine(stmt)}): its plan reads a whole big table — ${why}. ` +
              'Rewrite it so an index LEADS the filter (a literal session_id/politician_id list, not a subquery over a temp ' +
              'table), or, for a deliberate whole-table read, re-run with --allow-big-table-read "<reason>".',
            );
          }
          overridden.push({ tag, statement: firstLine(stmt), hits });
          warn(`  ⚠ OVERRIDE (--allow-big-table-read "${allowReason}"): ${tag} reads a whole big table — ${why}`);
        } else if (named.length) {
          log(`  plan ${tag}: ok — no whole-table read of ${named.join(', ')}`);
        }
      }
    }
    if (!explained && named.length) {
      unchecked.push({ tag, kind, tables: named, statement: firstLine(stmt) });
      warn(`  ⚠ NOT PLAN-CHECKED: ${tag} is a ${kind === 'do' ? 'DO block' : 'statement EXPLAIN cannot take'} that names ` +
        `${named.join(', ')}. Only the statement_timeout bounds what it reads — EXPLAIN its inner queries by hand.`);
    } else if (kind === 'do') {
      log(`  plan ${tag}: DO block, not plan-checked (names no big table)`);
    }
    results.push(await client.query(stmt));
  }
  return { results, checked, notExplained, unchecked, overridden };
}

/** The guard's summary line for a run's output. */
export function guardSummary(r, statementTimeout, allowReason) {
  return `  read guard: ${r.checked} statement(s) plan-checked, ${r.notExplained} EXPLAIN could not take, ` +
    `${r.unchecked.length} naming a big table NOT plan-checked; statement_timeout ${statementTimeout}` +
    (r.overridden.length ? `; OVERRIDE used on ${r.overridden.length} (--allow-big-table-read "${allowReason}")` : '');
}
