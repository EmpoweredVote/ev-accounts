# Monroe County Council minutes reader — notes

Reader name in `cities.json`: `monroe-county-minutes`. The job picks it through `READERS` in `../refresh.ts`.
County-specific facts (who sits, which files are scans) are in
`backend/data/local-record/monroe-county-in/SCOUT.md`. This file holds what any body publishing minutes the same
way (Indiana county council, minutes as PDFs on a SharePoint share, roll calls printed as one name per line) would
also run into.

## Pieces

| File | Does |
|---|---|
| `listing.ts` | Reads the in.gov list page into `{ date, title, url, kind, signed }`; `meetingsToRead` keeps council and special meetings, one copy each |
| `fetch.ts` | Downloads the list page and SharePoint guest links (cookie jar across redirects; refuses a sign-in page) |
| `pdf.ts` | PDF bytes to text with pdfjs, the same text the job sees; returns the PDF's own page count |
| `textLayer.ts` | `text`, `needs_ocr` or `empty`, from the text and the page count |
| `scanDetect.ts` | Whether a PDF is a copier scan, from what its pages draw (a full-page image on page 1 and on half of all pages), whatever text layer it carries |
| `ocr.ts` | OCR of a scan inside the job: pdfjs renders each page onto @napi-rs/canvas, tesseract.js reads it, and the words go through the same `layoutPages` as digital text |
| `minutes.ts` | Parses one meeting: masthead, attendance, roll calls, voice votes, member notes, unparsed lines |
| `check.ts` | Checks each roll call: tally, bracket list, member count, outcome |
| `labels.ts` | A short readable label for each roll call, made from its motion sentence |
| `run.ts` | One run over the listing, against a `CountyStore` |
| `sqlStore.ts` / `recordingStore.ts` | The production store and an in-memory stand-in that records what would be written |

## Traps for any reader of this kind

- **Production text is pdfjs, not `pdftotext`.** The fixtures are `pdftotext -layout`, and `pdf.test.ts` reads one
  real PDF through pdfjs to keep the two in step. A scan gives pdfjs no text runs at all, so a page count taken from
  the text is 0 and the file looks empty. `countyPdfText` takes the page count from the PDF; `detectTextLayer` then
  says `needs_ocr`. Never report a scan as "no votes".
- **SharePoint guest links answer a client without cookies with a sign-in page and HTTP 200.** Keep cookies across
  the redirect chain and check the bytes start with `%PDF`. The job's generic `fetchBytes` has no cookie jar, so the
  reader brings its own fetcher.
- **A line the parser does not know is dropped, and nothing errors.** That is how "Henry Left the meeting at 8:14 PM", "Hawk leaves the meeting at 8:29 PM.",
  "left the meetings at 6:58 pm." and "joined virtually at 5:41 PM" first went missing, and each one changed which
  members a later roll call should list. The parser now sends any line shaped like a member note (a note verb, or a
  masthead surname plus a clock time) that it cannot read to `unparsed`, and the job raises it. Lines that look like
  notes but are not ("X called the meeting to order", "... to recess") are excluded by name.
- **A printed bracket list does not always mean "the No votes".** On a passed motion it lists everyone who did not
  vote Yes. On a failed motion it lists either everyone who did not vote No or everyone who did not vote Yes, and
  both occur (2026-05-12 item 8I names the one Yes; 2025-04-22 names the five No). `check.ts` accepts either side on
  a failed motion and only the not-Yes side on a passed one. A minute can print two bracket groups; read them as one
  list.
- **"Motion Failed" on more Yes than No is not flagged.** An Indiana council can need a majority of the whole body,
  so 3-2 with two absent can fail. The outcome check flags only a printed outcome the tally cannot allow.
- **A roll call can run across a page break with the running header between two names.** The parser drops header
  lines before pairing names with votes.
- **Attendance shapes vary within a year:** "In Person -- Name", "Virtual – Name", "*Not Present -- Name". An asterisk
  marks attendance and arrival or departure notes ("*Hawk joined virtually at 5:57 PM."). A member listed Not Present is out of the room until a "joined" note.
- **Titles vary:** "COUNTY COUNCIL MEETING MINUTES", "... SUMMARY MINUTES", and once "MIINUTES".
- **A copier scan can carry a text layer and look digital.** Adobe Paper Capture draws the copier's OCR as invisible
  text over the page image; the Toshiba converter draws it as ordinary text behind the image. `detectTextLayer` calls
  both `text`, and the words are the copier's OCR ("Jennife r Cross ley"), with roll calls dropped or misread. Decide
  "scan" from what the page draws (`scanDetect.ts`), never from whether text comes out.
- **OCR layout traps.** (1) Stray "|" marks from the scan edge sit left of the margin and shifted every column: drop
  edge noise and measure each page from its own margin, the leftmost column at least three rows start in. (2) Lay
  out each page on its own; one word kept left of the margin on one page moved every page. (3) An isolated speck
  far from the rest of its row (";" at 82% confidence, "f" at 10%) was added to a tally line: drop isolated marks
  with no letter or digit, and low-confidence 1-2 character marks. (4) The masthead's small grey list runs into the
  address block and the seal under page-wide segmentation ("David G. Henry" read "Cie"): read the masthead box
  alone, at 600 dpi, replacing words by their centres. The attendance list is read again at 600 dpi too ("Liz
  Feitl" read "Feit!" at 300 dpi on 13 of 28 scans, failing every roll call's member count), replacing whole lines
  by their middles: per word, a title line at the box edge came out twice. (5) Tesseract's segmentation mode must be set once: switching it between calls changed later
  pages ("Iversen" read "lversen"). (6) Two specks near each other must not count as each other's neighbours, and
  a lone stroke ("I", "i", "l", "1") far out on a row is the binding, at any confidence.
- **One glyph decides a name, and it flips with resolution.** On 2026-08-25 "Liz Feitl" in the attendance list read
  "Feit!" at 300 dpi, "Feitl" at 400 and "Feit]" at 450. Over page 1 of all 28 scans the masthead read cleanly on
  22 at 450 dpi, 20 at 600 and 19 at 800, and the failing files differ at each (450 breaks 2026-02-24, which is
  clean at 600). Do not tune the resolution to one file. Closed-list name matching (below) reads a one-glyph slip as
  the one member it can be; anything further off is refused.
- **OCR confuses heading marks in a few fixed ways**: "C." as "C:", "I." as "l.", "O." as "0.", "4." as "4,", "1."
  as "1", and a heading one column in. The parser accepts those forms only before a gap and a capitalised word,
  and only OCR text is held to unbroken agenda order, which refuses any that land wrong.
- **Labelled brackets.** A minute can print who voted what inside the brackets: "[Hawk - Pass; Henry, Wiltz –
  Abstain]". The parser reads the labels and `check.ts` requires each label to match that member's printed vote.
- **"Pass" is written as not voting only when the printed result counts it** (Chris, 2026-12-11). The result line
  must print a fourth number equal to the Pass lines: 2026-08-25 8G "4-0-2-1 [Hawk - Pass; Henry, Wiltz – Abstain]"
  is written, Hawk as `not_voting`. Where the clerk counts the Pass inside another figure, the roll call is refused
  (`pass_not_counted`, stored `tally_mismatch`): 2025-10-14 12C "5-0-1 [Wiltz]" over "Wiltz Pass", and 2026-02-10 7A
  "4-1-1; Majority [Hawk-Pass; Wiltz-No]", both put the Pass in the abstain column. A fourth number with no Pass, or
  a different count, fails the tally. "Unanimous" with a Pass conflicts.
- **The clerk's own numbering is irregular in digital files** (2025-04-08 prints section 6 twice and no 10;
  2026-06-23 runs past 9Z to "AA."). So the agenda-order check runs on OCR text only, where a gap is far more likely
  an OCR slip than the clerk's.
- **2025 prints the bracket before the word**: "Motion Passed; 6-1 [Hawk]; Majority". 2026 prints it after:
  "Motion Passed; 6-1; Majority [Hawk]". Both are read; brackets on both sides are refused. 2025 also ends voice-vote
  results with a period ("Unanimous.") and prints "returned to the meeting by 9:06 PM".
- **The clerk's own figures can disagree with the roll.** 2025-10-14 item 10A prints "5-2 [Iversen; Wiltz]" over a
  roll that lists Wiltz Yes (checked on the page image). Tally and bracket checks refuse it, as they should.
- **A roll call list can disagree with the member notes around it.** 2025-10-14, the 11B amendment: "Feitl returned
  to the meeting at 8:54 PM", then a 6-name roll call without Feitl and "6-0; Unanimous". The member-count check
  refuses it; that is right.
- **Cause names are a closed list in the database** (`EXCEPTION_CAUSES` in `../types.ts`, CHECK constraint from
  CA_0428 and CA_0436). The county's own causes are mapped onto that list in `run.ts` (`COUNTY_CAUSE_STORED`) and
  kept in the exception's `detail.countyCause`. Adding a stored cause needs a migration (Chris, 2026-12-10: keep the
  mapping, no migration).

## OCR of scans (added 2026-12-11)

- **What runs.** tesseract.js 7.0.0 (Tesseract compiled to WebAssembly) with the English model from the npm package
  `@tesseract.js-data/eng` (`4.0.0_best_int`), read from `node_modules`. `cacheMethod: 'none'` and a local
  `langPath`: nothing is downloaded or written at run time, and a missing model fails the worker instead of falling
  back to the CDN. No system binary. It adds about 60 MB to `node_modules` (core 44 MB, of which the job loads one
  wasm build; model package 14 MB; library 1.7 MB).
- **Cost per file.** About 3.1 s a page at 300 dpi on one core (471 pages of 28 scans, measured in this container, 3
  files in parallel on 4 cores, so a single job process should be no slower). The compiled build run with plain `node`
  (`dist/`, as the job runs) gives the same text byte for byte as tsx on the 2-page fixture.
  The stand-in over the whole listing (2026-12-11, 40 files, 28 scans OCR'd one after another) took 26 minutes; the
  second pass skipped every file because all of them were older than the 90-day re-check window. So the first real run
  costs about 25 minutes of OCR, and after that only scans inside the window are read again. A 15-page file takes about 50 s. Peak memory is under 1 GB
  per file (0.8-1.0 GB measured under tsx). The job runs as one step of `ev-jobs-legiscan` on a 1-CPU, 2 GB plan.
- **Which files.** `scanDetect.ts` decides, not the text layer: copier scans can carry the copier's own OCR as a text
  layer, and that layer reads as digital (see below). Without the OCR deps (`detectScan`, `ocrText`) the run behaves
  as before OCR: a scan with no text layer is `needs_ocr`.
- **Same parser, same checks, plus more, written one roll call at a time** (Chris, 2026-12-11; replaced
  all-or-nothing). (The parser rules added for scans apply to digital text too. Over the 12 born-digital files the one
  change is that 2025-06-24 now reads a roll call it used to drop: 3 of 3, where it had 2 and one unparsed block.) OCR
  text goes through `parseCountyMinutes` and `countyWrites` exactly like digital text; `scanRead` in `run.ts` adds:
  - *The whole file is refused* (one exception `OCR not clean <sha256>`, status `ocr_unclean`) when the date is not
    the listed date, the masthead roster does not resolve to the seated members, a masthead or attendance line is
    left unread, or an attendance name does not resolve.
  - *One roll call is refused* (its own exception `OCR roll call not clean <sha256> <roll call id>`, county cause
    `ocr_roll_call`; the rest are written, status `ocr_partial`) when it fails any digital check, has no heading,
    its heading or the next one breaks unbroken agenda order (`agendaOrderFlags`), a heading-shaped line or an
    unparsed vote line sits inside its heading's span, or an unread member note ("left the meeting") sits anywhere
    before it, since a lost departure changes who is in the room for every later roll call.
  - *Leftovers* near no roll call (for example the signature page after the last item) are listed in one exception
    `OCR lines not read <sha256>` (county cause `ocr_lines`) and hold nothing back.
  All three are stored as `unparsed_roll_call`. A misread heading moves a vote to the wrong item without failing that
  vote's own checks, which is why the span and order checks exist.
- **Closed-list names** (`ocrNames.ts`, Chris, 2026-12-11). In OCR text every member name (masthead, attendance,
  vote lines, brackets, member notes) is matched against the members seated on the listed meeting date
  (`names.json` variants and terms), never against anyone else. A name is read only when exactly one member is within
  edit distance 1, case-insensitive, with l/I/1 and !/l counting as the same glyph; two edits away, or one edit from
  two members, is refused, and a refused vote or bracket name stays unknown so its roll call fails. Surnames are
  compared with one-word variants, full names with multi-word ones. Digital text is not matched. Every read that
  changed a name is listed on the audit copy's `name_reads` line.
- **Audit copy.** The OCR text is saved as a document beside the scan, at the scan's URL plus `#ocr-text`
  (`text/plain`), whether or not it was written: a header (source URL, sha256, engine, core build, per-page
  confidence, the `name_reads` line) and then exactly the text the parser read. Votes hang off the PDF document, as for a digital file.
- **Re-reads.** The control re-reads a confirmed scan by OCR and requires the roll calls it confirmed to come out
  the same. A scan with refusals inside the 90-day window is OCRed again every week. A change of engine output on
  the same bytes changes the exception's detail, so it is a new record and fails the job once.
- **Re-reading older scans after an OCR change.** `node dist/jobs/run.js local-record-reread-scans` (run by hand,
  not scheduled; `LOCAL_RECORD_DRY_RUN=1` for a dry run) reads every scan the job has seen before, including those
  older than 90 days, with the same checks. Roll calls already stored for the file must come out the same, or nothing
  of the file is written and `OCR reading disagrees <sha256>` is raised; newly clean roll calls are added. Digital
  files are not re-read. The stand-in takes `--reread-scans` (with `--twice`) to try it without a database.
- **The OCR reading depends on the machine that renders the page, not on the engine build.** Measured 2026-12-12
  after Chris's Mac (Apple Silicon, Node 26) read three scans differently from x86 Linux (Node 22): 345 roll calls
  written against 348. The suspected cause, tesseract.js's relaxed-SIMD build, was not it: `simd-lstm`,
  `relaxedsimd-lstm` and `lstm` give byte-identical text on x86 and on ARM Linux. The page images differ before
  Tesseract reads them:
  - **Node major version.** From Node 26 (which has `Float16Array`) pdfjs stores font glyph paths as Float16, which
    moves pixels on scans carrying a copier's invisible text layer (2025-10-28, 2025-11-18). Deleting
    `globalThis.Float16Array` before loading pdfjs under Node 26 restores the Node 22 image.
  - **CPU architecture.** 2025-01-14 (no text layer) renders differently on ARM than on x86 on Node 22 and 26.
  - Over the whole listing on Node 22 (CI, 2026-12-11), ARM reads 7 of 28 scans to different text from x86; only
    2025-01-14 changes what is written (ARM misses item 8's two roll calls: 346 roll calls and 2,418 votes against
    348 and 2,430). Every roll call written on both has identical votes. x86 on CI (Intel) and here (AMD) agree.

  None of these differences wrote a wrong vote; each refused or admitted a roll call on a misread heading or line. So:
  the job names its build (`OCR_CORE_BUILD = 'simd-lstm'`, same speed as relaxed SIMD, about 3.1 s a page; plain
  `lstm` is about 9 s). The text copy's header records the build (`engine`) and what drew the images (`render`:
  pdfjs version, Node major, CPU). The stand-in and dry run refuse a Node major other than `backend/.node-version`
  (`--any-node` overrides), and each architecture has its own expected summary (`expected-summary.json` for x64, as
  on Render; `expected-summary-arm64.json` for Apple Silicon). `ocr.test.ts` pins three pages of 2025-10-14 byte for
  byte, and CI (x86 Linux, Node 22) runs it on every push. `scripts/local-record/ocr-fingerprint.ts` says whether a
  difference on a new machine is in the page images or in the engine. ⚠ Raising `.node-version` to 26 changes the
  reading of some scans: re-make both expected summaries and run `local-record-reread-scans` in the same change.

## How the job treats what it writes (Chris's rulings, 2026-12-10)

- **Scans: digital files first.** (Before OCR, 2026-12-10; still how a run without the OCR deps behaves.) A scan is
  recorded once as `needs_ocr` (stored as `unparsed_roll_call`), keyed by the file's sha256: subject
  `needs OCR <sha256>`. The detail holds only what cannot change while the bytes stay the
  same (sha256, meeting date, pages), never the URL or the run id. An exception counts as new, and so fails the job,
  only when its detail changes; anything run-specific in the detail would fail the job every week. So a known scan
  never fails the job again, even under a new link; a different file (a rescan) is a new record. The first run over
  a list with scans on it does fail once, on those new records.
- **Labels.** `question` is a short label from the motion sentence (`labels.ts`): "Approve Resolution 2026-23B",
  "Approve Highway Department request: additional appropriation of $200,000", "Table items 8H and 8I". The verbatim
  sentence is kept on the write (`motion`) and in the bill summary. A motion to split the motion is procedure: the
  roll call after it is on part of the item, so it is labelled from the agenda heading ("Vote on Health Department").
  A label is cut at 90 characters. A motion with more than one dollar amount gets no amount in its label.
- **One bill per agenda item, and its summary is every motion sentence of the item, in order.** A summary set per
  roll call would rewrite the bill on each roll call of a two-vote item, and requeue it for topic tagging every run.
- **Topic tagging.** A bill the write makes, or whose title or summary it changes, goes on
  `essentials.bill_topic_queue` through `queueBills`, as Bloomington's do (reason `minutes`). record-topics reads a
  `county:` jurisdiction as local.
- **Terms with no start date are skipped by the job's term loader** (`loadCouncilTerms`: `term_start IS NOT NULL`).
  A member seated with a NULL `term_start` gets every vote raised as `not_seated`, never written.
  `scripts/local-record/county-dry-run.ts` refuses to run while any member has no dated term.
- **Roster check** (`roster.ts`): before any roll call of a meeting is written, the masthead must be exactly the
  members seated on the meeting date by office_terms. A printed member with no term, a printed name not in
  `names.json`, or a seated member not printed stops the whole meeting with one `not_seated` record
  (`roster_mismatch`). A masthead line "Vacant" is an empty seat, not a member.
- **Hold** (`cities.json` `holdFrom`, `holdReason`): meetings on or after the date are not downloaded or read; each is
  recorded once as `held` (stored `not_seated`), so the first run that meets one fails once. Use it while a seat
  change is not yet in office_terms.
- **A digital file can end in pages with no text layer** (`text_then_blank`: at least 3 text pages from page 1, then
  only blank pages). The text is read and the tail recorded once per file (`trailing_blank_pages`). A typed cover on
  a scan (1-2 text pages) is still `needs_ocr`. pdfjs and `pdftotext` disagree on such pages: `pdftotext` returned
  garbled glyphs where pdfjs returned nothing, so a check run only on `pdftotext` text missed this.
