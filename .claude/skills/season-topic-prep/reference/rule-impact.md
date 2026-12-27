# The impact check: before any rung change is applied

🔴 **No bill-table rung changes, for any reason (a new ruling, a rung review, a cross-state review, a reader or desk
finding), until this check has run on it and Chris has seen its warning signs.** It costs seconds and no model calls:
it reads votes and sponsorships only.

Why (2026-12-12): a cross-state review recommended moving one Mississippi bill from rung 5 to rung 4 to match a
Tennessee ruling. The check showed the move would drop 51 rung 5 seats; a re-read showed the bill removes the permit
for ordinary carry, so rung 5 was right and the recommendation was withdrawn. The same review's other six moves
changed no seat. Rung review 2 (2026-11-21) had found the same way that one wording would have moved 43 seats.

## Run it

1. Write the changes, one per line: `<bill id><TAB><new rung | none>`.
2. Run (from `backend/`):

   ```
   python3 -I scripts/stage5/rule_impact.py check --stage5 <stage5> --changes <tsv> --sides <profile sides> \
     --out <research>/rule-impact-<date>/run.json --log <research>/rule-impact-log.tsv
   ```

   Where the topic reads rung 3 beside 4 or 5 as "the further act decides", put `"middle_beside_upper": "further-act"` in
   its topic profile first; without it the check calls each such record two-sided.

   Exit 0: no warning sign. Exit 1: at least one. Exit 2: bad input.
3. The first time on a topic, and after any change to the tool, run a positive control first: move one well-backed
   rung 2 bill to rung 4 in a scratch changes file. It must exit 1 with `two-sided`. A check that has never been seen
   failing proves nothing.

## The warning signs

| Sign | What it means | Starting threshold |
|---|---|---|
| `two-sided` | a record turns two-sided (a rung 2 seat gains a rung 4 act) | any |
| `seats-move` | seats change rung or are lost | 10 seats, or a quarter of the bill's seated backers |
| `other-side` | the bill's seated backers sit on the other side of its new rung: the bill may not measure what the rung says | a quarter of them |
| `new-seats` | blanks would seat: the rule may be too broad | 10 |
| `closed-seat` | a person marked closed or dropped (`scope.tsv`) holds a saved placement the change moves or takes away. Their placement still shows, so re-code them too | any |
| `gated` | most Yes acts on the bill are near-unanimous: it does not separate stances | half |
| `control` | the plain rule matches too few codes on file, so its predictions cannot be trusted | below 85% |

Two signs the script cannot see: the same kind of act read differently in other states (a cross-state review of the
state notes) and voter placement on new rung wording (Stage 4 light check). Name them in the question to Chris when
the change comes from a new kind of act.

A sign is a reason to look, not a verdict. Show Chris each sign with the people and bills behind it, and the
recommendation: keep the change, re-read the bill, or withdraw. The plain rule ignores the licence rule, ruling D,
rulings that name a bill and own words, so read every `two-sided`, "read by hand" and `control`-miss person first.
**A `control` sign blocks only after that read** (2026-12-16, 2026-12-18: every miss was a rule the plain rule does
not model): apply when every miss is a licence-rule, named-ruling, own-words or stale-note case, not when 3 or more
are coder errors or unclear.

## Apply, then learn

1. Apply only what Chris approved. Each changed row keeps its old values in `history`.
2. Re-code the people in `run.json`'s `people` whose changed bills were applied (`run_state.py --round <name> --ids`).
   Not `bill_table.py affected`: it is for bills that joined late, reads only today's rungs, and misses everyone a
   bill that lost its rung used to seat.
3. **Look for placements left with no support** (2026-12-22, gun policy: two senators stayed at rung 3 on a bill that no
   longer had a rung, while the check said nothing moved):
   - `python3 -I scripts/stage5/rule_impact.py unsupported --stage5 <stage5> --sides <profile sides>` after the re-code,
     and again before a topic opens. Read each person it names.
   - Search the reasoning saved in the draft season for each changed bill's name. Everyone who still leans on the bill gets
     new words, even when the rung stands. A list made from the impact run alone is not enough: it holds only the people
     the run looked at.
   - Say how many people were looked at and how many were left out. Never report "nobody moves" when anyone was left out.
4. **The learning step.** After the re-code, run:

   ```
   python3 -I scripts/stage5/rule_impact.py verify --run <run.json>
   ```

   It scores each prediction against the code on file now. A person on a change held after the check, or whose code
   is older than the run file (never re-coded), is named and not scored. Then, in the lessons step
   ([lessons-and-scorecard.md](lessons-and-scorecard.md)), file a step lesson for each of these:
   - a `verify` miss: the plain rule predicted a seat the coder did not give;
   - a sign Chris overruled (he kept the change anyway): the sign may be too sensitive, so name its threshold;
   - a seat that moved in the re-code with no sign before it: the check missed something, so name what it missed;
   - a control below 85%: name what the plain rule failed to model.

   ```
   npm run lessons -- add --topic <key> --stage 5 --what "<what happened, with the counts>" --change "<the threshold or rule to change>"
   ```

5. The lessons review turns a lesson seen in two runs into one pull request that changes `rule_impact.py` (a
   threshold, or a rule the plain seat should model) or this page, and says why. Never change a threshold without a
   lesson behind it.
   A wrong result that reached the saved data does not wait for a second run: see the review rule in
   [lessons-and-scorecard.md](lessons-and-scorecard.md).
