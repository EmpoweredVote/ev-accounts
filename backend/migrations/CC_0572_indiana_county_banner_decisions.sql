-- ═══════════════════════════════════════════════════════════════════════════════════════════════
-- CC_0572 — Indiana county banners: 91 of the operator's 92 decisions.
--
-- Every one of Indiana's 92 counties now has a photograph and a crop, and nothing ships blank.
-- This file writes 91 of them. Decatur County is held back for one piece of evidence the
-- operator has not been shown yet — see "91, NOT 92" below.
--
-- ── WHAT THIS OVERWRITES ──────────────────────────────────────────────────────────────────────
-- Nothing with a value in it. All 92 Indiana rows were written by `banners:import IN` minutes
-- before this file and read, immediately before it:
--
--     status = 'pending'   chosen_title = NULL   vertical_anchor = NULL   focus = NULL
--     decided_at = NULL    decided_by = NULL
--
-- P0 asserts exactly that and refuses to run otherwise, because a county that is no longer
-- pending has been decided in the admin surface since the import, and this file cannot tell
-- which of the two decisions is the newer one.
--
-- ── WHERE THE DECISIONS CAME FROM ─────────────────────────────────────────────────────────────
-- The admin review surface is not built yet, so the 92 counties were reviewed in a published
-- Artifact that renders the same two levers against the same geometry as
-- admin/src/pages/admin/countyBannerCrop.ts: a VERTICAL ANCHOR cutting the 3.148:1 asset out of
-- the source photograph (what a phone sees), and a FOCUS sliding the 6:1 band inside that asset
-- (what a desktop sees, 52.5% of the asset's height). The operator set both for every county.
--
-- ── TWO DEFECTS IN THAT SURFACE, BOTH FOUND BEFORE ANYTHING WAS WRITTEN ───────────────────────
-- 🔴 1. A SAVED CHOICE CAN OUTLIVE THE PHOTOGRAPH IT NAMED, AND IT READS AS DONE. Seven counties
-- were re-swept after their first review, which replaced their shortlists. Allen County's saved
-- keep still named `File:BF Goodrich Plant, Woodburn…`, a file the re-sweep had removed, with a
-- crop measured against that image — and the page showed a green tick, because its Keep button
-- asked only whether a title was SET, never whether the title still existed. The foreign key
-- below would have caught it, hours later, as an opaque constraint failure. The page now shows
-- such a county as "re-pick" and refuses Keep; Allen was re-picked by hand.
--
-- 🔴 2. `focus` IS A CSS object-position AND IT NEEDS BOTH AXES. The page's slider is vertical
-- only, so it stored a bare `'83%'`. CSS reads ONE value as the HORIZONTAL position and centres
-- the other axis, so a bare percentage ships a band slid sideways and vertically centred — the
-- operator's crop silently discarded, on every county, with nothing red anywhere.
-- `countyBannerReviewService` refuses that string on a save; a direct write like this one has no
-- such gate, which is why P3 below asserts the shape against the same rule. The band is full
-- width, so the horizontal is always 50% and the stored vertical is carried through unchanged:
-- `'83%'` becomes `'50% 83%'`, which is the same crop, correctly expressed.
--
-- ── THE CANDIDATES THESE TITLES POINT AT ──────────────────────────────────────────────────────
-- 435 rows across the 92 counties, written by `banners:import IN data/county-banners/IN`
-- (92 counties, 435 candidates, 435 frames uploaded, 0 missing, 0 unreadable). Every one
-- carries a licence and a full credit line, and its source_page_url is the Commons file
-- description page — the page the licence was read from. The foreign key
-- `county_banner_review_chosen_exists` means a title here that is not a candidate of that
-- county aborts this file.
--
-- ── 91, NOT 92: DECATUR COUNTY IS HELD BACK ───────────────────────────────────────────────────
-- 429 of the 435 candidates are located by a COORDINATE on the file itself. Six are located by
-- their CAPTION instead — the caption names the county, and a second, independent page is
-- recorded as confirmation. (Worth saying plainly: the repo's notes claimed the caption lane had
-- never run live. It has, here, and these six rows are the proof.)
--
-- A caption is weaker evidence than a coordinate, so the table makes it the OPERATOR's call:
-- `caption_sighted` must be true before a caption-located photograph can be kept, and the admin
-- surface refuses the keep otherwise. Five of the six sit at rank 3 or 4 and were not chosen.
-- The sixth is Decatur County's ONLY candidate, and it was chosen:
--
--     File:Crafts & Occassions, Greensburg, IN (48477426142).jpg
--     caption   "Crafts & Occassions, Greensburg, IN"   (Greensburg is the county seat)
--     confirms  https://www.flickr.com/photos/warrenlemay/48477426142/
--
-- The review surface used for these 92 counties never put the sighting question to the operator
-- — it showed the photograph and the credit line, not the caption evidence. So nobody has
-- sighted it, and writing `caption_sighted = true` here would be this file asserting, on the
-- operator's behalf, something the operator was never shown. It does not. Decatur stays
-- `pending` and P2 asserts that it is Decatur and nothing else that was left behind.
--
-- ▶ Decatur is owed one decision: sight that Flickr page, or re-sweep the county. It swept 13
-- files through the category lane alone and has never seen the coordinate lane.
--
-- ⚠ Nine counties hold fewer than five candidates (Bartholomew 1, Benton 2, Cass 3, Daviess 2,
-- Decatur 1, DeKalb 3, Elkhart 4, Floyd 3, Wells 1). They were swept before the coordinate lane
-- existed and would very likely gain options from a re-sweep. The operator chose a keep from
-- what each had; a re-sweep is an improvement, not a correction, and must not run under a
-- decision already made (PIPELINE_VERSION stays at 2 for exactly that reason).
--
-- ── WHAT THIS DOES NOT DO ─────────────────────────────────────────────────────────────────────
-- It does not publish anything. A kept banner still needs its three artifacts — the image, the
-- credit line and the coverage row — and that is plan 3's delivery step. This file records the
-- review.
--
-- Spec: docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md
-- Plan: docs/superpowers/plans/2026-11-20-county-banner-review-surface.md
-- ═══════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── P0 · THE GROUND THIS MIGRATION STANDS ON ────────────────────────────────────────────────
-- Indiana must be present, fully swept, and entirely undecided. If any county is already
-- decided, somebody has reviewed in the admin surface since the import and this file would
-- overwrite their work -- so it refuses rather than guessing which decision is newer.
DO $$
DECLARE n_in int; n_pending int; n_cand int; n_other int;
BEGIN
  SELECT count(*) INTO n_in      FROM essentials.county_banner_review WHERE state_usps = 'IN';
  SELECT count(*) INTO n_pending FROM essentials.county_banner_review WHERE state_usps = 'IN' AND status = 'pending';
  SELECT count(*) INTO n_cand    FROM essentials.county_banner_candidates c
                                  JOIN essentials.county_banner_review r USING (geoid)
                                 WHERE r.state_usps = 'IN';
  SELECT count(*) INTO n_other   FROM essentials.county_banner_review WHERE state_usps <> 'IN';
  IF n_in <> 92 THEN
    RAISE EXCEPTION 'P0: expected 92 Indiana review rows, found %', n_in;
  END IF;
  IF n_pending <> 92 THEN
    RAISE EXCEPTION 'P0: expected all 92 Indiana counties still pending, found % pending — somebody has decided since the import', n_pending;
  END IF;
  IF n_cand <> 435 THEN
    RAISE EXCEPTION 'P0: expected 435 Indiana candidate rows, found %', n_cand;
  END IF;
  RAISE NOTICE 'P0 ok: 92 Indiana counties, all pending, 435 candidates; % rows outside Indiana will not be touched', n_other;
END $$;

-- ── THE 92 DECISIONS ────────────────────────────────────────────────────────────────────────
-- geoid, chosen Commons title, vertical anchor (0 = flush top, 1 = flush bottom), focus.
WITH decided (geoid, chosen_title, vertical_anchor, focus) AS (
  VALUES
    -- Adams County
    ('18001', 'File:Muensterberg Plaza and Clock Tower - June 2015 02.jpg', 0.35, '50% 56%'),
    -- Allen County
    ('18003', 'File:A walk though town in 2020.jpg', 0.38, '50% 83%'),
    -- Bartholomew County
    ('18005', 'File:Post office in Elizabethtown, Indiana.jpg', 0.63, '50% 27%'),
    -- Benton County
    ('18007', 'File:Benton Central High School.png', 0.04, '50% 54%'),
    -- Blackford County
    ('18009', 'File:Harrison Township power lines and field.jpg', 0.62, '50% 65%'),
    -- Boone County
    ('18011', 'File:Downtown Jamestown Indiana.jpg', 0.38, '50% 71%'),
    -- Brown County
    ('18013', 'File:Rural Brown County, Indiana - panoramio.jpg', 0.8, '50% 16%'),
    -- Carroll County
    ('18015', 'File:Prince William, Indiana.png', 0, '50% 40%'),
    -- Cass County
    ('18017', 'File:CR 50 N 5625.jpg', 0.44, '50% 71%'),
    -- Clark County
    ('18019', 'File:88c128 Abandoned quarry near Utica, indiana (27293548004).jpg', 0.19, '50% 40%'),
    -- Clay County
    ('18021', 'File:Indiana State Road 46 Bridge over Eel River, southern side and western portal.jpg', 0.51, '50% 79%'),
    -- Clinton County
    ('18023', 'File:Mattix Corner, Indiana.png', 0.36, '50% 23%'),
    -- Crawford County
    ('18025', 'File:Potts Creek surroundings in Crawford County.jpg', 0.44, '50% 78%'),
    -- Daviess County
    ('18027', 'File:Glendale Ridge Archaeological Site.jpg', 0.2, '50% 27%'),
    -- Dearborn County
    ('18029', 'File:High and Vine in Lawrenceburg.jpg', 0.52, '50% 79%'),
    -- DeKalb County
    ('18033', 'File:Elsie Manufacturing (50862033737).png', 0.18, '50% 62%'),
    -- Delaware County
    ('18035', 'File:F.D. Rose Building.jpg', 0.74, '50% 100%'),
    -- Dubois County
    ('18037', 'File:Gramelspacher-Gutzweiler House.jpg', 0.74, '50% 81%'),
    -- Elkhart County
    ('18039', 'File:Wellfield Botanic Gardens, Elkhart.jpg', 0.43, '50% 70%'),
    -- Fayette County
    ('18041', 'File:Roberts Park grounds, Connersville.jpg', 0.2, '50% 85%'),
    -- Floyd County
    ('18043', 'File:Limestone with Brush - panoramio.jpg', 0.58, '50% 0%'),
    -- Fountain County
    ('18045', 'File:Fountain County Clerk''s Building.jpg', 0.62, '50% 59%'),
    -- Franklin County
    ('18047', 'File:Brookville Carnegie Library from southwest.jpg', 0.65, '50% 76%'),
    -- Fulton County
    ('18049', 'File:Michigan Road north of Rochester.jpg', 0.26, '50% 75%'),
    -- Gibson County
    ('18051', 'File:Mussel Knoll.jpg', 0.73, '50% 76%'),
    -- Grant County
    ('18053', 'File:J.W. Patterson House in Fairmount.jpg', 0.8, '50% 100%'),
    -- Greene County
    ('18055', 'File:Worthington, Indiana fountain.jpg', 0.5, '50% 84%'),
    -- Hamilton County
    ('18057', 'File:Downtown Atlanta Indiana.jpg', 0.3, '50% 95%'),
    -- Hancock County
    ('18059', 'File:Intersection of Main Street and Depot.jpg', 0.49, '50% 85%'),
    -- Harrison County
    ('18061', 'File:Laconia post office.jpg', 0.79, '50% 76%'),
    -- Hendricks County
    ('18063', 'File:Coatesville Town Hall.jpg', 0.93, '50% 67%'),
    -- Henry County
    ('18065', 'File:Downtown Knightstown, Indiana.jpg', 0.62, '50% 93%'),
    -- Howard County
    ('18067', 'File:Lake Erie and Western Depot in Kokomo.jpg', 0.58, '50% 71%'),
    -- Huntington County
    ('18069', 'File:Cherry Street in Hawley Heights.jpg', 0.39, '50% 94%'),
    -- Jackson County
    ('18071', 'File:Myers farmstead at Muscatatuck NWR.jpg', 0.26, '50% 100%'),
    -- Jasper County
    ('18073', 'File:Charles Halleck Student Center.jpg', 0.49, '50% 85%'),
    -- Jay County
    ('18075', 'File:Penn Township soybean field on IN 18.jpg', 0.37, '50% 72%'),
    -- Jefferson County
    ('18077', 'File:Hanover Township fire department.jpg', 0.59, '50% 73%'),
    -- Jennings County
    ('18079', 'File:Walnut at Jackson in North Vernon.jpg', 0.84, '50% 96%'),
    -- Johnson County
    ('18081', 'File:Town of Whiteland Town Hall.jpg', 0.19, '50% 85%'),
    -- Knox County
    ('18083', 'File:Grain fields in Steen Township.jpg', 0.58, '50% 98%'),
    -- Kosciusko County
    ('18085', 'File:Huntington from Main in Syracuse.jpg', 0.71, '50% 87%'),
    -- LaGrange County
    ('18087', 'File:John O''Ferrell Store.jpg', 0.73, '50% 93%'),
    -- Lake County
    ('18089', 'File:Center near Third in Hobart.jpg', 0.72, '50% 88%'),
    -- LaPorte County
    ('18091', 'File:Rolling Prairie, United States (Unsplash).jpg', 0.64, '50% 72%'),
    -- Lawrence County
    ('18093', 'File:Helton-Mayo Farm.jpg', 0.43, '50% 86%'),
    -- Madison County
    ('18095', 'File:Tenth Street in the Anderson West Central HD.jpg', 0.76, '50% 67%'),
    -- Marion County
    ('18097', 'File:Indiana Central Canal in Rocky Ripple.jpg', 0, '50% 85%'),
    -- Marshall County
    ('18099', 'File:Lake Maxinkuckee beach at Culver.jpg', 0.34, '50% 81%'),
    -- Martin County
    ('18101', 'File:Main Street in downtown Shoals.jpg', 0.59, '50% 98%'),
    -- Miami County
    ('18103', 'File:Old Peru High School.jpg', 0.39, '50% 87%'),
    -- Monroe County
    ('18105', 'File:Benton Township Fire Department in Unionville.jpg', 0.46, '50% 85%'),
    -- Montgomery County
    ('18107', 'File:Cross Street in downtown Waveland.jpg', 0.41, '50% 87%'),
    -- Morgan County
    ('18109', 'File:Lake Hart through trees.jpg', 0, '50% 84%'),
    -- Newton County
    ('18111', 'File:Streetside on Newton in Goodland.jpg', 0.62, '50% 85%'),
    -- Noble County
    ('18113', 'File:Jefferson north of Orange, Cromwell.jpg', 0.74, '50% 95%'),
    -- Ohio County
    ('18115', 'File:Main Street in downtown Rising Sun.jpg', 0.6, '50% 93%'),
    -- Orange County
    ('18117', 'File:Freeman''s Corner.jpg', 0.38, '50% 86%'),
    -- Owen County
    ('18119', 'File:Main east of Fourth in Gosport.jpg', 0.63, '50% 80%'),
    -- Parke County
    ('18121', 'File:Joseph Finney House from a distance.jpg', 0.04, '50% 86%'),
    -- Perry County
    ('18123', 'File:Tobin Township near mile 694.jpg', 0.24, '50% 76%'),
    -- Pike County
    ('18125', 'File:Pike County Courthouse in Petersburg from north.jpg', 0.75, '50% 100%'),
    -- Porter County
    ('18127', 'File:Boone Grove Post Office.jpg', 0.8, '50% 8%'),
    -- Posey County
    ('18129', 'File:Mount Vernon Carnegie Library, 520 Main.jpg', 0.47, '50% 0%'),
    -- Pulaski County
    ('18131', 'File:Jasper-Pulaski platform.png', 0.03, '50% 83%'),
    -- Putnam County
    ('18133', 'File:James Edington Montgomery O''Hair House.jpg', 0.83, '50% 89%'),
    -- Randolph County
    ('18135', 'File:Kerr Block in Union City.jpg', 0.49, '50% 95%'),
    -- Ripley County
    ('18137', 'File:Friendship Stone Arch Bridge.jpg', 0.42, '50% 92%'),
    -- Rush County
    ('18139', 'File:Dr. John Arnold Farmhouse and outbuildings.jpg', 0.3, '50% 93%'),
    -- St. Joseph County
    ('18141', 'File:Central High School & Boys Vocational School.jpg', 0.27, '50% 0%'),
    -- Scott County
    ('18143', 'File:Hardy Lake picnic area with boats on lake.jpg', 0.37, '50% 85%'),
    -- Shelby County
    ('18145', 'File:Mt. Auburn Indiana.jpg', 0.27, '50% 92%'),
    -- Spencer County
    ('18147', 'File:Carnegie library in Rockport, Indiana.jpg', 0.61, '50% 26%'),
    -- Starke County
    ('18149', 'File:Courthouse Square in Knox.jpg', 0.27, '50% 45%'),
    -- Steuben County
    ('18151', 'File:Downtown Fremont, Indiana.jpg', 0.75, '50% 72%'),
    -- Sullivan County
    ('18153', 'File:Court Street in downtown Sullivan.jpg', 0.62, '50% 0%'),
    -- Switzerland County
    ('18155', 'File:Egypt Bottom wheat field.jpg', 0.25, '50% 86%'),
    -- Tippecanoe County
    ('18157', 'File:Battle Ground, Indiana.png', 0.23, '50% 95%'),
    -- Tipton County
    ('18159', 'File:Jefferson Township, IN, USA - panoramio (4).jpg', 0.55, '50% 79%'),
    -- Union County
    ('18161', 'File:Courthouse Square Gazebo, Liberty, IN (48490989701).jpg', 0.47, '50% 50%'),
    -- Vanderburgh County
    ('18163', 'File:Evansville Municipal Market.jpg', 0.31, '50% 95%'),
    -- Vermillion County
    ('18165', 'File:Main Street in downtown Clinton.jpg', 0.82, '50% 76%'),
    -- Vigo County
    ('18167', 'File:Citizens'' Trust Company Building.jpg', 0.68, '50% 100%'),
    -- Wabash County
    ('18169', 'File:La Fontaine Indiana Town Hall.jpg', 0.64, '50% 93%'),
    -- Warren County
    ('18171', 'File:Hedrick, Indiana.png', 0.33, '50% 85%'),
    -- Warrick County
    ('18173', 'File:Ellerbusch Site near Newburgh.jpg', 0.54, '50% 35%'),
    -- Washington County
    ('18175', 'File:Little York, Indiana.jpg', 0.28, '50% 87%'),
    -- Wayne County
    ('18177', 'File:East Main Street Historic District in Richmond.jpg', 0.65, '50% 65%'),
    -- Wells County
    ('18179', 'File:Indiana State Road 1.jpg', 0.26, '50% 100%'),
    -- White County
    ('18181', 'File:Meadow Lake Wind Farm - Wolcott, Indiana, USA - October 7, 2023.jpg', 0.79, '50% 89%'),
    -- Whitley County
    ('18183', 'File:Columbia City, IN 46725, USA - panoramio (6).jpg', 0.56, '50% 31%')
)
UPDATE essentials.county_banner_review r
   SET status          = 'keep',
       chosen_title    = d.chosen_title,
       vertical_anchor = d.vertical_anchor,
       focus           = d.focus,
       decided_at      = TIMESTAMPTZ '2026-12-02 06:59:47+00',
       decided_by      = 'operator'
  FROM decided d
 WHERE r.geoid = d.geoid
   AND r.state_usps = 'IN';

-- ── POST-VERIFY ─────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  n_keep int; n_left int; n_bad_focus int; n_bad_anchor int; n_caption int; n_other_changed int;
  left_geoid text;
BEGIN
  SELECT count(*) INTO n_keep FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status = 'keep';
  IF n_keep <> 91 THEN
    RAISE EXCEPTION 'P1: expected 91 Indiana keeps, found %', n_keep;
  END IF;

  -- P2 · EXACTLY ONE COUNTY IS LEFT UNDECIDED, AND IT MUST BE THE ONE NAMED IN THE HEADER.
  -- A count alone would pass if some OTHER county had quietly failed to update, so the gate
  -- asserts the geoid rather than the cardinality.
  SELECT count(*) INTO n_left FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status <> 'keep';
  IF n_left <> 1 THEN
    RAISE EXCEPTION 'P2: expected exactly 1 Indiana county left undecided (Decatur), found %', n_left;
  END IF;
  SELECT geoid INTO left_geoid FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status <> 'keep';
  IF left_geoid <> '18031' THEN
    RAISE EXCEPTION 'P2: the undecided Indiana county is %, not Decatur (18031)', left_geoid;
  END IF;

  -- 🔴 P3 IS THE REASON THIS GATE EXISTS AT ALL. A bare '83%' satisfies every other check in
  -- this file and in the table: it is a string, it is not null, the keep is complete, the FK
  -- holds. CSS then reads that single value as the HORIZONTAL position and centres the band
  -- vertically -- the operator's crop silently discarded, on every county, with nothing red
  -- anywhere. The review page wrote exactly that until it was fixed today. So the shape of the
  -- string is asserted here, against the same rule countyBannerReviewService enforces on a
  -- save: two percentages, each 0-100.
  -- Scoped to the keeps: Decatur is deliberately still pending with a NULL focus, and a gate
  -- that flagged it would be red for the one row this file is right to leave alone.
  SELECT count(*) INTO n_bad_focus FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status = 'keep'
     AND focus !~ '^[0-9]{1,3}([.][0-9]+)?% [0-9]{1,3}([.][0-9]+)?%$';
  IF n_bad_focus <> 0 THEN
    RAISE EXCEPTION 'P3: % Indiana rows carry a focus that is not a two-axis object-position', n_bad_focus;
  END IF;

  SELECT count(*) INTO n_bad_anchor FROM essentials.county_banner_review
   WHERE state_usps = 'IN' AND status = 'keep'
     AND (vertical_anchor IS NULL OR vertical_anchor < 0 OR vertical_anchor > 1);
  IF n_bad_anchor <> 0 THEN
    RAISE EXCEPTION 'P4: % Indiana rows carry an anchor outside 0-1', n_bad_anchor;
  END IF;

  -- A caption-located keep that was never sighted is the one thing this file could introduce
  -- that the admin surface refuses. Every Indiana candidate is geometry-located today, so this
  -- must be zero; it is asserted rather than assumed because the import can change located_by.
  SELECT count(*) INTO n_caption
    FROM essentials.county_banner_review r
    JOIN essentials.county_banner_candidates c
      ON c.geoid = r.geoid AND c.commons_title = r.chosen_title
   WHERE r.state_usps = 'IN' AND c.located_by = 'caption' AND r.caption_sighted = false;
  IF n_caption <> 0 THEN
    RAISE EXCEPTION 'P5: % Indiana keeps are caption-located and unsighted', n_caption;
  END IF;

  -- Delaware's three rows are the live control from CC_0457 and must be exactly as they were.
  SELECT count(*) INTO n_other_changed FROM essentials.county_banner_review
   WHERE state_usps <> 'IN' AND decided_by = 'operator';
  IF n_other_changed <> 0 THEN
    RAISE EXCEPTION 'P6: this file touched % rows outside Indiana', n_other_changed;
  END IF;

  RAISE NOTICE 'CC_0572 ok: 91 Indiana counties keep, Decatur (18031) left pending for a caption sighting, every focus a two-axis object-position, every anchor in range, nothing outside Indiana touched';
END $$;

COMMIT;
