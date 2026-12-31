---
date: 2026-12-31
topic: late-additions
stage: '5'
what_happened: A video page was put on the list of leads that need a voice step, because the text saved from the page held no spoken words. The saved HTML held the site's own transcript of the video, whole. Separately, a text check failed a sound sentence because the prompt had cut the bill text before the part the sentence rests on, and the failed check used up the tokens for a second one.
suggested_change: Before a video is called unheard, search the saved HTML for a transcript or captions field. In a text check, print the part of the bill that the sentence rests on, or mark the text as cut and do not let the checker fail a sentence for it. Estimate a call at its text plus about 7,000 tokens.
seen_in:
  - 2026-12-31-late-additions-5
---
