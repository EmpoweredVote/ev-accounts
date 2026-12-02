import { describe, it, expect, vi } from 'vitest';
import { checkName, suggestName, officialNameVariants, isOfficialName } from './pseudonymService.js';

vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));

/** A fake database that answers the two queries by looking at their text. */
function fakeDb(opts: { official?: string[]; unavailable?: string[] } = {}) {
  const calls: string[] = [];
  return {
    calls,
    query: vi.fn(async (text: string, params?: unknown[]) => {
      calls.push(text);
      if (text.includes('essentials.politicians')) {
        const variants = (params?.[0] as string[]) ?? [];
        return { rows: variants.some((v) => opts.official?.includes(v)) ? [{ one: 1 }] : [] } as never;
      }
      if (text.includes('behavior.name_is_available')) {
        const n = String(params?.[0]).toLowerCase();
        return { rows: [{ ok: !opts.unavailable?.map((x) => x.toLowerCase()).includes(n) }] } as never;
      }
      throw new Error('unexpected query: ' + text);
    }),
  };
}

describe('officialNameVariants', () => {
  it('turns separators into spaces and drops trailing digits', () => {
    expect(officialNameVariants('Joe_Biden2')).toEqual(['joe biden2', 'joe biden']);
    expect(officialNameVariants('SwiftCedarOtter')).toEqual([]);
  });
});

describe('checkName', () => {
  it('bad shape never touches the database', async () => {
    const db = fakeDb();
    expect(await checkName('abc', db)).toBe('bad_shape');
    expect(db.calls).toEqual([]);
  });
  it('blocked by the rules never touches the database', async () => {
    const db = fakeDb();
    expect(await checkName('admin_ann', db)).toBe('blocked');
    expect(db.calls).toEqual([]);
  });
  it('an official name is blocked, and the answer is the same word as any other block', async () => {
    const db = fakeDb({ official: ['jane doe'] });
    expect(await checkName('Jane_Doe', db)).toBe('blocked');
  });
  it('taken ignores case; a held name looks exactly like a taken one', async () => {
    const db = fakeDb({ unavailable: ['QuietMaple7'] });
    expect(await checkName('quietmaple7', db)).toBe('taken');
    expect(await checkName('QuietMaple8', db)).toBe('available');
  });
  it('isOfficialName with no spaced variant asks nothing', async () => {
    const db = fakeDb();
    expect(await isOfficialName('SwiftCedarOtter', db)).toBe(false);
    expect(db.calls).toEqual([]);
  });
});

describe('suggestName', () => {
  it('skips names that are taken and returns the first free one', async () => {
    const db = fakeDb({ unavailable: ['TakenOneAlpha'] });
    const seq = ['TakenOneAlpha', 'FreeNameBeta'];
    let i = 0;
    expect(await suggestName(db, () => seq[i++]!)).toBe('FreeNameBeta');
  });
  it('gives up after 10 taken draws', async () => {
    const db = fakeDb({ unavailable: ['AlwaysTaken1'] });
    await expect(suggestName(db, () => 'AlwaysTaken1')).rejects.toThrow(/no free name/);
  });
});
