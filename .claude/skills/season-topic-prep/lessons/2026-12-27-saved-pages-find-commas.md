---
date: 2026-12-27
topic: all
stage: '5'
unit: saved-pages
what_happened: 'saved_pages.py find split the people of pages.tsv on spaces, but the scan writes commas. Every page listed for more than one person was hidden: 107,048 of 158,957 person-and-page pairs, for 11,249 people. The tests only ever planted a page with one person.'
suggested_change: Fixed in the tool, with a test that lists two people. Run find again for everybody a topic holds as nothing found on a look done before 2026-12-27. In STAGE5 section 3.
seen_in: []
---
