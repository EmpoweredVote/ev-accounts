---
date: 2026-12-28
topic: education-library-books
stage: '5'
what_happened: 'The network dropped for some minutes while pages were being opened: 1,773 addresses came back "not readable", the save ended with exit 0, and 500 people looked as if nothing had been found.'
suggested_change: '`npm run page -- save` now ends with exit 3 and says NOT A RESULT when more than half of 20 or more addresses give no answer. A script that calls it must stop on that code and ask again. Before you call a batch "nothing found", look at the count of people with a passage: zero in a batch of hundreds is a broken run.'
seen_in:
  - 2026-12-28-education-library-books-5
---
