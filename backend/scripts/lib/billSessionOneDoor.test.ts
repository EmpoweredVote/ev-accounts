/**
 * One door for bill sessions (scripts/legiscan/sessions.py, 2026-12-27). The session folders leave the Mac; the links to them stay.
 * A tool that lists `<ds>/<ST>-*` itself then sees a folder with no bills and says "no votes", or asks LegiScan, and one more
 * repeat download ends our access. This fails when a script finds sessions by looking at folders.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..', '..');
/** `f'{ST}-*'`, `${st}-*`, "US-*", `[A-Z][A-Z]-*`, `*-{id}`, readdir(...).startsWith(`${st}-`), or a path to `<ST>-<session id>`. */
const LOOKS: RegExp[] = [
  /glob\w*\([^\n]*(?:\{(?:st|ST|XX|xx|state)[^}\n]*\}|\$\{(?:st|ST|state)[^}\n]*\}|\bUS|\[A-Z\]\[A-Z\]|\*)-(?:\*|\{)/,
  /\$\{?\(?\w*\)?ST\}?-\*/,
  /readdirSync\([^\n]*startsWith\(`\$\{(?:st|ST|state)\}-/,
  /join\([^\n]*(?:\{(?:st|ST|XX|state)\}|\$\{(?:st|ST|state)\})-\$?\{[^}]*(?:sid|session)[^}]*\}/i,
];
const DOOR = /sessions\.(?:files|session|on_hand)\(|_door\.|sessionPath\(|sessionFolders\(|sessionsOnHand\(/;

/** Files that may look at the folders themselves, and why. */
const MAY_LOOK: Record<string, string> = {
  'backend/scripts/bill_text.py': 'BILLS-<congress> ZIPs of govinfo, not sessions',
  'backend/scripts/bill-history/legiscan-member-fill.ts': 'ZIPs of the job, <ST>-<id>-<hash>.zip',
  'backend/scripts/stage5/openstates/convert.py': 'where a new conversion is written',
  'backend/scripts/lib/legiscan_counted.py': 'after the door: a session that is on disk and not in the list yet',
  'backend/scripts/stage5/_cited_proof.py': 'after _door.files has brought back every session of the state',
  'backend/scripts/stage5/close_state.py': 'waves/<xx>-*, not sessions',
  'backend/scripts/stage5/run_state.py': 'write/<xx>-*, not sessions',
  'backend/scripts/stage5/check_fill_quotes.py': 'fills/<XX>-*.json, not sessions',
};

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', 'backend/scripts', 'backend/src', '.claude/skills'],
  { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0')
  .filter((f) => /\.(py|ts|mjs|cjs|js|sh)$/.test(f) && !/(^|\/)(test_[^/]*|[^/]*\.test\.ts|check_tools\.py|sessions\.py|sessionDoor\.ts)$|\/fixtures\//.test(f));
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const lines = (s: string): string[] => s.split('\n').filter((l) => !/^\s*(#|\*|\/\/)/.test(l) && LOOKS.some((r) => r.test(l)) && !DOOR.test(l));

describe('bill sessions have one door', () => {
  it('the detector catches each way a tool looked at the folders (control)', () => {
    for (const s of [
      "for d in glob.glob(os.path.join(ds, f'{state.upper()}-*', '*', '*')):", "glob.glob(f'{ds}/{st}-*/{st}/*/bill/x.json')", "glob.glob(os.path.join(ds, 'US-*/US/*/bill/*.json'))",
      'for (const dir of globSync(join(ds, `${st}-*`))) {', 'readdirSync(ds).filter((d) => d.startsWith(`${st}-`))', "path.join(root, `${state}-${sessionId}`)",
      'if [[ -n $(print -l ${S:A}/legiscan/ds/${ST}-*(N)) ]]; then', "glob.glob(os.path.join(root, '*-*', '*', '*', 'vote', x))", "glob.glob(f\"{L}/ds/{XX}-{x['sid']}/{XX}/*\")",
    ]) expect(lines(s), s).toHaveLength(1);
    expect(lines("for d in _door.files(ds, state, '*', '*'):")).toEqual([]);
  });
  it('no script looks at the folders itself', () => {
    expect(files.length).toBeGreaterThan(300);
    const stray = files.filter((f) => !(f in MAY_LOOK)).flatMap((f) => lines(read(f)).map((l) => `${f}: ${l.trim().slice(0, 160)}`));
    expect(stray, 'use _door.files / sessions.files (Python) or sessionFolders / sessionPath (TypeScript); only then add a file to MAY_LOOK').toEqual([]);
  });
  it('every listed file still looks (no stale exception)', () => {
    for (const f of Object.keys(MAY_LOOK)) expect(lines(read(f)).length, f).toBeGreaterThan(0);
  });
});
