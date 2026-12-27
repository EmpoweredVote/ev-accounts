#!/usr/bin/env node
/**
 * page_window.cjs — open research pages in a VISIBLE Chrome window with its own profile, one page at a time
 * (STAGE5.md section 9, "Open them together"). Use it when the shared Playwright browser belongs to another session.
 *
 *   node scripts/stage5/page_window.cjs window --profile <name> [--port 9328]      keep running (background); opens nothing by itself
 *   node scripts/stage5/page_window.cjs open <file name> <address> --out <abs dir> [--port] [--keep <host>]
 *   node scripts/stage5/page_window.cjs pdf  <file name> [address] --out <abs dir> [--port] [--keep <host>]
 *
 * open: goes to ONE address and saves .html, .txt and .png (.pdf when the answer is a PDF). A page that answers 202, or
 *       that has almost no text, gets up to 20 seconds more before it is read: some sites answer 202 while they load.
 * pdf:  saves the PDF the open page shows (its viewer frame, or an address on the same site), fetched from inside the page.
 * --keep <host>: never use the tab that shows this site (for example a page the runner is working on).
 * It never answers a "prove you are human" page and never loops over a list: that is the runner's to do or to leave.
 */
const fs = require('fs');
const path = require('path');

const THIN = 200;
const looksUnfinished = (status, chars) => status === 202 || chars < THIN;

/** Playwright is not a dependency of backend/: use an installed one, else the newest copy npx keeps (the Playwright browser tool puts it there). */
function loadPlaywright() {
  const npx = path.join(process.env.HOME || '', '.npm/_npx');
  const cached = (fs.existsSync(npx) ? fs.readdirSync(npx) : []).map((d) => path.join(npx, d, 'node_modules/playwright-core')).filter((d) => fs.existsSync(d))
    .sort((x, y) => fs.statSync(y).mtimeMs - fs.statSync(x).mtimeMs);
  for (const m of ['playwright', 'playwright-core', ...cached]) { try { return require(m); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; } }
  throw new Error('no Playwright found: npm i --no-save playwright');
}

function parseArgs(argv) {
  const o = { port: 9328, rest: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o.rest.push(a); continue; }
    const k = a.slice(2), v = argv[++i];
    if (!['profile', 'port', 'out', 'keep'].includes(k) || v === undefined) throw new Error(`unknown or empty option ${a}`);
    o[k] = k === 'port' ? Number(v) : v;
  }
  const [cmd, name, url] = o.rest;
  if (cmd === 'window') { if (!o.profile || !/^[\w-]+$/.test(o.profile)) throw new Error('window needs --profile <letters, digits, dashes>'); }
  else if (cmd === 'open' || cmd === 'pdf') {
    if (!name || !/^[\w.-]+$/.test(name)) throw new Error(`${cmd} needs a plain file name`);
    if (!o.out || !path.isAbsolute(o.out)) throw new Error(`${cmd} needs --out <absolute folder>`);
    if (cmd === 'open' && !/^https?:\/\//.test(url || '')) throw new Error('open needs one address');
  } else throw new Error('usage: page_window.cjs window|open|pdf (see the header)');
  return { cmd, name, url, ...o };
}

async function textOf(page) {
  let t = '';
  for (const f of page.frames()) t += (await f.evaluate(() => (document.body ? document.body.innerText : '')).catch(() => '')) + '\n';
  return t;
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const { chromium } = loadPlaywright();
  if (a.cmd === 'window') {
    const dir = path.join(process.env.HOME, 'Library/Caches/ms-playwright-mcp', a.profile);
    const c = await chromium.launchPersistentContext(dir, { channel: 'chrome', headless: false, viewport: null, args: [`--remote-debugging-port=${a.port}`] });
    console.log('window open'); c.on('close', () => process.exit(0)); await new Promise(() => {});
  }
  const b = await chromium.connectOverCDP(`http://127.0.0.1:${a.port}`); const c = b.contexts()[0];
  const p = c.pages().find((x) => !a.keep || !x.url().includes(a.keep)) || (await c.newPage()); const out = path.join(a.out, a.name);
  if (a.cmd === 'open') {
    let r = null, err = '';
    try { r = await p.goto(a.url, { waitUntil: 'domcontentloaded', timeout: 40000 }); } catch (e) { err = e.message.slice(0, 200); }
    await p.waitForTimeout(3000);
    const type = r ? r.headers()['content-type'] || '' : '';
    if (r && /pdf/.test(type)) { try { const x = await r.body(); if (x.slice(0, 4).toString() === '%PDF') fs.writeFileSync(out + '.pdf', x); } catch (e) { err += ' body:' + e.message.slice(0, 100); } }
    let text = await textOf(p), waited = 0;
    while (!/pdf/.test(type) && looksUnfinished(waited ? 200 : r && r.status(), text.trim().length) && waited < 20) { await p.waitForTimeout(4000); waited += 4; text = await textOf(p); }
    fs.writeFileSync(out + '.html', await p.content().catch(() => '')); fs.writeFileSync(out + '.txt', text);
    await p.screenshot({ path: out + '.png' }).catch(() => {});
    console.log(JSON.stringify({ status: r && r.status(), type, final: p.url(), title: await p.title().catch(() => ''), chars: text.trim().length, waited, err }));
  } else {
    const r = await p.evaluate(async (u) => {
      const s = u || (document.querySelector('iframe[src]') || {}).src || location.href; const x = await fetch(s); const y = new Uint8Array(await x.arrayBuffer());
      let t = ''; for (let i = 0; i < y.length; i += 8192) t += String.fromCharCode(...y.subarray(i, i + 8192));
      return { status: x.status, type: x.headers.get('content-type'), address: s, body: btoa(t) };
    }, a.url);
    const buf = Buffer.from(r.body, 'base64'); console.log(r.status, r.type, buf.length, r.address);
    if (buf.slice(0, 4).toString() !== '%PDF') { console.log('NOT A PDF, nothing saved:', buf.slice(0, 200).toString()); process.exit(1); }
    fs.writeFileSync(out + '.pdf', buf);
  }
  process.exit(0);
}

module.exports = { parseArgs, looksUnfinished, loadPlaywright };
if (require.main === module) main().catch((e) => { console.log('FAILED', e.message.slice(0, 400)); process.exit(1); });
