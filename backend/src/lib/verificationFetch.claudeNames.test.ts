import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLAUDE_ROBOT_NAMES, clearRobotsCache, createVerificationFetchSession, fetchRawHtml, robotsAllows, robotsBarsClaude,
} from './verificationFetch.js';

// akleg.gov, 2026-12-27: everybody may read the site, only Claude may not. The tools asked for "EmpoweredVoteBot" alone and
// fetched the pages. scripts/stage5/page_store.py already asks for Claude's names; these are the same rules for TypeScript.
const NAMED = 'User-agent: *\nDisallow: /private/\n\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n';
const PAGE = '<html><body><p>' + 'She said that the lamp should stay lit all night. '.repeat(30) + '</p></body></html>';

function web(robots: Record<string, string>, redirect: Record<string, string> = {}) {
  const asked: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (u: string | URL) => {
    const url = String(u);
    asked.push(url);
    const { origin, pathname } = new URL(url);
    if (pathname === '/robots.txt') return robots[origin] === undefined ? new Response('', { status: 404 }) : new Response(robots[origin], { status: 200 });
    const res = new Response(PAGE, { status: 200, headers: { 'content-type': 'text/html' } });
    if (redirect[url]) Object.defineProperty(res, 'url', { value: redirect[url] });
    return res;
  }));
  return { pages: () => asked.filter((u) => !u.endsWith('/robots.txt')) };
}

const offline = { congressAdapter: async () => null, igaAdapter: async () => null, maRollCallAdapter: async () => null, stateRollCallAdapter: async () => null };

describe("a site that bars Claude by name", () => {
  afterEach(() => { vi.unstubAllGlobals(); clearRobotsCache(); });

  it('is seen, while our own name may read the site', async () => {
    web({ 'https://named.test': NAMED, 'https://other.test': 'User-agent: GPTBot\nDisallow: /\n', 'https://open.test': 'User-agent: ClaudeBot\nDisallow:\n' });
    expect(await robotsAllows('https://named.test/bill/1')).toBe(true);
    expect(await robotsBarsClaude('https://named.test/bill/1')).toBe(true);
    expect(await robotsBarsClaude('https://other.test/bill/1')).toBe(false);
    expect(await robotsBarsClaude('https://open.test/bill/1')).toBe(false);
    expect(await robotsBarsClaude('https://none.test/bill/1')).toBe(false);
  });

  it('reads the rules by path, and an archived copy by the rules of its site', async () => {
    web({ 'https://part.test': 'User-agent: claude-web\nDisallow: /news/\nAllow: /news/open/\n' });
    expect(await robotsBarsClaude('https://part.test/news/1')).toBe(true);
    expect(await robotsBarsClaude('https://part.test/news/open/1')).toBe(false);
    expect(await robotsBarsClaude('https://part.test/bills')).toBe(false);
    expect(await robotsBarsClaude('https://web.archive.org/web/20250101000000/https://part.test/news/1')).toBe(true);
  });

  it('gets no page request from the fetch session, live or archived', async () => {
    const w = web({ 'https://named.test': NAMED });
    const wayback = vi.fn(async () => 'an archived copy '.repeat(60));
    const s = createVerificationFetchSession({ ...offline, wayback });
    await expect(s.fetch('https://named.test/bill/1')).rejects.toMatchObject({ code: 'robots_disallowed' });
    expect(w.pages()).toEqual([]);
    expect(wayback).not.toHaveBeenCalled();
    expect(await s.fetch('https://free.test/bill/1')).toContain('the lamp should stay lit');
  });

  it('is still read through an official API, which is no visit to the site', async () => {
    web({ 'https://named.test': NAMED });
    const s = createVerificationFetchSession({ ...offline, congressAdapter: async () => 'the official record '.repeat(60) });
    expect(await s.fetch('https://named.test/bill/1')).toContain('the official record');
  });

  it('gives no text when another address leads there', async () => {
    web({ 'https://named.test': NAMED }, { 'https://short.test/x': 'https://named.test/bill/1' });
    const wayback = vi.fn(async () => null);
    await expect(createVerificationFetchSession({ ...offline, wayback }).fetch('https://short.test/x')).rejects.toMatchObject({ code: 'robots_disallowed' });
    expect(wayback).not.toHaveBeenCalled();
    await expect(fetchRawHtml('https://short.test/x', { wayback })).rejects.toMatchObject({ code: 'robots_disallowed' });
  });

  it('gets no page request from the raw page reader either', async () => {
    const w = web({ 'https://named.test': NAMED });
    const wayback = vi.fn(async () => null);
    await expect(fetchRawHtml('https://named.test/bill/1', { wayback })).rejects.toMatchObject({ code: 'robots_disallowed' });
    expect(w.pages()).toEqual([]);
    expect(wayback).not.toHaveBeenCalled();
  });

  it("asks for the same names as page_store.py", () => {
    const out = execFileSync('python3', ['-W', 'ignore', '-c', 'import sys, json; sys.path.insert(0, "scripts/stage5"); import page_store as p; print(json.dumps(p.CLAUDE))'], { encoding: 'utf8' });
    expect(JSON.parse(out)).toEqual([...CLAUDE_ROBOT_NAMES]);
  });
});
