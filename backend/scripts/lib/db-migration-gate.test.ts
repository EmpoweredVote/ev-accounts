import { describe, it, expect } from 'vitest';
import {
  pickRehearsal, pickSlot, verifyPathFor, slottedPath, fillPlaceholder, toolChanges, privateMode, privateLines,
  rehearsalMarker, parseRehearsalMarker, findRehearsal, checkApplyInputs, renderRehearsal, renderApply, renderWaiting,
  COMMENT_CAP,
} from './db-migration-gate.mjs';

// Why: .github/workflows/db-migration.yml puts a write login behind these rules (design 2026-12-10, R1-R4). Each rule
// below has a case where it must refuse; the workflow only calls these functions.

const f = (filename: string, status = 'added') => ({ filename, status });
const SHA = 'a'.repeat(64);
const SHA2 = 'b'.repeat(64);

describe('R1 — one change per run', () => {
  it('rehearses exactly one migration, with its read-back query when the PR carries one', () => {
    const r = pickRehearsal([
      f('backend/migrations/CA_0812_fix_terms.sql'),
      f('backend/scripts/verify/CA_0812_fix_terms.verify.sql'),
      f('backend/data/x.json', 'modified'),
    ]);
    expect(r.refusals).toEqual([]);
    expect(r.path).toBe('backend/migrations/CA_0812_fix_terms.sql');
    expect(r.verifyPath).toBe('backend/scripts/verify/CA_0812_fix_terms.verify.sql');
  });

  it('refuses two migrations in one PR', () => {
    const r = pickRehearsal([f('backend/migrations/CA_0812_a.sql'), f('backend/migrations/CA_0813_b.sql')]);
    expect(r.path).toBeNull();
    expect(r.refusals.join(' ')).toMatch(/R1, one change per run: this PR adds or changes 2 migrations/);
  });

  it('refuses a PR with no migration, and points a PENDING draft at db:slot', () => {
    expect(pickRehearsal([f('backend/src/x.ts')]).refusals.join(' ')).toMatch(/adds or changes no migration/);
    expect(pickRehearsal([f('backend/data/local-record/x/CA_PENDING_terms.sql')]).refusals.join(' ')).toMatch(/db:slot/);
  });

  it('refuses an unnumbered file in migrations/', () => {
    expect(pickRehearsal([f('backend/migrations/fix_terms.sql')]).refusals.join(' ')).toMatch(/has no slot number/);
  });

  it('ignores removed files, templates and subdirectories', () => {
    const r = pickRehearsal([
      f('backend/migrations/CA_0001_old.sql', 'removed'),
      f('backend/migrations/_templates/guard.sql'),
      f('backend/migrations/CA_0812_a.sql'),
    ]);
    expect(r.refusals).toEqual([]);
    expect(r.path).toBe('backend/migrations/CA_0812_a.sql');
  });

  it('takes one slot per run, in the author\'s own namespace', () => {
    expect(pickSlot([f('backend/data/local-record/mccsc-in/CA_PENDING_mccsc_terms.sql')], 'chrisandrewsedu'))
      .toEqual({ ns: 'CA', name: 'mccsc_terms', pendingPath: 'backend/data/local-record/mccsc-in/CA_PENDING_mccsc_terms.sql', refusals: [] });
    expect(pickSlot([f('backend/migrations/CC_PENDING_x.sql')], 'EmpoweredChris').refusals).toEqual([]);
    expect(pickSlot([f('backend/migrations/PENDING_x.sql')], 'someone-else').refusals).toEqual([]);
  });

  it('refuses two drafts, none, the wrong namespace, and an unknown author', () => {
    expect(pickSlot([f('backend/a/CA_PENDING_a.sql'), f('backend/b/CA_PENDING_b.sql')], 'chrisandrewsedu').refusals.join(' '))
      .toMatch(/R1, one change per run: this PR adds 2 drafts/);
    expect(pickSlot([f('backend/x.sql')], 'chrisandrewsedu').refusals.join(' ')).toMatch(/adds no draft/);
    expect(pickSlot([f('backend/a/CC_PENDING_a.sql')], 'chrisandrewsedu').refusals.join(' '))
      .toMatch(/asks for CC_, but the PR's author chrisandrewsedu writes CA_/);
    expect(pickSlot([f('backend/a/CA_PENDING_a.sql')], 'stranger').refusals.join(' ')).toMatch(/not in AUTHOR_NAMESPACES/);
  });
});

describe('slot naming', () => {
  it('builds the final path from the steward\'s answer, and refuses anything else', () => {
    expect(slottedPath('CA_0812', 'fix_terms')).toBe('backend/migrations/CA_0812_fix_terms.sql');
    expect(slottedPath('1853', 'x')).toBe('backend/migrations/1853_x.sql');
    expect(() => slottedPath('CA_0812; rm -rf /', 'x')).toThrow();
    expect(() => slottedPath('', 'x')).toThrow();
  });

  it('replaces CA_PENDING wherever it stands alone or prefixes, and nothing else', () => {
    const src = "-- CA_PENDING: terms\nINSERT ... 'CA_PENDING mccsc', 'CA_PENDING_mccsc_terms.sql', 'XCA_PENDING', 'CA_PENDINGX'";
    const r = fillPlaceholder(src, 'CA', 'CA_0812', 'mccsc_terms');
    expect(r.count).toBe(3);
    expect(r.text).toBe("-- CA_0812: terms\nINSERT ... 'CA_0812 mccsc', 'CA_0812_mccsc_terms.sql', 'XCA_PENDING', 'CA_PENDINGX'");
  });

  it('never replaces a bare PENDING for the shared sequence', () => {
    const r = fillPlaceholder("status = 'PENDING' -- PENDING_fix_x", '', '1853', 'fix_x');
    expect(r.count).toBe(1);
    expect(r.text).toBe("status = 'PENDING' -- 1853_fix_x");
  });

  it('puts the read-back query outside migrations/, where the slot checks would read it as a second migration', () => {
    expect(verifyPathFor('backend/migrations/CA_0812_x.sql')).toBe('backend/scripts/verify/CA_0812_x.verify.sql');
  });
});

describe('the approver is told about tool changes', () => {
  it('lists workflow, script and package changes, not verify files or data', () => {
    expect(toolChanges([
      f('.github/workflows/db-migration.yml', 'modified'),
      f('backend/scripts/dry-run-migration.mjs', 'modified'),
      f('backend/scripts/verify/CA_0812_x.verify.sql'),
      f('backend/package-lock.json', 'modified'),
      f('backend/migrations/CA_0812_x.sql'),
    ])).toEqual(['.github/workflows/db-migration.yml', 'backend/scripts/dry-run-migration.mjs', 'backend/package-lock.json']);
  });

  it('says so in the waiting comment', () => {
    const body = renderWaiting({ kind: 'Rehearsal', environment: 'db-rehearse', path: 'p', sha256: SHA, tools: ['.github/workflows/db-migration.yml'], runUrl: 'u' });
    expect(body).toMatch(/This PR changes files that decide what runs with the write login/);
    expect(renderWaiting({ kind: 'Rehearsal', environment: 'db-rehearse', tools: [], runUrl: 'u' })).toMatch(/changes no workflow, script or package file/);
  });
});

describe('R2 — apply equals rehearsal', () => {
  const p = 'backend/migrations/CA_0812_x.sql';
  const bot = { login: 'github-actions[bot]', type: 'Bot' };
  const mark = (over: Record<string, unknown> = {}) => rehearsalMarker({ path: p, sha256: SHA, ok: true, headSha: 'h', runId: '1', ...over });

  it('round-trips the marker', () => {
    expect(parseRehearsalMarker(`${mark({ route: 'public' })}\n### Rehearsal passed`))
      .toEqual({ path: p, sha256: SHA, result: 'ok', route: 'public', headSha: 'h', runId: '1' });
    // A marker posted before routes existed (2026-12-11) reads as member: the stricter path.
    const old = `<!-- db-migration:rehearsal path="${p}" sha256="${SHA}" result="ok" head="h" run="1" -->`;
    expect(parseRehearsalMarker(old)?.route).toBe('member');
  });

  it('finds a passing rehearsal of the same path and sha256 by this workflow', () => {
    const comments = [{ user: bot, body: mark(), html_url: 'u1' }];
    expect(findRehearsal(comments, { path: p, sha256: SHA })?.url).toBe('u1');
  });

  it('refuses a failed rehearsal, another sha256, another path, and a marker a person typed', () => {
    expect(findRehearsal([{ user: bot, body: mark({ ok: false }), html_url: 'u' }], { path: p, sha256: SHA })).toBeNull();
    expect(findRehearsal([{ user: bot, body: mark(), html_url: 'u' }], { path: p, sha256: SHA2 })).toBeNull();
    expect(findRehearsal([{ user: bot, body: mark({ path: 'backend/migrations/CA_0813_y.sql' }), html_url: 'u' }], { path: p, sha256: SHA })).toBeNull();
    expect(findRehearsal([{ user: { login: 'chrisandrewsedu', type: 'User' }, body: mark(), html_url: 'u' }], { path: p, sha256: SHA })).toBeNull();
  });

  it('refuses an apply off master, a bad path, a bad sha256, a missing file, and a file that changed', () => {
    const ok = { ref: 'refs/heads/master', path: p, inputSha: SHA, fileSha: SHA };
    expect(checkApplyInputs(ok)).toEqual([]);
    expect(checkApplyInputs({ ...ok, ref: 'refs/heads/feature' }).join(' ')).toMatch(/only from master/);
    expect(checkApplyInputs({ ...ok, path: 'backend/scripts/x.sql' }).join(' ')).toMatch(/not a \.sql file directly in backend\/migrations/);
    expect(checkApplyInputs({ ...ok, path: 'backend/migrations/../x.sql' }).join(' ')).toMatch(/not a \.sql file/);
    expect(checkApplyInputs({ ...ok, inputSha: 'ABC' }).join(' ')).toMatch(/not 64 lowercase hex/);
    expect(checkApplyInputs({ ...ok, fileSha: null }).join(' ')).toMatch(/does not exist on master/);
    expect(checkApplyInputs({ ...ok, fileSha: SHA2 }).join(' ')).toMatch(/R2, apply equals rehearsal: .* has sha256 b+, not a+/);
  });
});

describe('R4 — nothing private in logs', () => {
  it('turns on for member data in the migration or its read-back query', () => {
    expect(privateMode('UPDATE public.users SET x = 1')).toEqual(['public.users']);
    expect(privateMode('SELECT 1', 'SELECT * FROM app_auth.sessions')).toEqual(['app_auth.*']);
    expect(privateMode('UPDATE essentials.offices SET title = title', null)).toEqual([]);
  });

  // The real output of dry-run-migration.mjs and apply-migration-file.mjs (stand-in database, 2026-12-12), with a
  // NOTICE, a VERIFY table and an error message that quote row values.
  const raw = [
    'DRY RUN OK — migrations/CA_0999_x.sql',
    '  stmt0:UPDATE=1  stmt1:SELECT=1',
    '  NOTICE: CA_0999 post-verify OK: member@example.org',
    '  all assertions inside the migration passed against real data',
    '  VERIFY:',
    "│ (index) │ email                │",
    "│ 0       │ 'member@example.org' │",
    '  read guard: 2 statement(s) plan-checked, 0 EXPLAIN could not take, 0 naming a big table NOT plan-checked; statement_timeout 30s',
    '  ROLLED BACK — prod is unchanged.',
    'DRY RUN FAILED — migrations/CA_0999_x.sql',
    '  duplicate key value violates unique constraint "users_email_key": Key (email)=(member@example.org) already exists.',
    'FAILED — migrations/CA_0999_x.sql',
    '  ROLLED BACK, prod unchanged.',
  ].join('\n');

  it('keeps counts and pass/fail lines, and drops every line that quotes a value', () => {
    const kept = privateLines(raw);
    expect(kept).not.toMatch(/member@example\.org/);
    expect(kept.split('\n')).toEqual([
      'DRY RUN OK — migrations/CA_0999_x.sql',
      '  stmt0:UPDATE=1  stmt1:SELECT=1',
      '  all assertions inside the migration passed against real data',
      '  read guard: 2 statement(s) plan-checked, 0 EXPLAIN could not take, 0 naming a big table NOT plan-checked; statement_timeout 30s',
      '  ROLLED BACK — prod is unchanged.',
      'DRY RUN FAILED — migrations/CA_0999_x.sql',
      'FAILED — migrations/CA_0999_x.sql',
      '  ROLLED BACK, prod unchanged.',
    ]);
  });

  it('a private rehearsal and apply comment carry no value; a public one carries the whole output', () => {
    const base = { path: 'backend/migrations/CA_0999_x.sql', sha256: SHA, verifyPath: null, status: 1, raw, headSha: 'h', runId: '1', runUrl: 'u' };
    const priv = renderRehearsal({ ...base, priv: ['public.users'] });
    expect(priv).not.toMatch(/member@example\.org/);
    expect(priv).toMatch(/R4: this migration names member data \(public\.users\)/);
    expect(priv).toMatch(/error text is withheld/);
    expect(renderRehearsal({ ...base, priv: [] })).toMatch(/member@example\.org/);
    const ap = renderApply({ path: base.path, sha256: SHA, dryStatus: 0, dryRaw: raw, applyStatus: 1, applyRaw: raw, priv: ['public.users'], rehearsalUrl: 'r', runUrl: 'u' });
    expect(ap).not.toMatch(/member@example\.org/);
  });

  it('a rehearsal comment records its result in the marker the apply reads', () => {
    const ok = renderRehearsal({ path: 'backend/migrations/CA_0999_x.sql', sha256: SHA, verifyPath: null, status: 0, raw: 'DRY RUN OK', priv: [], headSha: 'h', runId: '1', runUrl: 'u' });
    expect(parseRehearsalMarker(ok)?.result).toBe('ok');
    expect(parseRehearsalMarker(ok)?.route).toBe('member');
    expect(ok).toMatch(/does not merge on its own/);
    const pub = renderRehearsal({ path: 'backend/migrations/CA_0999_x.sql', sha256: SHA, verifyPath: null, status: 0, raw: 'DRY RUN OK', priv: [], route: 'public', headSha: 'h', runId: '1', runUrl: 'u' });
    expect(parseRehearsalMarker(pub)?.route).toBe('public');
    expect(pub).toMatch(/three reviewer agents/);
    const bad = renderRehearsal({ path: 'backend/migrations/CA_0999_x.sql', sha256: SHA, verifyPath: null, status: 1, raw: 'DRY RUN FAILED', priv: [], headSha: 'h', runId: '1', runUrl: 'u' });
    expect(parseRehearsalMarker(bad)?.result).toBe('failed');
  });

  it('stays under GitHub\'s comment limit', () => {
    const big = renderRehearsal({ path: 'p', sha256: SHA, verifyPath: null, status: 0, raw: 'x'.repeat(100000), priv: [], headSha: 'h', runId: '1', runUrl: 'u' });
    expect(big.length).toBeLessThanOrEqual(COMMENT_CAP);
    expect(parseRehearsalMarker(big)?.result).toBe('ok');
  });
});

// ── 2026-12-12: the write path, the kill switch, auto-merge, refusal dedupe ──────────────────────────────────────

import {
  routeFor, parseTouched, autoMergeBlockers, pausedBy, refusalKey, alreadyRefused, renderRefusal, reviewMarker,
  reviewedAt, rehearsedAt, applyHistory, pendingVerifyPathFor, ROUTE_CONSTRUCTS,
} from './db-migration-gate.mjs';

describe('the write path (routeFor): only member data waits for Chris', () => {
  const touched = (line: string) => parseTouched(`DRY RUN OK — x\n  ${line}\n  ROLLED BACK — prod is unchanged.`);

  it('takes the public path for an ordinary write the rehearsal measured', () => {
    const r = routeFor({ texts: ['UPDATE essentials.offices SET title = $$x$$ WHERE id = 1;'],
      touched: touched('touched: essentials.offices(seq=0 idx=1 ins=0 upd=1 del=0)') });
    expect(r).toEqual({ route: 'public', reasons: [] });
  });

  it('takes the member path when the SQL names member data, comments included', () => {
    expect(routeFor({ texts: ['-- reads public.users for a count\nSELECT 1;'] }).route).toBe('member');
    expect(routeFor({ texts: ['SELECT 1;', 'SELECT count(*) FROM inform.compass_responses;'] }).reasons[0])
      .toMatch(/inform\.compass_responses/);
  });

  // The fence text search cannot be: a name built at run time. The rehearsal's measurement catches it.
  it('takes the member path when the rehearsal MEASURED a member or platform table the text never names', () => {
    const sql = "DO $$ BEGIN PERFORM 1; END $$;";
    expect(routeFor({ texts: [sql], touched: touched('touched: public.users(seq=1 idx=0 ins=0 upd=0 del=0)') }).reasons)
      .toEqual(['the rehearsal read member data: public.users']);
    expect(routeFor({ texts: [sql], touched: touched('touched: auth.users(seq=0 idx=0 ins=0 upd=2 del=0)') }).reasons)
      .toEqual(['the rehearsal wrote member data: auth.users']);
    expect(routeFor({ texts: [sql], touched: touched('touched: storage.objects(seq=0 idx=0 ins=1 upd=0 del=0)') }).reasons)
      .toEqual(['the rehearsal wrote a platform table: storage.objects']);
  });

  it('fails toward member when the measurement is missing or failed', () => {
    expect(routeFor({ texts: ['SELECT 1;'], touched: parseTouched('DRY RUN OK') }).reasons)
      .toEqual(['the rehearsal did not report which tables it touched']);
    expect(routeFor({ texts: ['SELECT 1;'], touched: touched('touched: unknown (42501)') }).route).toBe('member');
    // Before a rehearsal (touched undefined) the text alone decides.
    expect(routeFor({ texts: ['SELECT 1;'] }).route).toBe('public');
  });

  it('sends every construct whose reach the text cannot show to the member path', () => {
    const cases = [
      "DO $$ BEGIN EXECUTE 'DELETE FROM essentials.x'; END $$;",
      'CREATE ROLE ev_new LOGIN;',
      'SET ROLE ev_api;',
      'ALTER DEFAULT PRIVILEGES IN SCHEMA essentials GRANT SELECT ON TABLES TO anon;',
      'GRANT SELECT ON ALL TABLES IN SCHEMA inform TO anon;',
      'ALTER TABLE essentials.x DISABLE ROW LEVEL SECURITY;',
      "SELECT set_config('role', 'postgres', true);",
      'CREATE EXTENSION dblink;',
      "COPY essentials.x TO PROGRAM 'curl -d @- example.org';",
      'UPDATE storage.objects SET name = name;',
    ];
    for (const c of cases) expect(routeFor({ texts: [c] }).route, c).toBe('member');
    expect(ROUTE_CONSTRUCTS.length).toBe(7);
  });

  it('does not route the house style: GRANT/REVOKE/POLICY on a named table, GRANT EXECUTE, trigger functions, storage URLs', () => {
    const cases = [
      'GRANT SELECT ON essentials.x TO anon, authenticated; ALTER TABLE essentials.x ENABLE ROW LEVEL SECURITY;',
      'CREATE POLICY x_read ON essentials.x FOR SELECT USING (true);',
      'REVOKE ALL ON FUNCTION connect.f(int) FROM PUBLIC; GRANT EXECUTE ON FUNCTION connect.f(int) TO ev_api;',
      'CREATE TRIGGER t BEFORE UPDATE ON essentials.x FOR EACH ROW EXECUTE FUNCTION essentials.touch();',
      '-- photo: https://abc.storage.supabase.co/storage/v1/object/public/p.jpg and storage.supabase.co\nSELECT 1;',
    ];
    for (const c of cases) expect(routeFor({ texts: [c] }), c).toEqual({ route: 'public', reasons: [] });
  });
});

describe('parseTouched reads the dry run\'s `touched:` line and nothing else', () => {
  it('parses names and counts', () => {
    expect(parseTouched('  touched: essentials.offices(seq=1 idx=2 ins=3 upd=4 del=5), connect.x(seq=0 idx=0 ins=1 upd=0 del=0)'))
      .toEqual([{ schema: 'essentials', table: 'offices', seq: 1, idx: 2, ins: 3, upd: 4, del: 5 },
        { schema: 'connect', table: 'x', seq: 0, idx: 0, ins: 1, upd: 0, del: 0 }]);
    expect(parseTouched('  touched: none')).toEqual([]);
  });

  it('keeps the line in a private (R4) comment: it holds names and counts, never a value', () => {
    const line = '  touched: essentials.offices(seq=1 idx=0 ins=0 upd=3 del=0)';
    expect(privateLines(`${line}\n  NOTICE: secret value`)).toBe(line);
  });
});

describe('auto-merge takes nothing but the migration and its read-back query', () => {
  const p = 'backend/migrations/CA_0812_x.sql';
  const v = 'backend/scripts/verify/CA_0812_x.verify.sql';
  it('allows the pair, and the draft the slot renamed away', () => {
    expect(autoMergeBlockers([f(p), f(v), f('backend/migrations/CA_PENDING_x.sql', 'removed')], { path: p, verifyPath: v })).toEqual([]);
  });
  it('blocks any other file: code, workflow, data, docs', () => {
    expect(autoMergeBlockers([f(p), f('.github/workflows/db-migration.yml', 'modified'), f('README.md', 'modified')], { path: p, verifyPath: null }))
      .toEqual(['.github/workflows/db-migration.yml (modified)', 'README.md (modified)']);
  });
});

describe('the kill switch', () => {
  it('stops on the PR\'s own label or on any open issue carrying it', () => {
    expect(pausedBy({ prLabels: [{ name: 'db:pause' }] })).toMatch(/this PR/);
    expect(pausedBy({ prLabels: [], openPaused: [{ number: 12 }] })).toMatch(/#12/);
    expect(pausedBy({ prLabels: [{ name: 'needs-chris' }], openPaused: [] })).toBeNull();
  });
});

describe('markers that stop repeats', () => {
  const bot = { login: 'github-actions[bot]', type: 'Bot' };
  it('an automatic refusal is posted once per distinct text', () => {
    const body = renderRefusal({ title: 'T', refusals: ['a'], runUrl: 'u' });
    expect(alreadyRefused([{ user: bot, body }], refusalKey('T', ['a']))).toBe(true);
    expect(alreadyRefused([{ user: bot, body }], refusalKey('T', ['b']))).toBe(false);
    expect(alreadyRefused([{ user: { login: 'x', type: 'User' }, body }], refusalKey('T', ['a']))).toBe(false);
  });
  it('a head is reviewed once, rehearsed once, and an apply is recorded', () => {
    const H = 'c'.repeat(40);
    expect(reviewedAt([{ user: bot, body: reviewMarker({ headSha: H, sha256: SHA, result: 'pass' }) }], H)).toBe(true);
    expect(reviewedAt([{ user: bot, body: reviewMarker({ headSha: H, sha256: SHA, result: 'pass' }) }], 'd'.repeat(40))).toBe(false);
    expect(rehearsedAt([{ user: bot, body: rehearsalMarker({ path: 'p', sha256: SHA, ok: false, headSha: H, runId: '1' }) }], H)).toBe(true);
    const ap = renderApply({ path: 'backend/migrations/CA_1_x.sql', sha256: SHA, dryStatus: 0, dryRaw: '', applyStatus: 0, applyRaw: '', priv: [], rehearsalUrl: 'r', runUrl: 'u' });
    expect(applyHistory([{ user: bot, body: ap }])).toEqual([{ path: 'backend/migrations/CA_1_x.sql', sha256: SHA, result: 'applied' }]);
  });
  it('a public apply the dry run found touching member data is not applied, and says why', () => {
    const ap = renderApply({ path: 'backend/migrations/CA_1_x.sql', sha256: SHA, dryStatus: 0, dryRaw: '', applyStatus: null, applyRaw: '', priv: [], rehearsalUrl: 'r', runUrl: 'u', routeRefusal: ['the rehearsal read member data: public.users'] });
    expect(ap).toMatch(/NOT APPLIED — the dry run touched member data/);
    expect(applyHistory([{ user: bot, body: ap }])[0].result).toBe('not-applied');
  });
  it('names the draft read-back query that travels with a draft', () => {
    expect(pendingVerifyPathFor('CA', 'fix_terms')).toBe('backend/scripts/verify/CA_PENDING_fix_terms.verify.sql');
    expect(pendingVerifyPathFor('', 'fix_terms')).toBe('backend/scripts/verify/PENDING_fix_terms.verify.sql');
  });
});
