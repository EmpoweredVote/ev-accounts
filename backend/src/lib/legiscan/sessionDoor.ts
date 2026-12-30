/**
 * sessionDoor.ts — the TypeScript side of the one door to a bill session (scripts/legiscan/sessions.py).
 *
 * A session on this computer = its path; gone = our stored copy is put back at its old path; no copy or no
 * network = throws. Never an empty answer, and never a call to LegiScan. For scripts on our own computers:
 * it needs python3 and backend/scripts, so the deployed server must not use it.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const here = (f: string): string => fileURLToPath(new URL(`../../../scripts/legiscan/${f}`, import.meta.url));
const DOOR = here('sessions.py');
/** Session numbers from here on are our Open States conversions, not LegiScan's. */
export const MADE_UP_SESSION = 900_000;
const NAME = /^[A-Z]{2}-\d+$/;

function ask(args: string[], folder?: string): string[] {
  const r = spawnSync('python3', ['-I', '-W', 'ignore', DOOR, ...args, ...(folder ? ['--in', folder] : [])], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`bill session door: ${r.stderr.trim() || `exit ${r.status}`}`);
  const lines = r.stdout.split('\n').filter(Boolean);
  if (!lines.length && !args.includes('--or-none')) throw new Error(`bill session door: no answer to ${args.join(' ')}`);
  return lines;
}

/** The path of one session; with `folder`, its path in that topic folder. */
export const sessionPath = (name: string, folder?: string): string => ask(['session', name], folder)[0];

/** The paths of every session of the state (that `folder` names), each one on this computer. */
export const sessionsOnHand = (state: string, folder?: string): string[] => ask(['all', state], folder);

/** The same, but [] when the folder is there and names no session of the state: the caller then says so itself. */
export const sessionFolders = (state: string, folder: string): string[] => ask(['all', state.toUpperCase(), '--or-none'], folder);

/** Where each session is, without putting any back: [name, 'folder', path] or [name, 'packed', file, sha256, cut, marker]. For packedSession.ts. */
export const sessionPlaces = (what: string, folder: string): string[][] =>
  ask(['where', what, ...(NAME.test(what) ? [] : ['--or-none'])], folder).map((l) => l.split('\t'));

let homes: Map<string, string> | null = null;
/** Every session we hold: name -> where it belongs, relative to the .planning folder (sessions.tsv). */
export function listedSessions(): Map<string, string> {
  homes ??= new Map(readFileSync(here('sessions.tsv'), 'utf8').split('\n').slice(1).filter(Boolean).map((l) => l.split('\t')).map((c) => [c[0], c[2]]));
  return homes;
}

/** The names of the sessions a folder names (a link whose session is gone counts) or is the own place of. Brings nothing back. */
export function sessionNames(folder: string): string[] {
  const names = new Set(existsSync(folder) ? readdirSync(folder).filter((n) => NAME.test(n)) : []);
  const real = existsSync(folder) ? realpathSync(folder) : resolve(folder);
  for (const [n, home] of listedSessions()) if (basename(home) === n && real.endsWith(join('/.planning', dirname(home)))) names.add(n);
  return [...names].sort();
}

let calls: Map<number, string> | null = null;
/** The session that holds a roll call, by its number alone (rollcalls.gz: the first number, then the steps); undefined when none of ours does. */
export function sessionOfRollCall(id: number): string | undefined {
  if (!calls) {
    calls = new Map();
    for (const line of gunzipSync(readFileSync(here('rollcalls.gz'))).toString('utf8').split('\n')) {
      const [name, steps] = line.split('\t');
      let n = 0;
      for (const s of (steps ?? '').split(' ')) if (s) calls.set(n += Number(s), name);
    }
  }
  return calls.get(Number(id));
}
