/**
 * gen-migration.mjs — write the headshot migration for every VERIFIED upload in uploaded.json.
 *   node data/in-county-deep-dive/headshots/gen-migration.mjs <SLOT e.g. CC_0548> [--ids-from <file>]
 * Same shape as CC_0532: a politician_images row plus photo_custom_url / photo_origin_url, written only where the
 * person still has no image at all (NOT EXISTS / IS NULL guards), then a post-check that every row is wired.
 * Image ids are deterministic (uuid v5-style from the politician id) so a re-generation is byte-stable.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const slot = process.argv[2];
if (!/^CC_\d{4}$/.test(slot || '')) { console.error('usage: gen-migration.mjs CC_NNNN'); process.exit(2); }
const MIG = join(HERE, '..', '..', '..', 'migrations');
// --only-cropped: just this round (the ids in cropped.json), so a later pass does not re-list people an earlier
// migration already wired. --extra-header <file>: a paragraph describing this pass, inserted into the header.
const onlyCropped = process.argv.includes('--only-cropped');
const extraHeaderFile = process.argv.includes('--extra-header') ? process.argv[process.argv.indexOf('--extra-header') + 1] : null;
const cropIds = new Set(JSON.parse(readFileSync(join(HERE, 'cropped.json'), 'utf8')).map((r) => r.id));
const rows = JSON.parse(readFileSync(join(HERE, 'uploaded.json'), 'utf8')).filter((r) => r.verified && (!onlyCropped || cropIds.has(r.id)))
  .sort((a, b) => (a.county + a.name).localeCompare(b.county + b.name));
const extraHeader = extraHeaderFile ? readFileSync(extraHeaderFile, 'utf8').trimEnd().split('\n').map((l) => `-- ${l}`.trimEnd()).join('\n') + '\n--\n' : '';
const decisions = JSON.parse(readFileSync(join(HERE, 'decisions.json'), 'utf8'));
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const imgId = (pid) => { const h = createHash('sha1').update(`in-county-headshot:${pid}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const counties = [...new Set(rows.map((r) => r.county))];
const enlarged = rows.filter((r) => r.scale > 1);

const values = rows.map((r) => {
  const lic = `${r.county} County, Indiana official portrait (${host(r.page)}, read 2026-11-28/29; matched by the name printed beside the image); `
    + `${r.srcW}x${r.srcH} original cropped ${r.crop} to 4:5 and scaled x${r.scale} to 600x750, nothing composited. `
    + (/Portraits by Lori/.test(decisions[r.id]?.note ?? '') ? 'The page credits its photos: "Photos donated by Portraits by Lori". ' : 'No rights statement found on the page. ')
    + `(${slot})`;
  return `    (${q(imgId(r.id))},${q(r.id)},${q(r.name)},${q(r.page)},${q(lic)})`;
}).join(',\n');

const sql = `-- ${slot}_in_county_officials_headshots.sql
-- ${slot}: headshots for ${rows.length} Indiana county officials seeded by CC_0537–CC_0545 and CC_0547 (the county deep dive),
-- across ${counties.length} counties. Requires those migrations applied (they are, 2026-11-28).
--
${extraHeader}-- SOURCE. Each county's OWN website, crawled 2026-11-28/29 with headless Chrome
-- (backend/data/in-county-deep-dive/headshots/harvest.mjs). A portrait was matched to a person only by the NAME PRINTED
-- BESIDE IT — the image's alt text, title, caption, or the smallest enclosing block of text — carrying the person's last
-- name and a first name they go by (match.mjs). Position on a page was never evidence (GA-3), a block naming two people
-- was not used, and an image claimed equally by two people was treated as a stand-in and dropped (Pulaski's courthouse
-- photo, Benton's silhouettes).
--
-- REVIEW. Every candidate was looked at on a labelled contact sheet against the name beside it. Rejected: placeholders and
-- silhouettes, office icons, badges, stock images, buildings, group photos, cut-outs on drawn graphics, and monochrome
-- (headshot_crop.py's test: mean chroma < 6 and >= 90% neutral pixels). Decisions per person: headshots/decisions.json;
-- what was fetched, from where, with sha256 of the source bytes: headshots/fetched.json.
-- OPERATOR RULINGS (Chris Cantrell, 2026-11-29):
--   1. A small thumbnail is used, enlarged, when it is the only source ("use the soft version if that's our only
--      option"). Many county sites publish only 125-250px images, so those portraits are visibly soft; the scale of
--      each is in its photo_license text. The fetch tried a linked full-size file and the largest srcset entry first.
--   2. A disc crop on a matte is cut to a 4:5 rectangle INSCRIBED in the circle, so no matte is kept ("circle crops
--      should be cropped to 4:5"). ${rows.filter((r) => decisions[r.id]?.disc).length} portraits; a sheriff's badge drawn inside the circle is kept out of frame
--      where the crop allows.
-- Processing (@napi-rs/canvas, JPEG q90): alpha flattened onto white, a 4:5 window placed by eye on the head and
-- shoulders, stepped resize to 600x750. ${enlarged.length} of ${rows.length} are enlarged (max x${Math.max(...rows.map((r) => r.scale)).toFixed(2)}); the rest are downscaled.
-- Uploaded as NEW objects politician_photos/<politician id>-headshot.jpg (x-upsert false); each public copy re-downloaded
-- and byte-compared with the local file (sha256 per person in headshots/uploaded.json; copies in headshots/out/).
-- ⚠ check-portrait-framing.mjs / check-headshot-faces.py not run (no ffmpeg / Python on this machine); by-eye review only.
--
-- OVERWRITTEN VALUES: none. Every write is guarded: the image row only where the person has NO politician_images row, the
-- two photo columns only where both are NULL. Every person here had neither when this file was generated.
BEGIN;

CREATE TEMP TABLE ${slot.toLowerCase()}_new ON COMMIT DROP AS
SELECT v.img::uuid AS img_id, v.pid::uuid AS pid, v.name, v.page,
       'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos/' || v.pid || '-headshot.jpg' AS url,
       v.lic
  FROM (VALUES
${values}
  ) AS v(img, pid, name, page, lic);

DO $$
DECLARE n int; bad text;
BEGIN
  SELECT count(*) INTO n FROM ${slot.toLowerCase()}_new;
  IF n <> ${rows.length} THEN RAISE EXCEPTION '${slot}: expected ${rows.length} rows, have %', n; END IF;
  SELECT string_agg(t.name, ', ') INTO bad FROM ${slot.toLowerCase()}_new t
    LEFT JOIN essentials.politicians p ON p.id = t.pid WHERE p.id IS NULL OR p.full_name IS DISTINCT FROM t.name;
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot} precondition: person missing or renamed: %', bad; END IF;
END $$;

INSERT INTO essentials.politician_images (id, politician_id, url, type, photo_license)
SELECT n.img_id, n.pid, n.url, 'default', n.lic
  FROM ${slot.toLowerCase()}_new n
 WHERE NOT EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = n.pid);

UPDATE essentials.politicians p
   SET photo_custom_url = n.url, photo_origin_url = n.page
  FROM ${slot.toLowerCase()}_new n
 WHERE p.id = n.pid AND p.photo_custom_url IS NULL AND p.photo_origin_url IS NULL;

DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(n.name, ', ') INTO bad
    FROM ${slot.toLowerCase()}_new n JOIN essentials.politicians p ON p.id = n.pid
   WHERE (SELECT count(*) FROM essentials.politician_images i WHERE i.politician_id = n.pid AND i.id = n.img_id AND i.url = n.url) <> 1
      OR p.photo_custom_url IS DISTINCT FROM n.url
      OR p.photo_origin_url IS DISTINCT FROM n.page;
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${slot}: image wiring wrong for: %', bad; END IF;
  RAISE NOTICE '${slot} OK: ${rows.length} Indiana county headshots wired';
END $$;

COMMIT;
`;
const file = join(MIG, `${slot}_in_county_officials_headshots.sql`);
writeFileSync(file, sql);
console.log(`wrote ${file}: ${rows.length} people, ${counties.length} counties`);
