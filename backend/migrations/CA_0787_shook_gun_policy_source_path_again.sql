-- CA_0787: give Steven Shook's (TX-26) Season 3 draft gun-policy context row its section anchor back.
--
-- CA_0364 made this same repair on 2026-11-04. On 2026-12-23 02:29 UTC a position-summary write
-- (scripts/stage5/summary-write.ts, gun-policy batch fed-04) rewrote the row from the stored findings, whose url is
-- still the bare campaign root, and `stance sourcing` went red on master again: one PRIMARY_SITE_NO_PATH row not in
-- the recorded backlog, sources {https://shookforcongress.com}. PR #2432 stops that writer from replacing a
-- precise link with a bare root (scripts/lib/bareSource.ts). Applied to production 2026-12-23.
--
-- Page fetched 2026-12-23: the one-page site still carries both cited statements ("Close loopholes that allow guns to
-- be sold without background checks." and "Support red-flag laws to keep firearms away from those who pose an
-- imminent danger.") inside the section the nav labels "Policies & Issues", #17b945f4-7126-4ae7-b5ce-14b44729811e.
-- Same host kept on purpose, as CA_0364 explains. Only `sources` changes; the checked summary text does not.
--
-- Old value, recorded here because the UPDATE overwrites it: sources = '{https://shookforcongress.com}'.
-- Guarded on the exact old array: idempotent, and it refuses a row someone has since edited.

BEGIN;

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM inform.politician_context
   WHERE politician_id = 'df786fca-5c25-4954-8909-06b491ac0565'
     AND topic_id      = '56125933-b82a-46c5-847b-b2e9a146b89f'
     AND season_id     = '7b3a066c-815d-43b2-a6a0-6a3029778075'
     AND sources IN (ARRAY['https://shookforcongress.com'],
                     ARRAY['https://shookforcongress.com/#17b945f4-7126-4ae7-b5ce-14b44729811e']);
  IF n <> 1 THEN RAISE EXCEPTION 'pre-flight: expected Shook gun-policy context row as authored, found % rows', n; END IF;
END $$;

UPDATE inform.politician_context
   SET sources = ARRAY['https://shookforcongress.com/#17b945f4-7126-4ae7-b5ce-14b44729811e']
 WHERE politician_id = 'df786fca-5c25-4954-8909-06b491ac0565'
   AND topic_id      = '56125933-b82a-46c5-847b-b2e9a146b89f'
   AND season_id     = '7b3a066c-815d-43b2-a6a0-6a3029778075'
   AND sources = ARRAY['https://shookforcongress.com'];

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM inform.politician_context
   WHERE politician_id = 'df786fca-5c25-4954-8909-06b491ac0565'
     AND topic_id      = '56125933-b82a-46c5-847b-b2e9a146b89f'
     AND season_id     = '7b3a066c-815d-43b2-a6a0-6a3029778075'
     AND sources = ARRAY['https://shookforcongress.com/#17b945f4-7126-4ae7-b5ce-14b44729811e'];
  IF n <> 1 THEN RAISE EXCEPTION 'post-verify: expected Shook gun-policy row re-pointed, found %', n; END IF;
END $$;

COMMIT;
