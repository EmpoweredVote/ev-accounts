---
id: stage5.position-summaries
title: Position summaries (three rulings, all topics)
question: What rules govern position summaries?
kind: coding
section: stage-5-rulings
order: 18
scope:
  topics: all
roles:
  - desk
names_instruments: true
names_people: false
status: active
ruled:
  date: 2026-11-22
  by: Chris Andrews
  source: 2026-11-22, Chris Andrews (`docs/superpowers/specs/2026-11-22-position-summaries-and-local-officials-design.md` §2, §5, §6; ruling 5 in conversation after sample batch `sample-01`).
---
- **Ruling 1, our own words with numbered citations:** everyone with saved evidence on a topic gets a short summary
  written in our own words, as part of the placement process: "everyone should get a summary as part of our placement
  process". Every sentence ends in numbered citations, and the tool builds the reference list from the findings' own
  URLs. A summary needs a passing check on its exact text (sha256) before it is written.
- **Ruling 2, no direction marker, no compass effect:** no label, badge or half-filled spoke shows a direction; the
  summary's words carry it: "We haven't built a way to show a direction and I don't think we want to right now."
  A person with no rung keeps an empty spoke, and a summary never counts in a voter's match.
  - **Amended 2026-12-22 (Chris Andrews):** a blank with evidence says "what evidence we have and that it fits no rung
    or is a direction only or something like that and give a brief explanation and sources". So a `doesnt-fit` summary
    ends with one plain sentence on why the evidence does not place the person. A blank with no evidence only says we
    looked. Before this the writer was told not to explain a missing position.
- **Ruling 3, a second opinion until the runner retires it:** no blind check and no human review ("No time to do a
  blind check"). Instead every summary the Claude check passes is also checked by one GPT and one Gemini model
  through OpenCode, and any failed sentence holds the summary. The runner retires the second opinion: "Just until we
  feel confident with the level of quality and accuracy we're getting." The batch's agreement rate is how the runner
  judges that.
  - **Amended 2026-12-01:** the GPT and Gemini checks are replaced by a second Claude check. The runner: "do two
    claude checks instead". Every summary needs two independent Claude checks on its exact text, both passing; any
    failed sentence still holds it. The batch prints how often the two Claude checks agree.
- **Ruling 4, one sentence is enough:** a summary is one to five sentences (the lint floor was two). The runner said
  one piece of evidence is often enough, so a person with one supported finding gets a one-sentence summary rather
  than none.
- **Ruling 5, a summary of the person, not a list of bills:** after reading the first 20 samples the runner said each
  sentence "feels like a summary sentence of a single bill. And it should feel like a summary of the person's stance
  on that topic." So a summary opens, when the findings support one, with a line in **plain direction** (the
  runner's choice over naming the compass position, which would put rung wording back in): no marker, resting on
  every finding the summary cites. Acts follow grouped by what they do, each part with its own markers ("he voted to
  end the license requirement [1, 2] and to honor more licenses [3]"). Bill numbers stay out of the text and live in
  the references. A vote is described as a vote, never as a law, unless a finding shows the bill became law.
- **Date and source:** 2026-11-22, Chris Andrews
  (`docs/superpowers/specs/2026-11-22-position-summaries-and-local-officials-design.md` §2, §5, §6; ruling 5 in
  conversation after sample batch `sample-01`).
- **Scope:** every topic; gun-policy is first. The recipe is STAGE5.md section 7b.
- **Contrast:** the Stage 5 coder and its blind check are unchanged; a summary describes, it never seats.
- **Ruling 6, the opening line says which way they lean, or that the record is mixed:** after sample batch
  `sample-02` (19 of 36 passed; 4 of Claude's 9 fails were opening lines that overstated the record) the runner
  asked that a citizen could "understand quickly how that person would feel about gun policy based on the evidence
  that we have". So every summary of two or more sentences opens with that line (the lint now refuses one without
  it). It names a lean only when the findings that show a position point that way, never counting a gated vote; a
  record that runs both ways is called mixed, with both sides named. A summary does not explain why someone has no
  compass position ("I think that will probably get more confusing"). On bills: "voted for a bill to raise
  penalties" is right whether or not it became law, and needs no note that it did not; only "which raised penalties"
  claims a law. Each bill is described exactly as its finding's title and text show.
- **Date and source:** 2026-11-22, Chris Andrews, in conversation after `sample-02`.
- **Amended the same day after `sample-03`** (Claude passed 20 of 36; 8 of its fails came from two rules written
  too strictly): (a) a doesnt-fit person is not always mixed; whether a record is mixed depends on its findings, not
  the seat. (b) The opening line may sum up in general words ("if it's still accurate that he did vote to loosen
  limits on guns in both chambers, then we should keep that line"); a finding that shows no direction does not block
  it. (c) A bill is never described only by its subject ("We should never say relating to firearms without giving a
  little bit more detail"): say what it does from its text, or leave it out. The writer and checker now see each
  cited bill's stored text, capped, as the coder did. (d) Of a bill with several parts, name the parts about guns;
  the background check system (NICS) counts.
- **Ruling 7, a short bill description may leave things out, if what it says is true:** after `sample-04` (Claude
  passed 21 of 36), 4 fails were descriptions that were true but left out exceptions or other groups the bill also
  covers ("a background check before any firearm sale", when the bill exempts sales to buy-back programs). The runner
  chose "Yes, if still true". A description still fails when it says something the text does not, adds a condition,
  or narrows whom the bill covers in a way that changes its meaning ("government lists" for a bill that bars lists
  kept by anyone).
- **Date and source:** 2026-11-22, Chris Andrews, in conversation after `sample-04`.
- **Ruling 8, readings settled from two answer keys:** the checker gave different verdicts on the same text, so the
  runner was shown every disputed claim with its finding and bill text, twice: 21 claims from `sample-04` and 11 kinds
  of fail from a Nevada trial. Claude proposed a reading for each and the runner accepted them ("Labels are fine";
  "Readings are fine"). The ones that change how a rule is read:
  - **A gated vote beside a sponsorship.** "Co-sponsored and voted for a bill to …" is fine when the vote is gated and
    the sponsorship of the same bill is cited with it: the sponsorship shows the position. A gated vote cited alone is
    still never described by the bill's gun part.
  - **"Sponsored" and "voted" are claims.** "Co-sponsored and voted for bills to …" says both of every bill that
    follows; a bill with only one of the two findings makes it a fail. The lint now refuses the clear cases.
  - **A technical limit on the kind of gun may be left out.** "Semiautomatic rifles" for a bill on semiautomatic
    centerfire rifles, or a rifle described without its caliber limit, is a detail left out under Ruling 7. Who the
    bill covers, what it does, and when or where it applies must still match.
  - **A plain name is not a new fact.** "Concealed-carry permit" for "a permit" under the concealed firearm permit
    section is the everyday name of the same thing.
  - **A claim the evidence does not show is held, even when it is probably true.** The checker uses no outside
    knowledge. The evidence for what a bill does is its stored excerpt and the bill reading's subject lines
    (`subjects.json`), which writer and checker both see; where they differ, the excerpt decides.
  - **Still real errors:** a condition the bill does not have ("during an emergency" when the text adds "or at any
    other time"); a different act ("funding their own" for "accepting a grant"); a bill said to set standards it
    only requires others to meet; a qualifier dropped from a person's own words; an added word of size or degree
    ("large").
  - **Amended 2026-12-01 (voting rights, Utah answer key): a requirement stated bigger than the text is a real error.**
    "Requires ID numbers on mail ballot envelopes" for a bill that asks for "the last four digits" of an ID is a fail:
    how much a voter must give is part of what the bill does. Runner: "Yes, an error". Say "the last four digits of
    an ID number". Leaving out an alternative (a photocopy for a voter with no state ID) is still fine under Ruling 7.
  - **Amended 2026-12-01: what a bill does needs the bill text.** A bill described only from a finding's note, with no
    bill text stored, is a real error, even when the note is probably right. Runner: "No, needs bill text". Cite a
    bill whose text is stored, or say only how the person voted or what they said.
  - **Amended 2026-12-01 (gun policy, Oregon batch `or-01`): explaining a legal term the text does not define is a
    real error.** OR HB 2005 (2023) bans an "undetectable firearm"; "a bill to ban guns that metal detectors cannot
    find" adds a definition the stored text does not show. The checks split on it (10 disagreements and 3 fails of
    78), and 24 of 78 drafts used the phrase, because the writer template gave it as its example. Runner: "Error,
    rewrite 12". Say "undetectable guns". The writer template's example and rule now say so. This is not the
    plain-name reading: a plain name says the same thing in everyday words; an explanation adds what the thing is.
- **Date and source:** 2026-11-22, Chris Andrews, in conversation, on the answer keys in
  `.planning/research/s3-prep-gun-policy/stage5/summaries/consistency-test/key/` and `…/trial-nv/key.html`.
- **Ruling 9, a doesn't-fit summary gets its own blank rows:** the summary design assumed Stage 5 gives every
  `doesnt-fit` person a `value = 0` answer and a `politician_context` row. It does not: in Season 3 gun-policy, 72 of
  828 had them on 2026-12-01 (each made when a review row for a person with an older answer was approved); 756 had
  neither, so their checked summaries had nowhere to go. The summary write now creates both rows for such a person,
  with the summary and its `summary_sha256`, when the database records the same `doesnt-fit` outcome for the season
  and the person has no answer for the topic in any season. A person with an older answer still goes through the
  review queue, and a seated person with no row is still refused: a summary never creates a seat. Runner: "Yes, plan
  that fix".
- **Date and source:** 2026-12-01, Chris Andrews, in conversation after round 5 (`sample-04`), when 6 of its 29
  passed summaries were refused for having no context row.
- **Ruling 10, more than one rewrite, with a good reason:** "we can have more than one rewrite, we just need a good
  reason for it". A second or later rewrite is allowed when the reason is written down: what was wrong, and what
  changed. A new try with no change of cause is not a reason. Both checks still run on the new text, and the bar
  does not move. Before this a person had one rewrite.
- **Date and source:** 2026-12-22, Chris Andrews, in conversation, after ranked-choice batch `rcv-bills-01`, where a
  script read the "V" in "Sam C. Mims, V" as the surname and a near-unanimous reason was given to the one No voter.
- **Ruling 11, a placed person's summary names the evidence for another rung:** 2026-12-23, Chris Andrews, approving
  three governors on the asylum topic: "make sure we indicate the evidence that might push them to another rung (like
  DeSantis) as part of the summary." So a seated person's summary names the act or statement that could point to
  another position, on either side, with its citation, and says in the same sentence why it weighed less. No rung is
  named. It replaces "nothing may point to the other side" (rule 3 of the writer and checker templates). A mention
  with no reason, or with a reason the findings do not show, still fails; the opening line stays true of the whole
  record; a seated record is not called mixed. Tested 2026-12-23 on 14 summaries, two checks each: the one good
  summary passed, and all five bad ones about direction failed (no reason, a false reason, a one-sided opening line,
  a seated record called mixed, a flipped side). A later opposite vote named in the same sentence was accepted as the
  reason, which is right.
