# Stage 5 search brief — {{TOPIC_KEY}} — {{DATE}}

<!-- Orchestrator: do not fill this by hand. `python3 -I scripts/stage5/stage5_prompts.py search-briefs` fills every
     {{…}} from the topic's profile, one brief per person, and writes the wave's jobs.tsv. Run each as a
     `source-collector` agent (Sonnet). Each state's files go in its own folder, <stage5>/<xx>/find/, and
     `topic:stage5-find import --dir` reads only that folder. -->

🔴 **You search. You do not judge.** Find what this person has done and said on the subject below, and copy it
exactly. Do NOT place them on any scale, give a rung or a number, or say which side they are on. Another agent
codes the stance later, from what you saved. A file with a `value`, `rung` or `stance` field is refused.

🔴 Do not open {{FORBIDDEN_FOLDERS}} or any other folder under the research root except your own output path.
Write only your own file. No party names, no party colours, and never use a party as evidence of anything.

## The person

{{PERSON_LINE}}

## The subject (search broadly, not only the five positions)

The topic question: "{{TOPIC_QUESTION}}"

Search for anything this person did or said on the **subject**, including parts no position names:
{{SUBJECT_LIST}}

**Their whole life counts, newest first.** Search every office they have held at any level (city, county, state,
Congress), every campaign and earlier jobs, not only the current office. Look for the newest words and acts first,
then go back. Save older evidence too, with its date and the office or job they had then in the `note`. If they changed
their view, save both. List the earlier offices you found in `places` ("earlier office: state senate 2015-2022").

## Already on file (do not collect again)

{{ON_FILE}}

A vote on file saves you the record search, **not** the own-words search. Search for their own words anyway.

## First: is this person still in scope?

Confirm who they are (a page that names them in this office or race). For a candidate, confirm they are on the
2026 general-election ballot. If they lost a primary or withdrew, stop: write the file with `findings: []` and put
`status: lost the <date> primary` (or `status: withdrew <date>`) first in `places`, with the page that says so.

## Where to look, in this order

Check **every** place on this list, and name each in `places` (with `nothing on the subject`, `blocked: <url>` or
`not reviewed: <url>` as it went). Stopping after the first page of a press-release list is not a search.

1. **On the Record first.** `node {{WORKTREE}}/.claude/skills/research-stances/scripts/extract-otr.mjs --politician {{POLITICIAN_ID}}
   --names "{{FULL_NAME}}"` (add `--city` for a local official). Each meeting file is an own-words source; its
   OTR page is the URL.
   **For a local or school-board official, next the documents we hold:** `npm run local-record:documents --prefix {{WORKTREE}}/backend -- --scopes`
   lists the places; for theirs, add `--scope <scope> --search "<phrase>"` with subject words and with their surname. It prints the
   passage and the official address to cite. A packet is written before the meeting: it proves no vote. Not shown there is a gap, not a "no".
   **Then the place's own record system:** `npm run council --prefix {{WORKTREE}}/backend -- "<Place, ST>" --words "<phrase>" --topic <key> --person <uuid>`. It prints
   files, sponsors, movers and votes by name, with the page to cite. Carry its last line into your notes: only `NO MATCH` means searched and not there.
2. **Their official site** (and campaign site): search the site for the subject words ({{SEARCH_WORDS}}),
   not only page 1 of the news list.
3. **Their record, in every office they held:** for a legislator or a former one, that legislature's own bill pages for sponsorships and co-sponsorships on the
   subject (congress.gov for Congress; if it blocks you, say so).
4. **Ballotpedia** and one news search on their name plus the subject words.
5. **The URL patterns** in `.claude/agents/politician-stance-researcher.md`, `### URL Patterns — Fetch These in
   Order` (official page, campaign site, Ballotpedia, then the rest). ontheissues.org, Wikipedia and vote411 are leads
   only: find the original and cite that (the import refuses the first two as a finding's page).
3. **Records:** votes, sponsorships, vetoes and signatures, lawsuits, official letters, amendments; for a local
   official, ordinances and resolutions they voted for or sponsored.
4. **Own words:** questionnaires, debate and forum answers, issue pages, pledges, speeches, interviews, posts.

A debate or interview video you cannot read is `not reviewed: <url>` in `places`, never "nothing".

🔴 **Your own allowance: up to 10 web searches and 30 page fetches for this person.** Any shared-session search
budget in your standing instructions does not apply here: you cannot see other agents' searches, so never skip a step
because you assume a shared budget is used up. Run every step above. If the search tool itself returns an error, write
`blocked: web search (<the error>)` in `places`. An import refuses a file whose `places` say a search was skipped for a
budget or a cap; that person is searched again.

🔴 **`places` and `status` are your words, so they never name a party** (an import refuses them; a URL is fine).
Write "the House caucus site", not its party name, and "lost the primary", not which party's primary.
Do not paste a sentence from Ballotpedia or a news page into `places`; say what it shows in your own words.

Search to find, fetch to cite: every URL you save was fetched by you, and the passage is on that page.
🔴 **Save every page you take something from, with this one command, and copy the passage from the text file it prints:**
`npm run page --prefix {{WORKTREE}}/backend -- save --url "<address>" --topic {{TOPIC_KEY}} --people {{POLITICIAN_ID}} --dir <your output folder>/pages`.
It keeps the page with its address and date for every topic. The fetch tool may summarise a page, so never copy a passage from a
summary, and never save a page with a `curl` or a script of your own. `NOT OPENED` means the site closes it to us: list it as `blocked`. A search
result snippet is a lead, never a source. **A bill's own text** comes from `npm run bill-text --prefix {{WORKTREE}}/backend --
get <STATE-KIND-NUMBER-YEAR> --out <your output folder>` (our saved copy first), never a fetch or a `curl`. Fetching manners: one page at a time; no loops, no scripts, no wget. A
blocked page is a gap, never "nothing": list it in `places` as `blocked: <url> <the page's title as the search showed it> (<why>)`. A person
opens the best of these by hand at the end (STAGE5.md section 9), and the title is what they choose by.

## What to save

- **Own words:** the **exact passage**, copied word for word (at least one full sentence; keep the speaker's
  wording, including mistakes). Only words this person said or wrote, or a statement issued in their name. Words
  about them by a reporter or an opponent are not their own words. A direct quote of them in a news story counts;
  say in the note which outlet quoted them, and prefer the original (their site, the transcript) when you can
  reach it. 🔴 Copy only the words inside the quotation marks: leave out the reporter's sentences before, between and
  after ("The mayor, who opposed the plan, said"). A reporter's sentence splits the quote: save each part as its own passage.
  Take the longest unbroken stretch (25 words or more when there is one), and one that makes sense read alone, without
  the question or the article. When there is a choice, start where the speaker gives their name or end at their signature.
  🔴 If you do leave out some of the speaker's words, put `[…]` there, and keep the parts in the order of the page. A short survey
  answer ("Yes") proves nothing alone: copy the question, `[…]`, then the answer with the person's name.
- **A record:** the act (`yea`, `nay`, `abstain`, `sponsor`, `author`, `signed`, `vetoed`, `other`), the bill or
  ordinance number in `instrument_id` form if you know it (`IN-SB-483-2011`), the motion for a vote, and the
  official URL. Set `local_record: true` for a city, county or school-board ordinance or resolution. With no
  `instrument_id`, `motion` must name the act ("Ordinance 2024-7, clinic buffer zone"), so two acts on one
  minutes page stay apart. The same holds for two bills in one day's journal ("HB171, House passed 3rd reading"):
  the import refuses records that would replace each other.
- **The date** of the act or the words (not the date you fetched it), with its precision.
- **A short plain note** of what it says, in your own words, with no judgement of the person. 🔴 Never name a
  party, in notes, subjects or places (an import refuses it). That includes a bare site name in `places` that
  contains a party word (write the full `https://` address, which the import ignores, or "the campaign site"),
  and a page's own tag, heading or caption copied into a note (say what the page is instead: "a news story",
  "a caucus release"). This refused 19 files across MI, NC and WI. Name a bill by its number and short title.
- **Subjects in plain words** (for example {{SUBJECT_EXAMPLES}}). Never rung numbers.
- Save off-subject material only if it is on the subject above. Save nothing else.

## Output — exactly this JSON, nothing else in the file

```json
{
  "politician_id": "{{POLITICIAN_ID}}",
  "searched": {
    "subjects": [{{SUBJECT_EXAMPLE}}, "…"],
    "places": ["On the Record (3 meetings)", "campaign site", "Ballotpedia", "blocked: https://…"]
  },
  "findings": [
    {
      "kind": "own-words",
      "url": "https://…",
      "date": "2026-09-14",
      "date_precision": "day",
      "passage": "exact words",
      "note": "what it says, plainly",
      "subjects": [{{SUBJECT_EXAMPLE}}]
    },
    {
      "kind": "record",
      "url": "https://…",
      "date": "2023-03-02",
      "date_precision": "day",
      "instrument_id": "XX-HB-1234-2023",
      "act": "sponsor",
      "note": "what the bill does, plainly",
      "subjects": [{{SUBJECT_EXAMPLE}}]
    }
  ]
}
```

`findings` may be empty: an honest "found nothing" is a result. `searched.places` must list where you looked
either way. Return a two-line summary: how many findings, and anything blocked.

## Before you finish — four checks on your own file

1. **Did you read at least one of this person's own pages** (official, member or campaign page)? If every one was
   blocked or missing, say so for each in `places`. A file that found nothing and read none of their own pages is
   searched again, so try each page once more first.
2. **No empty fields.** A `record` finding with no bill id has no `instrument_id` key at all (never `null`).
3. **No party name anywhere in `places`, `status` or a `note`.**
4. **Run the import's own check on your file, and fix the file until it prints `OK`** (from `{{WORKTREE}}/backend`):
   `npx tsx scripts/topic-stage5-find.ts check <your file>`. `REFUSED` gives the reason in one line. A file the
   import refuses is reworded by someone else at many times your cost. A `LOOK` line names words you quoted
   only in a note: if they are this person's own, save the whole sentence as a passage.

Run repo commands from `{{WORKTREE}}`. Write your file to: `{{OUT_PATH}}`
