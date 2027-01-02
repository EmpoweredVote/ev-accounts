# research-stances — STEP 0.6 detail: record leads from tagged items

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it only if you run STEP 0.6.
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

## STEP 0.6 — Record leads from tagged items (required for local and school officials; optional for the rest)

🔴 **Local and school officials (2026-12-26):** do this step, and look in the minutes, memoranda and packets we already
hold, before any web search. The commands and their traps are in
`../../season-topic-prep/SOURCE-STORE.md` § "Local votes and documents" and the next section, `npm run council`. Note in the run which places we hold.

Once `essentials.bill_subject_tags` exists (design §9b of `docs/superpowers/specs/2026-11-29-record-topic-tags-design.md`),
list the person's voted and sponsored items that carry a subject the topic points at:

```bash
cd backend && npx tsx scripts/record-topics/candidate-record-items.ts --politician <uuid> --topic <topic_key> \
  --season open --out /tmp/<slug>-<topic>-candidates.json      # add --widen only when this finds too few
```

- 🔴 **A candidate is a LEAD, never evidence.** A tag says what an item is about, not what the person thinks.
  Open the item, read what it does, and cite it under the EVIDENCE CONTRACT below like any other record. A cached
  verdict on a candidate (`[v2: speaks]`) is someone's earlier judgement of the item, not a source either.
- **Each candidate carries the level of the ITEM.** A person's record can span levels: a former member of Congress
  in a state seat carries their House votes on the same politician row. Use the item's level, and its date,
  to decide whether it is the record you are researching.
- Federal items are left out until federal items carry subjects (the run says so). Use the existing federal sources.
- To save a judgement for the next researcher (shared by everyone who voted on the item, per topic version):
  `scripts/record-topics/save-question-links.ts --in <verdicts.json> --apply`.
