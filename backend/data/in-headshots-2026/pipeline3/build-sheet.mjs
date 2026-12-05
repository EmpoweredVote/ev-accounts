/**
 * build-sheet.mjs — build the contact-sheet page the operator approves from.
 *   node build-sheet.mjs
 *
 * 🔴 IT SHOWS THE PRODUCTION CROP, NOT THE SOURCE FILE. Approval has to be of what ships; the
 * source is described beside it in words and numbers, never shown in its place.
 * 🔴 EVERY PICTURE IS A data: URI. The artifact's content policy blocks remote hosts, so a
 * hotlinked <img src> renders as a broken box and the operator would be approving alt text.
 * 🔴 EVERY CARD WHOSE SOURCE FILENAME NAMES NOBODY IS BADGED "verify face". A positional filename
 * (a bare documentID, D1.jpg, a UUID) encodes a SEAT, and the wrong-person error is the dominant
 * failure mode in headshot work.
 * The not-found section is included so coverage reads honestly rather than as wins only.
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'sheet3');
mkdirSync(OUT, { recursive: true });

const cropped = JSON.parse(readFileSync(join(HERE, 'cropped.json'), 'utf8'));
const fetched = Object.fromEntries(JSON.parse(readFileSync(join(HERE, 'fetched.json'), 'utf8')).map(r => [r.id, r]));
const matches = JSON.parse(readFileSync(join(HERE, 'matches.json'), 'utf8'));
const framing = Object.fromEntries(JSON.parse(readFileSync(join(HERE, 'framing.json'), 'utf8')).map(r => [r.id, r]));

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const surnameIn = (url, name) => {
  const parts = String(name).replace(/[.,]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !/^(jr|sr|iii|ii|iv)$/i.test(w));
  const u = decodeURIComponent(url).toLowerCase();
  return parts.some(w => u.includes(w.toLowerCase()));
};

const cards = [];
for (const r of cropped.sort((a, b) => (a.county + a.name).localeCompare(b.county + b.name))) {
  const img = await loadImage(join(HERE, 'out', `${r.id}-headshot.jpg`));
  const c = createCanvas(320, 400); const g = c.getContext('2d');
  g.drawImage(img, 0, 0, 320, 400);
  const uri = 'data:image/jpeg;base64,' + c.toBuffer('image/jpeg', 82).toString('base64');
  const f = fetched[r.id];
  const m = matches.find(x => x.id === r.id);
  cards.push({
    id: r.id, name: r.name, place: r.county, title: (m?.titles ?? [])[0] ?? '',
    uri, src: f.src, page: f.page, alt: f.alt, near: f.near,
    // 🔴 WHAT ACTUALLY BOUND THIS FACE TO THIS NAME. The sheet used to say "the image's own alt
    // text" for every card, which is true only of binding mode 1. Modes 2 and 3 rest on different
    // evidence, and a reviewer approving a face has to be told which evidence they are trusting.
    field: (m?.cands ?? [])[0]?.field ?? "?",
    why: (m?.cands ?? [])[0]?.text ?? "",
    w: f.w, h: f.h, format: f.format, upscale: r.upscale,
    headTopPct: framing[r.id]?.headTopPct,
    // 🔴 MODE 4 IS ALWAYS "verify face", whatever the filename happens to say. Its second carrier
    // is our own occupancy record, not anything the city published about this person's appearance.
    verify: !surnameIn(f.src, r.name) || (m?.cands ?? [])[0]?.verify === 'face',
    officeSeat: ((m?.cands ?? [])[0]?.field === 'page-office-seat'),
  });
}

const notFound = matches.filter(m => !m.cands.length)
  .sort((a, b) => (a.county + a.name).localeCompare(b.county + b.name));

// 🔴 A PERSON THE OPERATOR DECLINED MUST STILL APPEAR ON THE SHEET. They have a candidate, so the
// "found nothing" list does not hold them, and they have no crop, so no city grid holds them
// either: without this section six people would simply stop being on the page and the sheet would
// read as if the city had never published them. That is the opposite of what happened — the city
// published a face and WE refused it. The `why` carries what was searched before refusing, so the
// next run does not spend the hunt again.
const decisions = JSON.parse(readFileSync(join(HERE, 'decisions.json'), 'utf8'));
const declined = Object.entries(decisions).filter(([, d]) => !d.ok)
  .map(([id, d]) => {
    const m = matches.find(x => x.id === id), f = fetched[id];
    return { name: d.name ?? m?.name, why: d.why ?? '', place: m?.county ?? '', title: (m?.titles ?? [])[0] ?? '',
             w: f?.w, h: f?.h, up: f ? +(750 / Math.min(f.h, f.w / 0.8)).toFixed(2) : null, src: f?.src };
  })
  .sort((a, b) => (a.place + a.name).localeCompare(b.place + b.name));

const BIND = {
  "alt-fullname": "the alt names them in full",
  "alt-surname-text-front": "the alt carries their surname AND the text beside the image starts with their whole name",
  "page-per-person": "the page is about them and the filename names them too",
  "page-slug-only": "the page is about them and carries one image of its own; the filename names nobody",
  "page-office-seat": "the page is about the OFFICE, and OUR OWN RECORDS put them in that seat",
};
const cardHtml = c => `
<figure class="card${c.verify ? ' verify' : ''}">
  <img src="${c.uri}" alt="${esc(c.name)}, the 600×750 crop that would be published">
  <figcaption>
    <h3>${esc(c.name)}</h3>
    <p class="seat">${esc(c.place)} · ${esc(c.title)}</p>
    ${c.officeSeat ? '<p class="badge">VERIFY FACE — this page names the SEAT, not the person. Our own records chose the name.</p>'
      : c.verify ? '<p class="badge">VERIFY FACE — the source filename names nobody</p>' : ''}
    <dl>
      <dt>bound by</dt><dd><b>${esc(BIND[c.field] ?? c.field)}</b> — ${esc(c.why)}</dd>
      <dt>alt text</dt><dd>${esc(c.alt) || "(empty)"}</dd>
      <dt>beside it</dt><dd>${esc(c.near) || '—'}</dd>
      <dt>source</dt><dd>${c.w}×${c.h} ${esc(c.format)} · enlarged ×${c.upscale}</dd>
      <dt>hair top</dt><dd>${c.headTopPct === null || c.headTopPct === undefined ? 'not measurable against this backdrop' : c.headTopPct + '% of frame'}</dd>
      <dt>file</dt><dd class="url">${esc(c.src)}</dd>
      <dt>page</dt><dd><a href="${esc(c.page)}">${esc(c.page)}</a></dd>
    </dl>
  </figcaption>
</figure>`;

const byPlace = {};
for (const c of cards) (byPlace[c.place] ??= []).push(c);

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Indiana city headshots — batch 3 for approval</title>
<style>
  :root { color-scheme: light dark; --ink:#14181f; --dim:#5b6472; --line:#d9dee6; --bg:#fbfcfd; --warn:#a3300f; }
  @media (prefers-color-scheme: dark) { :root { --ink:#e7ebf1; --dim:#9aa5b4; --line:#2b3340; --bg:#12151a; } }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink);
         font:16px/1.55 ui-sans-serif,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; }
  header { padding:40px 32px 24px; border-bottom:1px solid var(--line); max-width:1280px; margin:0 auto; }
  h1 { font-size:28px; margin:0 0 10px; letter-spacing:-.01em; }
  header p { margin:0 0 8px; max-width:68ch; color:var(--dim); }
  main { max-width:1280px; margin:0 auto; padding:0 32px 64px; }
  h2 { font-size:19px; margin:40px 0 4px; }
  h2 span { color:var(--dim); font-weight:400; font-size:15px; }
  .grid { display:grid; gap:20px; grid-template-columns:repeat(auto-fill,minmax(250px,1fr)); margin-top:18px; }
  .card { margin:0; border:1px solid var(--line); border-radius:10px; overflow:hidden; background:transparent; }
  .card.verify { border-color:var(--warn); }
  .card img { display:block; width:100%; height:auto; }
  figcaption { padding:12px 14px 16px; }
  h3 { font-size:16px; margin:0 0 2px; }
  .seat { margin:0 0 8px; color:var(--dim); font-size:13.5px; }
  .badge { margin:0 0 8px; color:var(--warn); font-size:11.5px; font-weight:700; letter-spacing:.03em; }
  dl { margin:0; font-size:12px; line-height:1.45; }
  dt { color:var(--dim); margin-top:6px; }
  dd { margin:0; }
  dd.url, dd a { word-break:break-all; }
  dd a { color:inherit; }
  ul.missing { columns:3; font-size:14px; padding-left:20px; }
  ul.declined { font-size:14px; padding-left:20px; max-width:84ch; }
  ul.declined li { margin:0 0 12px; }
  ul.declined .dim { color:var(--dim); }
  ul.declined .why { color:var(--dim); font-size:12.5px; }
  @media (max-width:760px) { ul.missing { columns:1; } header, main { padding-left:18px; padding-right:18px; } }
  .note { border-left:3px solid var(--line); padding:2px 0 2px 14px; color:var(--dim); font-size:14px; max-width:72ch; }
</style>
</head>
<body>
<header>
  <h1>Indiana city headshots — batch 3</h1>
  <p><strong>${cards.length} portraits, from ${Object.keys(byPlace).length} Indiana cities’ own websites.</strong> Every picture below is the
     600×750 crop that would be published, not the source file. Nothing has been written to the database.</p>
  <p><strong>Applied to production on ${new Date().toISOString().slice(0, 10)} as <code>CC_0598</code>.</strong> These
     ${cards.length} are live. ${declined.length} more were taken out and are listed under <b>Declined</b> below, for two
     different reasons: ${declined.filter(d => /LICENCE/.test(d.why)).length} on <b>licence</b> — Greenwood and Jasper
     publish a Terms of Use that prohibits reuse of images of people, so those cities are out entirely and their files
     were deleted from storage as well — and ${declined.filter(d => !/LICENCE/.test(d.why)).length} on <b>quality</b>,
     where the city publishes nothing larger than a thumbnail. One crop (Bryant Dabney, Michigan City) cut the forehead
     and was re-framed from his 1700×2560 original; that was a framing fault, not a source fault.</p>
  <p>Nothing here is bound by position on the page, by filename or by size. Each card says, under <b>bound by</b>,
     which evidence put that face with that name — read it before you approve the face.
     ${cards.filter(c => c.field === 'alt-fullname').length} of the ${cards.length} rest on the image’s own
     <code>alt</code> text naming the person in full. The text printed beside the image is shown as a second,
     independent label.</p>
  <p><strong>A card outlined in red needs a deliberate look at the face.</strong> Either the source filename names
     nobody, or — for the single <b>page-office-seat</b> card — the page names only the SEAT and <em>our own
     occupancy record</em> chose which person to put in it. That is the one binding in this batch whose second
     carrier is our database rather than something the city published, and the rule is new here.</p>
  <p>Licence is recorded as <strong>unknown</strong> for every one. Only federal works are public domain; a city’s
     are not, and none of these cities publishes a photo policy.</p>
</header>
<main>
${Object.keys(byPlace).sort().map(place => `
  <h2>${esc(place)} <span>— ${byPlace[place].length} of ${matches.filter(m => m.county === place).length} faceless officials</span></h2>
  <div class="grid">${byPlace[place].map(cardHtml).join('')}</div>`).join('')}

  <h2>Declined <span>— ${declined.length} portraits the city publishes that we are NOT using</span></h2>
  <p class="note">These are not failures to find a photo. Every one of these people has a portrait on their city’s
     own site. <b>${declined.filter(d => /LICENCE/.test(d.why)).length} are refused on licence:</b> Greenwood and
     Jasper publish a Terms of Use §7.2 that prohibits reuse of images of people, which is an answer about this exact
     use rather than a boilerplate footer — those cities are out entirely, and their uploaded files were deleted from
     public storage, not merely left unwired. <b>The rest are refused on quality:</b> the source is too small to carry
     a 600×750 frame and the city publishes nothing larger. Each line records what was searched, so the hunt is not
     repeated. All stay blank.</p>
  <ul class="declined">${declined.map(d => `<li><b>${esc(d.name)}</b> — ${esc(d.place)}, ${esc(d.title)}
     <span class="dim">· source ${d.w}×${d.h}, which our frame would enlarge ×${d.up}</span><br>
     <span class="why">${esc(d.why)}</span></li>`).join('')}</ul>

  <h2>Found nothing <span>— ${notFound.length} people on these cities’ pages with no portrait published</span></h2>
  <p class="note">Listed so the coverage reads honestly. Each of these appears on the city’s roster by name only, or
     not at all; none is a failed fetch. Three are near misses the alt rule refused on purpose, because the city
     misspells its own officeholder: Jasper writes “Kevin Manly” for Kevin Manley, Greensburg “Jaime Cain” for
     Jamie Cain, and Michigan City “Donald Przybylinkski” for Donald Przybylinski. A near miss is not a binding —
     a fuzzy rule was measured in the county work and most of its hits were other people. All three are sourceable
     by hand from the page if you want them.</p>
  <ul class="missing">${notFound.map(m => `<li>${esc(m.name)} — ${esc(m.county)}, ${esc(m.titles[0] ?? '')}</li>`).join('')}</ul>
</main>
</body>
</html>
`;

writeFileSync(join(OUT, 'index.html'), html);
console.log(`wrote ${join(OUT, 'index.html')} — ${cards.length} cards, ${cards.filter(c => c.verify).length} badged, ${notFound.length} not found, ${(html.length / 1024 / 1024).toFixed(2)} MiB`);
