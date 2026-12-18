import { describe, expect, it } from 'vitest';
import { batchPrompt, batchSchema, cliUsageSoFar, splitBatchAnswer } from './cliCall.js';

describe('CLI batch caller', () => {
  it('wraps the one-bill schema in a numbered answers array', () => {
    const s = batchSchema({ type: 'object', required: ['ceremonial'], properties: { ceremonial: { type: 'boolean' } } }) as any;
    expect(s.properties.answers.items.required).toEqual(['n', 'ceremonial']);
    expect(s.properties.answers.items.properties.ceremonial).toEqual({ type: 'boolean' });
  });
  it('numbers the bills from 1', () => {
    const p = batchPrompt(['A', 'B']);
    expect(p).toContain('### Bill 1\nA');
    expect(p).toContain('### Bill 2\nB');
  });
  it('puts answers back in input order and strips n', () => {
    const out = splitBatchAnswer({ answers: [{ n: 2, ceremonial: true }, { n: 1, ceremonial: false }] }, 2);
    expect(out).toEqual(['{"ceremonial":false}', '{"ceremonial":true}']);
  });
  it('fails only the bill the answer left out', () => {
    const out = splitBatchAnswer({ answers: [{ n: 1, ceremonial: false }] }, 2);
    expect(out[0]).toBe('{"ceremonial":false}');
    expect(out[1]).toBeInstanceOf(Error);
  });
  it('takes the only answer for a one-bill batch even when n is the bill number', () => {
    expect(splitBatchAnswer({ answers: [{ n: 7632, ceremonial: false }] }, 1)).toEqual(['{"ceremonial":false}']);
  });
  it('still fails a bill in a larger batch when no answer carries its position', () => {
    const out = splitBatchAnswer({ answers: [{ n: 7632, ceremonial: false }, { n: 4957, ceremonial: true }] }, 2);
    expect(out.every((x) => x instanceof Error)).toBe(true);
  });
  it('tells the model n is the position, not a number from the text', () => {
    expect(batchPrompt(['A'])).toMatch(/position below .*not to any number in its text/s);
  });
  it('fails every bill when there is no answers array', () => {
    expect(splitBatchAnswer({}, 2).every((x) => x instanceof Error)).toBe(true);
  });
});

describe('cliUsageSoFar', () => {
  const zero = { calls: 0, inputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0, listPriceUsd: 0 };
  it('says nothing before the first CLI call', () => {
    expect(cliUsageSoFar(zero)).toBe('');
  });
  it('totals the four token kinds and names each, in millions', () => {
    const u = { calls: 16582, inputTokens: 33_574, cacheReadTokens: 236_041_419, cacheWriteTokens: 62_130_405,
      outputTokens: 56_127_348, listPriceUsd: 42.85 };
    expect(cliUsageSoFar(u)).toBe(
      '; tokens so far 354.3M (cache read 236.0M, cache write 62.1M, output 56.1M, fresh 0.0M) in 16582 calls');
  });
});
