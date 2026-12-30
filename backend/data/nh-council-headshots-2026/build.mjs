/**
 * build.mjs <scratch dir> <photo slot> <contact slot>
 * Uploads the 4 approved New Hampshire Executive Council crops (NEW objects only), requires each public copy to be
 * byte-identical, then writes sources.json, the photo migration and the migration that schedules the office contacts.
 * Run with: node --env-file=<backend/.env> build.mjs ...
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), [S, PH, CT] = process.argv.slice(2);
const PUBLIC = 'https://kxsdzaojfaibhuzmclfq.storage.supabase.co/storage/v1/object/public/politician_photos';
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: KEY } = process.env;
if (!SUPABASE_URL || !KEY || !CT) throw new Error('storage settings or arguments missing');
const sha = (b) => createHash('sha256').update(b).digest('hex'), q = (s) => `'${s.replaceAll("'", "''")}'`;
const raw = JSON.parse(readFileSync(join(S, 'raw.json'), 'utf8')), crop = JSON.parse(readFileSync(join(S, 'crop.json'), 'utf8'));
const NONE = 'no copyright line or photo restriction found on the page, read 2026-12-30';
const P = [
  ['bay', '8c159f53-b37b-40a3-a465-235e04ee08bd', 'Luz Bay', 1, 'https://www.luzbay.run/', 'press_use', NONE],
  ['sheldon', '75f1c633-3fbd-40b6-92b7-f55db538a948', 'Lisa Kennedy Sheldon', 3, 'https://www.lisakennedysheldon.com/about', 'press_use', NONE + '; none in the site terms either'],
  ['oconnell', '37e4d54a-19f8-4b87-a1d5-1969ef5fad75', "Jim O'Connell", 4, 'https://oconnellfornh.com/', 'press_use', NONE + '. The file is in this campaign site\'s own media library, not on its front page'],
  ['levesque', 'bd94e86c-010f-4493-a519-72eeed4e8b04', 'Melanie Levesque', 5, 'https://www.melaniefornh.com/', 'unknown', 'leftover template copyright line, no photo terms: "2035 by Business Name. Made with Wix Studio"'],
];
const rows = [];
for (const [key, id, name, district, page, license, license_basis] of P) {
  const body = readFileSync(join(S, 'out', `${key}.jpg`)), src = readFileSync(join(S, 'raw', crop[key].file)), file = `${id}-headshot.jpg`;
  const image = raw[crop[key].file]?.[0] ?? (/https:\/\/run\.imgix\.net\/[^\s"'<>()\\]*2fe69940[^\s"'<>()\\]*w=2048[^\s"'<>()\\]*/.exec(readFileSync(join(S, 'p/lks_about.html'), 'utf8').replaceAll('&amp;', '&'))?.[0]);
  if (!image) throw new Error('no image url ' + key);
  const up = await fetch(`${SUPABASE_URL}/storage/v1/object/politician_photos/${file}`, { method: 'POST', body,
    headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': 'image/jpeg', 'x-upsert': 'false', 'Cache-Control': 'max-age=31536000' } });
  const t = await up.text();
  if (!up.ok && !/already exists|Duplicate/i.test(t)) throw new Error(`upload ${name} ${up.status} ${t.slice(0, 120)}`);
  const got = Buffer.from(await (await fetch(`${PUBLIC}/${file}?v=${Date.now()}`)).arrayBuffer());
  if (sha(got) !== sha(body)) throw new Error('public copy differs: ' + name);
  rows.push({ id, name, district, page, image, license, license_basis, source_sha256: sha(src), source_size: crop[key].size, crop: crop[key].crop, scale: crop[key].scale, sha256: sha(body) });
}
writeFileSync(join(HERE, 'sources.json'), JSON.stringify(rows, null, 1) + '\n');
console.log('uploaded and verified', rows.length);

const M = join(HERE, '../../migrations'), pl = PH.toLowerCase(), cl = CT.toLowerCase();
writeFileSync(join(M, `${PH}_nh_executive_council_headshots.sql`), `-- ${PH}: headshots for the 4 new New Hampshire Executive Councilors, in office from 2027-01-07 (seated by CC_0643).
--
-- STATUS: see the applied migration.
-- APPROVAL: the operator approved all 4 finished crops on one contact sheet on 2026-12-30. The uploaded files are those crops;
-- each public copy was downloaded again and is byte-identical.
-- SOURCE AND RIGHTS (image file, sha256 and crop: backend/data/nh-council-headshots-2026/sources.json):
${rows.map((r) => `--   ${r.name}: ${r.page}\n--     ${r.license}: ${r.license_basis}`).join('\n')}
-- OVERWRITTEN VALUES: NONE. P1 refuses anybody who already has a photo, an origin page or an image row.
-- ROLLBACK: for these 4 ids, delete the politician_images row and set photo_custom_url and photo_origin_url NULL.
BEGIN;

CREATE TEMP TABLE ${pl}_in ON COMMIT DROP AS
SELECT v.pid::uuid AS pid, v.name, v.title, v.page, v.lic, '${PUBLIC}/' || v.pid || '-headshot.jpg' AS url
  FROM (VALUES
${rows.map((r) => `    (${[r.id, r.name, `Executive Councilor, District ${r.district}`, r.page, r.license].map(q).join(', ')})`).join(',\n')}
  ) AS v(pid, name, title, page, lic);

CREATE TEMP TABLE ${pl}_before ON COMMIT DROP AS SELECT count(*) AS n FROM essentials.politician_images;

DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(t.name, ', ') INTO bad FROM ${pl}_in t
   WHERE NOT EXISTS (SELECT 1 FROM essentials.politicians p WHERE p.id = t.pid AND p.is_active AND p.full_name = t.name
                       AND p.photo_custom_url IS NULL AND p.photo_origin_url IS NULL)
      OR EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${PH} P1: missing, renamed, or already has a photo: %', bad; END IF;
  SELECT string_agg(t.name, ', ') INTO bad FROM ${pl}_in t
   WHERE NOT EXISTS (SELECT 1 FROM essentials.office_terms ot JOIN essentials.offices o ON o.id = ot.office_id AND o.title = t.title
       JOIN essentials.districts d ON d.id = o.district_id AND lower(d.state) = 'nh'
      WHERE ot.politician_id = t.pid AND ot.term_start = DATE '2027-01-07');
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${PH} P2: does not take the stated seat: %', bad; END IF;
END $$;

INSERT INTO essentials.politician_images (politician_id, url, type, photo_license) SELECT pid, url, 'default', lic FROM ${pl}_in;
UPDATE essentials.politicians p SET photo_custom_url = t.url, photo_origin_url = t.page FROM ${pl}_in t WHERE p.id = t.pid;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ${pl}_in t
    JOIN essentials.politicians p ON p.id = t.pid AND p.photo_custom_url = t.url AND p.photo_origin_url = t.page
    JOIN essentials.politician_images i ON i.politician_id = t.pid AND i.type = 'default' AND i.url = t.url AND i.photo_license = t.lic;
  IF n <> 4 THEN RAISE EXCEPTION '${PH} V1: only % of 4 fully wired', n; END IF;
  SELECT (SELECT count(*) FROM essentials.politician_images) - b.n INTO n FROM ${pl}_before b;
  IF n <> 4 THEN RAISE EXCEPTION '${PH} V2: % image rows added, expected 4', n; END IF;
  RAISE NOTICE '${PH} OK: 4 headshots wired';
END $$;

COMMIT;
`);
writeFileSync(join(M, `${CT}_schedule_nh_executive_council_contacts.sql`), `-- ${CT}: office contact details for the 4 new New Hampshire Executive Councilors, added by pg_cron on 2027-01-07.
--
-- STATUS: see the applied migration. Apply as postgres: ev_api cannot schedule.
-- WHY SCHEDULED: these are the OFFICE's details. Until January 7 they still reach the outgoing councilors.
-- Job dated-act-${cl.replace('_', '-')}, first run 2027-01-07 20:30 UTC (3:30pm in Concord, after the 11:30am inauguration), then daily to
-- January 16. One transaction: a refusal writes nothing, keeps the job and tries again the next day. It refuses if anybody does
-- not hold the seat, or already has contact details. It removes itself when it succeeds. It cannot see who was sworn in.
-- SOURCE: https://www.council.nh.gov/ (page footer, on every district page), read 2026-12-30. The council prints one shared
-- phone, email and address for all five councilors. The city is held in address3, as existing rows do.
-- CHECK after the date: SELECT jobname FROM cron.job WHERE jobname = 'dated-act-${cl.replace('_', '-')}'; a finished act is gone.
-- ROLLBACK: SELECT cron.unschedule('dated-act-${cl.replace('_', '-')}'); once it has run, delete the contacts whose source ends '(${CT})'
--   and the addresses of the same people.
-- @profile-decision: no-newcomer — seats nobody
BEGIN;

DO $p$
BEGIN
  IF CURRENT_DATE >= DATE '2027-01-07' THEN RAISE EXCEPTION '${CT} P1: today is %; do it by hand', CURRENT_DATE; END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'dated-act-${cl.replace('_', '-')}') THEN RAISE EXCEPTION '${CT} P2: the job already exists'; END IF;
  IF current_setting('cron.use_background_workers') <> 'off' OR current_setting('cron.timezone') <> 'GMT' THEN
    RAISE EXCEPTION '${CT} P3: pg_cron settings changed; re-check that a command is one transaction and times are UTC';
  END IF;
END $p$;

SELECT cron.schedule('dated-act-${cl.replace('_', '-')}', '30 20 7-16 1 *', $job$
DO $window$ BEGIN
  IF CURRENT_DATE < DATE '2027-01-07' OR CURRENT_DATE >= DATE '2027-02-01' THEN
    RAISE EXCEPTION '${CT}: today is %, outside its window from 2027-01-07 to 2027-01-31', CURRENT_DATE;
  END IF;
END $window$;
CREATE TEMP TABLE ${cl}_in (pid uuid, name text, district int) ON COMMIT DROP;
INSERT INTO ${cl}_in VALUES
${rows.map((r) => `  (${q(r.id)}, ${q(r.name)}, ${r.district})`).join(',\n')};
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(t.name, ', ') INTO bad FROM ${cl}_in t
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder h
       JOIN essentials.offices o ON o.id = h.office_id AND o.title = 'Executive Councilor, District ' || t.district
       JOIN essentials.districts d ON d.id = o.district_id AND lower(d.state) = 'nh'
       JOIN essentials.politicians p ON p.id = h.politician_id AND p.full_name = t.name
      WHERE h.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${CT}: not in office yet: %', bad; END IF;
  SELECT string_agg(t.name, ', ') INTO bad FROM ${cl}_in t
   WHERE EXISTS (SELECT 1 FROM essentials.politician_contacts c WHERE c.politician_id = t.pid)
      OR EXISTS (SELECT 1 FROM essentials.addresses a WHERE a.politician_id = t.pid);
  IF bad IS NOT NULL THEN RAISE EXCEPTION '${CT}: already has contact details: %', bad; END IF;
END $$;
INSERT INTO essentials.politician_contacts (politician_id, source, email, phone, contact_type, website_url, contact_synced_at)
SELECT pid, 'https://www.council.nh.gov/district-' || district || ', read 2026-12-30 (${CT})', 'gcweb@nh.gov', '(603) 271-3632', 'office',
       'https://www.council.nh.gov/district-' || district, now() FROM ${cl}_in;
INSERT INTO essentials.addresses (politician_id, address1, address2, address3, state, postal_code, phone1, phone2)
SELECT pid, '107 North Main Street', 'State House, Room 207', 'Concord', 'NH', '03301', '(603) 271-3632', '' FROM ${cl}_in;
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM ${cl}_in t
    JOIN essentials.politician_contacts c ON c.politician_id = t.pid AND c.phone = '(603) 271-3632' AND c.contact_type = 'office'
    JOIN essentials.addresses a ON a.politician_id = t.pid AND a.postal_code = '03301';
  IF n <> 4 THEN RAISE EXCEPTION '${CT}: % of 4 contacts right', n; END IF;
END $$;
SELECT cron.unschedule('dated-act-${cl.replace('_', '-')}');
$job$);

COMMIT;
`);
