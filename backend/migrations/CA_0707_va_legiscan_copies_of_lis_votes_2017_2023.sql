-- CA_0707_va_legiscan_copies_of_lis_votes_2017_2023.sql
-- Author: Chris Andrews (CA_ namespace). Slot reserved from the steward allocator 2026-12-10 (bill-history follow-ups run 3, A3).
--
-- =====================================================================================================================
-- CA_0707: delete 371 LegiScan member votes in VA that repeat the same member's vote on another record of the same LIS vote
-- =====================================================================================================================
-- WHY (todos/2026-12-09-bill-history-9x-va-legiscan-superseded-copies.md, run 3): LegiScan keeps, for some LIS votes, a second
-- roll call on the same bill and day (an earlier tally, or other wording). The disk supplement wrote members from both, so some
-- members hold two rows for one vote. Each roll call below was read on the bill's LIS history (legacylis.virginia.gov
-- legp604.exe?<code>+sum+<bill>; LIS lists the vote ONCE that day) and on LIS's vote page (names by position): the kept roll call
-- is LIS's record (its text, and names equal to the page or nearest); the copy is the other record. Same rule as CA_0664 and
-- CA_0694-CA_0696 (run-2 precedent): a copy row is deleted only where the same member holds a row on the kept roll call (which
-- may be an Open States roll call); copy rows of members the kept roll call lacks are kept.
--   copy roll call -> kept roll call   bill  date  rows deleted  (LIS evidence; why)
-- VA 2017 (session 9d705aa3-2783-4e59-82dc-677131a466e8): 151 rows; rollback fu3/mig3-2017-rollback.jsonl
--   legiscan-567877 -> legiscan-568838  HB1513  2017-01-16  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H0801V0027+HB1513; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (11-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-576228 -> legiscan-576743  HB1546  2017-02-03  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H08V0145+HB1546; LIS lists one vote of that text that day; LegiScan 'House: Reported from Courts of Justice (20-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-569613 -> legiscan-569826  HB1590  2017-01-23  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H0802V0050+HB1590; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (6-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 1 (9x VA superseded copies, fu3 A3))
--   legiscan-568030 -> legiscan-568656  HB1801  2017-01-17  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H1103V0010+HB1801; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (6-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-576498 -> legiscan-576765  HB1815  2017-02-03  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H02V0081+HB1815; LIS lists one vote of that text that day; LegiScan 'House: Reported from Appropriations (22-Y 0-N)' beside it; copy differs from LIS's names by 3, kept by 1 (9x VA superseded copies, fu3 A3))
--   legiscan-571158 -> legiscan-571792  HB1856  2017-01-25  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H0801V0066+HB1856; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (10-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-571114 -> legiscan-571337  HB1941  2017-01-25  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H0802V0074+HB1941; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendments (6-Y 4-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-571949 -> legiscan-572435  HB1973  2017-01-27  10 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H07V0028+HB1973; LIS lists one vote of that text that day; LegiScan 'House: Reported from Counties, Cities and Towns with amendment (21-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-584695 -> legiscan-585535  HB2016  2017-02-15  3 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+S11V0130+HB2016; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Transportation with amendment (9-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-569603 -> legiscan-571782  HB2127  2017-01-23  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H0801V0065+HB2127; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (10-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-571144 -> legiscan-573333  HB2136  2017-01-26  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H1903V0011+HB2136; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with substitute (6-Y 1-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-575212 -> legiscan-574418  HB2174  2017-02-01  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H02V0047+HB2174; LIS lists one vote of that text that day; LegiScan 'House: Reported from Appropriations with amendment (18-Y 1-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-575512 -> legiscan-576547  HB2220  2017-02-02  8 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H11V0125+HB2220; LIS lists one vote of that text that day; LegiScan 'House: Reported from General Laws with amendment (17-Y 3-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-569776 -> legiscan-570275  HB2307  2017-01-23  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H0802V0047+HB2307; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (7-Y 3-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-569793 -> legiscan-570290  HB2328  2017-01-23  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H0802V0049+HB2328; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (8-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 1 (9x VA superseded copies, fu3 A3))
--   legiscan-571968 -> legiscan-572813  HB2364  2017-01-27  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H18V0022+HB2364; LIS lists one vote of that text that day; LegiScan 'House: Reported from Privileges and Elections with amendment (21-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-573781 -> legiscan-573945  HB2402  2017-01-31  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H1102V0054+HB2402; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (5-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-570869 -> legiscan-573136  SB1023  2017-01-25  9 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+S03V0166+SB1023; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Courts of Justice (10-Y 4-N 1-A)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-583323 -> legiscan-584925  SB1085  2017-02-14  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H1902V0027+SB1085; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendments (3-Y 2-N)' beside it; copy differs from LIS's names by 1, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-568609 -> legiscan-568649  SB1185  2017-01-18  9 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+S03V0084+SB1185; LIS lists one vote of that text that day; LegiScan 'Senate: Passed by indefinitely in Courts of Justice (10-Y 5-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-580709 -> legiscan-580979  SB1282  2017-02-09  5 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H14V0125+SB1282; LIS lists one vote of that text that day; LegiScan 'House: Reported from Commerce and Labor with substitute (22-Y 0-N)' beside it; copy differs from LIS's names by 3, kept by 2 (9x VA superseded copies, fu3 A3))
--   legiscan-583311 -> legiscan-584063  SB1287  2017-02-14  8 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H11V0219+SB1287; LIS lists one vote of that text that day; LegiScan 'House: Reported from General Laws with amendment (21-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-579496 -> legiscan-582381  SB1320  2017-02-08  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H1001V0036+SB1320; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (9-Y 1-N)' beside it; copy differs from LIS's names by 1, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-572021 -> legiscan-572825  SB1357  2017-01-27  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+S09V0060+SB1357; LIS lists one vote of that text that day; LegiScan 'Senate: Passed by indefinitely in Rehabilitation and Social Services (14-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 1 (9x VA superseded copies, fu3 A3))
--   legiscan-571977 -> legiscan-572414  SB1358  2017-01-27  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+S09V0061+SB1358; LIS lists one vote of that text that day; LegiScan 'Senate: Passed by indefinitely in Rehabilitation and Social Services (14-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 1 (9x VA superseded copies, fu3 A3))
--   legiscan-568417 -> legiscan-568660  SB1443  2017-01-18  9 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+S03V0083+SB1443; LIS lists one vote of that text that day; LegiScan 'Senate: Failed to report (defeated) in Courts of Justice (6-Y 9-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-580462 -> legiscan-580971  SB1542  2017-02-09  5 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H14V0124+SB1542; LIS lists one vote of that text that day; LegiScan 'House: Reported from Commerce and Labor (22-Y 0-N)' beside it; copy differs from LIS's names by 3, kept by 2 (9x VA superseded copies, fu3 A3))
--   legiscan-584993 -> legiscan-585337  SB1559  2017-02-15  5 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H0702V0033+SB1559; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (9-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-567510 -> legiscan-567810  SB876  2017-01-13  7 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+S09V0021+SB0876; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Rehabilitation and Social Services with substitute (15-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-582340 -> legiscan-583008  SB901  2017-02-13  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H0802V0099+SB0901; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee failed to recommend reporting (3-Y 6-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-579543 -> legiscan-580246  SB920  2017-02-08  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H08V0281+SB0920; LIS lists one vote of that text that day; LegiScan 'House: Reported from Courts of Justice with amendment (21-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-580980 -> legiscan-581236  SB963  2017-02-10  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?171+vot+H1003V0023+SB0963; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (3-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 1 (9x VA superseded copies, fu3 A3))
-- VA 2018 (session 107321ad-834f-4633-9194-483201d76e66): 145 rows; rollback fu3/mig3-2018-rollback.jsonl
--   legiscan-692545 -> legiscan-692877  HB1005  2018-02-01  12 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H11V0078+HB1005; LIS lists one vote of that text that day; LegiScan 'House: Reported from General Laws with amendment (21-Y 0-N)' beside it; copy differs from LIS's names by 3, kept by 2 (9x VA superseded copies, fu3 A3))
--   legiscan-696204 -> legiscan-697130  HB1018  2018-02-07  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H10V0056+HB1018; LIS lists one vote of that text that day; LegiScan 'House: Reported from Finance with amendment (21-Y 1-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-689563 -> legiscan-691256  HB119  2018-01-29  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H10V0027+HB0119; LIS lists one vote of that text that day; LegiScan 'House: Reported from Finance (22-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-691459 -> legiscan-692224  HB1393  2018-01-31  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H0102V0032+HB1393; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (5-Y 1-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-696791 -> legiscan-697114  HB1442  2018-02-07  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H10V0071+HB1442; LIS lists one vote of that text that day; LegiScan 'House: Reported from Finance with amendment (20-Y 2-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-696843 -> legiscan-697504  HB1450  2018-02-07  5 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H0702V0048+HB1450; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with substitute (7-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 1 (9x VA superseded copies, fu3 A3))
--   legiscan-696795 -> legiscan-697115  HB1460  2018-02-07  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H10V0076+HB1460; LIS lists one vote of that text that day; LegiScan 'House: Reported from Finance with amendment (22-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-687543 -> legiscan-687687  HB212  2018-01-23  5 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H1104V0024+HB0212; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (8-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-696784 -> legiscan-697095  HB373  2018-02-07  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H10V0066+HB0373; LIS lists one vote of that text that day; LegiScan 'House: Reported from Finance with amendment (16-Y 5-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-692030 -> legiscan-692282  HB444  2018-02-01  5 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H1502V0034+HB0444; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (5-Y 1-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-688667 -> legiscan-688982  HB508  2018-01-25  5 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H0702V0016+HB0508; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (7-Y 1-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-692922 -> legiscan-696461  HB509  2018-02-02  12 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H07V0038+HB0509; LIS lists one vote of that text that day; LegiScan 'House: Reported from Counties, Cities and Towns with amendment (22-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-688053 -> legiscan-688276  HB564  2018-01-24  8 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H01V0016+HB0564; LIS lists one vote of that text that day; LegiScan 'House: Reported from Agriculture, Chesapeake and Natural Resources with amendment (21-Y 1-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-696221 -> legiscan-697160  HB665  2018-02-07  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H10V0078+HB0665; LIS lists one vote of that text that day; LegiScan 'House: Reported from Finance with amendment (14-Y 8-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-696346 -> legiscan-697164  HB680  2018-02-07  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H10V0073+HB0680; LIS lists one vote of that text that day; LegiScan 'House: Reported from Finance with amendment (14-Y 8-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-706551 -> legiscan-707867  HB708  2018-02-21  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+S11V0130+HB0708; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Transportation (10-Y 3-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-688668 -> legiscan-688994  HB709  2018-01-25  5 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H0702V0017+HB0709; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (6-Y 2-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-692798 -> legiscan-695362  HB800  2018-02-01  3 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H1902V0024+HB0800; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (7-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-712346 -> legiscan-713675  SB229  2018-02-28  3 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H0203V0082+SB0229; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (8-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-715134 -> legiscan-715591  SB474  2018-03-02  10 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+H18V0129+SB0474; LIS lists one vote of that text that day; LegiScan 'House: Reported from Privileges and Elections with amendment (21-Y 1-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-685626 -> legiscan-690371  SB802  2018-01-17  8 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+S03V0215+SB0802; LIS lists one vote of that text that day; LegiScan 'Senate: Passed by indefinitely in Courts of Justice with letter (11-Y 3-N)' beside it; copy differs from LIS's names by 2, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-687974 -> legiscan-689503  SB84  2018-01-24  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+S11V0039+SB0084; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Transportation with amendments (13-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-692099 -> legiscan-694190  SB947  2018-01-31  6 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?181+vot+S11V0065+SB0947; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Transportation (13-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
-- VA 2019 (session 2f34f135-deba-4add-93c7-1ec6d2553de1): 40 rows; rollback fu3/mig3-2019-rollback.jsonl
--   legiscan-790204 -> legiscan-791358  HB1640  2019-01-31  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H14V0078+HB1640; LIS lists one vote of that text that day; LegiScan 'House: Reported from Commerce and Labor with amendments (19-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-782665 -> legiscan-782846  HB1715  2019-01-16  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H0103V0003+HB1715; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with substitute (7-Y 0-N)' beside it; copy differs from LIS's names by 3, kept by 1 (9x VA superseded copies, fu3 A3))
--   legiscan-791417 -> legiscan-791533  HB1770  2019-02-01  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H02V0083+HB1770; LIS lists one vote of that text that day; LegiScan 'House: Reported from Appropriations with amendment (17-Y 4-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-788892 -> legiscan-791291  HB1807  2019-01-30  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H02V0082+HB1807; LIS lists one vote of that text that day; LegiScan 'House: Reported from Appropriations with amendment (22-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-782664 -> legiscan-782841  HB1822  2019-01-16  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H0103V0004+HB1822; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (6-Y 1-N)' beside it; copy differs from LIS's names by 3, kept by 0 (9x VA superseded copies, fu3 A3))
--   legiscan-783974 -> legiscan-784392  HB1955  2019-01-21  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H08V0049+HB1955; LIS lists one vote of that text that day; LegiScan 'House: Reported from Courts of Justice with amendments (18-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-784157 -> legiscan-784271  HB2119  2019-01-21  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H0801V0066+HB2119; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with amendment (8-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-786184 -> legiscan-786609  HB2133  2019-01-25  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H15V0018+HB2133; LIS lists one vote of that text that day; LegiScan 'House: Reported from Militia, Police and Public Safety with amendment (21-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-782217 -> legiscan-782558  HB2300  2019-01-14  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H0801V0016+HB2300; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting with substitute (7-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-789242 -> legiscan-789788  HB2413  2019-01-30  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H08V0098+HB2413; LIS lists one vote of that text that day; LegiScan 'House: Reported from Courts of Justice with amendments (18-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-790923 -> legiscan-791411  HB2678  2019-02-01  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H08V0194+HB2678; LIS lists one vote of that text that day; LegiScan 'House: Reported from Courts of Justice (18-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-796278 -> legiscan-796715  HB2748  2019-02-11  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+S03V0281+HB2748; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Courts of Justice with amendment (11-Y 4-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-782211 -> legiscan-782567  SB1060  2019-01-14  3 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+S12V0032+SB1060; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from General Laws and Technology (10-Y 4-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-782294 -> legiscan-782500  SB1109  2019-01-14  3 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+S12V0033+SB1109; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from General Laws and Technology (13-Y 1-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-795549 -> legiscan-796951  SB1191  2019-02-08  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H07V0074+SB1191; LIS lists one vote of that text that day; LegiScan 'House: Reported from Counties, Cities and Towns (22-Y 0-N)' beside it; copy differs from LIS's names by 3, kept by 1 (9x VA superseded copies, fu3 A3))
--   legiscan-798307 -> legiscan-798590  SB1401  2019-02-12  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H1103V0035+SB1401; LIS lists one vote of that text that day; LegiScan 'House: Subcommittee recommends reporting (9-Y 0-N)' beside it; copy differs from LIS's names by 2, kept by 1 (9x VA superseded copies, fu3 A3))
--   legiscan-782766 -> legiscan-783221  SB1468  2019-01-16  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+S11V0028+SB1468; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Transportation with amendment (10-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-785171 -> legiscan-786567  SB1677  2019-01-23  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+S11V0051+SB1677; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Transportation with amendment (12-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-796558 -> legiscan-797864  SB1703  2019-02-11  8 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+H02V0196+SB1703; LIS lists one vote of that text that day; LegiScan 'House: Reported from Appropriations with amendments (22-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-787935 -> legiscan-788604  SB1707  2019-01-29  2 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+S07V0059+SB1707; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Local Government with amendment (7-Y 0-N)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
--   legiscan-784726 -> legiscan-785262  SB1715  2019-01-23  1 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?191+vot+S05V0112+SB1715; LIS lists one vote of that text that day; LegiScan 'Senate: Reported from Finance with amendments (14-Y 1-N 1-A)' beside it; names equal to the kept roll call's (9x VA superseded copies, fu3 A3))
-- VA 2020 (session 01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92): 16 rows; rollback fu3/mig3-2020-rollback.jsonl
--   legiscan-913537 -> legiscan-913964  SB794  2020-02-03  4 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+S02V0101+SB0794; read by hand (fu3 A3): LIS lists one vote, 14-0 (Bell and Edwards yea); LegiScan 13-1 (Edwards nay, Bell missing) is on no LIS bill that day (no Commerce and Labor vote of 13 yeas on 2020-02-03): an earlier record of the one vote)
--   legiscan-933399 -> legiscan-925430  SB916  2020-02-18  12 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?201+vot+H19V0166+SB0916; read by hand (fu3 A3): LIS lists one vote, 14-7 (Bell and Austin yea); LegiScan 12-9 has Bell and Austin nay; the only other 12-9 Transportation votes that day (SB995 H19V0134, SB1038 H19V0136) have Delaney yea and Collins nay, unlike this roll call: an earlier record of the one vote)
-- VA 2022 (session 8a194a94-03b0-4633-bb54-e799ce8e2351): 7 rows; rollback fu3/mig3-2022-rollback.jsonl
--   legiscan-1130330 -> ocd-vote/ebbb3b81-21af-4ed2-912e-9e4fecb9975c  HB995  2022-01-27  7 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?221+vot+H2302V0025+HB0995; read by hand (fu3 A3): LIS lists one vote that day; LegiScan 'House: Subcommittee recommends reporting (4-Y 6-N)' has the same ten names and positions as the page and as Open States' roll call (the kept record): LegiScan's wording of the one vote (A6 decision 5))
-- VA 2023 (session eeaab9d8-7d69-4211-a48c-6336cced5615): 12 rows; rollback fu3/mig3-2023-rollback.jsonl
--   legiscan-1237829 -> legiscan-1238342  HB2177  2023-01-30  12 rows  (https://legacylis.virginia.gov/cgi-bin/legp604.exe?231+vot+H09V0099+HB2177; read by hand (fu3 A3): LIS lists one vote, 14-8, names equal to legiscan-1238342 (LIS prints Maldonado and Tata for Lopes-Maldonado and Ferrell Tata, which A6 counted as 4 differences); LegiScan 15-7 differs only by Ferrell Tata yea: an earlier record of the one vote)
--
-- The copies are also listed in data/bill-history/roll-call-copies.tsv (decision copy), so the supplement (listed_copy) and
-- the weekly job never write them again.
--
-- OLD VALUES / ROLLBACK: every row deleted here is saved whole (row_to_json) in
-- .planning/research/bill-history/followups/va/fu3/mig3-<label>-rollback.jsonl (read 2026-12-10 before apply). Restore:
-- INSERT INTO essentials.legislative_votes SELECT * FROM json_populate_recordset(NULL::essentials.legislative_votes, <rows>).
--
-- GATES: PRE — every staged row is a LegiScan row of its session on its named copy roll call, and its named twin is the same
--   member's row on another roll call of the same bill and day (any source). POST — no staged row remains; every twin remains.
--   Every statement reads by primary key only (EXPLAINed before apply; follow-ups run 3 rule 10).
-- DRY RUN: node --env-file=.env scripts/dry-run-migration.mjs migrations/CA_0707_va_legiscan_copies_of_lis_votes_2017_2023.sql
-- =====================================================================================================================

BEGIN;

CREATE TEMP TABLE ca_0707_rows (id uuid PRIMARY KEY, twin uuid NOT NULL, rc text NOT NULL, sid uuid NOT NULL) ON COMMIT DROP;
INSERT INTO ca_0707_rows (id, twin, rc, sid) VALUES
  ('31ecd7d4-182b-4f79-85e5-9e135115e1dc', '907f18e8-08d9-4b9b-afe0-d8adc25b5a3f', 'legiscan-567510', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('793af833-cb02-4018-bc0d-a58c0c3c2c3c', '94e1d402-4a0a-4c4e-ab9c-2de9157e2d08', 'legiscan-567510', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('794ae8bd-c26c-4390-95ae-267481d49838', 'fdd6ddea-283c-4398-b963-57356e086a30', 'legiscan-567510', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('a3c3aa05-63ef-42f0-9570-648ae9501759', '36f36950-ca67-4b05-8346-084b5373730b', 'legiscan-567510', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('d25b2462-02d6-4074-bb7b-fde90cdcbc32', '842f9f67-2d81-4279-ab87-9baed8ccd07c', 'legiscan-567510', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('e22d4a66-a727-443a-8485-eb0c845b0404', 'bc6e941c-75f4-4dff-9327-db9be6e302a1', 'legiscan-567510', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ffe5655a-fcc0-4af7-9b67-30664733f813', '5b52d800-c1d1-4434-aed8-ea7cd3176cc6', 'legiscan-567510', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('925b8197-9193-48d2-87b8-0a293ed03975', '35f81438-32d9-48c8-9928-5c2b56c711d3', 'legiscan-567877', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('fbede3a7-de6a-4dab-8505-bd6ca1172820', '307ec278-06ad-4ef9-99d3-527240830da5', 'legiscan-567877', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ede380f2-2e80-43d9-981d-c0472be0972e', '6c94f94d-a09b-434a-9d24-26b6e870a2c6', 'legiscan-568030', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('1116874c-e9e6-4e2d-aa4e-2e9ac99594c1', '0c58af5f-2f67-4aeb-9b18-1bdb5416b2a3', 'legiscan-568417', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4081467d-db0c-4a2e-86d2-fb87d895325e', '7cdcaa7a-91e5-4426-b98c-f207f72f2f03', 'legiscan-568417', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('6f0ee26e-cbcc-4768-a189-ddf3a1c513e3', '95b58d08-473c-401f-95c5-b21f98538582', 'legiscan-568417', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('83ab959b-358c-4133-89b8-00e4bd03eb38', '9642645f-7ddd-4d0e-bece-0d6a28161224', 'legiscan-568417', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('a08d5de0-e8d1-43ef-ae8e-5a3d08f0d9c9', '0d71b617-b417-4820-a13c-4effb268adbf', 'legiscan-568417', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('e471a8c1-6d77-4061-8d70-80ed3c3c07b8', 'c74d137f-6975-450c-936f-8d56f63ec34b', 'legiscan-568417', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ea64d0ba-5bb0-4379-abf7-032f5bcd6376', '9cc1e14f-00cf-4070-95f0-d00770439457', 'legiscan-568417', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('eb876169-548d-4540-89ba-045f4a94c1b6', 'a8b138ec-3252-43c0-99eb-9a68cf9d19bd', 'legiscan-568417', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('f18a4850-f5da-455c-b6c6-494311864cc4', '4295078e-7f10-485e-b64e-3dd8535bea97', 'legiscan-568417', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('22cacdaa-06a3-4ed5-be47-5aec18d9bd2c', '1a31f96d-d18f-4fff-b376-65b307bfb260', 'legiscan-568609', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8434dff4-278a-48ff-ac8c-cce7bef4198b', 'bbf634b0-31b6-44e3-a779-d1209a634b8a', 'legiscan-568609', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('88a83b7c-e286-442b-bc62-716551b33720', '08895a52-e609-443c-bf84-8671f33c0c47', 'legiscan-568609', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('a89dfee6-1bbf-4866-801d-0fb801498013', 'dccb0768-12d3-41ad-9c90-5365d1fa93fe', 'legiscan-568609', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ac050b06-9a24-41a5-b769-20378275843c', 'bf2e3a71-f4bd-4e6a-89e9-a0c3efe20037', 'legiscan-568609', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('be9f60a5-5202-449f-b72c-cf6a7acfb66a', '5020568c-8617-4619-863f-061d4f0c39c1', 'legiscan-568609', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('d2170b42-ab12-4703-851e-0f2bd74f9353', '155c3b95-0f7b-49c8-8e8f-f6b7ec481d37', 'legiscan-568609', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('e4264078-fa08-4308-ba4b-392924a89c36', '320cdc0d-9efd-4d3b-9df8-b98b1808b1af', 'legiscan-568609', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('f8774227-c072-4704-8758-29d4a107a6a6', 'd597e97f-6ef6-4848-a0d6-fa6bd30b0638', 'legiscan-568609', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('5e9b3ca4-17ef-4d27-b4be-4e19194354cb', '8f6cb269-173b-4c28-b454-24cc06317f3a', 'legiscan-569603', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('fb65a2e0-9407-4c1e-924c-7946988cdd39', '5131b41c-e64a-43ec-bc40-cc2cdb5fd761', 'legiscan-569603', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('35e197a9-8723-41dc-ace1-de661d320851', 'fcda1002-c573-40d2-aec9-c6b6bab849f0', 'legiscan-569613', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('44ef31db-ae8e-4035-be5d-e8fb4884cd42', 'bf5850c3-f794-4a0c-8e40-4cdb272ff0df', 'legiscan-569613', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('6b290692-4480-419b-ae66-d2793bb77a04', 'c824e338-4238-49b5-a604-d2f255975acd', 'legiscan-569613', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('9fcf1782-a6bc-4542-96d2-53428229192e', '8f0594bb-99db-4980-aa57-67c2b45ef1a5', 'legiscan-569613', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('2706ae54-00f8-47a1-bc17-410b2d1340ac', 'db5c1455-9ba7-44fe-83e8-bccb1b21adeb', 'legiscan-569776', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('9e43c54b-c4d4-4a07-a45f-13902afc5c62', '1b779940-3d8c-466a-acbf-d69a663653e1', 'legiscan-569776', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('b98616cf-6a18-42f6-9d90-8c77e49e2cfb', 'b55af73f-3c68-4d95-be95-4eac3d5c8cfd', 'legiscan-569776', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ca7debeb-3005-4016-9477-bc5d80c738d3', '6e8adb83-4759-40b7-b358-79ab841b9064', 'legiscan-569776', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('2a9737d7-67e8-412c-a9b4-c0f25c98d08c', '2126442b-e10d-4e81-b150-2b66b6137e9d', 'legiscan-569793', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('2ca29568-dd8f-41cd-bd63-48f84208ae26', '07b46fa3-58f1-47dc-854b-c86956e4a650', 'legiscan-569793', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('77f101f8-b4fe-41d6-a85a-7eb3a8bccd60', '8613c374-e746-4a7f-a601-68cca5c74f27', 'legiscan-569793', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('df80e965-ac60-4a08-9ab1-00a0e654239e', 'da2c8624-091d-400f-a0a4-545db039da24', 'legiscan-569793', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('0181477d-5c35-49bf-bc1a-ec7b46435ce5', '873d9328-b664-4976-801a-16cf09fdd7ff', 'legiscan-570869', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('281985cf-5931-4a22-b825-b7503381f438', 'ca34b867-e23f-47d5-af58-c2b27eb99c62', 'legiscan-570869', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('36b26a4f-aa96-4cd0-920d-9701739a6d1d', 'eb4b04b6-a37a-4d84-bcd6-9643ff071edb', 'legiscan-570869', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4a9a5fbe-1d3e-4b65-b2bb-7fb5fb47277f', '98e64d3b-0b39-46df-bad3-f307710963e8', 'legiscan-570869', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4eb67531-d303-4a68-a8c7-98b611356358', '2dcba815-2f43-4f17-8162-c5e6e5b87582', 'legiscan-570869', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('c1718cb9-b637-4de8-a82e-f56671ecbfc6', '67b63781-bc33-40fe-af60-e9b5e5495970', 'legiscan-570869', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('c8e7c65e-be98-427a-8e33-4ed13c584b24', 'a0a9baed-2695-4a9b-95df-3cc74308631a', 'legiscan-570869', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('cf8d028d-ea90-41c8-a852-bf2f10828343', '87b7bb72-2124-4bfe-a1ff-8b3deb58fe8a', 'legiscan-570869', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('f0232cd5-3eaf-419a-b818-e6d1f3aa31de', '851c0be6-f3bb-44ab-b40e-e3b9a59bca64', 'legiscan-570869', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('7f33e814-5ab4-4d7a-ac78-10b4db5b6d84', '72a72498-f588-4e64-8739-608ba42c675c', 'legiscan-571114', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('93588c75-fd80-4f92-8e51-a61f3003b899', 'dda1cb9c-e072-4103-9f32-32db5157c5e1', 'legiscan-571114', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('a0ac5c85-6db9-4193-9591-089271d5a61b', '918e3ad3-2195-4d30-975c-b76e93001a4e', 'legiscan-571114', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ed038331-b5a8-4503-828c-c78ed06a7334', '2a94f406-aaea-4281-a715-ab676438bf82', 'legiscan-571114', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('f96f3eec-e7c5-4492-b7f6-40c12f44f420', '44c07dc9-3922-4f38-b2fd-040071290d0a', 'legiscan-571144', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8ebc2e22-3577-4d43-b9f4-81d08a6bf4af', 'acdb52ec-8ea1-41ab-b292-d926604af42b', 'legiscan-571158', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('a448498f-5ad1-4cf9-8cc7-cf09d45d0a85', '774b0794-3df2-4cc2-86c0-216429a5c39a', 'legiscan-571158', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('0586f253-018a-4fed-ab13-6fbc0a7da91e', 'ee15a073-509e-4b00-ae2b-62fff466a2ce', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('0ffc4fdc-9bb3-47da-9937-caf89b4dba15', '268677e7-3693-469d-9f5f-5ec70aa35b16', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('3644babf-13b4-4216-b9df-e2542102f4e0', '889295f4-25db-492e-b3af-817ab22a56fe', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4989353b-222e-478d-8253-e92d47ccdcc4', 'dc0a6555-ac1c-463b-93e9-69dcac823f5c', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4a1f2b63-4457-40b2-b4c6-35c251141a2f', 'ac7466c3-df62-411d-be6d-02184393a6c7', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('aafc3b18-b78d-46d2-b3ab-74016a8a336d', 'c010a6e4-0278-4d4b-9ce0-1d66998a665c', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('cb4d7b8f-56eb-4cba-8045-29b1b90ae948', '10a805ce-4217-424b-beb5-9922b99c2dcc', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('d8640b10-61fc-4d01-96a6-ad00d68f6de6', '912fcd67-ef10-4cbf-a507-fcbaa4b7d178', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('efde9376-ae40-4b03-a0a4-a7edac012646', '888ad178-2998-45e4-a524-ca11fff0ba07', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('f6e84168-8bee-4dc0-b4f2-e08ba57d6bf5', 'd9405205-2d99-47d6-be8e-41eb07f66bdb', 'legiscan-571949', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('1e7ddd60-0efa-4959-857c-b7db84d3ed32', 'f9421cf1-96e4-41ac-8a12-10a035d7208d', 'legiscan-571968', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('6c9178b0-c5a8-48a2-975f-eb80dc32fac5', 'd79735a3-91f3-4b33-8dd7-65c00515ea12', 'legiscan-571968', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('a22a4c6c-4bf2-45af-8ef4-3962df88fec8', '3e5ee5b8-0a2c-4afa-9c10-37fea3f031bc', 'legiscan-571968', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('c28ddff9-b4ea-4b70-a882-7d3db20b25fa', '0d726602-17d6-4a39-bc60-6fd0096ec10b', 'legiscan-571968', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ced31528-bc08-45e7-9ed5-3c736208979d', '5f809938-0888-4709-86ec-5bf7cf85b035', 'legiscan-571968', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('fe38d189-583f-4f0c-a7db-a3280c843868', 'd70daa3d-6b01-4730-8328-fd7ba590cbf4', 'legiscan-571968', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('01246da8-cd12-43e2-972d-d324f0d95e97', 'e2c77197-78cd-439c-a4ba-0b4b9e987662', 'legiscan-571977', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8b551991-2346-4771-b5b3-79f2c0a4c52e', 'c4f5b5db-1007-4d14-9491-d85c5ad75c9b', 'legiscan-571977', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8fa53251-660d-48a4-841f-83602b44f6e4', '5eeb4c1a-324c-45e9-84de-10876ec522c5', 'legiscan-571977', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('dd7c67f8-8420-4678-8a8e-779a49290c14', '93401c6b-f4c8-4df5-bdfd-5cd83575677b', 'legiscan-571977', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ef3fd8fc-d1c8-43c8-aaed-9e8789a997d2', '2eb2398a-7ebb-49ca-8f87-15f907f0e34c', 'legiscan-571977', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('fb114219-d7e6-4e15-9635-0c7b15211f92', '434fd1f7-9806-4948-b624-0d474fa01330', 'legiscan-571977', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('1c993842-fb4d-4fde-aac6-80bc55d501b8', '1c6340e5-e000-4488-ab91-425872b7daa6', 'legiscan-572021', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('1ec775ca-0336-4995-9d74-6ba063486dcb', 'b9bdb44b-f86a-47df-95a0-248bd835f708', 'legiscan-572021', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4b5d1f27-b94a-4188-8156-88a7e407f80c', '0da3f79a-7dfa-4a09-bdef-4c3f80a36086', 'legiscan-572021', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('592dcb64-22a9-40a3-a598-104ad159bebb', '9a43e1e3-fb4f-4b34-883c-87eaae86d865', 'legiscan-572021', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('f8f6c004-f01f-4224-a326-7b3dfda48b4d', '246780a1-f035-4d74-8422-3551f9168803', 'legiscan-572021', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('fa6f152c-8ac9-4382-9be7-5b06e9cb84cc', '7da9a768-2586-4fe7-a91e-581bc73109a7', 'legiscan-572021', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('451eeb58-5499-400e-b9e3-240eef0bf32d', '0796b24c-b547-40e8-84c4-2b78bd846b70', 'legiscan-573781', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('c0ab1ab4-557e-4f7a-ae9c-cf8d6149afdd', '88b6dab1-5e10-43d9-b65d-496d3fb7089e', 'legiscan-573781', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('2a291b80-0165-47b1-9501-22753f514d84', '5a9e6bfd-6bba-45c6-aac6-c80d856b65ae', 'legiscan-575212', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('a526661b-5e04-4552-b045-9bd28484d2fa', '5f2bc433-4c11-4e71-b2a7-c41f51677efa', 'legiscan-575212', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ec54757c-0348-40e4-8725-f6138c084261', '7f65d8a2-1c66-454f-ae7d-2058c6364488', 'legiscan-575212', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('febc7c8e-5897-46d2-8804-7f5f120fb97b', '0c110280-af0c-436d-9db5-f509aa25140f', 'legiscan-575212', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('2419e2e4-9cb1-432d-a201-997a3e23da90', 'cec163c6-0060-4d12-b6dd-bef25afa83f7', 'legiscan-575512', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4ae11853-70bd-4a47-bd79-3cb96d071f2e', '6509a122-07e5-4bb1-a642-7e7c8b2505af', 'legiscan-575512', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('78782d31-730a-4fd9-b85e-945075bebe72', '4700280e-a83b-4359-9350-355ea86288fb', 'legiscan-575512', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('7ddafcc4-1d2c-462e-9f9b-31b470a62d4f', '14b3374a-98c2-49c2-a6f7-dec197d47b78', 'legiscan-575512', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('865394be-fc44-4bf5-9530-255b22fe9658', '0ba55c56-df7e-4f74-9642-b63665c10503', 'legiscan-575512', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8ad393da-ac34-4f3d-b26f-cdaddce77604', '61c94084-358d-4a19-b3cc-133bf9ce10ea', 'legiscan-575512', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('c2490299-e406-4b80-b3ad-2b7866b77bd0', '994bf96f-8c3c-4fd4-8b86-002709985b93', 'legiscan-575512', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('db9717ba-45a0-4139-9198-d9cbdeca0fe6', '39f1d9cf-3b04-4053-9666-16ed39ec24f1', 'legiscan-575512', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('0a82dc04-ec54-4cca-9d5e-5c74d91e12e8', 'ba68e2c4-ebcc-4bc8-989a-3ced72d9ba49', 'legiscan-576228', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('389c0559-32b6-4922-9702-b5775f16b488', '3884bccc-6b4f-4324-9a6a-fb2571a4ea22', 'legiscan-576228', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('7df10642-5eb5-448a-8450-fff030e6c7d9', '17c7deef-84dc-42db-ac05-d57a589d426c', 'legiscan-576228', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('9b580663-bed5-4999-ab51-a67e2b2d0d14', 'ded9b3dc-66a8-42a0-bd94-4968b4325b4c', 'legiscan-576228', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ddc23bbb-8c08-426d-9983-50e39da0424e', '984c97cf-0899-4e3b-afde-97417d96c6dd', 'legiscan-576228', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('e8e04262-90a5-478e-8d5f-34aaacfabb7d', '5cd0deec-aa76-4c21-a884-ae14d1326d35', 'legiscan-576228', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('01a00ece-8478-41bc-9f06-07449b3aeb83', '6dd0de59-1177-4819-96b3-4c5246a9973d', 'legiscan-576498', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('327d94f7-c75f-43e8-8397-8286229188a7', '4166a2a0-f9f0-4a60-8081-7a191ab506dd', 'legiscan-576498', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('9c937cc4-fe92-424a-8a99-56f18e08f98a', '81311ca1-2de3-4b25-b579-b1e963acc0d3', 'legiscan-576498', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('c9d76589-54a2-4eec-ac86-50c425db13ba', '310ecfd0-48f0-45c7-9a69-1b9a928f1d20', 'legiscan-576498', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4f6a990f-ea7d-40b7-ada8-29c735425cf5', '25a55742-6e61-465b-a0e3-c5eb0f5f7270', 'legiscan-579496', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('6d9644fe-753c-4646-a063-f6b9e1972276', '73a3f23f-75d0-4ea3-a32a-d11d67dbd130', 'legiscan-579496', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('511d9ebe-5267-4751-89ae-d3f56113f38d', 'b0cc5c0c-8668-46bb-83e9-a1dbb41e3660', 'legiscan-579543', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('7da93038-df98-40bd-8d16-e3360c03a3df', '29c992d8-aa79-4ec7-8969-2f4d6cb8b997', 'legiscan-579543', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('80d8f513-8594-498f-a804-ccbc8b878a73', 'd878bea9-d524-4d16-a251-6bb726790072', 'legiscan-579543', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8d52aa4b-4e08-4663-ab3d-0aa5c24dfc33', 'c4e3e542-d7da-4fef-ba96-ec0116ef4fc3', 'legiscan-579543', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('919506d6-d78b-4a72-acf2-b8992cce562e', 'd5a25470-57ca-4d23-8721-e0099cfc1c54', 'legiscan-579543', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('f5f66479-9285-486c-9c21-d29bab49f45f', '74824080-af0c-49d3-b90c-e33322d499aa', 'legiscan-579543', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('15026d88-c58b-41d8-a631-d8979fbbf8d0', '46bbc15b-f783-4f61-b0f5-6953928ba157', 'legiscan-580462', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('60aa7533-29ca-408e-a9ec-5d5cc944d8a1', '98dc99e6-a469-4774-8a25-c3159acdab9e', 'legiscan-580462', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('6137d397-821b-441d-a45c-9725ddfc3703', 'ad64b835-6cca-4f3f-af5d-93caa9ab4932', 'legiscan-580462', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('d7ce408b-6e16-47e1-a4ab-64591d2e40bc', '4182b28e-68d6-42d5-8680-580ad6aff8ff', 'legiscan-580462', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ff2e1fea-5c42-4244-b7ee-8b5223d04fb4', '97ca40ca-2505-4fde-90d7-46a537241f54', 'legiscan-580462', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('01db8156-e7bb-4599-9176-600686f6ce1f', '43ecf34c-85fc-417f-af6c-0715b87b9872', 'legiscan-580709', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('2b41326f-57be-46f6-ad86-0a759bf8df4f', '0ea0cf0e-c475-428b-bc07-0e66e34e0b2a', 'legiscan-580709', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8357dd6e-769f-4387-9602-16cb3798b7da', '0c578b96-4bbe-4b07-b556-73e1e7395af9', 'legiscan-580709', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('b23cba23-86f7-4c54-81f5-0b56434842d1', '1bd7fe4a-2f8d-4638-8790-8e8275d8fa9a', 'legiscan-580709', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('b26c0b0f-7205-42d6-9384-c83665c89afa', 'eee497b5-05a6-45af-958c-0e708ddea714', 'legiscan-580709', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('013c6527-84ac-42d9-816e-40c9b327ec02', 'd625b6cc-c74e-4150-99b2-cdff2e5dbfe9', 'legiscan-580980', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('41ecd065-7c4a-481d-bbc0-96d3fcffb482', 'eef45443-815e-478e-9e5b-9bd632757112', 'legiscan-582340', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8aef3320-0c7f-4e86-9b0f-64812a4aae33', '5f65f7c4-c6fd-4399-b6d6-856e610ab040', 'legiscan-582340', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('d34634b4-6897-4793-8b85-46724301658f', 'a6d4d32f-805f-4d6b-802f-aa792ba026d8', 'legiscan-582340', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('dec7b709-0f68-41e8-9f89-eb2ef6c274e8', '04e95de3-8a02-411c-a6e0-576fba9dcd89', 'legiscan-582340', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('0662ccf3-55c9-418c-b49f-493b4edcc230', '4662fa9b-ad2a-4e5a-9be1-4c44dc42818b', 'legiscan-583311', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('31b4c5f0-eb56-4b97-92ea-eedfb6850d36', 'c2f13f71-2775-455a-90b5-575f1bd68bc1', 'legiscan-583311', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('57e63ddb-b011-4654-aacf-00ad10a8285c', 'a236551f-23c1-4d72-aff3-d1ba93b63843', 'legiscan-583311', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('89f6c5ea-7c4f-4cb6-8d98-001ce9eaad89', '270693d5-45a2-414a-b3b5-03d75e12bc0e', 'legiscan-583311', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('b094ac16-aa47-435c-a3f5-be56eb979c1f', 'ebc4f6db-387c-4f8a-8d3a-9fb994821321', 'legiscan-583311', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('bb62da11-ed05-4e73-9a67-dc1b3c996933', '0b686897-8ed0-4392-8a35-287722fdca8e', 'legiscan-583311', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('c735967f-678f-4cf6-9c66-aa7a902caba3', '6a78a980-2db3-4546-a258-6479ef2c8df3', 'legiscan-583311', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ce27ea4b-d4ec-4be4-83a7-3d84829c683c', 'd3d7c8cf-0f4f-44d5-aebb-ee5fa13e51ab', 'legiscan-583311', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('896a697e-c61d-4586-a0f2-d3f8e9a626f0', '56ae2c18-ea90-4c80-a83b-5a5c05ef2f9f', 'legiscan-583323', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8fbdc745-3f91-494b-8899-5b69920b35f7', '840ed11f-a921-4e40-86fa-eba526973a87', 'legiscan-583323', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('4b793fe8-2b7c-4b63-a8e2-a839f6ecf37c', 'dc8084c2-fc3d-4600-afe3-702c780d2c72', 'legiscan-584695', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('7d2abf1f-16df-4621-b986-0f4360233212', 'af25a6c3-5cfb-4976-bc9e-e03cab3d392c', 'legiscan-584695', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('e0a89cd9-2442-4563-8f16-99bfb5b8f5b5', '6b140764-6a1f-417b-81b6-0669731d9925', 'legiscan-584695', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('1830e4b0-5361-4221-b4c2-1a0ed5aacaf3', '4062881e-e9bd-4f3c-b2fc-e2a882363069', 'legiscan-584993', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('378460d3-ee31-468d-a8d2-fd74329fd207', '4b03e56a-0d7a-4e02-bf0c-127c2eb008fd', 'legiscan-584993', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('5b688140-5ca7-45da-b358-5f615914924b', 'a9bda90e-c52f-42d4-ae70-ef78881c64a5', 'legiscan-584993', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('8bbdc945-0aa1-4a80-b52b-9806b9c8c62a', 'f8c132d6-c3f9-4b35-8012-e3e1265b3523', 'legiscan-584993', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('ef0c1477-84c1-4fc4-a9a9-49247d5eab0d', '2fee7a7a-90bb-4b83-967a-a266bb9e9b83', 'legiscan-584993', '9d705aa3-2783-4e59-82dc-677131a466e8'),
  ('18632547-2f4f-47ea-963c-9df861846d23', 'b27977ef-75a0-4b48-b390-2ff2a2a5d3c2', 'legiscan-685626', '107321ad-834f-4633-9194-483201d76e66'),
  ('49816509-db1c-4f65-90f6-add2ff25bc5b', '07a95cf5-d79d-4320-a88e-53f547a64569', 'legiscan-685626', '107321ad-834f-4633-9194-483201d76e66'),
  ('781db731-6e15-4341-af28-81cd2ad2ecc4', '775ebf50-52ec-4994-9dbc-fb3f2265cd55', 'legiscan-685626', '107321ad-834f-4633-9194-483201d76e66'),
  ('79989688-90df-4f53-85ae-fa61465987db', 'c841ea38-a275-4b7a-bfa5-6d986d92a32b', 'legiscan-685626', '107321ad-834f-4633-9194-483201d76e66'),
  ('a03c078c-b8fc-4ec0-a6e9-17e19b566e4c', '32b33948-bdca-439f-8933-d208a8bb37fb', 'legiscan-685626', '107321ad-834f-4633-9194-483201d76e66'),
  ('ace53435-c3a3-4236-a1c0-ca81315e0fd3', '6ae3937e-0675-442a-a324-35920bc78dfd', 'legiscan-685626', '107321ad-834f-4633-9194-483201d76e66'),
  ('edda94d7-2025-405c-a1ca-e502bac8d8d3', '7e52c963-82c6-49a6-98b0-25434723da16', 'legiscan-685626', '107321ad-834f-4633-9194-483201d76e66'),
  ('ff49b2d1-a86f-47c1-bfb0-ce1badbe6f59', '34a27996-2649-4135-bf1c-5ce83586cf26', 'legiscan-685626', '107321ad-834f-4633-9194-483201d76e66'),
  ('282a4226-6781-4fca-ae83-76f77aea77d3', '25443199-e3b3-461e-9228-85c845377dd6', 'legiscan-687543', '107321ad-834f-4633-9194-483201d76e66'),
  ('36fa4a85-f42a-41fb-b2cb-0d01ca239697', '84ba2085-3a09-4e99-bb2c-f21f86bf70e9', 'legiscan-687543', '107321ad-834f-4633-9194-483201d76e66'),
  ('61cbfff1-1201-4132-b18e-bb3923f45d55', '1affbfcf-f230-4ccc-9546-da9299181d2b', 'legiscan-687543', '107321ad-834f-4633-9194-483201d76e66'),
  ('b50b9aec-b325-4f22-bcb0-9de1a0a46951', '9b8cacf8-74db-4992-9beb-008848fe7641', 'legiscan-687543', '107321ad-834f-4633-9194-483201d76e66'),
  ('de3787d8-6439-4627-ba32-bf3220a623bd', '7a90b7d1-161d-4834-8b84-bd62dc6d91d1', 'legiscan-687543', '107321ad-834f-4633-9194-483201d76e66'),
  ('17038e6a-1987-4319-9894-beb6df3280ed', '40a5f7ee-ae7e-48b3-9021-99505e86ddfd', 'legiscan-687974', '107321ad-834f-4633-9194-483201d76e66'),
  ('3a11a256-3ca7-4f4f-90fc-aa3c28922fd6', '7c0e3fd9-0de7-4015-90c0-4e8edce01f4a', 'legiscan-687974', '107321ad-834f-4633-9194-483201d76e66'),
  ('932a0f8f-fb69-49b1-a5a2-4bf8c2b5910f', '7bb42955-0c68-423e-99b5-77c814ddd665', 'legiscan-687974', '107321ad-834f-4633-9194-483201d76e66'),
  ('a8c6e8d4-5be5-49fb-b62d-23e14f71bac6', '8a776a8a-a3fd-42b8-b7e1-a7c3e7bece60', 'legiscan-687974', '107321ad-834f-4633-9194-483201d76e66'),
  ('c525d141-5599-4c04-8636-dddfbc1a9be9', 'b7136143-97b0-4d47-98df-116b2211dfb2', 'legiscan-687974', '107321ad-834f-4633-9194-483201d76e66'),
  ('fbdedc77-f0cc-41ee-b72d-337ad6110938', 'c6438ce6-bda1-442f-9abe-063a1541f5f4', 'legiscan-687974', '107321ad-834f-4633-9194-483201d76e66'),
  ('030488b2-95a4-4696-b5c2-a724456f2c7e', '2b046422-dd7d-432e-ab90-103b8ca711b8', 'legiscan-688053', '107321ad-834f-4633-9194-483201d76e66'),
  ('0d252d00-d190-4d5d-9c21-3d8a12b7eebe', 'cf7d00b6-c7b9-4e2a-9028-eb5cf3a1628b', 'legiscan-688053', '107321ad-834f-4633-9194-483201d76e66'),
  ('57fa3251-72ce-46ba-9656-c72fe79f848d', '2c565f15-66b9-42c2-b9b4-ef6c046b394f', 'legiscan-688053', '107321ad-834f-4633-9194-483201d76e66'),
  ('65b4c0d5-71d2-4163-9f0d-0839c72b2584', '703c2021-8885-4b96-a91c-d55193231ad3', 'legiscan-688053', '107321ad-834f-4633-9194-483201d76e66'),
  ('86b27d07-30a4-40d8-a4d9-aeb596bd695e', '9642eca2-bc33-475a-b5aa-c75b2f3d8214', 'legiscan-688053', '107321ad-834f-4633-9194-483201d76e66'),
  ('a4d5cc2c-83d8-42a7-8b6f-ffa3a9102bb0', '766c4325-6e99-48d2-9a9a-ec8cf787cdfc', 'legiscan-688053', '107321ad-834f-4633-9194-483201d76e66'),
  ('edd8e1b9-9c01-490e-a419-b3dda60c11ef', '81919b6c-8653-40b2-80f8-efcfea18c410', 'legiscan-688053', '107321ad-834f-4633-9194-483201d76e66'),
  ('f1176fd1-3e35-4496-a83e-db033846adc3', '9cbd6653-3379-4ea6-ac50-23f631c32205', 'legiscan-688053', '107321ad-834f-4633-9194-483201d76e66'),
  ('3e1de901-784f-4e7f-9d38-26237da42315', '2327075d-1a17-45d0-8eca-58a41e05e17d', 'legiscan-688667', '107321ad-834f-4633-9194-483201d76e66'),
  ('856eba92-9a27-4da1-bf22-4d0287ee1a8d', '0812769b-e705-44cd-80a6-fb7a91a554ff', 'legiscan-688667', '107321ad-834f-4633-9194-483201d76e66'),
  ('aef212a7-43cf-405a-92fa-ea15d590b909', '4957041d-155e-454b-b6d6-7f061ad1d761', 'legiscan-688667', '107321ad-834f-4633-9194-483201d76e66'),
  ('f0167ef9-c5bf-43ea-9c66-cc05d1417b14', '02cbeb50-6926-4355-9ee9-e2e9eb9874c7', 'legiscan-688667', '107321ad-834f-4633-9194-483201d76e66'),
  ('f0cad95a-b212-4050-8358-76c165c8b24f', '82eaa83a-5932-4c9a-9c0d-3c0e58899d40', 'legiscan-688667', '107321ad-834f-4633-9194-483201d76e66'),
  ('1d211a26-bf2d-465c-baf1-596d0e2f40a7', 'ce35a4ed-6f3b-4f57-b335-08ad92e5a5be', 'legiscan-688668', '107321ad-834f-4633-9194-483201d76e66'),
  ('292b69a7-b148-484e-ad5e-8259bb2cb2b6', 'a11ef85d-f7db-451c-aa62-88b713825384', 'legiscan-688668', '107321ad-834f-4633-9194-483201d76e66'),
  ('5c2fda44-976d-4aa9-aa46-add050ec212c', '992e39b3-b4b2-42d2-b183-3b6c130696bb', 'legiscan-688668', '107321ad-834f-4633-9194-483201d76e66'),
  ('80cd0715-0ca1-4146-ac07-6a6e75633cd1', 'ace0ec4a-ea29-4737-9e22-98de5b2b84a9', 'legiscan-688668', '107321ad-834f-4633-9194-483201d76e66'),
  ('df6f8b4e-5ba9-4a5b-8598-d78c7459be73', '427617e6-9dff-4483-b54a-22b5947a15b8', 'legiscan-688668', '107321ad-834f-4633-9194-483201d76e66'),
  ('24085e10-989b-41ff-a21a-eb7c3aa45b3d', 'c4159b26-bb47-419c-a659-2d60cccbce70', 'legiscan-689563', '107321ad-834f-4633-9194-483201d76e66'),
  ('4736801b-8e97-46cd-9d54-e97969bb1b67', 'd7efd50b-a4c9-45bf-a469-5b369efa2305', 'legiscan-689563', '107321ad-834f-4633-9194-483201d76e66'),
  ('4b9fa8df-2987-450c-be14-d6942aefb3ae', '75d2f5fe-90a0-47b3-a7b6-c0bcd89613af', 'legiscan-689563', '107321ad-834f-4633-9194-483201d76e66'),
  ('7dd52f7d-009d-4e42-af71-b963672ba73f', '42e17668-a774-47c7-b5c8-98f4b51301bd', 'legiscan-689563', '107321ad-834f-4633-9194-483201d76e66'),
  ('97955621-64ca-4e70-ae46-a1665ea19523', 'c682b060-c8b2-4459-af7d-0541dea7f656', 'legiscan-689563', '107321ad-834f-4633-9194-483201d76e66'),
  ('aab1d280-2903-4278-b403-59b332a0cea1', '31ed1b30-5930-48a2-af80-ded2f58639b2', 'legiscan-689563', '107321ad-834f-4633-9194-483201d76e66'),
  ('a28e92c5-74ac-4b0b-ae90-2eeb4687d878', '6c935dfb-93be-44d2-998f-083a894cbf9b', 'legiscan-691459', '107321ad-834f-4633-9194-483201d76e66'),
  ('b52b4c57-8591-4b70-a765-f6ce67ec4fbd', '7a0d43cc-fef0-4bd1-a217-871cb61a67bb', 'legiscan-691459', '107321ad-834f-4633-9194-483201d76e66'),
  ('ea0cbf3c-34c1-4cd1-8e14-83c1a06d6a66', '328e5308-1fef-4b93-b04d-bef0e87479c5', 'legiscan-691459', '107321ad-834f-4633-9194-483201d76e66'),
  ('f8aa549d-e73b-4155-b851-619af6a2c746', 'd14b3021-c1b6-4ec7-9bbe-f5ad3b422599', 'legiscan-691459', '107321ad-834f-4633-9194-483201d76e66'),
  ('67484a59-9536-410d-85a9-f427bff0c5a4', '4b0ac406-cd97-4577-bbaf-88a04c67b12a', 'legiscan-692030', '107321ad-834f-4633-9194-483201d76e66'),
  ('704796d8-011f-454b-9b91-8c7e13fba988', '07718ea9-413b-4212-bf66-f42ed419fa72', 'legiscan-692030', '107321ad-834f-4633-9194-483201d76e66'),
  ('726308c6-89f1-43ad-badd-f5502866eb89', '66c63497-63b2-4243-aa92-0ffdfbf46a14', 'legiscan-692030', '107321ad-834f-4633-9194-483201d76e66'),
  ('c29be68d-0c2d-426b-a08b-b0153a5a2fc3', 'f15a4c9e-44ac-4ef5-bdd5-53f410a38c47', 'legiscan-692030', '107321ad-834f-4633-9194-483201d76e66'),
  ('c71fb396-2922-4868-a67e-4a85dc4a1afc', '7773d737-bd97-47c9-9fb3-26ec2d993bd0', 'legiscan-692030', '107321ad-834f-4633-9194-483201d76e66'),
  ('2e44d15a-5b4e-4275-b5a4-8963364eb3c3', '23da6414-8db4-42d9-a4f6-82b52d1fc17f', 'legiscan-692099', '107321ad-834f-4633-9194-483201d76e66'),
  ('302e5576-92f4-4bc2-ab80-c1039ada4495', 'ae6a6b04-323b-4114-8382-171478d2d66f', 'legiscan-692099', '107321ad-834f-4633-9194-483201d76e66'),
  ('41aa0c77-c662-4886-a2da-d0e5b1636708', '321d5889-2845-40f5-b13a-c034fd29f5d5', 'legiscan-692099', '107321ad-834f-4633-9194-483201d76e66'),
  ('83880049-5e19-4ecf-b5e9-63ee6f71f6d9', 'b35d4725-c4a9-49e6-99a2-21d7ea2590f6', 'legiscan-692099', '107321ad-834f-4633-9194-483201d76e66'),
  ('b776f532-6d9a-49aa-9fb0-6f1a96100f6c', '7cac5e74-6f23-44ef-94f9-b10b11a2e305', 'legiscan-692099', '107321ad-834f-4633-9194-483201d76e66'),
  ('d93036e0-9e91-4ca0-9576-16930d2c3c15', 'f519384e-62af-4429-80f6-c72397204865', 'legiscan-692099', '107321ad-834f-4633-9194-483201d76e66'),
  ('1a5fc086-c097-482b-b3c3-240dfd6451d2', '4df8bd76-fc83-41a3-bcc5-6644df014d4e', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('41bc2c45-f34c-467f-869b-2509aa0c3a30', '860962b3-26ca-4353-bdd2-d755df51ee1e', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('5c0cd6fc-7222-4f37-b5b8-53111316dc3b', 'e61ea623-8acd-4328-9010-a98793d8950c', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('5ea2df7e-512c-4956-81dd-a9b46432c2bb', 'f32fc756-3de7-4382-ba3a-09cb89ec29f5', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('76f3e5d2-60a4-45ec-805c-97d6cd9d35dc', '8b0b26dd-3e7f-410e-9ad3-03f2d8571757', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('83de434e-0335-4e31-9c72-7fe81303afa5', '3cbd04cb-a5d5-4bc3-8b09-b5eece7239bc', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('88443b6e-cfa9-4612-be43-5605a35394c3', 'b3238b11-767f-4c4f-8f57-3bd2f7000403', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('a60282c2-b2c6-4d3b-a142-f1a4a6a26ffd', '68f785ac-d9e6-4e83-8c10-dcdebe8da859', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('a74acabe-0f7b-490c-8ce7-bf4c4088087e', 'd69ebcd3-dd27-4790-8cb0-cb17d36e8992', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('b2d40e22-678e-4461-bdc7-7ccb6d699949', 'a614776b-3d16-4387-9fc7-734f22ebe248', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('be532ccb-d05d-4785-8f34-c3880016b8ca', '223c771a-88e7-4e86-907f-b30fca29bb8b', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('ce8734f3-527e-4505-aad6-750963179cfe', '7c2db08b-70c0-4ce2-af44-cc39255bd09c', 'legiscan-692545', '107321ad-834f-4633-9194-483201d76e66'),
  ('91b8e9e4-a847-41df-bd6f-6da8e5405838', '783fb25e-bedb-4203-83b8-4abad386c0da', 'legiscan-692798', '107321ad-834f-4633-9194-483201d76e66'),
  ('b444fe8e-e7de-4f7c-8245-b17dd53d82d3', '99f043be-5497-44e7-b24d-9e4e46ba4bb2', 'legiscan-692798', '107321ad-834f-4633-9194-483201d76e66'),
  ('bc02d22a-ac4e-4511-9b3e-2201f354ebc0', '2a5e552b-8892-44be-ad66-6075c2117359', 'legiscan-692798', '107321ad-834f-4633-9194-483201d76e66'),
  ('0180a961-3117-4a40-84b7-8bea2bc12b0b', '6e85a6d7-b74f-42a6-b467-341bf2fb46cb', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('02f116ba-5f39-451a-a2a8-f68ce7ff5ae7', '1ae79068-14b6-4f95-8f89-b59b81507baf', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('0359d480-374c-4466-8db7-d4e897c1634b', '543cd525-0896-4b6e-9795-edefd867537b', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('0a0d211c-b18d-4374-8b9a-89ee01c62c7e', '1382d256-aa98-481f-9eb9-2ba17e02d9c6', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('1e8b3c23-569c-413f-a21b-2de3765e55bd', '435ba51c-786c-495e-8c39-18a95ef862cf', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('41c27a81-980d-4d51-af9e-6ed690a04771', '06e1626d-25c0-475c-94a7-80550b4ef54b', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('799265f7-0b72-4f32-913e-e401d2d42f57', 'd0d874a5-e446-49ec-ae74-25b9b7a27314', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('97a019c9-8fd0-4d2b-be18-3479c6c2a31f', 'ade91f62-3114-46eb-a488-559767e7916d', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('b04565ab-2eb7-49f7-b526-8a0b7af35851', '7da997b4-6329-4bc9-b9f2-2f903bc29607', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('c8be2e51-e014-4ce8-81fd-103f71ac0c34', '930a13ae-3077-4e85-848c-b03a772d9848', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('d48e12fc-fd54-4b06-8453-6d68979ef091', '9a66c958-7b95-40d0-aa5c-cd9e38454abf', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('dde75c34-4a7b-46ff-a721-4ef4e8ea4c9a', '90a349bf-2697-4718-a77d-eafba11ad2b8', 'legiscan-692922', '107321ad-834f-4633-9194-483201d76e66'),
  ('11792b34-036e-41d2-bdca-3e204c66a9d4', '0127fea7-cc3b-44d1-981c-5bc2828e7924', 'legiscan-696204', '107321ad-834f-4633-9194-483201d76e66'),
  ('42b026bc-56ae-4e2a-9ef9-891de66a19f2', '1405721e-d1c2-4eb6-bdf7-3c8a10c2a438', 'legiscan-696204', '107321ad-834f-4633-9194-483201d76e66'),
  ('4c45bd6f-5a82-4f9b-8fee-d918726ec377', 'a637afe7-73eb-4889-a8f8-a88b29dddd39', 'legiscan-696204', '107321ad-834f-4633-9194-483201d76e66'),
  ('8e011d29-7932-45c5-b3b1-fce069c73b02', 'f2f16140-7f9b-4454-9ffb-e001f7248d21', 'legiscan-696204', '107321ad-834f-4633-9194-483201d76e66'),
  ('d3841984-eeac-4d19-a531-15471d2e4658', '099f0b61-e04b-48d3-9f5b-c6c0666473ca', 'legiscan-696204', '107321ad-834f-4633-9194-483201d76e66'),
  ('f619bcb4-25dd-435d-bf4c-e72b11491ce7', 'd278a151-f5ef-4110-8cf3-3a8469d6b1b1', 'legiscan-696204', '107321ad-834f-4633-9194-483201d76e66'),
  ('0cdd2ad7-fcc5-4b43-83e5-1fec3c2380d6', '60636c72-5e91-448a-8ee5-f1fc82bb9c89', 'legiscan-696221', '107321ad-834f-4633-9194-483201d76e66'),
  ('29b7c29b-bd81-499d-8015-16630a7a6f05', 'a82ca11f-5f73-44f9-9586-fab03cbcccb5', 'legiscan-696221', '107321ad-834f-4633-9194-483201d76e66'),
  ('84e6e7c2-3f59-4ac2-ac2c-53ccfc3cde6e', 'f0207843-3378-4ccc-8972-813716785172', 'legiscan-696221', '107321ad-834f-4633-9194-483201d76e66'),
  ('a5c6c0b1-8d9b-48fd-a1ca-1de231d170ee', '6a119bcd-b11a-468d-9520-fd949624d49a', 'legiscan-696221', '107321ad-834f-4633-9194-483201d76e66'),
  ('d2f480bf-77af-4f12-b19d-219603269a36', '40e8651f-94ac-40dd-b1b4-024e9c5b73fe', 'legiscan-696221', '107321ad-834f-4633-9194-483201d76e66'),
  ('e998bcde-9aa8-4338-9598-b8eda518537f', 'b2924eb3-745b-488d-ba82-b40faa6ebec8', 'legiscan-696221', '107321ad-834f-4633-9194-483201d76e66'),
  ('3dbfa42f-6630-4076-b020-9cc77987bf67', '6d5e6178-b4eb-4954-896b-92c4f9ac94e8', 'legiscan-696346', '107321ad-834f-4633-9194-483201d76e66'),
  ('6095db16-4f1b-4088-b861-1e454c762d4c', '836989b6-1b2b-4d83-b837-bf79c0b7349e', 'legiscan-696346', '107321ad-834f-4633-9194-483201d76e66'),
  ('b463f8f8-8371-4178-9206-b4446260f60d', 'b4d78a8e-25d3-4d7d-85ec-ea8107926f88', 'legiscan-696346', '107321ad-834f-4633-9194-483201d76e66'),
  ('d955dc95-555c-47d6-a6c6-94334b16f2f3', 'be90db8b-9d47-4aed-9c77-c17446b3f73a', 'legiscan-696346', '107321ad-834f-4633-9194-483201d76e66'),
  ('eb104ba6-4ca7-4fe9-97a4-da80194c6c72', 'ddce618d-bebd-45d0-90f8-32678c487efb', 'legiscan-696346', '107321ad-834f-4633-9194-483201d76e66'),
  ('eeec13ac-388b-468e-a6d8-80f622022da4', 'b7c89d85-41e4-4350-9ef5-7710250a5d7a', 'legiscan-696346', '107321ad-834f-4633-9194-483201d76e66'),
  ('2245ef19-73e4-4b40-9b69-7ef7340f42d2', 'b684d988-42fc-447f-bb67-138e3427c46a', 'legiscan-696784', '107321ad-834f-4633-9194-483201d76e66'),
  ('6532a2f3-aa00-43b5-aa44-0ed4406b6dff', '6920c37f-e663-4ba8-bb09-1b9e0df810d8', 'legiscan-696784', '107321ad-834f-4633-9194-483201d76e66'),
  ('738e141b-8d1c-408b-a58c-8dc848daf431', '802aa39d-b9e5-45e4-8f20-95b87bf9eefe', 'legiscan-696784', '107321ad-834f-4633-9194-483201d76e66'),
  ('a34de0f1-8108-4e95-8b8e-02d537512527', 'ca46b1d7-a5f7-4e56-9caf-bb2caffa2d00', 'legiscan-696784', '107321ad-834f-4633-9194-483201d76e66'),
  ('c089d33f-9658-4db7-a085-c771fc83916d', 'a007fb8d-7960-4c4e-8726-e4ed25c803d6', 'legiscan-696784', '107321ad-834f-4633-9194-483201d76e66'),
  ('c959cb72-2b07-4f16-8756-676fbabd87db', '872602a4-09cc-4473-845d-e53492c011bc', 'legiscan-696784', '107321ad-834f-4633-9194-483201d76e66'),
  ('35c12d31-64a5-4231-8e2d-1f09c5888c58', '080a5642-a906-4c7e-98f0-961cb9712a74', 'legiscan-696791', '107321ad-834f-4633-9194-483201d76e66'),
  ('56c47b67-34a8-4bf2-bec9-d448f5fbb730', '6bdc60f4-dda5-4db3-a8cb-84c59930e769', 'legiscan-696791', '107321ad-834f-4633-9194-483201d76e66'),
  ('645bd552-3a35-4bbd-b97a-5e5d0dcabe3c', '3d44905f-629e-4ed5-b8e7-a7d1eed1b47c', 'legiscan-696791', '107321ad-834f-4633-9194-483201d76e66'),
  ('9d84b85a-e15b-44fd-b2b8-0d004d134411', 'b7948b05-5222-48cc-89e2-84570d4ace32', 'legiscan-696791', '107321ad-834f-4633-9194-483201d76e66'),
  ('c80df0dd-f193-4b79-82c2-92e685bcf2fa', '3e698c29-78c5-4ab7-be69-11e31282400e', 'legiscan-696791', '107321ad-834f-4633-9194-483201d76e66'),
  ('cbe0ba6a-02be-4310-9eba-214145537fdf', '9072b6a1-958b-40a7-ba59-d0fda40d2aa2', 'legiscan-696791', '107321ad-834f-4633-9194-483201d76e66'),
  ('11a86c78-97ed-40ef-9a85-c03ef0259ef4', 'b4889d28-f012-4b50-9fe7-2bef0243b207', 'legiscan-696795', '107321ad-834f-4633-9194-483201d76e66'),
  ('14c446c6-95b0-4f37-8f0a-03ffa4d3bb35', 'f40e7f10-9e79-444a-be73-7d650f11531d', 'legiscan-696795', '107321ad-834f-4633-9194-483201d76e66'),
  ('3c034029-2333-49fa-b312-318edb84dd56', '93a64f98-6466-4fe2-b125-0e9f7443d8a3', 'legiscan-696795', '107321ad-834f-4633-9194-483201d76e66'),
  ('42135f15-2053-4793-996b-af7be1bd4726', '32e3c20c-efa1-4b79-8270-03bb2a8ffb1d', 'legiscan-696795', '107321ad-834f-4633-9194-483201d76e66'),
  ('9b7166c0-f3ef-4fb8-8b7f-7eaa5c7263a7', 'd6b288f7-ee18-4693-b4b9-ceafeb385271', 'legiscan-696795', '107321ad-834f-4633-9194-483201d76e66'),
  ('e25b5c1f-a7fb-4bde-9696-0165bda65081', '170f02f4-1773-43b0-bff1-06e5089ae7f2', 'legiscan-696795', '107321ad-834f-4633-9194-483201d76e66'),
  ('1c47c7ed-97f8-45c6-a045-f54ae3a2b4df', 'faad5afc-61f2-4234-80bf-2a1d8628da92', 'legiscan-696843', '107321ad-834f-4633-9194-483201d76e66'),
  ('56506029-1ba1-4abc-b742-9f9b9af9b790', '8d064c63-f6e6-4ea2-ac9c-f0aadbb4ba7a', 'legiscan-696843', '107321ad-834f-4633-9194-483201d76e66'),
  ('6684080e-776a-4bb4-9135-ca93a5bcd9ce', '8710a4c2-90ed-4d17-9afa-52a117025df2', 'legiscan-696843', '107321ad-834f-4633-9194-483201d76e66'),
  ('77cba73f-d435-4dae-9ba4-49cd1dc2fe2c', 'e9561701-c84b-4295-8243-c9e9e384bdd8', 'legiscan-696843', '107321ad-834f-4633-9194-483201d76e66'),
  ('aae8302c-af3e-46db-bc89-89cb8f2cd9dc', '61425a2c-7653-43b0-ad35-e3020c246c68', 'legiscan-696843', '107321ad-834f-4633-9194-483201d76e66'),
  ('1c226ab6-8414-4af6-a327-66537c4bacb4', '13a17b0b-320f-4873-bc34-8e67616bc3f3', 'legiscan-706551', '107321ad-834f-4633-9194-483201d76e66'),
  ('329633b0-aa89-4753-adb4-74c4ec4a4c9b', 'e5e30440-52a2-46a0-a5db-9f12a2b332d8', 'legiscan-706551', '107321ad-834f-4633-9194-483201d76e66'),
  ('a2ff4f73-df97-4e62-a194-66a9c975a845', '9f4004f4-39cd-47e2-bf7c-420fd61f5288', 'legiscan-706551', '107321ad-834f-4633-9194-483201d76e66'),
  ('a6a3db8d-5fd0-4d26-b636-5c12e49f119a', '17938b4a-7b64-4a1b-bbfa-94bbb6f9e998', 'legiscan-706551', '107321ad-834f-4633-9194-483201d76e66'),
  ('ae97f9f8-1639-40a3-add4-e927b74de6ad', 'a5515260-a2e7-4e5a-ab15-d5b59fe3a12d', 'legiscan-706551', '107321ad-834f-4633-9194-483201d76e66'),
  ('f5d9f194-3c10-449d-87f1-985afe3188d6', '2214b5be-6bdb-43c8-944f-62d79800fcdb', 'legiscan-706551', '107321ad-834f-4633-9194-483201d76e66'),
  ('80bab9d6-910b-484c-a0f4-713dcdf8397d', 'e39c8933-1fbc-4031-add8-ea7ba4620242', 'legiscan-712346', '107321ad-834f-4633-9194-483201d76e66'),
  ('a8bcceed-5a2d-4349-b921-07ded96b28e6', '37773539-8006-4ac3-8ee4-068f851168e8', 'legiscan-712346', '107321ad-834f-4633-9194-483201d76e66'),
  ('eca6ae16-1e46-4ec5-9218-faffb17ecb9e', '663351ab-69e4-4bdb-b233-c6dff2a42993', 'legiscan-712346', '107321ad-834f-4633-9194-483201d76e66'),
  ('21b28a6a-fb5e-4a03-a991-46930047f5a5', '4bdb215c-42cd-4ae0-b206-f2ee4e7c0dd9', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('41d92f62-5ca3-4383-8611-44da36551d3f', '53b74594-bc58-4663-a6ff-82cfbad909b2', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('4dbebd45-bb2b-4c88-83e4-d51010ba6401', 'b07b0dd1-e891-4285-bdbc-85e8bc5784ed', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('4efee057-f434-4b4e-956b-f6ab2a32d2f1', '5664221d-b1d0-4387-a240-5fb794ed70f2', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('58963740-f23f-416a-b92c-1b445939362e', '714a56aa-5294-4282-8f20-3ae68a7dc702', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('8611d598-ae6a-4e00-b3d2-033d775348da', 'f8c6e0dc-6b52-403c-a952-0fa3d114c709', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('923134ea-ee53-4459-92bc-f1a3fb508765', '55c6ba3a-35f3-4532-a9d4-efca430bc40c', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('94f3aecd-c250-4cfe-b11b-af3cb917a4eb', '462ef080-099b-4e4e-b6e7-c03cf1e09801', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('f80c754a-e834-423a-bd26-38cc08dc9f22', '52a4ef87-f985-4eb9-bc44-6b62606b84c9', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('ff670abc-1252-47c5-8205-21c312fd3f33', '49cc0215-5de2-4f66-a2ec-524f804db79d', 'legiscan-715134', '107321ad-834f-4633-9194-483201d76e66'),
  ('05b27ef6-4bb9-459f-b8e9-33776ed384b5', '794a6e13-9e6d-4e75-945c-c6e48ad08a66', 'legiscan-782211', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('c1b4ad33-24e6-4bde-bbd3-9cc3c0aff99c', 'ab74eada-5863-4322-b7d9-5607337348e8', 'legiscan-782211', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('eaa5d8d2-a680-4047-bd28-99ac7f53dc4b', 'a32859df-c8e0-4bc0-b8f4-1efb32d73b1f', 'legiscan-782211', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('f6d42f4d-7deb-4ce6-8515-527295813395', 'c10effcb-a928-4c73-ba4c-cec0d92e37e3', 'legiscan-782217', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('05e0a72c-6e91-4f3e-bade-e592b2beb986', '1ab04fea-f446-4357-9d95-f156d87a45d4', 'legiscan-782294', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('559388c9-128a-44d6-ae17-4356503570be', 'be7aa6d6-31ac-4d45-87ca-af4e654c7139', 'legiscan-782294', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('b69720c8-c7c6-42f2-98f3-425dcbcae33c', '09255c70-3e80-45f8-93f8-07b31ddc4678', 'legiscan-782294', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('ae551e21-b74b-40ec-ae09-b69a3bfc942d', '01af09a1-6557-4189-b2e3-52ea9df67035', 'legiscan-782664', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('e4da0a82-2dc5-4d63-8630-361d0ccc88fc', 'c84437b6-3ba2-4ba7-84b1-165e3a5ff10a', 'legiscan-782664', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('ca0721bb-ab0d-4596-851d-7c1651a87d77', '010193aa-ee29-4c8e-a82c-bd7419ec3961', 'legiscan-782665', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('e6993315-24b0-4fd5-9a76-d3dff6770d93', 'b3a13bb9-cbe9-4189-a617-9eebe536e535', 'legiscan-782665', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('91840ee1-f86c-4d65-b64e-7f5fa1183bfc', '85e0ef7d-20dc-4dc7-add7-b38d70ca69d1', 'legiscan-782766', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('d60a774c-eb8b-465e-82ba-2b8a6da5310a', 'a38b8c1e-8995-4da4-aafd-3377cc1872a2', 'legiscan-783974', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('dfe1f98e-ad8b-46d8-9148-639920f77a46', 'e44aa4e7-c84d-4961-83d5-53c227c8b1fc', 'legiscan-783974', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('b4e95476-d411-431b-961b-477dd42a5ef1', '16d81111-cb0c-4cbc-bea0-ddde6a0ec067', 'legiscan-784157', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('3693f207-5b73-4206-a35c-5f3377465e90', 'c35d7878-11cb-41ab-a932-b7ba721f332e', 'legiscan-784726', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('4e6a880b-d8ee-4636-b3d2-34648d2ead5c', '0e17841d-284a-46e5-ad0a-123ed68a859a', 'legiscan-785171', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('75811c16-1363-484b-984a-de4ae73f6017', '723e9272-7db2-440e-ae01-e957a9e192a1', 'legiscan-786184', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('d001a313-788e-47ca-aca5-c798bf5edb7b', '134e99a1-42c3-4a97-9b86-937d5234b294', 'legiscan-787935', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('d054987d-605f-42b4-8afe-3c88d8772c0e', '799927a0-14f7-49cd-9c53-b8eb42bba5d2', 'legiscan-787935', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('7b7521c5-6f7d-45e6-9aa6-cce7ded53b82', '322c986a-d9a0-4d59-85ce-ea4631e87d7e', 'legiscan-788892', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('0b62aad6-0e98-4be2-9ff9-931628966137', 'dd9b6a4f-e779-4d11-ad13-aed4dd374599', 'legiscan-789242', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('7c2e646c-cb17-49db-bf15-bf4dfed65478', '4b235dd2-f3c8-4d53-8872-19121f6c4a9c', 'legiscan-789242', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('3f6cf3a8-5646-42a6-9506-13e7992bca24', '4a8e6497-ccf4-461b-9241-193f8a27b42b', 'legiscan-790204', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('50e88beb-3d00-4f97-b7fc-d6c9a9d9c315', 'c35d6eb5-62ef-428a-b808-99375d634dd4', 'legiscan-790204', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('ce006c04-576e-45b7-8e40-e01a2eb2176c', '2405f1f3-dffb-4e3a-8658-1a29b340d5d8', 'legiscan-790923', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('f87f00db-084f-4c74-ac47-5a5047d2fd00', 'df78a3cc-9c30-4d14-80e7-034f1f268dfd', 'legiscan-790923', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('67737d47-1feb-4b54-b274-889b0614a1bc', '0f829554-505d-4933-800c-952d23e6ae55', 'legiscan-791417', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('98a6f801-7cf0-44fd-a160-2c46695bb590', '256a5264-2fca-4408-b681-1aa8ca397919', 'legiscan-795549', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('eb2d8704-dab9-426b-95d1-3c4b9cfccba0', '4a9507a3-8741-4673-8514-c226879fb420', 'legiscan-795549', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('d85202c1-c7f4-498f-a46e-2f627f2fb897', '229d9a53-e948-4635-951d-62fdf6110416', 'legiscan-796278', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('0609093a-6f3e-4d00-a7c9-ddd3c1d71ba0', 'f7cd5522-2159-4840-82a0-ce087bc4bc88', 'legiscan-796558', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('30a9402c-bf67-4809-b9b7-d43ecb0fa6dc', 'c6f89916-0fa6-4eb0-8124-2851f703c2ef', 'legiscan-796558', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('8bc66eab-4304-494c-81b2-be87019979b8', '90533769-e5fc-4b21-b7ef-6126e2a68ded', 'legiscan-796558', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('a4424d17-9900-47c8-8a6a-2df032599e61', 'ddeadb1a-4fe7-463e-a941-6cd450fcd3d1', 'legiscan-796558', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('ac7d368b-57e5-4dbf-9c89-ebbd535fc967', 'ea424fbc-0a20-455e-8f15-5e566afa809b', 'legiscan-796558', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('c0d8c6d6-3a9d-4e05-a0ef-46b415a1edb8', '231906d6-1be3-4118-a84d-da5bf60509c4', 'legiscan-796558', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('d3480762-7867-4394-a564-d12f5b98471a', '19956747-333e-4ed7-9d09-d4cc80fd3019', 'legiscan-796558', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('eea2a03f-9150-4535-b051-6881e244400f', '2f8cf7e2-60df-4c60-ad96-f7468b6ae3f3', 'legiscan-796558', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('87e7f88f-9d55-4046-8509-e7e5158230e7', 'a4ca4932-6843-4d08-a07c-1f73f42ab7a0', 'legiscan-798307', '2f34f135-deba-4add-93c7-1ec6d2553de1'),
  ('158476df-361b-4f37-be51-e20cfb64b28c', '5bedf165-ae2e-432f-b61a-3b360a685181', 'legiscan-913537', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('29c1edf5-c566-46ac-aa91-e4e12382ea0b', 'dde440ba-feb3-40e3-b637-5456e40f6da4', 'legiscan-913537', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('5df05ffe-08c7-4f88-86fc-b7f504e4ffa5', '952a0151-3fcc-4f10-9f7d-166527899f68', 'legiscan-913537', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('9fe07f51-89dd-4171-a316-b3582386c697', 'd753356c-e3c6-46b5-8961-25b88a32b4cc', 'legiscan-913537', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('11645671-885a-4947-95e5-36b94f9c2e76', 'd20aaf5b-4822-450c-b603-3f03697fb671', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('3e7a8f75-2032-4b8b-8c0e-0e7b3402ca93', '7d8a2f3e-b5c5-4c43-a989-3f33bae6123d', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('65621d53-6b8c-49c8-acf9-9f5c0412b7e8', 'e110d9da-e349-4b86-803d-fa14e0d0ecb8', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('8484e036-8e37-4f63-8fc5-2b8d9b0aedbd', '72fc7a87-3279-42bc-9e38-13561845653b', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('8f5e7d23-7155-4a83-99c9-95edf4887e7d', '2b0d8178-81e7-4818-87c7-dc871c8263d9', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('998512ed-33d1-48ed-b309-66bf5bee8434', '50da9917-94e9-4e5e-aeac-1c15111eeca3', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('af19f1e9-6017-4c24-8a64-678ae4c8ec7b', '1cbc658c-827f-4f75-a143-fea3532fe01e', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('c38d4004-227a-4077-ad69-bca5348c0a32', '436c7f35-c33a-4413-9604-dca469a50bcb', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('c40c1db8-fe94-4336-bc75-992d7a7548fe', '698042c8-2117-4e8f-97af-57050e9b9367', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('c53979a8-0187-4643-9c5d-867278a9d989', 'd3fe6ef0-4e0b-4b9e-b657-3af7d20548a2', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('da1acf8d-f30f-4835-b4fd-8ecc8998a87f', '81f8b1b7-d622-4d72-b849-fe57bc203337', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('da8103ad-605e-4b3e-851c-4c96475a6ff9', '35c35803-afd1-439c-bfe3-ff0e23e07b5f', 'legiscan-933399', '01001e0a-f74a-4b99-9f6d-f6e1a3c9bb92'),
  ('1a358e8d-db02-4306-92db-c9716445ff2e', 'c4a885dc-f23e-43c3-bb29-7270fa12faec', 'legiscan-1130330', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('2fb2f92f-930b-4c49-835a-06e396e78f68', 'd6f0b993-e068-4499-a0c4-6ec819b527e8', 'legiscan-1130330', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('302abd2c-74e7-435f-a640-66d49ebf7ec0', '3ea78857-13a1-4ec6-802c-4799c5e5fa43', 'legiscan-1130330', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('5caa9ea1-a18c-4ca5-a80e-f3b4d514287f', 'cbd52fe3-0fc9-4238-ac76-4905b22c3b52', 'legiscan-1130330', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('8586fe64-89df-4400-8e97-399490d49872', 'b1b0f953-f01c-459a-ad7b-2a4fa0544150', 'legiscan-1130330', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('8e52c1f4-5343-4d92-8cf0-a09247d71e8b', '0b2f3deb-7e4e-4c76-9f68-4f4d85bc2882', 'legiscan-1130330', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('d8ddf30e-923f-41f7-a053-a68e42a9abc9', '8a400c81-320a-443f-8548-90fb03f93dd6', 'legiscan-1130330', '8a194a94-03b0-4633-bb54-e799ce8e2351'),
  ('04888980-2640-48a5-9526-ef007861e83e', '7651c3bc-da6c-45c7-aa66-1c95e6625a2b', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('056f2180-a329-4e6e-a33c-33fa0e79d9d5', '81a1be6d-da20-4927-9209-922c7b69cd9b', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('3c20521b-cd35-4770-a3a7-081d3053ccf5', '7e5d135e-c8f7-413b-a88c-76b61bc1614d', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('494ce90c-50b3-4291-bcc2-e6fbdea45869', '72271be5-5a30-41fa-8a58-076a9b69bde7', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('5802aceb-27cf-4790-9eed-cdc06d936297', '79781816-0516-4694-8395-1f455053c06c', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('790f0bf2-bc3f-48af-8c87-83a291f5cf19', '8eff4ab6-fdfc-4b11-8b6e-6ebec5de52ea', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('847c1a5a-88cc-40a0-8961-e01fe33f6b37', '7d3c75f6-da7a-41f2-8738-542a3dd6526d', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('90d14a4e-42d0-484b-9985-e97c6d67b20c', 'de0255f7-f6e4-4cc5-8595-a573486bce25', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('b1d18f4a-f735-4e5f-9c2d-a0b5a9d17650', '38d01e5d-e27c-49fa-ba33-d45d238cd2bd', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('b5704237-214b-410e-8b5a-1216536ccaaa', '97680388-710a-45de-8f74-77f545260c72', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('e71c5af3-7edf-4437-983b-81bd658dd2d2', '69c26fdc-308e-4eac-a049-b95b15072a12', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615'),
  ('f8eec1e5-c37e-4b05-b4e5-b790ef78bd66', '14886249-409d-46f2-88fa-f77b4c31c3e1', 'legiscan-1237829', 'eeaab9d8-7d69-4211-a48c-6336cced5615');
ANALYZE ca_0707_rows;  -- the planner then joins by primary key (EXPLAINed: no scan of legislative_votes)

DO $$
DECLARE v_ok int; v_gone int;
BEGIN
  SELECT count(*) INTO v_ok FROM ca_0707_rows c
    JOIN essentials.legislative_votes v ON v.id = c.id
    JOIN essentials.legislative_votes w ON w.id = c.twin
   WHERE v.session_id = c.sid AND v.source = 'legiscan' AND v.external_vote_id = c.rc
     AND w.session_id = v.session_id AND w.external_vote_id <> v.external_vote_id
     AND w.politician_id = v.politician_id AND w.bill_id = v.bill_id AND w.vote_date::date = v.vote_date::date;
  SELECT count(*) INTO v_gone FROM ca_0707_rows c WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_votes v WHERE v.id = c.id);
  IF v_ok + v_gone <> 371 OR (v_gone > 0 AND v_gone <> 371) THEN
    RAISE EXCEPTION 'CA_0707 PRE: % of 371 rows checked against their kept row, % already gone', v_ok, v_gone;
  END IF;
END $$;

DELETE FROM essentials.legislative_votes v USING ca_0707_rows c WHERE v.id = c.id AND v.source = 'legiscan';

DO $$
DECLARE v_left int; v_twins int;
BEGIN
  SELECT count(*) INTO v_left FROM ca_0707_rows c JOIN essentials.legislative_votes v ON v.id = c.id;
  SELECT count(DISTINCT c.twin) INTO v_twins FROM ca_0707_rows c JOIN essentials.legislative_votes w ON w.id = c.twin;
  IF v_left <> 0 OR v_twins <> (SELECT count(DISTINCT twin) FROM ca_0707_rows) THEN
    RAISE EXCEPTION 'CA_0707 POST: % rows left, % kept rows present', v_left, v_twins; END IF;
  RAISE NOTICE 'CA_0707 OK: 371 VA LegiScan copy rows deleted; kept rows intact';
END $$;

COMMIT;
