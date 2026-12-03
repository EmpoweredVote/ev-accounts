# research-stances — SHADOW CODING (P1)

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it only when the operator asks for shadow coding.
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

## SHADOW CODING (P1, spec 2026-09-25) — measures, publishes nothing

Run AFTER the normal pipeline for the same politician. It does not change what the verify step
queues. Its only outputs are `coding-report.json` and, with the operator's OK, rows in
`inform.stance_coder_labels`.

1. **Collect.** While researching, also write `<batch>/sources.json` (the
   `backend/scripts/lib/sourcesManifest.ts` contract): every source you read, with its `source_kind`,
   instruments and verbatim anchor passages. **No `value`, chair or reasoning keys** — the parser
   refuses them. For a public-record or own-site page that automation cannot fetch, save it from a
   real browser into `<batch>/human-saved/` and set `human_saved_path`. **Never do this for news**
   (spec §5.4).
   - Before searching, run `npx tsx scripts/build-s1-leads.ts --dir <batch> --politician <uuid>`
     (from `backend/`) and check each lead's cited sources first. Old citations are often wrong (bill
     number, chamber, a dead bill). **Never pass `s1-leads.json` to a coder.**
   - Search with the topic annex's **Synonyms** as well as the plain topic words, before recording
     that nothing was found.
   - Before collecting, read the source profiles for the jurisdiction in `docs/sources/` (access
     notes, which page proves what, traps). A record page from a source with no profile gets
     `no-source-profile` in CONFIRM: write the profile from `docs/sources/README.md`, with the saved
     page as an `expect: pass` control, in the same batch.
2. `npm run coding:snapshot --prefix backend -- --dir <batch>` → `snapshots.json`. Read the NOT CODABLE
   lines.
3. `npm run coding:inputs --prefix backend -- --dir <batch> --politician <uuid> [--office <uuid>]`
   → `coder-inputs/coder-{1,2,3}.md`.
4. **Dispatch three coders with the headless CLI**, run from an **empty scratch directory**, one
   line per slot (slot 1 `--model opus`, slots 2 and 3 `--model sonnet`). This sends the input file
   byte-exact (the file hash printed in step 3 is the record of what was sent) and uses plan quota:

   ```bash
   CLAUDE_CONFIG_DIR=~/.claude-ev claude -p --model <opus|sonnet> --tools Write --allowedTools Write --permission-mode acceptEdits --add-dir <batch>/labels --output-format text < <batch>/coder-inputs/coder-N.md
   ```

   - Do not edit, summarise or add to `coder-N.md`.
   - Do not read the coders' files and "fix" them. An invalid label is data (`coder-missing`).
5. `npm run coding:report --prefix backend -- --dir <batch> --season-id <open season uuid> --models "opus,sonnet,sonnet"`.
   Every record passage needs `record_kind`; each record (all passages on one `instrument`) needs
   `actor_quote` on at least one page, and a vote needs `tally_quote` on at least one page (ruling
   2026-09-26, per group). CONFIRM judges a vote page and its bill text together, as one basis, and
   requires the vote page to name the seat's chamber.
6. If `needs-source.json` is non-empty: fetch those sources (you are the only role with tools), add
   them to `sources.json`, and repeat from step 2 — **all three coders again**. After two rounds with
   no new snapshot, stop (spec §1.3).
7. `--apply` on steps 2 and 5 **only with the operator's explicit OK**, and only after CA_0292 is
   applied.
