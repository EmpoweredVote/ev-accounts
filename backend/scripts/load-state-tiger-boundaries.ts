/**
 * load-state-tiger-boundaries.ts
 *
 * Generalized state-parameterized TIGER loader. Subsumes load-ca-state-boundaries.ts,
 * load-tx-state-boundaries.ts, load-us-congressional-boundaries.ts (deleted in
 * Phase 130 Commit C). See .planning/phases/130-tiger-generalization-ca-tx-regression-gate/.
 *
 * This file is the SKELETON delivered in 130-03. Per-layer record handling
 * (cd, sldu, sldl, unsd, place, county, cousub, cd119) is wired in 130-04.
 *
 * Usage (after 130-04):
 *   npx tsx scripts/load-state-tiger-boundaries.ts --state CA --fips 06 --layers cd,sldu
 *   npx tsx scripts/load-state-tiger-boundaries.ts --state TX --fips 48 --layers sldu,sldl,county --dry-run
 *
 * Today (130-03): CLI parsing + allowlist enforcement + helpers exist; layer
 * dispatch throws "processLayer dispatch not yet wired — see 130-04".
 */

import { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import AdmZip from 'adm-zip';
import * as shapefile from 'shapefile';
import { pathToFileURL } from 'url';
import { ocdDistrictSuffix } from '../src/lib/ocdDistrictSuffix.js';
import * as dotenv from 'dotenv';
dotenv.config();

// ─── Per-state TIGER layer allowlist (D-04 — copy VERBATIM) ──────────────────
//
// Inline as code (NOT loaded from JSON, NOT configurable). Adding a new state
// is a code change, on purpose: it forces an explicit review of which layers
// are safe for that state.
//
const STATE_LAYER_ALLOWLIST: Record<string, Set<string>> = {
  CA: new Set(['cd', 'sldu', 'sldl', 'unsd', 'place', 'county', 'cousub']),
  TX: new Set(['cd', 'sldu', 'sldl', 'county', 'place']),
  UT: new Set(['cd119', 'sldu', 'sldl', 'unsd', 'place', 'county', 'aiannh']),
  IN: new Set(['cd', 'sldu', 'sldl', 'unsd', 'place', 'cousub']),
  MA: new Set(['cd', 'sldu', 'sldl', 'place', 'county', 'cousub']),
  ME: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  OR: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  MD: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  VA: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  NV: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  AZ: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  // WI. sldu/sldl: the 2024-vintage TIGER set was verified to be the 2023 Wisconsin Act 94
  // remap (enacted 2024-02-19) via identity-anchor probes against TIGERweb: Burlington ->
  // AD 33 / SD 11, downtown Racine -> AD 62 / SD 21, Sturtevant -> AD 66 / SD 22, with the
  // Assembly-into-Senate nesting internally consistent.
  // place/cousub: Wisconsin is a strong-MCD state — its 1,850 towns/villages/cities are ALL
  // elected governments, so cousub carries real bodies here (unlike CA's statistical CCDs)
  // and WI is added to COUSUB_FUNCSTAT_STATES below. Incorporated municipalities appear in
  // BOTH layers (Racine is place 5566000 AND an MCD); towns appear ONLY in cousub.
  // school: all THREE tiers are loaded together on purpose. WI is a union-high-school state,
  // so unsd alone under-covers it — rural Racine County sits in an elementary district AND a
  // union high district, i.e. two separate elected boards. elsd/scsd layer support was added
  // for exactly this.
  WI: new Set(['sldu', 'sldl', 'place', 'cousub', 'unsd', 'elsd', 'scsd']),
  // WA. place: Washington's incorporated cities and towns are elected governments.
  // cousub is deliberately EXCLUDED — WA county subdivisions are statistical CCDs,
  // not elected bodies, same as CA. Do NOT add WA to COUSUB_FUNCSTAT_STATES.
  // sldu/sldl: WA has 49 legislative districts, each electing ONE senator and TWO
  // representatives (Position 1 / Position 2) over the SAME boundary — the same
  // multi-member shape as AZ. TIGER SLDL is therefore 49 polygons covering 98
  // seats, NOT 98 polygons. Counts asserted in the WA pre-flight block below.
  // cd119 (10) and county (39) are already loaded for WA and are not re-run here.
  WA: new Set(['place', 'sldu', 'sldl']),
  // CO. sldu/sldl: Colorado has 35 Senate and 65 House districts as DISTINCT polygons —
  // single-member in both chambers, so the polygon count equals the seat count (unlike
  // AZ/WA, where one SLDL polygon carries two seats). Measured 2026-08-21 against TIGER
  // 2024 FIPS 08: 35 / 65 with NO 'ZZZ' pseudo-district in either file, so the skip rule
  // is a no-op here rather than the -1 it is in WI.
  // VINTAGE IS CORRECT AS PLAIN TIGER 2024: Colorado's independent-commission map has been
  // in effect since 2021 and the state did NOT redistrict mid-decade, so these are the maps
  // governing the 2026 election. This is why CO gets G5210/G5220 and NOT the 'G5200V26'
  // vintage-tagged treatment used by the states that redrew (whose sources read like
  // 'al_sos_2026') — that suffix is a congressional-only convention.
  // place: Colorado's incorporated cities and towns are elected governments. 272 G4110
  // records; the 210 G4210 CDPs in the same file are statistical and are filtered out.
  // cousub is deliberately EXCLUDED — CO county subdivisions are statistical CCDs, not
  // elected bodies, same as CA and WA. Do NOT add CO to COUSUB_FUNCSTAT_STATES.
  // cd/cd119 and county are NOT re-run here: prod already holds 8 G5200 congressional and
  // 64 G4020 county polygons for FIPS 08.
  CO: new Set(['sldu', 'sldl', 'place']),
  // DC's TIGER 2024 SLDL file (tl_2024_11_sldl.zip) returns HTTP 404 from
  // Census as of 2026-08-22, verified directly; DC's SLDU returns 200, so
  // this is specific to the one file -- the only 404 across all ~55
  // allowlisted state x layer URLs. TIGER files DC's 8 WARDS as the SLDL
  // layer (G5220, geo_id 11001..11008 -- see the DC carve-out in
  // src/lib/geoIdGuard.ts), so DC ward geometry cannot currently be reloaded
  // from TIGER 2024. DC's wards are already in prod, so nothing is blocked
  // today. Pre-existing Census-side gap, not caused by any change here.
  DC: new Set(['sldl']),
  // NC. sldu/sldl: SL 2023-146 (Senate) and SL 2023-149 (House), both enacted
  // 2023-10-25 and STILL the operative maps for 2026 — only the CONGRESSIONAL
  // map was redrawn for 2026 (SL 2025-95), and it is already loaded as G5200V26.
  // TIGER 2024 carries LSY=2024 on both layers, i.e. the 2023 Acts. Verified by
  // identity anchors against Buncombe County's own GIS: Asheville -> HD-116
  // (Turner) / SD-49 (Mayfield), Weaverville -> HD-115 (Prather), Black Mountain
  // -> HD-114 (Ager) / SD-46 (Daniel).
  // 120 sldl and 50 sldu polygons = 120 and 50 seats; single-member both chambers.
  // county is EXCLUDED: all 100 NC counties already exist with geo_id and carry
  // offices in later waves — do not disturb them.
  // place is declared here but is NOT run in wave 1; waves 2 and 3 run it alone
  // so a city mistake never forces a re-run of 170 seats.
  NC: new Set(['sldu', 'sldl', 'place']),
  // FL (Knight Foundation program, wave FL-1). sldu/sldl: Florida's operative
  // legislative maps are the 2022 apportionment adopted after the 2020 census.
  // Florida redistricts decennially, so the next legislative remap is 2032; only the
  // CONGRESSIONAL map was litigated after 2022 and the House/Senate plans were not
  // disturbed. TIGER 2024 carries LSY=2024 on both layers, i.e. the maps used for the
  // 2024 elections, which are still current.
  // Counts MEASURED against raw TIGER 2024 FIPS 12 on 2026-08-28 by reading the .dbf
  // inside each zip directly: sldl 120, sldu 40, ZERO 'ZZZ' pseudo-districts in either
  // file, so skipDistrictCodes removes nothing here.
  // Florida is SINGLE-MEMBER in both chambers, so polygon count EQUALS seat count —
  // unlike AZ/WA (and ND/SD in later Knight waves) where one sldl polygon covers two
  // seats. Asserted in the FL pre-flight block below.
  // 🔴 sldl and sldu GEOIDs BOTH start at 12001 — the geo_id collision is TOTAL for
  // districts 1-40 ('12040' is both HD-40 and SD-40). Every downstream join must pair
  // geo_id with mtfcc/district_type; see verify-fl-tiger-import.sql.
  // county is EXCLUDED: all 67 FL counties already exist with geo_id and carry offices
  // in later Knight waves — do not disturb them.
  // place: 956 raw records = 411 G4110 incorporated municipalities + 545 G4210 CDPs.
  // The G4110 filter in the pre-flight (same as OR/MD/VA/NV/AZ/WA/CO/NC) excludes the
  // CDPs, so the 545 fake-municipality rows are never counted, let alone written.
  // cousub is deliberately EXCLUDED — Florida is not a strong-MCD state, so its county
  // subdivisions are statistical like CA/WA/CO. Do NOT add FL to COUSUB_FUNCSTAT_STATES.
  FL: new Set(['sldu', 'sldl', 'place']),
  // GA. Knight program slice 2 (Columbus, Macon, Milledgeville). Counts MEASURED against
  // raw TIGER 2024 FIPS 13 on 2026-08-31 by reading the .dbf directly; asserted in the GA
  // pre-flight block below.
  // 🔴 VINTAGE IS THE 2023 REMEDIAL PLAN, AND THAT WAS PROVEN, NOT ASSUMED. Georgia's 2021
  // legislative maps were STRUCK DOWN on 2023-10-26; remedial House and Senate plans were
  // signed 2023-12-08 and approved 2023-12-28. TIGER 2024 carries LSY=2024 on both layers,
  // but LSY is a field, not proof. Every one of the 180 + 56 TIGER polygons was tested at
  // its own interior point against the General Assembly's own 'Current Georgia House (2023)'
  // and 'Current Georgia Senate (2023)' GeoJSON: 180/180 and 56/56 agree, 0 differ.
  // 🔴 TEST EVERY DISTRICT WHEN THE STATE PUBLISHES THE WHOLE MAP. A remap leaves many
  // districts untouched, so a three-anchor check can pass on the superseded map. See
  // .planning/knight-foundation/ga.md.
  // Georgia is single-member in BOTH chambers, so polygon count IS seat count: 180 + 56.
  // 🔴 THE geo_id COLLISION IS THREE-WAY HERE, worse than Florida's. sldl runs 13001..13180,
  // sldu 13001..13056, and 89 of the 159 county GEOIDs fall inside the sldl range — '13009'
  // is Baldwin County AND House District 9. Every downstream join must pair geo_id with
  // district_type or mtfcc; never match a district on label.
  // county is EXCLUDED: all 159 GA counties already exist with geo_id and carry the county
  // districts this slice hangs offices on — do not disturb them.
  // place: 675 raw records = 537 G4110 incorporated municipalities + 138 G4210 CDPs. The
  // G4110 filter in the pre-flight excludes the CDPs, as for FL/NC/CO/WA and the rest.
  // cousub is deliberately EXCLUDED — Georgia is not a strong-MCD state, its county
  // subdivisions are statistical militia districts. Do NOT add GA to COUSUB_FUNCSTAT_STATES.
  GA: new Set(['sldu', 'sldl', 'place']),
  // TN. Knight program — unblocks the Nashville landing chip's State band. Migration 1855
  // seeded the 132 General Assembly offices (99 House + 33 Senate) but TN had ZERO G5210/G5220
  // geofences, so no address or chip could reach a single legislator: browsing Nashville
  // returned only the Governor while the same call for Columbus GA returned 5 HD + 2 SD.
  // This entry is what lets those polygons load. Counts MEASURED against raw TIGER 2024
  // FIPS 47 on 2026-09-11 by reading the .dbf directly; asserted in the TN pre-flight below.
  // 🔴 VINTAGE IS THE 2022 PLANS, AND THAT WAS PROVEN, NOT ASSUMED. Tennessee redistricted
  // MID-DECADE in May 2026 — but CONGRESSIONAL ONLY: HB 7002 repealed the mid-decade
  // prohibition and HB 7003 enacted the new congressional map, both signed 2026-05-07. The
  // legislative maps are untouched: House HB 1035 and Senate SB 780, both signed 2022-02-06.
  // A trial court struck the Senate map in Nov 2023, but the Tennessee Supreme Court REVERSED
  // on 2025-12-10 (House challenge rejected on the merits, Senate on standing), so the 2022
  // plans remain operative. The General Assembly's own member directory still links its
  // district maps under capitol.tn.gov/DistrictMaps/2022/.
  // TIGER 2024 carries LSY=2024 on both layers — but LSY is a field, not proof. Following the
  // GA precedent, EVERY polygon was tested: all 99 + 33 TIGER interior points (INTPTLAT/
  // INTPTLON) were probed against the State of Tennessee's own ArcGIS service
  // (tnmap.tn.gov/arcgis/rest/services/ADMINISTRATIVE_BOUNDARIES/LEGISLATIVE_DISTRICTS,
  // layer 0 Senate / layer 1 House, which the state publishes as current boundaries and whose
  // own feature counts are 33 and 99). Result: 132/132 agree, 0 differ.
  // Tennessee is single-member in BOTH chambers, so polygon count IS seat count: 99 + 33.
  // Art. II §5 fixes the House at ninety-nine; §6 caps the Senate at one-third of that and the
  // apportionment act sets 33. This is NOT the AZ/WA multi-member shape.
  // ⚠ TN HOUSE DISTRICTS DO NOT NEST INSIDE SENATE DISTRICTS, despite the exact 3:1 ratio that
  // invites the assumption. Measured 2026-09-11 against the loaded polygons: only 28 of 99
  // House districts fall wholly within a single Senate district, and there are 200 HD×SD
  // overlaps above 0.1% of HD area. Same conclusion as Colorado — a resident's Senate district
  // CANNOT be derived from their House district; both layers must be resolved independently by
  // ST_Covers, which is what address search already does.
  // 🔴 THE geo_id COLLISION IS THREE-WAY HERE, like Georgia's. sldl runs 47001..47099, sldu
  // 47001..47033, and TN's 95 county GEOIDs (47001..47189) overlap both — '47037' is Davidson
  // County AND House District 37. Every downstream join must pair geo_id with district_type or
  // mtfcc; never match a district on geo_id alone.
  // Neither SLD file carries a 'ZZZ' pseudo-district, so skipDistrictCodes removes nothing.
  // place/county are deliberately EXCLUDED: this entry exists to wire legislative routing, and
  // TN's counties already exist and carry the Nashville offices — do not disturb them.
  TN: new Set(['sldu', 'sldl']),
  // MN. Knight program slice 5 — Duluth and Saint Paul. Production held ZERO G5210/G5220
  // geofences and ZERO state legislative offices for Minnesota before this entry (measured
  // 2026-09-12), so no Minnesota address could reach a legislator at all.
  // Counts MEASURED 2026-09-12 by parsing the .dbf inside each TIGER 2024 FIPS 27 zip
  // directly, not inferred from statute: sldu 67, sldl 134, place 915 (855 G4110 + 60 G4210).
  // 🔴 VINTAGE IS L2022 AND THAT WAS PROVEN, NOT ASSUMED — AND A COUNT COULD NEVER PROVE IT.
  // Minnesota's 2012 plan ALSO had 67 Senate and 134 House districts with the SAME A/B
  // labelling, so 67/134 distinguishes the two plans not at all. LSY=2024 on both layers, but
  // LSY is a field, not proof (the TN precedent). The discriminator is a RENUMBERED district:
  // Duluth's Senate seat was District 7 under the 2012 plan and is District 8 under L2022 —
  // Jen McEwen served District 7 from 2021 to 2023 and was re-elected in the renumbered
  // District 8 in Nov 2022. Against Duluth City Hall (46.7828, -92.1057): TIGER's SD 008
  // interior point lies 10.0 km away and is the NEAREST of all 67, while SD 007 is 82.8 km;
  // HD 08A is 5.9 km and the NEAREST of all 134. Both agree with the Minnesota Legislative
  // Coordinating Commission's own point service, which returns SD 08 / HD 08A there.
  // ⚠ Interior-point proximity is strong pre-flight evidence, NOT point-in-polygon containment.
  // The proof is the post-load ST_Covers anchor check — see backend/data/seed-mn-2026/
  // anchors-L2022.json, which carries four anchors including a 64A/64B pair.
  // 🔴 THE TWO SLD LAYERS ARE PADDED DIFFERENTLY, AND A THIRD FORM EXISTS UPSTREAM.
  // SLDUST is THREE characters, zero-padded: '008'. SLDLST is two digits plus a letter: '08A'.
  // GEOIDs are therefore '27008' and '2708A'. The LCC service returns a fourth-of-a-kind '08'.
  // Normalise deliberately; do not assume a shared format between the chambers.
  // 🔴 A MINNESOTA HOUSE DISTRICT IS NOT AN INTEGER. Every SLDLST ends in A or B — measured
  // 67 A and 67 B, and all 67 senate-number groups contain exactly 2 members. Never cast, sort
  // or join one as a number: lexical order puts 10A before 2A.
  // ⚠ THE A/B PAIRING ABOVE IS LABEL STRUCTURE, NOT GEOMETRY. Whether each House district
  // actually falls inside its own Senate district must be measured with ST_Covers after the
  // load. Tennessee's 3:1 ratio invited exactly this assumption and only 28 of 99 nested;
  // Colorado behaves the same way. Do not infer containment from the numbering.
  // 🔴 geo_id COLLIDES WITH COUNTIES ON THE SENATE SIDE. sldu runs 27001..27067 and MN's 87
  // county GEOIDs run 27001..27173 — 34 of them fall inside the sldu range, so '27001' is
  // Aitkin County AND Senate District 1. Same shape as GA and TN. Every downstream join must
  // pair geo_id with district_type or mtfcc. sldl is safe by construction: '2708A' ends in a
  // letter and cannot collide with a numeric county GEOID.
  // Neither SLD file carries a 'ZZZ' pseudo-district, so skipDistrictCodes removes nothing.
  // place: Minnesota's incorporated cities are elected governments. The G4110 filter in the
  // pre-flight excludes the 60 G4210 CDPs, as for FL/GA/NC/CO/WA and the rest. This slice needs
  // Duluth 2717000 and St. Paul 2758000 — both G4110, FUNCSTAT 'A'. ⚠ TIGER names the capital
  // 'St. Paul', so a search for 'Saint Paul' matches NOTHING while '%St. Paul%' matches five
  // Minnesota cities. Match the GEOID, never the name.
  // cousub is deliberately EXCLUDED even though Minnesota IS a strong-MCD state whose townships
  // are elected governments — that is a real future need, but it is out of scope for slice 5 and
  // would add ~1,800 rows this wave cannot verify. Do NOT add MN to COUSUB_FUNCSTAT_STATES
  // without loading cousub. cd/county are EXCLUDED because production already holds all 8
  // Minnesota congressional districts and all 87 counties; reloading them is not idempotent
  // progress, it is a second chance to introduce a conflicting geo_id.
  MN: new Set(['sldu', 'sldl', 'place']),
  // PA. Knight program slice 6 — Philadelphia and State College. Production held ZERO
  // G5210/G5220 rows for FIPS 42 and ZERO state legislative offices before this wave;
  // measured 2026-09-18.
  // Counts MEASURED against raw TIGER 2024 FIPS 42 on 2026-09-18 by parsing the .dbf inside
  // each zip directly, not inferred from the constitution:
  //   sldu   50 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, SLDUST '001'..'050'
  //   sldl  203 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, SLDLST '001'..'203'
  // Pennsylvania is single-member in both chambers, so these polygon counts ARE the seat
  // counts — unlike AZ/WA (and ND/SD in later Knight waves) where one sldl polygon carries
  // two seats. Codes are plain digits with no letter half, so ocdDistrictSuffix yields 203
  // and 50 DISTINCT suffixes; the MN/MD A-B collapse cannot arise here, and the pre-flight
  // asserts the distinct count anyway rather than reasoning about it.
  // 🔴 VINTAGE IS THE 2022 LRC FINAL PLAN, AND IT WAS PROVEN, NOT ASSUMED. 203/50 is also the
  // shape of the 2012 plan — the counts are fixed by Pa. Const. Art. II §16, so a count can
  // NEVER date this map. Every one of the 253 TIGER polygons was tested at its own internal
  // point against PennDOT's own 'Pa House 2026_07' and 'Pa Senatorial 2026_07' layers
  // (PASDA, maps.pasda.psu.edu, a Commonwealth source independent of Census): 203/203 and
  // 50/50 agree, 0 differ, 0 errors. The test was then run against the TIGER 2018 polygons'
  // internal points and FAILED on 44 House and 5 Senate districts, which is the control
  // showing it can fail. Three anchors move between the two vintages and all three resolve
  // to the 2024 file: State College SD 34 -> 25, Allentown SD 16 -> 14, Erie HD 2 -> 1.
  // 🔴 THE geo_id COLLISION IS THE WORST IN THE PROGRAM SO FAR, AND IT IS WITH COUNTIES.
  // sldl runs 42001..42203 and sldu 42001..42050, while PA's 67 counties are 42001..42133 odd:
  // measured 2026-09-18, ALL 67 county geo_ids are also a House district geo_id, 25 are also a
  // Senate district, and every one of the 50 Senate ids is also a House id — 142 new string
  // collisions from this one load. '42101' is Philadelphia County AND House District 101.
  // Every join must pair geo_id with mtfcc/district_type; this is NC-3's `37119` as a rule
  // rather than an incident. Congressional is unaffected (4-char ids, 4201..4217).
  // place/cousub are EXCLUDED: PA's G4110 (1,013), G4210 (989) and G4040 (2,573) rows were
  // loaded on 2026-09-18 by scripts/load-municipal-boundaries.sh, and Philadelphia city
  // 4260000 and State College borough 4273808 are both already present with geometry.
  // cd/county are EXCLUDED: prod already holds all 17 PA congressional and all 67 counties.
  PA: new Set(['sldu', 'sldl']),
  // SC. Knight program slice 7 — Columbia and Myrtle Beach. Production held ZERO
  // G5210/G5220 rows for FIPS 45 and ZERO state legislative offices before this wave;
  // measured 2026-09-20 (SC held 15 offices in total: 7 US House, 2 US Senate, 5 statewide
  // executives, plus 1 US Senate candidate office).
  // Counts MEASURED against raw TIGER 2024 FIPS 45 on 2026-09-20 by parsing the .dbf inside
  // each zip directly, not inferred from the constitution:
  //   sldu   46 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, SLDUST '001'..'046'
  //   sldl  124 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, SLDLST '001'..'124'
  // Both code ranges are contiguous and every polygon is a simple Polygon. South Carolina is
  // single-member in both chambers, so these polygon counts ARE the seat counts. Codes are
  // plain digits with no letter half, so the MN '08A' / MD '1A' collapse cannot arise; the
  // pre-flight asserts the distinct suffix count anyway rather than reasoning about it.
  // 🔴 VINTAGE WAS PROVEN, NOT ASSUMED — AND SOUTH CAROLINA IS A HARDER CASE THAN PENNSYLVANIA.
  // 124/46 is fixed by S.C. Const. Art. III, so a count can never date this map. Worse, the
  // House was redrawn TWICE in one year: Act 118 (2022-01-27), then Act 226 (2022-06-17), the
  // remedial plan RFA marks "effective for the 2024 election". A 124-polygon file is therefore
  // consistent with three different House maps, two of them five months apart.
  // Every one of the 170 TIGER polygons was tested at its own internal point against the STATE
  // of South Carolina's own ArcGIS server, gis.state.sc.us (Boundaries_Districts/House_Districts
  // and /Senate_Districts, maintained by the Revenue and Fiscal Affairs Office, the agency that
  // draws these maps — not a Census mirror): 124/124 and 46/46 agree, 0 differ, 0 errors.
  // The same sweep was then run against older vintages and FAILED as required:
  //   TIGER 2022 (Act 118)   3 House districts differ — HD 52 <-> 70 swap, and 95 -> 90
  //   TIGER 2018 (2012 plan) 21 House and 6 Senate districts differ
  // The Act 118 control is the one that matters: only THREE internal points move between the
  // superseded House map and the live one, so a count, a shape check and even a 2012-era
  // comparison would all wave the wrong map through.
  // Tool: scripts/verify-sc-tiger-vintage.mjs, which carries both halves.
  // 🔴 THE geo_id COLLISION IS WITH COUNTIES, AS IN PENNSYLVANIA. sldl runs 45001..45124 and
  // sldu 45001..45046, while SC's 46 counties are 45001..45091 odd: measured 2026-09-20, ALL 46
  // county geo_ids are also a House district geo_id, 23 are also a Senate district, and all 46
  // Senate ids are also House ids. '45079' is Richland County AND House District 79 — Richland
  // is Columbia's parent county, so this wave's own jurisdiction is inside the collision.
  // '45051' is Horry County AND House District 51, which is Myrtle Beach's. Every join must
  // pair geo_id with mtfcc/district_type. Congressional is unaffected (4-char ids, 4501..4507).
  // place/cousub are EXCLUDED: SC's G4110 (271) and G4210 (204) rows were loaded on 2026-09-19
  // by the municipal wave, and Columbia city 4516000 and Myrtle Beach city 4549075 are both
  // already present with geometry.
  // cd/county are EXCLUDED: prod already holds all 7 SC congressional and all 46 counties.
  SC: new Set(['sldu', 'sldl']),
  // OH. Knight program slice 8 — Akron and Summit County. Production held ZERO G5210/G5220
  // rows for FIPS 39 and ZERO state legislative offices before this wave; measured
  // 2026-09-23 (Ohio held 23 offices in total: 15 US House, 5 statewide executives, 2 US
  // Senators — plus a `Candidate for U.S. Senate — Ohio` row holding Sherrod Brown, which is
  // a candidate office and must not be counted as a third senator).
  // Counts MEASURED against raw TIGER 2024 FIPS 39 on 2026-09-23 by parsing the .dbf inside
  // each zip directly, not inferred from the constitution:
  //   sldu   33 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, SLDUST '001'..'033'
  //   sldl   99 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, SLDLST '001'..'099'
  // Ohio is single-member in BOTH chambers, so these polygon counts ARE the seat counts —
  // unlike AZ/WA, and unlike ND/SD later in this same program. Codes are plain digits with no
  // letter half, so the MN '08A' / MD '1A' collapse cannot arise; the pre-flight asserts the
  // distinct suffix count anyway rather than reasoning about it.
  // 🔴 VINTAGE WAS PROVEN, NOT ASSUMED. Ohio has been 99/33 for decades, so the 2021, 2022 and
  // 2023 plans are all exactly this shape and a count can never date the map. The operative
  // plan is the Ohio Redistricting Commission's, adopted 2023-09-26 and CORRECTED 2023-09-29,
  // upheld by the Ohio Supreme Court in November 2023, governing the 2024 through 2030
  // elections. Every one of the 132 TIGER polygons was located at its own published internal
  // point inside the SECRETARY OF STATE's own shapefiles — ohiosos.gov's
  // `2024-2032-sd-shapefile.zip` and `2024-2032-hd-shapefile.zip`, whose members are named
  // "Corrected Sept 29 2023 Unified Bipartisan Redistricting Plan SD/HD SHP" — and all 132
  // agree: 33/33 Senate, 99/99 House, 0 differ, 0 ambiguous.
  // The control FAILED as required: the same sweep against TIGER 2022 (the superseded plan)
  // disagrees on 4 of 33 Senate and 18 of 99 House. ⚠ AND IT STILL AGREES ON 29 AND 81 —
  // most districts did not move, which is exactly why the wrong map survives a count, a shape
  // check and a spot check. Among the disagreements SENATE 27 AND 28 SWAP, and Akron — this
  // slice's own city — sits in one of them, so the wrong vintage would have put Akron in the
  // wrong Senate district while looking entirely correct.
  // Tool: scripts/verify-oh-tiger-vintage.mjs, which carries both halves.
  // 🔴 THE SECRETARY OF STATE IS BEHIND A WAF: ohiosos.gov returns HTTP 403 with a ~1.25 MB
  // HTML challenge page to a bare request, to a browser UA alone, AND to a full Chrome header
  // set with a same-origin Referer. Both asset URLs returned a challenge of IDENTICAL SIZE —
  // a uniform answer is a broken detector. The zips must be fetched in Playwright; the
  // verifier takes them via --sos-dir and refuses to run without them.
  // 🔴 AND OHIO'S OWN GIS SERVICE IS THE TRAP, NOT THE ANSWER:
  // geo.oit.ohio.gov/arcgis/rest/services/OhioHouseSenateDistricts/MapServer layer 1 is titled
  // "Ohio House Districts (2012- 2022)" — the SUPERSEDED map, named so that it invites exactly
  // this use, and the host failed to connect on both 443 and 80 when measured. A layer's title
  // is not its vintage.
  // 🔴 THE geo_id COLLISION IS WITH COUNTIES, AS IN PA AND SC. sldl runs 39001..39099 and sldu
  // 39001..39033, while Ohio's 88 counties are 39001..39175 odd. Summit County — Akron's
  // parent, this wave's own jurisdiction — is 39153, outside the legislative range, but 33 of
  // 33 Senate ids and most House ids collide with a county. ⚠ AND '39153' ALREADY COLLIDES
  // ACROSS STATES: geofence_boundaries holds Summit County (G4020, state '39') and a
  // MISSISSIPPI ZCTA (G6350, state '28') on that same geo_id — live again at slice 16 (Biloxi).
  // Every join must pair geo_id with mtfcc/district_type.
  // place/cousub/CDP are EXCLUDED and MUST NOT be re-run: Ohio's G4110 (925), G4040 (1,590)
  // and G4210 (340) rows were loaded on 2026-09-18 by the national municipal import, and Akron
  // city 3901000 is already present with geometry at 62.2741 sq mi. Ohio is the first Knight
  // slice that owes no `place` load.
  // cd/county are EXCLUDED: prod already holds all 15 OH congressional (G5200) and all 88
  // counties — plus 15 G5200V26 rows, source `oh_orc_2025`, the 2026-2032 congressional remap
  // adopted 2025-10-31, which this wave does not touch.
  OH: new Set(['sldu', 'sldl']),
  // MI. Knight program slice 11 — Detroit and Wayne County. Production held ZERO G5210/G5220
  // rows for FIPS 26 and ZERO state legislative offices before this wave; measured 2026-09-24
  // (Michigan held 13 G5200 congressional districts, 83 counties, 533 G4110 places, 212 G4210
  // CDPs and 1,540 G4040 county subdivisions, none of which this wave touches).
  // Counts MEASURED against raw TIGER 2025 FIPS 26 on 2026-09-24 by parsing the .dbf inside
  // each zip directly, not inferred from the constitution:
  //   sldu   38 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, SLDUST '001'..'038'
  //   sldl  110 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, SLDLST '001'..'110'
  // Michigan is single-member in BOTH chambers, so these polygon counts ARE the seat counts —
  // unlike AZ/WA and unlike ND/SD later in this same program. Codes are plain digits with no
  // letter half, so the MN '08A' / MD '1A' collapse cannot arise; the pre-flight asserts the
  // distinct suffix count anyway rather than reasoning about it.
  //
  // 🔴🔴 VINTAGE IS THE WHOLE GAME ON THIS SLICE AND DETROIT IS THE REASON. Michigan has had
  // 110 House and 38 Senate seats since 1964, so a count dates nothing. In Agee v. Benson
  // (W.D. Mich., 2023-12-21) a three-judge panel held the MICRC drew 13 Detroit-area districts
  // predominantly on the basis of race and enjoined them. FOUR real plans are in play and all
  // four are 110/38.
  // 🔴🔴 AND THE TWO CHAMBERS MOVED ON DIFFERENT DATES, SO THE CORRECT PLAN IS NOT THE NEWEST
  // ONE FOR BOTH. This wave loads the map each SITTING member was elected under:
  //   sldl -> "Motown Sound FC E1", approved 2024-03-27, used from the 2024 election onward.
  //   sldu -> "Linden" (2021 MICRC). Senators serve FOUR-YEAR terms and were last elected in
  //           November 2022, so the sitting Senate represents Linden until 2026-12-31. The
  //           remedial Senate plan "Crane A1" (MICRC 2024-06-26, panel 2024-07-26) is
  //           authorised FOR THE 2026 ELECTIONS and is NOT the current map.
  // ⚠ 🔴 THEREFORE THIS LOAD HAS A KNOWN EXPIRY ON THE SENATE HALF: members elected
  // 2026-11-03 take office 2027-01-01 under Crane A1, and sldu must be re-loaded then. See
  // PROGRAM.md; the same shape as the FL 2026 polygon gap.
  // 🔴 LSY IS A LABEL, NOT A VINTAGE — TIGER 2024 AND 2025 BOTH STAMP sldu LSY=2024 AND BOTH
  // CARRY LINDEN. Measured across TIGER 2022/2023/2024/2025: the Senate layer is byte-stable
  // (max per-district area change 0.0005%), so NO TIGER vintage through 2025 carries Crane A1.
  // Reading LSY would have asserted the opposite. The House layer DOES move at 2023 -> 2024,
  // on 18 of 110 districts by up to 35.6% of area.
  // 🔴 VINTAGE WAS PROVEN SEPARATELY PER CHAMBER, NOT ASSUMED, against the State of Michigan's
  // own ArcGIS organisation (dxRQUfTDNtfqZ301) — which the MICRC's own mapping-data page names
  // as the publisher of the 2024 maps rather than hosting them itself. All 3,017 Michigan 2020
  // census tract internal points were located in both layers:
  //   TIGER 2025 sldl vs Motown Sound FC E1 : 2,969/2,969 tracts, 109/109 locatable seats
  //   TIGER 2025 sldu vs Linden             : 2,968/2,968 tracts,  38/38  seats
  // The controls are the REAL COMPETING PLANS, not a stale vintage, and both failed:
  //   vs Hickory (2021 House) 284 of 2,968 tracts and 6 seats disagree
  //   vs Crane A1 (2024 Senate) 483 of 2,969 tracts and 6 seats disagree
  // Tool: scripts/verify-mi-tiger-vintage.mjs, with --self-test to watch it fail.
  // 🔴 A PER-DISTRICT AREA TEST WAS TRIED FIRST AND DOES NOT SEPARATE — IT MEASURES THE GREAT
  // LAKES. TIGER legislative polygons carry lake water; the state's layers are clipped to the
  // shoreline, so House 88 differs by 931% and Senate 31 by 450% between two digitisations of
  // the SAME plan, swamping the 1.2%-35% a real redraw produces. Both the claim and its
  // control "failed" on the same districts — a metric that does not separate is a ranking.
  // ⚠ HD-109's own published internal point (46.720711,-87.411743) lies in Lake Superior about
  // 20 km north of Marquette and is in NO state polygon; it is scored by its tract points and
  // declared in the verifier rather than ignored.
  // ⚠ AN UNSCOPED SEARCH FOR THESE PLAN NAMES IS A JURISDICTION COLLISION: ArcGIS Hub answers
  // "motown sound" with a Detroit history story map and "crane a1" with sandhill crane hunting
  // zones in Texas, North Dakota and Montana. Scope to the org. ⚠ And the layers' `Layout`
  // field is NOT the plan name — it reads "Landscape".
  // ⚠ michigan.gov 403s a BARE request and answers a UA-only request with HTTP 200 — the
  // inverse of the ohiosos.gov WAF, where a full Chrome header set was also refused.
  // 🔴 THE geo_id COLLISION IS WITH COUNTIES, AS IN PA, SC AND OH. sldl runs 26001..26110 and
  // sldu 26001..26038, while Michigan's 83 counties are 26001..26165 odd. Wayne County —
  // Detroit's parent, this wave's own jurisdiction — is 26163, outside the legislative range,
  // but all 38 Senate ids and most House ids collide with a county. Every join must pair
  // geo_id with mtfcc/district_type.
  // place/cousub/CDP are EXCLUDED and MUST NOT be re-run: Michigan's G4110 (533), G4040
  // (1,540) and G4210 (212) rows are already present, and Detroit city 2622000 is already
  // present with geometry. This is the Ohio shape — a slice that owes no `place` load.
  // cd/county are EXCLUDED: prod already holds all 13 MI congressional (G5200) and all 83
  // counties.
  MI: new Set(['sldu', 'sldl']),
  // ND. Knight program slice 12 — Grand Forks and Grand Forks County. Production held ZERO
  // G5210/G5220 rows for FIPS 38 and ZERO state legislative offices before this wave;
  // measured 2026-09-25 (North Dakota held 8 offices in total: 1 US Representative at large,
  // 2 US Senators, 5 statewide executives — all 8 seated, and no candidate-office decoy of
  // the kind Ohio carried).
  // Counts MEASURED against raw TIGER 2024 FIPS 38 on 2026-09-25 by parsing the .dbf inside
  // each zip directly, not inferred from the constitution:
  //   sldu   47 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, SLDUST '001'..'047'
  //   sldl   48 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, SLDLST '001'..'047'
  //          with '004' ABSENT and '04A'/'04B' in its place
  // 🔴🔴 NORTH DAKOTA'S HOUSE IS MULTI-MEMBER AND THE POLYGON COUNT IS NOT THE SEAT COUNT.
  // N.D. Const. Art. IV § 2: each legislative district elects one senator and TWO
  // representatives. So 47 Senate seats over 47 polygons, but **94 House seats over 48
  // polygons** — 46 whole districts electing two each (92), plus subdistricts 4A and 4B
  // electing ONE each (2). This is the AZ/WA multi-member shape with a twist neither of them
  // has: the two subdistricts are single-member while every other district is dual-member,
  // so the seat arithmetic is not a single multiplier. The pre-flight asserts it explicitly.
  // ▶ Every downstream gate that reads "one office per district" is WRONG here. That includes
  // the per-district control every earlier Knight slice used.
  // 🔴 A NORTH DAKOTA HOUSE DISTRICT IS NOT AN INTEGER. '04A' and '04B' carry a letter, so
  // `parseInt('04A')` is 4 and the two subdistricts collapse onto one OCD-ID — the MN '08A' /
  // MD '1A' defect, which this file's ocdDistrictSuffix() exists to prevent and which the
  // pre-flight asserts against by counting distinct suffixes. Never cast, sort or join a
  // district code as a number: lexical order puts '10' before '4A'.
  // 🔴 VINTAGE WAS PROVEN, NOT ASSUMED — AND HERE THE CODE SET ITSELF IS EVIDENCE, WHICH IS
  // RARE. The operative plan is the one the U.S. District Court ordered on 2024-01-08 in
  // Turtle Mountain Band of Chippewa Indians v. Howe, after holding on 2023-11-17 that the
  // drawing of Districts 9 and 15 and Subdistricts 9A and 9B diluted Native American voting
  // strength under VRA § 2. That order DISSOLVED 9A/9B back into a whole District 9 while
  // leaving 4A/4B intact, so the House layer's own code set dates the map: 49 polygons with
  // 04A/04B/09A/09B is HB 1504 (2021), 48 polygons with 04A/04B only is the remedial plan.
  // Measured 2026-09-25: TIGER 2022 and 2023 carry 49 at LSY 2022; TIGER 2024 and 2025 carry
  // 48 at LSY 2024.
  // ⚠ THE CODE SET IS EVIDENCE, NOT THE PROOF. The same order also redrew District 15, which
  // KEPT its number — a code-set check is blind to every boundary change that does not rename
  // a district. The proof is geometric: all 48 House and all 47 Senate polygons were located
  // at their own published internal points inside the state's own
  // `NDGISHUB Legislative Districts` layer and agree 48/48 and 47/47, 0 ambiguous. The control
  // FAILED as required — TIGER 2022 disagrees on House 9A->9 and 9B->15, and Senate 9->15.
  // ⚠ AND IT STILL AGREES ON 47 OF 49 AND 46 OF 47. Two districts moved out of 47. A count, a
  // shape check, a spot check and even a 96%-agreement threshold all pass the STRUCK-DOWN map.
  // Tool: scripts/verify-nd-tiger-vintage.mjs, which carries both halves and needs no database.
  // 🔴 THE SUPERSEDED PLAN IS PUBLISHED BESIDE THE CURRENT ONE AND SORTS ABOVE IT ON ONE FIELD.
  // The ND GIS Hub catalogue also serves `NDGISHUB 2021 67th Assembly Legislative Districts` —
  // HB 1504, the map the court struck down. Its `modified` is 2021-11-12 but its `issued` is
  // 2025-03-24, three years LATER than the live layer's 2022-01-21, so sorting the two by
  // freshness on the wrong field picks the dead map. Name the layer; never take the newest.
  // 🟢 And unlike Ohio's Secretary of State, ndgishub.nd.gov answers a plain request: no WAF,
  // no Playwright, HTTP 200 and application/json to a bare fetch.
  // 🔴 THE geo_id COLLISION IS WITH COUNTIES, AS IN PA, SC AND OH. sldu runs 38001..38047 and
  // sldl 38001..3804B, while North Dakota's 53 counties are 38001..38105 odd — so 24 county
  // geo_ids fall inside the Senate range and '38035', Grand Forks County, is outside it only
  // by luck of the odd numbering. Every join must pair geo_id with mtfcc/district_type. The
  // two subdistricts are safe by construction: '3804A' ends in a letter and cannot collide
  // with a numeric county GEOID.
  // place/cousub/CDP are EXCLUDED and MUST NOT be re-run: North Dakota's G4110 (355), G4040
  // (1,668) and G4210 (51) rows are already in production, and Grand Forks city 3832060 is
  // present with geometry. ND is the second Knight slice, after Ohio, that owes no `place`
  // load — one of six such states (KS KY MI MS ND SD).
  // cd/county are EXCLUDED: prod already holds North Dakota's single at-large congressional
  // district (G5200) and all 53 counties.
  ND: new Set(['sldu', 'sldl']),
  // KY. Knight program slice 13 — Lexington and Fayette County. Production held ZERO
  // G5210/G5220 rows for FIPS 21 and ZERO state legislative offices before this wave;
  // measured 2026-09-26 (Kentucky held one government row, 'State of Kentucky', carrying 5
  // statewide executives — Governor, Lt Governor, Attorney General, Secretary of State,
  // Treasurer — all 5 seated).
  // Counts MEASURED against raw TIGER 2024 FIPS 21 on 2026-09-26 by parsing the .dbf inside
  // each zip directly, not inferred from the constitution:
  //   sldu    38 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, SLDUST '001'..'038'
  //   sldl   100 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, SLDLST '001'..'100'
  // Both chambers are single-member, so polygon count IS seat count here — unlike ND and SD.
  // 🔴🔴 KENTUCKY GIVES NO STRUCTURAL DISCRIMINATOR, SO THE COUNT ASSERTION BELOW CANNOT DATE
  // THE MAP AND MUST NOT BE READ AS IF IT COULD. North Dakota's own code set dates its plan (49
  // House polygons is HB 1504, 48 is the remedial map). Kentucky is 38 and 100 in TIGER 2022,
  // 2023, 2024 AND 2025 alike, with no 'ZZZ', no '000', no letter suffixes, and contiguous codes
  // in every one. A count check, a code-set check and a contiguity check all pass every vintage.
  // The vintage evidence is therefore GEOMETRIC and lives in the anchors below plus
  // scripts/verify-ky-tiger-vintage.mjs, which needs no database.
  // ⚠ AND THE ONE FIELD THAT LOOKS LIKE A DISCRIMINATOR IS MISLEADING. LSY reads 2022 in TIGER
  // 2022/2023 and 2024 in TIGER 2024/2025, which reads like a new plan. It is a Census
  // bookkeeping refresh: ALAND moves by at most 0.0049% (Senate) and 0.0306% (House), median
  // ~0.0000%, and every TIGER 2024 internal point falls inside the SAME TIGER 2022 district,
  // 38/38 and 100/100, 0 moved. 🔴 That uniform answer was CONTROLLED before it was believed —
  // the identical comparison over North Dakota reports Senate 015->009 and House 015->09B,
  // 009->09A, reproducing exactly the two districts the Turtle Mountain remedial order moved.
  // 🟢 VINTAGE PROVEN AGAINST AN AUTHORITY THAT IS NOT THE CENSUS. The Kentucky Legislative
  // Research Commission — the legislature's own agency, which draws these districts — publishes
  // them at kygisserver.ky.gov/.../Ky_Legislative_Districts_WGS84WM/MapServer (layer 0 House,
  // layer 1 Senate; service copyrightText is "Legislative Research Commission"). TIGER 2024
  // agrees 100/100 and 38/38. The control failed as required: House points against the SENATE
  // layer agree only 3 of 100, and those three are numeric coincidence, not geography.
  // ▶ TIGER 2022 AGREEING IS A PASS HERE, NOT A FAILURE — the opposite of North Dakota. Kentucky's
  // maps are HB 2 (state House, enacted over veto 2022-01-20) and SB 2 (state Senate, law without
  // signature 2022-01-21). Graham v. Adams challenged HB 2 and the congressional SB 3; the
  // Kentucky Supreme Court held on 2023-12-14 that partisan-gerrymandering claims ARE justiciable
  // under the Kentucky Constitution but upheld both plans, and ordered no remedial map. SB 2 was
  // never challenged. One plan has governed since 2022 and governs the 2026 election.
  // 🔴 A KENTUCKY DISTRICT CODE IS NOT AN INTEGER ON THE AUTHORITY SIDE. The LRC serves
  // District = 'H001'/'S001' beside DistrictID = '001'. parseInt('H001') is NaN, not 1 — the same
  // family as ND's '04A' and MN's '08A'. Match on DistrictID; never cast a code to a number.
  // 🔴🔴 THE geo_id COLLISION LANDS ON THIS SLICE'S OWN COUNTY, WHICH IS WORSE THAN PA, SC, OH
  // AND ND. Loaded geo_ids run 21001..21038 (sldu) and 21001..21100 (sldl); Kentucky's 120
  // counties are 21001..21239 odd. 19 counties collide with the Senate range and 50 with the
  // House range — and '21067' is Fayette County AND House District 67, the county this slice
  // exists to seat. Grand Forks escaped the identical collision only by luck of odd numbering.
  // Every join must pair geo_id with mtfcc/district_type; see src/lib/geoIdGuard.ts.
  // place/cousub/CDP are EXCLUDED and MUST NOT be re-run: Kentucky's G4110 (419) and G4210 (136)
  // rows are already in production, and Lexington-Fayette urban county 2146027 is present with
  // geometry. KY is the third Knight slice, after Ohio and ND, that owes no `place` load.
  // ⚠ A '%fayette%' NAME SEARCH ALSO MATCHES 'LaFayette city' (2143444). Match on geo_id.
  // cd/county are EXCLUDED: prod already holds Kentucky's 6 congressional districts (G5200) and
  // all 120 counties (G4020).
  KY: new Set(['sldu', 'sldl']),
  // KS. Knight program slice 14 — Wichita and Sedgwick County. Production held ZERO
  // G5210/G5220 rows for FIPS 20 and ZERO state legislative offices before this wave;
  // measured 2026-09-26 (Kansas held 105 counties, 4 congressional districts and 6 MTFCC-less
  // statewide districts — US Senate plus 5 state executives).
  // 🔴 MEASURE GEOMETRY IN geofence_boundaries BY FIPS ('20'); MEASURE DISTRICTS AND OFFICES IN
  // districts BY USPS ('ks'). The two tables key differently and a query written for one and
  // pointed at the other returns an EMPTY SET rather than an error. A districts-only count of
  // Kansas places reports zero — places carry boundary rows and no districts rows — and that
  // nearly put a needless ~600-row `place` load into this slice.
  // Counts are the LAW here, not a measurement: "Kansas has 40 senatorial districts and 125
  // representative districts. Kan. Const. art. 2, § 2; K.S.A. 4-101" (No. 125,083, slip op. at 2).
  // Both chambers are single-member, so polygon count IS seat count — unlike ND and SD.
  // Measured against raw TIGER FIPS 20 on 2026-09-26 by parsing the .dbf inside each zip:
  //   sldu    40 records, 0 letters, 0 '000', MTFCC G5210, SLDUST '001'..'040'
  //   sldl   125 records, 0 letters, 0 '000', MTFCC G5220, SLDLST '001'..'125'
  // 🔴🔴 KANSAS GIVES NO STRUCTURAL DISCRIMINATOR, THE KENTUCKY SHAPE EXACTLY. Those counts and
  // code sets are identical in TIGER 2022, 2023, 2024 AND 2025. A count check, a code-set check
  // and a contiguity check all pass every vintage, so none of them can date the map. LSY is the
  // misleading field again — 2022 in TIGER 2022/2023 and 2024 in TIGER 2024/2025 — while
  // statewide ALAND moves 0.0003% and no internal point moves. The vintage evidence is
  // GEOMETRIC and lives in the anchors below plus scripts/verify-ks-tiger-vintage.mjs.
  // 🟢 VINTAGE PROVEN AGAINST THE ENACTED PLAN FILE ITSELF, WHICH IS STRONGER THAN ANY EARLIER
  // SLICE HAD. The Kansas Legislative Research Department — the Legislature's own agency —
  // publishes the passed shapefiles at klrd.gov/wp-content/uploads/2023/11/{Liberty_3,
  // Freestate-3F}.zip. Those two names are the names the KANSAS SUPREME COURT uses for the maps
  // it reviewed: the Senate map "Liberty 3" and the House map "Free State 3F", both enacted by
  // Substitute for Senate Bill 563. Kentucky had to settle for the LRC's current-geometry map
  // SERVICE; Kansas publishes the artifact that was voted on. TIGER agrees 40/40 and 125/125
  // with it in every vintage 2022–2025, zero moved. ⚠ kslegislature.gov/li/redistricting/ 404s.
  // 🔴🔴 A THRESHOLD TEST PASSES KANSAS'S OLD MAP — this is the finding this slice paid for.
  // The 2012 court-drawn plan (Essex v. Kobach), carried by TIGER 2020, STILL agrees with the
  // 2022 plan on 35 of 40 Senate (87.5%) and 112 of 125 House (89.6%). So the discriminator is
  // NOT the agreement rate; it is that the right plan moves EXACTLY ZERO and the wrong one does
  // not. Anyone relaxing that to "≥90% agree" re-admits a decade-old superseded map. ND found
  // the same at 92%; Kansas reproduces it against the REAL prior plan rather than a stale vintage.
  // 🔴 BOTH LEGISLATIVE MAPS LIVE IN ONE BILL. There is no separate House bill — earlier notes
  // said "HB 2736" and no such map exists. SB 563 was introduced 2022-03-14 carrying maps for
  // both chambers; the House amended it 2022-03-21 to its own preferred House map, which is why
  // the Free State 3F file carries an internal date of 2022-03-21. Signed 2022-04-15.
  // 🔴 KANSAS REVIEW IS AUTOMATIC AND MANDATORY, WHICH NO OTHER SLICE IN THIS PROGRAM IS. Kan.
  // Const. art. 10 § 1(b) requires the Attorney General to petition the Supreme Court within 15
  // days of publication; everywhere else a court looks only if somebody sues. AG Schmidt
  // petitioned 2022-04-25, the court announced 2022-05-18 and filed 2022-06-21 (No. 125,083),
  // upholding Sub. SB 563 in full and ordering NO remedial map. The sole intervenor, Senator
  // Thomas Holland, lost on Senate Districts 3 and 9. One plan governs the 2026 election.
  // ▶ SO TIGER 2022 AGREEING IS A PASS, NOT A FAILURE — the Kentucky direction, the opposite of
  // North Dakota, where the old vintage MUST disagree.
  // ⚠ The 2025 congressional remap push is NOT a legislative-map event: the special session died
  // 2025-11-05 with no session and no map. Art. 10 § 1(a) puts the next reapportionment in 2032.
  // 🔴 A KANSAS DISTRICT CODE IS PADDED ON ONE SIDE AND NOT THE OTHER. The authority serves
  // DISTRICT = '39'; TIGER serves SLDUST/SLDLST = '039'. A raw string compare agrees on NOTHING
  // and looks exactly like a wrong vintage — the family of defect that '04A' (ND), '08A' (MN)
  // and 'H001' (KY) are. Verify numeric, then normalise; never cast blind.
  // 🔴 THE geo_id COLLISION IS WITH COUNTIES, AS IN PA, SC, OH, ND AND KY. Loaded geo_ids run
  // 20001..20040 (sldu) and 20001..20125 (sldl); Kansas's 105 counties are 20001..20209, ALL
  // odd — measured against production, 20 collide with the Senate range and 63 with the House
  // range. Every join must pair geo_id with mtfcc/district_type; see src/lib/geoIdGuard.ts.
  // 🟢 UNLIKE KENTUCKY, THIS SLICE'S OWN COUNTY ESCAPES: Sedgwick is 20173, above both ranges.
  // Fayette was 21067 and collided with House District 67. That is luck of the numbering, not a
  // property of the loader, and it changes nothing about the guard.
  // place/county/cd are EXCLUDED and MUST NOT be re-run: Kansas's 114 G4210 place rows, 105
  // counties and 4 congressional districts are already in production. KS is the fourth Knight
  // slice, after Ohio, ND and KY, that owes no `place` load — one of six such states
  // (KS KY MI MS ND SD).
  KS: new Set(['sldu', 'sldl']),
  // SD. Knight program slice 15 — Aberdeen and Brown County. Production held ZERO G5210/G5220
  // rows for FIPS 46 and ZERO state legislative offices before this wave; measured 2026-09-28
  // (South Dakota held ONE government row, 'State of South Dakota', carrying 5 statewide
  // executives — Governor, Lt Governor, Attorney General, Secretary of State, Treasurer — all
  // seated, and nothing else at all).
  // sldu/sldl MEASURED against raw TIGER 2024 FIPS 46 by parsing the .dbf inside each zip:
  //   sldu  35 records, MTFCC G5210, LSY 2024, 0 'ZZZ', SLDUST '001'..'035' contiguous, NO letters
  //   sldl  37 records, MTFCC G5220, LSY 2024, 0 'ZZZ', '001'..'025','027','029'..'035' + 26A/26B/28A/28B
  // 🔴🔴 THE POLYGON COUNT IS NOT THE SEAT COUNT, AND A COUNT OF 70 PASSES ON BOTH A RIGHT AND
  // A WRONG STRUCTURE. Every SD district elects one senator and TWO representatives, except
  // districts 26 and 28, which are split into single-member subdistricts. So 37 House polygons
  // carry 70 seats: 33 whole districts at two each (66) plus 26A/26B/28A/28B at one each (4).
  // A FLAT 35x2 IS ALSO 70 — the seat total can never discriminate, which is why the polygon
  // count is the measurement and the seat arithmetic is asserted separately below.
  // 🔴 THERE IS NO '026' AND NO '028' HOUSE POLYGON. TIGER files those two districts ONLY as
  // their subdistricts, while the Senate keeps both WHOLE. The House code set is therefore
  // deliberately NOT contiguous, and a contiguity assertion of the kind Kansas uses would fail
  // CORRECTLY here. Do not add one, and do not "fill the gap".
  // 🔴 A SOUTH DAKOTA HOUSE DISTRICT IS NOT AN INTEGER. `parseInt('26A')` is 26, which collapses
  // 26A and 26B onto one OCD-ID — the MN '08A' / MD '1A' defect that ocdDistrictSuffix() exists
  // to prevent and that the pre-flight asserts against by counting distinct suffixes. The
  // padding rule also differs INSIDE the one field: numeric codes are zero-padded to three
  // ('004'), lettered ones are not ('26A', never '026A'), so GEOID is '46004' and '4626A', both
  // five characters. And an ASCII sort puts '26A' AFTER '035'. Never cast, sort or join an SD
  // district code as a number.
  // 🔴 VINTAGE WAS PROVEN, NOT ASSUMED — AND NOTHING IN THE FILE COULD PROVE IT. TIGER 2020,
  // 2022, 2024 and 2025 are ALL sldl 37 / sldu 35 with the IDENTICAL code set, because South
  // Dakota's subdistrict structure survived the 2021 redistricting unchanged. A count check, a
  // letter check and a code-set check all pass on TIGER 2020, which carries the SUPERSEDED 2010
  // plan. LSY looks like a discriminator and is not (2018/2022/2024/2024) — it tracks the Census
  // refresh, the same trap KS-1 and KY-1 documented.
  // The proof is GEOMETRIC, against the Legislature's own map layer, which publishes BOTH plans:
  //   adopted     https://sdlegislature.gov/redistrictingFeatureLayer.geojson
  //   superseded  https://sdlegislature.gov/2010redistrictingFeatureLayer.geojson
  // linked from sdlegislature.gov/Redistricting/Home as "2021 Adopted Map". Measured 2026-09-28:
  // TIGER 2024 moves 0 of 35 Senate and 0 of 37 House districts against the adopted plan and 7
  // and 7 against the 2010 plan; TIGER 2020 inverts exactly. Tool:
  // scripts/verify-sd-tiger-vintage.mjs, which needs no database and refuses TIGER 2020 by name.
  // ⚠ AND A THRESHOLD TEST PASSES THE SUPERSEDED MAP HERE TOO, for the third state running.
  // TIGER 2020 still agrees with the adopted plan on 28 of 35 Senate and 30 of 37 House — 80.0%
  // and 81.1%. Anyone relaxing MOVED === 0 to "most districts agree" re-admits the 2010 plan.
  // ⚠ AND THE AUTHORITY'S OWN LAYER HAS 39 FEATURES, NOT 35 OR 37: 1..35 PLUS 26A/26B/28A/28B,
  // one layer serving both chambers, so 26A and 26B lie INSIDE 26 and a point-in-polygon lookup
  // returns two answers unless the layer is narrowed per chamber first. Narrowed, it comes out
  // at exactly 35 and 37 — the TIGER counts confirmed by a source that never saw a TIGER file.
  // 🔴 THE geo_id COLLISION IS WITH COUNTIES, AS IN PA, SC, OH AND ND. sldu runs 46001..46035
  // and sldl 46001..4628B, while South Dakota's 66 counties are 46003..46137 odd — so 17 county
  // geo_ids fall inside the Senate range, and Brown County is '46013' while Senate District 13
  // is ALSO '46013'. Every join must pair geo_id with mtfcc/district_type. The four subdistricts
  // are safe by construction: '4626A' ends in a letter and cannot collide with a numeric county.
  // place/cousub/CDP are EXCLUDED and MUST NOT be re-run: South Dakota's G4110 (310), G4040
  // (1,219) and G4210 (175) rows are already in production, and Aberdeen city 4600100 is present
  // with geometry. ⚠ 'Aberdeen' resolves THREE ways inside SD — place 4600100, plus cousub
  // 4601300100 ALSO named 'Aberdeen city', plus cousub 4601300140 'Aberdeen township' — so a
  // name match returns all three. SD is the fifth Knight slice, after Ohio, ND, KY and KS, that
  // owes no `place` load — one of six such states (KS KY MI MS ND SD).
  // cd/county are EXCLUDED: prod already holds South Dakota's single at-large congressional
  // district (G5200) and all 66 counties.
  SD: new Set(['sldu', 'sldl']),
  // MO (St. Louis deep seed, wave 1). sldu/sldl: Missouri's operative legislative maps are the
  // 2022 plans — the House map drawn by the House Independent Bipartisan Citizens Commission and
  // the Senate map by its Senate counterpart, both governing from the 2022 election onward.
  // Missouri did NOT redraw either chamber mid-decade. TIGER 2024 carries LSY=2024 on both.
  // Counts MEASURED against raw TIGER 2024 FIPS 29 on 2026-09-28 by reading the .dbf inside each
  // zip directly: sldl 163, sldu 34, ZERO 'ZZZ' pseudo-districts in either file, codes contiguous
  // '001'..'163' and '001'..'034'. Missouri is SINGLE-MEMBER in both chambers, so polygon count
  // EQUALS seat count — unlike AZ/WA/ND/SD, where one sldl polygon can carry two seats.
  // 🔴 MISSOURI'S SENATE MAP BARELY MOVED, AND THAT IS THE TRAP HERE. Resolving each 2024 Senate
  // polygon's own internal point against TIGER 2020 (LSY=2018, the 2011 plan) puts 32 of 34 on
  // the SAME district number. Kansas City, Springfield and Jefferson City all resolve identically
  // under both plans in BOTH chambers, and St. Louis City Hall does too. So a set of recognisable
  // civic landmarks CANNOT date either map. The discriminating anchors below are concentrated in
  // the St. Louis metro, which is where the two plans actually differ, and several are plain
  // coordinates rather than landmarks on purpose — see the anchor table's own warning.
  // 🔴 THE geo_id COLLISION IS WITH COUNTIES, as in PA, SC, OH, ND and SD. sldu runs 29001..29034
  // and sldl 29001..29163, while Missouri's 115 counties are 29001..29510 — so the whole Senate
  // range and most of the House range collide. Measured against prod: Senate District 5 is
  // '29005' and so is ATCHISON COUNTY; House District 99 — the Clayton seat this slice cares
  // about — is '29099' and so is JEFFERSON COUNTY; House District 163 is '29163' and so is PIKE
  // COUNTY. Every join must pair geo_id with mtfcc/district_type.
  // place/county are EXCLUDED and must NOT be re-run here: prod already holds all 115 Missouri
  // county polygons, including 'St. Louis city' 29510 and 'St. Louis County' 29189, and the city
  // is an INDEPENDENT CITY whose county-equivalent polygon is the territory the city government
  // covers. Loading `place` would add a second, coextensive 'St. Louis city' row (2965000) for
  // the same ground. MO is the seventh slice in this program that owes no `place` load.
  // cd is EXCLUDED: prod already holds Missouri's 8 congressional districts.
  MO: new Set(['sldu', 'sldl']),
  // MS. Knight program slice 16 — Biloxi and Harrison County. THE LAST STATE IN THE PROGRAMME
  // TO OWE LEGISLATIVE GEOGRAPHY. Production held ZERO G5210/G5220 rows for FIPS 28 and ZERO
  // state legislative offices before this wave; measured 2026-09-28 (Mississippi held ONE
  // government row, 'State of Mississippi', carrying 5 statewide executives — Governor,
  // Lieutenant Governor, Attorney General, Secretary of State, Treasurer — all seated, and
  // nothing else; 0 of 122 House and 0 of 52 Senate).
  // sldu/sldl MEASURED against raw TIGER 2022, 2023, 2024 and 2025 FIPS 28 by parsing the .dbf
  // inside each zip (scripts/measure-ms-tiger-legislative.mjs, which counts twice by independent
  // routes behind a bogus-FIPS control):
  //   sldu  52 records, MTFCC G5210, 0 'ZZZ', SLDUST '001'..'052' CONTIGUOUS, NO letters
  //   sldl  122 records, MTFCC G5220, 0 'ZZZ', SLDLST '001'..'122' CONTIGUOUS, NO letters
  // Both chambers are SINGLE-MEMBER, so unlike SD, ND, AZ and WA the polygon count IS the seat
  // count. No subdistricts, no positions, no block voting.
  // 🔴🔴 A COUNT CANNOT DATE A MISSISSIPPI MAP — BUT NOT FOR THE REASON FIRST WRITTEN HERE.
  // ⚠ CORRECTION, read from the Secretary of State's own published constitution rather than
  // remembered: Miss. Const. art. 13 § 254 sets CEILINGS, not a fixed size. "The Senate shall
  // consist of not more than fifty-two (52) Senators, and the House of Representatives shall
  // consist of not more than one hundred twenty-two (122) Representatives, THE NUMBER OF MEMBERS
  // OF EACH HOUSE TO BE DETERMINED BY THE LEGISLATURE." An earlier version of this comment said
  // § 254 "fixes" the chambers and called 122/52 a constitutional constant. IT DOES NOT, AND IT
  // IS NOT. This is South Carolina's and Pennsylvania's situation only in appearance: there the
  // number really is fixed, here it is a maximum the Legislature has simply always chosen.
  // ▶ THE PRACTICAL CONCLUSION SURVIVES AND THE REASON CHANGES. Every apportionment since 1982
  // has used the maxima, so 122/52 fits the 2022 plan, the 2025 remedial plan and the 2010 plan
  // alike, and a count check, a contiguity check and an LSY check all pass on every vintage.
  // ▶ AND THE CORRECTION HAS A CONSEQUENCE THE OVER-CLAIM HID: a FUTURE Mississippi plan may
  // lawfully seat FEWER than 122 or 52, so the equality assertion below could one day fail on a
  // perfectly valid map. That is the South Dakota shape (a range), not the Pennsylvania one.
  // Read the assertion's failure as "this file is not what was measured", never as "this file
  // is invalid". ⚠ LSY reads 2022/2022/2024/2024 across the four vintages and tracks the Census
  // refresh, not the plan — the KS-1 trap.
  // 🟢 § 254 also says "Each apportionment shall be effective for the next regularly scheduled
  // elections of members of the Legislature", which is the state-law half of why the map
  // question below turns on the November 2027 cycle.
  // ⚠ AND ALL FOUR FILE HASHES DIFFER WHILE NO DISTRICT MOVES. Measured by
  // scripts/diff-ms-tiger-vintages.mjs: 0 of 878 Mississippi census tract internal points change
  // district in either chamber, across every adjacent vintage pair. The differing bytes are
  // shoreline and edge re-digitisation. TIGER 2022 through 2025 carry ONE plan.
  //
  // 🔴🔴 WHICH PLAN, AND WHY IT IS THE RIGHT ONE TO LOAD. This is the only Knight state whose
  // map was redrawn, litigated, approved, used in a real election and then vacated inside one
  // decade, so the vintage question had to be answered twice — once about the file and once
  // about the law.
  //   THE FILE. Mississippi's own redistricting publisher, MARIS (the Legislature's PEER
  //   Committee), publishes each plan as a census-block-to-district assignment, which is the
  //   plan's legal definition and carries no projection, digitisation or rounding.
  //   scripts/verify-ms-tiger-vintage.mjs compares all 112,241 of Mississippi's 2020 census
  //   blocks against it. TIGER 2024 disagrees with the 2025 remedial plan for 7,809 blocks and
  //   204,910 people in the Senate (6.92% of the state) and 1,261 blocks and 26,099 people in
  //   the House (0.88%), concentrated in Senate 1, 2, 10, 11, 19 (DeSoto County) and 34, 41, 42,
  //   44, 45 (Hattiesburg), and House 16, 22, 36, 39, 41 (northeast Mississippi). Every other
  //   disagreement is a single block of ZERO population — a boundary artefact. ▶ TIGER carries
  //   the 2022 plan. 🟢 The three-judge court's own order of 2025-04-15 names the same districts
  //   for an unrelated purpose, and MARIS independently publishes regional maps for exactly
  //   DeSoto, Hattiesburg and Columbus — two routes that never saw each other, agreeing.
  //   ⚠ THE GEOMETRIC COMPARISON WAS TRIED FIRST AND COULD NOT SEPARATE ANYTHING: MARIS's House
  //   plan as adopted (2025-02-04) and as court-approved (2025-05-07) have .shp files of the
  //   SAME BYTE LENGTH (6,865,892) and different sha256, because the later one is a re-export
  //   that rounds every coordinate, so a polygon-equality test called all 122 districts
  //   different. A metric that does not separate is a ranking, not a gate.
  //   THE LAW. The Supreme Court vacated the judgment approving the 2025 plans on 2026-05-18
  //   (No. 25-234, remanded in light of Louisiana v. Callais). On 2026-07-24 the Secretary of
  //   State ordered Circuit Clerks to revert the Statewide Election Management System to the
  //   2022 lines; plaintiffs moved to stop him and were DENIED on 2026-09-11 (Doc 318, case
  //   3:22-cv-734-DPJ-HSO-LHS). Because both 2025 Joint Resolutions took effect only "from and
  //   after [their] approval by" that court, the court held: "J.R. 1 and J.R. 202 must be
  //   treated as though never approved. Thus, they are not operative."
  // ▶ SO THE 2022 LINES ARE OPERATIVE, AND THEY ARE EXACTLY WHAT TIGER CARRIES.
  //
  // 🔴🔴 THE PROGRAMME'S OWN RULE BREAKS HERE — DO NOT "CORRECT" THIS TO THE 2025 MAP.
  // Michigan's rule is that the correct map is the one the SITTING MEMBER was elected under. In
  // Mississippi that rule gives the WRONG answer: about fifteen districts elected their member
  // on 2025-11-04 under lines now held inoperative, and Doc 318 footnote 3 records that "the
  // Legislature's current composition will remain unchanged until the 2027 election." A MAP AND
  // A MEMBER CAN COME APART — the map is a fact about the LINES and the member is a fact about
  // the SEAT, and a vacatur moves one without the other. The question to ask is what the STATE
  // answers when it is asked which district an address is in, and since 2026-07-24 that is the
  // 2022 lines.
  //
  // 🔴 THE ANCHORS BELOW GUARD A *FUTURE* TIGER, NOT A PAST ONE — the MI-1 shape, where the
  // Senate anchors existed to catch a later vintage carrying Crane A1. No TIGER published to
  // date carries the 2025 remedial plan, so the danger is that a LATER one does, silently, while
  // the count stays at the constitutional 122/52. Mississippi is also redistricting again:
  // MARIS scheduled post-Callais public hearings for 18 Aug – 1 Oct 2026 and files the 2025 work
  // under "Court Work (2025), Pre-Callais", and both sides are briefing a schedule aimed at the
  // NOVEMBER 2027 elections. ▶ RE-READ THE DOCKET BEFORE ANY RELOAD.
  //
  // 🔴 THE geo_id COLLISION IS WITH COUNTIES, AS IN PA, SC, OH, ND, KY and SD — the seventh
  // state running. Mississippi's 82 counties are '28001'..'28163' odd, sldu runs '28001'..'28052'
  // and sldl '28001'..'28122', so roughly half the Senate range and most of the House range
  // collide with a real county id. HARRISON COUNTY — this slice's own county — is '28047' and
  // Senate District 47 is ALSO '28047'. Every join must pair geo_id with mtfcc. ⚠ And Ohio's
  // slice already recorded '39153' returning Summit County AND a Mississippi ZCTA; MS holds 427
  // G6350 rows, so the ZCTA layer is a third party to any unkeyed lookup here.
  // place/CDP/county/cd are EXCLUDED and MUST NOT be re-run: Mississippi's G4110 (300), G4210
  // (127), G4020 (82) and G5200 (4) rows are already in production, and Biloxi city 2806220 and
  // Harrison County 28047 both have geometry. MS is the sixth Knight slice, after Ohio, ND, KY,
  // KS and SD, that owes no `place` load — and the last of the six.
  MS: new Set(['sldu', 'sldl']),
  // IL and AK (Read & Rank city-name lookup, GET /api/readrank/localities). `place` ONLY:
  // a read-only check on 2026-10-06 found ZERO G4110 rows for either state, so "Springfield, IL"
  // and "Juneau" resolved to nothing. county is EXCLUDED and MUST NOT be re-run: IL's 102 and
  // AK's 30 G4020 rows (Alaska's are boroughs / census areas) are already in production, and the
  // place->county mapping (essentials.geofence_child_county) joins against them. No legislative
  // or school layers: this slice is for city-name resolution only.
  // Refresh the view after loading: REFRESH MATERIALIZED VIEW CONCURRENTLY
  // essentials.geofence_child_county (outside a transaction; see migration 1696).
  IL: new Set(['place']),
  // AK. TWO WAVES SHARE THIS ONE ENTRY, and they must stay merged.
  //   place  — the 149 G4110 Alaska places, loaded 2026-10-06 for city-name resolution.
  //            ⚠ Juneau is a "city and borough" and Anchorage a "municipality"; the identity
  //            anchors below name them in that form. No `county`: Alaska's 30 G4020 boroughs and
  //            census areas are already in production from the national load, and the
  //            place->county mapping (essentials.geofence_child_county) joins against them.
  //   sldu   — 20 Senate districts, added 2026-10-30 for the Alaska Legislature deep seed.
  //   sldl   — 40 House districts, same wave.
  // 🔴 THE LEGISLATIVE WAVE FIRST ADDED A SECOND `AK:` KEY INSTEAD OF EXTENDING THIS ONE. A later
  //    duplicate key in an object literal SILENTLY WINS, so `place` quietly stopped being an
  //    allowed layer for Alaska and nothing errored — the sldu/sldl load ran fine and said
  //    nothing. `no-dupe-keys` in CI caught it. ▶ When adding a state here, CHECK WHETHER IT IS
  //    ALREADY PRESENT; this allowlist is keyed by state, not by wave.
  //
  // Production held ZERO G5210 and ZERO G5220 rows for FIPS 02 and ZERO state legislative
  // offices before 2026-10-30, measured that day.
  //
  // 🔴 ALASKA'S SENATE DISTRICTS ARE LETTERED A..T, AND THE HOUSE IS NUMBERED 1..40. Read from
  //    the real TIGER .dbf: SLDUST is '00A'..'00T' (20 records, G5210) and SLDLST is '001'..'040'
  //    (40 records, G5220). This is the INVERSE of Idaho, whose pre-flight asserts that lettered
  //    codes are ABSENT; here the letters are the real district identity and their absence is the
  //    failure. Both assertions are made explicitly in the pre-flight below, so neither state's
  //    rule can be pasted over the other's.
  //
  // 🔴 THE DIGITS IN '00A' ARE PADDING, NOT A NUMBER. `ocdDistrictSuffix` carries the branch that
  //    turns '00A' into 'A' rather than '0A'; Alaska is the first state here whose district code
  //    is purely alphabetic. See src/lib/ocdDistrictSuffix.ts.
  //
  // 🔴 EVERY SENATE DISTRICT IS EXACTLY TWO HOUSE DISTRICTS: Senate letter N covers House 2N-1
  //    and 2N. Measured 2026-10-30 against TIGER 2024 two independent ways — all 40 House
  //    interior points fall inside Senate ceil(N/2), and all 20 Senate ALAND values equal the sum
  //    of their two House ALAND values to within 0.1%. ⚠ That pairing is the exact thing Alaska's
  //    2021-22 redistricting litigation was about (the Eagle River / East Anchorage pairings were
  //    struck down twice), so it is asserted in CC_0316's post-verify against the loaded polygons
  //    rather than assumed. It is a STRUCTURAL check and NOT a vintage check — the 2013 plan
  //    nests the same way — which is why the two live apart.
  AK: new Set(['place', 'sldu', 'sldl']),
  // HI. sldu/sldl ONLY, and deliberately no `place`: Hawaii has NO INCORPORATED PLACES AT
  // ALL — TIGERweb's Incorporated Places layer returns zero features for state 15, against
  // 483 for California, so a place load here would import nothing and the empty result
  // would look like a broken fetch. The four county governments and the City and County of
  // Honolulu are keyed on `county` (G4020), already present from the national TIGER load.
  // sldu/sldl are the 2022 reapportionment maps and were absent entirely: production held
  // 0 of 1,178 G5210 and 0 of 3,065 G5220 rows for Hawaii before this.
  HI: new Set(['sldu', 'sldl']),
  // ID. Boise / Ada County / Idaho legislature deep seed. Production held ZERO G5210 and ZERO
  // G5220 rows for FIPS 16 and ZERO state legislative offices before this wave; measured
  // 2026-10-30. `county` is EXCLUDED and must NOT be re-run — all 44 Idaho G4020 rows are
  // already in production from the national load, and Ada County (16001) is one of them.
  // 🔴 IDAHO'S HOUSE IS MULTI-MEMBER, THE SAME SHAPE AS AZ AND WA. Each of the 35 legislative
  // districts elects ONE senator and TWO representatives — Seat A and Seat B — over the SAME
  // boundary. So TIGER SLDL is 35 POLYGONS COVERING 70 SEATS, NOT 70 polygons, and SLDU and
  // SLDL are the same 35 shapes with the same numbers. Measured against TIGERweb 2026-10-30:
  // all 12 probe points resolve to an IDENTICAL district number in both layers. A seeder that
  // reads the polygon count as a seat count builds half a chamber and nothing errors.
  // place: Idaho's incorporated cities are elected governments. The G4110 filter in the
  // pre-flight excludes the G4210 CDPs in the same file. This slice needs Boise 1608830 —
  // ⚠ whose TIGER BASENAME is 'Boise City', not 'Boise' (the city's legal name is "City of
  // Boise City"), so a name search for 'Boise' alone is a false-absence trap. Match the GEOID.
  ID: new Set(['sldu', 'sldl', 'place']),
};

// STATE_LAYER_TYPE_MAP: override layerDef.district_type for the insertDistrictIfMissing
// call when a state uses a non-standard district type for a TIGER layer.
// DC sldl polygons are ward boundaries (CITY_COUNCIL), not STATE_LOWER.
const STATE_LAYER_TYPE_MAP: Record<string, Record<string, string>> = {
  DC: { sldl: 'CITY_COUNCIL' },
};

// UT_TRIBE_NAMELSAD_ALLOWLIST (Phase 132 GEO-07 / D-05 hybrid path)
//
// Pitfall 2 (132-RESEARCH §"Pitfall 2: Navajo Nation Cross-State Polygon"):
// the TIGER aiannh national layer's STATEFP field designates the *primary*
// state, not all touching states. A naive `STATEFP='49'` filter would EXCLUDE
// Navajo Nation (whose primary state is AZ) entirely. Filter by NAMELSAD
// allowlist instead. Verify exact strings on dry-run if the count drifts;
// loader prints distinct NAMELSAD touching the allowlist when --dry-run.
// Exact NAMELSAD strings from TIGER 2024 (verified 2026-05-09 via dry-run probe
// against tl_2024_us_aiannh.dbf). Covers all UT-touching tribal entities:
//   - 6 reservations (G2101, LSAD=86 "Reservation")
//   - 4 off-reservation trust lands (G2102, LSAD=OT) for tribes with scattered
//     parcels held in federal trust outside the main reservation
// Ute Mountain's primary state is CO/NM but its land touches SE Utah; included
// so addresses in that corner correctly resolve on_reservation:true.
const UT_TRIBE_NAMELSAD_ALLOWLIST: Set<string> = new Set([
  // Reservations
  'Navajo Nation Reservation',
  'Uintah and Ouray Reservation',
  'Goshute Reservation',
  'Skull Valley Reservation',
  'Northwestern Shoshone Reservation',
  'Paiute (UT) Reservation',
  'Ute Mountain Reservation',
  // Off-Reservation Trust Lands
  'Navajo Nation Off-Reservation Trust Land',
  'Uintah and Ouray Off-Reservation Trust Land',
  'Ute Mountain Off-Reservation Trust Land',
]);

// STATE_CITY_ASSERTIONS: place-layer vintage gate (Phase 131 D-03..D-06)
// Fires for any state listed here when processing the 'place' layer.
// Each string is a case-insensitive substring to match against NAMELSAD.
// Adding a new state is a code change, on purpose.
const STATE_CITY_ASSERTIONS: Record<string, string[]> = {
  UT: ['Magna', 'Kearns', 'Copperton', 'Emigration Canyon', 'White City'],
  TX: ['Longview city', 'Houston city', 'Dallas city', 'Austin city'],
  MA: ['Cambridge city'],
  ME: ['Portland city'],
  OR: ['Portland city'],
  MD: ['Baltimore city'],
  VA: ['Alexandria city'],
  NV: ['Las Vegas city', 'Henderson city', 'North Las Vegas city', 'Boulder City city'],
  AZ: ['Tucson city', 'Oro Valley town', 'Marana town', 'Sahuarita town', 'South Tucson city'],
  // Racine County's incorporated municipalities — verified present in TIGER 2024 FIPS 55
  // place (all G4110, FUNCSTAT='A') before wiring this gate.
  WI: ['Racine city', 'Burlington city', 'Mount Pleasant village', 'Caledonia village',
       'Sturtevant village', 'Union Grove village'],
  // El Paso County's incorporated municipalities plus the Colorado Springs wave's own
  // subject. Every string verified present in TIGER 2024 FIPS 08 place (all G4110,
  // FUNCSTAT='A') by direct probe 2026-08-21 before wiring this gate — Colorado Springs
  // city resolves to GEOID 0816000, which is the geo_id the city district row keys on.
  CO: ['Colorado Springs city', 'Manitou Springs city', 'Fountain city',
       'Monument town', 'Green Mountain Falls town'],
  // The four Knight Foundation Florida jurisdictions' municipalities, plus Palm Beach
  // County's seat and the town it is named for. Every string verified present in raw
  // TIGER 2024 FIPS 12 place (all G4110) by direct .dbf probe 2026-08-28 before wiring
  // this gate — Bradenton city resolves to GEOID 1207950, Tallahassee city 1270600,
  // Miami city 1245000, West Palm Beach city 1276600, Palm Beach town 1254025.
  // ⚠ THIS GATE IS A SUBSTRING MATCH (`n.includes(city)`), SO IT IS WEAK FOR FL.
  // 'Miami city' is satisfied by 'West Miami city', which FL also contains — so a run
  // in which the real Miami city record was missing would still pass this gate. The
  // gate is kept because it still catches a wholesale wrong-state or wrong-vintage
  // file. The load-bearing check for the Knight municipalities is the EXACT geo_id
  // query at the bottom of scripts/verify-fl-tiger-import.sql, which asserts
  // 1207950 / 1245000 / 1254025 / 1270600 / 1276600 by id. Do not treat a green
  // STATE_CITY_ASSERTIONS line as proof that Miami loaded.
  FL: ['Bradenton city', 'Tallahassee city', 'Miami city', 'West Palm Beach city',
       'Palm Beach town'],
  // GA. Every string verified present in raw TIGER 2024 FIPS 13 place (all G4110) by direct
  // .dbf probe 2026-08-31 before wiring this gate — Columbus city resolves to GEOID 1319000,
  // Macon-Bibb County 1349008, Milledgeville city 1351492.
  // 🔴 TIGER DOES NOT CALL IT 'Macon city'. Macon consolidated with Bibb County in 2014 and
  // the place record is named 'Macon-Bibb County'. An entry of 'Macon city' would fail this
  // gate on entirely correct data.
  // ⚠ Same substring weakness as FL: this is `n.includes(city)`, so it catches a wholesale
  // wrong-state or wrong-vintage file and nothing finer. The load-bearing check for the
  // Knight municipalities is the EXACT geo_id query in scripts/verify-ga-tiger-import.sql.
  GA: ['Columbus city', 'Macon-Bibb County', 'Milledgeville city'],
  // IL / AK: measured against raw TIGER 2024 on 2026-10-06 (IL 1,294 G4110; AK 149 G4110).
  // Juneau is a "city and borough" and Anchorage a "municipality" — the unified governments.
  IL: ['Chicago city', 'Springfield city', 'Naperville city'],
  AK: ['Anchorage municipality', 'Juneau city and borough', 'Fairbanks city'],
};

// STATE_RUN_MAKEVALID: per-state ST_MakeValid layer set (Phase 131 D-07..D-09)
// When a state is absent, the fallback `layer === 'place'` rule applies (preserving
// CA byte-equivalence). When present, every layer in the Set receives ST_MakeValid.
const STATE_RUN_MAKEVALID: Record<string, Set<string>> = {
  CA: new Set(['place', 'county', 'cousub']),
  UT: new Set(['cd119', 'sldu', 'sldl', 'unsd', 'place', 'county', 'aiannh']),
  TX: new Set(['place', 'county']),
  MA: new Set(['cd', 'sldu', 'sldl', 'place', 'county', 'cousub']),
  ME: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  OR: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  MD: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  VA: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  NV: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  AZ: new Set(['cd119', 'sldu', 'sldl', 'place', 'county']),
  WI: new Set(['sldu', 'sldl', 'place', 'cousub', 'unsd', 'elsd', 'scsd']),
  WA: new Set(['place', 'sldu', 'sldl']),
  CO: new Set(['sldu', 'sldl', 'place']),
  DC: new Set(['sldl']),
};

// Globally hard-rejected layers (D-05). PLSS township/range polygons collapsed
// the UT geofence_boundaries table previously — see PITFALLS.md UT-2.
const UNSAFE_LAYERS = new Set(['plss']);

// ─── FIPS → state abbreviation map (D-01, D-02) ──────────────────────────────
//
// Copied from load-us-congressional-boundaries.ts; that file is deleted in
// 130-06 (Commit C).
//
const FIPS_TO_STATE: Record<string, string> = {
  '01': 'al', '02': 'ak', '04': 'az', '05': 'ar', '06': 'ca',
  '08': 'co', '09': 'ct', '10': 'de', '11': 'dc', '12': 'fl',
  '13': 'ga', '15': 'hi', '16': 'id', '17': 'il', '18': 'in',
  '19': 'ia', '20': 'ks', '21': 'ky', '22': 'la', '23': 'me',
  '24': 'md', '25': 'ma', '26': 'mi', '27': 'mn', '28': 'ms',
  '29': 'mo', '30': 'mt', '31': 'ne', '32': 'nv', '33': 'nh',
  '34': 'nj', '35': 'nm', '36': 'ny', '37': 'nc', '38': 'nd',
  '39': 'oh', '40': 'ok', '41': 'or', '42': 'pa', '44': 'ri',
  '45': 'sc', '46': 'sd', '47': 'tn', '48': 'tx', '49': 'ut',
  '50': 'vt', '51': 'va', '53': 'wa', '54': 'wv', '55': 'wi',
  '56': 'wy',
};

// ─── buildOcdId helper (D-09 / GEN-2) ────────────────────────────────────────

/**
 * Build an OCD-ID for a TIGER-derived district.
 *
 * Per PITFALLS.md GEN-2, this is the ONLY place where the OCD division template
 * literal is constructed in this file. Every such ID must be emitted via this
 * helper — see acceptance grep in 130-03 PLAN for enforcement.
 *
 * @param stateAbbrev e.g. "CA", "TX", "UT" (lowercased internally)
 * @param ocdKey e.g. "sldu", "sldl", "congressional_district", "county", "place", "school_district"
 * @param districtNum e.g. "12", "37", or for unsd/place a slug derived from NAMELSAD
 */
function buildOcdId(stateAbbrev: string, ocdKey: string, districtNum: string): string {
  return `ocd-division/country:us/state:${stateAbbrev.toLowerCase()}/${ocdKey}:${districtNum}`;
}

// ─── Case-insensitive column resolver (D-08 / GEN-1) ─────────────────────────

/**
 * Resolve a logical column name (e.g. "NAMELSAD", "GEOID") to whichever physical
 * dbf field is present. TIGER vintages drift: NAMELSAD20, NAMELSAD10, NAMELSAD_1
 * have all been seen. Hard-fail if no candidate matches.
 */
function resolveColumn(record: Record<string, unknown>, candidates: string[]): string {
  for (const c of candidates) {
    if (c in record) return c;
  }
  throw new Error(
    `Column resolution failed: none of [${candidates.join(', ')}] present in record. ` +
    `Available: [${Object.keys(record).join(', ')}]. ` +
    `This is the GEN-1 (NAMELSAD column drift) failure mode — add the new variant to the candidate list.`
  );
}

const NAMELSAD_CANDIDATES = ['NAMELSAD', 'NAMELSAD20', 'NAMELSAD10', 'NAMELSAD_1'];
const GEOID_CANDIDATES = ['GEOID', 'GEOID20', 'GEOID10'];
const NAME_CANDIDATES = ['NAME', 'NAME20', 'NAME10'];

/**
 * Which TIGER field becomes `essentials.geofence_boundaries.name` for this layer.
 *
 * 🔴 THE PLACE LAYER READS `NAME`; EVERY OTHER LAYER READS `NAMELSAD`.
 *
 * TIGER ships both for every place — `NAME` "Tucson", `NAMELSAD` "Tucson city" — and
 * this loader took NAMELSAD, so the suffix reached the voter. Measured against
 * production 2026-12-02: 13,038 of 13,604 G4110 rows carried it, every state except
 * Indiana, whose 566 rows were loaded from NAME and are the working reference for
 * this change.
 *
 * ▶ READING THE CENSUS'S OWN UNSUFFIXED FIELD IS NOT THE SAME AS STRIPPING A SUFFIX,
 * and the difference is not academic. A trailing-token regex over NAMELSAD disagrees
 * with TIGER `NAME` on 15 of those rows, and one is **Carson City, Nevada** — LSAD 00,
 * whose NAMELSAD *is* "Carson City", which the regex turns into "Carson". Nevada is a
 * place-loaded state, so that would have shipped. The rest are Alaska's three "city and
 * borough" rows, Utah's five "metro township" rows and the consolidated governments.
 * ⚠ And 25 Indiana places are legitimately named "Michigan City", "Oakland City",
 * "Tell City", "Lake Village" — the class a shape predicate eventually mangles.
 *
 * ⚠ COUNTY KEEPS NAMELSAD DELIBERATELY. "Marion County" is the right name for a county,
 * and `slugifyName()` strips the "County" token when it derives that layer's OCD-ID.
 * Place has `ocd_id` NULL, so nothing downstream of this change derives a slug from it.
 */
export function resolveLayerName(layer: string, props: Record<string, unknown>): string {
  const preferred = layer === 'place' ? NAME_CANDIDATES : NAMELSAD_CANDIDATES;
  const fallback = layer === 'place' ? NAMELSAD_CANDIDATES : NAME_CANDIDATES;
  try {
    return String(props[resolveColumn(props, preferred)] ?? '');
  } catch {
    // unsd ships only NAME, not NAMELSAD (per 130-01 audit §"unsd layer"); a place
    // record with no NAME has never been seen, but falling back beats writing ''.
    return String(props[resolveColumn(props, fallback)] ?? '');
  }
}

// ─── Layer dispatch table (ARCHITECTURE.md §2.1 + D-07) ──────────────────────
//
// Single source of truth for per-layer config. 130-04 will extend this with
// skipRecord / fpField / writeDistricts / runMakeValid columns and wire the
// real per-layer record handler. For 130-03 the table is structural only.
//
// D-07: place uses NAMELSAD as geo_id (per audit at PYTHON-AUDIT §place); all
// other layers use GEOID. NB: PYTHON-AUDIT actually flags `place → GEOID` as a
// byte-equivalence requirement; the geoIdSource value here marks the LOGICAL
// column to read NAMELSAD from for the `name`/slug, not necessarily the
// `geo_id` column. The per-layer handler in 130-04 is responsible for the
// final mapping (see 130-04 plan + PYTHON-AUDIT §"Open questions" §1).
//
type LayerDef = {
  mtfcc: string;
  district_type: string;
  ocdKey: string;
  geoIdSource: 'GEOID' | 'NAMELSAD';
  urlTemplate: (vintage: string, fips: string, congress: string) => string;

  // Added in 130-04:
  /** dbf field name(s) holding the district number / suffix used in OCD-IDs.
   *  null for place / unsd / county (county derives from NAME, place/unsd from GEOID/NAMELSAD). */
  districtNumField: string[] | null;
  /** true => filter records to those whose STATEFP matches --fips. False for state-scoped files. */
  filterByStatefp: boolean;
  /** Records whose districtNumField value is in this set are skipped (ZZZ placeholder, 000 at-large, etc.) */
  skipDistrictCodes: Set<string>;
  /** Whether to also write a row to essentials.districts. LITERAL constant — sourced from
   *  130-01-PYTHON-AUDIT.md "Open questions / discrepancies" §4 "Operational-parity"
   *  recommendation per layer. NOT a runtime conditional. The 130-05 snapshot test only
   *  hashes essentials.geofence_boundaries, so this answer is locked at plan time.
   *  Field type below uses `true | false` (not `boolean`) so the literal-only grep
   *  in 130-04 acceptance criteria stays clean. */
  writeDistrictRow: true | false;
  /** Phase 132 D-05/D-09 hybrid aiannh path. Per-row NAMELSAD allowlist filter
   *  (Pitfall 2: Navajo cross-state can't use STATEFP). When set, layers ignore
   *  STATEFP and admit only records whose NAMELSAD is in the Set. */
  namelsadAllowlist?: Set<string>;
  /** Phase 132 D-05 hybrid source string override; replaces 'census_tiger_2024'
   *  in upsertGeofence for layers (e.g. aiannh) sourced from a TIGER+UGRC composite. */
  sourceString?: string;
};

// LA City Mayor risk callout: gap_fill_geo_ids.py:141 hardcodes
//   UPDATE essentials.districts SET geo_id = '0644000' for the LA City LOCAL_EXEC row.
// That literal '0644000' is a 7-char GEOID = STATEFP(06) + PLACEFP(44000). Per the
// 130-01 audit, import_ca_place_boundaries.py:123 writes 'geo_id': row['GEOID']
// (NAMELSAD is the NAME column, not the geo_id). The CONTEXT.md D-07 note saying
// "place → NAMELSAD" is mistaken on the geo_id row; the byte-equivalence baseline
// reflects GEOID. Therefore the place handler in processLayer reads GEOID for the
// geo_id and uses NAMELSAD only for the name column — preserving the 0644000 chain
// AND CA byte-equivalence. The geoIdSource: 'NAMELSAD' marker on the dispatch entry
// retains the D-07 reference but the per-layer handler is authoritative.

const LAYER_DISPATCH: Record<string, LayerDef> = {
  cd: {
    mtfcc: 'G5200', district_type: 'NATIONAL_LOWER', ocdKey: 'congressional_district',
    geoIdSource: 'GEOID',
    urlTemplate: (v, f, c) => `https://www2.census.gov/geo/tiger/TIGER${v}/CD/tl_${v}_${f}_cd${c}.zip`,
    districtNumField: ['CD119FP', 'CDFP', 'CD118FP'],
    filterByStatefp: true,
    // '00' is NOT a placeholder — at-large states (AK, DE, MT, ND, SD, VT, WY) use CD119FP='00'
    // for their single voting House member. Only ZZ/ZZZ/000 are TIGER placeholder codes.
    skipDistrictCodes: new Set(['ZZ', 'ZZZ', '000']),
    writeDistrictRow: true /* 130-01-PYTHON-AUDIT.md §"Open questions" #4 (Operational-parity recommendation, line "cd: writeDistricts=true (per existing TS)") */,
  },
  cd119: {
    mtfcc: 'G5200', district_type: 'NATIONAL_LOWER', ocdKey: 'congressional_district',
    geoIdSource: 'GEOID',
    urlTemplate: (v, f, c) => `https://www2.census.gov/geo/tiger/TIGER${v}/CD/tl_${v}_${f}_cd${c}.zip`,
    districtNumField: ['CD119FP', 'CDFP', 'CD118FP'],
    filterByStatefp: true,
    // '00' is NOT a placeholder — at-large states use CD119FP='00' for their voting member.
    skipDistrictCodes: new Set(['ZZ', 'ZZZ', '000']),
    writeDistrictRow: true /* 130-01-PYTHON-AUDIT.md §"Open questions" #4 (cd119 shares cd's TS-loader path; Operational-parity recommendation) */,
  },
  sldu: {
    mtfcc: 'G5210', district_type: 'STATE_UPPER', ocdKey: 'sldu',
    geoIdSource: 'GEOID',
    urlTemplate: (v, f, _c) => `https://www2.census.gov/geo/tiger/TIGER${v}/SLDU/tl_${v}_${f}_sldu.zip`,
    districtNumField: ['SLDUST'],
    filterByStatefp: false,
    skipDistrictCodes: new Set(['ZZZ', '000']),
    writeDistrictRow: true /* 130-01-PYTHON-AUDIT.md §"Open questions" #4 (Operational-parity recommendation, line "sldu: writeDistricts=true (per existing TS)") */,
  },
  sldl: {
    mtfcc: 'G5220', district_type: 'STATE_LOWER', ocdKey: 'sldl',
    geoIdSource: 'GEOID',
    urlTemplate: (v, f, _c) => `https://www2.census.gov/geo/tiger/TIGER${v}/SLDL/tl_${v}_${f}_sldl.zip`,
    districtNumField: ['SLDLST'],
    filterByStatefp: false,
    skipDistrictCodes: new Set(['ZZZ', '000']),
    writeDistrictRow: true /* 130-01-PYTHON-AUDIT.md §"Open questions" #4 (Operational-parity recommendation, line "sldl: writeDistricts=true (per existing TS)") */,
  },
  unsd: {
    mtfcc: 'G5420', district_type: 'SCHOOL', ocdKey: 'school_district',
    geoIdSource: 'GEOID',
    urlTemplate: (v, f, _c) => `https://www2.census.gov/geo/tiger/TIGER${v}/UNSD/tl_${v}_${f}_unsd.zip`,
    districtNumField: null,
    filterByStatefp: false,
    skipDistrictCodes: new Set<string>(),
    writeDistrictRow: false /* 130-01-PYTHON-AUDIT.md §"Open questions" #4 (Operational-parity recommendation, line "unsd: writeDistricts=false (Python sets the precedent; school-board ingestion creates SCHOOL districts rows separately)") */,
  },
  // elsd/scsd complete the school picture that 'unsd' alone cannot cover.
  // States using the "union high school district" model — WI, CA, AZ, IL — split school
  // governance across TWO overlapping elected boards: an ELEMENTARY district (K-8) and a
  // SECONDARY / union-high district (9-12). A resident sits in BOTH, so loading only unsd
  // silently drops one of a voter's two school boards. Concretely in Racine County, rural
  // addresses fall in e.g. Waterford Joint No. 1 (elementary) AND Waterford Union High
  // (secondary), and NEITHER appears in the unsd layer.
  // Both mirror unsd exactly: same SCHOOL district_type, GEOID as geo_id, no district-number
  // field, and writeDistrictRow=false because school-board ingestion creates the districts
  // rows separately.
  elsd: {
    mtfcc: 'G5400', district_type: 'SCHOOL', ocdKey: 'school_district',
    geoIdSource: 'GEOID',
    urlTemplate: (v, f, _c) => `https://www2.census.gov/geo/tiger/TIGER${v}/ELSD/tl_${v}_${f}_elsd.zip`,
    districtNumField: null,
    filterByStatefp: false,
    skipDistrictCodes: new Set<string>(),
    writeDistrictRow: false,
  },
  scsd: {
    mtfcc: 'G5410', district_type: 'SCHOOL', ocdKey: 'school_district',
    geoIdSource: 'GEOID',
    urlTemplate: (v, f, _c) => `https://www2.census.gov/geo/tiger/TIGER${v}/SCSD/tl_${v}_${f}_scsd.zip`,
    districtNumField: null,
    filterByStatefp: false,
    skipDistrictCodes: new Set<string>(),
    writeDistrictRow: false,
  },
  place: {
    mtfcc: 'G4110', district_type: 'LOCAL', ocdKey: 'place',
    // Sentinel value retained per CONTEXT.md D-07; the per-layer handler in
    // processLayer reads GEOID for the actual geo_id (per 130-01 audit). See
    // the LA City Mayor 0644000 risk callout above the LAYER_DISPATCH block.
    geoIdSource: 'NAMELSAD',
    urlTemplate: (v, f, _c) => `https://www2.census.gov/geo/tiger/TIGER${v}/PLACE/tl_${v}_${f}_place.zip`,
    districtNumField: null,
    filterByStatefp: false,
    skipDistrictCodes: new Set<string>(),
    writeDistrictRow: false /* 130-01-PYTHON-AUDIT.md §"Open questions" #4 (Operational-parity recommendation, line "place: writeDistricts=false (Python sets precedent; no essentials.districts row in production today)"); also §"place layer" "districts table write: NO" */,
  },
  county: {
    mtfcc: 'G4020', district_type: 'COUNTY', ocdKey: 'county',
    geoIdSource: 'GEOID',
    urlTemplate: (v, _f, _c) => `https://www2.census.gov/geo/tiger/TIGER${v}/COUNTY/tl_${v}_us_county.zip`,
    districtNumField: ['COUNTYFP'],
    filterByStatefp: true,
    skipDistrictCodes: new Set<string>(),
    writeDistrictRow: true /* ARCHITECTURE.md §2.2 default (county not in 130-01 audit's CA-only Python scope; existing load-collin-county-boundary.ts:216 writes the districts row); Operational-parity recommendation extended to county per ARCHITECTURE.md §2.2 */,
  },
  cousub: {
    mtfcc: 'G4040', district_type: 'LOCAL', ocdKey: 'cousub',
    geoIdSource: 'GEOID',
    urlTemplate: (v, f, _c) => `https://www2.census.gov/geo/tiger/TIGER${v}/COUSUB/tl_${v}_${f}_cousub.zip`,
    districtNumField: null,
    filterByStatefp: false,
    skipDistrictCodes: new Set<string>(),
    writeDistrictRow: false,
  },
  aiannh: {
    // Phase 132 GEO-07 / D-05 hybrid path: TIGER aiannh national layer for the
    // polygon, UGRC tribal-lands FeatureServer for metadata enrichment.
    // D-10: stored under synthetic mtfcc='X0004' (not TIGER native G2100).
    // D-11: tribal does NOT join essentials.districts; surfaces via tribal_land
    // response field instead.
    mtfcc: 'X0004',
    district_type: 'TRIBAL',
    ocdKey: 'tribe',
    geoIdSource: 'NAMELSAD',
    urlTemplate: (v, _f, _c) => `https://www2.census.gov/geo/tiger/TIGER${v}/AIANNH/tl_${v}_us_aiannh.zip`,
    districtNumField: null,
    filterByStatefp: false /* Pitfall 2: Navajo cross-state */,
    skipDistrictCodes: new Set<string>(),
    writeDistrictRow: false,
    namelsadAllowlist: UT_TRIBE_NAMELSAD_ALLOWLIST,
    sourceString: 'tiger_2024_aiannh+ugrc_sgid_tribal_metadata',
  },
};

// ─── Shared infrastructure helpers ───────────────────────────────────────────

/**
 * Download `url` to `destPath`. Cache: if the file already exists, no-op.
 * Follows 301/302 redirects. Pattern copied verbatim from
 * load-tx-state-boundaries.ts:88.
 */
function downloadWithRedirects(url: string, destPath: string, redirectDepth = 0): Promise<void> {
  return new Promise((resolve, reject) => {
    if (redirectDepth > 5) {
      return reject(new Error(`Too many redirects (>5) for ${url}`));
    }
    if (fs.existsSync(destPath)) {
      return resolve();
    }
    const file = fs.createWriteStream(destPath);
    https.get(url, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        file.close();
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
        const location = response.headers.location;
        if (!location) {
          return reject(new Error(`Redirect response (${response.statusCode}) for ${url} missing Location header`));
        }
        return downloadWithRedirects(location, destPath, redirectDepth + 1).then(resolve).catch(reject);
      }
      if (response.statusCode !== 200) {
        file.close();
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
        return reject(new Error(`HTTP ${response.statusCode} for ${url}`));
      }
      response.pipe(file);
      file.on('finish', () => { file.close(); resolve(); });
    }).on('error', (err) => {
      if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      reject(err);
    });
  });
}

/**
 * Extract `zipPath` to `destDir`. Returns a `cleanup()` that deletes destDir
 * only if it didn't pre-exist (so re-runs don't blow away a hand-extracted
 * shapefile cache).
 */
function extractZip(zipPath: string, destDir: string): { cleanup: () => void } {
  const dirExistedBefore = fs.existsSync(destDir);
  fs.mkdirSync(destDir, { recursive: true });
  const zip = new AdmZip(zipPath);
  zip.extractAllTo(destDir, true);
  return {
    cleanup: () => {
      if (!dirExistedBefore && fs.existsSync(destDir)) {
        fs.rmSync(destDir, { recursive: true, force: true });
      }
    },
  };
}

/**
 * Stream a shapefile, calling `onRecord` for every feature. Opens with
 * utf-8 encoding (TIGER shapefiles ship UTF-8, not the dbf default).
 */
async function streamShapefile(
  shpPath: string,
  dbfPath: string,
  onRecord: (geom: unknown, props: Record<string, unknown>) => Promise<void>,
): Promise<void> {
  const source = await shapefile.open(shpPath, dbfPath, { encoding: 'utf-8' });
  let result = await source.read();
  while (!result.done) {
    const feature = result.value;
    await onRecord(feature.geometry, feature.properties as Record<string, unknown>);
    result = await source.read();
  }
}

/**
 * Insert a row into essentials.geofence_boundaries with ON CONFLICT skip.
 *
 * D-01: the `state` named key on this helper receives the FIPS code per D-01
 * (e.g. '06', '48', '49').
 */
async function upsertGeofence(client: Client, params: {
  geo_id: string;
  ocd_id: string | null;
  name: string;
  state: string; // state: FIPS code per D-01
  mtfcc: string;
  geometryGeoJson: unknown;
  /** Wrap the loaded geometry in ST_MakeValid before insert. PLACE-only per
   *  130-01-PYTHON-AUDIT.md §"place layer" "Geometry transform" — Python
   *  import_ca_place_boundaries.py:110-113 calls gdf.geometry.make_valid() on
   *  invalid PLACE rows; the legislative + multi-layer scripts do NOT.
   *  Setting this on for non-place layers would alter geometries that the
   *  Python pipeline left alone and break byte-equivalence. */
  runMakeValid?: boolean;
  /** Phase 132 D-05 hybrid: composite source override (e.g. for aiannh).
   *  Defaults to 'census_tiger_2024' when omitted. */
  sourceString?: string;
}): Promise<{ inserted: boolean }> {
  const geomExpr = params.runMakeValid
    ? `ST_MakeValid(ST_SetSRID(ST_Force2D(ST_GeomFromGeoJSON($6)), 4326))`
    : `ST_SetSRID(ST_Force2D(ST_GeomFromGeoJSON($6)), 4326)`;
  const result = await client.query(
    `
    INSERT INTO essentials.geofence_boundaries
      (geo_id, ocd_id, name, state, mtfcc, geometry, source, imported_at)
    VALUES ($1, $2, $3, $4, $5,
      ${geomExpr},
      $7, now())
    ON CONFLICT (geo_id, mtfcc) DO NOTHING
    `,
    [
      params.geo_id,
      params.ocd_id,
      params.name,
      params.state,
      params.mtfcc,
      JSON.stringify(params.geometryGeoJson),
      params.sourceString ?? 'census_tiger_2024',
    ],
  );
  return { inserted: (result.rowCount ?? 0) > 0 };
}

/**
 * Insert a row into essentials.districts iff one doesn't already exist for the
 * (geo_id, district_type) pair.
 *
 * D-02: the `state` named key on this helper receives the abbreviation per
 * D-02 (e.g. 'CA', 'TX').
 */
async function insertDistrictIfMissing(client: Client, params: {
  geo_id: string;
  ocd_id: string;
  name: string;
  state: string; // state: ABBREV per D-02
  district_type: string;
  mtfcc: string;
}): Promise<{ inserted: boolean }> {
  const result = await client.query(
    `
    INSERT INTO essentials.districts
      (geo_id, ocd_id, label, district_type, state, mtfcc)
    SELECT $1, $2, $3, $4, $5, $6
    WHERE NOT EXISTS (
      SELECT 1 FROM essentials.districts
      WHERE geo_id = $1 AND district_type = $4
    )
    `,
    [
      params.geo_id,
      params.ocd_id,
      params.name,
      params.district_type,
      params.state,
      params.mtfcc,
    ],
  );
  return { inserted: (result.rowCount ?? 0) > 0 };
}

// ─── Per-layer dispatch (stub — wired in 130-04) ─────────────────────────────

interface LayerTotals {
  inserted_boundary: number;
  inserted_district: number;
  already_exists: number;
  skipped: number;
  errors: number;
}

/**
 * Slugify a NAME for OCD-ID suffix (county, place layers).
 *
 *   "Collin County" → "collin"
 *   "Los Angeles County" → "los_angeles"
 *   "Los Angeles city" → "los_angeles"
 *
 * For COUNTY: matches load-collin-county-boundary.ts:202 ("county:collin"). The
 * "County" / "city" / "town" trailing token is stripped, remaining tokens are
 * lowercased and joined with underscore.
 *
 * For PLACE: ocd_id is NULL per 130-01-PYTHON-AUDIT.md §"place layer" — see the
 * place-handler branch in processLayer.
 */
function slugifyName(name: string): string {
  // Strip common trailing classification tokens (case-insensitive).
  // `parish` = Louisiana's county-equivalent; `planning region`/`region` =
  // Connecticut's 2022 TIGER re-classification of its former counties (both
  // appear in nationwide county-layer NAMELSAD values — D-XX nationwide mode).
  const stripTokens = /\s+(county|parish|planning region|region|city|town|village|borough|township|cdp)\b\.?\s*$/i;
  const stripped = name.replace(stripTokens, '').trim();
  return stripped
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

async function processLayer(
  client: Client,
  layer: string,
  fips: string,
  layerDef: LayerDef,
  vintage: string,
  congress: string,
  dryRun: boolean,
): Promise<LayerTotals> {
  // Two named-local variables for the call sites (D-01 / D-02 grep-verifiable).
  const fipsArg = fips;                       // FIPS code, e.g. '06' — passed to upsertGeofence per D-01
  const abbrev = FIPS_TO_STATE[fips];         // state abbreviation (lowercased), e.g. 'ca' — passed to insertDistrictIfMissing per D-02
  if (!abbrev) {
    throw new Error(`FIPS ${fips} not found in FIPS_TO_STATE — cannot derive state abbreviation`);
  }
  const abbrevUpper = abbrev.toUpperCase(); // 'CA' — what the existing TS loaders write to essentials.districts.state

  const totals: LayerTotals = {
    inserted_boundary: 0,
    inserted_district: 0,
    already_exists: 0,
    skipped: 0,
    errors: 0,
  };

  const url = layerDef.urlTemplate(vintage, fips, congress);

  // ── Dry-run: print summary, run every per-state pre-flight assertion below,
  // then return BEFORE the write pass (mirrors processNationwideCounty's
  // count-then-return-then-write shape). The short-circuit that used to sit
  // here — returning before any I/O — made every EXPECTED_*_MTFCC block in
  // this function dead code under --dry-run; see task-1-report.md fix round 1.
  if (dryRun) {
    console.log(`  [dry-run] ${layer} (${layerDef.mtfcc} → ${layerDef.district_type})`);
    console.log(`  [dry-run] URL: ${url}`);
    console.log(`  [dry-run] writeDistrictRow=${layerDef.writeDistrictRow}, filterByStatefp=${layerDef.filterByStatefp}`);
    console.log(`  [dry-run] would write rows for layer ${layer} (skip rules: ${Array.from(layerDef.skipDistrictCodes).join(',') || 'none'}).`);

    // Phase 132 GEO-07 dry-run safeguard: when scanning aiannh, download
    // the layer (cached) and print distinct NAMELSAD values that pass the
    // allowlist + a sample of the rest, so the operator can verify the
    // allowlist matches actual TIGER vintage NAMELSAD strings. This guards
    // against threat T-132-05-01 (NAMELSAD drift between TIGER vintages).
    if (layer === 'aiannh' && layerDef.namelsadAllowlist) {
      try {
        const tmpRoot = path.join(process.cwd(), `.tmp-tiger-${vintage}-${fips}`);
        fs.mkdirSync(tmpRoot, { recursive: true });
        const baseName = path.basename(url, '.zip');
        const zipPath = path.join(tmpRoot, `${baseName}.zip`);
        const destDir = path.join(tmpRoot, baseName);
        await downloadWithRedirects(url, zipPath);
        extractZip(zipPath, destDir);
        const entries = fs.readdirSync(destDir);
        const shpFile = entries.find((e) => e.toLowerCase().endsWith('.shp'));
        const dbfFile = entries.find((e) => e.toLowerCase().endsWith('.dbf'));
        if (shpFile && dbfFile) {
          const seenAllowed = new Set<string>();
          const seenOther = new Set<string>();
          await streamShapefile(
            path.join(destDir, shpFile),
            path.join(destDir, dbfFile),
            async (_g, props) => {
              const namelsadKey = resolveColumn(props as Record<string, unknown>, NAMELSAD_CANDIDATES);
              const v = String(props[namelsadKey] ?? '');
              if (!v) return;
              if (layerDef.namelsadAllowlist!.has(v)) seenAllowed.add(v);
              else if (seenOther.size < 20) seenOther.add(v);
            },
          );
          console.log(`  [dry-run] aiannh NAMELSAD allowlist hits (${seenAllowed.size}):`);
          for (const v of Array.from(seenAllowed).sort()) console.log(`    ✓ ${v}`);
          const missing = Array.from(layerDef.namelsadAllowlist).filter((v) => !seenAllowed.has(v));
          if (missing.length > 0) {
            console.log(`  [dry-run] MISSING from allowlist (drift?): ${missing.join(' | ')}`);
          }
          console.log(`  [dry-run] sample of other NAMELSAD (first 20): ${Array.from(seenOther).slice(0, 20).join(' | ')}`);
        }
      } catch (err) {
        console.warn(`  [dry-run] aiannh scan failed: ${(err as Error).message}`);
      }
    }
  }

  // ── Resolve paths under per-run temp dir ────────────────────────────────────
  const tmpRoot = path.join(process.cwd(), `.tmp-tiger-${vintage}-${fips}`);
  fs.mkdirSync(tmpRoot, { recursive: true });
  const baseName = path.basename(url, '.zip'); // e.g. tl_2024_06_sldu / tl_2024_us_cd119
  const zipPath = path.join(tmpRoot, `${baseName}.zip`);
  const destDir = path.join(tmpRoot, baseName);

  // ── Download (cached) ────────────────────────────────────────────────────────
  console.log(`  [${layer}] downloading ${url}`);
  await downloadWithRedirects(url, zipPath);

  // ── Extract ──────────────────────────────────────────────────────────────────
  console.log(`  [${layer}] extracting ${path.basename(zipPath)}`);
  extractZip(zipPath, destDir); // cleanup() intentionally not called — extracted dirs cached for re-runs

  // Find .shp and .dbf inside destDir
  const entries = fs.readdirSync(destDir);
  const shpFile = entries.find((e) => e.toLowerCase().endsWith('.shp'));
  const dbfFile = entries.find((e) => e.toLowerCase().endsWith('.dbf'));
  if (!shpFile || !dbfFile) {
    throw new Error(`[${layer}] could not locate .shp/.dbf in ${destDir} (entries: ${entries.join(', ')})`);
  }
  const shpPath = path.join(destDir, shpFile);
  const dbfPath = path.join(destDir, dbfFile);

  console.log(`  [${layer}] streaming ${shpFile}`);

  // ── STATE_CITY_ASSERTIONS pre-write gate (Phase 131 D-04, D-05, D-06) ───────
  // Two-pass approach: re-read the (already extracted) shapefile to collect NAMELSAD
  // values into seenNamelsad, assert all required cities present, THEN proceed to
  // the existing upsert pass. Fires only when state has assertions defined.
  if (layer === 'place' && STATE_CITY_ASSERTIONS[abbrevUpper]) {
    const seenNamelsad = new Set<string>();
    await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
      // Apply the same MTFCC filter the upsert pass uses (G4110 only).
      const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
      if (mtfccRaw && mtfccRaw !== 'G4110') return;
      const namelsadCol = resolveColumn(props as Record<string, unknown>, NAMELSAD_CANDIDATES);
      const v = props[namelsadCol];
      if (typeof v === 'string' && v.length > 0) {
        seenNamelsad.add(v);
      }
    });

    const required = STATE_CITY_ASSERTIONS[abbrevUpper];
    const missing = required.filter(
      (city) => !Array.from(seenNamelsad).some(
        (n) => n.toLowerCase().includes(city.toLowerCase())
      )
    );
    if (missing.length > 0) {
      process.stderr.write(
        `[place] STATE_CITY_ASSERTIONS gate FAILED for ${abbrevUpper}.\n` +
        `Missing cities: ${JSON.stringify(missing)}\n` +
        `Seen NAMELSAD values (sample): ${Array.from(seenNamelsad).slice(0, 10).join(', ')}\n` +
        `Escalate to user per CONTEXT.md D-06. No rows written.\n`
      );
      process.exit(1);
    }
    console.log(`  [${layer}] STATE_CITY_ASSERTIONS gate PASSED for ${abbrevUpper} (${required.length} cities verified).`);
  }

  // ── MA MTFCC pre-flight assertion (Phase 38) ────────────────────────────────
  // For MA (state='25'), count records satisfying the same filters as the upsert
  // pass BEFORE any DB write. Assertion failure is named and fatal.
  if (fipsArg === '25') {
    const EXPECTED_MA_MTFCC: Record<string, number> = {
      cd:    9,    // 9 MA congressional districts
      sldu: 40,    // 40 MA Senate districts
      sldl: 160,   // 160 MA House districts
      place: 58,   // 58 MA G4110 incorporated cities (towns are G4040 COUSUB, not loaded in Phase 38)
      county: 14,  // 14 MA counties
      cousub: 293,  // 293 active MA towns (FUNCSTAT='A'); 64 FUNCSTAT='F' placeholders skipped
    };
    if (layer in EXPECTED_MA_MTFCC) {
      const expected = EXPECTED_MA_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        // Apply the same filter logic as the upsert pass below.
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layer === 'cousub') {
          const funcstatVal = String(props['FUNCSTAT'] ?? props['funcstat'] ?? '');
          if (funcstatVal !== 'A') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[MA MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 25 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] MA MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── ME MTFCC pre-flight assertion (Phase 49) ────────────────────────────────
  // For ME (state='23'), count records satisfying the same filters as the upsert
  // pass BEFORE any DB write. Assertion failure is named and fatal.
  if (fipsArg === '23') {
    const EXPECTED_ME_MTFCC: Record<string, number> = {
      cd119: 2,   // 2 ME congressional districts
      sldu:  35,  // 35 ME Senate districts
      sldl:  151, // 151 ME House districts
      place: 23,  // 23 ME G4110 incorporated cities
      county: 16, // 16 ME counties
    };
    if (layer in EXPECTED_ME_MTFCC) {
      const expected = EXPECTED_ME_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        // Apply the same filter logic as the upsert pass below.
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[ME MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 23 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] ME MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── TX MTFCC pre-flight assertion (Phase TX-place) ───────────────────────────
  // For TX (state='48'), count G4110 incorporated places before any DB write.
  // TX TIGER 2024: 1,228 G4110 records (0 G4150 CDPs, 635 G4210 consolidated cities filtered).
  if (fipsArg === '48') {
    const EXPECTED_TX_MTFCC: Record<string, number> = {
      place: 1228,
      county: 254,
    };
    if (layer in EXPECTED_TX_MTFCC) {
      const expected = EXPECTED_TX_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[TX MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 48 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] TX MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── CA MTFCC pre-flight assertion (Phase 57) ────────────────────────────────
  // For CA (state='06'), count records satisfying the same filters as the upsert
  // pass BEFORE any DB write. Assertion failure is named and fatal.
  // CA cousub are CCDs (FUNCSTAT='S') — NO FUNCSTAT filter applied here.
  if (fipsArg === '06') {
    const EXPECTED_CA_MTFCC: Record<string, number> = {
      county: 58,   // 58 California counties
      cousub: 404,  // 404 CA Census County Divisions in TIGER 2024 (CCDs, FUNCSTAT='S')
                    // NOTE: TIGERweb BAS25 dataset shows 1,057 but TIGER 2024 file has 404.
                    // Verified 2026-05-21: all 404 records are FUNCSTAT='S' (statistical CCDs).
    };
    if (layer in EXPECTED_CA_MTFCC) {
      const expected = EXPECTED_CA_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        // NO FUNCSTAT filter: CA cousub are CCDs with FUNCSTAT='S' (statistical).
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[CA MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 06 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] CA MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── OR MTFCC pre-flight assertion (Phase 72) ────────────────────────────────
  // For OR (state='41'), count records satisfying the same filters as the upsert
  // pass BEFORE any DB write. Assertion failure is named and fatal.
  if (fipsArg === '41') {
    const EXPECTED_OR_MTFCC: Record<string, number> = {
      cd119: 6,   // 6 OR congressional districts (post-2022 redistricting)
      sldu:  30,  // 30 OR Senate districts
      sldl:  60,  // 60 OR House districts
      place: 241, // 241 OR G4110 incorporated cities (confirmed via dry-run 2026-05-28)
      county: 36, // 36 OR counties
    };
    if (layer in EXPECTED_OR_MTFCC) {
      const expected = EXPECTED_OR_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        // Apply the same filter logic as the upsert pass below.
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[OR MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 41 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] OR MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── MD MTFCC pre-flight assertion (Phase 91) ────────────────────────────────
  // For MD (state='24'), count records satisfying the same filters as the upsert
  // pass BEFORE any DB write. Assertion failure is named and fatal.
  // sldl and place values are set to 0 so dry-run MtfccAssertionError reveals actual count.
  // Plan 02 updates these values before the live load.
  if (fipsArg === '24') {
    const EXPECTED_MD_MTFCC: Record<string, number> = {
      cd119:  8,    // 8 MD congressional districts (post-2022 redistricting)
      sldu:  47,    // 47 MD Senate districts (1 senator each)
      sldl:  71,    // confirmed via dry-run 2026-06-05 — 71 MD SLDL sub-district polygons (NOT 141 delegates; NOT 47 senate districts)
      place: 157,   // confirmed via dry-run 2026-06-05 — 157 MD G4110 incorporated places (TIGER 2024 G4110-only; TIGERweb 311 count included G4210 CDPs)
      county: 24,   // 24 MD counties (23 counties + Baltimore City as independent city-county)
    };
    if (layer in EXPECTED_MD_MTFCC) {
      const expected = EXPECTED_MD_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[MD MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 24 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] MD MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── VA MTFCC pre-flight assertion (Phase 100) ──────────────────────────────
  // For VA (state='51'), count records satisfying the same filters as the upsert
  // pass BEFORE any DB write. Assertion failure is named and fatal.
  // sldl and place values are set to 0 so dry-run MtfccAssertionError reveals actual count.
  // Plan 02 updates these values before the live load.
  //
  // sldl and sldu TIGER shapefiles are state-scoped (FIPS 51 in filename);
  // filterByStatefp is false for these layers — no STATEFP filter in pre-flight count.
  if (fipsArg === '51') {
    const EXPECTED_VA_MTFCC: Record<string, number> = {
      cd119: 11,   // 11 VA congressional districts (post-2022 redistricting)
      sldu:  40,   // 40 VA Senate districts (1 senator each)
      sldl: 100,   // confirmed via dry-run 2026-06-08 — 100 VA G5220 single-member House of Delegates polygons
      place: 227,  // confirmed via dry-run 2026-06-08 — 227 VA G4110 incorporated places
      county: 133, // 133 VA county-equivalents: 95 counties + 38 independent cities
    };
    if (layer in EXPECTED_VA_MTFCC) {
      const expected = EXPECTED_VA_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[VA MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 51 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] VA MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── NV MTFCC pre-flight assertion (Phase 158) ───────────────────────────────
  // For NV (state='32'), count records satisfying the same filters as the upsert
  // pass BEFORE any DB write. Assertion failure is named and fatal.
  // sldl and place values are set to 0 so dry-run MtfccAssertionError reveals actual count.
  // Plan 02 updates these values before the live load.
  //
  // sldl and sldu TIGER shapefiles are state-scoped (FIPS 32 in filename);
  // filterByStatefp is false for these layers — no STATEFP filter in pre-flight count.
  if (fipsArg === '32') {
    const EXPECTED_NV_MTFCC: Record<string, number> = {
      cd119: 4,   // 4 NV congressional districts (post-2022 redistricting)
      sldu:  21,  // 21 NV State Senate districts, single-member
      sldl: 42,   // confirmed via dry-run 2026-06-23 — 42 NV G5220 single-member Assembly polygons
      place: 19,  // confirmed via dry-run 2026-06-23 — 19 NV G4110 incorporated places
      county: 17, // 16 NV counties + Carson City as an independent city-county = 17 county-equivalents
    };
    if (layer in EXPECTED_NV_MTFCC) {
      const expected = EXPECTED_NV_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[NV MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 32 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] NV MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── AZ MTFCC pre-flight assertion (Phase 190) ───────────────────────────────
  // For AZ (state='04'), count records satisfying the same filters as the upsert
  // pass BEFORE any DB write. Assertion failure is named and fatal.
  // sldl and place values start at 0 so dry-run MtfccAssertionError reveals actual count.
  // Plan 01 Task 3 updates these values with the confirmed dry-run counts.
  //
  // sldl and sldu TIGER shapefiles are state-scoped (FIPS 04 in filename);
  // filterByStatefp is false for these layers — no STATEFP filter in pre-flight count.
  // D-04: AZ has 30 legislative districts, each electing 1 senator + 2 house reps;
  // TIGER SLDL therefore has 30 polygons (one per district, shared by 2 house seats), NOT 60.
  if (fipsArg === '04') {
    const EXPECTED_AZ_MTFCC: Record<string, number> = {
      cd119: 9,   // 9 AZ congressional districts
      sldu:  30,  // 30 AZ legislative districts (single senator each)
      sldl: 30,   // confirmed via read-only shapefile count 2026-07-08 — 30 AZ G5220 legislative-district polygons (2 house seats per district, one polygon; D-04)
      place: 91,  // confirmed via read-only shapefile count 2026-07-08 — 91 AZ G4110 incorporated municipalities
      county: 15, // 15 AZ counties; NO independent cities (unlike VA/NV)
    };
    if (layer in EXPECTED_AZ_MTFCC) {
      const expected = EXPECTED_AZ_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[AZ MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 04 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] AZ MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── WA MTFCC pre-flight assertion ───────────────────────────────────────────
  // Count records satisfying the same filters as the upsert pass BEFORE any DB
  // write. Assertion failure is named and fatal.
  //
  // WA has the same multi-member shape as AZ: 49 legislative districts, each
  // electing 1 senator + 2 representatives (Position 1 / Position 2) over the
  // SAME boundary. TIGER SLDL is therefore 49 polygons covering 98 seats, NOT 98.
  //
  // NOTE the MTFCC assignment is INVERTED relative to the plain TIGER reading,
  // confirmed by dry-run 2026-08-13: sldu → G5210 (STATE_UPPER),
  // sldl → G5220 (STATE_LOWER). Same as CA/VA/NV/AZ in this loader.
  //
  if (fipsArg === '53') {
    const EXPECTED_WA_MTFCC: Record<string, number> = {
      sldu:   49,  // confirmed via pre-flight assertion 2026-08-13 — 49 WA legislative districts (1 senator each)
      sldl:   49,  // confirmed via pre-flight assertion 2026-08-13 — 49 polygons covering 98 house seats (2 per district), NOT 98
      place: 281,  // confirmed via pre-flight assertion 2026-08-13 — 281 WA G4110 incorporated cities and towns
    };
    if (layer in EXPECTED_WA_MTFCC) {
      const expected = EXPECTED_WA_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[WA MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 53 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] WA MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── CO MTFCC pre-flight assertion ───────────────────────────────────────────
  // Count records satisfying the same filters as the upsert pass BEFORE any DB
  // write. Assertion failure is named and fatal.
  //
  // Colorado is single-member in BOTH chambers, so unlike AZ/WA the polygon count
  // equals the seat count: 35 Senate, 65 House.
  //
  // ⚠ CO HOUSE DISTRICTS DO NOT NEST INSIDE SENATE DISTRICTS. Measured 2026-08-21
  // against the loaded polygons: only 13 of 65 House districts fall wholly within a
  // single Senate district, and there are 149 HD×SD overlaps above 0.1% of HD area.
  // (HD 18 alone spans SD 9, SD 11 and SD 12.) Wisconsin's 3-Assembly-per-Senate
  // nesting is NOT the general rule and must not be assumed here: a resident's
  // Senate district CANNOT be derived from their House district. Both layers have to
  // be resolved independently by ST_Covers, which is what address search already does.
  //
  // Counts are MEASURED, not assumed — probed directly against TIGER 2024 FIPS 08
  // on 2026-08-21 (sldu 35/35 kept, sldl 65/65 kept, place 482 total → 272 G4110
  // kept and 210 G4210 CDPs filtered). Neither SLD file carries a 'ZZZ'
  // pseudo-district, so skipDistrictCodes removes nothing here.
  //
  if (fipsArg === '08') {
    const EXPECTED_CO_MTFCC: Record<string, number> = {
      sldu:   35,  // 35 CO Senate districts (2021 commission map) — measured 2026-08-21, no 'ZZZ' row
      sldl:   65,  // 65 CO House districts  (2021 commission map) — measured 2026-08-21, no 'ZZZ' row
      place: 272,  // 272 CO G4110 incorporated cities/towns; the file's other 210 records are G4210 CDPs
    };
    if (layer in EXPECTED_CO_MTFCC) {
      const expected = EXPECTED_CO_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[CO MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 08 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] CO MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── WI MTFCC pre-flight assertion ───────────────────────────────────────────
  // Count records satisfying the same filters as the upsert pass BEFORE any DB
  // write. Assertion failure is named and fatal.
  //
  // Unlike AZ (30 districts, 2 house seats sharing one SLDL polygon), Wisconsin
  // has 33 Senate districts and 99 Assembly districts as DISTINCT polygons —
  // each WI Senate district nests exactly 3 Assembly districts, so the counts
  // are 33 and 99, NOT 33 and 33. Expected counts cross-checked against
  // TIGERweb (STATE='55'), which reports 34 SLDU / 100 SLDL features: the extra
  // row in each is TIGER's "not defined" pseudo-district (SLDUST/SLDLST='ZZZ'),
  // removed here by layerDef.skipDistrictCodes.
  if (fipsArg === '55') {
    const EXPECTED_WI_MTFCC: Record<string, number> = {
      sldu:     33,  // 33 WI Senate districts (Act 94 map; TIGERweb 34 minus 1 'ZZZ')
      sldl:     99,  // 99 WI Assembly districts (Act 94 map; TIGERweb 100 minus 1 'ZZZ')
      place:   607,  // 607 WI G4110 incorporated cities/villages, all FUNCSTAT='A'. The 2024
                     //   PLACE file bundles 607 G4110 + 201 G4210 CDPs = 808 records; the
                     //   MTFCC filter drops the CDPs. TIGERweb's current vintage reports 608
                     //   incorporated places, ONE more than 2024: Greenleaf (5531375) was a
                     //   CDP in 2024 and has since incorporated as a village. Brown County,
                     //   so it does not affect Racine; it will appear when the vintage moves.
      cousub: 1243,  // 1243 ACTIVE WI MCDs (towns/villages/cities) out of 1925 records; the
                     //   682 FUNCSTAT='F' placeholders are skipped by the FUNCSTAT='A' filter,
                     //   which is why WI is in COUSUB_FUNCSTAT_STATES. TIGERweb's current
                     //   vintage reports 1242 active, ONE fewer than 2024: Williamstown town
                     //   (5502787225, Dodge County) was active in 2024 and no longer is.
                     //   Dodge County, so it does not affect Racine.
      unsd:    369,  // 369 WI G5420 unified school districts
      elsd:     43,  // 43 WI G5400 ELEMENTARY school districts (K-8)
      scsd:     10,  // 10 WI G5410 SECONDARY / union-high districts (9-12). Small on purpose:
                     //   only union-high states have these at all. Racine County's two are
                     //   Union Grove UHS and Waterford UHS.
    };
    if (layer in EXPECTED_WI_MTFCC) {
      const expected = EXPECTED_WI_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        // Mirror the upsert pass's filters exactly, or the count means nothing.
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layer === 'cousub') {
          const funcstatVal = String(props['FUNCSTAT'] ?? props['funcstat'] ?? '');
          if (funcstatVal !== 'A') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[WI MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify the TIGER 2024 FIPS 55 file ` +
          `is the 2023 Act 94 map (33 Senate / 99 Assembly districts).`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] WI MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // For DC (FIPS '11'): 8 ward polygons in the sldl layer (TIGER 2024).
  if (fipsArg === '11') {
    const EXPECTED_DC_MTFCC: Record<string, number> = {
      sldl: 8,  // 8 DC ward polygons (TIGER 2024 FIPS 11, mtfcc G5220)
    };
    if (layer in EXPECTED_DC_MTFCC) {
      const expected = EXPECTED_DC_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[DC MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 11 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] DC MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── NC MTFCC pre-flight assertion (Wave 1 + Wave 2) ─────────────────────────
  // NC is single-member in BOTH chambers, so polygon count EQUALS seat count —
  // unlike AZ/WA where SLDL polygons cover two seats each. Verified against raw
  // TIGER 2024 FIPS 37 on 2026-08-21: sldl 120 / sldu 50, zero ZZZ pseudo-districts.
  // place: measured from raw TIGER 2024 FIPS 37 on 2026-08-21 — 776 total records =
  // 552 G4110 incorporated places + 224 G4210 CDPs. The G4110 filter below (same as
  // OR/MD/VA/NV/AZ/WA/CO) excludes the CDPs so the 224 fake-municipality rows are
  // never counted, let alone written.
  if (fipsArg === '37') {
    const EXPECTED_NC_MTFCC: Record<string, number> = {
      sldl: 120,
      sldu: 50,
      place: 552, // 552 NC G4110 incorporated places (confirmed via dry-run 2026-08-22;
                  // the file's other 224 records are G4210 CDPs, filtered out above).
    };
    if (layer in EXPECTED_NC_MTFCC) {
      const expected = EXPECTED_NC_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[NC MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 37 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] NC MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── FL MTFCC pre-flight assertion (Knight program, wave FL-1) ───────────────
  // Counts MEASURED against raw TIGER 2024 FIPS 12 on 2026-08-28 by parsing the
  // .dbf inside each zip directly, not inferred from statute:
  //   sldl  120 records, 0 'ZZZ', LSY=2024, GEOID 12001..12120
  //   sldu   40 records, 0 'ZZZ', LSY=2024, GEOID 12001..12040
  //   place 956 records = 411 G4110 + 545 G4210 CDPs
  // Florida is single-member in BOTH chambers, so these polygon counts ARE the seat
  // counts (120 Representatives + 40 Senators). If either SLD count drifts, a
  // legislative remap has happened and the FL roster builder's 120/40 assertions are
  // wrong too — stop. Do NOT raise the number to get a green run.
  if (fipsArg === '12') {
    const EXPECTED_FL_MTFCC: Record<string, number> = {
      sldl:  120,
      sldu:   40,
      place: 411, // 411 FL G4110 incorporated municipalities; the file's other 545
                  // records are G4210 CDPs, filtered out below.
    };
    if (layer in EXPECTED_FL_MTFCC) {
      const expected = EXPECTED_FL_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[FL MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 12 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] FL MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── GA MTFCC pre-flight assertion (Knight program, wave GA-1) ───────────────
  // Counts MEASURED against raw TIGER 2024 FIPS 13 on 2026-08-31 by parsing the
  // .dbf inside each zip directly, not inferred from statute:
  //   sldl  180 records, 0 'ZZZ', LSY=2024, GEOID 13001..13180
  //   sldu   56 records, 0 'ZZZ', LSY=2024, GEOID 13001..13056
  //   place 675 records = 537 G4110 + 138 G4210 CDPs
  // Georgia is single-member in BOTH chambers, so these polygon counts ARE the seat
  // counts (180 Representatives + 56 Senators). If either SLD count drifts, a
  // legislative remap has happened — and Georgia has already been remapped once
  // mid-decade by court order, so treat a drift as real. Stop; do NOT raise the
  // number to get a green run.
  if (fipsArg === '13') {
    const EXPECTED_GA_MTFCC: Record<string, number> = {
      sldl:  180,
      sldu:   56,
      place: 537, // 537 GA G4110 incorporated municipalities; the file's other 138
                  // records are G4210 CDPs, filtered out below.
    };
    if (layer in EXPECTED_GA_MTFCC) {
      const expected = EXPECTED_GA_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[GA MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 13 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] GA MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── TN MTFCC pre-flight assertion (Knight program — Nashville State band) ───
  // Counts MEASURED against raw TIGER 2024 FIPS 47 on 2026-09-11 by parsing the
  // .dbf inside each zip directly, not inferred from statute:
  //   sldl  99 records, 0 'ZZZ', LSY=2024, MTFCC G5220, GEOID 47001..47099
  //   sldu  33 records, 0 'ZZZ', LSY=2024, MTFCC G5210, GEOID 47001..47033
  // Tennessee is single-member in BOTH chambers, so these polygon counts ARE the
  // seat counts (99 Representatives + 33 Senators) — not the AZ/WA shape where one
  // SLDL polygon carries two seats. They also match, exactly, the 99 + 33 district
  // rows migration 1855 seeded and the 99 + 33 feature counts the State of
  // Tennessee's own ArcGIS service reports for its House and Senate layers.
  // If either count drifts, a legislative remap has happened. Tennessee has already
  // redistricted mid-decade once (congressional, May 2026) and the legislative maps
  // survived a state supreme court challenge in Dec 2025, so treat a drift as real:
  // stop and re-verify the vintage against the state's own map. Do NOT raise the
  // number to get a green run.
  if (fipsArg === '47') {
    const EXPECTED_TN_MTFCC: Record<string, number> = {
      sldl: 99, // 99 TN House districts (HB 1035, signed 2022-02-06) — measured 2026-09-11, no 'ZZZ' row
      sldu: 33, // 33 TN Senate districts (SB 780, signed 2022-02-06) — measured 2026-09-11, no 'ZZZ' row
    };
    if (layer in EXPECTED_TN_MTFCC) {
      const expected = EXPECTED_TN_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[TN MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 47 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] TN MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── MN MTFCC pre-flight assertion (Knight program, wave MN-1) ───────────────
  // Counts MEASURED against raw TIGER 2024 FIPS 27 on 2026-09-12 by parsing the
  // .dbf inside each zip directly, not inferred from statute:
  //   sldu   67 records, 0 'ZZZ', LSY=2024, MTFCC G5210, SLDUST '001'..'067', GEOID 27001..27067
  //   sldl  134 records, 0 'ZZZ', LSY=2024, MTFCC G5220, SLDLST '01A'..'67B', GEOID 2701A..2767B
  // Minnesota is single-member in both chambers, so these polygon counts ARE the
  // seat counts: 67 Senators + 134 Representatives. Each Senate district is divided
  // into exactly two House districts, A and B — measured as 67 A, 67 B, with all 67
  // senate-number groups of size 2.
  // 🔴 A DRIFT HERE IS NOT A ROUNDING ERROR. 67/134 is ALSO the shape of Minnesota's
  // 2012 plan, so these numbers cannot by themselves tell you which map you have —
  // see the vintage proof in the MN allowlist comment above, which turns on Duluth's
  // Senate seat being renumbered from 7 to 8. If a count drifts, a remap has happened:
  // stop, and re-prove the vintage against the Legislature's own point service. Do NOT
  // raise the number to get a green run.
  if (fipsArg === '27') {
    const EXPECTED_MN_MTFCC: Record<string, number> = {
      sldu: 67,   // 67 MN Senate districts (plan L2022, ordered 2022-02-15) — measured 2026-09-12, no 'ZZZ' row
      sldl: 134,  // 134 MN House districts, 67 A + 67 B — measured 2026-09-12, no 'ZZZ' row
      place: 855, // measured 2026-09-12 from the raw .dbf: 915 raw records = 855 G4110 incorporated
                  // places + 60 G4210 CDPs, which the G4110 filter below excludes. ⚠ TIGERweb's
                  // Incorporated Places layer reports 856 for MN — it is a NEWER vintage (BAS 2026)
                  // than the TIGER 2024 file this loader fetches. The one-row gap is a vintage
                  // difference, not an error; assert against the file being loaded.
    };
    if (layer in EXPECTED_MN_MTFCC) {
      const expected = EXPECTED_MN_MTFCC[layer];
      let actualCount = 0;
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          // Count only incorporated places, matching what the upsert writes. The CDPs are
          // statistical, not elected — same filter as MD/FL/GA/NC/CO/WA.
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[MN MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 27 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] MN MTFCC pre-flight assertion PASSED: ${actualCount} records (expected ${expected}).`);
    }
  }

  // ── PA MTFCC pre-flight assertion (Knight program, wave PA-1) ───────────────
  // Counts MEASURED against raw TIGER 2024 FIPS 42 on 2026-09-18 by parsing the
  // .dbf inside each zip directly, not inferred from Pa. Const. Art. II §16:
  //   sldu   50 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, GEOID 42001..42050
  //   sldl  203 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, GEOID 42001..42203
  // Pennsylvania is single-member in both chambers, so these polygon counts ARE the
  // seat counts: 50 Senators + 203 Representatives.
  // 🔴 A DRIFT HERE IS NOT A ROUNDING ERROR, AND THE COUNT CANNOT DATE THE MAP. 203/50
  // is fixed by the constitution, so it is ALSO the 2012 plan's shape and every plan's
  // shape — see the vintage proof in the PA allowlist comment above, which rests on all
  // 253 polygons agreeing with PennDOT's own layer and on the 2018 file failing the same
  // test. If a count drifts, something other than a remap has happened: stop. Do NOT
  // raise the number to get a green run.
  // The second assertion is the OCD-ID one: PA's codes are plain digits, so the suffixes
  // must be as numerous as the records. A collapse here is the MN '08A' / MD '1A' defect
  // arriving in a state that cannot produce it, i.e. a loader regression.
  if (fipsArg === '42') {
    const EXPECTED_PA_MTFCC: Record<string, number> = {
      sldu: 50,   // 50 PA Senate districts (2022 LRC Final Plan, adopted 2022-02-04,
                  // PA Supreme Court appeals denied 2022-03-16) — measured 2026-09-18
      sldl: 203,  // 203 PA House districts, same plan — measured 2026-09-18
    };
    if (layer in EXPECTED_PA_MTFCC) {
      const expected = EXPECTED_PA_MTFCC[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          ocdSuffixes.add(ocdDistrictSuffix(fpVal));
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[PA MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 42 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[PA OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. PA district codes ` +
          `are plain digits and cannot collide — this is the MN '08A' / MD '1A' collapse in a ` +
          `state that cannot produce it. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] PA MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes.`);
    }
  }

  // ── SC MTFCC pre-flight assertion (Knight program, wave SC-1) ──────────────
  // Counts MEASURED against raw TIGER 2024 FIPS 45 on 2026-09-20 by parsing the
  // .dbf inside each zip directly, not inferred from S.C. Const. Art. III:
  //   sldu   46 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, GEOID 45001..45046
  //   sldl  124 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, GEOID 45001..45124
  // South Carolina is single-member in both chambers, so these polygon counts ARE the
  // seat counts: 46 Senators + 124 Representatives.
  // 🔴 A DRIFT HERE IS NOT A ROUNDING ERROR, AND THE COUNT CANNOT DATE THE MAP. 124/46 is
  // fixed by the constitution, so it is the shape of the 2012 plan, of Act 118 and of
  // Act 226 alike — and only THREE internal points separate the last two. See the vintage
  // proof in the SC allowlist comment above, which rests on all 170 polygons agreeing with
  // the state's own RFA layer and on the 2022 and 2018 files failing the same test. If a
  // count drifts, something other than a remap has happened: stop. Do NOT raise the number
  // to get a green run.
  // The second assertion is the OCD-ID one: SC's codes are plain digits, so the suffixes
  // must be as numerous as the records. A collapse here is the MN '08A' / MD '1A' defect
  // arriving in a state that cannot produce it, i.e. a loader regression.
  if (fipsArg === '45') {
    const EXPECTED_SC_MTFCC: Record<string, number> = {
      sldu: 46,   // 46 SC Senate districts (Act 118 of 2022, signed 2022-01-27)
                  // — measured 2026-09-20
      sldl: 124,  // 124 SC House districts (Act 226 of 2022, signed 2022-06-17, the
                  // remedial plan effective for the 2024 election) — measured 2026-09-20
    };
    if (layer in EXPECTED_SC_MTFCC) {
      const expected = EXPECTED_SC_MTFCC[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          ocdSuffixes.add(ocdDistrictSuffix(fpVal));
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[SC MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 45 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[SC OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. SC district codes ` +
          `are plain digits and cannot collide — this is the MN '08A' / MD '1A' collapse in a ` +
          `state that cannot produce it. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] SC MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes.`);
    }
  }

  // ── OH pre-flight (Knight slice 8 — Akron / Summit County) ──────────────────
  // Counts MEASURED against raw TIGER 2024 FIPS 39 on 2026-09-23 by parsing the .dbf inside
  // each zip directly, not inferred from the Ohio Constitution:
  //   sldu   33 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, GEOID 39001..39033
  //   sldl   99 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, GEOID 39001..39099
  // Ohio is single-member in both chambers, so these polygon counts ARE the seat counts:
  // 33 Senators + 99 Representatives.
  // 🔴 A DRIFT HERE IS NOT A ROUNDING ERROR, AND THE COUNT CANNOT DATE THE MAP. 99/33 has been
  // Ohio's shape for decades, so it is equally the shape of the 2021 plan, the 2022 plan and
  // the live 2023 one — and the 2022 map agrees with the live map on 81 of 99 House and 29 of
  // 33 Senate districts. See the vintage proof in the OH allowlist comment above, which rests
  // on all 132 polygons agreeing with the Secretary of State's own shapefiles at their own
  // internal points, and on TIGER 2022 failing that same test. If a count drifts, something
  // other than a remap has happened: stop. Do NOT raise the number to get a green run.
  // The third assertion is Ohio-specific and is the one no other state in this loader can make:
  // Ohio Const. Art. XI § 4 requires every Senate district to be THREE WHOLE HOUSE DISTRICTS.
  // 99 = 3 x 33 exactly, so a pair of files that disagree about the plan cannot both satisfy
  // it. ⚠ The nesting is GEOMETRIC, never arithmetic — measured 2026-09-23, Senate 1 holds
  // House 81/82/83 and Senate 15 holds House 1/2/3, so "Senate N = House 3N-2..3N" is FALSE
  // on all 33. This block asserts only the arithmetic precondition; the geometric nesting is
  // proved in verify-oh-tiger-vintage.mjs, which does not need a database.
  if (fipsArg === '39') {
    const EXPECTED_OH_MTFCC: Record<string, number> = {
      sldu: 33,   // 33 Ohio Senate districts — Ohio Redistricting Commission plan adopted
                  // 2023-09-26, corrected 2023-09-29 — measured 2026-09-23
      sldl: 99,   // 99 Ohio House districts, same plan — measured 2026-09-23
    };
    if (layer in EXPECTED_OH_MTFCC) {
      const expected = EXPECTED_OH_MTFCC[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          ocdSuffixes.add(ocdDistrictSuffix(fpVal));
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[OH MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify TIGER 2024 FIPS 39 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[OH OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. OH district codes ` +
          `are plain digits and cannot collide — this is the MN '08A' / MD '1A' collapse in a ` +
          `state that cannot produce it. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (EXPECTED_OH_MTFCC.sldl !== EXPECTED_OH_MTFCC.sldu * 3) {
        const err = new Error(
          `[OH nesting assertion] Ohio Const. Art. XI § 4 makes every Senate district three ` +
          `whole House districts, so sldl must be exactly 3x sldu. Got ` +
          `${EXPECTED_OH_MTFCC.sldl} and ${EXPECTED_OH_MTFCC.sldu}. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] OH MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes, ` +
                  `99 = 3 x 33 nesting precondition holds.`);
    }
  }
  if (fipsArg === '26') {
    const EXPECTED_MI_MTFCC: Record<string, number> = {
      sldu: 38,    // 38 Michigan Senate districts — MICRC "Linden", adopted 2021-12-28 — measured 2026-09-24
      sldl: 110,   // 110 Michigan House districts — remedial "Motown Sound FC E1", approved 2024-03-27
    };
    // [lat, lon, district under the plan we load, district under the plan we refuse, labels]
    const MI_VINTAGE_ANCHORS: Record<string, Array<[number, number, number, number, string, string]>> = {
      sldl: [
        [42.5061325, -82.8859088, 13, 11, 'Motown Sound FC E1', 'Hickory'],
        [42.4820722, -82.8849489, 12, 11, 'Motown Sound FC E1', 'Hickory'],
        [42.5206312, -82.9353950, 13, 12, 'Motown Sound FC E1', 'Hickory'],
        [42.4956854, -83.0170761, 14, 13, 'Motown Sound FC E1', 'Hickory'],
      ],
      sldu: [
        [42.9444302, -83.5451429, 24, 23, 'Linden', 'Crane A1'],
        [42.6598807, -82.8780366, 11, 24, 'Linden', 'Crane A1'],
        [42.6625061, -83.0634452, 24, 9, 'Linden', 'Crane A1'],
        [42.6196998, -82.9868613, 10, 11, 'Linden', 'Crane A1'],
      ],
    };
    // Controls, so both halves of this gate can be WATCHED FAILING rather than trusted:
    //   MI_PREFLIGHT_CONTROL=count   perturbs the expected record count -> MTFCC assertion fires
    //   MI_PREFLIGHT_CONTROL=anchor  perturbs one anchor's expected district -> VINTAGE fires
    // The vintage half has a third control that needs no flag and is the realistic one:
    //   --vintage 2023  (carries Hickory for sldl) -> the anchor names the wrong plan.
    const MI_CONTROL = process.env.MI_PREFLIGHT_CONTROL ?? '';
    if (MI_CONTROL) console.log(`  [${layer}] ⚠ MI_PREFLIGHT_CONTROL=${MI_CONTROL} — this run is a CONTROL and must FAIL.`);
    if (MI_CONTROL === 'count') EXPECTED_MI_MTFCC[layer] = EXPECTED_MI_MTFCC[layer] - 1;
    if (MI_CONTROL === 'anchor' && MI_VINTAGE_ANCHORS[layer]?.length) MI_VINTAGE_ANCHORS[layer][0][2] = 999;

    if (layer in EXPECTED_MI_MTFCC) {
      const expected = EXPECTED_MI_MTFCC[layer];
      const anchors = MI_VINTAGE_ANCHORS[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      const anchorHits: Array<number | null> = anchors.map(() => null);

      const ringHas = (x: number, y: number, ring: number[][]): boolean => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      };
      const polyHas = (x: number, y: number, poly: number[][][]): boolean => {
        if (!ringHas(x, y, poly[0])) return false;
        for (let k = 1; k < poly.length; k++) if (ringHas(x, y, poly[k])) return false;
        return true;
      };
      type Ring = number[][];
      type GeoJsonPoly = { type: string; coordinates: Ring[] | Ring[][] };
      const geomHas = (x: number, y: number, geom: GeoJsonPoly | null | undefined): boolean => {
        if (!geom) return false;
        if (geom.type === 'Polygon') return polyHas(x, y, geom.coordinates as Ring[]);
        if (geom.type === 'MultiPolygon') return (geom.coordinates as Ring[][]).some((p) => polyHas(x, y, p));
        return false;
      };

      await streamShapefile(shpPath, dbfPath, async (geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        let districtNum: number | null = null;
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          ocdSuffixes.add(ocdDistrictSuffix(fpVal));
          districtNum = parseInt(fpVal, 10);
        }
        actualCount++;
        for (let i = 0; i < anchors.length; i++) {
          if (anchorHits[i] !== null) continue;
          const [lat, lon] = anchors[i];
          if (geomHas(lon, lat, geom)) anchorHits[i] = districtNum;
        }
      });

      if (actualCount !== expected) {
        const err = new Error(
          `[MI MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. Aborting before any DB write — verify the TIGER FIPS 26 file is correct.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[MI OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. MI district codes ` +
          `are plain digits and cannot collide — this is the MN '08A' / MD '1A' collapse in a ` +
          `state that cannot produce it. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      for (let i = 0; i < anchors.length; i++) {
        const [lat, lon, want, refuse, wantPlan, refusePlan] = anchors[i];
        const got = anchorHits[i];
        if (got === want) continue;
        const reading =
          got === refuse
            ? `it returned ${got}, which is this point's district under ${refusePlan} — THIS FILE CARRIES THE WRONG PLAN`
            : `it returned ${got === null ? 'no district at all' : got}, which is neither ${wantPlan} (${want}) nor ${refusePlan} (${refuse})`;
        const err = new Error(
          `[MI VINTAGE assertion] layer=${layer}: anchor ${lat},${lon} must be district ${want} ` +
          `under ${wantPlan}, and ${reading}. A count of ${expected} passes on BOTH plans, which ` +
          `is why this anchor exists (Agee v. Benson redrew the Detroit-area seats). ` +
          `TIGER file: ${url}. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] MI MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes, ` +
                  `${anchors.length}/${anchors.length} vintage anchors match ${anchors[0][4]} ` +
                  `and reject ${anchors[0][5]}.`);
    }
  }


  // ── ND pre-flight (Knight slice 12 — Grand Forks / Grand Forks County) ─────
  // Counts MEASURED against raw TIGER 2024 FIPS 38 on 2026-09-25 by parsing the .dbf inside
  // each zip directly, not inferred from the constitution:
  //   sldu   47 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5210, SLDUST '001'..'047'
  //   sldl   48 records, 0 'ZZZ', 0 '000', LSY=2024, MTFCC G5220, '004' absent, '04A'/'04B' present
  // 🔴🔴 THE POLYGON COUNT IS NOT THE SEAT COUNT HERE. N.D. Const. Art. IV § 2 gives every
  // district one senator and TWO representatives, so 48 House polygons carry 94 seats: 46
  // whole districts at two each, plus single-member subdistricts 4A and 4B. Do NOT "fix" a
  // later seat gate by raising these numbers — the polygon counts below are the MAP, and the
  // seat arithmetic is asserted separately so that the two can never be confused.
  // 🔴 THE 48 vs 49 DISTINCTION IS THE VINTAGE. 49 with 09A/09B is HB 1504, struck down under
  // VRA § 2; 48 with a whole District 9 is the plan the U.S. District Court ordered on
  // 2024-01-08. The subdistrict assertion below is therefore a vintage tripwire, not cosmetics:
  // if it ever reports 9A or 9B, the file is the dead map and nothing may be written.
  if (fipsArg === '38') {
    const EXPECTED_ND_MTFCC: Record<string, number> = {
      sldu: 47,   // 47 ND Senate districts — court-ordered plan of 2024-01-08 — measured 2026-09-25
      sldl: 48,   // 48 ND House polygons carrying 94 seats, same plan — measured 2026-09-25
    };
    // The only subdistricts the operative plan contains. 9A/9B belong to the struck-down map.
    const ND_EXPECTED_SUBDISTRICTS = ['4A', '4B'];
    const ND_HOUSE_SEATS = 94;
    if (layer in EXPECTED_ND_MTFCC) {
      const expected = EXPECTED_ND_MTFCC[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      await streamShapefile(shpPath, dbfPath, async (_geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          ocdSuffixes.add(ocdDistrictSuffix(fpVal));
        }
        actualCount++;
      });
      if (actualCount !== expected) {
        const err = new Error(
          `[ND MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. ⚠ ${layer === 'sldl' ? '49 records with 09A/09B is HB 1504, the map struck ' +
          'down under VRA § 2 — NOT a newer file. ' : ''}Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[ND OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. ND's House ` +
          `subdistricts 4A/4B carry a letter, so this is the MN '08A' / MD '1A' collapse — ` +
          `parseInt('04A') is 4. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      const lettered = [...ocdSuffixes].filter((s) => /[A-Z]$/.test(s)).sort();
      const expectedLettered = layer === 'sldl' ? ND_EXPECTED_SUBDISTRICTS : [];
      if (lettered.join(',') !== expectedLettered.join(',')) {
        const err = new Error(
          `[ND subdistrict assertion] layer=${layer}: subdistricts ${JSON.stringify(lettered)}, ` +
          `expected ${JSON.stringify(expectedLettered)}. The court's 2024-01-08 order dissolved ` +
          `9A/9B into a whole District 9 and left 4A/4B standing — so 9A or 9B here means this ` +
          `file is HB 1504, the STRUCK-DOWN map. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (layer === 'sldl') {
        // 🔴 The seat arithmetic, asserted apart from the polygon count so the two can never be
        // read as the same number: 46 dual-member districts + 2 single-member subdistricts = 94.
        const wholeDistricts = expected - ND_EXPECTED_SUBDISTRICTS.length;
        const seats = wholeDistricts * 2 + ND_EXPECTED_SUBDISTRICTS.length;
        if (seats !== ND_HOUSE_SEATS) {
          const err = new Error(
            `[ND seat assertion] ${wholeDistricts} dual-member districts + ` +
            `${ND_EXPECTED_SUBDISTRICTS.length} single-member subdistricts = ${seats} House seats, ` +
            `expected ${ND_HOUSE_SEATS} (N.D. Const. Art. IV § 2). Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
      }
      console.log(`  [${layer}] ND MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes, ` +
                  `subdistricts ${JSON.stringify(lettered)}` +
                  (layer === 'sldl' ? `, seat arithmetic 46x2 + 2 = ${ND_HOUSE_SEATS} holds.` : '.'));
    }
  }
  if (fipsArg === '21') {
    const EXPECTED_KY_MTFCC: Record<string, number> = {
      sldu: 38,    // 38 Kentucky Senate districts — SB 2 (2022) — measured 2026-09-26
      sldl: 100,   // 100 Kentucky House districts — HB 2 (2022) — measured 2026-09-26
    };
    // 🔴 THE COUNT CANNOT DATE THIS MAP. 38/100 is true of TIGER 2022, 2023, 2024 and 2025
    // alike, so this assertion catches a wrong state, a wrong layer or a truncated download —
    // NOT a superseded plan. The vintage evidence is the anchors below, taken from the Kentucky
    // Legislative Research Commission's own published districts and re-checked here at load
    // time rather than trusted from the day verify-ky-tiger-vintage.mjs was last run.
    // [lat, lon, district under the LRC plan, label]
    const KY_VINTAGE_ANCHORS: Record<string, Array<[number, number, number, string]>> = {
      sldl: [
        [38.0464, -84.4958, 77, 'Lexington-Fayette Government Center'],
        [38.1867, -84.8753, 57, 'Kentucky State Capitol, Frankfort'],
        [38.2542, -85.7594, 43, 'Louisville Metro Hall'],
        [37.0834, -88.6000, 1, 'Paducah City Hall'],
      ],
      sldu: [
        [38.0464, -84.4958, 13, 'Lexington-Fayette Government Center'],
        [38.1867, -84.8753, 20, 'Kentucky State Capitol, Frankfort'],
        [38.2542, -85.7594, 33, 'Louisville Metro Hall'],
        [37.0834, -88.6000, 2, 'Paducah City Hall'],
      ],
    };
    // Controls, so both halves of this gate can be WATCHED FAILING rather than trusted:
    //   KY_PREFLIGHT_CONTROL=count   perturbs the expected record count -> MTFCC assertion fires
    //   KY_PREFLIGHT_CONTROL=anchor  perturbs one anchor's expected district -> VINTAGE fires
    // ⚠ KENTUCKY HAS NO "--vintage 2022" CONTROL, and that absence is the finding, not an
    // oversight: Michigan could refuse an older file because an older plan exists. Kentucky's
    // 2022 file carries the SAME plan, so loading it is correct and a vintage control must be
    // constructed rather than borrowed from an earlier map.
    const KY_CONTROL = process.env.KY_PREFLIGHT_CONTROL ?? '';
    if (KY_CONTROL) console.log(`  [${layer}] ⚠ KY_PREFLIGHT_CONTROL=${KY_CONTROL} — this run is a CONTROL and must FAIL.`);
    if (KY_CONTROL === 'count') EXPECTED_KY_MTFCC[layer] = EXPECTED_KY_MTFCC[layer] - 1;
    if (KY_CONTROL === 'anchor' && KY_VINTAGE_ANCHORS[layer]?.length) KY_VINTAGE_ANCHORS[layer][0][2] = 999;

    if (layer in EXPECTED_KY_MTFCC) {
      const expected = EXPECTED_KY_MTFCC[layer];
      const anchors = KY_VINTAGE_ANCHORS[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      const seenCodes = new Set<string>();
      const anchorHits: Array<number | null> = anchors.map(() => null);

      const ringHas = (x: number, y: number, ring: number[][]): boolean => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      };
      const polyHas = (x: number, y: number, poly: number[][][]): boolean => {
        if (!ringHas(x, y, poly[0])) return false;
        for (let k = 1; k < poly.length; k++) if (ringHas(x, y, poly[k])) return false;
        return true;
      };
      type Ring = number[][];
      type GeoJsonPoly = { type: string; coordinates: Ring[] | Ring[][] };
      const geomHas = (x: number, y: number, geom: GeoJsonPoly | null | undefined): boolean => {
        if (!geom) return false;
        if (geom.type === 'Polygon') return polyHas(x, y, geom.coordinates as Ring[]);
        if (geom.type === 'MultiPolygon') return (geom.coordinates as Ring[][]).some((p) => polyHas(x, y, p));
        return false;
      };

      await streamShapefile(shpPath, dbfPath, async (geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        let districtNum: number | null = null;
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          ocdSuffixes.add(ocdDistrictSuffix(fpVal));
          seenCodes.add(fpVal);
          districtNum = parseInt(fpVal, 10);
        }
        actualCount++;
        for (let i = 0; i < anchors.length; i++) {
          if (anchorHits[i] !== null) continue;
          const [lat, lon] = anchors[i];
          if (geomHas(lon, lat, geom as GeoJsonPoly)) anchorHits[i] = districtNum;
        }
      });

      if (actualCount !== expected) {
        const err = new Error(
          `[KY MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. ⚠ This count is identical in TIGER 2022/2023/2024/2025, so a WRONG ` +
          `count here means a wrong state, a wrong layer or a truncated download — it can never ` +
          `mean a superseded plan. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[KY OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. Aborting before ` +
          `any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      // Contiguity: Kentucky numbers both chambers 001..N with no gaps and no letters. This is
      // the strongest statement the FILE can make about itself, and it is still not a vintage.
      const missing: string[] = [];
      for (let n = 1; n <= expected; n++) {
        const code = String(n).padStart(3, '0');
        if (!seenCodes.has(code)) missing.push(code);
      }
      if (missing.length) {
        const err = new Error(
          `[KY contiguity assertion] layer=${layer}: codes ${JSON.stringify(missing)} absent from ` +
          `001..${String(expected).padStart(3, '0')}. Kentucky has no subdistricts and no letter ` +
          `codes, so a gap is a damaged or filtered file. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      const anchorFailures = anchors
        .map((a, i) => ({ expected: a[2], got: anchorHits[i], label: a[3] }))
        .filter((r) => r.got !== r.expected);
      if (anchorFailures.length) {
        const err = new Error(
          `[KY vintage assertion] layer=${layer}: ` +
          anchorFailures
            .map((r) => `${r.label} resolved to district ${r.got ?? 'NONE'}, expected ${r.expected}`)
            .join('; ') +
          `. These anchors come from the Kentucky Legislative Research Commission's own published ` +
          `districts (kygisserver.ky.gov), the body that draws them. ⚠ Kentucky's record COUNT is ` +
          `identical across every TIGER vintage, so this geometric check is the only thing in this ` +
          `loader that can tell one plan from another. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] KY MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes, ` +
                  `codes contiguous 001..${String(expected).padStart(3, '0')}, ` +
                  `${anchors.length}/${anchors.length} LRC vintage anchors agree.`);
    }
  }
  if (fipsArg === '20') {
    const EXPECTED_KS_MTFCC: Record<string, number> = {
      // 🟢 THESE TWO NUMBERS ARE THE LAW, NOT A MEASUREMENT — the only slice in this program
      // where that is true. "Kansas has 40 senatorial districts and 125 representative
      // districts. Kan. Const. art. 2, § 2; K.S.A. 4-101" (No. 125,083, slip op. at 2). They
      // were ALSO measured against raw TIGER FIPS 20 on 2026-09-26, and agree.
      sldu: 40,
      sldl: 125,
    };
    // 🔴 THE COUNT CANNOT DATE THIS MAP, exactly as in Kentucky. 40/125 is true of TIGER 2022,
    // 2023, 2024 and 2025 alike, so this assertion catches a wrong state, a wrong layer or a
    // truncated download — NEVER a superseded plan. The vintage evidence is the anchors below.
    //
    // ANCHOR SHAPE: [lat, lon, district under the ENACTED 2022 plan, district under the 2012
    // plan, label]. The fourth element is not decoration — the gate ASSERTS that enough anchors
    // disagree between the two plans, so this set cannot later be swapped for one that agrees
    // with everything. See KS_MIN_DISCRIMINATING below.
    //
    // 🔴🔴 MOST CIVIC ANCHORS IN KANSAS CANNOT TELL THE TWO PLANS APART, AND THAT WAS MEASURED,
    // NOT ASSUMED. Six ordinary civic points — two in Wichita, the Capitol, the Wyandotte
    // courthouse, Overland Park and Garden City — resolve IDENTICALLY under the 2012 and 2022
    // plans in 11 of their 12 chamber/point pairs. Only the Capitol moves (Senate 18 -> 19).
    // An anchor set chosen for being recognisable is therefore a WEAK vintage test here. The
    // last two anchors in each chamber are chosen for the opposite reason: they sit where the
    // plans actually disagree, and their expected values come from KLRD's enacted plan file.
    //
    // 🟢 FIVE ANCHORS ARE CORROBORATED BY THE COURT'S OWN OPINION, which is a source that never
    // touched TIGER. No. 125,083 discusses Senate 4 (Wyandotte, retained, Black VAP 34.1%),
    // Senate 29 (Sedgwick, retained, Black 26.2%), House 32 (Wyandotte, Hispanic 57.2%), House
    // 89 (Sedgwick, Black 30.1%) and House 103 (Sedgwick, Hispanic 40.7%) by number. The
    // Wyandotte courthouse resolves to Senate 4 and House 32; Wichita City Hall to Senate 29
    // and House 103; Wichita State to House 89. ⚠ That is CORROBORATION, not the proof — the
    // court described districts, it did not publish geometry.
    const KS_VINTAGE_ANCHORS: Record<string, Array<[number, number, number, number, string]>> = {
      sldu: [
        [37.6926, -97.3383, 29, 29, 'Wichita City Hall (Sedgwick County)'],
        [39.0467, -95.6786, 19, 18, 'Kansas State Capitol, Topeka (Shawnee County)'],
        [39.1129, -94.6269, 4, 4, 'Wyandotte County Courthouse, Kansas City'],
        [37.967, -100.8753, 39, 39, 'Garden City City Hall'],
        [37.7528, -97.5493, 26, 27, 'Sedgwick County — 2012 SD-27, 2022 SD-26'],
        [39.2196, -95.3695, 18, 2, 'Jefferson County — 2012 SD-2, 2022 SD-18'],
      ],
      sldl: [
        [37.6926, -97.3383, 103, 103, 'Wichita City Hall (Sedgwick County)'],
        [37.7157, -97.2966, 89, 89, 'Wichita State University'],
        [39.1129, -94.6269, 32, 32, 'Wyandotte County Courthouse, Kansas City'],
        [38.9748, -94.6837, 22, 22, 'Overland Park City Hall'],
        [37.967, -100.8753, 123, 123, 'Garden City City Hall'],
        [39.0188, -94.8436, 117, 39, 'Johnson County — 2012 HD-39, 2022 HD-117'],
        [38.5114, -96.6499, 13, 68, 'Chase County — 2012 HD-68, 2022 HD-13'],
      ],
    };
    // ⚠ Every coordinate above was rounded to 4 dp FIRST and re-resolved against the enacted
    // plan afterwards, so the value in this file is exactly the value that was tested. Resolving
    // at full precision and rounding afterwards can move a point across a boundary and bake in
    // an anchor that does not hold. Civic coordinates come from the Census address geocoder;
    // the last two in each chamber are TIGER 2020 internal points, and their counties were read
    // from production rather than inferred from the name.
    const KS_MIN_DISCRIMINATING = 2;
    // Controls, so every half of this gate can be WATCHED FAILING rather than trusted:
    //   KS_PREFLIGHT_CONTROL=count   perturbs the expected record count -> MTFCC assertion fires
    //   KS_PREFLIGHT_CONTROL=anchor  perturbs one anchor's expected district -> VINTAGE fires
    //   KS_PREFLIGHT_CONTROL=weak    drops the discriminating anchors -> DISCRIMINATION fires
    // 🟢 AND KANSAS HAS THE CONTROL KENTUCKY COULD NOT HAVE, needing no flag at all:
    //   --vintage 2020  (carries the 2012 court-drawn plan) -> the discriminating anchors name
    //   the wrong plan and the vintage assertion aborts. Kentucky's 2022 file carries the SAME
    //   plan, so it had to synthesise its control; Kansas has a real older map to be wrong about.
    const KS_CONTROL = process.env.KS_PREFLIGHT_CONTROL ?? '';
    if (KS_CONTROL) console.log(`  [${layer}] ⚠ KS_PREFLIGHT_CONTROL=${KS_CONTROL} — this run is a CONTROL and must FAIL.`);
    if (KS_CONTROL === 'count') EXPECTED_KS_MTFCC[layer] = EXPECTED_KS_MTFCC[layer] - 1;
    if (KS_CONTROL === 'anchor' && KS_VINTAGE_ANCHORS[layer]?.length) KS_VINTAGE_ANCHORS[layer][0][2] = 999;
    if (KS_CONTROL === 'weak' && KS_VINTAGE_ANCHORS[layer]?.length) {
      KS_VINTAGE_ANCHORS[layer] = KS_VINTAGE_ANCHORS[layer].filter((a) => a[2] === a[3]);
    }

    if (layer in EXPECTED_KS_MTFCC) {
      const expected = EXPECTED_KS_MTFCC[layer];
      const anchors = KS_VINTAGE_ANCHORS[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      const seenCodes = new Set<string>();
      const anchorHits: Array<number | null> = anchors.map(() => null);

      const ringHas = (x: number, y: number, ring: number[][]): boolean => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      };
      const polyHas = (x: number, y: number, poly: number[][][]): boolean => {
        if (!ringHas(x, y, poly[0])) return false;
        for (let k = 1; k < poly.length; k++) if (ringHas(x, y, poly[k])) return false;
        return true;
      };
      type Ring = number[][];
      type GeoJsonPoly = { type: string; coordinates: Ring[] | Ring[][] };
      const geomHas = (x: number, y: number, geom: GeoJsonPoly | null | undefined): boolean => {
        if (!geom) return false;
        if (geom.type === 'Polygon') return polyHas(x, y, geom.coordinates as Ring[]);
        if (geom.type === 'MultiPolygon') return (geom.coordinates as Ring[][]).some((p) => polyHas(x, y, p));
        return false;
      };

      // 🔴 THE ANCHOR SET MUST BE ABLE TO TELL THE PLANS APART. This runs BEFORE the file is
      // read, because it is a statement about this source file, not about the download. It is
      // the assertion that stops a later editor from "tidying" the odd-looking last two anchors
      // into recognisable civic landmarks and silently leaving Kansas with a gate that agrees
      // with the 2012 map.
      const discriminating = anchors.filter((a) => a[2] !== a[3]).length;
      if (discriminating < KS_MIN_DISCRIMINATING) {
        const err = new Error(
          `[KS anchor discrimination assertion] layer=${layer}: only ${discriminating} of ` +
          `${anchors.length} anchors distinguish the 2022 enacted plan from the 2012 plan, ` +
          `expected at least ${KS_MIN_DISCRIMINATING}. ⚠ Most civic points in Kansas resolve ` +
          `IDENTICALLY under both plans — the 2012 map still agrees 87.5% (Senate) and 89.6% ` +
          `(House) — so an anchor set with too few disagreements cannot date the map at all. ` +
          `Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      await streamShapefile(shpPath, dbfPath, async (geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        let districtNum: number | null = null;
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          ocdSuffixes.add(ocdDistrictSuffix(fpVal));
          seenCodes.add(fpVal);
          districtNum = parseInt(fpVal, 10);
        }
        actualCount++;
        for (let i = 0; i < anchors.length; i++) {
          if (anchorHits[i] !== null) continue;
          const [lat, lon] = anchors[i];
          if (geomHas(lon, lat, geom as GeoJsonPoly)) anchorHits[i] = districtNum;
        }
      });

      if (actualCount !== expected) {
        const err = new Error(
          `[KS MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. ⚠ This count is fixed by Kan. Const. art. 2 § 2 and K.S.A. 4-101 ` +
          `AND is identical in TIGER 2022/2023/2024/2025, so a WRONG count here means a wrong ` +
          `state, a wrong layer or a truncated download — it can never mean a superseded plan. ` +
          `Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[KS OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. Aborting before ` +
          `any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      // Contiguity: Kansas numbers both chambers 001..N with no gaps and no letters. This is
      // the strongest statement the FILE can make about itself, and it is still not a vintage.
      const missing: string[] = [];
      for (let n = 1; n <= expected; n++) {
        const code = String(n).padStart(3, '0');
        if (!seenCodes.has(code)) missing.push(code);
      }
      if (missing.length) {
        const err = new Error(
          `[KS contiguity assertion] layer=${layer}: codes ${JSON.stringify(missing)} absent from ` +
          `001..${String(expected).padStart(3, '0')}. Kansas has no subdistricts and no letter ` +
          `codes, so a gap is a damaged or filtered file. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      const anchorFailures = anchors
        .map((a, i) => ({ expected: a[2], prior: a[3], got: anchorHits[i], label: a[4] }))
        .filter((r) => r.got !== r.expected);
      if (anchorFailures.length) {
        // If the failures ARE the 2012 plan, say so by name — that is the --vintage 2020 case,
        // and naming it stops the next reader diagnosing a download fault.
        // 🔴🔴 THIS BRANCH FIRED WRONGLY TWICE BEFORE IT WAS RIGHT, AND BOTH WRONG VERSIONS
        // LOOKED SUFFICIENT. "every failure landed on its prior value" is vacuously true for a
        // NON-discriminating anchor, whose prior IS its expected — so the anchor tamper, which
        // perturbs Wichita City Hall, was diagnosed as "this file is the OLD MAP". Adding "and
        // some failure has expected !== prior" did not help either: the tamper sets expected to
        // 999, which satisfies exactly that. ▶ THE HONEST TEST IS NOT ABOUT VALUES, IT IS ABOUT
        // WHICH ANCHORS FAILED. An old file makes EVERY discriminating anchor fail, and each one
        // lands on its 2012 value; a tampered expectation makes ONE arbitrary anchor fail while
        // the discriminating ones still pass. A gate that aborts for the wrong reason sends the
        // next reader to check --vintage when the fault is in this source file.
        const failedLabels = new Set(anchorFailures.map((r) => r.label));
        const allPrior =
          anchorFailures.every((r) => r.got === r.prior) &&
          anchors.filter((a) => a[2] !== a[3]).every((a) => failedLabels.has(a[4]));
        const err = new Error(
          `[KS vintage assertion] layer=${layer}: ` +
          anchorFailures
            .map((r) => `${r.label} resolved to district ${r.got ?? 'NONE'}, expected ${r.expected}`)
            .join('; ') +
          `. These anchors' expected values come from the ENACTED PLAN FILES published by the ` +
          `Kansas Legislative Research Department — the Senate map "Liberty 3" and the House map ` +
          `"Free State 3F" of Sub. SB 563, the names the Kansas Supreme Court itself uses. ` +
          (allPrior
            ? `🔴 EVERY failure matches the 2012 court-drawn plan exactly — this file is the OLD ` +
              `MAP, not a damaged download. Check --vintage. `
            : ``) +
          `⚠ Kansas's record COUNT is identical across every TIGER vintage, so this geometric ` +
          `check is the only thing in this loader that can tell one plan from another. Aborting ` +
          `before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] KS MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes, ` +
                  `codes contiguous 001..${String(expected).padStart(3, '0')}, ` +
                  `${anchors.length}/${anchors.length} enacted-plan anchors agree ` +
                  `(${discriminating} of them distinguish the 2012 plan).`);
    }
  }

  // ── SD pre-flight (Knight slice 15 — Aberdeen / Brown County) ──────────────
  // Counts MEASURED against raw TIGER 2024 FIPS 46 on 2026-09-28 by parsing the .dbf inside
  // each zip directly:
  //   sldu  35 records, 0 'ZZZ', LSY=2024, MTFCC G5210, SLDUST '001'..'035', NO letters
  //   sldl  37 records, 0 'ZZZ', LSY=2024, MTFCC G5220, '026'/'028' ABSENT, 26A/26B/28A/28B present
  // 🔴🔴 THE POLYGON COUNT IS NOT THE SEAT COUNT, AND A COUNT OF 70 PASSES ON BOTH A RIGHT AND A
  // WRONG STRUCTURE. 33 whole districts at two representatives each (66) plus 26A/26B/28A/28B at
  // one each (4) is 70 — and so is a flat 35x2. The seat total can NEVER discriminate, so the
  // polygon count is the measurement and the seat arithmetic is asserted separately below, the
  // same separation ND uses, so the two can never be read as the same number.
  // 🔴 '026' AND '028' MUST BE ABSENT FROM THE HOUSE FILE. TIGER files those two districts only
  // as their subdistricts while the Senate keeps both whole. Their PRESENCE would mean a file
  // this program has never measured, so it is asserted as an absence — Kansas's contiguity check
  // would fail correctly here and is deliberately NOT copied.
  // 🔴 NOTHING IN THE FILE DATES THE MAP. TIGER 2020/2022/2024/2025 are all 37/35 with the
  // IDENTICAL code set, and TIGER 2020 carries the SUPERSEDED 2010 plan. The vintage evidence is
  // the anchors below, taken from the SD Legislature's own layer, which publishes both plans.
  if (fipsArg === '46') {
    const EXPECTED_SD_MTFCC: Record<string, number> = {
      sldu: 35,   // 35 SD Senate districts — 2021 Adopted Map — measured 2026-09-28
      sldl: 37,   // 37 SD House polygons carrying 70 seats, same plan — measured 2026-09-28
    };
    // The only subdistricts South Dakota has. Districts 26 and 28 split; nothing else does.
    const SD_EXPECTED_SUBDISTRICTS = ['26A', '26B', '28A', '28B'];
    // The parents of those subdistricts, which must NOT appear as whole House polygons.
    const SD_ABSENT_HOUSE_CODES = ['026', '028'];
    const SD_HOUSE_SEATS = 70;
    //
    // ANCHOR SHAPE: [lat, lon, code under the 2021 ADOPTED plan, code under the 2010 plan, label].
    // 🔴 THE CODE IS A STRING, NOT A NUMBER, AND THAT IS THE WHOLE POINT. Kansas's equivalent
    // block resolves anchors with `parseInt(fpVal, 10)`, which turns '26A' into 26 and would
    // silently pass a House anchor that landed in the wrong half of a split district. Every
    // comparison here runs on ocdDistrictSuffix(), which keeps the letter.
    //
    // 🔴🔴 EVERY RECOGNISABLE CIVIC POINT IN SOUTH DAKOTA FAILS TO DATE THE MAP, AND THAT WAS
    // MEASURED, NOT ASSUMED. Aberdeen City Hall, the Brown County Courthouse, the State Capitol,
    // Sioux Falls City Hall and Rapid City City Hall resolve IDENTICALLY under the 2010 and 2021
    // plans in every chamber — 0 of 10 pairs discriminate. This reproduces Kansas exactly. The
    // seven discriminating anchors are chosen for the opposite reason: they sit at the internal
    // points of the seven districts that actually moved, and their expected values come from the
    // Legislature's own adopted layer.
    // ⚠ Sioux Falls City Hall resolves to 15 under BOTH plans while District 15's own internal
    // point moved from 9 to 15 — the same district number, two points, opposite verdicts. An
    // anchor is a POINT, never a district.
    const SD_VINTAGE_ANCHORS: Record<string, Array<[number, number, string, string, string]>> = {
      sldu: [
        [45.4639, -98.4865, '3', '3', 'Aberdeen City Hall (Brown County) — this slice’s subject'],
        [44.3662, -100.3464, '24', '24', 'South Dakota State Capitol, Pierre'],
        [43.5474, -96.7287, '15', '15', 'Sioux Falls City Hall'],
        [44.0832, -103.2263, '32', '32', 'Rapid City City Hall'],
        [43.477, -100.7459, '26', '26', 'House 26A internal point — WHOLE district 26 in the Senate'],
        [45.2925, -101.5252, '28', '28', 'House 28A internal point — WHOLE district 28 in the Senate'],
        [43.5656, -96.5592, '2', '25', 'Minnehaha County — 2010 SD-25, 2021 SD-2'],
        [44.2321, -97.2407, '8', '22', 'Kingsbury County — 2010 SD-22, 2021 SD-8'],
        [43.5706, -96.7405, '15', '9', 'Sioux Falls — 2010 SD-9, 2021 SD-15'],
        [43.9454, -98.2564, '20', '8', 'Sanborn County — 2010 SD-8, 2021 SD-20'],
        [44.7123, -98.2916, '22', '2', 'Spink County — 2010 SD-2, 2021 SD-22'],
        [43.8721, -96.7535, '25', '8', 'Minnehaha County — 2010 SD-8, 2021 SD-25'],
        [44.0734, -103.2983, '34', '33', 'Rapid City — 2010 SD-33, 2021 SD-34'],
      ],
      sldl: [
        [45.4639, -98.4865, '3', '3', 'Aberdeen City Hall (Brown County) — this slice’s subject'],
        [44.3662, -100.3464, '24', '24', 'South Dakota State Capitol, Pierre'],
        [43.5474, -96.7287, '15', '15', 'Sioux Falls City Hall'],
        [44.0832, -103.2263, '32', '32', 'Rapid City City Hall'],
        [43.477, -100.7459, '26A', '26A', 'House subdistrict 26A internal point — LETTERED in the House'],
        [43.9091, -99.6531, '26B', '26B', 'House subdistrict 26B internal point'],
        [45.2925, -101.5252, '28A', '28A', 'House subdistrict 28A internal point'],
        [45.3787, -103.3479, '28B', '28B', 'House subdistrict 28B internal point'],
        [43.5656, -96.5592, '2', '25', 'Minnehaha County — 2010 HD-25, 2021 HD-2'],
        [44.2321, -97.2407, '8', '22', 'Kingsbury County — 2010 HD-22, 2021 HD-8'],
        [43.5706, -96.7405, '15', '9', 'Sioux Falls — 2010 HD-9, 2021 HD-15'],
        [43.9454, -98.2564, '20', '8', 'Sanborn County — 2010 HD-8, 2021 HD-20'],
        [44.7123, -98.2916, '22', '2', 'Spink County — 2010 HD-2, 2021 HD-22'],
        [43.8721, -96.7535, '25', '8', 'Minnehaha County — 2010 HD-8, 2021 HD-25'],
        [44.0734, -103.2983, '34', '33', 'Rapid City — 2010 HD-33, 2021 HD-34'],
      ],
    };
    // ⚠ Every coordinate above was rounded to 4 dp FIRST and re-resolved against BOTH authority
    // layers afterwards, so the value in this file is exactly the value that was tested — the
    // KS-1 rule. Civic coordinates come from the Census address geocoder; the rest are TIGER
    // 2024 internal points.
    const SD_MIN_DISCRIMINATING = 4;
    // Controls, so every half of this gate can be WATCHED FAILING rather than trusted:
    //   SD_PREFLIGHT_CONTROL=count   perturbs the expected record count -> MTFCC assertion fires
    //   SD_PREFLIGHT_CONTROL=anchor  perturbs one anchor's expected code -> VINTAGE fires
    //   SD_PREFLIGHT_CONTROL=weak    drops the discriminating anchors  -> DISCRIMINATION fires
    //   SD_PREFLIGHT_CONTROL=absent  drops the '026'/'028' absence list -> nothing should change
    // 🟢 AND SOUTH DAKOTA HAS THE CONTROL KENTUCKY COULD NOT HAVE, needing no flag at all:
    //   --vintage 2020  (carries the 2010 plan) -> the discriminating anchors name the wrong
    //   plan and the vintage assertion aborts. The structure is byte-identical between the two
    //   vintages, so this control tests ONLY the geometry, which is the thing in doubt.
    const SD_CONTROL = process.env.SD_PREFLIGHT_CONTROL ?? '';
    if (SD_CONTROL) console.log(`  [${layer}] ⚠ SD_PREFLIGHT_CONTROL=${SD_CONTROL} — this run is a CONTROL and must FAIL.`);
    if (SD_CONTROL === 'count') EXPECTED_SD_MTFCC[layer] = EXPECTED_SD_MTFCC[layer] - 1;
    if (SD_CONTROL === 'anchor' && SD_VINTAGE_ANCHORS[layer]?.length) SD_VINTAGE_ANCHORS[layer][0][2] = '999';
    if (SD_CONTROL === 'weak' && SD_VINTAGE_ANCHORS[layer]?.length) {
      SD_VINTAGE_ANCHORS[layer] = SD_VINTAGE_ANCHORS[layer].filter((a) => a[2] === a[3]);
    }
    if (SD_CONTROL === 'absent') SD_ABSENT_HOUSE_CODES.length = 0;

    if (layer in EXPECTED_SD_MTFCC) {
      const expected = EXPECTED_SD_MTFCC[layer];
      const anchors = SD_VINTAGE_ANCHORS[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      const seenCodes = new Set<string>();
      const anchorHits: Array<string | null> = anchors.map(() => null);

      const ringHas = (x: number, y: number, ring: number[][]): boolean => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      };
      const polyHas = (x: number, y: number, poly: number[][][]): boolean => {
        if (!ringHas(x, y, poly[0])) return false;
        for (let k = 1; k < poly.length; k++) if (ringHas(x, y, poly[k])) return false;
        return true;
      };
      type Ring = number[][];
      type GeoJsonPoly = { type: string; coordinates: Ring[] | Ring[][] };
      const geomHas = (x: number, y: number, geom: GeoJsonPoly | null | undefined): boolean => {
        if (!geom) return false;
        if (geom.type === 'Polygon') return polyHas(x, y, geom.coordinates as Ring[]);
        if (geom.type === 'MultiPolygon') return (geom.coordinates as Ring[][]).some((p) => polyHas(x, y, p));
        return false;
      };

      // 🔴 THE ANCHOR SET MUST BE ABLE TO TELL THE PLANS APART. Runs BEFORE the file is read,
      // because it is a statement about this source file rather than about the download. It is
      // what stops a later editor from "tidying" the odd-looking internal-point anchors into
      // recognisable civic landmarks and leaving South Dakota with a gate that agrees with the
      // 2010 map — which, measured, every civic landmark in the state does.
      const discriminating = anchors.filter((a) => a[2] !== a[3]).length;
      if (discriminating < SD_MIN_DISCRIMINATING) {
        const err = new Error(
          `[SD anchor discrimination assertion] layer=${layer}: only ${discriminating} of ` +
          `${anchors.length} anchors distinguish the 2021 adopted plan from the 2010 plan, ` +
          `expected at least ${SD_MIN_DISCRIMINATING}. ⚠ Every recognisable civic point in South ` +
          `Dakota resolves IDENTICALLY under both plans — the 2010 map still agrees 80.0% ` +
          `(Senate) and 81.1% (House) — so an anchor set with too few disagreements cannot date ` +
          `the map at all. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      await streamShapefile(shpPath, dbfPath, async (geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        let code: string | null = null;
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          // 🔴 Never parseInt this. '26A' -> 26 collapses the two halves of a split district.
          code = ocdDistrictSuffix(fpVal);
          ocdSuffixes.add(code);
          seenCodes.add(fpVal);
        }
        actualCount++;
        for (let i = 0; i < anchors.length; i++) {
          if (anchorHits[i] !== null) continue;
          const [lat, lon] = anchors[i];
          if (geomHas(lon, lat, geom as GeoJsonPoly)) anchorHits[i] = code;
        }
      });

      if (actualCount !== expected) {
        const err = new Error(
          `[SD MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. ⚠ 37/35 is identical in TIGER 2020/2022/2024/2025, so a WRONG ` +
          `count here means a wrong state, a wrong layer or a truncated download — it can never ` +
          `mean a superseded plan. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[SD OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. South Dakota's ` +
          `House subdistricts 26A/26B/28A/28B carry a letter, so this is the MN '08A' / MD '1A' ` +
          `collapse — parseInt('26A') is 26. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      const lettered = [...ocdSuffixes].filter((s) => /[A-Z]$/.test(s)).sort();
      const expectedLettered = layer === 'sldl' ? SD_EXPECTED_SUBDISTRICTS : [];
      if (lettered.join(',') !== expectedLettered.join(',')) {
        const err = new Error(
          `[SD subdistrict assertion] layer=${layer}: subdistricts ${JSON.stringify(lettered)}, ` +
          `expected ${JSON.stringify(expectedLettered)}. Districts 26 and 28 are the only ones ` +
          `South Dakota splits, and the SENATE splits neither. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (layer === 'sldl') {
        // 🔴 ASSERTED AS AN ABSENCE. TIGER files 26 and 28 only as subdistricts in the House, so
        // a whole '026' or '028' polygon means a file this program has never measured.
        const present = SD_ABSENT_HOUSE_CODES.filter((c) => seenCodes.has(c));
        if (present.length) {
          const err = new Error(
            `[SD absent-parent assertion] layer=sldl: whole House polygons ${JSON.stringify(present)} ` +
            `are PRESENT. TIGER files districts 26 and 28 only as their subdistricts in the House ` +
            `— the Senate keeps them whole — so this file is not the one measured on 2026-09-28. ` +
            `Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
        // 🔴 The seat arithmetic, asserted apart from the polygon count so the two can never be
        // read as the same number: 33 dual-member districts + 4 single-member subdistricts = 70.
        const wholeDistricts = expected - SD_EXPECTED_SUBDISTRICTS.length;
        const seats = wholeDistricts * 2 + SD_EXPECTED_SUBDISTRICTS.length;
        if (seats !== SD_HOUSE_SEATS) {
          const err = new Error(
            `[SD seat assertion] ${wholeDistricts} dual-member districts + ` +
            `${SD_EXPECTED_SUBDISTRICTS.length} single-member subdistricts = ${seats} House seats, ` +
            `expected ${SD_HOUSE_SEATS}. Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
      }
      const anchorFailures = anchors
        .map((a, i) => ({ expected: a[2], prior: a[3], got: anchorHits[i], label: a[4] }))
        .filter((r) => r.got !== r.expected);
      if (anchorFailures.length) {
        // 🔴🔴 NAME THE CONDITION ACTUALLY FOUND, AND THIS BRANCH FIRED WRONGLY ONCE BEFORE IT
        // WAS RIGHT — the same way Kansas's did, twice. The first version asked "did every
        // failure land on its prior value, and was at least one failure discriminating?", which
        // the SD_PREFLIGHT_CONTROL=anchor tamper satisfies trivially: perturbing Aberdeen City
        // Hall's expected value from '3' to '999' MAKES it look discriminating (999 !== 3) while
        // it lands on '3', its prior. A corrupted anchor table was therefore diagnosed as "THIS
        // FILE IS THE SUPERSEDED 2010 PLAN". It is not; it is the right file and a wrong table.
        // ▶ The correct test is a statement about the WHOLE discriminating set: this file is the
        // 2010 plan only if EVERY anchor that distinguishes the plans failed onto its 2010 value.
        // One failure out of seven cannot be a different map — six anchors still name the
        // adopted one.
        const allOnPrior = anchorFailures.every((r) => r.got === r.prior);
        const discriminatingAnchors = anchors.filter((a) => a[2] !== a[3]);
        const failedDiscriminating = anchorFailures.filter((r) => r.expected !== r.prior);
        const isPriorPlan = allOnPrior
          && discriminatingAnchors.length > 0
          && failedDiscriminating.length === discriminatingAnchors.length;
        const diagnosis = isPriorPlan
          ? `⚠ ALL ${discriminatingAnchors.length} discriminating anchors failed onto their 2010 ` +
            `value — THIS FILE IS THE SUPERSEDED 2010 PLAN, not a damaged download. TIGER 2020 ` +
            `carries it.`
          : `⚠ Only ${failedDiscriminating.length} of ${discriminatingAnchors.length} discriminating ` +
            `anchors failed, so this is NOT simply the 2010 plan — suspect a wrong state, a wrong ` +
            `layer, a moved anchor, or an edited anchor table.`;
        const err = new Error(
          `[SD vintage assertion] layer=${layer}: ${anchorFailures.length} of ${anchors.length} ` +
          `anchors disagree with the 2021 Adopted Map: ` +
          anchorFailures.map((r) => `${r.label} expected ${r.expected}, got ${r.got ?? 'NONE'} (2010: ${r.prior})`).join('; ') +
          `. ${diagnosis} These anchors come from the South Dakota Legislature's own published ` +
          `layer (sdlegislature.gov/redistrictingFeatureLayer.geojson). Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] SD MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes, ` +
                  `subdistricts ${JSON.stringify(lettered)}, ` +
                  (layer === 'sldl' ? `'026'/'028' absent as required, seat arithmetic 33x2 + 4 = ${SD_HOUSE_SEATS} holds, ` : '') +
                  `${anchors.length}/${anchors.length} adopted-plan anchors agree ` +
                  `(${discriminating} of them distinguish the 2010 plan).`);
    }
  }

  // ── MO pre-flight (St. Louis deep seed — wave 1) ───────────────────────────
  // Counts MEASURED against raw TIGER 2024 FIPS 29 on 2026-09-28 by parsing the .dbf inside each
  // zip directly:
  //   sldu  34 records, 0 'ZZZ', LSY=2024, MTFCC G5210, SLDUST '001'..'034', no letters
  //   sldl 163 records, 0 'ZZZ', LSY=2024, MTFCC G5220, SLDLST '001'..'163', no letters
  // Missouri is single-member in both chambers, so 34 and 163 are seat counts as well as polygon
  // counts. Nothing splits, so no subdistrict handling is needed — the SD/ND lettered-code path
  // is deliberately NOT copied.
  // 🔴🔴 NOTHING IN THE FILE DATES THE MAP, AND MISSOURI IS THE WORST CASE THIS PROGRAM HAS MET
  // FOR THE SENATE. TIGER 2020 carries the SUPERSEDED 2011 plan (LSY=2018) at the IDENTICAL
  // counts, 163 and 34. Worse, the plans barely differ where anyone would think to look:
  // resolving each 2024 Senate polygon's own internal point against the 2011 file puts 32 OF 34
  // ON THE SAME NUMBER. Kansas City City Hall, Springfield City Hall, Jefferson City and
  // St. Louis City Hall ALL resolve identically under both plans in the Senate, and all but two
  // do in the House as well.
  // ▶ So the anchors below are chosen for DISAGREEMENT, not for recognisability, and five of six
  // per layer distinguish the plans. Four of each set are bare coordinates in the St. Louis
  // metro, because that is where the two plans actually differ. 🔴 DO NOT "TIDY" THEM INTO CIVIC
  // LANDMARKS — measured, the landmarks agree with the 2011 map and would leave Missouri with a
  // gate that cannot tell one plan from the other. This is the South Dakota failure, and the
  // discrimination assertion below exists to stop it.
  // ⚠ Every coordinate was rounded to 4 dp FIRST and re-resolved against BOTH vintages
  // afterwards, so the value in this file is exactly the value that was tested — the KS-1 rule.
  // Civic coordinates come from the Census address geocoder. 🔴 A HAND-TYPED COORDINATE IS NOT
  // GOOD ENOUGH HERE: a first pass typed Kansas City City Hall ~30 m off, landed across the
  // HD-23/24 line, and read '024' — which is ALSO the 2011 plan's answer for that spot. It looked
  // exactly like a vintage failure and was a typing failure. Geocode every anchor.
  if (fipsArg === '29') {
    const EXPECTED_MO_MTFCC: Record<string, number> = {
      sldu: 34,    // 34 MO Senate districts, single-member — 2022 plan — measured 2026-09-28
      sldl: 163,   // 163 MO House districts, single-member — 2022 plan — measured 2026-09-28
    };
    // [lat, lon, expected code under the 2022 plan, code under the 2011 plan, label]
    // 🔴 THESE ARE OCD SUFFIXES, NOT TIGER CODES — ocdDistrictSuffix() STRIPS LEADING ZEROS, so
    // the value compared is '4', never '004'. Writing the zero-padded form here fails all six
    // anchors at once and the gate then reports "an edited anchor table", which is exactly what
    // it was. That is how this table was caught on its first run; do not pad them back.
    let MO_VINTAGE_ANCHORS: Record<string, Array<[number, number, string, string, string]>> = {
      sldl: [
        [38.6497, -90.3384, '99', '87', 'Clayton, 41 S Central Ave — St. Louis County seat'],
        [39.0998, -94.5783, '23', '24', 'Kansas City City Hall, 414 E 12th St'],
        [38.4500, -90.5400, '97', '112', 'south St. Louis County'],
        [38.4800, -90.6200, '88', '110', 'south-west St. Louis County'],
        [38.5000, -90.3100, '93', '94', 'Lemay / south St. Louis County'],
        [38.6274, -90.1984, '78', '78', 'St. Louis City Hall, 1200 Market St — identity only'],
      ],
      sldu: [
        [38.6497, -90.3384, '4', '14', 'Clayton, 41 S Central Ave — St. Louis County seat'],
        [38.4600, -90.4100, '24', '15', 'south St. Louis County'],
        [38.5100, -90.6100, '15', '26', 'south-west St. Louis County'],
        [38.6900, -90.6200, '2', '23', 'west St. Louis County'],
        [38.6500, -90.2700, '5', '4', 'north-east St. Louis County'],
        [38.6274, -90.1984, '5', '5', 'St. Louis City Hall, 1200 Market St — identity only'],
      ],
    };
    const MO_MIN_DISCRIMINATING = 4;
    // Controls, so every half of this gate can be WATCHED FAILING rather than trusted:
    //   MO_PREFLIGHT_CONTROL=count   perturbs the expected record count -> MTFCC assertion fires
    //   MO_PREFLIGHT_CONTROL=anchor  perturbs one anchor's expected code -> VINTAGE fires
    //   MO_PREFLIGHT_CONTROL=weak    drops the discriminating anchors  -> DISCRIMINATION fires
    // 🟢 AND MISSOURI HAS THE CONTROL SOUTH DAKOTA HAS, needing no flag at all:
    //   --vintage 2020  (carries the 2011 plan) -> the discriminating anchors name the wrong plan
    //   and the vintage assertion aborts. The COUNTS are identical between the two vintages, so
    //   that control tests ONLY the geometry, which is the thing in doubt.
    const MO_CONTROL = process.env.MO_PREFLIGHT_CONTROL ?? '';
    if (MO_CONTROL) console.log(`  [${layer}] ⚠ MO_PREFLIGHT_CONTROL=${MO_CONTROL} — this run is a CONTROL and must FAIL.`);
    if (MO_CONTROL === 'count') EXPECTED_MO_MTFCC[layer] = EXPECTED_MO_MTFCC[layer] - 1;
    if (MO_CONTROL === 'anchor' && MO_VINTAGE_ANCHORS[layer]?.length) MO_VINTAGE_ANCHORS[layer][0][2] = '999';
    if (MO_CONTROL === 'weak' && MO_VINTAGE_ANCHORS[layer]?.length) {
      MO_VINTAGE_ANCHORS[layer] = MO_VINTAGE_ANCHORS[layer].filter((a) => a[2] === a[3]);
    }

    if (layer in EXPECTED_MO_MTFCC) {
      const expected = EXPECTED_MO_MTFCC[layer];
      const anchors = MO_VINTAGE_ANCHORS[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      const seenCodes = new Set<string>();
      const anchorHits: Array<string | null> = anchors.map(() => null);

      const ringHas = (x: number, y: number, ring: number[][]): boolean => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      };
      const polyHas = (x: number, y: number, poly: number[][][]): boolean => {
        if (!ringHas(x, y, poly[0])) return false;
        for (let k = 1; k < poly.length; k++) if (ringHas(x, y, poly[k])) return false;
        return true;
      };
      type Ring = number[][];
      type GeoJsonPoly = { type: string; coordinates: Ring[] | Ring[][] };
      const geomHas = (x: number, y: number, geom: GeoJsonPoly | null | undefined): boolean => {
        if (!geom) return false;
        if (geom.type === 'Polygon') return polyHas(x, y, geom.coordinates as Ring[]);
        if (geom.type === 'MultiPolygon') return (geom.coordinates as Ring[][]).some((p) => polyHas(x, y, p));
        return false;
      };

      // 🔴 THE ANCHOR SET MUST BE ABLE TO TELL THE PLANS APART. Runs BEFORE the file is read,
      // because it is a statement about this source file rather than about the download. It is
      // what stops a later editor from replacing the bare St. Louis coordinates with tidier civic
      // landmarks and leaving Missouri with a gate that agrees with the 2011 map — which,
      // measured, every recognisable landmark in the state does for the Senate.
      const discriminating = anchors.filter((a) => a[2] !== a[3]).length;
      if (discriminating < MO_MIN_DISCRIMINATING) {
        const err = new Error(
          `[MO anchor discrimination assertion] layer=${layer}: only ${discriminating} of ` +
          `${anchors.length} anchors distinguish the 2022 adopted plan from the 2011 plan, ` +
          `expected at least ${MO_MIN_DISCRIMINATING}. ⚠ Missouri's Senate map barely moved — 32 ` +
          `of 34 district internal points resolve to the SAME number under both plans, and every ` +
          `recognisable civic landmark in the state agrees — so an anchor set with too few ` +
          `disagreements cannot date the map at all. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      await streamShapefile(shpPath, dbfPath, async (geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        let code: string | null = null;
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          code = ocdDistrictSuffix(fpVal);
          ocdSuffixes.add(code);
          seenCodes.add(fpVal);
        }
        actualCount++;
        for (let i = 0; i < anchors.length; i++) {
          if (anchorHits[i] !== null) continue;
          const [lat, lon] = anchors[i];
          if (geomHas(lon, lat, geom as GeoJsonPoly)) anchorHits[i] = code;
        }
      });

      if (actualCount !== expected) {
        const err = new Error(
          `[MO MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. ⚠ 163/34 is identical in TIGER 2020 and 2024, so a WRONG count ` +
          `here means a wrong state, a wrong layer or a truncated download — it can never mean a ` +
          `superseded plan. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      // Codes must be contiguous 001..NNN with no gaps, no duplicates and no letters. Missouri
      // splits nothing, so any lettered code means a file this slice has never measured.
      const lettered = [...seenCodes].filter((c) => /[^0-9]/.test(c)).sort();
      const expectedCodes = Array.from({ length: expected }, (_, i) => String(i + 1).padStart(3, '0'));
      const missingCodes = expectedCodes.filter((c) => !seenCodes.has(c));
      if (lettered.length || missingCodes.length || seenCodes.size !== expected) {
        const err = new Error(
          `[MO code-set assertion] layer=${layer}: expected exactly ${expected} distinct numeric ` +
          `codes '001'..'${String(expected).padStart(3, '0')}', got ${seenCodes.size} distinct` +
          (missingCodes.length ? `, missing ${JSON.stringify(missingCodes.slice(0, 10))}` : ``) +
          (lettered.length ? `, and UNEXPECTED lettered codes ${JSON.stringify(lettered)} — ` +
            `Missouri is single-member in both chambers and splits no district, so a lettered ` +
            `code means a wrong state or a wrong vintage` : ``) +
          `. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      const anchorFailures = anchors
        .map((a, i) => ({ expected: a[2], prior: a[3], got: anchorHits[i], label: a[4] }))
        .filter((r) => r.got !== r.expected);
      if (anchorFailures.length) {
        // 🔴 NAME THE CONDITION ACTUALLY FOUND. This file is the 2011 plan only if EVERY anchor
        // that distinguishes the plans failed onto its 2011 value. One failure out of six cannot
        // be a different map — five anchors still name the adopted one. The SD block records why
        // the looser test is wrong: an `anchor` tamper satisfies it trivially.
        const allOnPrior = anchorFailures.every((r) => r.got === r.prior);
        const discriminatingAnchors = anchors.filter((a) => a[2] !== a[3]);
        const failedDiscriminating = anchorFailures.filter((r) => r.expected !== r.prior);
        const isPriorPlan = allOnPrior
          && discriminatingAnchors.length > 0
          && failedDiscriminating.length === discriminatingAnchors.length;
        const diagnosis = isPriorPlan
          ? `⚠ ALL ${discriminatingAnchors.length} discriminating anchors failed onto their 2011 ` +
            `value — THIS FILE IS THE SUPERSEDED 2011 PLAN, not a damaged download. TIGER 2020 ` +
            `carries it at the same 163/34 counts.`
          : (failedDiscriminating.length === discriminatingAnchors.length
              ? `⚠ All ${discriminatingAnchors.length} discriminating anchors failed but NOT onto ` +
                `their 2011 values, so this is NOT the 2011 plan — suspect a wrong state, a wrong ` +
                `layer, or an edited anchor table. If every 'got' differs from its 'expected' only ` +
                `by leading zeros, the table was zero-padded: these are OCD suffixes, so '4' not '004'.`
              : `⚠ Only ${failedDiscriminating.length} of ${discriminatingAnchors.length} ` +
                `discriminating anchors failed, so this is NOT simply the 2011 plan — suspect a ` +
                `moved anchor or an edited anchor table.`);
        const err = new Error(
          `[MO vintage assertion] layer=${layer}: ${anchorFailures.length} of ${anchors.length} ` +
          `anchors disagree with the 2022 adopted plan: ` +
          anchorFailures.map((r) => `${r.label} expected ${r.expected}, got ${r.got ?? 'NONE'} (2011: ${r.prior})`).join('; ') +
          `. ${diagnosis} The 2022 values were cross-read three ways on 2026-09-28 — this ` +
          `shapefile, the Missouri House's own address lookup at house.mo.gov/DistrictInfo.aspx, ` +
          `and the Census geocoder's '2026 State Legislative Districts' layer. Aborting before ` +
          `any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] MO MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes, ` +
                  `codes contiguous 001..${String(expected).padStart(3, '0')} with no letters, ` +
                  `${anchors.length}/${anchors.length} adopted-plan anchors agree ` +
                  `(${discriminating} of them distinguish the 2011 plan).`);
    }
  }

  // ── MS pre-flight (Knight slice 16 — Biloxi / Harrison County) ─────────────
  // Counts MEASURED against raw TIGER 2022, 2023, 2024 and 2025 FIPS 28 on 2026-09-28 by
  // parsing the .dbf inside each zip directly. All four vintages are identical in shape:
  //   sldu  52 records, 0 'ZZZ', MTFCC G5210, SLDUST '001'..'052' contiguous, NO letters
  //   sldl  122 records, 0 'ZZZ', MTFCC G5220, SLDLST '001'..'122' contiguous, NO letters
  // Both chambers single-member, so the polygon count IS the seat count — unlike SD, ND, AZ, WA.
  // 🔴🔴 AND THAT COUNT CANNOT DATE THE MAP. ⚠ Miss. Const. art. 13 § 254 sets CEILINGS —
  // "not more than" 52 and 122, "the number of members of each house to be determined by the
  // Legislature" — NOT a fixed size; an earlier version of this comment claimed it fixed them.
  // Every apportionment since 1982 has used the maxima, so 122/52 fits every plan Mississippi
  // has had, which is what makes the count blind here. The assertion below therefore means only
  // "right state, right layer, complete download" — it can NEVER mean "right plan", and because
  // the number is a maximum rather than a constant it could one day fail on a lawful future map
  // that seats fewer. The plan is the anchors' job.
  if (fipsArg === '28') {
    const EXPECTED_MS_MTFCC: Record<string, number> = {
      sldu: 52,    // 52 MS Senate districts — 2022 plan — measured 2026-09-28
      sldl: 122,   // 122 MS House districts — 2022 plan — measured 2026-09-28
    };
    //
    // ANCHOR SHAPE: [lat, lon, code under the OPERATIVE 2022 plan, code under the 2025 REMEDIAL
    // plan, label]. 🔴 THE THIRD ELEMENT IS WHAT WE EXPECT TO LOAD and the fourth is the plan we
    // must never load by accident — the opposite polarity to South Dakota's, where the fourth
    // was a superseded past. Here the fourth is a plan a federal court has held "not operative"
    // but which a FUTURE TIGER could start carrying.
    //
    // 🟢 EVERY DISCRIMINATING ANCHOR IS A REAL POPULATED CENSUS BLOCK, NOT A LANDMARK, AND THAT
    // IS DELIBERATE. The two plans differ in only three parts of the state, so no recognisable
    // civic point in Mississippi can tell them apart — Biloxi, Gulfport and Jackson all resolve
    // IDENTICALLY under both, which is exactly the Kansas and South Dakota finding. These 15
    // points are the most populous disagreeing block of each materially-affected district,
    // emitted by `verify-ms-tiger-vintage.mjs --emit-anchors` from MARIS's own block equivalency
    // file. ⚠ Do NOT "tidy" them into landmarks; that would leave Mississippi with a gate that
    // cannot see the one substitution it exists to catch.
    // ⚠ Every coordinate was rounded to 4 dp FIRST and re-resolved against TIGER 2024 AND 2025
    // afterwards, so the value in this file is exactly the value that was tested — the KS-1
    // rule. All 15 survive the rounding on both vintages.
    // ⚠ The three landmark anchors are NOT discrimination; they are there so that a wrong state
    // or a corrupted download fails somewhere a human recognises. Jackson's values are MEASURED
    // (Senate 29, House 67) — a first guess of 26/66 was wrong and is recorded so nobody
    // "restores" it.
    // 🔴🔴 THESE CODES ARE THE OCD-ID SUFFIX, WHICH IS **UNPADDED** — '1', not '001'. TIGER's
    // SLDUST/SLDLST field is zero-padded to three characters, and `ocdDistrictSuffix()` strips
    // the padding, so the anchor comparison runs on the STRIPPED form. A padded table silently
    // fails every anchor. ▶ THAT DEFECT WAS REAL AND A CONTROL CAUGHT IT: the first version of
    // this table was padded, and `MS_PREFLIGHT_CONTROL=anchor` — which perturbs exactly ONE
    // anchor — reported **13 of 13 anchors disagreeing**. THE COUNT WAS THE TELL. A control
    // proves a gate can fire; it is the NUMBER it fires on that says whether the gate is right.
    const MS_VINTAGE_ANCHORS: Record<string, Array<[number, number, string, string, string]>> = {
      sldu: [
        [34.9312, -90.0101, '1', '11', 'DeSoto Co. block 280330702221006, pop 1144 — 2022 SD-1, 2025 SD-11'],
        [34.1923, -90.5465, '11', '1', 'Tunica Co. block 280279507004000, pop 1046 — 2022 SD-11, 2025 SD-1'],
        [31.3304, -89.3599, '44', '45', 'Forrest Co. block 280730203082007, pop 997 — 2022 SD-44, 2025 SD-45'],
        [31.3030, -89.1716, '45', '42', 'Perry Co. block 280350101013000, pop 619 — 2022 SD-45, 2025 SD-42'],
        [34.9091, -89.9799, '1', '2', 'DeSoto Co. block 280330706351022, pop 600 — 2022 SD-1, 2025 SD-2'],
        [31.2850, -89.4829, '44', '41', 'Forrest Co. block 280730205021003, pop 526 — 2022 SD-44, 2025 SD-41'],
        [34.7308, -90.0479, '1', '19', 'DeSoto Co. block 280330711231003, pop 497 — 2022 SD-1, 2025 SD-19'],
        [31.2736, -89.3211, '45', '44', 'Perry Co. block 280350105001061, pop 464 — 2022 SD-45, 2025 SD-44'],
        [31.7588, -89.1428, '42', '34', 'Jasper Co. block 280679501013018, pop 452 — 2022 SD-42, 2025 SD-34'],
        [34.6142, -90.0640, '11', '10', 'Tate Co. block 281379503023016, pop 183 — 2022 SD-11, 2025 SD-10'],
        [30.3955, -88.8853, '50', '50', 'Biloxi City Hall — this slice’s subject; same under BOTH plans'],
        [30.3674, -89.0928, '49', '49', 'Gulfport City Hall (Harrison Co. seat) — same under BOTH plans'],
        [32.2988, -90.1848, '29', '29', 'Jackson, Hinds Co. — MEASURED 29, not the 26 first guessed'],
      ],
      sldl: [
        [33.6277, -88.4552, '39', '36', 'Lowndes Co. block 280879800001006, pop 503 — 2022 HD-39, 2025 HD-36'],
        [33.6007, -88.4288, '39', '41', 'Lowndes Co. block 280870003023000, pop 347 — 2022 HD-39, 2025 HD-41'],
        [33.5316, -88.4117, '41', '39', 'Lowndes Co. block 280870003012001, pop 252 — 2022 HD-41, 2025 HD-39'],
        [33.8113, -88.5472, '36', '22', 'Monroe Co. block 280959508002007, pop 216 — 2022 HD-36, 2025 HD-22'],
        [34.0809, -88.5939, '22', '16', 'Monroe Co. block 280959502023002, pop 128 — 2022 HD-22, 2025 HD-16'],
        [30.3955, -88.8853, '115', '115', 'Biloxi City Hall — this slice’s subject; same under BOTH plans'],
        [30.3674, -89.0928, '120', '120', 'Gulfport City Hall (Harrison Co. seat) — same under BOTH plans'],
        [32.2988, -90.1848, '67', '67', 'Jackson, Hinds Co. — MEASURED 67, not the 66 first guessed'],
      ],
    };
    // 🔴 The House has only FIVE districts that can discriminate, because the 2025 House remedy
    // touched only northeast Mississippi. Five is the real ceiling, not a target — do not raise
    // this threshold hoping for more, and do not lower it to make a tamper pass.
    const MS_MIN_DISCRIMINATING: Record<string, number> = { sldu: 8, sldl: 5 };
    // Controls, so every half of this gate can be WATCHED FAILING rather than trusted:
    //   MS_PREFLIGHT_CONTROL=count    perturbs the expected record count -> MTFCC assertion fires
    //   MS_PREFLIGHT_CONTROL=anchor   perturbs one anchor's expected code -> VINTAGE fires
    //   MS_PREFLIGHT_CONTROL=weak     drops the discriminating anchors  -> DISCRIMINATION fires
    //   MS_PREFLIGHT_CONTROL=gap      fakes a code gap                  -> CONTIGUITY fires
    // ⚠ MISSISSIPPI HAS NO EQUIVALENT OF SOUTH DAKOTA'S `--vintage 2020` CONTROL, because NO
    // TIGER vintage carries the plan this gate exists to refuse. That is stated rather than
    // glossed: the anchor tamper is the only way to watch the vintage half fail, and it is a
    // weaker control than SD's precisely because the competing plan is not downloadable here.
    const MS_CONTROL = process.env.MS_PREFLIGHT_CONTROL ?? '';
    if (MS_CONTROL) console.log(`  [${layer}] ⚠ MS_PREFLIGHT_CONTROL=${MS_CONTROL} — this run is a CONTROL and must FAIL.`);
    if (MS_CONTROL === 'count') EXPECTED_MS_MTFCC[layer] = EXPECTED_MS_MTFCC[layer] - 1;
    if (MS_CONTROL === 'anchor' && MS_VINTAGE_ANCHORS[layer]?.length) MS_VINTAGE_ANCHORS[layer][0][2] = '999';
    if (MS_CONTROL === 'weak' && MS_VINTAGE_ANCHORS[layer]?.length) {
      MS_VINTAGE_ANCHORS[layer] = MS_VINTAGE_ANCHORS[layer].filter((a) => a[2] === a[3]);
    }

    if (layer in EXPECTED_MS_MTFCC) {
      const expected = EXPECTED_MS_MTFCC[layer];
      const anchors = MS_VINTAGE_ANCHORS[layer];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      const seenCodes = new Set<string>();
      const anchorHits: Array<string | null> = anchors.map(() => null);

      const ringHas = (x: number, y: number, ring: number[][]): boolean => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      };
      const polyHas = (x: number, y: number, poly: number[][][]): boolean => {
        if (!ringHas(x, y, poly[0])) return false;
        for (let k = 1; k < poly.length; k++) if (ringHas(x, y, poly[k])) return false;
        return true;
      };
      type Ring = number[][];
      type GeoJsonPoly = { type: string; coordinates: Ring[] | Ring[][] };
      const geomHas = (x: number, y: number, geom: GeoJsonPoly | null | undefined): boolean => {
        if (!geom) return false;
        if (geom.type === 'Polygon') return polyHas(x, y, geom.coordinates as Ring[]);
        if (geom.type === 'MultiPolygon') return (geom.coordinates as Ring[][]).some((p) => polyHas(x, y, p));
        return false;
      };

      // 🔴 THE ANCHOR SET MUST BE ABLE TO TELL THE PLANS APART. Runs BEFORE the file is read,
      // because it is a statement about this source file rather than about the download. It is
      // what stops a later editor from replacing the odd-looking block-interior anchors with
      // recognisable civic landmarks and leaving Mississippi with a gate that would accept the
      // 2025 remedial plan — which, measured, every civic landmark in the state would.
      const discriminating = anchors.filter((a) => a[2] !== a[3]).length;
      if (discriminating < MS_MIN_DISCRIMINATING[layer]) {
        const err = new Error(
          `[MS anchor discrimination assertion] layer=${layer}: only ${discriminating} of ` +
          `${anchors.length} anchors distinguish the operative 2022 plan from the 2025 remedial ` +
          `plan, expected at least ${MS_MIN_DISCRIMINATING[layer]}. ⚠ The two plans differ in only ` +
          `three parts of the state — DeSoto, Hattiesburg and northeast Mississippi — so every ` +
          `recognisable civic point resolves IDENTICALLY under both, and an anchor set without ` +
          `enough block-interior disagreements cannot date the map at all. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      await streamShapefile(shpPath, dbfPath, async (geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        let code: string | null = null;
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          code = ocdDistrictSuffix(fpVal);
          ocdSuffixes.add(code);
          seenCodes.add(fpVal);
        }
        actualCount++;
        for (let i = 0; i < anchors.length; i++) {
          if (anchorHits[i] !== null) continue;
          const [lat, lon] = anchors[i];
          if (geomHas(lon, lat, geom as GeoJsonPoly)) anchorHits[i] = code;
        }
      });

      if (actualCount !== expected) {
        const err = new Error(
          `[MS MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. ⚠ Miss. Const. art. 13 § 254 caps the chambers at 122 and 52 ` +
          `("not more than", with the number determined by the Legislature), and every plan since ` +
          `1982 has used the cap — so a RIGHT count can never mean the right plan. A WRONG count ` +
          `usually means a wrong state, a wrong layer or a truncated download, but it could also ` +
          `be a lawful future plan seating fewer. Read the file before changing this number. ` +
          `Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[MS OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      // 🔴 MISSISSIPPI IS SINGLE-MEMBER IN BOTH CHAMBERS — asserted, not assumed. A lettered code
      // would mean subdistricts (the SD/ND shape), which Mississippi does not have, and
      // ocdDistrictSuffix would then be carrying a letter this loader's callers do not expect.
      const lettered = [...ocdSuffixes].filter((s) => /[A-Z]$/i.test(s)).sort();
      if (lettered.length) {
        const err = new Error(
          `[MS single-member assertion] layer=${layer}: lettered district codes ` +
          `${JSON.stringify(lettered)} are present. Mississippi elects one member per district in ` +
          `both chambers and TIGER has filed no subdistrict in any vintage 2022-2025, so this file ` +
          `is not the one measured on 2026-09-28. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      // 🔴 CONTIGUITY IS SAFE HERE AND IS NOT SAFE EVERYWHERE — South Dakota's House deliberately
      // has no '026' or '028', so the identical assertion fails CORRECTLY there. Mississippi
      // numbers "consecutively" by constitutional command (art. 13 § 254), so a gap is a defect.
      const nums = [...seenCodes].map((c) => parseInt(c, 10)).sort((a, b) => a - b);
      const gaps: number[] = [];
      for (let i = 1; i <= expected; i++) if (!nums.includes(i)) gaps.push(i);
      if (MS_CONTROL === 'gap') gaps.push(9999);
      if (gaps.length) {
        const err = new Error(
          `[MS contiguity assertion] layer=${layer}: district codes are not 1..${expected} ` +
          `contiguous — missing ${JSON.stringify(gaps)}. Miss. Const. art. 13 § 254 requires ` +
          `"consecutively numbered" districts. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      const anchorFailures = anchors
        .map((a, i) => ({ expected: a[2], other: a[3], got: anchorHits[i], label: a[4] }))
        .filter((r) => r.got !== r.expected);
      if (anchorFailures.length) {
        // 🔴🔴 NAME THE CONDITION ACTUALLY FOUND. South Dakota's equivalent branch fired wrongly
        // once before it was right, because perturbing one anchor's expected value MAKES it look
        // discriminating while it lands on its alternative. The correct test is a statement about
        // the WHOLE discriminating set: this file is the 2025 remedial plan only if EVERY anchor
        // that distinguishes the plans failed onto its 2025 value. One failure out of fifteen
        // cannot be a different map — the other fourteen still name the 2022 one.
        const allOnOther = anchorFailures.every((r) => r.got === r.other);
        const discriminatingAnchors = anchors.filter((a) => a[2] !== a[3]);
        const failedDiscriminating = anchorFailures.filter((r) => r.expected !== r.other);
        const isRemedialPlan = allOnOther
          && discriminatingAnchors.length > 0
          && failedDiscriminating.length === discriminatingAnchors.length;
        const diagnosis = isRemedialPlan
          ? `⚠ ALL ${discriminatingAnchors.length} discriminating anchors failed onto their 2025 ` +
            `REMEDIAL value — THIS TIGER VINTAGE CARRIES THE 2025 REMEDIAL PLAN. That plan was ` +
            `held "not operative" by the three-judge court on 2026-09-11 (Doc 318) after the ` +
            `Supreme Court's vacatur of 2026-05-18, and Mississippi reverted its own SEMS to the ` +
            `2022 lines on 2026-07-24 — BUT THE LAW MAY HAVE MOVED AGAIN. Re-read the docket for ` +
            `3:22-cv-734-DPJ-HSO-LHS and decide deliberately; do not simply raise the vintage.`
          : `⚠ Only ${failedDiscriminating.length} of ${discriminatingAnchors.length} discriminating ` +
            `anchors failed, so this is NOT simply the 2025 remedial plan — suspect a wrong state, ` +
            `a wrong layer, a moved anchor, an edited anchor table, or a NEW post-Callais plan ` +
            `(Mississippi held redistricting hearings 18 Aug – 1 Oct 2026).`;
        const err = new Error(
          `[MS vintage assertion] layer=${layer}: ${anchorFailures.length} of ${anchors.length} ` +
          `anchors disagree with the operative 2022 plan: ` +
          anchorFailures.map((r) => `${r.label} expected ${r.expected}, got ${r.got ?? 'NONE'} (2025 remedial: ${r.other})`).join('; ') +
          `. ${diagnosis} The discriminating anchors come from MARIS's own block equivalency ` +
          `files, via scripts/verify-ms-tiger-vintage.mjs --emit-anchors. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }
      console.log(`  [${layer}] MS MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes, ` +
                  `no lettered codes, codes 1..${expected} contiguous, ` +
                  `${anchors.length}/${anchors.length} operative-2022-plan anchors agree ` +
                  `(${discriminating} of them would detect the 2025 remedial plan).`);
    }
  }

  // ── ID pre-flight (Boise / Ada County / Idaho legislature deep seed) ──────
  // Counts MEASURED against TIGERweb for FIPS 16 on 2026-10-30, then asserted here against the
  // raw downloaded shapefile before any DB write:
  //   sldu   35 records, MTFCC G5210, SLDUST '001'..'035', no letters
  //   sldl   35 records, MTFCC G5220, SLDLST '001'..'035', no letters
  //   place 199 G4110 incorporated cities (the file's remaining records are G4210 CDPs)
  //
  // 🔴 35 IS A POLYGON COUNT AND ONLY THE SENATE'S SEAT COUNT. Idaho Const. Art. III §2 and §4
  // give each of the 35 legislative districts one senator and TWO representatives, Seat A and
  // Seat B, elected over the SAME boundary — the AZ/WA multi-member shape. So sldl's 35
  // polygons carry 70 House seats. The seat arithmetic is asserted separately below, apart from
  // the polygon count, so the two can never be read as the same number.
  //
  // 🔴🔴 NOTHING IN THE FILE DATES THE MAP, AND A COUNT CAN NEVER DATE IT HERE. Idaho's
  // SUPERSEDED 2011 plan (L87) also had 35 Senate and 35 House polygons, because the number is
  // fixed by Idaho Const. Art. III §2 at "not less than thirty nor more than thirty-five"
  // legislative districts and Idaho has sat at 35 since 1992. 35/35 is therefore identical in
  // every TIGER vintage, and a wrong count means a wrong state, a wrong layer or a truncated
  // download — it can NEVER mean a superseded plan. Only the anchors below can date this map.
  //
  // ▶ The anchors were produced by resolving each point against BOTH TIGERweb vintages — layer
  // 13/14 ("2018 State Legislative Districts", which carries the 2011 L87 plan) and layer 5/6
  // ("2024", which carries the 2021 L03 commission plan) — and keeping what each one actually
  // returned. Six of the twelve DISAGREE between the plans and are what dates the file; the
  // other six agree under both and are positive controls on the point-in-polygon test itself.
  // 🔴 DO NOT "TIDY" THE DISAGREEING SIX AWAY. Boise, Nampa, Pocatello, Idaho Falls, Coeur
  // d'Alene and Rexburg City Halls — the six most recognisable civic points in the state —
  // ALL resolve IDENTICALLY under both plans, so an anchor set chosen for recognisability
  // cannot date the map at all. That is the South Dakota failure, and the discrimination
  // assertion below exists to stop it being reintroduced.
  // ⚠ Every coordinate came from the Census address geocoder, was rounded to 4 dp FIRST and
  // re-resolved against BOTH vintages afterwards, so the value in this file is exactly the
  // value that was tested — the KS-1 rule.
  //
  // 🟢 ONE ANCHOR TABLE SERVES BOTH LAYERS, AND THAT IS A MEASUREMENT, NOT A SHORTCUT: all 12
  // points returned the SAME district number from sldu and sldl in both vintages, which is the
  // multi-member structure showing up in the geometry. If a future TIGER ever breaks that, the
  // identical-layer assertion below fires.
  if (fipsArg === '16') {
    const EXPECTED_ID_MTFCC: Record<string, number> = {
      sldu:   35,  // 35 ID legislative districts, 1 senator each — measured 2026-10-30
      sldl:   35,  // 35 polygons covering 70 House seats (Seat A + Seat B per district), NOT 70
      place: 200,  // 200 ID G4110 incorporated cities (198 FUNCSTAT 'A' + 2 'I'); the file's
                   // other 36 records are G4210 CDPs. MEASURED from the .dbf — see below.
    };
    // ⚠ 200 IS THE FILE'S NUMBER AND TIGERWEB SAYS 199. BOTH ARE RIGHT; THE VINTAGES DIFFER.
    // The first expectation written here was 199, taken from TIGERweb's Incorporated Places
    // layer, and this assertion caught it. Diffing the two sets GEOID by GEOID on 2026-10-30
    // showed the difference is exactly one entity and in one direction:
    //   Hamer (1634570), FUNCSTAT 'I' — present in TIGER 2024, ABSENT from TIGERweb's BAS 2026.
    // Nothing is in BAS 2026 and missing from the file. So Hamer went inactive between the two
    // vintages; Lost River (1647890) is the other FUNCSTAT 'I' place and survives in both.
    // 🔴 THIS NUMBER WAS NOT RAISED TO CLEAR A RED — it was raised because the red was read.
    // ▶ A future re-measure against TIGERweb will say 199 again. That is NOT drift, and the
    // number to change is this one only if the TIGER FILE itself changes.
    // FUNCSTAT is deliberately NOT filtered, matching every other state in this loader: an
    // inactive place is still a real legal polygon, and this slice seeds offices only for
    // Boise (1608830) regardless.
    // [lat, lon, code under the ADOPTED 2021 L03 plan, code under the SUPERSEDED 2011 L87 plan, label]
    const ID_ANCHORS_BOTH_LAYERS: Array<[number, number, string, string, string]> = [
      // — the six that DISAGREE: these are what date the map —
      [43.6101, -116.3929, '21', '20', 'Meridian City Hall — 2011 LD-20, 2021 LD-21'],
      [42.5549, -114.4686, '25', '24', 'Twin Falls City Hall — 2011 LD-24, 2021 LD-25'],
      [46.4181, -117.0189,  '7',  '6', 'Lewiston City Hall — 2011 LD-6, 2021 LD-7'],
      [46.7324, -116.9999,  '6',  '5', 'Moscow City Hall — 2011 LD-5, 2021 LD-6'],
      [43.6677, -116.6929, '11', '10', 'Caldwell City Hall — 2011 LD-10, 2021 LD-11'],
      [47.7111, -116.9480,  '5',  '3', 'Post Falls City Hall — 2011 LD-3, 2021 LD-5'],
      // — the six that AGREE under both plans: positive controls on the hit test itself —
      [43.6154, -116.2019, '19', '19', 'Boise City Hall — LD-19 under both plans'],
      [43.5829, -116.5700, '12', '12', 'Nampa City Hall — LD-12 under both plans'],
      [43.4940, -112.0384, '33', '33', 'Idaho Falls City Hall — LD-33 under both plans'],
      [42.8739, -112.4486, '29', '29', 'Pocatello City Hall — LD-29 under both plans'],
      [47.6716, -116.7756,  '4',  '4', "Coeur d'Alene City Hall — LD-4 under both plans"],
      [43.8267, -111.7810, '34', '34', 'Rexburg City Hall — LD-34 under both plans'],
    ];
    const ID_VINTAGE_ANCHORS: Record<string, Array<[number, number, string, string, string]>> = {
      sldu: ID_ANCHORS_BOTH_LAYERS.map((a) => [...a] as typeof a),
      sldl: ID_ANCHORS_BOTH_LAYERS.map((a) => [...a] as typeof a),
    };
    const ID_MIN_DISCRIMINATING = 4;
    const ID_SENATE_SEATS = 35;
    const ID_HOUSE_SEATS = 70;
    // Controls, so every half of this gate can be WATCHED FAILING rather than trusted:
    //   ID_PREFLIGHT_CONTROL=count   perturbs the expected record count  -> MTFCC assertion fires
    //   ID_PREFLIGHT_CONTROL=anchor  perturbs one anchor's expected code -> VINTAGE fires
    //   ID_PREFLIGHT_CONTROL=weak    drops the disagreeing anchors       -> DISCRIMINATION fires
    // 🟢 AND IDAHO HAS THE CONTROL THAT NEEDS NO FLAG AT ALL, the one South Dakota has:
    //   --vintage 2020  (carries the 2011 L87 plan) -> all six discriminating anchors name the
    //   wrong plan and the vintage assertion aborts with "THIS FILE IS THE SUPERSEDED 2011
    //   PLAN". The record count is byte-identical between the two vintages, so this control
    //   tests ONLY the geometry, which is the thing actually in doubt.
    const ID_CONTROL = process.env.ID_PREFLIGHT_CONTROL ?? '';
    if (ID_CONTROL) console.log(`  [${layer}] ⚠ ID_PREFLIGHT_CONTROL=${ID_CONTROL} — this run is a CONTROL and must FAIL.`);
    if (ID_CONTROL === 'count' && layer in EXPECTED_ID_MTFCC) EXPECTED_ID_MTFCC[layer] = EXPECTED_ID_MTFCC[layer] - 1;
    if (ID_CONTROL === 'anchor' && ID_VINTAGE_ANCHORS[layer]?.length) ID_VINTAGE_ANCHORS[layer][0][2] = '999';
    if (ID_CONTROL === 'weak' && ID_VINTAGE_ANCHORS[layer]?.length) {
      ID_VINTAGE_ANCHORS[layer] = ID_VINTAGE_ANCHORS[layer].filter((a) => a[2] === a[3]);
    }

    if (layer in EXPECTED_ID_MTFCC) {
      const expected = EXPECTED_ID_MTFCC[layer];
      const anchors = ID_VINTAGE_ANCHORS[layer] ?? [];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      const seenCodes = new Set<string>();
      const anchorHits: Array<string | null> = anchors.map(() => null);

      const ringHas = (x: number, y: number, ring: number[][]): boolean => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      };
      const polyHas = (x: number, y: number, poly: number[][][]): boolean => {
        if (!ringHas(x, y, poly[0])) return false;
        for (let k = 1; k < poly.length; k++) if (ringHas(x, y, poly[k])) return false;
        return true;
      };
      type Ring = number[][];
      type GeoJsonPoly = { type: string; coordinates: Ring[] | Ring[][] };
      const geomHas = (x: number, y: number, geom: GeoJsonPoly | null | undefined): boolean => {
        if (!geom) return false;
        if (geom.type === 'Polygon') return polyHas(x, y, geom.coordinates as Ring[]);
        if (geom.type === 'MultiPolygon') return (geom.coordinates as Ring[][]).some((p) => polyHas(x, y, p));
        return false;
      };

      // 🔴 THE ANCHOR SET MUST BE ABLE TO TELL THE PLANS APART. Runs BEFORE the file is read,
      // because it is a statement about this source file rather than about the download. It is
      // what stops a later editor from replacing the six disagreeing anchors with recognisable
      // civic landmarks and leaving Idaho with a gate that agrees with the 2011 map — which,
      // measured, every recognisable civic point in the state does.
      if (anchors.length) {
        const discriminatingNow = anchors.filter((a) => a[2] !== a[3]).length;
        if (discriminatingNow < ID_MIN_DISCRIMINATING) {
          const err = new Error(
            `[ID anchor discrimination assertion] layer=${layer}: only ${discriminatingNow} of ` +
            `${anchors.length} anchors distinguish the adopted 2021 L03 plan from the superseded ` +
            `2011 L87 plan, expected at least ${ID_MIN_DISCRIMINATING}. ⚠ Boise, Nampa, Pocatello, ` +
            `Idaho Falls, Coeur d'Alene and Rexburg City Halls ALL resolve identically under both ` +
            `plans, so an anchor set with too few disagreements cannot date the map at all. ` +
            `Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
      }

      await streamShapefile(shpPath, dbfPath, async (geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        if (layer === 'place') {
          const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
          if (mtfccRaw && mtfccRaw !== 'G4110') return;
        }
        let code: string | null = null;
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          // 🔴 Never parseInt this. Idaho has no lettered codes today, but the asserted-absence
          // check below is what proves that rather than assuming it.
          code = ocdDistrictSuffix(fpVal);
          ocdSuffixes.add(code);
          seenCodes.add(fpVal);
        }
        actualCount++;
        for (let i = 0; i < anchors.length; i++) {
          if (anchorHits[i] !== null) continue;
          const [lat, lon] = anchors[i];
          if (geomHas(lon, lat, geom as GeoJsonPoly)) anchorHits[i] = code;
        }
      });

      if (actualCount !== expected) {
        const err = new Error(
          `[ID MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. ⚠ 35/35 is identical in every TIGER vintage because Idaho Const. ` +
          `Art. III §2 fixes the district count, so a WRONG count here means a wrong state, a ` +
          `wrong layer or a truncated download — it can never mean a superseded plan. ` +
          `Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      if (layer === 'sldu' || layer === 'sldl') {
        if (ocdSuffixes.size !== expected) {
          const err = new Error(
            `[ID OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
            `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. Aborting before ` +
            `any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
        // 🔴 ASSERTED AS AN ABSENCE. Idaho does NOT split a district into lettered halves the way
        // MN/MD/SD/ND do — its two House seats share one boundary and are distinguished by the
        // OFFICE TITLE ('Seat A' / 'Seat B'), never by the district code. A lettered code here
        // would mean TIGER had started modelling the seats as separate geography, which would
        // change how this whole slice is seeded.
        const lettered = [...ocdSuffixes].filter((s) => /[A-Z]$/.test(s)).sort();
        if (lettered.length) {
          const err = new Error(
            `[ID subdistrict assertion] layer=${layer}: lettered district codes ` +
            `${JSON.stringify(lettered)} are PRESENT, expected NONE. Idaho's two House seats per ` +
            `district share ONE boundary and are distinguished by office title, not by district ` +
            `code. A lettered code means TIGER now models them as separate geography — stop and ` +
            `re-measure the whole slice. Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
        // Codes 1..35 contiguous — catches a partial download that still happens to total 35.
        const missing: string[] = [];
        for (let n = 1; n <= expected; n++) if (!ocdSuffixes.has(String(n))) missing.push(String(n));
        if (missing.length) {
          const err = new Error(
            `[ID contiguity assertion] layer=${layer}: district codes ${JSON.stringify(missing)} ` +
            `are absent although the record count is correct. Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
        // 🔴 THE SEAT ARITHMETIC, ASSERTED APART FROM THE POLYGON COUNT so the two can never be
        // read as the same number. 35 polygons x 1 senator = 35; 35 polygons x 2 reps = 70.
        const seats = layer === 'sldu' ? expected * 1 : expected * 2;
        const expectedSeats = layer === 'sldu' ? ID_SENATE_SEATS : ID_HOUSE_SEATS;
        if (seats !== expectedSeats) {
          const err = new Error(
            `[ID seat assertion] layer=${layer}: ${expected} polygons imply ${seats} seats, ` +
            `expected ${expectedSeats}. Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
      }

      const anchorFailures = anchors
        .map((a, i) => ({ expected: a[2], prior: a[3], got: anchorHits[i], label: a[4] }))
        .filter((r) => r.got !== r.expected);
      if (anchorFailures.length) {
        // 🔴 NAME THE CONDITION ACTUALLY FOUND. This file is the 2011 plan only if EVERY anchor
        // that distinguishes the plans failed onto its 2011 value — a subset failing cannot be a
        // different map, because the anchors that still agree name the adopted one. This is the
        // South Dakota correction, carried forward deliberately: the =anchor control perturbs an
        // expected value to '999', which lands on its own prior and would otherwise be
        // misdiagnosed as "this is the superseded plan" when it is a corrupted table.
        const allOnPrior = anchorFailures.every((r) => r.got === r.prior);
        const discriminatingAnchors = anchors.filter((a) => a[2] !== a[3]);
        const failedDiscriminating = anchorFailures.filter((r) => r.expected !== r.prior);
        const isPriorPlan = allOnPrior
          && discriminatingAnchors.length > 0
          && failedDiscriminating.length === discriminatingAnchors.length;
        const diagnosis = isPriorPlan
          ? `⚠ ALL ${discriminatingAnchors.length} discriminating anchors failed onto their 2011 ` +
            `value — THIS FILE IS THE SUPERSEDED 2011 L87 PLAN, not a damaged download. TIGER ` +
            `2020 carries it, and its record count is identical, so nothing else here can tell.`
          : `⚠ Only ${failedDiscriminating.length} of ${discriminatingAnchors.length} discriminating ` +
            `anchors failed, so this is NOT simply the 2011 plan — suspect a wrong state, a wrong ` +
            `layer, a moved anchor, or an edited anchor table.`;
        const err = new Error(
          `[ID vintage assertion] layer=${layer}: ${anchorFailures.length} of ${anchors.length} ` +
          `anchors disagree with the adopted 2021 L03 plan: ` +
          anchorFailures.map((r) => `${r.label} expected ${r.expected}, got ${r.got ?? 'NONE'} (2011: ${r.prior})`).join('; ') +
          `. ${diagnosis} These anchors were resolved against TIGERweb's own 2018 and 2024 ` +
          `Legislative layers on 2026-10-30. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      const discriminating = anchors.filter((a) => a[2] !== a[3]).length;
      // The anchor clause is printed only for the SLD layers — `place` carries no anchors, and a
      // trailing "0/0 anchors agree" there reads like a gate that ran and found nothing.
      console.log(`  [${layer}] ID MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected})` +
                  (layer === 'place'
                    ? ' — G4110 only, G4210 CDPs filtered; FUNCSTAT not filtered.'
                    : `, ${ocdSuffixes.size} distinct OCD-ID suffixes, no lettered codes, ` +
                      `codes 1..${expected} contiguous, seat arithmetic ` +
                      `${expected}x${layer === 'sldu' ? 1 : 2} = ${layer === 'sldu' ? ID_SENATE_SEATS : ID_HOUSE_SEATS} holds, ` +
                      `${anchors.length}/${anchors.length} adopted-2021-plan anchors agree ` +
                      `(${discriminating} of them distinguish the superseded 2011 plan).`));
    }
  }

  // ── AK pre-flight (Alaska Legislature deep seed) ──────────────────────────
  // Counts MEASURED by reading the real TIGER .dbf for FIPS 02 on 2026-10-30, then asserted here
  // against the raw downloaded shapefile before any DB write:
  //   sldu  20 records, MTFCC G5210, SLDUST '00A'..'00T'  — LETTERED
  //   sldl  40 records, MTFCC G5220, SLDLST '001'..'040'  — numbered
  //
  // 🔴 ALASKA IS THE INVERSE OF IDAHO AND THE TWO RULES MUST NOT BE PASTED OVER EACH OTHER.
  // Idaho asserts that lettered district codes are ABSENT, because a letter there would mean
  // TIGER had begun splitting its multi-member House seats into separate geography. In Alaska the
  // letters ARE the Senate districts' identity — Alaska Const. Art. II sec. 2 fixes the
  // legislature at "a senate of twenty members and a house of representatives of forty members",
  // and the Senate districts are named A..T, not numbered. So here the letters are asserted as a
  // PRESENCE on sldu and as an ABSENCE on sldl, and each failure message says which it is.
  //
  // 🔴 A COUNT CAN NEVER DATE THIS MAP. 20/40 is fixed by the constitution and is identical in
  // every TIGER vintage — the superseded 2013 plan is also 20 Senate and 40 House polygons. A
  // wrong count here means a wrong state, a wrong layer or a truncated download; it can NEVER
  // mean a superseded plan. Only the anchors below can date the file.
  //
  // ▶ The anchors were produced by resolving each point against FIVE TIGER vintages (2020, 2021,
  // 2022, 2023, 2024) on 2026-10-30 and keeping what each actually returned. 2020 and 2021 carry
  // the superseded 2013 plan; 2022, 2023 and 2024 are IDENTICAL to one another at all 28 probe
  // points and carry the adopted 2021 plan as amended by the Alaska Supreme Court.
  // 🟢 ALASKA RENUMBERED END TO END in 2021 — the old plan counted up from the Interior, the new
  // one from Southeast — so 21 of 28 probe points disagree between the plans. That is the OPPOSITE
  // of Idaho's problem, where every recognisable civic point resolved identically under both. The
  // eight discriminating anchors per layer below are therefore easy to come by, and the four
  // agreeing ones are kept as positive controls on the point-in-polygon test itself.
  // ⚠ Every coordinate in this table is EXACTLY the value that was tested — rounded to 4 dp first
  // and then resolved against all five vintages, never rounded afterwards (the KS-1 rule).
  //
  // 🔴 THE SENATE/HOUSE NESTING IS NOT CHECKED HERE, ON PURPOSE. Senate letter N covers House
  // 2N-1 and 2N, and that was measured two independent ways (all 40 House interior points fall in
  // Senate ceil(N/2); all 20 Senate ALAND values equal the sum of their two House ALANDs to within
  // 0.1%). But it is a STRUCTURAL invariant that the superseded 2013 plan satisfies too, so it
  // cannot date anything — and this pre-flight runs ONE LAYER AT A TIME and so cannot see both.
  // It is asserted in CC_0316's post-verify, against the loaded polygons, where both layers are
  // present at once. Keeping it out of here is what stops it being read as a vintage check.
  if (fipsArg === '02') {
    const EXPECTED_AK_MTFCC: Record<string, number> = {
      sldu: 20,  // Alaska Const. Art. II sec. 2 — 20 senators, districts lettered A..T
      sldl: 40,  // Alaska Const. Art. II sec. 2 — 40 representatives, districts numbered 1..40
    };
    // [lat, lon, code under the ADOPTED 2021 plan, code under the SUPERSEDED 2013 plan, label]
    const AK_SLDU_ANCHORS: Array<[number, number, string, string, string]> = [
      // — the eight that DISAGREE: these are what date the map —
      [61.2181, -149.9003, 'I', 'J', 'Anchorage City Hall — 2013 SD-J, 2021 SD-I'],
      [64.8378, -147.7164, 'P', 'A', 'Fairbanks City Hall — 2013 SD-A, 2021 SD-P'],
      [58.3019, -134.4197, 'B', 'Q', 'Juneau City Hall — 2013 SD-Q, 2021 SD-B'],
      [61.5814, -149.4394, 'N', 'D', 'Wasilla City Hall — 2013 SD-D, 2021 SD-N'],
      [55.3422, -131.6461, 'A', 'R', 'Ketchikan City Hall — 2013 SD-R, 2021 SD-A'],
      [57.7900, -152.4072, 'C', 'P', 'Kodiak City Hall — 2013 SD-P, 2021 SD-C'],
      [61.3214, -149.5678, 'L', 'G', 'Eagle River — 2013 SD-G, 2021 SD-L'],
      [61.2170, -149.7300, 'K', 'H', 'Muldoon / East Anchorage — 2013 SD-H, 2021 SD-K'],
      // — the four that AGREE under both plans: positive controls on the hit test itself —
      [60.7922, -161.7558, 'S', 'S', 'Bethel City Hall — SD-S under both plans'],
      [64.5011, -165.4064, 'T', 'T', 'Nome City Hall — SD-T under both plans'],
      [71.2906, -156.7886, 'T', 'T', 'Utqiagvik — SD-T under both plans'],
      [53.8753, -166.5331, 'S', 'S', 'Unalaska — SD-S under both plans'],
    ];
    const AK_SLDL_ANCHORS: Array<[number, number, string, string, string]> = [
      // — the eight that DISAGREE —
      [61.2181, -149.9003, '17', '20', 'Anchorage City Hall — 2013 HD-20, 2021 HD-17'],
      [64.8378, -147.7164, '31',  '1', 'Fairbanks City Hall — 2013 HD-1, 2021 HD-31'],
      [58.3019, -134.4197,  '4', '33', 'Juneau City Hall — 2013 HD-33, 2021 HD-4'],
      [61.5814, -149.4394, '27',  '7', 'Wasilla City Hall — 2013 HD-7, 2021 HD-27'],
      [55.3422, -131.6461,  '1', '36', 'Ketchikan City Hall — 2013 HD-36, 2021 HD-1'],
      [57.7900, -152.4072,  '5', '32', 'Kodiak City Hall — 2013 HD-32, 2021 HD-5'],
      [61.3214, -149.5678, '23', '14', 'Eagle River — 2013 HD-14, 2021 HD-23'],
      [61.2170, -149.7300, '22', '15', 'Muldoon / East Anchorage — 2013 HD-15, 2021 HD-22'],
      // — the four that AGREE under both plans —
      [60.7922, -161.7558, '38', '38', 'Bethel City Hall — HD-38 under both plans'],
      [64.5011, -165.4064, '39', '39', 'Nome City Hall — HD-39 under both plans'],
      [71.2906, -156.7886, '40', '40', 'Utqiagvik — HD-40 under both plans'],
      [53.8753, -166.5331, '37', '37', 'Unalaska — HD-37 under both plans'],
    ];
    const AK_VINTAGE_ANCHORS: Record<string, Array<[number, number, string, string, string]>> = {
      sldu: AK_SLDU_ANCHORS.map((a) => [...a] as typeof a),
      sldl: AK_SLDL_ANCHORS.map((a) => [...a] as typeof a),
    };
    const AK_MIN_DISCRIMINATING = 4;
    const AK_SENATE_SEATS = 20;
    const AK_HOUSE_SEATS = 40;
    // Controls, so every half of this gate can be WATCHED FAILING rather than trusted:
    //   AK_PREFLIGHT_CONTROL=count    perturbs the expected record count  -> MTFCC assertion fires
    //   AK_PREFLIGHT_CONTROL=anchor   perturbs one anchor's expected code -> VINTAGE fires
    //   AK_PREFLIGHT_CONTROL=weak     drops the disagreeing anchors       -> DISCRIMINATION fires
    //   AK_PREFLIGHT_CONTROL=letters  claims sldu carries no letters      -> LETTER assertion fires
    // 🟢 AND, like Idaho, ALASKA HAS THE CONTROL THAT NEEDS NO FLAG: --vintage 2021 (or 2020)
    //   carries the superseded 2013 plan. Its record count is IDENTICAL (20/40) and its code
    //   SHAPE is identical (lettered Senate, numbered House), so that run tests ONLY the
    //   geometry — which is the thing actually in doubt — and must abort with
    //   "THIS FILE IS THE SUPERSEDED 2013 PLAN".
    const AK_CONTROL = process.env.AK_PREFLIGHT_CONTROL ?? '';
    if (AK_CONTROL) console.log(`  [${layer}] ⚠ AK_PREFLIGHT_CONTROL=${AK_CONTROL} — this run is a CONTROL and must FAIL.`);
    if (AK_CONTROL === 'count' && layer in EXPECTED_AK_MTFCC) EXPECTED_AK_MTFCC[layer] = EXPECTED_AK_MTFCC[layer] - 1;
    if (AK_CONTROL === 'anchor' && AK_VINTAGE_ANCHORS[layer]?.length) AK_VINTAGE_ANCHORS[layer][0][2] = 'ZZ';
    if (AK_CONTROL === 'weak' && AK_VINTAGE_ANCHORS[layer]?.length) {
      AK_VINTAGE_ANCHORS[layer] = AK_VINTAGE_ANCHORS[layer].filter((a) => a[2] === a[3]);
    }

    if (layer in EXPECTED_AK_MTFCC) {
      const expected = EXPECTED_AK_MTFCC[layer];
      const anchors = AK_VINTAGE_ANCHORS[layer] ?? [];
      let actualCount = 0;
      const ocdSuffixes = new Set<string>();
      const anchorHits: Array<string | null> = anchors.map(() => null);

      const ringHas = (x: number, y: number, ring: number[][]): boolean => {
        let inside = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [xi, yi] = ring[i];
          const [xj, yj] = ring[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      };
      const polyHas = (x: number, y: number, poly: number[][][]): boolean => {
        if (!ringHas(x, y, poly[0])) return false;
        for (let k = 1; k < poly.length; k++) if (ringHas(x, y, poly[k])) return false;
        return true;
      };
      type Ring = number[][];
      type GeoJsonPoly = { type: string; coordinates: Ring[] | Ring[][] };
      const geomHas = (x: number, y: number, geom: GeoJsonPoly | null | undefined): boolean => {
        if (!geom) return false;
        if (geom.type === 'Polygon') return polyHas(x, y, geom.coordinates as Ring[]);
        if (geom.type === 'MultiPolygon') return (geom.coordinates as Ring[][]).some((p) => polyHas(x, y, p));
        return false;
      };

      // 🔴 THE ANCHOR SET MUST BE ABLE TO TELL THE PLANS APART — the same guard Idaho carries,
      // for the same reason, even though Alaska makes discriminating anchors easy to find.
      if (anchors.length) {
        const discriminatingNow = anchors.filter((a) => a[2] !== a[3]).length;
        if (discriminatingNow < AK_MIN_DISCRIMINATING) {
          const err = new Error(
            `[AK anchor discrimination assertion] layer=${layer}: only ${discriminatingNow} of ` +
            `${anchors.length} anchors distinguish the adopted 2021 plan from the superseded 2013 ` +
            `plan, expected at least ${AK_MIN_DISCRIMINATING}. Bethel, Nome, Utqiagvik and Unalaska ` +
            `resolve identically under both plans and are controls, NOT discriminators. ` +
            `Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
      }

      await streamShapefile(shpPath, dbfPath, async (geom, props) => {
        if (layerDef.filterByStatefp) {
          const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
          if (String(props[statefpKey] ?? '') !== fipsArg) return;
        }
        let code: string | null = null;
        if (layerDef.districtNumField) {
          const fpKey = resolveColumn(props, layerDef.districtNumField);
          const fpVal = String(props[fpKey] ?? '');
          if (layerDef.skipDistrictCodes.has(fpVal)) return;
          // 🔴 Never parseInt an Alaska Senate code. '00A' is not a number; ocdDistrictSuffix
          // carries the branch that returns 'A' rather than '0A'.
          code = ocdDistrictSuffix(fpVal);
          ocdSuffixes.add(code);
        }
        actualCount++;
        for (let i = 0; i < anchors.length; i++) {
          if (anchorHits[i] !== null) continue;
          const [lat, lon] = anchors[i];
          if (geomHas(lon, lat, geom as GeoJsonPoly)) anchorHits[i] = code;
        }
      });

      if (actualCount !== expected) {
        const err = new Error(
          `[AK MTFCC assertion] layer=${layer}: expected ${expected} records, got ${actualCount}. ` +
          `TIGER file: ${url}. ⚠ 20/40 is identical in every TIGER vintage because Alaska Const. ` +
          `Art. II sec. 2 fixes the chamber sizes, so a WRONG count here means a wrong state, a ` +
          `wrong layer or a truncated download — it can never mean a superseded plan. ` +
          `Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      if (ocdSuffixes.size !== expected) {
        const err = new Error(
          `[AK OCD-ID assertion] layer=${layer}: ${actualCount} records collapsed to ` +
          `${ocdSuffixes.size} distinct OCD-ID suffixes, expected ${expected}. ⚠ If this is sldu, ` +
          `suspect ocdDistrictSuffix having dropped the LETTER — '00A'..'00T' all collapse onto ` +
          `'0' the moment the alpha part is lost. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      if (layer === 'sldu') {
        // 🔴 ASSERTED AS A PRESENCE — the exact inverse of the Idaho rule directly above.
        // Alaska's Senate districts ARE the letters A..T. If these ever arrive as numbers it
        // means TIGER has renamed the whole chamber, and every office title, district label and
        // seeded seat letter in CC_0316/CC_0317 is keyed on the letter.
        const expectedLetters = Array.from({ length: expected }, (_, i) => String.fromCharCode(65 + i));
        const got = [...ocdSuffixes].sort();
        const missing = expectedLetters.filter((l) => !ocdSuffixes.has(l));
        const unexpected = got.filter((s) => !expectedLetters.includes(s));
        const letteredCount = AK_CONTROL === 'letters' ? 0 : got.filter((s) => /^[A-Z]+$/.test(s)).length;
        if (letteredCount !== expected || missing.length || unexpected.length) {
          const err = new Error(
            `[AK Senate letter assertion] layer=sldu: expected exactly the ${expected} lettered ` +
            `codes A..T, got ${JSON.stringify(got)} (${letteredCount} lettered; missing ` +
            `${JSON.stringify(missing)}; unexpected ${JSON.stringify(unexpected)}). ` +
            `⚠ Alaska's Senate districts are LETTERED, not numbered — this is the INVERSE of the ` +
            `Idaho assertion above, which requires letters to be ABSENT. Do not "fix" this by ` +
            `copying Idaho's rule. Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
      }

      if (layer === 'sldl') {
        // 🔴 ASSERTED AS AN ABSENCE on this layer only: the House is numbered 1..40, single-member.
        const lettered = [...ocdSuffixes].filter((s) => /[A-Z]/.test(s)).sort();
        if (lettered.length) {
          const err = new Error(
            `[AK House letter assertion] layer=sldl: lettered district codes ${JSON.stringify(lettered)} ` +
            `are PRESENT, expected NONE. Alaska's 40 House districts are numbered and ` +
            `single-member; a letter here would mean TIGER had begun splitting them. ` +
            `Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
        const missing: string[] = [];
        for (let n = 1; n <= expected; n++) if (!ocdSuffixes.has(String(n))) missing.push(String(n));
        if (missing.length) {
          const err = new Error(
            `[AK contiguity assertion] layer=sldl: district codes ${JSON.stringify(missing)} are ` +
            `absent although the record count is correct. Aborting before any DB write.`
          );
          err.name = 'MtfccAssertionError';
          throw err;
        }
      }

      // 🔴 THE SEAT ARITHMETIC, ASSERTED APART FROM THE POLYGON COUNT. Alaska is single-member in
      // BOTH chambers — 1 senator per Senate district, 1 representative per House district — so
      // unlike Idaho the two numbers coincide. They are still asserted separately, so a future
      // reader cannot mistake "polygons" for "seats" the way Idaho's shape invites.
      const seats = expected * 1;
      const expectedSeats = layer === 'sldu' ? AK_SENATE_SEATS : AK_HOUSE_SEATS;
      if (seats !== expectedSeats) {
        const err = new Error(
          `[AK seat assertion] layer=${layer}: ${expected} polygons imply ${seats} seats, expected ` +
          `${expectedSeats}. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      const anchorFailures = anchors
        .map((a, i) => ({ expected: a[2], prior: a[3], got: anchorHits[i], label: a[4] }))
        .filter((r) => r.got !== r.expected);
      if (anchorFailures.length) {
        // 🔴 NAME THE CONDITION ACTUALLY FOUND — the South Dakota correction, carried forward.
        // This file is the 2013 plan only if EVERY anchor that distinguishes the plans failed onto
        // its 2013 value; a subset failing cannot be a different map, because the anchors that
        // still agree name the adopted one.
        const allOnPrior = anchorFailures.every((r) => r.got === r.prior);
        const discriminatingAnchors = anchors.filter((a) => a[2] !== a[3]);
        const failedDiscriminating = anchorFailures.filter((r) => r.expected !== r.prior);
        const isPriorPlan = allOnPrior
          && discriminatingAnchors.length > 0
          && failedDiscriminating.length === discriminatingAnchors.length;
        const diagnosis = isPriorPlan
          ? `⚠ ALL ${discriminatingAnchors.length} discriminating anchors failed onto their 2013 ` +
            `value — THIS FILE IS THE SUPERSEDED 2013 PLAN, not a damaged download. TIGER 2020 and ` +
            `2021 carry it, its record count is identical (20/40) and its code shape is identical ` +
            `(lettered Senate, numbered House), so nothing else here can tell.`
          : `⚠ Only ${failedDiscriminating.length} of ${discriminatingAnchors.length} discriminating ` +
            `anchors failed, so this is NOT simply the 2013 plan — suspect a wrong state, a wrong ` +
            `layer, a moved anchor, or an edited anchor table.`;
        const err = new Error(
          `[AK vintage assertion] layer=${layer}: ${anchorFailures.length} of ${anchors.length} ` +
          `anchors disagree with the adopted 2021 plan: ` +
          anchorFailures.map((r) => `${r.label} expected ${r.expected}, got ${r.got ?? 'NONE'} (2013: ${r.prior})`).join('; ') +
          `. ${diagnosis} These anchors were resolved against TIGER 2020/2021/2022/2023/2024 ` +
          `directly on 2026-10-30. Aborting before any DB write.`
        );
        err.name = 'MtfccAssertionError';
        throw err;
      }

      const discriminating = anchors.filter((a) => a[2] !== a[3]).length;
      console.log(`  [${layer}] AK MTFCC pre-flight assertion PASSED: ${actualCount} records ` +
                  `(expected ${expected}), ${ocdSuffixes.size} distinct OCD-ID suffixes, ` +
                  (layer === 'sldu'
                    ? `all ${expected} codes lettered A..T (asserted as a PRESENCE), `
                    : `no lettered codes, codes 1..${expected} contiguous, `) +
                  `seat arithmetic ${expected}x1 = ${expectedSeats} holds, ` +
                  `${anchors.length}/${anchors.length} adopted-2021-plan anchors agree ` +
                  `(${discriminating} of them distinguish the superseded 2013 plan). ` +
                  `⚠ Senate/House nesting is NOT checked here — see CC_0316 post-verify.`);
    }
  }

  // ── Dry-run stops here — every per-state pre-flight assertion above (MA,
  // ME, TX, CA, OR, MD, VA, NV, AZ, WA, CO, WI, DC, NC, FL, GA, TN, MN, PA, SC, OH, MI, ND, KY, KS, SD, MO, MS, ID, AK) has now run against
  // the real downloaded/extracted shapefile, so a wrong EXPECTED_*_MTFCC
  // count throws and aborts BEFORE this point, exactly like a live run.
  // `client` is still never touched above this line (see task-1-report.md
  // fix round 1 audit) — mirrors processNationwideCounty's
  // count-then-return-then-write shape at the bottom of this file.
  if (dryRun) {
    console.log(`  [dry-run] ${layer}: all pre-flight assertions passed — would write rows (no DB writes made).`);
    return totals;
  }

  // ── Stream records (only reachable after every per-state pre-flight assertion above has passed) ──
  await streamShapefile(shpPath, dbfPath, async (geom, props) => {
    try {
      // STATEFP filter (US-wide files only)
      if (layerDef.filterByStatefp) {
        const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
        const statefp = String(props[statefpKey] ?? '');
        if (statefp !== fips) {
          totals.skipped++;
          return;
        }
      }

      // NAMELSAD allowlist filter — Phase 132 GEO-07 / D-05 (aiannh hybrid).
      // Pitfall 2: STATEFP filter would drop Navajo Nation (its primary STATEFP is AZ),
      // so aiannh ignores filterByStatefp and gates on NAMELSAD instead.
      if (layerDef.namelsadAllowlist) {
        const namelsadKey = resolveColumn(props, NAMELSAD_CANDIDATES);
        const namelsad = String(props[namelsadKey] ?? '');
        if (!layerDef.namelsadAllowlist.has(namelsad)) {
          totals.skipped++;
          return;
        }
      }

      // PLACE layer: hard-filter MTFCC === 'G4110' per 130-01 audit
      // §"place layer" "Skip rules" (excludes G4150 CDP, G4210, etc.).
      if (layer === 'place') {
        const mtfccRaw = (props['MTFCC'] ?? props['mtfcc'] ?? '') as string;
        if (mtfccRaw && mtfccRaw !== 'G4110') {
          totals.skipped++;
          return;
        }
      }

      // COUSUB layer: FUNCSTAT filter is state-conditional.
      // MA county subdivisions are MCDs (Minor Civil Divisions, active governments, FUNCSTAT='A').
      // CA county subdivisions are CCDs (Census County Divisions, statistical, FUNCSTAT='S').
      // Filtering CCDs to FUNCSTAT='A' would skip ALL CA records (see Phase 57 RESEARCH).
      // Add a state to this set ONLY if its TIGER COUSUB shapefile contains active MCDs.
      // WI is an MCD state like MA: its county subdivisions are towns/villages/cities with
      // real elected boards (FUNCSTAT='A'). Without this filter WI imports 1,925 records
      // instead of 1,242 — 683 inactive placeholders that have no government at all.
      const COUSUB_FUNCSTAT_STATES = new Set(['MA', 'WI']);
      if (layer === 'cousub' && COUSUB_FUNCSTAT_STATES.has(abbrevUpper)) {
        const funcstatVal = String(props['FUNCSTAT'] ?? props['funcstat'] ?? '');
        if (funcstatVal !== 'A') {
          totals.skipped++;
          return;
        }
      }

      // District-code skip (ZZZ / 000)
      let districtNum: string | null = null;
      if (layerDef.districtNumField) {
        const fpKey = resolveColumn(props, layerDef.districtNumField);
        const fpVal = String(props[fpKey] ?? '');
        if (layerDef.skipDistrictCodes.has(fpVal)) {
          totals.skipped++;
          return;
        }
        districtNum = fpVal;
      }

      // Resolve geo_id.
      // PLACE OVERRIDE: per 130-01-PYTHON-AUDIT.md §"place layer" "geo_id source"
      // (verbatim at import_ca_place_boundaries.py:123 — `'geo_id': row['GEOID']`),
      // place uses GEOID as geo_id. The dispatch entry's `geoIdSource: 'NAMELSAD'`
      // is a sentinel for D-07 reference — the per-layer handler is authoritative.
      // This preserves the LA City Mayor 0644000 chain (gap_fill_geo_ids.py:141).
      let geo_id: string;
      if (layer === 'place') {
        const geoidKey = resolveColumn(props, GEOID_CANDIDATES);
        geo_id = String(props[geoidKey] ?? '');
      } else if (layer === 'aiannh') {
        // Phase 132 GEO-07 / D-09: tribal geo_id is OCD-format
        // `ocd-division/country:us/state:ut/tribe:{slug}` derived from NAMELSAD,
        // NOT raw TIGER GEOID. Predictable for the Phase 133 politician join.
        const namelsadKey = resolveColumn(props, NAMELSAD_CANDIDATES);
        const slug = slugifyName(String(props[namelsadKey] ?? ''));
        geo_id = buildOcdId('UT', 'tribe', slug);
      } else if (layerDef.geoIdSource === 'NAMELSAD') {
        const namelsadKey = resolveColumn(props, NAMELSAD_CANDIDATES);
        geo_id = String(props[namelsadKey] ?? '');
      } else {
        const geoidKey = resolveColumn(props, GEOID_CANDIDATES);
        geo_id = String(props[geoidKey] ?? '');
      }

      // Resolve name. place -> TIGER NAME; every other layer -> NAMELSAD. See
      // resolveLayerName's header for why that is a field choice, not a suffix strip.
      const name: string = resolveLayerName(layer, props as Record<string, unknown>);

      // Derive ocd_id per layer.
      let ocd_id: string | null = null;
      switch (layer) {
        case 'cd':
        case 'cd119': {
          // int() strips leading zeros — '043' → 43 — per 130-01 audit
          // §"Behaviors that MUST be preserved" #4.
          const dn = parseInt(districtNum ?? '0', 10);
          ocd_id = dn === 0
            ? buildOcdId(abbrevUpper, layerDef.ocdKey, 'at-large')
            : buildOcdId(abbrevUpper, layerDef.ocdKey, String(dn));
          break;
        }
        case 'sldu':
        case 'sldl': {
          // 🔴 NOT parseInt. It drops a trailing letter, and some states' legislative district
          //    codes carry one: MN is '01A'..'67B', MD's delegate districts are 1A/1B/1C, and
          //    ND/SD use subdistricts too. parseInt('08A') is 8, so 08A and 08B collided on one
          //    OCD-ID — 134 Minnesota House districts collapsing to 67. ocd_id has no unique
          //    constraint, so that wrote silently, and address search resolves on geo_id so no
          //    gate could see it. Maryland is already carrying 24 such rows in production.
          //    ocdDistrictSuffix strips leading zeros exactly as parseInt did and keeps the
          //    letter; all 2,400 plain-digit rows across 18 states are byte-identical under it.
          ocd_id = buildOcdId(abbrevUpper, layerDef.ocdKey, ocdDistrictSuffix(districtNum));
          break;
        }
        case 'county': {
          // ocdSuffix = lowercased NAME slug (matches load-collin-county-boundary.ts:202
          // "county:collin" — strip "County" suffix, lowercase remainder).
          ocd_id = buildOcdId(abbrevUpper, layerDef.ocdKey, slugifyName(name));
          break;
        }
        case 'place':
          // ocd_id IS NULL per 130-01-PYTHON-AUDIT.md §"Behaviors that MUST be
          // preserved" #5 (`import_ca_place_boundaries.py:130` comment + audit
          // §"place layer" "districts table write: NO"). DO NOT synthesize an
          // OCD-ID for place — that would diverge from the byte-equivalence
          // baseline's NULL ocd_id column for every CA G4110 row.
          ocd_id = null;
          break;
        case 'unsd':
          // ocd_id IS NULL per 130-01-PYTHON-AUDIT.md §"unsd layer" — the
          // import_shapefiles.py column-rename map at lines 108-114 has no
          // ocd_id key, so unsd baseline rows have ocd_id NULL.
          ocd_id = null;
          break;
        case 'aiannh':
          // Phase 132 GEO-07 / D-09: ocd_id mirrors geo_id (both are the
          // OCD-format `ocd-division/country:us/state:ut/tribe:{slug}` string).
          ocd_id = geo_id;
          break;
        default:
          ocd_id = null;
      }

      // Insert into geofence_boundaries.
      // The state: fipsArg named-key form (kept on a single line) makes the
      // 130-04 D-01 grep-verifiable: `upsertGeofence(client, { ... state: fipsArg ... })`.
      // D-09 single resolution point: registry lookup with place-only fallback (CA byte-equivalence preserved).
      const runMakeValid = STATE_RUN_MAKEVALID[abbrevUpper]?.has(layer) ?? (layer === 'place');

      const upsertResult = await upsertGeofence(client, { geo_id, ocd_id, name, state: fipsArg, mtfcc: layerDef.mtfcc, geometryGeoJson: geom, runMakeValid, sourceString: layerDef.sourceString });
      if (upsertResult.inserted) {
        totals.inserted_boundary++;
      } else {
        totals.already_exists++;
      }

      // Insert into districts iff dispatch says so.
      // The state: abbrev named-key form (kept on a single line) makes the
      // 130-04 D-02 grep-verifiable: `insertDistrictIfMissing(client, { ... state: abbrev ... })`.
      if (layerDef.writeDistrictRow && ocd_id !== null) {
        const effectiveDistrictType = STATE_LAYER_TYPE_MAP[abbrevUpper]?.[layer] ?? layerDef.district_type;

        const districtResult = await insertDistrictIfMissing(client, { geo_id, ocd_id, name, state: abbrev, district_type: effectiveDistrictType, mtfcc: layerDef.mtfcc });
        if (districtResult.inserted) {
          totals.inserted_district++;
        }
      }
    } catch (err) {
      console.error(`  [${layer}] record error: ${(err as Error).message}`);
      totals.errors++;
    }
  });

  return totals;
}

// ─── Nationwide county mode (county layer ONLY) ──────────────────────────────
//
// Counties are the one TIGER layer sourced from a single national file
// (tl_${vintage}_us_county.zip); every other layer (cd/sldu/sldl/place/etc.)
// is state-scoped and MUST keep going through processLayer's per-state
// --fips filter — this mode is deliberately not offered for them. Nationwide
// mode skips the `filterByStatefp` discard so all county records are
// processed in one download+parse pass instead of once per state.
//
// Two safety properties beyond processLayer's per-state assertions:
//  1. ST_MakeValid runs UNCONDITIONALLY (not gated by STATE_RUN_MAKEVALID) —
//     coastal/AK polygons in the national file otherwise produce invalid
//     geometry that breaks downstream ST_Intersects (getCountyUnionFrames).
//  2. A pre-flight national row-count assertion runs BEFORE any DB write,
//     using a bound (not an exact count, per PYTHON-AUDIT-style pre-flight
//     discipline) because the raw file also carries Puerto Rico + island-area
//     county-equivalents that FIPS_TO_STATE doesn't map (this loader only
//     supports the 50 states + DC); those records are counted separately and
//     skipped rather than inserted, not treated as an error.
//
// STRUCTURAL zero-write guarantee (not just a code trace): the download +
// parse + pre-flight count/validate step below (`countAndValidateNationwideCounties`)
// takes NO `Client` parameter — it is impossible for it to issue a DB write,
// not merely unlikely. `main()` calls this helper directly for `--dry-run` and
// NEVER constructs a `pg.Client` on that path at all. Only after this helper
// resolves successfully (in live mode) does `main()` construct a `Client` and
// hand it to `processNationwideCounty` for the write pass. `processNationwideCounty`
// itself also re-runs the validation before touching `client.query`, so even a
// direct call with `dryRun: true` and a real/fake client can never reach a write.
const NATIONWIDE_COUNTY_COUNT_BOUNDS = { min: 3050, max: 3200 } as const; // ~3,143 for 50 states + DC

interface NationwideCountyTotals extends LayerTotals {
  /** Records parsed with a STATEFP this loader supports (50 states + DC). */
  parsedCount: number;
  /** Records whose STATEFP isn't in FIPS_TO_STATE (PR / island areas) — skipped, not an error. */
  territoryCount: number;
}

interface NationwideCountyValidation {
  parsedCount: number;
  territoryCount: number;
}

/**
 * Source of nationwide county records: streams every feature from the national
 * TIGER county shapefile via `onRecord`. Injectable so tests can supply an
 * in-memory fixture instead of hitting the network/filesystem — see
 * `defaultNationwideCountySource` for the real (download + extract + stream)
 * implementation used in production.
 */
type NationwideCountyRecordSource = (
  layerDef: LayerDef,
  vintage: string,
  onRecord: (geom: unknown, props: Record<string, unknown>) => Promise<void>,
) => Promise<void>;

async function defaultNationwideCountySource(
  layerDef: LayerDef,
  vintage: string,
  onRecord: (geom: unknown, props: Record<string, unknown>) => Promise<void>,
): Promise<void> {
  const url = layerDef.urlTemplate(vintage, 'us', '');
  const tmpRoot = path.join(process.cwd(), `.tmp-tiger-${vintage}-us-county-nationwide`);
  fs.mkdirSync(tmpRoot, { recursive: true });
  const baseName = path.basename(url, '.zip'); // tl_${vintage}_us_county
  const zipPath = path.join(tmpRoot, `${baseName}.zip`);
  const destDir = path.join(tmpRoot, baseName);

  console.log(`  [county:nationwide] downloading ${url}`);
  await downloadWithRedirects(url, zipPath);
  console.log(`  [county:nationwide] extracting ${path.basename(zipPath)}`);
  extractZip(zipPath, destDir); // cleanup() intentionally not called — cached for re-runs, mirrors processLayer

  const entries = fs.readdirSync(destDir);
  const shpFile = entries.find((e) => e.toLowerCase().endsWith('.shp'));
  const dbfFile = entries.find((e) => e.toLowerCase().endsWith('.dbf'));
  if (!shpFile || !dbfFile) {
    throw new Error(`[county:nationwide] could not locate .shp/.dbf in ${destDir} (entries: ${entries.join(', ')})`);
  }
  await streamShapefile(path.join(destDir, shpFile), path.join(destDir, dbfFile), onRecord);
}

/**
 * Download + parse + pre-flight national row-count assertion for the
 * nationwide county load. Takes NO `Client` — this is the structural half of
 * the zero-write guarantee: this function is physically incapable of writing
 * to the database, not merely trusted not to. Throws (named `MtfccAssertionError`)
 * if the parsed count falls outside `NATIONWIDE_COUNTY_COUNT_BOUNDS`, BEFORE
 * any caller has a chance to construct a `Client`.
 */
async function countAndValidateNationwideCounties(
  layerDef: LayerDef,
  vintage: string,
  recordSource: NationwideCountyRecordSource = defaultNationwideCountySource,
): Promise<NationwideCountyValidation> {
  let parsedCount = 0;
  let territoryCount = 0;

  console.log(`  [county:nationwide] streaming for pre-flight count (vintage ${vintage})`);
  await recordSource(layerDef, vintage, async (_geom, props) => {
    const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
    const statefp = String(props[statefpKey] ?? '');
    if (FIPS_TO_STATE[statefp]) parsedCount++;
    else territoryCount++;
  });
  console.log(
    `  [county:nationwide] parsed ${parsedCount} county-equivalent records for supported states ` +
    `(${territoryCount} territory/unmapped-FIPS records excluded, e.g. Puerto Rico).`,
  );

  if (parsedCount < NATIONWIDE_COUNTY_COUNT_BOUNDS.min || parsedCount > NATIONWIDE_COUNTY_COUNT_BOUNDS.max) {
    const err = new Error(
      `[county:nationwide] national row-count assertion FAILED: parsed ${parsedCount} records, ` +
      `expected between ${NATIONWIDE_COUNTY_COUNT_BOUNDS.min} and ${NATIONWIDE_COUNTY_COUNT_BOUNDS.max} ` +
      `(~3,143 county-equivalents for the 50 states + DC). Vintage: ${vintage}. Aborting before any DB write — ` +
      `verify the TIGER ${vintage} national county file is correct.`,
    );
    err.name = 'MtfccAssertionError';
    throw err;
  }
  console.log(`  [county:nationwide] row-count assertion PASSED (bounds ${NATIONWIDE_COUNTY_COUNT_BOUNDS.min}-${NATIONWIDE_COUNTY_COUNT_BOUNDS.max}).`);

  return { parsedCount, territoryCount };
}

async function processNationwideCounty(
  client: Client,
  layerDef: LayerDef,
  vintage: string,
  dryRun: boolean,
  recordSource: NationwideCountyRecordSource = defaultNationwideCountySource,
): Promise<NationwideCountyTotals> {
  const totals: NationwideCountyTotals = {
    inserted_boundary: 0,
    inserted_district: 0,
    already_exists: 0,
    skipped: 0,
    errors: 0,
    parsedCount: 0,
    territoryCount: 0,
  };

  // ── Count + validate FIRST, before any branch that could touch `client` ────
  // This call cannot issue a DB write (see countAndValidateNationwideCounties
  // doc comment) — so even if `dryRun` is wrong or `client` is garbage, nothing
  // is written until this resolves successfully.
  const validation = await countAndValidateNationwideCounties(layerDef, vintage, recordSource);
  totals.parsedCount = validation.parsedCount;
  totals.territoryCount = validation.territoryCount;

  if (dryRun) {
    console.log(
      `  [dry-run] county:nationwide — would write rows for ${totals.parsedCount} records ` +
      `(ST_MakeValid unconditional; ${totals.territoryCount} territory records would be skipped). No DB writes made.`,
    );
    return totals;
  }

  // ── Write pass (only reachable after a passing count/validate) ─────────────
  await recordSource(layerDef, vintage, async (geom, props) => {
    try {
      const statefpKey = resolveColumn(props, ['STATEFP', 'STATEFP20', 'STATEFP10']);
      const statefp = String(props[statefpKey] ?? '');
      const abbrev = FIPS_TO_STATE[statefp];
      if (!abbrev) {
        totals.skipped++; // territory / unmapped FIPS — not one of the 50 states + DC this loader supports
        return;
      }
      const abbrevUpper = abbrev.toUpperCase();

      const geoidKey = resolveColumn(props, GEOID_CANDIDATES);
      const geo_id = String(props[geoidKey] ?? '');
      const namelsadKey = resolveColumn(props, NAMELSAD_CANDIDATES);
      const name = String(props[namelsadKey] ?? '');
      // ocdSuffix = lowercased NAME slug, mirroring processLayer's 'county' case.
      const ocd_id = buildOcdId(abbrevUpper, layerDef.ocdKey, slugifyName(name));

      const upsertResult = await upsertGeofence(client, {
        geo_id,
        ocd_id,
        name,
        state: statefp,
        mtfcc: layerDef.mtfcc,
        geometryGeoJson: geom,
        runMakeValid: true, // unconditional in nationwide mode — see module doc above
      });
      if (upsertResult.inserted) totals.inserted_boundary++;
      else totals.already_exists++;

      if (layerDef.writeDistrictRow) {
        const districtResult = await insertDistrictIfMissing(client, {
          geo_id,
          ocd_id,
          name,
          state: abbrev,
          district_type: layerDef.district_type,
          mtfcc: layerDef.mtfcc,
        });
        if (districtResult.inserted) totals.inserted_district++;
      }
    } catch (err) {
      console.error(`  [county:nationwide] record error: ${(err as Error).message}`);
      totals.errors++;
    }
  });

  return totals;
}

// ─── CLI parsing (D-05, D-06) ────────────────────────────────────────────────

interface CliArgs {
  state: string;
  fips: string;
  layers: string[];
  dryRun: boolean;
  vintage: string;
  congress: string;
  /** county-layer-only nationwide load mode: `--nationwide` or `--fips ALL`. */
  nationwide: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') {
      args.dryRun = true;
      continue;
    }
    if (a === '--nationwide') {
      args.nationwide = true;
      continue;
    }
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    }
  }

  const stateRaw = typeof args.state === 'string' ? args.state.toUpperCase() : '';
  const fipsRaw = typeof args.fips === 'string' ? args.fips : '';
  const layersRaw = typeof args.layers === 'string' ? args.layers : '';
  const dryRun = args.dryRun === true;
  const vintage = typeof args.vintage === 'string' ? args.vintage : '2024';
  const congress = typeof args.congress === 'string' ? args.congress : '119';

  // Nationwide county mode: `--nationwide` or `--fips ALL` (case-insensitive).
  // County is the ONE layer sourced from a single national TIGER file; every
  // other layer stays state-scoped and must go through the normal --state/--fips path.
  const nationwide = args.nationwide === true || fipsRaw.toUpperCase() === 'ALL';

  if (nationwide) {
    if (!layersRaw) {
      process.stderr.write('--layers required: nationwide mode only supports --layers county\n');
      process.exit(1);
    }
    const nwLayers = layersRaw.split(',').map((s) => s.trim()).filter(Boolean);
    if (nwLayers.length !== 1 || nwLayers[0] !== 'county') {
      process.stderr.write(
        `--nationwide (or --fips ALL) only supports the county layer (got '${layersRaw}'). ` +
        `sldu/sldl/place/cd/etc. are state-scoped and require an explicit --state/--fips.\n`,
      );
      process.exit(1);
    }
    return { state: 'US', fips: 'ALL', layers: nwLayers, dryRun, vintage, congress, nationwide: true };
  }

  const state = stateRaw;
  const fips = fipsRaw;

  if (!state) {
    process.stderr.write('--state required (e.g. CA, TX, UT, IN)\n');
    process.exit(1);
  }
  if (!fips) {
    process.stderr.write('--fips required (e.g. 06, 48, 49, 18)\n');
    process.exit(1);
  }
  if (!(state in STATE_LAYER_ALLOWLIST)) {
    process.stderr.write(
      `unknown state: ${state}. Known: ${Object.keys(STATE_LAYER_ALLOWLIST).join(', ')}\n`,
    );
    process.exit(1);
  }
  // D-06 — exact error string
  if (!layersRaw) {
    process.stderr.write(
      `--layers required: specify a comma-separated subset of ${state}'s allowlist\n`,
    );
    process.exit(1);
  }

  const layers = layersRaw.split(',').map((s) => s.trim()).filter(Boolean);
  if (layers.length === 0) {
    process.stderr.write(
      `--layers required: specify a comma-separated subset of ${state}'s allowlist\n`,
    );
    process.exit(1);
  }

  const allowed = STATE_LAYER_ALLOWLIST[state];
  for (const layer of layers) {
    // D-05: hard-reject unsafe layers GLOBALLY before allowlist check
    if (UNSAFE_LAYERS.has(layer)) {
      process.stderr.write(
        `layer '${layer}' is in UNSAFE_LAYERS and is hard-rejected (PITFALLS.md UT-2). Aborting.\n`,
      );
      process.exit(1);
    }
    if (!allowed.has(layer)) {
      process.stderr.write(
        `layer '${layer}' not in allowlist for ${state}. Allowed: ${Array.from(allowed).join(', ')}\n`,
      );
      process.exit(1);
    }
    if (!(layer in LAYER_DISPATCH)) {
      process.stderr.write(
        `layer '${layer}' has no LAYER_DISPATCH entry (this is a code bug — add it to LAYER_DISPATCH).\n`,
      );
      process.exit(1);
    }
  }

  return { state, fips, layers, dryRun, vintage, congress, nationwide: false };
}

// ─── Main ────────────────────────────────────────────────────────────────────

/** What happened when the loader tried to refresh the child→county mapping. */
export type RefreshOutcome =
  | { kind: 'refreshed'; staleBefore: number; staleAfter: number }
  | { kind: 'failed'; reason: string };

const MANUAL_REFRESH = 'REFRESH MATERIALIZED VIEW CONCURRENTLY essentials.geofence_child_county;';

/**
 * The lines to print after a refresh attempt.
 *
 * 🔴 A FAILURE MUST BE LOUDER THAN A SUCCESS. Every way the call can fail — migration not applied,
 *    grant revoked, function renamed — ends in the same catch, and if that catch prints something
 *    reassuring the operator walks away believing the mapping is current while the dashboard shows
 *    jurisdictions with no county. That is precisely the condition nobody noticed for six nights.
 *
 * ⚠ A refresh that RAN and left rows stale is not a success with a caveat. It means the matview
 *   now agrees with the boundaries table and those children are still unmapped, so the cause is
 *   something other than staleness — report it, do not absorb it.
 */
export function refreshNotice(outcome: RefreshOutcome, insertedBoundaries: number): string[] {
  if (outcome.kind === 'refreshed' && outcome.staleAfter === 0) {
    return [
      '\n=== child→county mapping refreshed ===',
      `  ${insertedBoundaries} boundary/ies inserted; unmapped children ${outcome.staleBefore} → ${outcome.staleAfter}.`,
      '  Nothing to do.',
    ];
  }

  if (outcome.kind === 'refreshed') {
    return [
      '\n=== ⚠⚠ ACTION REQUIRED: the refresh ran and did NOT clear the backlog ===',
      `  Unmapped children ${outcome.staleBefore} → ${outcome.staleAfter}. The matview now agrees with`,
      '  essentials.geofence_boundaries, so staleness is NOT what is leaving these unmapped —',
      '  look at the geometry of the remaining rows rather than refreshing again.',
      '    npm run check:child-county -- --verbose   # names every one of them',
    ];
  }

  return [
    '\n=== ⚠ ACTION REQUIRED: the mapping was NOT refreshed ===',
    `  This run inserted ${insertedBoundaries} boundary/ies and the automatic refresh FAILED:`,
    `    ${outcome.reason}`,
    '  Until it is refreshed they show with NO county on the coverage dashboard, and the',
    '  nightly `child→county mapping` job will fail (it is schedule-only, so you may not',
    '  hear about it for a day). Run it yourself — as postgres, which owns the matview:',
    `\n  ${MANUAL_REFRESH}`,
    // Measured on prod 2026-09-24: 30,797 ms. Migration 1696's "~17 s" is stale, and quoting it
    // is what makes ev_api's 30 s statement_timeout look like comfortable headroom.
    '\n  ~31 s. Then confirm with:',
    '    npm run check:child-county   -> expect "stale 0"',
  ];
}

/**
 * Refresh the mapping through the SECURITY DEFINER function.
 *
 * 🔴 WHY A FUNCTION AND NOT THE STATEMENT. This loader connects as `ev_api`, and `ev_api` cannot
 *    refresh a matview owned by postgres — measured: "permission denied for materialized view".
 *    essentials.refresh_geofence_child_county() is owned by postgres, EXECUTE revoked from PUBLIC
 *    and granted to ev_api alone.
 *
 * ⚠ CONCURRENTLY inside a function is FINE, and the comment that used to sit here saying otherwise
 *   was wrong — that restriction belongs to CREATE INDEX CONCURRENTLY. Measured on prod 2026-09-24.
 *
 * Opens its own connection: main() closes the loader's client in a `finally` before the summary is
 * printed, and the refresh belongs after the summary where its result is the last thing on screen.
 */
export async function refreshChildCountyMapping(): Promise<RefreshOutcome> {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  try {
    await client.connect();

    // 🔴 WITHOUT THIS THE CALL ALWAYS TIMES OUT, AND IT IS NOT CLOSE. Measured on prod 2026-09-24:
    //    `ev_api` carries statement_timeout = 30s, and the refresh takes ~31 s (30,797 ms). The
    //    first live run failed with "canceling statement due to statement timeout" — the loader
    //    would have printed its ACTION REQUIRED fallback after every load, for ever, and the
    //    feature would have looked implemented while doing nothing.
    //
    // ⚠⚠ PUTTING THE SET ON THE FUNCTION DOES NOT WORK — measured, do not "tidy" it there. A
    //    function-level `SET statement_timeout` is applied when the function starts, but the
    //    timeout timer was already armed when the STATEMENT started, and changing the GUC does not
    //    reschedule it. Two probe functions, one with the SET and one without, both died at
    //    exactly 30 s. The timeout has to be raised on the connection, before the call.
    await client.query("SET statement_timeout = '600s'");

    const { rows } = await client.query(
      'SELECT stale_before, stale_after FROM essentials.refresh_geofence_child_county()',
    );
    if (rows.length === 0) return { kind: 'failed', reason: 'the refresh function returned no row' };
    return {
      kind: 'refreshed',
      staleBefore: Number(rows[0].stale_before),
      staleAfter: Number(rows[0].stale_after),
    };
  } catch (err) {
    return { kind: 'failed', reason: (err as Error).message };
  } finally {
    try { await client.end(); } catch { /* never connected, or already closed */ }
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  // ── Nationwide county mode: separate dispatch path (county layer only) ─────
  if (args.nationwide) {
    console.log(`[load-state-tiger] Mode: ${args.dryRun ? 'DRY-RUN (no DB writes)' : 'LIVE'} — NATIONWIDE county load`);
    console.log(`[load-state-tiger] Vintage: ${args.vintage}`);

    const layerDef = LAYER_DISPATCH.county;

    // Structural zero-write guarantee: the dry-run branch calls ONLY the
    // client-free count/validate helper. There is no `Client` construction
    // anywhere in this branch — not "unused", genuinely absent — so a
    // --dry-run invocation cannot open a DB connection, let alone write.
    if (args.dryRun) {
      const validation = await countAndValidateNationwideCounties(layerDef, args.vintage);
      console.log('\n=== Nationwide County Dry-Run Summary ===');
      console.log(`  Parsed (supported states + DC): ${validation.parsedCount}`);
      console.log(`  Territory/unmapped FIPS (excluded): ${validation.territoryCount}`);
      console.log(
        `  [dry-run] county:nationwide — would write rows for ${validation.parsedCount} records ` +
        `(ST_MakeValid unconditional; ${validation.territoryCount} territory records would be skipped). No DB writes made.`,
      );
      console.log('\nDRY-RUN complete — no database writes made.');
      process.exit(0);
    }

    // Live mode: the count/validate assertion above only ran on the dry-run
    // branch, which just returned. Here we haven't validated yet, so
    // processNationwideCounty (called below with a freshly-constructed
    // Client) re-runs count/validate itself BEFORE issuing any client.query —
    // the Client only becomes reachable for writes after that passes.

    if (!process.env.DATABASE_URL) {
      process.stderr.write('ERROR: DATABASE_URL is not set\n');
      process.exit(1);
    }

    const nwClient = new Client({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    });
    await nwClient.connect();

    let totals: NationwideCountyTotals;
    try {
      totals = await processNationwideCounty(nwClient, layerDef, args.vintage, false);
    } finally {
      await nwClient.end();
    }

    console.log('\n=== Nationwide County Summary ===');
    console.log(`  Inserted (boundaries): ${totals.inserted_boundary}`);
    console.log(`  Inserted (districts):  ${totals.inserted_district}`);
    console.log(`  Already existed:       ${totals.already_exists}`);
    console.log(`  Skipped (territory/unmapped FIPS): ${totals.skipped}`);
    console.log(`  Errors:                ${totals.errors}`);
    console.log('\nLoad complete.');
    console.log('Verify with:');
    console.log(
      `  SELECT COUNT(*) FROM essentials.geofence_boundaries WHERE mtfcc = 'G4020';`,
    );
    return;
  }

  // Sanity: confirm FIPS_TO_STATE round-trips. Catches typos like --state CA --fips 48.
  const expectedAbbrev = (FIPS_TO_STATE[args.fips] ?? '').toUpperCase();
  if (expectedAbbrev && expectedAbbrev !== args.state) {
    process.stderr.write(
      `--state ${args.state} does not match --fips ${args.fips} (FIPS_TO_STATE says ${expectedAbbrev})\n`,
    );
    process.exit(1);
  }

  console.log(`[load-state-tiger] Mode: ${args.dryRun ? 'DRY-RUN (no DB writes)' : 'LIVE'}`);
  console.log(`[load-state-tiger] State: ${args.state} (FIPS ${args.fips})`);
  console.log(`[load-state-tiger] Layers: ${args.layers.join(', ')}`);
  console.log(`[load-state-tiger] Vintage: ${args.vintage}, Congress: ${args.congress}`);

  // Dry-run short-circuits BEFORE opening any DB client. Since 4a0f8dad, each
  // per-layer processLayer() call under --dry-run still downloads and
  // extracts the layer's shapefile, runs the STATE_CITY_ASSERTIONS gate and
  // the per-state EXPECTED_*_MTFCC pre-flight assertion, then returns
  // immediately BEFORE the record-streaming/write pass. So --dry-run DOES
  // perform network and disk I/O (cached under .tmp-tiger-*) and CAN FAIL on
  // a bad expected count -- that's the point: before 4a0f8dad those
  // assertions were unreachable under --dry-run for every state.
  if (args.dryRun) {
    console.log('\n[dry-run] Would process layers:');
    // Pass `null as unknown as Client` so processLayer's signature stays honest;
    // the dry-run branch returns BEFORE any client method is invoked.
    const dryClient = null as unknown as Client;
    for (const layer of args.layers) {
      const def = LAYER_DISPATCH[layer];
      console.log(`  ${layer} (mtfcc=${def.mtfcc}, ocdKey=${def.ocdKey}) — ${def.urlTemplate(args.vintage, args.fips, args.congress)}`);
      await processLayer(dryClient, layer, args.fips, def, args.vintage, args.congress, true);
    }
    console.log('\nDRY-RUN complete — no database writes made.');
    process.exit(0);
  }

  if (!process.env.DATABASE_URL) {
    process.stderr.write('ERROR: DATABASE_URL is not set\n');
    process.exit(1);
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  const grandTotals: LayerTotals = {
    inserted_boundary: 0,
    inserted_district: 0,
    already_exists: 0,
    skipped: 0,
    errors: 0,
  };
  const perLayer: Array<{ layer: string; totals: LayerTotals }> = [];

  try {
    for (const layer of args.layers) {
      console.log(`\n── ${layer} (${LAYER_DISPATCH[layer].mtfcc} → ${LAYER_DISPATCH[layer].district_type}) ──`);
      try {
        const totals = await processLayer(
          client,
          layer,
          args.fips,
          LAYER_DISPATCH[layer],
          args.vintage,
          args.congress,
          args.dryRun,
        );
        perLayer.push({ layer, totals });
        grandTotals.inserted_boundary += totals.inserted_boundary;
        grandTotals.inserted_district += totals.inserted_district;
        grandTotals.already_exists += totals.already_exists;
        grandTotals.skipped += totals.skipped;
        grandTotals.errors += totals.errors;
      } catch (err) {
        console.error(`\n[load-state-tiger] FAILED on layer '${layer}': ${(err as Error).message}`);
        throw err;
      }
    }
  } finally {
    await client.end();
  }

  console.log('\n=== Per-shapefile Summary ===');
  for (const { layer, totals } of perLayer) {
    const def = LAYER_DISPATCH[layer];
    console.log(`\n  ${layer} (${def.mtfcc} → ${def.district_type}):`);
    console.log(`    Inserted (boundaries): ${totals.inserted_boundary}`);
    console.log(`    Inserted (districts):  ${totals.inserted_district}`);
    console.log(`    Already existed:       ${totals.already_exists}`);
    console.log(`    Skipped (placeholder): ${totals.skipped}`);
    console.log(`    Errors:                ${totals.errors}`);
  }

  console.log('\n=== Grand Total ===');
  console.log(`  Inserted (boundaries): ${grandTotals.inserted_boundary}`);
  console.log(`  Inserted (districts):  ${grandTotals.inserted_district}`);
  console.log(`  Already existed:       ${grandTotals.already_exists}`);
  console.log(`  Skipped (placeholder): ${grandTotals.skipped}`);
  console.log(`  Errors:                ${grandTotals.errors}`);

  console.log('\nLoad complete.');
  console.log('Verify with:');
  console.log(
    `  SELECT mtfcc, COUNT(*) FROM essentials.geofence_boundaries\n   WHERE state = '${args.fips}' GROUP BY mtfcc ORDER BY mtfcc;`,
  );

  // Nothing else in the codebase refreshes essentials.geofence_child_county — it is only READ, by
  // coverageMapService, and only CHECKED, by scripts/check-child-county-mapping.mjs. So inserting
  // boundaries here leaves it stale, every affected jurisdiction shows with NO county on the
  // coverage dashboard, and the nightly goes red until somebody refreshes it by hand.
  //
  // 🔴 ASKING WAS NOT ENOUGH. This block used to print ACTION REQUIRED and stop. It went unread
  // after the 2026-08-14 Washington load (281 places, CI red until refreshed by hand) and again
  // after the 2026-09-18..20 loads — 5,155 children, SIX consecutive red nightlies, cleared only
  // on 09-23. A message whose whole job is to be noticed has now failed twice, so the loader does
  // the refresh itself.
  //
  // ⚠ `inserted_boundary > 0` already excludes --dry-run: the dry-run path returns before the
  //   write pass, so nothing is counted as inserted.
  if (grandTotals.inserted_boundary > 0) {
    const outcome = await refreshChildCountyMapping();
    for (const line of refreshNotice(outcome, grandTotals.inserted_boundary)) console.log(line);

    // Every inserted boundary bumped essentials.geofence_version (CC_0511), so every
    // stored overlap answer is now superseded — correctly, but that means the next
    // visitor to ANY state pays the cold recompute, 3.3 s for California, until
    // something warms it again.
    //
    // 🔴 THIS IS THE ONLY MECHANISM THAT CAN RUN HERE. Neither a loader script nor a
    // migration can invoke a Render cron job, so without this call the 53 states sit
    // cold for up to a whole schedule interval after exactly the event that cooled
    // them. The warm job is importable precisely so this line can exist.
    //
    // Non-fatal: a load that succeeded must not report failure because the warm-up
    // did. The dry-run path never reaches here (`inserted_boundary` stays 0).
    try {
      const { warmGeoOverlapPairs } = await import('../src/lib/geoOverlapWarm.js');
      const warm = await warmGeoOverlapPairs();
      console.log(
        `[load-state-tiger] geo-overlap warm: version=${warm.version} computed=${warm.computed} ` +
          `alreadyCurrent=${warm.alreadyCurrent} swept=${warm.swept}`,
      );
    } catch (err) {
      console.warn('[load-state-tiger] geo-overlap warm failed — the load itself is fine:', err);
    } finally {
      // That import opened the shared pool. Close it, or this script never exits.
      try {
        const { pool } = await import('../src/lib/db.js');
        await pool.end();
      } catch {
        /* nothing to close */
      }
    }
  }
}

// Only auto-run when executed directly (`npx tsx scripts/load-state-tiger-boundaries.ts ...`).
// Guards against side effects (main() calling process.exit) when this module is
// imported for unit testing pure helpers like slugifyName.
const isMainModule = (() => {
  try {
    // Must use pathToFileURL, NOT a `file://${argv[1]}` template. On Windows
    // argv[1] is a backslash drive path (C:\...\x.ts) while import.meta.url is
    // file:///C:/.../x.ts — the template can never match, so main() silently
    // never ran and every invocation exited 0 with no output.
    return import.meta.url === pathToFileURL(process.argv[1]).href;
  } catch {
    return false;
  }
})();
if (isMainModule) {
  main().catch((err) => {
    console.error('[load-state-tiger] Fatal error:', err);
    process.exit(1);
  });
}

// ─── Exports for testing (no-op at runtime) ──────────────────────────────────
export type { NationwideCountyRecordSource, LayerDef };
export {
  STATE_LAYER_ALLOWLIST,
  STATE_CITY_ASSERTIONS,
  STATE_RUN_MAKEVALID,
  UT_TRIBE_NAMELSAD_ALLOWLIST,
  UNSAFE_LAYERS,
  FIPS_TO_STATE,
  LAYER_DISPATCH,
  NAMELSAD_CANDIDATES,
  GEOID_CANDIDATES,
  buildOcdId,
  resolveColumn,
  slugifyName,
  processLayer,
  processNationwideCounty,
  countAndValidateNationwideCounties,
  NATIONWIDE_COUNTY_COUNT_BOUNDS,
  downloadWithRedirects,
  extractZip,
  streamShapefile,
  upsertGeofence,
  insertDistrictIfMissing,
  parseArgs,
};
