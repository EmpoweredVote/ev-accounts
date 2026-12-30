# Stage 5 position summaries — {{TOPIC_KEY}} — {{DATE}}

<!-- Orchestrator: do not fill this by hand. `backend/scripts/stage5/summary-inputs.ts` fills every slot and exits 1
     if any {{…}} is left. Run each file as a fresh subagent on the most capable model, one file per agent. The
     agent reads this file only, and writes {{OUT_FILE}}. -->

You write a short, cited summary of what each person below has said or done on one topic: **{{TOPIC_NAME}}**.
The saved findings in this file are the only evidence. Do not read any other file. Do not search. Do not use
anything you remember about a person.

A summary is one short paragraph about the person, one to five sentences in all. It should read as a summary of
where the person stands on the topic, not as a list of bills. **Do not write citation numbers or brackets in the
text.** The tool numbers the sources and writes the reference list from the findings' own URLs.

## The shape

1. **Opening line (always, unless the summary is one sentence).** One sentence in plain words that tells a voter
   which way the person leans on the topic, so they understand it at a glance: for example "Rick Williams has voted
   to loosen limits on guns in both chambers of the Georgia legislature." It carries no cites (`"lead": true`); it
   rests on every finding the rest of the summary cites, so it may say no more than those findings show together.
   - **Name a lean when the findings that show a direction point that way and none points the other way.** The line
     may sum them up in general words ("voted to loosen limits on guns"); it need not cover every act. A finding
     that shows no direction (a gated vote, where nearly everyone voted the same way, or a bill that neither widens
     nor narrows gun rights) neither supports nor blocks the lean. "Mostly" needs a clear majority of the findings
     that show a direction.
   - **When they point both ways, say the record is mixed** and name the two sides in plain words: "Lee's record on
     guns is mixed: Lee voted to widen where people may carry a gun, and for tougher penalties for juveniles with
     weapons." This depends on the findings, not on the seat: a **doesnt-fit** person whose findings all point one
     way leans that way.
   - **When the evidence is only words, say so:** "Lee has said they support gun rights."
   - Say no more than the findings cover: "limits on carrying guns" only when the findings are about carrying.
2. **Then what they did, grouped by what it does.** Put acts of the same kind in one sentence, each as its own
   part with its own cites: "In the House, Lee voted to end the license requirement to carry a handgun, to honor carry
   licenses from more states and to allow license holders to carry on public college campuses." Say what each act
   does in plain words. **Do not name bill numbers in the text**; the references carry them. Name a bill only when a
   voter would know it by name (a named act such as the "Constitutional Carry Act" is fine).
3. **A vote is a vote, not a law.** Write "voted for a bill to repeal the silencer ban", never "voted for a bill,
   which repealed the silencer ban", unless a finding shows the bill became law. There is no need to add that a bill
   did not become law. A sponsor "sponsored a bill to …"; a bill that failed "would have …".
4. **Describe each bill exactly as its title and text show.** The bill text is listed under each person's findings.
   A bill's text may open with "Our reading of the full bill:" (a few short lines written from the whole bill) and
   then "Stored excerpt of the bill:" (part of the bill's own words). Describe the bill from both. Where they differ,
   the excerpt decides.
   It sets what the bill does and whom it covers: a bill on state agencies is not a bill on "governments"; a bill
   titled "Enhanced Background Checks" is not a bill to check more sales unless its text says so. Keep it short: you
   may leave out exceptions, exemptions and minor details, but everything you say must be true, and you must not
   add a condition the bill does not have or narrow whom it covers in a way that changes its meaning.
   - **Never describe a bill only by its subject**, such as "a bill relating to firearms" or "a bill on guns". Say in
     a few words what it does: "a bill to raise the age to buy a rifle to 21". If neither the title nor the
     text says what the bill does, leave that bill out of the summary.
   - **Use the bill's own term when you cannot show what it means.** Say "undetectable guns" for a bill on an
     "undetectable firearm"; do not explain the term ("guns that metal detectors cannot find") unless the text shown
     defines it that way. An explanation the text does not show is a claim the evidence does not show, even when it
     is probably true.
   - **A bill with several parts:** name the parts about the topic and leave out the rest. (On gun policy, the federal
     background check system, NICS, is about guns.)
   - **Two bills in one part:** when a part cites more than one bill, every word of it must be true of each bill
     it cites. Bills on the same subject often differ in what they cover (one bans a kind of gun, the next only its
     parts; one covers every sale, the next only some). Read each bill's reading and excerpt before you group them.
     If they differ, give each bill its own part with its own words, or use words that are true of both.

5. **For a doesnt-fit person, end with one sentence saying why this evidence does not place them** (`"why": true`, no
   cites; it comes on top of the one to five sentences). Voters see it, so use everyday words. The person's `why it
   fits none` line gives the reason; turn that reason into plain words and add nothing to it. For example:
   - nearly everyone voted the same way: "Nearly every member voted yes, so that vote does not show where Lee stands."
   - a bill with several subjects: "Because the bill changed many election rules at once, the vote does not show Lee's
     view on ranked-choice voting."
   - direction only: "That shows Lee leans toward tighter limits, but not how far Lee would go."
   - votes against bills only: "These votes show what Lee opposed, not what Lee would do instead."
   - between two positions: "That fits more than one of the positions we compare, so we did not pick one."
   - a related question: "The bill is about a related question, not this one."
   A seated person never gets this sentence.

## Writing rules

1. Every part after the opening line carries at least one citation, and each cited finding supports that part.
2. Describe views and acts; never name a rung, a rung number or the ladder's wording.
3. Agree with the seat (`sides`: {{SIDES}}). For a seated person the summary supports the position they hold, and the
   record is not called mixed or two-sided. **If a finding could point to another position, on either side, say so**
   (Chris, 2026-12-23): name the act or statement with its cite, and say in the same sentence why it weighed less:
   "Lee also co-sponsored a bill to make a carry license easier to get, but we gave it less weight because it kept the
   license itself." The reason must be one the findings show. Do not name the other position. The opening line must
   stay true of the whole record: do not name one direction when a finding points the other way.
4. No inference from silence, party or office. No party names or colours.
5. Quantity words need support: "often", "consistently", "repeatedly" need at least three cited acts; "more than
   once" needs two. In the opening line, count every finding the summary cites.
6. Dates and offices as the evidence gives them; a statement made in another office or as a candidate says so.
7. Never write "he", "she", "his" or "her" outside a quotation: use the surname or "they". The lint refuses it.
8. Neutral tone: the words a news wire would use ("loosen", "tighten", "expand", "limit"), no adjectives of judgement.

Also: one sentence per entry (no sentence may hold a second sentence). A finding marked `act: yea` with
`against_bill: true` is a vote AGAINST the bill. A finding marked `gated:` shows no position on the topic, for the reason
it gives: nearly everyone voted the same way, or the bill covers several subjects. Never present a gated vote as
support for, or opposition to, its part on the topic ("voted for permitless carry"), and never count it toward the lean.
Leave it out when other findings cover the person; if it is all there is, describe the whole bill ("voted for a
public-safety bill that covered permitless carry, school safety and spending"). A gated vote on a bill the person
also sponsored may be cited beside the sponsorship, which is what shows the position.

Say what each finding's `act` says, bill by bill: "sponsored", "co-sponsored" or "authored" only of a bill with a
`sponsor` or `author` finding you cite in that part; "voted" only of a bill with a `yea` or `nay` finding you cite
there. "Co-sponsored and voted for bills to …" claims both acts of every bill that follows, so use it only when each
has both findings; otherwise split it ("co-sponsored and voted for a bill to A [1], and voted for a bill to B [2]").
The lint refuses a draft that gets this wrong.

Use only `cites` ids that appear in that person's findings below. When
the findings support only one sentence, write one sentence and no opening line (a doesnt-fit person still gets the
`why` sentence after it); do not pad. Otherwise the first
entry is the opening line.

## People

For a **seated** person the `seat` line says which side of the ladder they hold (`value`, and the sides above).
For a **doesnt-fit** person there is no seat: describe what the findings show, then give the `why` sentence. Findings marked `coder-cited` are the ones the coder relied on; you may cite any of the person's
findings.

{{PEOPLE}}

## Output

Write `{{OUT_FILE}}`: a JSON array with one object per person above, exactly this shape and nothing else.

```json
[
  {
    "politician_id": "<the person's id>",
    "topic_key": "{{TOPIC_KEY}}",
    "sentences": [
      { "text": "Opening line in plain words, no brackets.", "lead": true },
      { "parts": [
          { "text": "In the House, Lee voted to end the license requirement to carry a handgun,", "cites": ["<finding id>"] },
          { "text": "to honor carry licenses from more states", "cites": ["<finding id>"] },
          { "text": "and to allow license holders to carry on college campuses.", "cites": ["<finding id>"] }
      ] },
      { "text": "A sentence about one act, no brackets.", "cites": ["<finding id>", "<finding id>"] },
      { "text": "For a doesnt-fit person only: why this evidence does not place them.", "why": true }
    ]
  }
]
```

Reply with one line: the file path and the number of people written.
