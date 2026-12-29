/**
 * packedSession.ts: read a bill session from its packed copy, in memory (the TypeScript side of scripts/legiscan/packed.py).
 *
 * A session with a folder on this computer is read from the folder. One without is read from its pack, one small file, and no
 * folder is put on the disk (710 folders take 25 GB). A pack that is missing or differs from its recorded sum throws: never "no votes".
 * Paths look as they always did, `<root>/<ST>-<id>/<ST>/<session>/bill/HB1.json`; use exists, list and readText on them.
 * For scripts on our own computers, as sessionDoor.ts. It needs a Node with zstd (22.15 or newer).
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import zlib from 'node:zlib';
import AdmZip from 'adm-zip';
import { sessionPlaces } from './sessionDoor.js';

interface Pack { files: Map<string, Buffer>; tree: Map<string, Set<string>>; size: number }
interface Place { file: string; sha256: string; cut: string; marker: string }

const ROOM = Number(process.env.BILL_SESSIONS_MEMORY_MB || 300) * 2 ** 20;
/** path of the session folder that is not there -> its pack. */
const packed = new Map<string, Place>();
const loaded = new Map<string, Pack>(); // the oldest use first

/** Name -> bytes of a tar made by mac_copies.py or cache_copies.py: plain files and folders, long names in PAX headers. */
export function untar(b: Buffer): { files: Map<string, Buffer>; dirs: string[] } {
  const files = new Map<string, Buffer>();
  const dirs: string[] = [];
  const text = (at: number, n: number) => { const s = b.subarray(at, at + n); const end = s.indexOf(0); return s.subarray(0, end < 0 ? n : end).toString('utf8'); };
  let pax: Record<string, string> = {};
  let ended = false;
  for (let at = 0; at + 512 <= b.length;) {
    if (b[at] === 0) { ended = true; break; }
    const sum = b.subarray(at, at + 512).reduce((a, x, i) => a + (i >= 148 && i < 156 ? 32 : x), 0);
    if (sum !== parseInt(text(at + 148, 8).trim(), 8)) throw new Error(`tar: a damaged header at byte ${at}`);
    const type = String.fromCharCode(b[at + 156] || 48);
    const size = pax.size ? Number(pax.size) : parseInt(text(at + 124, 12).trim() || '0', 8);
    if (!Number.isFinite(size) || at + 512 + size > b.length) throw new Error(`tar: cut off at byte ${at}`);
    const data = b.subarray(at + 512, at + 512 + size);
    const prefix = text(at + 345, 155);
    const name = (pax.path ?? (prefix ? `${prefix}/` : '') + text(at, 100)).replace(/\/$/, '');
    if (type === 'x') {
      pax = {};
      for (let i = 0; i < data.length;) {
        const n = parseInt(data.subarray(i, data.indexOf(32, i)).toString(), 10);
        const [k, ...v] = data.subarray(data.indexOf(32, i) + 1, i + n - 1).toString('utf8').split('=');
        pax[k] = v.join('='); i += n;
      }
    } else {
      if (type === '0') files.set(name, data);
      else if (type === '5') dirs.push(name);
      else throw new Error(`tar: ${name} is not a plain file`);
      pax = {};
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  if (!ended) throw new Error('tar: no end mark');
  return { files, dirs };
}

/** In pieces of 4 MB: with the small default pieces a session of Congress takes several times its size. */
const unzstd = (raw: Buffer): Buffer => zlib.zstdDecompressSync(raw, { maxOutputLength: 2 ** 31, chunkSize: 2 ** 22 });

function load(folder: string, p: Place): Pack {
  const hit = loaded.get(folder);
  if (hit) { loaded.delete(folder); loaded.set(folder, hit); return hit; }
  makeRoom(ROOM / 2); // room first, then the next one
  const raw = readFileSync(p.file);
  if (createHash('sha256').update(raw).digest('hex') !== p.sha256) throw new Error(`bill session ${folder}: its packed copy ${p.file} is damaged. Nothing was read.`);
  let got: { files: Map<string, Buffer>; dirs: string[] };
  if (raw.subarray(0, 2).toString() === 'PK') {
    const all = new AdmZip(raw).getEntries();
    got = { files: new Map(all.filter((e) => !e.isDirectory).map((e) => [e.entryName, e.getData()])), dirs: all.filter((e) => e.isDirectory).map((e) => e.entryName.replace(/\/$/, '')) };
  } else got = untar(unzstd(raw));
  const pack: Pack = { files: new Map(), tree: new Map([['', new Set()]]), size: 0 };
  const add = (path: string, folderToo: boolean) => {
    if (folderToo && !pack.tree.has(path)) pack.tree.set(path, new Set());
    for (let x = path; x;) {
      const up = x.includes('/') ? x.slice(0, x.lastIndexOf('/')) : '';
      if (!pack.tree.has(up)) pack.tree.set(up, new Set());
      pack.tree.get(up)!.add(x.slice(up ? up.length + 1 : 0)); x = up;
    }
  };
  const cut = (n: string) => (p.cut && n.startsWith(p.cut) ? n.slice(p.cut.length) : n);
  for (const d of got.dirs) add(cut(d), true);
  for (const [n, data] of got.files) { pack.files.set(cut(n), data); pack.size += data.length; add(cut(n), false); }
  if (p.marker) { pack.files.set('.legiscan.json', Buffer.from(JSON.parse(p.marker) as string)); add('.legiscan.json', false); }
  loaded.set(folder, pack);
  return pack;
}

function makeRoom(room: number): void {
  let sum = [...loaded.values()].reduce((a, x) => a + x.size, 0);
  for (const [k, v] of loaded) {
    if (sum <= room) return;
    loaded.delete(k); sum -= v.size;
  }
}

function find(path: string): { pack: Pack; name: string } | null {
  if (!packed.size) return null;
  const m = /^(.*?\/[A-Z]{2}-\d+)(?:\/(.*))?$/.exec(path);
  const p = m && packed.get(m[1]);
  return p ? { pack: load(m![1], p), name: m![2] ?? '' } : null;
}

export function exists(path: string): boolean {
  const f = find(path);
  return f ? f.pack.files.has(f.name) || f.pack.tree.has(f.name) : existsSync(path);
}
export function list(path: string): string[] {
  const f = find(path);
  if (!f) return readdirSync(path);
  const got = f.pack.tree.get(f.name);
  if (!got) throw new Error(`${path}: no such folder in the packed session`);
  return [...got].sort();
}
export function readText(path: string): string {
  const f = find(path);
  if (!f) return readFileSync(path, 'utf8');
  const got = f.pack.files.get(f.name);
  if (!got) throw new Error(`${path}: no such file in the packed session`);
  return got.toString('utf8');
}

const places = new Map<string, string[]>();
/** The folders of these sessions, real or packed. `what`: one session name, or a state (then every session of it that the folder names).
 *  Asked once in a run: each question starts a Python program, and a roll call is looked up thousands of times. */
export function sessionDirs(what: string, root: string): string[] {
  const key = `${root}|${what}`;
  const hit = places.get(key);
  if (hit) return hit;
  const got = sessionPlaces(what, root).map(([name, kind, path, sha256, cut, marker]) => {
    if (kind === 'folder') return path;
    const folder = join(root, name);
    packed.set(folder, { file: path, sha256, cut, marker });
    return folder;
  });
  places.set(key, got);
  return got;
}
