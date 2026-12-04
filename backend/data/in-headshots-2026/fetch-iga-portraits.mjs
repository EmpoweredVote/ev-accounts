// Indiana General Assembly 2027 member portraits, for the state legislators in the Indiana
// headshot queue. Run from this directory:  node fetch-iga-portraits.mjs
//
// It carries the three controls scripts/sweep-in-legislature-headshots.mjs and
// scripts/fetch-in-2027-transition-portraits.mjs paid for:
//
//   * iga.in.gov answers a non-browser client with HTTP 200, text/html and ~691 bytes of React
//     shell — FOR IMAGE URLS TOO. The status code reports success on the failing path, so a run
//     that is wholly blocked looks like a run where nobody has a portrait.
//   * The extension lies. A .jpg served as image/jpeg can be a PNG. Magic number is the answer.
//   * The control must be PAIRED. "No image" is satisfied when NOTHING returns an image, so a
//     positive arm alone cannot tell a blocked host from an empty one.
//
// 🔴 AND THE PLACEHOLDER. iga.in.gov answers a member with no portrait on file with the Indiana
// statehouse dome on marble — 686x886, a PNG served as image/jpeg. It is not a face, and no face
// detector is asked, because the file decodes perfectly. A batch catches it by sha collision only
// when TWO members get it; fetch one member alone and it sails through. It is pinned by identity
// here as well as by collision.
import fs from 'node:fs';
import crypto from 'node:crypto';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const img = (chamber, lpid) => `https://iga.in.gov/images/legislators/125/2027/${chamber}/${lpid}.jpg`;

const PLACEHOLDER_SHA = 'cc1c59ec61c5be8315015efdd69e6ce3430068f20b5fd579977ca25f9701dba5';

const sniff = b =>
  b.length < 12 ? null
  : b[0] === 0xff && b[1] === 0xd8 ? 'jpeg'
  : b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'png'
  : b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' ? 'webp'
  : null;

async function grab(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://iga.in.gov/legislative/2027/legislators' } });
  const b = Buffer.from(await r.arrayBuffer());
  return { status: r.status, ct: r.headers.get('content-type'), bytes: b.length, fmt: sniff(b), buf: b };
}

async function pairedControl(when) {
  // 🔴 The positive control is NOT one of the people under test. An earlier version used a member
  // who turned out to BE the placeholder, so it certified the dome as "decodes fine": a control
  // drawn from the data under test moves with the defect.
  const pos = await grab(img('house', 'legislator_mike_aylesworth_1'));
  const neg = await grab(img('house', 'legislator_not_a_real_person_9'));
  console.log(`CONTROL ${when}`);
  console.log(`  positive (a real lpid, MUST decode): ${pos.status} ${pos.ct} ${pos.bytes}B -> ${pos.fmt ?? 'NOT AN IMAGE'}`);
  console.log(`  negative (a bogus lpid, MUST NOT)  : ${neg.status} ${neg.ct} ${neg.bytes}B -> ${neg.fmt ?? 'not an image'}`);
  if (!pos.fmt) throw new Error(`CONTROL ${when} FAILED: the known-good portrait did not decode — this host is serving the shell, so every "no image" below would be a lie`);
  if (neg.fmt) throw new Error(`CONTROL ${when} FAILED: a bogus lpid decoded — the source serves a placeholder to anyone who asks`);
  const posSha = crypto.createHash('sha256').update(pos.buf).digest('hex');
  if (posSha === PLACEHOLDER_SHA) throw new Error(`CONTROL ${when} FAILED: the control member is ALSO the placeholder, so it proves nothing — pick another`);
  console.log(`  control sha ${posSha.slice(0, 12)} (differs from the placeholder)`);
}

// The three Indiana state legislators in in-headshot-queue-2026-12-04.json. Each lpid comes from
// the politician's own recorded `urls` entry, not from a name-to-slug guess.
const targets = [
  { name: 'John Reed',      politician_id: '3fcf8719-14ca-4160-9fb7-059f31d3b2bd', chamber: 'house', lpid: 'legislator_john_reed_1',      seat: 'Indiana House 58' },
  { name: 'Kellie Streeter', politician_id: '65aadaef-c855-4fb7-907a-b7adae5d9559', chamber: 'house', lpid: 'legislator_kellie_streeter_1', seat: 'Indiana House 45' },
  { name: 'Randy Retter',   politician_id: 'a4fe4191-b012-433e-87f0-f910142e93be', chamber: 'house', lpid: 'legislator_randy_retter_1',   seat: 'Indiana House 56' },
];

await pairedControl('before');
fs.mkdirSync('raw', { recursive: true });
const shas = new Map();
const out = [];
for (const t of targets) {
  const url = img(t.chamber, t.lpid);
  const g = await grab(url);
  const rec = { ...t, url, status: g.status, bytes: g.bytes, fmt: g.fmt };
  if (g.fmt) {
    const sha = crypto.createHash('sha256').update(g.buf).digest('hex');
    rec.sha = sha;
    if (sha === PLACEHOLDER_SHA) rec.placeholder = true;
    if (shas.has(sha)) rec.duplicate_of = shas.get(sha);
    shas.set(sha, t.name);
    fs.writeFileSync(`raw/iga-${t.lpid}.bin`, g.buf);
  }
  out.push(rec);
  const tag = rec.placeholder ? '  🔴 THE DOME PLACEHOLDER, NOT A FACE'
    : rec.duplicate_of ? '  🔴 SAME BYTES AS ' + rec.duplicate_of : '';
  console.log(`${g.fmt ? 'OK  ' : 'FAIL'} ${t.name.padEnd(18)} ${g.status} ${String(g.bytes).padStart(7)}B ${g.fmt ?? 'NOT AN IMAGE'}${tag}`);
}
await pairedControl('after');

const dupes = out.filter(r => r.duplicate_of);
if (dupes.length) console.log(`\n🔴 ${dupes.length} portrait(s) share bytes with another member — that is a placeholder, not a face`);
fs.writeFileSync('iga-fetched-2026-12-04.json', JSON.stringify(out, null, 1));
const usable = out.filter(r => r.fmt && !r.placeholder && !r.duplicate_of);
console.log(`\n${usable.length} of ${out.length} are a real, distinct portrait`);
