/**
 * One door for bill texts (CA_0776, Chris 2026-12-22): a bill's text is downloaded once, through scripts/bill_text.py, and
 * every topic reads the saved copy. Topic scripts and skill steps that fetched for themselves are why the same bills were
 * downloaded again and again. This fails when a new script in the research tools talks to the network, or a skill file says
 * `curl`, without anyone deciding that it is not a bill-text fetch.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const NET = /urlopen\(|urlretrieve\(|requests\.(get|post)\(|httpx\.|\[\s*['"]curl['"]|['"`]curl\s|\bcurl -[a-zA-Z]|(?<![\w.])fetch\(|fetchImpl|igaGet\(|execFile\w*\(\s*['"]curl/;
const CLOSED = /getBillText/;

/** Research tools that may talk to the network, and what they fetch. None of them may fetch a bill's text. */
const MAY_FETCH: Record<string, string> = {
  ".claude/skills/research-stances/scripts/extract-otr.mjs": "On the Record meeting transcripts",
  ".claude/skills/scout-jurisdiction/scripts/fetch-boarddocs.sh": "local board agendas and minutes",
  ".claude/skills/scout-jurisdiction/scripts/fetch-public-record.sh": "local public records",
  "backend/scripts/federal-bills/federal_bills_enrich_old.py": "titles and sponsors from api.congress.gov, no texts",
  "backend/scripts/federal-bills/federal_link_gaps.py": "the member list from api.congress.gov",
  "backend/scripts/federal-bills/federal_votes_house_clerk.py": "House roll calls",
  "backend/scripts/federal-bills/federal_votes_voteview_senate.py": "Senate roll calls",
  "backend/scripts/legiscan/fetch.py": "LegiScan datasets, claimed first (CA_0753)",
  "backend/scripts/legiscan/mac_copies.py": "our own bucket: session folders of one Mac, never LegiScan",
  "backend/scripts/lib/fecScheduleAWindow.ts": "campaign finance",
  "backend/scripts/lib/github-rest.mjs": "GitHub",
  "backend/scripts/lib/headshot_image.py": "photos",
  "backend/scripts/lib/legiscan_counted.py": "the counted LegiScan gate; its bill text lane is called only by bill_text.py",
  "backend/scripts/lib/md-rollcall.mjs": "Maryland vote pages",
  "backend/scripts/lib/photo-rehost.ts": "photos",
  "backend/scripts/lib/site-crawl.mjs": "campaign sites",
  "backend/scripts/stage5/_cited_page.py": "statute sections a bill cites (prior law), not bills",
  "backend/scripts/stage5/_cited_proof.py": "proof pages for statute wording (prior law)",
  "backend/scripts/stage5/_openrouter.py": "a model API (off)",
  "backend/scripts/stage5/build_evidence.py": "the cited page itself, to show a reader can open it",
  "backend/scripts/stage5/cited_law.py": "statute sections a bill cites (prior law)",
  "backend/scripts/stage5/federal_cosponsors.py": "sponsor lists from api.congress.gov, no texts",
  "backend/scripts/stage5/iga-pdf.ts": "bill_text.py's own Indiana reader",
  "backend/scripts/stage5/iga-votes.ts": "Indiana roll calls",
  "backend/scripts/stage5/me-record-votes.ts": "Maine roll calls",
  "backend/scripts/stage5/official_text.py": "closed as a fetcher (use bill-text); its content checks are shared",
  "backend/scripts/stage5/openstates/extract.py": "names the monthly dump in its help text",
  "backend/scripts/stage5/openstates/me-member-lists.ts": "Maine member lists",
  "backend/scripts/stage5/page_store.py": "web pages read for research (npm run page), never a bill text",
  "backend/scripts/stage5/page_window.cjs": "one page at a time in a visible browser, opened with the runner (STAGE5.md section 9)",
  "backend/scripts/stage5/pdf_pages.py": "the cited PDF itself, to show a reader can open it",
  "backend/scripts/stage5/record_speeches.py": "speeches in the Congressional Record (govinfo.gov), no bill texts",
  "backend/scripts/stage5/state_legiscan.py": "the cited vote page, for its tally",
};

/** Skill files that may say `curl` without naming bill-text: they fetch other kinds of page. */
const MAY_CURL: Record<string, string> = {
  ".claude/skills/scout-jurisdiction/SKILL.md": "local bodies",
  ".claude/skills/season-topic-prep/templates/BRIEF-census-local.md": "local minutes and ordinances (not in the store yet)",
};

const files = (...globs: string[]): string[] =>
  execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...globs], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter(Boolean);
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');

const scripts = files(...['backend/scripts/stage5', 'backend/scripts/federal-bills', 'backend/scripts/legiscan', 'backend/scripts/lib', '.claude/skills']
  .flatMap((d) => ['py', 'ts', 'mjs', 'cjs', 'js', 'sh'].map((e) => `:(glob)${d}/**/*.${e}`))).filter((f) => !/(^|\/)(test_[^/]*|[^/]*\.test\.ts|check_tools\.py)$|\/fixtures\/|\/tests\//.test(f));
const docs = files(':(glob).claude/skills/**/*.md');

const strayScripts = (list: Array<[string, string]>): string[] => list.filter(([f, s]) => NET.test(s) && !(f in MAY_FETCH)).map(([f]) => f);
const strayDocs = (list: Array<[string, string]>): string[] => list.filter(([f, s]) => /\bcurl\b/.test(s) && !/bill-text/.test(s) && !(f in MAY_CURL)).map(([f]) => f);

describe('bill texts have one door', () => {
  it('the detectors catch a planted fetch (control)', () => {
    for (const s of ["subprocess.run(['curl','-sL',u])", 'urllib.request.urlopen(u)', 'requests.get(u)', 'const r = await fetch(url)', 'curl -sL "$u"', "execFileSync('curl', [u])"]) {
      expect(strayScripts([['backend/scripts/stage5/new_fetcher.py', s]]), s).toHaveLength(1);
    }
    expect(strayScripts([['x.py', 'text = open(p).read()  # fetch the row']])).toEqual([]);
    expect(strayDocs([['.claude/skills/x/NEW.md', 'one `curl` of the bill PDF is fine']])).toHaveLength(1);
  });

  it('no research script fetches from the network unless it is listed', () => {
    expect(scripts.length).toBeGreaterThan(100);
    expect(strayScripts(scripts.map((f) => [f, read(f)])), 'a script that needs a bill text calls scripts/bill_text.py; any other fetch is added to MAY_FETCH with what it reads').toEqual([]);
  });

  it('every listed file still fetches (no stale exception)', () => {
    for (const f of Object.keys(MAY_FETCH)) expect(NET.test(read(f)), f).toBe(true);
    for (const f of Object.keys(MAY_CURL)) expect(/\bcurl\b/.test(read(f)), f).toBe(true);
  });

  it('LegiScan getBillText is asked for only by the counted gate', () => {
    const hits = scripts.filter((f) => CLOSED.test(read(f)) && /_call\(\s*['"]getBillText|query\(\s*['"]getBillText/.test(read(f)));
    expect(hits).toEqual(['backend/scripts/lib/legiscan_counted.py']);
  });

  it('no skill step says curl without sending bill texts to the command', () => {
    expect(docs.length).toBeGreaterThan(30);
    expect(strayDocs(docs.map((f) => [f, read(f)]))).toEqual([]);
  });

  it('the steps that read bills name the command', () => {
    const K = '.claude/skills/season-topic-prep/';
    for (const f of ['CLAUDE.md', `${K}SKILL.md`, `${K}SOURCE-STORE.md`, `${K}STAGE5.md`, `${K}templates/BRIEF-census-state.md`, `${K}templates/BRIEF-stage1.md`, `${K}templates/BRIEF-stage5-find.md`,
      '.claude/skills/research-stances/reference/step1-research-contract.md', '.claude/skills/compass-topic-builder/SKILL.md']) expect(read(f), f).toMatch(/npm run bill-text --prefix/);
  });
});
