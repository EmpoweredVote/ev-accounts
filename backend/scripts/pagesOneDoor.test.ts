/**
 * One door for saved web pages (CA_0799, Chris Andrews 2026-12-27): a page read during research is saved through
 * scripts/stage5/saved_pages.py (`npm run page -- save`), which writes down its address and the day, keeps it on this
 * computer and sends it to the private store. Every topic step used to write its own fetch script, and 10,078 files were left
 * with no address. This fails when a new script fetches pages and writes them to disk without the command, when a skill file
 * tells a session to save a page another way, and when anything a voter can see would use our copy instead of the original page.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = join(HERE, '..', '..');
const NET = /urlopen\(|urlretrieve\(|requests\.(get|post)\(|httpx\.|\[\s*['"]curl['"]|['"`]curl\s|\bcurl -[a-zA-Z]|(?<![\w.])fetch\(|execFile\w*\(\s*['"]curl|\.goto\(|\.content\(\)/;
const KEEPS = /writeFile|\.write\(|open\([^)\n]*['"][wax]b?\+?['"]|write_(?:text|bytes)\(|createWriteStream|['" ]-[a-zA-Z]*[oO]['" ]|--output|urlretrieve/;
const DOOR = /saved_pages|page_store|npm run page\b/;

/** Research scripts that fetch and write a file, and why that file is not a saved research page. */
const NOT_PAGES: Record<string, string> = {
  '.claude/skills/research-stances/scripts/extract-otr.mjs': 'transcripts of our own site, On the Record',
  '.claude/skills/scout-jurisdiction/scripts/fetch-boarddocs.sh': 'agendas and minutes of local bodies (local-record store)',
  '.claude/skills/scout-jurisdiction/scripts/fetch-public-record.sh': 'agendas and minutes of local bodies (local-record store)',
  'backend/scripts/lib/fecScheduleAWindow.ts': 'campaign finance data',
  'backend/scripts/lib/headshot_image.py': 'photos',
  'backend/scripts/lib/md-rollcall.mjs': 'Maryland roll calls',
  'backend/scripts/lib/site-crawl.mjs': 'a short cache for audits of links voters see; nothing is cited from it',
  'backend/scripts/stage5/_cited_page.py': 'statute sections (the law store, kind law)',
  'backend/scripts/stage5/_cited_proof.py': 'statute sections (the law store, kind law)',
  'backend/scripts/stage5/cited_law.py': 'statute sections (the law store, kind law)',
  'backend/scripts/stage5/federal_cosponsors.py': 'sponsor lists from api.congress.gov (data, not a page)',
  'backend/scripts/stage5/me-record-votes.ts': 'Maine roll calls',
  'backend/scripts/stage5/official_text.py': 'bill texts, closed as a fetcher (the bill text store)',
  'backend/scripts/stage5/openstates/extract.py': 'the monthly Open States dump',
  'backend/scripts/stage5/openstates/me-member-lists.ts': 'Maine member lists',
  'backend/scripts/stage5/pdf_pages.py': "a PDF's text for build_evidence.py, which hands every cited page to the store",
  'backend/scripts/stage5/state_legiscan.py': 'roll-call and sponsor pages of legislatures',
};

const files = (...globs: string[]): string[] =>
  execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...globs], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter(Boolean);
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const scripts = files(...['backend/scripts/stage5', 'backend/scripts/lib', 'backend/scripts/council', '.claude/skills'].flatMap((d) => ['py', 'ts', 'mjs', 'cjs', 'js', 'sh'].map((e) => `:(glob)${d}/**/*.${e}`)))
  .filter((f) => !/(^|\/)(test_[^/]*|[^/]*\.test\.ts|check_tools\.py)$|\/fixtures\/|\/tests\//.test(f));

const savesAnotherWay = (list: Array<[string, string]>): string[] => list.filter(([f, s]) => NET.test(s) && KEEPS.test(s) && !DOOR.test(s) && !(f in NOT_PAGES)).map(([f]) => f);
const curlWithoutDoor = (list: Array<[string, string]>): string[] => list.filter(([, s]) => /`curl[^`]*-s?L|one `curl`/.test(s) && !DOOR.test(s)).map(([f]) => f);
/** An instruction that sends a session to the web must say, in the same file, where we look first. */
const WEB = /\bWebSearch\b|\bWebFetch\b|\bweb (?:search|research)\b/i;
const STORE = /npm run (?:-s )?(?:page|bill-text|local-record:documents|council)\b|`bill-text\b/;
/** Council records have one command, `npm run council`: a hand-written request or an old lookup script in a guide sends a session around it. */
const OWN_COUNCIL_LOOKUP = /webapi\.legistar\.com\/v1|\b(?:_matter(?:_search|_votes|_text)?|_legistar_gateway|_read_matter_text)\.mjs|\blegistar_(?:matters|votes)\.py/;
const NO_STORE_NEEDED: Record<string, string> = {
  '.claude/skills/research-stances/reference/step0.6-record-leads.md': 'it is itself the look in what we hold',
  '.claude/skills/research-stances/reference/step4a-prepush-qa.md': 'it proves a quote on the live page',
  '.claude/skills/season-topic-prep/templates/BRIEF-second-reader-local.md': 'a second reader may open nothing',
  '.claude/skills/season-topic-prep/templates/stage5-cited-law-collector-prompt.md': 'cited_law.py locate looks in the law store before it writes the prompt',
};
const webWithoutStore = (list: Array<[string, string]>): string[] => list.filter(([f, s]) => WEB.test(s) && !STORE.test(s) && !(f in NO_STORE_NEEDED)).map(([f]) => f);
/** Our copy, its tables or its bucket, named in code that serves voters. */
const COPY = /saved_copy|savedCopy|saved_pages|saved_page_files|saved-pages/;

describe('saved web pages have one door', () => {
  it('the detectors catch a planted script, a planted instruction and a planted reader (control)', () => {
    for (const s of ["open(f,'wb').write(urllib.request.urlopen(u).read())", "subprocess.run(['curl','-sL','-o',f,u])", 'writeFileSync(f, await (await fetch(u)).text())', "await page.goto(u); fs.writeFileSync(f, await page.content())", 'curl -sL "$u" -o "$f"']) {
      expect(savesAnotherWay([['x.py', s]]), s).toEqual(['x.py']);
      expect(savesAnotherWay([['x.py', `import saved_pages\n${s}`]]), s).toEqual([]);
    }
    expect(savesAnotherWay([['x.py', 'print(urlopen(u).status)']])).toEqual([]);
    expect(curlWithoutDoor([['x.md', 'do one `curl -sL <url>` of that page']])).toEqual(['x.md']);
    expect(COPY.test("f.provenance.saved_copy.path")).toBe(true);
  });

  it('no research script fetches and keeps a page another way', () => {
    expect(scripts.length).toBeGreaterThan(50);
    expect(savesAnotherWay(scripts.map((f) => [f, read(f)])), 'save it with saved_pages.py, or name it in NOT_PAGES with the reason').toEqual([]);
  });

  it('every exception still exists', () => { for (const f of Object.keys(NOT_PAGES)) expect(scripts, f).toContain(f); });

  it('no skill file tells a session to fetch a page without the command', () => {
    const docs = files(':(glob).claude/skills/**/*.md').filter((f) => !/\/lessons\//.test(f));
    expect(docs.length).toBeGreaterThan(20);
    expect(curlWithoutDoor(docs.map((f) => [f, read(f)]))).toEqual([]);
  });

  it('no skill or agent file sends a session to the web without naming a store to look in first', () => {
    expect(webWithoutStore([['x.md', 'Use WebSearch to find it.'], ['y.md', 'First `npm run page -- find`, then WebSearch.']])).toEqual(['x.md']); // control
    const docs = files(':(glob).claude/skills/**/*.md', ':(glob).claude/agents/*.md').filter((f) => !/\/lessons\//.test(f));
    expect(webWithoutStore(docs.map((f) => [f, read(f)])), 'name the store, or name the file in NO_STORE_NEEDED with the reason').toEqual([]);
    for (const f of Object.keys(NO_STORE_NEEDED)) expect(docs, f).toContain(f);
  });

  it('no guide tells a session to look up council records by hand', () => {
    for (const s of ["ask `webapi.legistar.com/v1/<city>/matters`", 'run `_matter_votes.mjs`']) expect(OWN_COUNCIL_LOOKUP.test(s), s).toBe(true); // control
    const docs = files(':(glob).claude/**/*.md', 'CLAUDE.md', 'backend/scripts/stance-news/README.md').filter((f) => !/\/lessons\//.test(f));
    expect(docs).toContain('CLAUDE.md');
    expect(docs.filter((f) => OWN_COUNCIL_LOOKUP.test(read(f))), 'name `npm run council` instead').toEqual([]);
  });

  it('nothing a voter can see names our copy: a citation links the original page', () => {
    const served = files(...['backend/src', 'admin/src', 'app/src'].flatMap((d) => ['ts', 'tsx', 'js', 'jsx'].map((e) => `:(glob)${d}/**/*.${e}`)));
    expect(served.length).toBeGreaterThan(200);
    expect(served.filter((f) => COPY.test(read(f)))).toEqual([]);
  });
});

it('the page command passes its own tests (a folder store and a local web server)', () => {
  execFileSync('python3', ['-I', '-W', 'ignore', join(HERE, 'stage5', 'test_page_store.py')], { stdio: 'pipe' });
}, 120_000);
