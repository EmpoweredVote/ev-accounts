import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/**
 * Render does not rebuild a service for a commit that touches only these folders
 * (`ignoredPaths` in EmpoweredVote/ev-infra render.yaml). Code in src/ that reads one of
 * them would therefore keep the copy from its last build, and nothing would fail.
 *
 * If this test stops you: take the folder off `ignoredPaths` in ev-infra FIRST (render.yaml
 * and REQUIRED in scripts/check-blueprint-filters.py), then off this list. Add a file to
 * ALLOWED only when the deployed services never run that read.
 *
 * It checks string literals, so a path built from separate pieces is seen only for the
 * folders in MATCH_ALONE, whose names are unusual enough to match alone.
 */
const IGNORED = [
  'migrations',
  'scripts',
  'data/source-store',
  'data/county-banners',
  'data/in-county-deep-dive',
  'data/in-municipal-deep-dive',
  'data/legislative-service',
  'data/legislatures',
  'data/office-since',
  'data/transition-tracker',
];
/** `backend/data/*.json`: files directly in data/, not in its subfolders. */
const IGNORED_TOP_JSON = /^data\/[^/]+\.json$/;

// Not here: county-banners is also a route of the API, and legislatures is an ordinary word.
const MATCH_ALONE = [
  'source-store', 'in-county-deep-dive', 'in-municipal-deep-dive', 'legislative-service', 'office-since', 'transition-tracker',
];

const ALLOWED: Record<string, string> = {
  'src/lib/legiscan/sessionDoor.ts': 'bill sessions on our own computers; the server must not use it',
  'src/lib/billHistory/skippedPeople.ts': 'command lines for a person to run on our own computers',
};

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const MAY_NAME_ONE = new RegExp([...IGNORED.map((f) => f.replace('data/', '')), 'data/[^/]+\\.json'].join('|'));

/** The ignored folder a string in `file` (relative to backend/) points into, if any. */
function ignoredFolder(text: string, file: string): string | undefined {
  const alone = MATCH_ALONE.find((n) => new RegExp(`(^|[^\\w-])${n}($|[^\\w-])`).test(text));
  if (alone) return `data/${alone}`;
  // `../x` is taken from the file's own folder; anything else from backend/ or the repo root.
  const target = /^\.\.?\//.test(text)
    ? path.posix.join(path.posix.dirname(file), text)
    : text.replace(/^\/?(backend\/)?/, '');
  if (IGNORED_TOP_JSON.test(target)) return 'data/*.json';
  return IGNORED.find((f) => target.startsWith(`${f}/`));
}

/** Every string that points into an ignored folder. Comments are not strings, so they never count. */
function findReads(source: string, file: string): string[] {
  const hits: string[] = [];
  const visit = (node: ts.Node): void => {
    // A template with ${} is judged by each of its fixed parts.
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      const folder = ignoredFolder(node.text, file);
      if (folder) hits.push(`${file}: "${node.text}" is in backend/${folder}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest));
  return hits;
}

function sourceFiles(): string[] {
  return readdirSync(path.join(BACKEND, 'src'), { recursive: true, encoding: 'utf8' })
    .map((f) => `src/${f.split(path.sep).join('/')}`)
    .filter((f) => /\.[cm]?[jt]s$/.test(f) && !/\.(test|spec)\.ts$/.test(f) && !f.includes('/__tests__/'));
}

describe('src/ does not read a folder that Render ignores', () => {
  it.each([
    ["new URL('../../data/source-store/findings/a.json', import.meta.url)"],
    ["path.join(process.cwd(), 'data', 'source-store')"],
    ['readFileSync(`../../data/source-store/${id}.json`)'],
    ["readFileSync('data/source-store/a.json')"],
    ["readFileSync('backend/scripts/a.tsv')"],
    ['new URL(`../../scripts/legiscan/${f}`, import.meta.url)'],
    ["import x from '../../migrations/x.json'"],
    ["path.join(process.cwd(), 'data', 'office-since')"],
    ["readFileSync('../../data/county-banners/NE/shipped-assets.json')"],
    ["readFileSync('data/legislatures/a.csv')"],
    ["new URL('../../data/stance-source-baseline.json', import.meta.url)"],
  ])('catches %s', (code) => {
    expect(findReads(code, 'src/lib/example.ts')).toHaveLength(1);
  });

  it.each([
    ["// reads '../../data/source-store/a.json'"],
    ["/* '../../scripts/a.tsv' */"],
    ["import x from '../trivia/scripts/x.js'"],
    ["readFileSync('../../data/bill-history/a.tsv')"],
    ["readFileSync('../../data/local-record/cities.json')"],
    ["router.get('/county-banners/states', h)"],
  ])('leaves alone %s', (code) => {
    expect(findReads(code, 'src/lib/example.ts')).toEqual([]);
  });

  it('finds none in src/ beyond the files allowed by name', () => {
    const files = sourceFiles();
    const hits = new Map<string, string[]>();
    for (const file of files) {
      const source = readFileSync(path.join(BACKEND, file), 'utf8');
      // Parsing is the slow part: skip a file that names no ignored folder at all.
      if (!MAY_NAME_ONE.test(source)) continue;
      const found = findReads(source, file);
      if (found.length) hits.set(file, found);
    }

    expect([...hits].filter(([f]) => !(f in ALLOWED)).flatMap(([, h]) => h)).toEqual([]);
    // The allowed files must still be found: proof that the scan reaches real files, and
    // that no entry outlives its reason.
    expect([...hits.keys()].filter((f) => f in ALLOWED).sort()).toEqual(Object.keys(ALLOWED).sort());
  });
});
