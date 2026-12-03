/**
 * §9 rule 4: is this worktree safe to delete?
 *
 * Design: docs/superpowers/specs/2026-09-04-steward-coordination-design.md (§9)
 *
 *   "Verify before deleting a worktree or branch: untracked-and-ignored count is zero, the
 *    branch is fully merged into the remote's DEFAULT branch (resolved at runtime, not assumed
 *    to be master), the merged content is byte-identical, and the
 *    repo stash count is unchanged. Run a positive control on any detector that reports
 *    'nothing found' — on 2026-09-04 two such detectors were silently broken and only a
 *    control exposed them."
 *
 * ── WHY THE RULE AS WRITTEN CANNOT PASS ──────────────────────────────────────────────────────
 *
 * 🔴 "UNTRACKED-AND-IGNORED COUNT IS ZERO" IS FALSE FOR EVERY WORKTREE THIS REPO EVER MAKES.
 *    Each one carries `node_modules` (~30,000 ignored files) and a `.env` copied from the main
 *    checkout. Run literally, the checklist fails on its first item every time — and a
 *    checklist whose first item always fails is one people stop reading. Measured three times
 *    on 2026-09-04, by hand, at four commands each.
 *
 *    So this asks the question the rule MEANS: **is there anything here that exists nowhere
 *    else?** `node_modules` is regenerable from the lockfile. A `.env` that has been COMPARED
 *    and found byte-identical to the main worktree's is a copy. Neither is unique content.
 *
 * ⚠ THE .env CARVE-OUT IS CONDITIONAL ON HAVING ACTUALLY COMPARED IT. An unverified .env is
 *   treated as unique: the one in a worktree could hold a credential that exists nowhere else,
 *   and deleting that is unrecoverable. The caller does the comparison; this only decides what
 *   the comparison means.
 *
 * 🔴 THE RULE'S CLOSING SENTENCE IS STRUCTURAL HERE, NOT ADVICE. `controlPassed` is a required
 *    input and a false value BLOCKS. A scan that reports "nothing found" is worth nothing until
 *    it has demonstrated it can find something — two detectors were silently broken that day
 *    and only a positive control exposed them.
 *
 * 🔴 EVERY FUNCTION HERE IS PURE. The runner owns git, the filesystem and the printing.
 */

/**
 * Untracked paths that are, by their nature, not unique content.
 *
 * 🔴 EACH ENTRY MUST NAME THE MECHANISM THAT REBUILDS IT, not merely look disposable.
 *    `node_modules` is rebuilt from the lockfile. `.cache` holds what a tool fetches on demand:
 *    `model_path()` in `scripts/lib/headshot_image.py` downloads the YuNet model and checks it
 *    against a sha256 pinned in that same file, so a regenerated copy is byte-identical BY
 *    CONSTRUCTION — a stronger guarantee than the lockfile gives, which pins a version and not
 *    the bytes. `__pycache__` and `.pyc` are compiled by the interpreter from tracked `.py`
 *    source. `.env` is the one conditional entry — see `isOurEnv` below.
 *
 * ⚠ ADDING A LINE HERE WIDENS WHAT CAN BE DELETED, SILENTLY. Before adding one, say what
 *    regenerates the file and what regenerating costs. If the answer is "a person", it does not
 *    belong here.
 *
 * The `.cache`, `__pycache__` and `.pyc` entries were added 2026-12-03, after the check refused
 * a merged, content-identical `/c/ev-accounts-fishers` over a 228K model file and one `.pyc`.
 * Clearing that by hand meant sha256-ing the model against the main checkout, and every worktree
 * that has run the headshot tooling would have paid the same toll. ▶ A check that refuses for
 * a reason nobody can act on is the one that teaches people to reach for --force.
 */
export const IGNORABLE = [
  /(^|\/)node_modules(\/|$)/,
  /(^|\/)\.cache(\/|$)/,
  /(^|\/)__pycache__(\/|$)/,
  /\.pyc$/,
  /(^|\/)\.env$/,
];

/** Inside a directory npm can rebuild from the lockfile. */
const IN_NODE_MODULES = /(^|\/)node_modules(\/|$)/;

/**
 * Is this the `.env` WE copy into a worktree — the one that may hold a credential existing
 * nowhere else — as opposed to one that ships inside a published package?
 *
 * 🔴 THE DISTINCTION IS NOT PEDANTRY; COLLAPSING IT REFUSED A CLEAN WORKTREE. `.env` is
 *    ignorable only once it has been byte-compared (see below), so every path ending in
 *    `/.env` was held to that test — including `backend/node_modules/natural/.env`, which
 *    ships inside the `natural` package. On 2026-09-23 that blocked a merged,
 *    content-identical worktree as holding a file that "exists nowhere else", while four
 *    byte-identical copies sat in the other worktrees' node_modules. Worse, it also defeated
 *    the runner's "no .env present, question is moot" shortcut, since a dependency's counted
 *    as present.
 *
 *    A file under node_modules is regenerable from the lockfile WHATEVER it is called, so that
 *    rule wins. This narrows only the conditional half: `node_modules/x/.env` stays ignorable
 *    unconditionally, `backend/.env` still has to be compared.
 */
/**
 * Is `branch` the branch the remote calls default, named by `mainRef` (e.g. "origin/master")?
 *
 * 🔴🔴 THIS EXISTS BECAUSE THE ADVICE BLOCK ONCE OFFERED TO DELETE THE DEFAULT BRANCH ON
 *    THE REMOTE. On 2026-12-03 the check cleared `/c/ev-accounts-claudemd`, which held
 *    `master`, and then printed `git branch -d master` and `git push origin --delete master`.
 *    The verdict was right — nothing in that directory existed only there — and the advice
 *    after it was not survivable. A local branch delete is recoverable from the reflog; the
 *    remote one takes the repository default with it and is not.
 *
 * ▶ A VERDICT ABOUT A WORKTREE IS NOT A VERDICT ABOUT ITS BRANCH. The four checks ask only
 *    whether this DIRECTORY holds unique content. None of them asks what the branch IS, so
 *    nothing upstream of the advice can catch this — the advice has to ask for itself.
 *
 * ⚠ THE PREFIX IS STRIPPED EXACTLY, NOT BY TAKING THE LAST SEGMENT. A default branch may
 *    contain a slash: `origin/release/2.0` names `release/2.0`, and a last-segment split would
 *    protect `2.0` while leaving the real default exposed — a guard that is worse than none,
 *    because it reads as present.
 *
 * 🔴 ABSENT IS NOT PERMISSION, as everywhere else in this file. With no resolvable default,
 *    nothing can be shown to DIFFER from it, so the branch is treated as protected.
 */
export function isDefaultBranch(branch, mainRef) {
  const b = String(branch ?? "");
  if (!b) return true;
  const ref = String(mainRef ?? "");
  if (!ref) return true;
  const prefix = "origin/";
  const name = ref.startsWith(prefix) ? ref.slice(prefix.length) : ref;
  return b === name;
}
export function isOurEnv(p) {
  const norm = String(p ?? "").replace(/\\/g, "/");
  return /(^|\/)\.env$/.test(norm) && !IN_NODE_MODULES.test(norm);
}

/**
 * The main checkout's root, from `git rev-parse --path-format=absolute --git-common-dir`.
 *
 * 🔴 IT USED TO BE `process.cwd()/../backend/.env`, WHICH IS A GUESS ABOUT WHERE YOU TYPED THE
 *    COMMAND. `npm run check:deletable` sets cwd to the package directory of the worktree you
 *    are standing in, so the "main" .env resolved to the file UNDER TEST — a comparison of a
 *    file against itself, which reports identical and would clear a worktree holding the only
 *    copy of a credential. The common dir is the same answer from anywhere inside any linked
 *    worktree, which is the property that makes it the right question to ask.
 *
 * @returns {string|null} null for a bare repo — it has no worktree to compare against.
 */
export function mainWorktreeRoot(gitCommonDir) {
  const norm = String(gitCommonDir ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
  if (!norm.endsWith("/.git")) return null;
  return norm.slice(0, -"/.git".length);
}

/**
 * Are these two paths a real comparison — two distinct files?
 *
 * ⚠ CASE-INSENSITIVE ON EVERY PLATFORM, DELIBERATELY. On a case-sensitive filesystem two paths
 *   differing only in case are distinct files, so treating them as one refuses a deletion that
 *   might have been fine. That is the safe direction; the reverse loses a credential.
 */
export function canCompareEnv(a, b) {
  if (!a || !b) return false;
  const norm = (p) => String(p).replace(/\\/g, "/")
    .split("/")
    .reduce((acc, seg) => {
      if (seg === "." || seg === "") return acc;
      if (seg === ".." ) { acc.pop(); return acc; }
      acc.push(seg);
      return acc;
    }, [])
    .join("/")
    .toLowerCase();
  return norm(a) !== norm(b);
}

/**
 * Parse `git status --porcelain [-uall --ignored]` into the two facts the verdict needs.
 *
 * 🔴 A LEADING SPACE IN PORCELAIN IS DATA, NOT PADDING. The status field is exactly two columns
 *    wide and either may be a space: ` M path` is "tracked, modified in the worktree", `M  path`
 *    is "tracked, modified in the index". The runner used to `.trim()` the whole captured output
 *    and then take `slice(3)` of every line, which ate the leading space of the FIRST line only
 *    and therefore the first character of its path. On 2026-09-12 a real verdict named
 *    `ackend/data/seed-in-local-headshots-2026/harvest.json` — a file that does not exist.
 *    Never trim porcelain. Slice the columns.
 *
 * 🔴 UNTRACKED AND DIRTY-TRACKED ARE DIFFERENT FACTS. `??`/`!!` mean the path is not in git at
 *    all, so the FILE is what would be lost. Any other code means the file IS in git and the
 *    uncommitted EDIT is what would be lost. Folding the second into the first made the checker
 *    report a tracked file under "these exist nowhere else", which is not true of the file and
 *    understates what recovery would cost.
 *
 * @param {string} out raw, UNTRIMMED porcelain output
 * @returns {{untracked:string[], modified:string[]}}
 */
export function parsePorcelain(out) {
  const untracked = [];
  const modified = [];
  for (const line of String(out ?? "").split("\n")) {
    // "XY " plus at least one path character.
    if (line.length < 4) continue;
    const code = line.slice(0, 2);
    if (code.trim() === "") continue;
    let rest = line.slice(3);
    if (code === "??" || code === "!!") {
      untracked.push(unquotePath(rest));
      continue;
    }
    // A rename or copy prints "old -> new"; the new name is the one on disk.
    if (code.includes("R") || code.includes("C")) {
      const arrow = rest.lastIndexOf(" -> ");
      if (arrow !== -1) rest = rest.slice(arrow + 4);
    }
    modified.push(unquotePath(rest));
  }
  return { untracked, modified };
}

/**
 * Undo git's C-style quoting. Git wraps a path in double quotes and octal-escapes its bytes
 * whenever it contains a control character, a quote, a backslash or (without core.quotePath=off)
 * anything non-ASCII, so a path with an accent arrives octal-escaped as `"caf\303\251.png"`.
 * UTF-8; decoding per character would mangle every accented filename.
 */
export function unquotePath(raw) {
  if (raw.length < 2 || raw[0] !== '"' || raw[raw.length - 1] !== '"') return raw;
  const body = raw.slice(1, -1);
  const bytes = [];
  const simple = { n: 10, t: 9, r: 13, b: 8, f: 12, v: 11, a: 7, '"': 34, "\\": 92 };
  for (let i = 0; i < body.length; i += 1) {
    if (body[i] !== "\\") {
      for (const b of new TextEncoder().encode(body[i])) bytes.push(b);
      continue;
    }
    const next = body[i += 1];
    if (next >= "0" && next <= "7") {
      bytes.push(parseInt(body.slice(i, i + 3), 8));
      i += 2;
    } else {
      bytes.push(simple[next] ?? next.charCodeAt(0));
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/**
 * @param {object} facts
 * @param {'ancestor'|'squash'|'none'} facts.upstream  HOW the work reached the default branch. Ancestry is
 *        only one route: a squash merge replays the branch as one new commit, so a fully merged
 *        branch's tip is NOT an ancestor. Absent is read as 'none'.
 * @param {'same'|'differs'|'unknown'} facts.contentState  result of comparing the paths this
 *        branch touched against the default branch. 'unknown' means the comparison could not be made and
 *        BLOCKS — it must never be inherited as a pass. Absent is read as 'unknown'.
 * @param {number}  facts.stashDelta        change in the repo-wide stash count during the work
 * @param {string[]} facts.untracked        untracked-and-ignored paths present
 * @param {string[]} facts.modified         TRACKED paths carrying uncommitted changes
 * @param {boolean} facts.envIdentical      a .env here was compared and matched
 * @param {boolean} facts.controlPassed     the untracked scan proved it can detect a planted file
 * @returns {{safe:boolean, blockers:Array, ignored:string[]}}
 */
export function verdictFor(facts) {
  const blockers = [];
  const ignored = [];
  const unique = [];

  for (const p of facts.untracked ?? []) {
    const path = String(p).replace(/\\/g, "/");
    const ignorable = IGNORABLE.some((r) => r.test(path));
    // A .env only counts as a copy once it has been compared — but only OUR .env is held to
    // that; one inside node_modules is regenerable like everything else in there.
    const isEnv = isOurEnv(path);
    if (ignorable && (!isEnv || facts.envIdentical)) ignored.push(path);
    else unique.push(path);
  }

  // 🔴 ABSENT IS NOT PERMISSION. Both of these read a MISSING fact as the blocking value, because
  //    the bug they replace was exactly a fact that went unmeasured and kept a passing default.
  const upstream = facts.upstream ?? "none";
  const contentState = facts.contentState ?? "unknown";

  if (upstream === "none") {
    blockers.push({
      kind: "not-merged",
      why: "the default branch contains this work by neither route — not by ancestry, and not as a squash "
        + "whose patch is already upstream. Deleting it would drop commits",
    });
  }
  if (contentState === "differs") {
    blockers.push({
      kind: "content-differs",
      why: "what is on the default branch is not byte-identical to this branch's tip; something did not land",
    });
  }
  if (contentState === "unknown") {
    blockers.push({
      kind: "content-unknown",
      why: "the content comparison could not be made, so nothing is known about whether the work "
        + "landed. An unmeasured check is not a passing one — it used to print 'identical: yes'",
    });
  }
  if (facts.stashDelta !== 0) {
    blockers.push({
      kind: "stash-changed",
      why: `the repo stash count moved by ${facts.stashDelta > 0 ? "+" : ""}${facts.stashDelta}. `
        + "Stashes are shared across worktrees and are usually somebody else's",
    });
  }
  if (unique.length) {
    blockers.push({
      kind: "unique-files",
      files: unique,
      why: "these exist nowhere else and deleting them is unrecoverable",
    });
  }
  const dirty = (facts.modified ?? []).map((p) => String(p).replace(/\\/g, "/"));
  if (dirty.length) {
    blockers.push({
      kind: "dirty-tracked",
      files: dirty,
      why: "these tracked files carry uncommitted changes. The FILE is in git; the EDIT is not, "
        + "and deleting the worktree drops it",
    });
  }
  if (!facts.controlPassed) {
    blockers.push({
      kind: "control-failed",
      why: "the untracked scan could not find a file planted on purpose, so its 'nothing found' "
        + "proves nothing. Two detectors were silently broken this way on 2026-09-04",
    });
  }

  return { safe: blockers.length === 0, blockers, ignored, upstream, contentState };
}
