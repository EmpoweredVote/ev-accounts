# Nebraska county banner credit lines — 81 keeps, generated 2026-12-07

Paste these into `CURATED_COUNTY` in the essentials repo's `src/lib/buildingImages.js`, each
immediately above its own `'<geoid>': { … }` entry. They are the one shape
`scripts/gen-banners-json.mjs` parses.

🔴 **AN UNPARSEABLE CREDIT LINE SHIPS SILENTLY** — the generator still exits 0 and reports
`unparsed 0`, and the asset lands in `uncredited` with no credit at all. After pasting, run
`node scripts/gen-banners-json.mjs` and **read the counts**: `credited` must rise by 81 and
`uncredited` must not move.

Produced by `npm run banners:credits --prefix backend -- <rows.json>`, which refuses rather
than skips: every line below was parsed back with the generator's own reading rules before it
was written, and the run exits non-zero if any row cannot make a readable line.

⚠ **The `(WxH, anchor N)` tail is a note to a human, not a field.** The parser stops at the
licence; the parenthesis is stripped. W and H are the SOURCE dimensions and the anchor is the
operator's own vertical crop, both carried so a later reader can check a crop without a query.

🔴 **PAWNEE COUNTY (31133) CANNOT MAKE A 1700x540 BANNER.** Its source is 1478x1971 — portrait,
and 222px narrower than the banner. Every other one of the 81 can be cropped without upscaling.
The credit line is here because the photograph was chosen; the crop step has to deal with it.

🔴🔴 **AND ON 2026-12-07 THE CROP STEP FOUND THE REAL PROBLEM: THE PHOTOGRAPH IS OF COLORADO.**
The Pawnee Buttes are in the Pawnee National Grassland, Weld County, Colorado — the file says so
in its own categories, and the Flickr original it was copied from is titled "pawnee buttes |
northeastern colorado, closer to nebraska th…". It is the ONLY one of the 81 that was placed by
caption rather than by coordinate. 🔴 **DO NOT PASTE THE pawnee-county-ne LINE.** Nothing was
uploaded for 31133.

✅ **AND THE COUNTY IS NOW `exhausted` — `CC_0603`, 2026-12-07.** 31133 no longer names a
photograph at all: `chosen_title`, `vertical_anchor` and `focus` are NULL on prod. The line
below is kept only as the record of what was withdrawn and why. 🔴 **It is not a pending credit
line and it must never reach `buildingImages.js`** — Nebraska ships 80 counties, not 81.

  //   adams-county-ne - Showboat Blvd N of Hackberry St, Pauline, Nebraska | Ammodramus | CC0 (2558x999, anchor 0.50)
  //   antelope-county-ne - Elgin, Nebraska 2nd from Cedar 1 | Ammodramus | CC0 (2373x883, anchor 0.13)
  //   banner-county-ne - Banner County N buttes 3 | Ammodramus | Public domain (2560x1305, anchor 0.42)
  //   boone-county-ne - Cedar River at Nebraska Hwy 56 crossing US | Ammodramus | CC0 (2434x1561, anchor 0.24)
  //   boyd-county-ne - Ponca Creek bridge, 505 Ave, Boyd Co, Nebraska, from NW 1 | Ammodramus | CC0 (2392x1155, anchor 0.07)
  //   brown-county-ne - Niobrara River under Norden Bridge | Ammodramus | Public domain (2560x1920, anchor 0.28)
  //   buffalo-county-ne - Elm Creek, Nebraska down US30 1 | Ammodramus | Public domain (2560x1041, anchor 0.41)
  //   burt-county-ne - Logan Creek site historical marker (Burt County, Nebraska) 1 | Ammodramus | CC0 (2476x1278, anchor 0.32)
  //   butler-county-ne - Butler County, NE Oak Creek descent ruts overview 1 | Ammodramus | CC0 (2560x1401, anchor 0.10)
  //   cass-county-ne - Nehawka Public Library from W 1 | Ammodramus | CC0 (1956x1073, anchor 0.48)
  //   cedar-county-ne - Magnet, Nebraska Main from Park 1 | Ammodramus | Public domain (2307x871, anchor 1.00)
  //   chase-county-ne - 2022 06 07 Lamar NE-8533 | NOAA NSSL | CC BY 2.0 (6000x4000, anchor 0.71)
  //   cherry-county-ne - County Line Bridge Cherry Co NE looking west wide view | SharonPapierdreams | CC BY-SA 4.0 (4388x2925, anchor 0.50)
  //   cheyenne-county-ne - Brownson, Nebraska from SW | Ammodramus | Public domain (2371x980, anchor 0.50)
  //   clay-county-ne - Harvard Carnegie Library Clay Co NE east facade | SharonPapierdreams | CC BY-SA 4.0 (5075x3383, anchor 0.53)
  //   colfax-county-ne - Schuyler Downtown Historic District Colfax Co NE 1123 A St | SharonPapierdreams | CC BY-SA 4.0 (2201x1467, anchor 0.99)
  //   cuming-county-ne - Elkhorn River bridge at Beemer 1 | Ammodramus | Public domain (2420x1258, anchor 0.03)
  //   custer-county-ne - Middle Loup River below Arcadia Dam | Ammodramus | Public domain (2466x1048, anchor 0.00)
  //   dakota-county-ne - Dakota County Courthouse (Nebraska) 3 center | Ammodramus | Public domain (2473x1102, anchor 0.36)
  //   dawes-county-ne - Crawford, Nebraska 2nd St from Main | Ammodramus | Public domain (2494x1256, anchor 0.87)
  //   dawson-county-ne - Gothenburg Sod House Museum plow | Ammodramus | CC0 (2340x1372, anchor 0.26)
  //   deuel-county-ne - Sudman Neuman Hs NE | Smallbones | CC0 (2395x1596, anchor 0.82)
  //   dodge-county-ne - North Bend, Nebraska Main Street 1 | Ammodramus | Public domain (2368x1255, anchor 1.00)
  //   douglas-county-ne - Millard Airport entrance | Declan M Martin | Public domain (3669x1410, anchor 0.50)
  //   dundy-county-ne - ArikareeBreaks | SamuelNelsonGISP | CC0 (4032x3024, anchor 0.50)
  //   fillmore-county-ne - Fillmore County, NE T8N R1W S8 NW quarter pan from W b | Ammodramus | CC0 (2465x1147, anchor 0.50)
  //   franklin-county-ne - NebraskaHWY44 | SamuelNelsonGISP | CC0 (4032x3024, anchor 0.42)
  //   furnas-county-ne - Arapahoe, Nebraska downtown 3.1 | Ammodramus | Public domain (2450x1030, anchor 0.98)
  //   gage-county-ne - Big Indian Creek Bridge 2 | SharonPapierdreams | CC BY-SA 4.0 (1800x1197, anchor 0.18)
  //   garden-county-ne - Windlass Hill ravine DS 1 | Ammodramus | CC0 (2560x1788, anchor 0.00)
  //   garfield-county-ne - Calamus River at NE96 DS | Ammodramus | Public domain (2484x1704, anchor 0.23)
  //   grant-county-ne - Wolfenberger Lakes, Nebraska 01 | Z3lvs | CC0 (8064x4536, anchor 0.09)
  //   hall-county-ne - Lake 2 Mormon Island SRA Nebraska 2024 | Larry D. Moore | CC BY 4.0 (3556x2000, anchor 0.05)
  //   hamilton-county-ne - Aurora, Nebraska | Quintin Soloviev | CC BY 4.0 (7488x5349, anchor 0.35)
  //   harlan-county-ne - Prairie Dog Creek Bridge 6 | Ammodramus | Public domain (2354x1520, anchor 0.41)
  //   hayes-county-ne - Hayes Center, Nebraska Tate Street 2 | Ammodramus | Public domain (2089x960, anchor 0.52)
  //   hitchcock-county-ne - Massacre Canyon monument from SW 1 | Ammodramus | Public domain (2378x1271, anchor 0.00)
  //   holt-county-ne - Spencer Dam (Nebraska) 2 | Ammodramus | Public domain (2468x1193, anchor 0.10)
  //   hooker-county-ne - Chiappa 60622-3 TryonNE | NOAA NSSL | CC BY 2.0 (4032x3024, anchor 0.85)
  //   jefferson-county-ne - FOLLOW THE LEADER - panoramio | TEDBARTH | CC BY-SA 3.0 (5959x3946, anchor 0.56)
  //   johnson-county-ne - Tecumseh Historic District Johnson Co NE Johnson County Courthouse 351 Broadway St looking southeast | SharonPapierdreams | CC BY-SA 4.0 (5393x3595, anchor 0.97)
  //   kearney-county-ne - Minden, Nebraska Thorne bldg block | Ammodramus | Public domain (2133x959, anchor 0.99)
  //   keith-county-ne - "Main Street" Roscoe, Nebraska 7-24-13l (10784219684) | inkknife_2000 (7.5 million views +) | CC BY-SA 2.0 (1836x1090, anchor 0.53)
  //   keya-paha-county-ne - Keya Paha River from above Lewis Bridge 2 | Ammodramus | CC0 (2482x1677, anchor 0.00)
  //   kimball-county-ne - Kimball, Nebraska Chestnut from RR overpass | Ammodramus | Public domain (2560x1117, anchor 0.70)
  //   knox-county-ne - Standing Bear Bridge 3 | Ammodramus | Public domain (2560x1604, anchor 0.00)
  //   lancaster-county-ne - Lincoln, Nebraska Haymarket 8th and P NW corner 1 | Ammodramus | CC0 (2560x1262, anchor 1.00)
  //   lincoln-county-ne - Fort Site 2016-07-12 183 | Chris Light | CC BY-SA 4.0 (3264x1832, anchor 0.50)
  //   mcpherson-county-ne - 2022 June06 TORUS McPherson County Nebraska-8335 | NOAA NSSL | CC BY 2.0 (6000x4000, anchor 0.50)
  //   madison-county-ne - Cowboy Trail E of Broken Bridge Rd | Ammodramus | Public domain (2560x1160, anchor 0.50)
  //   merrick-county-ne - Businesses-Central City, NE | Myotus | CC0 (3783x1882, anchor 1.00)
  //   morrill-county-ne - Camp Clarke bridge site view from N | Ammodramus | CC0 (2560x1190, anchor 0.00)
  //   nance-county-ne - Cedar River S of Belgrade, Nebraska US | Ammodramus | CC0 (2433x1774, anchor 0.12)
  //   nemaha-county-ne - Indian Cave State Park DSC 0435 (5585918789) | Dick Clark | CC BY 2.0 (2896x1944, anchor 0.59)
  //   nuckolls-county-ne - NebraskaHWY14 | SamuelNelsonGISP | CC0 (3742x2808, anchor 0.52)
  //   otoe-county-ne - Nebraska City, N side 1st Corso, E from 9th Street | Ammodramus | CC0 (2552x1001, anchor 1.00)
  //   pawnee-county-ne - Pawnee Butte Nebraska | Jeff Ruane | CC BY 2.0 (1478x1971, anchor 0.40)
  //   perkins-county-ne - Venango Public School Perkins Co Nebraska north and west facade | SharonPapierdreams | CC BY-SA 4.0 (2036x1357, anchor 0.75)
  //   phelps-county-ne - Hist Platte Valley (US 183) nr I-80 exit 257 2016-07-12 1343 Pony Express Monument | Chris Light | CC BY-SA 4.0 (4394x2792, anchor 0.50)
  //   platte-county-ne - Duncan, Nebraska 02-Business area | Myotus | CC0 (4023x2313, anchor 1.00)
  //   polk-county-ne - Clarks site (Polk Co NE) pan 3 of 9 | Ammodramus | CC0 (2560x1920, anchor 0.23)
  //   red-willow-county-ne - McCook AFB S buildings 1 | Ammodramus | Public domain (2560x1071, anchor 0.50)
  //   richardson-county-ne - Flooding in Rulo, Neb. (5846530366) | Kansas City District U.S. Army Corps of Engineers | Public domain (3657x2370, anchor 0.50)
  //   rock-county-ne - Niobrara River at NE7 US | Ammodramus | Public domain (2560x1399, anchor 0.18)
  //   saline-county-ne - Downtown Wilber, Nebraska | Ammodramus | Public domain (2560x1154, anchor 0.80)
  //   sarpy-county-ne - Bellevue Medical center 2014 (cropped) | midnightcomm | CC BY 2.0 (2560x1264, anchor 0.44)
  //   saunders-county-ne - Colon, Nebraska Spruce Street | Ammodramus | Public domain (2594x958, anchor 1.00)
  //   scotts-bluff-county-ne - Marquis Opera House (Scottsbluff) from SW 1 | Ammodramus | Public domain (2536x1325, anchor 0.86)
  //   seward-county-ne - Tamora, Nebraska from NE | Ammodramus | Public domain (2156x823, anchor 0.50)
  //   sheridan-county-ne - Cowboy Trail near Rushville, NE | Xsramo | CC BY-SA 4.0 (4032x1960, anchor 0.00)
  //   sherman-county-ne - Sweetwater archaeological site (Nebraska) (6) | Ammodramus | CC0 (2560x1362, anchor 0.04)
  //   sioux-county-ne - Orella, Nebraska, USA | Hanyou23 | CC BY-SA 4.0 (4320x2880, anchor 0.57)
  //   thayer-county-ne - USHWY81inNebraska | SamuelNelsonGISP | CC0 (3816x2817, anchor 0.50)
  //   thomas-county-ne - Sand Hills Grassland Near Seneca, Nebraska 06 | Z3lvs | CC0 (4032x2268, anchor 0.00)
  //   thurston-county-ne - Pender, Nebraska Logan Creek bridge 2 | Ammodramus | Public domain (2464x1265, anchor 0.94)
  //   valley-county-ne - North Loup River near Elyria DS | Ammodramus | Public domain (2519x1470, anchor 0.00)
  //   washington-county-ne - George A Marshall House Arlington NE front | SharonPapierdreams | CC BY-SA 4.0 (2823x1882, anchor 0.90)
  //   wayne-county-ne - Hoskins, Nebraska downtown 1 | Ammodramus | Public domain (2560x1031, anchor 1.00)
  //   webster-county-ne - Guide Rock, Nebraska downtown 4 | Ammodramus | Public domain (2560x1222, anchor 0.91)
  //   wheeler-county-ne - Ericson, Nebraska downtown 2 | Ammodramus | Public domain (2386x1036, anchor 0.97)
  //   york-county-ne - Crossing the Plains York Co NE looking north northeast | SharonPapierdreams | CC BY-SA 4.0 (5282x3521, anchor 0.57)
