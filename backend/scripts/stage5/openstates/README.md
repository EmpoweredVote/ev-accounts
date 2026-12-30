# Open States data in the LegiScan dataset layout

A state with no LegiScan dataset on disk can be run from Open States data. Open States is free, public domain and
needs no key, so nothing here spends the LegiScan monthly cap. Built 2026-11-13 for Washington and Tennessee, moved
here and proved on Utah on 2026-11-15.

Open States is the **index**: which bills, who sponsored them, which roll calls, how each member voted, and the
address of the legislature's own page for each. It is never the citation. A vote line is read from the legislature's
own roll-call page and checked against it (`src/lib/stateRollCallEvidence.ts`).

## Steps (per state; the dump is one file for every state)

```bash
W=<work dir>          # a LOCAL folder outside the repo; it holds id_registry.json, name_overrides.json and extracts/
# 0. Look first: the 2026-11 extracts of 32 states and Puerto Rico are in private storage, not on the Mac (list: scripts/legiscan/cache-copies.tsv).
#    python3 scripts/legiscan/cache_copies.py restore extracts-<YYYY-MM>-<st>   # then go to step 3
# 1. Only for a state or month we do not hold. The monthly dump: about 11 GB, no sign-in. Ask the runner before a download this size.
#    https://data.openstates.org/postgres/monthly/YYYY-MM-public.pgdump
# 2. One state's rows -> $W/extracts/<YYYY-MM>/<st>/ (needs pg_restore 17: brew install postgresql@17; about 3 minutes)
python3 -I scripts/stage5/openstates/extract.py <dump> ut $W
# 3. Convert -> $W/../datasets-openstates/<ST>-<session id>/<ST>/<session>/{bill,vote,people}
python3 -I scripts/stage5/openstates/convert.py $W/extracts/<YYYY-MM>/ut
#    In our shared folder it then stores each session, the registry and our corrections in Supabase, reads them back and lists them
#    (sessions.py keep; extract.py stores its rows too). "NOT STORED" = the only copy is on this computer: run the command it names.
#    Commit the changed lists in scripts/legiscan; the folders leave with: npm run session -- tidy --go
# 4. Put links where the Stage 5 tools read LegiScan datasets; it leaves out a session LegiScan covers already
python3 -I scripts/stage5/stage5_init.py sessions --stage5 <stage5>
```

From there the state runs like any other: `scan_bills.py`, `sponsor_cover.py`, `link_check.py`, and step 7 with
`"votes": "legiscan-plan"` in the recipe. `_onfile.py` finds the folders, so no tool calls LegiScan.

🔴 **Keep `id_registry.json`.** It maps Open States ids to the numbers we hand out (`session_id` 900001+, `bill_id`,
`roll_call_id` and `doc_id` 90000001+, `people_id` 9000001+). Without it every number changes, and every `idmap.tsv`
and saved pair breaks. `convert.py` refuses to start a new registry unless `OPENSTATES_NEW_REGISTRY=1`. A new number is the kind's highest
plus one, kept per kind as the run goes (2026-11-20: finding it by scanning the whole registry for each new id took
14 minutes a California session; the numbers handed out are the same).

🔴 **Never keep an Open States folder and a LegiScan folder for the same session in one `ds/`**: the scan counts
every bill twice. `stage5_init.py sessions` sees to it; a special session that LegiScan does not hold goes in its `OWN_BILLS`.

## What is different from a LegiScan dataset

| | LegiScan dataset | Converted from Open States |
|---|---|---|
| Marker | none | `<ST>-<id>/.openstates.json` (source, counts, warnings, voters it could not identify, labels linked across sessions) |
| Ids | LegiScan's | ours; **no legiscan.com page exists for them** |
| A vote's citation | `legiscan.com/<ST>/rollcall/…`, checked against LegiScan's record | the roll call's `state_link`, the legislature's own page, checked against that page |
| A sponsorship's citation | `legiscan.com/<ST>/bill/…` | none is made: it keeps the official page it is cited on, and is listed in `legiscan/sponsor-own-page.json` |
| Bill text | `getBillText(doc_id)` | download `texts[].state_link`; a `doc_id` here means nothing to LegiScan |
| Committee votes | mostly present | often missing |
| Party | printed | never written |

How step 7 tells them apart: `legiscan-rollcalls.ts` marks a hit `openstates: true` when the bill file carries
`_openstates`; `state_legiscan.py pairs` then writes the roll call's own page as the pair's address;
`legiscan-evidence-lines.ts` reads the line from that page with the verifier's own fetch; `legiscan_merge.py`
cross-checks the line's vote against the finding, as for a LegiScan line.

## A voter Open States could not name

A roll call can print a voter Open States did not tie to a person ("Emerson Levy" for the dump's "Em Levy", Maine's
"Bridgeo, W.R."). `convert.py` keeps such a voter as a name-only record with a made-up id, and since task ID-5
`link_check.py` never links it: `idmap.tsv` holds only ids the member-id map trusts. The link check lists it in
`idmap-leads-<xx>.tsv` with its fix: the record's `override_key` (`<ST>:<session>:<chamber>:<printed name>`, written by
`convert.py` from 2026-12-05; re-run it for older folders) and the member's Open States id. Check the name against the
legislature's own roll call, add the pair to `name_overrides.json` with a `_<ST>_<why>` note, and re-run `convert.py`
for the state. The votes then sit under the member's own Open States person, which the map already links by seat.
Measured 2026-12-05 over 14 pilot states: 107 such records, about 4,500 of 7.3 million member votes (most: Ohio 1.3%,
South Dakota 1.2%).

A voter printed with a title ("Representative Bert Anderson", North Dakota) or a middle initial the dump's name lacks
("Paul J. Thomas" for "Paul Thomas") is read without it by `convert.py`, against the session's roster of that chamber,
and only when one member fits (task ID-8, 2026-12-06). `link_check.py` also makes a lead of a name-only label that fits
one member by family name and the start of the given name ("Jensen (Kevin)", Hawaii's bare "NAKAMURA"), and of a line
the old `idmap.tsv` held that the map does not take over; a lead stays in the file until its record is linked.

A voter Open States tied to the **wrong** person is out of reach of the label form: `convert.py` reads a label entry
only for a voter with no person id, and a sponsor row carries the bill's chamber, not the member's. South Dakota's
2019-2020 House "Hansen" and "Perry" are tied to Tom Hansen and Tad Perry, members until 2012, whose memberships end
then, so no rule sees the link is wrong. For such a case write a person entry,
`"<ST>:<session>:person:<wrong ocd-person id>": "<right ocd-person id>"`, with its `_<ST>_<why>` note. It moves that
session's votes and sponsorships, in every chamber, and is applied after every other rule, so the other-chamber rule
cannot undo it (Open States seats Carl Perry in the Senate from 2019; he sat in the House until 2025). The run prints
each move, lists them in `.openstates.json` under `person_overrides_applied`, names an entry that moved nothing, and
stops on an entry naming a person the extract does not hold. Tests: `test_convert_person_override.py`.

A person entry also serves a member Open States keeps under two records (an older one the id map does not hold, a
newer one it does; Michigan and Missouri re-scraped their members in 2023): one entry per session moves the older
record's rows to the newer. `--override-routes` lists only rows the dump itself ties to the older record. A row with no
person id that convert.py's roster links to it by name is swapped in the dataset folders but not routed, so the
database never takes it (ADR 0010 § 5; follow-ups run 2, B6).

When the wrong person also holds rows that are rightly theirs, narrow the entry to the printed name:
`"<ST>:<session>:person:<wrong ocd-person id>:<printed name>": "<right ocd-person id>"`. Only rows of that session tied
to that person AND printing exactly that name move; it is read before a bare person entry for the same person. Utah
2024–2026 (task 80): the dump ties every sponsorship printed "Peterson, Thomas W." to Karen M. Peterson, whose own rows
("Peterson, Karen M.") are tied right, so a bare entry would have moved hers too. An entry that moves nothing is
named in the run's output, and one with an empty name stops the run.

The database loader for the dump (`scripts/bill-history/openstates-import.ts`) reads the dump's own person ids and
would skip these rows. So that it keeps them, with the same rules, run
`convert.py <extract> --override-routes <file>`: it writes, by Open States row id, every dump vote and sponsorship an
entry moves (label or person form, through the other-chamber rule and roll calls filed under the whole legislature
alike), and stops without writing a dataset folder or touching the registry. Rows the other rules (roster, bridge)
settle are not listed: the database never links by name. Pass the file to the importer as `--override-routes <file>`;
it refuses a file written for another extract or for other entries of its state in `name_overrides.json`, and a row
the extract ties to someone else. The file records `name_overrides_state_sha256`, the fingerprint of its own state's
entries only (`<ST>:…` keys; notes and other states left out), so an entry added for one state leaves every other
state's file current (fu6, 2026-12-11: before it, one MS entry staled 19 files). A file written before that field
is checked on the whole file's bytes. Re-run it, and repoint `backend/data/bill-history/required-routes.tsv`, in the
same PR as every change to that state's entries. `--labels-only` files carry the same field and the same check. Measured on South Dakota 2017–2026 (2026-12-07):
8,545 member votes and 1,580 sponsorships kept that were skipped before. Tests:
`test_convert_override_routes.py`, `src/lib/openstates/overrideRoutes.test.ts`.
The merge for a session we hold from LegiScan (`scripts/bill-history/openstates-merge.ts`, Open States base) takes the same
file as `--override-routes` (task 64, Nevada 82nd/83rd: 2,002 votes printed with a name and no person id). It also refuses
a route whose member the extract seats in no chamber during the route's session. Once a session holds routed rows, every
later merge run on it needs the flag, or the routed rows read as strays and `--apply` is refused.
🔴 Every session whose stored rows came through a routes file is listed in `backend/data/bill-history/required-routes.tsv`
(ND 65–67S1 and MI 2017–2020 lead sponsors, SD 2017s–2024 leads, UT 2026, NV 82/83 and a census: 90 sessions in 19 states): the
importer, the merge and `bill-copies-cleanup.ts` refuse a run over one unless `--override-routes` names a file holding
that session's rows (leads, where the row says `leads`); the refusal names the file. Add a row in the PR of any load
that writes a session with a routes file. A deliberate run without it: `--without-required-routes "<written reason>"`.

## A session whose roll calls the dump does not hold

A dump can hold a session's bills and none of its roll calls. Utah's 2025 General Session is one: 959 bills and 0
roll calls in the 2026-11 dump, with the sessions either side full. Count roll calls per session before a run; a
year that has a special session can hide a missing regular one.

The count is a tool, and it exits 1 when a session with 50 bills or more has no roll call, or roll calls that list no
voter. Run it on the extract before the scan:

```bash
python3 -I scripts/stage5/openstates/coverage.py $W/extracts/2026-11/ut
```

In the 2026-11 dump it names gaps in Utah (2025), Maryland (2023), Minnesota (2020 special sessions to 2021-2022),
North Dakota (the 66th and 67th assemblies) and Nevada (the 80th, 81st and 84th sessions). Puerto Rico's
2026-11 extract holds 23,736 bills (2009 to 2028); the copy stored on 2026-12-27 was empty, because the tool asked for
`state:pr` and the dump files it under `territory:pr`, and was replaced on 2026-12-28. It has roll calls for 2017 to 2024 but no member votes. It also prints each state's roll-call addresses, which is the page a state reader has to read.

`fetch-legislature-rollcalls.ts` reads the missing roll calls from the legislature's own site, **for the bills you
name** (the ones the run's bill scan found; the tool knows no topic):

```bash
npx tsx scripts/stage5/openstates/fetch-legislature-rollcalls.ts ut 2025 $W --bills "HB 133,SB 14"   # or --bills-file
python3 -I scripts/stage5/openstates/convert.py $W/extracts/<YYYY-MM>/ut      # the whole state again, never --sessions
```

It writes `$W/supplements/<ST>/<session>.json`, and `convert.py` merges that file on every run from then on. A merged
roll call is a roll call like any other: step 7 and the verifier read it unchanged, and its voters are linked by the
same label rules. It carries `_openstates.from_legislature`, and the session's `.openstates.json` lists the count and
the bills under `rollcalls_from_legislature`.

- Two documents must agree for each roll call, or it is **refused and listed** (exit 1): the bill's own vote list
  (which votes, each tally) and the roll call's own page (the bill, the members). Nothing is guessed.
- 🔴 **Only the bills named are looked up.** Every other bill of that session still has no roll call on disk. A bill
  the scan finds later needs the fetch run again, then the convert.
- 🔴 **Run `convert.py` for the whole state**, not `--sessions`: a session with no linked voter of its own gets its
  links from the sessions either side.
- Committee and voice votes are counted in the supplement's `checked` block and not read.
- Every request waits the site's crawl delay (Utah: 10 seconds; Ohio, South Dakota, Mississippi, Maryland, Kansas, Colorado, North Dakota, Minnesota, Nevada, Oregon, Maine and Massachusetts state none, and the tool waits 1 second; California reads files on this machine and does not wait),
  and bodies are kept in `supplements/<ST>/raw/`.
- Ohio: once a bill's record is read, the record IS the bill's floor votes. `convert.py` adds the votes the dump
  misses and drops a dump floor vote of that bill that is not on the record (counted in `.openstates.json` as
  `dump_floor_rollcalls_not_on_the_record_dropped`). The 136th's dump dates are UTC clock times, so a late vote lands
  on the next day; the record gives the session day. Run the fetch for every bill the scan finds.
- 🔴 South Dakota: **no dump vote is placed.** The dump cannot tell a committee's vote from the floor's, so only a vote
  read from the record is a roll call on disk; every other dump row is kept marked committee, with the reason in
  `_openstates.sd_not_placed`. A bill the fetch did not read has no floor vote at all. The site names a bill by its
  own id, so the fetch looks it up in the session's bill list first (`listUrl`, `billUrlFromList`). The dump's copy
  of a record vote is kept aside only to teach which person a label is.
- 🔴 South Dakota sponsorships are cited on the bill's **introduced text** (runner, 2026-11-17), a PDF that prints
  "Introduced by: ...": the bill page is a script shell. For each bill it reads, the fetch also reads the record's
  sponsors (`/api/Bills/<BillId>`, prime or co-sponsor), the version list and that PDF, and writes `sponsors` into
  the supplement; `convert.py` (`sd_sponsors_from_text`) then keeps only the sponsors the text names and makes the text
  the bill's page. The 2018 and 2019 texts name every sponsor, 2020's some, and from 2021 a text names only the lead
  sponsor, so the rest are left out and counted (`sd_sponsors_not_named_on_the_text`). A bill whose sponsors are
  refused cites none of them (`sd_sponsor_rows_dropped_sponsors_refused`), never the dump's. A printed name must be exactly one member of that
  chamber in the session's member list and one sponsor of the record, or the bill's sponsors are refused: the text
  prints "Kolbeck" for the record's "Kolbeck (Jack)" and "Kevin Jensen" for "Jensen (Kevin)", and a bare "Peterson"
  is refused while two Petersons sit.
- 🔴 Mississippi: **no dump vote is placed** either (`record_is_the_floor`). The dump reads each vote's member list
  from the vote PDF and misreads it ("Absent or those Barnett"; the name before a total that runs over a line is
  lost), so only a vote read from the record is a roll call on disk; every other dump row is kept marked committee,
  with the reason in `_openstates.not_placed`. The fetch reads the bill's history XML (`/<session>/pdf/history/<HB>/
  <HB1793>.xml`, the number padded to four), keeps each linked vote whose action is a vote on the bill, and reads
  its PDF with the session's author list and the current member list. The record prints full legal names where
  Open States stores nicknames; `ms_resolve` links them (see the convert rule below) and prints every link made by the
  seat rule at the end of the run, to be checked by hand against the legislature's member pages.
- 🔴 Maryland: **no dump vote is placed** either (`record_is_the_floor`). The dump links about one member vote in
  twenty of 2017-2022 to no one ("Washington, A.", "Davis, D.E.", the presiding officer), and holds no 2023 vote. The
  fetch reads the bill's page (`/mgawebsite/Legislation/Details/sb0001?ys=2023RS`), keeps each linked vote whose
  action is a vote on the bill (`MD_FLOOR_ACTION`: third reading, a conference report, a veto override), counts each
  floor amendment or motion (`MD_MOTION_ACTION`), and stops on any other action or a vote link of a shape it does not
  know (2018 onward writes `href=" /2018RS/votes/..."`, with a space). The reader reads the vote's PDF (2017: a
  page, `.htm`) with the chamber's standing committee pages for that session, which give each member's full name.
  🔴 Those pages list the members as the site holds them NOW, not on the vote's day: the 2025 Senate's pages (read
  2026-11) name Carl Jackson, seated 2025-02-05, and not Michael A. Jackson, whose "Jackson" the 2025-01-30 vote on
  SB 180 prints. So the reader then reads each named member's own page for that session
  (`/mgawebsite/Members/Details/<key>?ys=2025RS`, which serves former members too) and names a member only on a
  vote on or after the day the page says they were seated; an earlier vote keeps the label as printed. A page whose
  Tenure entry it cannot read (wordings it knows: `mdTenure`), or that gives only the vote's own year, refuses the
  vote. One request per named member and session (about 140 for a House session, 47 for a Senate one), kept on disk.
  2013 (read for SB 281, the Firearm Safety Act, 2026-11-18): the bill page links no vote file, only the day's
  Proceedings page (`MD_LINKLESS_SESSIONS`). The fetch sends each tallied floor action to that page and takes the one
  vote link printed under the bill with the same motion and tally (`mdVoteFromProceedings`; none or two stop it). Its
  votes are pages, `.htm`, like 2017's (`MD_PAGE_YEARS`). The dump holds no 2013 SB 281, so convert.py titles the bill
  from its kept bill page (`md_bill_from_page`). 2014-2016 are not read.
  A bill's page can leave out a vote on the bill (2022 SB 861: the Senate's third reading after the House amended it,
  vote 1377): `md_dump_votes.py` lists every vote address the dump holds for the scanned bills, and the fetch's
  `--also <json>` reads each one the page does not link, keeping it only if the vote file itself says it is a vote on
  this bill. A veto overridden in the next session is filed under that session and cited with the bill's year:
  `/2021RS/votes/house/0042.pdf#2020-HB4`.
- 🔴 Kansas: **no dump vote is placed** either (`record_is_the_floor`). The dump holds far fewer roll calls for
  2019-2020 and 2023-2024 than for the bienniums either side, and every vote address in it is the old host's
  (`www.kslegislature.org/li/...`), which redirects to a 404. For 2017-2022 and the specials the fetch reads the
  archive's bill page (`/li_2018/b2017_18/measures/hb2476/`, lower case) and each `vote_view/je_.../` page it links;
  for 2023 on, the bill's history filtered to votes (`/b2023_24/bills/SB113/history/?filter=votes&per_page=50`, a
  resolution under `/resolutions/`) and each vote page (`/b2023_24/vote/?apn=.../vote_records/<file>.odt`). It keeps
  final action, conference reports, concurring, veto overrides and the consent calendar, counts Committee of the Whole
  votes and other motions, accepts a substitute's title ("Sub for HB 2278"), and reads "No votes recorded yet." as no
  votes only when the page shows no vote row or link. The record prints surnames only; the reader builds each full
  name from the member id in the link (`rep_paige_wanda_1` printed "Brownlee Paige" is Wanda Brownlee Paige).
- 🔴 Colorado: **no dump vote is placed** either (`record_is_the_floor`). The dump's 2017A votes are committee
  summaries only, and 2018-2019 votes are filed under the chamber and day of the bill's last vote. The fetch reads the
  bill's page (`/bills/hb19-1177`, lower case), keeps the House and Senate floor votes on the bill (Third Reading,
  amendments repassed or concurred in, conference reports, adopting a resolution), counts committee votes and
  motions, and reads each vote page (`/bill_votes/16466`, cited `#HB19-1177`). The page prints family names only
  ("Valdez A.", "President"); the reader names each member from the session's member list
  (`/legislators?sess=2019a`), and a label two members fit gives no line. `convert.py` stores bill numbers in
  LegiScan's form, the year dropped ("HB 19-1177" -> HB1177, "SB 4" -> SB004), and rewrites old text links to
  `content.leg.colorado.gov` (`co_texts`); 2026 texts (`/bill_files/N/download`) are disallowed by robots.txt and only
  counted.
- 🔴 North Dakota: **no dump vote is placed** either (`record_is_the_floor`). The dump holds no roll call for 2019
  and 2021, and names members by family name only. The fetch reads the bill's action page
  (`/assembly/69-2025/regular/bill-actions/ba1326.html`, its canonical link checked for Assembly and bill), keeps each
  "Second reading, passed|failed to pass|adopted ..." row with a tally, counts committee reports and division votes, and
  reads the vote from the daily journal page the row links to (cited `hr-dailyjnl-34.pdf#Page820-HB1326`). The journal
  prints family names only; the reader names each member from the Assembly's member list, and a label two members fit
  gives no line. `convert.py` rewrites old `legis.nd.gov` bill and text links to the current `ndlegis.gov` address
  (`nd_links`); special-session links are only counted.
- 🔴 Minnesota: **no dump vote is placed** either (`record_is_the_floor`). The dump holds no roll call for 2020's
  special sessions, 2021-2022 or 2021's special session, and its 2017-2020 vote addresses are House pages that now
  answer 500. The fetch reads the Revisor's bill page (`www.revisor.mn.gov/bills/93/2023/0/SF/2909/`, its title
  checked for bill and Legislature), keeps each chamber's row with a tally whose words are a passage or repassage of
  the bill, counts the other chamber's echo of a vote and every motion, and follows the row's journal link through the
  chamber's page resolver: the Senate's answers JSON naming the day's PDF, the House's a redirect naming the day's
  page. The House resolver needs HTTP/1.1 and ends its Location header with a bare newline: the fetch reads it with
  Node's https module and its lenient parser (`headOverHttp1`). The Senate adopts a conference committee's report by
  one roll call and repasses the bill by the next (2023 SF 2909, pages 7871 and 7872); the Revisor writes the first
  "Senate adopted CC report and repassed bill", and the fetch counts it as a motion when a same-day "Third reading"
  with a tally follows. The journals print family names; the reader names each member from the Legislative Reference
  Library's member list, and `MN_LABEL_ALIASES` holds the few labels printed under a former or legal name.
- 🔴 Nevada: **no dump vote is placed** either (`record_is_the_floor`). The dump holds no roll call for 2019 or 2021.
  NELIS names a bill by an internal key, so the fetch first reads the session's bill list
  (`/App/NELIS/REL/83rd2025/HomeBill/BillsTab?selectedTab=List&Filters.PageSize=5000`, one request per session) for the
  key, then the bill's Votes tab, which links one vote list per vote type; only "Final Passage" (`voteTypeId=3`) is
  read, and another type or session is refused. A bill with no vote prints "No Votes Recorded". The vote list holds
  every vote of that type (a bill can fail for want of two thirds and pass the same day: two votes); each is cited as
  its member list (`Bill/GetBillVoteMembers?voteKey=12948&voteResultPanel=All&billKey=12727#SB404`). The member list
  prints "Last, First" with the name the member used that session, so a member listed under a former name needs it
  as an alternate name. `convert.py` rewrites the dump's `/Session/<83rd2025>/Reports/` bill pages, which robots.txt
  disallows, to the NELIS Overview (`nv_links`).
- 🔴 Maine: **no dump vote is placed** either (`record_is_the_floor`). The dump labels members "FAIRCLOTH of
  Bangor" and links some to the wrong person (MILLETT of Waterford, 1,162 votes, to the Cape Elizabeth member), and its
  bill and vote pages are under `/LawMakerWeb/`, which robots.txt disallows. The fetch reads each LD's roll-call list on
  legislature.maine.gov (House: `/house/Documents/RollCalls`; Senate: `/<132nd>-roll-calls`, the 129th's
  `/129th-senate-roll-calls`) and each floor vote's PDF,
  pairing each Y/N/X mark with its member by position (`meQuestionIsRead`: enactment, passage to be engrossed,
  final passage, a veto vote, and the vote to accept the **Majority** report, Ought to Pass or Ought Not to Pass,
  `meMajorityReport`; a Minority, lettered or unanimous report, a referral, tabling or indefinite postponement is a
  motion and is skipped). Maine's committees report out every bill, so the Majority report vote decides it (runner,
  2026-11-20). 🔴 **A Yea to accept Ought Not to Pass is a vote AGAINST the bill**: the finding keeps `act: yea` (the
  record's word) and carries `against_bill: true` (`_against.py`, `againstTheBill` in `stage5Prefill.ts`); the bill
  table counts it as a No, the coder inputs keep it word for word, and the record script leaves it to Opus. Senators are named from saved member lists of the 128th to 132nd
  (`backend/src/lib/maineLegislatureMembers.ts`, built by `me-member-lists.ts` from the senators pages, the earlier ones
  as Internet Archive copies); the live senators page is never read, and a Legislature with no saved list (the 133rd
  until it is added) reads no Senate vote. The 128th to 130th House PDFs print surnames only: each is named from our
  Open States roster of that Legislature (the same file) as the one member of that family seated on the day, and a
  surname two seated members share, or one the roster lacks, is kept as printed with no line (the fetch prints how
  many); a name the PDF prints that Open States lacks is added from the House's own member profile (`HOUSE_ALSO`).
  The 128th's Senate list links every row only to a /LawMakerWeb page, and the 130th's most rows (`meSenateBlockedRows`);
  those pages are never opened. Each such vote, and each 128th House vote past roll call 476 (its PDF list stops
  there), is read from the **Legislative Record**: one PDF per chamber per sitting day on lldc.mainelegislature.org
  (no robots.txt), found on the Record's directory listing (`meRecordFiles`) by the day the list types, and cited as
  `…/LegRec/130/Senate/LegRec_2021-06-14_SD_pS0915-0963.pdf#RC338-LD805`. The reader (`readMaineRecord`) checks the
  cover, the title page's chamber and Legislature, the day at the top of every page and the page number at its foot,
  reads the two columns by position, and requires the roll call to be printed once, after the address's LD, with each
  group equal to the counts the tally and the closing sentence print. A day the listing holds no file of, or two, is
  reported as not read.
  **The 127th (2014-2016)** is read only from the Record: no dump, dataset or roll-call PDF holds it. Its rosters come
  from the certified member list the Record prints on the day the Legislature convened (2014-12-03), read by position
  (`readCertifiedEntry`, `RECORD_READS` for a scan misread; a later-seated member or a changed name is kept as printed
  with no line). Its House page header has no "JOURNAL AND". Step 7 looks a vote before the 128th up in the day's
  Record (`me-record-votes.ts`); the hit carries `record: true` and the Record's address. 🔴 A House vote **"to
  Concur"** is read as on the bill only when the Record says the other chamber's action was PASSED TO BE ENGROSSED
  (as amended or not): it is labelled "Concur with the Senate: Passed to be Engrossed"; every other concur stays a
  motion (runner, 2026-12-01, LD 652 roll call 152).
- 🔴 Oregon: **no dump vote is placed** either (`record_is_the_floor`). The dump's floor votes agree with the record
  (0 of 1,320 member votes differ), but each points at the bill's Overview page, which holds every vote of the bill, so
  none can be cited as one vote. The Legislature publishes an Open Data Service (OData, no key, no robots.txt) whose
  use agreement asks a client to use it rather than scrape the site, so the fetch reads the bill's history actions
  (`MeasureHistoryActions`) from the service and keeps each action that is a vote on the bill and prints a tally
  (`orQuestionIsOnTheBill`: third reading, concurrence and repassage, a conference report with repassage, a veto
  override; a motion is counted and skipped). Each is cited as the vote's member list on OLIS
  (`/liz/2025R1/Measures/MeasureVotes?id=624489#HB3041`). The legislator list gives each member's name of today in
  every session, so a member who voted under another name ("Sheri Malstrom", 2017) is named as the roster names her.
  `convert.py` rewrites the dump's old host `olis.leg.state.or.us` to `olis.oregonlegislature.gov` (`or_links`).
  The dump's name for a member can differ from the record's ("Em Levy" for Emerson Levy): the converter then makes a
  name-only record per session, and `link_check.py` links a name-only record whose whole name is a roster member's.
- 🔴 California: **no dump vote is placed** either (`record_is_the_floor`). Each dump vote points at the bill's Votes
  page on leginfo, which holds every vote of the bill, and leginfo is closed to us: robots.txt disallows every crawler
  and the host answers our bot with a Cloudflare 403. The record comes instead from the Legislature's bulk download,
  PUBINFO (`downloads.leginfo.legislature.ca.gov`: open, no key, no robots.txt). `ca_pubinfo.py sync <cache> <years>`
  reads each session's zip **once**, by byte ranges (about 30 MB of a 0.8–1.3 GB zip), and keeps eight tables on disk
  with a `MANIFEST.json`; it never reads a session on disk again (`--refresh` to force), and refuses a host that answers
  a range with the whole file. `ca_pubinfo.py daily <cache>` keeps the newest session current from the daily change
  files (`pubinfo_<Day>.zip`, applied newer than the last, merged on each table's key), and stops when the oldest daily
  file is more than a week after the last applied, because a change may be lost. `ca_pubinfo.py index <cache>` writes
  one file per bill (`<year>/bills/<bill id>.json`: its vote summaries, member rows and motion texts) and the session's
  member list (`<year>/legislators.json`, no party). Run `index` after `daily`. Set **`CA_PUBINFO_DIR`** to the cache for
  the fetch, the line tool and the verifier, as `LEGISCAN_DATASETS` is set for LegiScan's.
  A vote is cited on the bill's Votes page with the vote after a #
  (`billVotesClient.xhtml?bill_id=202520260AB1127#2025-09-13-AFLOOR-187240-1186`: day, floor, motion id, the vote's
  sequence number) and read from the two local files, never from leginfo: the verifier reads it before its robots gate
  and asks the host for nothing. Without `CA_PUBINFO_DIR` no California vote line verifies. The fetch keeps a floor vote
  whose motion is a vote on the bill (`caQuestionIsOnTheBill`: third reading, concurrence, consent calendar, a
  conference report, "W/O REF. TO FILE"); a motion (reconsider, table, amend, urgency clause, re-refer, appeal) is
  counted and skipped, and committee votes are counted. PUBINFO prints AYE, NOE and ABS: the line words ABS "had no vote
  recorded", never Yes or No. Each member row prints a label (the member list's `author_name`, "Gabriel", "Jeff
  Gonzalez"); the member list gives the full name. A label the list does not hold once is kept as printed and gives no line.
- Massachusetts (2026-12-05): the 2026-11 dump holds **no roll call for the 190th to 193rd General Courts** (2017-2024);
  the 194th's are kept as they are (no `SRC_RULES` entry: nothing replaces a dump vote). The fetch reads the bill's
  history (`/Bills/<GC>/<H|S><n>/BillHistory?pageNumber=<p>`, 25 actions a page; page 2 on is served only with the
  page script's `X-Requested-With: XMLHttpRequest` header, the `xhr` rule) and every roll call it lists, from its PDF:
  `/RollCall/<GC>/HouseRollCall<n>.pdf` (a grid of marks and surnames, read by the verifier's own House reader,
  `readMaRollCall`) or `SenateRollCall<n>.pdf` (full names under YEAS., NAYS., ABSENT OR NOT VOTING., each group
  closed by its printed count; `readMaSenateRollCall`; an empty group prints "NAYS − 0."). A House history row before
  2021 prints no link ("(See YEA and NAY in Supplement, No. 389)"). The PDFs are kept as positioned text with widths
  (`maItemsBody`). 🔴 **The history's typed tally is not always the PDF's**: it may count, or leave out, members the
  House PDF marks "*" (recorded after the vote) — 389: history 132 yeas, PDF 133 with 2 marked; 355: history 118 nays,
  PDF 117. Each of yeas and nays may differ by no more than the "*" members of that group (kept as `after_vote`, the
  history's numbers as `history_tally`); the Senate marks none, so its tally must be the history's. The Senate PDF
  prints no date: the history's day is used. These readers are NOT registered in `stateRollCallEvidence.ts`: the
  verifier's House lane (`maRollCallEvidence.ts`, `maLegislatureAdapter.ts`) owns those addresses, and no verifier line
  exists yet for a Senate PDF. Names: "Mr. Speaker" is no one by name — hand-checked override per General Court in
  `name_overrides.json` (190th: DeLeo, House Journal 2017-01-04); the Senate prints "O'Connor Ives, Kathleen" where Open
  States stores family name "Ives" (override). `convert.py` reads a "Surname, Given M." label (MA Senate; also Utah's
  sponsors) before the TN form, which had taken "Barrett, Michael" for a surname. First run: gun-policy 190th H 4517,
  H 4539, H 4670 (12 roll calls, 1,491 member votes, all linked); 10 of the 12 agree member for member with LegiScan's
  copy (1,185 votes), and 389 and 390, which LegiScan lacks, agree with a `pdftotext` read of the PDF.
- A later dump that does hold the session is safe: a roll call whose page the dump already has is not added twice.
- A new state is one entry in `INDEX` in that file (where a bill's vote list is, and how to read it) on top of the
  page reader below.

## Loading a supplement into the database (task 5.b)

The supplements feed the disk folders above and, separately, the database (ADR 0010 § 4, "Loading a legislature's
roll calls"). The database never links a vote by a printed name, so first export how each label is linked:

```bash
python3 -I scripts/stage5/openstates/convert.py $W/extracts/<YYYY-MM>/ut --labels-only   # writes supplements/UT/<session>.labels.json; no folder, no registry
npx tsx scripts/bill-history/legislature-import.ts --state UT --session 2025S1 --work $W [--holder-emit <dir>] [--apply]
```

- The session's holder (crosswalk `held_by`) must be loaded first by its own importer; `--holder-emit` reads an
  importer's `--emit` folder instead, for a dry run before that load.
- A roll call the holder has is compared, never written; one it lacks is written as `<st>-legislature` votes on the
  holder's bill. Any difference stops the session until the official page settles it
  (`backend/data/bill-history/legislature-settled.tsv`).
- Accepted label links: `override` (`name_overrides.json`), `dump_link`, `roster`, and a `bridge` the roster rule
  confirms (Chris, 2026-12-06), each with a membership seating the person in that chamber; never when two labels give
  one person (`--strict-kinds` refuses bridges). A `labels.json` written for other supplement or
  override bytes is refused: re-run `--labels-only` after any override or fetch.
- Controls (dry run only): `--control-swap "<url>::<Yea label>::<Nay label>"` trades two members' votes with the tally
  unchanged, and must stop the gate; `--control-refuse-label "<chamber>|<label>"` must move that label's votes into
  the skipped count.
- First runs (2026-12-06): MA 190th, 10 of 12 roll calls paired with LegiScan `MA-1413`, 629 member votes compared,
  0 differ, 2 fill (166 votes); UT 2025, all 1,957 floor roll calls paired with LegiScan 2137, 45,636 compared, 0
  differ, nothing to fill; UT 2025S1, no holder roll calls, 36 fill.

## A new state needs two things

1. **A reader for its roll-call page**: one entry in `FORMATS` in `src/lib/stateRollCallEvidence.ts` (the address
   pattern, the site's crawl delay, and a function from the page's markup to members under Yea, Nay and absent),
   with a saved page as a fixture and the refusals tested. The reader must fail closed: refuse the page unless every
   group holds the count its heading prints and the counts are the printed tally. Utah, Ohio, South Dakota,
   Mississippi, Maryland, Kansas, Colorado, North Dakota, Minnesota, Nevada, Oregon, California and Maine are the entries so far; Ohio's reader reads three documents per vote, South Dakota's cites a
   script-shell page and reads the vote's data, Mississippi's reads a PDF with the bill's history and two member
   lists, Maryland's reads a PDF (some printed sideways) with the chamber's committee pages and each named member's page, Kansas's reads one page in
   two layouts and names each member from the member id in the link, Colorado's reads one page with the session's member list, North Dakota's reads the day's journal PDF with the Assembly's member list, Minnesota's reads the day's House journal page or Senate journal PDF with the LRL member list, Nevada's reads the vote's member list with the bill's vote list and the bill's page, Oregon's reads the vote's rows, its history action and two sessions' legislator lists from the Open Data Service, California's reads a bill's vote file and the session's member list from the PUBINFO copy on this machine, Maine's reads a House or Senate roll-call PDF by the position of each mark, with the Senate's member list (see the file's header).
2. **Its rules in `SRC_RULES` in `convert.py`**, when its Open States rows are wrong about something the roll-call
   address states. Utah: the rows carry the bill's chamber, not the chamber that voted, and nothing marks a committee
   vote; both are read from the address. Ohio: the stored addresses and text links are dead (v1) and are rewritten
   to the bill's Votes page and the live v2 text address; the 135th holds most votes two to four times (each kept
   once); from the 136th a committee vote is told by its motion. South Dakota: every vote address becomes
   `/Session/Vote/<id>`, each vote is kept once per bill (a consent calendar's copies under its several bills are
   separate roll calls), and only votes read from the record are placed (`sd_record_is_the_floor`). Mississippi
   (`ms_vote_page`, `record_is_the_floor`, `ms_full_names`): every vote address becomes the vote's PDF with the bill
   named after a # (`/2026/pdf/votes/house/0830060.pdf#HB1793`), only votes read from the record are placed, and a
   record name links to a person only when (1) a family name (or one word of a two-word one: "Heather Bagnall" for
   "Bagnall Tudball") and a given name fit (an initial, or the start of the stored name: "Chris" for "Christopher")
   among the session's roster; else (2) exactly one person of the whole state fits by the family name and the FIRST
   given name, written out (Maryland: the dump links none of 2017 "Theodore Sophocleus"'s votes, and Open States keeps
   Alonzo Washington only as a senator, so as a delegate he is on no House roster; a middle initial is not enough
   here: Mississippi's "Robert L. Jackson" is not Lataisha Jackson); else (3) exactly one member of that family name
   is seated in that chamber by a membership AND the record prints only one member of it there that session (two
   Huddlestons sat in the 2018 House). Links made by (2) and (3) are printed at the end of the run, to be checked by
   hand. (3) used to run before (2) existed, and gave "Theodore Sophocleus" to Alice Sophocleus and 2020's "Dana Jones"
   to the Speaker, Adrienne Jones, whom the record prints by office. Maryland (`md_vote_page`, `md_bill_page`, `https_texts`, `record_is_the_floor`,
   `ms_full_names`): every vote address becomes the vote's file with the bill named
   (`/2026RS/votes/house/1104.pdf#SB128`); 2017's rows carry a page that is gone
   (`webmga/frmMain.aspx?pid=flrvotepage&...&id=hb0760,h-0501`), rewritten to `/2017RS/votes/house/0501.htm#HB760`
   only when it names the row's bill; the chamber is read from the address (2017's rows are filed under the whole
   legislature); the old bill page becomes `/mgawebsite/Legislation/Details/hb0760?ys=2017RS`; and a record name is
   read with its accents folded ("Peña-Melnyk"). Kansas (`ks_vote_page`, `ks_bill_page`, `ks_texts`,
   `record_is_the_floor`, `ms_full_names`): a 2017-2022 or special-session vote address becomes the archive's
   (`/li_2018/b2017_18/measures/vote_view/je_.../`); a 2023-24 `je_` address leads nowhere on either host and is left
   as it is and counted (`ks_vote_address_not_rewritten`); the old bill page becomes the archive's
   (`/li_2018/b2017_18/measures/hb2278/`) or the current site's (`/b2023_24/bills/SB113/`, `/b2023_24/resolutions/
   HCR5020/`); a text becomes the archive's `measures/documents/<file>.pdf` or, for 2023-24, the current site's
   download address.

Check the state before trusting it: per session, roll calls with member votes (a session can have none: Utah's 2025
General Session), the share of voters linked to a person, and whether `robots.txt` lets `EmpoweredVoteBot` read the
roll-call pages.

## Files

- `extract.py`: the dump -> one TSV per table for one state. Reads only.
- `coverage.py`: sessions of an extract that hold bills and no roll calls. Reads only.
- `convert.py`: the TSVs -> dataset folders. `--work`, `--out`, `--legiscan-root` (read only, to keep a person's real
  LegiScan `people_id` when the state also has LegiScan datasets), `--sessions`. Each folder's `.openstates.json`
  has `people_id_found_by` (`photo` | `name` | `unknown` | `made_up` per `people_id`); only `photo` is a trusted
  LegiScan link. None of these numbers may be stored in the database, which refuses the made-up ranges (`CA_0480`).
- `ca_pubinfo.py`: California's PUBINFO download -> a local copy, kept current, indexed by bill (`sync`, `daily`, `index`, `votes`).
- `verify.py`: compare a converted session with a real LegiScan dataset of the same session, where one exists.

## Checked

| State | Sessions | Result |
|---|---|---|
| Washington | 2017-18 to 2025-26 | 0 member-vote differences against LegiScan and against the Legislature's own roll calls (2026-11-13) |
| Tennessee | 2017-18 to 2025-26 | 99.6% of LegiScan's floor roll calls found; 19 of 2.6 million member votes differ (2026-11-13) |
| Utah | 2017 to 2026 | see the pilot report, `backend/data/legislatures/ut.json`, and the checks in `check_tools.py` (2026-11-15) |
| South Dakota | 2018 to 2026 (2017 holds no bills) | 107 floor roll calls of a 102-bill dry batch (11 votes on a motion and 153 committee votes not mapped): 14 missing from the dump (read from the legislature), 9 dump tallies short by one Yea (2018: the dump leaves three members out), 0 of 5,013 member-vote differences; see `backend/data/legislatures/sd.json` (2026-11-17) |
| Ohio | 132nd to 136th Assembly (2017-2026) | 57 floor roll calls of a 213-bill dry batch (two votes on a motion not mapped): 10 missing from the dump (read from the legislature), 0 tally and 0 of 2,726 member-vote differences; see `backend/data/legislatures/oh.json` (2026-11-16) |
| Maryland | 2017 to 2026 (2023 and 2021s1 hold no dump vote; regular sessions only); 2013 SB 281 only (3 floor votes, read from the record 2026-11-18) | 282 floor roll calls of a 534-bill dry batch, 24 only on the record (all 17 of 2023; four 2020 vetoes overridden in 2021; three others); 0 tally and 0 of 23,517 member-vote differences; 61 dump labels fit no record name, all the presiding officer; see `backend/data/legislatures/md.json` (2026-11-18) |
| Kansas | 2017-2018 to 2025-2026 (the 2020 and 2021 special sessions held no scanned bill) | 55 floor roll calls of a 146-bill dry batch (38 Committee of the Whole votes and motions not mapped), all with a dump copy (2023-24's matched by bill, chamber and day); 0 tally and 0 of 4,920 member-vote differences; all 4,920 record votes linked to a person (three by hand); see `backend/data/legislatures/ks.json` (2026-11-18) |
| North Dakota | 65th to 69th Assembly (2017-2025, regular sessions) | 171 floor roll calls of an 89-bill dry batch, 0 refused; 78 (2019, 2021) have no dump copy; of 93 with one, 3 filed a day later in the dump; 0 tally and 0 of 6,871 member-vote differences; 30 votes unreadable (two labels two members fit: "Christensen" 2023, "Brown" 2025); see `backend/data/legislatures/nd.json` (2026-11-19) |
| Minnesota | 90th to 94th Legislature (2017-2026, regular sessions; no scanned bill of a special session had a floor vote) | 19 floor roll calls of a 736-bill dry batch (735 scanned, plus 2023 SF 2909 from the store), 0 refused; 2017-2018 has none (the 80 scanned bills had no floor vote with a tally); 7 have no dump copy; of 12 with one, 1 filed a day later in the dump; 0 tally and 0 of 1,374 member-vote differences; see `backend/data/legislatures/mn.json` (2026-11-19) |
| Nevada | 79th to 83rd session (2017-2025, regular sessions; the scan found no special-session bill) | 76 floor roll calls of a 78-bill dry batch, 0 refused; 39 (2019, 2021) have no dump copy; of 37 with one, 1 settled by the tally; 0 tally and 0 of 1,134 member-vote differences (13 dump labels read only after repairing "OâNeill"); see `backend/data/legislatures/nv.json` (2026-11-19) |
| Oregon | 2017R1 to 2026R1 (regular sessions; the scan found no special-session bill); 2015 SB 941 read live only | 33 floor roll calls of a 184-bill dry batch, 0 refused, 15 votes on a motion skipped; 3 have no dump copy; of 30 with one, 6 settled by the question or the tally; 0 tally and 0 of 1,320 member-vote differences (5 members the dump names otherwise: a short given name or a former name); see `backend/data/legislatures/or.json` (2026-11-20) |
| California | 2015-2016 to 2025-2026 (regular sessions; the scan found no special-session bill) | 890 floor roll calls of a 577-bill dry batch, read from the PUBINFO copy on this machine, 0 refused, 0 network requests; 21 (all 2017-2018) have no dump copy; of 869 with one, 7 settled among same-moment votes by the exact member votes; 0 tally and 0 of 53,359 member-vote differences; "No vote recorded" counted from the member rows (the summary's abstain figure differs on 357 of 43,971 floor votes); see `backend/data/legislatures/ca.json` (2026-11-20) |
| Maine | House and Senate, 127th to 132nd Legislature (2015-2026), the 127th from the Legislative Record only; the 128th Senate, most of the 130th's and the 128th House past roll call 476 read from the Legislative Record (lldc.mainelegislature.org) | 101 floor roll calls of a 130-bill dry batch (House 5, 6, 10, 14, 22 for the 128th to 132nd; Senate 6, 17 and 21 for the 129th, 131st and 132nd), Majority report votes counted as on the bill; 5 refused by the PDF (4 motions, 1 with no tally); 21 of 3,169 member votes of the 128th-130th House kept as printed (a surname two seated members share); 99 with a dump copy; 6 of 9,819 member votes differ, all paired senators (the dump counts a pair as the way each would have voted), and 2 tallies differ by those pairs; a separate 130th sample read 5 Senate roll calls (2026-11-21). The 128th and 130th read again with the Record (2026-11-22): 32 floor roll calls, up from 15, 0 refused; all 17 votes not read before now read (128th House 3, Senate 3; 130th Senate 11); all 32 with a dump copy, 0 tally and 0 of 3,194 member-vote differences; 13 dump labels placed nowhere (the two 128th Pierces; one Record misprint, "GUREIN"); see `backend/data/legislatures/me.json` (2026-11-22). The 127th (2026-12-01): House roll call 152 and Senate roll call 372 on LD 652 read, every member named but three House labels the certified list does not hold as printed (Beck, Beebe-Center, Monaghan) |
| Mississippi | 2018 to 2026 (2017 holds no bills; 20171E only resolutions) | 67 floor roll calls of a 289-bill dry batch, all with a dump copy: 2 dump tallies short by one vote (the name before a total that runs over a line), 8 member votes missing from the dump, 0 of 5,975 member-vote differences; 5,919 of 5,983 record votes linked to a person (four members Open States does not hold); see `backend/data/legislatures/ms.json` (2026-11-17) |

Washington's own sites refuse our reader (`robots.txt`), so Washington has no roll-call reader here and keeps its
LegiScan lines.

## The dry batch (reader session)

`pilot_batch.py` builds a dry batch from the converted datasets and, after the step 7 tools, `legiscan_merge.py` and
`stance-gate.ts` have run on it, `pilot_batch.py --pilot <dir> --verdict` says whether the merge and the gate can read
this state's lines. Usage and what it does not cover (sponsorship pages) are in its header. It writes nothing to the
store or the database, and nothing in it is a code.
