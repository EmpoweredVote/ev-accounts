---
id: stage5.guide-questionnaires
title: A voter guide counts only where the person answered its questionnaire
question: Does a voter guide such as iVoterGuide count as the person's own words?
kind: coding
section: stage-5-rulings
order: 22
scope:
  topics: all
roles:
  - coder
  - validator
  - researcher
names_instruments: false
names_people: false
coder_line: "An answer the person gave to a voter guide's questionnaire is their own words, dated by the election it was for; a tick such as \"Agree\" counts only with the full statement it answers. The guide's rating, panel view, scorecard, summary, staff note or list of endorsements never counts, and \"Did not answer\" is evidence of nothing."
coder_line_hash: a121b694ac430f98427b16c4f599915d30e7e2d509b26394dca02310d4c51bf8
status: active
ruled:
  date: "2026-12-24"
  by: Chris Andrews
  source: "2026-12-24, Chris Andrews, on iVoterGuide: \"if its a questionnaire that they filled out then its ok to use it\" (gun-policy step 43)."
---
- **Ruling:** an answer the person gave to a voter guide's questionnaire is their own words, whoever runs the guide. It
  is dated by the election the page is for, not by the day we read it. A tick ("Agree", "Strongly Disagree", "Yes")
  counts only together with the full statement or question it answers.
- **Never counts:** the guide's own rating, panel view, scorecard, summary, staff note or list of endorsements. Staff
  notes can stand inside the questionnaire, under the answer ("iVoterGuide Notes:"), and may quote the campaign site:
  cite the campaign site itself. "Did not answer" is evidence of nothing.
- **Proof:** the saved page text shows the question and the exact answer. Wording that only a fetch tool returned is not
  proof. Where a note says the answer was corrected at the candidate's request, use the corrected answer.
- **A guide that bars our tools** (its robots.txt names ClaudeBot, Claude-User, Claude-Web or anthropic-ai; iVoterGuide
  does): no unattended session, script or fetch tool opens it. Look for the same position elsewhere first: the person's
  own site, another questionnaire, an interview, a vote. What is left goes on the topic's list (STAGE5.md section 9). With
  the runner present the session opens those pages one at a time in the visible browser and saves the whole page; the
  finding gets the method `hand-saved`, and its note says who was present and when. The store refuses any other new finding
  on such a site.
- **Date and source:** 2026-12-24, Chris Andrews: "I also worry that ivoterguide is not their own words. if its a
  questionnaire that they filled out then its ok to use it". 2026-12-26, Chris Andrews, on opening the site together: "I
  thought we could open ivoterguide, we just have to make sure the data is their own words, not just the site's rating on
  a topic".
- **Scope:** every topic.
