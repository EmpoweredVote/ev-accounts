# Stage 5 batch tools

The tools behind the Stage 5 write recipe: `.claude/skills/season-topic-prep/STAGE5.md`, step 7. Each one takes
the topic, state and season as arguments; none hard-codes a topic id, a season id or a worktree path. They were
moved here from the voting-rights batches (2026-10-29/30) and replayed on the Indiana batch `in-01`, matching its
outputs file for file. The tools the gun-policy batches added (2026-11-03/04) were moved the same way and replayed on
copies of those batches (`federal-01`, `tx-01`, `va-01`, `pa-01`, `in-01`, `ma-01` and the held follow-ups), matching
the research-folder versions file for file.

Run them from `backend/`: TypeScript as `ADMIN_INGEST_TOKEN=placeholder npx tsx --env-file=.env scripts/stage5/<tool>.ts`,
Python as `python3 -I scripts/stage5/<tool>.py`. `<batch>` is the batch folder, `stage5/write/<unit>-NN/`.

| Step | Tool | What it does |
|---|---|---|
| 3a | `scan_bills.py <ds_root> <XX,YY> <out.json> --topic gun-policy` | the topic's bills in a state's LegiScan datasets, with sponsors and votes (moved from the gun-policy folder's `scan_gun.py`; same output on GA and MO) |
| 3a | `sponsor_cover.py <bills.json> --state XX --roster <tsv>… --core <json> --ds <dir> [--idmap <tsv>] [--since 2017] [--candidates <json>] [--triage <json> --write <json>] [--refile-tolerance 0.02 \| --keep-refiled] [--refiled-out <json>]` | every non-resolution topic bill a roster member sponsored that is not core yet; writes candidates for an Opus title triage, then core + the "fill" bills (refuses while any is untriaged); prints people matched by name: these are leads, never `idmap.tsv` lines (`link_check.py` writes them to `idmap-leads-<xx>.tsv`). **Re-file trim** (default on): among "fill" bills of one title and prime sponsor, keeps the newest, and an older copy only when it adds a roster sponsor or its introduced text's size differs by more than the tolerance; dropped copies → `<write>.refiled.json`. Missouri: 277 → 213 (2%), 165 with text ignored (`--refile-tolerance 1000`); the hand script kept 163. **Text fill only where it can matter** (round three): the triage may answer `stub` (on the topic, but the title shows no rung is possible); a stub is not filled and is listed for the runner in `<write>.stubs.json` (`--stubs-out`). 🔴 A bill a roster member voted on in a floor roll call is always filled: the tool turns that `stub` into `fill` and prints it (each candidate carries `floor_voters` and the summary line `desc`). California replay, 117 candidates, blind triage: 12 stubs, **11 fills saved of 109**, **0 bills that ended with a rung left unfilled**; the vote guard caught one (SB 368 (2023), a dealer-rules title with a rung 3 part) |
| 3a | `link_check.py --state XX --roster <scoped tsv> --ds <dir> --idmap <tsv> (--from-db \| --member-ids <tsv>) [--write] [--leads <tsv>] [--no-record <tsv>] [--offices <regex>]` | 🔴 run after sponsor cover, before any vote is built. **`idmap.tsv` is a generated copy of the member-id map (ADR 0009, task ID-5): never edit it by hand.** `--from-db --write` rewrites this state's lines from the map's trusted rows (`seat`, `id_crosswalk`, `manual`): an Open States dataset person by its Open States id, a real LegiScan person by its LegiScan id. No name is read to make a line. The state's section starts with a header naming the state, the source, the date and the line count; lines of another state's records are kept. Without `--write` it checks the file: a missing header, a line the map does not trust (named with its line number) or a trusted link the file lacks each fail (exit 1). Every roster legislator (office matches `--offices`, scope not `candidate`) must be linked; one without a link has **no votes on file and nothing errors**. **Leads.** The name rules (unique name match, whole name, a name-only record of a linked member, a "Family, I." label, another record of a linked member) only find people: they go to `idmap-leads-<xx>.tsv`, with the fix for each. A record with an Open States or LegiScan id the map lacks → check it against the legislature's own member list, then add a `manual` map row in a migration. A record the converter made for a voter Open States could not name (`name_only`) → check the roll call, add the printed key to `openstates/name_overrides.json` with the member's Open States id, re-run `convert.py`: the votes come back under the member's Open States person. A lead about a linked member's record fails the check until its `decision` column says what was done or why not (kept across runs). `--no-record` excuses a member with no record, with a reason. Exit 2 = no verdict (no legislators matched, no people read, no member ids; `--add` is refused). Kentucky 2026-11-14: 6 of 138 unlinked ("Deanna Frazier" for Deanna Gordon, "Casey" for Cassie Chambers Armstrong); 2 were written as blanks that a vote and a sponsorship on file would have seated, 1 was held. ID-5 (2026-12-05): 14 Open States pilot states rebuilt from the map with 0 disagreements; Kansas gave the same 165 links |
| 3a, 5 | `cited_bills.py --windows '<search>/u*/windows.json' --tables '<stage5>/bill-table-*.json' --near '<regex>' --out <tsv> --roster <stage5>/roster.tsv` | after a wave's pages are saved: the bills those pages name beside the topic's words that no bill table holds (a law inside a bill on something else has no telling title). A lead list; exit 2 = nothing read, no verdict |
| 1, B1 | `roster_sync.py --shared <stage5>/roster.tsv --batch <stage5>/batches/xx-roster.tsv --ids <xx-ids.txt> [--write] [--distinct <tsv>]` | The record script, the coder inputs, the import and the write read the SHARED roster; the set-up leg settles the state's own. The batch roster wins for the listed ids: without `--write` it lists each difference (exit 1), with it it adds missing rows and sets differing fields after a backup (`roster.tsv.bak-sync-xx`). `run_state.py` runs it first, with `--write`. Exit 2 = no verdict (an id not in the batch roster, a blank office there). Utah 2026-11-15: a missing new winner, 118 blank offices and one stale level stopped leg B twice and left one person unwritten. 🔴 One person, one record (runner, 2026-11-16): two listed ids that read as one person ("Allison Russo", "C. Allison Russo") stop it with exit 3, with `--write` or without; list real namesakes in `--distinct` with a reason |
| B7 | `bill_table.py affected <table.json> <new bill ids…> --ids <ids file> [--out <file>]` | After bills join the table late (a searcher named them): who must be coded again. Only a person with a counted Yes act on one of them that HAS a rung; a no-rung bill moves no one, and a flagged bill is refused (settle first). Ohio 2026-11-16: 3 late bills, all no rung, 25 people coded again, 0 changed |
| 9 | (inside `run_recipe.py` step 9) | Unplaced quotes are repaired before a person is asked: `quote_snippets.py` (a snippet from a page already fetched), then for RECORD rows `unquote.py` + `apply_overrides.py` (quote marks off, words kept; own words never touched). Counts in `step9-repair.json`; `--no-repair` turns it off. Ohio: 29 → 17 → 0, the same result the leg reached by hand, twice |
| write | `auto_yes.py check batch-write\|batch-approve\|summary-write\|source-batch <batch dir> [--stage5 d] [--research d] [--no-log]` | The automatic check sets for DRAFT-season writes (spec 2026-12-12 §5): each set's conditions, the file each reads and the log `<batch>/auto-yes-<set>.json` (every condition's result and count examined, the sha256 of every file read) are in the tool's docstring. `verify_log(path, set)` is what a write's `--auto` runs. Exit 0 all held; 1 some failed; 2 no verdict. Every set fails while `process.draft-writes-free` is not active. `standing_yes.py` is now an alias for the two old conditions below |
| write | `standing_yes.py write\|approve <batch dir>` | Old name, an alias of `auto_yes.py`'s two first conditions (recipe checks plus `desk-check.json`; write and read-back). No card uses it: the desk writes with `desk.py write --auto`. Exit 0 grants nothing |
| 12, 14 | `../verify-stance-research.ts --dir <batch> --season draft --threshold 1 --batch-id <batch> [--apply --editor-id <uuid>]` (refresh, 2026-12-01) | **Same value, new reasoning: REFRESH.** When the draft season already holds the proposed value (a seat, or a stored blank) but the reasoning, sources or evidence differ (a re-code reworded the reasoning or cites other findings for the same seat), the verifier no longer calls the row UNCHANGED: it is `refresh` (`lib/stancePublishPolicy.ts`, planned by `lib/stanceRefresh.ts`). The dry run prints `REFRESH: n` on the count line, a line per person (what changed, evidence +added ~rewritten -removed), and writes `<batch>/refresh-preview.md` with the old and new reasoning; `publish-report.json` carries a `refresh` block per row. `--apply` rewrites the context row's reasoning and sources and makes its evidence match the new verified snippets (adds, rewrites, removes), one transaction per person; 🔴 the value is never written (the answer row is locked and must still hold it). Before any write, the old reasoning, sources and every removed or rewritten evidence row go to `<batch>/refresh-undo-<batch>.jsonl`; a second line `committed: true` follows the commit, so only a `run_id` with that line names a change that happened. Not queued for review: the value a person approved stands, and the batch's yes (step 13) covers the new wording. Left alone, and listed with the reason: a row holding a written position summary (`summary-written`, its `summary_sha256` is set: Stage 7b owns that reasoning) and a pair with a pending review row (`pending-review`). A person's human-verified citation (`human-review-…`) is kept. A refresh never creates a row: a blank with no stored row stays UNCHANGED. Worked example: `mn-03-stale` (gun-policy, Minnesota, 11 people), see `s3-prep-gun-policy/stage5/write/mn-03-stale/refresh-dry-run/` For a wording pass add `--text-only` (2026-12-23): only the reasoning is rewritten, the stored sources and evidence stay, and a row whose new text quotes other passages, or that would be queued, is left alone. Without it, a page that fails to load during the run drops its source from the stored row. |
| any time | `progress.ts --topic <key> --roster <stage5>/roster.tsv [--batches <stage5>/batches] [--ds <stage5>/legiscan/ds] [--out <stage5>/PROGRESS.md]` | **Which states are done and which are left.** Read-only. Counts the draft season's outcomes for the topic against the roster, state by state, and against each run's own id list when `--batches` is given: done, to approve (review rows pending), part, not started, or no roster (fewer than 20 sitting people: the legislature is not on the roster). Also says whether a legislature profile and bill data are on file. Exit 2 = no verdict (no roster row at the level, or no outcome at all for the topic) |
| 3b | `bill_table.py check\|questions\|settle <table.json> [--ids <file>] [--store <dir>] [--rungs 5] [--out <md>]` | `settle <bill id>…\|--all --answer <text>` closes a flag (moves it to `question`, records `answered`); a flag is an open question, and `check` fails on one that reads as answered and prints how many are still open, because the record script codes nobody with an act on a flagged bill. `check`: every bill has an instrument file, a rung in range, deciding words found in its operative text, and a well-formed `per_vote` (optional: `{"rungs": [3, null], "note": …}` when a ruling reads one vote on the bill differently from the row); with `--ids`, bills people have findings on that the table leaves out (exit 2). `questions`: flagged bills; a person with a Yes on both sides of the middle rung (gated votes left out) is added to `one-person-cases.tsv`, not asked |
| 3b readers | `bill_readers.py prompts\|calibrate` | Spec 2026-12-12 §7: two separate Opus readers read a flagged bill the rulings do not settle. `prompts` writes two blind prompts per still-flagged bill (no person, no other reader, no author's guess and no flag words: one fixed line by category; the bill's own id in a rulings line becomes `[a bill]`; checked before writing); reader 2's prompt is reader 1's re-ordered (the bill first, the rulings reversed: stability, decision checker §4.1); `--leave-out <bill>` builds the replay's prompt (its state section left out, a line naming only it dropped). A flag about a vote on an earlier version (per_vote) is left for the runner. `settle` is RETIRED: the decision checker (3d) settles. `calibrate --profile\|--rungs`: on Chris's past answers, exit 0 only at 30 examined and 95% on both rates |
| 3d decision checker | `checker.py decide\|apply\|reverse\|third\|panel\|replay\|spot\|canary` · `_precedent.py` · `_claude_jobs.py` · `_panel.py` · `_models.py` (the run's Opus and Sonnet, from its exam.json) · `_openrouter.py` | Spec 2026-12-16 (reference/decision-checker.md): G0 readers agree, G1 precedent (the rulings both readers cite: the answer must be among their example bills' answers), G2 impact (`rule_impact.impact`, any sign but `gated` holds), G3 a third check. **Claude only** (D83, 2026-12-21; `independence: claude-only`, the default for new profiles and exams): a free quote step GQ after G0 (every reader quote in the bill's text outside struck words, pieces in any order, each reader with a 4+ word piece in the operative text or the enacted title, never a summary; `--gq strict` for the operative-only rule; D89, D91), and G3 as wave.py jobs: `third prepare --option sonnet\|method\|both` (Sonnet blind, the fact-question method, or both), then `wave.py <dir>/third/jobs.tsv --out <dir>/third/wave`, then `decide` again; a missing G3 answer holds. The panel's deciders and the audit's witnesses are Claude jobs too, compared by identity (model + method), never by company; `_openrouter` is never imported. The fact-question method stays in its research folder (`--method-dir` or the profile's `fact_method_dir`), pinned by sha256. `independence: outside` keeps the OpenRouter path (`OPENROUTER_API_KEY`, G3 `qwen/qwen4-max`); a new exam must state `independence` (only the old outside exams in `checker.KNOWN_OLD_EXAMS` are read without it), and every OpenRouter call refuses unless `EV_ALLOW_OPENROUTER=1` (D89). Wave answers count only when `modelUsage` names the identity's model with the most output tokens (Haiku alone may sit beside it); job names pin the prompt and method. `decide` writes `decisions.jsonl`; `apply` (only with `"bill_readers_calibrated": true`, Chris's switch) settles with `--by checker` and the gate record, holds the rest with a list item, seals 1 in 10 for the audit, and runs `reverse` (reopens a checker decision a precedent now contradicts). `replay`: leave-one-out on the truth file, bar written once in `exam.json`. `spot audit`: an outside panel and a twice-read judge re-decide the sealed sample (spec 2026-12-17; no sheet for Chris); `canary`: known-answer bills and a text tamper in each live run; brake at 2 misses in 20 |
| 3d reasoning record | `build_record.py` · `check_record.py` · `where_used.py` · `recheck.py` · `core_set.py` · `_hide.py` · `_reclib.py` · `_reader_record.py` | One JSON line per bill decision of a finished run: its words, its rules with their versions, its models, and a reason for every unknown (files only; not the voting record). `where_used.py` lists the decisions that rest on a ruling, a rung, a model or a bill, and which used an older version. `recheck.py` turns a change, a new ruling too, into the list of decisions to read again, live tables included. `core_set.py` prepares the permanent set of known bills and compares two runs of it: change, not accuracy. `_hide.py` is the option that cuts a hidden bill's example from the rules whole. `_reader_record.py` is the reader prompt option that asks for each change and its rules (`--with-record`, `"reader_record": true` in exam.json; off by default). Use: reference/bill-reader-learning.md §5 |
| 3b shadow | `shadow.py prompts\|seal\|exclude\|score\|verify` | The clean calibration test (2026-12-16): the readers read each fresh stop-1 bill before Chris answers; their files are sealed in a chained ledger and scored only against answers settled after the seal. "Shadow reading" below |
| 3c answer-key audit | `answer_key_audit.py` | After new rulings, before a scored reader run: truth answers the current table contradicts, reader answers citing a new ruling that differ from the truth, and an optional pattern screen that gives no verdict unless its known cases hit (reference/bill-reader-learning.md step 2). Exit 0 nothing, 1 candidates, 2 no verdict. |
| 3b cited law | `cited_law.py needs\|locate\|prove` | Spec 2026-12-15 (cited-law wording): the wording of a section a held bill repeals or deletes, proven to be from before the bill, for the readers' `{{CITED}}` block. See "Cited law" below for the four commands in order, where pages and store files go, and the guard |
| end of state | `one_person.py add\|group\|recode --stage5 <dir> …` | One-person cases (spec 2026-12-11 §6.4): a disagreement about one person never stops a run; the spoke stays blank and the case is a row of `<stage5>/one-person-cases.tsv` (person ids only). `group` writes `one-person-cases.md`, largest first, and prints the `npm run rulings -- propose` command for each group of 3+ with no proposal (id `one-person.<topic>.<cause>`); it never proposes or answers. A seat cause (`yes-both-sides-of-middle`, `coders-disagree`, `fresh-vs-saved-code`; any unknown cause too, with a warning) holds the person: `record-script.ts plan` and `coder-inputs.ts` code no one held (`<name>-held.tsv`), and `run_recipe.py` (pids.txt) and `write-batch.sh` (skip-ids.txt) write no one held (`one_person.py held`). `summary-checkers-disagree` never holds. `recode` (only when the group's ruling is active) lists the group and releases it in `one-person-released.tsv` |
| pilot | `search_list.py plan\|control\|adopt\|recode --record-codes <dir> [--roster <tsv> --control-group 5,2:10 --control-group 3:10 [--control-group 4:10:side --sides 1,2,3/4,5]] [--codes <dir>] [--record-briefs <dir> --wave-dir <dir> --apply] --out <dir>` | **Pilot states only** (STAGE5.md "Pilot rule"). `plan`: skip record seats at each `--control-group <rungs>:<n>`, except a seeded control of n per group (ruling 2026-11-13, gun-policy: rungs 5 and 2, and rung 3, 10 each; `--skip-rungs 5,2 --control 20` is the first pilot rule and still works); `recode` (after the search import): second pass only for people with a new on-topic finding their record-only coder was not shown, or no record-only code; search again once when the search found nothing and read none of the person's own pages, or its agent did not finish; everyone else keeps the record-only code (`--apply` copies it). Missouri replay: 45 second pass, 8 search again, 35 kept (0 of 35 differ from the final code); `control`: with groups, exit 4 when ANY control person in a group changed (without groups: more than 1 in 20); `adopt`: runs `control`, copies the record-only codes of skipped people in the groups that held, and lists a failed group's skipped people in `reopened.tsv` to search |
| code | `record-script.ts plan --config <json> --rulings <md> --roster <tsv> --ids <file> --unit state:xx --bill-table <json> --sides 1,2,3/4,5 --name <prefix> --out <dir> [--check 10] [--skip-rungs 5,2]` · `record-script.ts adopt --out <dir> --name <prefix> --codes <record-codes>` | **Record-only pass by rule, with an Opus lane and a standing check** (round three; see "Record pass by script" below). `plan` writes a script-made code for each plain case into a holding folder, and lists everyone else for Opus with the reason; `adopt` compares a seeded sample of the script's people with their blind Opus codes and releases the script codes only when all agree (exit 4 on any difference: nothing released) |
| code | `coder-inputs.ts --config <json> --rulings <md> --roster <tsv>… --ids <file> --unit state:xx\|federal --name <prefix> --out <dir> --coded-dir <dir> [--size 20] [--store <dir>] [--record-only] [--bill-table <json>]` | per coder batch (`--record-only`: record findings only, no-stance forbidden, people with no record listed apart): the brief, one compact findings file (refuses one that does not rebuild to the store) and an ids list; prints the rulings the unit's coders will not see, and characters before and after. Each brief line names the office (roster `office` column); `--record-only` refuses a person with none, because a kept record-only code is final. `--bill-table` (round three) collapses each person's plain record to one line per bill and act (finding id, date, chamber, tally, gate, the table's rung) and states each bill's rung, deciding words and reason once; a record whose note says more than the pre-fill's fixed sentence is never collapsed and stays word for word; the file is refused unless every finding, note included, rebuilds exactly. California batch 1 (20 people, 1,321 findings): 680,549 → 363,153 characters, 0 ids lost, all 12 other notes kept; all six record batches: 3.21M → 1.75M |
| code | `split-codes.ts <coded batch file> --config <json> --codes <dir> [--ids <file>] [--store <dir>] [--replace]` | checks one coder file (`checkCode` plus the bill, label and quote checks in `lib/stage5Ingest.ts`), sets `coded_at` and `evidence_basis`, writes passing codes; the rest go to `<batch>.sendback.md` (exit 3) |
| 0-12 | `run_recipe.py <batch> [--from N] [--to 12] [--print] [--check-only N]` · `run_recipe.py <batch> --replay [--to 9] [--no-reapply] [--print]` | 🔴 reads LegiScan from the datasets on disk (`<stage5>/legiscan/ds/<ST>-*`, `_onfile.py`) whenever the state has them, as `write-batch.sh` does; the live API only with `"legiscan_live": true` in recipe.json (`LEGISCAN_LIVE=1` for the write script), on the runner's yes. Step 7 prints which was read and the newest roll call on disk, and stops on an act with no LegiScan line. Ends by printing the desk's write, verifier, read-back and approval commands whole. runs recipe steps 0-12 from `<batch>/recipe.json`; stops at the first failed check (exit 2) or at an agent or hand step (exit 10, with the `--from` to resume); step 9 refuses while step 7 ran after step 8; step 5 writes an empty `fallback/urls.txt` when no blank sits over a shown answer; prints the PREVIEW numbers. `--replay` (round three), after a tool fix: keeps the current files as `*-before-replay-<k>.csv`, puts the pre-step-7 copies back, then runs step 7, `drop_held.py` (when anyone is held), step 8, the saved trims (`uncite.json`, `overrides.json` with `--skip-changed`; `--no-reapply` leaves them out) and step 9. It refuses when the pre-step-7 copies are missing or an earlier step ran after them. A step-7 re-run no longer overwrites those copies while they are current |
| searches | `record_speeches.py --queries <txt> --axis <txt> --people <tsv> --out <dir> [--from <date>] [--to <date>]` | What members of Congress said on the topic in the Congressional Record, matched by speaker. A lead list, never a result: read the turn, then blind readers. Flags a speech whose government member id names another person, and inserted letters that are not speech. Needs `CONGRESS_API_KEY`; exit 1 if any search or page failed |
| searches | `name_on_page.py <quotes.json>` | Is a quote on a saved page this person's? Lists quotes whose person is not on the page by first name and surname together, is named only far below the quote, stands under another candidate's heading, is printed beside a second column, or stands in a post by another author on the person's own site. Run on every quote before the blind readers, then open each listed page. Exit 1 when anything is listed, 2 when there was nothing to check |
| searches | `tracker_originals.py --pages <tsv> --html <dir> --out <tsv>` | A tracker page is never evidence, but it links to originals (signed candidate forms, own pages, bills). Lists each statement on the saved tracker pages with the address of its original. Opens nothing |
| reading pages | `locked_text.py <saved page.html>...` | Does the saved HTML carry a subscriber lock? A script reads the words under it, a reader does not, and such words may not be used. LOOK = open the page in the visible browser and look; exit 1 |
| closing | `no-result.ts --topic <key> [--reasons <tsv>] [--tracker <s3-tracker>/searched/<key>.json] [--out <tsv>]` | Everybody on today's roster without a result, and whether a reason is on file: leaving, reason, searched, neither. Exit 1 names the ones without. `check-explained.ts` cannot see them. `--tracker` writes the "searched" list the tracker page needs |
| last step | `unread_pages.py list\|next\|done` | The pages our tools could not read (`blocked:` notes in the store, pages a script could not open, leads without a page), one list, best first, to open one by one with the runner (STAGE5.md section 9). Opens nothing itself; running `list` again keeps finished rows. `check` names the "nothing found" people an unread page still names; run it with `--words` (wide) too. `done --result words` on a voter guide needs `--sisters`: what you did with its pages for the other races |
| last step | `page_window.cjs window\|open\|pdf\|search` | A visible Chrome window with its own profile, for opening those pages with the runner when the shared browser is in use. One address per call; keeps .html, .txt, .png or .pdf and lists it in `manifest.tsv` for `npm run page -- save --manifest`; waits longer when a page answers 202 or looks empty. `search` uses the search box of a council's own Legistar page and prints the files it finds. Never loops over a list and never answers a "prove you are human" page |
| last step | `save-from-own-browser.sh <out dir> <url>` | One page in the person's own Vivaldi (macOS), for a site that refuses our window; only with the person present and their yes for that page. Saves .html and .txt (a PDF as .pdf and .txt), closes only the tab it opened, and refuses an article that lands on the site's front page. Exit 3 = human check or block: stop. |
| waves | `wave.py <jobs.tsv> --out <dir> [--max 8] [--full] [--add-dir <dir>]…` | one wave of headless agents (`claude -p`), at most 8 at a time, slim by default; one result file per agent; skips agents already done |
| brief | `bill_table.py brief <table.json> [--store <dir>] [--texts <dir>] [--out <md>]` | One line per bill (rung, flag, title, operative-text length, saved text versions, amendment headers, roll calls and whether they name members). Run by `run_setup.py` step 8 and `run_state.py` step 1 into `<xx>/bill-brief.md`; a session reads it, never the bill texts. Maine 2026-12-01: 268 of 702 mechanical steps paged bill texts |
| run | `run_state.py --profile <topic-profile.json> --state xx [--from N] [--to N\|--until <step>] [--print]` · `run_state.py … --status` (short report, runs nothing) · `run_state.py … --round <name> [--ids <file>] [--why <file>]` | One command for a state's record pass, search list, search and import, re-code list (with one second search), second coding pass, adopt and early check: session B's steps B1 to B8, about 60 single commands in each pilot state. It stops only where a person is needed and prints the `--from` to resume with: exit 4 = the standing check, a changed control, or the early check's bar (runner stop 2); exit 10 = codes sent back or search files refused; exit 2 = a command failed. Logs in `<stage5>/<xx>/run/`. A topic whose profile names no control groups has no skip rule, so it runs "search everyone, then code once" instead: 1 search, 2 code, 3 check (2026-12-02; it was refused before); step 1 searches only people the store logs no search for, this topic and season, `searched.py`). **`--unit federal`** in place of `--state xx` runs Congress (folder name `us`), after `run_setup.py --unit federal`: 1 roster minus everyone with a Season 3 outcome (stops for the runner's ruling on who is in), 2 split by the store (`federal_setup.py`), 3 the US bills in their findings, 4 the bill table from `instruments/federal` and the `{federal}` rulings. **`--round`** (2026-11-14) codes some people again in one command: everyone in an unanswered `.sendback.md` (with the code check's reasons), or `--ids` after a ruling. The brief holds only those people (Tennessee: one sent-back person's brief and findings are 78,000 characters, against 326,000 for the whole batch a hand-written send-back prompt pointed at); second-pass people go to `codes/`, the rest to `record-codes/` (and `codes/` when already adopted); replaced codes are kept in `<xx>/codes-before-<name>/`; files in `<xx>/rounds/<name>/` |
| prompts | `stage5_prompts.py search-briefs\|bill-table\|quote-check\|coder-jobs --profile <topic-profile.json> …` | The builders every state copied and edited (7 copies of the search-brief script alone). Search briefs from the profile's `search` block, written per state so an import reads one state only; bill-table prompts with the `{all}` rulings and this state's; quote-check prompts and `qc/to-check.json` from the dry run; a jobs file for any coder wave. Exit 1, writing nothing, on an unfilled slot |
| prompts | `quote-check-validate.ts <batch dir> <stage5 dir>` | Checks every finding on `qc/to-check.json` has an answer that parses, then appends the answers to `quote-checks.jsonl` once |
| slim | `leg.py A\|B --profile <topic-profile.json> --state xx --state-name <Name> [--answer <file>] [--cap N]` · `leg.py job --card federal\|round\|finish\|<card.md> --profile … (--state xx \| --unit federal) [--name <round>] [--ids f] [--why f]` (any other run as a slim leg, 2026-12-03) · `leg.py sessions …` · `leg.py log "<line>"` | Runs a session leg as a SLIM Opus session: its card plus `templates/stage5-slim-rules.md`, started with `claude -p --safe-mode`. A desktop session starts at 110,000 to 126,000 tokens and re-reads them on every step; a slim one starts at about 7,000 (13,000 with its card). The leg ends with one last line, which is the exit code: `DONE` 0, `STOP question <file>` 10, `STOP write <preview>` 11, `STOP blocked` 12, anything else 2. `--answer` resumes the same session with the runner's words. The small desktop session that starts the legs follows `session_card.py desk`. 🔴 A slim session is unattended, so every leg runs with `STAGE5_NO_DB_WRITE=1`: `topic:stage5-write --apply`, `verify-stance-research --apply`, `approve-batch` and `write-batch.sh apply` refuse (exit 5, `scripts/lib/noWriteGuard.ts`). The desk runs the write and the approval on the runner's yes. The guard covers those tools, not a hand-written SQL statement **Size cap (2026-11-14):** a leg is a chain of sessions. The session adds each log line with `leg.py log`, which answers with its size read from its own transcript; past the cap (default 100,000 tokens; the profile's `slim_cap`; `--cap 0` = off) it writes `<desk>/CONTINUE-<leg>-<n>.md`, ends with `STOP handover <file>`, and this tool starts a fresh session with the card, the rules and that note, without waking the desk. An `--answer` goes to a fresh session when the stopped one is past the cap and left a note. A hand-over inside 8 steps stops the leg as blocked. Replayed over Tennessee's legs (159 and 152 steps, ending at 322,000 and 233,000 tokens), a cap of 100,000 costs 43% to 45% less |
| local pilot | `local_pilot_sample.py --roster <roster.tsv> --out <dir> [--n 100]` | The 100-person local-official pilot draw (spec 2026-11-22 §8). Reads the seed from `<out>/seed.txt` (exit 2 if the runner has not recorded it), keeps the first row per politician_id among `level = local`, strata by office title (council-and-mayor / county / sheriff / other; each at least 10 when the pool allows), California capped at its pool share, no state over its share + 1. Writes `sample.tsv` and `strata.md`. `stage5_prompts.py search-briefs` uses the profile's `search.local_subjects` for local people |
| legislature | `legislature.py show xx \| check [xx] \| new xx --name <Name>` | Legislature profiles, `backend/data/legislatures/<xx>.json`: what a state's legislature is like (hosts, votes mode and floor rule, how texts mark changes, what our reader can open, the search and bill-table notes), written once and read by every topic. `check` fails a profile that is missing a part, leaves a votes or texts host out of `reader_access`, or names a topic or a rung. The cards, `stage5_prompts.py` and `check_fill_quotes.py` read it; session A writes or refreshes it at hand-over. On file: mo, ca, wa |
| bills | `check_fill_quotes.py --fills <dir> --texts <dir> --state xx [--flag <key>] [--skip <id>]...` | Each quote in a bill-text fill must be in the saved text, as printed or as it reads after struck words are removed (9 per-state copies replaced). The legislature's own section labels come from its profile. Exit 1 on a miss or a fill with no saved text. Washington: 795 parts, 2 misses, the same as its own script; California: 774, 0 |
| next step | `next_step.py --topic <key> [--json]` · `next_step.py --all --json` · `next_step.py --self-test` | Read-only, no model. Prints the ONE step a Season 3 topic needs next, from Stage 0a to the last Stage 5 state: holds first (not in Season 3, parked, an open decision, an old trail to rule on), then the first missing stage file, the Stage 5 set-up, and the next state from `desk.py`'s own picker. It says where the step runs (desktop app for Stages 0a–4 and the set-up, a terminal for Stage 5), the command or card, and the stops. The universal prompt on the Season 3 tracker runs it; the tracker's rebuild runs `--all --json` |
| set-up | `stage5_init.py --topic <key> [--print]` | A new topic's Stage 5 files, each only if missing: roster, `coder-config.json` from the draft pin, `coder-rulings.md` with the standing rules only, a profile with no skip rule, record script or sides and DRAFT search lines, and `STATE-QUEUE.md` (linked from `process-efficiency-2026-11/STATE-QUEUE-<key>.md`, where `NEXT.md` reads it). Never writes `"set_up_ok"`. `stage5_init.py lint --profile <json>` does, when every set-up condition holds (its docstring): rungs named in `rung_acts`, 4 to 8 search words, nothing DRAFT, summaries on, no federal row in the queue, the triage sentences in the Stage 4 package with a dated yes #1. Checklist: `.claude/skills/season-topic-prep/STAGE5-NEW-TOPIC.md` |
| scoreboard | `s3_scoreboard.py [--out <dir>] [--coverage <tracker data.json>]` | Every Season 3 topic's Season 2 seat rate in one read-only run (`topic:seat-rate --season open`), with people in scope by level from the tracker. Ranks which topics to prep; blanks stay unclassified (Stage 0a's work). About a minute for 60 topics |
| session | `session_card.py A\|B --profile <topic-profile.json> --state xx --state-name <Name> [--worktree <dir>] [--out <file>]` | Writes the one short page a Stage 5 session reads in place of the skill file, STAGE5.md, the runbook and this README (about 3,000 tokens for about 31,000, which were carried on every step). Every topic value comes from the profile (`templates/stage5-topic-profile.example.json`): topic key, folders, the ladder's sides, whether the record pass by script is approved, the skip rule's control groups, the settled rulings. With no control groups the card says to search everyone. Exit 1, writing nothing, on an unfilled `{{…}}` slot or a half-filled profile |
| measure | `close_state.py --profile <topic-profile.json> --state xx --session <main .jsonl>... [--leg A\|B] [--batch xx-01] [--out <dir>] [--projects <dir>]... [--force]` | The close-out in one command, run as the session's LAST act: `usage-xx.json` (stage5_usage.py's output plus each session and wave folder apart), `search-effect-xx.json` (over the state's id list), `MEASURES.md` and a hand-over skeleton. Lists every question the sessions asked and every wait of 5 minutes or more that a runner message ended. Leaves `__` for what a person must fill (gate runs; which questions were listed stops). Never replaces a `MEASURES.md` it did not write |
| measure | `search_effect.py --roster <tsv> --unit state:xx --record-codes <dir> --codes <dir> --plan <dir> [--ids <file>] [--json <out>]` | pass `--ids` (the state's id list) so people dropped from scope are not counted; each control group is reported apart; per state: searched people whose outcome or rung changed between the record-only code and the final code, split by the record-only result; codings per person (Missouri: 4 of 82 changed, 1.62 codings per person) |
| measure | `stage5_usage.py --session <main .jsonl> [--wave-dir <dir>]… [--people N] [--since ISO] [--until ISO] [--json <out>]` | the pilot's token numbers: weighted units, per person, main-session share and steps, agents by kind with their starting size (Georgia replay: 40.0M, 196k per person, 39%) |
| 0, 14 | `write-batch.sh <stage5> <batch> <topic> <units> [N\|apply]` | `topic:stage5-write --skip-ids <batch>/skip-ids.txt` (the `held.txt` and `moved.txt` ids); moves no code file; writes `pids-write.txt` for `readback.ts` and passes it as `--batch-ids`: somebody coded after `moved.txt` was made is named (`OLD SKIP LIST`) and stops an apply |
| held | `setup_batch.py <stage5> <new batch> --level federal\|state [--state XX] <pid>…` | a held follow-up batch: `pids.txt` = these ids, `moved.txt` = every other coded id in the unit (refuses an id not coded there, and a folder that holds other people's batch) |
| held | `drop_held.py <batch>` | drops `held.txt` / `moved.txt` people from `research.csv` and `evidence.csv`; the full set kept once as `*-with-held.csv` |
| 2 | `add_hand_rows.py <batch> <stage5> <findings> --topic <key>` | appends the rows in `hand-rows.json` (`{id: "no-evidence" \| "direction-only"}`) |
| 4 | `build_evidence.py <batch> <roster.tsv> <findings> [--fetch] [--level state --state XX] [--max-urls N] [--from-research\|--from-pre]` | builds `evidence.csv`; lists unread pages in `evidence-missing.json`. A `research.csv` replaced since its last run stops it: `--from-research` rebuilds from the new file, `--from-pre` from the saved copy. `--max-urls`: most sources a row keeps (default 8 federal, 20 state; federal-01 needed 20) |
| 4 | `congress-pages.ts <pages dir> <url>…` | congress.gov text through the verifier's api.congress.gov reader (`build_evidence.py` calls it through `_congress.py`; a plain fetch gets a bot check) |
| 4 | `archive-pages.ts <pages dir> <url>…` | archive.org text through the verifier's own `fetchViaWayback` (`build_evidence.py` calls it through `_archive.py` when the live page is refused, thin or a challenge page, the verifier's `looksLikeRealPage` test) |
| 4 | `pdf_pages.py <batch>` | reads PDF sources with `pdftotext` |
| 5 | `s1-sources.ts --topic <key> <batch>` | old-season sources behind each blank over a shown answer → `fallback/fallback-required.json` |
| 5 | `fallback-fetch.ts <batch>/fallback` | loads `fallback/urls.txt` through the verifier's own fetch steps |
| 5 | `add_fallback.py <batch> --topic <key> --gloss "…" [--hold Name]… [--seen Name]…` | lists loaded old sources as examined on each blank, each with a passage the verifier accepts when the page has one (`cited_unverifiable` in its log when not); for a `--seen` person it says page by page what each one was |
| 6, 10 | `party-sweep.ts <evidence.csv>` · `party-sweep.ts --research <research.csv>` | lists snippets / research text that name a party (must end at 0) |
| 6 | `party_fix.py <batch>` | drops swept snippets (or cuts, `party-cuts.json`); uncites a page left with none |
| 7 | `legiscan-rollcalls.ts <ST> <vote-pages.json> <out.json>` | finds the LegiScan roll call for each official one (bill, chamber, counts) |
| 7 | `legiscan_pairs.py <batch> <findings> --topic --state --host --rollcalls <json> [--bill-pad N]` | official votes/authorships → `legiscan/pairs.csv` |
| 7 | `state_legiscan.py plan\|pairs <batch> <findings> --state XX --host <h>[,<h>] [--topic <key>] [--bill-pad N] [--year-shift N] [--session-start odd]` | the same for a state whose findings print no roll-call number: `plan` → `vote-pages.json` for `legiscan-rollcalls.ts`; `pairs` matches bill, chamber, date and tally (ties: motion text) → `pairs.csv`, `needs.json`, `rollcall-map.json`, `unmapped.json`. `pairs` prints the unmapped votes grouped by cause. A roll call converted from Open States data is paired with the legislature's own roll-call page, not a legiscan.com address. With `LEGISCAN_DATASETS` set, a bill's LegiScan number and its session's first year come from the datasets on disk (SC: `S0109`, `/H3594/2023`); the two flags apply only to a bill the datasets do not hold exactly once. A conference-report vote is a floor vote however the motion words it |
| 7 | `../legiscan-evidence-lines.ts --in pairs.csv --out legiscan-evidence.csv [--page-cache <dir>]` | the LegiScan lines (counted API calls, or the datasets on disk). A pair whose address is a legislature's own roll-call page (a state run from Open States data) gets its line from that page, read with the verifier's own fetch at the site's crawl delay; `--page-cache` keeps each page's render so a second run fetches nothing |
| 3a, 7 | `openstates/extract.py <dump> <st> <work dir>` · `openstates/convert.py <work dir>/extracts/<YYYY-MM>/<st>` | **A state with no LegiScan dataset on disk** (`openstates/README.md`): Open States data, free and with no cap, converted to the LegiScan dataset layout, so `scan_bills.py`, `sponsor_cover.py`, `link_check.py` and step 7 read it unchanged. Its ids are ours and no legiscan.com page exists for them: step 7 cites each vote on the legislature's own roll-call page and reads the line from it (`src/lib/stateRollCallEvidence.ts`: Utah, Ohio and South Dakota so far; a new state needs a reader for its page). A sponsorship makes no pair and keeps its official page (`legiscan/sponsor-own-page.json`). Utah pilot, 2026-11-15: 215 floor roll calls on the topic's bills, 6,772 votes placed, 0 unmapped. 🔴 Check each session for roll calls before trusting the data: Utah's 2025 General Session has none in the dump. `openstates/fetch-legislature-rollcalls.ts <st> <session> <work dir> --bills …` reads them from the legislature's own site for the bills the scan found, and `convert.py` merges them (re-run it for the whole state) |
| 2 | `openstates/coverage.py <extract dir> [<more>] [--since 2017] [--min-bills 50] [--json <out>]` | 🔴 before the bill scan of an Open States state. Exit 1 names each session with 50 bills or more and no roll call, or roll calls that list no voter: that record is **not on disk**, which is not "no vote". Also prints each state's roll-call addresses (the page a state reader must read). Exit 2 = no verdict for a state (empty extract). 2026-11 dump: gaps in UT 2025, MD 2023, MN 2020s1 to 2021-2022, ND 66 and 67, NV 80, 81 and 84; PR is empty |
| 7 (IN) | `iga-votes.ts <batch> <findings> --topic <key>` | Indiana: each vote's official roll-call PDF → its line; cites the PDF, uncites covered bill pages, cross-checks (exit 1 on any disagreement) |
| 4, 7 (IN) | `iga-pages.ts <pages dir> <url>…` · `iga-evidence-lines.ts --in pairs.csv --out <csv>` | iga.in.gov text through the MyIGA API (what the verifier reads); lines for hand-made pairs |
| 7 (MA) | `ma-rollcall-votes.ts <batch> <findings> --topic <key> [--instruments <dir>] [--pdf-dir <dir>]` | Massachusetts House: each vote's official roll-call PDF (from the store instrument's `urls`) → its line; cites the PDF, uncites covered bill pages, cross-checks (exit 1 on any disagreement) |
| 7 (US) | `federal-votes.ts <batch> <findings> --topic <key>` | federal: each seated vote's roll call from `essentials.legislative_votes` (read only); House → Clerk XML line, cited, covered page uncited; Senate, and a House roll call the table gives no roll number → `legiscan/pairs.csv` + `needs.json` for the next two tools; a former member the table roll call does not list → the Clerk XML alone, by bioguide id, when the table, the motion or a cited Clerk page gives one roll number and the XML date and totals equal the filed vote ("clerk only N"); cross-checks (exit 1 on any disagreement) |
| 7 | `member_votes.py --topic <key> --state XX --roster <tsv> --findings <dir> --member-ids <tsv> --datasets <dir>` | Is each saved yea and nay the vote of the person it is filed under? Reads every finding of the topic and state, blanks too, against the real LegiScan copies by member id. Exit 1 = a vote is not this member's; exit 2 = nothing could be checked. |
| 2 | `earlier_offices.py --topic <key> --stage5 <dir> --homes <tsv>` | Votes and sponsorships cast in an earlier office that our stored bills name and the person's findings do not hold (members of Congress who sat in a state legislature). Matches surname, given name and home state, so namesakes stay out. Writes no finding. Exit 1 = acts missing. |
| 3 | `named_beside.py --roster <tsv> --codes <dir> --findings <dir> [--bodies <json>] [--out <tsv>]` | People coded "nothing found", or without a result, whom a passage cited for somebody else names: the author of a resolution, an aye in a roll call. Surnames count only inside one council or board, so make `--bodies` with `office-bodies.ts <roster.tsv> <out.json>` first. Reads only. Exit 1 = read each line. |
| 3 | `database-acts.ts --codes <dir> --words "<regex>" --out <tsv> [--outcome seated,doesnt-fit]` | Votes and sponsorships in the database of people coded "nothing found", on every bill whose title holds the words, also bills the store does not hold. With `--outcome seated,doesnt-fit` it reads the people who have a result: a missed act can move them. Reads only. Exit 1 = acts that no finding holds. |
| 2 | `service_dates.py --topic <key> --people <openstates-people/data> --roster <tsv> --states <xx,yy> --ids <member-ids.tsv>` | Votes and sponsorships a person cannot have cast: not in that chamber in that year. Catches surname-only roll calls linked to a namesake, which a desk check cannot see. Exit 1 = read each WRONG by hand (the list has gaps) before changing a finding. |
| 7 | `official-lines.ts <batch>` | Votes whose roll-call page is closed to crawlers (Utah since 2026-11-23): takes each person's line from saved official pages, such as a journal, listed in `<batch>/official-records.json` (format: `src/lib/officialRecordEvidence.ts`). A sponsorship left on the bill's own page is taken too, from a saved sponsor list (South Dakota's `api/Bills/<id>`). `run_recipe.py` runs it before the merge when that file exists; the verifier reads the same file. No fetch |
| 7 | `legiscan_merge.py <batch> --host <official host>` | cites the lines, uncites covered official pages, cross-checks every vote (exit 1 on any disagreement); 🔴 lists every vote or sponsorship that got NO line in `legiscan/no-line.json`, and step 7 prints the count: find the cause (a bill page named wrong, a name LegiScan prints differently) before holding anyone |
| 8 | `bill_text_auto.py <batch> <findings> --topic <key> [--instruments <dir>] [--saved-root <dir>] [--gate <file>]` | finds each quote the gate cannot place in the person's bills (store operative text: quote blocks, then the whole text; then the saved copy) and cites that bill with a 25+-word passage. `--gate`: the gate output to read (default `gate-output.txt`) |
| 8 | `add_bill_text.py <batch> --topic --url --sentences <json> [--text <file>]` | the same by hand, for a bill the store does not hold |
| 9 | `cite_named.py <batch> <gate output> <findings> --state XX` | for each `instrument-not-cited` bill, cites the person's own record finding on it; the rest → `cite-named-none.json` (a trim, never a guessed source) |
| 9 | `quote_snippets.py <batch> <gate output> --topic <key>` | a quote the gate cannot place, found in a cited page already fetched (`pages/`) → a snippet round it |
| 9 | `uncite.py <batch> [--file <json>]` | takes the pages in `uncite.json` (`[{name, url, why}]`) off their rows and drops their snippets |
| 9 | `respell_ids.py <batch> --state XX` | trims: store ids in the research text (`VA-HB-2767-2025`) → bill numbers (`HB 2767 (2025)`) |
| 9 | `unquote.py <batch> <gate output> [--skip Name]…` | trims: quote marks off act words no readable page prints; own words (statement rows, first person) listed, never touched |
| 9 | `quote_fix.py <batch> <gate output> <findings> --saved-root <dir>` | trims: a coder-edited bill quote (`...`, `[x]`) split into the act's exact pieces |
| 9 | `apply_overrides.py <batch> [--file <json>] [--skip-changed]` | research-text trims from `overrides.json` (`{"trims": [...]}`), never a stance or value. `--skip-changed`: a trim whose words an earlier trim already changed is skipped and listed, not fatal (several trim tools feed one file) |
| 14 | `readback.ts --topic <key> <ids file> [--batch-id <id>]` | outcomes, passages and review rows the draft season now holds |
| 15 | `approve-batch.ts <editor uuid> <batch,...> [--skip "Name"]… [--unverifiable-blank "Name"]…` | 🛑 approves pending review rows, on the runner's separate "approve"; `--unverifiable-blank` approves a queued blank whose old sources cannot be verified with no source, its reason on the review row (ruling 2026-10-31) — never write such a blank by hand |
| 15 | `close-answered-reviews.ts --topic <key> --stage5 <abs dir> [--apply --editor-id <uuid> --step "<topic step N, date>"]` | closes pending review rows of the draft season that a newer approved answer (or a written explanation) has replaced; prints every row and what it fails; a dry run rolls back. Never changes an answer |
| 16 | `draft-quotes.ts --topic <key> --dir <abs dir> [--apply \| --undo]` | adds, takes out or replaces stored quotes of the draft season from `<dir>/rows.json` (format in the header); rehearses without `--apply`, writes `undo.json`, and never changes a position |

## Record pass by script (round three, 2026-11-13)

The state's bill table already says which rung a Yes on each bill supports. `record-script.ts` applies it to each
person's record and decides **only the plain cases**; an Opus coder decides the rest.

**The script may decide** (and nothing else):
- a **seat at the furthest rung**, when every counted Yes act (an ungated Yes vote, or a sponsorship that is not gated)
  on a bill with a rung sits on one side of the ladder (`--sides`, e.g. `1,2,3/4,5`);
- a **No-votes-only blank** (`nay-only`, shows a side), when no Yes act counts, the person has no sponsorship, and
  every counted No is on bills of one side.

**The script hands to Opus**, with the reason in `<name>-lanes.tsv`:

| Lane | Why a script cannot decide it |
|---|---|
| Yes acts on both sides of the ladder | the licence rule (a carry easing beside a limit) or a two-sided record: a judgment |
| A later No on a bill at the seat's rung | a later vote on the same provision may replace the Yes (Missouri, transit carry) |
| No usable rung act, but sponsorships | what the sponsored bills show is a reading |
| A person the state's rulings name | a ruling about a person is applied by a coder |
| A `per_vote` bill, when one of its rungs would change the result | a vote taken on an earlier text |
| An office that is not a legislative seat; a bill of another legislature | the act is from an earlier office. It counts (codebook V5, 2026-12-24), but a reader weighs it against newer evidence. Never drop these acts to keep a person in the script lane |
| A bill missing from the table or the store; a bill with an open flag | nothing to apply |
| A record whose note says more than the plain facts; an act the rule does not read | doubts are flagged in notes |
| Any other blank | only gated votes, No votes on both sides, or only no-rung bills |
| The script's own text failed a coding check | never fixed by hand: the person goes to Opus |

A ruling about a bill ends with "People: …", everyone who holds an act on it. That list does not count as naming a
person once every one of the state's bills the ruling names has an answered row in the bill table
(`rulingsNameText`). Tennessee's eleven lists named all 129 people with a record and the script coded nobody; without
them it codes 94, each the same as the Opus code (Washington: 9 more people, 9 the same). A name in the ruling's own
words, a list with no bill before it, and a list beside a bill the table lacks or flags still send the person to Opus.

**Guards.** A script code is marked `coded_by: stage5-record-script`. It passes the same `checkAtIngest` as a coder's
code, plus the party sweep. It sits in `<out>/script-codes/` until `adopt` passes, and `checkCode` refuses it without
its `script_check` stamp at ingest, in the report and at write time, so it cannot reach the database unchecked.
**Standing check, every state:** a seeded random 10 of the script's people (half of them seats at `--skip-rungs`,
which the pilot rule never searches: pass `5,2,3` since the ruling of 2026-11-13) are coded blind by Opus in the same wave as the Opus lane. Any difference in
outcome or rung stops the run (exit 4), releases nothing, and goes to the runner.

**Replay against the Opus record-only codes** (2026-11-13; `record-coded/`):

| | California | Missouri |
|---|---|---|
| People with a record | 101 | 127 |
| Decided by the script | 83 (82%) | 106 (83%) |
| Of those, same outcome and rung as Opus | **83 of 83** | **106 of 106** |
| Handed to Opus | 18 | 21 |

The bare rule with no lanes agreed for 99 of 101 and 122 of 127. Its 7 misses all fall in a lane: five licence-rule
records (Opus right), one superseded Yes (Opus right), and one person the rulings name, where the script matched the
bill table and the Opus second pass, and the Opus record-only coder did not. Missouri's roster had no office column,
so that lane was replayed with a stand-in. Georgia has no bill table and no record-only codes: not replayed.

Notes:

- ⚠ **`build_evidence.py` and `pdf_pages.py` fetch with a browser user-agent.** This is a deliberate exception to
  decision 0003 (ev-cto `knowledge/decisions/0003-scraping-toolchain.md`), ruled 2026-10-31 (Chris Andrews), for local research runs only. Never copy it into a live or
  scheduled fetch path. A page these tools read is not proof the verifier can read it: the verifier sends the honest
  `EmpoweredVoteBot` identity (`src/lib/verificationFetch.ts`).
- **iga.in.gov goes through the official MyIGA API, never the browser user-agent.** Both tools hand any iga.in.gov
  URL to `iga-pages.ts` (through `_iga.py`), which reads it with `src/lib/adapters/igaAdapter.ts`, the verifier's own
  Indiana tier. The API asks for the token in `x-api-key` and as `User-Agent: iga-api-client-<token>`
  (docs.api.iga.in.gov/usage.html): the state's rule, not a disguise. Set `IGA_API_KEY` in `backend/.env`; without
  it Indiana pages stay unread and Indiana votes go through LegiScan as before. The token sits inside a header, so
  never log a request.

- `build_evidence.py` also reads an `overrides.json` of the older shape `{name: {column: value}}`; a `{"trims": …}`
  file is ignored by it (no row is named "trims").
- **One party test for every step that cuts reader-facing text.** `build_evidence.py` and `add_fallback.py` ask
  `party-check.ts` (through `_party.py`), which answers with the same `sweepHit` that `party-sweep.ts` uses:
  `namesParty()` from `src/lib/partyLabels.ts` plus roll-call letters and a vote API's `"Party":"R"` field. So a
  snippet a builder keeps is never one the sweep then flags. Add a new marker to `lib.ts`, never to a tool.
- **Ballotpedia: survey answers only** (ruling 2026-11-02). `build_evidence.py` uncites any Ballotpedia page but a
  Candidate Connection `#Campaign_themes` link (logged in `evidence-missing.json`) and `add_fallback.py` skips it,
  through `_ballotpedia.py`. The stance gate refuses the same pages (`ballotpedia-non-survey`).
- **One passage test for a blank's examined pages.** `build_evidence.py` and `add_fallback.py` first ask
  `window-check.ts` (through `_window.py`) for a passage the verifier will accept: `verifiableWindow` in `lib.ts`,
  built from the verifier's own `matchSnippet`, `matchedSpan` and `checkNameProximity` plus `sweepHit`. It need not
  contain the name, only sit near it: on a congress.gov cosponsor list, where every name carries a party label, it is
  the action line beside the list (Warner, S. 2747). Only when there is none do they fall back to the old window.
- **Slim agents.** A headless agent started in this repo reads CLAUDE.md, the skills, plugins and MCP servers before
  its prompt: measured 2026-11-12, its first turn was **175k tokens**; with `--strict-mcp-config
  --disable-slash-commands` 56k; with `--safe-mode` (no CLAUDE.md, skills, plugins, hooks, MCP or custom agents)
  **4.9k**. `wave.py` uses `--safe-mode` unless `--full`. That is safe only for a self-contained prompt, one that
  names every file the agent reads and states every rule it applies: the coder brief, the bill-table, triage and
  quote-check prompts are. A separate `CLAUDE_CONFIG_DIR` (for example `~/.claude-ev`) also works but needs its own
  `/login` once. Re-measure with `stage5_usage.py` after a change to CLAUDE.md or the installed plugins.
- **Which login agents use.** `wave.py` and `leg.py` run `claude -p` with `CLAUDE_CONFIG_DIR=~/.claude-ev` when that
  folder exists and no `CLAUDE_CONFIG_DIR` or `--profile` is set (`_login.py`); on a machine without it (one login,
  Windows included) they run plain `claude`. Why: on Chris Andrews' Mac plain `claude` is a personal login, and
  Maine's search wave hit its 5-hour limit on it (2026-12-01, 91 of 91 failed).
- **The roster names the office.** `topic:stage5-roster` writes an `office` column (the office title, else its chamber)
  since 2026-11-12; older rosters still read. A record-only coder that does not know the seat cannot tell a record from
  another office (Missouri, Scott Fitzpatrick: House votes, now State Auditor).
- **Pre-fill one unit.** `topic:stage5-prefill ... --units state:xx` writes findings only for that unit's people.
  Without it the pre-fill merges every roster person with a vote on file (Georgia: 3,173 people for a 193-person
  state), which rewrote other states' files in WI, AZ and GA.
- **Triage prompt slots.** `templates/stage5-sponsor-triage-prompt.md` takes `{{RUNG_ACTS}}` and `{{NO_RUNG_KINDS}}` per topic (the gun-policy text is in its comment), with `{{LADDER_TEXT}}`.
- **Checks.** `python3 -I scripts/stage5/check_tools.py` runs the Python tools on small made-up batches, one check per
  rule (no database, network or node_modules); `--tools <dir>` points it at a tampered copy. The TypeScript helpers are
  tested with vitest (`lib.test.ts`, `federalVotesPlan.test.ts`, and `../lib/stage5Ingest.test.ts`, `../lib/stage5CoderInputs.test.ts`, `../lib/stage5RecordRule.test.ts` for the coding tools).
- `lib.ts` holds the pure helpers (`readCsv`, `sweepHit`, `verifiableWindow`, `unverifiableNote`) and their tests;
  `batch-db.ts` resolves the topic id and the draft season; `_args.py` is the Python tools' argument reader.
- One-off fixes for a single batch (a person's own sentence added by hand, a page uncited because the research text
  says it is unused) stay in that batch folder, with a line in its `PREVIEW.md`.

**Two more plain cases (runner, 2026-11-16).** (1) A name in a ruling line no longer holds a person when the line only says who holds an act on a bill the table has answered: a bracket with no bill in it (`(sponsor Ann Able)`), a `Sponsors: …` list, or the `People:` list. A name that is the ruling's subject still does, and so does any name beside a flagged or missing bill. (2) A person with no usable Yes act and a sponsorship that supports no rung (a no-rung bill, or a gated sponsorship) gets a script blank: No-votes-only when the counted No votes are on one side, a sponsorships-only blank (class `wording`) when there are none. No votes on both sides still go to Opus. Replay against blind Opus record codes, 7 states: 92 more people coded by script (564 to 656 of 913), outcome and rung the same for all 92; the blank class differs for 16 (Opus wrote `wording` or `off-question` where the script writes `nay-only` or `wording`). The standing check draws from these people first.

**After Ohio (2026-11-16).** `run_state.py` step 1 runs `bill_table.py check` before the plan and stops on a problem; `record-script.ts plan` exits 6 when its own text fails the coding checks for 5 or more people and a tenth of the record pass, all for one reason: that is one bill-table row, not the people (Ohio: one row quoted a text the store no longer held, and 80 people went to Opus; with the row fixed the script codes 122 of 130, and 105 of 105 that have a blind Opus code agree). A ruling that names a namesake ("Cecil Thomas") no longer holds another person of that surname on the list (Jim Thomas); a bare surname still holds everyone who carries it.

**After Maryland and Kansas (2026-11-18).** `bill_table.py votes` (run by `questions` too) lists, at set-up, each bill with a rung that in-scope people voted on and the datasets on disk hold no roll call for: Maryland held 20 people at the write for a 2013 bill older than its data. It cannot tell whether the vote's own page is readable (Kansas cited a 2015 bill page and held no one), so it prints the check to do. A legislature's roll call is read under the names in `essentials.politicians.alternate_names` when the person's own name fits no label (`stateRollCallLinesFor`, `verifyStateRollCallLine`): a roll call prints the name held on the day. A searcher's `status` key is accepted inside `searched` as well as at the root. `standing_yes.py write` names the people and the file that failed step 7, not the first list the recipe meets. The cards give the commit as `--pathspec-from-file` with a `git log -1 --stat` check.

**Shared set-up scripts, a rung per vote, a control of 5 (runner, 2026-11-19).**
- `bill_skeletons.py`, `bill_fill_wave.py` and `bill_merge.py` replace the three scripts each Open States state copied from the state before (`legiscan/scripts/build_skeletons_<xx>.py`, `merge_fill_<xx>.py`, `<xx>/scripts/build_fill_wave_<xx>.py`). The copies kept what nobody edited: 235 Maryland records say their text was read "from the official Mississippi text", and two states checked the store of a deleted worktree. Proven on Kansas, Maryland, Mississippi and South Dakota: 478 skeletons, 0 differ from each state's own script; the merge is identical for Mississippi and Kansas, identical for Maryland apart from that state name, and for South Dakota apart from 2 bills merged by hand into records already in the store (the shared script stops for those). The text fetch stays one script per state: which version to read, and how a legislature marks new and struck words, are facts of that legislature.
- 🔴 **Bill texts: `npm run bill-text -- get <bill>... --out <dir>` (scripts/bill_text.py, 2026-12-22)**, one shared store for
  every topic. `official_text.py fetch` and LegiScan `getBillText` are closed and point to it; `official_text.py`'s content
  checks and `locate` stay. What follows describes the closed fetch.
- `official_text.py locate|fetch` (2026-12-21, trail D70) was the official-site text fetch for **TX, PA, MA and MI**, the four states whose only text fetchers called the LegiScan API (blocked). `locate` makes one read-only, session-index query of `essentials.legislative_bills` (the DB has no bill text; its `legiscan-<id>` external id picks the exact dataset bill, its title is a second identity check). `fetch` takes the dataset's Enrolled or Chaptered text, else its latest (Michigan's bill page or the Massachusetts filed-copy path when the dataset lacks the bill), fetches it with the whole browser header set, and keeps it only when its CONTENT names the bill, chamber and session (TX page title `89(R) HB 1040`; PA `Session of` + printer's number; MA `(2023-2024)`; MI the bill page `House Bill 4144 of 2023` listing the document) and holds half the title's words (not Michigan: its catchline title is not in the text). The number must stand in the document's front matter, so a body clause naming another bill does not count. It writes `<id>.<version>.<ext>` and a `.txt` with the usual first line, and appends url, sha256, status and the locator to a fetch log. A Texas number held by two sessions of one year is refused unless a store finding's `LegSess=` code or a single DB row picks one; a DB row naming another LegiScan bill than the one on disk is refused too. PDF texts carry no change marks here: run the `.pdf.marks.json` step before calling a PA or MA bill a text fault. Virginia is not covered: its LIS API answers 401 without a key. Checks: the twelve `official_text_*` checks in `check_tools.py`, on saved pages in `fixtures/official-text/`.
- `per_vote.votes` in a bill-table row gives the rung of each floor vote (date, chamber, tally). `record-script.ts` reads a vote that fits exactly one entry at that rung; anything else on the bill is read as before. A vote read at a rung other than the row's still goes to Opus (the script words a seat with the row's deciding words). Replay on Kansas, the one recent state with such bills: the per-vote lane went from 20 people to 0, but only 5 left the Opus lane, because the other 15 are also there for another reason. All 5 agree with the code Opus gave them, and no other script code changed.
- The control of the skip rule is the topic profile's `control_groups`. Gun-policy's went from 10 to 5 per group on 2026-11-19 (1 of 266 controls changed a code across 13 states). A new topic starts at 10.

**A third plain case (runner, 2026-11-18).** A person whose record holds Yes or No votes and none of them counts (each is on a bill the table gives no rung, or is gated), with no sponsorship and no counted No, gets a script blank: class `gate` when every vote is gated, `wording` otherwise. No votes on both sides, and a record with no Yes or No vote at all, still go to Opus. Replay against blind Opus record codes, 10 states: 67 people released, outcome the same for all 67; Opus's blank class is `off-question`, `gate`, `wording` or `nay-only` and matches the script's for 14. The standing check draws from these people first. Also: the import files a searcher's root `status` key as the `status: …` place the brief asks for (six hand fixes in two states), and `standing_yes.py` no longer fails on a held person's unreadable vote, reads the read-back against what the write wrote, and counts a row sent back for more research as one that stays pending.

**After Colorado (2026-11-19).** Colorado cost 102,494 units per person, against Kansas's 44,441. Four gaps, each
from its log. (1) `bill_table.py affected` also lists a person whose first finding on the topic is on a late bill
(two "no stance" codes stopped the early check), and gives no verdict (exit 2) when nobody holds a finding on the
bills: the pre-fill has not run since they joined the store. (2) `run_recipe.py` keeps an earlier pass of step 0 or 2
aside (`research-stage5-<n>.before-run-<k>.csv`) where the writer refused to overwrite it. (3) `bill_table.py check`
wants a bill stored from a summary (NO BILL TEXT READ) flagged for the runner, or settled; card A settles a bill with
no readable text in session A (seven such bills joined after coding, and 66 people were coded again). (4) Card B runs
the pre-fill before `affected`. And `openstates/pilot_batch.py` replaces the `make_pilot_batch.py` copied into seven
pilot folders: its dry batch names each voted bill, and `--verdict` reads the merge and the gate on it, so a reader
session meets a state's formats before a real run does. On Colorado's dry batch the merge and the gate as they were
before the run fail it (6,256 votes disagree; 3,834 named bills not found); as fixed, they pass.

**The desk in two commands (2026-11-19).** The desk is the one session left in the desktop app: it starts at about
135,000 tokens and re-reads them on every step (Kansas: 63 steps, 0.97M units; 8 to 13% of a state). `desk.py start`
does the start-up in one step (fetch, `.env` link, install, tracker, the state from the queue, reader or desk, the
lease, the desk card) and `desk.py close` the close-out (`close_state.py`, then `DESK-REPORT.md` with the facts the
final report needs). It never takes a held lease, never picks a 🛑 row, and writes nothing to the database.


**Maine's record, older Legislatures (2026-11-21).** The Maine reader read 57 floor roll calls of its 130-bill dry
batch and now reads 95: the 128th to 130th House (21) and the 131st Senate (17, up from 0). Senators are named from
member lists of the 128th to 132nd saved in the repo (`backend/src/lib/maineLegislatureMembers.ts`, rebuilt with
`openstates/me-member-lists.ts`), so the live senators page is no longer fetched and the 132nd keeps reading after the
133rd is seated; add the 133rd's list when it is. The older House PDFs print surnames only, and each is named from our
Open States roster of that Legislature: 42 of 3,169 member votes stay as printed with no line (21 a surname two seated
members share), and the fetch prints the count. Against the dump, 6 of 9,603 member votes differ, all six paired
senators. Each new refusal was watched failing on a planted fault (46 in the reader, 7 in the fetch). Maine leaves 🛑
in `STATE-QUEUE-gun-policy.md`. Details and gaps: `backend/data/legislatures/me.json`.

**After Oregon and Hawaii (2026-11-21).** Measured over eight states: a state costs 8M to 13M units whatever its
size (Nevada, 55 people: 143,115 a person; Minnesota, 203: 65,389), because about 3.6M of it is fixed: the desk
(1.4M to 1.9M over its whole session), session A's own steps (132 to 151 steps, 1.36M to 1.77M, in seven of eight
states) and session B's (0.67M when nothing goes wrong). What changed, each with the number behind it:

- **Sponsorships in the reader test.** Nevada, Oregon and Hawaii each stopped a live run at recipe step 9 on the page
  that proves a sponsorship (three runner stops, three tool edits mid-run, 13 of their 18 gate runs). Their dry
  batches had listed those pages (81, 428 and 1,266) and nothing read one. `sponsor-page-check.ts` reads a sample as
  the verifier will, and `pilot_batch.py --verdict` gives no verdict without it. On Nevada's old list it fails 6 of
  6 pages; on Colorado's it passes 6 of 6.
- **Session A is `run_setup.py`**: eight steps for A1 to A5, stopping only where a person is needed. The scripts each
  state copied from the state before are shared tools now: `results_scope.py` with `results-scope-data.ts` (the same
  scope, ids and roster as Oregon's, Hawaii's and Nevada's own copies, byte for byte), `stage5_prompts.py triage`,
  `setup_store.py` (Oregon's store step replayed: the same files, apart from two rows a ruling changed later) and
  `bill_table.py join`. The link check runs before the sponsor cover. The quote check's control is built in.
- **`check_fill_quotes.py` reads numbers and single words.** Over 3,848 real quote parts of eight states, the old
  rule caught 0 of 996 planted number changes and 424 of 1,422 planted word changes; the new one about 9 in 10 of
  each, and fails 32 honest parts (a label the fill added in front).
- **`link_check.py` wants every record of a linked member.** Nevada: 39 of the 40 lines leg B added by hand are
  named. It also names 3 unlinked records in Hawaii and 257 in North Dakota, on batches already written: check
  whether the votes on them reached those people another way.
- **The gate's `snippet-page-code`**: 122 of 27,939 written snippets hold markup or an unreadable character (100 of
  them in one Virginia batch).
- **The desk.** `desk.py write` is the write stop in one step (`--auto` on the check sets, or `--yes` for a write the runner makes), and it never
  approves when the read-back does not match the write. `leg.py --say` files the runner's words and resumes, and a
  stop prints its question. `desk.py slim` prints the commands for a desk in a terminal: about 9,000 tokens at the start,
  against about 135,000 in the desktop app, with the size guard (warn 150,000, stop 200,000). The only way to run the desk (2026-12-03).
- **A log line is never a step of its own** (3 to 17 such steps a leg, about 0.15M a state), and a searcher runs
  `topic-stage5-find.ts check` on its own file (10 files in three states were refused for a party word and reworded
  by the main session).
- Not built: mapping a blank to its reason without a hand step. All 31 such rows of four states were blanks the
  record script wrote with no `shows_side`; whether a vote on a no-position bill shows a side is in the bill table's
  free text. It needs a `side` key on a no-position row, which is a ruling.
- **`summary-second-opinion.ts`** (position summaries, step 3). `--profile <topic-profile.json> --batch <name> [--models a,b] [--timeout 180]`
  sends each `checker/<politician_id>.md` to one GPT and one Gemini model through `opencode run`, in an empty temp dir
  with secrets stripped from the environment, and appends one check per (summary, model) to `checks.jsonl`. It skips a
  (person, sha256, model) already in `checks.jsonl`, so a whole-batch re-run sends only new text, and it refuses
  (records nothing) a checker file whose embedded sha256 or person is not that row's. A timeout, error or
  unusable reply is recorded as a fail ("no usable reply: …"), never a pass. Models come from `--models` or the profile's
  `second_opinion_models`; use `opencode-go/gpt-6-luna` and `opencode-go/gemini-4-argon`. 🔴 The `opencode/…` models are
  pay-as-you-go and answered "Insufficient balance" (HTTP 402, as an error event with exit 0) on 2026-11-22; only
  `opencode-go/…` models run on the plan.
- **The rest of the position-summary tools** (recipe: STAGE5.md section 7b; all take `--profile <topic-profile.json> --batch <name>`):
  - `summary-inputs.ts [--state xx|federal] [--people id,id] [--max-findings 25]` builds `summaries/<batch>/writer/<n>.md`
    (about 10 people each), `people.json` and an empty `drafts/` for people coded `seated` or `doesnt-fit` with a saved finding.
  - `summary-assemble.ts` turns the writers' `drafts/*.json` into `summaries.jsonl` (each row carries the code's
    outcome, seat value and file sha256), `lint-refused.jsonl` and `checker/<politician_id>.md` (whose Claude checker
    writes `claude-checks/<politician_id>.json`). A bad draft goes to the refused file; it never stops the run. A
    `drafts/rewrite-*.json` draft replaces that person's earlier one, once per person.
  - `summary-write.ts [--apply --yes "<the runner's words>"] [--unit xx]` is a dry run by default (`PREVIEW.md`, `held.md`, the
    all-pass rate and each outside model's verdict agreement with Claude). A summary the two Claude checks read
    differently is `withheld` (not shown) and added to `one-person-cases.tsv`; `review.md` is its evidence. It fails a check that skips a sentence and
    holds a row whose code file changed since step 3. With `--apply --yes` it writes the draft season only and records the old text in
    `old-context.jsonl` and the run in `write-log.jsonl`. It refuses off-topic and duplicated rows, and it needs the
    `summary_sha256` column (its migration is applied separately).

## Cited law (spec `docs/superpowers/specs/2026-12-15-cited-law-wording-design.md`)

A bill whose whole text is "Section 870.044, Florida Statutes, is repealed" shows the readers a citation and nothing
else. These steps give the reader prompt the cited section's wording as it stood before the bill, word for word from
an official page, or say that none is proven. Run them between card A5 (`bill_table.py settle`) and the reader
prompts, in this order, from `backend/`. `<run>` is a new folder per run (for example
`.planning/research/cited-law/run-<date>/`).

```
python3 -I scripts/stage5/cited_law.py needs --table <bill-table-xx.json> --flagged --ds <legiscan ds> [--dates <tsv>] --out <run>/needs.tsv
# then locate -> wave -> prove, repeated until locate writes no jobs (two rounds at most):
python3 -I scripts/stage5/cited_law.py locate --needs <run>/needs.tsv --out <run>
python3 -I scripts/stage5/wave.py <run>/collect/jobs.tsv --out <run>/collect/wave --add-dir <run>/located     # only when locate wrote jobs
python3 -I scripts/stage5/cited_law.py prove --needs <run>/needs.tsv --located <run>/located --research <research root> --ds <legiscan ds> --topic <key>
```

then, once `prove` exits 0, `bill_readers.py prompts ... --ds <legiscan ds> [--dates <tsv>]` as usual (the same `--ds` and `--dates`, so it
finds the same bill dates).

- **needs** prints on stderr one line per bill date (`DATE <bill> <date> <source>`, or `NO DATE <bill>`), and every
  removal it could not turn into a need: `UNPARSED` (a session law, a chapter, a staff summary), `UNPARSED-LONG`, and
  `SUNSET` (a repeal date the bill states, "is repealed July 1, 2027", as in Utah's 63I-1-2xx lists; also printed for
  a section that has a need beside it). Ohio's "That existing sections ... are hereby repealed" (the old text of a
  section the bill amends) is not a need; it prints `OHIO-EXISTING <bill> <first 120 characters>` (with `--audit`
  on stdout too), so none is dropped without a word. `NO DATE <bill>`: no structured
  date; give one in `--dates` (`bill  date  source`, the source naming the record, never prose) or leave it. Several
  tables: run it once per table and join the files under one header. `--truth <tsv>` picks the calibration bills.
- **locate** writes `<run>/located/<key>@<bill_date>.json` itself for an act in the store and for the dated-edition
  states (Florida, Minnesota, US Code), fetching their pages into `<run>/pages`; every other citation gets one Sonnet
  collector job in `<run>/collect/jobs.tsv` (`<run>/collect/<key>.md`), which writes `<run>/located/<key>.json`. A
  collector never supplies the wording, only where to read it.
- **prove** judges each page by the URL that served it (for Florida, Minnesota and the US Code that URL must name an
  edition year: a redirect to the undated current page is refused), and refuses an edition proof outside Florida, Minnesota and
  the US Code (a collector's cut-off is never proof) and anchors that do not span the whole section (the site's
  section pattern, or on Maine's, Kentucky's and Ohio's current page the history marker right after `end_words` and
  `start_words` right after the section heading, one first-subsection label at most; Utah has neither). It
  fetches each page itself, saves it under `<research root>/cited-law/raw/<scope-dir>/<key>@<date>.<sha8>.<ext>`
  (not committed), and writes either a proven version to `backend/data/source-store/law/<scope-dir>/<key>.json` or a
  dead end to `backend/data/source-store/dead-ends.jsonl`. Commit both. `npm run source-store -- validate` checks them.
- **Two runs per citation, then the guard.** A collector's `none` record, or one `prove` refuses, after its first run
  is not a dead end: `prove` prints `RETRY <bill> <key>` (exit 4) and moves the record aside, and the next `locate`
  writes the job again (`run 2 of 2`). A need with no record and no run is `NOT LOOKED UP` (exit 4), never a dead
  end. After the second run `prove` writes the dead end. A record `locate` wrote itself (`<key>@<date>.json`) that
  fails, is unreadable or is for another key is a dead end at once, and `prove` moves that file aside to
  `<key>@<date>.json.bad` so a `locate` after the dead end expires writes it again. Runs are counted from the wave's result files
  (`<run>/collect/wave/collect-<key>.result*.json`; `<run>/tries.json` only reports them, rewritten on each `locate`
  for every key of the needs file; an unwritable `--tries-file` only prints a warning, after the `GUARD` lines). A key that still needs a
  job after two runs stops `locate` with `GUARD <key>` and exit 3, and nothing more is spent. A dead end is not looked
  up again for 183 days.
- **The no-law rule (2026-12-16).** A repeal that passed removes its own section from edition N+1, so the bracket
  cannot close, and the no-session rule fails in any state that files bills all year (Florida). Then edition N alone
  is proof when every law ENACTED between N's cut-off and the bill's date (`_cited_proof.laws_enacted`: the bill's
  first approval, became-law, chapter-number or override action; a filing, a vote, a veto or the chapter number of a
  law approved before the cut-off makes no law) is on file and names neither the section nor its chapter. Give each
  such law's official text in the located record: `"laws": [{"session_id": "2212", "bill_number": "S0002", "url":
  "<official enrolled text>"}]`; `prove` fetches and searches it, and names any law it lacks. A session copy dated
  before the bill still covers the window when `<ds>/_masterlists/<XX>-<sid>.json` (a `getMasterListRaw` through the
  counted gate, `{"fetched_at", "data"}`, taken after the bill) shows no bill of the session with a later action.
  First use: FL-H-6025-2025 and FL-S-952-2025 (s. 870.044; laws 2025C SB 2 and SB 4).
- `prompts` refuses (exit 2) a flagged bill with a need that has neither a proven version nor a dead end: the lookup
  was skipped.

## PDF change marks and repeated sections in the readers' whole-bill copy (2026-12-16)

- **A PDF copy shows its drawn marks.** `bill_readers.py prompts` reads a saved PDF from `<pdf>.marks.json`, written by
  `npx tsx scripts/stage5/pdf-change-marks.ts <pdf>...` (made on the fly when missing; `STAGE5_NO_NODE=1` turns that
  off). It reads the lines a legislature draws through deleted words and under added ones, filled rectangles or
  stroked lines, character by character (`scripts/lib/pdfMarkedText.ts`, `changeMarkedTextFromGeometry`), and is
  used only while its `pdf_sha256` is the PDF's own and it found a mark; otherwise the PDF is read with pdftotext and
  said to carry no marks, as before. ND-SB-2034-2019: the added "or other place of worship" was invisible.
- **A copy over 60,000 characters shows each repeated section as its differences** (`collapse_repeats`): California
  prints one section up to eight times; CA-AB-2629-2024's change (adding s. 1370.02) was in the copy's seventh copy,
  past the cut.
- Controls (real prompts, master's tools and store against this branch's):
  `.planning/research/bill-reader-calibration/input-fixes/` (`control.sh`, `CONTROL.md`).

## Shadow reading: the clean calibration test (2026-12-16)

The answer pool for scoring the readers was spent by the exam of 53. Fresh answers come from new stop-1 sheets, read
by the readers first, in shadow (`shadow.py`; its header has every rule):

```
X=.planning/research/bill-reader-calibration/shadow/<topic>
python3 -I scripts/stage5/shadow.py prompts --profile <json> --table <bill-table-xx.json> --root $X --run <xx-date> --state xx --ds <legiscan ds> --exposed <truth tsv>...
python3 -I scripts/stage5/wave.py $X/runs/<run>/jobs.tsv --out $X/runs/<run>/wave --add-dir $X/runs/<run>      # ~114,000 tokens a bill: say so first
python3 -I scripts/stage5/shadow.py seal --root $X --run <run> --table <bill-table-xx.json> --profile <json>      # before the sheet goes to Chris
# ... stop 1 as always: Chris answers; bill_table.py settle <bill> --answer "<his words>" --by "Chris Andrews" [--rung n|none ...]
python3 -I scripts/stage5/shadow.py score --root $X --tables <bill-table-xx.json>[,...] --profile <json>
python3 -I scripts/stage5/shadow.py verify --root $X
```

- Settles nothing and never touches the profile; `bill_readers_calibrated` stays Chris's switch.
- Fresh only: a bill named in a truth file, an old answer sheet (`--exposed`) or the topic's `coder-rulings.md`, a
  row Chris has settled, and a per_vote or earlier-version row are left out, each printed.
- The ledger (`ledger.jsonl`) chains each line to the one before by sha256; `seal` records each sealed file's sha256
  and makes it read-only. `score` counts an answer only when its `settled_at` is after the bill's seal, and stops
  (exit 2) on any changed file or line. `seal` prints bill ids only: whoever records Chris's answers stays blind to
  the readers'.
- The verdict is read once, over the first `checkpoint_examined` (50) answered bills by seal order, written in
  `exam.json` before any reader ran; the running score before it says "NOT A VERDICT".
- First live run (gun-policy truth bills, 2026-12-15): `.planning/research/cited-law/RESULTS.md`; limits met are in
  the spec's "Limits and what we tried".

## Ladder health after every batch (2026-12-21, STAGE5.md §5a)

```bash
npx tsx scripts/stage5/ladder-health.ts --profile <abs stage5>/topic-profile.json --batch <label> --batch-units state:xx --append --file
npx tsx scripts/stage5/ladder-health.ts --profile <abs stage5>/topic-profile.json --backfill --append   # once, to start a topic's trend file
```

- Reads codes, roster, every `bill-table-<xx>.json`, the store's findings and instruments, and `one-person-cases.tsv`;
  no database, no model. Logic and bars: `scripts/lib/stage5LadderHealth.ts` (tests beside it).
- Conflicts read the ladder's two sides from the profile's `sides`, never an assumed middle rung. Each person's Yes acts
  are read as `record-script.ts` reads them (vote gates, a sponsorship's multi-subject or near-unanimous gate,
  `per_vote.votes`, a Yea against the bill).
- Every person scanned is in `<stage5>/ladder-health/<date>-<batch>-people.tsv` with the verdict and reason.
- Exit 0 healthy, 3 failed codes, 4 a ruled bar (the item blocks the topic), 5 proposed bars only (the item blocks
  nothing), 1 bad input. `--file` files the proposal and the waiting item only when a bar is crossed.
- `--backfill` orders the units by their first code and writes one cumulative row each, from TODAY's codes and tables:
  it shows how the topic's units add up, not what the measure would have said on the day.
- Controls (planted conflict, planted misfit, planted seat against the record, the D64 Mississippi rows):
  `.planning/research/ladder-health-2026-12-21/controls/run_controls.py`.
