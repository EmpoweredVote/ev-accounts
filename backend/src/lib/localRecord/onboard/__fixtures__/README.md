# OnBoard feed fixtures

Verbatim downloads of the City of Bloomington OnBoard JSON feeds (public city data).
Fetched 2026-11-26.

- `legislation-2026.json`: https://bloomington.in.gov/onboard/committees/1/legislation?year=2026;format=json (54 items)
- `meetings-2026.json`: https://bloomington.in.gov/onboard/committees/1/meetings?year=2026;format=json
- `minutes/*.txt` (2026-10-07, 2021-05-05, 2021-04-07, 2021-05-19, 2022-05-04): approved Common Council minutes
  (public city records, OnBoard meeting files) as layout text, copied verbatim from the local inventory's
  `store-staging/minutes/` folder (`.planning/research/local-inventory/bloomington-in/`).
- `minutes/2026-10-07.pdf`: the clerk's Memorandum for the 2026-10-07 Special Session ("2026.10.07.SS.Memo.pdf",
  OnBoard meeting file 17565, https://bloomington.in.gov/onboard/meetingFiles/17565/download), verbatim, 101,711 bytes.
  It is a Memorandum, not formal Minutes; `2026-10-07.txt` is the layout text of the same document. The test
  checks that parsing the PDF gives the same result as parsing the text.
- `minutes/2023-04-19-page3.runs.json`: the positioned text runs (`extractPdfItems`) of page 3 of the 2023-04-19 Regular
  Session minutes (OnBoard meeting file 12969, https://bloomington.in.gov/onboard/meetingFiles/12969/download),
  verbatim. The margin heading "Vote to adopt" starts 2.8 character widths after the body text ends.
- `minutes/2026-03-25.txt`: the 2026-03-25 Regular Session Minutes ("2026.03.25.RS.mins.revised.signed.pdf", OnBoard
  meeting file 17469, https://bloomington.in.gov/onboard/meetingFiles/17469/download, fetched 2026-11-28), as layout text
  made with the project's `minutesTextFromPdf`, kept to PDF pages 3-5 only: the motion that opens Ord 2026-06 (page 3)
  and "Reasonable Condition #5: This Reasonable Condition 05 is sponsored by Councilmember Zulich." (pages 4-5), a
  condition heading printed with no "Synopsis". The pages hold no Zoom details; nothing is changed.
- `minutes/2026-12-16-memorandum.txt`: the clerk's Memorandum for the 2026-12-16 Regular Session (OnBoard meeting file
  17935, https://bloomington.in.gov/onboard/meetingFiles/17935/download, fetched 2026-12-29), whole, as layout text made
  with the project's `minutesTextFromPdf`. Its agenda numbers are printed straight against the headings
  ("7.3.Ordinance 2026-40").
- `packets/*.txt`: City of Bloomington Common Council meeting packets (public city records, OnBoard meeting files
  `https://bloomington.in.gov/onboard/meetingFiles/<id>/download`, fetched 2026-11-28), as layout text made with the
  project's own `extractPdfItems` + `layoutLines` (what `minutesTextFromPdf` gives), kept to the listed PDF pages only. The
  Zoom link password and passcode on agenda pages are replaced with `[redacted]`; nothing else is changed.
  - `17393.txt`: 2026-09-02 Packet Addendum 1, pages 9-10: Ord 2026-18 Amendment 01 form ("Submitted By: CM Asare").
  - `17550.txt`: 2026-10-07 Budget Packet, pages 10-11: amendment summary table, App Ord 2026-02 Amendment 01 form
    ("Submitted by: Cms. Stosberg, Piedmont-Smith, & Asare").
  - `17585.txt`: 2026-10-14 Addendum 1, pages 31-32: Ord 2026-22 Amendment 01 form ("Ordinance #: 2026-22").
  - `17595.txt`: 2026-10-14 Packet Addendum 2, pages 7-8: Ord 2026-21 Amendment 01 form ("Submitted by: CM. Stosberg").
  - `17675.txt`: 2026-10-26 Packet Addendum 1, pages 1-2: Res 2026-23 Amendment 01 form ("Legislation:" / "Sponsor:").
  - `17461.txt`: 2026-09-16 Packet Addendum 2, pages 1-2: Ord 2026-20 form "Amendment #: Am. 05".
  - `16568.txt`: 2026-03-25 Agenda Packet, pages 159-161: the Ord 2026-06 reasonable-condition table (one-line header).
  - `16568-rc05.txt`: the same packet, pages 170-171: the RC 05 form, "This Reasonable Condition 05 is sponsored by
    Councilmember Zulich."
  - `16726.txt`: 2026-04-22 Packet Addendum, pages 53-56: the Ord 2026-06 table with a split header, names wrapped under
    "CM", "Rosenbarg"/"er", and withdrawn rows.
  - `17788.txt`: 2026-11-18 Packet, pages 1-2: the agenda's "Council Sponsor:" lines.
  - `16029.txt`: 2025-12-17 post-meeting packet (2025 meetings feed), pages 3-4: the nested form "Am. 01 to Am. 03".
  - `16451.txt`: 2026-03-04 Packet Addendum Cover, page 1 (its only page): a cover with no sponsor.
  - `17445.txt`: 2026-09-16 Packet, pages 1-2: agenda with "Council Sponsor: N/A - Budget-related per B.M.C. 2.04.270".
  - `8156.txt`: 2021-01-13 packet, pages 4-5: Res 21-01 Amendments 01 and 02 forms, the older wording with a two-digit
    year ("Resolution #: 21-01" / "Amendment #: Am 01" / "Submitted By: Cm. Smith & Cm. Rollo").
  - `9702.txt`: 2022-01-19 packet, page 64: Res 22-02 Amendment 01 form ("Resolution #: 22-02" / "Submitted By: Cm. Flaherty").
  - `10926.txt`: 2022-10-12 packet, page 2: App Ord 22-01 Amendment 01 form, its label wrapped as "Appropriation" over
    "Ordinance #: 22-01" ("Submitted By: Cm. Sgambelluri").
  - `15924.txt`: 2025-12-03 Packet, page 31: Ord 2025-44 Amendment 01 form whose lines start with the Symbol-font
    bullet U+F0B7 ("Submitted by: Councilmember Asare").
  - `13311.txt`: 2024-04-10 packet addendum (whole file): three Amendment 01 forms by Cm. Piedmont-Smith, each with
    its own "Ordinance #:" line (2024-04, 2024-05, 2024-06), plus Ord 2024-04 Amendments 02 and 03.
- `headings/*.txt`: short excerpts of City of Bloomington Common Council records (public city records, OnBoard meeting
  files `https://bloomington.in.gov/onboard/meetingFiles/<id>/download`, fetched 2026-11-28 into the local inventory's
  `packets-run-1/cache`), as layout text made with the project's own `minutesTextFromPdf` from the whole PDF, then cut to
  the listed lines of that text. Nothing inside the kept lines is changed.
  - `minutes-2021-02-03.txt`: 2021-02-03 Regular Session minutes (meeting file 9554), lines 286-306: the two-column
    margin heading of Ord 21-05, ending in its time stamp "[8:33pm]", a page footer and the "(cont'd)" heading.
  - `minutes-2025-11-05.txt`: 2025-11-05 Regular Session minutes (meeting file 16476), lines 72-92: numbered headings
    "6.1. Ordinance 2025-41", "6.2. Ordinance 2025-45" and "7.1. Ordinance 2025-42", each with its title on the next
    lines and then the motion.
  - `packet-2026-11-18.txt`: 2026-11-18 Regular Session packet (meeting file 17788), lines 19-28: the agenda's
    "6. Legislation for First Readings" block, items A (Ord 2026-38) and B (Ord 2026-39) with their sponsor lines. The
    Zoom link, password and passcode lines below them are not included.
