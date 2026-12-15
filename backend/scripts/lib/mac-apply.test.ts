import { describe, it, expect } from 'vitest';
import { textGate, measuredGate } from './mac-apply.mjs';

const publicSql = `UPDATE essentials.office_terms SET term_start = DATE '2025-01-07' WHERE id = '00000000-0000-0000-0000-000000000000';`;
const touchedPublic = 'DRY RUN OK\n  touched: essentials.office_terms(seq=0 idx=1 ins=0 upd=1 del=0)';

describe('mac apply gate: public data goes through', () => {
  it('passes a public migration on text and on the measured tables', () => {
    expect(textGate({ sql: publicSql, verify: null })).toEqual({ ok: true, reasons: [] });
    expect(measuredGate({ sql: publicSql, verify: null, dryStatus: 0, dryOutput: touchedPublic }).ok).toBe(true);
  });
});

describe('mac apply gate: member data and doubt are refused', () => {
  it('refuses a migration that names a member-data schema', () => {
    const r = textGate({ sql: 'UPDATE app_auth.users SET email = NULL;', verify: null });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/member data/);
  });

  it('refuses when the read-back query names member data, even if the migration does not', () => {
    expect(textGate({ sql: publicSql, verify: 'SELECT count(*) FROM app_auth.users;' }).ok).toBe(false);
  });

  it('refuses when the dry run touched a member-data table the text never named', () => {
    const out = 'DRY RUN OK\n  touched: app_auth.users(seq=1 idx=0 ins=0 upd=0 del=0)';
    const r = measuredGate({ sql: publicSql, verify: null, dryStatus: 0, dryOutput: out });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/member data: app_auth\.users/);
  });

  it('refuses when the dry run did not report which tables it touched', () => {
    expect(measuredGate({ sql: publicSql, verify: null, dryStatus: 0, dryOutput: 'DRY RUN OK' }).ok).toBe(false);
  });

  it('refuses when the measurement failed', () => {
    expect(measuredGate({ sql: publicSql, verify: null, dryStatus: 0, dryOutput: '  touched: unknown (42501)' }).ok).toBe(false);
  });

  it('refuses when the dry run failed', () => {
    const r = measuredGate({ sql: publicSql, verify: null, dryStatus: 1, dryOutput: touchedPublic });
    expect(r.ok).toBe(false);
    expect(r.reasons[0]).toMatch(/dry run failed/);
  });
});
