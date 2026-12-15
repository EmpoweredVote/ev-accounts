# Ellettsville Town Council reader (`ellettsville-minutes`)

Reads the Ellettsville (Indiana) Town Council's minutes from the town's eGov document center and writes each roll
call's per-member votes. Scout notes, members and the term migration: `backend/data/local-record/ellettsville-in/`.

## Files

- `listing.ts` reads one page of the "Minutes" category (25 rows: id, title, posting date, the meeting date the title
  prints) and picks the council's minutes on or after `fromDate`. Two files for one date are a conflict and neither is
  read; a council title with no readable date is reported.
- `fetch.ts` downloads listing pages and files from `https://ellettsville.in.us` only. A file must start `%PDF-`.
- `minutes.ts` parses the OCR text of one file: meeting date, the attendance paragraph, each roll call (motion,
  voters, printed result), voice votes (counted only), notes that a member arrived or left, and vote-shaped runs
  outside every roll call.
- `check.ts` decides what is trusted. The attendance must name every seated member exactly once, present or absent,
  or no roll call of the file is written. A roll call must have every word read, each member once, the voters equal to
  the members present, a printed result, and a result the tally allows.
- `run.ts` is the weekly run: a control re-read of one confirmed meeting first, then the listing, then each meeting.
  It reuses the Monroe County reader's store (`sqlStore.ts`, `recordingStore.ts`), OCR (`ocr.ts`, `scanDetect.ts`,
  `countyDocumentText`), name matching (`ocrNames.ts`) and summary (`summary.ts`).

## What it writes

One roll call per "Roll call vote", id `ellettsville-<date>-roll-call-NN` (NN counts the meeting's roll calls from
01), bill `ellettsville-minutes:<date>:roll-call-NN`. Votes: yes → yea, no → nay, abstain → present, and each member
the attendance lists absent → absent. Voice votes are not written: they name no one.

## What it refuses

Nothing is corrected. A refused roll call is raised as an exception with the verbatim text and every problem found;
a refused file (attendance or date) is raised once, keyed on the file's sha256, so the same scan read the same way
never raises twice. A vote-shaped run outside every roll call refuses every later roll call of that meeting, because
it may be a roll call whose opening words OCR lost, and the numbering after it would then be wrong.

## Before trusting a new run

- The scans' OCR is the weak part: read the exceptions of a stand-in run, and hand-check some roll calls against the
  page images (render with `pdftoppm -r 100`).
- Every 2024-2026 file is a scan. Five 2024 files are CCITT Group 4; they need `pdfjsWasmDir()` (see
  `monroeCounty/ocrCcitt.test.ts`).
- The listing is ordered by posting date. The fetch reads pages until one holds only files posted before `fromDate`.
