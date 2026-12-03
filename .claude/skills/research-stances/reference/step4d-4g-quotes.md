# research-stances — STEP 4d–4g detail: quote drafts, audit hand-off, promotion, report

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it before pushing any quote.
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

### 4d. Push quotes to essentials.quotes — as DRAFTS

Every quote is inserted with `readrank_selected=false` and its `editor_note`. **Nothing is promoted
to live here** — promotion happens in 4f, after the audit. For each approved, name-resolved,
gate-passing row build a quote object:

```
{
  politician_id, topic_key,            // topic_key lowercased
  quote_text, quote_deidentified,      // from the CSV; deid may be blank (library-only quote)
  editor_note,                         // REQUIRED — from the CSV; QA at 4a guarantees it's present
  source_url,                          // first non-blank source_url_1..3, else null
  full_name                            // carried through for the pre-select leak-check at 4f
}
```

Only include objects whose `quote_text` is non-blank. Then run:

```bash
cd backend && set -a && source .env && set +a && node --import tsx -e "
import { pool } from './src/lib/db.js';
const quotes = JSON.parse(process.argv[2]);
let inserted = 0, dupes = 0; const missingNote = [];
await pool.query('BEGIN');
try {
  for (const x of quotes) {
    const tk = x.topic_key.toLowerCase();
    if (!x.editor_note || !x.editor_note.trim()) { missingNote.push(x.full_name + '/' + tk); continue; }
    const { rows: dup } = await pool.query(
      'SELECT id FROM essentials.quotes WHERE politician_id=\$1 AND lower(topic_key)=\$2 AND quote_text=\$3',
      [x.politician_id, tk, x.quote_text]
    );
    if (dup.length) { dupes++; continue; }
    const sourceName = x.source_url ? (()=>{ try { return new URL(x.source_url).hostname; } catch { return null; } })() : null;
    await pool.query(
      'INSERT INTO essentials.quotes (politician_id, topic_key, quote_text, deidentified_text, source_url, source_name, editor_note, readrank_selected) VALUES (\$1,\$2,\$3,\$4,\$5,\$6,\$7,false)',
      [x.politician_id, tk, x.quote_text, x.quote_deidentified || null, x.source_url || null, sourceName, x.editor_note]
    );
    inserted++;
  }
  await pool.query('COMMIT');
  console.log(JSON.stringify({ inserted, dupes, missingNote }, null, 2));
} catch (e) { await pool.query('ROLLBACK'); console.error('Rolled back:', e.message); process.exit(1); }
await pool.end();
" '[JSON_ARRAY_OF_QUOTE_OBJECTS]'
```

If `missingNote` is non-empty, those rows were skipped — write their editor_note and re-run.

### 4e. Hand off to the audit-quotes skill

With the drafts in place, run the real quote audit (it adds YouTube source-verification against the
ingested OTR transcripts — the check the mechanical pass can't do):

```bash
cd $OTR_ROOT/.claude/skills/audit-quotes && \
  ../../../.venv/bin/python -m scripts.audit --race <race_id> --include-drafts
```

Then run the judgment and portfolio pass per the `audit-quotes` SKILL.md, and resolve
residual findings with `scripts/apply_fixes.py fixes.json` (dry-run first, show the diff, `--commit`
only after the user OKs).

⚠ **`audit-quotes` lives in the `on-the-record` repo and still describes that judgment pass as a
fan-out.** It has not been changed by this ruling, so read it as *what* to judge, not *how* to
dispatch it. **Run it inline, one candidate at a time**, for the reasons in 4a(ii). If that skill is
ever updated, this caveat should go with it. Never auto-apply `decision-required` findings — list them for the user.
A `source-unverified` finding usually means the quote is **mis-sourced** (wrong `source_url`); hunt
the true OTR source and re-cite it rather than dropping a genuine quote.

### 4f. Promote the Read & Rank picks to live (only after the audit is clean)

For each topic where a candidate should have a live pick, promote exactly one quote — but only once
4e is clean. Each promotion must pass a final leak-check on `deidentified_text` (no surname, no
partisan tell, no self-ID) and replaces any currently-selected quote on that topic:

```bash
cd backend && set -a && source .env && set +a && node --import tsx -e "
import { pool } from './src/lib/db.js';
const picks = JSON.parse(process.argv[2]);  // [{ id, full_name }]
let selected = 0; const leaks = [];
const PARTISAN = /\\\\b(Democrat|Democrats|Democratic|Republican|Republicans|GOP|MAGA)\\\\b/;
const SELFID = /\\\\b(as governor|as attorney general|as senator|when I was|my administration|I'm a legal|only person here)\\\\b/i;
await pool.query('BEGIN');
try {
  for (const p of picks) {
    const { rows } = await pool.query('SELECT politician_id::text, lower(topic_key) tk, deidentified_text d FROM essentials.quotes WHERE id=\$1', [p.id]);
    if (!rows.length) { leaks.push(p.id + ': not found'); continue; }
    const { politician_id, tk, d } = rows[0];
    if (!d) { leaks.push(p.id + ': no de-id text'); continue; }
    const surname = (p.full_name || '').trim().split(/\\\\s+/).pop();
    const surnameHit = surname && new RegExp('\\\\\\\\b' + surname.replace(/[.*+?^\${}()|[\\]\\\\]/g,'\\\\\\\\\$&') + '\\\\\\\\b','i').test(d);
    if (surnameHit || PARTISAN.test(d) || SELFID.test(d)) { leaks.push(p.id + ': leak in de-id, not promoted'); continue; }
    await pool.query('UPDATE essentials.quotes SET readrank_selected=false WHERE politician_id=\$1 AND lower(topic_key)=\$2', [politician_id, tk]);
    await pool.query('UPDATE essentials.quotes SET readrank_selected=true WHERE id=\$1', [p.id]);
    selected++;
  }
  await pool.query('COMMIT');
  console.log(JSON.stringify({ selected, leaks }, null, 2));
} catch (e) { await pool.query('ROLLBACK'); console.error('Rolled back:', e.message); process.exit(1); }
await pool.end();
" '[JSON_ARRAY_OF_PICKS]'
```

### 4g. Report results

After the pipeline:
> "Queued [N] stances for review and pushed [N] quote drafts for [politician names].
> - Stances (from publish-report.json): [N] auto-push, [N] unchanged, [N] queued for review ([reasons]), [N] re-research
> - NOT in the admin queue (unresolved politician — rebuild the bundle with them): [list, or "none"]
> - Every auto-pushed stance (only with --auto-push) was written with its reasoning and its verified snippets
> - Quotes: [inserted] inserted as drafts, [dupes] already present
> - Audit: [clean / residual findings resolved via apply_fixes]
> - Promoted to live: [selected] Read & Rank pick(s); held back (de-id leak): [leaks list]
> - Batch preserved at: [batch directory] (research.csv, evidence.csv, gate-findings.json, publish-report.json)
>
> Reminder: a race becomes playable in Read & Rank only when ≥2 candidates in it each have a
> readrank_selected de-identified quote on a live topic."
