# Learning from the bill readers: after every reader run

The two bill readers (`bill_readers.py`, spec 2026-12-12 §7) get better only when each miss is traced to its cause
and the cause is fixed where it lives. This page is that loop. Run it after every scored reader run (a calibration
or a practice run) and, once a topic's readers are on, each time Chris overturns a reader-settled bill.

Why: three calibrations and a practice run (2026-12-12 to 12-16) failed for a different cause each time, found only
by reading every miss in the readers' own reasoning.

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
| The answer is older than a ruling that now decides it | cites a ruling dated after the answer | the panel (§1a); then the truth file and the bill table, after the impact check ([rule-impact.md](rule-impact.md)) |
| No ruling names the act | "no ruling names …", then a guess from the ladder | the panel decides the bill; its proposed rule becomes a proposal (`npm run rulings -- propose`) |
| A ruling stretched past its words | cites a ruling whose words name a different act | narrower ruling words, or a line in the reader prompt |
| The text does not show the change | "the text does not show …", "no struck words marked" | an input fix (the saved copy, the cited law); until then the bill is held |
| A fact outside the bill | the reading is right on the text but the state's law at the date changes it | a ruling that names the fact; until then the panel |
| The readers split | two reasonings that weigh the same parts differently | a ruling on the weighing, if the same split recurs |

### 1a. The panel decides; Chris reads why

Chris is not the expert on these bills (2026-12-17). A bill the readers dispute with his answer, or one no ruling
decides, goes to the panel, not to him: Sonnet blind and the fact-question method decide (Claude only, D83; state
the tokens first), then an Opus judge reads every opinion twice, in opposite orders. A bill is decided only when
both reads agree and bills with identical text agree (2026-12-17 the judge gave HI-SB-416 rung 4 in 2023 and no rung
in 2024 on the same words); otherwise it is unsettled and the earlier answer stands. Each decision and its plain
explanation stay in the run folder (`panel.json`). They are meant for `essentials.bill_rung_decisions` (CA_0751), but no
code writes that table yet; until then the reasoning records (§5) hold them. A change reaches the bill table only after the impact
check and Chris's yes on its signs. A finished run is never re-scored with a changed key. Review answers accepted in
bulk from a recommendation first: they were all 15 likely corrections among 42 disputed. Tool:
`backend/scripts/stage5/_panel.py`, run through `checker.py panel` (1b).

### 1b. The panel decides the bills the readers could not (G0 holds)

When the checker's two readers abstain or split, `checker.py panel prepare` asks the deciders (never the bill's G3
identity; [decision-checker.md](decision-checker.md) "Claude only") and writes two Opus judge reads a bill; run the
wave, then `checker.py panel load`. A bill is decided only when both reads agree and no identical-text bill disagrees,
in this run or in force in any table; otherwise it stays held. The next `decide` sends a decided answer through G1
(on the judge's rulings), G2 and G3, like a reader answer. Panel bills are sealed, audited, scored and braked as
their own stratum (`panel`, `before-switch-panel`), every one audited until that stratum's verdict passes at 20. Both
readers `cannot-read` is a text fault and never goes to the panel; so is a bill whose text shows no change marks and
has no prior law on file (G0 `text-fault`, never read: fetch its prior law, then read it). Date a prior-law copy by
what it prints (history lines, an edition or session label, or a match with the bill's own existing-law words), never
by a capture or file date alone, and name that line in the file header: South Carolina's site printed Act 111 of 2024
months after it took effect, and Maryland's `<YEAR>RS` statute files are made on varying dates. With no
`prior-law-status.tsv` row the hold runs only in TN and SC (D38); elsewhere such a bill is read with `NO_OLD_LAW_NOTE`. Spec:
`docs/superpowers/specs/2026-12-18-checker-panel-decides-g0-holds-design.md`.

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
- Estimate a run's tokens from the last run's tokens per reader (2026-12-16 replay: ~70k Opus tokens), and state them first.
- A practice run is not the exam. The exam draws from bills never used.

## 4. File the lesson

File one step lesson per run with the count in each cause and the fix each got (`npm run lessons -- add`, see
[lessons-and-scorecard.md](lessons-and-scorecard.md)). A cause seen in two runs becomes a change to this skill in the
lessons review. A fix counts as working only when a later run, on bills that can fail, shows that cause gone.

## 5. When a ruling, a rung or a model changes, find what rests on it

`build_record.py` turns finished runs into reasoning records: one line per bill decision, with its rules and their
versions, its words and its models. After a run is scored, add it (from `backend/`):

```
python3 -I scripts/stage5/build_record.py --run <run folder> --out <records.jsonl>
python3 -I scripts/stage5/check_record.py --records <records.jsonl>      # and once with --controls
```

Then, for each change, ask before anything is coded again:

| What changed | Ask |
|---|---|
| A ruling was edited or withdrawn | `where_used.py --records <jsonl> --ruling <id>`; `--changed` lists every ruling edited since a run |
| A rung was reworded | `where_used.py --records <jsonl> --rung <n> --text "<today's wording>"` |
| A model was retired | `where_used.py --records <jsonl> --model <name>` |
| A NEW ruling, or the full list to read again after any change | `recheck.py` (below) |

- "OLDER" means read the bill again, not that it is wrong. Any edit to a ruling makes a new version, a new example too.
- Read the LIMITS lines. They count the decisions that name no rule. A new or wider ruling can also reach bills that never
  cited it, and no record shows those. `where_used.py` does not cover the live bill tables; `recheck.py --tables` does, as far
  as the rows name a ruling.
- A changed answer still goes through the impact check ([rule-impact.md](rule-impact.md)).

**The reader's record** (an option, off by default): `bill_readers.py prompts --with-record`, with `"reader_record": true` in
the run's `exam.json`. Each reader then also lists every change, every rule that fits it, which one decides, why the
neighbouring rungs do not fit, and the direction; `NO RULE` marks a change no rule covers. Without it those fields are
"unknown". No gate reads the record, and its faults are printed (`READER RECORD ...`). It makes the prompt longer and could
change answers, so no scored run may use it until a test of its own supports it.

### 5a. The list to read again

```
python3 -I scripts/stage5/recheck.py --records <jsonl> --tables <stage5> --out <new tsv> \
  --ruling <id> | --changed | --new <draft file> [--id <id>] | --rung <n> --text "<new wording>" | --model <new name>
```

- **New ruling:** decisions that cite a ruling in its `nearest` list, that are on a bill it names, or that name no rule. So
  fill `nearest` with care: a decision that rests on a rule missing there is not found.
- **Rung:** decisions on it and on the rungs beside it. **New model:** every decision another model made.
- **Live tables:** a row counts only when it names the ruling's full id. Most rows name none; the tool prints how many. Never
  read the list as complete.
- `checker.py reverse` already reopens rows the checker settled when a ruling's example bills turn against them. Use it for
  that. It does not see new wording, a reworded rung or a new model.
- Nothing is erased. Read the bills, then add the new run with `build_record.py`: it marks each old record replaced.

### 5b. The permanent set: what did the change do?

`core_set.py` reads the same known bills before and after a change. Its data stays in the research folder.

```
python3 -I scripts/stage5/core_set.py prepare --size CORE --set … --key … --reasons … --map … --profile … --pre … \
  --opus <id> --sonnet <id> --out <new folder>          # no model runs; prints the token estimate
python3 -I scripts/stage5/core_set.py compare --base <run> --new <run> --set … --reasons …
```

- It shows **change, not accuracy**: the bills have been seen. Never quote it as a success rate. It prints none.
- Run it from a checkout with `node_modules`; without it, marks in PDF bills that have no saved marks file are not read.
- CORE (39 bills) for a rule or prompt change; FULL for a new model. Change one thing at a time.
- `core-reasons.jsonl` and `map.json` hold the answers. `prepare` refuses when a word of theirs is in a prompt.

**Hiding a bill whole** (an option, off by default; `_hide.py`): `--hide-whole --twins <json>` with `--leave-out`, or
`"hide_whole_example": true` in `exam.json`. The usual way leaves "[a bill]" beside the rule's answer, which hints at it. This
way cuts the example of the bill and its twins. A line it cannot cut cleanly is dropped and listed in `leave-out.json`. A
rule that names only the bill is dropped, as before. Use it for any run on bills that a ruling names.
