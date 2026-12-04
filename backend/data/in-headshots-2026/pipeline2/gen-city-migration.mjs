/**
 * gen-city-migration.mjs — write the Indiana CITY headshot migration from uploaded.json.
 *   node data/in-headshots-2026/pipeline/gen-city-migration.mjs CC_0595
 *
 * Same proven write shape as CC_0548/CC_0575 — one politician_images row of type 'default' plus
 * both photo columns — with CC_0575's harder gates: every arm of the wiring check names itself,
 * because a swap, a wrong scalar and a wrong licence all failed on one indistinguishable message
 * the first time it was controlled.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const slot = process.argv[2];
if (!/^CC_\d{4}$/.test(slot || '')) { console.error('usage: gen-city-migration.mjs CC_NNNN [batchname]'); process.exit(2); }
// 🔴 The batch name is part of the FILENAME, and the filename is how a later session finds which
// rows this migration wrote. Two batches generated over one name would leave the second unable to
// say what the first did. It was hardcoded `batch1`; it is an argument now.
// 🔴🔴 THE HEADER TEMPLATE BELOW IS BATCH 1's PROSE, AND IT IS WRONG FOR EVERY OTHER BATCH.
//    It names Carmel, Hammond, Elkhart and Warsaw, states binding mode 1 as THE rule, quotes a
//    gap of 1,659 and reads those four cities' copyright footers. Generating CC_0596 reproduced
//    all of it over Lafayette and South Bend, which use different binding modes entirely and
//    publish different licence notices. A migration header is the record of WHY these rows were
//    written and is the only place the claim behind them can ever be checked again — one that
//    describes somebody else's batch is worse than none, because it reads as evidence.
// ▶ AFTER GENERATING, REWRITE THE PROSE FOR THIS BATCH, then assert no other batch's city is
//    named except beside its slot number. The counts, names, sizes and digest below are derived
//    from the data and are safe; everything in the comment block is not.
const batch = process.argv[3] || 'batch1';
if (!/^[a-z0-9]+$/.test(batch)) { console.error('batch name must be lowercase letters and digits'); process.exit(2); }

const rows = JSON.parse(readFileSync(join(HERE, 'uploaded.json'), 'utf8'))
  .filter(r => r.verified)
  .sort((a, b) => (a.county + a.name).localeCompare(b.county + b.name));
const framing = Object.fromEntries(JSON.parse(readFileSync(join(HERE, 'framing.json'), 'utf8')).map(r => [r.id, r]));

const q = s => `'${String(s).replace(/'/g, "''")}'`;
const lower = slot.toLowerCase();
const cities = [...new Set(rows.map(r => r.county))].sort();
const enlarged = rows.filter(r => r.scale > 1);
const maxScale = Math.max(...rows.map(r => r.scale));

// 🔴 THE SELECTION DIGEST. Pinned here and re-computed inside the transaction, so a row added,
// removed or repointed between generation and apply stops the file instead of running quietly.
const digest = createHash('md5')
  .update(rows.map(r => `${r.id}|${r.url}|${r.page}`).join('\n'))
  .digest('hex');

const values = rows.map(r => `    (${q(r.id)},${q(r.name)},${q(r.county)},${q(r.page)},${q(r.fetched)})`).join(',\n');

// A source filename that carries no part of the person's name is POSITIONAL — it encodes a seat,
// or nothing. Those cards were badged "verify face" on the sheet the operator approved.
const namesItself = r => {
  const u = decodeURIComponent(r.fetched).toLowerCase();
  return String(r.name).replace(/[.,]/g, ' ').split(/\s+/)
    .filter(w => w.length > 2 && !/^(jr|sr|iii|ii|iv)$/i.test(w))
    .some(w => u.includes(w.toLowerCase()));
};
const verifyCount = rows.filter(r => !namesItself(r)).length;

const perCity = cities.map(c => `--   ${c.padEnd(8)} ${String(rows.filter(r => r.county === c).length).padStart(2)}`).join('\n');
const list = rows.map(r => `--   ${r.county.padEnd(8)} ${r.name.padEnd(22)} ${r.title.padEnd(30)} ${String(r.srcW) + 'x' + r.srcH} source, x${r.scale} enlarged`).join('\n');

const sql = `-- ${slot}_in_city_headshots_${batch}.sql
-- ${slot}: headshots for ${rows.length} Indiana CITY officials — councillors, mayors and clerks of
-- ${cities.join(', ')} — every one of them in office TODAY and rendering no face on the live site.
--
${perCity}
--
-- WHY THE CITIES AND NOT THE COUNTIES. Measured 2026-12-04: 1,659 people in office in Indiana have
-- no face anywhere (county 1,335 · local 276 · judicial 27 · local_exec 8 · school 8 ·
-- state_lower 3 · state_exec 2). The COUNTY tier is not where the reachable work is — the county
-- deep dive swept all 92 counties' own sites three times (CC_0548, CC_0552, CC_0576) and took 274
-- of 1,768; what is left is not published by any government body. The LOCAL tier had never been
-- swept, and it has the cheap shape: whole councils of 8 to 11 people on one roster page.
--
-- SOURCE. Each city's OWN website, read 2026-12-04 with the full browser header set
-- (data/in-headshots-2026/city-rosters.json names every page; probe.mjs is the reader).
--
-- 🔴 THE BINDING RULE: a portrait is accepted for a person ONLY where the image's own \`alt\`
--    attribute carries that person's FULL NAME as we hold it. Never by position on the page, never
--    by DOM ancestry, never by filename, never by size — every one of those has bound the wrong
--    face before, and on one Fulton County roster the RIGHT portrait was the SMALLEST file on the
--    page. A surname alone is not a person either; in-county-deep-dive measured a surname-only
--    rule and rejected it because most hits were other people.
--    Controls in harvest-cities.mjs, each able to fail alone: a person from another Indiana city
--    must not match this page (0 did); a name nobody holds must not match (0 did); no image may
--    bind to two people and no person to two images; at least one city must yield.
--
-- ⚠ A PAGE THAT NAMES PEOPLE IS NOT A PAGE THAT PICTURES THEM. Of 23 cities probed, Kokomo names
--   10 of its 11 and all sixteen of its images are chrome icons; Lawrence names 11 of 11 and
--   carries one GROUP photograph; New Albany names 9 and carries two images. None yields anything.
--   Four cities publish named portraits, and this file is those four.
--
-- EVERY IMAGE WAS LOOKED AT. Nothing we run asks whether a file contains a face. All ${rows.length} sources
-- were read as pictures on two contact sheets, and all ${rows.length} finished crops on a proof sheet: each is
-- one person, face whole, not a seal, badge, group photo or building. ${verifyCount} of the ${rows.length} carry a source
-- filename that names nobody (a bare CivicPlus documentID), and those cards were badged
-- "verify face" on the sheet the operator approved, with the flag visible.
--
-- 🔴 THE HEADROOM NUMBER IS WRONG ON HALF OF THEM, WHICH IS WHY framing.mjs DRAWS IT ON THE PICTURE.
--    The head-top scan takes the frame's own top corners as the backdrop, so against an Indiana
--    flag or a dark studio sweep it returns 0% and it flagged 16 of ${rows.length}. The drawn line shows every
--    head whole with real headroom. The picture is the check; the number is a prompt to look.
--
-- PROCESSING (@napi-rs/canvas, JPEG q90): alpha flattened onto WHITE — never removeAlpha, which
-- leaves the arbitrary RGB under transparent pixels and manufactures a flat coloured matte in all
-- four corners — then a 4:5 window on the head and shoulders, stepped resize to 600x750.
-- ${enlarged.length} of ${rows.length} are enlarged, up to x${maxScale.toFixed(2)}, which is inside the operator's 2026-11-29 ruling that a
-- soft enlargement beats no photo when it is the only source. CivicPlus ImageRepository ignores
-- every resize parameter (&maxWidth, &width, &size, &w all return byte-identical output), so
-- Carmel's and Warsaw's 200px files ARE the originals, not thumbnails we failed to escape.
--
-- STORAGE. Uploaded as NEW objects politician_photos/<politician id>-headshot.jpg (x-upsert false:
-- our storage overwrites in place at the same URL, so an upsert could silently replace a picture
-- somebody has already reviewed). Each public copy was then re-downloaded and byte-compared with
-- the local file: ${rows.length} of ${rows.length} identical. 🔴 A 200 is not evidence, so the check is paired — a key
-- that does not exist answers HTTP 400 with a body claiming 404/NoSuchKey, and that was watched.
--
-- 🔴 LICENCE IS \`unknown\`, AND THAT IS A READ RESULT, NOT A DEFAULT. Only FEDERAL works are public
--    domain (17 USC §105); a city's are not. Read 2026-12-04: Elkhart and Warsaw state nothing;
--    Hammond carries a bare "Copyright © 2024-2026 City of Hammond, Indiana" footer, which is a
--    positive reservation and not silence; Carmel links a "Copyright Notices" page whose body is a
--    CivicPlus widget shell with no reproduction clause readable in it. None of the four publishes
--    a photo policy. An \`unknown\` is findable by the query that looks for missing provenance; a
--    guessed \`public_domain\` tells the public it may reuse a photograph nobody cleared.
--
-- 🔴 BOTH COLUMNS ARE WRITTEN. The browse grid reads politician_images[] and the scalar is only its
--    fallback; the profile and the address-search path read COALESCE(photo_custom_url,
--    photo_origin_url). Writing one and not the other renders a correct API response and a blank
--    face — measured, CC_0195 moved nothing a voter saw.
--
-- 🔴 OVERWRITTEN VALUES: NONE. All ${rows.length} people carry photo_custom_url IS NULL, photo_origin_url IS
--    NULL and zero politician_images rows of ANY type before this file runs, and P3 refuses unless
--    that is still true at apply time.
--
-- THE PEOPLE, AND THE SOURCE SIZE BEHIND EACH:
${list}
--
-- Evidence: backend/data/in-headshots-2026/ — the queue and its control, the roster probes, the
-- harvest report, fetched.json (sha256 of every source), cropped.json, uploaded.json, framing.json,
-- and the contact sheet the operator approved.
-- Apply with: node scripts/apply-migration-file.mjs migrations/${slot}_in_city_headshots_${batch}.sql
BEGIN;

CREATE TEMP TABLE ${lower}_in ON COMMIT DROP AS
SELECT v.pid::uuid AS pid, v.name, v.city, v.page, v.src,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/'
         || v.pid || '-headshot.jpg' AS url
  FROM (VALUES
${values}
  ) AS v(pid, name, city, page, src);

-- 🔴 The state of every OTHER Indiana officeholder's photo, pinned before the write. V4 re-reads it
-- after. A wiring check can pass while an unrelated row moves, and nothing else here would see it.
CREATE TEMP TABLE ${lower}_others ON COMMIT DROP AS
SELECT DISTINCT p.id,
       p.photo_custom_url,
       p.photo_origin_url,
       (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) AS n_img
  FROM essentials.office_current_holder och
  JOIN essentials.offices o   ON o.id = och.office_id
  JOIN essentials.districts d ON d.id = o.district_id
  JOIN essentials.politicians p ON p.id = och.politician_id
 WHERE lower(d.state) = 'in'
   AND p.id NOT IN (SELECT pid FROM ${lower}_in);

-- ─── Preconditions ───
DO $$
DECLARE n int; got text; bad text;
BEGIN
  -- P1 the file is the file that was reviewed
  SELECT count(*) INTO n FROM ${lower}_in;
  IF n <> ${rows.length} THEN RAISE EXCEPTION '${slot} P1: expected ${rows.length} rows, have %', n; END IF;
  SELECT md5(string_agg(t.pid::text || '|' || t.url || '|' || t.page, E'\\n' ORDER BY t.city, t.name))
    INTO got FROM ${lower}_in t;
  IF got <> ${q(digest)} THEN
    RAISE EXCEPTION '${slot} P1: selection digest is % but this file was reviewed as %', got, ${q(digest)};
  END IF;

  -- P2 every person exists, is active, and is still the person whose face was approved
  SELECT string_agg(t.name, ', ') INTO bad
    FROM ${lower}_in t LEFT JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.id IS NULL OR NOT p.is_active OR p.full_name IS DISTINCT FROM t.name;
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} P2: missing, inactive or renamed: %', bad; END IF;

  -- P3 nothing is overwritten
  SELECT string_agg(t.name, ', ') INTO bad
    FROM ${lower}_in t JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.photo_custom_url IS NOT NULL
      OR p.photo_origin_url IS NOT NULL
      OR EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} P3: already carries a photo, refusing to overwrite: %', bad; END IF;

  -- P4 every file name carries ITS OWN person's id. The identity swap leaves the row count, the
  -- type and the licence all correct and is invisible to a count.
  SELECT string_agg(t.name, ', ') INTO bad
    FROM ${lower}_in t WHERE position(t.pid::text in t.url) = 0;
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} P4: file does not carry this person''s own id: %', bad; END IF;

  -- P5 these are Indiana city officials in office today, which is the scope this file claims
  SELECT string_agg(t.name, ', ') INTO bad
    FROM ${lower}_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o   ON o.id = och.office_id
       JOIN essentials.districts d ON d.id = o.district_id
      WHERE och.politician_id = t.pid
        AND lower(d.state) = 'in'
        AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'));
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} P5: not an Indiana city officeholder today: %', bad; END IF;

  RAISE NOTICE '${slot} preconditions OK: ${rows.length} people, none carrying any photo, digest %', got;
END $$;

-- ─── The write ───
INSERT INTO essentials.politician_images (politician_id, url, type, photo_license)
SELECT t.pid, t.url, 'default', 'unknown' FROM ${lower}_in t;

UPDATE essentials.politicians p
   SET photo_custom_url = t.url,
       photo_origin_url = t.page
  FROM ${lower}_in t
 WHERE p.id = t.pid;

-- ─── Post-verify ───
DO $$
DECLARE bad text; n int;
BEGIN
  -- V1 exactly one image row each, and each arm of "wired" names itself. A control that fails
  -- correctly but for the wrong property still misses the defect.
  SELECT string_agg(t.name || ' (' || concat_ws('; ',
           CASE WHEN (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = t.pid) <> 1
                THEN 'image rows=' || (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = t.pid) END,
           CASE WHEN i2.type IS DISTINCT FROM 'default' THEN 'type=' || coalesce(i2.type, '(null)') END,
           CASE WHEN i2.photo_license IS DISTINCT FROM 'unknown' THEN 'licence=' || coalesce(i2.photo_license, '(null)') END,
           CASE WHEN i2.url IS DISTINCT FROM t.url THEN 'url=' || coalesce(i2.url, '(null)') END,
           CASE WHEN position(t.pid::text in coalesce(i2.url, '')) = 0 THEN 'url points at another person''s file' END
         ) || ')', ', ')
    INTO bad
    FROM ${lower}_in t
    LEFT JOIN essentials.politician_images i2 ON i2.politician_id = t.pid
   WHERE (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = t.pid) <> 1
      OR i2.type IS DISTINCT FROM 'default'
      OR i2.photo_license IS DISTINCT FROM 'unknown'
      OR i2.url IS DISTINCT FROM t.url
      OR position(t.pid::text in coalesce(i2.url, '')) = 0;
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} V1: image row wrong for %', bad; END IF;

  -- V2 both columns, each arm named
  SELECT string_agg(t.name || ' (' || concat_ws('; ',
           CASE WHEN p.photo_custom_url IS DISTINCT FROM t.url THEN 'photo_custom_url=' || coalesce(p.photo_custom_url, '(null)') END,
           CASE WHEN p.photo_origin_url IS DISTINCT FROM t.page THEN 'photo_origin_url=' || coalesce(p.photo_origin_url, '(null)') END
         ) || ')', ', ')
    INTO bad
    FROM ${lower}_in t JOIN essentials.politicians p ON p.id = t.pid
   WHERE p.photo_custom_url IS DISTINCT FROM t.url OR p.photo_origin_url IS DISTINCT FROM t.page;
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} V2: scalar columns wrong for %', bad; END IF;

  -- V3 the scalar and the image row agree, which is the pair the grid and the profile disagree on
  SELECT count(*) INTO n
    FROM ${lower}_in t
    JOIN essentials.politicians p ON p.id = t.pid
    JOIN essentials.politician_images i ON i.politician_id = t.pid AND i.type = 'default'
   WHERE p.photo_custom_url = i.url;
  IF n <> ${rows.length} THEN RAISE EXCEPTION '${slot} V3: only % of ${rows.length} have the scalar and the default image row agreeing', n; END IF;

  -- V4 nobody else moved
  SELECT string_agg(o.id::text, ', ') INTO bad
    FROM ${lower}_others o JOIN essentials.politicians p ON p.id = o.id
   WHERE p.photo_custom_url IS DISTINCT FROM o.photo_custom_url
      OR p.photo_origin_url IS DISTINCT FROM o.photo_origin_url
      OR (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = p.id) <> o.n_img;
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} V4: an Indiana officeholder OUTSIDE this file changed: %', bad; END IF;

  SELECT count(*) INTO n FROM ${lower}_others;
  RAISE NOTICE '${slot} OK: ${rows.length} Indiana city headshots wired, licence unknown, both columns written; % other Indiana officeholders unchanged', n;
END $$;

COMMIT;
`;

const file = join(HERE, '..', '..', '..', 'migrations', `${slot}_in_city_headshots_${batch}.sql`);
writeFileSync(file, sql);
console.log(`wrote ${file}`);
console.log(`${rows.length} people across ${cities.length} cities · digest ${digest}`);
