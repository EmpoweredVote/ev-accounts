# Verification rules that each cost a real failure

Moved verbatim from the root `CLAUDE.md` on 2026-12-01 to cut the tokens every session starts with. The root file keeps a one-line headline for each rule and links here; **this page is the full text and the evidence.** Edit rules here, and keep the headline in `CLAUDE.md` in step.


Every rule here is in the file because skipping it broke something. They are about *checking* —
they belong to no one subsystem, so they sit on their own rather than inside the section where
each was first learned.

- 🔴🔴 **A UNIFORM ANSWER IS A BROKEN DETECTOR UNTIL A POSITIVE CONTROL PASSES — AND THE CONTROL
  MUST BE WATCHED FAILING FIRST.** A control that has only ever passed proves nothing: it can pass
  for the wrong reason, an earlier gate can shadow the one you meant to test, and a tamper that
  cannot trip the comparison tests nothing at all. Plant the fault, see the detector go red, then
  remove it and see it go green.
  - ⚠ **A control proves a verifier CAN fail. It does not prove the verifier reads the RIGHT
    ROWS** — for that, check the count it actually examined.
  - 🔴 **A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING, AND IT LOOKS LIKE A PASS.**
    On 2026-10-26 a `sed` that built a tamper file failed on a quoting error, left a **0-byte**
    file, and `dry-run-migration.mjs` reported **`DRY RUN OK`** on it — an empty migration passes
    every gate it does not contain. **Assert the tamper is PRESENT in the file before running it**
    (grep for a marker, or build it in a script that exits non-zero when the replacement misses).
  - 🔴 **A CONTROL CAN FAIL CORRECTLY, FOR THE WRONG PROPERTY, AND STILL MISS THE DEFECT.**
    `ev-jobs-legiscan` died of heap exhaustion; the fix shipped a real control proving a repeat
    read re-parses — that nothing is **retained** — and the job died again, because the defect was
    **allocation on the first read** (26,707 entries inflated back to back to read one integer).
    Removing retention is not removing allocation. **Ask what the defect's MECHANISM is and pin
    that**, not the nearest property that is easy to assert.
  - Change one thing per tamper. A tamper that trips three assertions at once tells you the suite
    is alive but not which guard holds which claim.
  - 🔴 **Run a tamper inside a worktree of the repo, never a copy outside it.** Two Stage 5 brake
    checks read repo files (a reader prompt) and fail in a copy for that reason alone, so the
    tamper proved nothing (2026-12-21). A check whose setup reads the real clock is flaky: use
    fixed past times.
  - 🔴 **A planted-row proof parses the file; it never greps for a key and value.** A `grep -c
    '"settled_by": "checker"'` cannot see compact JSON (no space after the colon) and passed a
    planted row it could not see (live-audit prep, 2026-12-21).
- 🔴🔴 **A GATE NO CONTROL REACHES IS A GATE NOBODY HAS TESTED, AND TWO GATES CATCHING ONE FAULT
  IS WHAT HIDES IT.** Gates run in order, so a tamper stopped by an earlier one says nothing about
  a later one — and the earlier gate firing looks like success. `CC_0376` planted three label-swap
  tampers before one reached its point-to-member chain gate: the first was stopped by an
  incumbent-consistency check, the second by a gate the first tamper had just bought. Only a
  tamper that leaves every other table correct and self-consistent tests the last gate in a chain.
  ▶ **Track which gate each control fires on, not just that it went red.** A gate with no control
  of its own is untested however many controls the file has. The same holds for two windows over
  one list: a brake read its first 20 and last 20 places, both caught the planted misses under
  either sort order, and a wrong sort passed 472/472 until a fixture put misses where only one
  order reaches them (2026-12-21).
- 🔴🔴 **A UNION OR COVERAGE GATE CANNOT SEE WHICH VERSION OF A MAP IT HAS, AND ITS NUMBER WILL NOT
  EVEN WOBBLE.** Two complete partitions of the same area have *identical* unions by construction,
  so every coverage, overlap and bounding-box measure agrees to the last decimal. Measured: New
  Hampshire's superseded 2012 councilor map covers the TIGER state outline to **99.6836%, the same
  figure as the 2022 map to four decimal places**, and differs from it on 66 of 259 towns.
  ▶ Only evidence about **which district a NAMED PLACE belongs to** separates two vintages. Where
  a statute names places (New Hampshire names all 259), that is the strongest anchor available —
  stronger than a county composition, and it leaves no district unpinned.
- 🔴🔴 **A FLAT CONTROL TESTS NOTHING, AND A CONTROL DERIVED FROM THE DATA UNDER TEST MOVES WITH
  THE DEFECT.** A blank grey frame proves a detector can return "nothing"; it proves nothing about
  what the detector does with real input. Worse, a threshold or baseline computed *from the same
  rows you are checking* shifts when they shift, so the check silently follows the fault instead of
  catching it. **Derive the control independently of the data under test.**
- 🔴🔴 **A CONTROL SET THAT IS UNIFORM IN A PROPERTY THE DETECTOR DEPENDS ON CANNOT TEST THAT
  PROPERTY — AND IT PASSES WHILE A WHOLE CLASS OF INPUT WALKS THROUGH.** This is the companion to
  "a uniform ANSWER is a broken detector", with the uniformity sitting in the *controls* instead of
  the output. `check-portrait-framing.mjs` had two fixtures, a **green** matte and a **white**
  matte, and a centre test that asked "is the middle the same colour as the surround". Neither
  colour can occur in a human subject, so no fixture had ever exercised a **dark** surround — and a
  pure-black border passed the gate, because dark hair, a dark jacket and shadow are near-black in
  every portrait, so **the subject itself voted the frame innocent**. Both controls were green
  throughout. ▶ **List what your fixtures hold constant, and add one that varies it.** A second
  fixture of the same kind is coverage of nothing.
  - 🔴 **TWO DETECTORS CAN BE COMPLEMENTARY RATHER THAN REDUNDANT, AND GEOMETRY DECIDES WHICH.**
    The same gate could not see a rectangular frame *structurally*: a disc of full width touches
    the left and right edges at their midpoints, so **no side of a disc image is flat along its
    whole length**. A per-side test sees a letterbox and a corner-and-diagonal test sees a disc,
    and neither can be made to see the other by moving a threshold. **Ask whether the shape you
    missed is reachable by the measurement you have before you retune it.**
  - 🔴 **A PREDICATE OF SEVERAL `&&` CONDITIONS FAILS FOR EXACTLY ONE REASON, AND NOTHING PRINTS
    IT.** That gate reported only its flagged rows, so a passing row produced **no numbers at all**
    and the verdict was readable while the evidence for it was not. ▶ **Print every row a detector
    scanned, not only its hits** — otherwise "why did this pass?" costs a re-implementation.
- 🔴🔴 **A COUNT OF EVENTS THROWS AWAY THE MEASUREMENT OF THE EVENTS, AND THE MEASUREMENT IS
  USUALLY THE ANSWER.** `check-portrait-framing.mjs` walked the four corner diagonals of an image
  and asked **how many** of them left the matte. A circular crop answers four. A person cut out on
  plain white answers four as well — so over the 9,481 published headshots the gate flagged 44 and
  **33 of them were real photographs**. The number it already had and discarded was **how far
  along each diagonal** the surround ended: a disc is round, so all four are the same, while a
  person ends at their hair on the top two and their shoulders on the bottom two. The three
  positive fixtures read 0, 1 and 3; every real manufactured surround in the corpus read 0–2; the
  nearest real photograph read 8. One term, 44 flags down to 12. ▶ **When a detector counts
  occurrences, ask what it measured to find them and whether that number discriminates.**
  - ⚠ **A TUNING PASS NEEDS THE WHOLE CORPUS, NOT THE SET THAT PROMPTED IT.** The repair before
    this one was measured over 36 images and reported **zero false positives**; the first 500
    random published headshots produced one, and all 9,481 produced 33. The 36 were the batch
    being worked on, so they were uniform in exactly the thing that was wrong. **Nothing about a
    detector's error rate is known until it has been run over the population it will police.**
  - 🔴 **TWO GATES OVER ONE CORPUS ARE NOT REDUNDANT WHEN THEY ASK DIFFERENT QUESTIONS, AND THE
    SECOND ONE'S FINDINGS ARE INVISIBLE TO THE FIRST.** Every one of the 11 real framing defects
    had **passed** `check-headshot-faces.py` — two of them are the **State Seal of Washington** and
    the **Great Seal of North Carolina**, which contain a portrait, so a face detector clears them
    honestly and correctly. "We already check the headshots" is not an answer to "do we check
    *this*".
  - 🔴 **A FLAGGING GATE NEEDS ITS BACKLOG WRITTEN DOWN AS DEFECTS, NOT AS ACCEPTANCES.**
    `data/headshot-framing-known.json` keys on **(url, sha256)** like `headshot-accepted-flags.json`
    — the hash is the load-bearing half, because our storage overwrites a file **in place** at the
    same URL — and every entry must declare which of two opposite things it is: a **defect** that
    is still published and still owed a re-source, or an **accepted** row the gate reads wrong,
    with the reason. Both suppress the red; only one is a queue. **A defect filed as an acceptance
    is a defect nobody will ever fix.**
- ⚠ **A UNIFORM PROBE RESULT CAN BE A PROPERTY OF YOUR SAMPLE, NOT OF THE DATA.** Before concluding
  "they are all like this", check that the sample was not itself selected by the thing you are
  measuring.
- ⚠ **A PERCENTAGE COLUMN MAY BE COUNTING BLANKS IN ITS DENOMINATOR** — a reported 47.5% was really
  58.2%. Ask what the denominator contains before quoting a rate.
- 🔴 **A MASTER-ONLY GATE CANNOT VET THE MERGE THAT TRIPS IT.** It reads production data and runs
  after the merge, so it fails on *the next* PR and names an innocent author. Carry the check into
  the migration's own post-verify, as a delta, if you need it to block the guilty change.
  - 🔴🔴 **AND APPLYING A MIGRATION BEFORE ITS READ-PATH CODE MERGES HOLDS THAT GATE RED FOR
    EVERYONE, FOR AS LONG AS THE BRANCH STAYS OPEN.** The gate reads **production data with
    MASTER's code**, and those two are different things that can disagree for days.
    `CC_0366`-`CC_0372` created Colorado's and Louisiana's board districts in production while
    the `X-ST-BOARD` line that makes them readable sat unmerged in `districtQueries.ts` and
    `geoIdGuard.ts`. `check:reachability` reported **`UNREACHABLE` 20 against a baseline of 7**
    — new buckets `co|STATE_BOARD` 8 and `la|STATE_BOARD` 5 — and failed **four consecutive
    master runs**, every one of them somebody else's merge. Merging the PR took it straight back
    to 7 with no baseline change: the gate was right the whole time and the branch was late.
    🔴 **So do not raise the baseline to clear this red** — see § Officeholder occupancy in `backend/migrations/CLAUDE.md`, *never
    raise it at all*. ▶ **A districted body on a new `X…` layer is not safe to apply to
    production until its registration is on master.** Land the migration and those two code
    lines together, or merge the same day you apply.
- 🔴🔴 **A TRUNCATED DISPLAY MANUFACTURES FINDINGS, AND IT BIASES THEM TOWARDS LOOKING LIKE
  DUPLICATES.** Cutting a column to fit makes distinct values collapse onto one another, and that
  collision is exactly the shape of a real defect, so the artefact reads as a discovery. On
  2026-11-02 a report column formatted a district label with `.slice(0, 24)` — and
  `"Congressional District "` is exactly 23 characters — so every two-digit district printed as
  its first digit alone. Two different candidates appeared to share one implausible district,
  which was reported as a race-mapping bug and was retracted: both were mapped correctly.
  ▶ **Print the field at FULL WIDTH before believing a pattern in it, or read the stable key
  beside it.** `ocd_id` carried the right answer throughout and was never displayed.
  - 🔴 **A NORMALISATION STEP MANUFACTURES THE SAME SHAPE, AND IT LOOKS LIKE TWO SOURCES
    DISAGREEING.** `CC_0377` cross-checked LA County's JSON against the same county's
    server-rendered page and three candidates came back "absent from the text page" — a
    disagreement about who was on the ballot. The pages write accents as numeric entities
    (`LA CA&#xD1;ADA`, `ERIK PE&#xD1;A`) and the parser did not decode them. ▶ **Before
    reporting a mismatch between two readings, ask what your own pipeline does to the field —
    and give the comparison a positive control that names a row it must be able to see.**
- 🔴🔴 **PDF TEXT HAS NO ROWS. PAIR IT BY COORDINATES, NEVER BY THE ORDER THE CONTENT STREAM
  EMITS IT.** A PDF stores positioned glyph runs, so "the next string" is not "the value in this
  row" — report generators routinely write a label and its figure at different baselines, and a
  reader that walks the stream pairs each label with the NEXT row's or the next CONTEST's number.
  🔴 **It fails by producing real values from the real document in the wrong places**, which is
  why it reads as a finding rather than as a bug: `CC_0423` reported Racine County's `Sheriff`
  contest as **"Amy Vanderhoef 54,674"** — she is the Clerk of Circuit Court — and paired the
  clerk's contest with `Yes 43,284 / No 36,344`, a referendum two pages later. It concluded the
  document was "OFFSET BY ONE BLOCK" and that "not one number in that extraction may be read".
  ⚠ **The document was fine and every number was readable.** Clustering the runs by `y` and
  reading each row left-to-right by `x` recovered the whole table at once
  (`backend/data/local-races-2026-audit/read-racine-pdf.mjs`).
  - ▶ **This is the fix for the whole family**, not one county's workaround: the same misreading
    is on file against the Massachusetts city PDFs and the Oregon 2024 abstract. `pdftotext
    -layout` only *mitigates* it — it still emitted the drift above.
  - 🔴 **Check the figures against a SECOND document and close the arithmetic.** A per-ward
    statement of votes cast is a different document from a summary report; summing its wards is
    an independent read, and it caught a wrong page range here (a **partial sum**, which looks
    exactly like two sources disagreeing, and is the failure mode a ward tally has — so a tally
    must print how many rows it summed). ⚠ **A "Total Votes" column may or may not include the
    write-in line, and both are on file**: Racine County excludes it (`CC_0410`, re-derived by
    arithmetic in `CC_0424`), Cambridge MA includes it (`CC_0411`). Neither can be assumed;
    make the contest's arithmetic close.
  - ▶ **Rendering a page to an image and reading it as a picture is a genuinely independent
    mechanism**, and the cheapest control available on a document nobody else publishes.
- 🔴🔴 **BOUND A PARSE BY THE DOCUMENT'S OWN STRUCTURE, NEVER BY A BLACKLIST OF WHAT ELSE MIGHT
  BE IN IT.** A section reader that stops at a list of headings you thought of cannot see the
  heading you did not, and everything after it is read as part of the section before — with a
  plausible value, not an error. Nebraska's 2024 canvass book prints "Judge of the District
  Court", "District 3", "Lancaster" a few pages past the Board of Regents, so a blacklist that
  had not thought of judges would have recorded Lancaster County as part of **Regents District
  3**. Take each section's page range and stop-title from the book's **own table of contents**
  instead (`backend/data/state-exec-2026-results/parse-ne-canvass-counties.mjs`).
  ▶ It applies to any delimiter you supply from outside the document: ask what the document
  itself says its parts are.
- 🔴🔴 **A PREDICATE READS THE SHAPE OF A VALUE, NEVER WHAT THE VALUE IS.** Before naming or acting
  on the class some `WHERE` clause catches, `GROUP BY` the discriminating field and read a sample
  of real rows. **Deleting raises that bar, it does not lower it.** ⚠ A lookalike key can be a
  clean permutation of a real one, so "this looks malformed" is a hypothesis, not a finding.
  - 🔴🔴 **AND A COUNT OF MATCHING ROWS IS NOT A CLAIM ABOUT *WHICH* ROW.** Texas holds **three
    identical `Texas Railroad Commissioner` office rows** in one district and only one was up; a
    gate asserting "exactly one of the three is in the selection" **passed while the wrong
    commissioner was dated**, because a tamper that SWAPS the selected sibling leaves every count
    in the file correct. ▶ **Assert the discriminating FIELD** — here, that the selected row carries
    the election's race — not the cardinality. ⚠ A sibling-**expansion** tamper does not test this:
    adding rows moves a total, so an earlier count fires and the arm that matters is never reached.
- 🔴🔴 **A SUBSTRING TEST ON A NARRATIVE FIELD TESTS NOTHING, BECAUSE THE NARRATIVE DISCUSSES THE
  RULE AND SO CONTAINS ITS NAME.** A gate asked whether the Texas Lieutenant Governor's
  `office_swearing_in.authority` contained `'§ 16(a)'` **anywhere**. It does — twice — because the
  text goes on to explain *that Art. IV § 4 names only the Governor*. So the control that swapped
  the **opening** citation to § 4 came back **green**: the gate was satisfied by the sentence
  explaining the distinction it exists to enforce. ▶ **A citation is the instrument a row is
  governed UNDER — a claim about the FRONT of the field.** Use `LIKE 'prefix%'`, never
  `LIKE '%needle%'`. ⚠ It matters most where nothing else can see the defect: both Texas offices
  start 2027-01-19, so the date is right under either citation and the `authority` text and
  `rule_id` are the only mechanical trace (the Washington shape, `CC_0487`).
- 🔴🔴 **A RECOVERY KEY THAT IS A `LIKE` ON A PROSE COLUMN IS POISONED BY A CROSS-REFERENCE.** A
  wave is recovered with `source LIKE '%<slot>%'`, and `CC_0514`'s `seat_officeholder` narrative
  explained what `CC_0515` does — and named it — so all **12** of its rows answered to `CC_0515`'s
  own "have I already run?" gate and the chain aborted. **The prose was correct and the key was
  poisoned.** ▶ **Describe a sibling file in the HEADER, never in a column a recovery query matches
  on**, and gate on this file's rows carrying no other slot.
- 🔴🔴 **GREEN CI IS NOT "THE SERVER BOOTS".** Four deploys have gone out green and failed to
  start. Boot the built artifact against a **dead** `DATABASE_URL` and watch it come up; and note
  that `npm install` passing is not `npm ci` passing — the lockfile is what the deploy resolves.
- 🔴🔴 **PUT THE DIAGNOSTIC WHERE THE PROCESS CAN STILL REACH IT.** A summary printed after the
  loop teaches a crash nothing. Log the size before, and progress from inside. For memory,
  `heapUsed`, `external` and `rss` are three different answers — print all three, because the one
  that grows tells you which thing is leaking.
  ⚠ **A green run can be a no-op.** Read what it says it did, not just its exit code.
- 🔴🔴 **`WebFetch` FABRICATES NAMES AND DATES AND FORMATS THEM AS QUOTATIONS.** It once invented
  four officeholder names and three district labels and presented them as quoted text from the
  page. Use it to LOCATE a document; never source a **name, a date or a count** from it. A web
  search summary is a lead, not evidence — open the page and read it.
- 🔴 **A CLEAN HTTP 200 LIES IN AT LEAST FIVE WAYS**, and each one reads as success: an ACS or API
  host returning an **HTML error page**; **TIGERweb layer 0** answering for a layer that holds
  nothing; a **parked domain**; a **truncated body** — check `Content-Length` against what you
  received; and a **soft 404**, a "not found" page served as 200. Assert on the *content* you
  expected, never on the status code alone.
- 🔴 **A WAF REJECTION CAN BE HTTP 200 OR 202, so never judge a fetch by `r.ok`.** F5 WAFs on
  government hosts reject Node's `fetch` on its TLS fingerprint and answer 200 with a challenge
  body; `curl` and Python `requests` get through. Wikimedia 429s a generic UA. ⚠ The inverse
  happens too, and a challenge may cover **pages** while leaving **files** open.
  - 🔴 **A `User-Agent` ALONE IS NOT "A BROWSER", AND THIS LINE USED TO SAY A 403 THAT SURVIVES
    ONE MEANS FETCH IT IN PLAYWRIGHT.** That sent `CC_0423` to Playwright for Racine County's
    election PDFs, and the next session reproduced the 403 and then got **HTTP 200 and the file
    out of plain `curl`** by sending the rest of what a browser sends: `Accept`,
    `Accept-Language`, `sec-ch-ua`, `sec-ch-ua-mobile`, `sec-ch-ua-platform`, the four
    `Sec-Fetch-*` headers and `Upgrade-Insecure-Requests`. A WAF scoring request *shape* sees one
    spoofed header against a dozen missing ones. ▶ **Send the whole header set before escalating**
    — Playwright is the answer to a TLS-fingerprint or JS challenge, not to a thin request.
    The worked set is in `CC_0424`'s header.
- ⚠ **READ THE BODY OF A 503 BEFORE CALLING A HOST DEAD.** Government sites commonly answer 503
  with "site is being rebuilt" or a maintenance notice — a temporary state with a successor URL in
  it, not an outage to retry forever.
- ⚠ **A PUBLISHER'S OWN HUB CAN SERVE A SUPERSEDED MAP**, with the same district count over the
  same area and different answers per address. A plausible count is not evidence of the right
  vintage — check which map legally governs.
- 🔴 **ONE DENIED COMMAND IS NOT A BLOCKED PATH.** Try a different shape before reporting a
  capability as unavailable — and **never print a secret's value** while doing it. ⚠ An
  unexplained break from the normal workflow usually means "I am doing this wrong", not "the
  environment changed".
- ⚠ **A WORKAROUND SIZED IN UNITS OF A BUG OUTLIVES THE BUG FIX.** When a constant is chosen to
  dodge a defect, write down what it is dodging, or it becomes permanent and nobody can say why
  it is that number. 🔴 Render instance of the same thing: **`NODE_OPTIONS` applies to the BUILD**,
  so a heap flag meant for a job belongs on that job's START command.
- **Image sourcing is measured, not eyeballed.** A no-monochrome rule that is not enforced in code
  is not enforced — unenforced it cost 156 frames. **A badge is portrait-shaped: look at the image
  before accepting it as a headshot.** **A bare CDN URL is not the original** — both the resize and
  the quality loss can be hiding in the query string.
- 🔴 **A stand-in for an outside program cannot show that you call it wrongly.** `npm run council` called `pdfimages` with one argument too many; the
  program printed its help and failed, the code read that as "no pictures", and every scanned page passed as an empty one. The test used a made-up
  answer and was green (2027-01-01). ▶ Run the real program once in a test, check its exit code, and let a failure count as "not read".
