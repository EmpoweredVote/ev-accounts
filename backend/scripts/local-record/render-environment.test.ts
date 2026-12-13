import { describe, expect, it } from 'vitest';
import { checkRenderEnvironment, expectedSummaryPath, jobNodeMajor } from './render-environment.js';

describe('render environment guard', () => {
  it('reads the job Node major from backend/.node-version', () => {
    expect(jobNodeMajor()).toBe('22');
  });
  it('accepts any minor of the job Node major on x64, with the x64 expected summary', () => {
    expect(checkRenderEnvironment(false, '22.23.5', 'x64')).toEqual([
      'render environment: node 22.23.5, x64; compare with data/local-record/monroe-county-in/expected-summary.json',
    ]);
  });
  it('refuses another Node major (the Mac ran Node 26)', () => {
    expect(() => checkRenderEnvironment(false, '26.1.0', 'arm64')).toThrow(/Node 26\.1\.0; the job runs Node 22/);
  });
  it('runs on another Node major only with --any-node, and says so', () => {
    expect(checkRenderEnvironment(true, '26.1.0', 'x64').join('\n')).toMatch(/WARNING: Node 26 is not the job's Node 22/);
  });
  it('points ARM at its own expected summary', () => {
    expect(expectedSummaryPath('arm64')).toBe('data/local-record/monroe-county-in/expected-summary-arm64.json');
    expect(expectedSummaryPath('x64', 'ellettsville-in')).toBe('data/local-record/ellettsville-in/expected-summary.json');
    expect(checkRenderEnvironment(false, '22.1.0', 'x64', 'mccsc-in')[0]).toMatch(/compare with data\/local-record\/mccsc-in\/expected-summary\.json$/);
    expect(checkRenderEnvironment(false, '22.1.0', 'arm64').join('\n')).toMatch(/expected-summary-arm64\.json is the expected summary for arm64/);
  });
});
