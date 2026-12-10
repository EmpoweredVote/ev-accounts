import { describe, it, expect } from 'vitest';
import { sessionStatementTimeoutSql } from './dbSessionTimeout.js';

// Opt-in statement timeout for the shared pool (src/lib/db.ts), for scripts such as scripts/bill-history/* that run
// against prod through it: DB_STATEMENT_TIMEOUT=30s npx tsx scripts/bill-history/<tool>.ts. Unset (the API, every
// Render job) means no SET at all, so nothing changes for them.
describe('sessionStatementTimeoutSql', () => {
  it('returns no SQL when the variable is unset or empty', () => {
    expect(sessionStatementTimeoutSql(undefined)).toBeNull();
    expect(sessionStatementTimeoutSql('')).toBeNull();
  });

  it('builds a session-level SET for a valid value', () => {
    expect(sessionStatementTimeoutSql('30s')).toBe("SET statement_timeout = '30s'");
    expect(sessionStatementTimeoutSql('45000')).toBe("SET statement_timeout = '45000'");
    expect(sessionStatementTimeoutSql('10min')).toBe("SET statement_timeout = '10min'");
  });

  it('throws on anything else, so a typo cannot silently mean "no timeout" or inject SQL', () => {
    expect(() => sessionStatementTimeoutSql('soon')).toThrow(/DB_STATEMENT_TIMEOUT/);
    expect(() => sessionStatementTimeoutSql("1s'; DROP TABLE x; --")).toThrow(/DB_STATEMENT_TIMEOUT/);
  });
});
