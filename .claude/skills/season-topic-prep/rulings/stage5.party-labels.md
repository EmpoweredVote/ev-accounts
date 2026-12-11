---
id: stage5.party-labels
title: Party labels never reach a reader; shown quotes bracket them out
question: How are party labels kept from readers?
kind: coding
section: stage-5-rulings
order: 17
scope:
  topics: all
roles:
  - coder
names_instruments: false
names_people: false
coder_line: 'No reader should get a party as a shortcut. A quote shown to voters or Stage 3 test voters replaces each party label with a bracketed neutral word from the fixed list, so the edit is visible. An evidence snippet is never edited: pick a stretch with no party label or drop it. The quote check fails a passage for a party only when the party is its point.'
coder_line_hash: b96431486a7053a7a47655ba2b65385ca0bc48a737ceeb0f5a1a32af332286c1
status: active
ruled:
  date: 2026-10-29
  by: Chris Andrews
  source: 2026-10-29, Chris Andrews, voting-rights federal-held batch (`.planning/research/s3-prep-voting-rights/stage5/write/federal-held/PREVIEW.md`). Replaces "Quotes that name a party are never shown" (2026-10-22), which failed every mention and never edited a quote. The same day, 7 draft-season snippets that tagged people with a party were deleted (backup in that folder, `party-snippets-backup.json`).
---
- **Ruling:** Empowered Vote is anti-partisan: no reader should get a party as a shortcut for whom to agree with. A
  party label is a party's name or colour used for people or places ("Republicans", "the GOP", "Democratic
  lawmakers", "R-Idaho", "(D-GA)", "red states"); "democratic process" is not one.
  1. A quote shown to voters or to Stage 3 test voters (own-words passages, blinded quotes) replaces each party label
     with a bracketed neutral word ("[some lawmakers]", "Sen. Jim Risch […] wrote"), so the edit is visible and the
     person's point is kept.
  2. An evidence snippet (the verifier's verbatim page text) is never edited: the builder picks a stretch with no
     party label, and drops the snippet when the page has none near the person.
  3. The quote check fails a passage for a party only when the party is its point (a call to back or oppose a
     party); a passage that only mentions one passes once the label is bracketed out.
  The bracket words are a fixed list, so no slanted word can be slipped in; it grows only by ruling: "[…]", "[some
  lawmakers]", "[some officials]", "[some voters]", "[some states]", "[others]". No note explains the brackets: the
  source link under every shown quote is where a reader sees the full words.
- **Built (CA_0337, applied 2026-10-29; PR #1219):** `own_words_passages.shown_text` holds the bracketed text and the
  public profile serves it; `passage` keeps the exact words. The quote checker writes `shown_text`; the writer
  stores it only when `bracketEditProblem` (`backend/src/lib/partyLabels.ts`) finds nothing changed but labels into
  listed words, and the check's `shown_sha256` covers it. `accumulateEvidence` skips a snippet with a label. One
  detector (`namesParty`) serves quotes, notes and snippets, and adds party-state tags ("R-Idaho", "(D-GA)",
  "D-N.Y.") and "Smith (R)"; the stance gate reads those tags and colours too. Stage 3 blinded quotes have no code
  path: whoever builds them brackets labels by hand with the same list.
- **Date and source:** 2026-10-29, Chris Andrews, voting-rights federal-held batch
  (`.planning/research/s3-prep-voting-rights/stage5/write/federal-held/PREVIEW.md`). Replaces "Quotes that name a
  party are never shown" (2026-10-22), which failed every mention and never edited a quote. The same day, 7 draft-season
  snippets that tagged people with a party were deleted (backup in that folder, `party-snippets-backup.json`).
- **Scope:** every topic.

