// POSITIVE CONTROL for binding mode 3 (alt = part of the surname, whole name at the FRONT of the
// text beside the image).
//
// 🔴 WHY THIS FILE EXISTS. Running the harvest on Lafayette on 2026-12-04 and then changing
// `startsWith` to `includes` gave a BYTE-IDENTICAL result: the front-of-text test decided nothing,
// because no two Lafayette officials share a surname and the alt test alone separated them. A
// control set uniform in the property a test depends on cannot test that property. This fixture
// varies it: TWO councillors surnamed Brown, on one page, with their portraits in a different
// order from their names.
//
// It serves that page over real HTTP on 127.0.0.1 so the UNCHANGED harvest runs against it — the
// same fetch, the same parser, the same binder. Nothing is stubbed.
//
// Run from this directory:  node fixture-surname-collision.mjs
// Exit 0 = both arms behaved. Exit 1 = mode 3 is not safe to use; do not harvest with it.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = 8731;

// Perry Brown's portrait comes FIRST in the document, Nancy Brown's second — but the text after
// Perry's image runs on into Nancy's name, which is the whole trap. A `includes` binder reads
// Nancy's name in the text beside PERRY's face.
const PAGE = `<!doctype html><html><body>
<div class="council">
  <img src="/img/13677.jpg" alt="Brown" title="Brown"> Perry Brown &nbsp;- District 3 Nancy Brown &nbsp;- At Large
  <img src="/img/13681.jpg" alt="Brown" title="Brown"> Nancy Brown &nbsp;- At Large
</div>
</body></html>`;

const PEOPLE = [
  { politician_id: '11111111-1111-1111-1111-111111111111', full_name: 'Perry Brown', place: 'Fixtureville', title: 'Council Member' },
  { politician_id: '22222222-2222-2222-2222-222222222222', full_name: 'Nancy Brown', place: 'Fixtureville', title: 'Council Member' },
];

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/img/')) { res.writeHead(200, { 'content-type': 'image/jpeg' }); res.end(Buffer.alloc(8)); return; }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(PAGE);
});

// 🔴 ASYNC ON PURPOSE. execFileSync blocks this process's event loop, so the fixture server above
// could never answer the child it had just spawned: the control hung instead of failing, which
// reads as neither a pass nor a fail.
async function runHarvest(dir, tamper) {
  // A clean copy of the harvest and everything it reads, so the fixture never touches the real
  // roster, the real gap file or a real pipeline directory.
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const f of ['harvest-cities.mjs', 'probe.mjs']) fs.copyFileSync(path.join(HERE, f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, 'city-rosters.json'), JSON.stringify({ Fixtureville: [`http://127.0.0.1:${PORT}/council`] }));
  fs.writeFileSync(path.join(dir, 'city-person-pages.json'), JSON.stringify({}));
  fs.writeFileSync(path.join(dir, 'local-live-gap-2099-01-01-fixture.json'), JSON.stringify(PEOPLE));

  if (tamper) {
    const f = path.join(dir, 'harvest-cities.mjs');
    const needle = 'if (!after.startsWith(full)) {';
    let s = fs.readFileSync(f, 'utf8');
    if (!s.includes(needle)) throw new Error('TAMPER TARGET NOT FOUND — the front-of-text test has moved; this control proves nothing until it is re-aimed');
    fs.writeFileSync(f, s.replace(needle, 'if (!after.includes(full)) {'));
    // 🔴 A tamper that did not apply is a control that proved nothing, and it looks like a pass.
    const back = fs.readFileSync(f, 'utf8');
    if (back.includes(needle) || !back.includes('if (!after.includes(full)) {')) throw new Error('TAMPER DID NOT APPLY');
  }

  let out = '', code = 0;
  try {
    const r = await run(process.execPath, ['harvest-cities.mjs', 'out', 'Fixtureville'], { cwd: dir, encoding: 'utf8', timeout: 60000 });
    out = r.stdout + r.stderr;
  } catch (e) { code = e.code ?? 1; out = (e.stdout ?? '') + (e.stderr ?? ''); }
  let matches = null;
  try { matches = JSON.parse(fs.readFileSync(path.join(dir, 'out', 'matches.json'), 'utf8')); } catch { /* the run threw before writing */ }
  return { out, code, matches };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'in-fixture-'));
let failures = 0;
await new Promise(r => server.listen(PORT, '127.0.0.1', r));
try {
  // ── ARM 1: the real rule. Each Brown must get their OWN portrait. ───────────────────────────
  const clean = await runHarvest(path.join(tmp, 'clean'), false);
  const bind = Object.fromEntries((clean.matches ?? []).map(r => [r.name, r.cands[0]?.src ?? null]));
  console.log('ARM 1  the rule as shipped');
  console.log(`       Perry Brown -> ${bind['Perry Brown']}`);
  console.log(`       Nancy Brown -> ${bind['Nancy Brown']}`);
  const ok1 = bind['Perry Brown']?.endsWith('/img/13677.jpg') && bind['Nancy Brown']?.endsWith('/img/13681.jpg');
  console.log(ok1 ? '       ✔ each Brown took their own face\n' : '       ✘ FAILED — mode 3 cannot separate two people who share a surname\n');
  if (!ok1) failures++;

  // ── ARM 2: the same corpus with ONE thing changed. It must NOT survive. ─────────────────────
  const bad = await runHarvest(path.join(tmp, 'tampered'), true);
  console.log('ARM 2  startsWith -> includes, one change, nothing else');
  const threw = bad.code !== 0;
  const badBind = Object.fromEntries((bad.matches ?? []).map(r => [r.name, r.cands[0]?.src ?? null]));
  if (threw) {
    const line = bad.out.split('\n').find(l => l.includes('CONTROL 3')) ?? bad.out.trim().split('\n').pop();
    console.log(`       exit ${bad.code} — ${line.trim()}`);
    console.log('       ✔ the tamper was caught\n');
  } else if (badBind['Nancy Brown'] === badBind['Perry Brown'] || badBind['Nancy Brown']?.endsWith('/img/13677.jpg')) {
    console.log(`       Perry Brown -> ${badBind['Perry Brown']}`);
    console.log(`       Nancy Brown -> ${badBind['Nancy Brown']}`);
    console.log('       ✔ the tamper bound a face to the WRONG person, which is the defect the front-of-text test stops\n');
  } else {
    console.log(`       Perry Brown -> ${badBind['Perry Brown']}`);
    console.log(`       Nancy Brown -> ${badBind['Nancy Brown']}`);
    console.log('       ✘ FAILED — the tamper changed nothing, so this fixture does not reach the front-of-text test either\n');
    failures++;
  }
} finally {
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}

if (failures) { console.log(`${failures} arm(s) failed — binding mode 3 is NOT verified. Do not harvest a city with it.`); process.exit(1); }
console.log('Both arms behaved: mode 3 separates two people who share a surname, and loses that ability when the front-of-text test is removed.');
