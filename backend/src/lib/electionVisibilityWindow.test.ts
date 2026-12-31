// The window is SQL text, so mocked tests cannot see it. This guards the text itself.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const source = readFileSync(fileURLToPath(new URL('./electionService.ts', import.meta.url)), 'utf8');

describe('ELECTION_VISIBILITY_WINDOW', () => {
  const window = source.match(/const ELECTION_VISIBILITY_WINDOW = `([\s\S]*?)`;/)?.[1] ?? '';

  it('keeps a general election through January 31 of the following year', () => {
    expect(window).toContain("DATE_TRUNC('year', CURRENT_DATE - INTERVAL '31 days')");
  });

  it('is applied by all four election lookups', () => {
    expect(source.match(/\$\{ELECTION_VISIBILITY_WINDOW\}/g)).toHaveLength(4);
  });
});
