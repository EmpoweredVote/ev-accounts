/**
 * match.mjs — pair harvested images with the people in targets.json by the NAME PRINTED BESIDE THE IMAGE.
 *
 * A field (alt, title, caption, the enclosing block's text, the file name) supports a person only when it
 * carries their LAST name and a FIRST name the person goes by (first_name, an alternate name, or a common
 * short form). A block that names two different targets is ambiguous and is not used, because that is the
 * shape of a roster row read in the wrong order. Position on the page is never evidence.
 *
 * Strength: alt/title/caption 3 · short enclosing block (<= 220 chars) 2 · file name 1.
 * Writes matches.json: per person, the ranked candidates; and prints a per-county summary.
 *   node data/in-county-deep-dive/headshots/match.mjs
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
// 🔴 EVERYONE in a county takes part in the "names someone else" tests; only people with no photo get candidates.
// Pass 2 (2026-11-29) filtered to no-photo people BEFORE those tests, so once Jordan Brewer had a portrait his name no
// longer counted as "someone else": Clinton's brewer.jpg, in a block naming three commissioners, was offered for Kevin
// Myers, and Decatur's "Brian Wenning" / "Gabriel Nobbe" alts were offered to Diane Hoeing Wenning and Rick Nobbe.
const targets = JSON.parse(readFileSync(join(HERE, 'targets.json'), 'utf8'));
const countyFiles = readdirSync(join(HERE, '..', 'counties')).map((f) => JSON.parse(readFileSync(join(HERE, '..', 'counties', f), 'utf8')));

const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const NICK = {
  william: ['bill', 'will', 'billy', 'willie'], robert: ['bob', 'rob', 'bobby', 'robbie'], james: ['jim', 'jimmy', 'jamie'], michael: ['mike', 'mick'],
  richard: ['rick', 'dick', 'rich', 'richie'], thomas: ['tom', 'tommy'], joseph: ['joe', 'joey'], charles: ['chuck', 'charlie'], david: ['dave'],
  daniel: ['dan', 'danny'], steven: ['steve'], stephen: ['steve'], timothy: ['tim'], gregory: ['greg'], jeffrey: ['jeff'], jeffery: ['jeff'],
  anthony: ['tony'], christopher: ['chris'], kenneth: ['ken', 'kenny'], ronald: ['ron', 'ronnie'], donald: ['don', 'donnie'], edward: ['ed', 'eddie', 'ted'],
  matthew: ['matt'], andrew: ['andy', 'drew'], patrick: ['pat'], patricia: ['pat', 'patty', 'trish'], jennifer: ['jen', 'jenny'], kimberly: ['kim'],
  katherine: ['kathy', 'kate', 'katie'], kathryn: ['kathy', 'kate'], catherine: ['cathy', 'kate'], elizabeth: ['liz', 'beth', 'betsy', 'libby'],
  margaret: ['peggy', 'maggie', 'meg'], deborah: ['deb', 'debbie'], debra: ['deb', 'debbie'], rebecca: ['becky', 'becca'], susan: ['sue', 'susie'],
  samuel: ['sam'], benjamin: ['ben'], nicholas: ['nick'], jonathan: ['jon'], joshua: ['josh'], zachary: ['zach', 'zack'], alexander: ['alex'],
  lawrence: ['larry'], gerald: ['jerry'], raymond: ['ray'], douglas: ['doug'], phillip: ['phil'], philip: ['phil'], frederick: ['fred'],
  leonard: ['len'], terrence: ['terry'], terry: ['terrence'], randall: ['randy'], rodney: ['rod'], eugene: ['gene'], harold: ['hal'],
  cynthia: ['cindy'], pamela: ['pam'], sandra: ['sandy'], barbara: ['barb'], victoria: ['vicki', 'vicky'], jacqueline: ['jackie'], christine: ['chris', 'christy'],
  theodore: ['ted'], bradley: ['brad'], gary: [], kevin: [], jacob: ['jake'], nathan: ['nate'], nathaniel: ['nate'], abigail: ['abby'], virginia: ['ginny'],
  stanley: ['stan'], allen: ['al'], albert: ['al'], vincent: ['vince'], dennis: [], frank: [], francis: ['frank'], kristopher: ['kris'], cristopher: ['chris'],
};

function personKeys(t, extraAlts) {
  const names = [t.full_name, `${t.first_name || ''} ${t.last_name || ''}`, ...(t.alternate_names || []), ...extraAlts].filter(Boolean).map(norm);
  const last = norm(t.last_name || t.full_name.split(' ').slice(-1)[0]).split(' ').filter((w) => !/^(jr|sr|ii|iii|iv)$/.test(w));
  const lastKey = last.join(' ') || norm(t.full_name).split(' ').slice(-1)[0];
  const firsts = new Set();
  for (const n of names) { const w = n.split(' ').filter((x) => !/^(jr|sr|ii|iii|iv|dr|mr|mrs|ms)$/.test(x)); if (w.length > 1) firsts.add(w[0]); }
  // quoted nicknames: Virginia "Ginny" Whipple
  for (const m of [t.full_name, ...(t.alternate_names || []), ...extraAlts].join(' ').matchAll(/["“(]([A-Za-z]+)["”)]/g)) firsts.add(norm(m[1]));
  for (const f of [...firsts]) { (NICK[f] || []).forEach((x) => firsts.add(x)); for (const [k, v] of Object.entries(NICK)) if (v.includes(f)) firsts.add(k); }
  return { lastKey, firsts: [...firsts].filter((f) => f.length >= 2) };
}
const has = (text, word) => new RegExp(`(^| )${word.replace(/ /g, ' ')}( |$)`).test(text);
const supports = (text, k) => has(text, k.lastKey) && k.firsts.some((f) => has(text, f));

const out = []; const summary = [];
for (const cf of countyFiles) {
  const hfile = join(HERE, 'harvest', `${cf.fips}.json`);
  const people = targets.filter((t) => t.terms.some((x) => x.county === `${cf.county} County, Indiana, US`));
  if (!existsSync(hfile)) { summary.push({ county: cf.county, people: people.length, harvested: false }); people.forEach((p) => out.push({ id: p.id, name: p.full_name, county: cf.county, cands: [] })); continue; }
  const h = JSON.parse(readFileSync(hfile, 'utf8'));
  const altsFor = (p) => cf.seats.filter((s) => norm(s.holder) === norm(p.full_name) || (s.alt || []).some((a) => norm(a) === norm(p.full_name)) || norm(s.successor || '') === norm(p.full_name))
    .flatMap((s) => [s.holder, ...(s.alt || [])]);
  const keyed = people.map((p) => ({ p, k: personKeys(p, altsFor(p)) }));
  const imgs = [];
  for (const pg of h.pages) for (const im of pg.imgs) {
    const r = im.w / im.h;
    if (Math.min(im.w, im.h) < 110 || r < 0.45 || r > 1.7 || /^data:/.test(im.src)) continue;
    imgs.push({ ...im, page: pg.finalUrl || pg.url });
  }
  let matched = 0;
  for (const { p, k } of keyed) {
    if (!p.no_photo) continue;
    const cands = [];
    for (const im of imgs) {
      const file = norm(decodeURIComponent((im.src.split('?')[0].split('/').pop() || '')).replace(/\.[a-z]+$/i, ''));
      const fields = [['alt', norm(im.alt), 3], ['title', norm(im.title), 3], ['caption', norm(im.caption), 3],
                      ['near', im.nearLen <= 220 ? norm(im.near) : '', 2], ['file', file, 1]];
      let best = null;
      for (const [f, txt, s] of fields) {
        if (!txt || !supports(txt, k)) continue;
        const others = keyed.filter((o) => o.p.id !== p.id && o.k.lastKey !== k.lastKey && supports(txt, o.k)).map((o) => o.p.full_name);
        if (others.length) continue; // a field naming two people is a roster row, not a caption
        if (!best || s > best.score) best = { field: f, score: s, text: txt.slice(0, 160) };
      }
      // file-name fallback: surname alone in the file name, with the surname unique among this county's targets
      if (!best && file && has(file, k.lastKey) && keyed.filter((o) => o.k.lastKey === k.lastKey).length === 1 && k.lastKey.length >= 4)
        best = { field: 'file-surname', score: 0.5, text: file };
      // 🔴 AN ALT OR FILE NAME NAMING SOMEONE ELSE OUTVOTES THE PAGE. White County's commissioner block for Kaleb Pass
      // carried an image whose alt is "JDavis": the block matched Pass, the image is labelled Davis.
      if (best && best.field !== 'alt') {
        const own = (norm(im.alt) + ' ' + file).replace(/ /g, '');
        const other = keyed.find((o) => o.p.id !== p.id && o.k.lastKey.length >= 4 && o.k.lastKey !== k.lastKey && own.includes(o.k.lastKey.replace(/ /g, '')) && !own.includes(k.lastKey.replace(/ /g, ''))
          // "Michael.webp" for Michael R. Bell is HIS first name, though it is Vickie E. Michael's surname
          && !k.firsts.some((f) => own.includes(f) && o.k.lastKey.replace(/ /g, '') === f));
        if (other) best = null;
        // an alt that names ANOTHER FULL PERSON and not this one: "Brian Wenning" offered to Diane Hoeing Wenning
        const altN = norm(im.alt);
        if (best && altN && !supports(altN, k) && keyed.some((o) => o.p.id !== p.id && supports(altN, o.k))) best = null;
      }
      if (best) cands.push({ ...best, src: im.src, srcset: im.srcset, link: im.link, w: im.w, h: im.h, page: im.page, near: im.near.slice(0, 160), alt: im.alt });
    }
    // dedupe by src, rank by strength then area
    const seen = new Set();
    const ranked = cands.sort((a, b) => b.score - a.score || b.w * b.h - a.w * a.h).filter((c) => (seen.has(c.src) ? false : seen.add(c.src)));
    if (ranked.length) matched++;
    out.push({ id: p.id, name: p.full_name, county: cf.county, fips: cf.fips, titles: p.terms.map((x) => x.title + (x.term_start ? ` (from ${x.term_start.slice?.(0, 10) ?? x.term_start})` : '')), cands: ranked });
  }
  summary.push({ county: cf.county, people: people.length, imgs: imgs.length, matched, pages: h.pages.length, errors: h.errors.length });
}
// one image claimed by two people: the strictly stronger claim keeps it, the weaker loses that candidate
// (e.g. "Michael.webp" captioned "Michael R. Bell" vs surname-only file match for Vickie E. Michael).
for (let pass = 0; pass < 3; pass++) {
  const claim = {};
  for (const o of out) if (o.cands[0]) (claim[o.cands[0].src] ||= []).push(o);
  for (const os of Object.values(claim)) {
    if (os.length < 2) continue;
    const top = Math.max(...os.map((o) => o.cands[0].score));
    const winners = os.filter((o) => o.cands[0].score === top);
    if (winners.length === 1) { for (const o of os) if (o !== winners[0]) { o.lost = [...(o.lost || []), o.cands[0].src]; o.cands.shift(); } }
    // an equal claim by two or more people is a stand-in image used in every slot (Pulaski's courthouse photo)
    else for (const o of os) { o.lost = [...(o.lost || []), 'PLACEHOLDER ' + o.cands[0].src]; o.cands.shift(); }
  }
}
// one image still claimed by two people is a defect until read
const bySrc = {};
for (const o of out) if (o.cands[0]) (bySrc[o.cands[0].src] ||= []).push(o.name);
const shared = Object.entries(bySrc).filter(([, v]) => v.length > 1);
writeFileSync(join(HERE, 'matches.json'), JSON.stringify(out, null, 1));
console.table(summary);
const strong = out.filter((o) => o.cands[0]?.score >= 2).length, weak = out.filter((o) => o.cands[0] && o.cands[0].score < 2).length;
console.log(`people ${out.length} · strong ${strong} · weak (file name only) ${weak} · none ${out.length - strong - weak} · top image shared by >1 person: ${shared.length}`);
shared.forEach(([s, v]) => console.log('  SHARED', v.join(' / '), s));
