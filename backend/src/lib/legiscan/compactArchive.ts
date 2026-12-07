/**
 * compactArchive.ts — repack a LegiScan dataset ZIP as a zstd-compressed tar, for datasets too big to store as a ZIP.
 *
 * 🔴 WHY: Supabase Storage applies a project-wide upload limit (50 MB) on top of each bucket's own limit. On
 * 2026-12-06 it refused the US 119th Congress ZIP (session 2199, ≥ 63.5 MiB; LegiScan's dataset_size was
 * 66,536,558 bytes on 2026-10-25) with a 413, so no federal copy was ever kept. LegiScan's ZIP compresses each of
 * its ~21,000 small JSON files on its own; zstd over all of them together shrank the same data to 6.7 MiB.
 * The limit stays where it is: raising it would also widen every bucket that has no limit of its own.
 *
 * The tar holds the ZIP's files unchanged, same names, same bytes: unpacking it gives exactly what unpacking the ZIP
 * gives. Every file is checked against the CRC-32 and size the ZIP records for it, and the compressed result is
 * decompressed again and compared with what went in, before anything is uploaded.
 *
 * Readers: `.planning/research/legiscan-cache/fetch.py` (`<hash>.tar.zst` when `<hash>.zip` is absent). Unpack by
 * hand with `zstd -d -c <hash>.tar.zst | tar -x`, or Python 3.14+ `tarfile.open(path, 'r:zst')`.
 */
import { once } from 'node:events';
import { constants, crc32, createZstdCompress, createZstdDecompress } from 'node:zlib';
import { LightZip } from '../federal/lightZip.js';

/** ZIPs above this are repacked; under the 50 MB (47.7 MiB) project limit with room to spare. */
export const COMPACT_ABOVE_BYTES = 45 * 1_048_576;

const BLOCK = 512;

function octal(value: number, width: number): string {
  const s = value.toString(8);
  if (s.length > width - 1) throw new Error(`tar: ${value} does not fit a ${width}-byte field`);
  return s.padStart(width - 1, '0') + '\0';
}

/** A POSIX ustar header for one regular file. Long names go in the 155-byte prefix field, split at a '/'. */
export function tarHeader(name: string, size: number): Buffer {
  const h = Buffer.alloc(BLOCK);
  let base = name;
  let prefix = '';
  if (Buffer.byteLength(name) > 100) {
    const cut = [...name.matchAll(/\//g)].map((m) => m.index!)
      .find((i) => Buffer.byteLength(name.slice(0, i)) <= 155 && Buffer.byteLength(name.slice(i + 1)) <= 100);
    if (cut === undefined) throw new Error(`tar: name too long for ustar: ${name.slice(0, 80)}…`);
    prefix = name.slice(0, cut);
    base = name.slice(cut + 1);
  }
  h.write(base, 0, 100, 'utf8');
  h.write(octal(0o644, 8), 100, 'ascii'); // mode
  h.write(octal(0, 8), 108, 'ascii'); // uid
  h.write(octal(0, 8), 116, 'ascii'); // gid
  h.write(octal(size, 12), 124, 'ascii');
  h.write(octal(0, 12), 136, 'ascii'); // mtime: fixed, so the same ZIP always gives the same bytes
  h.write('        ', 148, 'ascii'); // checksum placeholder: eight spaces while summing
  h.write('0', 156, 'ascii'); // regular file
  h.write('ustar\0', 257, 'ascii');
  h.write('00', 263, 'ascii');
  h.write(prefix, 345, 155, 'utf8');
  let sum = 0;
  for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 'ascii');
  return h;
}

export interface CompactResult {
  data: Buffer;
  files: number;
  /** Size of the uncompressed tar. */
  tarBytes: number;
}

/**
 * Repack a ZIP as tar.zst. Throws when a file does not match the ZIP's own CRC-32 or size, or when the compressed
 * output does not decompress back to exactly the tar that went in.
 */
export async function compactZip(zipBytes: Buffer, level = 19): Promise<CompactResult> {
  const zip = new LightZip(zipBytes);
  const comp = createZstdCompress({ params: { [constants.ZSTD_c_compressionLevel]: level } });
  const out: Buffer[] = [];
  comp.on('data', (c: Buffer) => out.push(c));
  const ended = new Promise<void>((resolve, reject) => { comp.on('end', resolve); comp.on('error', reject); });

  let tarCrc = 0;
  let tarBytes = 0;
  const write = async (chunk: Buffer) => {
    tarCrc = crc32(chunk, tarCrc);
    tarBytes += chunk.length;
    if (!comp.write(chunk)) await once(comp, 'drain');
  };

  let files = 0;
  for (const name of zip.names) {
    const data = zip.read(name)!;
    const info = zip.info(name)!;
    if (data.length !== info.size || crc32(data) !== info.crc32) {
      throw new Error(`file does not match the ZIP's own checksum: ${name}`);
    }
    await write(tarHeader(name, data.length));
    await write(data);
    const pad = (BLOCK - (data.length % BLOCK)) % BLOCK;
    if (pad) await write(Buffer.alloc(pad));
    files++;
  }
  await write(Buffer.alloc(BLOCK * 2)); // end of archive
  comp.end();
  await ended;
  const data = Buffer.concat(out);

  const back = await decompressedCrc(data);
  if (back.bytes !== tarBytes || back.crc !== tarCrc) {
    throw new Error(`tar.zst does not decompress to what went in (${back.bytes} bytes vs ${tarBytes})`);
  }
  return { data, files, tarBytes };
}

/** Length and CRC-32 of a zstd stream's decompressed bytes, read in pieces (the US tar is ~400 MB). */
export async function decompressedCrc(data: Buffer): Promise<{ bytes: number; crc: number }> {
  const d = createZstdDecompress();
  let crc = 0;
  let bytes = 0;
  d.on('data', (c: Buffer) => { crc = crc32(c, crc); bytes += c.length; });
  const ended = new Promise<void>((resolve, reject) => { d.on('end', resolve); d.on('error', reject); });
  d.end(data);
  await ended;
  return { bytes, crc };
}
