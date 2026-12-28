# Exploring a brand-new topic

Read this when the owner asks whether a subject should become a topic. The goal is a **tested ladder and a keep, merge
or drop recommendation**, not coding. Drop is a normal result: the first two topics explored this way
(`border-enforcement`, `legal-immigration`, 2026-12-22) were both dropped. Create nothing in the database, reserve no
slot and place nobody until the owner approves the ladder and says keep.

## Order
1. **Search what exists** ([head-session.md](head-session.md), "First").
2. **Look at 60 to 100 real records before writing a rung.** Read the official text or summary for every act you rely
   on, and list the distinct acts. The last three Congresses count most. Our subject tag
   is a good start (it held 21 of the 22 later bills on `border-enforcement`), but it also holds bills on other questions.
3. **Draft two or three questions with five rungs each**, and check each against "Four checks on paper".
4. **Count people per rung, before any wording exam.** Marks and stop rule are written first. See "The count".
5. **Test the wording** on a ladder that passed the count: [ladder-wording-test.md](ladder-wording-test.md).
6. **Test on 30 to 50 real records**, names and places hidden, drawn at random from people we hold.
7. **Bring the owner** the ladder, the versions with reasons, the numbers as they fell, one line per neighbour topic,
   who would be asked, how many would be placed, and keep, merge or drop with a reason.

State a token estimate before each chunk and the measured use after.

## Four checks on paper
- **Does each rung have a positive act?** Opposing a measure is a direction, not a rung. People who only say "I oppose
  the wall", or only voted No, cannot be placed. For the two lowest and two highest rungs, name a real person's act.
  If one side has only No votes, that side will be empty.
- **Is the only act for a rung inside a bill with many subjects?** Then it places nobody. The one bill repealing the
  crimes of illegal entry had 36 sponsors in office and could seat none of them.
- **Are the rungs degrees of one thing, or different tools?** Wall, agents, cameras and troops are tools: people want
  several at once, and "use the furthest one" hides that. Both readers said so without being asked.
- **Would two rungs differ only by a word officials use loosely?** "Build the wall" and "finish the wall" were read as
  two rungs, and the spread mark then passed by accident (56%). With clearer wording, 17 of 18 people sat on one rung.

- **Can each level that is asked act on it?** For every level, name an act that states a rung. Asylum is set by federal law:
  after a full search 328 of 672 federal officials had a rung, but 104 of about 5,400 state officials and no local ones
  (border-security, 2026-12-27). State bills and votes explained over 1,000 people and placed 17. If a level has no such act, say before the
  owner approves how few of that level will be placed. The question can still be right; the number should not surprise.

## The count
- Count **distinct people, each once**, not records. A set of records picked by hand to show every act says nothing
  about spread.
- Report everyone, and also each group that would be asked, on its own line. One state's votes can hide a pile-up: with
  62% of all people on one rung, Congress had 82% there.
- Sources: sponsors still in office, passage votes only (not amendments or committees), and stored own words. Stored text
  is often our own paraphrase from another topic: good enough to count with, never to seat with.
- Suggested marks: 40% of people with evidence get a rung, no rung holds over 60%. Over the line means stop. Show how
  the result would move under the other reading of any doubtful group, and do not change the mark.
- This is cheap. The measures question was counted for 66,000 reader tokens. The wall question spent about 166,000 on
  six wording exams before its last records test failed.

## Neighbours and merging
- Write one line per neighbour topic saying which acts go where. An act that fits two topics is a finding for the owner.
- 🔴 **Before recommending that acts move to another topic, check that topic can take them:** who it is asked of
  (`inform.compass_topic_roles`, and its annex under "Levels with a lever"), whether the rung you quote is served,
  drafted or only proposed, and its coder notes. On `border-enforcement` the head told the owner to count state laws
  on illegal entry under `local-immigration`. That topic is asked of local officials only, its notes rule state
  legislators out, and the quoted rung was an unapproved proposal. The owner had said yes before it was caught.

## If the owner says keep
Create the topic through the full revision model (`/compass-topic-builder` STEP 4b), pinned in the draft season only.
That migration needs the owner's yes. Give the topic its line in `essentials.compass_topic_subjects`, or its bills are
not found.

## If the owner says drop
Record it in the trail with what would have to change before a retry, and keep the records and counts for a later season.
