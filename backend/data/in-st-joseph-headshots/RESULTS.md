# St. Joseph County, Indiana — headshots

Applied 2026-12-01 by `CC_0570`. First slice of the Indiana headshot push (MadVoters priority).

## Result: 3 imported, 27 unavailable

| | |
|---|---|
| Officials with no headshot | 30 |
| Official portrait published by the county | **3** |
| Imported | **3** |
| No official portrait exists to source | **27** |

Imported: **Carl H. Baxmeyer** (Commissioner D1), **Rafael Morton** (Commissioner D2),
**Anthony "Tony" Hazen** (Commissioner D3).

## 🔴 3 of 30 is the ceiling, not where the search stopped

St. Joseph County's own site publishes a portrait for its three Commissioners and **nobody else**.
The County Council page does not even list its members by name. The Assessor, Auditor, Treasurer,
Recorder, Clerk, Coroner, Surveyor and Prosecuting Attorney pages carry only site chrome — social
icons, a banner, the logo.

⚠ **That was checked twice, because a uniform answer is a broken detector.** A `curl` sweep of
eight department pages returned the *same four image IDs every time*, which is the signature of
chrome rather than a finding. Re-reading a fully rendered page in a browser agreed: no portraits.
Both mechanisms, same answer.

**What a body publishes is a finding, not a search failure.** The 27 below are recorded as
unavailable rather than hunted for on campaign sites or social media, which the licence rules
exclude.

Michael Castellon · Victor Cummings · Autumn Kaylor · John Murphy · Amy Rolfes · Stephanie Ball ·
William Redman · Patricia Jordan · Joseph G. Thomas · Mike Hamann · Amy Drake · Ranjan Rohatgi ·
Daniel J. Schaetzle · Jan Cervelli · Jennifer Shabazz · Diana L. Hess · Lori A. Camp ·
Randall L. Figg · Mark A. Catanzarite · Bryan Tanner · Andy Rutten · Amy Suzanne Cressy ·
Kenneth P. Cotter · Candace Brown · Scott Ruszkowski · Derek D. Dieter · Mary Beth Wisniewski

## 🔴 The targeting that picked this county was backwards

This county was chosen for having the **largest** headshot gap among big Indiana counties (30 of
30). That turned out to be close to the wrong criterion.

**Gap size largely measures a county's publishing habits, not our coverage debt.** `CC_0548` and
`CC_0552` already harvested every county that publishes portraits, so the counties still sitting at
100% missing are disproportionately the ones that publish none:

- **Monroe County** — 1 of 27 missing. Monroe publishes.
- **St. Joseph** — 30 of 30. Publishes 3 portraits in total.
- **Hamilton** — 23 of 25. Its council page offers a **group photo** (614×204), which is not a
  headshot.

▶ **Rank counties by what their site publishes, not by the size of the hole.** Ranking by gap
selects for the counties where the least is obtainable.

## Sourcing and review

Source: `https://www.sjcindiana.gov/402/Board-of-Commissioners`, reached from the site's Government
section. Not a guessed URL — `sjcindiana.gov` is the host `CC_0540` cited when it seeded this
county's roster.

🔴 **Each portrait was matched to a person by the name in its own `alt` text**, never by position:
`Carl Baxmeyer2`, `Photo - Rafael Morton`, `Tony Hazen_400`. A positional filename (`D1.jpg`,
`1.png`, a bare UUID) is the off-by-one class; none of these is positional. All three were reviewed
on a labelled contact sheet: three distinct men, faces present, no seals, badges, buildings or
group shots.

| person | documentId | original | 4:5 crop | scale |
|---|---|---|---|---|
| Baxmeyer | 57000 | 333×373 | 298×373 | **×2.01** — enlarged, visibly soft |
| Morton | 66188 | 889×1207 | 889×1111 | ×0.67 — reduced |
| Hazen | 60996 | 400×490 | 392×490 | ×1.53 — enlarged |

⚠ Morton's 4:5 window sits close to his hairline. Reviewed and accepted; noted so a later re-crop
knows it was a decision, not an oversight.

Uploaded as **new** objects (`x-upsert: false`); each public copy re-downloaded and sha256-compared
against the local file — all three identical. A negative control (a non-existent object name)
correctly failed, so the comparison can detect a miss. Hashes in `uploaded.json`.

⚠ **Not done:** the rendered-page check. Both database locations were verified and the CDN serves
600×750 RGB JPEGs that decode, but no Essentials profile page was loaded to read the actual
`<img>`. That check remains owed.

## Licence: `unknown`, which is a reading rather than a shrug

🔴 St. Joseph County publishes **no reuse policy**. Its page titled "Privacy Policy" is a *social
media* policy; clause 4.3 — "The County shall have full permission or rights to any content posted
by the County, including photographs and videos" — asserts the **County's own** rights over what it
posts and grants nothing to anyone else. Silence is not a grant.

🔴 **An Indiana county is not a federal body**, so 17 U.S.C. § 105 does not apply and
`us_government_work` would be wrong — the exact error `CC_0569` removed from 82 Nevada rows the
same day.

## Flagged, not fixed: Indiana's licence column is worse than Nevada's was

Measured on production 2026-12-01, across images belonging to Indiana officeholders:

| value in `photo_license` | images |
|---|---|
| NULL | 375 |
| a **paragraph of prose** (>40 chars) | 282 |
| `OFFICIAL chamber (iga.in.gov) (iga)` | 124 |
| `press_use` | 62 |
| `unknown` | 31 |
| source labels — `Allen directory`, `FW council`, `Gary council`, `Lake commissioners` | 25 |

Most of those are **source names sitting in a licence field**, so no query can ask what we are
allowed to do with an image. `CC_0548` established the prose convention in good faith; this file
deliberately diverges and writes the fixed `CC_0328` vocabulary, putting provenance in
`photo_origin_url` and in this document instead.

**This is the same defect class as the Nevada `us_government_work` claim, and larger.** Not fixed
here — it needs its own pass, and unlike Nevada's it cannot be resolved by a predicate over office
titles, because recovering a real licence means re-reading each source.
