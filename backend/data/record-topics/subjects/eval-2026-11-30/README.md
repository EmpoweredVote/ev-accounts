# Evaluation files, 2026-11-30

Raw inputs and answers behind `docs/superpowers/specs/2026-11-30-record-tagging-evaluation.md`.
Nothing here was written to a database.

- `inputs/`: the two codebooks as the coders saw them (`codebook-v2.md`, `codebook-subjects.md`), the
  replay vocabularies (`vocab-B.md`, `vocab-D.md`), the judge instructions, the 73 replay cases and the
  history they came from (`compass-history.json`), and the 200 evidence-cited bills with their key.
- `coder-answers/`: `haiku-N` and `opus-N` code the 300-item gold sample with the draft list;
  `ev-subj-N` and `ev-v2-N` code the 200 evidence bills with the draft list and codebook v2.
- `judges/`: the replay verdicts, Opus and Sonnet, two parts each.
- `scripts/`: the three scorers. They read from the session scratchpad paths they were run from; point
  `SP` at this folder's layout to re-run them.
- `*-results.json`: the scorers' output.

Coders and judges were Claude subagents given only the files named in their prompt. They were not the
production CLI pipeline (`cliCall.ts`), so prompt wording and batch size differ from it.
