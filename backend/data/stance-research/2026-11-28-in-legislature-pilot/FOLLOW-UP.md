# Indiana legislature stance pilot — follow-up (LegiScan pass)

The four pilot batches are research files only. Nothing was written to the database. This note lists
what is owed so the work can continue on any machine.

| Batch | People |
|---|---|
| `2026-11-28-in-legislature-pilot` | Rodric D Bray, Shelli Yoder, Philip Giaquinta |
| `2026-11-29-in-legislature-pilot-2` | Matt Pierce, Fady Qaddoura, Mike Bohacek |
| `2026-11-29-in-legislature-pilot-3` | Jim Lucas, Ben Smaltz, Matt Lehman |
| `2026-11-29-in-legislature-pilot-4` | Susan Glick, Chris Garten, Edward Delaney |
| `2026-11-29-in-legislature-pilot-5` | Spencer Deery, Chris Campbell, Jeffrey Thompson |
| `2026-11-29-in-legislature-pilot-6` | Ryan Mishler, Eric A Koch, Greg Taylor |
| `2026-11-29-in-legislature-pilot-7` | Timothy Wesco, Joanna King, Peggy Mayfield |
| `2026-11-29-in-legislature-pilot-8` | Carey Hamilton, Cherrish Pryor, Rodney Pol |

## Why a follow-up is needed

- In November 2026 the LegiScan key hit its monthly cap: LegiScan reported "10,015 of 10,000". The
  cap resets on the 1st of the month.
- ⚠ Our `essentials.legiscan_query_counter` read 8,104 for the same month. Something uses the key
  without going through the counter. Find it before relying on the counter as a budget.
- iga.in.gov answers every automated fetch, roll-call PDFs included, with a JavaScript app shell. So
  for an Indiana vote or sponsorship, the only machine-verifiable source is LegiScan, or a news page
  that prints the roll call (the Indianapolis Star SB 1 lists used for Bray, Glick and Garten).

## Owed, by row

Each spec file's header comment lists the same items.

- **Bray** — gun-policy 5: HB 1296 (2022) Senate concurrence vote. education-gender-identity 4:
  HB 1608 (2023) Senate concurrence vote (2023-04-10).
- **Yoder** — abortion 2: SB 208 (2024) primary-sponsor line. Sponsor search for her childcare-funding
  bills (could resolve childcare, now `adjacent-chairs`).
- **Giaquinta** — sponsor search (LegiScan people id 5569): a minimum-wage, redistricting-commission
  or cannabis bill could seat a chair.
- **Pierce** — feed-in-tariff bills (climate-change, now `direction-only`); any civil-rights bill
  adding sexual orientation and gender identity (same-sex-marriage chair 1 clause).
- **Qaddoura** — taxes 3: SB 394 (2025) primary-sponsor line.
- **Bohacek** — redistricting 2: SB 159 (2018 session, filed December 2017) co-author line.
- **Lucas, Smaltz, Lehman** — gun-policy 5: HB 1077 (2022) sponsor lines. Lucas cannabis: read HB 1106
  (2018), HB 1028 (2021) and HB 1146 (2024) together.
- **Glick** — SB 1 (2022 special session) author line. **Garten** — SB 10 (2025) author line.
- **Deery** — HB 1041 (2025) Senate sponsor line. ⚠ His same-sex-marriage 5 and religious-freedom 4 rest on
  iVoterGuide answers that sit far from his name on the page; expect the verifier's name-proximity test to
  send them to review as `below-threshold`.
- **Campbell** — SB 285 (2024) and SB 197 (2025) House votes; HB 1238 author line.
- **Thompson** — HB 1001 (2023 and 2025 budgets) author lines.
- **Mishler** — SB 2 (2025) author line.
- **Koch** — voting-rights 4: HB 1334 (2023) Senate sponsor line. Gun-policy is blank until his HB 1296
  (2022) conference-report vote is in: HB 1296 was filed as a health-insurance bill, so carrying it in the
  Senate is not evidence of the carry provisions.
- **Taylor** — sponsorship list.
- **Wesco** — religious-freedom 4: SB 101 (2015) House sponsor line, and his vote on SB 50 (2015, the RFRA
  follow-up that barred using it as a defense for discrimination), which could pull the row lower.
- **King** — HB 1041 (2025) co-author line. ⚠ Her same-sex-marriage 5 answer sits far from her name on the
  questionnaire page: expect `below-threshold` review, like Deery.
- **Mayfield** — HB 1296 (2022) conference vote. ⚠ Her gun-policy 5 statement is from March 2021, before
  her current term: expect `statement-out-of-cycle` review.
- **Pryor** — civil-rights 2: HB 1326 author line (confirm the session year; the release's timeline says 2022).
- **Hamilton** — read her community-solar bills together (HB 1193 of 2024, HB 1581 of 2025, HB 1084 of
  2026); climate-change is `direction-only` until a bill shows mandates or subsidies.
- **Pol** — sponsorship list.

## Then

1. Add each LegiScan line as an evidence row: the canonical line from `tools/in-bill.ts` on a
   `legiscan.com/IN/rollcall/...` or `legiscan.com/IN/bill/...` URL. Edit the person's spec, then
   rebuild (below).
2. `npm run verify:quotes`, `.claude/skills/research-stances/scripts/build-and-check.mjs`,
   `verify-stance-research.ts` dry-run, then `--apply` (review-all: every row goes to the admin queue).
3. Commit the updated batch files in a new PR.

## Rebuilding a batch

Each batch has a `tools/` folder. A spec holds the rows; `build.mjs` cuts every snippet out of a
saved copy of the page and rewrites that person's rows in `research.csv` and `evidence.csv`.

```bash
cd backend
D=data/stance-research
npx tsx $D/2026-11-28-in-legislature-pilot/tools/page.ts "<url>"     # fetch and save a page copy
node $D/2026-11-28-in-legislature-pilot/tools/build.mjs $D/2026-11-28-in-legislature-pilot/tools/spec-bray.mjs
WHO=lucas node $D/2026-11-29-in-legislature-pilot-3/tools/build.mjs $D/2026-11-29-in-legislature-pilot-3/tools/specs.mjs
npx tsx scripts/stance-gate.ts --dir $D/<batch>
```

- The saved page copies (`_cache/`) are not committed. They are rebuilt by fetching each cited page
  once with `page.ts`. Batches 2–4 read batch 1's `_cache/`.
- `build.mjs` replaces one person's rows and appends them at the end, so rebuilding in a different
  order changes row order only.
- `in-bill.ts` reads `LEGISCAN_API_KEY` from `backend/.env`.
- Reading an Indiana bill-text PDF needs the `pdfMarkedText.ts` fix in PR #1644.
