# Learning from the bill readers: after every reader run

The two bill readers (`bill_readers.py`, spec 2026-12-12 §7) get better only when each miss is traced to its cause
and the cause is fixed where it lives. This page is that loop. Run it after every scored reader run (a calibration
or a practice run) and, once a topic's readers are on, each time Chris overturns a reader-settled bill.

Why (2026-12-12 to 2026-12-16): three calibrations and a practice run failed for different reasons each time: thin
input, rulings that lived in one state's notes, rulings stretched past their words, answers older than the rulings
that now decide them. Each was found only by reading every miss, and the first runs had to guess the readers'
reasons. Lessons 2026-12-13-gun-policy-5-3, 2026-12-16-gun-policy-5-1 and 5-2.

Since 2026-12-16 the readers' decisions go through the decision checker ([decision-checker.md](decision-checker.md)).
Its misses enter this loop too: a checker-settled bill Chris overturns (logged like a reader overturn), a spot-check
miss (`shadow/<topic>-checker/misses.tsv`: record the lesson and the fix with `checker.py spot fixed`, or the brake
stays on), and in the replay every wrong decision and every right one held (`score.json`: which gate caught or cost it).

## 1. Class every miss by the readers' own reasoning

Read both readers' `reasoning` (the reader file; `calibrate` prints it on each miss). When Chris changes the rung of a
reader-settled bill, `bill_table.py settle` files the step lesson itself and logs it in `<stage5>/reader-overturns.tsv`;
class it the same way. Put each miss in one cause:

| Cause | Sign in the reasoning | Where the fix goes |
|---|---|---|
| The answer is older than a ruling that now decides it | cites a ruling dated after the answer | a question sheet for Chris; then the truth file and the bill table, after the impact check ([rule-impact.md](rule-impact.md)) |
| No ruling names the act | "no ruling names …", then a guess from the ladder | a proposal (`npm run rulings -- propose`) for a topic-wide ruling |
| A ruling stretched past its words | cites a ruling whose words name a different act | narrower ruling words, or a line in the reader prompt |
| The text does not show the change | "the text does not show …", "no struck words marked" | an input fix (the saved copy, the cited law); until then `ask-chris` holds it |
| A fact outside the bill | the reading is right on the text but the state's law at the date changes it | a ruling that names the fact, or `ask-chris` |
| The readers split | two reasonings that weigh the same parts differently | a ruling on the weighing, if the same split recurs |

A miss can also show that Chris's answer was wrong on the text. Put it on the sheet as such; never change a truth
answer without his word.

## 2. Keep the answer key current

After any batch of new rulings, before the next scored run, run the audit from `backend/`:

```
python3 -I scripts/stage5/answer_key_audit.py --truth <truth tsv> --stage5 <stage5> [--pre <pre-stop-1 tables>] \
  --rulings <new ids> --readers <run folders…> [--patterns <json> --controls <tsv>] --out <json>
```

It lists truth answers the current table already contradicts (stale), reader answers that cite a new ruling and
differ from the truth, and, with `--patterns`, every truth row whose table text names an act a new ruling covers.
The pattern screen gives no verdict unless each known case in `--controls` hits. Read every candidate by hand; put
the real ones on a question sheet. The first audit, by hand: `.planning/research/bill-reader-calibration/ANSWER-KEY-AUDIT.md`.

## 3. Test a fix only where it can fail

- Re-test a fix on bills no ruling names (`named.py` over every ruling file). A ruling that describes a bill gives a
  reader its answer, even with the bill's number blanked.
- Estimate a run's cost from the last run's cost per reader (2026-12-16: $0.23), and name it before asking Chris.
- A practice run is not the exam. The exam draws from bills never used.

## 4. File the lesson

File one step lesson per run with the count in each cause and the fix each got (`npm run lessons -- add`, see
[lessons-and-scorecard.md](lessons-and-scorecard.md)). A cause seen in two runs becomes a change to this skill in the
lessons review. A fix counts as working only when a later run, on bills that can fail, shows that cause gone.
