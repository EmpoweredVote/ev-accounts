---
date: 2027-01-02
topic: campaign-finance
stage: '5'
unit: explanation-readers
what_happened: The 26 explanations whose readers had seen a shortened bill were read once more with the whole text. 25 passed. One failed, its closing line said that two acts were "about setting limits", but one of the two bills only gives the legislature the power to regulate campaign money and never names a limit. The first readers could not see that, because the bill was cut. Four bills were still shortened after the first repair, two by the 6,000-character limit in summary-inputs.ts ("[cut at 6000 of N characters]") and two because the store holds only a part of the text.
suggested_change: Before readers run, search the finished prompt for both marks, "[cut]" and "[cut at", and compare the last words of each bill with the end of the stored text; print the whole text for a bill that is shortened. In a closing line that counts acts together, check each act by itself against its own bill.
seen_in:
  - 2027-01-02-campaign-finance-5-5
---
