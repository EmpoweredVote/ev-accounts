-- CA_0753 — a ledger of every LegiScan dataset version our key has been sent, and one gate that refuses a repeat.
--
-- Created 2026-12-17 with Chris Andrews. Steward slot CA_0753.
--
-- WHY
--   LegiScan counts a second getDataset of the same session_id + dataset_hash by our key as a repeat download.
--   It paused the key on 2026-11-13 and suspended dataset access on 2026-12-09 for exactly that; on 2026-12-17 a
--   single repeat (ND 1848) was refused with "Your access to datasets has been suspended because of excessive
--   downloads of unchanged datasets". Both times the cause was the same: "we have no copy" was read as "LegiScan
--   never sent it". Code had four ways to repeat: fetch.py --allow-prod-repeat; the weekly importer on a dry run,
--   on --force, on a session stored with 0 bills, and the week after an import that failed after its download
--   (the dataset is not marked imported, so the next run downloads the same version again).
--
-- WHAT
--   1. ops.legiscan_dataset_served: one row per (session_id, dataset_hash) LegiScan has sent us, or that we asked
--      for. A row is never deleted by code: ev_api may INSERT and set received_at, nothing else.
--   2. ops.legiscan_claim_dataset(session, hash, state, caller): the only way to get permission to call getDataset.
--      It inserts the pair and returns true, or returns false if the pair is already there. It claims BEFORE the
--      call, so a download that fails after the claim still blocks a retry: LegiScan may have counted it.
--      Callers: backend/src/lib/legiscan/client.ts (legiscanDatasetZip) and backend/scripts/lib/legiscan_counted.py
--      (dataset()). legiscanQuery and query() refuse op=getDataset outright.
--   3. ops.legiscan_mark_received(session, hash): stamps received_at once the ZIP is in hand.
--   4. Seed: every pair production knows (essentials.legiscan_dataset_state, the legiscan-datasets bucket,
--      ops.legiscan_archive_hold) and every pair in Chris's Mac cache (.planning/research/legiscan-cache/datasets,
--      each folder's .legiscan.json dataset_hash plus _downloads.log; 265 pairs, the 9000xx Open States folders
--      left out). The Mac list is literal below because no server can read it.
--
-- There is no override. A pair refused here can be had only from the bucket, from a Mac copy, or by LegiScan's
-- written permission (then a migration deletes that one row, quoting the permission in its header).
--
-- SIZE: small (a few hundred rows). OVERWRITES: nothing. New table and functions only.
-- IDEMPOTENT: IF NOT EXISTS, CREATE OR REPLACE, ON CONFLICT DO NOTHING, DROP POLICY IF EXISTS.
-- REVERSAL: DROP FUNCTION ops.legiscan_mark_received(integer, text); DROP FUNCTION ops.legiscan_claim_dataset(integer,
--   text, text, text); DROP TABLE ops.legiscan_dataset_served; (the code then refuses every getDataset: the
--   claim function is missing, and a missing gate fails closed).

BEGIN;

CREATE SCHEMA IF NOT EXISTS ops;

CREATE TABLE IF NOT EXISTS ops.legiscan_dataset_served (
  session_id    integer     NOT NULL CHECK (session_id > 0),
  dataset_hash  text        NOT NULL CHECK (dataset_hash ~ '^[0-9a-f]{6,64}$'),
  state         text        CHECK (state ~ '^[A-Z]{2}$'),
  claimed_at    timestamptz NOT NULL DEFAULT now(),
  -- Who asked: 'legiscan-job', 'federal-votes', 'fetch.py', ... or 'seed:<source>' for rows this file adds.
  caller        text        NOT NULL CHECK (length(caller) BETWEEN 1 AND 120),
  received_at   timestamptz,
  PRIMARY KEY (session_id, dataset_hash)
);

COMMENT ON TABLE ops.legiscan_dataset_served IS
  'Every LegiScan dataset version (session_id + dataset_hash) our key has been sent or asked for (CA_0753). '
  'A pair here is never downloaded again: read the legiscan-datasets bucket. Rows are never deleted by code.';

REVOKE ALL ON ops.legiscan_dataset_served FROM PUBLIC, anon, authenticated, ev_api;
GRANT USAGE ON SCHEMA ops TO ev_api;
GRANT SELECT, INSERT ON ops.legiscan_dataset_served TO ev_api;
GRANT UPDATE (received_at) ON ops.legiscan_dataset_served TO ev_api;

ALTER TABLE ops.legiscan_dataset_served ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS legiscan_dataset_served_ev_api_read ON ops.legiscan_dataset_served;
CREATE POLICY legiscan_dataset_served_ev_api_read ON ops.legiscan_dataset_served
  FOR SELECT TO ev_api USING (true);
DROP POLICY IF EXISTS legiscan_dataset_served_ev_api_insert ON ops.legiscan_dataset_served;
CREATE POLICY legiscan_dataset_served_ev_api_insert ON ops.legiscan_dataset_served
  FOR INSERT TO ev_api WITH CHECK (true);
DROP POLICY IF EXISTS legiscan_dataset_served_ev_api_received ON ops.legiscan_dataset_served;
CREATE POLICY legiscan_dataset_served_ev_api_received ON ops.legiscan_dataset_served
  FOR UPDATE TO ev_api USING (received_at IS NULL) WITH CHECK (true);

CREATE OR REPLACE FUNCTION ops.legiscan_claim_dataset(p_session integer, p_hash text, p_state text, p_caller text)
RETURNS boolean
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH ins AS (
    INSERT INTO ops.legiscan_dataset_served (session_id, dataset_hash, state, caller)
    VALUES (p_session, lower(p_hash), p_state, p_caller)
    ON CONFLICT (session_id, dataset_hash) DO NOTHING
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM ins);
$$;

COMMENT ON FUNCTION ops.legiscan_claim_dataset(integer, text, text, text) IS
  'Permission to call LegiScan getDataset once for this session + hash (CA_0753). true = claimed now, go ahead; '
  'false = already sent or asked for: read the bucket, never LegiScan.';

CREATE OR REPLACE FUNCTION ops.legiscan_mark_received(p_session integer, p_hash text)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = ''
AS $$
  UPDATE ops.legiscan_dataset_served SET received_at = now()
   WHERE session_id = p_session AND dataset_hash = lower(p_hash) AND received_at IS NULL;
$$;

REVOKE ALL ON FUNCTION ops.legiscan_claim_dataset(integer, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION ops.legiscan_mark_received(integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ops.legiscan_claim_dataset(integer, text, text, text) TO ev_api;
GRANT EXECUTE ON FUNCTION ops.legiscan_mark_received(integer, text) TO ev_api;

-- Seed 1: production's imported versions.
INSERT INTO ops.legiscan_dataset_served (session_id, dataset_hash, caller, claimed_at, received_at)
SELECT legiscan_session_id, lower(dataset_hash), 'seed:legiscan_dataset_state', imported_at, imported_at
  FROM essentials.legiscan_dataset_state
 WHERE dataset_hash ~ '^[0-9a-fA-F]{6,64}$'
ON CONFLICT DO NOTHING;

-- Seed 2: every copy in the bucket, <ST>/<session_id>/<hash>.zip or .tar.zst.
INSERT INTO ops.legiscan_dataset_served (session_id, dataset_hash, state, caller, claimed_at, received_at)
SELECT m[2]::integer, lower(m[3]), m[1], 'seed:bucket', o.created_at, o.created_at
  FROM storage.objects o,
       LATERAL regexp_match(o.name, '^([A-Z]{2})/([0-9]+)/([0-9a-fA-F]{6,64})\.(zip|tar\.zst)$') m
 WHERE o.bucket_id = 'legiscan-datasets' AND m IS NOT NULL
ON CONFLICT DO NOTHING;

-- Seed 3: ZIPs held in the database awaiting a save.
INSERT INTO ops.legiscan_dataset_served (session_id, dataset_hash, state, caller, claimed_at, received_at)
SELECT session_id, lower(dataset_hash), state, 'seed:archive_hold', held_at, held_at
  FROM ops.legiscan_archive_hold
ON CONFLICT DO NOTHING;

-- Seed 4: Chris's Mac cache (265 pairs, measured 2026-12-17).
INSERT INTO ops.legiscan_dataset_served (session_id, dataset_hash, state, caller, received_at)
SELECT v.sid, v.h, v.st, 'seed:mac-cache', now()
  FROM (VALUES
  (24, '9a7df78b7adbb586e6bf19bf2bf46ea3', 'KY'),
  (43, '86908e27f402820fd84774347425d182', 'SC'),
  (55, '01ee8dfcbaee1e45f3c5d336f9d17e24', 'TN'),
  (86, '32daa2a8e30b21f970839e85ca72470b', 'KY'),
  (106, '93efb92cab1d91248129671e74259b7c', 'SC'),
  (107, '00f42433913f67a46ae32de2682702ac', 'TN'),
  (355, '8b2b9b2a42e22123b54e58a75da2e1de', 'KY'),
  (356, '5685825a3cf4296f7537359745ed6695', 'KY'),
  (357, 'ba88422e6c5c6b959a955d0bad85952c', 'KY'),
  (962, 'e225116c599000439c6c8665691f59ed', 'KY'),
  (966, '1fad059e3830c6495900d0dd6dc700dc', 'VA'),
  (971, '0dde8c244bd91d036565ea4ae614f22e', 'GA'),
  (972, '06823a756ab30df8a84c641321788c8c', 'KY'),
  (983, 'bd05a15510efd0411d2c9b418e974048', 'SC'),
  (984, '85f20390b2b899b247d91e397aa226dd', 'TN'),
  (985, 'e5568c4dd98ea94c5fb0ac7441cd66eb', 'TX'),
  (992, '32a807bf329a7e29791275e0f3205452', 'AZ'),
  (993, '40e8bf4bc80dff530607313abdcbe545', 'CA'),
  (1000, '7c32784276dee729d865e9590cd8b921', 'IN'),
  (1006, '9ce2538aacdbb60822485d2fce09cf92', 'MA'),
  (1007, 'c42fc173343679d55f63b2c428ba663b', 'MI'),
  (1009, '71da08bf28dcd26c26d7a7598194c276', 'MO'),
  (1014, '48d1ca691ea3d89392739c2fff9fd550', 'NC'),
  (1017, '99c106dc32026b019492aa0f24727b25', 'PA'),
  (1023, '2e9e5144aa083f7677c8d090aa3f4d98', 'WI'),
  (1027, '3139b25133773c85f72dbfccf33eb06a', 'KY'),
  (1035, '1ea063eb464bc15e04e2eae2f7f16226', 'VA'),
  (1041, 'd75686043b53a332685ea828391d8573', 'TX'),
  (1042, '6e2b3a8d46f5bc34141539937535c7ea', 'AZ'),
  (1044, '826b85ab097096ddd4be190906954afe', 'TX'),
  (1047, 'ba5a22f5163399fe2f6bec8e72d7c1b3', 'TX'),
  (1049, '9ec3aa0d01f6a39f9bf3bfad1e5e67bc', 'KY'),
  (1052, '3e716c135aeb7a342d4c65b8154922b4', 'WI'),
  (1067, 'c95226a58c1660717434f4c41806b3f7', 'AZ'),
  (1068, '5e9a17c2777b9b97ad7788d9717fb1eb', 'VA'),
  (1069, 'b013feaef2e31341ce3ddb41acf2b5bb', 'WI'),
  (1070, 'd0698bfc979bd373475bef9c3206692e', 'MO'),
  (1081, 'b701a8dbfaf75bd1445cd7f28a89a242', 'IN'),
  (1094, '633d10ed0c1461ac3f0bf26e4ff6a373', 'MO'),
  (1095, '46feeabdd5d4928ba37b97cc54d23001', 'WI'),
  (1097, 'db822a8ba5f08e415df7352786f9f95b', 'VA'),
  (1102, '1e584be7baab4a5f9af897fd1ed99896', 'AZ'),
  (1103, '7fb4b1dc5fc5a68c84071892ed5b0403', 'KY'),
  (1107, 'fc25a854f1d3691916fdd95e2d00bd89', 'VA'),
  (1113, '26082d9bcb9764a12981dc200837a1eb', 'TN'),
  (1115, '4f843fac5f5e72fd64310a1d75261598', 'TX'),
  (1118, '333246fbe18618459ba4b2b40cb709b7', 'AZ'),
  (1120, '4baea2bdb2cfc3dfd98aa6e40cf90a11', 'CA'),
  (1124, '3b89236cd9df642916571bd04751fba8', 'GA'),
  (1128, 'a935296e4bf77e3264827889fbe9613e', 'IN'),
  (1134, 'dc7df4466c853d3b001a18644e9ba1ab', 'MA'),
  (1135, '0f89bf967cb8dfab47712d117a45daeb', 'MI'),
  (1137, '67f8d407fc3edba6f5b48b6cc1ddc403', 'MO'),
  (1144, '8f5e83122206b6802fbae327f71b5082', 'NC'),
  (1147, '0edfbd3d10339c8cf072e950f8192bd8', 'PA'),
  (1149, '1e25f2d213b7ed05380757de2a0faf6f', 'SC'),
  (1153, '06f6e5c5ad3e405b1bf431844e5472d7', 'WI'),
  (1161, 'b4e38f344e60236669dbdd690d13af16', 'KY'),
  (1177, '2f93e4a082cd4dcad9c20491827db005', 'VA'),
  (1185, '3b8e33eab9a7660f822184c7a0074a24', 'AZ'),
  (1187, '48a324f85c12c45e250a3ac0ed4d1959', 'VA'),
  (1188, '748c6048c5e630c61254b2823e3007b4', 'AZ'),
  (1189, '85dad98db76b604bb31b157ef66f3bd5', 'MO'),
  (1199, 'fa45958b8f3b03c167a92b7f1de8b264', 'IN'),
  (1221, '436a375aa086413e4851c54ece93db4c', 'NC'),
  (1223, 'a60983b3685987cea7c8217144bb3f55', 'NC'),
  (1257, '54e13875cc67d4842b7017aa85f58c5d', 'KY'),
  (1261, '26d66cbfd9798913ab1f8df2e5f5b6c6', 'VA'),
  (1398, '6cd484c0bacfb826842e345f3150cc16', 'AZ'),
  (1400, '8001c96d73676e7a1e23027ab9ba5372', 'CA'),
  (1404, 'c12e6cf11c6c5a100ba4b33dadd20721', 'GA'),
  (1408, '987bbff65a797ead6b9405a435cc39e8', 'IN'),
  (1413, '033493ca2176732194067b2f5e148136', 'MA'),
  (1414, 'edc71cb7f615a0ba3b0e2eb947cc0bbc', 'MI'),
  (1416, 'a8f31406221a147f0bad9661997da49b', 'MO'),
  (1421, 'c9cb84f7aca85931f7d35895ea978afa', 'NC'),
  (1424, '6d908896c3130ec8f71d20131473513d', 'PA'),
  (1426, '1784bf58994f0da8b10c994348fa87e9', 'SC'),
  (1428, 'beb91cf769a682b6c6db101a0f57c6be', 'TN'),
  (1429, '491bf209235edaab852416f523740b34', 'TX'),
  (1432, '75bc82dcaff35418888fe0869d91ff60', 'WI'),
  (1435, '0f28f2be28536b4e03913d72f88a5451', 'US'),
  (1444, 'ba0bac39c1a16e66d8797b537a262448', 'NC'),
  (1445, '4f4d695e7a377393f0fc16f4cacf9cb9', 'NC'),
  (1446, 'be45a5173002817cdbe07c4b5e9ac9c3', 'NC'),
  (1453, '8fc393ab9acb62ea51ad11ceaa45965c', 'WI'),
  (1460, '612313e3251a4699de205a99d0019902', 'MO'),
  (1465, '65c5b33f84d12f63bd11098bed193374', 'MO'),
  (1466, '7892201086f493c5e54558592362223b', 'TX'),
  (1467, '1d56a9d831ee5a8fa91ad8825f8eadac', 'WI'),
  (1469, '5dcf06307e30bf33a2fd68a07087777d', 'FL'),
  (1470, 'b01938a98b9e846470192765a77f20cf', 'KY'),
  (1517, 'a2eed3d7223933c77a66ba7766f61530', 'AZ'),
  (1519, '5f387ac7831c71a18b93b9f9d8c662ed', 'VA'),
  (1526, 'ddef35516d0cacab94bced8f2875a0d0', 'IN'),
  (1530, 'ac5242f0e4f154c763d053773d6e243b', 'MO'),
  (1545, 'ca17101d1ee1a3f0af130a6bf8a9b29d', 'AZ'),
  (1546, '81ad8a070d28043ab3a099be37867e96', 'WI'),
  (1556, 'cba5c075b454181d331aa8c9bf56a414', 'WI'),
  (1557, 'c137fe1d11bf410e8b91cef2ea74ce1c', 'VA'),
  (1578, '9375767662852cccfe8e5be3655bf295', 'IN'),
  (1579, '196f5cb2b665116489beb1da7df8f982', 'MO'),
  (1585, '361c408fdfc04de9382964969ef58a0a', 'KY'),
  (1601, '9959b35f9b3510c8c261c94f3d5c76b2', 'VA'),
  (1602, '65e400fdc32cac2cf775aa4ad1eba781', 'FL'),
  (1603, '47fe2798e78e850bf984280d7541ff1f', 'NC'),
  (1606, 'e6d942927cf5a1ee84955fbd8ef360b1', 'NC'),
  (1607, 'fc4eb3ea11c3208e17210bff23cc459e', 'VA'),
  (1608, 'f07c2e26578db9db7daa683cfa054190', 'MO'),
  (1609, 'e1b9fff234b5f47ffa3a9a9d8ebd3785', 'NC'),
  (1610, '9ab7b272406b7473dfbadf1605ffc471', 'TN'),
  (1611, '7d0c0d95fa67626f3c6abdd17b6174c9', 'TX'),
  (1614, '4267d5dc47b0189172d4ffbfc69cc321', 'GA'),
  (1618, '2cfb4e065757064475a6f1cc5525d5bc', 'GA'),
  (1623, '873c9c8ce5d5cc68ed5189e116295bea', 'AZ'),
  (1624, 'b42df4087677a62e0fbe86f4e0b11b47', 'CA'),
  (1631, '950f737846e043bf6624b0c530b9d28c', 'IN'),
  (1637, '4eb53b782656366131e71a6afa45fe24', 'MA'),
  (1638, '46893ff98378f7768d2b0e2512cabdda', 'MI'),
  (1640, '3dedb4f4dcb420b63f990ff8951f6b78', 'MO'),
  (1645, 'ff41b1dab3fa041f35a9551dca694e6f', 'NC'),
  (1648, '0a631e1599d9c5a6ff26ff763a00d50e', 'PA'),
  (1650, '2663cbd5af0508bc6df6fc7729acdf44', 'SC'),
  (1655, '9730c6a9a2f775868cbbc935eceeff21', 'WI'),
  (1658, '3688336e45fafbc874a76092554ca5bf', 'US'),
  (1660, 'e2044d7b0ef3af6078ee8150a5702430', 'KY'),
  (1664, '3726a9ccfca7731667ec735b981179d0', 'KY'),
  (1707, '885d11412479555e7adc20f3d356b403', 'VA'),
  (1708, '1102bea7c79f7db6d68d8657b0efa404', 'KY'),
  (1709, 'd2c8c7de762ca3887003cbbfb6de0543', 'FL'),
  (1711, 'aa039acd7f54a69a04c6f958d865f319', 'MO'),
  (1717, '58bf53e642a400d8203fb67d273befb6', 'AZ'),
  (1718, '637da94dbec903221e96710a87819a98', 'VA'),
  (1719, '8bf8ea3b462f0ee5f8437d98c4e12e25', 'IN'),
  (1720, 'eb66c79dc76135e8f2f13d0d1f7783eb', 'MO'),
  (1737, '9886664931a7e2696103a4b4fa704422', 'WI'),
  (1738, '1ecc770f3618a21df6c28b15c5f760c7', 'GA'),
  (1747, '7c68920b3bffe9dd955fb3d7deff2123', 'KY'),
  (1758, 'b6602f51b3c861ec29d2b2d3ab907e41', 'MO'),
  (1759, '8b25e4a75b86cf56b6e71054180889bd', 'VA'),
  (1760, 'dff9916c80aac1d16bcb34219b9e140b', 'VA'),
  (1762, 'f69ba9610238ff7b5edc4810dbfdfd28', 'FL'),
  (1774, '320b1164fade06439270566ed53bbaa3', 'MO'),
  (1776, '1c9349819188a6e4a12a2016cdde080a', 'TX'),
  (1777, '8f38e2e583e703ebbbb5b6b0f5be78d4', 'TN'),
  (1784, 'f8ba5d7af8503718840109368899c738', 'SC'),
  (1786, '7405a3a7cb4cd81f020d33720e289aad', 'GA'),
  (1790, 'b5f39eb99c772da983fd7592f1a7470e', 'MO'),
  (1791, '48ae3222e08e6cd730ef7c818d467561', 'CA'),
  (1794, '23b2d3d502c54f1c49fc39a82e00cf83', 'AZ'),
  (1802, '630c36b935a4dc492fe451394a2acca8', 'IN'),
  (1807, 'ded148943f092114fea3e88395da90d4', 'MA'),
  (1808, '8da085c49060f8900be40b7dcc1ef43d', 'MI'),
  (1814, '0316aad1bb5a1501a387cd3473db7c10', 'NC'),
  (1817, '5cda157f7a9e00f9f19e63b64acd1d0f', 'PA'),
  (1821, '0b9666fbea947354d1d3b0c6967f93b5', 'WI'),
  (1823, '1e5b1b2ba95b960a300ad04616c936b5', 'US'),
  (1828, '50f4fbdbed61ea92b79389336be77582', 'VA'),
  (1829, 'af721e377dc107dbcdf46372381b708d', 'WI'),
  (1832, '5da01e93526f28e12495157835ebd38b', 'FL'),
  (1840, '1b91215c5eee86d0a91771191ab54ed7', 'AZ'),
  (1841, '27088f485e6a9a7a8893c716a20da6c4', 'FL'),
  (1842, 'c3cbb3ca03fb4460072ac4d72e0edb70', 'MO'),
  (1844, 'bf74e1a34434a98e00bc9886c8b91297', 'TX'),
  (1845, '436eec0d2e00f3ac38b3229abbdd35c6', 'VA'),
  (1847, '97f685050b0ca4c562d23e482540607e', 'TX'),
  (1849, '53a390ecdd4f2defaa7705db6e3c9525', 'KY'),
  (1850, '1c3206be4cbdadc3042e1a0285a01221', 'TX'),
  (1853, '150cf71fd1cd9315ed671e47197a5945', 'KY'),
  (1917, 'bfa809d9490a5964d37fb397a826e76e', 'FL'),
  (1918, '5b6109d573940e13924997957e37ab0e', 'VA'),
  (1919, '287ce15ccfd5000e79fddefa54c129ce', 'GA'),
  (1947, '8a159197a5deeac1efe4ed171f58d556', 'AZ'),
  (1955, '75e413f5ca239b8febd06b61ee024b11', 'IN'),
  (1957, 'b95610da87a5fe092af26017930fc6db', 'MO'),
  (1975, 'dfc62d4f7c94f77fe5ca2267d61e4ad5', 'VA'),
  (1976, '8a7ff2b717077acba64d1b5f3d4064d4', 'FL'),
  (1980, '98f496fbb78de8c035c35dc734acc1f9', 'FL'),
  (1986, 'e11ce889cce64c58aaf83d6a171b46ab', 'MN'),
  (1987, '3b3c78e7f39ec997fb102c21e9485053', 'FL'),
  (1988, 'c9646a338c42a9913dabbfd6fb0dbd23', 'VA'),
  (1990, 'fc33a4c5d74faf06753536d4be313c67', 'IN'),
  (1993, '7703bfdf3f1c8d35347de95722ad989c', 'KY'),
  (1995, '8fc232ad52a16a49dfa150979e798c98', 'MO'),
  (2002, '20982c1d41e2bfd6aa2f0b0e9643154a', 'TN'),
  (2003, '6913b0f52a76cc5828b921a92147feab', 'TX'),
  (2007, 'e2ab13ae32a71e3c363e4416b65b0685', 'SC'),
  (2008, 'f04063c97c50d2a6cd165266ed9c64db', 'GA'),
  (2010, '87c97b1ce7d67353d3e82c1fe2b440f1', 'AZ'),
  (2012, 'b9a5c7f8c7e811e66ec09c24c07bbe33', 'MO'),
  (2013, 'c7f6003059f101ea484f27eb8bf3e10e', 'ME'),
  (2016, '94f3be96ad8811bd7fe60c3eb2e25e38', 'CA'),
  (2021, '0f8e0782e07e891af4e6d600ac9b2681', 'IN'),
  (2024, '0a456dbacafa081223559cdbf12833f2', 'KY'),
  (2026, '9594968099eafb238dcd2f95aa6ec403', 'MA'),
  (2027, '0b6a7a45a1de93633887ff63c2dfbea9', 'MI'),
  (2032, 'eba8fdd35a0e7b14a85cfcb55cdc517f', 'NC'),
  (2035, '10b70c948521a0e873a6da76fb1af543', 'PA'),
  (2039, '65cba449be07bb051fe35eda96e88b09', 'WI'),
  (2041, '08c83868853f0bee31337456c35bdddd', 'US'),
  (2042, 'c7024c790932046fb0dc4680e35c9872', 'FL'),
  (2045, 'c6e58c648e5c6099a90276863b17127d', 'PA'),
  (2047, 'd4a8b4dbdc93f10f50e35e4ff0330447', 'FL'),
  (2052, 'b80a7c6c139b446d7e847b58deaf91a7', 'TX'),
  (2058, '08fb1572d6149c4d08a9e1a76c6e5504', 'TX'),
  (2059, '30487c6b5793adebffa1adb2fd2c9352', 'FL'),
  (2098, 'ca56026d424c8a899f9b5beea23e831f', 'VA'),
  (2101, 'ba2c81915958c10c8271345af9b06cc6', 'WI'),
  (2102, '60b84d4c3c2a4e91ce6b36dc990d4cf2', 'TX'),
  (2105, 'b89abeea72d65daf72dc79271e3f4160', 'FL'),
  (2106, '2f41862fc5de2f93f2be1ec0f31e7971', 'IN'),
  (2108, '5faaf3107afeae1cec391d9c90a7a8ef', 'TX'),
  (2110, '12f2e6fc4500c351245710cf76e3c11e', 'AZ'),
  (2113, '680d9e9972df1d4f603225c47855d75d', 'VA'),
  (2114, '10ea15c4e00e5841070aebd7d69f51a8', 'GA'),
  (2120, '105cab3e200d99c4e5fe89607c2e24e2', 'KY'),
  (2122, 'a0c20abca02fc8f189c4d67d07991647', 'MO'),
  (2135, '2d5a454fd06a8bda71150f2e54e6dfeb', 'FL'),
  (2137, '920b7a4e513e1423a48d096268243109', 'UT'),
  (2139, '29e857a95a45cb58fc38b4acf31e4331', 'VA'),
  (2143, '0a538d261987f00f18eef9253e1bce8b', 'IN'),
  (2149, '8735ba8e670e6123e238f69a175b7d23', 'VA'),
  (2151, '844c8ac087598b942d1d34c10a549767', 'MN'),
  (2155, '8d1084bafd42ea46d9933c018c6151ec', 'AZ'),
  (2160, 'b2f58cc9ef270f42a881a6f52f91ce04', 'TX'),
  (2161, '19b5943b15045c84220e5ef21f1cc8eb', 'TN'),
  (2166, 'abdf16b3217bbab20694ab26954b12a4', 'WA'),
  (2167, '81d453d0bc4dcd9376d463b231b648c5', 'GA'),
  (2168, '0b260b195cee18e1968b6ac1b55a9dd9', 'ID'),
  (2169, 'b889101818f202cef760501c1bf44056', 'MO'),
  (2172, '23106917b6c9dd56ed82ab68c5f8a60e', 'CA'),
  (2179, 'f233057b829ae06f1ee20800e53e76e1', 'KY'),
  (2181, '6bf225482653010109515fd15b47391b', 'ME'),
  (2182, 'abecbddec0ec407951fdee5192326471', 'MA'),
  (2183, '32a8ba1b0983a3c390344275b8a5cc17', 'MI'),
  (2189, '61c21b7348f6323e9467388d6d0107d3', 'NC'),
  (2192, '6c596b205b5e64ecfed29bd3bf0ccafb', 'PA'),
  (2194, '2cb51f23b485a384cadab72785a7f7db', 'SC'),
  (2197, '5edcb7acfb122db6acfb483715465206', 'WI'),
  (2199, '11b9c29d72e860562773e3a6cb0b8938', 'US'),
  (2203, '78bde2251fdb34644fe37695a8864473', 'FL'),
  (2204, '871973e867e0143ced9bd4404174dbd5', 'FL'),
  (2212, '30bb89f1154b44f32a16470e333549bd', 'FL'),
  (2214, 'b13a2763f5dc16c169bb6fa852a2a51b', 'UT'),
  (2216, 'da5b0a157c2fa405f7fe706aa2309b7c', 'MO'),
  (2220, '5fb8e744e78717943ceff106df00b60a', 'FL'),
  (2221, '40b9164e1f5d850f4ab395bf67040e59', 'TX'),
  (2223, '24b99c05036102b915c9ae7794ad645b', 'TX'),
  (2226, '65a76664534748060684b47c5e15a2c1', 'MO'),
  (2234, 'a1695343d3c36b5d914e77d5694c6c7f', 'IN'),
  (2235, '83f2c678f12c01973028288d930b4e44', 'AZ'),
  (2237, '82d2ea17ed138751acdda594b8ab7633', 'VA'),
  (2239, '1ba5bf09a1c8f0bcf6762af179acc365', 'MO'),
  (2246, '8c63f45c94a34d40a5c52b7b0906cd59', 'ID'),
  (2247, '449e1bf2d1f78e3806548712816ea5bb', 'KY'),
  (2252, '6f8a4bb495681282ad830474dd16e520', 'OR'),
  (2257, 'b6fa83fd0225f34b3676c8074294f373', 'VA'),
  (2259, '84bdca0e674b8aab3fb04fd820204c32', 'FL'),
  (2260, '3730d3aa9dced735b0e0266ac1e93be4', 'FL'),
  (2264, '2d9b2ed7185f1d593f42742e8f383beb', 'WI'),
  (2266, '2e8ddc96600ea6165bb74201232d584d', 'FL'),
  (2267, 'c8ed4dedc1e8b7b507ff38e9c945d8f9', 'FL'),
  (2268, 'a738ee63a267d550a08dea1fc4a49357', 'GA'),
  (2270, 'fe4e3c7f5ca6b12593eb67bd5e0d9ded', 'VA'),
  (2274, '2467d74251f34ef735157dfcb053bd8e', 'NC')
  ) AS v(sid, h, st)
ON CONFLICT DO NOTHING;

-- Post-verify, with positive controls.
DO $$
DECLARE
  n_state_missing int;
  n_mac int;
  first_claim boolean;
  second_claim boolean;
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'ops.legiscan_dataset_served'::regclass) THEN
    RAISE EXCEPTION 'CA_0753: RLS is not enabled on ops.legiscan_dataset_served';
  END IF;
  IF has_table_privilege('anon', 'ops.legiscan_dataset_served', 'SELECT')
     OR has_table_privilege('authenticated', 'ops.legiscan_dataset_served', 'SELECT') THEN
    RAISE EXCEPTION 'CA_0753: anon or authenticated can read the ledger';
  END IF;
  -- The point of the ledger: code can never forget a pair.
  IF has_table_privilege('ev_api', 'ops.legiscan_dataset_served', 'DELETE')
     OR has_table_privilege('ev_api', 'ops.legiscan_dataset_served', 'TRUNCATE')
     OR has_column_privilege('ev_api', 'ops.legiscan_dataset_served', 'dataset_hash', 'UPDATE')
     OR has_column_privilege('ev_api', 'ops.legiscan_dataset_served', 'session_id', 'UPDATE') THEN
    RAISE EXCEPTION 'CA_0753: ev_api can delete or rewrite ledger rows';
  END IF;
  IF NOT (has_table_privilege('ev_api', 'ops.legiscan_dataset_served', 'INSERT')
          AND has_function_privilege('ev_api', 'ops.legiscan_claim_dataset(integer, text, text, text)', 'EXECUTE')
          AND has_function_privilege('ev_api', 'ops.legiscan_mark_received(integer, text)', 'EXECUTE')) THEN
    RAISE EXCEPTION 'CA_0753: ev_api cannot claim';
  END IF;
  IF has_function_privilege('anon', 'ops.legiscan_claim_dataset(integer, text, text, text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'CA_0753: anon can claim';
  END IF;

  -- Every imported version is in the ledger.
  SELECT count(*) INTO n_state_missing FROM essentials.legiscan_dataset_state s
   WHERE NOT EXISTS (SELECT 1 FROM ops.legiscan_dataset_served l
                      WHERE l.session_id = s.legiscan_session_id AND l.dataset_hash = lower(s.dataset_hash));
  IF n_state_missing > 0 THEN RAISE EXCEPTION 'CA_0753: % imported versions missing from the ledger', n_state_missing; END IF;
  -- The Mac seed landed (a pair also seeded from production keeps its earlier caller, so count presence).
  SELECT count(*) INTO n_mac FROM ops.legiscan_dataset_served l
   WHERE (l.session_id, l.dataset_hash) IN ((1848, '333abf543389d806200d3832cf2a55aa'), (2214, 'b13a2763f5dc16c169bb6fa852a2a51b'));
  IF n_mac <> 2 THEN RAISE EXCEPTION 'CA_0753: expected ND 1848 and UT 2214 in the ledger, found %', n_mac; END IF;

  -- Control: a fresh pair is claimed once, then refused. Session 899753 is far above any real LegiScan session.
  IF EXISTS (SELECT 1 FROM ops.legiscan_dataset_served WHERE session_id = 899753) THEN
    RAISE EXCEPTION 'CA_0753: control session 899753 is a real row; pick another';
  END IF;
  first_claim  := ops.legiscan_claim_dataset(899753, 'ABCDEF0123', 'ZZ', 'CA_0753 control');
  second_claim := ops.legiscan_claim_dataset(899753, 'abcdef0123', 'ZZ', 'CA_0753 control');
  IF first_claim IS NOT TRUE THEN RAISE EXCEPTION 'CA_0753: a fresh pair was not claimed'; END IF;
  IF second_claim IS NOT FALSE THEN RAISE EXCEPTION 'CA_0753: a repeat (case differs) was not refused'; END IF;
  -- A known served pair is refused.
  IF ops.legiscan_claim_dataset(1848, '333abf543389d806200d3832cf2a55aa', 'ND', 'CA_0753 control') THEN
    RAISE EXCEPTION 'CA_0753: ND 1848 (served) was claimable';
  END IF;
  DELETE FROM ops.legiscan_dataset_served WHERE session_id = 899753;

  RAISE NOTICE 'CA_0753: ledger holds % pairs', (SELECT count(*) FROM ops.legiscan_dataset_served);
END $$;

COMMIT;
