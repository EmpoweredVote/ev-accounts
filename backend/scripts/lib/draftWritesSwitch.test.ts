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
  it('the real ruling is active', () => { expect(draftWritesFree().ok).toBe(true); });
});
