/**
 * control-render-equivalence.mjs — prove that reading a roster THROUGH A BROWSER binds the same
 * faces to the same people as reading it over plain HTTP, on a page where both work.
 *
 * 🔴 WHY THIS IS A SEPARATE CONTROL FROM `node render.mjs --controls`. Those are offline and they
 *    test the RENDERER: does it wait long enough, can it tell "rendering added nothing" from
 *    "rendering added a roster". They say nothing about the thing that actually matters here —
 *    that harvest-cities.mjs's three binding rules behave the same on a rendered DOM as on served
 *    HTML. A browser normalises markup, runs lazy-loaders, swaps `data-src` into `src` and can
 *    duplicate an image into a carousel. Any of those would quietly change WHICH face is bound to
 *    WHICH person, and a count of bindings cannot see it: this diffs the person→image pairs.
 *
 * 🔴 IT RUNS THE REAL harvest-cities.mjs, TWICE, rather than re-implementing its rules. A control
 *    that re-implements the code under test moves with the defect and proves nothing.
 *
 * Needs the network. Default subject: Westfield, a CivicPlus directory that publishes
 * `alt="Profile picture of <name>"` and is complete in its served HTML — which is the point. The
 * subject must be a page the STATIC fetch can already read, or there is nothing to compare against.
 *
 *   node control-render-equivalence.mjs [place] [url]
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLACE = process.argv[2] ?? 'Westfield';
const URL_ = process.argv[3] ?? 'https://westfieldin.gov/Directory.aspx?DID=7';

const GAP = fs.readdirSync(HERE).filter(f => /^local-live-gap-.*\.json$/.test(f)).sort().pop();
if (!GAP) { console.error('no local-live-gap-*.json — run measure-gap.mjs first'); process.exit(2); }

// 🔴 The scratch directory lives OUTSIDE the repo. Inside it, a shell left sitting in the folder
// locks it on Windows and the control dies with EBUSY before it has tested anything — a control
// that cannot run is a control that proves nothing. harvest-cities.mjs resolves probe.mjs and
// render.mjs against its OWN path, so running it from elsewhere is safe.
const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'in-headshots-render-equiv-'));
await fsp.copyFile(path.join(HERE, GAP), path.join(tmp, GAP));
await fsp.writeFile(path.join(tmp, 'city-person-pages.json'), '{}');

async function harvest(outDir, url) {
  await fsp.writeFile(path.join(tmp, 'city-rosters.json'), JSON.stringify({ [PLACE]: [url] }));
  const r = await run(process.execPath, [path.join(HERE, 'harvest-cities.mjs'), outDir, PLACE],
    { cwd: tmp, encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 24 });
  const m = JSON.parse(await fsp.readFile(path.join(tmp, outDir, 'matches.json'), 'utf8'));
  return { out: r.stdout + r.stderr, pairs: m.filter(x => x.cands.length).map(x => `${x.name} <- ${x.cands[0].src}`).sort(), via: m.filter(x => x.cands.length).map(x => x.cands[0].via) };
}

console.log(`${PLACE}  ${URL_}\n`);
const stat = await harvest('out-static', URL_);
const rend = await harvest('out-rendered', `render:${URL_}`);

let pass = 0, total = 0;
const check = (label, ok, detail) => { total++; if (ok) pass++; console.log(`${ok ? '✅' : '🔴'} ${label.padEnd(52)} ${detail}`); };

// 🔴 The subject must be readable BOTH ways, or the comparison is vacuous — a page neither way can
//    read would pass an "identical" test with two empty sets.
check('0  the static fetch binds at least one face', stat.pairs.length > 0,
  `${stat.pairs.length} binding(s) — without this the test below is vacuous`);
check('1  the browser binds the same number', rend.pairs.length === stat.pairs.length,
  `static ${stat.pairs.length}, rendered ${rend.pairs.length}`);
check('2  the browser binds the SAME face to the SAME person', rend.pairs.join('|') === stat.pairs.join('|'),
  rend.pairs.join('|') === stat.pairs.join('|') ? 'every person→image pair is identical' : 'THE PAIRS DIFFER — read both matches.json');
check('3  the rendered run is marked via:rendered', rend.via.every(v => v === 'rendered') && stat.via.every(v => v === 'static'),
  `rendered=[${[...new Set(rend.via)]}] static=[${[...new Set(stat.via)]}] — provenance must not be silently lost`);
check('4  the rendered run says it used a browser', /CONTROL 7  pages read through a browser: 1/.test(rend.out),
  'CONTROL 7 counted the page');
check('5  the static run says it used none', /CONTROL 7  pages read through a browser: 0/.test(stat.out),
  'the prefix is what switches it, nothing else');

if (!stat.pairs.length) console.log('\n⚠ pick a different subject: this one binds nothing statically, so nothing was compared.');
for (const p of rend.pairs) console.log(`   ${p}`);

await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {});
console.log(`\n${pass} of ${total} controls passed.`);
process.exit(pass === total ? 0 : 1);
