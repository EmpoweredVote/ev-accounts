-- CA_0798
-- Name 14 Maine papers in the bill text store for what they are (data error DE-275).
-- Maine lists the bill as filed as item 1 and later papers as item 2 and up; the tool once called all of them Introduced.
-- Thirteen are committee amendments. The fourteenth (LD 1261 of 2019, item 3) is the signed law, Public Law chapter 262.
-- OLD VALUE of version_name in every one of the 14 rows below: 'Introduced'. No text, file or fingerprint changes.
-- Undo: UPDATE essentials.bill_text_documents SET version_name = 'Introduced' WHERE id IN (the 14 ids below);
BEGIN;
CREATE TEMP TABLE _me (id uuid PRIMARY KEY, bill_key text, item int, new_name text) ON COMMIT DROP;
INSERT INTO _me VALUES
    ('b03351a5-23b4-47c6-ae13-20536942fb0b'::uuid, 'state:me/2019-2020//LD/1261', 3, 'Chaptered'),
    ('4121b285-f0e6-484a-8c88-9e38cc11929f'::uuid, 'state:me/2019-2020//LD/322', 2, 'Item 2, not as filed'),
    ('7b294679-119b-43e2-b40f-7a1ea68d53dc'::uuid, 'state:me/2021-2022//LD/1083', 3, 'Item 3, not as filed'),
    ('8a427dfa-328b-4583-b076-a10846bd576e'::uuid, 'state:me/2021-2022//LD/253', 2, 'Item 2, not as filed'),
    ('187f7085-fc7b-4b5c-8076-f4aa1520c4b2'::uuid, 'state:me/2021-2022//LD/557', 2, 'Item 2, not as filed'),
    ('9c9a8f75-5489-456d-8f60-818633eaf523'::uuid, 'state:me/2021-2022//LD/825', 2, 'Item 2, not as filed'),
    ('1e9c5994-cbf3-4375-b218-b1402ca3b4d0'::uuid, 'state:me/2021-2022//LD/851', 2, 'Item 2, not as filed'),
    ('46243afb-1a0f-4e31-b4f7-d7875d4fd1a4'::uuid, 'state:me/2021-2022//LD/915', 2, 'Item 2, not as filed'),
    ('af8a99dc-b588-4bbc-bff2-b54521ae32bb'::uuid, 'state:me/2023-2024//LD/1008', 2, 'Item 2, not as filed'),
    ('cd2c834f-6088-485a-8100-6c5b21e03e1a'::uuid, 'state:me/2023-2024//LD/123', 2, 'Item 2, not as filed'),
    ('3bd420e6-f9d3-4c3f-be7d-cca1c0e0705c'::uuid, 'state:me/2023-2024//LD/1365', 2, 'Item 2, not as filed'),
    ('60960bd6-5345-4171-a4d7-aa0b40caa516'::uuid, 'state:me/2023-2024//LD/1643', 2, 'Item 2, not as filed'),
    ('a8e10665-6a4a-4740-b03f-487c8aebc176'::uuid, 'state:me/2023-2024//LD/2', 3, 'Item 3, not as filed'),
    ('83f76ac5-a07a-4ca0-ba58-cf61364c187b'::uuid, 'state:me/2023-2024//LD/494', 2, 'Item 2, not as filed');
UPDATE essentials.bill_text_documents d SET version_name = m.new_name
  FROM _me m WHERE d.id = m.id AND d.bill_key = m.bill_key AND d.version_name = 'Introduced'
   AND d.source_url ~ ('[?&]item=' || m.item || '(&|$)');
DO $$
DECLARE n int; b int;
BEGIN
  SELECT count(*) INTO n FROM essentials.bill_text_documents d JOIN _me m ON m.id = d.id AND d.version_name = m.new_name;
  IF n <> 14 THEN RAISE EXCEPTION 'expected 14 renamed rows, found %', n; END IF;
  SELECT count(*) INTO b FROM essentials.bill_text_documents WHERE scope = 'state:me' AND version_name = 'Introduced' AND source_url ~ '[?&]item=([2-9]|1[0-9])(&|$)';
  IF b <> 0 THEN RAISE EXCEPTION '% later Maine papers are still called Introduced', b; END IF;
  RAISE NOTICE 'renamed 14; later papers still called Introduced: 0';
END $$;
COMMIT;
