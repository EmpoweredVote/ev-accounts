# Jurisdiction claims (the steward board)

Moved verbatim from `backend/migrations/CLAUDE.md` § "Jurisdiction claims" on 2026-12-01, to cut the tokens loaded by every session that touches `backend/`. That file keeps a one-line headline for each rule and links here; **this page is the full text and the evidence.** Edit rules here, and keep the headline there in step.

Moved from the root `CLAUDE.md` section "Working alongside other sessions", which keeps the worktree and commit
rules. Take a lease before working a place, a county or a state.

**The board tells you where everyone is.** `steward who` runs on session start, so you begin
knowing what is claimed. Before working a jurisdiction, take the lease:

```bash
npm run steward --prefix backend -- claim place:0642468 --label "Lomita occupancy"
npm run steward --prefix backend -- release place:0642468        # when you are done
npm run steward --prefix backend -- extend  place:0642468 --hours 4
```

- Scopes are `place:<geoid>` · `county:<fips>` · `state:<usps>`. A lease is **24 hours** —
  **measured, not chosen**: across 52 real session transcripts, an 8h lease expired during
  **60%** of working sessions (median span 10.2h, p90 18.8h). 24h expires during 6%; 48h would
  no longer be "shorter than a weekend". Constants and the method:
  `backend/scripts/lib/steward-lease.mjs`.
  - 🔴 **A LEASE THAT LAPSES MID-SESSION FAILS SILENTLY** — the row simply stops matching and
    nobody is warned. So the residual 6% is made loud instead: `who` prints
    **`⏳ EXPIRES IN 39m — extend it`** while you can still act, and keeps a lapsed claim on the
    board for 12h as **`✗ LAPSED 40m ago — free to take, check first`**. `claim` repeats that
    warning for the scope you are taking. **A lapsed lease never blocks** — it has freed the
    scope, and blocking would stall an `--if-held skip` queue behind a session that ended
    yesterday.
  - `extend` **RENEWS from now**; it does not add to the old expiry. Adding made a lease
    unbounded — three calls put it three days out, straight through the weekend bound.
- ⚠ **CLAIMS ARE ADVISORY, AND ONLY THE EXACT STRING IS STRUCTURAL.** The database refuses two
  live claims on one scope. It cannot see that `place:0642468` sits inside `county:06037` —
  the strings differ — so **containment is a WARNING**, printed at claim time. Read it. The LA
  County audit covered 88 cities plus the county; a second session taking one of those cities
  would have been told nothing before this existed.
- `--if-held warn` (default) **names the holder and claims nothing** — it does not steal the
  lease. `--takeover` is the deliberate act and is recorded on the row it displaces.
  `--if-held fail` stops; `--if-held skip <scope> <scope> …` takes the first free candidate and
  **prints every one it passed over** (exit 3 when all are held).
- 🔴 **A LEASE BELONGS TO (EMAIL, MACHINE), NOT TO A PERSON.** One author's desktop and laptop
  are as likely to collide with each other as with a second person, so your desktop cannot
  `release` or `extend` your laptop's lease without `--force`.
- Unreachable steward ⇒ **warns and continues** for every claim command. The exception is
  `claim --if-held fail`, whose whole purpose is not to guess.
