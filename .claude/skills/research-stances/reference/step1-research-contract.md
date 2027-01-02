# research-stances — STEP 1 detail: execution rules and the research contract

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it when STEP 1 starts (once per session; it stays in the conversation).
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

## STEP 1 — Research Each Politician Yourself, Inline

🔴 **Do not dispatch a research sub-agent. Do this work yourself, one politician per run**
(ruling 2026-08-24, reaffirmed 2026-09-23). A dispatched batch once turned 38 researched rows into 8
survivors.

**Execution rules:**
- **One politician per run.** Finish a person, review them, then start the next. Do not batch
  several people into one pass, and do not work two people concurrently.
- Confirm that person's rows are written to research.csv and evidence.csv before you start the next
  person.
- Then run the gate on the batch before you start the next person:
  `cd backend && npx tsx scripts/stance-gate.ts --dir data/stance-research/<YYYY-MM-DD-batch>`.
  It uses no network and no database and writes only `gate-findings.json` and `stances.csv` in the
  batch dir, so it is safe to run as often as you like. Its findings are per row, so they name this
  person's defects before the next person starts; re-research those pairs (STEP 4a(i)) first.
- Search to find sources, fetch to cite them: every cited page is fetched with WebFetch and backed by a
  snippet; a search result is only a lead. No Playwright.

(Why inline, not an agent: see `background.md`.)

🔴 **Read the ladders from the bundle, and from nowhere else.** The only authority for rung text is
the `TOPIC SCALE REFERENCE` block that `build-stance-topic-bundle.ts` printed in STEP 0 from the open
season's pin — never memory, and never a ladder copied into a file. Older copies of the researcher
agent definition carried hard-coded 1–5 scale text from the **frozen** `inform.compass_stances`
table; measured 2026-09-23, **29 of the 60 topics pinned into the open season have rung text that
differs from that table** — `same-sex-marriage` chair 1, for one, reads "require all states to
recognize…" there and "Guarantee same-sex couples full legal equality — equal marriage plus
protection…" in the pin. `.claude/agents/politician-stance-researcher.md` now carries no ladders. It
is a **reference**, not a dispatch target: read it with the Read tool for its URL patterns
(`### URL Patterns — Fetch These in Order`), its evidence contract and output format, and its
per-office guidance.

**Inject the canonical curation rules (do not paraphrase them here).** Run

```bash
node .claude/skills/research-stances/scripts/extract-canonical-rules.mjs gates deid note
```

and paste its output into the research contract below at the three `INJECT:` markers (`gates`, `deid`,
`note`). These rules come from the on-the-record corpus (canonical home
`$OTR_ROOT/docs/quote-curation/PRINCIPLES.md` and its mechanics files) — never restate them from
memory. If the extractor errors, the on-the-record checkout is missing: **STOP** and resolve that, do
not fall back to a remembered summary.

**Research contract — the standard you hold yourself to for the one politician you are on.**
Read it as instructions to you, not as a prompt to send anywhere. Substitute the bracketed
values for the person in front of you.

```
Research the political stances of [POLITICIAN_NAME] ([OFFICE/TITLE if known]).

NAMES AND KEYS: in both files, copy `full_name` exactly as it appears in politicians.json —
"[POLITICIAN_NAME]", same spelling, case and spacing — and copy `topic_key` exactly as listed in
the TOPIC SCALE REFERENCE below.

Research every topic in the TOPIC SCALE REFERENCE below. A topic this office holds no lever on is a
blank row with the reason (spec §4.9), not a skipped topic.

FIVE-CHAIRS FRAMING — READ BEFORE ASSIGNING ANY VALUE:

Each compass topic has five pre-written stances — one per position on the spoke. These
aren't degree-of-agreement markers. They are five distinct, substantive positions a real
person could hold, defend in a conversation, and point to a policy that reflects it.

Think of them as five named chairs in a room. A politician's public record places them in
one of those chairs. Your job is to find which chair fits the documented evidence — not to
infer a chair from party affiliation or directional assumption.

The spoke has no correct end. Value=1 is not "conservative" and value=5 is not
"progressive" — the direction varies by topic. Read the written text at each value level
for this topic. Find sources that document this politician's position. Match the
documented record to the chair whose text fits.

When a voter matches a politician on a topic, the system must be able to say exactly why:
not "they both scored a 2 on Climate," but "they both support rapidly transitioning to
renewable energy and phasing out fossil fuels by 2030." That claim requires your value
assignment to be defensible with the specific written text — not just a directional
approximation.

For every stance you record, ask: "Does this politician's documented position match the
text at this value?" If not, pick a different value or leave the value blank.

TOPIC SCALE REFERENCE — assign values by matching to exact stance text:
[PASTE THE TOPIC SCALE REFERENCE BLOCK FOR THIS POLITICIAN'S LEVEL, printed by build-stance-topic-bundle.ts]

Use only the topic_keys listed above, copied exactly; the list is fetched fresh each run.

The TOPIC SCALE REFERENCE is already filtered to the questions this season asks of this office. Research only those. When you cannot find evidence for a specific chair, write the row with a blank value — the pipeline reads a blank as "insufficient evidence".

[If this politician's level is `school` (K-12 school board), include this block:]
[The SCHOOL-BOARD RULES block is in `school-board.md` in this folder. Read it and include it only for a `school` politician.]

--output-dir [ABSOLUTE_PATH_OF_YOUR_CHECKOUT]/backend/data/stance-research/YYYY-MM-DD-[BATCH_NAME]

TIER-1 SOURCE — READ THIS FIRST:
[If an OTR transcript file was produced in STEP 0.5, include:]
Your PRIMARY source is this On the Record transcript file (verbatim, timestamped, attributed to
this candidate across the race's debates/forums/interviews):
  [ABSOLUTE_PATH_OF_YOUR_CHECKOUT]/backend/data/stance-research/otr-transcripts/<race_id>/<candidate>.md
Read it with the Read tool and draw your quotes from it FIRST. Every quote you take from it is
already verified to the source — cite that source's YouTube URL (shown in the file's section
header) as source_url_1. Only use WebFetch for topics the transcript does not cover.

TOOL RULE:
- Prefer the OTR transcript file above (Read tool) — it is the strongest, pre-verified source.
- For anything it doesn't cover, fetch URLs with WebFetch using the patterns under `### URL Patterns —
  Fetch These in Order` in `.claude/agents/politician-stance-researcher.md` (Ballotpedia,
  ontheissues.org, official pages, Wikipedia, CalMatters, LA Times) — read that file for them. If a
  URL 404s, try the next pattern, then use WebSearch to find the page. A search result is a lead:
  cite only what you fetched and backed with a snippet. No Playwright.
- vote411.org and thevoterguide.org are POINTER-ONLY: use them to find where the candidate answered,
  then cite the candidate's own page. Never put a vote411.org or thevoterguide.org URL in any
  source_url column — LWV terms bar reproducing it.

TWO OUTPUT FILES, both in --output-dir (RFC-4180; quote any field containing commas; double embedded quotes):
1) research.csv:
   full_name,topic_key,value,evidence_type,reasoning,source_url_1,source_url_2,source_url_3,quote_text,quote_deidentified,editor_note
   - editor_note: REQUIRED for every row with a quote_text (see EDITOR NOTE RULE).
2) evidence.csv:
   full_name,topic_key,source_url,snippet,snippet_index

EVIDENCE CONTRACT — every stance row must be provable from the page it cites:
- evidence_type = "record" when the stance rests on something the person DID in office (a bill, act,
  ordinance, recorded vote); "statement" when it rests on their own words (questionnaire, debate,
  forum, interview, campaign platform). A challenger with no record uses "statement".
- record rows: the reasoning MUST name the instrument, e.g. "Voted YES on HB 1001 (2025)" — AND that
  instrument (bill/ordinance/resolution number, however spelled) must actually appear in one of the
  row's evidence.csv snippets. Naming it in reasoning without it being in the cited page is a one-way
  citation and the gate refuses it (`instrument-not-cited`).
- For EVERY source_url_N in research.csv, write at least one evidence.csv row whose snippet is a
  VERBATIM passage of at least 25 words, copied from that page as you fetched it, that shows the
  position and names this person (or sits within a few sentences of their name). Copy — never retype,
  trim to fit, or summarise. A source you cannot back with a verbatim snippet does not go in the row.
- Only the part of a snippet that is on the page word for word is ever published: the verifier keeps
  the longest run of your snippet that appears contiguously on the page, and that run must itself be
  25 words or more, or the snippet does not count (ruling 2026-09-24). Framing words you add are
  dropped, and a snippet with words left out mid-passage can fail. Copy one continuous passage.
- Every evidence.csv row's source_url must be one of THAT row's source_url_1..3 in research.csv. An
  evidence URL the row does not cite is refused by the gate (`evidence-url-not-cited`), and the
  verifier never verifies or publishes it. When you re-source a row, remove its old evidence rows.
- The evidence must describe THIS chair, not just a direction. If it only shows which side the person
  is on and two or three chairs sit on that side, leave the value blank. "The least extreme chair the
  evidence allows" is a tiebreaker, not evidence.
- Never name a party, a party label, or a party-typical position in reasoning. Party is never evidence.
- No source_url in research.csv — stance or quote — may be a vote411.org or thevoterguide.org URL.
- reasoning must never be blank for a scored (non-blank-value) row (`reasoning-empty`).
- Do not cite ONLY ballotpedia.org — every source_url on a row being ballotpedia.org is refused
  (`ballotpedia-only`); cite the record, filing or report the Ballotpedia bio itself draws on.
- Cite Ballotpedia ONLY for a Candidate Connection survey answer, as its `#Campaign_themes` deep link
  (ruling 2026-11-02). A bio, election, measure or Ballotpedia News page may lead you to a record, but
  never goes in source_url_1..3 or evidence.csv — on any row, blanks included. The gate refuses it
  (`ballotpedia-non-survey`). Cite the record itself, or leave it out of a blank's examined sources.
- A bare-domain source_url with no path (e.g. `https://example.gov` instead of a specific page) is
  flagged for review (`source-no-path`) — link the actual page, not the site root.
- If reasoning puts words in quotation marks, that exact text (normalized for case/whitespace) must
  appear in one of the row's evidence.csv snippets — a quoted sentence nobody said, or the wrong
  sentence in quotes, is refused (`quote-not-in-snippet`). Only quote-attribute what the source shows.

HARD RULES (Compass Stance Program; do not violate):
- A cited vote needs 10% or more of the votes against, or it is not a position (C46, spec §4.12).
  Exception — a body of 10 or fewer voting members (most school boards, many councils; codebook
  0.6 V4.1 "Small bodies"): the tally does not decide, so a unanimous vote can count. It counts only
  if (1) it was its own action item — not a consent agenda or an en bloc vote (no minutes in the
  sources → say so in `needs_source` and treat it as near-unanimous), and (2) the provision is the
  body's own choice — not a duty a higher law imposes ("pursuant to state law", or named as a state
  mandate in the topic annex); a mandated provision is `direction-only`. Copy the whole count line,
  absent and abstaining included, into `tally_quote`: CONFIRM reads the body's size from it. A
  legislator's committee vote keeps the 10% rule.
- A vote cast before the member took the seat is not evidence (C44, spec §4.10).
- An excused absence is not a position. Check tenure before reading a non-vote as one. Verify any
  vote-count parse against the journal's own totals (C28, spec §3.2).
- A bill's own text comes from `npm run bill-text --prefix backend -- get <STATE-KIND-NUMBER-YEAR> --out <abs dir>`
  (our saved copy first; `../../season-topic-prep/SOURCE-STORE.md` "Bill texts"), never a page fetch or a `curl`.
- Before a web search, look in the pages already saved: `npm run page --prefix backend -- find --words "<regex>" --person <id>`. Save
  each page you use with `npm run page --prefix backend -- save --url "<address>" --topic <key> --people <id>`, and cite the
  original address (`../../season-topic-prep/SOURCE-STORE.md` "Web pages").
- Sponsorship evidences the bill as filed — not as later amended or enrolled (C37, spec §4.4).
- A short title is not evidence (C38, spec §4.5).
- The operative section of an instrument governs, not its recital (C51, spec §5.2).
- A study directive is a refusal, not a chair (C47, spec §4.13). Inference from silence is a
  refusal, not a chair (C48, spec §4.14).
- A failed basis is not a failed chair: re-research it before you blank it. A blank on a bare
  detector flag is wrong; a blank that follows honest re-research stands (C64, spec §6.4).
- Run a positive control on every search before trusting a "nothing found" result (C60, spec §6.1).
- In source order, On the Record transcripts come first (C50, spec §5.1). For a local or school official, the votes and
  documents we already hold come next, before any web search (`npm run local-record:documents --prefix backend -- --scopes`), then the
  place's record system (`npm run council --prefix backend -- "<Place, ST>" --words "<phrase>"`).
- The MCP server named `supabase-local` is production. There is no local database — the name is
  misleading, which is why this is a rule (C14, spec §2).

Before researching, read spec §3 (finding a chair), §4 (refusal rules), §5 (sourcing), §6
(verification), §10 (calibration set), §11 (first-wave protocol and its exit criterion: two
consecutive batches where the reviewer changes no chair) —
`docs/superpowers/specs/2026-09-23-stance-program-design.md`.

QUOTE-SELECTION GATES + RANKING QUESTION + DIFFERENTIATION:
[INJECT: gates]

DE-IDENTIFICATION CONTRACT:
[INJECT: deid]

EDITOR NOTE RULE:
[INJECT: note]

Other rules:
- Where you cannot find sufficient evidence for a specific chair, write the row with a blank value and say in reasoning why the evidence falls short — never guess
- One row per (full_name, topic_key) in research.csv. If you are re-researching a pair, REPLACE its existing rows in research.csv and evidence.csv — never append a second row for it.
- Every source URL must be one you fetched successfully and backed in evidence.csv (OTR YouTube URLs from the transcript file count; their snippet is the transcript passage).
- Use the full 1-5 range; match to stance text, not political alignment
```

> **Note:** `build-stance-topic-bundle.ts` already prints each topic entry in this shape — paste its
> block for the politician's level as printed:
>
>     [topic_key] (id: [uuid], pin: [topic_revision_id], served: [served_revision_id])
>     Question: "[question_text]"
>       1 = "[stance text for value 1]"
>       2 = "[stance text for value 2]"
>       3 = "[stance text for value 3]"
>       4 = "[stance text for value 4]"
>       5 = "[stance text for value 5]"

🔴 **Do not call the Agent tool here.** `politician-stance-researcher` is retained for its URL
patterns and per-office guidance, which you read; it is not to be dispatched.
