WITH items AS (
  SELECT v.bill_id FROM essentials.legislative_votes v WHERE v.politician_id = $1 AND v.bill_id IS NOT NULL
  UNION SELECT r.bill_id FROM essentials.legislative_votes v
          JOIN essentials.legislative_roll_calls r ON r.id = v.roll_call_id WHERE v.politician_id = $1
  UNION SELECT b.id FROM essentials.legislative_bills b WHERE b.sponsor_id = $1
  UNION SELECT c.bill_id FROM essentials.legislative_bill_cosponsors c WHERE c.politician_id = $1
  UNION SELECT s.bill_id FROM essentials.legislative_sponsorships s WHERE s.politician_id = $1)
SELECT i.bill_id::text,
       EXISTS (SELECT 1 FROM essentials.bill_subject_tags t WHERE t.bill_id=i.bill_id AND t.subject_key=$2 AND t.status='published') AS new_has,
       EXISTS (SELECT 1 FROM essentials.bill_topic_tags t WHERE t.bill_id=i.bill_id AND t.topic_id=$3::uuid AND t.status='published') AS old_has
  FROM items i WHERE i.bill_id IS NOT NULL
