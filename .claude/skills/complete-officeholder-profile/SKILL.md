---
name: complete-officeholder-profile
description: "Use after anyone is seated in an office (a turnover fix, an election wave, a QA bot 'wrong official' issue, an appointment), and whenever the Monday job-health line reports incomplete profiles. Fills in the photo, office contact details, office description and record links for new officeholders, and removes the office details the outgoing person no longer has. Triggers on: 'complete the profile', 'new officeholder', 'add someone', 'missing headshot', 'profile backlog', 'took office', 'officeholder-profiles'."
argument-hint: "names, or a state to work through (e.g. \"ca\")"
---

# /complete-officeholder-profile — run card

Seating someone gives them a name and a seat. This card does the rest of their profile page.

**Status: draft (2026-12-22), written from one run: Nicole Crosby, Martha Abraham and Antonio Martinez (San Diego City
Council) and Maria Elena Durazo (LA County). Change it when a step turns out wrong.**

## Order of work

1. **The seat first, the same day.** A wrong official is worse than a missing photo. The seating migration states
   `-- @profile-decision: follow-up — <names>` and ships without waiting for this card.
2. **The profile within a week.** The Monday job-health email counts anyone past 7 days.

## The worklist

```bash
npm run officeholder-profiles --prefix backend                              # last 60 days
npm run officeholder-profiles --prefix backend -- --state ca --since 2026-11-01
```

Read the last line: it prints how many people were examined. Work one body at a time, because one roster page usually
answers for all of its members.

## Steps, per body

1. **Duplicates.** Search `essentials.politicians` for the surname. The person may already be here as a candidate or in
   another office. Also read the `race_candidates` row for the race they won and check **who it links to**: Durazo's win
   was linked to Jasmeet Kaur Bains (`CA_0760`). Fix a wrong link before anything else.
2. **Contact details**, from the body's own site, never an aggregator: office phone, office email, their page. One
   `politician_contacts` row, `contact_type = 'office'`, `source` = the page and the date read. Offices with a street
   address on the site go in `essentials.addresses`. Leave a field NULL when the site does not publish it. 🔴 Never build
   an email address from a colleague's pattern. Party is not written.
3. **The outgoing person.** Their office phone, email and page now reach their successor. Delete those rows and record
   the old values in the migration header. Keep campaign and personal contacts. Check any other body they moved to.
4. **Photo.** Follow `docs/superpowers/specs/2026-08-28-knight-cities-program-design.md` § 7.1 (sources, licence, crop)
   and `ev-cto/knowledge/PHOTO-PERMISSIONS.md` (sources with terms, such as a required credit).
   - 🔴 **Open the image.** A roster can serve a logo where a portrait will go: San Diego served its sail logo, under
     alt text naming the member, for two of three newcomers. Alt text is not evidence of a face.
   - Write `.tmp-<body>-candidates.json`, render it with `scripts/render-headshot-contact-sheet.py`, publish the sheet
     privately and ask for **one batch approval**. Only then run `scripts/import-headshot-candidates.py` with the same
     `--json`. A sheet holds at most 40 faces.
   - Someone who moved offices may keep their photo. Offer the new official portrait on the sheet; do not swap it unasked
     (`--replace`).
5. **Office description.** The page looks up `essentials.position_descriptions` by title **and** `district_type`. If the
   profile shows none, one row there fixes every holder of that office: `Supervisor` existed for `LOCAL` and not
   `COUNTY`, so no county supervisor had one.
6. **Campaign finance.** List the committees in their name and pass them to the finance-link review. 🔴 Never link on a
   surname or a bare name match: that is how ten of Durazo's committees landed on Bains.
7. **Nothing published yet?** Add the person to `backend/data/officeholder-profiles/follow-up.json` with the reason and a
   recheck date about a month out. They leave the list until that day. This is not for "I ran out of time".

Contact, address and description rows are a migration (public data): `docs/agent-rules/migrations.md`. The photo import
writes its own rows.

## Done means

- `npm run officeholder-profiles` no longer lists them, or `follow-up.json` says why.
- You opened each profile on essentials.empowered.vote and saw the photo, the contact details and the description.
- `npm run check:headshot-column --prefix backend` names none of them.

Compass stances are a separate process (`/research-stances`), and are not part of this card. 🔴 But hand the person over:
a compass topic that is already finished never looks for newcomers by itself. Run `scripts/stage5/closing-check-all.ts`
(`season-topic-prep/STAGE5.md`, "A finished topic does not stay finished") and add everyone it names to
`.planning/todos/late-additions-NEXT.md`.
