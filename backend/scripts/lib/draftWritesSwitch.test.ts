import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { draftWritesFree } from './draftWritesSwitch.js';

const dir = mkdtempSync(join(tmpdir(), 'switch-'));
const ruling = (status: string) => {
  const p = join(dir, `r-${status}.md`);
  writeFileSync(p, `---\nid: process.draft-writes-free\nstatus: ${status}\n---\n- body\n`);
  return p;
};
afterEach(() => { delete process.env.STAGE5_SWITCH_FILE; });

describe('draftWritesFree (spec 5.3)', () => {
  it('active is on', () => { process.env.STAGE5_SWITCH_FILE = ruling('active'); expect(draftWritesFree().ok).toBe(true); });
  it('replaced is off and says the status', () => {
    process.env.STAGE5_SWITCH_FILE = ruling('replaced');
    const r = draftWritesFree(); expect(r.ok).toBe(false); expect(r.why).toContain('replaced');
  });
  it('a missing file is off and says missing', () => {
    process.env.STAGE5_SWITCH_FILE = join(dir, 'nope.md');
    const r = draftWritesFree(); expect(r.ok).toBe(false); expect(r.why).toContain('missing');
  });
  it('a status line in the body, not the front matter, is off', () => {
    const p = join(dir, 'body.md'); writeFileSync(p, '---\nid: x\n---\nstatus: active\n');
    process.env.STAGE5_SWITCH_FILE = p; expect(draftWritesFree().ok).toBe(false);
  });
  it('a quoted value is off', () => {
    const p = join(dir, 'quoted.md'); writeFileSync(p, '---\nstatus: "active"\n---\n');
    process.env.STAGE5_SWITCH_FILE = p; expect(draftWritesFree().ok).toBe(false);
  });
  it('outside test mode an override is ignored and the real ruling is read', () => {
    const saved = { V: process.env.VITEST, T: process.env.STAGE5_TEST };
    try {
      delete process.env.VITEST; delete process.env.STAGE5_TEST;
      process.env.STAGE5_SWITCH_FILE = ruling('replaced');
      const r = draftWritesFree();
      expect(r.why).toContain('ignored outside test mode');
      expect(r.why).not.toContain('replaced');
      expect(r.why).not.toMatch(/missing|no front matter|not closed|no status line/);
    } finally {
      if (saved.V !== undefined) process.env.VITEST = saved.V;
      if (saved.T !== undefined) process.env.STAGE5_TEST = saved.T;
    }
  });
  it('the real ruling parses and has a status line (any value)', () => {
    const r = draftWritesFree();
    expect(r.why).not.toMatch(/missing|no front matter|not closed|no status line/);
  });
});
