import { describe, expect, it } from 'vitest';
import { flagValue } from './cliArgs.js';

describe('flagValue', () => {
  it('reads a flag given once, and undefined when absent', () => {
    expect(flagValue(['--state', 'OH', '--prior-rollback', 'a.jsonl,b.jsonl'], '--prior-rollback')).toBe('a.jsonl,b.jsonl');
    expect(flagValue(['--state', 'OH'], '--prior-rollback')).toBeUndefined();
  });
  it('refuses a flag given twice (a repeated --prior-rollback read only the first file, ND 1848 dry run 2026-12-07)', () => {
    expect(() => flagValue(['--prior-rollback', 'a.jsonl', '--prior-rollback', 'b.jsonl'], '--prior-rollback')).toThrow(/given twice/);
  });
  it('refuses a flag with no value', () => {
    expect(() => flagValue(['--state'], '--state')).toThrow(/no value/);
    expect(() => flagValue(['--out', '--apply'], '--out')).toThrow(/no value/);
  });
});
