# Step lessons

One file per lesson: something about a step of the skill, for every topic, that failed, took far longer than
expected, or that Chris corrected. File one with
`npm run lessons -- add --topic <key> --stage <n> [--unit <u>] --what "<text>" --change "<text>"` (from `backend/`).
Files are named `<YYYY-MM-DD>-<topic>-<stage>-<n>.md`.

- Never write a person's name in a lesson. This repo is public.
- `npm run lessons -- list` groups the waiting lessons by stage. `npm run lessons -- due` exits 1 at 5 or more.
- The review rules are in [../reference/lessons-and-scorecard.md](../reference/lessons-and-scorecard.md).
