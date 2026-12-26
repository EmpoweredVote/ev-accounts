# The head session: planning work and handing it out in chunks

A head session plans long work and hands it out. The owner may give it authority in a charter (the first:
`.planning/todos/2026-12-18-season3-autonomy-charter.md`). Paths here are under the workspace `.planning/`.

## First: search what already exists

Before any plan or chunk, look for work that already covers it. A plan written on 2026-12-22 listed as missing several
things that were built (trail D128).

- Search origin/master, these reference files, the rulings, the lessons, the decision trails, the research results and
  the open pull requests.
- Extend what you find. Build new only where nothing fits, and say why in the trail.
- Put this step in every brief, and ask every report for what it reused.

## Chunks

- Split the work into chunks. Hand each chunk to one subagent, with a brief that carries the limits below.
- Check each chunk's output against the files before the next chunk starts: open the files, count the rows, run the
  checks. Never take a subagent's summary as the result.
- If a chunk fails, brief it again. Redo it yourself only if it fails twice.
- Run chunks in parallel only when they touch different files.
- State a token estimate before each chunk and the actual after it, in tokens, never in dollars. Base the estimate
  on the last run's tokens per unit.
- Start evidence collectors two at a time and read the token count after each pair. Six started at once on 2026-12-22
  passed their stop by 95,000 tokens, because a stop cannot act on work already running. The same holds for coders and
  checkers: seven coders at once used 1.13 million tokens against an estimate of 420,000 (2026-12-23), because each
  re-reads the codebook and rulings. Count 220,000 to 330,000 tokens for each Opus coder batch, whatever its size (cost table: [stage5-checks.md](stage5-checks.md)), and put
  small units together in fewer batches. The first lines of every
  collector brief are the fetch rules: one known document at a time, no loops over a portal, robots respected.
- Before a model wave, write its retry file and size the wave to the usage window. On 2026-12-16, 104 of 502 reader
  jobs hit the 5-hour limit.

## The decision trail

The head decides; it does not ask. Log every decision in `bill-readers-DECISION-TRAIL.md` and continue the D
numbers. Each entry gives:

- what was decided;
- the evidence;
- the alternatives;
- how to reverse it.

## Measurements

- Every measurement gets a NEW folder. Write its `exam.json` (the bar, the sample, the seed) before any scoring.
- Never re-score a finished run. Test a fix only on bills no run has scored.
- Never lower a bar, and never loosen a gate to pass one. When too many bills are held, fix reader splits and
  ruling gaps. A looser precedent gate measured on 2026-12-17 released 5 right answers and 4 wrong ones.

## Impact-check warning signs (the D3 rule)

Read a `control` sign by hand before it blocks ([rule-impact.md](rule-impact.md)). Apply the change when every
miss is a licence-rule, named-ruling, own-words or stale-note case. Do not apply it when 3 or more misses are coder
errors or unclear. Log the read in the trail.

## What goes to the owner

Only the items the charter keeps for the owner: ladder changes, the readers' on-switch, database pushes of coded
stances, and merges. File each one with `scripts/stage5/waiting.py add`. Never ask in chat. Keep working on
everything that does not depend on the answer.

## End of every chunk

1. The lessons step ([lessons-and-scorecard.md](lessons-and-scorecard.md)). A learning that sits only in the trail
   or a results file is not done. Run the review when `npm run lessons -- due` exits 1.
2. Update the trackers that the chunk moved: `bill-readers-TRACKER.md` ("Where we are" and the measurement log)
   and the Season 3 tracker.
3. Add the session's entry to `season3-autonomy-REPORT.md`, newest first: progress, decisions (with D links),
   tokens per chunk, and what waits on the owner.
4. When the context fills, write the next steps into the tracker, so the next session needs no other handoff.

Skill text counts only once it is on master. Keep skill PRs small and send them to the owner's merge batch early.
