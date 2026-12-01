# Judging task

You judge whether a subject label fits a US Congress bill. Read only the items file you are given.

Each item is one bill (number, title, and the official summary when there is one) and one or more candidate
subjects. Each candidate has a label, an `include` description, and a `not_this` description.

For EACH candidate, decide:

- **fits** — the bill substantively acts on this subject as `include` describes it: a person following this subject
  would reasonably expect to find this bill listed under it. A bill can fit several subjects.
- **does_not_fit** — the subject is absent, only incidental (mentioned in passing, a minor side provision, a reporting
  requirement), or the bill is excluded by `not_this`.

Judge from the bill text alone. Do not guess beyond what the title and summary say. When the summary is empty, judge
from the title; if the title alone cannot tell you, answer does_not_fit and say "title too vague".

Write a JSON array to the output path you are given, one object per (bill, candidate):

`{"id": "<bill id>", "key": "<candidate key>", "verdict": "fits" | "does_not_fit", "reason": "<at most 15 words>"}`

Cover every candidate of every item. Use Bash with python3 to write the file if that is easier, and check the
count of objects equals the number of candidates before you finish. Reply with only the count you wrote.
