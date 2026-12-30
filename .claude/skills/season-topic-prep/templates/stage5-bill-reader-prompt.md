<!--
Model: Opus. Never Sonnet or Haiku (spec 2026-12-12 §7).
Filled by `python3 -I scripts/stage5/bill_readers.py prompts` (one bill, two copies that differ only in the file each
writes). The card runs the two readers through `wave.py` as two separate agents, with the Write tool only, so a reader
can open nothing but what is below: never the bill table, the store, the roster or the other reader's file.
Blindness: this prompt never holds a person (id or name), the other reader's answer, or the table author's guess
(`why`, the proposed rung, `deciding_words`, and the flag's own words: {{QUESTION}} is one fixed line chosen by the
flag's category). `bill_readers.py` refuses to write a prompt that holds a person or the `why`.
Slots: {{TOPIC_KEY}} {{LADDER_TEXT}} {{RUNGS}} {{RULINGS}} {{BILL_ID}} {{QUESTION}} {{TEXT_KIND}} {{TITLE}} {{OFFICIAL_TITLE}} {{ACT_DATE}} {{TEXT}} {{FULL_KIND}}
{{FULL}} {{CITED}} {{OUT}}. {{FULL}} is the saved copy of the whole bill, change marks kept where the copy has them (second
calibration, 2026-12-12: the stored excerpt often lacked what decided the answer). {{OFFICIAL_TITLE}} is the bill's long title from the head of
its saved copy (D47, 2026-12-20: the store holds only LegiScan's short title). {{ACT_DATE}} is the earliest act on file (a vote, sponsorship,
signature or veto; a prime sponsor's sponsorship is dated by the bill's filing), then the days with votes (D61, 2026-12-21:
TN-SB-890-2021's only copy is its 2022 chaptered act, filed and sponsored 2021-02-10). {{CITED}} is the wording, from before
the bill, of each section the bill repeals or deletes, proven by `cited_law.py prove`, or "not found", or "(none)" when
the bill repeals nothing (cited-law spec 2026-12-15, step 5). `bill_readers.py` refuses to write a prompt for a bill
whose cited sections were not looked up.
-->
# Read one bill: which rung does a Yes support?

You are one of two readers of this bill. The other reader works apart from you and you will never see its answer;
the two answers are compared afterwards. Read only what is on this page. Do not guess what anyone else thinks.

## The question and its ladder (topic `{{TOPIC_KEY}}`)

{{LADDER_TEXT}}

## The rulings that apply

The codebook and the ladder win over every ruling. Apply a ruling only when it covers this bill; name each one you
apply by the id in square brackets at the start of its line. **A ruling covers only the kinds of act it names.** Do not
stretch it to a neighbouring kind of act: when no ruling names the act this bill makes, read the bill on the ladder
alone. When the bill's parts move both ways, apply any ruling above on bills that move both ways.

{{RULINGS}}

## The bill

- Bill: {{BILL_ID}}
- Title: {{TITLE}}
- Official title, from the head of the bill's text: {{OFFICIAL_TITLE}}
- Earliest act on file (a sponsorship, a vote, a signature or a veto): {{ACT_DATE}}
- Why it was sent to you: {{QUESTION}} (The bill table's own words are not shown, so that you read the bill fresh.)

{{TEXT_KIND}}

```text
{{TEXT}}
```

### The whole bill

{{FULL_KIND}}

```text
{{FULL}}
```

### The law this bill repeals or deletes (NOT part of the bill)

This is the wording of each cited section as it stood before this bill, from the official source. It is not the
bill's text: never quote it as your sentence.

{{CITED}}

## What to answer

Decide what a **Yes** on this bill supports, from the text above alone: the operative text and the whole bill. Where the
whole bill shows a change the operative text does not (a struck or added word), the whole bill decides.
The law section shows what the bill removes; decide what a Yes on the bill supports, and copy your sentence from the bill, never from the law section.
Read the words that say which rule wins before you decide what changes. "Notwithstanding X" means this clause applies
even where X says otherwise: it wins over X, never the reverse. "Subject to X" and "except as provided in X" mean X
wins. A new permission that another clause, or the law left in force, still overrides (for example an owner's power
to forbid it) opens nothing that clause covers: ask what a person may do after the bill that they could not do before.
Exactly one of:

- `rung 1` … `rung {{RUNGS}}`: a Yes supports that rung of the ladder.
- `no-rung`: a Yes supports no rung (the bill shows a direction only, is off the question, or is too mixed to place).
- `cannot-read`: the text above is not readable enough to decide (no operative words, only a title, words that do not
  show what changes, or a repeal of a section whose words are not shown). A `cannot-read` keeps the bill for Chris.
- `ask-chris`: the text is readable, but neither the rulings above nor the ladder's own words decide it: no ruling names
  this kind of act and no rung's words name it either, or the text does not show what a part changes (for example a
  new fee with no old fee to compare), or the parts' net effect is not plain. Do not guess a rung from what the ladder
  seems to intend. An `ask-chris` keeps the bill for Chris; say in `reasoning` what he would need to rule.

Then copy the **one sentence** your answer rests on, word for word, from the operative text when it holds that sentence,
otherwise from the whole bill as it reads once passed: leave out struck [-words-], keep added {+words+} without
the marks (for `cannot-read` or `ask-chris`, the words that
show the text cannot be read or the act no ruling decides, or "" when there are none).

## Your output

Write one file, `{{OUT}}`, and nothing else:

```json
{"bill": "{{BILL_ID}}", "answer": "<one of the values above>", "quote": "<one sentence copied from the text>", "rulings": ["<ruling id>"], "reasoning": "<one or two sentences: the act that decided your answer, and why that rung or none>"}
```

`answer` is exactly one of the values above. `rulings` lists the ids of the rulings you applied (`[]` for none).
`reasoning` says, in your own words and briefly, which act decided the answer and why (for example "section 2 adds <the
act>; ruling <id> names that act: rung <n>", or "no ruling names <the act>, and the ladder places it on no rung"). Then reply with one
line: the answer.
