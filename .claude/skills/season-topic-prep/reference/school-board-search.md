# Searching school board members (Stage 5, school level)

First used on education-library-books (2026-12-22): 893 members on about 160 boards, 1.9 million helper tokens,
32 members with a rung. Most of that came from a few sources, so take the steps in this order.

1. **Board votes.** One search per board for a vote on the topic. Before looking for a policy's text, check in the
   minutes or agenda that the vote was its own action item. A consent-agenda vote, or one vote on several policies,
   gives no rung (ruling `local.lr1`), whatever the text says. A vote that only carries out a state law gives none either.
   Minutes that print who was present and say "passed unanimously" give a vote for **every** member present, not only
   the mover and seconder. File them all, with a note that the count is worked out. Four members were listed as
   "nothing found" because only the two named movers had been recorded.
2. **Questionnaires that ASK the topic's question.** Voter groups, community councils and local papers put one
   question to every candidate. Two such guides gave 8 of the 11 new rungs. Find them first, then look up every
   roster member in them. The group's question with the member's YES is a `statement-answer` (codebook V3).
3. **Official voters' pamphlets.** Good coverage (59 of 68 members in Oregon), but few mention any one topic.
4. **Each person by name.** A search counts for a person only if their surname is in it. Up to 5 surnames of one
   board in one search is fine. A board search alone never supports "we searched and found nothing".

**Helpers find documents. They do not decide that a document says nothing.** One marked a member "nothing on books"
while the pamphlet said "Resist censorship of reading materials". A script reads the saved text:
- [`scripts/school-boards/wave_check.py`](../scripts/school-boards/wave_check.py) `<agent>`, run in the folder that
  holds `out/` and `rosters/`: coverage per name, quotes on the page, the topic's words in every saved page, and
  a list of people still to search. Change `K` (the topic's words) for another topic.
- [`scripts/school-boards/pamphlet_scan.py`](../scripts/school-boards/pamphlet_scan.py): the same for voters'
  pamphlets. It also undoes text stored as shifted letters. Give it members whose statement is known: it exits 1
  when it misses one.

**Put in every helper's brief** (each line is there because a helper slipped):
- Put every name in a search before opening any page. Two helpers stopped with names left and searches unused.
- Read a site's robots.txt before the first page, obey its crawl-delay, and leave if it names ClaudeBot, Claude-User
  or anthropic-ai. If the www and bare addresses differ, the stricter one counts. BoardBook and iVoterGuide bar us.
- A reporter's summary is not own words. Record it as a lead only.

**Close with one table of everyone** on the roster: a rung, evidence that gives no rung with the reason, or the
searches that found nothing. Make the script exit 1 if anyone is missing. On this topic it caught nine people.

**Cost:** about 1,800 to 2,500 helper tokens a member. Readers: about 1,500 tokens a member with a record.

**Filing in the source store.** Direct words go in `findings/` as `own-words`. A reporter's or the minutes' summary goes
in `people/` with `useful: false`: it is a lead. A vote read in the board's own minutes, with a count, goes on an
instrument (`school:<geoid>`). A vote known only from news or a guide is a `record` finding with the motion named and no
instrument. When one record holds several members' words, give each text to its speaker and check the name on the page.

**Coding.** A coder's brief leaves out the "Local rulings" part of RULINGS.md, and the generic template says a local
record never seats alone. So before `coder-inputs.ts`, add a school section to the topic's `coder-notes.md` (LR1: a
unanimous vote counts, the tally does not gate it; LR4: consent and bundled votes never count; a duty from a higher law
never seats) and a `school:` part to `evidence_basis_by_level` in `coder-config.json`, then rebuild the coder sheet.
There is no `school` coder unit: use `--unit state:xx`. `ladder-health.ts` takes `school:xx` units. Write the "searched,
nothing found" codes by script from the search entries; an entry that starts with `gap:` is not a place searched.
Measured on library books (2026-12-23): 110 members, 3 coders of 37, about 670,000 tokens, half again the estimate.
