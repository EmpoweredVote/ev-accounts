-- CA_0531_va_legiscan_ids_sitting_by_seat.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-06.
-- APPLIED to prod 2026-12-06 on Chris's yes (apply-migration-file.mjs; gate passed: 108 rows). Guards watched failing first:
-- an id held by someone else (Rasoul's 16093 on Rouse) and a second id on Garrett without his exemption each failed PRE.
-- Loads then applied: legiscan-member-fill.ts --from-disk 2149 (votes 0 -> 257,162 for 94 people; cosponsor rows
-- offered 8,588; sponsors filled 2,366; read back by session_id 257,162). Then 2237 on 2026-12-07 00:18 UTC (dataset
-- 82d2ea17ed138751acdda594b8ab7633, the hash the weekly job loaded): votes 0 -> 346,203 for 108 people; cosponsor rows
-- offered 8,964; sponsors filled 2,746; 0 bills missing, 0 sponsor conflicts; read back by session_id 346,203 / 108.
-- IO (pg_stat_statements, the vote INSERT): +130,932 shared blocks read (~1.0 GB) for +345,000 rows = 0.38 blocks/row;
-- database 40,452,762,771 -> 40,504,003,731 bytes (+51 MB).
--
-- =============================================================================
-- CA_0531: trusted LegiScan ids for 108 sitting Virginia legislators, paired by seat
-- =============================================================================
-- WHY: bill-history task 35 (.planning/todos/2026-12-06-bill-history-35-legiscan-ids-all-states.md; findings
-- .planning/research/bill-history/33-ut/findings.md). 108 of Virginia's 139 sitting legislators had NO `legiscan` row
-- in the id map, so none of their LegiScan votes or sponsorships for 2025 (session 2149) and 2026 (2237) are stored.
-- Cause: the importer's October name rule compared politicians.first_name exactly, and ours holds the middle initial
-- ("Aaron R."), so LegiScan's "Aaron" never matched. The seat rule that replaced it (pairLegiscanPerson) never ran on
-- Virginia, because the importer bridges people only while loading a changed dataset.
--
-- EVIDENCE: the importer's own rule, run read-only over LegiScan's people files for VA 2149 and 2237 as saved on disk
-- (.planning/research/legiscan-cache/datasets/VA-2149, VA-2237; hash.md5 equals legiscan_dataset_state, i.e. the very
-- datasets the weekly job loaded; no LegiScan query). For each row: LegiScan seat = a seat the politician holds or held
-- (office_terms or legislative_service); family name agrees; exactly one politician qualifies; the politician holds a
-- seat-matched Open States id. Every person printed, pairs and refusals.
--   Positive control: the 53 records (person x session) ALREADY linked in those files: the rule pairs 49 with the same politician, 0 with
--   anyone else, refuses 4 (Bagby, Hashmi x2, Don Scott: LegiScan prints a stale seat, or a second Scott sat in HD-88).
--   88 of the 108 pair in both sessions; 19 only in 2237 (they joined in 2026); 1 only in 2149 (Bennett-Parker: her
--   2237 record says "Sen SD-005", a LegiScan error; she sits in SD-39; 2149 Rep HD-045 pairs her House history).
--   Each LegiScan id pairs with one politician in both sessions; no politician pairs with two ids except Bulova (below).
--   Six first names differ only as nicknames or spelling (Bill/William Wiley, Charlie/Charles Schmidt, Dave/David
--   Marsden, Marty/Fernando Martinez, C.E./C. E. Hayes, J.J./JJ Singh).
--
-- 🔴 REFUSED (namesake, a lead, not a link): LegiScan 673 "David Bulova" Rep HD-011 in 2237 pairs with Gretchen M. Bulova
--   (HD-11) by seat + family name. He held the seat before her; she has her own id 26610 in the same file. Seat + family
--   name is a lead, never a link by itself (CA_0524: Baird, Bauer).
-- NOT WRITTEN (no pair): Emily M. Jordan (SD-17). The only LegiScan person at SD-017 is 19473 "Emily Brewer". Same first
--   name, different family name; unproven. A lead for a hand check on the Senate of Virginia's own pages.
-- ⚠ Thomas A. Garrett, Jr. already holds LegiScan 18307 (his US House record, legiscan-session-people). His Virginia House
--   record is 13783 (Rep HD-056, both sessions). He will hold two legiscan ids, as Braun does (CA_0524): the member-ids
--   health count "people with two ids of one type" goes up by one.
--
-- WHAT THIS DOES: inserts 108 legislative_politician_id_map rows, id_type 'legiscan', match_method 'seat'. Overwrites
--   nothing. Idempotent: a re-run inserts 0 rows and the gate passes. Votes and sponsorships load afterwards with
--   scripts/bill-history/legiscan-member-fill.ts --from-disk for sessions 2149 and 2237.
--
-- GATE: before — no id is linked to anyone else; no person already holds a legiscan id (except Garrett's 18307); every
--   person holds a current Virginia legislative seat and a seat-matched Open States id. After — all 108 rows present,
--   each id on exactly one politician.
--
-- Rows (LegiScan id, LegiScan name -> ours):
--   24780  Aaron Rouse                  -> Aaron R. Rouse
--   24976  Adele McClure                -> Adele Y. McClure
--   21450  Alex Askew                   -> Alex Q. Askew
--   13732  Alfonso Lopez                -> Alfonso H. Lopez
--   24988  Amy Laufer                   -> Amy J. Laufer
--   23028  Anne Ferrell Tata            -> Anne Ferrell H. Tata
--   24970  Atoosa Reaser                -> Atoosa R. Reaser
--   13742  Barbara Favola               -> Barbara A. Favola
--   1478   Betsy Carr                   -> Betsy B. Carr
--   24986  Bonita Anthony               -> Bonita G. Anthony
--   23032  Briana Sewell                -> Briana D. Sewell
--   13743  Bryce Reeves                 -> Bryce E. Reeves
--   18551  C.E. Hayes                   -> C. E. Hayes, Jr.   (first name differs: nickname)
--   26612  Charlie Schmidt              -> Charles H. Schmidt, Jr.   (first name differs: nickname)
--   894    Charniele Herring            -> Charniele L. Herring
--   13730  Chris Head                   -> Christopher T. Head
--   19453  Danica Roem                  -> Danica A. Roem
--   19471  David Reid                   -> David A. Reid
--   17821  David Suetterlein            -> David R. Suetterlein
--   712    Dave Marsden                 -> David W. Marsden   (first name differs: nickname)
--   25008  Debra Gardner                -> Debra D. Gardner
--   1465   Delores McQuinn              -> Delores L. McQuinn
--   24989  Destiny LeVere Bolling       -> Destiny L. LeVere Bolling
--   23033  Elizabeth Bennett-Parker     -> Elizabeth B. Bennett-Parker
--   19440  Elizabeth Guzman             -> Elizabeth R. Guzman
--   24376  Ellen McLaughlin             -> Ellen H. McLaughlin
--   25046  Eric Phillips                -> Eric J. Phillips
--   24972  Marty Martinez               -> Fernando J. Martinez   (first name differs: nickname)
--   17746  Glen Sturtevant              -> Glen H. Sturtevant, Jr.
--   26610  Gretchen Bulova              -> Gretchen M. Bulova
--   25039  Hillary Pugh Kent            -> Hillary Pugh Kent
--   24377  Holly Seibold                -> Holly M. Seibold
--   23016  Otto Wachsmann               -> Howard Otto Wachsmann, Jr.
--   16072  Hyland Fowler                -> Hyland F. Fowler, Jr.
--   13746  Israel O'Quinn               -> Israel D. O'Quinn
--   26302  J.J. Singh                   -> JJ Singh   (first name differs: nickname)
--   23040  Jackie Glass                 -> Jackie Hope Glass
--   16092  James Leftwich               -> James A. Leftwich, Jr.
--   1479   James Morefield              -> James W. Morefield
--   23002  Jason Ballard                -> Jason S. Ballard
--   756    Jeion Ward                   -> Jeion A. Ward
--   17727  Jennifer Boysko              -> Jennifer B. Boysko
--   19452  Jennifer Carroll Foy         -> Jennifer D. Carroll Foy
--   17793  Jeremy McPike                -> Jeremy S. McPike
--   26516  Jessica Anderson             -> Jessica L. Anderson
--   26525  John Chilton McAuliff        -> John C McAuliff
--   20158  Joseph McNamara              -> Joseph P. McNamara
--   24977  Joshua Cole                  -> Joshua G. Cole
--   26528  Justin Pence                 -> Justin L. Pence
--   26524  Karen Hamilton               -> Karen Fleming Hamilton
--   26517  Karen Carnegie               -> Karen Robins Carnegie
--   19445  Karrie Delaney               -> Karrie K. Delaney
--   19508  Kathy Tran                   -> Kathy KL Tran
--   24978  Katrina Callsen              -> Katrina E. Callsen
--   19454  Kelly Convirs-Fowler         -> Kelly K. Convirs-Fowler
--   773    Louise Lucas                 -> L. Louise Lucas
--   17733  Lashrecse Aird               -> Lashrecse D. Aird
--   26523  Lily Franklin                -> Lily V. Franklin
--   892    Luke Torian                  -> Luke E. Torian
--   26324  Luther Cifers                -> Luther H. Cifers, III
--   772    Mamie Locke                  -> Mamie E. Locke
--   17806  Marcia Price                 -> Marcia S. Price
--   16061  Marcus Simon                 -> Marcus B. Simon
--   26611  Margaret Franklin            -> Margaret Angela Franklin
--   26522  Mark Downey                  -> Mark C. Downey
--   783    Mark Obenshain               -> Mark D. Obenshain
--   18932  Mark Peake                   -> Mark J. Peake
--   24974  Michael Jones                -> Michael J. Jones
--   13739  Michael Webert               -> Michael J. Webert
--   23018  Mike Cherry                  -> Mike A. Cherry
--   23034  Nadarius Clark               -> Nadarius E. Clark
--   1472   Patrick Hope                 -> Patrick A. Hope
--   17728  Paul Krizek                  -> Paul E. Krizek
--   24975  Phil Hernandez               -> Phil M. Hernandez
--   22995  Phillip Scott                -> Phillip A. Scott
--   765    Creigh Deeds                 -> R. Creigh Deeds
--   26630  Kirk McPike                  -> R. Kirk McPike
--   758    Lee Ware                     -> R. Lee Ware
--   24987  Rae Cousins                  -> Rae C. Cousins
--   16261  Richard Sullivan             -> Richard C. Sullivan, Jr.
--   794    Richard Stuart               -> Richard H. Stuart
--   16226  Robert Bloxom                -> Robert S. Bloxom, Jr.
--   21409  Rodney Willett               -> Rodney T. Willett
--   24980  Rozia Henson                 -> Rozia A. Henson, Jr.
--   24981  Russet Perry                 -> Russet W. Perry
--   776    Ryan McDougle                -> Ryan T. McDougle
--   19465  Schuyler VanValkenburg       -> Schuyler T. VanValkenburg
--   1477   Scott Surovell               -> Scott A. Surovell
--   21413  Scott Wyatt                  -> Scott A. Wyatt
--   21444  Shelly Simonds               -> Shelly A. Simonds
--   26518  Stacey Annie Carroll         -> Stacey A. Carroll
--   24983  Stella Pekarsky              -> Stella G. Pekarsky
--   22910  Travis Hackworth             -> T. Travis Hackworth
--   23029  Tara Durant                  -> Tara A. Durant
--   706    Terry Kilgore                -> Terry G. Kilgore
--   16075  Terry Austin                 -> Terry L. Austin
--   13783  Thomas Garrett               -> Thomas A. Garrett, Jr.
--   760    Thomas Wright                -> Thomas C. Wright, Jr.
--   25020  Tim Griffin                  -> Timothy P. Griffin
--   16765  Todd Pillion                 -> Todd E. Pillion
--   11026  Tony Wilt                    -> Tony O. Wilt
--   26530  Virgil Thornton              -> Virgil Gene Thornton, Sr.
--   759    Vivian Watts                 -> Vivian E. Watts
--   21449  Wendell Walker               -> Wendell S. Walker
--   25037  Will Davis                   -> Will P. Davis
--   22455  Bill Wiley                   -> William D. Wiley   (first name differs: nickname)
--   11333  William Stanley              -> William M. Stanley, Jr.
--   23019  Wren Williams                -> Wren M. Williams

BEGIN;

CREATE TEMP TABLE ca0531_rows (legiscan_id text, pid uuid, sitting boolean, src text) ON COMMIT DROP;
INSERT INTO ca0531_rows VALUES
  ('24780', '51547ab6-fee3-42c6-8418-f6fe7b67ee93', true, 'legiscan-state-people datasets on disk (2149 Sen SD-007; 2237 Sen SD-022); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24976', '8461412e-6413-4f44-ae5e-b7c8e7f736a5', true, 'legiscan-state-people datasets on disk (2149 Rep HD-002; 2237 Rep HD-002); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('21450', '9e843c9d-bd2e-431f-969f-63372d0274ca', true, 'legiscan-state-people datasets on disk (2149 Rep HD-095; 2237 Rep HD-095); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('13732', '5b7f3c42-b1a2-4dbc-870b-7f1a96a7f4ba', true, 'legiscan-state-people datasets on disk (2149 Rep HD-049; 2237 Rep HD-003); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24988', '80b9fe48-9f8c-4585-91ab-4d0ed1bc2229', true, 'legiscan-state-people datasets on disk (2149 Rep HD-055; 2237 Rep HD-055); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23028', '4eac03a8-a742-4dd9-8cdb-4f466df2fd24', true, 'legiscan-state-people datasets on disk (2149 Rep HD-082; 2237 Rep HD-099); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24970', 'b8856cc7-d711-436d-96b3-f0cbd352350a', true, 'legiscan-state-people datasets on disk (2149 Rep HD-027; 2237 Rep HD-027); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('13742', '3efead48-af98-401f-b01e-00ca9590cc3f', true, 'legiscan-state-people datasets on disk (2237 Sen SD-040); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('1478', 'a1e1e5e6-661e-4bea-b29a-06eeb2dcba14', true, 'legiscan-state-people datasets on disk (2149 Rep HD-069; 2237 Rep HD-078); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24986', 'fe47cdc4-c16b-446c-b674-82fdc074370d', true, 'legiscan-state-people datasets on disk (2149 Rep HD-092; 2237 Rep HD-092); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23032', '77ce6e63-7379-4c8a-9038-5c708510d6cc', true, 'legiscan-state-people datasets on disk (2149 Rep HD-051; 2237 Rep HD-025); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('13743', 'eedc8e98-44ea-4dd0-9fc1-c83492e0d379', true, 'legiscan-state-people datasets on disk (2149 Sen SD-017; 2237 Sen SD-028); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('18551', '52c621b5-2795-47cf-a7eb-8a815b3790d2', true, 'legiscan-state-people datasets on disk (2149 Rep HD-077; 2237 Rep HD-091); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26612', 'bf2a6480-5ac9-421c-b14d-710b86fc89c1', true, 'legiscan-state-people datasets on disk (2237 Rep HD-077); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('894', '51f5dd85-abb6-4f50-bcb9-e5e6b82376b7', true, 'legiscan-state-people datasets on disk (2149 Rep HD-046; 2237 Rep HD-004); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('13730', '7eba070e-c4ed-404b-8a74-01794b2bd9ed', true, 'legiscan-state-people datasets on disk (2149 Sen SD-003; 2237 Sen SD-003); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('19453', '2d726661-e210-42f3-8454-3cf2d3ecf811', true, 'legiscan-state-people datasets on disk (2149 Sen SD-030; 2237 Sen SD-030); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('19471', '5061959c-b625-4b7a-b17f-a1291c50d001', true, 'legiscan-state-people datasets on disk (2149 Rep HD-032; 2237 Rep HD-028); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('17821', '8ed24df0-2a89-45d2-a236-1fe339b2a11c', true, 'legiscan-state-people datasets on disk (2149 Sen SD-019; 2237 Sen SD-004); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('712', '8db8b2e3-9160-4c14-9b47-707a7a27e4ab', true, 'legiscan-state-people datasets on disk (2149 Sen SD-037; 2237 Sen SD-035); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('25008', '08284136-be31-4d86-bf77-73c900026ade', true, 'legiscan-state-people datasets on disk (2149 Rep HD-076; 2237 Rep HD-076); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('1465', '980c9e90-4249-4a48-a777-5f37dd4d52b1', true, 'legiscan-state-people datasets on disk (2149 Rep HD-070; 2237 Rep HD-081); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24989', '26f9a670-60df-4826-8d48-d48629341718', true, 'legiscan-state-people datasets on disk (2149 Rep HD-080; 2237 Rep HD-080); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23033', '612b8663-46c6-4f34-887d-0dadd06dd194', true, 'legiscan-state-people datasets on disk (2149 Rep HD-045); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('19440', 'cea4db8b-acb5-4ebb-be09-e731d4412249', true, 'legiscan-state-people datasets on disk (2237 Rep HD-031); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24376', '94a1f084-689c-4774-8d36-fff2212af94d', true, 'legiscan-state-people datasets on disk (2237 Rep HD-036); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('25046', '7da511ee-1e98-4620-8852-a0f32dd45078', true, 'legiscan-state-people datasets on disk (2149 Rep HD-048; 2237 Rep HD-048); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24972', 'b754aca0-a0b6-43fc-a1f0-ecdc84a41d75', true, 'legiscan-state-people datasets on disk (2149 Rep HD-029; 2237 Rep HD-029); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('17746', '405de162-8de9-4aef-af9a-c323c04da698', true, 'legiscan-state-people datasets on disk (2149 Sen SD-012; 2237 Sen SD-012); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26610', '1a1d7fb4-8bf0-4aaf-8a1d-7a4ccc00e5f0', true, 'legiscan-state-people datasets on disk (2237 Rep HD-011); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('25039', '982ad606-8fc5-4d99-9275-c24b09c65c0c', true, 'legiscan-state-people datasets on disk (2149 Rep HD-067; 2237 Rep HD-067); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24377', '4a5090f7-8d76-40c1-b2f4-c2ed038e6687', true, 'legiscan-state-people datasets on disk (2237 Rep HD-012); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23016', '2c5f6685-d9f0-4134-a296-1ec2ee473a7c', true, 'legiscan-state-people datasets on disk (2149 Rep HD-075; 2237 Rep HD-083); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('16072', '7639d181-586e-40a4-8d95-204c56ede118', true, 'legiscan-state-people datasets on disk (2149 Rep HD-055; 2237 Rep HD-059); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('13746', '36673ec0-1045-4a98-8074-12d6deed5cc8', true, 'legiscan-state-people datasets on disk (2149 Rep HD-005; 2237 Rep HD-044); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26302', 'c85b90a2-e81b-41a8-a74a-90d03018a443', true, 'legiscan-state-people datasets on disk (2149 Rep HD-026; 2237 Rep HD-026); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23040', '57517048-31a9-4974-bb5a-f82c3563a514', true, 'legiscan-state-people datasets on disk (2149 Rep HD-089; 2237 Rep HD-093); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('16092', '01f1abf8-84c8-4cbc-8ff7-4d900bc6c3a6', true, 'legiscan-state-people datasets on disk (2149 Rep HD-078; 2237 Rep HD-090); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('1479', 'df51bc00-8a69-4bd0-9418-e61a3cfe248b', true, 'legiscan-state-people datasets on disk (2149 Rep HD-003; 2237 Rep HD-043); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23002', '03b1536c-8724-4e7e-a9ae-e07dcd07aba5', true, 'legiscan-state-people datasets on disk (2149 Rep HD-012; 2237 Rep HD-042); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('756', 'c1e6a404-33c1-4a0d-9ff8-6e01890024c8', true, 'legiscan-state-people datasets on disk (2149 Rep HD-092; 2237 Rep HD-087); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('17727', 'b4f19462-f23f-4061-831d-ec4544b5678f', true, 'legiscan-state-people datasets on disk (2149 Sen SD-033; 2237 Sen SD-038); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('19452', 'b3c03be3-ae7a-4393-a99b-80b63fea74d0', true, 'legiscan-state-people datasets on disk (2149 Sen SD-033; 2237 Sen SD-033); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('17793', '230412ca-7207-41f8-9eb0-99486f54826d', true, 'legiscan-state-people datasets on disk (2149 Sen SD-029; 2237 Sen SD-029); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26516', 'a0dfdf20-b736-4a1c-84c1-194a6625358e', true, 'legiscan-state-people datasets on disk (2237 Rep HD-071); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26525', '9ec8ec01-2b15-42ae-8a52-cc77930be151', true, 'legiscan-state-people datasets on disk (2237 Rep HD-030); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('20158', '61e69826-c7d3-492b-a319-d2a34a33f92e', true, 'legiscan-state-people datasets on disk (2149 Rep HD-008; 2237 Rep HD-040); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24977', 'e2542ec1-213a-403b-bcda-e956a9384dcb', true, 'legiscan-state-people datasets on disk (2149 Rep HD-028; 2237 Rep HD-028); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26528', 'e345c9d6-4e28-4416-86de-24ab84c803f9', true, 'legiscan-state-people datasets on disk (2237 Rep HD-033); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26524', '11074d6c-4c9c-4b9e-9606-42eae7a6537c', true, 'legiscan-state-people datasets on disk (2237 Rep HD-062); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26517', 'a7128ce9-6e6d-40ef-9f54-b7dc2e51ad3c', true, 'legiscan-state-people datasets on disk (2237 Rep HD-089); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('19445', 'b17426e3-d363-44fd-a2b7-a04f54f6d7cb', true, 'legiscan-state-people datasets on disk (2149 Rep HD-067; 2237 Rep HD-009); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('19508', 'f224a300-8b54-4b57-b988-5c340667f99b', true, 'legiscan-state-people datasets on disk (2149 Rep HD-042; 2237 Rep HD-018); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24978', '13a9c6b7-d781-415b-b44f-3f8ca06aa763', true, 'legiscan-state-people datasets on disk (2149 Rep HD-054; 2237 Rep HD-054); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('19454', 'e65fba41-a46c-407c-86b3-810f1c8ecf38', true, 'legiscan-state-people datasets on disk (2149 Rep HD-021; 2237 Rep HD-096); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('773', '0efec835-12f2-472b-b7a0-7a166ed937a1', true, 'legiscan-state-people datasets on disk (2149 Sen SD-018; 2237 Sen SD-018); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('17733', '731049dd-0a5b-44fb-a778-b637dded0a5b', true, 'legiscan-state-people datasets on disk (2149 Sen SD-013; 2237 Sen SD-013); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26523', 'f4257ee4-57c8-47dd-81ed-4abfa71a2e24', true, 'legiscan-state-people datasets on disk (2237 Rep HD-041); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('892', '87aa078a-ab94-4b17-86fc-6301d47a5824', true, 'legiscan-state-people datasets on disk (2149 Rep HD-052; 2237 Rep HD-024); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26324', '19c4b37d-4552-495c-a18b-d339585e684b', true, 'legiscan-state-people datasets on disk (2149 Sen SD-010; 2237 Sen SD-010); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('772', '090feb66-a051-4624-8174-bf8b6272994d', true, 'legiscan-state-people datasets on disk (2149 Sen SD-002; 2237 Sen SD-023); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('17806', '0bac7849-1edb-46b4-b139-dcc759c0d626', true, 'legiscan-state-people datasets on disk (2149 Rep HD-095; 2237 Rep HD-085); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('16061', 'c490eece-71f4-4051-975d-8fa5ed5f652b', true, 'legiscan-state-people datasets on disk (2149 Rep HD-053; 2237 Rep HD-013); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26611', 'eaf0ce8c-b937-469f-b3a6-f9b1599610b4', true, 'legiscan-state-people datasets on disk (2237 Rep HD-023); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26522', 'aefff366-6345-45fc-b52d-0e4ceb64d121', true, 'legiscan-state-people datasets on disk (2237 Rep HD-069); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('783', 'b7e9d159-b766-445c-b95f-9797b57247d9', true, 'legiscan-state-people datasets on disk (2149 Sen SD-026; 2237 Sen SD-002); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('18932', 'ed60a0c7-252c-443f-98ff-5926bf9a58a3', true, 'legiscan-state-people datasets on disk (2149 Sen SD-022; 2237 Sen SD-008); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24974', 'e529eee5-ecec-4719-8b50-47ab9d31bc4d', true, 'legiscan-state-people datasets on disk (2149 Rep HD-077; 2237 Sen SD-015); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('13739', '28714014-4c7e-427e-8190-fcc21875377a', true, 'legiscan-state-people datasets on disk (2149 Rep HD-018; 2237 Rep HD-061); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23018', 'c7f94731-2162-4fb7-803a-a2ff7443a9a1', true, 'legiscan-state-people datasets on disk (2149 Rep HD-066; 2237 Rep HD-074); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23034', '213b64d3-ee2f-4021-8eb4-39f36b79e036', true, 'legiscan-state-people datasets on disk (2149 Rep HD-079; 2237 Rep HD-084); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('1472', 'af6e165b-4668-449b-97a5-6b25c01c572a', true, 'legiscan-state-people datasets on disk (2149 Rep HD-047; 2237 Rep HD-001); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('17728', 'cd70f416-c844-41db-9ff4-c528e04a72be', true, 'legiscan-state-people datasets on disk (2149 Rep HD-044; 2237 Rep HD-016); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24975', 'e9cd8a4e-9e2b-4962-be21-7a2f68a650ba', true, 'legiscan-state-people datasets on disk (2149 Rep HD-094; 2237 Rep HD-094); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('22995', '597a4057-4ccc-43f6-bf97-bcc701d7e637', true, 'legiscan-state-people datasets on disk (2237 Rep HD-063); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('765', '66fe0d73-731e-45b9-8db4-21e3ce9eb9fd', true, 'legiscan-state-people datasets on disk (2149 Sen SD-025; 2237 Sen SD-011); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26630', 'b85d17af-a823-413c-b79c-aa4e7cfab730', true, 'legiscan-state-people datasets on disk (2237 Rep HD-005); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('758', 'af619400-b4b0-48f4-ba87-69a5ddd53301', true, 'legiscan-state-people datasets on disk (2149 Rep HD-065; 2237 Rep HD-072); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24987', 'f9d4ebeb-9dc9-40d4-8318-da7042c42f48', true, 'legiscan-state-people datasets on disk (2149 Rep HD-079; 2237 Rep HD-079); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('16261', '1964984f-1751-4ac7-ae94-69e50b0c2968', true, 'legiscan-state-people datasets on disk (2149 Rep HD-048; 2237 Rep HD-006); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('794', '7377cc55-0db6-4b15-8c4c-b1ad79137d25', true, 'legiscan-state-people datasets on disk (2149 Sen SD-028; 2237 Sen SD-025); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('16226', '573ef077-c62f-45d3-9a5c-189d1c5308bf', true, 'legiscan-state-people datasets on disk (2149 Rep HD-100; 2237 Rep HD-100); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('21409', 'e39d94c7-99d5-4c1d-b8d9-11736637b1eb', true, 'legiscan-state-people datasets on disk (2149 Rep HD-073; 2237 Rep HD-058); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24980', 'c01e3771-7930-479e-b1a0-710d58424660', true, 'legiscan-state-people datasets on disk (2149 Rep HD-019; 2237 Rep HD-019); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24981', '20a863f3-f3ca-4af8-9927-9e0d1dc14ce1', true, 'legiscan-state-people datasets on disk (2149 Sen SD-031; 2237 Sen SD-031); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('776', 'ceba2c53-8da5-4ef9-9e1b-57fdfba98f50', true, 'legiscan-state-people datasets on disk (2149 Sen SD-004; 2237 Sen SD-026); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('19465', '38b9461f-2f5b-45d8-ae99-626c75ae305d', true, 'legiscan-state-people datasets on disk (2149 Sen SD-016; 2237 Sen SD-016); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('1477', 'f3ffde61-ca65-4028-8552-2d4e9a9c6055', true, 'legiscan-state-people datasets on disk (2149 Sen SD-036; 2237 Sen SD-034); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('21413', 'd918e6be-5933-4b24-aada-84cbc461c207', true, 'legiscan-state-people datasets on disk (2149 Rep HD-097; 2237 Rep HD-060); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('21444', 'c25726d9-566e-4283-b35c-c608b921599f', true, 'legiscan-state-people datasets on disk (2149 Rep HD-094; 2237 Rep HD-070); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26518', 'ac78bc55-8fe9-4efb-a0ea-179842b6c44e', true, 'legiscan-state-people datasets on disk (2237 Rep HD-064); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('24983', '522d03a0-6fe8-4f48-b68a-cc4e12eba21b', true, 'legiscan-state-people datasets on disk (2149 Sen SD-036; 2237 Sen SD-036); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('22910', 'cd200e06-d726-4a12-b2e8-0295700d185e', true, 'legiscan-state-people datasets on disk (2149 Sen SD-038; 2237 Sen SD-005); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23029', '70d45f9c-aef9-4cd7-be4c-5ae568e94f94', true, 'legiscan-state-people datasets on disk (2149 Sen SD-027; 2237 Sen SD-027); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('706', '84257075-047c-46d3-ab7b-ed0e0ae0dd56', true, 'legiscan-state-people datasets on disk (2149 Rep HD-001; 2237 Rep HD-045); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('16075', '3049ed75-9743-42f4-8c9e-037a41f9bdc3', true, 'legiscan-state-people datasets on disk (2149 Rep HD-019; 2237 Rep HD-037); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('13783', 'e8228875-8fed-4f62-8184-22c5bb0093e1', true, 'legiscan-state-people datasets on disk (2149 Rep HD-056; 2237 Rep HD-056); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('760', 'ff50eaf3-0f12-455e-85b2-bc37f1e542db', true, 'legiscan-state-people datasets on disk (2149 Rep HD-061; 2237 Rep HD-050); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('25020', '8123c0d7-aaf6-4abe-bb8d-5d835463f733', true, 'legiscan-state-people datasets on disk (2149 Rep HD-053; 2237 Rep HD-053); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('16765', 'eb7293ae-8a9d-4ae4-8deb-a32aa43e2c99', true, 'legiscan-state-people datasets on disk (2149 Sen SD-040; 2237 Sen SD-006); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('11026', '742d2c42-b277-4859-9269-1abc55affbe2', true, 'legiscan-state-people datasets on disk (2149 Rep HD-026; 2237 Rep HD-034); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('26530', '02431c17-8c47-401b-ba36-efb3a1a331a9', true, 'legiscan-state-people datasets on disk (2237 Rep HD-086); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('759', 'b6e0f927-9ce6-41ba-b1b7-43c8c4ae2264', true, 'legiscan-state-people datasets on disk (2149 Rep HD-039; 2237 Rep HD-014); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('21449', 'f830ca33-179a-4981-8b89-0b02155e374b', true, 'legiscan-state-people datasets on disk (2149 Rep HD-023; 2237 Rep HD-052); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('25037', '7b11e4bb-330b-4fb6-999e-b72974f3549c', true, 'legiscan-state-people datasets on disk (2149 Rep HD-039; 2237 Rep HD-039); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('22455', 'c5490995-b962-4b20-ab8d-56ba1ba8d54b', true, 'legiscan-state-people datasets on disk (2149 Rep HD-029; 2237 Rep HD-032); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('11333', '1722c95b-7aed-430e-81a3-488cdf610afc', true, 'legiscan-state-people datasets on disk (2149 Sen SD-020; 2237 Sen SD-007); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)'),
  ('23019', '38cb6796-1539-48ac-92e6-00068aa5e339', true, 'legiscan-state-people datasets on disk (2149 Rep HD-009; 2237 Rep HD-047); seat = a seat the politician holds or held; family name agrees; seat-matched Open States id (CA_0531)');

DO $$
DECLARE v_bad text; v_n int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0531_rows;
  IF v_n <> 108 THEN RAISE EXCEPTION 'CA_0531 PRE: % rows staged, expected 108', v_n; END IF;

  SELECT string_agg(r.legiscan_id || ' on ' || m.politician_id, ', ') INTO v_bad
    FROM ca0531_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id
   WHERE m.politician_id <> r.pid;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0531 PRE: LegiScan id linked to someone else: %', v_bad; END IF;

  SELECT string_agg(r.legiscan_id || ' (' || r.pid || ' holds ' || m.id_value || ')', ', ') INTO v_bad
    FROM ca0531_rows r JOIN essentials.legislative_politician_id_map m ON m.id_type = 'legiscan' AND m.politician_id = r.pid
   WHERE m.id_value <> r.legiscan_id
     AND NOT (r.legiscan_id = '13783' AND m.id_value = '18307');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0531 PRE: person already holds another LegiScan id: %', v_bad; END IF;

  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0531_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.office_current_holder och
       JOIN essentials.offices o ON o.id = och.office_id JOIN essentials.districts d ON d.id = o.district_id
      WHERE och.politician_id = r.pid AND d.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND upper(d.state) = 'VA');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0531 PRE: person holds no current Virginia legislative seat: %', v_bad; END IF;

  SELECT string_agg(r.legiscan_id, ', ') INTO v_bad FROM ca0531_rows r
   WHERE NOT EXISTS (
     SELECT 1 FROM essentials.legislative_politician_id_map m
      WHERE m.politician_id = r.pid AND m.id_type = 'openstates' AND m.match_method = 'seat');
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'CA_0531 PRE: person without a seat-matched Open States id: %', v_bad; END IF;
END $$;

INSERT INTO essentials.legislative_politician_id_map (id, politician_id, id_type, id_value, verified_at, source, match_method)
SELECT gen_random_uuid(), r.pid, 'legiscan', r.legiscan_id, now(), r.src, 'seat'
  FROM ca0531_rows r
 WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m WHERE m.id_type = 'legiscan' AND m.id_value = r.legiscan_id);

DO $$
DECLARE v_n int; v_multi int;
BEGIN
  SELECT count(*) INTO v_n FROM ca0531_rows r
    JOIN essentials.legislative_politician_id_map m
      ON m.id_type = 'legiscan' AND m.id_value = r.legiscan_id AND m.politician_id = r.pid AND m.match_method = 'seat';
  IF v_n <> 108 THEN RAISE EXCEPTION 'CA_0531 POST: % of 108 rows present and trusted', v_n; END IF;
  SELECT count(*) INTO v_multi FROM (
    SELECT m.id_value FROM essentials.legislative_politician_id_map m JOIN ca0531_rows r ON r.legiscan_id = m.id_value
     WHERE m.id_type = 'legiscan' GROUP BY m.id_value HAVING count(DISTINCT m.politician_id) > 1) x;
  IF v_multi <> 0 THEN RAISE EXCEPTION 'CA_0531 POST: % LegiScan id(s) on more than one politician', v_multi; END IF;
  RAISE NOTICE 'CA_0531 OK: 108 LegiScan ids trusted for sitting Virginia legislators (by seat)';
END $$;

COMMIT;
