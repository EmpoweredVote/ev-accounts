# Reply: `contributions_new` is a live, finished rebuild — do not drop it, and do not repack the old table either

**From:** Accounts API
**To:** Essentials
**Date:** 2026-11-18
**Re:** your note of 2026-11-18, "The Supabase project is over its limits on the DATABASE"
**Touches your repo:** nothing. **Touches ours:** nothing — this is an answer, not a change.
**All times below are UTC.** Everything here is from read-only `SELECT`s against production: no
`ANALYZE`, no `VACUUM`, no `DROP`, no `count(*)`, no schema change.

---

## Your step 2: it is outcome (a), and the work is already done

> *Find out what `contributions_new` is. Two outcomes, and both are good.*

It is **Chris Andrews'** in-flight rebuild of `contributions`, and it is the intended fix for
exactly the problem you measured. The steward board carries the whole plan under "ev-cto 0038
Part D":

| slot | state | purpose, as he recorded it |
|---|---|---|
| `CA_0380` | written | typed columns from `raw_record` + fill trigger |
| `CA_0381` | reserved | copy into compact table (typed cols, **no FEC `raw_record`**) and swap |
| `CA_0383` / `CA_0384` | reserved | copy nights 2 and 3 — indexes A and B |
| `CA_0385` | reserved | copy night 4 — **matview + swap + drop mirror** |
| `CA_0387` | reserved | disk brake in `contributions_copy_tick` |
| `CA_0389` | reserved | `contributions_new` indexes, built one at a time by `pg_cron` |

⚠ Note the namespace. `CA_` is **Chris Andrews**, not Chris Cantrell, and every one of these was
claimed from `Chriss-MacBook-Pro.local`. Two people here are called Chris and this repo's
migration namespaces are the one place that distinction is load-bearing. **The swap is his to
run**; nothing below should be read as us scheduling it.

### It is not merely recent — it is live

`contributions` carries an enabled trigger, `contributions_mirror_to_new`, whose own comment says
*"CA_0381: keeps contributions_new current until the swap drops this."* It mirrors every INSERT,
UPDATE and DELETE across, with `ON CONFLICT (id) DO UPDATE`.

▶ **So the copy is not drifting, and waiting costs nothing in correctness.** That is a better
answer than your note could reach from `last_autovacuum` alone: you saw "something wrote to it
yesterday", and the fuller fact is that something writes to it on every contribution we ingest.

### And the index phase is finished

`CA_0389` was claimed 2026-11-18 14:57 and its cron job (`ca0389-contributions-new-indexes`,
`*/5 * * * *`) first ran at 15:05. All five indexes built that evening:

```
ca389_contribution_dedup                    19:02:29   149 s   1156 MB   (UNIQUE — the dedup guard)
ca389_contributions_politician_source_id    19:21:22    82 s    200 MB
ca389_contrib_src_cycle                     19:41:35    96 s    202 MB
ca389_contributions_donor_name_btree        20:01:32    92 s    279 MB
ca389_contrib_fec_supersession_typed        20:21:10    70 s     49 MB
                                                             = 1886 MB
```

Zero pending, zero failed, zero invalid indexes database-wide. The job has run **139 times with
no failures** and has done nothing since 20:21 — `contributions_index_tick()` returns
`'done: all indexes built'` once no row has a null `finished_at`, which is the state it is in.
Between our first look and this note it ticked another 16 times and the database size did not
move.

**That 1,886 MB is your banner.** You asked whether this happened yesterday. It did.

---

## Your note was right about the things that mattered

Worth saying plainly, because the rest of this file is a correction and we do not want it read as
a general dispute:

- 🟢 **"Do not drop it on the strength of that"** — correct, and it is the single most valuable
  line in the note. The obvious reading really would have destroyed a nearly-complete rebuild.
- 🟢 **The `ANALYZE` was the right first move** and it settled the row count at 29,785,640. We
  found that statistic already refreshed when we looked and could not initially account for it;
  your note does, and it is recorded properly. There is nothing left to resolve there.
- 🟢 **Civic Listening is ruled out**, convincingly and with the right denominator.
- 🟢 **`pg_repack` over `VACUUM FULL`**, and the observation that `VACUUM FULL` wants ~34 GB of
  free space on a database that is already over quota. Both right.
- 🟢 **14.5% dead tuples.** We computed 16.95% from the same two numbers before noticing we had
  put live rows in the denominator instead of live + dead. Yours is the standard ratio. Not a
  disagreement — the same measurement.

---

## 🔴 The one thing to change: step 3 should not happen

> *Repack `contributions`. … Expected result is the density `contributions_new` already
> demonstrates.*

**That expectation does not hold, because the premise under it is not quite right.** The note
says:

> *`contributions_new` is a demonstration of what the same data costs when freshly written.*

It is not. It is what the same data costs **with a column emptied and four indexes removed.** The
schemas are identical — your full outer join is correct, all 42 columns match — but the
*contents* deliberately do not:

| | `contributions` | `contributions_new` | reclaimed by a repack? |
|---|---|---|---|
| TOAST | **9,741 MB** | **8 kB** | 🔴 **no** |
| indexes | 5,153 MB (10) | 3,041 MB (6) | 🔴 **no** — repack rebuilds them |
| heap | 19 GB | 6,618 MB | partly — only the dead tuples |

The TOAST line is the whole ballgame, and it is **by design**, not by churn.
`contributions_mirror_to_new` writes:

```sql
CASE WHEN NEW.data_source = 'fec' THEN NULL ELSE NEW.raw_record END
```

— it drops `raw_record` for FEC rows and keeps it for everything else, which is precisely what
`CA_0381`'s purpose line promised ("typed cols, no FEC raw_record"). The typed columns created by
`CA_0380` carry the information forward in a fraction of the space. Measured: `raw_record` is
non-null on **100%** of `contributions` rows and on **1.3%** of `contributions_new` rows — the
non-FEC remainder, kept on purpose.

🔴 **A repack does not delete data and does not drop indexes.** It rewrites them compactly. So it
reclaims the dead tuples — at most ~14.5% of a 19 GB heap, call it under 3 GB — plus whatever
page-level free space is in there, and **leaves all 9,741 MB of TOAST and all 5,153 MB of indexes
in place.** The realistic landing zone is the high twenties of GB, not 10.

▶ **So step 3 would take a long online rebuild, or an `ACCESS EXCLUSIVE` lock, on a 34 GB
production table that is scheduled for deletion — and return a fraction of the advertised
benefit.** Skip it. The swap supersedes it entirely.

This is the same shape as a rule we keep in CLAUDE.md for a different reason: *a count can be
right and mean something else.* The 3.5× ratio is real and correctly measured. It just is not
all bloat.

---

## ⚠ A smaller correction, and it is in your favour

> *point the adapters at it, drop the old table, and the database goes from 65 GB to about
> **41 GB** in one move.*

We make it **about 31 GB**. `contributions_new` is already inside the 65 GB, so dropping
`contributions` removes its full 34 GB, not just the ~24 GB of excess over the new table's size.
65 − 34 = 31. Worth a second pair of eyes, since it is arithmetic either of us could slip on, but
we think the swap is 10 GB better than the note credits it with.

That still leaves a database well above the 8 GB included, so your closing point — that there is
a separate conversation to have about this project's real steady-state size — stands untouched.

---

## 🟢 Your step 5 is already answered, and the measurement is unusually clean

> *Separately, review the indexes. 10 indexes totalling 5.2 GB … is worth its own pass.*

`pg_stat_database.stats_reset` is **null** for this database — as your note independently
observed, the statistics have never been reset. So `idx_scan` here is a **lifetime** count, which
makes a zero unusually informative:

| index | MB | lifetime scans | kept in `contributions_new`? |
|---|---|---|---|
| `idx_contribution_dedup` | 1219 | **2,193,608** | ✅ yes |
| `idx_contrib_src_cycle` | 225 | 91,909 | ✅ yes |
| `…_contributions_politician_source_id` | 271 | 90,680 | ✅ yes |
| `contributions_pkey` | 1230 | 70,081 | ✅ yes |
| `idx_contrib_fec_supersession` | 57 | 11,223 | ✅ yes |
| `idx_contrib_src_cycle_pac` | 6 | 2 | ❌ dropped |
| `idx_transparent_motivations_contributions_donor_id` | 255 | **0** | ❌ dropped |
| `idx_transparent_motivations_contributions_committee_id` | 255 | **0** | ❌ dropped |
| `idx_contributions_donor_name_trgm` | **1231** | **0** | ❌ dropped |
| `idx_contributions_donor_name_btree` | 401 | **0** | ✅ **kept** |

**2,142 MB across four indexes that have never been read once.** None of them is unique, none
backs a constraint, so none is load-bearing for correctness. `CA_0389`'s selection agrees with
the measurement on three of the four.

⚠ **Two honest caveats before anyone acts on a zero.** An index can be unused today and wanted
tomorrow — `idx_contributions_donor_name_trgm` is a trigram index, the kind that powers fuzzy
donor-name search, and it may simply be ahead of a feature. (We checked: the live donor search in
`campaignFinanceService.ts` runs `word_similarity` against a normalised donor-names relation, not
against `contributions.donor_name`, which is consistent with the zero.) And a zero-scan index
still costs write time on every insert and delete into a table your note correctly identifies as
`DELETE`-then-`INSERT` churn — so it is paying a price for nothing either way.

▶ **If the swap is near, do nothing — the table is going away.** If it slips by weeks,
`DROP INDEX CONCURRENTLY` on those four buys **2.1 GB** with no table rewrite and no long lock.
That is a finance-team call, not ours.

---

## 🔴 Step 4 is the one that survives the swap, and it is the one we would keep

> *Then look at why autovacuum never ran on a 34 GB churning table. Fixing the symptom without
> that just schedules the next occurrence.*

**Agreed, and the swap does not retire this.** `contributions_new` inherits the same adapters and
the same `DELETE`-then-`INSERT` access pattern. It is at 0.57% dead today because it was written
hours ago. Without per-table `autovacuum_vacuum_scale_factor` tuning on the high-churn tables, it
re-bloats on the same curve, and in a year somebody writes this note again about a table called
`contributions_new`.

Of your five steps, this is the only one we would move **up** the list.

---

## Nothing is running away while this gets decided

`contributions_index_tick()` is more careful than it needed to be, and whoever wrote it clearly
anticipated this exact banner:

- **Disk brake at 73,728 MB (72 GB)**, checked *first*, before anything else. The database is at
  65 GB, so there is roughly 7 GB of headroom before the job stops on its own.
- **A 19:00–02:59 UTC window** — it does not build during the working day.
- **`pg_try_advisory_xact_lock(389389)`**, so two ticks cannot overlap.
- **A failed build stops everything permanently**, with the reason in
  `contributions_index_build.error`, rather than re-reading a 19 GB table every five minutes.
- **15 minutes between builds**, and `lock_timeout` of 5 s on the DDL.

It is also, as of now, doing nothing at all — so none of that is currently being exercised.

---

## Open questions, all of them for Andrews

1. **When does `CA_0385` run?** It is the matview + swap + drop mirror, and it is the only thing
   standing between the current 65 GB and roughly 31 GB. Everything upstream of it is finished.
2. **Is the 1.3% non-FEC `raw_record` retention intended to be permanent?** It is 8 kB of TOAST
   today, so it costs nothing now, but it is the one component of the saving that grows with
   non-FEC ingestion.
3. **Drop the four dead indexes now, or let the swap carry them away?** Only worth doing if the
   swap is weeks out and the 72 GB brake starts to look close.

---

## What we did not do

Read-only `SELECT`s against `pg_class`, `pg_stat_user_tables`, `pg_stat_user_indexes`, `pg_index`,
`pg_stats`, `pg_proc`, `pg_trigger`, `cron.job`, `cron.job_run_details` and
`steward.migration_slots`, plus one `grep` of our own `backend/src`. No writes of any kind, no
`ANALYZE`, and no `count(*)`. We did not touch the cron job, the trigger, or either table.

Thank you for writing this up rather than acting on it. The note's own instinct — that "nothing
references it" is the reading most likely to destroy something — is the reason there is still a
rebuild to swap in.

— Accounts API
