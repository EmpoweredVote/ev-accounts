-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0568 — Nevada State Assembly District 22, 2026 general election: record the result.
--
--   Shenea Booth  (DEM)  → result 'won'  , certainty 'certified'
--   Melissa Hardy (REP)  → result 'lost' , certainty 'certified'
--
-- ── WHY THIS MIGRATION EXISTS ─────────────────────────────────────────────────────────────────
-- This closes the hole that caused CC_0567.
--
-- CC_0417 seeded both candidates of this race from AP's Nevada ballot. CC_0467 then seated 41 of
-- the 42 Assembly districts on 2026-11-04 and SKIPPED THIS ONE, because its winner selection reads
-- AP's `winner == "X"` flag and NO CANDIDATE IN THIS RACE CARRIES ONE. Both rows sat at
-- `result IS NULL` for four weeks, and production published the losing incumbent as the sitting
-- member of the seat. CC_0567 corrected the occupancy on 2026-12-01 from the Legislature's own
-- roster but deliberately did NOT invent the missing result. This file records it.
--
-- 🔴 THE FAULT WAS NEVER A BAD JOIN OR A MISSING ROW. It was a race AP declined to call, flowing
-- through a pipeline with no branch for "called nothing". A seat whose result is NULL is invisible
-- to a winner-driven seating wave, and nothing errors.
--
-- ── WHAT THIS OVERWRITES ──────────────────────────────────────────────────────────────────────
-- Nothing. All four columns on both rows are NULL before this file runs, and assertion P4 refuses
-- to proceed otherwise. That check is not ceremony: CC_0350 found 51 House winners already holding
-- `result = 'advanced'` with a ballot-qualification citation that an overwrite would have destroyed,
-- and there is no history table to recover one from. Pre-images, both rows, measured 2026-12-01:
--
--   race_candidates 3c541a27-… (Booth)  result NULL  result_source NULL  result_certainty NULL  result_recorded_at NULL
--   race_candidates e989e2a6-… (Hardy)  result NULL  result_source NULL  result_certainty NULL  result_recorded_at NULL
--
-- `is_incumbent` is NOT written by this file (Booth false, Hardy true — as CC_0567 left them), and
-- assertion A3 re-reads both to prove this migration's blast radius stops at the result columns.
--
-- ── THE CERTAINTY LABEL, AND THE ONE SOFT EDGE ────────────────────────────────────────────────
-- `result_certainty` takes only 'called' or 'certified'.
--   · 'called' would be FALSE — it means a media call, and AP explicitly declined to call this race.
--     Recording it would send a later reader hunting for a call that does not exist.
--   · 'certified' is what the evidence supports: Assembly District 22 lies wholly inside Clark
--     County (`countyCodes: ["03"]`), so the county canvass under NRS 293.387 governs this seat, and
--     the county has published — and today regenerated — its list of candidates ELECTED, naming Booth.
--
-- ⚠ THE SOFT EDGE, NAMED SO NOBODY HAS TO REDISCOVER IT: the Secretary of State's results site still
-- flags its release `Unofficial`, and its own "2026 Canvass Information" page describes only the JUNE
-- PRIMARY — no statewide certified canvass for the general is published anywhere I could find. This
-- claim therefore rests on the COUNTY canvass, not a state document. If a state canvass later appears
-- with different figures, `result_source` is where to correct it.
--
-- 🔴 THE VOTE TOTALS IN `result_source` ARE THE SoS's UNOFFICIAL 2026-11-13 FIGURES AND SAY SO. The
-- county document that names the winner carries NO numbers at all. Who won and how many voted are two
-- different facts from two different documents, and the citation keeps them apart.
--
-- ── WHY 'lost' IS NOT AN INFERENCE ────────────────────────────────────────────────────────────
-- 🔴 "DO NOT INFER LOSERS FROM 'NOT THE WINNER'" — a stale row can invent a loser (the Lindsey Graham
-- trap). Hardy is not inferred. This is a `voteFor: 1` contest whose candidate list contains EXACTLY
-- these two people in BOTH independent sources — AP's `metadata.candidates` (172822 Booth, 132528
-- Hardy) and the SoS contest's `choices` (Booth, Shenea / Hardy, Melissa) — and the county names the
-- other one as elected. That is a per-candidate match against each source's own candidate list.
-- Assertion P2 pins the count at 2 so a third candidate appearing later cannot be swept into 'lost'.
--
-- ── SOURCES ───────────────────────────────────────────────────────────────────────────────────
--  · Clark County Election Department, "Candidates Elected in the 2026 Elections in Clark County,
--    Nevada" — sha256 4938d65bde0bb55160f97314e5785fc4648e90826ff88c233e23dde48b8b81c9, 236,908
--    bytes, 12 pages, footer-dated 12/1/2026. Row: `State Assembly District 22 Booth Shenea DEM 2`.
--    🔴 Read by clustering words by `y` (2.0pt) and reading left-to-right by `x`, NEVER by
--    content-stream order. A first pass at 3.0pt tolerance split rows and showed District 22 with no
--    name, alongside thirteen other blank districts — an artefact shaped exactly like a real finding.
--  · Nevada SoS feed behind silverstateelection.nv.gov — election 2a6d1aef-…, release sequence 90,
--    generated 2026-11-13T23:36:19Z, overview object sha256 071af879… (verified against the
--    manifest's declared hash on download).
--  · AP per-state feed, race 20261103NV35, read 2026-12-01.
--  Machine-readable extracts of all three: backend/data/nv-ad22-2026-result/evidence.json
--  Full write-up and the reasoning:    backend/data/nv-ad22-2026-result/RESULTS.md
--
-- ── SCOPE ─────────────────────────────────────────────────────────────────────────────────────
-- Writes 4 columns on 2 rows of essentials.race_candidates. Touches no other table. In particular it
-- does NOT write essentials.office_terms — CC_0567 already settled the occupancy — so the office-terms
-- incumbency guard does not apply and no `-- @incumbency-decision:` line is required
-- (check-office-terms-incumbency-guards.mjs triggers only on INSERT/DELETE/UPDATE of office_terms).
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

CREATE TEMP TABLE cc0568_ids ON COMMIT DROP AS
SELECT '477dfa52-e65c-4d77-b63a-0bda52b4e122'::uuid AS race,
       '3c541a27-a083-46fb-8f27-83df0df75fba'::uuid AS booth_rc,
       'e989e2a6-8757-43ef-b88a-1106cddeb98f'::uuid AS hardy_rc,
       'c7a1f3e2-5b84-4d96-a0e7-3f81d2c6b459'::uuid AS booth_pol,
       '02fa5b8b-2be7-4c5c-ae0b-ae01963625d1'::uuid AS hardy_pol,
       'df4bfebc-ed84-4c03-b62f-22eee8fbe09a'::uuid AS ad22_office;

-- Snapshot of the two columns this file must NOT move, for assertion A3.
CREATE TEMP TABLE cc0568_inc_before ON COMMIT DROP AS
SELECT rc.id, rc.is_incumbent
  FROM essentials.race_candidates rc, cc0568_ids i
 WHERE rc.id IN (i.booth_rc, i.hardy_rc);

-- ── PRE-FLIGHT ────────────────────────────────────────────────────────────────────────────────
DO $pre$
DECLARE
  i            cc0568_ids%ROWTYPE;
  v_pos        text;
  v_elec       text;
  v_date       date;
  v_n          int;
  v_name       text;
  v_nonnull    int;
  v_holder     uuid;
  v_inc_snap   int;
BEGIN
  SELECT * INTO i FROM cc0568_ids;

  -- P1 — the pinned race is the one this file is about. Assert the DISCRIMINATING FIELDS
  --      (position, election, date), never just that a row with this id exists.
  SELECT r.position_name, e.name, e.election_date
    INTO v_pos, v_elec, v_date
    FROM essentials.races r
    JOIN essentials.elections e ON e.id = r.election_id
   WHERE r.id = i.race;
  IF v_pos IS NULL THEN
    RAISE EXCEPTION 'P1: race % not found', i.race;
  END IF;
  IF v_pos <> 'Nevada State Assembly District 22'
     OR v_elec <> 'NV 2026 Statewide General'
     OR v_date <> DATE '2026-11-03' THEN
    RAISE EXCEPTION 'P1: race % is "%" / "%" / % — expected Nevada State Assembly District 22 / NV 2026 Statewide General / 2026-11-03',
      i.race, v_pos, v_elec, v_date;
  END IF;

  -- P2 — exactly two candidates. This is what stops a third candidate appearing later and being
  --      swept into 'lost' by a blanket "everyone else" rule. (We write no blanket rule, but the
  --      count is the claim that makes the two-name citation in result_source true.)
  SELECT count(*) INTO v_n FROM essentials.race_candidates WHERE race_id = i.race;
  IF v_n <> 2 THEN
    RAISE EXCEPTION 'P2: race % has % candidate row(s), expected exactly 2', i.race, v_n;
  END IF;

  -- P3 — each pinned id must sit IN THIS RACE and carry the NAME we expect. A count of matching
  --      rows is not a claim about WHICH row: a mistyped id that happens to exist would otherwise
  --      move a win onto another seat's candidate.
  SELECT rc.full_name INTO v_name
    FROM essentials.race_candidates rc WHERE rc.id = i.booth_rc AND rc.race_id = i.race;
  IF v_name IS DISTINCT FROM 'Shenea Booth' THEN
    RAISE EXCEPTION 'P3: pinned winner row % in race % is "%", expected "Shenea Booth"',
      i.booth_rc, i.race, coalesce(v_name, '<not in this race>');
  END IF;

  SELECT rc.full_name INTO v_name
    FROM essentials.race_candidates rc WHERE rc.id = i.hardy_rc AND rc.race_id = i.race;
  IF v_name IS DISTINCT FROM 'Melissa Hardy' THEN
    RAISE EXCEPTION 'P3: pinned loser row % in race % is "%", expected "Melissa Hardy"',
      i.hardy_rc, i.race, coalesce(v_name, '<not in this race>');
  END IF;

  -- P4 — 🔴 DESTROY NO CITATION. Both rows must be blank. CC_0350's 51 House winners already held
  --      a result whose source proved ballot qualification; writing over one is unrecoverable.
  SELECT count(*) INTO v_nonnull
    FROM essentials.race_candidates rc
   WHERE rc.id IN (i.booth_rc, i.hardy_rc)
     AND (rc.result IS NOT NULL OR rc.result_source IS NOT NULL
          OR rc.result_certainty IS NOT NULL OR rc.result_recorded_at IS NOT NULL);
  IF v_nonnull <> 0 THEN
    RAISE EXCEPTION 'P4: % of the 2 target rows already carry result data — refusing to overwrite a citation. Read them before re-running.',
      v_nonnull;
  END IF;

  -- P5 — the person we are about to call the winner is the person CC_0567 seated in this seat.
  --      Ties the result record to the occupancy record; a disagreement here means one of the two
  --      is wrong and this file must not paper over it.
  SELECT och.politician_id INTO v_holder
    FROM essentials.office_current_holder och
   WHERE och.office_id = i.ad22_office;
  IF v_holder IS DISTINCT FROM i.booth_pol THEN
    RAISE EXCEPTION 'P5: AD 22 is currently held by % but this file calls % the winner — occupancy and result disagree',
      coalesce(v_holder::text, '<vacant>'), i.booth_pol;
  END IF;

  -- P6 — the snapshot for A3 must actually hold both rows, or A3 passes vacuously.
  SELECT count(*) INTO v_inc_snap FROM cc0568_inc_before;
  IF v_inc_snap <> 2 THEN
    RAISE EXCEPTION 'P6: incumbency snapshot holds % row(s), expected 2 — A3 would pass vacuously', v_inc_snap;
  END IF;

  RAISE NOTICE 'CC_0568 pre-flight OK — race % (% / %), 2 candidates, both result columns blank, AD 22 held by the winner-to-be',
    i.race, v_pos, v_date;
END
$pre$;

-- ── W1 — Shenea Booth: won ────────────────────────────────────────────────────────────────────
UPDATE essentials.race_candidates rc
   SET result             = 'won',
       result_certainty   = 'certified',
       result_recorded_at = now(),
       result_source      =
         'Clark County Election Department, "Candidates Elected in the 2026 Elections in Clark County, Nevada" '
         || '(linked from the department''s own front page, clarkcountynv.gov/government/departments/elections/; '
         || 'PDF sha256 4938d65bde0bb55160f97314e5785fc4648e90826ff88c233e23dde48b8b81c9, 236908 bytes, 12 pages, '
         || 'footer-dated 12/1/2026), which lists the row "State Assembly District 22 Booth Shenea DEM 2". '
         || 'Read by clustering the page''s words by y (2.0pt) and reading left-to-right by x, never by content-stream order. '
         || 'Assembly District 22 lies wholly within Clark County, so the county canvass under NRS 293.387 governs this seat; '
         || 'no statewide certified canvass for the 2026 general is published, and the Secretary of State''s own 2026 Canvass '
         || 'Information page still describes only the June primary. '
         || 'VOTE TOTALS BELOW COME FROM A DIFFERENT AND UNOFFICIAL DOCUMENT and are not the certified canvass tally: the '
         || 'Nevada Secretary of State results feed behind silverstateelection.nv.gov, election 2a6d1aef-f8eb-424f-9130-ac9bdc2cced5, '
         || 'release sequence 90 generated 2026-11-13T23:36:19Z, overview object sha256 '
         || '071af879cc52991877f6f77c5ab94587c62f087c530faae45adb03d8d6e790c1 (hash verified against the manifest on download), '
         || 'contest 2597daa8-f22b-4b52-b30b-8c861a218bfc "State Assembly, District 22", voteFor 1: Booth, Shenea 17393 of a '
         || '34638 contest total = 50.21%, margin 148 over Hardy''s 17245; the two choices sum exactly to the contest total, so '
         || 'there is no write-in line in that denominator. That release still carries election.resultsStatus = ''Unofficial'', and '
         || 'its lead.status reads "Leading" on ALL 372 contests, so that field is a property of the release and not a statement '
         || 'about this contest. '
         || 'THE ASSOCIATED PRESS NEVER CALLED THIS RACE: AP race 20261103NV35 carries raceCallStatus "Too Early to Call" and '
         || 'tabulationStatus "Gathering Certified Results" at 98.63% EEVP (last updated 2026-11-11T17:27:23Z) with NO winner flag '
         || 'on either candidate — AP''s own count is Booth 17273 (50.11%) to Hardy 17196 (49.89%), a 77-vote margin. That absent '
         || 'call is why CC_0467''s winner-driven seating wave skipped this seat and left it to CC_0567 to fix from the roster. '
         || 'Recorded by CC_0568 (2026-12-01); evidence and reasoning in backend/data/nv-ad22-2026-result/.'
  FROM cc0568_ids i
 WHERE rc.id = i.booth_rc;

-- ── W2 — Melissa Hardy: lost ──────────────────────────────────────────────────────────────────
UPDATE essentials.race_candidates rc
   SET result             = 'lost',
       result_certainty   = 'certified',
       result_recorded_at = now(),
       result_source      =
         'Defeated for re-election in Nevada State Assembly District 22, 2026 general. '
         || 'NOT INFERRED FROM "NOT THE WINNER": this is a voteFor=1 contest whose candidate list contains exactly two people in '
         || 'BOTH independent sources — AP metadata.candidates for race 20261103NV35 (172822 Shenea Booth DEM, 132528 Melissa Hardy '
         || 'GOP, with incumbentID 132528) and the Nevada Secretary of State contest 2597daa8-f22b-4b52-b30b-8c861a218bfc choices '
         || '("Booth, Shenea" / "Hardy, Melissa") — and the Clark County Election Department''s "Candidates Elected in the 2026 '
         || 'Elections in Clark County, Nevada" (sha256 4938d65bde0bb55160f97314e5785fc4648e90826ff88c233e23dde48b8b81c9, '
         || 'footer-dated 12/1/2026) names the other one, "State Assembly District 22 Booth Shenea DEM 2", as elected. '
         || 'Assembly District 22 lies wholly within Clark County, so the county canvass under NRS 293.387 governs this seat. '
         || 'VOTE TOTALS BELOW ARE THE SECRETARY OF STATE''S UNOFFICIAL FIGURES, not the certified canvass tally: release sequence 90 '
         || 'generated 2026-11-13T23:36:19Z, overview object sha256 '
         || '071af879cc52991877f6f77c5ab94587c62f087c530faae45adb03d8d6e790c1, gives Hardy, Melissa 17245 of a 34638 contest total '
         || '= 49.79%, losing by 148 votes; that release still carries election.resultsStatus = ''Unofficial''. '
         || 'THE ASSOCIATED PRESS NEVER CALLED THIS RACE (raceCallStatus "Too Early to Call" at 98.63% EEVP, no winner flag on '
         || 'either candidate; AP''s own count Hardy 17196 to Booth 17273, a 77-vote margin). '
         || 'Her term in this seat was closed at 2026-11-03 by CC_0567, which seated Booth from 2026-11-04. '
         || 'Recorded by CC_0568 (2026-12-01); evidence and reasoning in backend/data/nv-ad22-2026-result/.'
  FROM cc0568_ids i
 WHERE rc.id = i.hardy_rc;

-- ── POST-VERIFY ───────────────────────────────────────────────────────────────────────────────
DO $post$
DECLARE
  i          cc0568_ids%ROWTYPE;
  v_winners  int;
  v_booth    text;
  v_hardy    text;
  v_cert     int;
  v_moved    int;
  v_blank    int;
  v_src_ok   int;
BEGIN
  SELECT * INTO i FROM cc0568_ids;

  -- A1 — exactly one winner in this race. The gate that catches two rows both marked 'won'.
  SELECT count(*) INTO v_winners
    FROM essentials.race_candidates rc
   WHERE rc.race_id = i.race AND rc.result = 'won';
  IF v_winners <> 1 THEN
    RAISE EXCEPTION 'A1: race % now has % winner(s), expected exactly 1', i.race, v_winners;
  END IF;

  -- A2 — 🔴 AND IT IS THE RIGHT ONE. A1 cannot see a swap: Booth='lost'/Hardy='won' is perfectly
  --      self-consistent and leaves the winner count at 1. This assertion names the person.
  SELECT rc.result INTO v_booth FROM essentials.race_candidates rc WHERE rc.id = i.booth_rc;
  SELECT rc.result INTO v_hardy FROM essentials.race_candidates rc WHERE rc.id = i.hardy_rc;
  IF v_booth IS DISTINCT FROM 'won' THEN
    RAISE EXCEPTION 'A2: Shenea Booth (%) reads result=%, expected won', i.booth_rc, coalesce(v_booth, 'NULL');
  END IF;
  IF v_hardy IS DISTINCT FROM 'lost' THEN
    RAISE EXCEPTION 'A2: Melissa Hardy (%) reads result=%, expected lost', i.hardy_rc, coalesce(v_hardy, 'NULL');
  END IF;

  -- A3 — blast radius. This file writes result columns only; is_incumbent must be untouched.
  SELECT count(*) INTO v_moved
    FROM cc0568_inc_before b
    JOIN essentials.race_candidates rc ON rc.id = b.id
   WHERE rc.is_incumbent IS DISTINCT FROM b.is_incumbent;
  IF v_moved <> 0 THEN
    RAISE EXCEPTION 'A3: % row(s) had is_incumbent moved by this migration — it must write result columns only', v_moved;
  END IF;

  -- A4 — both rows carry 'certified', satisfying race_candidates_won_needs_certainty explicitly
  --      rather than relying on the CHECK to have fired.
  SELECT count(*) INTO v_cert
    FROM essentials.race_candidates rc
   WHERE rc.id IN (i.booth_rc, i.hardy_rc) AND rc.result_certainty = 'certified';
  IF v_cert <> 2 THEN
    RAISE EXCEPTION 'A4: % of 2 rows carry result_certainty=certified', v_cert;
  END IF;

  -- A5 — no row in this race is left blank. The whole point of the file is that a NULL result is
  --      invisible to the seating wave; finishing with one still NULL would reproduce the defect.
  SELECT count(*) INTO v_blank
    FROM essentials.race_candidates rc
   WHERE rc.race_id = i.race AND (rc.result IS NULL OR rc.result_recorded_at IS NULL);
  IF v_blank <> 0 THEN
    RAISE EXCEPTION 'A5: % row(s) in race % still carry a NULL result — the defect this file exists to close',
      v_blank, i.race;
  END IF;

  -- A6 — the citation actually reached the column. Both sources must name the county document by
  --      its hash, so a later reader can re-fetch and re-verify the exact file that was read.
  SELECT count(*) INTO v_src_ok
    FROM essentials.race_candidates rc
   WHERE rc.id IN (i.booth_rc, i.hardy_rc)
     AND rc.result_source LIKE '%4938d65bde0bb55160f97314e5785fc4648e90826ff88c233e23dde48b8b81c9%'
     AND rc.result_source LIKE '%NEVER CALLED THIS RACE%';
  IF v_src_ok <> 2 THEN
    RAISE EXCEPTION 'A6: % of 2 result_source values carry the county document hash and the no-AP-call note', v_src_ok;
  END IF;

  RAISE NOTICE 'CC_0568 OK — AD 22 2026 general recorded: Booth won / Hardy lost, both certified from the Clark County canvass; AP never called this race; is_incumbent untouched on both rows';
END
$post$;

COMMIT;
