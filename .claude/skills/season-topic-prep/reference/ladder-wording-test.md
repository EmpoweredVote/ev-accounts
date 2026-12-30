# The ladder wording test

Run this before the owner sees a new or changed ladder, and again after any change to a rung. It costs about
5,000 tokens a reader. Learned on `education-library-books`, 2026-12-22.

## Write the rungs first
- A rung says **what happens to the thing the topic is about**, not which step of a process comes next.
- No rung uses a word whose meaning is the dispute (for example "explicit" or "unsafe"). Describe the rule. An
  explanation quotes the rule's own words for what it bans.
- Two neighbours never lean on the same verb or the same person's choice ("a parent blocks" beside "a parent permits").

## Before any exam: can records prove each rung?
Two possible topics passed their wording exams and were then recommended for dropping because of the records (`border-enforcement` and
`legal-immigration`, 2026-12-22). Do this first; it is cheaper to fail here.
- For each rung, write down the act that would show **every part** of it, and find that act in real records. A part no
  bill can show ("keep the other limits as they are", "only these groups", "for everyone: A, B and C") leaves the rung
  empty or claims too much. On `legal-immigration`, 263 of 540 people had a rung when one part was enough, and 38 when
  every part had to be shown. Reword the rung to what the records show, or plan for own words.
- Count people per rung, not bills, and write the marks and the stop rule first. Suggested marks: 40% of the people
  tried get a rung, and no rung holds over 60% of them. Report also how many rest on one bill, and which rungs are empty.
- To place many people from bills, have two clean readers record **what each bill does, without showing them the rungs**
  (about 900 tokens a bill for the pair). A reworded ladder can then be counted again with no new reading. That count is a
  **forecast**: before the owner hears it as a result, two clean readers sort the bills near the changed rung with the new
  words in view, and the same readers sort the biggest ones with the old words too. On `same-sex-marriage` (2026-12-29)
  the forecast was 1,221 people placed and the reading gave 982: the verb of the new rung shut out a federal law that
  only recognizes marriages, which no recorded fact had shown.
- **A cut text can hide the deciding words, and two readers of the same cut will agree on the wrong sort.** Before the count,
  read again on a longer cut every bill that readers put on no answer or only nearest and that carries people. On
  `same-sex-marriage` (2026-12-29) this placed 23 more people.
- Take bill numbers from a file and check each title against the official record. Five numbers typed from memory were
  other bills, and a wrong finding reached the owner.

## Clean readers only
A subagent is **not** a blind reader: it receives the owner's messages and the project memory. Start each reader as a
separate session, from an empty folder, with the whole exam on standard input:

```bash
claude -p --safe-mode --setting-sources "" --strict-mcp-config --tools "" --no-session-persistence \
  --output-format json --model <haiku|sonnet|opus> < prompt.md > raw-<model>-<n>.json
```

Control, run first: ask one such session what it knows about the user, the project and earlier messages. If it knows
anything about the topic, stop. Run the readers at the same time, two on each model.

## The exam
Write `exam.json` (pass marks and expected answers) before any reader runs. Use new opinions in every round.
1. **Neighbours:** each reader says how each pair differs and marks it easy or unclear. Pass: 22 of 24 easy, and no
   pair below 5 of 6.
2. **Opinions:** twelve everyday opinions, each placed on one rung. Pass: 10 of 12 on the same rung for at least 4 of
   6 readers. For each rung, one opinion limits the act to some of the people covered (younger grades, one place).
3. **Odd words:** any word read twice, and any answer unfair to the people who would pick it.
4. **Unsure voters** (a comparison between versions, not a pass mark): twelve invented people with vague views ("I never
   thought about the numbers"). Could each one pick without guessing, and what is missing? Two things helped on
   `legal-immigration`: one line of official figures in the question, and an answer for "it is about right now". Model
   readers do not replace asking a few real people.

Never re-score a run. **Try as many versions as the ladder needs** (Chris Andrews, 2026-12-22: "we should go through as
many versions as is needed, we just want to give explanations for our changes"). For each version write in `exam.json`
its number, the one thing that changed, and which reader answers led to the change. Many tries make a chance pass more
likely, so a version is done only when it passes **two** exams run on different readers with different opinions. Show
the owner the final wording with the list of versions and the reasons.

## Then real records
Three clean readers place a held-back set of real records on the rungs, names and places removed. Report **the share
that reach a rung** beside the agreement. Blanks agree with each other: 45 of 45 records agreed on this topic, and 37
of them were blank. Read why each one is blank before blaming the rungs or the records. **Agreement is not proof
of the rung:** if the readers' rules are looser than the rung's own words, readers agree and the rung is still unproved.
Write the rules before drawing the records, and check that each rule asks for everything its rung says.

🔴 **Run the records a second time without the reading rules** (healthcare, 2026-12-28), with new readers and only the
question and the rungs. With the rule "help only, or rules only, is enough", 45 of 45 bills agreed. Without it, readers
placed 11 of 11 bills of one rung and 1 of 8 of its neighbour, whose wording said more than any of its bills shows. Do
this before the owner approves the wording, because the rungs with a gap are the ones to reword. Ask "which answer does
this record show? 0 if it does not show which"; asking for "the best fit" hides the gap (30 of 48 against 11 of 48).
Include a bare "repeal the law" record on any topic that has one law at its centre: it names what ends, not what follows.
