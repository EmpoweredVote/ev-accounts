import { execFileSync } from 'node:child_process';
import { zstdDecompressSync } from 'node:zlib';
import AdmZip from 'adm-zip';
import { describe, expect, it } from 'vitest';
import { compactZip, tarHeader } from './compactArchive.js';

function build(files: Record<string, string | Buffer>): Buffer {
  const z = new AdmZip();
  for (const [name, body] of Object.entries(files)) z.addFile(name, Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8'));
  return z.toBuffer();
}

/** The file names in a tar, as the system `tar` (an independent reader, BSD or GNU) lists them. */
function systemTarNames(tar: Buffer): string[] {
  return execFileSync('tar', ['-tf', '-'], { input: tar }).toString().trim().split('\n');
}

/** Every file in a tar, by name, read with a minimal ustar parser. */
function readTar(tar: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let p = 0;
  while (p + 512 <= tar.length && tar[p] !== 0) {
    const field = (o: number, n: number) => tar.toString('utf8', p + o, p + o + n).replace(/\0.*$/s, '');
    const prefix = field(345, 155);
    const name = prefix ? `${prefix}/${field(0, 100)}` : field(0, 100);
    const size = parseInt(field(124, 12), 8);
    out.set(name, tar.subarray(p + 512, p + 512 + size));
    p += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

const longName = `US/${'d'.repeat(60)}/${'e'.repeat(60)}/bill.json`; // 129 bytes: needs the prefix field
const files: Record<string, string | Buffer> = {
  'US/2025-2026_119th_Congress/bill/HB1.json': JSON.stringify({ bill: { bill_id: 1, bill_number: 'HB1' } }),
  'US/2025-2026_119th_Congress/vote/678841.json': JSON.stringify({ roll_call: { roll_call_id: 678841 } }),
  'US/2025-2026_119th_Congress/hash.md5': 'abc',
  'US/exactly512.json': Buffer.alloc(512, 'x'),
  'US/empty.json': '',
  'unicode/ü-é.json': '{"ok":true}',
  [longName]: '{"long":true}',
};

describe('compactZip', () => {
  it('holds every file of the ZIP, same names, same bytes', async () => {
    const c = await compactZip(build(files), 3);
    expect(c.files).toBe(Object.keys(files).length);
    const tar = zstdDecompressSync(c.data);
    expect(tar.length).toBe(c.tarBytes);
    const back = readTar(tar);
    expect([...back.keys()].sort()).toEqual(Object.keys(files).sort());
    for (const [name, body] of Object.entries(files)) expect(back.get(name)!.equals(Buffer.from(body))).toBe(true);
  });

  it('writes a tar the system tar reads, long name included', async () => {
    const tar = zstdDecompressSync((await compactZip(build(files), 3)).data);
    expect(systemTarNames(tar).sort()).toEqual(Object.keys(files).sort());
  });

  it('is smaller than the ZIP for many small JSON files', async () => {
    const many: Record<string, string> = {};
    for (let i = 0; i < 400; i++) many[`US/s/vote/${i}.json`] = JSON.stringify({ roll_call: { roll_call_id: i, votes: [{ people_id: 1, vote_text: 'Yea' }] } });
    const zip = build(many);
    expect((await compactZip(zip)).data.length).toBeLessThan(zip.length / 4);
  });

  it('refuses a ZIP whose file does not match its recorded checksum', async () => {
    const zip = build({ 'a.json': '{"a":1}', 'b.json': '{"b":2}' });
    await expect(compactZip(zip, 3)).resolves.toBeTruthy(); // untampered passes
    const bad = Buffer.from(zip);
    const dir = bad.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    expect(dir).toBeGreaterThan(0);
    bad[dir + 16] ^= 0xff; // the first entry's CRC-32 in the central directory
    expect(bad.equals(zip)).toBe(false); // the tamper is in place
    await expect(compactZip(bad, 3)).rejects.toThrow(/checksum/);
  });
});

describe('tarHeader', () => {
  it('refuses a name no ustar split can hold', () => {
    expect(() => tarHeader('x'.repeat(300), 1)).toThrow(/too long/);
  });
});
