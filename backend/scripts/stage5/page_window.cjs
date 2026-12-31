#!/usr/bin/env node
/* global document, location -- used only inside page.evaluate, which runs in the browser */
/**
 * page_window.cjs — open research pages in a VISIBLE Chrome window with its own profile, one page at a time
 * (STAGE5.md section 9, "Open them together"). Use it when the shared Playwright browser belongs to another session.
 *
 *   node scripts/stage5/page_window.cjs window --profile <name> [--port 9328]      keep running (background); opens nothing by itself
 *   node scripts/stage5/page_window.cjs open <file name> <address> --out <abs dir> --topic <key> --people "<id> <id>" [--port] [--keep <host>]
 *   node scripts/stage5/page_window.cjs pdf  <file name> [address] --out <abs dir> --topic <key> --people "<id> <id>" [--port] [--keep <host>]
 *   node scripts/stage5/page_window.cjs search <file name> <Legislation.aspx address> --words "<words>" [--year "<a choice in its list>"] --out <abs dir> [--port] [--keep <host>]
 *   npm run page -- save --manifest <abs dir>/manifest.tsv          then: the pages go to the one store (saved_pages.py)
 *
 * open: goes to ONE address and saves .html, .txt and .png (.pdf when the answer is a PDF). A page that answers 202, or
 *       that has almost no text, gets up to 20 seconds more before it is read: some sites answer 202 while they load.
 * pdf:  saves the PDF the open page shows (its viewer frame, or an address on the same site), fetched from inside the page.
 * search: fills in the search box of a council's own Legistar page (Legislation.aspx) and prints up to 25 files with their addresses.
 *       Use it when the public Legistar API has no such client. The list is a lead, not a page to store: open the file itself.
 * open and pdf add a line to <out>/manifest.tsv (file, address, people, topic, how, date), the list saved_pages.py takes.
 * A human check, a block page or a short error page is no evidence: open puts it in <out>/refused/, leaves it out of the manifest, prints WALL and
 *       ends with code 3. Stop there: ask the runner to answer it in the window, then open the same address again. A script that opens more than
 *       one address must end at the first code 3 (vpap.org, 2026-12-31: three requests had gone out before anybody saw the check).
 * --keep <host>: never use the tab that shows this site (for example a page the runner is working on).
 * It never answers a "prove you are human" page and never loops over a list: that is the runner's to do or to leave.
 */
const fs = require('fs');
const path = require('path');

const THIN = 200;
const looksUnfinished = (status, chars) => status === 202 || chars < THIN;
const WALL = /confirm (that )?you are (a )?human|verify(ing)? (that )?you are (a )?human|you are not a (bot|robot)|just a moment|performing security verification|you have been blocked|unusual traffic|access denied/i;
/** What makes this page a wall and no evidence, or ''. Judged by the words, not the status alone: a site can answer 403 and show the whole article. */
function wallOf(status, title, text) {
  const t = text.trim(); if (t.length >= 3000) return '';
  const m = WALL.exec(`${title} ${t.slice(0, 1500)}`);
  return m ? m[0] : status >= 400 ? `HTTP ${status}` : '';
}
/** The PDF at `u` (or the one the page shows), fetched from inside the page. */
async function pdfInPage(p, u) {
  const r = await p.evaluate(async (v) => {
    const s = v || (document.querySelector('iframe[src]') || {}).src || location.href; const x = await fetch(s); const y = new Uint8Array(await x.arrayBuffer());
    let t = ''; for (let i = 0; i < y.length; i += 8192) t += String.fromCharCode(...y.subarray(i, i + 8192));
    return { status: x.status, type: x.headers.get('content-type'), address: s, body: btoa(t) };
  }, u);
  const buf = Buffer.from(r.body, 'base64'); return { ...r, buf, ok: buf.slice(0, 4).toString() === '%PDF' };
}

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
    if (!['profile', 'port', 'out', 'keep', 'topic', 'people', 'words', 'year'].includes(k) || v === undefined) throw new Error(`unknown or empty option ${a}`);
    o[k] = k === 'port' ? Number(v) : v;
  }
  const [cmd, name, url] = o.rest;
  if (cmd === 'window') { if (!o.profile || !/^[\w-]+$/.test(o.profile)) throw new Error('window needs --profile <letters, digits, dashes>'); }
  else if (cmd === 'open' || cmd === 'pdf') {
    if (!name || !/^[\w.-]+$/.test(name)) throw new Error(`${cmd} needs a plain file name`);
    if (!o.out || !path.isAbsolute(o.out)) throw new Error(`${cmd} needs --out <absolute folder>`);
    if (!o.topic || !/[0-9a-f]{8}-/.test(o.people || '')) throw new Error(`${cmd} needs --topic and --people <ids>: a page saved without them is lost to the other topics`);
    if (cmd === 'open' && !/^https?:\/\//.test(url || '')) throw new Error('open needs one address');
  } else if (cmd === 'search') {
    if (!name || !/^[\w.-]+$/.test(name)) throw new Error('search needs a plain file name');
    if (!o.out || !path.isAbsolute(o.out)) throw new Error('search needs --out <absolute folder>');
    if (!/^https?:\/\/\S+\/Legislation\.aspx/i.test(url || '')) throw new Error('search needs the address of the council\'s Legislation.aspx page');
    if (!(o.words || '').trim()) throw new Error('search needs --words');
  } else throw new Error('usage: page_window.cjs window|open|pdf|search (see the header)');
  if (cmd !== 'search' && (o.words || o.year)) throw new Error('--words and --year go with search only');
  return { cmd, name, url, ...o };
}

/** One line for saved_pages.py: the file with readable words, the address, whom it is for, how and when it was read. */
function manifestLine(file, a, address, today) {
  return [file, address, a.people.trim().split(/[\s,]+/).join(' '), a.topic, 'opened in a visible browser window (page_window.cjs)', today].join('\t') + '\n';
}
function toManifest(file, a, address) {
  const m = path.join(a.out, 'manifest.tsv');
  if (!fs.existsSync(m)) fs.writeFileSync(m, 'file\turl\tpeople\ttopic\thow\tdate\n');
  fs.appendFileSync(m, manifestLine(file, a, address, new Date().toLocaleDateString('sv')));
}

async function textOf(page) {
  let t = '';
  for (const f of page.frames()) t += (await f.evaluate(() => (document.body ? document.body.innerText : '')).catch(() => '')) + '\n';
  return t;
}

/** A Legistar search page, already open in `p`: pick the years, type the words, press Search, read the rows. */
async function siteSearch(p, words, year) {
  const list = '#ctl00_ContentPlaceHolder1_lstYears', box = p.locator('input[id$="txtSearch"], input[id$="txtText"]').first();
  if (year) {
    await p.locator(`${list}_Input`).click({ timeout: 5000 }); await p.waitForTimeout(900);
    const li = p.locator(`${list}_DropDown li`), all = (await li.allInnerTexts()).map((x) => x.trim());
    if (!all.includes(year)) throw new Error(`no year "${year}"; the choices are: ${all.join(', ')}`);
    await li.nth(all.indexOf(year)).click({ timeout: 5000 }); await p.waitForTimeout(2500);
  }
  await box.fill(words, { timeout: 8000 }); // after the year: choosing one reloads the form
  await p.locator('#visibleSearchButton').click({ timeout: 8000 });
  const answered = () => p.evaluate(() => /\d+ records|No records/i.test(document.body.innerText)).catch(() => false);
  let k = 0; while (!(await answered()) && k++ < 15) await p.waitForTimeout(1000);
  if (!(await answered())) throw new Error('the site gave no answer to the search: this is not "nothing found"');
  return p.evaluate(() => [...document.querySelectorAll('a')].filter((a) => /LegislationDetail/.test(a.href))
    .map((a) => `${((a.closest('tr') || a).innerText || '').replace(/\s+/g, ' ').slice(0, 330)} => ${a.href}`));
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
  const p = c.pages().find((x) => !a.keep || !x.url().includes(a.keep)) || (await c.newPage()); let out = path.join(a.out, a.name);
  if (a.cmd === 'open') {
    let r = null, err = '';
    try { r = await p.goto(a.url, { waitUntil: 'domcontentloaded', timeout: 40000 }); } catch (e) { err = e.message.slice(0, 200); }
    await p.waitForTimeout(3000);
    const type = r ? r.headers()['content-type'] || '' : '';
    if (r && /pdf/.test(type)) { try { const x = await r.body(); if (x.slice(0, 4).toString() === '%PDF') fs.writeFileSync(out + '.pdf', x); } catch (e) { err += ' body:' + e.message.slice(0, 100); } }
    let text = await textOf(p), waited = 0;
    while (!/pdf/.test(type) && looksUnfinished(waited ? 200 : r && r.status(), text.trim().length) && waited < 20) { await p.waitForTimeout(4000); waited += 4; text = await textOf(p); }
    // Chrome's own viewer often keeps the body from us: ask for the paper once more from inside the page
    if (/pdf/.test(type) && !fs.existsSync(out + '.pdf')) { try { const x = await pdfInPage(p, a.url); if (x.ok) fs.writeFileSync(out + '.pdf', x.buf); } catch (e) { err += ' pdf:' + e.message.slice(0, 100); } }
    const title = await p.title().catch(() => ''), wall = fs.existsSync(out + '.pdf') ? '' : wallOf(r && r.status(), title, text);
    if (wall) { fs.mkdirSync(path.join(a.out, 'refused'), { recursive: true }); out = path.join(a.out, 'refused', a.name); }
    fs.writeFileSync(out + '.html', await p.content().catch(() => '')); fs.writeFileSync(out + '.txt', text);
    if (!wall && (fs.existsSync(out + '.pdf') || text.trim())) toManifest(fs.existsSync(out + '.pdf') ? out + '.pdf' : out + '.txt', a, a.url);
    await p.screenshot({ path: out + '.png' }).catch(() => {});
    console.log(JSON.stringify({ status: r && r.status(), type, final: p.url(), title, chars: text.trim().length, waited, err }));
    if (wall) { console.log(`WALL (${wall}): put in refused/, not in the manifest. Stop here; open no other page of this site before the runner has answered it.`); process.exit(3); }
  } else if (a.cmd === 'search') {
    await p.goto(a.url, { waitUntil: 'domcontentloaded', timeout: 40000 }); await p.waitForTimeout(2500);
    const rows = await siteSearch(p, a.words, a.year);
    fs.writeFileSync(out + '.txt', await textOf(p)); console.log(rows.length, 'rows'); console.log(rows.slice(0, 25).join('\n'));
  } else {
    const r = await pdfInPage(p, a.url), buf = r.buf; console.log(r.status, r.type, buf.length, r.address);
    if (!r.ok) { console.log('NOT A PDF, nothing saved:', buf.slice(0, 200).toString()); process.exit(1); }
    fs.writeFileSync(out + '.pdf', buf); toManifest(out + '.pdf', a, r.address);
  }
  process.exit(0);
}

module.exports = { parseArgs, manifestLine, looksUnfinished, wallOf, loadPlaywright, siteSearch };
if (require.main === module) main().catch((e) => { console.log('FAILED', e.message.slice(0, 400)); process.exit(1); });
