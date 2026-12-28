import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sessionPath, sessionsOnHand } from './sessionDoor.js';

const root = mkdtempSync(join(tmpdir(), 'door-'));
const ds = join(root, 'ds');
beforeAll(() => {
  vi.stubEnv('BILL_SESSIONS_ROOT', root);
  mkdirSync(join(ds, 'ZZ-1', 'ZZ', '2020-2020_Regular', 'bill'), { recursive: true });
  writeFileSync(join(ds, 'ZZ-1', 'ZZ', '2020-2020_Regular', 'bill', 'HB1.json'), '{}');
});
afterAll(() => { vi.unstubAllEnvs(); rmSync(root, { recursive: true, force: true }); });

describe('the door to a bill session', () => {
  it('gives the paths of what is here', () => {
    expect(sessionPath('ZZ-1', ds)).toBe(join(ds, 'ZZ-1'));
    expect(sessionsOnHand('ZZ', ds)).toEqual([join(ds, 'ZZ-1')]);
  });
  it('throws when there is no session and no stored copy, never an empty answer', () => {
    expect(() => sessionPath('ZZ-2', ds)).toThrow(/STOP.*no stored copy/s);
    expect(() => sessionsOnHand('YY', ds)).toThrow(/STOP.*no session of this state/s);
  });
});
