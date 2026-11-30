# Compass-change replay test: plan and pass marks (set before judging)

Written and committed before any judge saw the cases. The subject list under test
(`draft-subject-list-2026-11-30.json`, sha256 `a105338f…`) was committed earlier still, before the
cases were collected.

## Question

When a Compass topic is added, split or substantively rewritten, can the items it needs be found by
pointing the topic at labels items already carry, or must items be read again by a model?

## Designs compared

- **A. Topic tags (today).** Items carry Compass topic keys. Judged by rule, not by a judge: a new topic
  or a split needs items re-read; a rewrite needs items re-read when its scope moved.
- **B. Frozen topics.** The 56 bill topics of codebook v2 become fixed subjects, with one Other box per
  category. No new subjects.
- **C. Draft subject list.** B plus the 72 new subjects (128 in all).
- **D. Congress (CRS) terms.** The top 1,000 CRS legislative subject terms, the "vocabulary first"
  idea of spec §9a.

## Cases (73)

From `compass-history.json`, compiled from the repo by a separate agent that never saw the subject list:
23 past new topics (including the new half of the campaign-finance split), 34 past substantive rewrites
(counted per topic), and 16 candidate topics the repo documents. Excluded: 18 rewordings and 2
retirements (no cost under any design), the four judge-only topics (never applied to bills), the
"made live" duplicate, and `election-access` (no content).

**Hold-out.** For a past new topic, its own key is removed from B and C before judging, because the
list was built after that topic existed. Otherwise the test would ask whether a subject covers itself.

## Verdicts per case and design

- `map`: the topic's items can be gathered from labels items already carry; the labels are mostly about
  this topic.
- `map-broad`: they can be gathered, but the labels pulled in are mostly about other things.
- `retag`: some of the topic's items carry no label that singles them out, so items must be read again.

For a rewrite, the judge first decides whether the rewrite moved WHICH ITEMS the topic is about. If not,
every design is `map` by definition.

Two judges (Opus and Sonnet) judge independently. Where they differ, the more costly verdict counts
(`retag` > `map-broad` > `map`), and the disagreement is reported.

## Pass marks

- Design C passes if **at most 10%** of new-topic and candidate cases (39) are `retag`, and at most 10%
  of rewrite cases are `retag`.
- C is preferred over B only if it has **at least 5 fewer** `retag` cases than B over all 73.

## Already run before this plan was written (not pre-registered)

The 300-item sample re-coding (coverage and agreement) and the evidence-bill recall check were run
earlier the same day. Their results are reported as measured, without a pass mark set in advance.
