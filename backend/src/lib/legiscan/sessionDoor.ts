/**
 * sessionDoor.ts — the TypeScript side of the one door to a bill session (scripts/legiscan/sessions.py).
 *
 * A session on this computer = its path; gone = our stored copy is put back at its old path; no copy or no
 * network = throws. Never an empty answer, and never a call to LegiScan. For scripts on our own computers:
 * it needs python3 and backend/scripts, so the deployed server must not use it.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DOOR = fileURLToPath(new URL('../../../scripts/legiscan/sessions.py', import.meta.url));

function ask(args: string[], folder?: string): string[] {
  const r = spawnSync('python3', ['-I', '-W', 'ignore', DOOR, ...args, ...(folder ? ['--in', folder] : [])], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`bill session door: ${r.stderr.trim() || `exit ${r.status}`}`);
  const lines = r.stdout.split('\n').filter(Boolean);
  if (!lines.length) throw new Error(`bill session door: no answer to ${args.join(' ')}`);
  return lines;
}

/** The path of one session; with `folder`, its path in that topic folder. */
export const sessionPath = (name: string, folder?: string): string => ask(['session', name], folder)[0];

/** The paths of every session of the state (that `folder` names), each one on this computer. */
export const sessionsOnHand = (state: string, folder?: string): string[] => ask(['all', state], folder);
