---
date: 2027-01-02
topic: school-vouchers
stage: '5'
what_happened: The page saver stopped on one row of a hand-opened list that named no person, and saved none of the other rows. Nobody read the log, so 73 pages stayed without a saved copy until the closing check.
suggested_change: 'Read the last line and the exit code of every `page save --manifest` run, and run `page check` for the topic in the same step. The command should list all bad rows at once, before it saves anything, and say plainly that nothing was saved.'
---
