import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COUNCIL_SITE_UA, isCouncilRecordSite } from './councilSites.js';
import { clearRobotsCache, createVerificationFetchSession, EMPOWERED_VOTE_UA, fetchRawHtml } from './verificationFetch.js';

// Chris, 2026-12-29: a browser name on <city>.legistar.com and the public Legistar data service, on no other host.
const COUNCIL = [
  'https://longbeach.legistar.com/HistoryDetail.aspx?ID=1&GUID=A', 'https://webapi.legistar.com/v1/longbeach/matters/1',
  'https://duluth-mn.legistar.com/LegislationDetail.aspx?ID=1', 'https://LongBeach.Legistar.com/View.ashx?M=F&ID=1',
];
const OTHERS = [
  'https://longbeach.legistar1.com/longbeach/attachments/1.pdf', 'https://legistar.com/', 'https://www.legistar.com/', 'https://legistar.granicus.com/x.pdf',
  'https://longbeach.legistar.com.example.org/x', 'https://notlegistar.com/x', 'https://a.b.legistar.com/x', 'https://longbeach.gov/x',
  'https://example.org/?u=https://longbeach.legistar.com/x', 'https://longbeach.legistar.com@example.org/x',
  'https://web.archive.org/web/20250101000000/https://longbeach.legistar.com/x', 'ftp://longbeach.legistar.com/x', 'not an address',
];
const PAGE = '<html><body><p>' + 'Moved by Councilman Example, seconded by another, that the lamp stay lit. '.repeat(30) + '</p></body></html>';

/** Every request, with the name it was made under; `to` sends an address on to another, as a server does. */
function web(to: Record<string, string> = {}) {
  const asked: { url: string; name: string }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (u: string | URL, init?: RequestInit) => {
    let url = String(u);
    const name = new Headers(init?.headers).get('user-agent') ?? '';
    for (;;) {
      asked.push({ url, name });
      if (!to[url]) break;
      if (init?.redirect === 'manual') return new Response(null, { status: 302, headers: { location: to[url] } });
      url = to[url];   // what fetch does by itself: the same name goes along
    }
    if (new URL(url).pathname === '/robots.txt') return new Response('', { status: 404 });
    const res = new Response(PAGE, { status: 200, headers: { 'content-type': 'text/html' } });
    Object.defineProperty(res, 'url', { value: url });
    return res;
  }));
  return asked;
}
const offline = { congressAdapter: async () => null, igaAdapter: async () => null, maRollCallAdapter: async () => null, stateRollCallAdapter: async () => null, wayback: async () => null };
const readers: [string, (u: string) => Promise<unknown>][] = [
  ['the fetch session', (u) => createVerificationFetchSession(offline).fetch(u)],
  ['the raw page reader', (u) => fetchRawHtml(u, { wayback: async () => null })],
];

describe('the browser name on council record sites', () => {
  afterEach(() => { vi.unstubAllGlobals(); clearRobotsCache(); });

  it('covers <city>.legistar.com and its data service, and nothing else', () => {
    for (const u of COUNCIL) expect(isCouncilRecordSite(u), u).toBe(true);
    for (const u of OTHERS) expect(isCouncilRecordSite(u), u).toBe(false);
  });

  it.each(readers)('%s uses it there, for robots.txt too', async (_n, read) => {
    const asked = web();
    await read(COUNCIL[0]);
    expect(asked.map((a) => new URL(a.url).pathname)).toEqual(['/robots.txt', '/HistoryDetail.aspx']);
    expect(asked.map((a) => a.name)).toEqual([COUNCIL_SITE_UA, COUNCIL_SITE_UA]);
  });

  it.each(readers)('%s stays EmpoweredVoteBot on every other site', async (_n, read) => {
    for (const u of ['https://longbeach.legistar1.com/a', 'https://longbeach.gov/a', 'https://legistar.granicus.com/a']) {
      const asked = web();
      await read(u);
      expect(asked).toHaveLength(2);
      for (const a of asked) expect(a.name).toBe(EMPOWERED_VOTE_UA);
    }
  });

  it.each(readers)('%s never carries the browser name to another site', async (_n, read) => {
    const from = 'https://longbeach.legistar.com/View.ashx?ID=1';
    const asked = web({ [from]: 'https://longbeach.legistar1.com/longbeach/attachments/1.pdf' });
    await expect(read(from)).rejects.toThrow();
    expect(asked.some((a) => a.url.includes('legistar1.com'))).toBe(false);
  });

  it.each(readers)('%s follows an address that stays on the council site', async (_n, read) => {
    const from = 'https://longbeach.legistar.com/gateway.aspx?m=l&id=1';
    const asked = web({ [from]: '/LegislationDetail.aspx?ID=1' });
    await read(from);
    expect(asked.at(-1)).toEqual({ url: 'https://longbeach.legistar.com/LegislationDetail.aspx?ID=1', name: COUNCIL_SITE_UA });
  });

  it('is the same rule in page_store.py', () => {
    const all = [...COUNCIL, ...OTHERS];
    const out = execFileSync('python3', ['-W', 'ignore', '-c', 'import sys, json; sys.path.insert(0, "scripts/stage5"); import page_store as p; print(json.dumps([p.name_for(u) for u in json.loads(sys.argv[1])]))', JSON.stringify(all)], { encoding: 'utf8' });
    expect(JSON.parse(out)).toEqual(all.map((u) => (isCouncilRecordSite(u) ? COUNCIL_SITE_UA : 'EmpoweredVoteBot/1.0')));
  });
});
