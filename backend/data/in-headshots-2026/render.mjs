/**
 * render.mjs — fetch a roster page AS A BROWSER SEES IT, and return the same shape probe.mjs does.
 *
 * WHY THIS EXISTS. Four Indiana cities answer 200 with a full-sized HTML document that contains no
 * roster at all: Evansville, Westfield, New Haven and Jeffersonville build their council pages in
 * the browser. To the static pipeline that is indistinguishable from "this city publishes no
 * roster", which is the false negative the whole harvest is built to avoid. This module renders the
 * page and hands back `{ status, ct, bytes, url, body }` — so `images()`, the three binding rules
 * and every gate in harvest-cities.mjs work on it unchanged.
 *
 * 🔴 THE FAILURE THIS MODULE IS MOST LIKELY TO HAVE IS SILENT. If it returns the pre-render shell —
 *    because it gave up before the page's own JavaScript ran — the answer is "no roster here", the
 *    same answer the static fetch already gave, and nothing errors. So EVERY render is measured
 *    against the static fetch of the same URL and the delta is carried out in `render`:
 *      render.staticBytes / render.bytes      how much the DOM grew
 *      render.staticImgs  / render.imgs       how many <img> elements appeared
 *      render.changed                         false means rendering added NOTHING
 *      render.settled                         false means the DOM was STILL CHANGING at the cap,
 *                                             so this body is a snapshot of a page mid-build
 *    🔴 `changed: false` is not "this city has no roster". It is "rendering is not the answer here".
 *    🔴 `settled: false` is not a result at all — raise --wait and run it again.
 *
 * 🔴 A RENDERED PAGE IS A DIFFERENT SOURCE, AND THE EVIDENCE MUST SAY SO. Anything written from a
 *    rendered page carries `via: 'rendered'`, because a face's provenance is part of the licence
 *    question: the static HTML of that URL does not contain the image a reviewer would go back to.
 *
 * No npm dependency. It drives Chrome (or Edge) over the DevTools protocol with Node's built-in
 * WebSocket. Playwright is NOT used: its browsers here belong to an MCP server this session shares
 * with other sessions, and launching into that profile would be running code out of someone else's
 * workspace. This launches its own binary with its own throwaway profile.
 *
 * Usage (from this directory):
 *   node render.mjs <url> [--wait 20000] [--save <slug>]     print every image, as the browser sees it
 *   node render.mjs --controls                               run the offline positive controls
 *
 * As a module:
 *   import { renderPage, closeRenderer } from './render.mjs';
 *   const page = await renderPage(url);     // same shape as fetchPage, plus page.render
 *   await closeRenderer();                  // one browser serves the whole run
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BROWSER_HEADERS, fetchPage, images } from './probe.mjs';

const DEFAULT_WAIT = 20000;   // hard cap on waiting for the DOM to stop changing
const TICK_MS = 300;
// 🔴 QUIET WINDOW, NOT "TWO IDENTICAL SAMPLES". An empty page is perfectly stable, so a short
//    stability test settles on the SHELL and calls it the answer. The `late` fixture caught exactly
//    that: it appends its roster 1.2s after `load`, and a two-tick rule settled at 615ms and
//    reported no roster. The DOM must now be unchanged for a whole quiet window, and a page may
//    not settle before MIN_WAIT at all.
// ⚠ ANY WINDOW IS A BET. A page that fills after the window is still a false negative — which is
//    why `changed:false` is REPORTED and never concluded.
const QUIET_MS = 2000;
const MIN_WAIT = 2500;

// ── finding a browser ────────────────────────────────────────────────────────────────────────
// 🔴 Named, in order, and the one actually used is reported. "A browser" is not a fact about a
//    machine: a run that silently fell back to a different engine is a run whose result cannot be
//    reproduced by the next person.
const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

export function findBrowser() {
  for (const p of CANDIDATES) if (fs.existsSync(p)) return p;
  throw new Error(
    'no Chrome or Edge found. Set CHROME_PATH to a chrome.exe or msedge.exe.\n  looked at:\n   ' +
    CANDIDATES.join('\n   '));
}

// ── a very small DevTools-protocol client ────────────────────────────────────────────────────
class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.next = 1;
    this.pending = new Map();
    this.listeners = new Set();
    ws.addEventListener('message', ev => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? null)})`));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const l of this.listeners) l(msg);
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = this.next++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }
      }, 30000);
    });
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  once(method, sessionId, ms) {
    return new Promise(resolve => {
      const off = this.on(msg => {
        if (msg.method === method && (!sessionId || msg.sessionId === sessionId)) { off(); resolve(msg.params); }
      });
      if (ms) setTimeout(() => { off(); resolve(null); }, ms);
    });
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// 🔴 RAW BYTES CANNOT ANSWER "DID RENDERING ADD ANYTHING". The parser rewrites the markup it was
//    given — it quotes bare attributes, inserts <html>, <head> and <body>, closes what the author
//    left open — so a page whose content never changed comes back MEASURABLY BIGGER. The `plain`
//    fixture caught it: 613 served bytes became 1,100 rendered bytes with identical content, and a
//    byte test called that "rendering added something". What a reader actually gets is the visible
//    TEXT and the IMAGES, so those are what is compared.
const visibleText = html => String(html)
  .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

async function readDevToolsPort(dir, ms = 20000) {
  const file = path.join(dir, 'DevToolsActivePort');
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const txt = await fsp.readFile(file, 'utf8');
      const port = Number(txt.split('\n')[0]);
      if (port > 0) return port;
    } catch { /* not written yet */ }
    await sleep(100);
  }
  throw new Error(`the browser never wrote ${file} — it did not start`);
}

// ── the renderer ─────────────────────────────────────────────────────────────────────────────
let RENDERER = null;

export async function getRenderer() {
  if (RENDERER) return RENDERER;
  const exe = findBrowser();
  const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'in-headshots-render-'));
  const child = spawn(exe, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-extensions',
    '--disable-sync',
    '--window-size=1280,2400',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  let stderr = '';
  child.stderr.on('data', d => { stderr += d.toString().slice(0, 2000); });
  child.on('exit', code => { if (RENDERER && RENDERER.child === child) RENDERER = null; if (code) RENDERER = null; });

  let port;
  try { port = await readDevToolsPort(profile); }
  catch (e) { try { child.kill(); } catch {} throw new Error(`${e.message}\n  browser: ${exe}\n  stderr: ${stderr.slice(0, 500)}`); }

  const ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('could not open the DevTools socket')), { once: true });
  });

  RENDERER = { exe, browser: ver.Browser, profile, child, port, cdp: new Cdp(ws), ws };
  const kill = () => { try { child.kill(); } catch {} };
  process.on('exit', kill);
  child.unref();
  return RENDERER;
}

export async function closeRenderer() {
  if (!RENDERER) return;
  const { child, ws, profile } = RENDERER;
  RENDERER = null;
  try { ws.close(); } catch {}
  try { child.kill(); } catch {}
  await sleep(150);
  try { await fsp.rm(profile, { recursive: true, force: true }); } catch { /* Windows holds locks briefly */ }
}

/**
 * Render ONE url and return the page shape probe.mjs's fetchPage returns, plus `.render`.
 * opts: { wait = 20000, minWait = 0, staticPage = null, quiet = false }
 */
export async function renderPage(url, opts = {}) {
  const wait = opts.wait ?? DEFAULT_WAIT;
  const { cdp, exe, browser } = await getRenderer();

  // The static fetch of the SAME url, so the delta below is a measurement and not a belief.
  // 🔴 It is fetched even when the caller already has one, unless the caller passes it in: a delta
  //    against a different URL (a redirect, a different day) would be a made-up number.
  let stat = opts.staticPage ?? null;
  if (!stat) { try { stat = await fetchPage(url); } catch (e) { stat = { status: 0, bytes: 0, body: '', url, ct: `static fetch failed: ${e.message}` }; } }
  const staticImgs = images(stat.body ?? '', stat.url ?? url).length;

  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

  const docResponses = [];
  const off = cdp.on(msg => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Network.responseReceived' && msg.params.type === 'Document') {
      docResponses.push({ status: msg.params.response.status, url: msg.params.response.url, ct: msg.params.response.mimeType });
    }
  });

  let body = '', finalUrl = url, settled = false, waited = 0, samples = [];
  try {
    await cdp.send('Network.enable', {}, sessionId);
    await cdp.send('Page.enable', {}, sessionId);
    // The same header set CC_0424 measured, so a WAF sees what the static fetch showed it.
    await cdp.send('Network.setUserAgentOverride', {
      userAgent: BROWSER_HEADERS['User-Agent'],
      acceptLanguage: BROWSER_HEADERS['Accept-Language'],
    }, sessionId);

    const loaded = cdp.once('Page.loadEventFired', sessionId, wait);
    await cdp.send('Page.navigate', { url }, sessionId);
    await loaded;

    // 🔴 THE LOAD EVENT IS NOT THE ROSTER. A client-rendered page fires `load` with an empty shell
    //    and fills it from a fetch that lands later. Returning at `load` reads as "no roster" and
    //    is the exact false negative this module exists to remove. So: sample the DOM until it
    //    stops changing, and report whether it ever did.
    const t0 = Date.now();
    const minWait = opts.minWait ?? Math.min(MIN_WAIT, wait);
    const quiet = opts.quiet ?? Math.min(QUIET_MS, wait);
    let last = null, lastChangeAt = Date.now();
    while (Date.now() - t0 < wait) {
      const r = await cdp.send('Runtime.evaluate', {
        expression: 'document.documentElement.outerHTML.length + "|" + document.images.length',
        returnByValue: true,
      }, sessionId);
      const sample = r.result.value;
      samples.push(sample);
      if (sample !== last) { last = sample; lastChangeAt = Date.now(); }
      if (Date.now() - lastChangeAt >= quiet && Date.now() - t0 >= minWait) { settled = true; break; }
      await sleep(TICK_MS);
    }
    waited = Date.now() - t0;

    const html = await cdp.send('Runtime.evaluate', {
      expression: 'document.documentElement.outerHTML', returnByValue: true,
    }, sessionId);
    body = html.result.value ?? '';
    const loc = await cdp.send('Runtime.evaluate', { expression: 'location.href', returnByValue: true }, sessionId);
    finalUrl = loc.result.value ?? url;
  } finally {
    off();
    try { await cdp.send('Target.closeTarget', { targetId }); } catch {}
  }

  const doc = docResponses[docResponses.length - 1] ?? { status: 0, ct: '', url: finalUrl };
  const imgs = images(body, finalUrl).length;
  const text = visibleText(body).length;
  const staticText = visibleText(stat.body ?? '').length;
  return {
    status: doc.status,
    ct: `${doc.ct || 'text/html'} (rendered)`,
    bytes: body.length,
    url: finalUrl,
    body,
    render: {
      engine: `${browser} @ ${exe}`,
      waitedMs: waited,
      settled,
      ticks: samples.length,
      staticStatus: stat.status,
      staticBytes: stat.bytes ?? 0,
      staticImgs,
      imgs,
      staticText,
      text,
      // 🔴 The whole point of the measurement: did rendering add anything a reader would see?
      //    Images or visible text — never raw bytes (see visibleText above).
      changed: imgs > staticImgs || text > staticText * 1.1 + 200,
      addedImgs: imgs - staticImgs,
      addedText: text - staticText,
    },
  };
}

/** One line a human can read, printed by every caller that renders. */
export function renderLine(page) {
  const r = page.render;
  return `rendered ${page.status} ${String(page.bytes).padStart(7)}B imgs ${String(r.imgs).padStart(3)}` +
    `  (static ${r.staticStatus} ${String(r.staticBytes).padStart(7)}B imgs ${String(r.staticImgs).padStart(3)})` +
    `  ${r.changed ? `+${r.addedImgs} img, +${r.addedText} chars of text` : '🔴 RENDERING ADDED NOTHING'}` +
    `  ${r.settled ? `settled in ${r.waitedMs}ms` : `🔴 STILL CHANGING AT ${r.waitedMs}ms — raise --wait`}`;
}

/**
 * Fetch statically, and escalate to the browser only when the static page fails a test the CALLER
 * owns. 🔴 The escalation test is never "the page looks small": that is a guess about a shape. It
 * is the same named-person membership test the verdict itself uses — if the static HTML names
 * none of our people, and only then, the page is worth the cost of a browser.
 */
export async function fetchSmart(url, { worthRendering, render = 'auto', wait } = {}) {
  if (render === 'always') return renderPage(url, { wait });
  const stat = await fetchPage(url);
  if (render === 'never') return { ...stat, render: null };
  const worth = worthRendering ? worthRendering(stat) : false;
  if (!worth) return { ...stat, render: null };
  return renderPage(url, { wait, staticPage: stat });
}

// ── offline positive controls ────────────────────────────────────────────────────────────────
// 🔴 A RENDERER THAT QUIETLY RETURNS THE SHELL LOOKS EXACTLY LIKE A CITY WITH NO ROSTER, so this
//    module may not be trusted until it has been WATCHED failing. Three fixtures on a local
//    server, each isolating ONE property, each run twice — once with the knob that should catch it
//    turned off, to see the failure, and once with it on:
//      1. shell     the roster exists only after JS runs        → static finds 0, rendered finds 5
//      2. late      the roster is appended 1.2s AFTER `load`    → `--wait 0` finds 0, the wait finds 5
//      3. plain     the roster is in the HTML already           → `changed` must be FALSE
//    Fixture 3 is the one that makes "RENDERING ADDED NOTHING" believable when a real city prints
//    it. Without it, a delta detector that can only ever say "changed" would read as a pass.
const NAMES = ['Ada Lovelace', 'Grace Hopper', 'Katherine Johnson', 'Annie Easley', 'Dorothy Vaughan'];
const NOBODY = 'Zephyrine Quibblethorpe';

function fixtureHtml(kind) {
  const roster = NAMES.map((n, i) =>
    `<li><img src="/p${i}.jpg" alt="${n}"><span>${n} — District ${i + 1}</span></li>`).join('');
  if (kind === 'plain') return `<!doctype html><title>Council</title><ul id=r>${roster}</ul>`;
  const delay = kind === 'late' ? 1200 : 0;
  return `<!doctype html><title>Council</title><ul id=r></ul><script>
    setTimeout(function () { document.getElementById('r').innerHTML = ${JSON.stringify(roster)}; }, ${delay});
  </script>`;
}

async function runControls() {
  const http = await import('node:http');
  const server = http.createServer((req, res) => {
    const kind = req.url.replace(/^\//, '').replace(/\.html$/, '');
    if (!['shell', 'late', 'plain'].includes(kind)) { res.writeHead(404).end('no'); return; }
    res.writeHead(200, { 'content-type': 'text/html' }).end(fixtureHtml(kind));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const named = page => NAMES.filter(n => images(page.body, page.url).some(i => i.alt === n)).length;

  const results = [];
  const check = (label, ok, detail) => { results.push({ label, ok, detail }); console.log(`${ok ? '✅' : '🔴'} ${label.padEnd(44)} ${detail}`); };

  // 1. shell — watched failing first: the static fetch finds nothing.
  const shellStatic = await fetchPage(`${base}/shell`);
  check('1a shell, STATIC (must find 0)', named(shellStatic) === 0, `found ${named(shellStatic)} of 5`);
  const shellRendered = await renderPage(`${base}/shell`, { wait: 10000 });
  check('1b shell, RENDERED (must find 5)', named(shellRendered) === 5, `found ${named(shellRendered)} of 5 — ${renderLine(shellRendered)}`);
  check('1c shell, `changed` must be TRUE', shellRendered.render.changed === true, `changed=${shellRendered.render.changed}, +${shellRendered.render.addedImgs} img`);

  // 2. late — the wait loop is the thing under test, so turn it off and watch it fail.
  const lateNoWait = await renderPage(`${base}/late`, { wait: 1 });
  check('2a late, --wait 1ms (must find 0)', named(lateNoWait) === 0, `found ${named(lateNoWait)} of 5 — returning at load() would report "no roster"`);
  const lateWaited = await renderPage(`${base}/late`, { wait: 10000 });
  check('2b late, waited (must find 5)', named(lateWaited) === 5, `found ${named(lateWaited)} of 5 in ${lateWaited.render.waitedMs}ms`);

  // 3. plain — the negative arm. A detector that always says "changed" proves nothing.
  const plain = await renderPage(`${base}/plain`, { wait: 10000 });
  check('3a plain, RENDERED (must find 5)', named(plain) === 5, `found ${named(plain)} of 5`);
  check('3b plain, `changed` must be FALSE', plain.render.changed === false, `changed=${plain.render.changed} — this is what makes "RENDERING ADDED NOTHING" believable`);

  // 4. a name nobody holds must not be found by the same test that found the five.
  check('4  a name nobody holds (must find 0)',
    !images(shellRendered.body, shellRendered.url).some(i => i.alt.includes(NOBODY)), `looked for "${NOBODY}"`);

  server.close();
  await closeRenderer();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n${pass} of ${results.length} controls passed.`);
  process.exit(pass === results.length ? 0 : 1);
}

// ── CLI ──────────────────────────────────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  if (argv.includes('--controls')) {
    await runControls();
  } else {
    const url = argv.find(a => !a.startsWith('--') && !/^\d+$/.test(a));
    if (!url) { console.error('usage: node render.mjs <url> [--wait 20000] [--save <slug>] | node render.mjs --controls'); process.exit(2); }
    const wait = argv.includes('--wait') ? Number(argv[argv.indexOf('--wait') + 1]) : DEFAULT_WAIT;
    const page = await renderPage(url, { wait });
    console.log(`${page.status} ${page.ct} ${page.bytes}B  ->  ${page.url}`);
    console.log(renderLine(page));
    console.log(`engine: ${page.render.engine}\n`);
    const saveAt = argv.indexOf('--save');
    if (saveAt > 0 && argv[saveAt + 1]) {
      fs.mkdirSync('rendered', { recursive: true });
      fs.writeFileSync(`rendered/${argv[saveAt + 1]}.html`, page.body);
      console.log(`saved rendered/${argv[saveAt + 1]}.html\n`);
    }
    const imgs = images(page.body, page.url);
    console.log(`${imgs.length} <img> element(s)\n`);
    for (const i of imgs) {
      console.log(`  src  ${i.src}`);
      console.log(`  alt  ${JSON.stringify(i.alt)}`);
      console.log(`  <<   ${i.before}`);
      console.log(`  >>   ${i.after}\n`);
    }
    await closeRenderer();
  }
}
