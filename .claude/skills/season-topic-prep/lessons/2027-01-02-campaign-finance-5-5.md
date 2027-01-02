---
date: 2027-01-02
topic: campaign-finance
stage: '5'
unit: explanation-readers
what_happened: The script that packs several texts into one reader prompt shortens a long bill text after the marker 'Stored excerpt of the bill:'. When a bill had no such marker, the search for it gave -1, so every long bill without the marker was cut at about 377 characters, often in the middle of the title. Readers still passed the texts from the findings, but 26 written texts of 61 people had been judged on a cut bill.
suggested_change: Shorten a text only when the marker is really there; else print it in full. Before a fan-out, look at the bill texts in one finished prompt and count the '[cut]' marks in it. A closing line that says what a law does NOT do can only be judged on the whole text.
seen_in:
  - 2027-01-02-campaign-finance-5-4
---
