# Stage 5 checks, by the moment they apply

From the lessons review of 2026-12-26 (173 lessons, seven topics). Each line stands here because its absence cost a wrong
result, a wrong "nothing found" or a lost run. **Read the part for the step you are on**; [STAGE5.md](../STAGE5.md) has the
method itself.

## Before the topic starts

- **Write the missing rulings first.** List the common acts in the topic's flagged bills that no ruling names. Procedure is
  the usual gap: length, renewal, appeals, who may file.
- **Say how plainly words must state each rung**, with one made-up sentence that counts and one that does not. Test the
  notes on 10 people with two readers before the full coding.
- **Start check:** the answer key agrees with the law; folder and topic key resolve; every tag is in the schema; no topic
  note contradicts the codebook.
- **Bill list:** build a state's list from what the rungs do and from the words of the text, not from a subject tag. Add
  bills with an empty summary or a very short title, and check the list against bills that searches for people name.
- List the votes on file that carry no names (`openstates/coverage.py`): that is a gap, not a "no".
- 🔴 **Scan state resolutions before any web search.** They are not in the bill table. Search their titles on disk (Open States)
  with the topic's words, get the texts with `bill-text`, and read the whole paper, preamble included. On border-security this
  came at step 32: 520 people with nothing found had backed one, and one preamble clause placed 17 sponsors.

## When a bill is read

- 🔴 **Prove a cut text is complete, by script:** the first section, every heading on the topic, the sentence that does the
  work, and every exception. Two readers who agree do not prove it. Before you call a bill silent, read its exceptions and
  the sections it refers to. In one wave 23 of 57 answers changed after a better cut.
- Read the heading and address of a text, never its label: "introduced" stood on enrolled texts.
- **Settle in writing every doubt that both readers raise**, also when they agree, and every split a small test left, before
  the bill gets a rung. For a resolution that cancels a rule, look at its sponsors' other bills.
- **Same bill filed again with other terms:** for a person who backed both, the later version replaces the earlier one
  (`superseded-by-later`). Two **different** bills follow codebook V5 rule 4: a newer, milder act does not cancel a stronger
  one. Say which bills are the same in the annex. Before the first write, list the people whose newest act is on another rung.
- **One chamber, two passage votes:** look for a motion to reconsider; only the last passage vote counts. Leave out
  procedural roll calls (table, recommit, refer). Match an amendment's roll call by the amendment's number.
- "Against the" is not a No vote. Read a No only from "voted against", "voted no" or "voting against".
- Sponsors: link federal ones by bioguide id and stop on an id that matches nobody. In a state, compare one bill's first
  page with the sponsor list on file before any text says "sponsored": some lists call every signer a prime sponsor.

## When people are searched

- **Order for a person with no vote:** saved pages of every topic; papers many people signed; surveys and voter guides that
  asked everyone; public lists, as leads only; searches by name last, after a random trial with a mark set first. Trials
  by name placed 0 of 80, 0 of 80 and 0 of 107 people.
- **Test the search wording** on 16 to 20 people whose own words we hold, mixed with people who have none, the pass mark
  set first. Methods in use found 3 of 7, 3 of 8, 9 of 16 and 28 of 40.
- 🔴 **Never put a date limit in a search brief.** Collect words from any year, with their date and the office held then; the
  coding rules decide what counts. A limit on border-security meant opening about 16,000 saved pages again.
- **Two jobs:** searchers save addresses only; a script opens each page once and cuts the passages. Count searches from the
  run's log, never from the searcher's report. Name no model in `exam.json` for a web-search job.
- 🔴 **A paper many people signed is read once, in full, and applied to every signer by id.** Signing is an act (`record`),
  though it is not anybody's own words. Count the signers on the paper and write the number in the note. Look for every
  roster name in it. Search once for a signer who denied or withdrew; if you cannot tell who, hold everyone it could be.
- **One page of a questionnaire means a set:** list all of it from the outlet's index or sitemap (robots.txt first), and
  match surname and district as well as the full name.
- **Small local bodies:** also search each county and act (resolution, ordinance, sheriff's statement), and open the
  official copy. Read signatures on the page image when the text layer drops them.
- By default block profile, election-result and campaign-finance sites that only fill the results, unless they ask about
  the topic.
- Meeting portals: one request at a time, only for a city known to use the portal, and stop at the first refusal.
- 🔴 **Before anyone is "nothing found":** look for every listed name on every saved page of every topic, also pages saved for
  somebody else (full name, or surname near the topic's words). First prove that the scan finds a known person. One such
  scan gave 88 people of 5,648 a result. Where a page says a vote was unanimous, or names every No, record each member
  who sat then. Report "not found with N searches", never "has not spoken".
- A lookup by name fails when the name fits two people or the office does not match. Compare first and last name, without
  middle initials. Give two people with one name their own batch.

## When people are coded

- 🔴 **Give readers every stored passage; never filter by words.** Check by script that each passage the present result
  cites is in the pack, in full. When both readers contradict a saved result, look first whether they had it. 487 passages
  of 285 people were once hidden.
- **Check the name on the page before readers are paid.** If it fails, look for a checked spelling for `alternate_names`,
  then for a longer passage with the full name. Run a slow page once more.
- A reader without tools can open nothing: the codebook, rulings and texts stand in its prompt, and the command that
  prints the prompt checks that each input exists and holds the expected number of items.
- **Choose acts by their number, words only for quotes.** Before readers start, count the people kept for each known bill and
  compare with its full list of sponsors. A search for a program's name once missed two bills, the main act of 25 people.
- **An act that counts on one side only:** list who has the act on each side, and look where other evidence places the people on
  the side that gets nothing. Give a theme check the evidence, not our notes: the notes repeat the rule under test.
- **After any hand edit of code files** run `ladder-health.ts`, which names each file that fails its check, and set
  `evidence_basis` again when `finding_ids` changes. `check-explained.ts` compares only outcome and rung: 16 files stayed wrong for four days.
- When ids change, map old to new for one person at a time.
- **Report a sample check for each rung**, never only as a total; if one rung fails, check everyone on it. A check matched
  20 of 20 while 3 of 24 on one rung were wrong.
- **A pack for blind readers describes a bill from the settled bill table, in the version the person joined or voted on**, and holds
  the topic's rule for bills with several subjects. A pack made from a raw reading of the committee version gave a cosponsor of the
  introduced bill a rung, and both readers agreed on it (border-security step 42). Put five made-up people with known answers in it.
- Never mix a sample of one group with a full count of another in one share: scale the sample, or give no share.

## Before and after a write

- **Compare the rung in each code with that bill's rung** in the bill table and in every later reading. A difference stops
  the write. The page that carries the rung must itself be verified: another good page of the same person does not do.
- Local batches: by state, own words and votes together. A batch of own words alone is refused.
- Never approve while an undo test of the batch runs. Start the next write only after APPROVED and a finished undo test.
- After a refresh, read `evidence_removed` and `sources_removed` in `publish-report.json`; repeat until each is explained.
- The writer cannot leave one person out: write the big batch first, then the corrected person, then read them back.
- **When a rung or ruling changes:** search the coder rules, notes and tools for the old wording in the same pull request;
  then list the old "fits no rung" results for the old reason and code those people again.
- Merge a store by entry, never by copying a whole store over a branch. Look a bill's id up before you make a new one (HB
  124 and H 124 are one bill). File evidence when each step ends.

## Summaries

- When a checker refuses a sentence the bill table supports, read the full text with its struck words, and correct the
  **reading** if it is wrong, not only the sentence.
- **The `motion` field holds the name of the paper, nothing more.** When it describes the paper in our words, take that part out
  of the check pack, or a sentence can pass on our word alone. Without it, checkers found six passages too short.
- Leave out coded people who have no draft row, and write the reason for every hold when you make it.
- A fact given to checkers as settled carries its table and id, or its official page.
- A scripted opening line counts only votes that count; when none does, say the votes do not show which way the person leans.
- Plant wrong speakers with real people from the same page or body; an invented name is too easy to catch.
- Name a crime as a felony or a misdemeanor, without its level number: the lint reads "Level 5" as ladder wording.

## When listed pages are opened with the runner (STAGE5.md section 9)

- **An automatic connection check** ("Robot Challenge Screen") may clear by itself: wait, touch nothing. If it asks for a click
  or an answer, it is the runner's, or the page is closed.
- **The session that opened the pages does not judge them.** It saves and registers them, writes what each gave, and leaves the
  judging to a new step. Opening needs the runner; judging does not.
- **Settle a reprint before the readers see it.** A copy of a report on a site that bars us is a lead: look for the original or a
  recording first. Two readers who count the words do not make the copy a source.

## Cost and unattended runs

- **One cost table, every model:** input, output, the helper that reads web results, and a second round. Measured: about
  15,000 tokens for one web search with its helper; 220,000 to 330,000 for one Opus coder batch; 17,000 to write a summary
  and 20,000 to check it. After each group add up all models, and refuse a round that would pass the stop. One step's
  helper used 21.8 million tokens nobody had counted.
- For a trial of two, put only two rows in the jobs file.
- Start unattended commands with input closed (`</dev/null`) and under `caffeinate`.
- A session without page tools rebuilds the tracker's data only; publishing waits for a session that has them.
- Read the function that does the work before you tell the owner what the site can or cannot do.
