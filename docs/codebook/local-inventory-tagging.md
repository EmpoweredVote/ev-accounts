# Local inventory tagging codebook — version 1.7

🔴 **Forbidden to Stage 2 drafters.** The worked cases below name real instruments, votes and members. Put this
file on every Stage 2 drafter's `--forbid` list, with the `local-inventory/` research folder.

This file has two parts. **Part A** is pasted into briefs. **Part B** is for the orchestrator and is never pasted
into a reader brief.

# Part A — Rules and worked cases (pasted into reader and collector briefs)

## 1. Purpose

You tag council items by subject. You only COUNT and TAG. Do NOT judge anyone's stance, rate, rank or place
anyone on any scale. A tag says what an item is about. It never says what a member thinks.

No party names in any output.

## 2. The order of work

1. **Subject first.** Write it from the item before you look at the topic list, so the list cannot hide an
   issue it lacks.
2. **Topic second.** Choose the one key whose question the subject answers, or `none`.
3. **Note third.** `""`, or one short sentence.
4. **`item_kind` last, and only from the full text.** Set it only when the topic is not `none` **and** the item
   is a `record`: its full ordinance, resolution or motion text was fetched, saved and read. A title or a summary
   never sets an `item_kind`. A lead carries none.

## 3. The tagging rules


1. **subject** — write this FIRST, in plain words, 12 or fewer, from the title and summary (and the full text when present):
   what the item sets up, funds, requires, limits, ends or bans. Routine items get `"routine: <kind>"`, with
   the SAME wording for the same kind every time, so they group (e.g. "routine: street assessment",
   "routine: grant acceptance", "routine: board appointment", "routine: contract award", "routine: budget
   amendment", "routine: sound level variance", "routine: license matter", "routine: property transaction").
2. **topic_key** — choose SECOND. The one key in `topic-questions.md` whose QUESTION the subject answers, else
   `"none"`. Do not stretch. Tag by what the instrument does, not by the department that brought it:
   - a police equipment purchase is not `public-safety-approach` unless it changes how the city polices;
   - a street repair, a sewer project or a road assessment is `none`, not `transportation-priorities`;
     use that key only when the item sets where transportation money or priority goes (transit, bike,
     pedestrian, road expansion as a policy choice);
   - a rule about how a street may be USED (closing it to cars, parking rules) is `none`;
   - a grant acceptance is `none` unless the instrument's own text sets up a programme or a rule on a topic;
   - an ordinance annexing territory to the city, or a resolution adopting or updating an annexation's fiscal
     plan, is `growth-and-development`: annexing land is a direct answer to how the city manages growth;
   - creating, merging, restructuring or renaming a board or commission changes how a body is run: `none`, with
     the adjacent key in the note. It is on a topic only when the instrument itself changes a rule the topic asks
     about (for example, it adds a protected class);
   - tag by what the text changes, not by what its title calls it. A zoning-code ordinance titled "corrections" or
     "technical" that changes what housing may be built, where or at what size is `residential-zoning`; only a
     text with no operative change (renumbering, typos, cross-references) is `none`. Its other edge: a change
     that only alters how relief or an approval is granted (what staff may approve by minor modification, who
     hears a variance, notice or filing steps) changes procedure, not what may be built: `none`, adjacent
     `residential-zoning`;
   - a rule on who may receive a business permit, licence or incentive that the city controls is
     `economic-development`, including a licence the city requires of one trade (worked case 6.25);
   - creating, enlarging or removing a conservation district or a historic district over a residential area
     decides neighbourhood character: `residential-zoning`;
   - removing or correcting parcels in an economic development or tax-increment area, with no change to what the
     area funds or which projects it supports, is administrative: `none`, adjacent `economic-development`. There
     is no size test: the test is what the instrument does. Creating or enlarging such an area, approving its
     plan, or pledging its revenue to a project is `economic-development`. If a removal's own text says it is done
     to end or redirect an incentive, tag it by that;
   - a zoning-code change whose stated purpose or operative mechanism is affordability (affordable-housing
     incentives, bonuses in exchange for affordable units, payment in lieu) is `housing`. `residential-zoning` is
     for what may be built where, and at what density or form, with no affordability mechanism. When both keys
     fit one text, an affordability mechanism decides: `housing`. A mechanism is something that makes or keeps
     units affordable: an incentive or bonus tied to affordable units, a subsidy, a payment in lieu, an
     affordability requirement. A text that only permits a kind of building or use, even one that is usually
     cheaper to live in, is `residential-zoning`;
   - a rezoning of one site is `residential-zoning` when either its current or its proposed zoning is residential:
     taking land out of residential zoning (a neighbourhood district or a manufactured-home park rezoned to
     industry or offices) decides neighbourhood character as much as adding housing does. A rezoning between two
     non-residential districts is `none`, adjacent `growth-and-development` (worked case 6.26);
   - a statement for or against a project because of its effect on the environment is `local-environment`;
   - when unsure, `"none"` and say which key is adjacent in the note.
3. **note** — "" or one short sentence (the adjacent key, or why it is a weak fit).

**A procedural vote takes its item's topic.** A motion to introduce, read by title, refer, send to second reading,
postpone, continue or table an ordinance or resolution is tagged with the topic of that ordinance or resolution.
Subject first: say what the motion was and what the item does, for example "motion to postpone: rezones 12 acres
to planned unit development". This holds whether the motion passed or failed. If the item is on no topic, the
procedural vote is `none`. Its `item_kind` is `step` (section 4).

**A meeting motion that names one item takes that item's topic.** A motion to suspend the rules, allow a
presentation, limit or extend debate, call the question, discuss, or move one named item on the agenda takes that
item's topic, as a `step`, like a procedural vote. A motion about the meeting as a whole (agenda order for several
items, general public comment, recess, adjourn) is `none`.

**An amendment or condition takes its parent's topic.** An amendment or condition to an item on a topic keeps
that item's topic, read or unread. This holds for a condition on one rezoning (phasing, street design, setbacks):
it is part of what the council decided about that development. Two exceptions, both judged from its own text once
read: a text that only corrects a name, a title or a number is `none`; a text that acts on another topic takes
that topic. Its kind is the kind its own text earns (usually `project` for a condition on one site).

**An amendment whose text was not read is a lead.** It takes its parent's topic, with `text not read: <reason>` in
`notes`, and no kind. It is never tagged `none` for lack of its text.

## 4. `item_kind`

Judge from what the item's full text does, never from its title or its tally. Each kind has a consequence for
how a vote on it counts later (LR2). The kind decides **how** a vote counts, not **whether** the item is in the
inventory.

| Kind | What the item does | How a vote on it counts (LR2) |
|---|---|---|
| `policy` | Sets or changes a general rule, a programme or a funding commitment on the subject. | One vote is a record. |
| `project` | Acts on one site, one deal or one applicant (one rezoning, one company's subsidy, one building's financing). | Counts only inside a pattern (LR3): one member's votes across `project` items on one topic, at least 5 votes cast. A pattern shows a side only. |
| `step` | A procedural step (sets a hearing, a preliminary approval, an annexation's fiscal plan, a direction to draft), or a procedural vote on an item: a motion to introduce, read by title, refer, send to second reading, postpone, continue or table it, or a meeting motion that names it (section 3), passed or failed. | Never counts. A study directive is not a chair. |
| `statement` | Expresses a view or asks another body to act; this council holds no lever. | Own words for its sponsors and co-sponsors only (LR5). For a member who only voted, the Yes or No shows a side. |

- An item that does two of these takes the kind of its operative part: the part that changes what the city does.
  Quote that part as the `deciding_quote`.
- A procedural vote is `step` whatever kind the item it moves would be: a motion to postpone a `policy` ordinance
  is `step`. Its topic comes from the item's text, and its kind is set once that text is read. The vote on the
  item itself takes the item's own kind.
- A `statement` record lists its sponsors and co-sponsors as printed. If none can be found, the note says
  `sponsors not found: <reason>`.

## 5. Entries, consent items and the budget

**Every motion with a tally is its own entry.** Every motion with a recorded roll call or a printed tally gets its
own entry, procedural motions included, and is tagged by section 3. A voice vote with no tally and no named votes
is not an entry: say it in the notes of the item it belongs to. A motion's entry takes the id of its item with a
suffix naming the motion, for example `…:Ord 2026-34 (motion to introduce)` or `…:Ord 2026-34 (motion to
continue)`. Its `title` says what the motion was and what the item is. An entry that already had an id keeps it;
only a newly added motion entry takes a suffix.

**Consent items are leads (LR4).** An item adopted on a consent agenda or en bloc is tagged like any other item:
subject, topic, note. Its `status` is always `lead`. It never becomes a record and never carries an `item_kind`,
even with a recorded roll call, because a consent vote never counts. An item **pulled off** the consent agenda
and voted on separately is its own action item, and is tagged as one.

**The annual budget (LR6).** The vote to adopt the city's annual budget is tagged `none`, with the subject worded
exactly `annual budget adoption`, in every city. No `item_kind`. The budget spans every topic, so one vote on it
shows nothing about any one of them. The same holds for every annual budget the council adopts or reviews as a
whole: a utility's, a transit corporation's or another agency's. Its subject is `annual budget adoption: <body>`
(for example `annual budget adoption: transit corporation`), its topic `none`, with the adjacent key in the note.
What a council chooses to fund is a lever, but a whole budget is too broad to say which choice a member backed. A
separate vote on one funding choice does count. These are tagged under their own topic, by rule 2, when they have
their own vote:

- a budget amendment with its own vote, by what the amendment funds or cuts (a motion to add money to expand bus
  routes is `transportation-priorities`; a routine transfer stays `routine: budget amendment`, `none`);
- a standalone spending ordinance, by what it funds;
- the tax-rate or levy ordinance: `taxes`.

A member's own words explaining a budget vote stay usable as own words on the topic they speak to. That is a
matter for later stages, not for this tag.

**Plan commission votes (LR9).** A council member's vote on the plan commission is not a council item and is not
collected as one. If the feed lists it, record it as a lead with subject `plan commission vote`.

## 6. Worked cases

Each case is ruled once. The tag shown is the tag on a `record` unless the case says the item is a lead. Each
case names the item by its inventory id.

### 6.1 The annual budget

- **Item:** Saint Paul, `place:2758000:2025-12-03:RES 25-1814`, "Adopting the 2026 Budget." The same ruling
  covers Bloomington, `place:1805860:2026-10-14:App Ord 2026-02`, "ANNUAL APPROPRIATIONS FOR FISCAL YEAR 2027".
- **Tag:** subject `annual budget adoption`; topic `none`; no `item_kind`.
- **Reason:** the annual budget funds every department at once. A vote on it says nothing about one topic. A
  tag of `taxes` and `policy` on the Saint Paul item is wrong under this codebook.
- **Rule:** LR6 (section 5).

### 6.2 The car-free street

- **Item:** Bloomington, `place:1805860:2026-06-10:Ord 2026-12`, "To Amend Title 15 of the Bloomington Municipal
  Code Entitled "Vehicles and Traffic" to Create a Chapter for Streets and Alleys that are Closed to Vehicular
  Traffic". Its veto override, `place:1805860:2026-07-22:Ord 2026-12 (veto override)`, is a separate item and
  takes the same tag.
- **Tag:** subject "makes the seasonal car-free blocks of Kirkwood Avenue permanent"; topic `none`; note
  "adjacent transportation-priorities, which asks about investment".
- **Reason:** the ordinance is a rule about how a street is used. It does not set where transportation money or
  priority goes. A split vote, a veto and an override do not change what the instrument does.
- **Rule:** rule 2, "a rule about how a street may be USED … is `none`".

### 6.3 A police labor contract

- **Item:** Bloomington, `place:1805860:2026-09-02:Res 2026-15`, "TO APPROVE AND AUTHORIZE THE EXECUTION OF A
  COLLECTIVE BARGAINING AGREEMENT BETWEEN THE CITY OF BLOOMINGTON AND DON OWENS MEMORIAL LODGE 88, FRATERNAL
  ORDER OF POLICE."
- **Tag:** subject "approves a four-year labor contract with the police union"; topic `none`; note "adjacent
  public-safety-approach".
- **Reason:** a labor contract sets pay and terms of work for one group of employees. That the employees are
  police is the department, not what the instrument does. It would move off `none` only if a term in its own text
  changed policy on a topic; then that term is the `deciding_quote`.
- **Rule:** rule 2, "tag by what the instrument does, not by the department that brought it".

### 6.4 A grant acceptance

- **Item:** Saint Paul, `place:2758000:2026-01-28:RES PH 26-19`, "Authorizing the Police Department to accept the
  2025 Community Policing Development Microgrant from the U.S. Department of Justice, Office of Community Oriented
  Policing Services; authorizing the execution of the grant agreement and amending the 2026 grant budget and add
  activity budget."
- **Tag:** subject `routine: grant acceptance`; topic `none`; note "adjacent public-safety-approach".
- **Reason:** the resolution accepts money and amends a budget to hold it. The grant's name is not a policy
  choice by the council.
- **Rule:** rule 2, "a grant acceptance is `none` unless the instrument's own text sets up a programme or a rule
  on a topic".

### 6.5 A single rezoning

- **Item:** Saint Paul, `place:2758000:2026-06-17:Ord 26-28`, "Granting the application of AuMer Development Group
  to rezone property at 213 Bates Avenue from H2 Residential to T1 Traditional Neighborhood and amending Chapter 60
  of the Legislative Code pertaining to the zoning map."
- **Tag:** subject "rezones one parcel from H2 residential to T1 traditional neighborhood"; topic
  `residential-zoning`; `item_kind` `project`, once the ordinance text is read and shows it acts on that one
  parcel. Until then it is a lead with no kind.
- **Reason:** it changes the zoning of one site for one applicant. A change to the zoning code's text that applies
  across the city is `policy`; a map change for one parcel is `project`.
- **Rule:** section 4, `project`; LR2 and LR3 (it counts only inside a pattern).

### 6.6 A statement resolution

- **Item:** Bloomington, `place:1805860:2026-06-10:Res 2026-10`, "ON THE EXISTENTIAL RISK OF ARTIFICIAL
  INTELLIGENCE". Sponsor as printed: Rollo.
- **Tag:** subject "calls for a moratorium on advanced artificial intelligence development"; topic
  `ai-regulation`; `item_kind` `statement`; sponsors `["Rollo"]`.
- **Reason:** the resolution states the council's view and asks others to act. The city holds no lever on the
  development of the technology. It is own words for its sponsor only; for the other members, their Yes shows a
  side.
- **Rule:** section 4, `statement`; LR5. Sponsors are required on every statement record.

### 6.7 A police equipment purchase

- **Item:** Charlotte, `place:3712000:2026-09-28:15-26624`, "Police Interceptor Vehicles". It was adopted on the
  consent agenda.
- **Tag:** subject `routine: contract award`; topic `none`; status `lead`.
- **Reason:** buying patrol vehicles replaces equipment. It does not change how the city polices. It is also a
  consent item, so it is a lead whatever its topic.
- **Contrast:** Charlotte, `place:3712000:2025-11-24:15-25090`, "Drones as First Responders Program", is a
  purchase that starts a programme: it changes what the police watch and how they respond. It is tagged
  `surveillance-technology`, `policy`, note "adjacent public-safety-approach".
- **Rule:** rule 2, "a police equipment purchase is not `public-safety-approach` unless it changes how the city
  polices"; LR4 for the consent item.

### 6.8 A consent rezoning with no use in its title

- **Item:** Charlotte, `place:3712000:2026-03-23:15-25879`, "Rezoning Petition: 2025-122 by Union Church". It was
  adopted on the consent agenda.
- **Tag:** subject "rezoning petition (use not stated)"; topic `none`; note "adjacent residential-zoning; the title
  does not give the zoning or the use"; status `lead`.
- **Reason:** the title does not say what the land becomes, so no topic can be read from it. Do not guess one.
  Being on consent, it is a lead in any case (LR4).
- **Rule:** rule 2, "when unsure, `none` and say which key is adjacent"; LR4.

### 6.9 A failed motion to introduce a rezoning

- **Item:** Bloomington, `place:1805860:2026-02-18:Ord 2026-06`, the motion to introduce and read by title
  Ordinance 2026-06, "to Amend the City of Bloomington Zoning Maps by Rezoning a 6.3 Acre Property from Residential
  Urban Lot (R4) and Residential Multifamily (RM) within the Transform Redevelopment Overlay (TRO) to Planned Unit
  Development (PUD) and to Approve a District Ordinance and Preliminary Plan". The motion failed 2-7.
- **Tag:** subject "motion to introduce: rezones a 6.3-acre site to planned unit development"; topic
  `residential-zoning`; `item_kind` `step`, once the ordinance text is read. Until then it is a lead with no kind.
- **Reason:** a procedural vote takes the topic of the item it moves. The ordinance rezones residential land, so
  the motion to introduce it is on `residential-zoning`. It is not `none`: `none` would say the item is on no
  topic, and this one is. The kind `step` is what keeps the vote from counting, and it counts the same whether the
  motion passed or failed.
- **Rule:** section 3, "a procedural vote takes its item's topic"; section 4, `step`; LR2.

### 6.10 An amendment whose text was not read

- **Item:** Bloomington, `place:1805860:2026-09-16:Ord 2026-20 (amendment 3)`, "Amendment 03 to Ordinance
  2026-20: motion to adopt the amendment". The parent ordinance, "Amendments to Title 20 of the Bloomington
  Municipal Code to Improve Sustainability and Housing Affordability", changes the zoning code, including its
  parking minimums. The amendment failed 4-4. Its own text was not fetched.
- **Tag:** subject "amendment to the zoning code's sustainability and housing ordinance"; topic
  `residential-zoning`, the parent's topic; note `text not read: <reason>`; status `lead`, no `item_kind`.
- **Reason:** without its text, nothing shows the amendment leaves its parent's subject, so it takes the parent's
  topic as a lead. A `none` here would claim the amendment is on no topic, which nobody has read. Once its text is
  read, it is tagged from that text: `none` if it only corrects a name or a cross-reference, another topic if it
  acts on one.
- **Rule:** section 3, "an amendment whose text was not read is a lead" and "an amendment or condition takes its
  parent's topic".

### 6.11 An annexation

- **Item:** Bloomington, `place:1805860:2021-09-22:Ord 17-10`, "An Ordinance of the City of Bloomington, Monroe
  County, Indiana, Annexing Territory to the City of Bloomington, Placing the Same within the Corporate Boundaries
  Thereof, and Making the Same a Part of the City of Bloomington" (South-West B annexation area).
- **Tag:** subject "annexes the South-West B area to the city"; topic `growth-and-development`; `item_kind`
  `project`, once the ordinance text is read.
- **Reason:** the topic asks how government should manage growth and new development, and annexing land is a
  direct answer. The ordinance acts on one area, so it is `project`. The fiscal plan for an annexation,
  `place:1805860:2021-09-15:Res 21-33` ("An Updated Fiscal Plan and Policy Resolution for Annexing Contiguous
  Territory"), is on the same topic and is `step`: it prepares the annexation and does not make it.
- **Rule:** section 3, rule 2, annexation; section 4, `project` and `step`.

### 6.12 Creating a joint commission

- **Item:** Bloomington, `place:1805860:2023-05-03:Ord 23-09 (motion to introduce)`, the motion to introduce
  Ordinance 23-09, "To Amend Title 2 of the Bloomington Municipal Code Entitled "Administration and Personnel" Re:
  the Creation of a Joint City-County Human Rights Commission".
- **Tag:** subject "motion to introduce: creates a joint city-county human rights commission"; topic `none`; note
  "adjacent civil-rights".
- **Reason:** the ordinance changes how a body is run: it joins the city's commission with the county's. It does
  not change a rule the civil-rights question asks about, such as who is protected. The item is on no topic, so
  the motion to introduce it is `none` too.
- **Rule:** section 3, rule 2, reorganising a body; section 3, "a procedural vote takes its item's topic".

### 6.13 A condition on one rezoning

- **Item:** Bloomington, `place:1805860:2026-03-25:Ord 2026-06 (reasonable condition 2)`, "Reasonable Condition 02
  to Ordinance 2026-06: motion to adopt". It requires a phasing plan for the Hopewell South development, which
  Ordinance 2026-06 rezones (case 6.9).
- **Tag:** subject "requires a phasing plan for the Hopewell South development"; topic `residential-zoning`;
  `item_kind` `project`, once the condition's text is read.
- **Reason:** a condition on one rezoning is part of what the council decided about that development, so it keeps
  the parent's topic. It acts on one site, so its own text earns `project`.
- **Contrast:** Bloomington, `place:1805860:2026-10-14:Ord 2026-22 (amendment 1)`, "Amendment 01 to Ordinance
  2026-22", only corrects the ordinance's title. It is `none`, though its parent is on a topic.
- **Rule:** section 3, "an amendment or condition takes its parent's topic"; section 4, `project`.

### 6.14 A motion to suspend the rules for one item

- **Item:** Bloomington, `place:1805860:2026-04-01:Ord 2026-06 (motion to suspend the rules for the petitioner's
  presentation)`, a motion to suspend the rules to let the petitioner present on Ordinance 2026-06. It passed 5-4.
- **Tag:** subject "motion to suspend the rules: lets the petitioner present on the Hopewell South rezoning";
  topic `residential-zoning`; `item_kind` `step`, once the ordinance text is read.
- **Reason:** the motion names one item, so it takes that item's topic, like a procedural vote. A motion about the
  meeting as a whole, such as a recess, would be `none`.
- **Rule:** section 3, "a meeting motion that names one item takes that item's topic"; section 4, `step`.

### 6.15 "Corrections" that change a housing rule

- **Item:** Bloomington, `place:1805860:2026-05-20:Ord 2026-11`, "Chapter 2: Zoning Districts; Chapter 3: Use
  Regulations: Chapter 5: Subdivision Standards; Chapter 7 Definitions corrections to the Unified Development
  Ordinance".
- **Tag:** subject "widens the zoning code's definition of student housing, among other corrections"; topic
  `residential-zoning`; `item_kind` `policy`.
- **Reason:** the title calls it corrections, but the text changes a rule on what housing may be built: it widens
  the definition of student housing, citywide. Only a text with no operative change (renumbering, typos,
  cross-references) is `none`.
- **Rule:** section 3, rule 2, "tag by what the text changes, not by what its title calls it"; section 4, `policy`.

### 6.16 Conditions on a business permit

- **Item:** Bloomington, `place:1805860:2026-09-02:Ord 2026-18`, "Adopting Guidelines and Requiring Formal Written
  Commitments as a Condition of Eligibility for On-Premises Alcoholic Beverage Permits within Eligible Statutory
  Districts". The commitments include local ownership.
- **Tag:** subject "sets written commitments for alcohol permits in eligible districts"; topic
  `economic-development`; `item_kind` `policy`. Its motion to introduce,
  `place:1805860:2026-09-02:Ord 2026-18 (motion to introduce)`, takes the same topic and is `step`.
- **Reason:** the ordinance sets who may receive a permit the city controls, and on what terms. That is a rule on
  how the city supports and selects businesses, for every applicant in those districts.
- **Rule:** section 3, rule 2, business permits and incentives; section 3, "a procedural vote takes its item's
  topic"; section 4, `policy` and `step`.

### 6.17 An agency's annual budget

- **Item:** Bloomington, `place:1805860:2026-10-07:App Ord 2026-03`, the appropriation ordinance for the expenses
  of Bloomington Transportation (the transit corporation) for the year ending December 31, 2027.
- **Tag:** subject `annual budget adoption: transit corporation`; topic `none`; note "adjacent
  transportation-priorities"; no `item_kind`.
- **Reason:** a whole agency budget funds everything the agency does. A vote on it cannot say which funding choice
  a member backed. A separate vote on one choice, such as adding money to expand bus routes, is tagged by what it
  funds.
- **Rule:** section 5, LR6.

### 6.18 A conservation district

- **Item:** Bloomington, `place:1805860:2026-05-06:Ord 2026-07`, a motion to postpone Ordinance 2026-07, "To Amend
  Title 8 of the Bloomington Municipal Code, Entitled "Historic Preservation and Protection" To Establish A
  Conservation District - Re: Cottage Grove Conservation District".
- **Tag:** subject "motion to postpone: creates the Cottage Grove conservation district"; topic
  `residential-zoning`; `item_kind` `step`, once the ordinance text is read.
- **Reason:** a conservation district over a residential area decides the neighbourhood's character, which the
  topic asks about. The entry is a motion to postpone, so it takes the ordinance's topic as a `step`.
- **Rule:** section 3, rule 2, conservation and historic districts; section 3, "a procedural vote takes its item's
  topic".

### 6.19 Removing parcels from an economic development area

- **Item:** Bloomington, `place:1805860:2026-09-16:Res 2026-18`, "A Resolution … Approving Certain Matters in
  Connection with Removing Parcels from a Certain Economic Development Area". It removes residential parcels from
  the consolidated economic development area. Its motion to introduce is
  `place:1805860:2026-09-16:Res 2026-18 (motion to introduce)`.
- **Tag:** subject "removes residential parcels from the consolidated economic development area"; topic `none`;
  note "adjacent economic-development". The motion to introduce is `none` too.
- **Reason:** the resolution corrects the area's boundary. It does not change what the area funds or which projects
  it supports. How many parcels it removes does not matter; what it does does.
- **Rule:** section 3, rule 2, boundary clean-up of a development or tax-increment area.

### 6.20 Affordable housing incentives in the zoning code

- **Item:** Bloomington, `place:1805860:2026-02-04:Ord 2026-01`, "To Amend Title 20 (Unified Development
  Ordinance) of the Bloomington Municipal Code - Re: Response to Resolution 2025-12 Related to Amending the
  Affordable Housing Incentives and Payment-in-Lieu Provisions".
- **Tag:** subject "changes the zoning code's affordable housing incentives and payment in lieu"; topic `housing`;
  `item_kind` `policy`.
- **Reason:** the text changes the zoning code, so `residential-zoning` also fits. Its mechanism is affordability:
  incentives and a payment in lieu of affordable units. An affordability mechanism decides between the two keys.
- **Rule:** section 3, rule 2, affordability in the zoning code; section 4, `policy`.

### 6.21 A statement against a project for its environmental effect

- **Item:** Bloomington, `place:1805860:2024-03-27:Res 2024-04`, "A Resolution Opposing the LEAP Pipeline Water
  Diversion Project". Its motion to introduce is `place:1805860:2024-03-27:Res 2024-04 (motion to introduce)`.
- **Tag:** the resolution: subject "opposes a state water pipeline diversion project"; topic `local-environment`;
  `item_kind` `statement`; sponsors as printed. The motion to introduce: the same topic, `step`.
- **Reason:** the resolution states the council's view on a project another body controls, because of its effect
  on the environment.
- **Rule:** section 3, rule 2, statements on a project's environmental effect; section 4, `statement` and `step`;
  LR5.

### 6.22 "Corrections" that change only a relief procedure

- **Item:** Bloomington, `place:1805860:2026-05-20:Ord 2026-10`, "Chapter 6: Administration & Procedures corrections
  to the Unified Development Ordinance". Its first reading is `place:1805860:2026-05-06:Ord 2026-10`.
- **Tag:** subject "changes zoning relief procedures, including minor modifications to lot width"; topic `none`;
  note "adjacent residential-zoning". Its first reading takes the same tag.
- **Reason:** the operative change lets minimum lot width be reduced by up to 10% by minor modification. That
  changes how relief is granted, not what may be built.
  Contrast case 6.15, whose "corrections" change a rule on what housing may be built.
- **Rule:** section 3, rule 2, "tag by what the text changes", its relief-procedure edge.

### 6.23 A condition that acts on another topic

- **Item:** Bloomington, `place:1805860:2026-05-06:Ord 2026-06 (written commitment 1)`, "Written Commitment 01 to
  Ordinance 2026-06 (energy efficiency housing standards)". It requires all-electric, energy-efficient homes in the
  Hopewell South development, which Ordinance 2026-06 rezones.
- **Tag:** subject "requires all-electric, energy-efficient homes in the Hopewell South development"; topic
  `climate-change`; `item_kind` `project`.
- **Reason:** a condition keeps its parent's topic only when its own text is about the parent's subject. This
  one's text is about energy, not about what housing may be built where, so it takes `climate-change` rather than
  the parent's `residential-zoning`. It acts on one site, so it is `project`. Contrast case 6.13, a phasing
  condition that keeps the parent's topic.
- **Rule:** section 3, "an amendment or condition takes its parent's topic", the exception for a text that acts on
  another topic; section 4, `project`.

### 6.24 Allowing a housing type

- **Item:** Bloomington, `place:1805860:2024-11-20:Res 2024-25`, "To Initiate a Proposal to Amend Title 20 (Unified
  Development Ordinance) of the Bloomington Municipal Code Re: Single-Room Occupancy Residential Buildings as a
  Permitted Use".
- **Tag:** subject "directs drafting of rules allowing single-room occupancy buildings"; topic
  `residential-zoning`; `item_kind` `step`.
- **Reason:** the proposal would define single-room-occupancy buildings and allow them as a permitted use. It has
  no mechanism that makes or keeps units affordable, so it is `residential-zoning`, not `housing`, though such
  buildings are usually cheaper to live in. The resolution directs a draft and changes no rule itself, so it is a
  `step`.
- **Rule:** section 3, rule 2, the affordability tie-break; section 4, `step` (a direction to draft).

### 6.25 A licence the city requires of one trade

- **Item:** Bloomington, `place:1805860:2025-12-17:Ord 2025-20`, an ordinance that caps fees and adds licensing
  rules for companies that tow vehicles without the owner's consent (first taken up as
  `place:1805860:2025-12-03:Ord 2025-20`).
- **Tag:** subject "caps fees and adds licensing rules for non-consensual towing companies"; topic
  `economic-development`; `item_kind` `policy`.
- **Reason:** the text says who may hold a towing licence ("In order to be eligible for a license, a towing company
  will be subject to a background check"). That is a rule on who may receive a business licence the city controls.
  Its amendments keep the parent's topic unless clerical; its procedural votes are `step`. Owner ruling "for now":
  the rule is broad, and may be narrowed when `economic-development` is vetted.
- **Rule:** section 3, rule 2, business permits, licences and incentives; section 3, amendments and procedural votes.

### 6.26 A rezoning that takes land out of residential zoning

- **Item:** Charlotte, `place:3712000:2026-01-20:15-25464 (motion to close the public hearing)`, the motion to close
  the hearing on Rezoning Petition 2025-111 by Quiktrip Corporation: 1.49 acres, "Current Zoning: MHP (manufactured
  home park) Proposed Zoning: ML-1 (manufacturing and logistics-1)". The decision,
  `place:3712000:2026-02-16:15-25652`, was adopted on the consent agenda and is a lead.
- **Tag:** subject "rezones 1.49 acres from manufactured home park to manufacturing and logistics"; topic
  `residential-zoning`; the decision's kind is `project`; the motion to close the hearing is `step`.
- **Reason:** the land is zoned for homes today and would not be after the vote. A decision to take land out of
  residential zoning is a decision about housing and neighbourhood character, whichever way it goes. A rezoning
  where neither the current nor the proposed district is residential (industrial to commercial, office to
  institutional) is `none`.
- **Rule:** section 3, rule 2, rezonings into or out of residential zoning; section 4, `project` and `step`; LR15.

### 6.27 Adding a parcel to an existing lease of city land

- **Item:** Charlotte, `place:3712000:2026-06-22:15-26387`, "Amendment to the Amended and Restated Lease" for the
  stadium: it adds a 0.244-acre parcel to land the city already leases to the venue's operator. Two motions to defer
  it are `place:3712000:2026-06-08:15-26279 (motion to defer)` and
  `place:3712000:2026-06-22:15-26387 (motion to defer)`.
- **Tag:** subject `routine: property transaction`; topic `none`; note "adjacent economic-development". The motions
  to defer are `none` too.
- **Reason:** the amendment changes the land under one existing lease. It sets no rule on how the city attracts or
  supports businesses and commits no new incentive. A new lease, subsidy or incentive deal for a business would be
  `economic-development`, `project`.
- **Rule:** section 3, rule 2, "tag by what the instrument does"; rule 1, routine kinds; "a procedural vote takes its
  item's topic".

<!-- END OF PART A — paste nothing below this line into any brief. -->

# Part B — For the orchestrator (never pasted into a reader brief)

## Where this file is used

- `{{CODEBOOK}}` in the collector brief (`.claude/skills/season-topic-prep/templates/BRIEF-inventory-local.md`)
  and in both sections of the second-reader brief (`templates/BRIEF-second-reader-local.md`) is filled with
  **Part A only**, from its `## 1. Purpose` heading to the END OF PART A marker.
- `local:trust` and `local:census` read this file (`--codebook`): the version from the title line, and the ids from
  the fenced list in section 8. Keep both in their present shape; the parser (`backend/scripts/local-inventory/
  codebook.ts`) fails loudly if it cannot find either. A pre-registration must carry the same version and every
  section 8 id in `excluded_ids`; a trust file written under another major version reads as not usable.
- It replaces the pilot's `TAGGING-RULES.md`. Rules 1–3 are the pilot's rules, with two wordings changed in 1.0:
  rule 1 reads "from the title and summary (and the full text when present)", and the grant test reads "unless the
  instrument's own text sets up a programme or a rule on a topic". Pilot rule 4 (`item_kind`) became section 4,
  because it now needs the full text. The pilot's output line moved to each brief.
- Design: `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md` (sections "Local rulings", "Stage L",
  "G8 — the second reader", "The tagging codebook"). The rulings applied (LR1–LR9) are in
  `.claude/skills/season-topic-prep/RULINGS.md` under "Local rulings".

## The G7 reason for case 6.8

Case 6.8 is the shape of item that hides its content: a title that names an applicant and not a use. Gate G7
reads the full text of 30 "no topic" items that had their own vote. If more than 1 of them is on a topic, titles
are not good enough in that city: find the kind of item that hid its content (for example rezonings whose use is
not in the title), read the full text of **every** item of that kind, re-tag, and draw a new 30. A consent item
like 6.8 is never in G7's draw (G7 draws own-vote items), so only that whole-kind re-read reaches it.

## 7. Versions

| Version | Date | Change | Effect on trusted cities |
|---|---|---|---|
| 1.0 | 2026-11-24 | First version. Rules 1–3 from the pilot's `TAGGING-RULES.md`; `item_kind` from full text only; LR2, LR4, LR6, LR9 as tagging rules; eight worked cases; split into Part A (pasted) and Part B (orchestrator). | None trusted yet. |
| 1.1 | 2026-11-25 | Owner ruling (Chris Andrews), three rules for procedural votes: a procedural vote takes its item's topic, with kind `step` (section 3, section 4); every motion with a recorded roll call or a printed tally is its own entry (section 5); an amendment or condition whose text was not read takes its parent's topic as a lead, with `text not read: <reason>` (section 3). Worked cases 6.9 and 6.10. Bloomington's run 1 under 1.0 failed G5(b) and G7 on this gap. A minor version on the owner's instruction, although it adds rules: no city was trusted under 1.0. | None trusted yet. |
| 1.2 | 2026-11-25 | Owner ruling (Chris Andrews), five topic-edge rules (section 3): annexation is `growth-and-development` (its fiscal plan a `step`); reorganising a body is `none`; an amendment or condition keeps its parent's topic unless its text is only clerical; a meeting motion that names one item takes that item's topic as a `step`; tag by what the text changes, not its title, and business-permit rules are `economic-development`. Worked cases 6.11–6.16. Section 5: an entry that already had an id keeps it. Bloomington's run 2 under 1.1 failed G7 (4 of 30) and G8 (92.5% / 69%). | None trusted yet. |
| 1.3 | 2026-11-25 | Owner ruling (Chris Andrews), five topic-edge rules: an agency's whole annual budget is `none`, like the city's, while a separate vote on one funding choice counts (section 5, LR6); a conservation or historic district over a residential area is `residential-zoning`; a boundary clean-up of a development or tax-increment area is `none`, with no size test; a zoning-code change with an affordability mechanism is `housing`; a statement on a project's environmental effect is `local-environment` (section 3). Worked cases 6.17–6.21. Bloomington's run 3 under 1.2 passed every gate but G8 same-topic (23 of 27). | None trusted yet. |
| 1.4 | 2026-11-25 | Owner ruling (Chris Andrews), three rules (section 3): a change that only alters a relief or approval procedure is `none`, adjacent `residential-zoning`; a condition whose own text acts on another topic takes that topic (worked case added to the existing rule); `housing` needs a mechanism that makes or keeps units affordable, so permitting a building type alone is `residential-zoning`. Worked cases 6.22–6.24. Bloomington's run 6 under 1.3 passed G1–G7 and failed G8 same-topic (25 of 28). | None trusted yet. |
| 1.5 | 2026-11-26 | Owner ruling (Chris Andrews), "for now": a licence the city requires of one trade is a business-permit rule, `economic-development` (section 3; worked case 6.25, the towing-licence ordinance). Bloomington is trusted under 1.4 with the towing family tagged `none`: apply this to its file, with a new sample, before `economic-development` is vetted there. | Bloomington (under 1.4). |
| 1.6 | 2026-11-26 | Owner ruling (Chris Andrews), from Charlotte's practice reading: a rezoning of one site is `residential-zoning` when either its current or its proposed zoning is residential; a rezoning between two non-residential districts is `none` (section 3; worked case 6.26). | Bloomington stays trusted under 1.4; its file holds no rezoning out of residential zoning tagged `none` that this is known to change. Check at its next run. |
| 1.7 | 2026-11-26 | Owner ruling (Chris Andrews), from Charlotte's first counted run: an amendment that adds a parcel to an existing lease of city land is a routine property transaction, `none`, adjacent `economic-development` (worked case 6.27). | None: a worked case only. |

- **Minor version** (1.0 → 1.1): a worked case is added. Trusted cities stay trusted.
- **Major version** (1.x → 2.0): a rule is changed. Every trusted city is stale until the item types the change
  names are re-tagged there and a new G8 sample passes.
- The trust file records the version a city passed under. A pre-registration records the version it was drawn
  under.

## 8. Worked-case ids

Every id below is named in a worked case. Copy this list into each pre-registration's `excluded_ids`, so that no
worked case is ever drawn for the second reader or for G7: agreement on them is copied, not independent.

```
place:2758000:2025-12-03:RES 25-1814
place:1805860:2026-10-14:App Ord 2026-02
place:1805860:2026-06-10:Ord 2026-12
place:1805860:2026-07-22:Ord 2026-12 (veto override)
place:1805860:2026-09-02:Res 2026-15
place:2758000:2026-01-28:RES PH 26-19
place:2758000:2026-06-17:Ord 26-28
place:1805860:2026-06-10:Res 2026-10
place:3712000:2026-09-28:15-26624
place:3712000:2025-11-24:15-25090
place:3712000:2026-03-23:15-25879
place:1805860:2026-02-18:Ord 2026-06
place:1805860:2026-09-16:Ord 2026-20 (amendment 3)
place:1805860:2021-09-22:Ord 17-10
place:1805860:2021-09-15:Res 21-33
place:1805860:2023-05-03:Ord 23-09 (motion to introduce)
place:1805860:2026-03-25:Ord 2026-06 (reasonable condition 2)
place:1805860:2026-10-14:Ord 2026-22 (amendment 1)
place:1805860:2026-04-01:Ord 2026-06 (motion to suspend the rules for the petitioner's presentation)
place:1805860:2026-05-20:Ord 2026-11
place:1805860:2026-09-02:Ord 2026-18
place:1805860:2026-09-02:Ord 2026-18 (motion to introduce)
place:1805860:2026-10-07:App Ord 2026-03
place:1805860:2026-05-06:Ord 2026-07
place:1805860:2026-09-16:Res 2026-18
place:1805860:2026-09-16:Res 2026-18 (motion to introduce)
place:1805860:2026-02-04:Ord 2026-01
place:1805860:2024-03-27:Res 2024-04
place:1805860:2024-03-27:Res 2024-04 (motion to introduce)
place:1805860:2026-05-20:Ord 2026-10
place:1805860:2026-05-06:Ord 2026-10
place:1805860:2026-05-06:Ord 2026-06 (written commitment 1)
place:1805860:2024-11-20:Res 2024-25
place:1805860:2025-12-17:Ord 2025-20
place:1805860:2025-12-03:Ord 2025-20
place:3712000:2026-01-20:15-25464 (motion to close the public hearing)
place:3712000:2026-02-16:15-25652
place:3712000:2026-06-22:15-26387
place:3712000:2026-06-08:15-26279 (motion to defer)
place:3712000:2026-06-22:15-26387 (motion to defer)
```
