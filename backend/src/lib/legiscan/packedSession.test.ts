import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { zstdCompressSync, zstdDecompressSync } from 'node:zlib';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const root = mkdtempSync(join(tmpdir(), 'packed-'));
const ds = join(root, 'ds');
const LONG = `${'a long folder name '.repeat(8)}é`; // over 100 bytes: tar puts it in a PAX header
// A pack at the place the list gives for KY-1027, with its sum beside it, so the door hands it over as checked.
const line = readFileSync('scripts/legiscan/mac-copies.tsv', 'utf8').split('\n').map((l) => l.split('\t')).find((c) => c.some((x) => x.startsWith('mac-copies/KY/1027/')))!;
const file = join(root, 'research/legiscan-cache/packed-copies', line.find((x) => x.startsWith('mac-copies/'))!);
const MAKE = `
import io, sys, tarfile, json
b = io.BytesIO(); long = sys.argv[2]
bill = lambda i, n: json.dumps({'bill': {'bill_id': i, 'bill_number': n, 'title': 'é', 'session': {'session_id': 1027}}}).encode()
with tarfile.open(fileobj=b, mode='w|', format=tarfile.PAX_FORMAT) as t:
    for n, x in {'KY/2014_Regular/bill/HB1.json': bill(1, 'HB1'), 'KY/2014_Regular/bill/HB2.json': bill(2, 'HB2'), f'KY/2014_Regular/{long}/x.json': b'{"x": 1}', 'KY/2014_Regular/people/7.json': b'{"person": {"people_id": 7}}'}.items():
        i = tarfile.TarInfo(n); i.size = len(x); t.addfile(i, io.BytesIO(x))
open(sys.argv[1], 'wb').write(b.getvalue())`;
const note = (b: Buffer) => writeFileSync(`${file}.sha256`, createHash('sha256').update(b).digest('hex'));
const fresh = async () => { vi.resetModules(); return { p: await import('./packedSession.js'), q: await import('./datasetQuery.js') }; };

beforeEach(() => {
  vi.stubEnv('BILL_SESSIONS_ROOT', root); vi.stubEnv('LEGISCAN_ENV_FILE', '/nonexistent-env');
  mkdirSync(ds, { recursive: true }); mkdirSync(dirname(file), { recursive: true });
  execFileSync('python3', ['-I', '-c', MAKE, file, LONG]); writeFileSync(file, zstdCompressSync(readFileSync(file))); note(readFileSync(file));
});
afterAll(() => { vi.unstubAllEnvs(); rmSync(root, { recursive: true, force: true }); });

describe('a packed bill session', () => {
  it('is read at the paths of its folder, and no folder is made', async () => {
    const { p } = await fresh();
    const [d] = p.sessionDirs('KY-1027', ds);
    expect(d).toBe(join(ds, 'KY-1027'));
    expect(p.list(join(d, 'KY'))).toEqual(['2014_Regular']);
    expect(p.list(join(d, 'KY/2014_Regular/bill'))).toEqual(['HB1.json', 'HB2.json']);
    expect(p.exists(join(d, 'KY/2014_Regular/vote'))).toBe(false);
    expect(p.readText(join(d, 'KY/2014_Regular', LONG, 'x.json'))).toBe('{"x": 1}');
    expect(() => p.readText(join(d, 'KY/none.json'))).toThrow(/no such file/);
    expect(existsSync(d)).toBe(false);
  });
  it('answers datasetQuery', async () => {
    const { q } = await fresh();
    expect(q.datasetQuery(ds, 'getSessionPeople', { id: '1027' }, { all: true }).sessionpeople.people).toEqual([{ people_id: 7 }]);
    expect(Object.keys(q.datasetQuery(ds, 'getMasterListRaw', { id: '1027' }, { all: true }).masterlist)).toEqual(['0', '1', 'session']);
    expect(q.datasetQuery(ds, 'getBill', { id: '2', session_id: '1027' }, { all: true }).bill.title).toBe('é');
  });
  it('a damaged pack throws, never an empty answer', async () => {
    const b = readFileSync(file); b[b.length - 9] ^= 1; writeFileSync(file, b);
    const { p, q } = await fresh();
    const [d] = p.sessionDirs('KY-1027', ds);
    expect(() => p.exists(join(d, 'KY'))).toThrow(/damaged/);
    expect(() => q.datasetQuery(ds, 'getSessionPeople', { id: '1027' }, { all: true })).toThrow(/damaged/);
  });
  it('a pack nobody has checked yet is compared with the list first', async () => {
    rmSync(`${file}.sha256`);
    const { p } = await fresh();
    expect(() => p.sessionDirs('KY-1027', ds)).toThrow(/STOP.*(does not match the list|zstd)/s);
  });
  it('a tar that is cut off or has a damaged header throws', async () => {
    const { p } = await fresh();
    const tar = zstdDecompressSync(readFileSync(file));
    expect(p.untar(tar).files.size).toBe(4);
    expect(() => p.untar(tar.subarray(0, 1536))).toThrow(/tar:/);
    const bad = Buffer.from(tar); bad[3] ^= 1;
    expect(() => p.untar(bad)).toThrow(/damaged header/);
  });
});
