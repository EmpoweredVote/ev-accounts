-- CA_0773 — point photo_custom_url at the stored portrait for Jeannine Wisnosky Stehlin (Culver City) and Jose Ugarte
-- (Los Angeles). Approved by Chris Andrews 2026-12-22.
--
-- WHY. Both have a politician_images row but a NULL photo_custom_url, so check:headshot-column fails and the nightly photo
--   check reads the source web page instead of the picture. Both stored files were opened 2026-12-22: 600x750 portraits.
-- OVERWRITES politicians.photo_custom_url: NULL for both.
-- ROLLBACK: set photo_custom_url back to NULL for the two ids.

BEGIN;

DO $$
DECLARE n int;
BEGIN
  UPDATE essentials.politicians p SET photo_custom_url = i.url
    FROM essentials.politician_images i, (VALUES
      ('9cacca58-d29a-42ef-92a1-027af917fcf7'::uuid, 'Jeannine Wisnosky Stehlin'),
      ('a25fea2b-2328-42d7-bb78-5b134a469af1'::uuid, 'Jose Ugarte')) AS v(id, name)
   WHERE p.id = v.id AND p.full_name = v.name AND p.photo_custom_url IS NULL AND i.politician_id = p.id
     AND i.url LIKE '%/politician_photos/' || p.id::text || '-headshot.jpg';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'CA_0773: % of 2 profiles updated', n; END IF;
END $$;

COMMIT;
