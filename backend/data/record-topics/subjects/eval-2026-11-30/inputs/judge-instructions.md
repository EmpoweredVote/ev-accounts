# Judge instructions: can a Compass change be handled without re-reading bills?

Empowered Vote tags legislative items (federal, state, county and city bills, resolutions and council
items) with labels from a fixed vocabulary, once. Compass topics are policy questions that change each
season. A topic is linked to items by POINTING it at labels. The question for each case: when this topic
is added or changed, can its items be found by pointing at labels items already carry, or must items be
read again?

You get three vocabularies (B, C, D) and a list of cases. Judge each case under each vocabulary
independently. Do not prefer any vocabulary. Read each vocabulary's definitions as written.

## For each case

1. If kind is `substantive-rewrite`: decide `scope_moved`. true only if the rewrite changes WHICH ITEMS
   are about the topic (the subject area widened, narrowed, or moved), not merely what is asked about
   the same items. If false, set every verdict to `map` with no labels and stop.
2. For B, C and D, give a verdict:
   - `map`: nearly all of the topic's items carry one or more labels you can name, and those labels are
     mostly about this topic.
   - `map-broad`: nearly all of the topic's items carry labels you can name, but most items under those
     labels are about other things (for example only a whole category's Other box, or a very wide term).
   - `retag`: a substantial share of the topic's items would carry no label that singles them out (they
     would sit under 'no subject fits', or be spread across labels that also cover much unrelated
     material with no way to separate them).
   Name the labels you would point at (keys for B and C, exact terms for D). Pointing at an Other box
   is allowed: write it as `OTHER:<category title>`.
3. HOLD-OUT: any key listed in the case's `hold_out` does NOT exist in B or C for that case. Also ignore
   any mention of it inside other labels' 'NOT:' notes.
4. D (Congress terms) is used on federal bills only. If the topic is mainly about state, county, city or
   school-board items, judge D by whether Congress terms would plausibly describe those items at all.
5. Give a one-sentence reason for any verdict that is not `map`.

## Output

Write ONE JSON file (path given in your task) shaped:
{"<case id>": {"scope_moved": true|false|null, "B": {"verdict": "...", "labels": [...]},
  "C": {"verdict": "...", "labels": [...]}, "D": {"verdict": "...", "labels": [...]}, "reason": "..."}}
`scope_moved` is null for kinds other than substantive-rewrite. Every case id must appear exactly once.
