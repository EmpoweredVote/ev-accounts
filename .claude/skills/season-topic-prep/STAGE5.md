# Stage 5 — code everyone

Stage 5 runs after Stage 4 has pinned a revision into the draft season. It researches everyone the topic applies
to, once per season, saves what it finds by person and by subject, codes each person from those saved findings,
and reports how the rungs held. An early check stops the run if the rungs look wrong, while they can still be
fixed. The design and its reasons: `docs/superpowers/specs/2026-10-22-season-topic-prep-stage5-code-everyone-design.md`.
The rulings it rests on: [RULINGS.md](RULINGS.md) "Stage 5 rulings".

Output folder: `<research folder>/stage5/`. Every command takes absolute paths (SKILL.md "Running the CLIs").

## Session cards (read this first when running a state)

A state run is two fresh sessions, set-up (A) and run (B). Each reads **one short card**, not this file:

```bash
python3 -I scripts/stage5/session_card.py A --profile <stage5>/topic-profile.json --state xx --state-name <Name>
python3 -I scripts/stage5/session_card.py B --profile <stage5>/topic-profile.json --state xx --state-name <Name>
```

The card holds the commands in order with real paths, the runner stops, the hard rules and the settled rulings, and
it names the section of this file to open for each step. Why: a session that reads this file, the skill file, the
runbook and the tools README carries about 31,000 tokens on every later step (three-state review, 2026-11-13).

**A new topic:** set it up with [STAGE5-NEW-TOPIC.md](STAGE5-NEW-TOPIC.md) (`stage5_init.py`). `next_step.py --topic <key>`
says which step any topic needs next.

**Run card:** [STAGE5-RUN-CARD.md](STAGE5-RUN-CARD.md) is the one page with every command, stop point and what to do at it.
Read it instead of the tools' code. `run_state.py --status` shows where a state stands; `bill_table.py brief` shows which
bills matter, so no session pages bill texts.

Everything about the topic comes from its **profile**, `<stage5>/topic-profile.json`
([templates/stage5-topic-profile.example.json](templates/stage5-topic-profile.example.json)). 🔴 A new topic starts
with `"control_groups": []` and `"record_script": false`: search everyone and let Opus code everyone, until that
topic has its own measurement and the runner's ruling. Another topic's skip rule does not carry over.

Where the profile names a skip rule, session B runs its record pass, search, second pass and early check with one
command, `run_state.py`, and builds every prompt with `stage5_prompts.py` (tools README). Do not copy a state's
old `make_briefs_xx.py`, `make_qc_xx.py` or `make_billtable_xx.py`: those are what the two tools replaced.

What is known about a state's **legislature** (its hosts, vote layout, text marks, and which sites our reader can
open) is in its legislature profile, `backend/data/legislatures/<xx>.json` (`legislature.py`, tools README). It is
shared by every topic: the cards print it, and it fills the write recipe and the per-state notes. Session A writes
or refreshes it at hand-over. 🔴 It holds facts about the legislature only: never a topic, a rung, a ruling or a person.

**Who runs what:** the step runner (SKILL.md "Who runs the steps") drives a topic; inside a step, the desk and its legs
drive one state.

**Slim sessions (ruling 2026-12-03, RULINGS.md "Stage 5 runs only as slim sessions").** Every Stage 5 run is a slim
session, never a desktop one, started and resumed by a small desk session that runs in a terminal (`desk.py slim`): `session_card.py desk` writes the desk's card, and `leg.py` starts each leg (tools README,
"slim"). A slim session cannot ask the runner anything: it ends with a question file, which the desk puts on
the list, resuming the leg with `listed: <id>`. 🔴 A slim session never writes the database: the write tools refuse it, and the desk
runs the batch write and the approval (`desk.py write --auto`).
A leg is a chain of slim sessions (2026-11-14): each adds its log lines with `leg.py log`, which reports the
session's size, and past the cap (100,000 tokens, or the profile's `slim_cap`) it writes a hand-over note and a
fresh session carries on. Tennessee's two legs reached 322,000 and 233,000 tokens with no cap.

Each session ends with `close_state.py` (tools README), then the Season 3 tracker step (SKILL.md, "Tracker step"), as its last acts.

## Hard rules

- 🔴 **At the start of each step, read its part of [reference/stage5-checks.md](reference/stage5-checks.md)**: the checks by
  moment, from 173 lessons.
- 🔴 **No database write before the early check passes.** Findings and codes stay in the research folder and the
  source store until then, so a rung fix or a split leaves no draft-season rows to undo (the `batch-write` check set
  enforces it). After it passes, each batch is written and approved when its check sets hold (`auto_yes.py`, ruling
  `process.draft-writes-free`), one batch at a time; what does not hold goes on the list (SKILL.md "The list").
- `--season draft` on every step. Stage 5 never researches or writes the open season.
- 🔴 **Everyone researched is explained** (Chris Andrews, 2026-12-22). There are two kinds of blank, and they
  must not read alike. **No evidence** (`no-stance`): we researched the person and found nothing on the topic; no source
  needed. **Evidence that fits no rung** (`doesnt-fit`): say what the evidence is, why it does not place them (direction
  only, a related question, a bill with other topics, between two rungs), and cite it. A placement cites its source too.
  Save the reason and the finding **when the person is coded**; section 7b turns them into the text voters see.
- 🔴 **A No vote is evidence.** The census counts Yes votes, so it says nothing about the members who only ever voted No.
  List every current official with **any** linked vote or sponsorship on a counted instrument who has no code, and code
  them `doesnt-fit` (class `nay-only`, tag `direction-only`) before anyone is called `no-stance`. On ranked-choice-voting
  464 people were about to read as "we found nothing" while we held their No votes. Check each No against the saved
  official page. On a motion to accept a report **against** a bill, a No keeps the bill alive: say so in those words.
- **One search round per person, per topic, per season.** A round can hold several differently worded searches; the topic's
  NEXT file says how many (guns: three for state and federal people, because one search missed 25 of 100). Everyone on the roster gets an own-words search, including
  people a vote on file already places: a vote saves the record search, not the own-words search.
  Before leaving someone out because another person won the seat, match winners whose race row has no politician id by
  name within the same government: gun-policy had left out 12 re-elected officials as "seat won by ?" (2026-12-24).
  **Local officials: before anyone is called "nothing found", hold every member of a council or board that voted on the
  question.** The search finds one member's words; the vote belongs to all of them. Fossil-fuels step 23 (2026-12-27):
  4 pages about Los Angeles, San Diego, Arlington and Boulder County would have left about 200 colleagues "nothing found".
  🔴 A council record nobody could open yet holds the whole council too, not only the people whose old source it is. On same-sex-marriage
  (2026-12-31) two closed Los Angeles files held four members; opened with the runner, they showed Yes votes of four colleagues who stood as "nothing found".
  **The same holds for a state board and a library board. File every roster member in the minutes, not only the person you opened them for.**
  On school library books (2027-01-01) a state board's minutes had been filed for one member; its chair, on the same page, stood without a
  result for three days. Minutes that name only the No votes still give the Yes votes, when they also list who was present and the count
  closes (7 present, 4 to 3, three No votes named). Say so in the finding's note.
  Read that vote first, then code the members. Six search jobs at once at most: at eight the search service refused 1 in 60.
  **When one member sponsored a council resolution, open its official page: every co-sponsor counts too (LR5).** A search per person
  misses most of them. Healthcare step 29 (2026-12-30): one resolution in one city placed 8 sitting members, 7 of them missed by our searches.
  So before the search person by person, ask every council for the topic's words in resolution titles:
  `npm run council --prefix backend -- ALL --words "<words>" --topic <key>`. It prints the sponsors, movers and votes, and the page to cite. Match them to the
  whole roster, not only to that council: 35 cities placed 9 more people, 2 of them now state officials. A city it could not read is unread, not without
  a paper: search the web by the city's name. Philadelphia's resolution with 5 sponsors was found that way. Names printed over empty signature
  lines are a lead, not a signature. ▶ Also look for a state office that collects local laws (California's ethics
  agency keeps every city's rules on campaign gifts): the certificate at the end of an ordinance prints who voted how. A scan comes
  back EMPTY; read the kept PDF with `pdftoppm` and `tesseract`, and look at the page image where old words are struck out.
  🔴 Pages can be scanned upside down, and `tesseract` then prints letters that look like text: read each page at 0 and 180 degrees (also 90 and
  270 if both are poor) and keep the reading with the most common English words. One county: 170 of 237 pages were turned (2027-01-02).
  **After several rounds, measure before you search again.** Abortion step 38 (2026-12-27): people with "nothing found" were drawn
  at random, with 20 known people hidden among them (17 came back). Three new searches each found words or an act for 16 of 100 state
  and federal people, and for 0 of 100 local people. So search the state and federal group again, and stop for the local group.
  A printed questionnaire answers for every candidate in it: match the whole table to the roster, and read its columns by position.
  **A letter one search finds belongs to every signer.** Fossil-fuels step 23 (2026-12-27): one legislator's search found a letter
  signed by 28 members of a state legislature; four of them stood in the draft as "nothing found". Open the letter, match all its
  names to the roster (`letter_signers.py`, or by hand when it prints districts), and file it for each of them at once.
  🔴 **Look for group letters BEFORE the searches person by person**, at most 15 web searches by the head. Fossil-fuels step 33
  (2026-12-27) did it last: 13 letters would change 194 results, 97 of them people already written as "nothing found" after a
  search each. Where they were: the National Caucus of Environmental Legislators (ncelenviro.org), Elected Officials to Protect
  America (its sign-on pages list every signer), Food & Water Watch, Oceana, the Mountain Pact, committee and caucus pages.
  Ask the same of the groups on the other side of the topic. Then, in this order: (1) two blind readers say which rung each
  request states, with planted papers, before any name is matched to a result; (2) match the names (`--state-name`,
  `--one-state` for lists that print no state code), read every line, and check the city; (3) file **one** finding per signer
  and letter with the deciding request as its passage: the store keeps one finding per signed paper, so a second passage
  replaces the first. A news story or a third party's list of signers is a lead, not the letter.
  Read the filed quote alone before you go on: it must say what is asked, and for which place or fuel. The letter's subject line is
  sometimes the best quote. The letter is one act; weigh it with the person's whole record (section 8, checks (c) and (d)).
  When many pages or agents fail in the same minutes, test the internet connection first: a page that failed because the Mac was
  offline is not "would not open". Delete those failures and fetch again before you count unread pages.
- **Searching and coding are separate passes.** The searcher saves what it finds and decides nothing; the coder
  reads only the saved findings.
- **Subagents.** Stage 5 runs searchers and coders as subagents, unlike research-stances STEP 1, because no one can
  research thousands of people inline. What keeps that safe: the searcher never codes, its files are validated
  on import, the coder reads only saved findings, every code passes `checkCode`, and every quote shown to voters is
  fetched again and checked by a separate agent (the quote check) before it can be stored.
- A local record (ordinance or resolution) may support a local official's own words; it never seats alone. One exception, by ruling
  `local.lr1`: a Yes on the body's own numbered ordinance, on a topic whose local evidence basis is `record`. `checkCode` allows it
  only for the topics in `LOCAL_LEVER_TOPICS` (`scripts/lib/stage5Code.ts`); a resolution that states a position never does (`local.lr5`).
  "Never alone" is about the vote. A member who introduced, seconded or signed a resolution made its text their own statement (`local.lr5`),
  also on a topic whose local basis is own words: two blind readers read that text, and it may place the person. Members who only voted get an
  explanation. Healthcare and same-sex-marriage both did this for Los Angeles (2026-12-31); a text that only marks an anniversary asks for nothing.
  Rest the row on that one act and cite one page that prints the name with the subject: usually the council's file page, because seconders often
  stand on the paper only as signatures. A page that shows just the plain vote does not carry the placement, even when the checker confirms it.
  Quote the file page's full title: the recipe adds every page of the person that holds the quoted words, and `--hand-checked` takes one page only.
- 🔴 **A city or county vote known only from a news page is not a record (codebook H15): do not cite it in a code or a
  text.** Look for the body's own journal, minutes, ordinance or legislation page first; a signed ordinance often ends with
  every roll call (Honolulu, `hnldoc.ehawaii.gov`). Store that page as the `local_record`. Not found: leave the vote out and
  let the person's own words stand alone. Gun policy had 49 people with such votes on 2026-12-27 (step 69).
  **Where the official record is:** `npm run council --prefix backend -- "<Place, ST>" --words "<words>"` knows the system and prints the page
  ([SOURCE-STORE.md](SOURCE-STORE.md)). Step 70 (2026-12-27) found it for 21 of 37 people.
  Look for the body's other votes on the topic too: Pima's summaries held two clearer votes than the one in the news.
  Read the cited news page before writing "nothing found": one of seven people was quoted there. On a page of many interviews,
  read whose answer it is. If nothing is left, move the account to `set_aside` with the reason; `split-codes.ts` refuses
  "nothing found" while the account is still in use.
- **"Minutes not found" needs two looks on a PrimeGov portal** (`<city>.primegov.com`; robots bars tools, so only in the window with the
  runner's yes). `/api/v2/PublicPortal/ListArchivedMeetings?year=<year>` lists each meeting's documents. When it shows agendas only, open the agendas
  of the next two months: the minutes are attached to the item "Approve City Council Minutes" (Torrance, 2026-12-28: May 23 stood in July 8, item 8A).
- 🔴 **Found the official roll call? File it for everyone who voted, not only for the people on your list.** (Guns step 71,
  2026-12-27.) The list held two Bend councilors. The minutes named seven, and four of the others stood as "nothing found" after
  one search. Check every name in the vote against the roster, both sides and the mover and seconder. The same goes for a county board.
- 🔴 **Before "nothing found" is written, run `named_beside.py --bodies`** (tools README). (Campaign finance step 76, 2027-01-02.) Three officials stood
  as "nothing found" while the store held the passage that names them, filed for colleagues only: the author of a Berkeley resolution and an aye in a
  San Francisco roll call among them. Run it again after every batch that adds council votes. Each line is a lead: check the office, then read the page.
- 🔴 **Never ask for the name near the word in minutes.** (School library books, 2027-01-01.) A search of saved pages that wanted the surname
  within 600 characters of "banned books" passed over an Atlanta roll call: the names stand in a list after the motion, as surnames. Four
  council members who voted yes stood as "nothing found" or were about to. In minutes, journals and other papers with a list of votes, take
  every hit of the topic's words on the page, then read the list of names under that item.
- **Cite the vote that decided it.** An ordinance has two readings, and a council can vote again: Bend adopted on March 4, 2026, two
  weeks after the first reading, and Spokane passed C36534 on July 8, 2024, agreed on July 15 to vote again, and passed it for good on
  July 22. Search the next three or four weeks of minutes for the item's number or title before you write the date and the count.
- **Take the date, the mover and the seconder from the record, never from the news page that led you there.** Leon County's vote was on
  October 28, 2025, not in November, and the news account had the wrong seconder.
- **Read the reason in the minutes before you read a No.** A Leon County commissioner voted against asking the state for four gun laws
  because the request could hurt the county's lobbying, not because of the laws. The summary says so. The minutes' account of
  a speech stays the clerk's words: it explains the vote and never stands as the person's own statement.
- No party names or colours anywhere. Never infer a stance from silence.

## Who is in scope, and the 2026 election

Sitting officials at every level the topic is asked at, and active candidates in upcoming races at those levels.
No one else. The general election is 2026-11-03:

- **Before the results:** research sitting officials who stay (seat not up, or running again) and every active
  candidate, so every winner is done when the results come in. Officials who are leaving (`leaving = yes`) get
  the pre-fill only, no open search.
- **After the results:** drop the losers (their candidacy is no longer live). Finish only the close races as they
  are called. Georgia and Louisiana runoffs stay active until December. "Drop" means **do not search or code** them
  from here on. 🔴 Anything already written for a person who then loses **stays**: never remove their outcome, passage
  or review rows (RULINGS.md "A loser's written research stays"). A close race may be written before it is called on
  the runner's say-so. 🔴 Before a topic is closed, read every `<stage5>/<xx>/come-back.tsv` (`results_scope.py`): sitting
  officials left out of the state list who won a federal seat, or whose race was not called. On fossil-fuels nobody had
  taken them up again (2026-12-24).
- `leaving = yes` only when the official's own seat has an upcoming race (before 2027) with live candidates on file
  and they are not one of them. `leaving = unknown` means the race data cannot say (no race on file for the seat,
  or no candidates loaded for it; 2026-10-22: Massachusetts has 200 state races on file and 4 candidates). Report
  the count; `unknown` gets the full search.

## Steps

### 1. Roster

```bash
npm run topic:stage5-roster --prefix backend -- --topic <key> --out <abs>/stage5/roster.tsv
```

It prints the counts per level, scope, leaving and state, and writes `roster.gaps.tsv` (active candidates with no
politician record, winners with no or an inactive record, offices with no known level, levels the topic is not asked at).
Since 2026-12-27 the roster also holds the winners of the last general election who have not taken office yet. A roster
made between election day and that date lacks them: 333 people on border-security, which had been called complete.
**Show the runner the counts
and the gaps before anything runs.**

### 2. Pre-fill from roll calls on file

Write `stage5/subjects.json`: each census instrument's subjects in plain words (`{ "IN-SB-483-2011": ["voter ID at
the polls"] }`), read from its title and operative text. Then:

```bash
npm run topic:stage5-prefill --prefix backend -- --topic <key> --research <abs topic folder> --subjects <abs>/stage5/subjects.json --from-table --dry-run
npm run topic:stage5-prefill --prefix backend -- --topic <key> --research <abs topic folder> --subjects <abs>/stage5/subjects.json --from-table
```

🔴 **Federal bills: compare the sponsors with congress.gov before you place anyone.** Our cosponsor table holds only part of the
cosponsors of many House bills. On same-sex-marriage (2026-12-29) 1,865 were missing, and 126 people had no record or another answer
because of it. Run `python3 scripts/stage5/federal_cosponsors.py --bills … --acts … --people … --cache … --out …`, add what it finds, and
run it again until it prints 0. List every version of a bill, one per Congress: six marriage amendments were not in the bill list.

🔴 **All bills: look for missed sponsors before you explain anyone as "no answer".** The act list knows only the roster of the day it was
built. On same-sex-marriage (2026-12-31) 42 people had sponsored a bill that places them and had no act on file. Run
`python3 -B scripts/stage5/missed_sponsors.py --tables … --acts … --roster … --ds … --answered … --out …` when the roster
is final and again before the explanations. It reads files on disk and names the bills it could not read.
Add `--twins <file>`: it lists bills nobody sorted that carry the title of a bill that places people. On the same topic six such
bills placed 12 people who stood as "nothing found", "fits no answer" or without a result. Sort each twin from its own text first.
A lawmaker who joins a bill after it was filed can stand only in the bill's history ("Representative … added as a coauthor",
Wisconsin and Indiana), not in its sponsor list. The tool reads those lines too, and leaves out a name taken off again. Each state
words the line in its own way. The tool knows the wordings of Wisconsin, Indiana, Minnesota, Illinois and South Carolina; for another
state, search the histories for "added" first. Tennessee and Texas say that names joined and not whose: the tool prints those bills.

🔴 **Votes missed because of a name.** On school library books (step 33) 63,057 printed acts in 43 states gave 31 people
whose votes or sponsorships nobody had used. 14 of them had moved to another office, and five were printed under a nickname or a hyphen.
21 already had the reason "a page nobody could read": such a reason hides a person from the later checks, so match these people too.
Before "nothing found" is saved for anyone with a past term in a legislature,
match every sponsor and voter of the topic's bills by member number, by surname with first letter or nickname, and by chamber with
district (a changed surname). Then:
- Confirm each match by district and years on an official page. Several first matches were other people: two members with one surname,
  or a vote that Open States gives to another person with that surname who holds the seat now or later.
- A bill number comes back every session. When the year's own session is not on disk, the neighbouring one names other sponsors.
- Two chambers can vote on one bill on one day, with the same motion words. When you copy a colleague's act, check chamber and tally.
- Plant misses: take people with a known act, remove their number, change their name. The check must find them, and must leave out a
  made-up person with another surname and no seat.
Before a vote counts as an act, read which text it was on and what the motion was. On school library books (step 32) one vote was
on a version without the library rule, and another was only to postpone the bill: neither is an act.
A member page on malegislature.gov does not show the bills the member co-signed: a saved page without them proves nothing.

Members with no politician id land in `stage5/prefill/unmatched.json`. Match them with `npm run census:identity`
(official member lists, never surname alone), set the ids on the instruments, and run the pre-fill again; it adds
only what is new.

**A person added after the census** (gun policy step 72): read the `skipped` list, then compare the person's findings with
every stored roll call of each bill. `gates.tsv` can name an early vote as a chamber's last one: California's vote on a
bill's first text (2015, consent calendar) stood in for the vote on the final text (2016, concurrence), the opposite way.

**`--from-table` (federal votes; leave it out when the census has no `US-` instrument).** It also reads the
roster's federal roll calls on the census bills from `essentials.legislative_votes` (read only; roster ids with a
bioguide id), takes findings from the table, and checks each hand-listed vote against it, by politician id, never by
name: `yea` → yea, `nay` → nay, `present` → abstain, `not_voting` → no finding. It writes
`stage5/prefill/table-crosscheck.json`. 🔴 On any disagreement it prints each one, writes **no** findings and exits
1: fix the hand list or the store vote, then run it again. A hand-listed absent or recused against a table yea or nay
is a disagreement. A census vote the table cannot match (a 2013 Senate amendment, two roll calls that fit) keeps its
hand list and is listed as "not matched". The table read takes about 5 minutes for the federal roster.

**`--table-states wa` (with `--from-table`; state votes held in the table).** The same path for the named states:
a census roll call on a `WA-` bill pairs with one table roll call of that state (same bill, date, totals within one;
`ESHB 1426` pairs with `HB 1426`), and the cross-check is the same. Name only the states you are running: each one
reads its sessions by `session_id` (WA: 5 sessions, ~36k member votes, ~75 MB of disk, ~6 s). Expect a "hand only"
list, not a disagreement, for votes the table does not hold: former legislators now in other offices (Open States
sessions load sitting members only, ADR 0010), members whose Open States vote has no person id, and sitting members
with no LegiScan link in a LegiScan session. Those keep their hand finding. WA gun-policy, 2026-12-05: 117 roll calls
paired, 0 not matched, 0 disagree, 32 findings added, 371 hand only (14 people, all of those three kinds).

**Service dates (2026-12-24, fossil-fuels step 9).** Before a state is coded, run `service_dates.py --topic <key> --people
<openstates-people/data> --roster <tsv> --states <xx>` (tools README). It compares each stored act with the chamber and
years the person served. Roll calls that print a surname only had given 12 Mississippi members the votes of a namesake;
the desk check passed them, because the printed name was right. Look up each WRONG by hand: the list has gaps.
Pass `--ids <member-ids.tsv>`: by name alone, two members who share a name vouch for each other. Run it again on the store before a state's
first write. 🔴 A printed name joined to a person as "the same person" needs an official page of each, with the same terms and district: two
Kansas senators with one surname and one initial were taken for one person, and four topics held the wrong votes (school-vouchers step 21).

**Earlier offices (2026-12-24, fossil-fuels step 21).** The pre-fill matches a vote only to the people of its own unit, so
a member of Congress who sat in a state legislature has none of those votes on file. After each state's bills are in the
store, and before federal is coded or coded again, run `earlier_offices.py --topic <key> --stage5 <stage5> --homes <tsv>`
(tools README). Exit 1 = acts are missing: file them, then code those people. The other way round, look up the federal
votes of every state official with a `bioguide` id in `essentials.legislative_politician_id_map`, and read the stored
sponsor lists of the federal bills for their names. `essentials.legislative_*` alone is not enough: it holds few former
members (fossil-fuels: 152 acts from the database, 112 more from our own bill files). Before any web search, run it once more with
`--level all` and a roster of the people who have no result: it costs no model tokens and found 44 acts of 20 people on
abortion, more placements than 130 searches did (18 of the 24 new placements). For governors, also read the bill pages for
"Signed by Governor". Check each match for a namesake: office, place and years.

🔴 **Exit 3 (`BLIND`) is not "nothing missing".** Many of our instruments list only people already linked to the roster, so a
person not linked then cannot show there: the tool found 0 while the full roll calls named 18 people (education-library-books
step 12). Compare each BLIND roll call with the LegiScan and Open States files on disk, for every level, not only federal.
A batch of people from several states runs step 7 once per state (`local:fl,local:ut`); join the results before `--from 8`.
🔴 **`earlier_offices.py` compares only with bills the store holds, so it cannot see a Congress nobody read.** Our federal bill tables start in 2017;
`essentials.legislative_votes` holds House and Senate votes from 2003. On fossil-fuels (2026-12-27) the tool said 0 missing, and 18 House roll calls of 2006 to 2016
still moved 13 people. For the whole career: list the topic's passage votes of the older Congresses by `politician_id`, read the bill words on govinfo, compare each
roll call whole with the Clerk's XML, then file the acts. Also:
- A bill known only by its title places nobody; two bills with the same title idea can differ (one opened closed coasts, one only set permit deadlines).
- Look for the newer act on the same place before you move anyone: 2019 votes took back older openings for some people, and left their easier-permit votes standing.
- The store has no instrument for these bills, so the write refuses the seat ("no cited bill stands there"): name the ruling in `<stage5>/rung-check-ok.tsv`.
- For a Senate vote before 2015, cite the Congressional Record page on govinfo: it lists the names with no party. senate.gov prints a party by each name.
- 🔴 **Before "nothing found" stands, run `database-acts.ts --codes <stage5>/codes --words "<wide regex>" --out <tsv>`** (tools README). It lists the votes and
  sponsorships of those people on every bill in our database whose title holds the words, also bills the store never had. On abortion (2026-12-27) people stood as
  "nothing found" beside such acts, among them sponsors of a state's ban without exceptions. It reads titles: read the bill before it places anybody.
  Then run it again with `--outcome seated,doesnt-fit`: a missed act can move somebody who already has a result. Read the `session` column
  (a sponsorship has no date, and bill numbers come back every year) and the bill text before an act counts.
- 🔴 **Read what was voted on, not only the bill.** The tool prints the motion in brackets. On abortion (2026-12-27) some votes on a bill's page were on a motion:
  "Challenge the Chair", "Table remaining legislation", "Withdraw from Committee", or somebody's amendment. Such a vote says nothing about the bill's text by itself.
  The reverse happens too: Idaho prints its final passage as "Rules Suspended … read in full as required". Look at the tally and the bill's history when the words are unclear.
- 🔴 **"Has votes, but they name no limit" is a result only after the text of each bill was read.** A label taken from a title hid two bills that change a ban itself. Look
  the bill up in the topic's own ruling table first: one bill had an answer there, marked "no counted act", because the votes were loaded later. Run the match again for
  every ruled bill with no counted act whenever votes are loaded.
- **These people need reading, not searching.** Do not send them to the web search again: open the stored votes, sponsorships and saved pages, then place or explain them.
- **An official sponsor list can stand beside the bill, not on it.** One state prints late co-sponsors in a separate PDF on the bill's page. Match its names by district.
- **Late sponsors can stand only in the bill's history.** Wisconsin prints "Representative X added as a coauthor" there; LegiScan and Open States both miss it (2026-12-28). Read the
  official history page before you write that a member did not sponsor.
- **A session folder on this computer can be a part.** Some hold one or two bills, cut out for another topic. Print the number of bills beside each session a person sat in: under about 60 is
  not a checked session, and the topic's bills there are read on the official site (2026-12-28: votes of six former legislators on bans were missed this way).
- 🔴 **A candidate survey printed as a table is read by position, never in text order.** The saved text can drop the marks or move names between rows. Read the marks from the table cells or by their place on the page, check a sample on an image, and cite the person's own row or comment: the survey's statement alone, cited for someone who disagreed with it, shows the opposite of their view (school vouchers, 2027-01-01).
- **A law can hide in a bill on something else.** Missouri's rule on explicit pictures in schools is a part of SB 775 (2022), "judicial proceedings"; the bill list, made from titles, never had
  it, and three people who voted on it stood as "nothing found" (school library books step 19, 2026-12-28). When a wave's pages are saved, run
  `python3 -I scripts/stage5/cited_bills.py --windows '<search folder>/u*/windows.json' --tables '<stage5>/bill-table-*.json' --near '<topic words>' --out <tsv>`:
  it lists every bill the saved pages name beside the topic's words that no table holds. It is a lead list; look up each real one before "nothing found".
  Add `--roster <stage5>/roster.tsv`: it names each state with ten or more state officials and no bill table (exit 3). On school library books Kansas had none, with 169.
- **The state's own subject index, and budget floor amendments.** A list made from titles missed 13 yearly copies of one Maryland tax credit bill (2007 to 2016). Read the legislature's subject index for
  every year a sitting official served. Look at the floor amendments of each budget bill too: the budget covers many subjects, but an amendment on one subject is a vote on that subject.
- 🔴 **Close the bill list BEFORE the searches, not after.** On school library books it was closed last (2026-12-28), and 107 people who had voted stood as "nothing found", 93 of them on one
  Massachusetts law. Three things hid the bills: (a) the list was never made again after the first weeks, so a law passed since then was missing; (b) a redraft or a companion with a new number
  (H 3594, S 2696, S 2726, S 3241 for one Massachusetts law) counts as another bill: follow "substituted by", "see" and "accompanied by" in the history; (c) a title that names the wider law:
  search titles for parents' rights, "bill of rights", "transparency", "education policy" and "omnibus" too, get those with a floor vote from the bill store, and search the TEXT for the topic's words.
- **Two members with one name can sit in the two houses of one legislature** (Kansas 2022: Ron Ryckman). When a name match gives one person votes in both houses on the same bill, compare the district.
- **Read what the older seasons cite before you write "only No votes".** The first dry run lists it under "OLDER SEASON PLACED THEM": one candidate with 12 No votes had spoken about drilling in 2026 interviews.

### 3. Search, one unit at a time
- 🔴 **A questionnaire can print YES / NO and mark the answer with a highlight.** The text copy drops the mark, so a reader reports "no
  answer given". School library books step 18 (2026-12-28): four city officials had marked YES to the topic's own question. `saved_pages.py
  save` now warns, and `find --out` lists such pages in `<out>.marks.tsv`. Bring the page back if only its text is here (`npm run page -- original`), render it (`pdftoppm`), look, and write in the note that
  the mark was seen on the original page.
- **Open a group's own election pages, not only its sitemap.** The same step: the sitemap listed no questionnaire, but the group's page for
  each election links them all. It gave two legislators whose one web search had found nothing. Match by first and last name, then
  check the office on the paper: one address belonged to a namesake in another city.

🔴 **Look in the pages already saved for every topic before the first search** (`npm run page -- find`,
[SOURCE-STORE.md](SOURCE-STORE.md) "Web pages"). It takes no model call.
On a hit, first settle who is speaking. On fossil-fuels (2026-12-26) 43 people had a hit and 6 had words of their own; the
rest were a rival's or a colleague's words, page menus, or a voter guide's summary of the person's site (a lead: open the site).
🔴 **When the top of a hit's page names the person, read the whole page; never drop the hit because the name is far from the words**
(abortion step 41, 2026-12-27). `find` prints the top in the column `page_starts`. A questionnaire names the candidate once, at the top. A
"name within 700 characters" rule of step 37 threw away the pages of 6 people, all opened with Chris present, that answer the question of the topic itself.
Look on the page whether the name stands before or after each answer: a cut that assumed "before" took another candidate's answer (homelessness-response, 2026-12-29).
🔴 **Before a "fits no answer" text is saved, compare the extract the readers saw with the whole saved page, by script,** and give the readers
every sentence on the topic that nobody was shown. On homelessness-response (2026-12-29) 57 of 532 such people had more words on their page, and 12 of the 57 had an answer.
🔴 **A short word filter over the hits is a filter on wording, not on evidence** (abortion step 42, 2026-12-27). A first filter hid 111 pages
of one voter guide, because its printed question used other words ("except when it is necessary to prevent the death of the mother").
For each saved questionnaire or guide, look up how it prints this topic's question, and search for that sentence. Do it for people with an
explanation and for placed people too: 22 of 32 re-read people got a place from pages we already had, two of them at another place than before.
🔴 **Before 2026-12-27 `find` missed every scanned page listed for more than one person** (it split the list on spaces, the file
has commas): 107,048 of 158,957 person-and-page pairs, 11,249 people, 1,976 of them with no page at all. A look done before
then does not count. Run it again for the people you are about to hold, and before a topic closes for everyone in "nothing found".
Read `<out>.nobody.tsv` too: about 4,700 saved pages name nobody in the list, so the search by person cannot reach them
(border-security step 40, 2026-12-27: a senator's own questionnaire answers were in one). Do this before the web searches:
three of that step's 30 people were found only here, after four searches each. Then look a state's voter guide up by the
address pattern (Arizona: `azvoterguide.com/candidate/<office>/<last>-<first>/`) and in the web archive for earlier years: a
person who declined this year may have answered before.
Look up the topic's own question in every saved questionnaire first, before any reader or web search: in same-sex-marriage step 28 this
gave 201 of 266 placements, about half of them people whom earlier steps had already searched. Match each page by the candidate's name and state printed ON it: the page index files some
pages under another person. A page a person saved starts with our own header lines; they are not the page's words (`_anchor.py` drops them).
Write those answers into the search unit's own list of passages as well. In same-sex-marriage step 31 they stood only in a side file, and
5 of 12 known people came back as "nothing found" (control 7 of 12; 12 of 12 once the answers were in). Take the known people of a control from
more than one channel: own words on a page, a questionnaire, and an official vote or paper.
🔴 **For local officials, look for the councils' own resolutions and ordinances before the search per person.** About ten searches by the head
("<state> city council resolution <subject> <year of the state fight>") found an official 9-0 vote with three people still in office and
two mayors' statements; of these five, the searches per person missed one completely and showed only general words for another. Search for the program's own name too, not
only the topic's word: two resolutions with 33 sponsors each were titled after the state's program and a phrase search for the topic missed them
(school-vouchers step 15, 2026-12-31).
⚠ One search per local person is a thin search: of 13 with known words, each of three wordings found 5 or 6, and two wordings together 9 (same step).
So "nothing found" for a local person says that our search found none, never that there are none.
🔴 **A topic's own copies of the passage scripts must know first-name forms.** `near.py`, `whole_top.py` and `subject_pages.py` in research folders
missed people printed as Tom for Thomas; make them use `scripts/stage5/first_names.py` before cutting (check: `grep -L first_names`). Titles before a name must allow numbers ("said District 2 Councilor ..."; school-vouchers step 38).

🔴 **`find` knows only the people a page was saved for. Run `named_elsewhere.py` after it** (homelessness winners step 1, 2026-12-28):
`python3 -I scripts/stage5/named_elsewhere.py --words "<regex>" --people <tsv: politician_id, full_name> --tied <find's --out> --out <json>`
(180,000 pages, about 80 seconds, no model call). It gave the topic's own answers of 5 new officials that `find` and passages cut near a
name had missed: a street newspaper's questionnaire saved for another candidate, a person listed with a middle initial, a questionnaire
whose page the other topic's word filter had dropped. Most hits are other people on the same page: check the speaker and the state.
🔴 **Before "nothing found", give it `--opened <tsv: politician_id, file>` too: the pages each person's own search opened** (library books
step 18, 2026-12-28). There the surname alone counts. A city questionnaire printed a councilor's answers under a nickname; the page was
opened, the reader said "no answer", and only the surname found it. Read each hit; most are namesakes and street or city names.
🔴 **A script that cuts passages near a person's name takes the first name from `scripts/stage5/first_names.py`** (campaign finance step 37,
2026-12-31). The copied `near.py` compared three letters, so a page that prints "Tom" was dropped for a Thomas and "Michael" for a Mike, and
nothing said so: 340 pages, and 81 people who had seemed to have no page. A known person whose questionnaire was on file showed it.
🔴 **A cutter that asks for the surname within a few hundred characters drops the second half of a long answer** (campaign finance step 42,
2026-12-31). On a page where several candidates answer, the name stands once, above the answer. A supervisor's wish to modernize gift limits came
after 420 characters and was dropped, while the page counted as read. Let a passage that goes straight on from one with the name through (twice at
most), mark it "goes on, check the speaker", and test it with a long answer. In the units read before, 469 of 6,145 people had such pieces unread.
🔴 **Every later script must honour that mark** (campaign finance step 45, 2026-12-31). The script that picks sentences for the readers asked for the
surname again, within three sentences, and dropped the same answer a second time. Run the known quotations against the text the readers get, not
only against the cutter's file. A marked passage may still be somebody else's: of 95 people with an answer from a first reader among local officials and
passages read again, most were a namesake, another candidate on the page or a list of endorsements. Open the page for each one.
🔴 **An early look at a search must not leave a file that the final run takes as its base** (campaign finance step 38, 2026-12-31). The copied
`saved_sites.py` kept the first list of own sites it saw. It was run once with 40% of the searches done, so 27 own sites that only the later
searches brought were never opened, and nothing said so. After the crawl, compare: every host of `sites.py` is in `own-links.json` or on the drop list.
🔴 **Puerto Rico needs Spanish in the search text, in the word filter AND in the kinds of statement** (same step). With all three, 51 of 80 officials
had a passage, among them a bill to bar gifts from contractors and words against such a ban, which the English patterns would have passed over.
🔴 **Two blind readers who agree do not know whose words they read** (campaign finance step 39, 2026-12-31). Names are taken out before the reading,
so of 97 people with an answer from a reader 13 were namesakes (another state, another decade) and 6 were given another speaker's words from the same
document (a party questionnaire, a printed voter guide, a journal, a colleague's biography). Open the page of every answer before it counts: state,
year, and whose block it is. If the real speaker is on the roster, the words go to them. A reporter's telling stays a lead, also when all readers agree.

🔴 **Sort own-words passages by voice before the readers, not after the write** (school vouchers step 35, 2026-12-31). 14 of 84 people were placed on a
reporter's or host's sentence ("X opposes vouchers") and had to be taken out of the draft again; the readers, the word-for-word check and the text check all
passed them. For each passage ask: does it stand in quotation marks on the page, or on the person's own site, post or written answer? If neither, it is a lead.
Four more traps of the same reading: a newsletter can carry a guest's article; a joint ticket's answer can be the running mate's; read to the end of
the statement ("I'm not against helping a family that wants another option" stood below the quotation); and words against a "universal" or wider program
show only that, not that nobody should get help.
**Save many pages with one `npm run page -- save --urls <file>`**: one command per page waits behind every other topic's saves (113 pages: one minute in batches).
🔴 **A page that tells of an act and names no bill: look for the bill before the lead is put aside** (campaign finance step 41, 2026-12-31). A newspaper said
that a Massachusetts senator had backed a ban on gifts from lobbyists. The state's site had the bill (S 1482 of 2013); our list, made from titles, lacked it,
because the title speaks of "pay-to-play". It changed three sponsors. `cited_bills.py` cannot find such a bill: the page gives no number.
🔴 **An Open States vote labelled "Committee or not placed" is a floor vote when the tally is the size of the chamber** (same step): that
label stands on every Colorado, Nevada, Maine and Maryland floor vote. And compare bill numbers without the session prefix and
zeros: Colorado `SB21-242` is `SB242` in one source, Tennessee `HB0978` is `HB978`.

🔴 **Every page a script or a session opens is saved with `npm run page -- save`** (or `saved_pages.keep` inside a script), never with
a fetch script of your own: 10,078 files of earlier steps have no address, so no topic can use them ([SOURCE-STORE.md](SOURCE-STORE.md) "Web pages").

🔴 **Find the original** (ruling `stage5.find-the-original`, 2027-01-02). A news story quotes words said at a debate, forum, council
meeting, hearing or news conference: look for the recording or official transcript before you store the words, and cite that.
1. The story's own links and embedded video first. A forum in Bloomington was linked from a story we had held for a week.
2. Then one or two SHORT YouTube searches: place, body, date ("Springfield City Council March 18 2024"). Long ones return nothing. For
   Congress use the Congressional Record or the printed hearing on govinfo.gov; for a legislature or council, its own video or minutes.
3. Open the video in a browser window, one at a time, and press "Show transcript". No account is needed. Never loop `yt-dlp` over many
   videos: after well over 100 requests in minutes YouTube refused us, and a refused caption file looks like "no captions".
4. Find the quoted words in the transcript and note the minute. Same title is not proof: a 17-minute video of the right vote did not hold them.
   Read the sentences before and after: one story had cut the subject of the quote, another the sentence that limited it.
5. Cite the video with its time (`&t=<seconds>`). Captions name no speaker: take the name from the person running the meeting or from On the
   Record's voice step (section 9, point 8), which is also the way when there are no captions.
6. Not found after this: keep the story when it quotes the person directly, and write "original recording not found" in the finding's note.
   It is not proof that none exists. Words said to the reporter in an interview need no search.

🔴 **Keep each web search short, and let a script choose the links** (border-security step 36, 2026-12-27). Long queries padded with
"interview debate op-ed" returned general pages: 14 of 20 missed people were missed because the page never came up. On 16 of those
misses the old wording found 0 known pages, four short ones found 9. In the test the new search found words that count for 33 of 40 known people (mark 32).
The four, one person each: `<name> <place> campaign website issues` (never with the topic's words: on campaign-finance they brought money filings and no own site for 48 of 72 people, 2026-12-29); `What has <office> <name> of <place> said about
<topic>?`; `<name> <place> <topic> op-ed interview letter` (these three in `extended` mode); `<name> <place> <topic>` (`standard`). The
searcher only runs them. A script takes every result from the saved session, crawls the person's own site, opens the pages and looks
for every person of the run on every page. It keeps questionnaire answers that have no quotation marks. Run 3 searchers at a time: more gave "too_many_requests", which looks like "nothing found".
Finding words is not placing people: of 7 found people who already had a rung, 3 got words that give it again. And it finds little
where nothing was found before: 3 of 40 border-state officials, 0 of 40 in other states, 1 of 40 local. Test 40 before you search a whole group.
New federal people are the exception: 28 of 47 had evidence that counts (step 37, 2026-12-27; mostly winners of the November election, on their own sites). Four more lessons of step 37:
- **A questionnaire paper prints many candidates.** Check whose section the words stand in before you copy them. One line of a
  District 7 paper stood under another candidate, not the one searched for.
- **Someone returning to Congress has old votes.** Read the roll calls of their first terms at clerk.house.gov; `bill-text` does not hold those old bills.
- **Read the robots file before the first request to any host, a legislature's too.** Oklahoma's bars our tools; files were taken before
  it was read, then deleted unused.
  It happened again in step 38: an open page linked a PDF in a folder that the robots file closes to everyone, and `curl` ran in
  the same command as the check. For a page or file you found by hand use `fallback-fetch.ts`, which asks the robots file first and
  stops; never put a bare `curl` after a check.
- **One statement on a caucus site is often one of a set.** When a caucus answers one event, it issues a page per member or pair of
  members, each with its own quote. Search the event's title once on that site and match every member. In step 38 one lead became 19 people.
- **A reprint is not the source.** If the person's own site bars us, list the page for the runner; do not cite the copy on a voter guide.

🔴 **Test the search words AND the word filter on people you already placed, before a search of thousands** (library books step 14, 2026-12-27).
Three faults hid behind one bad control (2 of 10 known people found; after the fixes 9 of 10 gave a passage, 8 of them own words or answers):
- **Words heavy on the subject push the person out of the results.** `"<name>" <place> <office> school library books book ban` returned a page
  that names the person for 21 of 70 people; `"<name>" <place> <office> candidate questionnaire library book bans` for 18 of 20.
  Compare two or three wordings on the same 20 known people, then confirm the best one on people not used before. Officials in
  the national news were the exception: for 8 federal people the subject wording found more (3 against 1).
- **The searcher leaves good links out.** Read the saved session of each search job by script and open every link whose title or address
  has the person's last name, not only the pages the searcher listed.
- **The passage filter is a filter on wording.** Run it over every quote already stored for the topic and read what it misses: ours saw 114 of
  207 and had no match for "book-banning efforts", the printed question of one group's questionnaire. An earlier step had dropped people with it.

🔴 **A bill scan reads titles, and a tax bill's title may not name the subject.** Virginia HB 1579 (2025), a gas extraction tax,
is titled "License taxes; local gas road improvement". Put the tax's own names in the topic's `scan_bills.py` list.
🔴 **When a ruling widens what places people, go back to the titles the first triage cut.** Fossil-fuels cut tax bills on
2026-12-22 and counted production taxes from 2026-12-24. The bills already in the tables were read again; the cut ones were
not. In Pennsylvania 40 stayed unread, and four sponsors of one were written as "nothing found" (2026-12-27). A bill's id in
an old list is no proof that somebody read it: compare with the bill table. To choose what to read, join the sponsors and
voters to the codes first: 8 of the 40 could change a result.
🔴 **To find who voted on one bill, use the datasets on disk.** `legislative_votes` filtered on `bill_id` walks the whole index;
filter it on `politician_id` or `session_id`, and read the cost in EXPLAIN, not only the scan type.

🔴 **Local and school-board officials: look in the votes and documents we hold first** (`npm run local-record:documents
--prefix backend -- --scopes`, then [SOURCE-STORE.md](SOURCE-STORE.md) "Local votes and documents"). The pre-fill in step 2
does not read local votes. Next `npm run council --prefix backend -- "<Place, ST>" --words "<words>"`: it asks the record system of the place. Search the web only for what neither shows.

Order: **federal** as one batch; then **states one at a time**, the first two or three chosen to differ on the topic
(they are the early check); then the rest; then **local**; then candidates' remaining gaps.
Federal own words: first read, by script, the Congressional Record for the days the topic's bills or amendments were
debated (senators: `floor-statement-sweep.mjs --days`; House: the day's list at `govinfo.gov/metadata/pkg/CREC-<day>/mods.xml`).
Send collectors only for people still without words. On library books this gave the clearest quotes at almost no cost,
while three collectors spent 245,000 tokens on 10 quotes. One person per search query; test campaign addresses by
script, never by guess.
Then search the whole Record by the words of the topic: `record_speeches.py` (2026-12-26). On 2020-election it read 2,582
pages in minutes and gave usable words for 27 of 205 members still without a position; 11 were placed. Read each turn whole
before you cite it:
- 🔴 The government's member id can name the wrong person. A 2021 speech of Tim Ryan (OH) carries the id of Patrick Ryan (NY).
  The tool prints CHECK SPEAKER; compare the name, state and date in office by eye.
- 🔴 Set-in text (a letter, an article, a bill) is not the member's speech. The tool prints INSERTED.
- 🔴 Cite words that stand in that member's own turn. The import reads the speaker labels (`src/lib/recordSpeaker.ts`). Three
  border-security findings were another member's words before it did (DE-259).
- 🔴 The search `member:"Van Orden, Derrick"` finds nothing for some surnames of two words. Ask by the speaker label
  (`"Mr. VAN ORDEN"`) as well, and check each member who has no page: does the name search find them without the topic words?
- The service answers 429 after about 1,500 pages in a few minutes. Run the same command again; it fetches only what is missing.
- 🔴 A list of words made for web pages misses the Record's older words. On campaign money a third of the members' own passages
  (619 of 1,872) had none of our words, only "McCain-Feingold", "soft money" or "campaign reform" (2026-12-30).
- 🔴 Test a search on the known person's deciding quotation, not on "has words on the subject". That was true for 624 of 661
  people, so it passed 12 of 12 known people and proved nothing; the quotation test found the gap above.
- 🔴 **When that test fails, trace each lost quotation before you change anything: the search may be fine and the passage cutter not**
  (school vouchers step 13, 2026-12-31: 5 of 9 known quotations reached the reader file, mark 80%; raising the size cap changed nothing).
  Three causes: the person's own answer said only "this program", with no word of the filter; a passage ended in the middle of a quotation;
  a page about the person held sentences without a filter word. Keep weaker passages of a page that gave a strong one, cut wide, and read a page that
  names the person at its top whole. After a repair draw NEW known people at random: the first ones are used up. Read each miss: four of 15 random quotations were about something else.
- 🔴 **After the crawl, read every saved page ABOUT THE SUBJECT for every person of the list, not only the pages opened for them**
  (school vouchers step 29, 2026-12-31: 4 of 6 known quotations before, 6 of 6 after). Take each place where a person speaks (surname beside
  "said", "wrote", "told"), with or without a filter word, when the page prints the full name and the state. Two kinds of loss: a page saved after
  the last scan of the saved pages, and a sentence with words the filter does not know ("these privately-owned schools").
- 🔴 **Draw the control quotations with a word of the subject INSIDE them, and read each before the search is opened.** A subject word somewhere near
  the quotation drew 14 of 15 about other subjects, so that control could only fail. Add a second set without such a word, from pages about the subject, chosen by eye.
- **Look for letters to the governor on the newest decision, not only for old bills.** In the same step 15 web searches found two letters
  of November and December 2026 with 74 officials on our list; 73 of them had no answer yet, 21 of them local officials.
School board members: follow [reference/school-board-search.md](reference/school-board-search.md).

```bash
npm run topic:stage5-find --prefix backend -- next --topic <key> --season draft --unit federal --size 20 --roster <abs>/stage5/roster.tsv --out <abs>/stage5/batches/federal-01.tsv
```

For many people, searchers save addresses and a script opens the pages. For federal and single people, brief one
`source-collector` subagent per person with [templates/BRIEF-stage5-find.md](templates/BRIEF-stage5-find.md),
each writing `stage5/raw/find/<politician_id>.json`. Start two, read the token count, then go on in groups. Then import:

```bash
npm run topic:stage5-find --prefix backend -- import --topic <key> --season draft --dir <abs>/stage5/raw/find --roster <abs>/stage5/roster.tsv
```

A refused file names the person and the problem: fix the file or re-brief that person. A `LOOK` line names a
quotation that stands only in a note: open the saved page, and store the whole sentence if it is the person's own.
Coders place people on passages; two senators had no rung for a day because theirs stood in a note. **The finding must
carry every fact its text will state** (asylum step 31: 36 of 81 texts failed their first check for this). The note names the
newspaper or site, says whether the person spoke as an official or a candidate, and says in plain words what a bill or
ballot measure named in the passage does; the passage starts early enough to show who or what it is about. **To resume after a stop,
import first, then run `next` again**: it lists only people with no search for this topic and season, so files
written but not imported would be listed again. Commit the store's
`findings/` with the stage PR (`npm run source-store --prefix backend -- validate` first).

#### 3a. Bill round one: sponsor cover

Before the search, put every topic bill, resolution and memorial a roster member sponsored into the state's core set, so the search does not
have to find it and no second bill round is needed (Wisconsin, Arizona and Georgia each needed one: 5, 8 and 13 bills).

```bash
python3 -I scripts/stage5/sponsor_cover.py <bills.json> --state XX --roster <roster.tsv> --core <core.json> --ds <legiscan ds root> --idmap <idmap.tsv> --candidates <stage5>/sponsor-candidates-xx.json
```

The keyword scan is wide (Georgia: 164 such bills). One Opus agent triages the titles with
[templates/stage5-sponsor-triage-prompt.md](templates/stage5-sponsor-triage-prompt.md); then the same command with
`--triage <triage.json> --write <new core.json>` keeps only the "fill" bills. It refuses while any candidate is
untriaged. The name matches it prints are leads, not lines. 🔴 Then run `link_check.py --state XX --roster <scoped roster> --ds <ds root>
--idmap <idmap.tsv> --from-db --write` and go on only at exit 0. It rebuilds the state's `idmap.tsv` lines from the
member-id map (trusted rows only; never edit the file by hand) and writes name matches to `idmap-leads-xx.tsv` with the
fix for each: a `manual` map row in a migration, or a name override for `convert.py`. Sponsor cover links only the
people who sponsored a candidate bill, and a legislator with no `idmap.tsv` line has no votes on file while nothing errors (Kentucky 2026-11-14: six
sitting members, among them a former surname and a "Casey" for "Cassie"; two were written as blanks that their own
record would have seated).

**Text fill only where it can matter (round three, 2026-11-13).** The triage answers `fill`, `stub` or `skip`. A
`stub` is on the topic but its title shows no rung is possible (a dealer rule, a tax, a storage rule, a report); it is
not filled, and `--write` lists it for the runner in `<write>.stubs.json`. 🔴 A bill a roster member voted on in a
floor roll call is always filled: the tool turns that `stub` into `fill`, whatever the triage said. The stub list is
not asked: Stage 4 yes #1 approved the triage sentences that sort it. Fill the prompt's
`{{RUNG_ACTS}}` and `{{NO_RUNG_KINDS}}` from the ladder and the topic's rulings.

#### 3b. Bill table

Many bills to read? Follow [reference/bill-reading-wave.md](reference/bill-reading-wave.md): title sort, marked texts, hidden checks, two readers, a judge. New question or new rungs? Sort the saved bills again (its step 1).

After the last bill round and the bill-text fill, one Opus agent reads each core bill once and writes the rung a Yes
supports, with the deciding words copied from the bill
([templates/stage5-bill-table-prompt.md](templates/stage5-bill-table-prompt.md)). Then:

```bash
python3 -I scripts/stage5/bill_table.py check <stage5>/bill-table-xx.json --ids <ids>          # exit 2 on any problem
python3 -I scripts/stage5/bill_table.py questions <stage5>/bill-table-xx.json --ids <ids> --out <stage5>/bill-questions-xx.md
```

`questions` lists the flagged bills. They are settled before coding starts: by the rulings, then by the two bill
readers (card A's A5, after `cited_law.py` looks up the law each flagged bill repeals; spec 2026-12-12 §7), or at stop 1 for a topic whose readers are not calibrated. A runner's
answers go into `coder-notes.md`. Sponsors sign the filed text and voters vote on a later one: where the two support
different rungs, the row holds the voted text's rung and `per_vote` holds the sponsors' (rungs, note, votes). Leave the
sponsors out when nobody read the filed text. A person with a Yes on both sides of the middle rung is not a question: the
tool adds each to `<stage5>/one-person-cases.tsv` (cause `yes-both-sides-of-middle`) and the spoke stays blank (see
"One-person cases" below).

#### Pilot rule: record first, search only where the record leaves the seat open — PILOT STATES ONLY

> **Pilot states only (gun-policy, Season 3, 2026-11).** It held in Missouri (control: 0 of 20 changed), and the
> runner approved it for the next state on 2026-11-12. Do not use it for another topic yet. It rests on one
> measurement: in Georgia, a record seat at rung 5 (244 people) or rung 2 (12) was never changed by the search;
> rung 3 changed 2.3% of the time and rung 4 10%.
>
> **Ruling 2026-11-13 (runner, gun-policy):** record seats at **rung 3** are not searched either, with their own
> control of 10 per state; the control for rungs 5 and 2 is 10, not 20. Three pilot states (Missouri, California,
> Washington) searched 65 rung 3 record seats and 60 control seats, and own words changed none of the 125. Rung 4
> record seats, record blanks and people with no record are still always searched, with no cap.

0. **Round three (2026-11-13): the plain cases are coded by script, the rest by Opus** (`backend/scripts/stage5/README.md`
   "Record pass by script"). `record-script.ts plan … --bill-table <table> --sides 1,2,3/4,5 --skip-rungs 5,2,3 --out
   <record-briefs-xx>` writes the script's codes into a holding folder and `<name>-coder-ids.txt`: the Opus lane plus
   the standing check (a seeded 10 of the script's people). Run step 1 on THAT ids file, with `--bill-table`. Then
   `record-script.ts adopt --out <record-briefs-xx> --name <name> --codes <stage5>/record-codes`. 🔴 Exit 4 = a check
   person's blind Opus code differs from the script's: nothing is released; Opus codes every script person and a `fault` item shows both codes. Never tell a
   coder which people are the check, and never show a coder the script's code.
1. Code everyone from the record alone: `coder-inputs.ts ... --record-only --coded-dir <stage5>/record-coded`, then
   `split-codes.ts ... --codes <stage5>/record-codes`. A record-only coder never codes no-stance (nothing was searched
   yet); a person with no record is listed in `<name>-no-record.txt` and searched. The roster must carry the
   `office` column (`topic:stage5-roster` writes it): a record-only code may be final (step 3), so its coder must
   know the seat.
2. `python3 -I scripts/stage5/search_list.py plan --record-codes <stage5>/record-codes --roster <roster.tsv> --control-group 5,2:10 --control-group 3:10 --out <stage5>/search-plan-xx`
   skips record seats at rungs 5, 2 and 3, except two seeded random controls of 10 (one from rungs 5 and 2, one
   from rung 3), which are searched. A group with 10 seats or fewer is all control, so nothing in it is skipped.
3. Search everyone in `search.tsv` and import. Then, before coding again:
   `python3 -I scripts/stage5/search_list.py recode --record-codes <stage5>/record-codes --record-briefs <record-only --out folder> --out <stage5>/search-plan-xx --wave-dir <search wave folder> --codes <stage5>/codes --apply`.
   Only people with a **new** on-topic finding (or no record-only code) go to the second pass (`recode-ids.txt`, as
   `--ids` for `coder-inputs.ts`). A search that found nothing while reading none of the person's own pages, or whose
   agent did not finish, is not "found nothing": search those people once more (`research-again-ids.txt`), import,
   and run `recode` again. Everyone else keeps the record-only code (`--apply` copies it into `codes/`). 🔴 Never
   show a coder its first code: the second pass is built blind, as usual.
4. `search_list.py adopt ...` first checks each control apart. **Any** change of outcome or rung in a control fails
   its group: `adopt` exits 4, lists that group's skipped people in `reopened.tsv` (search and code them like anyone
   in `search.tsv`, and report it), and still copies the other group's record-only codes into `codes/`. So a change
   in the rung 3 control re-opens rung 3 only.
5. `search_effect.py --roster <roster.tsv> --unit state:xx --ids <state ids file> --record-codes ... --codes ... --plan ...` counts, by the
   record's rung, how many searched people the search changed, and codings per person. Report it with the run.

### 4. Code

One Opus `stage5-coder` subagent per batch of about 20 people. Build the batches with `coder-inputs.ts`; never fill
[templates/stage5-coder-prompt.md](templates/stage5-coder-prompt.md) by hand.

1. Once per topic, write `stage5/coder-config.json` (topic, season, season and revision ids, codebook version, date,
   the ladder text from `npm run topic:ladder-lint --prefix backend -- --topic <key> --season draft`, and the
   evidence basis by level) and `stage5/coder-rulings.md`: the runner rulings and store notes the coders apply, as
   `## Heading {scope}` sections of `- ` bullets. A scope is `{all}` (the default), `{federal}` or `{state:xx[,yy]}`;
   a bullet may carry its own scope first. Tag a ruling to one state only when it is about that state's bills and
   nothing else; a ruling that names another state's bill as an example of a general rule is `{all}`.
2. Build the batches:

   ```bash
   npx tsx scripts/stage5/coder-inputs.ts --config <abs>/stage5/coder-config.json --rulings <abs>/stage5/coder-rulings.md \
     --roster <abs>/stage5/roster.tsv --ids <ids file> --unit state:xx --name xx --out <abs>/stage5/code-briefs --coded-dir <abs>/stage5/coded
   ```

   Each batch gets a brief, one compact findings file (this topic only, word for word, without source-tracking
   fields; it refuses to write a file that does not rebuild to exactly what the store holds) and an ids list. It
   prints each ruling the unit's coders will not see: read that list.
3. Each coder writes ONE file, `stage5/coded/<batch>.json`. Check it and write the codes:

   ```bash
   npx tsx scripts/stage5/split-codes.ts <abs>/stage5/coded/<batch>.json --config <abs>/stage5/coder-config.json \
     --codes <abs>/stage5/codes --ids <abs>/stage5/code-briefs/<batch>.ids.txt
   ```

   It sets `coded_at` and computes `evidence_basis` from the cited findings (the coder never writes either), runs
   `checkCode`, and also refuses a bill named in the reasoning that is not in the person's findings, an annex or
   ruling label (S3, Q2, R5-AZ…) in the reasoning, and quote marks round words in no cited finding or bill text.
   Passing codes go to `codes/<politician_id>.json`; the rest go, with their reasons, to `coded/<batch>.sendback.md`
   (exit 3). Hand that file back to a coder for those people only. `--replace` for a re-code after a ruling.

### Pitfalls the first topic found (voting-rights, Season 3, 2026-10/11)

Each cost at least one re-code round or a store fix. Check them before coding a new topic.

- **Read the journal's "statement of vote" lines when you compare a roll call.** A member can print a correction or a
  signed reason beside the vote. education-library-books, Texas, 2026-12-23: one House member was "shown voting yes. I
  intended to vote no", and three senators voted Yes on a content ban beside a signed statement that they oppose book
  bans. LegiScan and Open States carry neither. Hold the person (`one_person.py add`), do not seat on the bare vote.
  Virginia prints the same notes under the names on the vote's own page (`lis.virginia.gov/vote-details/…`). Look for them on
  every cited roll call **before** the placements are counted: campaign-finance, 2026-12-30, had 11 such votes in three roll
  calls, and eight people had no other act.
  A signed statement can also place a person whose only stored vote is a No (voting-rights, South Carolina, 2026-12-27): a
  House member voted No on the House bill, then wrote in the journal that they back the Senate version. Look for
  "Statement for the Journal" on every day the bill was debated, and read the version the statement names. When the row
  needs `--hand-checked` it may cite one page only: cite the statement there, and the bill text in the explanation.
- **A committee redraft has no signers of its own.** The "sponsors" LegiScan and Open States print on it signed the
  earlier petitions it replaces, which can say something else (Massachusetts S 2839 of 2024 replaced five; three of them
  change public library law only). File each person against the text they signed; the petition prints its own list.
- **A name in brackets beside a vote is a substitute's vote** (Idaho prints "Member(Substitute)" in the House and
  "Substitute(Member)" in the Senate). It is not the member's act.
- **Read bill text before coding.** Get the full text of broad or much-voted bills with `npm run bill-text --prefix backend --
  get <bill>... --out <abs stage5>/legiscan/texts` (our saved copy first; SOURCE-STORE.md "Bill texts") and draft each bill's verdict
  (an Opus draft, then a review) before the coders run. Never overwrite a stored instrument's text with an earlier
  version (enrolled text beats as-introduced). Most states' store `operative_text` lost its add/strike marks (fills
  before 2026-12-18; briefs now keep them): read a change in the saved official text in `stage5/legiscan/texts`
  (`<s>`/`<u>`, `[- -]`/`{+ +}`, `.pdf.marks.json`) before calling a bill a text fault. The bill-table prompt names
  each bill's marked excerpt (`<wave>/marked/<id>.txt`) beside its store file. Quote an old fee or term from marked text, the enacting act or the fiscal note
  before calling it cut, raised or ended (2026-12-18: a Tennessee renewal fee rulings called ended was $0).
  A new section printed with no marks beside an unchanged old one is not a restatement until it is compared clause by
  clause with the old law; a marked sister bill proves nothing about it (MS-HB-1418-2022, 2026-12-21). For each new
  state, open one real amended bill before any read and confirm the text step keeps both added and struck marks
  (Michigan prints added words in bold, and 11 texts lost them, 2026-12-21).
- **Read a vote on the version voted on.** An amendment can add or strike the topic's text between printer's
  numbers. PA SB 224 PN 1171 and PA SB 1 PN 385 passed the House after their voter-ID text was struck, and the store
  said they carried it (#1289). Check the journal for the version and for separate votes on the topic part
  (W3-R25). A House-added part was never in the Senate-passed or as-introduced version, so its sponsors did not
  sponsor it.
  Run `python3 -I scripts/stage5/other_bill_votes.py --store data/source-store --topic <key>` too: it lists votes filed under a bill
  whose motion names another one (Missouri's HB 10 of 2023 under HB 464). Such a vote counts for nobody until the state's own history shows it.
  🔴 **A vote can belong to a namesake in the other chamber, or to a version of the bill without the topic.** Before the texts are written, run
  `python3 -I scripts/stage5/two_chambers.py --findings <findings> --days 900` and read every pair it lists: a state senator held the No of a
  House member with the same surname (Open States had linked it), and only a text reader saw it (same-sex-marriage step 17, 2026-12-31). The same
  readers found 28 people described by an enrolled text when they had voted on an earlier version that lacked half of it, and one person whose
  chamber voted on a version that did not touch the topic at all: that person is not explained by that vote.
  Indiana: `iga-pdf.ts '<bill page>/#2.COMH' <out> <session> <bill>` brings the House version; search it for the topic's words first. A member with only that
  vote is not explained (library books step 31, 2027-01-01).
  Before you write what a vote was on, run `python3 -I scripts/stage5/vote_version.py --store data/source-store --topic <key>`:
  it lists votes older than the text on file. "amended" is a different text: read the one that chamber had. "possible":
  compare the two. "earlier": these people voted only on the first text, so quote that one for them (GA SB 226, 2021). South Dakota HB 1239 (2025) passed the House as an end to legal defenses, and the Senate then
  replaced it with an appeal process (2026-12-28).
- **A bill number starts again in every called session.** TX SB 34 of 2023 exists in three sessions, and a sponsor list joined on state, year and number gave
  one bill the sponsors of the other two (library books, 2027-01-01). Match sponsors and votes on the session or on the bill's own id, and compare the
  title on file with the text before a sponsor is cited.
- **Governors: what counts as an act** (school-vouchers, 2026-12-30). A signature counts for the group the law reaches. **Read the law as signed:** a governor
  can sign a bill and strike part of it (Wyoming HB 166 of 2024: the bill reached five times the poverty level, the law one and a half; the legislature's bill data
  prints the struck words). A veto of a bill is like a No vote: explained, no answer. An announcement without an official instrument is the governor's own words, and so is a
  veto message. The verifier reads the signature line of the bill histories of Iowa, Louisiana, Utah, Nebraska, Wyoming, Texas and Idaho from an `official-records.json` with act `signed`;
  where only a news page names the governor, cite the page's own sentence (25 words or more), never a cut from our saved copy with its header lines.
- **A South Dakota signature has two days** (campaign-finance, 2026-12-30). The dataset gives the day the Senate read the governor's letter. The governor signed on
  `ActionDate2` of `sdlegislature.gov/api/Bills/ActionLog/<bill id>`; save that page for the `signed` record, the verifier reads it.
- **A bill page can list the authors of both chambers** (campaign-finance, 2026-12-30). A Minnesota page prints "Authors (5) ..." and then
  "House Authors (25) ...". The Open States copy tied a surname in the House list to a senator, and a search for the surname on the page
  found it. Look for a signature only in the list of the person's own chamber.
- 🔴 **A bill that only limits a program is not support for it** (school-vouchers, 2026-12-30). Blind readers gave Wisconsin bills with a cap
  on pupils or lower payments the answer of the program itself, and 11 opponents landed beside its supporters. Such a bill is no rung.
  Before placing, list everyone who sponsored both a limiting bill and a repeal bill.
- **A failed amendment can place people when the bill cannot** (gun policy, step 52, 2026-12-26). A bill on many
  subjects shows a direction only, but a roll call on an amendment to delete its topic part is a vote on that part.
  MN SF 4067, amendment A50: 34 senators voted to keep the assault-weapon and magazine sales ban, and 16 moved to
  that rung. For each multi-subject bill look in the journal for such amendments. Store the amendment as its own
  instrument with `against_bill: true`: a Nay on the amendment is a vote for the part.
  **It also places people on a bill with one subject** (voting-rights, 2026-12-27). A No on a photo ID bill shows only
  opposition, but a Yes on a failed amendment that rewrote its ID list placed 14 people. Do this
  before searching by name. Read the amendment against the printing its page and line numbers name (the journal says
  which, for example "house committee printing"), never the enrolled bill, whose lines differ.
- **Newly elected people: read their own sites too** (school-vouchers, 2027-01-01). One search a person missed them. BallotReady's page of a
  person lists the own sites; check the office on it (namesakes), then save the site's issue pages in one `npm run page -- save --urls` run.
- **A new local official can be a former legislator, and the old votes are in no file we hold** (late additions, 2027-01-02). A county auditor had sat in the
  Indiana House in 2009 and 2010; 36 votes counted. Indiana before 2013: the bill lists, digests and roll-call PDFs are on `archive.iga.in.gov/<year>/bills/` (open to our tools).
- **Words on a campaign site can belong to the site's template.** One sheriff's site has hidden labels ("Securing America's Borders", "West Virginia Energy") left
  from a candidate in another state. Our text copy shows them like headings. A heading that no sentence under it takes up is no evidence: look at the page's HTML.
- **Minutes behind a download button:** the address with a token expires in hours. Save the PDF's text under the lasting page address with
  `page save --manifest`, and cite that address.
- **County zoning minutes can be a list of hundreds of PDFs on `*.datapitstop.us`** (Grant County, Indiana; late additions, 2027-01-02). Searches found
  2; the county's own list held 153, with a vote and remarks on solar farms by a person who was a board member before the office. Minutes that come back
  "EMPTY" are scans: read them by machine. "UNREAD (short)" was a notice that no meeting was held, or a scan: look at each.
- **Local groups ask the candidates too**, also for coroner or assessor, and print the written answers (for example `muncieresists.org`).
- 🔴 **Write one batch at a time** (school-vouchers, 2027-01-01). Two `desk.py write --auto` runs at once: the second batch was written, and its
  verifier then refused, because the first had changed `waiting.jsonl`. Record the quotation checks before the recipe's last pass; else
  `dry-run-1.txt` counts no passages and the read-back holds the batch.
- **What counts as evidence** (Chris Andrews, 2026-12-22): the person's own words, words they signed, or an act they
  took. Never someone else's description: a reporter, a group's list, or minutes that paraphrase a speaker (the
  clerk's words). A person with only such accounts is recorded as nothing found, and the entry says so.
- **Own words, before any reader sees them** (homelessness-response, 2026-12-23). Take the reporter's words out first: one
  person's rung rested partly on a reporter's summary inside a quote, and all 13 places had to be read again. The word-for-word check
  does not catch this, because the reporter's words are on the page too. The passage must give the rung by itself: 16 seats
  were held because the quote was too short, vague or joined from pieces. Call a page a reprint only after reading
  it: three "reprints" were answers given to that site.
  Open the whole page again before you place anyone on a quote saved earlier (voting-rights, 2026-12-27): of eight people
  whose saved quotes spoke against photo ID, three accepted some photo ID elsewhere in the same speech or in a later one.
- **Prove an act with the official record.** News only locates an act or names a person. For a council, look for its
  minutes by meeting date before searching member by member, and note for each vote: own item or consent list, own
  motion or a citizens' petition. Take the final-passage roll call, not a news tally (Seattle CB 120369 in 2022:
  the news gave 7-2, an amendment vote; passage was 8-1). For a signature, pair the state's status page with a page
  that names the governor. If the official site refuses, stop there and say so in the entry.
- **Which vote is the final one.** 🔴 In Colorado a chamber votes to accept the other chamber's changes (CONCUR), then
  votes on the bill again (REPASS). REPASS is the final vote; opponents often vote Yes on CONCUR and No on REPASS
  (HB19-1177: 43-20, then 38-25). `bill_merge.py` ranks them that way since 2026-12-22. Before that, 113 Colorado
  gun-policy votes were on file as Yes for people who voted No. The two summary checks cannot catch this: they read
  the same record. For a new state, read its list of motions for a passage vote that follows a concurrence, a
  conference report or an adopted substitute.
- **Linking votes.** A concurrence motion is not an amendment vote. On a same-day failed-then-passed roll call, take
  the later one. A cross-chamber sponsor fallback needs the printed first name to agree. Skip a vote taken before
  the topic's text existed.
- **Search notes.** A note whose first place starts with `status` is read as an exit by the coding scripts: keep
  `status:` for exits only.
- **Web-search budget.** About 200 searches per turn of the orchestrating session, shared by every subagent it runs.
- **Blank classes.** Coders drift between `gate` and `wording` for people whose only records widen an accepted
  list. Name that case in the coder prompt's blank-class rule.
- **A changed reading leaves stale copies.** When a ruling, the readers or a panel changes a bill's reading, mark
  every `coder-notes.md` line and earlier answer naming the bill `SUPERSEDED` (or confirm it), and drop it from ruling
  examples, before any re-code (`bill_table.py settle --rung` lists them and refuses). A stale line blanked two people
  and a reader followed an answer older than a ruling. The other way too: before adding a ruling example, check every
  key row the ruling already names against it, on official text (2026-12-21: a new example moved two key rows).
- **Two rulings, one act.** When two active rulings could both decide one act (a permit repeal in a bill that also
  adds a ban: the two-way ruling or the permit-drop ruling), write down once which wins. Otherwise readers cite one
  and the precedent gate holds on the other (two Wisconsin bills, 2026-12-17).
- **Rulings live in the coder digest.** A runner ruling that exists only in a batch script is invisible to the next
  coder and the next topic. Add it to the digest the coders read, then to the scripts.
- **Store corrections keep finding ids.** A finding's id hashes its kind, URL, instrument, act, date and motion.
  Correct a wrong fact in the note and subjects, not the motion. A changed act changes the id: find the codes that
  cite the old one first.
- **Floor debate as evidence.** Pennsylvania's journals print floor remarks as text; Georgia keeps video only.
  Read `robots.txt` before fetching from any video host (palegis' Sliq player says `Disallow: /`).
- **Searches by name: read `robots.txt` before a script opens pages.** Read it at the bare and the `www` address; the
  stricter one counts. A site that names ClaudeBot, Claude-User, Claude-Web or anthropic-ai is a refusal (iVoterGuide is
  one). On a page about one person keep every passage: a questionnaire prints the name once, at the top.
  Newspapers count too: Yahoo News, latimes.com, lamag.com and spectrumnews1.com name Claude's agents (2026-12-27), and a rule
  read for our own agent name alone lets them through. A link can also forward to another host: read that host's file as well.
  Of a voter guide only the person's own questionnaire answers count (ruling `stage5.guide-questionnaires`), and the store
  refuses a new finding on a barred site unless a person, or a session with the runner present (section 9), saved the page.
  **BallotReady** prints lines taken from elsewhere: open the page its "Learn more" link names (robots.txt first) and cite
  that page, only when the same words stand there. No such page: a lead, not evidence.
  **A recording** (radio, podcast, video) with no transcript on its page is a lead for a person to hear, in `leads-not-coded.tsv`:
  never "nothing found". A machine transcript is never cited as it comes: first separate the voices (section 9, point 8).
  A video is not a reason to hold a person: read its captions first (`yt-dlp --skip-download --write-auto-subs`, or the
  caption track of the page's own player). Whole captions read and nothing on the topic: mark the row `nothing` and say so in
  the search record. Captions that touch the topic have gaps and name no speaker: run On the Record on the sound (section 9).
  The video site may refuse the sound: do not work around it. Most podcasts publish the same episode as a file in their own feed
  (the `enclosure` address; robots.txt first). With two guests, never guess from the words who speaks: in late additions step 64
  the answer on voter ID looked like our person's, and the voices showed that it was the other candidate's.
  On a one-page site, store the address of the section or a link that opens at the words
  (`https://site/#:~:text=First%20words`): the save tool refuses a person whose only source is a front page.
  **Import once.** A second `topic-stage5-find.ts import` of the same folder writes every search record again (the findings stay
  single). To change a note before the commit, put the people's files back with git first, then import again, and count the searches.
  A stored finding that turns out not to be evidence, or cannot be proven, moves to the person's `set_aside` list in the
  store with its reason; a merge never brings it back, except from a page a person saved. Then judge everybody whose
  result cited it again, and take its passages out of the draft: `check-explained.ts` names every row that still quotes one.
  **Words said at a hearing of Congress:** look for the official printed hearing on govinfo.gov before you store them from a profile or news
  page. It has the full question and answer. Get the full quote of a speech too: a clipped one split two blind readers, and
  four readers agreed on the full one (2020-election, 2026-12-28).
- **Look up our own votes and bills before any search** (gun-policy, 2026-12-24: 16 of 99 new finds, 8 of 23 placements).
  A script that copies a roll call to another member must compare the chamber of the vote with the member's chamber.
- **Ballotpedia words: check them before the readers.** After storing findings run `npx tsx
  scripts/stage5/check-survey-passages.ts --topic <key> --pages <saved page folders>`. It refuses campaign-site text that
  Ballotpedia only reprints. The gate does not see "fits no rung" rows, so nothing else checks those.
- **A survey page can show its answers as images and its comments as pop-ups.** Our plain text loses both. Before you file such a
  page as "no answer", read the saved html: the alt text or file name of each answer image, and the attributes that hold comments.
- **Reasoning text is voter-facing.** When a store fix changes a fact that seated reasoning repeats, search the
  codes for the phrase and fix each row with a guarded text-only migration (CA_0355, CA_0357), not a batch
  re-write, which would send the rows back to review.
- 🔴 **An old source page that is only a photo now** gets the exact note "opened, only a photo now" as its passage, and only for the
  addresses a ruling names (`PHOTO_PAGES` in `stanceGate.ts`; Chris, 2026-12-27: two addresses). The blank still needs
  `--unverifiable-blank` when nothing else on its row verifies.
- **On an own-words topic, state records still explain people.** A state bill that names the subject places nobody there, but
  one roll call explains a whole chamber. Scan the Open States bills on disk by title and summary, let two blind readers read
  each text once, look up every name in the official roll call or sponsor list, then write one act per person. On
  border-security 46 bill records and 2 signed papers explained 516 people with no search per person (2026-12-27). Two traps: a chamber can
  vote on a version without the part you quote (Mississippi SB 2114, March 10), and a Yes on "ought not to pass" is a vote
  to reject the bill (Maine). Write what the vote did, not the word Yes.
  Then look for border resolutions by their own names, not only by "asylum": step 35 missed Texas SB 4 (fourth special session,
  2023), which explained 38 people, and one letter to a governor explained 34 more (border-security step 36, 2026-12-27).
- 🔴 **A state with no `bill-table-<xx>.json` has not been searched for votes.** Before "nothing found" stands, list the states of
  the roster that have no bill table and look for the topic's main bills there, back through each person's earlier offices
  (abortion step 31, 2026-12-26: Oklahoma had no table; two corporation commissioners stood as "nothing found" with two
  Yes votes each, as senators, for a ban with only a life exception). When the bill text is closed to our tools, the
  chamber's own journal, its session summary, or a veto message that quotes the bill can carry the deciding words. Set
  `version` to `other` and say in the title where the words come from.

  A state WITH a table can lack an old session: Texas HB 2 of 2013, passed in a special session, was in no table and gave three
  people an answer (abortion step 34, 2026-12-27). Look at the first year in the table against each person's first year in office.
- **A vote stored outside the census needs its tally.** Write the tally in the note and work out the gate from it; never
  write gate `none` by default. (gun-policy step 65, 2026-12-26: 8 votes of former legislators, such as 68-0 and 92-7,
  stood as ordinary votes. No placement cited them. One explanation gave the wrong reason and was rewritten.)
- **When a bill's deciding clause points to another section of law, put that section in front of the readers.** Two readers
  called a permit repeal two-way over a new no-gun place, "a nuisance as defined in s. 289.55". That section is about tire
  dumps, and the law the bill replaced barred more places. With both sections shown, two of three new readers placed the
  bill (WI-AB-609-2025). Fix what each outcome will mean before they run, and settle the row (`settled_at`, with the
  reason in `why`).

### 4b. One-person cases (spec 2026-12-11 §6.4)

A disagreement about where ONE person sits **never stops a run**. The case goes to `<stage5>/one-person-cases.tsv`
(person ids only, never names). A **seat cause** holds the person, so the spoke stays blank: `record-script.ts plan`
and `coder-inputs.ts` leave them out of every lane and batch (listed, with causes, in `<name>-held.tsv`), and
`run_recipe.py` (pids.txt) and `write-batch.sh` (skip-ids.txt) leave them out of the write even when a code file
exists. `one_person.py held --stage5 <stage5>` prints who is held. A malformed cases or release file stops all four
tools; no file means no holds.

```bash
python3 -I scripts/stage5/one_person.py add --stage5 <stage5> --person <politician_id> --unit xx --cause <key> \
  --findings id,id --sides "<code a>|<reason a>" "<code b>|<reason b>" --from <tool>
```

- **Seat causes (they hold):** `yes-both-sides-of-middle` (added by `bill_table.py questions`), `coders-disagree`
  (coders who still disagree after the checks; add by hand) and `fresh-vs-saved-code` (a re-test whose fresh code
  disagrees with the saved one, the voting-rights rung-5 kind; add by hand). **Not a hold:**
  `summary-checkers-disagree` (added by `summary-write.ts`; the summary is withheld instead, the seat stands). Any
  other cause holds too, with a warning: use the three keys above.
- **At the end of each state, before the lessons step:** the ladder-health step (§5a), then `one_person.py group --stage5 <stage5>`. It writes
  `one-person-cases.md` (the group with the most people first; a group counts people, not rows) and, for each group of
  3 or more people with no proposal yet (id `one-person.<topic>.<cause>`), prints the `npm run rulings -- propose`
  command. Replace every `<SESSION WRITES ...>` (propose refuses one left in) and run it; it goes to Chris as a
  proposal. It never answers anything. For a group with a file it prints its state: open, active (run `recode`),
  accepted but waiting for its revision (do not re-code yet), or refused (a new proposal needs a new cause key).
- **A group of one or two people** stays held until Chris rules on it. When he asks, `group --min 1` (or `--min 2`)
  prints its propose command; it is answered and released exactly like a larger group.
- **Release** only when the group's ruling is `active`: `one_person.py recode --stage5 <stage5> --cause <key> --out
  <ids file>`. It refuses any other status. It writes the group's ids and appends each person still held for that
  cause to `<stage5>/one-person-released.tsv`, which lifts the hold; then code those people again as a round. The
  cases stay in `one-person-cases.tsv` after a release, and `recode` lists the whole group every time. A release covers
  that person's cases of that cause dated on or before it: a newer case holds them again, and a case of another seat
  cause still holds them.
- Nothing else stops a run either: a flagged bill the readers split on is a `bill-split` item, an early check over its
  bar a ladder proposal (blocks the topic), a failed control a `fault` item.

### 5. Early check (after federal and the first two or three states)

```bash
npm run topic:stage5-report --prefix backend -- --topic <key> --research <abs topic folder> --units federal,state:xx,state:yy --notes-out <abs>/stage5/notes.jsonl --out <abs>/stage5/early-check.md --early
```

Exit 3 means some codes failed their check: fix those first. Exit 5 means nothing was measured: over a third of the
people left to the readers have evidence and no code, so a share would mix a sample with a full count. Code the rest, or
say how the sample was drawn from everyone (`--random-sample "<how>"`). Then run the theme pass,
[templates/stage5-theme-prompt.md](templates/stage5-theme-prompt.md), as a fresh subagent on `notes.jsonl`,
writing `stage5/themes.json`, and run the report again with `--themes <abs>/stage5/themes.json`. Do not fill the
template by hand: write it with

```bash
npm run topic:stage5-theme-prompt --prefix backend -- --topic <key> --season draft --notes <abs>/stage5/notes.jsonl --out <abs>/stage5/theme-prompt.md
```

It fills the ladder (the question and five rungs the season serves) and exits 1, writing nothing, if any `{{…}}`
slot stays unfilled. The Mississippi theme pass (2026-11-05) ran on a hand-filled copy with `{{LADDER_TEXT}}` left
in, and grouped the notes without the ladder.

🔴 **The theme pass reads our notes, so it cannot question our own reading.** On border-security (2026-12-27) every note
already said "opposing one rule is direction only", so the early pass could not ask whether that was right. When
"doesn't fit" stays over the bar after the topic is coded, run a second pass: two blind readers on the evidence itself,
not the notes; and matched pairs, the same kind of act for and against, counted among placed people too.

🔴 **Before you propose a reading that would place more people, test it against the rung's words.** Unequal results on two
sides are not by themselves a reason. Ask: (1) does the act state what the rung says; (2) could a person on another rung
do the same act; (3) how many of the people it would place also have evidence for another rung? If (1) is no or (2) is
yes, it stays direction only. On border-security the head proposed "opposing Remain in Mexico is rung 2" for balance, and
withdrew it: the act fits rungs 1, 2 and 4, and for 17 of the 38 people it would place a reader saw support for something
stricter. Backing that policy does place, because rung 3 names waiting outside the country.

**The bar (ruled 2026-10-22):** stop when "doesn't fit" is **more than 1 in 5** of the people with any on-topic
evidence, or when **any one theme holds more than 1 in 10** of them (exit 4). Doesn't-fit cases whose only record
is a No vote (`nay-only`) or a gated vote (`gate`) are reported apart and left out of both sides of both bars: no
rung change can seat them. A large unit may be checked on a **seeded sample** (record the seed and the draw before
drawing); the rest of the unit follows once the check passes. 🛑 Over the bar, file a ladder proposal (SKILL.md
"How to ask for a ruling"): fix the rungs first (back to Stage 2, or a split), or carry on, with the split, the
themes and the cases that show why. It blocks the topic's coding and writes; searching goes on. Show the result by
level too: on library books Congress, which has no power there, gave 161 of the 164 misfits and four states gave 3 of
323. The bar itself still counts everyone.

### 5a. Ladder health after EVERY batch (Chris Andrews, 2026-12-21)

**A settled ladder is provisional.** The early check runs once, but each new state brings bills the ladder was not
tested on. After every batch (each state's codes, and each bill-table change that re-codes people: a settle, a
re-read, an answer-key alignment), run, from `backend/`:

```bash
npx tsx scripts/stage5/ladder-health.ts --profile <abs stage5>/topic-profile.json --batch <xx or table-xx-<why>> --batch-units state:xx --append --file
```

No database, no model; about 5 seconds for 5,000 people. It reads the roster, every code, every `bill-table-<xx>.json`,
the store's findings and instruments, and `one-person-cases.tsv`. It measures the whole topic so far AND the batch's
own units alone (`--batch-units`; a bad state is not diluted by the states before it), appends one dated row to
`<stage5>/ladder-health.tsv` (the trend), and writes `<stage5>/ladder-health/<date>-<batch>.md` with a `-people.tsv` that
lists **every person scanned with the verdict and the reason** (ids only).

- **a. Unplaced** — the early check's measure, unchanged (nay-only and gate apart, ruled bar 1 in 5).
- **b. Conflicts** — people whose counted Yes acts (as the record script counts them: gates, `per_vote`, a Yea against
  the bill) sit on both sides of the profile's `sides`. Never an assumed middle: gun-policy splits 3|4, voting-rights
  2|3. A pair of the two rungs next to the split is *adjacent*, any other pair *hard*. Topic rulings reconcile named
  pairs (gun-policy: the licence rule, the court-singled-out ruling, ruling D), so the report splits conflicts into
  *reconciled* (the code seated them) and *unresolved* (two-sided doesn't fit, held): the unresolved ones are the
  people a rung change might seat. Also counted: a seat on the other side from a one-sided record.
- **c. Nuance drift** — per table: null rows by the theme of their `why` (two-way, direction only, broad bill, restated,
  off-question, other; the profile's `triage.no_rung_kinds` count as off-question); and the **gap-only people**, whose
  only Yes acts are on two-way, direction-only or unthemed null rows. The report lists the null rows behind them, most
  people first: read those rows first. A misread row is the D64 kind of fault (two Mississippi rows read as restated
  law left 7 people unplaced); a real gap is a rung question.
- **d. Bars and the trend.** Ruled: unplaced over 1 in 5, a theme over 1 in 10 (with `--themes`). **Proposed for Chris
  (2026-12-21, not ruled):** topic — both-sides records over 1 in 20, unresolved over 1 in 50, gap-only people over 1 in
  20, or the gap share of Yes acts up 10 points on the first row; one batch alone (30+ people with evidence, 5+ people
  per count) — unplaced over 1 in 5, unresolved over 1 in 10, gap-only over 1 in 10.

Any bar crossed: `--file` writes `<date>-<batch>-proposal.md` (one question per bar, SKILL.md "How to ask for a
ruling"; fill each `<SESSION WRITES …>` from the cases) and a `decision` item on the waiting list. **Exit 4** = a ruled bar:
the item blocks the topic, exactly as the early check does. **Exit 5** = proposed bars only: the item blocks nothing
and coding goes on until Chris rules those bars. Exit 3 = some codes failed their check. Blind spots are printed, never
read as zero: a unit with Yes acts and no bill table (the states coded before tables) cannot show conflicts or drift.
Measured 2026-12-21: `.planning/research/ladder-health-2026-12-21/RESULTS.md`.

### 6. Full report

When every unit is coded, run the report without `--units` and without `--early`, to `stage5/report.md`, with a
fresh theme pass over all the notes, and §5a once more with `--themes` (the conflicts, the drift and the trend file
go into the recommendation). Add the plain recommendation: ship the rungs as they are, fix them (with the
cases), or split the topic. 📋 Monday step (SKILL.md), stage `5`.

### 7. Write and show (after the early check passes)

Once the early check passes, the coded people are written one **batch** at a time: one unit (federal, or one state)
per batch. Each batch is prepared as a dry run and written by `desk.py write --auto` when its check sets hold.
Voters see the result only when the draft season opens.

**First, once per topic, migration CA_0322.** It adds `inform.topic_research_outcomes` (the "we researched"
marker, kept apart from `value = 0`) and `inform.own_words_passages` (which can hold only a passage with a passed
quote check). 🛑 It needs two yeses from the runner: one for a `BEGIN … ROLLBACK` dry run, and one for the real apply.

#### The recipe, in order

The `voting-rights` state batches (2026-10-29/30: TX, WI, NC, CA, VA, AZ, MI, IN) worked out the order below. The
newest worked example is `.planning/research/s3-prep-voting-rights/stage5/write/in-01/PREVIEW.md`. Each step names
the file it leaves in the batch folder, `stage5/write/<unit>-NN/` (for example `in-01`).

🔴 **LegiScan is read from the datasets on disk, never from the live API by default** (2026-11-14: Tennessee, Kentucky
and South Carolina each hit the monthly cap at step 7 with the datasets on disk). `run_recipe.py` and
`write-batch.sh` set `LEGISCAN_DATASETS` themselves when `stage5/legiscan/ds` holds the state; step 7 prints which
was read and the newest roll call on disk. A session that is not on this Mac comes back from our storage by itself; if it cannot,
the tool stops ("no stored copy", "not brought back"): that is never "no votes" and never a reason for the live API. The live API (`"legiscan_live": true` in `recipe.json`) is for a vote
later than the datasets or a bill they do not hold; it runs inside the research share's counted gate (CA_0459), and a
refusal is a `fault` item. Step 7 also stops on any vote or
sponsorship that got no LegiScan line (`legiscan/no-line.json`): find the cause before holding the person.

| # | Step | Leaves |
|---|---|---|
| 0 | Dry run 0 | `dry-run-0.txt`, `research-stage5-0.csv` |
| 1 | Quote check | lines appended to `stage5/quote-checks.jsonl` |
| 2 | Dry run again; hand rows | `research.csv`, `hand-rows.md` |
| 3 | Bundle | `politicians.json`, `topics.json`, `season.json`, `bundle-output.txt` |
| 4 | Evidence | `evidence.csv`, `evidence-missing.json` |
| 5 | Old Season 1 sources | `fallback/` |
| 6 | Party sweep and fix | `party-sweep.jsonl`, `party-dropped.json` |
| 7 | Roll calls: official or LegiScan, cross-checked | `legiscan/` |
| 8 | Bill text | `bill-text.json` |
| 9 | Gate to 0 high | `gate-output-final.txt`, `overrides.json`, `held.txt` |
| 10 | Party check on the research text | `party-sweep-research.jsonl` |
| 11 | Audit | `audit-output.txt` |
| 12 | Verifier dry run | `verify-dry-run.txt`, `publish-report.json` |
| 13 | `PREVIEW.md`, `approve-skip.txt`; the desk's `desk-check.json` | `PREVIEW.md` |
| 14 | `auto_yes.py check batch-write`; write, queue for review, read back | `auto-yes-batch-write.json`, `stage5-write-apply.txt`, `verify-apply.txt`, `readback.txt` |
| 15 | `auto_yes.py check batch-approve`; approve the review rows | `auto-yes-batch-approve.json`, `review-apply.txt` |

Save a copy of `research.csv` and `evidence.csv` before each step that changes them (`research-pre-<step>.csv`), so
any step can be undone and the diff can be read.

**Tools.** The `topic:` scripts, `build-stance-topic-bundle.ts`, `stance-gate.ts`, `audit-chair-evidence.mjs`,
`verify-stance-research.ts` and `legiscan-evidence-lines.ts` are in `backend/scripts/`. The batch tools named below
are in `backend/scripts/stage5/`; its [README](../../../backend/scripts/stage5/README.md) lists each one with its
arguments. They take the topic, state and season as arguments, so they work for any topic. A one-off fix for a
single batch (a sentence added by hand, a page uncited because the research text says it is unused) stays in that
batch folder, with a line in its `PREVIEW.md`.

**One runner for steps 0-12.** `python3 -I scripts/stage5/run_recipe.py <batch>` runs the steps below in order from
`<batch>/recipe.json` and stops at the first check that fails or the first agent or hand step, printing the
`--from N` to resume with. It keeps the bill-text step after the last LegiScan merge (a merge after it drops the
bill-text pages: AZ, GA). The steps below stay the reference for what each one does and what to do at a stop.

**Agents in waves.** Run searchers, coders and the quote check as waves with `scripts/stage5/wave.py` in the
background (at most 8 at a time, slim by default; README "Slim agents"), so the main session wakes once per wave.
The model is per row and is never lowered: coders and every judgment step stay on Opus.

**Running them.** Run every tool from a worktree's `backend/` folder whose `.env` is linked to
`ev-accounts/backend/.env`: `ADMIN_INGEST_TOKEN=placeholder npx tsx --env-file=.env scripts/stage5/<tool>.ts`, and
`python3 -I scripts/stage5/<tool>.py`. Three zsh traps:

- Write `"${p}:state"`, never `"$p:state"`: zsh reads `$p:s` as a modifier.
- Do not `echo =====`: zsh expands a word that starts with `=` as a command path, and the command fails.
- Run each `git rev-parse` as its own call. Do not chain it with other commands.

**Held people.** A person whose row cannot pass yet (a tool gap, or a new item that needs a re-code check) is
**held**: their id goes in `held.txt`, and their rows come out of `research.csv` and `evidence.csv` (keep the full
set as `research-with-held.csv` / `evidence-with-held.csv`; `drop_held.py <batch>` does both). A coded person who is
leaving and is left out of the batch on the runner's choice goes in `moved.txt`. Leave both lists' people out
of every `topic:stage5-write` run: `write-batch.sh` passes them as `--skip-ids` (no code file is moved). Nothing is written for a
held person. They follow in a small batch of their own (`<unit>-NN-<name>`) once the gap is fixed:
`setup_batch.py <abs>/stage5 <abs>/stage5/write/<unit>-NN-<name> --level state --state XX <pid>…` (`--level federal`
for a federal one) writes its `pids.txt` and puts every other coded id in the unit in its `moved.txt`, so only those
people are written.
Three facts about such a batch (fossil-fuels, 2026-12-26). `moved.txt` is a photograph: someone coded in the unit after it was
made would walk into the batch. `write-batch.sh` names them (`OLD SKIP LIST`) and refuses to apply: add them to `moved.txt`, run again. One batch may hold people of
several states: `"unit": "state:ca,state:or"`, `"state": "US"`, `"votes": "none"` in `recipe.json`, with every other coded id of
those states in `moved.txt`. A person with no context row in this season but an answer in an earlier one must go through a batch, blank or not:
`summary-write.ts --check-db` refuses them until then.

**The desk check is a statement about this batch.** `desk-check.json` says which roll calls were compared **for this batch, this
time**. Never carry over counts from an earlier batch: compare the whole roll calls again (it takes seconds from saved pages), flip
one vote in each to see the script catch it, and write in `note` what was compared with what, and what was **not** compared (sponsorships,
a chamber, a second copy in place of the legislature's own record). Fossil-fuels, 2026-12-24: a sign-off that counted an
earlier batch's comparison was rightly refused by the session's safety check. Whole-roll sources that worked: the House Clerk's XML (by bioguide id),
California's bulk file `BILL_DETAIL_VOTE_TBL.dat` (`.planning/research/legiscan-cache/pubinfo/<session>/`), and the state journals the batch saved.

**0. Dry run 0.**

```bash
zsh scripts/stage5/write-batch.sh <abs>/stage5 <abs batch> <key> state:xx 0
```

It runs `topic:stage5-write --season draft --units state:xx --csv-out <batch>/research-stage5-0.csv` with the held
and moved people left out (`--skip-ids`), and saves its output in `dry-run-0.txt`. Later dry runs take the next number.

It reads the database only to find the draft season. It fetches each own-words passage's page again and keeps the
passage only when it is there word for word, whatever the quote check said. A page that is not HTML (a PDF) or will
not load keeps the quote check's word and is listed under **not re-checked on the page**. It prints:

- the outcome rows by type, and the passages it would store;
- **not in research.csv**: blanks whose detail fits no single codebook V6 reason. Step 2 adds those rows by hand.
- **refused**: codes that fail `checkCode` (`code`), and passages kept off the page (`passage`): no passed check,
  text changed since its check, a party label left in what voters would see (or a `shown_text` that is not a
  clean bracket edit), or a local record with none of their own words beside it. The
  person's outcome row is still written for a refused passage.

It also writes `research.csv` for the seats and blanks. Fix every refused code before going on.

`build_evidence.py` (step 4) rebuilds from the `research-pre-evidence.csv` it saved on its first run. A later dry run
copied over `research.csv` makes it stop and ask: `--from-research` (rebuild from the new file) or `--from-pre`.
Pass the choice through the recipe (`run_recipe.py <batch> --from 4 --evidence-from pre|research`): a step run by hand
is not in `recipe-log.json`, and the write check refuses the batch (Texas, 2026-12-26).

**1. Quote check.** Run [templates/stage5-quote-check-prompt.md](templates/stage5-quote-check-prompt.md) as a
**separate** agent: never the searcher or the coder. Use one subagent per batch of about 20 findings. Check every
finding that a `doesnt-fit` code cites and that is own words or a local record. The agent fetches each page fresh
and writes one line per finding to a batch file (`qc/qc-1.jsonl`). Validate it with `readQuoteChecks`
(`backend/scripts/lib/stage5QuoteCheck.ts`) before you append it to `stage5/quote-checks.jsonl`. A passage
**passes** only when:

- it is on the page word for word (only whitespace, quote marks and long dashes may differ);
- it is the person's own words (codebook V1; a small named group's joint statement counts, RULINGS.md "A small
  group's joint statement is each signer's own words");
- it is on the topic (a "would have voted" line that names nothing on the question is not, RULINGS.md "A 'would
  have voted' statement is off topic");
- a party is not its point (it does not call on voters to back or oppose a party);
- for a local record, the plain-words note voters see is a fair summary of the act.

A passage that only mentions a party passes with each party label bracketed out: the check writes `shown_text`, the
passage with each label replaced by a word from the fixed list ("[…]", "[some lawmakers]", "[some officials]",
"[some voters]", "[some states]", "[others]"). The exact words stay stored; voters see `shown_text`, with the source
link under it. The writer refuses a `shown_text` that changes anything but party labels (`bracketEditProblem`,
`backend/src/lib/partyLabels.ts`) or still has a label (RULINGS.md "Party labels never reach a reader").
Each check also records the sha256 of the exact text voters will see (`shown_text` when there is one), so text
edited later has no check.
Run the check again every time you write a batch. The newest check for a finding wins, and a check made before
the code was made never counts. Each line's `at` is an ISO timestamp with a time zone.
🔴 A script that builds code files stamps `coded_at` with the clock, never with a typed-in time: a time later in the day made
a passed check look older than the code, and the quote was left off the page (healthcare step 25). `checkCode` refuses a future time.
🔴 When a saved page prints a surname only and the chamber has two members of that name, find a page of the same site that prints
both: the one without an initial is then known (Florida, "Robinson" and "Robinson, W."). A dataset's link is not proof.

**2. Dry run again; hand rows.** Run the dry run again (`research-stage5-1.csv`) so the passed checks count, and
copy it to `research.csv`. The writer maps each blank to a V6 reason by the ruling in RULINGS.md "Mapping a blank to a
V6 reason": gated and off-question blanks, and blanks whose code says `shows_side: false`, → `no-evidence`; blanks
whose code says `shows_side: true` (or carries the `direction-only` tag) → `direction-only`. A blank it still lists
under **not in research.csv** is a code written before `shows_side` existed: decide it by the same ruling, write it,
with its reason, in `hand-rows.md`, put the ids and reasons in `hand-rows.json`, and run `add_hand_rows.py <batch>
<abs>/stage5 <findings dir> --topic <key>`.

**3. Bundle.** Build the research-stances bundle for the coded people of this batch only:

```bash
cd backend && args=(); while read p; do args+=(--politician "${p}:state"); done < <batch>/pids.txt
ADMIN_INGEST_TOKEN=placeholder npx tsx --env-file=.env scripts/build-stance-topic-bundle.ts --dir <batch> --season draft "${args[@]}"
```

`pids.txt` holds the roster ids at this level and state that have a code file. Use `"${p}:federal"` for a federal
batch.

**4. Evidence.** `stance-gate` needs an `evidence.csv`, and Stage 5 has no other step that builds one.

```bash
python3 -I scripts/stage5/build_evidence.py <batch> <abs>/stage5/roster.tsv <abs>/backend/data/source-store/findings --fetch --level state --state XX
```

A page the live site refuses (a 403, a challenge page) is read from its archive.org snapshot through the verifier's
own reader (`archive-pages.ts`), as the verifier does, so it is not listed as unread when the verifier can read it
(wi-01 held David Crowley over two wispolitics.com pages that verified this way, 2026-11-10). A row keeps at most 20 sources (8 at federal level). When a federal seat rests on more cited acts than that, pass
`--max-urls 20` (gun-policy `federal-01` lost cited acts at 8). congress.gov pages are read through the verifier's own
api.congress.gov reader (`congress-pages.ts`, `CONGRESS_GOV_API_KEY` in `backend/.env`); a plain fetch gets a bot
check. Delete a congress.gov page an older run cached before running again.

It rewrites `research.csv` (sources from the cited findings) and writes `evidence.csv` (snippets cut from each
fetched page, party labels skipped). Every page it could not read goes in `evidence-missing.json`. Read that list
by host. A state legislature site that answers with a "please enable JavaScript" page or a bot check will fail the
verifier too: its votes and sponsorships need step 7, and its bill text needs step 8. PDF sources: run
`pdf_pages.py <batch>` (it uses `pdftotext`; a raw PDF must never become a snippet).

🔴 **A website menu is never a passage** (DE-256, 2026-12-26: 1,008 draft passages were a page's title and menu, because
the tool cut around the first place the page prints the name). Nor is a footer, a guide's header or a contact list. The tools now take the first place that is real text, and
`accumulateEvidence` refuses to publish a menu (`backend/src/lib/menuText.ts`). When only a menu names the person, the run
prints the page: the menu still ties the page to them for the verifier, but voters would see no passage, so check that the
quote itself verifies, or approve the row with `--hand-quote` (section 9).

**5. Old Season 1 sources.** Do this now, not at the end. A blank that would replace an answer voters see in an
earlier season must show that the old answer's sources were examined (`checkBlankExaminedFallback`). Reading them
early finds a new on-topic item while the person can still be re-coded, before the gate work is spent on them.

1. Run `stance-gate.ts --dir <batch>` and a verifier dry run (step 12) once, to get `publish-report.json`. Gate
   findings are expected at this point.
2. `s1-sources.ts --topic <key> <batch>` lists, for every blank over a shown answer, the sources of that answer
   (`fallback/fallback-required.json`).
3. Drop OnTheIssues and Wikipedia (RULINGS.md "OnTheIssues and Wikipedia are never sources"). Load the rest
   through the verifier's own fetch steps (`fallback-fetch.ts <batch>/fallback`, reading `fallback/urls.txt`), so a page the verifier cannot load is known now.
4. One agent reads the loaded pages for the question (`fallback-read.json/.md`). Check its "nothing on topic"
   answers yourself.
   An index page (a list of news releases, a campaign home page) shows only headlines. Open the item a headline on the
   question points to, after robots.txt, before you write "nothing on topic". Two of three voting-rights people whose
   blank was already written and checked went to a rung this way (2026-12-24: a court brief behind a release list, and
   the accomplishments page behind a campaign home page).
5. A page with a **new** on-topic item: hold the person (`held.txt`) for a re-code check. Otherwise list each loaded
   page on the blank as examined, with a party-free snippet: `add_fallback.py <batch> --topic <key> --gloss "<what the
   question asks>" --hold "<Name>"…`.
6. A blank whose old answer rests only on OnTheIssues or Wikipedia is written as an outcome row with no source and
   no review row (as `nc-01-stein`).

**6. Party sweep and fix.**

```bash
npx tsx scripts/stage5/party-sweep.ts <batch>/evidence.csv > <batch>/party-sweep.jsonl
```

It lists every snippet that names a party (`namesParty`, plus roll-call party letters: "CLANCY D N", "(R)",
"R-Dist", "(D-Bloomington)"). A snippet is never edited inside: cut it before the label when the person and the act
are still in what is left, or drop it. A page left with no snippet comes off the row's sources
(`party_fix.py <batch>`; list cuts in `party-cuts.json`; log in `party-dropped.json`). The sweep must end at 0. A party word inside a
source's **web address** is fine (RULINGS.md "A party word in a source address is fine").

**7. Roll calls: official or LegiScan, cross-checked.** For every vote and sponsorship a seat rests on, check the
official page the verifier will read. Use it when it loads, names the person in a way the verifier can match, and
prints no party by the names. Otherwise cite a LegiScan line instead. The legislature sites met so far:

| State | Official page | What was done |
|---|---|---|
| WI | Assembly roll calls print a party letter by each name | LegiScan lines |
| NC | roll calls print party headings and surnames only | LegiScan lines, matched by bill, date and motion |
| AZ | the vote API prints `"Party":"R"` by each name (the sweep misses it) | LegiScan lines. To compare a House vote with an official record: the House Journal of each year, a PDF at `azhouse.gov/HouseJournals/<year> House Journal.pdf`, open to bots (2026-12-24); the Senate Journal likewise at `azsenate.gov/SenateJournals/<year> Senate Journal.pdf` (2026-12-27); `apps.azleg.gov` bars them. The Senate Journal of a running year comes out late: its address then answers HTTP 200 with the home page (2026: not out on 2026-12-30). Bills: a floor amendment can replace the whole text ("strike everything"). The filed text then says nothing about the sponsors' view, the first chamber's vote may be on another subject, and `--version engrossed` gives the second chamber's text; ask for the first chamber's by name (`--version hb2095h`, `sb1332s`). The filed text prints the introducers (`www.azleg.gov/legtext/<leg>/<session>/bills/<bill>p.htm`, open to bots). When the journals are cited, `official_host` in `recipe.json` must name `www.azhouse.gov,www.azsenate.gov` as well, or the votes cited there are not looked up at all (`official-lines.ts` now stops there) |
| KS | the bill page gives tallies without names | the permanent journal of the year, one PDF a chamber, linked from `kslegislature.gov/b2023_24/house/journals-calendars/`: surnames, explanations of vote with their signers, and the full text of floor amendments (2026-12-27) |
| GA | a plain fetch gets an empty page | open the bill page in a browser and click "Senate Vote #…": surname, district and vote, no party. Find the page with the search form's document number (2026-12-27) |
| NJ | the bill page is an app: a plain fetch gets no vote, and its data service answers for the newest session only | the legislature's own vote files, `pub.njleg.state.nj.us/votes/S<year>.zip` (Senate) and `A<year>.zip` (Assembly): one line a member with full name, day, motion and Y/N, no party. Save the .txt and cite the zip through `official-records.json`; members and districts are in `ROSTER.TXT` of `pub.njleg.state.nj.us/leg-databases/<session>data/DB<session>_TEXT.zip` (it prints a party: never copy that column; drop whoever came after the vote). `BILLHIST.TXT` and `BILLWP.TXT` there show which version was voted on (2027-01-01) |
| TN | robots.txt bars our tools on `capitol.tn.gov` and `wapp.capitol.tn.gov` | none found: leave the vote out |
| MI | journal snippets mis-decoded, or cut from the attendance list | LegiScan lines |
| IN | iga.in.gov is a JavaScript app to a plain fetch; the official MyIGA API reads it (2026-11-02) | official roll-call lines (`iga-votes.ts`, below); LegiScan as before when `IGA_API_KEY` is unset |
| MA | House roll-call PDFs print a vote mark and a surname only (an initial where two share it); LegiScan has no record of some House roll calls | official roll-call lines (`ma-rollcall-votes.ts`, below). With `votes: ma`, sponsor lines are not looked up: when the gate says a co-sponsored bill page has no snippet, cite the same bill's official PDF (`/Bills/<court>/<bill>.pdf`), whose sponsor table names the person (2026-12-23) |
| TX | robots-blocked bill pages | LegiScan lane (PR #1218) |
| NV, AK | `leg.state.nv.us` with `archive.leg.state.nv.us`, and `akleg.gov`, bar Claude by name in robots.txt | 🔴 no `curl`, script or browser either, also not to look up a vote number: the verifier refuses them (`robots_disallowed`), and on 2026-12-31 a session had already sent about 300 plain requests before it ran the verifier. Use a page saved earlier or opened by a person, through `official-records.json`; look for it in every topic's folders (`find .planning/research -name "*NV-<bill>*"`): the vote page of NV AB 416 (2025) was there, opened for another run; votes in the data on file tell you which page to ask for. Without a page, hold the placement, put a reason in `no-result-reasons.tsv` and list the page |
| UT | roll-call pages barred by robots.txt since 2026-11-23 | LegiScan copies on disk for 2025 and 2026; the official journals for earlier years, through `official-records.json` (`official-lines.ts`, tools README) |
| OH | the vote pages print a party letter by each name; the legislature's API lists member ids only | LegiScan lines (`state_legiscan.py … --session-start odd` for sponsor pages); HB 458's 2022-12-14 House vote is not in LegiScan |
| NE | the site's search form refuses tools; the PDFs do not | the session journal (`FloorDocs/<legislature>/PDF/Journal/r<1 or 2>journal.pdf`) for roll calls, the floor debate transcripts (`…/PDF/Transcripts/FloorDebate/r2day54.pdf`) for a senator's own words (2026-12-27). A vote to end debate is no vote on the bill |
| GU | the passed-bill PDFs on `archives.guamlegislature.gov` hold the signed voting sheet as a scanned page | read the page as an image; the checker cannot, so the approval names the person (2026-12-27). The other Guam hosts bar our tools |
| MT | the bill pages have a bot check; the House journals on `archive.legmt.gov` are open | the journal, which prints the speaker as "Mr. Speaker": cite the first day's journal, which names who was elected (2026-12-27) |
| US | House: the Clerk XML prints a party by each name; Senate: senate.gov blocks a fresh fetch | House: Clerk XML lines; Senate: LegiScan lines (`federal-votes.ts`, below) |

Steps:

1. Map each official roll call to the LegiScan roll call of the same bill, chamber and counts
   (`legiscan-rollcalls.ts <ST> <vote-pages.json> <out.json>`), and record each match in `legiscan/rollcall-map.json`.
   Then `legiscan_pairs.py <batch> <findings dir> --topic <key> --state XX --host <official host> --rollcalls
   <batch>/legiscan/rollcall-map.json` writes `legiscan/pairs.csv` (IN also needs `--bill-pad 4`: LegiScan prints
   SB0010).
   **When the findings print no roll-call number** (TX, VA, PA in gun-policy), use `state_legiscan.py` instead: it
   matches each vote by bill, chamber, date and tally. `state_legiscan.py plan <batch> <findings dir> --state XX
   --host <host>[,<host>]` writes `legiscan/vote-pages.json`; `legiscan-rollcalls.ts XX <batch>/legiscan/vote-pages.json
   <batch>/legiscan/rollcall-hits.json` looks them up; `state_legiscan.py pairs … --topic <key>` keeps only a single
   roll call on the finding's date with its tally (a same-day tie broken on the motion text) and writes
   `legiscan/pairs.csv`, `needs.json` and `rollcall-map.json`. Everything else goes to `legiscan/unmapped.json`: hold
   that person; do not guess.
2. `npx tsx --env-file=.env scripts/legiscan-evidence-lines.ts --in <batch>/legiscan/pairs.csv --out <batch>/legiscan/legiscan-evidence.csv`.
   A pair with no line is reported: usually a name LegiScan prints another way. Hold that person; do not guess.
3. Merge (`legiscan_merge.py <batch> --host <official host>`): cite the LegiScan URL; take an unreadable official page off the row
   only when every act of the person on it now has a line; and cross-check each vote line against the act in the
   finding (`legiscan/crosscheck.json`). 🔴 It must show **0 disagree**. A row that needs more source columns than
   the file has gets them (no padding step needed). LegiScan's totals can differ from the
   official tally by one (IN SB 10 House vote: official 66-26, LegiScan 66-25); what must agree is each person's
   own vote.

4. **Check who cast each vote**, for blanks as well as seats: `member_votes.py --topic <key> --state XX --roster <roster.tsv>
   --findings <dir> --member-ids <tsv> --datasets <legiscan-cache/datasets>`. The merge above reads only the votes a row
   cites. An Open States file for an older session can name a member's successor of the same surname: Virginia's 2020
   votes of Ronnie Campbell were filed under Ellen Campbell (now McLaughlin), who first sat in 2023 (fossil-fuels va-01).
   Run it before the state is coded. Exit 1: take the votes off that person, in the finding and in the instrument, and
   code the person again; with nothing left, the person is "not searched yet", never "nothing found". Sessions with no
   real LegiScan copy are listed as not checked: compare those with the official member list of that session.
   **Then check that each stored vote is the right roll call of its day:** `same_day_votes.py --store <source-store dir>
   --datasets <LegiScan datasets dir>`. A dataset can give the previous question, an amendment and passage one label. For each
   vote it lists, open the official page or journal and store passage. MO HB 194 and GA SB 98 were stored wrong (2026-12-24).
   Read its NOT COMPARED line too: it reads only votes whose note says "LegiScan roll call", so a topic whose notes
   say something else gets a clean answer about nothing (2026-12-26).

Every LegiScan call counts against the monthly cap (`LEGISCAN_API_KEY`). The lines print no party.

**Indiana: the official roll calls instead** (with `IGA_API_KEY` in `backend/.env`). One command replaces steps 1-3:
`npx tsx --env-file=.env scripts/stage5/iga-votes.ts <batch> <findings dir> --topic <key>`. It finds each vote's
official roll-call PDF through the MyIGA API, cuts the person's line from it
("Indiana House roll call 340 (2025), SB 10 - Culp - 3rd Reading: Culp voted Yea."), cites the PDF, uncites a
covered bill page, and cross-checks every line against the finding (`iga/crosscheck.json`, 🔴 **0 disagree**).
A vote with no line is listed in `iga/unmapped.json`: hold that person; do not guess. A finding that prints no
roll-call number is matched by chamber and tally to the bill's one roll call (exact first, else within one vote on
each count, as LegiScan's tallies can be; never two candidates), and a floor vote on a conference committee report
is a floor vote, not a committee vote (`igaVotesPlan.ts`, 2026-11-04). Replayed on `in-01`: the
same 101 votes as the LegiScan lines, plus Alting and Prescott, whom LegiScan could not match. Bill pages,
legislator pages and every other iga.in.gov PDF read through the same API in step 4 (`build_evidence.py`,
`pdf_pages.py`), and the verifier reads them the same way (`src/lib/adapters/igaAdapter.ts`).

**Massachusetts House: the official roll-call PDFs instead.** One command replaces steps 1-3:
`npx tsx --env-file=.env scripts/stage5/ma-rollcall-votes.ts <batch> <findings dir> --topic <key>`. Each House
vote finding is matched to its store instrument's House vote; the instrument's `urls` give the PDF
(malegislature.gov/RollCall/<GC>/HouseRollCall<n>.pdf). The tool cuts the person's line from the PDF
("Massachusetts House roll call 135 (193rd General Court), H.4885 - On acceptance of the report: Kilcoyne voted
Yea."), cites the PDF, uncites a covered bill page, and cross-checks every line against the finding
(`ma-rollcall/crosscheck.json`, 🔴 **0 disagree**). The label must fit the surname, and the first initial when
printed; a bare surname two members share gives no line. "Mr. Speaker" never matches anyone, so the Speaker's
vote needs another source. Votes with no line go to `ma-rollcall/unmapped.json`: hold that person, do not
guess. The verifier reads the PDF the same way (`src/lib/adapters/maLegislatureAdapter.ts`). Replayed on the
44 `ma-01` members held for this (2026-11-04): 56 lines, 0 disagree, all 44 verified.

**Federal: the roll-call table instead.** One command for the House, two more for the Senate:

```bash
npx tsx --env-file=.env scripts/stage5/federal-votes.ts <batch> <findings dir> --topic <key>
npx tsx --env-file=.env scripts/legiscan-evidence-lines.ts --in <batch>/legiscan/pairs.csv --out <batch>/legiscan/legiscan-evidence.csv
python3 -I scripts/stage5/legiscan_merge.py <batch> --host <official host>
```

`federal-votes.ts` pairs each seated vote with its roll call in `essentials.legislative_votes` (read only), finds
the person on it by politician id, and cross-checks the table position against the finding. House: it fetches the
Clerk XML once per roll call, cuts the person's line by bioguide id, with no party
("House roll call 102 (2025), H R 22, On Passage: Fedorchak (ND) voted Yea."), cites the XML, and uncites a covered
page. Senate (115th Congress on): it writes `legiscan/pairs.csv` and `legiscan/needs.json` for the two commands
after it; skip them when it prints no Senate pairs. 🔴 `federal/crosscheck.json` and `legiscan/crosscheck.json` must
both show **0 disagree**. A vote with no line is listed in `federal/unmapped.json` (Senate: `legiscan/unmapped.json`):
hold that person; do not guess. A House roll call the table gives no roll number has no Clerk XML: when its table
id is a LegiScan id it takes the Senate's LegiScan lane (pair, lines, merge); otherwise it is held. A Senate seat whose act is abstain ("present") shows up as a `DISAGREE` line
(LegiScan NV is stored as `not_voting`) and stops the run; hold that person by hand. A page it prints as `WARN` stays cited on purpose (a House vote or other snippet
on it has no line). Replayed on `federal-01` (2026-11-03): 97 of the 98 House lines again, 0 disagree; the 98th is
held, because that person's politician record has no bioguide id (held, never matched by surname).

**A former member the table does not list** (fossil fuels, 2026-12-27): the House Clerk's XML names every voter by bioguide id, so the
tool proves the vote from the XML alone when exactly one roll number is known (table, motion or a cited Clerk page) and the XML's
date and totals equal the filed vote. It prints `clerk only N`. Anything short of that stays in `unmapped.json`; never empty that file by hand.

**8. Bill text.** When the reasoning quotes a bill's words and the cited page cannot be read, the gate cannot find
the quote. Run the gate once (step 9) to list those quotes, then:

```bash
python3 -I scripts/stage5/bill_text_auto.py <batch> <abs>/backend/data/source-store/findings --topic <key> --saved-root <abs>/.planning/research [--gate <gate output>]
```

For each high `quote-not-in-snippet` finding in the gate output (`gate-output.txt`, or the file `--gate` names) it
looks for the quoted words in the bills the person's own findings name: first the store's operative text (verbatim
from the act; its quote blocks, then the whole text), then the act's saved copy (`provenance.saved_copy`, sha256
checked). It cites that bill's text URL with a passage of whole sentences, 25 words or more, that holds the
quote. `bill-text.json` lists every quote it placed and every quote it could not. A quote it could not place is
usually the coder's own words in quote marks (trim them, step 9) or a bill the store does not hold (add it with
`add_bill_text.py`, by hand, with the text `bill-text -- get` writes). On in-01 it placed the same 290 of 310 quotes the hand step did, leaving the same 20
high findings. A bill names no voter, so the verifier does not count it as a source for the person; it only meets
the gate's quote check.

**9. Gate to 0 high.**

```bash
npx tsx scripts/stance-gate.ts --dir <batch>
```

Work every high finding down to 0. Two tools, and they are not the same:

- **Trim** (`overrides.json`, applied by `apply_overrides.py <batch>`): an edit to the **research text
  only**, never to a stance or a value. Use it for a side-list bill the seat does not rest on and with no readable
  page (drop its number), quote marks the coder put round its own words, or a quote that the page splits at a
  comma. Each entry records the old words, the new words and why. 🔴 The code file still says the old words; say
  so in the preview.
- **Hold** (`held.txt`): a finding that only new evidence or a code change could clear.

Tools for the common cases, each writing trims to `overrides.json` (or, for the first three, sources and snippets),
never a stance: `cite_named.py` (a bill the text names: cite the person's own record on it, or list it for a trim),
`quote_snippets.py` (a quote a cached cited page prints: add that snippet), `uncite.py` (`uncite.json`: take a page
off a row), `respell_ids.py` (store ids in the text → bill numbers), `unquote.py` (quote marks off act words no
readable page prints; own words are listed, never touched), `quote_fix.py` (a coder-edited bill quote → the act's
exact pieces). When several of them feed one `overrides.json`, apply it with `apply_overrides.py <batch>
--skip-changed`: a trim whose words an earlier trim already changed is skipped and listed instead of stopping the
run. Read that list.

**A suit, a signed letter or a signed law must be named by its number** (`record-no-instrument`), and the number must stand in a stored
passage. A federal suit: `No. 2:21-cv-00778`, from the first page of the ruling, plus the passage that lists the states. A signed
law: the bill page that says "Signed by Governor" (New York: `S. 8357`). An attorney general's own notice often names the Act they sued under. Never cite a
number you only saw in a search result. A quote that ends with your own full stop is not on the page: put the full stop outside the quote marks. (`unquote.py` moves it out since 2026-12-31; make the same change in the code file. After step 9, look for exact words that lost their marks: a recorded trim passes the check that compares texts with codes.)
A court ruling often lists only the states ("the Plaintiff States"), so the verifier finds no name on it (`verified=0`). Cite the **filed complaint** too:
its first page prints "by and through its Attorney General, <name>". For votes of a former House member the store has no instrument for, cite the Clerk's XML
with the line `houseRollCallLineFor` (`src/lib/rollCallEvidence.ts`) builds by bioguide id. A Federal Register page can load as a 1,000-character stub: cite the
govinfo copy (`govinfo.gov/content/pkg/FR-<date>/html/<doc>.htm`), which prints the signature. (fossil-fuels step 17, 2026-12-27)
The gate also reads a presidential order (`Executive Order 14008`), an offshore leasing docket (`BOEM-2025-0483`) and `89 Fed. Reg. 38712`: name
the one the paper prints. A letter that prints no number, law or docket is written as `statement` and waits with the own-words seats, even when the
code counts it as an act. Do not name another act only to pass. (fossil-fuels step 30, 2026-12-27)
Cases heard together share one heading ("Nos. 14-556, 14-562 In the Supreme Court"): write one of them as "No. 14-556, U.S. Supreme Court" and cite the
heading. The number of an appeals court is not read, so such a brief is `statement`.
**A signed PDF: take every passage from the text the verifier reads** (`extractPdfText` in `src/lib/pdfText.ts`), and put that text in `<batch>/pages/<sha1 of the
address>.txt` before step 4. `pdftotext` reads a list of signers in another order, so the names around a signer differ and 58 of 63 signers came back
`verified=0`. Cite three passages: the case number, what the paper asks, and the signer's name in the list. (same-sex-marriage step 39, 2026-12-30)

**List every office a person held before you call a record complete.** Votes and sponsorships are found by script; the acts of a cabinet secretary, an agency
head or a mayor are not. A former Interior Secretary was first coded on House votes alone, and a public land order they signed was found only because a
lawsuit named them. **Print the bill's own words in a reader's pack**: a vote with only a title split two readers (5 and none); with the clauses, both said 5.

Medium `statement-needs-review` findings are expected for own-words seats: they go to review. A seat placed on own
words alone is `statement` evidence, so it keeps the `statement-evidence` hold until the topic's blind check passes
(section 8 below).

**A seat placed on own words cites own words only.** In its code, put only the own-words findings in `finding_ids` and only
what they say in `reasoning`. One vote among them turns the row into `record`, and the gate then refuses it with
`record-no-instrument` (abortion step 28: 28 of 37 rows). The votes belong in the explanation, whose `people.json`
lists them, with the reason they weigh less.

**10. Party check on the research text.** `party-sweep.ts --research <batch>/research.csv` sweeps the reasoning of
every row. Also `grep -ciE 'republican|democrat|\bGOP\b' research.csv`. Both must be 0, except party words inside
web addresses.

**11. Audit.**

```bash
node scripts/audit-chair-evidence.mjs --csv <batch>/research.csv
```

It lists blank rows too (it does not read blanks), so count the flags on seated rows. A seat on a record must not
fail. An own-words seat that names no bill is flagged; that is expected, and it goes to review.

**12. Verifier dry run.**

```bash
ADMIN_INGEST_TOKEN=placeholder npx tsx --env-file=.env scripts/verify-stance-research.ts --dir <batch> --season draft --threshold 1 --batch-id <batch>
```

Read the counts (review, unchanged, re-research, refresh) and `publish-report.json`. Every seat needs at least one verified
source, and the page its rung rests on must be verified: another page passing is not enough (`rung-page-unverified`; the
write leaves `rung-carriers.json` in the batch folder for this). After you read that page yourself, pass
`--rung-page-checked "<Full Name>"`; the row then says so. A row held for that reason is written but gets **no** review row; `desk.py write`
then stops and names the person: run the verifier's `--apply` again with the flag, and the read-back again.
The script asks for every cited page itself, in this rehearsal too. When the pages were opened by hand and may not be
opened again, add `--no-page-requests` here and to the same command in the write (`desk.py write` passes it when `recipe.json` has `"no_page_requests": true`); the output says how many it left alone.
Step 5 of the recipe runs the same rehearsal: put `"no_page_requests": true` in `recipe.json` **before the first run** of such a batch.
With that switch the check on old sources cannot tell a dead page from a page it did not ask for, so a blank must name every page of the old
answer. When such a page is the opened page under another address, copy the opened page into `fallback/pages` under the old address and give the person
to `add_fallback.py --seen`; the blank then waits for `approve-batch.ts --unverifiable-blank` by name (school-vouchers step 25, Maine: 24 blanks).
Maine prints "SURNAME of Town": set `place` on the roster entries of members who share a surname (`officialRecordEvidence.ts`).

**Refresh (2026-12-01).** A person whose value the draft season already holds (after a re-code that kept the seat or
the blank) is `refresh`, not `unchanged`, when the stored reasoning, sources or evidence differ from this batch's. The
runner: "we should allow rewrites of evidence or summaries even if the stance itself did not change". `--apply`
rewrites the context row's reasoning and sources and makes its evidence match the new verified snippets, but keeps hand-checked quotes
and words a repair script stored (step 16); 🔴 it never writes the value. Read `refresh-preview.md` (old and new reasoning, per person) and put the refresh count in the
preview. A refresh is **not** queued for review: the value a person approved stands, and this batch's write covers the
new wording. It is left alone (`unchanged`, with the reason) for a row that holds a written position summary
(`summary-written`; section 7b owns it) and for a pair with a pending review row (`pending-review`). A blank with no
stored row stays `unchanged`: a refresh never creates a row. The old content goes to `refresh-undo-<batch>.jsonl`
before the write. Worked example: `s3-prep-gun-policy/stage5/write/mn-03-stale/refresh-dry-run/`. A blank whose old answer has no verified source is queued but cannot be approved: name those in the
preview. A host whose certificate chain is incomplete needs `NODE_EXTRA_CA_CERTS` (Ohio,
`write/federal-merrin/`).

**13. `PREVIEW.md`.** One page: scope (roster count, coded, out of scope, leaving, held and
why); what it would write (outcomes by type, passages, seats by rung and what they rest on, hand rows); the quote
check; evidence (missing pages by host, party sweep, roll calls and the cross-check, bill text, trims); gate, audit
and verifier counts; old Season 1 sources; and the exact commands the desk will run. Write `approve-skip.txt` (step 15).

**14. Write, queue for review, read back.** `desk.py write --auto` runs these, after `auto_yes.py check batch-write`
holds (each condition is in its docstring; exit 4 = a `batch-held` item, nothing written):

1. Run `topic:stage5-write` with `--apply` and without `--csv-out`, with held and moved people left out
   (`write-batch.sh <abs>/stage5 <abs batch> <key> state:xx apply`). It writes the outcomes and passages in one transaction. Exit 3 with "WROTE" is fine. It
   refuses to run while any code is refused: fix those codes and dry-run again first, or an earlier write for
   those people would stay live. It also refuses a code whose rung differs from the bill table, or from a later reading
   of the bill that all readers agreed on: settle the bill, then re-code. A difference a ruling explains goes in
   `<stage5>/rung-check-ok.tsv` (`<bill or person id><TAB><reason>`). Running it again for the same people replaces their outcome and their passages.
   It refuses any season but the draft one.
2. `verify-stance-research.ts` with the step 12 flags plus `--apply --editor-id <the automatic writer's id>
   --auto <log>` (`desk.py write` passes them; `--yes "<words>"` only on a write Chris makes himself). It queues every row for review (review-all), and rewrites each `refresh` row in
   place (step 12), with its undo file.
3. Read back (`readback.ts --topic <key> <batch>/pids-write.txt --batch-id <batch>`): outcomes by type, passages, and review rows by status must
   match the preview.
4. `desk.py write` adds the counts to `PREVIEW.md` under "WRITTEN".

**15. Approve the review rows.** After `auto_yes.py check batch-approve` holds, `approve-batch.ts <editor id> <batch>
--auto <log> [--skip "Name"]…` resolves the pending rows, then a read-back. `approve-skip.txt` names every own-words
seat (one full name per line) while the topic's blind check (section 8) has not passed; the check fails without it.
🔴 At a level where the topic has no lever, a seat that rests on a sponsored bill is an own-words seat too, but the write
labels it `record`. List those levels in topic-profile.json `own_words_levels` (e.g. `["federal"]`) before the first
write, or the check does not see them.
A row it leaves pending (skipped, sent back, refused, no verified source) is a `row-held` item.
🔴 Before the write, read the `RE-RESEARCH` count of `verify-dry-run.txt`: it must be 0, or each row on it must have a reason. The write
check passes with such rows, and once the others are approved the check set cannot approve them (Kansas, 2026-12-30: 6 of 29). When the
cause is a sponsor list whose saved words do not match the page as the checker reads it (`span_too_short`), save the list as a `sponsor` record in
`official-records.json` and run again from step 7.
A row skipped for a blind check stays pending after a later batch answers the person, and somebody could approve its old value.
`approve-batch.ts` refuses such a row (`OLDER_ROW`) since 2026-12-31: three people had got their old rung back that way.
After the write that ends such a hold, run `close-answered-reviews.ts --topic <key> --stage5 <abs>/stage5` (a dry run; `--apply`
closes): it closes a row only when the draft holds a newer approved answer equal to the code file, and prints why it keeps the
others. Each person it keeps, and each `MISSING ... seated: no answer row` of step 16, needs a result or a reason on file: one
person had been left off the hand-made list of those who waited (fossil-fuels step 44, 35 rows closed).
A **blank** left pending `below-threshold` because its older sources are only Wikipedia, OnTheIssues or a page that refuses us needs
a second run without `--auto`: `--topic <key> --unverifiable-blank "<name>"`, on the runner's yes for blanks. Log it in the TRAIL and close its `row-held` items.

**16. Check that everyone is explained.** `npx tsx --env-file=.env scripts/stage5/check-explained.ts --topic <key>`. It also
names a placed person with no stored quote. Run it again after any repair that removes stored passages.
`WORDS NOT STORED` (not a fault, exit code unchanged) names a person placed on their own words whose stored quotes hold none of the words the
explanation quotes: the page prints the name far from the words, so the run stored the header or footer that ties the page to them (19 of 53
people on education-library-books, 2026-12-27). Replace those rows with the exact words from the cited page, in one transaction on the draft season.
Do it with `draft-quotes.ts --topic <key> --dir <dir>` (README), not with a script of your own or an older topic's copy: it rehearses, writes an undo
file, keeps every cited page a quote, and stops when its before-and-after comparison is empty. A copied script had compared nothing and passed (healthcare,
2027-01-01). It also compares addresses without "www." and the last slash: compared letter by letter, two cited pages had looked uncited.
🔴 The cause is the verifier's name rule: a passage with no name within 500 characters gets `name_not_present`, and the approval leaves it out, together
with its address when no other passage of that page passes (290 people in eight topics, 2026-12-28). Do not loosen the rule: it keeps out another person's words.
The approval prints the same `WORDS NOT STORED` line with the page and the reason. Read that line after each write and store the words then. If the address was
left out too, add it at the END of the sources, because the text counts them as [1], [2]. A survey statement goes in only together with the person's answer:
alone it reads as the opposite. An answered questionnaire on a copy we already
hold counts even when the copy is marked not usable, as the voter guide ruling says (RULINGS.md); nothing else from such a copy does. If the words are on no page
we hold, look for them on an open page, or quote the person's stored words instead. A written summary (it has a `summary_sha256`) changes only through section 7b.
🔴 `PAGE LEFT OUT` (with `--codes`, exit 1) names a placed person whose code rests on own words from a page that is not among the sources: the approval drops
a page its verifier cannot open, and `WORDS NOT STORED` stays silent when one other quote is stored, also when the lost page decides the rung (healthcare,
2027-01-01). Repair it the same way after every write; a topic does not close with one.
The same happens to everyone placed on a **paper they signed**: the run stores the list of names (299 people on 2020-election, 2026-12-28). Add the
paper's words once per paper by script and keep the row with the names. Cut from the right place on the page: the first hit was another
state's certificate in a file of five, and another candidate's answer to the same question in a questionnaire. A bill's page often
lacks the bill's words: cite the text beside it when the placement is written.
🔴 **Every script that stores missing words writes them with a `batch_id` that starts `words-not-stored-`** (then the date). A later refresh
keeps rows with that name, and their address. Before 2026-12-28 it would have deleted all 784 of them on eight topics, because the batch never
proposes them (`isScriptRepaired` in `scripts/lib/stanceRefresh.ts`; the older repairs are listed there by name). Never use `quote-checked-`: that name says
that somebody checked the quote at approval. The refresh lets a repaired quote go only when the old explanation quoted it and the new one does not: it was
stored to back that quotation. Then `refresh-preview.md` names it, the undo file holds it, and this step tells you if the new words are missing.
It also runs `npm run page -- check --topic <key>`: `PAGES` means that a page of this topic waits for the store or has no address, and
the topic stays open until it is sent (`npm run page -- sync`) or handed over with its address (`save --manifest`).
Exit 1 lists who lacks an answer, an explanation or a source, or whose placement text still uses our working words (a rung number, "counted act"). (`auto_yes.py` refuses such a text before the write, condition `plain-words`; for one already in the draft, copy its batch to a new batch folder holding only the reworded people, reword `research.csv` and the code file, and write that: a `refresh`.) A `doesnt-fit` person with a quoted passage and no reason
fails too: the page would not say why it fits no rung. One with neither shows **nothing** on the profile. 🔴 **So section 7b is a required step for every `doesnt-fit` person**, not an
extra: a topic is not finished before this exits 0. Nothing in the run order started 7b, so by 2026-12-22 only 144 of
898 such people on gun-policy and 90 of 1,659 on voting-rights had been through it, though each had a reason on file.

Add `--codes <stage5>/codes` after every write **and after every recode**. It compares the draft with the newest code
files and names each person whose outcome or rung differs, or who is in the draft with no code file. It also names each person with
"nothing found" whose own words another topic's step filed under this topic and no coder has read (8 people on
border-security, 14 on abortion, 2026-12-26): read the words and code the person again; words that say nothing on the
topic go in the code file's `seen_finding_ids`. 🔴 A recode that
nobody writes leaves the old rung in the draft and nothing else notices: 16 gun-policy people were out of step on
2026-12-22, some for five days. Do not compare by hand through the answer rows: a `doesnt-fit` person can have none,
and a hand check that day missed 7 of the 16 that way. A mismatch is not proof that the code file is right: read why
it changed before you write it.

It prints `READ AGAIN` for people **with** a result whose own words were filed after their code was made. That is not a
fault by itself. On abortion (2026-12-26), 41 of 47 had been read by a later step; 6 had not, and 4 of those moved. Read
them, then code the person again or add the words to `seen_finding_ids`.

🔴 **Before a topic closes, ask the database for the winners of the last election without a result**
(run step 1 again to a new file and compare the ids; by hand, `race_candidates.result = 'won'`, exactly: a pattern like `w%` also matches `withdrew`). On abortion, 4 of them had
none: two were dropped as "lead only", one waited for an older page, one was on no list. Look first for a second record of
the same person: one of the four was already in the draft under the name with a first initial.

🔴 **Then account for everybody without a result**: `npx tsx --env-file=.env scripts/stage5/no-result.ts --topic <key>
--reasons <stage5>/no-result-reasons.tsv --out <tsv>`. It starts from today's roster, takes off the results and the people whose
seat somebody else won, and names everyone left without a reason on file (one line each: the page we could not read, a court
office, leaving). Never quote "N people have no result" from one step's list. Fossil fuels closed on "about 470"; the
roster said 913, and ten who stay in office were on no list. Judged, nine of them got a result (2026-12-27). Run it
**before** the working files go to private storage: the lists it needs had to be brought back.
It also names a winner whose record is switched off: find the same person's active record and give that one the result
(healthcare, 2026-12-30: a member-elect of Congress had no result on six topics).
🔴 **A reason line for that second record hides a fault that voters see: the seat has no member once the term starts.** The app leaves out a
record that is switched off. That member-elect's House term hung on one until the day before it began, while the finished topics said "same person,
switched off" (2027-01-02, CA_0874). So also get the two records merged before the term starts, or at least the one with the seat switched on.
Ask for approval first: it changes live records. How to merge: `docs/agent-rules/migrations.md`, "Merging two records of one person".
🔴 **A person appointed after the election because the winner gave the seat up stays in office and needs a result.** Until
2026-12-31 the check called them "leaving": three state legislators (two in Nevada, one in Washington) were hidden, or had a
reason line that said somebody else won the seat. The check now names them and does not accept such a line for them.
🔴 **Take "leaving" from the race and term records on that day, never from an older list, and check it again when the topic closes.**
Same-sex-marriage wrote "leaves office" for the same three people, and the check let it pass because it knew only other wordings. It now
reads every wording. Its line `LEAVING BY THE REASON ALONE` counts the people whose leaving no record shows: look each up on an official page.

🔴 **A finished topic does not stay finished: repeat the check on all of them** after anyone is seated, and just before the
season opens: `npx tsx --env-file=.env scripts/stage5/closing-check-all.ts --planning <abs .planning>` (seconds; reads only).
It checks the topics at stage 7 of the tracker and names the others as `NOT CHECKED`. A closed topic on that line has a wrong stage: correct it and run again.
Two officials seated on 2026-12-28 had no result on six and seven finished topics. Search a missing person on every topic
that names them in one run: `.planning/todos/late-additions-NEXT.md` holds the steps.
The roster counts a term on file from 45 days before it starts. Before 2027-01-01 it waited for the day itself: on that day 416 people, most
of them county officials with no race on file, had no result on any finished topic. New terms are loaded before January, so run the check then. The database's
day is UTC: it begins at 19:00 Eastern the evening before, so the list can grow while an evening session works.
🔴 **New people who held a state office before: match their old votes by the number in the session's own people files.** Most of them have no
outside id in our database, and LegiScan vote files hold a `people_id` and no name, so a match on our id list or on the printed name finds
their sponsorships at most. Campaign finance, 2027-01-01: the first run missed every vote of two of four former legislators, and nothing
errored. Look the name up in `people/*.json` of each session (nicknames too), check that it is the same person, then match by that number.

It also names the people who are coded but not in the draft. 🔴 **Before a topic closes, each of them needs a reason on
file**: on the left-out list, or waiting for one named page. On abortion (2026-12-26), 14 people held for a former name,
a bare surname or a closed old page had waited two days behind a count nobody opened. Six of them had also never been
searched, because the search lists left out everyone with a code file. **Build a search list from the results in the
draft, never from the code files.**

**A topic's first write, and any hand-made write package** (ranked-choice-voting, 2026-12-22: the rehearsal passed and
the first real state still stopped four times):

- **Rehearse the commands you will run.** Same script and same flags, with `--apply` the only difference. The real
  script had lost `--official-records`.
- 🔴 **A batch name is not unique.** Every topic has its own `ut-01`. `approve-batch.ts` approves one topic's rows: under
  `--auto` the topic of the batch's own `research.csv`; by hand, `--topic <key>` when two topics have pending rows. On
  2026-12-23 it still picked rows by batch name, and a library-books run approved a fossil-fuels row held for its blind
  check. After an approval, compare "approved N" with the read-back's count: they must be equal.
  Within a topic, take a new name for each batch: `setup_batch.py` refuses a folder that holds other people.
- **Read the page behind each group of record seats, not only the names on it.** Six school board seats said the minutes
  tied the vote to no state duty; the minutes said the removal rested on state law, so all six fit no rung
  (`coding.higher-law-duty`). A finding's "census gate: none" is not proof. (education-library-books, 2026-12-23)
- **Read ten texts before a write** for words voters must not see: "(decision trail T58)" from a bill table's note sat in
  261 federal texts, and "Sponsored" stood for a cosponsor.
- **After `quote_snippets.py`, check whose words it cut** when several people cite one document (a voter guide): it takes
  the first match, which once was another candidate's answer.
- **Rehearse the approval too.** The verifier accepting a line does not mean `approve-batch.ts` will: it has its own
  test, `validStoredSpan` (`src/lib/researchEvidenceService.ts`). A new kind of evidence line is added to the verifier,
  to `validStoredSpan` and to the gates in one PR, with a test in each. This was missed for Utah in 2026-11 and again here.
- **Read the bill's history for a change of sponsor before a seat rests on a sponsorship.** A committee can replace the prime
  sponsor, and a member can take their name off. An Alaska senator stood as prime sponsor of a 2025 tax bill for a month.
- **Before holding a sponsor because a page does not print the name**, save the state's own sponsor list and add it to
  `official-records.json` (`act: sponsor`, with `instrument`). It cleared 20 of 20 such people in five states. Taking a held
  person back in needs steps 0 to 12, then dry run 2 (it remakes `pids-write.txt`), then a new preview.
  (education-library-books, 2026-12-23)
- **Read the refusals in the dry run, not only the acceptances.** `refused (N)` must be 0, and accepted + blank + held
  must equal the roster. Fourteen refused blanks sat unread in the rehearsal's output.
- **First write one small state with a placement, then one that also has a blank.** Read both back, run the undo inside
  a transaction that ends in ROLLBACK, and compare the counts. Then the rest, one state at a time, stopping at the
  first count that differs. Count from `readback.ts`, not from log lines: `--apply` prints each row twice.

**Reading an official vote or sponsor page:**

- The number of names read for each side must equal the total the page prints; if not, compare nothing from it. Kansas
  prints the vote before the name, and reading it after the name moved two people to the wrong side.
- The page must print the vote's date, or a second official page must. Our stored date can be a day late (Open States
  stores UTC), so it is never proof of itself.
- Match people by id, never by name: 14 people looked missing because two files spelled them differently.

**What voters see when the season opens.** The profile reads
`GET /api/compass/politicians/:id/research-states` (and the candidate route). It shows:

- **No stance found:** "We researched {name} and found no public stance on {topic}." and the research date.
- **Record that fits no rung, with no summary and no passage:** nothing. Step 16 finds these people.
- **Own words:** the checked passages under "In their own words — not a position on the scale", each with its
  source and date. A local record appears in plain words.
- **Seated:** the topic shows as today. A seat in the same or a newer season hides the research state.

### 7b. Position summaries (after section 7 has written a batch, per topic)

Everyone Stage 5 coded `seated` or `doesnt-fit` who has at least one saved finding gets a short, cited summary of
where they stand: one to five sentences, each ending in citations like `[1, 4]`, with a numbered reference list
built by code from the findings' own URLs. The summary is the profile's paragraph (`politician_context.reasoning`)
and the reference list is its `sources`. It has **no direction marker and no effect on the compass**: a person with
no rung keeps an empty spoke. A `doesnt-fit` summary ends with one more sentence, with no marker, saying in plain words
why the evidence does not place the person (`"why": true`; Chris Andrews, 2026-12-22): the reason comes from the code's
open note, the lint requires it, and both checkers judge it (rule 12). A **seated** person's summary names any act or
statement that could point to another rung and says in the same sentence why it weighed less, without naming a rung
(Chris Andrews, 2026-12-23; rule 3 of the writer and checker templates; it replaces "nothing may point to the other
side" in the design). Design, the seven writing rules (§5), the check (§6) and storage (§7):
`docs/superpowers/specs/2026-11-22-position-summaries-and-local-officials-design.md`. Rulings: RULINGS.md, "Position
summaries". Everything is written to the **draft** season; voters see it when the season opens, and a blank
(`value = 0`) shows its summary only when it is a checked summary (its `summary_sha256` matches the stored text).

Run from `backend/` with `--profile <stage5>/topic-profile.json`. `<batch>` is a name such as `tx-01`. Each step
leaves files in `<stage5>/summaries/<batch>/`.

🔴 **Before the two checks are paid for** (fossil-fuels step 39, 2026-12-27: each of these was found after them):
- **Open every cited link by script.** A "not found" page gets its new address or an archived copy (section 9, "Page gone"), a bare home page
  gets a precise link, and a quote that stands only on Ballotpedia needs `check-survey-passages.ts` or the original page.
  A changed link changes the finding id, so the codes and drafts must be updated before the texts are assembled.
- **Read the older pages** that the dry run of `topic-stage5-write.ts` names under "OLDER SEASON PLACED THEM". A council vote
  or signed act there that is not in our store holds the person: store the official record first.
- **Look up every part of each sentence in the passage it cites** (abortion step 39, 2026-12-27: 161 sentences failed the first
  round, mostly because the stored passage did not show one part of the sentence). Who decides ("voters"), how far it reaches
  ("state health coverage" for one plan) and what the crime is must each stand in the passage. If one does not, store a longer
  passage or drop the words. A near-unanimous vote to amend an old ban is not one of "several measures" against abortion.

**When many people did the same thing** (ranked-choice-voting, 2026-12-22: 607 blanks, 41 bills), a script may write the
draft from one sentence per bill that a person has read against the bill's text, with the name, year and citations filled
in from the findings. The lint runs on every person. Both checks run on every **different text**: when two checker prompts are
the same but for the person's name, id and text hash, one person is checked and `summary-same-text.ts` gives the others the
same two verdicts, labelled "via" that person's id. Run `summary-same-text.ts groups --batch-dir <batch dir>` after step 3,
check the people in `check-these.txt`, then run `… copy`. It proves the match from the files each time and copies a fail as a
fail (homelessness-response, 2026-12-22: 1,712 people, 189 texts). Check one text per bill first and fix the wording before
checking the rest: 24 of the first 93 failed, each for a real overstatement. A vote whose tally failed on a day the bill passed
is a vote on an amendment, whatever its label says: leave it out. Several checker files may go in one
tool-less call, with different neighbours in the two passes, and with the rules and shared bill texts printed once. Before
trusting a call shape, run it on about 20 summaries with planted errors (a flipped side, a wrong year, "let" turned into
"require", a reach the bill does not have): both checks must fail every one. Store the clause that proves each piece of
the sentence: a true sentence fails when the stored excerpt leaves its clause out. Show the bill with its change marks,
so the words it deletes are there too. The summary printed on a bill's own front page may describe the bill **as introduced**: a checker that
saw only that page failed a true sentence (Colorado HB 1242, 2023). Give it the operative clause of the version voted on.
When a person's findings are exactly a colleague's, use the colleague's checked wording, and still run both checks. Three more rules from library books (2026-12-23, 737 people):
- Group people by the finding itself, never by a note on it. Grouping by note gave one person another person's quote.
  Compare every quote with that person's own source before any check runs.
- A bill or policy known only by its title gets no description. Say what the record does not show.
- What a check costs depends on how you call it. A tool-less call through the command-line tool costs about 6,000 tokens
  before its text. A check run as its own agent (the Agent tool, step 4 below) costs about **55,000 in all** (four runs on
  2026-12-28: 55,015 to 56,017), so two checks on one text cost 110,000. Count the shape you use, add the full bill texts, and
  start calls in groups of four, adding up after each group (reference/head-session.md).

| # | Step | Command or agent | Leaves |
|---|---|---|---|
| 1 | Inputs | `summary-inputs.ts --profile … --batch <name> [--state xx\|federal] [--people id,id] [--max-findings 25]` | `writer/<n>.md` (about 10 people each), `people.json`, an empty `drafts/` |
| 2 | Writers | one fresh subagent per `writer/<n>.md`, most capable model, reads that file only (template `templates/stage5-summary-writer.md`) | `drafts/<n>.json` |
| 3 | Assemble | `summary-assemble.ts --profile … --batch <name>` | `summaries.jsonl` (with the code each summary is checked against), `lint-refused.jsonl`, `checker/<politician_id>.md` |
| 4 | Two Claude checks | one fresh subagent per file in `checker/` (template `templates/stage5-summary-checker.md`), never the writer: each person has `<politician_id>.md` and `<politician_id>.2.md`, identical but for the absolute path each names for its JSON. Run the two in separate subagents, so neither sees the other's verdict | `claude-checks/<politician_id>.1.json` and `.2.json` (a missing `checker` is filled from the file name, a missing `at` from its time) |
| 5 | (retired) Second opinion | `summary-second-opinion.ts` is no longer a step (runner, 2026-12-01). Old `checks.jsonl` lines are still read | — |
| 6 | Write, dry run | `summary-write.ts --profile … --batch <name> [--unit xx]` | `PREVIEW.md`, `held.md`, `review.md` (withheld), cases in `one-person-cases.tsv`; prints the all-pass rate and how often the two Claude checks agree |
| 7 | Check the database | `summary-write.ts --profile … --batch <name> --check-db --editor-id <uuid> > <batch dir>/check-db-<N>.txt` (N = 1, 2, … each run) | `check-db-<N>.txt`: who would be updated, get blank rows, or be refused; rolled back |
| 7b | The check set | `auto_yes.py check summary-write <batch dir>` (exit 1 or 2: a `batch-held` item, no write) | `auto-yes-summary-write.json` |
| 8 | Write | `summary-write.ts --profile … --batch <name> --apply --auto <batch dir>/auto-yes-summary-write.json --editor-id <the automatic writer's id>` | `old-context.jsonl`, `created-rows.jsonl`, `write-log.jsonl` |

- 🔴 **After every write to the draft (step 8, an approval, a repair), run `npm run check:stance-sources` from `backend/`.** It
  reads the live rows and runs in CI only on master, so a green PR says nothing about it. A row your write added to its
  list is yours to repair before the step is done. Master was red for hours on 2026-12-26 and again on 2026-12-27,
  one row each time, and every session's merge showed the failure.
- **Step 3** sends a draft that fails the lint (a missing citation, an unknown finding id, a rung word, a party
  word) to `lint-refused.jsonl`. It never reaches a checker. A refused person, or one a checker failed, may be
  rewritten: put the new draft in `drafts/rewrite-<anything>.json` and run step 3 again. A clean rewrite
  replaces that person's earlier draft (step 3 prints each replacement). A second or later rewrite for one person
  needs a good reason: a line in `drafts/rewrite-reasons.jsonl` (`file`, `politician_id`, `reason`) that names what
  was wrong and what changed, or step 3 refuses it. Trying again in the hope of a different verdict is not a reason.
  A person whose summary still fails keeps today's display. Files are named by `politician_id`, so a rewrite changes
  only that person's `checker/` file and sha256; run both step 4 checkers for that person alone (they overwrite only
  that person's two `claude-checks/` files).
- **An empty `--people` is refused.** It used to mean everyone, and a missing ids file started 476 writer prompts
  (2026-12-23, 2.2 million tokens). Read the "N people, N writer prompts" line before you start writers.
- **What the checker prompt holds** (`checkerPrompt()` in `summary-inputs.ts`). Each sentence is followed by the findings
  its markers cite and each bill's stored text, so the checker does not match lists by finding id. Above them is a block
  of facts read by code: per marker, whether the findings are votes or sponsorships and whether every one is gated; and
  which markers the opening line's lean may not rest on. The checker lists each bill description piece by piece
  (`support` in its JSON, which `SummaryCheckSchema` drops) before it gives a verdict. Measured 2026-11-22 on 21
  gun-policy summaries with an agreed answer key, same text each run: the old prompt caught 9.2 of 14 real errors a
  run and let 3.2 of 11 flawed summaries pass; this one caught 12.2 and let 0.5 pass, and holds about 2.5 of 10 sound
  but borderline summaries (old: 1.8). One check still misses some near-miss wording, so a pass is not proof.
  Notes and every run: `.planning/research/s3-prep-gun-policy/stage5/summaries/consistency-test/`.
- **Written by the coder (one switch; off unless the runner turns it on).** Set `"coder_summaries": true` in
  `<stage5>/coder-config.json`. Then, with no other flag: `coder-inputs.ts` adds a second job to each coder brief
  (after coding a person seated or doesnt-fit, write that person's summary, by the writer template's own rules,
  which `lib/stage5CoderSummary.ts` cuts from that template so there is one copy); `split-codes.ts` saves each
  passing code's summary in `<stage5>/coded-summaries/` (never in the code file); and `summary-inputs.ts` uses it as
  that person's draft (`drafts/coder.json`) and leaves them out of the writer prompts. For a single run without the
  switch, each script has its own flag: `--with-summary`, `--summaries <dir>`, `--coder-summaries <dir>`.
  A coder summary is used only
  while the person's code is the one the coder gave; after a review or re-code the writer writes it. Lint, checker
  and rewrites are unchanged. Trial on gun policy, 2026-11-22/23: Nevada placements were the same in two plain and
  two merged coder runs (17 of 17 each); the blind check on the 24 own-words seats agreed with today's codes on 23
  with the merged brief and 22 with the plain one; Opus cost for coding plus writing 17 people fell from $3.10 to
  $1.79; the checker passed the coder's summaries at about the writer's rate, and they are shorter (about 600
  characters and 6 to 8 findings cited, against 880 and 10). Not measured: any topic but gun policy, and the
  `stage5-coder` subagent (the trial ran the brief through the command-line tool, read-only).
- **Two bills in one part** (writer template, 2026-11-23). A part that cites two bills must be true of each. Without the
  rule the Nevada writer described a 2023 bill on unserialized frames and receivers together with a 2021 bill on
  unserialized guns, for 6 of 14 people, and 7 of 14 summaries passed every checker run; with it, 13 of 14 (one
  writer run each).
- **Sponsored or voted is checked by the lint** (`actClaimProblems` in `stage5Summary.ts`), so step 3 refuses a draft that
  says "co-sponsored" of a bill whose cited findings show only a vote, or "voted" of one with only a sponsorship. It
  refuses only clear cases; a part that makes two separate claims is left to the checker. Over the 163 distinct drafts
  of the first gun-policy batches it refused 2 people's drafts, both real errors, and no sound one.
- **He, she, his and her are refused at step 3** (`pronounProblems` in `stage5Summary.ts`, 2026-12-23), outside a
  quotation. Nobody's pronouns are on file, so a summary uses the surname or "they". The writer template's own examples
  said "he" and "she", and 360 saved gun-policy summaries repeated it. A changed text needs its two checks again.
- **A failed text whose words were right is checked again too** (fossil fuels, 2026-12-26). When a check failed only
  because the bill excerpt it saw lacked the clause, and the clause is then added to the pack, the text does not change,
  so a tool that skips texts by their hash keeps the old fail. Move the old verdict files aside, check those texts
  again with planted errors on the same bills, and count the verdicts by script before the write (three people).
- **Check the check before you pay for it** (fossil fuels, 2026-12-27). (1) Write the rule line behind each planted
  answer next to it: one key broke a written exception and spoiled that kind of case for the whole run. (2) A fact you
  say you added must be counted in the packs by script before the run. (3) The pack must print what a planted error
  changes: an attorney general given the wrong state passed, because no line named the state.
- **A bill named only by its subject, and a gated vote called a position, are checked by the lint**
  (`gateAndSubjectProblems` in `stage5Summary.ts`, 2026-12-01). Step 3 refuses a part that cites a vote or sponsorship
  and names the bill only as "a bill relating to firearms", "a gun bill" or the like, where nothing after it says what
  the bill does; and a part whose every cited record is a gated vote that calls it support, backing or a position
  ("in support of", "her support", "backed a bill"). Words about the other voters ("a bill nearly all senators
  supported", "passed without opposition") pass. Over the 233 distinct gun-policy drafts so far it refused 7, every one
  a real subject-only description from before Ruling 6; the gated-vote rule refused none (its tests plant the cases).
- **A bill with no stored text may not be described** (`billTextProblems`, Ruling 8 amended 2026-12-01). Step 3
  refuses a part that cites a vote or sponsorship on a bill with neither stored text nor a reading in `subjects.json`
  and says what the bill does ("a bill to …", "which …", "voted to …"); naming it ("voted for SB 9") is fine. Measured
  2026-12-01: 4 of 133 voting-rights drafts and 9 of 233 gun-policy drafts, every one describing such a bill, including
  two that passed both checks in round 5 (7377cc55, e6ed11d7). Not covered: a bill described in a sentence that cites
  only the person's own words, from the finding's note (Otterstrom, Cox's SAVE Act line); a word test for that refused
  context the checkers rightly passed and still missed two of three known cases, so the checker keeps it.
- **End a quotation without its own full stop** (`lintSummary`, 2026-12-27): write `"secure the border".` The page adds the marker and a full
  stop, so `border."` prints as `border." [1].` Step 3 now refuses it; 13 texts of border-security had it, 4 found before they were final.
- **Disagreements are one-person cases** (2026-12-11; from 2026-12-01 they went to the runner as `review`). When one
  Claude check passes a summary and the other fails it, and no other check failed, the verdict is `withheld`: not
  shown, nothing written, and the run does not stop. `summary-write.ts` adds the person to `one-person-cases.tsv`
  (cause `summary-checkers-disagree`, `--unit xx`, default the batch name) and writes `review.md` as the evidence: each
  disputed sentence with both checkers' reasons, and the line to add. If the case cannot be added, the run fails before
  any write. To release one text later, Chris adds a line to `rulings.jsonl` (`politician_id`, `text_sha256`, `decision`
  pass or fail, `reason`, `at`) and the dry run is run again. A ruling counts only for that exact text and only on a
  `withheld` row; any fail ruling wins; it never turns a summary both checks failed into a pass. On round 5 of the
  gun-policy sample the two checks agreed on 30 of 33.
- **Bill text is shown up to 6,000 characters** (`BILL_TEXT_CAP`). The earlier 1,500 cut 100 of the 163 cited bills,
  and a true claim could then not be shown from the text. With the full text the checker caught four errors it had
  been missing some of the time, in every one of 3 runs.
- **Writer and checker also see the bill reading** (`readBillSubjects`, `billTextWithReading`): each bill's subject lines
  from `<stage5>/subjects.json`, printed before the stored excerpt as "Our reading of the full bill:". The excerpt was
  chosen to place people on the ladder and is often too short to describe the bill (some are under 700 characters).
  A subject line that names a rung is dropped. Where reading and excerpt differ, the excerpt decides.
- **Two readings the checker applies** (runner, 2026-11-22): leaving out a technical limit on the kind of gun
  ("semiautomatic rifles" for "semiautomatic centerfire rifles") is a detail left out, not a fault; and the plain name
  of a thing the text names in legal terms ("concealed-carry permit" for a permit under the concealed firearm permit
  section) is shown. Measured on three sets of Nevada summaries, 3 runs each: passes per run went from 3.3, 4.0 and
  4.3 to 8.0, 4.7 and 11.3 (of 13, 14 and 14); what still fails is what the runner ruled a real error, chiefly one bill
  described as banning unserialized guns when it covers frames and receivers. On the 34 earlier summaries passes went
  from 17.0 to 22.7 a run, and every error in the agreed key that was caught before is still caught.
- **Step 5 (retired 2026-12-01)** used two outside models through `summary-second-opinion.ts` (profile key
  `second_opinion_models`); its header keeps how it ran. Old `checks.jsonl` lines are still read.
- **The verdict** (`summary-write.ts`): two Claude checks on the same text must be present, with different `checker`
  names (two files that name the same checker count once), and both must pass (runner, 2026-12-01: "do two claude
  checks instead"; it replaced the GPT and Gemini checks of Ruling 3). One check misses a different subset of real
  errors each run (consistency test, 2026-11-22), so two independent runs catch more than one.
  **Any failed sentence from any checker holds the summary.** A Claude fail makes it `failed`; a checker error
  counts as a fail, and so does a check that skips a sentence (every check must give a verdict on every sentence;
  "claude check skipped sentence k"). Held and failed summaries are not shown, and `held.md` names every failing
  sentence and each checker's reason.
- **A corrected finding needs new checks even when the summary's words stay the same.** A check is tied to the text only.
  When you fix a finding a check complained about, move the old check files out of `claude-checks/` for everyone in that
  group and check again; otherwise the old verdict stays, and `summary-same-text.ts copy` copies it to the whole group
  (border-security step 35, 2026-12-27).
- **Codes made before their evidence was complete** (`stale-codes.ts --profile … [--records-only]`, 2026-12-01). Each
  code now records `seen_finding_ids`: every on-topic finding in the store when it was made (`finalizeCode`). The
  script lists codes whose person has gained findings since, in `<stage5>/stale-codes.md`; re-code those people
  (`split-codes.ts --replace`) before writing their summaries. An older code has no list, so only a finding fetched
  after `coded_at` counts for it, which misses one saved later with an older fetch time. First run on gun policy: 13
  of 4,522 codes, 12 of them Minnesota sponsorships saved about 20 minutes after that state was coded.
- **A refresh never overwrites a summary** (2026-12-01). Section 7's refresh (step 12) rewrites `politician_context`
  reasoning only where `summary_sha256` is NULL; a row holding a written summary is reported `summary-written` and left
  alone. A refresh before a summary is fine: the summary write later replaces the code reasoning, as it does today.
- **The seat it was checked against.** Step 3 records each summary's code (outcome, seat value, and a sha256 of the
  code file). The write re-reads `codes/<politician_id>.json` and holds the row ("code changed since check") if any of
  the three differs. After a re-code, run steps 3-6 again for that person.
- **The dry run is the default.** Without `--apply` it writes no row. With `--apply --yes` it writes the draft season
  only, in one transaction, as an `UPDATE` of an existing `politician_context` row. The old reasoning and sources go
  to `old-context.jsonl` first. It never creates a seat. For a `doesnt-fit` person with no row (Ruling 9) it creates
  the blank answer (`value = 0`) and the context row, but only when the database records that same outcome for the
  season and the person has no answer for the topic in any season, or their newest one is itself a blank
  (otherwise: the review queue, which writes nothing for a blank over a blank; 2026-12-23). That needs
  `--editor-id` (the editor uuid `approve-batch.ts` uses), and each pair goes to `created-rows.jsonl` first, with the run's `run_id`. A run
  that rolls back leaves its lines there, so an undo deletes only rows whose `run_id` is also in `write-log.jsonl`
  (written after the commit). `--check-db` runs the same transaction and rolls it back; step 7b's check set reads its
  saved output. It refuses a summary whose text no longer
  matches its sha256, an off-topic row, and a duplicated row.
- 🔴 **Apply needs the `summary_sha256` column.** Its migration is applied on its own, with the runner's yes, before
  any `--apply`. Without it the write fails; do not work around it.
- **Agreement.** Each batch prints, and `PREVIEW.md` shows, two things. The **all-pass rate**: summaries with both
  Claude checks present and passing. And **how often the two Claude checks agree**: of the summaries with both, how
  many got the same summary-level pass or fail. A disagreement is the checker reading one text two ways; a falling
  agreement rate is the first sign the checker prompt or a new topic needs looking at. (Old GPT or Gemini lines in
  `checks.jsonl` still print their agreement with Claude.)

**The first-run sample moved to the season page** (spec 2026-12-12 §9.1): 20 seeded summaries per topic, drawn when
the season is made ready. No write waits for it.

**Next use:** the local-officials pilot (spec §8, 100 people) is built in a later task.

### 8. Blind check for own-words seats (after coding, per topic)

A seat placed on own words alone keeps the `statement-evidence` hold until a blind check on that topic agrees with
the coder at the Stage 3 bar (RULINGS.md "Own-words seats: the hold ends after a blind check").

0. **Before the draw, two free checks** (fossil-fuels run 3, 2026-12-27: 45 of 51, mark 49). (a) Every ruling the head made
   while coding and wrote in the trail is also in `coder-notes.md`, and the coder sheet is built again: a blind reader
   cannot follow a rule that is only in the trail. (b) List every act on file that is not a bill (signed order, lawsuit,
   many-signer letter) by kind, with who has it counted and who does not; the same kind must count the same way for
   everyone. Fix the codes that differ first, then draw. When one signer's letter is filed as an act, file it for every signer on the
   roster at the same time, and leave out those leaving office. Read the whole letter, also what it complains about: one asked only for
   more leasing, but criticized a ban on a named place, and the text shown to voters had left that out (fossil-fuels step 30).
   In a reader's pack, mark each sponsorship or vote on a near-unanimous bill as one that does not count: a pack that did not say so
   got a rung from both readers for a bill our script never counts.
   (c) No result was set by a script from one letter or act alone when the person has other acts or own words on file: a reader sees the
   whole record, so the coder must too. (d) The quote filed for a letter carries its request by itself; a reader sees only that quote and
   the note. Fossil-fuels run 4 (2026-12-27: 103 of 111, mark 106) failed on both: one weak quote cost both signers drawn, and 28 share it.
   (e) Every coder note added since the last run was read against **all** waiting codes, the old ones too, not only against the people who
   prompted it. Fossil-fuels run 5 (2026-12-27: 34 of 36 own-words seats, mark 35) failed on this: the note "praise for a bill or an order
   places nobody by itself" was written the step before, and two older codes still rested on praise. The readers followed the note; the
   codes did not. (f) The pack also marks a sponsorship of a bill our table reads as "several subjects".
   (g) Before a doubtful own-words seat goes to the readers, the whole page behind the quote was opened again, and any act it reports was
   looked up on the official site. Fossil-fuels step 40: of 21 doubtful seats, an interview led to a sponsored tax bill and an editorial to
   two signed orders, so two seats now rest on acts. The bill had been missed because the title word list lacked "surcharge": when a bill
   turns up outside the scans, find the word that hid it and scan every state's titles for that word.
   (h) An act found late for a person who already has a rung can leave the rung as it is and still make the text wrong. Look up every
   sponsor and voter of the bill, not only those without a rung. Write the new text from the draft's live row, not from the older code
   file: the row may have been reworded since. Fossil-fuels step 42: eight people kept their rung, but their texts did not name the new
   tax bill, and one said that no limit appears in the record.
   (i) **After a pass, the write of everyone who waited has its own traps** (fossil-fuels step 41, 339 people). Before the paid text
   check, search the waiting texts for a rung number, "they" for one person and "places nobody": about 60 texts had them. Check one
   text per wording, not one per person (166 for 339). A signer of a letter that prints no number or docket comes out of the dry
   run as `record-no-instrument`: set that row's `evidence_type` to `statement` in `research.csv` before step 9. Run batches that
   cite web.archive.org pages one at a time: several side by side got "too many requests" (429), and the verifier then says
   `verified=0` for a page that is fine. Look at the archive's status code before you change a link or the tool.
   Since 2026-12-27 the verifier asks the archive once per page and, on 429, waits 30, 60 and 120 seconds before it says
   "archived copy not read: HTTP 429". That line means unread, never "the quote is not there".
   A 429 that stays is a refusal (its page says "suspected abusive bot traffic"): the checker then asks the archive for nothing
   more in that run, and `ARCHIVE_CLOSED=1` starts a run that way. Do not ask with another program. A copy saved before the
   refusal can still be read from disk: check the quote there and approve with `--hand-checked`, and say so in the TRAIL.
   A batch rebuilt after a text changed can bring an old text back: the federal step restores `research-pre-federal.csv`.
   Move the `research-pre-*` copies aside first, and compare the final texts with the code files before the write.
   A batch built before a text was corrected holds the old text, and the read-back does not see it: it compares the draft with
   the batch, not with the code file. Three people got an old text that way. `desk.py write` now stops on such a batch
   (`stale_text.py`); build it again from step 0. After the write, compare each text in the draft with its code file too.
   A signed pledge whose own page prints no names needs a second page: the list of signers. Save both on the day you find
   them. Nine people wait because the pledge page has moved and the web archive refuses our tools.
   A bare home page is refused as a source even when the quote is on it: look for the inner page (`/issues`) that prints it.
   Have the script refuse to start a pack that would pass the token stop, and plan who is read in which run: after four runs only 3 of
   79 waiting own-words seats were new to the readers.
   Count one token per 2.5 characters of a pack in the estimate, not one per 4.
   Add about 50,000 tokens for each agent before it reads a line: four readers of two people used 212,000 against a stop of 120,000 (healthcare, 2027-01-01).
   A re-read of whole records (not the blind check itself) can print each bill as its agreed reading instead of its text, which
   cuts the pack to a third. Then print the bill's title too, and any place it names: "closes a named offshore area" hid that the
   area was off the person's own state (fossil-fuels step 37). Plant two or three invented people with known answers.
   A batch whose people have no vote on file cannot pass the automatic write check (it needs two roll calls compared). Leave them
   waiting and say so; do not add a person with votes only to pass it. Healthcare has Chris's yes for batches that rest on
   signatures alone (`process.healthcare-signatures-only`), school-vouchers for every such batch, unlisted
   (`process.school-vouchers-signatures-only`), and same-sex-marriage for batches with fewer than two roll calls
   (`process.same-sex-marriage-sponsor-lists`), and campaign-finance for every batch with signatures alone
   (`process.campaign-finance-signatures-only`) or with one roll call (`process.campaign-finance-one-roll-call`), unlisted. Healthcare and same-sex-marriage list each batch there, after every signature
   was found on the official bill.
   Same-sex-marriage batches of own words or signed papers have `process.same-sex-marriage-own-words`; they stay in review.
   Campaign-finance has `process.campaign-finance-own-words` for the same; its blind check has passed, so they are approved.
   A committee motion in official minutes may explain a campaign-finance record but places nobody (`process.campaign-finance-committee-motion`).
   School-vouchers has `process.school-vouchers-own-words`, which also covers council resolutions a person sponsored (their words on file).
   (j) **The evidence step fetches every cited page it has no copy of**, with a browser name, and asks no robots file. For a page of a site
   that bars bots (California's bill pages), put the official text in `<batch>/pages/<sha1 of the address>.txt` before `run_recipe.py`
   starts; the text comes from the Legislature's bulk file. Fossil-fuels step 49 fetched one such page by mistake.
   (k) **A stored U.S. Senate vote can be older than the official record.** A senator may change a vote days later (vote 28 of 2012-03-08
   was changed on 2012-03-13). Before such a vote decides anything, compare it with the senate.gov XML of the roll call.
   (l) **`page save` says "not readable" for an archived copy: that is a refusal, not a fault of the archive.** A copy answers to the robots
   file of the site it came from, and an old site that no longer answers stays closed. Do not fetch the copy with curl. List it for a
   session with a person present. Fossil-fuels step 50 fetched one such page by mistake.
   (m) **Take our own header lines off a page a person saved** ("Opened: ..., <name> present") before it goes into `<batch>/pages/`: the
   evidence step copied that line, with a staff name, into a row meant for the draft (fossil-fuels step 50; caught before the write).
   (n) **For every own-words answer, ask first who is speaking**, on the page itself, before the draw. Campaign-finance step 46
   (122 people read again) corrected or re-labelled 17: a reporter's telling, a third party's portrait, the next letter in a file of
   many letters, and acts filed as own words. **After a pass exactly at the mark, have everyone who was not drawn read too**
   (39 more people, 132,000 tokens), and hold every miss.
1. **Draw the sample.** List the topic's own-words-only seats: codes with outcome `seated` and
   `evidence_basis: own-words`, and every seat at a level in the profile's `own_words_levels`. Hash a seed and record it in `stage5/blind-check/seed.txt` before you draw, as in
   Stage 1. Then draw at least 30, or every one if there are fewer. Record the drawn ids in the same file.
2. **Code blind.** Run separate blind validators: fresh subagents on the most capable model that never saw the
   codes. Each gets only:
   - the codebook;
   - the pinned ladder (`topic:ladder-lint --season draft`);
   - the topic's annex, and the same rulings sheet and coder notes the official coder got (`coder-rulings.md`,
     `coder-notes.md`): three runs on 2020-election left the sheet out, and one miss turned on a ruling in it;
   - each sampled person's findings file.

   Use the coder prompt, with the person's code removed. Write `stage5/blind-check/<politician_id>.json`.
3. **Compare.** A case agrees when both give the same rung, or both leave it blank. Agreement is agreeing cases
   divided by sampled cases. Write `stage5/blind-check/result.md` with the count and every miss, each with both
   readings and the findings cited.
4. **Decide.** At **95% or more**, open one PR that releases the hold for this topic (a line ``**Retired for
   `<key>`**`` in `rulings/stage5.own-words-hold.md`, which `auto_yes.py` reads) and updates CLAUDE.md's
   "separate reliability stratum" rule (ruling 2b); merging it is the runner's yes. Once it passes, a draft-season
   placement on own words is not a question for Chris: two blind readers agree, the quote is seen on its page, then write
   it with `--yes "<his standing yes, quoted>"` (2026-12-26, abortion: "a blanket yes … for everything except rung wording
   changes"). The automatic check set still refuses own words, by design. Below 95%, the hold stays (its
   seats stay `row-held` items) and a `fault` item names the misses and the fix you recommend: the coder prompt, the
   annex, or the rungs.

### 9. Pages to open with the runner (the topic's last step)

Many pages refuse our tools: a site bars automated readers, answers 403, or gives a script no text. Those pages are
gaps, and a person can open them (Chris Andrews, 2026-12-24). So every topic ends with one list, opened one page at a time.

**First, try the page yourself** (Chris Andrews, 2026-12-26: "on pages the checker can't confirm, we should try to use
playwright where possible and make a list of sites that need checking when everything is done"). For each page the checker
cannot confirm (`below-threshold`), in this order:

- **Find out why.** The quote may be missing, or it may be there with the name too far away. The name must stand within
  500 characters of the start of the passage, and a common surname needs the full name.
- **The page loads empty because a script draws its words** (a campaign site, 2027-01-02), and the site allows tools: open it in the
  browser, save its text below `Address:` and `Opened:` lines, and list it in `<batch>/browser-pages.json` (the manifest of
  `scripts/lib/handOpenedPages.ts`). `write-batch.sh` hands it to the writer, which then looks for the words in that copy. It never
  overrules a page that loads with text.
- **Name too far away:** cite a longer unbroken passage from the same page that holds the full name. Mark the person's own
  site `own-site` in `<batch>/sources.json`. Use the address the page redirects to.
- **The refusal may be of our own name.** A site can reset every request that carries our crawler name and answer a plain one
  (the Cambridge council site, 2027-01-01). That is a refusal: list the page and hold what rests on it.
- 🔴 **Text taken from a PDF hides crossed-out words.** A marked-up motion or ordinance prints the struck clause like any other. Look at
  the page image before a reader gets the text. On 2027-01-01 two blind readers placed a county supervisor by a clause its authors had struck.
- **Say only what the page shows.** "The site does not say ..." fails both text checks when one page was read: write "the page does not say ...".
  The same for a lead stronger than the act ("spoke against fossil fuels" for words against one order). Four of nine texts, fossil fuels, 2026-12-27.
- **A code file made again keeps its `coded_at` when only the wording changed.** A new time makes the write tool drop every quote check
  of that person ("no quote check since this code was made"), and the passages stay off the page.
- **Only the home page as the source:** link the page or section that carries the words. A placement that cites nothing but
  a home page turns master red (`check:stance-sources`), so `topic-stage5-write` refuses it. A site with one page and no
  section links gets one row in `backend/data/stance-source-baseline.json`, merged before the write. It covers
  a blank's explanation too (`summary-write.ts`, 2026-12-28). A site with other pages qualifies only after each was read and none has the words.
- **Only a Ballotpedia page as the source:** a survey answer is linked as `<page>#Campaign_themes`, in the finding too. A
  placement on the plain page alone turns master red, so the approval gate and `summary-write.ts` refuse it. Add the
  ending only after `check-survey-passages.ts` says the words are a survey answer.
  🔴 **The gate says `ballotpedia-only` for a real survey answer until the batch holds `survey-sections.json`** (the address without its
  ending → the text of the whole "Campaign themes" section, from our saved page; `stance-gate.ts` header). It is a missing file, not a
  refusal: library books held a placement for it (2027-01-01). Give a second passage that says the person completed the
  survey in that year, and take the next sentence too ("The survey questions appear in bold ..."): alone it fails the survey check. Save only that section as
  the batch's page of the `#Campaign_themes` address; from the whole page the evidence step also takes the page header, and the gate refuses it. A person still reviews a placement that rests only on a survey (ruling `stage5.candidate-connection`).
  🔴 **Never call Ballotpedia words a reprint by eye.** The same paragraph can stand in the survey and, a little lower, in the reprinted campaign
  site. Ask `surveyVerdict` (`check-survey-passages.ts`) for the exact passage. On healthcare a real 2025 survey answer was set aside as a
  reprint in two steps (found 2027-01-01). Its older "candidate survey" ("participated in a survey created by Ballotpedia", 2017) is not a
  Candidate Connection survey: the check says `not-survey`, with `survey-sections.json` too. Take it as a lead, and look for the person's
  newest campaign site, its archive.org copy included. A copy that shows only a title is drawn by a script: open that one in Playwright.
- **Page empty to our fetcher:** check the site's robots file, then open the page in Playwright, one page at a time.
  A page of about 60 characters that is only a title is drawn by a script: it is not empty, and "nothing on topic" would be false. When robots
  allow it, its words also stand in the script file the page loads (`/assets/index-….js`); this is not for a page that refuses us.
- 🔴 **A page that shows only pictures can hold its words in its own data.** A voter guide made in Canva had no readable text, and we told the
  runner so; every answer stood in a data block inside the saved `.html`. Search the `.html` for a candidate's name before you call a page
  unreadable or ask a person to read it aloud (2027-01-02: six council members settled from one guide).
- **A 200 is not the page.** Look at the title and the final address: an old link can land on the paper's front page, and a
  "not found" page or an expired site can answer normally.
- 🔴 **Read everything the page says about the person, not only the quote.** On 2026-12-26 the page of a confirmed quote also
  reported an older, stricter signed form that three searches had missed. Give both acts to the blind readers.
- **Quote seen, and still not confirmable:** `approve-batch.ts --hand-checked "Name" --hand-quote "Name" "exact words"`. Always
  give the words: the profile prints them. For a roll call give "House roll call N (year), <bill>, <motion>: <Name> (<ST>) voted <X>."; for a bill, its deciding sentence. Without them it stores and prints "Quote checked". Either way
  write in the TRAIL that Claude opened the page, when, and under which yes.
  For a batch whose page a person's browser opened, give the verifier `--no-page-requests --rung-page-checked "Name"` in the
  rehearsal and in the write; without the first it asks the closed site again and can hang (library books, 2027-01-01).
- **The name check refuses a reprint: look for the original first.** A voter guide printed a middle name that our record lacks; the
  person's own archived page had the same words and the name as we have it. Never add a name to our record to pass a check.
- 🔴 **VOTE411 guides** (`onyourballot.vote411.org`) answer "Forbidden" to everyone, and the terms of the site forbid automated
  queries and copying without the League's written permission. Do not open them one by one: ask archive.org once, then list the
  people. The way in is a request to the League of Women Voters for a data export, one request for all topics
  (`.planning/research/s3-prep-2020-presidential-election/stage5/e64/LEAGUE-REQUEST.md`; not sent as of 2026-12-27).
- 🔴 **Barred by robots, refused, or a sign-in or human check:** do not try another way. Put it on the list below, hold only
  what rests on that page, and go on. Never ask Chris page by page: the list goes out once, when the topic is done.

1. **Keep the list as you go.** Every page that could not be read is saved when it happens: `blocked: <url> <title> (<why>)`
   in the search's `places`, or in the searcher file and the closed list when a script opens the pages. A lead without a
   page goes in a `leads-not-coded.tsv` (`state`, `who`, `lead`). 🔴 A page nobody read is never "nothing found".
2. **Build it** when the searches are done (and again any time; finished rows keep their result):

   ```bash
   python3 -I scripts/stage5/unread_pages.py list --topic <key> --words "<regex>" --out <stage5>/unread-pages.tsv \
     --codes <stage5>/codes --roster <stage5>/roster.tsv [--pages "<glob>" --saved <dir> --closed <json>] [--leads "<glob>"]
   ```

   `--words` are words that show a page may hold the person's view on **this question**, not words that only name the
   subject. Keep them in `<stage5>/unread-words.txt`. People already on a rung are left out.
   Write the words with a quoted heredoc: zsh's `echo` turns `\b` into a control character, and the pages lose their priority.
   🔴 **"Only on a tracker page" is a lead, not an end.** A tracker is never evidence, but it often links to the original: a
   signed candidate form, the person's own page, a bill. Save the tracker pages (robots file first), run
   `tracker_originals.py`, open each original, and check name, office and signature. On 2026-12-26 a public list of signed
   candidate forms was one click behind pages that seven searches had dropped. Look for the publisher's own list too:
   it holds forms of people the search never reached.
3. **Clear the plain misses first.** Read the titles of priorities 0 and 1 and mark the ones about something else
   `done --result skip`. Aim for 60 pages or fewer. Tell the runner the number, with the best five.
   - **Pages that cannot hold an answer** are plain misses too: dated before the event the topic asks about, or a group's own
     write-up of the candidates. On 2020-election, 80 people waited as "held" only for such pages, until someone sorted the
     list (2026-12-26). Sort by date and by who wrote the page before you ask the runner for time.
   - 🔴 **Before you list a voter guide, read what it asks.** Its pages for other topics are often saved already (`saved_pages.py`, `hand-pages.tsv`).
     On fossil fuels (2026-12-27) 212 people waited only for one guide, and 115 saved pages showed that its energy questions ask about climate, the grid
     and "support fracking", which place nobody on that ladder; three newsroom guides asked nothing near the topic. Rank such pages last, as `later`:
     the people stay "not written", never "nothing found".
     No page of the guide on file? Open two of its pages with the runner and look for the question before you ask for the rest.
     Look by election AND by kind of office: on school library books (2026-12-28) one guide asked its question on school libraries in at least 25 elections,
     mostly only of school board, university and city candidates. Of 1,533 people who waited for that guide, about 800 ran for an office it did not seem to ask.
   - 🔴 **Never ask the runner for a page that any topic already opened.** `list` leaves out every page saved by hand and writes it to
     `unread-pages.tsv.on-file.tsv`, with the place of our copy: read those copies. On 2026-12-28 three guide pages opened with the runner for other
     topics stood at the top of a new list, and two results had waited for them.
   - **Before you list a council's old roll call, check who sat then.** A 2017 county resolution was on the list for ten commissioners; none of them was in office in 2017.
     The same for a legislature: 178 people waited for Maine's roll calls of 2009, and three of them sat in that year (same-sex-marriage, 2026-12-31).
   - **Look also at the unread pages of people who fit no answer.** Their pages come after those of people without any result, but on fossil fuels
     a senator's and a governor's own words on drilling stood among them.
   - 🔴 **When a closed bill, vote or sponsor list opens, check EVERYONE it names, not only the people who waited for it.** On homelessness (2026-12-28)
     two Colorado bills were opened for 21 people. The same votes moved 16 people who were already placed to another rung, and two people filed as
     "nothing found" had voted. A council's sponsor list did the same for three more. Match the whole list to the roster by script, and give placed people the new act too.
   - 🔴 **`--words` must catch a paper's own phrases for the question.** The first list for 2020-election missed titles such as
     "questioned 2020 election", "claimed fraud in 2020 election" and "election integrity". Six useful pages sat at priority 3,
     and ten people were filed as "nothing found" beside them (2026-12-26). Read 100 titles of priority 3 before you trust it.
   - **"Connection failed" is not "read".** Ask once more, and for a newspaper that closed, try its archive.org copy and the
     paper that took it over.
   - A page that **may** hold words but is left out to keep the list short is `--result later`, never `skip`: it is still unread.
   - 🔴 **Before you file anyone as "nothing found", run `unread_pages.py check <stage5>/unread-pages.tsv --codes <stage5>/codes`.**
     It exits 1 and names the people whom an unread page still names. On 2020-election four were filed wrongly (2026-12-26).
     For each one, search open sites again first: two of the four had said it plainly in an official record.
     🔴 Run it a second time with `--words "<the topic's plain name and its near words>"`. The list for abortion was made with narrow words (weeks,
     viability, heartbeat), so 433 pages with "abortion" or "pro-life" in the title stood at priority 2 or 3, where `next` and `check` never look (2026-12-27).
   - 🔴 **A saved page with under 400 characters is UNREAD, never read.** Another topic had saved the questionnaires of a newspaper as
     21 characters ("refused"); the pages stood in the shared list as saved, no check named them, and people with a written answer
     there were filed as "nothing found" (abortion, 2026-12-27). `list` and `check` now read the shared lists of every topic: `list` adds
     such pages, `check --words` exits 1 for one that stands on no row, and it counts the questionnaires nobody read. `saved_pages.py
     save` says `UNREAD (short)`, and `find` prints how many pages of these people were never read (`<out>.unread.tsv`). Run `list`
     again before the last `check`. A page that is gone (404) is not on the list.
   - 🔴 **A short reason in a list ("words near the subject", "a campaign money pledge") does not clear anyone.** Before "nothing found",
     run `saved_pages.py find` with wide topic words for every person on the list and read each hit in full. On fossil fuels
     (2026-12-27) 256 people had such reasons; 60 came off the list again. Seven had words on or close to drilling on a page already saved
     (one: "Extend the offshore drilling ban"), two had joined a lawsuit, and the write tool refused three with a finding on file.
     A person who once sat in a legislature stays "not searched yet" until the votes from that seat are searched.
   - 🔴 **Read the page an older season cites before you write a blank.** The write tool's dry run lists each such person under
     `OLDER SEASON PLACED THEM`. In guns step 62 three searches never brought the council release that carried a Season 2
     placement, and two blind readers said "fits no rung"; with the release both said rung 3. Look this up before the searches,
     give the page to the readers, and never change the older season.
   - **Look in the Congressional Record** for members of Congress: `govinfo.gov` lets our tools read it, `congress.gov` does not.
     One hour of speeches on 2026-01-06 gave words of four members.
     Use `record_speeches.py` (see "Federal own words" above).
   - 🔴 **Run `check-explained.ts --codes` again after the last page is filed, not only after the write.** Another topic's session can file
     a person's words under this topic in between. On 2020-election (2026-12-27) a questionnaire saved by the guns session an hour after
     the "nothing found" results were written claimed fraud in 2020; only the check after the next merge of origin/master showed it.
   - **A page that is gone (404)** needs no runner: try its archive.org copy first (item 8, "Page gone"), through `page -- save`, one request at a
     time: plain `curl`, or several at once, gets "too many requests" (429).
4. **Open them together.** This part needs the runner present. An unattended run finishes everything else first, then ends
   with the list and one `NEEDS CHRIS` line for it; no other step waits for it.
   🔴 First ask whether another topic already opened it with the runner: `npm run page -- save --url "<address>" --topic <key> --people <ids>`.
   `ON FILE` = read that copy and do not ask the runner. (2026-12-27: Chris was asked for two iVoterGuide pages that voting-rights
   had opened with him that morning.) A finding read on such a copy has the method `hand-saved`, never `curl`.
   - 🔴 **Before the list is shown, take off everyone who has an answer on file.** Search all saved pages by person first (`find --person`, voter
     guides above all: the same guide is saved by many topics; three people on healthcare, 2026-12-31).
   - 🔴 **Save the page's whole text, folded parts included.** The visible text of a page misses what sits behind a heading
     that opens on a click. On healthcare (2026-12-31) four of about 60 opened pages looked like "headings only", and the saved `.html`
     held the person's words on the question; one of the four placed the person. Before you write "nothing on this page", search
     the `.html` too, scripts and escaped text included.
   - 🔴 **A Ballotpedia copy of a campaign site is a lead, never a source** (ruling "Ballotpedia is cited only for a Candidate
     Connection survey answer"). Its footnote names the original page: read that page, or its archive.org copy, before the readers
     start. On healthcare the copy and the original differed: the copy gave the older words, and the newest archive copy placed the
     person on another rung. A site that bars us stays closed in the archive too: open it with the runner.
   `unread_pages.py next` gives the page; open it in the visible Playwright browser, one page, then wait. The runner
   says go on, skip or stop. A sign-in, a payment or a "prove you are human" page is the runner's to do or to leave;
   never get round one, and never loop over the list by script.
   - 🔴 **Sites that bar Claude are on this list too, voter guides included.** Tell the runner that those sites ask Claude to
     stay out; when they still say to open them together, open them (Chris Andrews, 2026-12-26). Never without the runner,
     and never by script. A rule in a note that says "never" is Chris's only when it quotes Chris: that day a session's own
     words were taken for Chris's, and eight useful pages were left closed.
   - 🔴 **A voter guide has one questionnaire for each race.** The bare address of a person (`ivoterguide.com/candidate/<id>`) shows
     one race only. Before you write "did not answer", open the page of every other race the person ran in
     (`/race/<n>/election/<n>`), primaries too. On abortion (2026-12-27) one member of Congress had left three questionnaires
     empty and had answered the fourth, and that answer gave the placement.
   - 🔴 **A page found by a name search belongs to a person only after its title was compared with the name.** Compare full name, state
     and office. On school library books (2027-01-01) 2 of 4 guide pages and 5 of 5 news pages opened in a trial were not about the
     person they were listed for, and 14 of 17 doubtful guide addresses were somebody else's. Two traps in a script: a title holds
     `&#x27;` for an apostrophe (O'Brien looked like somebody else), and a surname alone matches anybody (one Hunter Smith page was
     listed for five people). The reverse trap: a guide page for a whole race ("House District 24") names nobody in its title and is
     still that person's questionnaire. Match it by race, or its people are filed as "nothing found" beside an unread page.
   - 🔴 **Read an opened questionnaire whole, and match its name against all our people.** The answer can stand in the comment under
     another statement. The page can belong to an official it was not listed for, also one who already stands as "nothing found"
     (library books, step 37: four answers that a search of single lines had missed).
   - 🔴 **A guide page with an answer has sister pages for the other races. Look them up at once, against the roster.** The guide asked
     every candidate the same question. On 2020-election (2026-12-26) three guides had 12 sister pages with the answers of 8 more people:
     6 of them stood as "nothing found" and 2 as explained. Start from the guide's own index page or its address pattern, open the pages
     of every race with someone on our roster, and read all the answers. `unread_pages.py done --result words` on such a page
     refuses to close the row until `--sisters "<n opened, who>"` (or `"none: <why>"`) says what you did.
   - 🔴 **For a person who is held, go through ALL their unread rows, also those of priority 2, 3 and `skip`.** The priority comes from
     the title, and a title often hides the words. On 2020-election (2026-12-27) two of 112 held people had words on such rows, under
     "Does Utah need a new 'independent' state agency to oversee elections?" (`skip`) and "Officials say county elections are safe"
     (priority 3). Also use the site's own search when a guide address is dead: that found the newer guide page of one person.
   - **Browser in use by another session:** never stop it. Open a second visible window with its own profile folder.
     `scripts/stage5/page_window.cjs` does this: `window --profile <name>` in the background, then `open` for one page at a time. Send the
     pages to the store after: `npm run page -- save --manifest <folder>/manifest.tsv`.
   - 🔴 **A page that looks empty may still be loading.** Some sites answer 202 at first and show their text seconds later. Wait and
     read the page again before you write `closed` or `nothing` (`page_window.cjs open` waits up to 20 seconds more).
   - 🔴 **A site whose security check comes back after it was passed goes to the person's own browser at once.** Do not try it again in our
     window, and do not open its other pages there. Put its addresses on a separate list for the person's normal browser. (healthcare, 2026-12-31:
     four sites sent the check round and round; the other sites did not have to wait for them.)
     `scripts/stage5/save-from-own-browser.sh <out dir> <url>` does one such page in the person's own Vivaldi (macOS): it opens the address, saves
     it with the browser's own save command and closes only that tab. Only with the person present and their yes for those pages; exit 3 is a
     human check or a block: stop there. With a long list, open up to six pages at once, **each from a different site**, and never two of one
     site (69 pages done this way on 2027-01-02). A PDF is kept as the PDF with its text. An article address that lands on the site's front page
     is refused: four aol.com addresses were counted as saved articles and held only the front page. Do not try aol.com again; look for the
     paper that wrote the story. It also serves archive.org copies of sites that no longer exist, which our tool
     refuses because there is no robots file left to read.
     **When archive.org answers "suspected bot traffic" (429, also on its robots file), stop asking by script** and, with the person present
     and their yes, open the page this way (2027-01-01). No person present: list the page as waiting. Run the script itself or with `zsh`, never `bash`.
   - 🔴 **One page of a site, then look, then the next. Never queue addresses.** `page_window.cjs open` puts a human check, a block page or a
     short error page in `<out>/refused/`, leaves it out of the manifest and ends with code 3: a script that opens a list must end there. On
     2026-12-31 three requests had gone to vpap.org before anybody saw its check. The runner answers it in the window; then open the same
     address again, a few seconds apart. Say which tab waits, and bring that tab to the front.
   - **Judge a page by its words, not by its status or address.** One site answered 403 and showed the whole article. A candidate's old address
     answered 200 and was a gambling site: never cite or save such a page, and look for the archive.org copy of the campaign year.
   - **Council files hide the votes in a folded part.** On lms.lacity.gov the names stand only in the `.html`; the linked "Council Action" PDF
     prints the same vote, and the resolution PDF prints what was decided. Save all three, and count the names against the printed total.
   - **Try an address you guessed last.** Open the listed address and the links on that page first. On fossil-fuels (2026-12-27) a
     guessed vote sheet address gave "access denied", and the bill's own page linked the right one.
   - 🔴 **Put council and county sites that refused our tools on the list, and do not tell the runner to skip them.** "A local vote alone
     places nobody" is true, but the vote still turns "nothing found" into an explained record. On guns (2026-12-27) the session
     advised against opening the last three; all three opened, and seven people changed. Say what a page can change, then let the runner choose.
   - **Where the minutes were on those three sites.** Leon County FL: the county site links to the clerk of court, whose list
     (`leonclerk.com`, Board Minutes) fills a few seconds after the page opens. Bend OR: the list is on `bend.granicus.com/ViewPublisher.php?view_id=9`;
     a Granicus `MinutesViewer.php` link can end in a Google viewer, and the `url=` part of that address is the PDF itself
     (`DocumentViewer.php?file=…pdf`). Spokane WA: the roll calls are in the weekly Official Gazette (`my.spokanecity.org/opendata/gazettes/`), one to
     three weeks after the meeting. Its first page answered 403 and loaded when opened once more in the same window. Try once more, then stop.
   - 🔴 **On Vote Smart, read the "By:" line before anybody gets the text.** The page stands on one official's list and can still be
     somebody else's article (both texts read on fossil-fuels, 2026-12-27). Never ask the runner to compare names: save all the
     pages first, then match each "By:" line with our list by script.
   - 🔴 **A Vote Smart page is a pointer, never a source** (ruling 2027-01-01). Each statement ends with a `Source:` link to the page the
     words came from. Open that page, or an archive.org copy of that same address, and read and cite it. Do not cite Vote Smart and do
     not take its copy at its word. Look for the words themselves: the live page may have changed since (healthcare, 2027-01-01: of
     three originals tried, two were gone and the third no longer held the sentence on Medicaid). If neither the original nor an
     archive copy can be read, the words are not used; the person's page is one nobody could read, not "nothing found".
     `source-store validate` refuses a new finding on a Vote Smart address and `check:stance-sources` a row that cites one.
     An original can lead to a picture (a placeholder of a closed site): `page save` now says EMPTY, and nothing was read.
   - **A council file you cannot find by address:** `npm run council` with its number (`--file`) or its words. When it says `COULD NOT CHECK` and names a
     `Legislation.aspx` page, the data service wants a key and the public page is open: `page_window.cjs search <name> <that page> --words "..." --year "All Years" --out <abs dir>`:
     the page's default is this year only, so an old vote looks missing. Not on a site whose robots file bars us.
     A browser name is used on `<city>.legistar.com` and `webapi.legistar.com` only (founder's decision, 2026-12-29; `src/lib/councilSites.ts`).
     `legistar1.com` bars bots: a person opens its papers.
   - **A council site is closed to us:** ask who else must publish the same act. Long Beach's oil plan stood whole, with the vote, in
     the State Lands Commission's report (fossil-fuels, 2026-12-27).
5. **Save what the page says.** Copy the person's own whole sentences, with the question they answer, the date, the
   speaker and the address. A reporter's words about them are not evidence. Import them as a finding whose `note` says it
   was read with the runner on that date, then `done --result words`. Other results: `nothing`, `not-them`, `closed`, `gone`.
   A site that bars our tools stays barred at save time too: the fetchers refuse it before any request. They read each site's
   robots file for Claude's own names, archived copies included (2026-12-27), and the verifier then reports `robots_disallowed`:
   that is this list's work, never a broken link. `REFUSED_FROM` in `scripts/lib/barredSites.ts` and `scripts/stage5/_barred.py` holds the
   sites where the store refuses a new finding that no person saved; add a site with today's date, and older findings stay valid and counted. Put the text from the
   saved page in `<batch>/pages`, and count the quote check in the token estimate.
6. **Code, write and explain** these people as any others: two blind readers, never the person who opened the page. Our
   checker cannot fetch the page again, so a placement goes through `approve-batch.ts --hand-checked`. That flag says a
   person saw the words on the page: use it only for rows of this list with result `words`, or for a page a session opened
   itself under "First, try the page yourself", with the TRAIL line.
     It takes a row that cites **one** page only (a vote and its law on two pages: keep the vote page, quote only that page, and say
     what the law does in plain words; common surnames such as Hernandez always need this). Before the import, cut such a row to the page with the deciding words; the other
     pages stay in the store. A row with two pages is refused after the import, and must be closed and sent again.
   - **A placed person who now fits no rung** needs two files in the write batch, or the old rung stays in the draft beside the new
     outcome: `blank-replaces-chair.json` (["<Full Name>"]) and `blank-required-urls.json` ({"<Full Name>": [the pages both the old
     and the new code rest on]}). Without them the blank row has no source and `approve-batch.ts` refuses it. Read the answer row back
     (guns step 67).
7. **A blank over an old rung whose own source is such a page** (ruling 2026-12-24, voting-rights): open that exact address
   by hand, save it with its `Address:` and `Opened:` lines, list it in a manifest, and run the verifier with
   `--hand-opened <manifest>`. The program takes the page as examined, never visits it, and writes the date on the review
   row. Blanks in a draft season only; a missing file, a changed file or another address stops the run
   (`scripts/lib/handOpenedPages.ts`).
   When the old page is a **bill page on a site that refuses us** and nobody will open it (ruling 2026-12-24, abortion),
   read that bill's text through `npm run bill-text` and list the page in `<batch>/closed-pages.json`
   (`scripts/lib/closedPages.ts`). The verifier then does not look for the page and prints `NOT OPENED`. The page still
   counts as not examined, so the blank waits for an approval by name. Say in the reasoning that the page was not opened.
8. **The order on every page** (live sessions, 2020-election 2026-12-24 and gun-policy 2026-12-26): open it, take a picture
   and **look**, scroll and look again, and only then read the text by script, when no box asks to sign in, register or
   pay. A page often shows its box only after scrolling. 🔴 A script reads text hidden under such a box: text read that way
   is not saved and not used.
   - 🔴 **Run `locked_text.py <saved HTML>` on every page a script opened, before the blind readers.** LOOK means: open it in
     the browser first. Archive.org copies carry the lock too. On 2026-12-26 three people were read and sorted from an
     archived questionnaire whose answers a reader sees blurred; the browser look for the approval found it, not the script.
   - **The picture is only for this look.** Keep it in the scratch folder and throw it away. **The proof is the saved page**:
     the HTML and the text, with `Address:` and `Opened:` lines (who was present), in `<stage5>/pages-opened-<date>/`. A saved
     page can be searched, a script can compare every quote with it, and it shows who says what. It costs no tokens until it
     is read, and then only the matching lines are read; every picture is paid for in full. (Chris Andrews, 2026-12-26. It
     replaces the rule to keep a picture of each quote, made when pictures were the only record and showed headlines.)
   - Before leaving a page with words, check by script that each copied quote stands in the saved text, next to the speaker's
     name or under the question it answers. A page with several people's answers needs the name above that answer, not only on the page (2026-12-28: a Virginia page, two candidates).
     🔴 Run `python3 -I scripts/stage5/name_on_page.py <quotes.json>` on every quote before the blind readers. It lists a quote whose
     person is not on the page by first name and surname together, or is named only far below it. Open each page it lists: nicknames
     are harmless. On 2026-12-28 five people held another person's words; two were in the
     draft, both passed by two blind readers. Later that day four of 95 cited homelessness quotes were another candidate's although the
     right full name was on the page. The tool now lists them too: OTHER SECTION (the last candidate heading above the quote is somebody
     else's) and TWO COLUMNS (the saved text runs two columns together; look at the page as a picture). OTHER AUTHOR is a post on the
     person's own site with somebody else's name on its author line ("Posted October 24, 2025 By ..."): an own site also carries guests,
     students and reprinted news, and only words in quotation marks beside the person's name are theirs there. On a Congressional Record page it
     finds who has the floor where the words start. 🔴 WRONG SPEAKER there is never harmless, except in a list of signers or a vote list:
     this file called Record pages harmless, and one senator held the words of the next speaker. Before a topic closes, run it on the
     quotes of the older steps too. A clean list is not proof: on
     a page with several people, read upward from the quote to the nearest name. A quote that fails this check stays off the voter page. Keep a picture as proof
     only where the words are inside an image.
   - **Save the whole page, not only this topic's lines,** and add it to the store for all topics (`npm run page -- save --manifest`,
     [SOURCE-STORE.md](SOURCE-STORE.md) "Web pages"). A questionnaire answers many topics: store each answer under its own.
   - **Folded sections** are missing from the visible text: read them from the saved HTML. That is allowed for a plain fold,
     never for text under a sign-in or payment box.
   - **Check who is speaking before you use a statement.** Read the byline: one listed page held another member's statement.
     Some news sites change the address while you scroll, and load the next story below: save the address you opened, and take
     words only from the story you opened.
   - A newsletter, prize or donation box with a plain Close button may be closed. A box that takes closing as agreeing to
     terms or cookies is the runner's click.
   - Use **one** working tab (two at most), and leave a page that waits for the runner in its own tab. Four pages loading at
     once froze the browser for minutes. A script that finds its tab by address must stop when the tab is gone, never fall
     back to another one: that saved the wrong page under a person's name.
   - On a video page never run a script that scans the page over and over (it froze the player). Never save a picture that
     shows the runner's own account.
   - **A recording with several speakers:** separate the voices with On the Record's own step (`src/diarize.py` in the
     `on-the-record` repo, run locally from its `.venv`). Publish nothing and enroll no voice. Name each voice from places
     where the host calls a guest by name and the same voice answers, check it at a second place, and run once with the number
     of speakers and once without: both must agree. (`run_local.py --compute modal` ignores `--num-speakers` without a word,
     so a second Modal run always agrees: give the number in a local run. Set `CS_DATA_DIR` to a folder of your own and pass
     `--no-publish`, so that no voice is enrolled.) Only that person's lines count, never a line where two voices overlap. The
     words come from a machine transcript, so have a person listen before a quote is shown to voters.
   - Read what **everyone** on the page says, not only the listed person, and match names against the roster. A survey, a
     signed letter or a joint statement speaks for many people at a time: one letter had 71 signers, and 25 of them had no
     position. For an old letter match on name and on the district of that year.
   - 🔴 **For mayors and council members, look for the letters of their groups first** (U.S. Conference of Mayors, National League
     of Cities, a state's mayors' alliance), before searching person by person. `letter_signers.py <letter.txt> --roster <roster.tsv>
     --codes <codes>` lists who on our roster signed; check the city and the office of each. Read its LOOK lines too:
     nicknames and second given names ("Ray" for Raymond, "Kimberley" for Kim). In guns step 67 they held six real signers that the
     exact match missed. First leave out people who lost their race or left office. In guns step 63 two letters placed 11
     of the 14 people placed. Store the letter as a `record` with act "signed" and the demand as its passage (codebook Q8), never as
     `local_record`: that is a city's own ordinance, resolution or vote. The letter's demand must match the rung by itself. When
     it names no bill number, the row's `evidence_type` is `statement`, and evidence.csv needs one more snippet per person: the
     signature line as the verifier reads the PDF, so that the tool can tie the name to the page.
     Two-column signature pages: our saved text runs across the columns and the verifier's does not, so cut the line from the
     verifier's own fetch. A RE-RESEARCH row in the step 12 dry run is a stop: fix it or hold the person before the write.
     (fossil-fuels step 32, 2026-12-27: five seats were written, sent back, undone and written again)
     Mississippi's printed bills have the same trouble on page 1, where the sponsor's name is: the two readers put the line numbers in
     different places. `verifier-pages.ts <batch>` saves the verifier's own reading of those PDFs; its header says how to go on from there
     (fossil-fuels step 36: 3 of 3 people came back RE-RESEARCH, and all passed after it, with the same threshold).
   - Copy a list on a page **one item a passage**. Text copied over two items ("...programs.• I do NOT...") passes our own page check and
     is then "not on the page when re-fetched", so the words stay off the page. In guns step 64 that hid the words of two people.
   - Read what the draft already holds for each person first. The page may already be cited, and a full statement may hold a
     sentence the cited article left out.
   - Page gone or site expired: first look for the same title on the same site. A redesign moves every page at once: one member's site
     went from `/posts/` to `/media/press-releases/`, and all six cited pages were there (2026-12-27; one address had changed a letter
     too, so read the site's own list). See the quoted words on the new page, then change the link. Not there: try its archive.org copy once.
     House sites have a title search: `/media/press-releases?title=<two or three words>`. In the new addresses "u-s" is "us" and
     "gottheimers" is "gottheimer-s".
     🔴 One dead link often means that the whole site moved: open the others. If so, search the findings of **every topic** for that site and move them all in one go. Asked
     for 5 links, we found 12 more, one the only source of a placed person (2026-12-27). A new link gives an own-words finding or a record a new
     id: carry it into `codes`, `codes-final` and `coded-summaries` of each topic, and change the draft's `sources` and stored quotes in
     one transaction with an undo test. When no text changes, no batch and no text checks are needed.
   - Page behind a sign-in: search once for the person's own words on a site that
     is free to read (an official's own news room first), before closing the row.
   - A blanket yes from the runner covers opening and reading. It never covers a name that is not on the paper.
9. **Rows that ask to confirm a name.** Look in our own database first (`legislative_bill_cosponsors`,
   `legislative_bills.sponsor_id`), then save the legislature's own sponsor list in `official-records.json` as the public
   source. A bill's text may end its list with "and others"; the bill's page has them all. Three people waited for a page to
   be opened by hand while our database named them.
   - 🔴 Cite the **https** address. The checks take no other address as official, and an `http` one was refused as
     "too short" (GA SR 5).
   - A name missing from a court paper may be in a companion paper of the same filing: look there before giving up.
   - A letter is the person's own act only when their name, letterhead or signature is on it. A website that says who wrote
     it is not enough.
   - Save the text of every bill cited: `npm run bill-text -- get`.
10. **Keep a come-back list** (`.planning/todos/<topic>-COME-BACK-LIST.md`): each closed or gone page with the person, why it
    failed, and where else the words may be. Remove a line when the words are found.
11. Report how many pages were opened, how many held words, and how many people moved.

## Closing a topic: the last steps, in this order

From `backend/` of a copy that holds the newest `origin/master`. Each part must pass before the next.

**1. Nobody is missing** (section 7b and "Before a topic closes" hold the detail).
- `check-explained.ts --topic <key> --codes <stage5>/codes` exits 0.
- `no-result.ts --topic <key> --reasons <stage5>/no-result-reasons.tsv --out <tsv>` names nobody without a reason. It reads working
  files, so it runs before part 3.
- 🔴 **Its line `PAGES NOBODY READ` is the start of the last list of pages to open with a person (section 9).** Add `--pages <tsv>`, ask our own tool for
  each address once more (`npm run page -- save --urls <tsv>`), rank what stays closed, and offer the whole list. A reason on file explains the gap; it does not
  close it. Healthcare (2026-12-31) was closed twice, and its last list named one site, because each list was made from that step's own people;
  274 people still waited for 194 closed pages, among them opinion pieces on health insurance under the person's own name.
- 🔴 **Search the pages that other topics saved after your own search, once more, right before the topic closes.** Run
  `npm run page -- find --words "<the topic's words>" --people <everyone without a result or with "nothing found">`, and read the hits on pages whose
  file is newer than your last search, by anybody. "Nothing found" is true only for the day of the search. On healthcare (2026-12-31) pages that
  other topics had saved, most of them after our search, held own words of 12 people. Eight were placed, and four of those eight had been written as
  "nothing found". A whole-roster run takes about six minutes: start it early and in the background.

**2. Every page is in the store.**
- List and save the cited pages that have no copy (SOURCE-STORE.md "Web pages": the `link --out` block).
- `npm run page -- check --topic <key>` exits 0. Write down how many pages "have no saved page".

**3. The files leave the Mac** (SOURCE-STORE.md "Working files of a closed topic": read it first, above all what is left out).
Only when no session uses the topic's folder and no other topic is reading it.
- 🔴 **Storing may start at once; deleting waits until 24 hours after the last page was saved.** `save` only adds copies, and a second `save` stores only
  what is new, so run it the same day. Every page saved later starts the 24 hours again: first finish the list to open with the runner (section 9).
  The runner may waive the 24 hours when present (2026-12-31), never the proof: no session uses the folder, a new `save`, the list on master, `page -- check` and
  `verify` clean, and a `free` plan that says 0 files "are not stored in this form".
- 🔴 While it waits, mark the step `[h]` in the topic's NEXT file, with the hour from which it may run. The step runner does not read dates: left at `[ ]`, it
  used up all three of its sessions on the step within ten minutes and gave it up (same-sex-marriage, 2026-12-31).
- `npm run page -- verify`, then `npm run page -- tidy --go`: page originals older than 24 hours go, their texts stay. This needs no yes: each was proven in the store.
- Write the topic's two lists in `TOPICS` of `research_copies.py`, with its test. LegiScan and Open States files are never stored and never deleted.
- `python3 scripts/legiscan/research_copies.py save <topic folder>`: packs, stores, reads back.
- A topic opened again for a step gets this command again when it closes: `save` stores only what is new or changed.
- Commit the changed `research-copies.tsv` and get the PR merged. Without that list nobody finds the pieces. If you may not merge, leave the PR
  open and stop here: nothing is deleted before the list is on master.
- `python3 scripts/legiscan/research_copies.py free <topic folder>` prints the plan. Read it, and write its size and what goes in the TRAIL.
  `--go` deletes. For a finished topic it needs no separate yes (approved 2026-12-30), because it deletes only files whose stored copy was
  read back equal at that moment. 🛑 Do not use `--go`, and ask, when a check of part 1 or 2 fails, when a piece does not read back equal,
  or when the plan names a LegiScan or Open States file, a page text, or a file another topic reads.
- After `--go`: `npm run page -- check --topic <key>` gives the same number as in part 2, and one `restore` of a piece with `--root <test folder>` works.
- Write at the top of the topic's NEXT file what left the Mac and the `find` and `restore` commands.

**4. The tracker says 7 of 7.** Set the topic's `done` to 7 in the tracker's `progress.json` and rebuild `data.json`. Then run `closing-check-all.ts`
(section 7b): the topic must be among those checked, not on the line `NOT CHECKED`. The repeat check reads only topics at stage 7.
Same-sex-marriage was closed at stage 0 and library books stood at 4, so the repeat check passed over both (2026-12-31).
