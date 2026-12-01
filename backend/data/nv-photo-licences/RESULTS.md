# Nevada photo licences — what was wrong, what CC_0569 fixed, what is still owed

Applied 2026-12-01 by `CC_0569`. Per-row pre-images in `BEFORE.json` (89 rows); regenerate or
re-check with `node scripts/dump-nv-photo-licence-preimage.mjs [--check]`.

## The defect

🔴 **`us_government_work` is a statement about 17 U.S.C. § 105, and § 105 covers only *federal*
works.** A state legislature, a county commission and a city council are not the federal
government. On those rows the label is not merely unverified — it is **wrong**, and it tells the
public they may freely reuse photographs nobody cleared.

Nevada carried **82** such rows: Assemblymembers, State Senators, Clark County Commissioners, Las
Vegas and North Las Vegas council members, mayors. Not one of them has ever held a federal office —
`CC_0569`'s assertion P4 proves that from the office titles rather than from anyone's reading of
the list.

## What changed — 89 rows

| group | was | became | rows |
|---|---|---|---|
| G1 | `us_government_work` on non-federal officials | `unknown` | 82 |
| G2 | `public_domain`, no origin, non-federal | `unknown` | 4 |
| G3 | `cc_by-sa_3.0`, no origin at all | `unknown` | 1 |
| G4 | *empty*, official congressional portrait with origin | `public_domain` | 2 |

**G2** was Aaron Ford (Attorney General), Cisco Aguilar (Secretary of State), Stavros Anthony
(Lieutenant Governor), Pamela Goynes-Brown (Mayor) — the same false legal claim in a different word.

**G3** was Andy Matthews (Controller): a specific CC *version* asserted with nothing to check it
against. This is the exact shape the find-headshots skill warns about — 184 rows once carried an
unverifiable CC BY-SA claim because a default was guessed.

**G4** was Catherine Cortez Masto and Jacky Rosen, both U.S. Senators, both with a recorded
`unitedstates.github.io` origin. Genuine federal works, and **318 images from that same source
already carry `public_domain`**. This is the only group where the file *adds* a claim, and the only
one where the evidence supports one.

## Why `unknown` is an answer, not a surrender

For the **49 Nevada Legislature rows this is the researched answer.** `leg.state.nv.us` publishes
**no usage policy**, and its own disclaimer URL answers **503**. Established 2026-12-01 while
importing Daniel Andrews — who was already, correctly, the one Nevada legislator marked `unknown`.
**Silence is not a grant.** For the county and city rows, no policy was read by anyone.

🟢 **`unknown` is findable by the query that looks for missing provenance. A guessed licence is
not.** The migration converts 87 invisible wrong answers into 87 visible open questions.

## Deliberately not touched

⚠ **16 Nevada rows carry `press_use` with no origin.** They are **unverifiable but not false**:
`press_use` records that a publisher offered the image for press use, and nothing about the office's
legal status disproves that — which is exactly how G1 *can* be disproved. Rewriting them to
`unknown` would replace what the original researcher believed with what I believe, on no evidence
either way. `CC_0569`'s assertion A5 proves all 16 survive untouched.

They remain an open backlog, listed here as **defects owed a re-source, not as acceptances**:

Brenda Zamora · Carrie Cox · Dan H. Stewart · Emily Stevens · Irene Bustamante Adams ·
Isaac Barron · Isaac E. Barrón · Jim Seebock · Linda P. Cavazos · Lorena Biassotti ·
Lydia Dominguez · Michelle Romero · Monica Larson · Richard Cherchio · Ruth Garcia-Anderson ·
Scott Black

Also untouched and **correct**: Zach Conine (`cc_by_2.0`) and Joe Lombardo (`cc_by-sa_3.0`), both
carrying a proper Wikimedia Commons **file description page** as origin — the right shape — and the
four Nevada U.S. Representatives already on `public_domain` with congressional origins.

## 🔴 This is not a Nevada problem — 234 rows in other states are still wrong

Nationally **326** images carried `us_government_work` before this migration; **244** remain.

| | rows | correct? |
|---|---|---|
| U.S. Supreme Court portraits | 9 | ✅ genuinely federal |
| Non-federal officials in other states | **234** | ❌ same defect as Nevada's 82 |

By state, as measured 2026-12-01 **before** this migration: **WI 131** (all with an origin, so
re-checkable), **AZ 95**, NV 68→0, **OR 5**, **CA 3**. (Those counts scope to current officeholders;
Nevada's true figure was 82 once past officeholders were included, so the others are likely
undercounts too.)

⚠ **A correction worth recording, because it nearly became a finding.** An earlier pass of this
analysis concluded the label was *"100% wrong wherever it appears — no federal officeholder image
uses it."* That was false. The federal-title list it used contained no **judicial** titles, so the
9 Supreme Court portraits — where the claim is correct — were invisible to it. The fix was to name
the discriminating field explicitly and include `Associate Justice` / `Chief Justice`.
▶ **A predicate that classifies people by job title is only as good as its list of job titles**, and
a uniform result ("all wrong") is the shape that should have prompted the re-check.

## Scope note

"Nevada" means **any** office term in a Nevada office, **current or past**. A narrower "currently
holds a Nevada office" scope was measured first and **missed 14 rows** carrying the identical false
claim — Melissa R. Hardy, Selena Torres-Fossett, Steve Yeager, Sandra Jauregui and others whose
terms closed in the 2026 transition. A departed officeholder does not get to keep a wrong licence.
