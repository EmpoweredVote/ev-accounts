# Council Bills From Records Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make a Bloomington bill row from an item heading printed in a city document when the legislation feed does not list the item, so its votes and sponsors are stored; fix feed numbers that carry a status; add a narrow `--record-bills` first-load mode to store the older dropped rows behind a reviewed dry run.

**Architecture:** A pure heading reader (`onboard/headings.ts`) finds item number + title in minutes, memoranda and packet agendas. A pure picker (`recordBills.ts`) decides which headings become rows (only items with a waiting vote or sponsor and no bill in either year form). `write.ts` gains `writeRecordBills`, `findBill`, and a feed takeover in `writeFeed`. The weekly job and first load call them before attaching votes and sponsors. A new `scripts/local-record/record-bills-load.ts` is the narrow mode.

**Tech Stack:** TypeScript (ESM, `.js` import suffixes), Node, `pg`-style `Queryable`, vitest, tsx. Backend root: `backend/` in the worktree `~/Documents/GitHub/_worktrees/ev-accounts/sponsor-bill-rows` (branch `fix/council-bills-from-records`).

**Spec:** `docs/superpowers/specs/2026-11-28-council-bills-from-records-design.md`

## Global Constraints

- Tests never open a database or the network. Use the existing fake `Queryable`/deps patterns in `write.test.ts`, `refresh.test.ts`, `first-load.test.ts`.
- A dry run never imports `src/lib/db.js` or `src/lib/supabase.js` (`productionDeps(apply)` rule in `first-load.ts`).
- An exception is always better than a guessed row: no title read → no row, `unknown_item` with `reason: 'no_title'`.
- Record-made row: `external_id = 'onboard-record:' + itemNumber`, `source = 'onboard'`, `summary = ''`, `raw_status = ''`, `status_label = ''`, `passed_at = null`, `url = null`, session = the `onboard-<year>` session `writeFeed` uses.
- Stored number form: two-digit year through 2023 (`Ord 21-05`), four-digit from 2024 (`Ord 2024-18`).
- "Same item" = equal after `normaliseItemNumber` (four-digit form, `sponsorships.ts`).
- `writeFeed` (with the number fix) always runs before `writeRecordBills` in a run.
- Never write party. Sponsors by name only.
- No migration. No push, PR, merge, or database write without the owner's explicit yes.
- Before any commit: check staged changes for secrets; never stage `.env`.
- Run commands from `backend/`. First: `npm ci` (the lock pins pdfjs-dist 6.5.438; an older one changes PDF text).

## Review Focus

1. A heading prints "Ordinance 2021-05" while the feed stores "Ord 21-05": no record row is made (Task 3 test `skips an item the feed lists in the other year form`).
2. A "(cont'd)" heading or a margin vote heading ("Vote to adopt Ordinance 21-05") is never proof (Task 2 tests `ignores continuation headings`, `ignores vote margin headings`).
3. A margin title broken by a page footer or a "Council questions:" margin note stops before that text (Task 2 test `stops the margin title at a footer or a margin note`).
4. One item headed in two documents with different titles: the later meeting's title wins, the same on every run (Task 3 test `latest meeting wins`).
5. `--record-bills --apply` run twice, or after the weekly job already made a row: nothing is rewritten (Task 7 test `second apply changes nothing`).

---

### Task 1: Item-number helpers and the feed number fix

**Files:**
- Create: `backend/src/lib/localRecord/itemNumber.ts`
- Test: `backend/src/lib/localRecord/itemNumber.test.ts`
- Modify: `backend/src/lib/localRecord/onboard/feed.ts` (`parseLegislationFeed`), `backend/src/lib/localRecord/types.ts` (`FeedItem`)
- Modify: `backend/scripts/local-record/packets-load.ts` (replace its private `itemNumberForms` with the import)
- Test: `backend/src/lib/localRecord/onboard/feed.test.ts`

**Interfaces:**
- Produces: `sameItem(a: string, b: string): boolean`; `itemNumberForms(n: string): string[]` (as read, four-digit, two-digit; deduped; moved from packets-load); `storedForm(n: string): string` (two-digit year if ≤ 2023, else four-digit); `FeedItem.printedNumber?: string` (set only when the city's number carried a status, e.g. `'23-23 (Vetoed)'`).

- [ ] **Step 1: Write failing tests**

```ts
// itemNumber.test.ts
expect(sameItem('Ord 21-05', 'Ord 2021-05')).toBe(true);
expect(sameItem('Ord 21-05', 'Res 21-05')).toBe(false);
expect(storedForm('Ord 2021-05')).toBe('Ord 21-05');
expect(storedForm('App Ord 2023-08')).toBe('App Ord 23-08');
expect(storedForm('Ord 24-18')).toBe('Ord 2024-18');
expect(storedForm('Res 2026-24')).toBe('Res 2026-24');
expect(itemNumberForms('Ord 2021-05')).toEqual(['Ord 2021-05', 'Ord 21-05']);
// feed.test.ts — 'reads the number without a printed status'
const [it] = parseLegislationFeed([{ id: 1, type: 'Ordinance', number: '23-23 (Vetoed)', year: 2023, status: 'Vetoed', actions: [] }], 'https://b');
expect(it.number).toBe('23-23');
expect(it.itemNumber).toBe('Ord 23-23');
expect(it.printedNumber).toBe('23-23 (Vetoed)');
expect(it.pageUrl).toBe('https://b/council/legislation/Ordinance/2023/23-23%20(Vetoed)'); // the city's own address keeps it
```

- [ ] **Step 2: Run** `npx vitest run src/lib/localRecord/itemNumber.test.ts src/lib/localRecord/onboard/feed.test.ts` — Expected: FAIL (module missing; number not stripped).
- [ ] **Step 3: Implement** the helpers; in `parseLegislationFeed` strip `/\s*\([^)]*\)\s*$/` from the number for `number`/`itemNumber`, keep the raw number in `pageUrl` and `printedNumber`. Point packets-load at `itemNumberForms` from `itemNumber.ts`.
- [ ] **Step 4: Run** the two test files plus `npx vitest run scripts/local-record` — Expected: PASS.
- [ ] **Step 5: Commit** `fix(local-record): read feed numbers without a printed status; item-number helpers`

---

### Task 2: Heading reader

**Files:**
- Create: `backend/src/lib/localRecord/onboard/headings.ts`
- Test: `backend/src/lib/localRecord/onboard/headings.test.ts`
- Create fixtures: `backend/src/lib/localRecord/onboard/__fixtures__/headings/` — `minutes-2021-02-03.txt`, `minutes-2025-11-05.txt`, `packet-2026-11-18.txt`: short excerpts (the heading and ~10 lines around it) of real text, made with the project's own `minutesTextFromPdf` from the run-1 cache (`~/Documents/GitHub/.planning/research/local-inventory/bloomington-in/packets-run-1/cache`, file names via its `index.tsv`: meetingFiles 9554, 16476, and the 2026-11-18 packet URL in `packets-run-4/packet-sponsorships.json`). Note the fetch date in the fixtures README.
- Modify: `backend/src/lib/localRecord/onboard/minutes.ts` (export `layoutRows` and its `Row` type for reuse; no behaviour change)

**Interfaces:**
- Consumes: `itemNumberFor`, `layoutRows` (minutes.ts).
- Produces:
  ```ts
  export interface ItemHeading { itemNumber: string; title: string | null; form: 'margin' | 'numbered' | 'agenda'; line: string }
  export function minutesHeadings(text: string): ItemHeading[]; // margin + numbered forms (minutes and memoranda)
  export function agendaHeadings(text: string): ItemHeading[];  // packet agenda lettered lines
  ```
  `itemNumber` is as printed (normalised by `itemNumberFor`), not yet in stored form. `title` is null when the heading has a number but no clean title. `line` is the heading text as printed (for the report).

- [ ] **Step 1: Write failing tests** (fixture-based, plus inline strings for edge cases)
  - `reads a margin heading with a wrapped title`: from `minutes-2021-02-03.txt`, a heading `{ itemNumber: 'Ord 21-05', form: 'margin', title: 'To Amend Title 8 of the Bloomington Municipal Code Entitled "Historic Preservation and Protection" To Establish a Historic District - Re: The Boxman-Mitchell Building Historic District' }` (time stamp `[8:33pm]` removed).
  - `reads a numbered heading and the next paragraph as title`: from `minutes-2025-11-05.txt`, `{ itemNumber: 'Ord 2025-41', form: 'numbered', title: 'To Amend Title 20 (Unified Development Ordinance) of The Bloomington Municipal Code – Re: Use Table Amendment- “Single Room Occupancy”' }`.
  - `reads a packet agenda line`: from `packet-2026-11-18.txt`, an `agenda` heading for `Ord 2026-38` whose title starts `Amending Title 16 of the`.
  - `ignores continuation headings`: `Ordinance 21-05 (cont'd)` gives nothing.
  - `ignores vote margin headings`: `Vote to adopt Ordinance 21-05 [9:41pm]` gives nothing.
  - `stops the margin title at a footer or a margin note`: a margin title followed by `Council questions:` or `Meeting Date: 02-03-21 p. 6` does not include them.
  - `no title`: a numbered heading `6.1. Ordinance 2025-41` followed directly by a `moved and … seconded` paragraph gives `title: null`.
  - `two items on one numbered heading` (`6.4. Ordinance 2026-08, Ordinance 2026-09`) gives both with `title: null` (a shared title is not proof for either).
- [ ] **Step 2: Run** `npx vitest run src/lib/localRecord/onboard/headings.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Margin form: join consecutive margin cells of `layoutRows` starting at `^(Appropriation )?(Ordinance|Resolution) (No\.? )?\d{2,4}-\d{1,3}\s*[-–—]\s*`; stop at a time stamp `[\d{1,2}:\d{2}\s*[ap]m]`, a blank margin cell, a cell ending in `:` (margin notes), or the next item heading. Numbered form: `headingItems`-style match of a heading paragraph naming exactly one item; title = the next paragraph only if it does not contain `moved`, `seconded`, `roll call` and is not another heading. Agenda form: reuse the `AGENDA_ITEM` shape from `packets.ts` with the title after the dash; join wrapped lines until a blank line, a `Council Sponsor` line, or the next lettered/roman item. Collapse whitespace.
- [ ] **Step 4: Run** the test file and `npx vitest run src/lib/localRecord/onboard` — Expected: PASS (minutes tests unchanged).
- [ ] **Step 5: Commit** `feat(local-record): read item headings (number and title) from minutes and packet agendas`

---

### Task 3: Picker and writer

**Files:**
- Create: `backend/src/lib/localRecord/recordBills.ts`; Test: `backend/src/lib/localRecord/recordBills.test.ts`
- Modify: `backend/src/lib/localRecord/write.ts`; Test: `backend/src/lib/localRecord/write.test.ts`

**Interfaces:**
- Consumes: `ItemHeading` (Task 2); `sameItem`, `storedForm`, `itemNumberForms` (Task 1).
- Produces:
  ```ts
  // recordBills.ts
  export interface HeadingSeen { heading: ItemHeading; meetingDate: string; documentUrl: string }
  export interface RecordBill { itemNumber: string /* stored form */; title: string; meetingDate: string; documentUrl: string; line: string }
  export interface NoTitle { itemNumber: string; meetingDate: string; documentUrl: string }
  export function pickRecordBills(seen: HeadingSeen[], needed: Iterable<string>, known: Iterable<string>): { bills: RecordBill[]; noTitle: NoTitle[] };
  // write.ts
  export async function findBill(db: Queryable, city: CityScope, itemNumber: string): Promise<{ id: string } | 'ambiguous' | null>;
  export async function writeRecordBills(db: Queryable, city: CityScope, bills: RecordBill[]): Promise<{ made: number; retitled: number; skipped: number }>;
  ```
  `pickRecordBills`: for each needed item not `sameItem` with any known number, take headings with that item (either form) and a title; the latest `meetingDate` wins (ties: later `documentUrl` string); none with a title → `noTitle` (once per item, latest document). Output sorted by stored itemNumber.
  `findBill`: `source = 'onboard' AND number = ANY(itemNumberForms(n))`, LIMIT 2; two rows → `'ambiguous'`.
  `writeRecordBills`: per bill, `findBill`; a feed row (external_id not `onboard-record:%`) → skipped; an existing record row → set its title to the bill's title (callers pass only the winning heading of what they read, and the weekly job reads only documents newer than those already read), counting `retitled` when it changed; none → insert with the Global Constraints values. Sessions: reuse the session block of `writeFeed` (extract `sessionFor(db, city, itemNumber)` from it).
  `writeFeed` takeover: before each upsert, `UPDATE essentials.legislative_bills SET external_id = $feedExt WHERE jurisdiction = $1 AND external_id LIKE 'onboard-record:%' AND number = ANY(forms) AND NOT EXISTS (SELECT 1 FROM essentials.legislative_bills WHERE external_id = $feedExt AND jurisdiction = $1)`.
  `writeSponsorships`: replace its bill lookup with `findBill` (same `ambiguous_bill` / `no_bill` exceptions).

- [ ] **Step 1: Write failing tests**
  - recordBills: `makes a row for a needed item with a titled heading` (stored form `Ord 21-05` from a heading printing `Ordinance 2021-05`); `skips an item the feed lists in the other year form` (known `Ord 21-05`, needed `Ord 2021-05` → no bill); `skips headings nobody needs`; `latest meeting wins`; `no title gives noTitle, not a row`.
  - write: `writeRecordBills inserts with record values` (assert the INSERT params: external_id `onboard-record:Ord 2025-44`, url null, status_label `''`, source `onboard`); `never touches a feed row`; `is safe to repeat` (second call: made 0); `writeFeed takes over a record row` (fake DB holds a record row for `Ord 2026-31`; after `writeFeed` with feed item 6440 `2026-31`, the row id is unchanged and external_id is `onboard-6440`); `findBill matches either year form`; `findBill returns ambiguous for two rows`.
- [ ] **Step 2: Run** `npx vitest run src/lib/localRecord/recordBills.test.ts src/lib/localRecord/write.test.ts` — Expected: new tests FAIL.
- [ ] **Step 3: Implement** as in Interfaces.
- [ ] **Step 4: Run** the same — Expected: PASS, including the existing `writeSponsorships` tests.
- [ ] **Step 5: Commit** `feat(local-record): make bill rows from city headings; feed takes them over`

---

### Task 4: Check 4 knows heading-proven items, and runs last

**Files:**
- Modify: `backend/src/lib/localRecord/checks.ts`; Test: `backend/src/lib/localRecord/checks.test.ts`
- Modify: `buildContext` in `backend/src/lib/localRecord/refresh.ts`

**Interfaces:**
- Produces: `buildContext(names, terms, feedItems, date, extraKnown: Iterable<string> = [])`; `CheckContext.knownItems` holds four-digit forms (`normaliseItemNumber`); check 4 tests `knownItems.has(normaliseItemNumber(rc.itemNumber))`, with detail `"<item> is not in the feed or a city heading"`.

- [ ] **Step 1: Write failing tests:** `passes an item known only by a heading` (extraKnown `['Ord 21-05']`, roll call on `Ord 2021-05` → ok); `checks names and tally before the item` (unknown item AND an unseated name → cause is the name cause, not `unknown_item`); existing unknown-item test still gives `unknown_item` when everything else is fine.
- [ ] **Step 2: Run** `npx vitest run src/lib/localRecord/checks.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement:** move check 4 to just before the successful return.
- [ ] **Step 4: Run** `npx vitest run src/lib/localRecord` — Expected: PASS.
- [ ] **Step 5: Commit** `fix(local-record): the item check accepts heading-proven items and runs after the vote checks`

---

### Task 5: Weekly job makes record bills

**Files:**
- Modify: `backend/src/lib/localRecord/refresh.ts` (`runCity`); Test: `backend/src/lib/localRecord/refresh.test.ts`

**Interfaces:**
- Consumes: `minutesHeadings`, `agendaHeadings`, `pickRecordBills`, `writeRecordBills`, `findBill`, `buildContext(..., extraKnown)`.

Flow changes in `runCity`:
1. After `writeFeed`, read stored `onboard` bill numbers once: `known` = feed rows only (so a record row can be retitled by a newer heading); `stored` = all `onboard` rows (for `buildContext`).
2. Per vote document, after `parseMinutes`: `seen` = `minutesHeadings(text)`; `needed` = roll-call items and this document's sponsor-finding items not `sameItem` with `known`; `pickRecordBills` → `writeRecordBills`; add made numbers to `stored`; for each `noTitle` whose item is not in `stored`, `raise('unknown_item', '<date> <item> no title', { reason: 'no_title', itemNumber, url })`. `ctx = buildContext(names, terms, items, d, stored)`. Replace the feed-id bill lookup with `findBill` (`'ambiguous'` → `unknown_item` `{ reason: 'ambiguous_bill' }`).
3. Packets: collect `agendaHeadings(text)` per packet read into `seen`.
4. Before `writeSponsorships`: `needed` = sponsorship items not `sameItem` with `known`; pick from all `seen` of the run; write; raise `noTitle` as in 2.

- [ ] **Step 1: Write failing tests** (existing fakes): `stores a roll call on an item the feed does not list` (memorandum fixture with a numbered heading + title and a roll call on an unlisted item → one record bill INSERT, then roll call written, no `unknown_item`); `stores a packet sponsor on an unlisted item` (agenda heading + Council Sponsor line → record bill + sponsorship); `no title raises no_title and writes nothing for it`; `a listed item makes no record bill`.
- [ ] **Step 2: Run** `npx vitest run src/lib/localRecord/refresh.test.ts` — Expected: new tests FAIL.
- [ ] **Step 3: Implement** as above.
- [ ] **Step 4: Run** `npx vitest run src/lib/localRecord` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(local-record): weekly job makes bill rows from city headings`

---

### Task 6: First load reads headings

**Files:**
- Modify: `backend/scripts/local-record/first-load.ts` (`Read`, `readCity`, `applyAll`'s `billFor`); Test: `backend/scripts/local-record/first-load.test.ts`

**Interfaces:**
- Produces: `Read.headings: HeadingSeen[]` (every vote document's `minutesHeadings`, with its meeting date and URL). In `readCity`, roll calls are checked with `buildContext(..., extraKnown)` where extraKnown = items of titled headings in `read.headings` (collect headings in a first pass over the documents' texts, or re-check after the loop; builder's choice). `applyAll`: after `writeFeed`, `writeRecordBills` for the record bills needed by confirmed reader rows and owner-checked rows; `billFor` uses `findBill`.

- [ ] **Step 1: Write failing tests:** `readCity confirms a roll call on a heading-proven item` (fixture deps: a document whose item is not in the feed but is headed with a title → reader row `confirmed`); `readCity keeps unknown_item when the heading has no title`.
- [ ] **Step 2: Run** `npx vitest run scripts/local-record/first-load.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run scripts/local-record` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(local-record): first load reads item headings`

---

### Task 7: `--record-bills` narrow mode

**Files:**
- Create: `backend/scripts/local-record/record-bills-load.ts`; Test: `backend/scripts/local-record/record-bills-load.test.ts`
- Modify: `backend/scripts/local-record/first-load.ts` (flag `record-bills`, `FirstLoadOptions.recordBills`, dispatch like `--packets`, `FirstLoadResult.recordBillsApplied`, usage comment)

**Interfaces:**
- Consumes: `readCity`, `termsFromRoster`, `resolveSponsorships`, `packetMeetings`, `packetSponsorFindings`, `itemDatesFrom`, `applyOwnerChecks`, `pickRecordBills`, `writeRecordBills`, `findBill`, `writeConfirmed`, `writeSponsorships`, `saveDocument`, `sha256Hex`.
- Produces:
  ```ts
  export interface RecordBillsRunContext { out: string; apply: boolean; now: Date; city: CityConfig; names: NameFile; roster: InventoryRoster; ownerChecks: CheckedOwnerCheck[]; inventory: InventoryItem[] }
  export async function runRecordBills(ctx: RecordBillsRunContext, deps: FirstLoadDeps): Promise<FirstLoadResult>;
  export interface RecordBillsFile {
    city: string; hash: string;
    numberFixes: { externalId: string; from: string; to: string }[];       // feed items with printedNumber
    bills: RecordBill[];
    rollCalls: { date: string; itemNumber: string; question: string; outcome: string; tally: PrintedTally; votes: { politicianId: string; position: string; nameAsPrinted: string }[]; documentUrl: string; source: 'reader' | 'owner-check' }[];
    sponsorships: SponsorRowOut[];
  }
  ```
  `hash = sha256Hex(JSON.stringify({ numberFixes, bills, rollCalls, sponsorships }))`.

Dry run: `readCity`; read the packets of `packetMeetings(...)` (as `runPackets` does, same cache); `needed` = items (not in the feed in either form) of confirmed reader rows, owner-checked rows, and resolved sponsorships; `pickRecordBills(read.headings + packet agenda headings, needed, feed item numbers)`. Rows = confirmed reader rows and owner-checked rows on a made bill; sponsorships on a made bill, minus subjects a packet disputes. Write `record-bills.json` and `record-bills-report.md` (sections: number fixes; bills with number, title, heading line, document link; roll calls with tally and each member's vote by name; sponsors with name as printed and sentence; `no_title` items; counts).

Apply (one transaction): refuse unless `record-bills.json` exists and its hash equals a fresh read's hash. Then: number fixes (`UPDATE … SET number = $to WHERE external_id = $externalId AND jurisdiction = $city AND number = $from`); `writeRecordBills`; save each source document (as `applyPackets.saveSource`); `writeConfirmed` for each roll call whose `external_vote_id` is not already `confirmed`; `writeSponsorships` for subjects with nothing stored (as `applyPackets`); mark resolved the open `unknown_item` exceptions on subjects now written (`status = 'resolved', resolved_by = 'record-bills', resolution = 'bill row made from city records'`). Return counts.

- [ ] **Step 1: Write failing tests:** `dry run lists bills, roll calls, sponsors and number fixes`; `dry run opens no database` (deps without `connect`); `apply refuses without record-bills.json`; `apply refuses when the hash changed`; `apply writes only listed rows`; `second apply changes nothing` (fake DB already holding the rows → no INSERT/UPDATE of roll calls or sponsorships); `resolves the unknown_item exceptions it fixed`.
- [ ] **Step 2: Run** `npx vitest run scripts/local-record/record-bills-load.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm run test:unit` — Expected: all PASS.
- [ ] **Step 5: Commit** `feat(local-record): --record-bills mode stores votes and sponsors waiting on a bill`

---

### Task 8: Real-data dry run (no writes)

- [ ] **Step 1:** From `backend/`:
  ```bash
  DOTENV_CONFIG_PATH=~/Documents/GitHub/ev-accounts/backend/.env npm run local-record:first-load -- --city place:1805860 --inventory ~/Documents/GitHub/.planning/research/local-inventory/bloomington-in --out ~/Documents/GitHub/.planning/research/local-inventory/bloomington-in/record-bills-run-1 --cache ~/Documents/GitHub/.planning/research/local-inventory/bloomington-in/packets-run-1/cache --record-bills
  ```
- [ ] **Step 2:** Check the report against the 34 items in the session note `missing-bill-rows-causes.md`: every item is a bill, a number fix (Ord 23-23; also Ord 22-05), or a listed `no_title`. Any other row, or a title not printed in its document, is a bug to fix before handing over.
- [ ] **Step 3:** Hand the report to the owner. Stop: PR, merge, and `--record-bills --apply` each need the owner's yes.
