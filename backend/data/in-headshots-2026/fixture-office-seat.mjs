// POSITIVE CONTROL for binding mode 4 (a page about an OFFICE, bound through the seat our own
// records fill).
//
// 🔴 WHY THIS FILE EXISTS, AND WHY IT IS STRICTER THAN THE OTHER FIXTURES. Modes 1-3 bind when two
// things the CITY published agree. Mode 4 binds when one thing the city published (this page is
// about the Mayor) agrees with one thing WE hold (our records seat this person as Mayor). If our
// occupancy row is stale the rule binds the wrong person's face and the page says nothing against
// it. So the mode carries three gates, and a fixture that only proved "it binds" would prove the
// least interesting of the four outcomes. This file watches all four, each with ONE thing varied:
//
//   ARM 1  a clean office page  ........................ must BIND, and must carry verify:'face'
//   ARM 2  a seat two people hold  ..................... must REFUSE (no way to pick)
//   ARM 3  a page that never writes the seated name  ... must REFUSE (our row is stale, or the URL
//                                                        is wrong — and nothing else can see it)
//   ARM 4  the portrait also appears on another page  .. must REFUSE (it is chrome, not a face)
//
// It serves the pages over real HTTP on 127.0.0.1 so the UNCHANGED harvest runs against them —
// the same fetch, the same parser, the same binder. Nothing is stubbed.
//
// Run from this directory:  node fixture-office-seat.mjs
// Exit 0 = all four arms behaved. Exit 1 = mode 4 is not safe to use; do not harvest with it.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
const run = promisify(execFile);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = 8732;

// Every page carries the same two chrome images, which is what lets the chrome filter work at all.
const CHROME = '<img src="/img/logo.png" alt="Fixtureville, IN"><img src="/img/search.png" alt="Search">';

// 🔴 EVERY PORTRAIT ALT NAMES THE SEAT, NEVER THE PERSON — otherwise mode 1 binds first and this
//    fixture silently tests mode 1 instead of mode 4. That is the "two gates catching one fault"
//    trap: the arm would pass and mode 4 would never run.
const PAGES = {
  // ARM 1 — clean. One portrait of its own, and the text names the mayor our records seat.
  '/mayor': `<h1>About the Mayor's Office</h1>${CHROME}
    <img src="/img/20934.jpg" alt="Mayor - portrait - 073026 resize small">
    <p>Mayor Hypatia Vandersloot was first elected in 2004 and leads the city's executive branch.</p>`,
  // ARM 2 — a seat our records give to TWO people.
  '/at-large': `<h1>Council At Large</h1>${CHROME}
    <img src="/img/31001.jpg" alt="Council At Large - portrait">
    <p>Emmy Featherstonehaugh and Rosalind Okonkwo serve at large.</p>`,
  // ARM 3 — a page about the Clerk's office that never writes the clerk's name.
  '/clerk': `<h1>Office of the City Clerk</h1>${CHROME}
    <img src="/img/44210.jpg" alt="City Clerk - portrait">
    <p>The Clerk's office keeps the city's records. Office hours are 8am to 4:30pm.</p>`,
  // ARM 4 — the "portrait" on the Controller's page is the SAME FILE the council page carries,
  // so it is chrome, not a face. One thing varied against ARM 1: where else the image appears.
  //
  // 🔴 THIS PAGE DELIBERATELY CARRIES NO OTHER IMAGE, AND THAT IS THE WHOLE ARM. Written with the
  //    usual ${CHROME} it had three images, so `own.length !== 1` refused it whatever the chrome
  //    filter did — removing the filter left ARM 4 GREEN. Measured 2026-12-04: the tamper
  //    `onPages.get(i.src) === 1 && !taken.has(…)` -> `!taken.has(…)` changed nothing, which is a
  //    control failing correctly for the wrong property. With one image and one image only, the
  //    chrome filter is the single thing standing between this banner and Quillfeather's record.
  '/controller': `<h1>Office of the City Controller</h1>
    <img src="/img/shared-banner.jpg" alt="City Controller - portrait">
    <p>Controller Barnabas Quillfeather manages the city's finances.</p>`,
  // An ordinary roster page. It exists so the chrome filter has a second page to compare against,
  // and so ARM 4's image is seen twice.
  '/council': `<h1>Common Council</h1>${CHROME}
    <img src="/img/shared-banner.jpg" alt="Common Council banner">
    <p>The Common Council meets on the first Tuesday of the month.</p>`,
};

const PEOPLE = [
  { politician_id: '11111111-1111-1111-1111-111111111111', full_name: 'Hypatia Vandersloot', place: 'Fixtureville', title: 'Mayor' },
  { politician_id: '22222222-2222-2222-2222-222222222222', full_name: 'Emmy Featherstonehaugh', place: 'Fixtureville', title: 'Council Member, At Large' },
  { politician_id: '33333333-3333-3333-3333-333333333333', full_name: 'Rosalind Okonkwo', place: 'Fixtureville', title: 'Council Member, At Large' },
  { politician_id: '44444444-4444-4444-4444-444444444444', full_name: 'Perpetua Lindqvist', place: 'Fixtureville', title: 'City Clerk' },
  { politician_id: '55555555-5555-5555-5555-555555555555', full_name: 'Barnabas Quillfeather', place: 'Fixtureville', title: 'City Controller' },
];

const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p.startsWith('/img/')) { res.writeHead(200, { 'content-type': 'image/jpeg' }); res.end(Buffer.alloc(8)); return; }
  const body = PAGES[p];
  if (!body) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html><body>${body}</body></html>`);
});

// 🔴 ASYNC ON PURPOSE — execFileSync blocks this process's event loop, so the server could never
//    answer the child it had just spawned and the control would hang instead of failing.
async function runHarvest(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['harvest-cities.mjs', 'probe.mjs', 'render.mjs']) fs.copyFileSync(path.join(HERE, f), path.join(dir, f));
  const base = `http://127.0.0.1:${PORT}`;
  fs.writeFileSync(path.join(dir, 'city-rosters.json'), JSON.stringify({ Fixtureville: [`${base}/council`] }));
  fs.writeFileSync(path.join(dir, 'city-person-pages.json'), JSON.stringify({}));
  fs.writeFileSync(path.join(dir, 'city-office-pages.json'), JSON.stringify({
    Fixtureville: {
      [`${base}/mayor`]: 'Mayor',
      [`${base}/at-large`]: 'Council Member, At Large',
      [`${base}/clerk`]: 'City Clerk',
      [`${base}/controller`]: 'City Controller',
    },
  }));
  fs.writeFileSync(path.join(dir, 'local-live-gap-2099-01-01-fixture.json'), JSON.stringify(PEOPLE));

  let out = '', code = 0;
  try {
    const r = await run(process.execPath, ['harvest-cities.mjs', 'out', 'Fixtureville'], { cwd: dir, encoding: 'utf8', timeout: 60000 });
    out = r.stdout + r.stderr;
  } catch (e) { code = e.code ?? 1; out = (e.stdout ?? '') + (e.stderr ?? ''); }
  let matches = null;
  try { matches = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'matches.json'), 'utf8')); } catch { /* threw before writing */ }
  return { out, code, matches };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'in-fixture-office-'));
let failures = 0;
const check = (label, ok, detail) => {
  if (!ok) failures++;
  console.log(`${ok ? '✔' : '✘'} ${label.padEnd(58)} ${detail}`);
};

await new Promise(r => server.listen(PORT, '127.0.0.1', r));
try {
  const r = await runHarvest(path.join(tmp, 'run'));
  if (r.code !== 0) { console.log(r.out); throw new Error(`the harvest exited ${r.code} — read the output above`); }
  const by = Object.fromEntries((r.matches ?? []).map(x => [x.name, x.cands[0] ?? null]));
  console.log(r.out.split('\n').filter(l => /⚠|CONTROL 8|🔴/.test(l)).join('\n') + '\n');

  // ARM 1 ─────────────────────────────────────────────────────────────────────────────────────
  const m = by['Hypatia Vandersloot'];
  check('ARM 1  a clean office page binds its one portrait',
    !!m && m.src.endsWith('/img/20934.jpg'), m ? m.src : 'NOTHING BOUND');
  check('ARM 1  and it is mode 4, not mode 1 or 2',
    m?.field === 'page-office-seat', `field=${m?.field} — if this says alt-fullname the fixture is testing the wrong mode`);
  check("ARM 1  and it is badged verify:'face'",
    m?.verify === 'face', `verify=${JSON.stringify(m?.verify)} — mode 4's second carrier is OUR data, so the face is never taken on trust`);

  // ARM 2 ─────────────────────────────────────────────────────────────────────────────────────
  check('ARM 2  a seat two people hold binds NEITHER of them',
    !by['Emmy Featherstonehaugh'] && !by['Rosalind Okonkwo'],
    'an ambiguous seat has no right answer, so it must have no answer');
  check('ARM 2  and the refusal says why, naming both',
    /2 faceless people in that seat/.test(r.out) && /Emmy Featherstonehaugh/.test(r.out),
    'a predicate that fails for one reason must print which');

  // ARM 3 ─────────────────────────────────────────────────────────────────────────────────────
  check('ARM 3  a page that never writes the seated name refuses',
    !by['Perpetua Lindqvist'],
    'the page is the only carrier that is not our own record — without it the mode is assertion');
  check('ARM 3  and the refusal blames OUR row, not only the page',
    /OUR OCCUPANCY ROW IS STALE/.test(r.out),
    'this refusal is a finding about our data and must read as one');

  // ARM 4 ─────────────────────────────────────────────────────────────────────────────────────
  check('ARM 4  an image another page also carries is chrome, not a face',
    !by['Barnabas Quillfeather'],
    'the page names him, our records seat him, and it is his page\'s ONLY image — the chrome filter alone stops this');

  // The mode must not have leaked into the ordinary roster page.
  check('CONTROL  the nonsense name bound nothing anywhere',
    /nonsense-name hits: 0/.test(r.out), 'mode 4 did not loosen "contains"');
  check('CONTROL  CONTROL 8 counted 1 bound and 3 refused',
    /office pages \(mode 4\): 1 bound, 3 refused/.test(r.out),
    (r.out.split('\n').find(l => l.includes('CONTROL 8')) ?? '').trim());
} finally {
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (failures) { console.log(`\n${failures} check(s) failed — binding mode 4 is NOT verified. Do not harvest a city with it.`); process.exit(1); }
console.log('\nAll four arms behaved: mode 4 binds a clean office page and refuses an ambiguous seat, a stale record and a shared image.');
