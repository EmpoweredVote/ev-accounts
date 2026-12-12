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
    expect(parseRehearsalMarker(`${mark()}\n### Rehearsal passed`)).toEqual({ path: p, sha256: SHA, result: 'ok', headSha: 'h', runId: '1' });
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
    expect(ok).toMatch(/action `apply`/);
    const bad = renderRehearsal({ path: 'backend/migrations/CA_0999_x.sql', sha256: SHA, verifyPath: null, status: 1, raw: 'DRY RUN FAILED', priv: [], headSha: 'h', runId: '1', runUrl: 'u' });
    expect(parseRehearsalMarker(bad)?.result).toBe('failed');
  });

  it('stays under GitHub\'s comment limit', () => {
    const big = renderRehearsal({ path: 'p', sha256: SHA, verifyPath: null, status: 0, raw: 'x'.repeat(100000), priv: [], headSha: 'h', runId: '1', runUrl: 'u' });
    expect(big.length).toBeLessThanOrEqual(COMMENT_CAP);
    expect(parseRehearsalMarker(big)?.result).toBe('ok');
  });
});
