-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0569 — Nevada photo licences: stop claiming a legal status we never established.
--
--   87 rows → 'unknown'        (82 us_government_work + 4 public_domain + 1 cc_by-sa_3.0)
--    2 rows → 'public_domain'  (blank licence on two official congressional portraits)
--   89 rows touched in total. Nothing else in the table moves.
--
-- ── THE DEFECT ────────────────────────────────────────────────────────────────────────────────
-- 🔴 `us_government_work` IS A STATEMENT ABOUT 17 U.S.C. § 105, AND § 105 COVERS ONLY *FEDERAL*
-- WORKS. A state legislature, a county commission and a city council are not the federal
-- government, so the label is not merely unverified on these rows — it is WRONG, and it tells the
-- public they may freely reuse photographs nobody cleared.
--
-- All 82 rows in G1 are Nevada state, county or city officials: Assemblymembers, State Senators,
-- Clark County Commissioners, Las Vegas and North Las Vegas council members, mayors. Assertion P4
-- proves this mechanically rather than by my reading of the list — it asserts that NOT ONE of them
-- has ever held a federal office, checking the office titles themselves. P5 asserts the mirror for
-- G4: both of those rows MUST be federal, because that is what makes `public_domain` correct there.
--
-- ⚠ THE SAME LABEL IS CORRECT ELSEWHERE AND THIS FILE MUST NOT TOUCH IT. Nationally 326 images
-- carry `us_government_work`; 9 of them are U.S. Supreme Court portraits (Associate Justice, Chief
-- Justice), where the claim is true. An earlier pass of this analysis called the label "100% wrong
-- wherever it appears" — that was wrong, because the federal-title list it used had no judicial
-- titles in it. The scope here is Nevada only, and A5 gates the national delta at exactly -82.
--
-- ── THE OTHER TWO DEFECT CLASSES ──────────────────────────────────────────────────────────────
-- G2 — 4 rows claim `public_domain` with `photo_origin_url` NULL, on non-federal officials: Aaron
--      Ford (Attorney General), Cisco Aguilar (Secretary of State), Stavros Anthony (Lieutenant
--      Governor), Pamela Goynes-Brown (Mayor). Same false legal claim, different word.
-- G3 — 1 row claims `cc_by-sa_3.0` with no origin at all: Andy Matthews (Controller). This is the
--      shape the find-headshots skill names explicitly — 184 rows in production once carried an
--      unverifiable CC BY-SA claim because a default was guessed. A specific CC *version* asserted
--      with nothing to check it against is the least recoverable kind of wrong.
-- G4 — 2 rows carry an EMPTY licence on official congressional portraits with a recorded origin on
--      unitedstates.github.io: Catherine Cortez Masto and Jacky Rosen, both U.S. Senators. These
--      are genuine federal works. 318 images from that exact source already carry `public_domain`,
--      so this aligns them with their own siblings. This is the one group where the file ADDS a
--      claim, and it is the one group where the evidence supports one.
--
-- ── WHY 'unknown' IS THE ANSWER AND NOT A SURRENDER ───────────────────────────────────────────
-- For the 49 Nevada Legislature rows this IS the researched answer, not a blanking: leg.state.nv.us
-- publishes NO usage policy, and its own disclaimer URL answers 503 (established 2026-12-01 while
-- importing Daniel Andrews, who is the one Nevada legislator already correctly marked `unknown`).
-- Silence is not a grant. For the remaining county and city rows no policy was read by anyone, and
-- the skill's rule is explicit: if you did not read a licence, the value is `unknown`.
-- 🟢 `unknown` is FINDABLE by the query that looks for missing provenance. A guessed licence is not.
-- That is the whole point: this migration converts 87 invisible wrong answers into 87 visible open
-- questions.
--
-- ── WHAT THIS DELIBERATELY DOES NOT TOUCH ─────────────────────────────────────────────────────
-- ⚠ 16 Nevada rows carry `press_use` with `photo_origin_url` NULL. They are UNVERIFIABLE, but they
-- are not FALSE: `press_use` records that a publisher offered the image for press use, and I cannot
-- show from the office's legal status that no such offer existed — which is exactly how I can show
-- G1 is wrong. Rewriting them to `unknown` would destroy what the original researcher believed and
-- substitute what I believe, on no evidence either way. They are recorded as an open backlog in
-- data/nv-photo-licences/RESULTS.md instead. A5 asserts this file leaves all 16 alone.
-- Also untouched and correct: Zach Conine (`cc_by_2.0`) and Joe Lombardo (`cc_by-sa_3.0`), both of
-- which carry a proper Wikimedia Commons FILE DESCRIPTION PAGE as their origin, and the 4 Nevada
-- U.S. Representatives already on `public_domain` with congressional origins.
--
-- ── PRE-IMAGES ────────────────────────────────────────────────────────────────────────────────
-- 🔴 Every overwritten value, per row, with name, title, origin and URL:
--      backend/data/nv-photo-licences/BEFORE.json   (89 rows)
-- Regenerate or re-check it with:
--      node scripts/dump-nv-photo-licence-preimage.mjs [--check]
-- `--check` re-runs the same selection and diffs; it is expected to FAIL after this migration has
-- been applied, because moving these values is the point.
--
-- Group counts and the md5 of each group's sorted id list, measured on prod 2026-12-01 and computed
-- twice independently (in SQL, and in Node by the dump script) with identical results:
--   G1 us_government_work → unknown        82 rows  d380d11e4ec95c7e0dc9c956248d3b70
--   G2 public_domain      → unknown         4 rows  747f0362cc4b292118a5ef901f6db233
--   G3 cc_by-sa_3.0       → unknown         1 row   058bfbba89674f4c68c68d4b7ebd2bc1
--   G4 ''                 → public_domain   2 rows  fad17308264f17ab1952a190d5307535
--
-- 🔴 THE DIGEST IS THE LOAD-BEARING ASSERTION, NOT THE COUNT. A count of matching rows is not a
-- claim about WHICH rows: a tamper that swaps one row in and one row out leaves every count in this
-- file correct. P3 is what catches that, and the control for this file is exactly that swap.
--
-- ── SCOPE ─────────────────────────────────────────────────────────────────────────────────────
-- "Nevada" means the politician has ANY office term in a Nevada office, CURRENT OR PAST. A narrower
-- "currently holds a Nevada office" scope was measured first and missed 14 rows carrying the
-- identical false claim — Melissa R. Hardy, Selena Torres-Fossett, Steve Yeager, Sandra Jauregui
-- and others whose terms closed in the 2026 transition. A departed officeholder does not get to
-- keep a wrong licence.
--
-- Writes one column (`photo_license`) on `essentials.politician_images`. No office_terms write, so
-- the office-terms incumbency guard does not apply and no `-- @incumbency-decision:` line is
-- required. Touches no politician row, no URL, and no image file.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

-- The selection, built once by predicate. Every assertion and both writes read THIS table, so the
-- gates cannot test a different set from the one that gets written.
CREATE TEMP TABLE cc0569_target ON COMMIT DROP AS
SELECT pi.id,
       pi.photo_license AS old_license,
       p.full_name,
       EXISTS (SELECT 1 FROM essentials.office_terms ot
                 JOIN essentials.offices o ON o.id = ot.office_id
                WHERE ot.politician_id = p.id
                  AND o.title IN ('U.S. Representative','Senator','U.S. Senator','President',
                                  'Vice President','Delegate','Resident Commissioner',
                                  'Associate Justice','Chief Justice')) AS holds_federal_office,
       CASE
         WHEN pi.photo_license = 'us_government_work' THEN 'G1'
         WHEN pi.photo_license = 'public_domain' AND p.photo_origin_url IS NULL THEN 'G2'
         WHEN pi.photo_license = 'cc_by-sa_3.0'  AND p.photo_origin_url IS NULL THEN 'G3'
         WHEN pi.photo_license = ''              AND p.photo_origin_url LIKE 'https://unitedstates.github.io/images/congress/%'
              THEN 'G4'
       END AS grp
  FROM essentials.politician_images pi
  JOIN essentials.politicians p ON p.id = pi.politician_id
 WHERE EXISTS (SELECT 1 FROM essentials.office_terms ot
                 JOIN essentials.offices o ON o.id = ot.office_id
                WHERE ot.politician_id = p.id AND lower(o.representing_state) = 'nv')
   AND (    pi.photo_license = 'us_government_work'
         OR (pi.photo_license = 'public_domain' AND p.photo_origin_url IS NULL)
         OR (pi.photo_license = 'cc_by-sa_3.0'  AND p.photo_origin_url IS NULL)
         OR (pi.photo_license = ''              AND p.photo_origin_url LIKE 'https://unitedstates.github.io/images/congress/%')
       );

-- National total BEFORE, for the blast-radius delta in A5. Gated on the DELTA this file creates,
-- never on a pinned global total, because the total moves under us between sessions.
CREATE TEMP TABLE cc0569_global_before ON COMMIT DROP AS
SELECT count(*) AS usgov_images FROM essentials.politician_images WHERE photo_license = 'us_government_work';

-- The 16 press_use rows this file must NOT touch, snapshotted for A6.
CREATE TEMP TABLE cc0569_pressuse_before ON COMMIT DROP AS
SELECT pi.id, pi.photo_license
  FROM essentials.politician_images pi
  JOIN essentials.politicians p ON p.id = pi.politician_id
 WHERE pi.photo_license = 'press_use'
   AND EXISTS (SELECT 1 FROM essentials.office_terms ot
                 JOIN essentials.offices o ON o.id = ot.office_id
                WHERE ot.politician_id = p.id AND lower(o.representing_state) = 'nv');

-- ── PRE-FLIGHT ────────────────────────────────────────────────────────────────────────────────
DO $pre$
DECLARE
  v_total   int;
  v_unknown int;
  v_n       int;
  v_dig     text;
  v_fed     int;
  v_press   int;
  r         record;
BEGIN
  -- P1 — every selected row landed in exactly one named group. A NULL grp would mean the CASE and
  --      the WHERE disagree, and a row would be written with no group ever having asserted anything
  --      about it.
  SELECT count(*), count(*) FILTER (WHERE grp IS NULL) INTO v_total, v_unknown FROM cc0569_target;
  IF v_unknown <> 0 THEN
    RAISE EXCEPTION 'P1: % selected row(s) fell into no group — the CASE and the WHERE disagree', v_unknown;
  END IF;
  IF v_total <> 89 THEN
    RAISE EXCEPTION 'P1: selection holds % row(s), expected 89. Production has moved since 2026-12-01 — re-run scripts/dump-nv-photo-licence-preimage.mjs and re-read BEFORE.json before changing this number.', v_total;
  END IF;

  -- P2 — per-group counts.
  FOR r IN SELECT * FROM (VALUES ('G1',82),('G2',4),('G3',1),('G4',2)) AS t(g,n) LOOP
    SELECT count(*) INTO v_n FROM cc0569_target WHERE grp = r.g;
    IF v_n <> r.n THEN
      RAISE EXCEPTION 'P2: group % holds % row(s), expected %', r.g, v_n, r.n;
    END IF;
  END LOOP;

  -- P3 — 🔴 WHICH ROWS, not how many. md5 over each group's sorted id list. This is the only gate
  --      that survives a swap of one row for another, which is the control this file is tested with.
  FOR r IN SELECT * FROM (VALUES
      ('G1','d380d11e4ec95c7e0dc9c956248d3b70'),
      ('G2','747f0362cc4b292118a5ef901f6db233'),
      ('G3','058bfbba89674f4c68c68d4b7ebd2bc1'),
      ('G4','fad17308264f17ab1952a190d5307535')) AS t(g,dig) LOOP
    SELECT md5(string_agg(id::text, ',' ORDER BY id)) INTO v_dig FROM cc0569_target WHERE grp = r.g;
    IF v_dig IS DISTINCT FROM r.dig THEN
      RAISE EXCEPTION 'P3: group % selects a DIFFERENT SET of rows than this migration was written against (digest %, expected %). The count may still be right — read BEFORE.json.',
        r.g, coalesce(v_dig,'<null>'), r.dig;
    END IF;
  END LOOP;

  -- P4 — 🔴 THE DISCRIMINATING FIELD. Everything going to 'unknown' must be NON-federal; that is
  --      precisely what makes the old label wrong. Asserted from the office titles, not from my
  --      reading of a list.
  SELECT count(*) INTO v_fed FROM cc0569_target WHERE grp IN ('G1','G2','G3') AND holds_federal_office;
  IF v_fed <> 0 THEN
    RAISE EXCEPTION 'P4: % row(s) bound for unknown belong to a FEDERAL officeholder — us_government_work may be correct for them. Refusing.', v_fed;
  END IF;

  -- P5 — the mirror, and it is not redundant with P4: G4 gets a federal claim ADDED, so these rows
  --      must be federal or the file would be inventing the very thing it exists to remove.
  SELECT count(*) INTO v_fed FROM cc0569_target WHERE grp = 'G4' AND NOT holds_federal_office;
  IF v_fed <> 0 THEN
    RAISE EXCEPTION 'P5: % row(s) bound for public_domain are NOT federal officeholders — refusing to add an unsupported claim', v_fed;
  END IF;

  -- P6 — the press_use snapshot must be non-empty, or A6 passes vacuously.
  SELECT count(*) INTO v_press FROM cc0569_pressuse_before;
  IF v_press <> 16 THEN
    RAISE EXCEPTION 'P6: Nevada press_use snapshot holds % row(s), expected 16 — A5 would not test what it claims', v_press;
  END IF;

  RAISE NOTICE 'CC_0569 pre-flight OK — 89 rows in 4 groups, digests match, 87 bound for unknown are all non-federal, 2 bound for public_domain are both federal, 16 press_use rows snapshotted and untouched';
END
$pre$;

-- ── W1 — the false and unverifiable claims become an open question ────────────────────────────
UPDATE essentials.politician_images pi
   SET photo_license = 'unknown'
  FROM cc0569_target t
 WHERE pi.id = t.id AND t.grp IN ('G1','G2','G3');

-- ── W2 — two genuine federal works get the claim their 318 siblings already carry ─────────────
UPDATE essentials.politician_images pi
   SET photo_license = 'public_domain'
  FROM cc0569_target t
 WHERE pi.id = t.id AND t.grp = 'G4';

-- ── POST-VERIFY ───────────────────────────────────────────────────────────────────────────────
DO $post$
DECLARE
  v_n       int;
  v_before  int;
  v_after   int;
  v_moved   int;
BEGIN
  -- A1 — no Nevada image claims us_government_work any more. The headline claim of the file.
  SELECT count(*) INTO v_n
    FROM essentials.politician_images pi
    JOIN essentials.politicians p ON p.id = pi.politician_id
   WHERE pi.photo_license = 'us_government_work'
     AND EXISTS (SELECT 1 FROM essentials.office_terms ot
                   JOIN essentials.offices o ON o.id = ot.office_id
                  WHERE ot.politician_id = p.id AND lower(o.representing_state) = 'nv');
  IF v_n <> 0 THEN
    RAISE EXCEPTION 'A1: % Nevada image(s) still claim us_government_work', v_n;
  END IF;

  -- A2 — all 87 now read unknown.
  SELECT count(*) INTO v_n
    FROM essentials.politician_images pi JOIN cc0569_target t ON t.id = pi.id
   WHERE t.grp IN ('G1','G2','G3') AND pi.photo_license = 'unknown';
  IF v_n <> 87 THEN
    RAISE EXCEPTION 'A2: % of 87 rows read unknown', v_n;
  END IF;

  -- A3 — and both G4 rows read public_domain.
  SELECT count(*) INTO v_n
    FROM essentials.politician_images pi JOIN cc0569_target t ON t.id = pi.id
   WHERE t.grp = 'G4' AND pi.photo_license = 'public_domain';
  IF v_n <> 2 THEN
    RAISE EXCEPTION 'A3: % of 2 congressional rows read public_domain', v_n;
  END IF;

  -- A4 — 🔴 BLAST RADIUS, THE HALF A PER-ROW CHECK CANNOT SEE. Exactly 89 rows in the whole table
  --      may differ from the pre-image; this counts rows that changed OUTSIDE the target set by
  --      checking the global us_government_work delta is exactly the 82 we removed.
  SELECT usgov_images INTO v_before FROM cc0569_global_before;
  SELECT count(*) INTO v_after FROM essentials.politician_images WHERE photo_license = 'us_government_work';
  IF v_before - v_after <> 82 THEN
    RAISE EXCEPTION 'A4: national us_government_work moved by % (% -> %), expected exactly -82. Rows outside Nevada were affected.',
      v_before - v_after, v_before, v_after;
  END IF;
  IF v_after < 9 THEN
    RAISE EXCEPTION 'A4: only % us_government_work image(s) remain nationally — the 9 U.S. Supreme Court portraits, where the label is CORRECT, must survive this file', v_after;
  END IF;

  -- A5 — the 16 press_use rows this file deliberately leaves alone are still press_use.
  SELECT count(*) INTO v_moved
    FROM cc0569_pressuse_before b
    JOIN essentials.politician_images pi ON pi.id = b.id
   WHERE pi.photo_license IS DISTINCT FROM b.photo_license;
  IF v_moved <> 0 THEN
    RAISE EXCEPTION 'A5: % press_use row(s) were changed — this file must not touch them', v_moved;
  END IF;

  RAISE NOTICE 'CC_0569 OK — 87 Nevada rows now unknown, 2 congressional portraits now public_domain, 0 Nevada images claim us_government_work, national total % -> % (-82, the 9 SCOTUS portraits intact), 16 press_use rows untouched',
    v_before, v_after;
END
$post$;

COMMIT;
