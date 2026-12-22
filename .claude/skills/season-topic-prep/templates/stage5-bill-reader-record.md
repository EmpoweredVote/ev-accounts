<!--
The reader's record: an OPTION of `bill_readers.py prompts` (--with-record; "reader_record": true in the run's exam.json), OFF by
default. With it off nothing here reaches a prompt. With it on, `_reader_record.py` puts this section inside "## Your output" of
stage5-bill-reader-prompt.md, for both readers. It sits there because the third check, the panel's deciders and its judges all cut
the prompt at that heading or before it: their prompts stay the same with the option on or off.
Wording: "right" is Chris's definition (bill-readers-DECISION-TRAIL.md, D125). The change list, the quoting rule and NO RULE come from
the proof test's prompts (proof-e1b-2026-12-22/prompts.py, steps k1 and k2). The fields are checked by `_reader_record.problems()`.
Slots: {{RUNGS}}.
-->
### `record`: how you reached the answer. Fill it in first, then `answer` from it

A rung is **right** for a change when three things hold: a quoted ruling, or the rung's own words, fairly covers the change; no more
specific ruling on this page says otherwise; and the rung is the one that ruling gives. Several rulings may fit one change: list
every one. When a general and a specific ruling both fit, the specific one decides. The values of `answer` keep their meaning above.

```json
{"changes": [{"change": 1, "words": "<the words of the bill that make this change>", "before": "<the law before>", "after": "<the law after>",
              "direction": "<restricting, loosening or neither>", "rules": [{"id": "<ruling id or ladder>", "quote": "<its words that cover this change>"}],
              "result": "<one value below>", "decides": "<the one id in rules that decides, or null>", "why": "<one or two sentences>"}],
 "deciding_rule": "<ruling id, ladder or NO RULE>", "direction": "<restricting, loosening, both or neither>",
 "other_rungs": [{"rung": "rung <n>", "why_not": "<one sentence>"}]}
```

- `changes`: one entry, numbered from 1, for each thing a person, an official or a body may, must or may not do after the bill that was
  different before. Keep apart changes that do different things or reach different people. A definition, penalty, exception, date or
  cross-reference that only serves another change is not an entry of its own, and law the bill only reprints is no change. Use `[]` only
  with `cannot-read`.
- `before`, `after`: from this page only. Where the page does not show the law before, write "not shown on this page".
- `rules`: every ruling whose words cover the change; `ladder` stands for the rung's own words. For a rung, quote that rung's line; for a
  ruling, quote the line that opens with its id.
- `result`: `rung 1` … `rung {{RUNGS}}`; `direction-only` (the ruling says it shows a side but no rung); `not-counted` (the ruling, or the
  ladder's question, puts it out of scope); `other-topic` (the ruling says such a part makes the bill multi-subject); or `NO RULE`: no
  written words cover the change. With `NO RULE`, `rules` is `[]` and `decides` is null. `NO RULE` is a full answer: never stretch a
  ruling to avoid it.
- `deciding_rule`: the one rule your `answer` rests on: a `decides` above, or the ruling you applied on bills with several or opposite
  changes (name it in `rulings` too). `NO RULE` when none does.
- `other_rungs`: the rung just below and the rung just above your answer (where the ladder has them), and why this bill is on neither. For
  `no-rung`, the nearest rung or rungs. For `cannot-read` or `ask-chris`, `[]`.

Copy `words` and each `quote` letter for letter, as one unbroken run of at least three words: no "...", no joined passages, struck
[-words-] left out and {+added words+} without the marks (for a change that only strikes words, copy the struck words without the marks).
Write valid JSON: \" for a quote mark inside a text.

