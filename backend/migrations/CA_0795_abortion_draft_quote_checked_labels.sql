-- CA_0795: Season 3 draft, abortion: quotes checked by hand are recorded as "quote checked", not "human verified".
--
-- Chris Andrews, 2026-12-27. Claude opened these pages and saw the quotes, so "human verified" was not true.
-- 106 rows in inform.politician_context_evidence (102 when Chris said yes, 4 more from step 37 that morning). Needs PR #2717
-- merged first (done 2026-12-27): an older stanceRefresh.ts does not protect the new prefix.
--
-- Old values: batch_id was 'human-review-' followed by the same review id, so the prefix swap undoes it. The 8 snippets
-- set below all held '[Human verified during review]'. The new snippets are unbroken stretches of the cited page.
-- Idempotent; refuses a season that is no longer a draft.

BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM inform.seasons WHERE id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND status = 'draft';
  IF n <> 1 THEN RAISE EXCEPTION 'pre-flight: Season 3 is no longer a draft'; END IF;
  SELECT count(*) INTO n FROM inform.politician_context_evidence
   WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id = 'af2fdfd6-02c4-49df-b09c-cf8536f4773f' AND (batch_id LIKE 'human-review-%' OR batch_id LIKE 'quote-checked-%');
  IF n < 102 THEN RAISE EXCEPTION 'pre-flight: expected at least 102 hand-checked rows, found %', n; END IF;
END $$;

UPDATE inform.politician_context_evidence e
   SET snippet = v.words
  FROM (VALUES
    ('human-review-4904274c-a43d-4163-8c56-5639bedfa0fc', 'https://indyweek.com/news/politics/elections/candidate-questionnaire-ray-jeffers-2022-midterms/', 'Politicians in Raleigh should not use an arbitrary gestational age to limit when a person can receive what is often life saving health care.'),
    ('human-review-f1f2ed89-c1a6-40ec-bfa8-7cd80e64cb94', 'https://roanokerambler.com/roanoke-area-state-senate-candidate-david-suetterlein-interview-question-answer', 'I support Governor [Glenn] Youngkin’s 15-week proposal that includes exceptions for rape and incest and life of the mother.'),
    ('human-review-9ebc2a7d-89ab-413f-aa4d-3453dd73a30f', 'https://www.northcarolinahealthnews.org/govpack_profiles/donald-davis/', 'Congress must take action and codify Roe v. Wade.'),
    ('human-review-bb569396-9157-459f-ac0d-7955711ecc26', 'https://indyweek.com/news/politics/elections/canddiate-questionnaire-maria-cervania-nc/', 'There should be no restrictions on abortion. The issue is about taking away individual reproductive rights and removing the ability to control one’s reproductive healthcare and freedom.'),
    ('human-review-ae37d6e5-7c4c-4e79-abdd-feebe33ac615', 'https://votebradleypetersen.com/', 'Grounded in his faith as an elder at Immanuel Lutheran Church, he is unapologetically pro-life with no exceptions'),
    ('human-review-46838410-b89d-4a14-ae4f-1cb8641202ce', 'https://www.phillynn.org/_files/ugd/39854b_dba49e83d2ff46f2a0553d1e9da96ee9.pdf', 'We need to enshrine Roe in Pennsylvania’s Constitution'),
    ('human-review-112452ba-7bd0-4c80-aa62-a003478a2cf6', 'https://www.citizenscount.org/candidate/luz-bay/running/2026-primary-nh-exec-council', 'Should New Hampshire repeal the ban on abortion after 24 weeks gestation? "For"'),
    ('human-review-e9b4d340-2c64-490c-aa13-f43ac0008d25', 'https://www.citizenscount.org/candidate/melanie-levesque/running/2026-primary-nh-exec-council', 'There are a number of situations that could arise that require this procedure this late into the pregnancy. Especially when its life/death, the decision should be made by the woman, her doctor, and her spouse.')
  ) AS v(batch, url, words)
 WHERE e.season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND e.topic_id = 'af2fdfd6-02c4-49df-b09c-cf8536f4773f'
   AND e.batch_id = v.batch AND e.source_url = v.url AND e.snippet = '[Human verified during review]';

UPDATE inform.politician_context_evidence
   SET batch_id = 'quote-checked-' || substr(batch_id, length('human-review-') + 1)
 WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id = 'af2fdfd6-02c4-49df-b09c-cf8536f4773f' AND batch_id LIKE 'human-review-%';

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM inform.politician_context_evidence
   WHERE season_id = '7b3a066c-815d-43b2-a6a0-6a3029778075' AND topic_id = 'af2fdfd6-02c4-49df-b09c-cf8536f4773f' AND (batch_id LIKE 'human-review-%' OR snippet = '[Human verified during review]');
  IF n <> 0 THEN RAISE EXCEPTION 'post-verify: % rows still carry the old label', n; END IF;
END $$;

COMMIT;
