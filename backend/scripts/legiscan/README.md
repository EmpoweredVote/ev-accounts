# LegiScan state legislative refresh

The refresh is now a TypeScript job, not a script. Code: `backend/src/lib/legiscan/`.
Job name: `legiscan` (`backend/src/jobs/registry.ts`). It loads bills, votes and committee
data from LegiScan's weekly datasets into the `essentials.legislative_*` tables for every
state that has a sitting state legislator in our database (29 states).
The old Python loader (built March 2026 in the archived `EV-Backend` repo) was removed
after the TypeScript job matched it row for row on CA and IN. ev-cto decision 0031.

## Run it
    node dist/jobs/run.js legiscan                       # what the Render cron runs
    # manual, from backend/ (needs LEGISCAN_API_KEY and DATABASE_URL in .env):
    LEGISCAN_DRY_RUN=1 LEGISCAN_STATES=CA,IN npx tsx src/jobs/run.ts legiscan

Optional environment overrides: `LEGISCAN_STATES=CA,IN`, `LEGISCAN_DRY_RUN=1` (write
nothing), `LEGISCAN_FORCE=1` (ignore the unchanged-hash skip; use after the legislator
roster grows), `LEGISCAN_SESSIONS=current`.

## Rules
- 🔴 **Our own data first, always (Chris, 2026-12-17).** LegiScan suspended dataset access three times for repeat
  downloads; one more after 2026-12-24 revokes it for good.
  - A dataset comes only through `getDatasetZip` (TS, `src/lib/legiscan/datasetSource.ts`) or
    `legiscan_counted.dataset()` (Python). Both read the `legiscan-datasets` bucket first and refuse any version in
    `ops.legiscan_dataset_served` (CA_0753, CA_0754). There is no override.
  - `getBill`, `getRollCall`, `getSessionPeople` and `getMasterListRaw` are answered from the datasets we hold (the
    Mac cache, `LEGISCAN_CACHE` or `<workspace>/.planning/research/legiscan-cache/datasets`) before any query; a bill
    is found through our database. `LEGISCAN_LIVE=1` asks LegiScan anyway, for a change newer than our copy.
  - The weekly jobs read each session's people from the dataset they hold, not `getSessionPeople`.
- One LegiScan key only: `LEGISCAN_API_KEY`. Never register a second key or account.
- Free tier: 10,000 queries a month, about 2 requests a second. The job spaces calls
  0.6 s apart and counts every call in `essentials.legiscan_query_counter`. It stops 100
  short of the cap. A quiet week costs about 1 query per state.
- 🔴 **Research shares the same key, and gets 1,500 queries a month of its own** (CA_0459, after research
  scripts used ~1,800 uncounted queries in November 2026 and the job failed for two weeks). Every call reserves
  its query first through `essentials.legiscan_take_query`. TypeScript: `legiscanQuery` in
  `src/lib/legiscan/client.ts` (research unless the caller runs `useProductionShare()`, which only the weekly
  jobs do). Python: `scripts/lib/legiscan_counted.py`. Never call `api.legiscan.com` any other way:
  `src/lib/legiscan/noDirectCalls.test.ts` fails the build.
- A session whose `dataset_hash` matches `essentials.legiscan_dataset_state` is skipped.
  Datasets update Sundays about 5am Eastern; the cron runs Sundays 14:00 UTC.
- Every dataset ZIP a job downloads is kept in the private Storage bucket `legiscan-datasets`
  as `<ST>/<session_id>/<dataset_hash>.zip` (`src/lib/legiscan/archive.ts`, migration CA_0382).
  Research reads that copy instead of downloading the dataset again: on 2026-11-13 LegiScan
  paused our key for repeat downloads of unchanged datasets, because research and this job share
  one key. A failed save is logged and never fails the import.
  A ZIP over 45 MiB is kept instead as `<dataset_hash>.tar.zst`, the same files repacked
  (`src/lib/legiscan/compactArchive.ts`, migration CA_0573): Storage's project-wide 50 MB upload
  limit refused the US Congress ZIP (≥ 63.5 MiB), which repacks to about 6 MiB. Unpack with
  `zstd -d -c <file> | tar -x`; research's `fetch.py` reads both forms.
- 🔴 **Sessions that existed only on one Mac are in the same bucket under `mac-copies/`** (2026-12-27): downloaded before
  the bucket existed, their ZIPs thrown away. `scripts/legiscan/mac_copies.py` packs, checks and unpacks them;
  `mac-copies.tsv` beside it lists every copy. They are unpacked files packed again, not LegiScan's ZIPs, so `getDatasetZip`
  and job-health rule (k) never read them; `fetch.py` does, after the originals. The folders on the Mac stay where they are.
- **The id registry, the name overrides and the journal votes (`openstates/supplements`) are there too** (2026-12-27), under
  `mac-copies/openstates/`: `cache_copies.py save | check | get`, list in `cache-copies.tsv`. Run `save` again after either file changes.
  So is each converted Open States session (`session-<ST>-<id>`), as it was on the Mac: a rebuild may differ. After a new conversion:
  `cache_copies.py save --only session-<ST>`; `restore session-<ST>-<id>` puts one back where the tools read it.
- 🟢 **Python reads sessions packed, in memory** (2026-12-29, `packed.py`): the paths are the same, no folder is put on the disk, and each pack is compared with the
  list when it is opened. `BILL_SESSIONS_PACKED=0` turns it off; `BILL_SESSIONS_MEMORY_MB` (300) is the room for unpacked sessions. Another program (`grep`, `ls`) cannot
  see them; Python stops if it hands one over. TypeScript: `src/lib/legiscan/packedSession.ts`, used by
  `datasetQuery.ts`. The command line below, `diskHistory.ts` and the scripts that call `sessionPath` or `sessionFolders` still get a real folder; `tidy --go` takes unused ones away again. Tests: `test_packed.py`.
- 🟢 **To open a session, ask the door, never the folder** (2026-12-27): `npm run session --silent --prefix backend -- session <ST>-<id>`
  prints its path and brings our stored copy back if it is gone; `sessions <ST>` lists all we hold; `all <ST> --in <topic ds folder>` brings
  back what that folder names. Exit 3 = STOP: never read it as "no votes", never download instead. Code: `sessions.py`, TypeScript
  `src/lib/legiscan/sessionDoor.ts`, list `sessions.tsv` (`fetch.py` and `convert.py` fill it: `sessions.py keep <folder>` stores a session, reads it back and lists it, also when it changed). Every
  reader uses it: Python `sessions.files(<ds>, 'XX', '*', '*', 'bill', '*.json')` (stage5: `_door.files`) in the place of a glob, TypeScript
  `sessionFolders`; `scripts/lib/billSessionOneDoor.test.ts` fails a script that looks at the folders itself. `rollcalls.gz` names the session of
  each roll call number; `LEGISCAN_CACHE=none` turns our copy off, and a folder that is not there stops. Tests: `python3 -I scripts/legiscan/test_sessions.py`.
- 🔴 **A refused save is never retried by downloading again** (that is the repeat download that got
  the key paused). Instead (migration CA_0576, `src/lib/legiscan/archive.ts`): the upload is tried up
  to 3 times for a brief failure (network, 5xx, 429); a ZIP still refused is kept in
  `ops.legiscan_archive_hold` (capped at 256 MiB); every `legiscan` run first saves each held ZIP to the
  bucket and deletes it from the hold. Nobody has to do anything; fix the cause of a lasting refusal and
  the next run saves it. job-health rule (k) reads `ops.legiscan_archive_gaps()` (every imported dataset
  with no copy in the bucket) daily. `fetch.py` also saves a dataset research downloads from LegiScan to
  the bucket (up to 45 MiB), so that version is never downloaded again by anyone.
- Data is CC BY 4.0. Pages showing it must credit LegiScan (`essentials`
  `LegiScanAttribution.jsx`). Never read or store a legislator's party.
- Legislators are matched by name inside their own state only. A name with 2 or more
  candidates is skipped and logged, never guessed.
- LegiScan has no Puerto Rico dataset.

## Research downloads: `fetch.py`

`fetch.py` is the only way research should get a LegiScan dataset. Its header lists the rules.
It reads production's saved copy in `legiscan-datasets` first (`.zip`, or `.tar.zst` for a
dataset over 45 MiB), and it refuses repeat downloads. Every API call is counted
(CA_0459). With no `--go` it only prints what it would do.

    python3 scripts/legiscan/fetch.py US --sessions 2199          # plan only, no LegiScan call
    python3 scripts/legiscan/fetch.py WA --from 2023 --go --max 1

- Works on Mac and Windows: Python 3.12+ and `psql` on PATH. A `.tar.zst` copy needs zstd:
  built into Python 3.14+, else `pip install zstandard` or the `zstd` command-line tool.
- Keys: `backend/.env` (override `LEGISCAN_ENV_FILE`). Cache: `LEGISCAN_CACHE`, else the nearest
  `.planning/research/legiscan-cache/datasets` above the repo; it stops if it finds neither.
- Moved here from the local-only `.planning/research/legiscan-cache/` on 2026-12-07 so every
  machine runs the same copy; the file there forwards to this one.
- Tests (no network, no key): `python3 -I scripts/legiscan/test_fetch.py`.

## Known limits
- New legislators get old votes only after a `LEGISCAN_FORCE=1` run.
- Sponsors and committees are written for new bills only; existing bills get status and
  roll-call refreshes.

## Where the copies are since 2026-12-28

The session folders in `sessions.tsv` left the Mac (all but the 13 small partial ones in `winners21/ds21`), each after its stored copy was read back and was equal to the folder. The door
(`sessions.py`) reads the packed copy (since 2026-12-29), or brings the folder back for the command line and TypeScript. Our bucket holds the packed copies. A second copy of the 280 packed LegiScan files
(0.35 GB), and since 2026-12-29 of the 430 Open States ones (0.29 GB, folder `openstates`), is on Chris Andrews's Mac in `.planning/research/legiscan-cache/packed-copies`, with a `MANIFEST.tsv` of their sha256.
A LegiScan session is never downloaded again.
