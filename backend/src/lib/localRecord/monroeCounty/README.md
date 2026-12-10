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
| `minutes.ts` | Parses one meeting: masthead, attendance, roll calls, voice votes, member notes, unparsed lines |
| `check.ts` | Checks each roll call: tally, bracket list, member count, outcome |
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
- **Cause names are a closed list in the database** (`EXCEPTION_CAUSES` in `../types.ts`, CHECK constraint from
  CA_0428 and CA_0436). The county's own causes are mapped onto that list in `run.ts` (`COUNTY_CAUSE_STORED`) and
  kept in the exception's `detail.countyCause`. Adding a stored cause needs a migration.
