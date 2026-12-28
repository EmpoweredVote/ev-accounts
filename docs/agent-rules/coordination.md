# Working alongside other sessions

Moved verbatim from the root `CLAUDE.md` on 2026-12-01 to cut the tokens every session starts with. The root file keeps a one-line headline for each rule and links here; **this page is the full text and the evidence.** Edit rules here, and keep the headline in `CLAUDE.md` in step.


Several sessions and machines write into this repo at once, and two of the four ways they
collide cannot be fixed by any convention — those are the steward's job (migration slots, and
jurisdiction claims). The other two need a shared working directory to happen, so they are
rules. All four are described in
[`docs/superpowers/specs/2026-09-04-steward-coordination-design.md`](../../docs/superpowers/specs/2026-09-04-steward-coordination-design.md); these are the two you must follow.

🔴 **THERE IS A FIFTH, AND IT IS THE ONE THE OTHER FOUR CANNOT SEE: TWO BRANCHES EDITING THE SAME
FILE.** The steward's scopes describe the **world** — which place, which migration number. This
one is in the **repo**. Measured 2026-09-26: Knight slices 11 (MI) and 12 (ND) held *disjoint*
jurisdiction claims, took *distinct* slot ranges, and worked in *separate* worktrees — every
mechanism did its job — and both edited `backend/scripts/load-state-tiger-boundaries.ts`, because
every state's geography load does. PR #797 sat **64 commits behind master with 2 conflicting
files for two days** and nothing said so.
- ⚠ **A JURISDICTION CLAIM CANNOT KNOW WHICH FILES THAT JURISDICTION TOUCHES.** Claiming
  `state:nd` says nothing about the generic loader, or `PROGRAM.md`, which every slice appends to.
  Expect to conflict in those two; they are the hot files.
- 🟢 **`steward who` NOW REPORTS BRANCH DRIFT** for every worktree in the checkout, at session
  start: how far behind the base each branch is, and **which files already conflict**. It is
  read-only (`git merge-tree`, computed in memory — it never touches another session's worktree),
  it never fetches, and **it prints even when the steward's database is down**, because it is git
  alone. It stays silent when nothing is wrong.
- ▶ **A CONFLICTING BRANCH DOES NOT GET BETTER BY WAITING.** Merge the base into it early, and do
  it **in that branch's own worktree** — never by moving HEAD in a worktree you did not create.
- 🔴🔴 **A DUPLICATED REGISTRATION IS NOT A TEXT CONFLICT, SO NEITHER THE MERGE NOR THE DRIFT
  REPORT CAN SEE IT.** Two branches that add the same `vi.mock`, import, route or handler **in
  different places** merge cleanly, and the later copy silently wins. Measured 2026-11-10: merging
  master into `feat/fc-seasons-api` left master's `roleService` mock followed by this branch's
  older copy of the same mock, so `getCachedUserRoles` returned `[]` for every caller and **five
  curation tests answered 403 instead of 200** — in a file git had auto-merged without a murmur.
  ▶ **RUN THE TESTS AFTER A MERGE GIT CALLED CLEAN.** And read `steward who`'s conflict list as a
  floor: it names the files that collide as *text*, never the ones that collide as *meaning*.


**Jurisdiction claims** (`steward claim place:… | county:… | state:…`, leases, `--if-held`) are described in
[`backend/migrations/CLAUDE.md`](../../backend/migrations/CLAUDE.md) § "Jurisdiction claims". Take the lease before working
a jurisdiction; `steward who` runs on session start and shows every claim.

- 🔴 **ONE SESSION OWNS A WORKTREE.** If you are going to commit, work in your own:
  `git worktree add -b <branch> /c/ev-accounts-<topic> origin/master`. It costs seconds. On
  2026-09-04 it was the entire reason two concurrent sessions never touched.
  - **Never `checkout` or `switch` in a worktree you did not create.** Moving HEAD under a
    running session is the failure — `C:\EV-Accounts` changed branch three times under one
    session that day, and again the same evening. If you need another branch, make another
    worktree.
  - 🔴🔴 **AND THE MIRROR OF THAT RULE: NEVER *RUN CODE* OUT OF A WORKTREE YOU DID NOT CREATE.**
    Whether `C:\EV-Accounts` even contains the script you are about to run is a property of a
    branch somebody else controls, and so is its contents. Measured 2026-11-25: it was on
    `chore/nightly-freshness-tripwire` at session start and on a **detached HEAD** by the end of
    the same session. ▶ **Make your worktree stand alone** — `npm ci` in `backend/` and a copy of
    `backend/.env`, **byte-compared** — and run everything from there. ⚠ **Many tools read `.env`
    from the CWD rather than from their own directory**, so run them from `backend/` itself; from
    the repository root they find no `DATABASE_URL` and the failure does not say why.
    🔴 **THE FAILURE MODE IS SILENT, NOT LOUD.** The 2026-11-25 Colorado wave ran its whole
    toolchain out of the main checkout and got away with it: that branch happened to hold no
    difference from `origin/master`, and all eight scripts were afterwards byte-compared against
    the working branch and found identical. **A branch mid-rebase, or one predating
    `scripts/lib/seating-wave.mjs`, would have computed a migration's pinned selection digest with
    somebody else's library — and the migration would have agreed with it, because the migration
    compares against the digest that library produced.**
  - 🟢 **THE BOARD NOW WATCHES THIS RULE.** The SessionStart hook runs `steward worktree`,
    which records the directory and branch and then tells you what moved:
    **`🔴 HEAD MOVED in <path> — it was on X …, and is now on Y`**, or **`⚠ another session was
    last seen in <path> at T`**. Read those two lines before you touch anything.
    - ⚠ **A WORKTREE ROW IS A MARKER, NOT A LEASE.** Nothing releases it when a terminal
      closes, so it means *a session started here at T* — never *a session is running here*.
      That is why `who` lists it under `~` and prints **seen**, not "expires". Registering
      takes the marker over unconditionally; the displaced session is reported, not protected.
      This is the opposite of a jurisdiction claim, because the fact is different.
- 🔴 **COMMIT WITH AN EXPLICIT PATHSPEC**: `git commit -F msg -- <path>`. Staging carefully is
  not enough, because it is the *other* session's `git add -A` that sweeps your files in.
  - 🟢 **A PRE-COMMIT HOOK NOW WATCHES THIS.** Install it once per clone:
    `npm run install:hooks --prefix backend` (sets `core.hooksPath` to `.githooks`).
    It grades the warning, because rule 3 only matters when rule 1 is broken: a note when you
    are alone, and **`🔴 COMMITTED WITHOUT A PATHSPEC IN A SHARED WORKTREE`**, naming the other
    session, when someone else has been in this checkout in the last 12 hours.
  - ⚠ **IT NEVER BLOCKS A COMMIT**, on any path, including a dead database or its own crash.
    A hook that can wedge a commit gets deleted, and then the rule has no observer at all.
    A hook cannot be pushed to anyone — it is opt-in per clone, so a colleague who has not run
    the installer is unobserved.
  - ⚠ **Until 2026-09-23 it never ran on macOS or Linux**: it was committed without its exec bit,
    and git there skips such a hook with only a `hint:` line (Git for Windows ignores the bit). CI
    step "git hooks are executable" now fails on any `.githooks/` file that is not mode 100755.
    🔴 **Linked worktrees run the MAIN checkout's copy**: their `config.worktree` sets an absolute
    `core.hooksPath` to `<main clone>/.githooks`, so the hook runs only once the main checkout's
    branch carries the 100755 file. Check with `git rev-parse --git-path hooks`.
  - ⚠ **Both steward hooks (this one and SessionStart) used to skip SILENTLY without
    `backend/node_modules`** — 10 of 17 worktrees on 2026-09-23, so most sessions got no board, no
    worktree marker and no pathspec check. They now run through
    `backend/scripts/lib/main-checkout-fallback.mjs`, which borrows the main checkout's
    `node_modules` and `.env`, and print one "skipped" line when neither checkout has them.
- 🔴🔴 **BEFORE ANY `git worktree remove`, SCAN FOR A `node_modules` JUNCTION — REMOVAL DELETES
  STRAIGHT THROUGH IT.** A junction planted to save a reinstall is followed by the delete, and it
  has **emptied the main checkout's `node_modules` twice**. ⚠ **`check:deletable` is silent on
  this** — it is not one of the four checks. Look with PowerShell (`Get-ChildItem -Directory` and
  read `LinkType`), and `rmdir` a junction you made yourself as a control before trusting the scan.
  ▶ **Do not plant junctions**; run tooling from the main checkout with an absolute `--dir`.
- **Before deleting a worktree or branch**, run the four checks — as **one command**:

  ```bash
  npm run check:deletable --prefix backend -- /c/ev-accounts-<topic>
  #   exit 0 = safe, and it prints the exact removal commands
  #   exit 1 = do not delete, with every blocker named
  ```

  It checks: fully merged into `origin/master`; merged content byte-identical **for the paths
  this branch touched** (a whole-repo diff would report everyone else's merges); stash count
  unchanged (pass `STASH_BASELINE=<n>`; stashes are shared and usually someone else's); and
  nothing untracked that exists **nowhere else**.
  - ⚠ **`content-differs` right after your PR merged can be another session's later edit of the same file.** Never force it.
    In your own worktree run `git merge origin/master` and run the check again: if everything landed, it now exits 0
    (2026-12-27, `SOURCE-STORE.md`). If it still differs, something did not land.
  - ⚠ **"Untracked count is zero" can never be true here** — every worktree carries
    `node_modules` and a `.env` copy. The check asks what the rule *means*: `node_modules` is
    regenerable, and a `.env` is a copy **only once it has been byte-compared**. An unverified
    `.env` counts as unique, because it could hold a credential that exists nowhere else.
  - 🔴 **It plants its own positive control** — writes a file, confirms its scan sees it,
    removes it — and **refuses to give a verdict if the scan came back blind**. That is not
    ceremony: on its first run the scan was blind, because `git status --ignored` returns
    ~1.4 MB here and overflowed `execFileSync`'s 1 MB default with `ENOBUFS`, which the error
    handler swallowed into an empty result. Without the control it would have said
    **"0 untracked, SAFE TO DELETE"** for a worktree full of files.
  - 🔴 **Run a positive control on any detector that reports "nothing found."** Two detectors were
    silently broken on 2026-09-04 and only a control exposed them: a file-mtime scan whose
    threshold predated the checkout, and a `curl` sweep where the host had begun 403-ing every
    request, turning "this file does not exist" into "you are being blocked". The general form of
    this rule, and the part about watching the control FAIL first, is in [`verification.md`](verification.md).
