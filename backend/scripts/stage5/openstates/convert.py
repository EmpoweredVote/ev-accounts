"""Turn an Open States state extract (from extract.py) into LegiScan-shaped dataset folders.

No LegiScan calls. The output has the same layout and field names as a LegiScan dataset ZIP, so the
Stage 5 scripts (scan_gun.py, build_skeletons_*.py, select_core_*.py) can read it unchanged:

    <out>/<ST>-<session_id>/<ST>/<Session_Name>/bill/<HB1240>.json   {"bill": {...}}
                                               /vote/<roll_call_id>.json {"roll_call": {...}}
                                               /people/<people_id>.json  {"person": {...}}
    <out>/<ST>-<session_id>/.openstates.json   (source, counts, warnings)

Usage:
    python3 -I convert.py <extract dir> [--out DIR] [--legiscan-root DIR] [--sessions 2017-2018,2019-2020]

Defaults: --out ../datasets-openstates, --legiscan-root ../datasets (only READ, to reuse real LegiScan
people_id values so existing idmap.tsv files keep working).

IDs. Open States uses UUIDs; LegiScan uses integers. Integers are assigned once and kept in
id_registry.json beside this file, so they stay the same on every re-run and every new month:
    session_id 900001+, bill_id / roll_call_id / doc_id 90000001+, people_id 9000001+.
A person who also appears in a local LegiScan people file for the same state (matched by the
legislature's member photo number, else by first+last name and chamber) keeps the real LegiScan
people_id instead. .openstates.json records, per people_id, how it was found (people_id_found_by:
photo | name | unknown | made_up); only "photo" is a trusted link. None of these numbers may enter
the database (ADR 0009 section 5; the database refuses the made-up ranges, CA_0480).

What is different from a real LegiScan dataset (also written to .openstates.json):
  - doc_id values are ours: LegiScan's getBillText cannot fetch them. Download texts[].state_link
    (the legislature's own file) instead.
  - Vote marks: Open States only has yes / no / other for many states. "other" becomes NV (vote_id 3);
    "absent" / "excused" become Absent (vote_id 4) when the state provides them.
  - Committee votes are often missing (Open States scrapes mostly floor votes).
  - status is worked out from the bill's action types (1 introduced ... 6 failed).
  - Voters Open States left as a bare surname are matched to the session roster by chamber +
    surname + initial; any still unmatched get a "name only" person (listed in .openstates.json).
"""
import argparse, collections, csv, datetime, glob, hashlib, json, os, re, shutil, sys, unicodedata
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import _door  # noqa: E402

csv.field_size_limit(10**9)
HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument("extract")
ap.add_argument("--work", default=None, help="folder holding id_registry.json and name_overrides.json (default: the folder that holds extracts/)")
ap.add_argument("--out", default=None)
ap.add_argument("--legiscan-root", default=None)
ap.add_argument("--sessions", default="")
ap.add_argument("--labels-only", action="store_true",
                help="write supplements/<ST>/<session>.labels.json (how each printed voter label is linked, for the database loader, task 5.b) and stop: no dataset folder and no id registry is written")
ap.add_argument("--override-routes", default=None, metavar="FILE",
                help="write FILE: each row of the dump (member vote, sponsorship) that name_overrides.json moves to another "
                     "person, by its Open States row id, for the Open States importer (task ID-8 step 6), and stop: no dataset "
                     "folder and no id registry is written")
a = ap.parse_args()
X = os.path.abspath(a.extract)
if not os.path.exists(os.path.join(X, "extract.json")):
    sys.exit(f"no extract.json in {X}. Our private copy may hold this state; bring it back (from backend/): python3 scripts/legiscan/cache_copies.py restore extracts-<YYYY-MM>-<st>")
# <work>/extracts/<YYYY-MM>/<st>: the work folder is three levels up from the extract
WORK = os.path.abspath(a.work) if a.work else os.path.dirname(os.path.dirname(os.path.dirname(X)))
if not os.path.exists(os.path.join(WORK, "id_registry.json")) and not os.environ.get("OPENSTATES_NEW_REGISTRY"):
    sys.exit(f"no id_registry.json in {WORK}: pass --work <the folder that holds it>. A new registry renumbers every bill, "
             "roll call and person; set OPENSTATES_NEW_REGISTRY=1 only for a first run.")
a.out = a.out or os.path.join(WORK, "..", "datasets-openstates")
a.legiscan_root = a.legiscan_root or os.path.join(WORK, "..", "datasets")
meta = json.load(open(os.path.join(X, "extract.json")))
WROTE = []   # the session folders of this run
ST = meta["state"].upper()
NULL = "\\N"


def rows(name):
    p = os.path.join(X, name + ".tsv")
    if not os.path.exists(p):
        return []
    out = []
    for r in csv.DictReader(open(p), delimiter="\t", quoting=csv.QUOTE_NONE):
        out.append({k: (None if v == NULL else v.replace("\\t", "\t").replace("\\n", "\n").replace("\\\\", "\\"))
                    for k, v in r.items()})
    return out


def pgarr(s):
    if not s or s == "{}":
        return []
    return [x.strip('"') for x in re.findall(r'"(?:[^"\\]|\\.)*"|[^,{}]+', s)]


norm = lambda s: re.sub(r"[^a-z]", "", unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower())

# ---------------- id registry ----------------
REG_PATH = os.path.join(WORK, "id_registry.json")
REG = json.load(open(REG_PATH)) if os.path.exists(REG_PATH) else {}
START = {"session": 900001, "bill": 90000001, "roll_call": 90000001, "doc": 90000001, "people": 9000001}


TOP = {}  # kind -> the highest number handed out so far; found once per kind, so a new id costs no scan of the registry


def rid(kind, key):
    d = REG.setdefault(kind, {})
    if key not in d:
        # only our own range counts: bridged real LegiScan ids live in the same dict and are smaller. California
        # (2026-11-20): this was a max() over the whole dict for every new id, so a state with millions of new ids took
        # 14 minutes a session; the numbers handed out are the same.
        if kind not in TOP:
            TOP[kind] = max((v for v in d.values() if v >= START[kind]), default=START[kind] - 1)
        TOP[kind] += 1
        d[key] = TOP[kind]
    return d[key]


# ---------------- load ----------------
sessions = {r["id"]: r for r in rows("legislativesession")}
want = set(filter(None, a.sessions.split(",")))
orgs = {r["id"]: r for r in rows("organization")}
posts = {r["id"]: r for r in rows("post")}
persons = {r["id"]: r for r in rows("person")}
bills = {r["id"]: r for r in rows("bill") if not want or sessions[r["legislative_session_id"]]["identifier"] in want}
by_bill = collections.defaultdict(lambda: collections.defaultdict(list))
for t in ("billabstract", "billaction", "billsource", "billsponsorship", "billversion"):
    for r in rows(t):
        if r["bill_id"] in bills:
            by_bill[r["bill_id"]][t].append(r)
links = collections.defaultdict(list)
for r in rows("billversionlink"):
    links[r["version_id"]].append(r)
events = {r["id"]: r for r in rows("voteevent") if r["bill_id"] in bills}
counts = collections.defaultdict(dict)
for r in rows("votecount"):
    if r["vote_event_id"] in events:
        counts[r["vote_event_id"]][r["option"]] = int(r["value"])
vsrc = collections.defaultdict(list)
for r in rows("votesource"):
    if r["vote_event_id"] in events:
        vsrc[r["vote_event_id"]].append(r["url"])
pvotes = collections.defaultdict(list)
for r in rows("personvote"):
    if r["vote_event_id"] in events:
        pvotes[r["vote_event_id"]].append(r)
# The dump's own roll calls as read, before a legislature's record replaces or drops any (South Dakota, Ohio below):
# --override-routes speaks for every dump row, since the Open States importer loads them all.
DUMP_EVENTS = {eid: (e, list(vsrc.get(eid, [])), list(pvotes.get(eid, []))) for eid, e in events.items()}
# What a state's roll-call link says that its Open States rows get wrong or leave out (Utah, 2026-11-15):
#  - "chamber": Utah's rows are filed under the BILL's chamber (2019 on) or under the whole legislature (2017-18),
#    never the chamber that voted; the link's house=H|S is the chamber that voted.
#  - "committee": Utah's committee votes are filed under the chamber, with nothing in the motion to say so; they
#    are the mtgvotes.jsp links.
#  - "https": the older rows carry http:// links to a site that serves https.
#  - "oh_votes_page" (Ohio, 2026-11-16): the rows' addresses (search-prod.lis.state.oh.us/solarapi/v1/...) are dead
#    (404). The same record is the bill's Votes page at www.legislature.ohio.gov, which holds every vote of the bill;
#    the address names one vote by its session day, chamber and tally after a #, and the verifier reads that vote
#    from the page and the legislature's data (src/lib/stateRollCallEvidence.ts). Committee votes are the
#    .../cmtevotes rows; from the 136th the address is the bill's action list for every vote, and a committee vote
#    is told by its motion: "Reported..." classed committee-passage (a conference report is classed so too, and is
#    the chamber's floor vote). The dump holds most Ohio votes two to four times over (the same vote scraped again under
#    a new key: 135 HB 33's House passage, 78-19, three times): each vote is kept once.
#  - "sd_record_is_the_floor" (South Dakota, 2026-11-17): the rows cannot tell a committee's vote from the chamber's
#    (sdlegislature.gov/api/Votes/83164, House Taxation, is filed under the House with the motion "Do Pass", as the
#    floor vote is), and 2018 files every vote under the whole legislature. Only the legislature's record says which
#    vote is a floor vote, in which chamber, on what question. So a South Dakota roll call is placed only when it was
#    read from the record (fetch-legislature-rollcalls.ts, every bill the scan finds): the record's copy replaces the
#    dump's, and every other dump row is kept as not placed (marked committee, so no step maps it). The dump's own
#    copy of a record vote still teaches convert.py which person a label is (Open States links most voters from 2021).
#    The addresses (/api/Votes/<id>, /Legislative_Session/Bills/RollCall.aspx?Vote=<id>&Session=2018) become the
#    vote's own page, /Session/Vote/<id>, which is cited; the verifier reads /api/Votes/<id> for it.
#  - "sd_sponsors_from_text" (South Dakota, runner 2026-11-17): the dump marks every sponsor primary, and the bill page
#    it cites (/Session/Bill/<id>) is a script shell. For a bill whose sponsors the fetch read (supplements 'sponsors'),
#    the bill's page becomes its introduced text (a PDF that prints "Introduced by: ..."), and its sponsors are the
#    record's members THAT TEXT NAMES, prime or co-sponsor as the record says. From 2021 the text names only the lead
#    sponsor (2018 and 2019 name all, 2020 some): the others have no page a person can read, and are left out and counted (sd_sponsors_not_named_on_the_text).
#  - Mississippi (2026-11-17): "ms_vote_page": each vote's address (/<session>/pdf/votes/<house|senate>/<NNNNNNN>.pdf, a
#    PDF a person can open) is cited with the bill after a # (one PDF can carry several bills), which is the form the
#    reader reads (stateRollCallEvidence.ts). "record_is_the_floor", as South Dakota's: the dump's member lists are
#    misread from the PDFs' prose ("B (122nd)", "Absent or those Bell (21st)", "Yeas--Barnett"), so no dump vote is
#    placed; only votes read from the record are. "ms_full_names": the record names each member in full, from the
#    session's member list ("Robert L. Jackson", "Sam Creekmore IV"); ms_resolve links such a name to one person.
#  - Maryland (2026-11-18): "md_vote_page": each vote's address becomes the form the reader reads
#    (stateRollCallEvidence.ts), https://mgaleg.maryland.gov/<year>RS/votes/<house|senate>/<NNNN>.pdf#<bill> (a consent
#    calendar is one vote on several bills). 2017's rows carry the old page (webmga/frmMain.aspx?pid=flrvotepage&id=
#    hb0760,h-0501&ys=2017RS), which is gone; the same vote is /2017RS/votes/house/0501.htm. "chamber": 2017's rows are
#    filed under the whole legislature; the address says which chamber voted. "md_bill_page": the old bill page
#    (webmga/frmMain.aspx?id=HB22&pid=billpage&ys=2019rs) is gone; the same bill is /mgawebsite/Legislation/Details/
#    hb0022?ys=2019RS. "https_texts": the texts are served over https too. "record_is_the_floor", as Mississippi's: the
#    dump leaves about one member vote in twenty of 2017-2022 on a label it links to no one ("Washington, A.", "Davis,
#    D.E.", "Young"), and it holds no 2023 vote at all, so only votes read from the record are placed (the fetch reads
#    each bill's page and every floor vote on it); the dump's copy of a record vote only teaches which person a label
#    is. The record's members are full names from the session's committee lists: ms_full_names links them.
#  - Kansas (2026-11-18): "ks_vote_page": the rows' vote addresses are the old host's,
#    http://www.kslegislature.org/li/b2017_18/measures/vote_view/je_.../, which now redirects to a 404. The same vote of
#    2017-2022 and the two special sessions is in the archive, www.kslegislature.gov/li_2018/b2017_18/measures/vote_view/
#    je_.../ (li_2020/b2019_20, li_2022/b2021_22, li_2020s/b2020s, li_2021s/b2021s). The 2023-24 rows' je_ addresses lead
#    nowhere (that biennium moved to the current site, which names a vote by its file), so they are left as they are and
#    counted; 2025-26's are already the current site's. "record_is_the_floor", as Maryland's: the dump holds 376 roll
#    calls of 2019-20 and 603 of 2023-24 against 1,050 and 1,091 in the bienniums either side, so the fetch reads each
#    scanned bill's history and every floor vote on it; the dump's copy of a record vote only teaches which person a
#    label is. The record's members are full names built from the legislature's member ids: ms_full_names links them.
#    "ks_bill_page": the old bill page (/li/b2019_20/measures/sb5/, and the API's /li/api/v11/rev-1/bill_status/hb2009)
#    becomes the archive's bill page, /li_2020/b2019_20/measures/sb5/, or for 2023-24 /b2023_24/bills/SB534/.
#    "ks_texts": the old text addresses become the archive's (/li_2022/b2021_22/measures/documents/sb13_enrolled.pdf), and
#    2023-24's /b2023_24/bills/download/?apn=b2023_24/year2/ready_for_publication/hb_2233/hb2233_00_0000.pdf (the apn's
#    year is not checked by the site: year1 and year2 serve the same file, read 2026-11-18).
#  - Colorado (2026-11-18): the rows' vote addresses (/content/hb19-1166vote..., and 2017's committee
#    "activity-vote-summary" pages) are 404, and every vote from 2017 on is on the current site, listed on the bill's
#    page (/bills/hb19-1177, #bill-activity-votes) and printed on its own page, /bill_votes/<id>, which is cited with the
#    bill after a # (stateRollCallEvidence.ts). "record_is_the_floor", as Kansas's: the fetch reads each scanned bill's
#    page and every floor vote on it, and no dump vote is placed (the dump links only 58% of 2019's and 59% of 2020's
#    member votes to a person, and 2017's dump votes are all committee summaries); the dump's copy of a record vote only
#    teaches which person a label is. The record prints surnames ("Valdez A."); the reader names each member in full
#    from the session's member list (/legislators?sess=2019a), so ms_full_names links them. "co_texts": the old text
#    addresses (/sites/default/files/documents/2019A/bills/2019a_1177_enr.pdf, and /sites/default/files/
#    2019a_1177_signed.pdf) answer 301 to the same path on content.leg.colorado.gov, which is written instead. 2026's
#    texts (/bill_files/<n>/download) are a path robots.txt disallows: they are kept and counted
#    (co_text_robots_disallowed), and a desk cites the bill's page for them. The bill pages need only https.
#  - North Dakota (2026-11-19): the dump holds no roll call for the 66th and 67th Assemblies (2019, 2021) and names
#    members by family name only, and its vote addresses are a day's journal with no page. "record_is_the_floor", as
#    Colorado's: the fetch reads each scanned bill's action page and every floor vote on it from the daily journal,
#    cited as the journal page with the bill after a # (stateRollCallEvidence.ts); the dump's copy of a record vote only
#    teaches which person a label is. The reader names each member in full from the Assembly's member list, so
#    ms_full_names links them. "nd_links": 2017 and 2019 bill pages are on the old host without /regular/
#    (http://www.legis.nd.gov/assembly/65-2017/bill-actions/ba3025.html), which is now a 404; the bill's overview,
#    https://ndlegis.gov/assembly/65-2017/regular/bill-overview/bo3025.html, is written instead, and every regular
#    session's texts move to https://ndlegis.gov/assembly/<NN-YYYY>/regular/documents/ (the old form redirects there
#    today, read 2026-11-19). A special session's pages (/special-session/) are 404 on the current host: kept and counted.
#  - Minnesota (2026-11-19): the dump holds no roll call for 2020's special sessions, 2021-2022 or 2021's special
#    session, and its 2017-2020 vote addresses are House pages (house.leg.state.mn.us/votes/votes.asp?...) that now answer
#    500. "record_is_the_floor", as North Dakota's: the fetch reads each scanned bill's page on the Revisor's site and
#    every floor vote on it from the chamber's daily journal, cited as the journal page with the bill after a #
#    (stateRollCallEvidence.ts); the dump's copy of a record vote only teaches which person a label is. The reader names
#    each member in full from the Legislative Reference Library's member list, so ms_full_names links them. The bill
#    pages (bills/bill.php?...) redirect to the current form and the texts (bills/text.php?...) still answer, so neither
#    is rewritten (read 2026-11-19).
#  - Nevada (2026-11-19): the dump holds no roll call for the 80th and 81st sessions (2019, 2021), and its 79th-session
#    (2017) vote and bill addresses are /Session/79th2017/Reports/ pages, 404 on the archive host they moved to and a path
#    robots.txt disallows. "record_is_the_floor", as Minnesota's: the fetch reads each scanned bill's Final Passage list on
#    NELIS and every roll call on it from its member list, cited as that list with the bill after a #
#    (stateRollCallEvidence.ts). The member list prints each member's full name, so ms_full_names links them. "nv_links":
#    a 79th bill's page (Reports/history.cfm?ID=282) becomes its NELIS page (/App/NELIS/REL/79th2017/Bill/4875/Overview)
#    when the fetch read the bill, which gives its key; any other is kept and counted (nv_bill_page_not_rewritten).
#    "https_texts": the texts are served over https too (read 2026-11-19).
#  - Oregon (2026-11-20): the dump's vote addresses are each bill's Overview page, which holds every vote of the bill, so
#    no dump vote names one roll call. "record_is_the_floor", as Nevada's: the fetch reads each scanned bill's history
#    from the Legislature's Open Data Service and every floor vote on it from the service, cited as the vote's member list
#    on OLIS with the bill after a # (stateRollCallEvidence.ts). The reader names each member in full from the session's
#    legislator list, so ms_full_names links them. "or_links": the rows of 2017-2021 carry the old host
#    olis.leg.state.or.us, which no longer resolves; the same paths answer on olis.oregonlegislature.gov (bill pages and
#    texts, read 2026-11-20), so the host is rewritten.
#  - Maine (2026-11-20): the dump's roll calls name members by a label ("FAIRCLOTH of Bangor") it often links to the
#    wrong person or to no one, and it files every vote under the bill's page, which is /LawMakerWeb/ (disallowed by
#    robots.txt). "record_is_the_floor": only votes read from the record are placed. The fetch reads each scanned LD's
#    House and Senate roll-call list on legislature.maine.gov and each floor vote's PDF (stateRollCallEvidence.ts). The
#    Senate PDF names members from the Senate's member list in full, so ms_full_names links them; the House PDF prints
#    "Bridgeo, W.R.", kept as a name-only record that link_check.py links by family name and initial. "me_links": a
#    /LawMakerWeb/ bill page becomes /legis/bills/display_ps.asp?LD=<n>&snum=<Legislature>; a paper with no LD keeps no
#    page (me_bill_page_disallowed). "https_texts": the getPDF.asp texts are served over https too (read 2026-11-20).
#  - California (2026-11-20): the dump's vote addresses are each bill's Votes page on leginfo, which holds every vote of the
#    bill, so no dump vote names one roll call; leginfo's robots.txt disallows every crawler and the host answers our bot
#    with a 403. "record_is_the_floor", as Oregon's: the fetch reads each scanned bill's floor votes from the Legislature's
#    PUBINFO download kept on this machine (ca_pubinfo.py, CA_PUBINFO_DIR), cited on the Votes page with the vote after a #
#    (stateRollCallEvidence.ts). The reader names each member in full from the session's member table, so ms_full_names
#    links them. "https": the rows carry http:// links to leginfo, which serves https.
#  - Hawaii (2026-11-21): the dump's vote addresses are each bill's status page, which holds every vote of the bill, and
#    its member lists for the House are the Ayes Open States inferred from its own roster (2026 HB 2033's third reading
#    lists 48 Ayes where the Legislature's member list gives 48 seated members less those named, one district unplaced).
#    "record_is_the_floor", as Oregon's: the fetch reads each scanned bill's status page on data.capitol.hawaii.gov and
#    every floor vote on it with the year's member list, cited on www.capitol.hawaii.gov with the vote after a #
#    (stateRollCallEvidence.ts). The reader names each member in full from the member list, so ms_full_names links them.
#    "hi_links": the bill pages (five address forms on capitol.hawaii.gov, 2011-2026) become the one form a person opens,
#    www.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=..&billnumber=..&year=.. (a past year redirects to the
#    archive page); the texts (/session2018/bills/..., /sessions/session2024/bills/...) are read from the data host,
#    data.capitol.hawaii.gov/sessions/session<year>/bills/<file>, as Open States already gives them for 2025-2026: the
#    main host answers bots 403 (runner, 2026-11-21: read the data host).
SRC_RULES = {"UT": {"chamber": re.compile(r"[?&]house=([HS])\b"), "committee": re.compile(r"/mtgvotes\.jsp"), "https": True,
                    "member_list_votes": True, "ut_labels": True, "committee_whole_list": True},
             "OH": {"committee": re.compile(r"/cmtevotes/?$"), "committee_motion": re.compile(r"^Reported\b"), "oh_votes_page": True,
                    "oh_text_v2": True, "record_replaces_dump": True},
             "SD": {"https": True, "sd_vote_page": True, "record_replaces_dump": True, "sd_record_is_the_floor": True,
                    "sd_sponsors_from_text": True, "sd_official_members": True},
             "MS": {"https": True, "ms_vote_page": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True},
             "MD": {"https": True, "md_vote_page": True, "record_replaces_dump": True, "record_is_the_floor": True, "chamber": re.compile(r"/votes/(house|senate)/\d{4}\.(?:pdf|htm)#", re.I),
                    "md_bill_page": True, "https_texts": True, "ms_full_names": True},
             "KS": {"https": True, "ks_vote_page": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True,
                    "ks_bill_page": True, "ks_texts": True, "member_list_votes": True, "ks_labels": True},
             "CO": {"https": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True, "co_texts": True,
                    "member_list_votes": True},
             "ND": {"https": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True, "nd_links": True,
                    "member_list_votes": True, "nd_leads_from_api": True},
             "MN": {"https": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True, "member_list_votes": True},
             "NV": {"https": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True, "nv_links": True,
                    "https_texts": True},
             "OR": {"https": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True, "or_links": True,
                    "https_texts": True, "member_list_votes": True, "or_full_names": True},
             "ME": {"https": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True, "me_links": True,
                    "https_texts": True},
             "CA": {"https": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True, "https_texts": True,
                    "ca_official_members": True},
             "HI": {"https": True, "record_replaces_dump": True, "record_is_the_floor": True, "ms_full_names": True, "hi_links": True,
                    "https_texts": True, "member_list_votes": True},
             "ID": {"member_list_votes": True},
             "MI": {"mi_leads_from_legiscan": True},
             "TN": {"member_list_votes": True, "tn_speaker": True}}
RULES = SRC_RULES.get(ST, {})


def or_link(u):
    """Oregon: the dead host olis.leg.state.or.us -> olis.oregonlegislature.gov, same path (see SRC_RULES, or_links)."""
    return re.sub(r"^https?://olis\.leg\.state\.or\.us/", "https://olis.oregonlegislature.gov/", u)
HI_BILL_PAGE = re.compile(r"^https?://(?:www\.)?capitol\.hawaii\.gov/(?:session/archives/measure_indiv_Archives|Archives/measure_indiv_Archives(?:8-12)?|session/measure_indiv|measure_indiv)\.aspx\?billtype=([A-Z]+)&billnumber=(\d+)&year=(20\d{2})$", re.I)
HI_TEXT = re.compile(r"^https?://(?:www\.|data\.)?capitol\.hawaii\.gov/(?:sessions/)?session(20\d{2})/bills/([^/?#]+)$", re.I)


def hi_link(u):
    """Hawaii: a bill page -> the one form cited on www.capitol.hawaii.gov; a text -> the data host (see SRC_RULES, hi_links).
    Any other address is kept."""
    m = HI_BILL_PAGE.match(u)
    if m:
        return f"https://www.capitol.hawaii.gov/session/measure_indiv.aspx?billtype={m.group(1).upper()}&billnumber={int(m.group(2))}&year={m.group(3)}"
    m = HI_TEXT.match(u)
    if m:
        return f"https://data.capitol.hawaii.gov/sessions/session{m.group(1)}/bills/{m.group(2)}"
    return u


def me_bill_page(u, ident, session):
    """Maine: the dump's bill page is /LawMakerWeb/summary.asp, which robots.txt disallows. The allowed page of an LD is
    /legis/bills/display_ps.asp?LD=<n>&snum=<Legislature> (see SRC_RULES, me_links); a paper with no LD keeps no page."""
    if not re.match(r"^https?://(?:legislature\.maine\.gov|www\.mainelegislature\.org)/(?:legis/)?LawMakerWeb/", u, re.I):
        return u
    m = re.match(r"^LD ?([1-9]\d{0,3})$", ident.strip())
    return f"https://legislature.maine.gov/legis/bills/display_ps.asp?LD={int(m.group(1))}&snum={session}" if m and re.match(r"^1\d{2}$", session) else None
# Only votes read from the legislature's record are placed (South Dakota's rule first; Mississippi's too).
FLOOR_FROM_RECORD = bool(RULES.get("sd_record_is_the_floor") or RULES.get("record_is_the_floor"))
NP = "sd_" if RULES.get("sd_record_is_the_floor") else ""  # South Dakota's counts keep their names
if RULES.get("https"):
    for eid in vsrc:
        vsrc[eid] = [re.sub(r"^http://", "https://", u) for u in vsrc[eid]]
# The address each row came with, before any rule below rewrites it: the committee rule reads this one.
vsrc_orig = {eid: list(us) for eid, us in vsrc.items()}


def event_committee_link(eid):
    """A committee's vote, by the state's rule: its address, or (Ohio) its motion and classification."""
    if FLOOR_FROM_RECORD:
        return not str(eid).startswith("supplement:")  # South Dakota, Mississippi: only a vote read from the record is placed
    if RULES.get("committee_motion") and "committee-passage" in pgarr(events[eid].get("motion_classification")) \
            and RULES["committee_motion"].search(events[eid]["motion_text"] or ""):
        return True
    return bool(RULES.get("committee") and RULES["committee"].search((vsrc_orig.get(eid) or vsrc.get(eid) or [""])[0]))


DUPES = collections.defaultdict(collections.Counter)  # session id -> counts, for .openstates.json
OH_ADDR = re.compile(r"/general_assembly_(\d{3})/(?:bills|resolutions|legislation)/([a-z]+\d+)/(?:votes|cmtevotes|actions)/?$")


def oh_votes_page(eid):
    """The Votes-page address of one Ohio vote, or None (a special session's address, an address of another form)."""
    e = events[eid]
    m = OH_ADDR.search((vsrc.get(eid) or [""])[0])
    org = orgs.get(e["organization_id"]) or {}
    ch = {"lower": "House", "upper": "Senate"}.get(org.get("classification"))
    if not m or not ch or not re.match(r"^\d{4}-\d{2}-\d{2}$", (e["start_date"] or "")[:10]):
        return None
    pv = pvotes.get(eid) or []
    yes = sum(v["option"] == "yes" for v in pv) if pv else counts[eid].get("yes", 0)
    no = sum(v["option"] == "no" for v in pv) if pv else counts[eid].get("no", 0)
    return f"https://www.legislature.ohio.gov/legislation/{m.group(1)}/{m.group(2)}/votes#{e['start_date'][:10]}-{ch}-{yes}-{no}"


if RULES.get("oh_votes_page"):
    keep = {}
    for eid in sorted(events, key=lambda x: (events[x].get("updated_at") or "", x), reverse=True):
        page = oh_votes_page(eid)
        if not page:
            continue
        k = (events[eid]["bill_id"], page, event_committee_link(eid))
        sid = events[eid]["legislative_session_id"]
        if k in keep:
            # the same vote again: drop it, the copy updated last is kept; say so when the members differ
            ours = sorted((v["voter_name"], v["option"]) for v in pvotes.get(keep[k], []))
            DUPES[sid]["duplicate_rollcalls_dropped"] += 1
            if sorted((v["voter_name"], v["option"]) for v in pvotes.get(eid, [])) != ours:
                DUPES[sid]["duplicate_rollcalls_dropped_members_differed"] += 1
            for d in (events, vsrc, pvotes, counts):
                d.pop(eid, None)
            continue
        keep[k] = eid
        vsrc[eid] = [page]

SD_VOTE = re.compile(r"(?:/api/Votes/|/RollCall\.aspx\?Vote=|/Session/Vote/)(\d+)\b")
if RULES.get("sd_vote_page"):
    keep = {}
    for eid in sorted(events, key=lambda x: (events[x].get("updated_at") or "", x), reverse=True):
        m = next((SD_VOTE.search(u) for u in (vsrc.get(eid) or []) + [events[eid].get("dedupe_key") or ""] if SD_VOTE.search(u)), None)
        if not m:
            continue
        page = f"https://sdlegislature.gov/Session/Vote/{m.group(1)}"
        k = (events[eid]["bill_id"], page)
        if k in keep:  # the same vote again: the copy updated last is kept
            DUPES[events[eid]["legislative_session_id"]]["duplicate_rollcalls_dropped"] += 1
            for d in (events, vsrc, pvotes, counts):
                d.pop(eid, None)
            continue
        keep[k] = eid
        vsrc[eid] = [page]

MS_VOTE = re.compile(r"/(20\d{2}(?:[1-9]E)?)/pdf/votes/(house|senate)/(\d{7})\.pdf$", re.I)
if RULES.get("ms_vote_page"):
    for eid in list(events):
        m = MS_VOTE.search((vsrc.get(eid) or [""])[0])
        if m:
            code = re.sub(r"[\s.]+", "", bills[events[eid]["bill_id"]]["identifier"]).upper()
            vsrc[eid] = [f"https://billstatus.ls.state.ms.us/{m.group(1)}/pdf/votes/{m.group(2).lower()}/{m.group(3)}.pdf#{code}"]

MD_VOTE = re.compile(r"^https://mgaleg\.maryland\.gov/(20\d{2})RS/votes/(house|senate)/(\d{4})\.pdf$", re.I)
MD_OLD_VOTE = re.compile(r"^https://mgaleg\.maryland\.gov/webmga/frmMain\.aspx\?pid=flrvotepage&tab=subject\d+&id=([hs][bj])0*(\d+),([hs])-(\d{4})&stab=\d+&ys=(20\d{2})RS$", re.I)
if RULES.get("md_vote_page"):
    for eid in list(events):
        u = (vsrc.get(eid) or [""])[0]
        code = re.sub(r"[\s.]+", "", bills[events[eid]["bill_id"]]["identifier"]).upper()
        m, o = MD_VOTE.search(u), MD_OLD_VOTE.search(u)
        # a veto is overridden in the next session, on a vote filed under it (2020 HB 4: /2021RS/...): the address
        # names the bill's year, #2020-HB4, because that session has its own HB 4
        yr = sessions[events[eid]["legislative_session_id"]]["identifier"][:4]
        tag = lambda vote_year: f"{yr}-{code}" if vote_year == str(int(yr) + 1) else code
        if m and m.group(1) in (yr, str(int(yr) + 1)):
            vsrc[eid] = [f"https://mgaleg.maryland.gov/{m.group(1)}RS/votes/{m.group(2).lower()}/{m.group(3)}.{'htm' if m.group(1) == '2017' else 'pdf'}#{tag(m.group(1))}"]
        elif o and o.group(5) in (yr, str(int(yr) + 1)) and f"{o.group(1).upper()}{int(o.group(2))}" == re.sub(r"^([A-Z]+)0+", r"\1", code):
            # the old page names its bill: it must be the row's bill, else the address is left as it is (no reader knows it)
            ext = "htm" if o.group(5) == "2017" else "pdf"
            vsrc[eid] = [f"https://mgaleg.maryland.gov/{o.group(5)}RS/votes/{'house' if o.group(3).lower() == 'h' else 'senate'}/{o.group(4)}.{ext}#{tag(o.group(5))}"]
        else:
            DUPES[events[eid]["legislative_session_id"]]["md_vote_address_not_rewritten"] += 1

KS_LI = {"b2017_18": "li_2018", "b2019_20": "li_2020", "b2021_22": "li_2022", "b2020s": "li_2020s", "b2021s": "li_2021s"}
if RULES.get("ks_vote_page"):
    for eid in list(events):
        u = (vsrc.get(eid) or [""])[0]
        m = re.match(r"^https?://(?:www\.)?kslegislature\.(?:org|gov)/li(?:_20\d{2}s?)?/(b20\d{2}(?:_\d{2}|s))/measures/vote_view/(je_\d{14}_\d+)/?$", u)
        if m and m.group(1) in KS_LI:
            vsrc[eid] = [f"https://www.kslegislature.gov/{KS_LI[m.group(1)]}/{m.group(1)}/measures/vote_view/{m.group(2)}/"]
        elif not re.match(r"^https://www\.kslegislature\.gov/b20\d{2}_\d{2}/vote/\?apn=", u):
            DUPES[events[eid]["legislative_session_id"]]["ks_vote_address_not_rewritten"] += 1


ND_LINK = re.compile(r"^https?://(?:www\.)?(?:legis\.nd\.gov|ndlegis\.gov)/assembly/(\d{2}-20\d{2})/(regular/|special-session/)?"
                     r"(?:(?:bill-actions/ba|bill-overview/bo)(\d{4})\.html|(documents/[\w-]+\.pdf))$")


def nd_link(u, sess_id):
    """North Dakota: a bill page or text of a regular session -> the current host's address (see SRC_RULES)."""
    m = ND_LINK.match(u)
    if not m or m.group(2) == "special-session/":
        if u:
            DUPES[sess_id]["nd_link_not_rewritten"] += 1
        return u
    tail = f"bill-overview/bo{m.group(3)}.html" if m.group(3) else m.group(4)
    return f"https://ndlegis.gov/assembly/{m.group(1)}/regular/{tail}"


def ks_bill_page(u, sess_ident):
    """Kansas: a bill page of the old host -> the page that serves it now (see SRC_RULES); others unchanged."""
    m = re.match(r"^https?://(?:www\.)?kslegislature\.(?:org|gov)/li(?:_20\d{2}s?)?/(?:(b20\d{2}(?:_\d{2}|s))/(?:year[12]/)?measures/|api/v1\d/rev-1/bill_status/)([a-z]+\d+)/?$", u, re.I)
    if not m:
        return u
    bien = m.group(1) or {"2017-2018": "b2017_18", "2019-2020": "b2019_20", "2021-2022": "b2021_22", "2023-2024": "b2023_24",
                          "2025-2026": "b2025_26", "2020S1": "b2020s", "2021S1": "b2021s"}.get(sess_ident)
    if bien in KS_LI:
        return f"https://www.kslegislature.gov/{KS_LI[bien]}/{bien}/measures/{m.group(2).lower()}/"
    if bien in ("b2023_24", "b2025_26"):
        # the current site files a resolution apart from bills: /b2023_24/resolutions/HCR5020/ (bills/HCR5020/ is a 404)
        kind = "resolutions" if re.match(r"^[HS](?:CR|R|JR)\d", m.group(2), re.I) else "bills"
        return f"https://www.kslegislature.gov/{bien}/{kind}/{m.group(2).upper()}/"
    return u


def ks_text(u):
    """Kansas: a bill text of the old host -> the address that serves it now (see SRC_RULES); others unchanged."""
    m = re.match(r"^https?://(?:www\.)?kslegislature\.(?:org|gov)/li(?:_20\d{2}s?)?/(b20\d{2}(?:_\d{2}|s))/measures/documents/(([a-z]+)(\d+)_[A-Za-z0-9_]+\.pdf)$", u)
    if not m:
        return re.sub(r"^http://", "https://", u)
    if m.group(1) in KS_LI:
        return f"https://www.kslegislature.gov/{KS_LI[m.group(1)]}/{m.group(1)}/measures/documents/{m.group(2)}"
    if m.group(1) == "b2023_24":
        return f"https://www.kslegislature.gov/b2023_24/bills/download/?apn=b2023_24/year2/ready_for_publication/{m.group(3)}_{m.group(4)}/{m.group(2)}"
    return u


# ---------------- roll calls the dump does not hold ----------------
RECORD_NAMES = set()  # (session, chamber, name) printed in a roll call read from the record; ms_resolve reads only these
# A dump can hold a session's bills and none of its roll calls (Utah's 2025 General Session, 2026-11 dump: 959
# bills, 0 roll calls). fetch-legislature-rollcalls.ts reads those roll calls from the legislature's own site into
# <work>/supplements/<ST>/<session>.json; they join here as roll calls like any other, so the same name rules link
# their voters. A roll call whose page the dump already holds is NOT added a second time.
SUPP_OPT = {"Yea": "yes", "Nay": "no"}  # anything else is "other", as Open States marks an absent member
SUPP = collections.Counter()
SUPP_SESSIONS = collections.defaultdict(lambda: {"added": 0, "bills": set(), "source": ""})
LEARN_ONLY = {}  # South Dakota: dump copies of votes the record replaced -> (event, person votes, chamber)
CHECKED_BILLS = set()  # bill ids whose record was read
def sd_same_member(printed, m):
    """fetch-legislature-rollcalls.ts sdSameMember: the same label, the same first and last name, or the same surname
    with any given name the printed form adds agreeing with the member's (first two letters)."""
    k = lambda t: re.sub(r"[^a-z()]", "", t.lower())
    if k(printed) in (k(m["label"]), k(m["name"])):
        return True
    g = re.match(r"^(.*?)\s*\((.+)\)$", printed.strip())
    sur, given = (g.group(1), g.group(2)) if g else (printed, None)
    if k(sur) != k(re.sub(r"\s*\(.*\)\s*$", "", m["label"])):
        return False
    return given is None or k(m["name"]).startswith(k(given)[:2])


NV_PAGE = {}  # Nevada: bill id -> its NELIS page, from the Votes tab the fetch read (see SRC_RULES, nv_links)
SD_SP = {}  # South Dakota: bill id -> the record's sponsors and the introduced text (supplements 'sponsors')
SD_SP_FILE = {}  # South Dakota: session identifier -> the supplement file its record sponsors were read from
# South Dakota votes a consent calendar as ONE roll call on many bills, and the dump files a copy under each bill: there a
# roll call is known by (bill, address), so one bill's copy never stands in for another's.
PER_BILL = FLOOR_FROM_RECORD
hkey = lambda bid, u: (bid, u) if PER_BILL else u
have_url = {hkey(events[e]["bill_id"], u) for e, us in vsrc.items() for u in us}
sess_by_ident = {s["identifier"]: sid for sid, s in sessions.items()}
bill_by_key = {(b["legislative_session_id"], re.sub(r"[\s.]+", "", b["identifier"]).upper()): bid for bid, b in bills.items()}
RECORD_ONLY_BILLS = collections.Counter()  # session id -> bills built from the legislature's history alone


def ms_bill_from_history(sp, sid, ident):
    """Mississippi: a bill the dump does not hold (2016 and before: the 2026-11 dump has no bills before 20171E; the
    ms-01 batch cites 2016 HB 786). Built only from the history the fetch kept (supplements/MS/raw/, named by the
    sha256 of its address): the history must name this bill of this session. It carries no sponsor, text or action;
    its roll calls are the supplement's. None when the history is not on disk or is another bill."""
    u = (sp.get("checked", {}).get(ident) or {}).get("vote_list") or ""
    p = os.path.join(WORK, "supplements", ST, "raw", hashlib.sha256(u.encode()).hexdigest()[:24]) if u else ""
    if not p or not os.path.exists(p):
        return None
    h = open(p, encoding="latin-1").read()
    tag = lambda t: (re.search(rf"<{t}>(.*?)</{t}>", h, re.S) or [None, ""])[1].strip()
    if re.sub(r"\s+", "", tag("SHORT_MSRID")).upper() != re.sub(r"[\s.]+", "", ident).upper() or tag("YEAR") != sp["session"][:4] \
            or not tag("SESSION").startswith("Regular") or sp["session"] != tag("YEAR"):
        return None
    bid = f"history:{ST}:{sp['session']}:{ident}"
    bills[bid] = {"id": bid, "identifier": ident, "title": tag("SHORTTITLE") or ident, "classification": "{bill}",
                  "subject": "{}", "from_organization_id": None, "legislative_session_id": sid}
    by_bill[bid]["billsource"].append({"url": u})
    if tag("LONGTITLE"):
        by_bill[bid]["billabstract"].append({"abstract": tag("LONGTITLE")})
    bill_by_key[(sid, re.sub(r"[\s.]+", "", ident).upper())] = bid
    RECORD_ONLY_BILLS[sid] += 1
    return bid


def md_bill_from_page(sp, sid, ident):
    """Maryland: a bill the dump does not hold (2016 and before: the 2026-11 dump has no bill before 2017; the md-02
    batch cites 2013 SB 281). Built only from the bill page the fetch kept (supplements/MD/raw/, named by the sha256 of
    its address): the page must name this bill ("Legislation - SB0281") and this session ("2013 Regular Session"). It
    carries no sponsor, text or action; its roll calls are the supplement's. None when the page is not on disk or is
    another bill."""
    u = (sp.get("checked", {}).get(ident) or {}).get("vote_list") or ""
    p = os.path.join(WORK, "supplements", ST, "raw", hashlib.sha256(u.encode()).hexdigest()[:24]) if u else ""
    if not p or not os.path.exists(p):
        return None
    h = open(p, encoding="utf-8").read()
    named = re.search(r"<title>\s*Legislation - ([HS][BJ])0*(\d+)\s*</title>", h, re.I)
    sel = re.search(r'<select[^>]*id="valueSessions"[^>]*>\s*<option[^>]*>([^<]*)</option>', h)
    if not named or f"{named.group(1).upper()}{int(named.group(2))}" != re.sub(r"[\s.]+", "", ident).upper() \
            or not sel or sel.group(1).strip() != f"{sp['session']} Regular Session":
        return None
    bid = f"page:{ST}:{sp['session']}:{ident}"
    # the page's synopsis heading: <h3 ...>Firearm Safety Act of 2013</h3> under "Title"; else the bill itself
    t = re.search(r"<dt[^>]*>\s*Title\s*</dt>\s*<dd[^>]*>([\s\S]*?)</dd>", h)
    title = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t.group(1))).strip() if t else ident
    bills[bid] = {"id": bid, "identifier": f"{named.group(1).upper()} {int(named.group(2))}", "title": title or ident,
                  "classification": "{bill}", "subject": "{}", "from_organization_id": None, "legislative_session_id": sid}
    by_bill[bid]["billsource"].append({"url": u})
    bill_by_key[(sid, re.sub(r"[\s.]+", "", ident).upper())] = bid
    RECORD_ONLY_BILLS[sid] += 1
    return bid


for f in sorted(glob.glob(os.path.join(WORK, "supplements", ST, "*.json"))):
    sp = json.load(open(f))
    if sp.get("state", "").upper() != ST or sp.get("session") not in sess_by_ident:
        sys.exit(f"{f}: not a {ST} supplement for a session of this extract (state {sp.get('state')!r}, session {sp.get('session')!r})")
    sid = sess_by_ident[sp["session"]]
    if want and sp["session"] not in want:
        continue
    if RULES.get("ms_vote_page"):
        for ident in sp.get("bills", {}):
            if not bill_by_key.get((sid, re.sub(r"[\s.]+", "", ident).upper())):
                ms_bill_from_history(sp, sid, ident)
    if RULES.get("md_vote_page"):
        for ident in sp.get("bills", {}):
            if not bill_by_key.get((sid, re.sub(r"[\s.]+", "", ident).upper())):
                md_bill_from_page(sp, sid, ident)
    if RULES.get("sd_sponsors_from_text"):
        for ident, spn in sp.get("sponsors", {}).items():
            cb = bill_by_key.get((sid, re.sub(r"[\s.]+", "", ident).upper()))
            if not cb:
                sys.exit(f"{f}: bill {ident!r} is not in session {sp['session']} of this extract")
            SD_SP[cb] = spn
            SD_SP_FILE[sp["session"]] = f
    for ident in sp.get("checked", {}):
        cb = bill_by_key.get((sid, re.sub(r"[\s.]+", "", ident).upper()))
        if cb:
            CHECKED_BILLS.add(cb)
            if RULES.get("nv_links"):
                k = re.search(r"/App/NELIS/REL/([^/]+)/Bill/FillSelectedBillTab\?selectedTab=Votes&billKey=(\d+)$", sp["checked"][ident].get("vote_list", ""))
                if k:
                    NV_PAGE[cb] = f"https://www.leg.state.nv.us/App/NELIS/REL/{k.group(1)}/Bill/{k.group(2)}/Overview"
    for ident, rcs in sorted(sp.get("bills", {}).items()):
        bid = bill_by_key.get((sid, re.sub(r"[\s.]+", "", ident).upper()))
        if not bid:
            sys.exit(f"{f}: bill {ident!r} is not in session {sp['session']} of this extract")
        if FLOOR_FROM_RECORD and ident in sp.get("checked", {}):
            # South Dakota: the record's copy of a floor vote replaces the dump's. The dump's copy is kept aside, only
            # to teach which person a label is (its voters are mostly linked by Open States from 2021).
            on_rec = {rc["url"]: rc for rc in rcs}
            for eid in [e for e, ev_ in events.items() if ev_["bill_id"] == bid and e in vsrc and not e.startswith("supplement:")]:
                if vsrc[eid][0] in on_rec:
                    DUPES[sid]["dump_floor_rollcalls_replaced_by_the_record"] += 1
                    LEARN_ONLY[eid] = (events[eid], pvotes.get(eid, []), on_rec[vsrc[eid][0]]["chamber"])
                    have_url.discard(hkey(bid, vsrc[eid][0]))
                    for d in (events, vsrc, pvotes, counts):
                        d.pop(eid, None)
        elif RULES.get("record_replaces_dump") and ident in sp.get("checked", {}):
            # The legislature's record of this bill was read: it is the bill's floor votes. A dump floor vote of the
            # bill that is not on it is dropped (Ohio: the 136th's dates are clock times, so a late vote lands on the
            # next day; one tally of 135 SB 58 is not the record's). Committee votes are not on it and stay.
            on_rec = {rc["url"] for rc in rcs}
            for eid in [e for e, ev_ in events.items() if ev_["bill_id"] == bid and e in vsrc and not event_committee_link(e)
                        and not e.startswith("supplement:") and vsrc[e][0] not in on_rec]:
                DUPES[sid]["dump_floor_rollcalls_not_on_the_record_dropped"] += 1
                have_url.discard(hkey(bid, vsrc[eid][0]))
                for d in (events, vsrc, pvotes, counts):
                    d.pop(eid, None)
        for n, rc in enumerate(rcs):
            if hkey(bid, rc["url"]) in have_url:
                SUPP["already_in_dump"] += 1
                continue
            groups = rc["groups"]
            tally = [len(groups.get(k, [])) for k in ("Yea", "Nay", "Absent or not voting")]
            if tally != [rc["yea"], rc["nay"], rc["absent"]] or set(groups) - {"Yea", "Nay", "Absent or not voting"}:
                sys.exit(f"{f}: {ident} {rc['url']}: the members listed ({tally}) are not the tally ({rc['yea']}-{rc['nay']}-{rc['absent']})")
            eid = "supplement:" + rc["url"] + (f"#{bid}" if PER_BILL else "")
            have_url.add(hkey(bid, rc["url"]))
            events[eid] = {"id": eid, "bill_id": bid, "legislative_session_id": sid, "organization_id": None,
                           "motion_text": rc["motion"], "start_date": rc["date"], "order": str(n),
                           "result": "pass" if rc["passed"] else "fail", "_chamber": rc["chamber"], "_supplement": sp.get("source", "")}
            counts[eid] = {"yes": rc["yea"], "no": rc["nay"], "other": rc["absent"]}
            vsrc[eid] = [rc["url"]]
            pvotes[eid] = [{"voter_id": None, "voter_name": name, "option": SUPP_OPT.get(k, "other")}
                           for k in ("Yea", "Nay", "Absent or not voting") for name in groups.get(k, [])]
            RECORD_NAMES.update((sid, rc["chamber"], name) for k in groups for name in groups[k])
            SUPP["added"] += 1
            SUPP_SESSIONS[sid]["added"] += 1
            SUPP_SESSIONS[sid]["bills"].add(ident)
            SUPP_SESSIONS[sid]["source"] = sp.get("source", "")
memberships = collections.defaultdict(list)
for r in rows("membership"):
    memberships[r["person_id"]].append(r)


def chamber_of(org_id):
    o = orgs.get(org_id)
    while o and o["classification"] not in ("upper", "lower", "legislature"):
        o = orgs.get(o["parent_id"])
    if not o:
        return None
    if o["classification"] == "upper":
        return "S"
    if o["classification"] == "lower":
        return "A" if "assembly" in o["name"].lower() else "H"
    return "L"  # unicameral


CH_NAME = {"H": "House", "A": "Assembly", "S": "Senate", "L": "Legislature"}


def event_chamber(eid):
    """The chamber that took the vote: from the roll call's own link where the state has a rule, else the row's."""
    m = RULES["chamber"].search((vsrc.get(eid) or [""])[0]) if RULES.get("chamber") else None
    return m.group(1)[0].upper() if m else (events[eid].get("_chamber") or chamber_of(events[eid]["organization_id"]))


def seat(pid, sess):
    """(chamber, district label) the person held during the session, latest membership wins."""
    best = None
    s0, s1 = sess["start_date"] or "0000", sess["end_date"] or "9999"
    for m in memberships.get(pid, []):
        ch = chamber_of(m["organization_id"])
        if ch not in ("H", "A", "S", "L") or orgs[m["organization_id"]]["classification"] == "committee":
            continue
        a0, a1 = m["start_date"] or "0000", m["end_date"] or "9999"
        if a0 <= s1 and a1 >= s0:
            lab = posts.get(m["post_id"], {}).get("label") if m["post_id"] else None
            if best is None or a0 >= best[2]:
                best = (ch, lab, a0)
    return best


# ---------------- roster for name-only voters ----------------
# Open States drops chamber memberships of many former members, so the roster for a session+chamber is
# the union of: memberships overlapping the session, people linked as voters there, and people linked as
# sponsors of bills from that chamber.
roster = collections.defaultdict(set)   # (session_id, chamber) -> {person_id}; memberships + voters (strong)
roster_sp = collections.defaultdict(set)  # plus sponsors (weaker: sponsor rows can cross chambers)
for pid, ms in memberships.items():
    for m in ms:
        ch = chamber_of(m["organization_id"])
        if ch not in ("H", "A", "S", "L") or orgs[m["organization_id"]]["classification"] == "committee":
            continue
        for sid, s in sessions.items():
            if (m["start_date"] or "0000") <= (s["end_date"] or "9999") and (m["end_date"] or "9999") >= (s["start_date"] or "0000"):
                roster[(sid, ch)].add(pid)
learned = collections.defaultdict(collections.Counter)
# The same printed label in the same chamber across sessions: (chamber, label) -> session -> linked people / seen.
label_links = collections.defaultdict(lambda: collections.defaultdict(set))
label_seen = collections.defaultdict(set)
for eid, e, ch, pv in ([(x, y, None, None) for x, y in events.items()] + [(x, y[0], y[2], y[1]) for x, y in LEARN_ONLY.items()]):
    if ch is None and event_committee_link(eid):
        continue  # a committee's members can sit in either chamber: it teaches nothing about a chamber's labels
    ch = ch or event_chamber(eid)
    for v in (pv if pv is not None else pvotes[eid]):
        label_seen[(ch, v["voter_name"])].add(e["legislative_session_id"])
        if v["voter_id"]:
            learned[(e["legislative_session_id"], ch, v["voter_name"])][v["voter_id"]] += 1
            label_links[(ch, v["voter_name"])][e["legislative_session_id"]].add(v["voter_id"])
            roster[(e["legislative_session_id"], ch)].add(v["voter_id"])
REGULAR = sorted((s for s in sessions.values() if "special" not in (s["classification"] or "")), key=lambda s: s["start_date"] or s["identifier"])


def bridge(sid, ch, name):
    """The one person this printed label is linked to in other sessions of the same chamber, when the label runs
    without a break from this session to a linked one. Utah 2017-2020 rows link no voter at all; 2021 on link
    nearly all, under the same labels ("Snider, C."). A label that is missing from a regular session in between
    may be a different member of the same surname and initial, and is not bridged."""
    links = label_links.get((ch, name))
    if not links:
        return None
    ppl = set().union(*links.values())
    if len(ppl) != 1:
        return None
    when = lambda s: sessions[s]["start_date"] or sessions[s]["identifier"]
    here = when(sid)
    near = min(links, key=lambda s: abs(int(when(s)[:4]) - int(here[:4])) if when(s)[:4].isdigit() and here[:4].isdigit() else 99)
    lo, hi = sorted((here, when(near)))
    for s in REGULAR:
        if lo < when(s["id"]) < hi and s["id"] not in label_seen[(ch, name)]:
            return None
    return next(iter(ppl))
for bid, b in bills.items():
    for sp in by_bill[bid]["billsponsorship"]:
        if sp["person_id"] and sp["entity_type"] == "person":
            roster_sp[(b["legislative_session_id"], chamber_of(b["from_organization_id"]))].add(sp["person_id"])
for k, v in roster.items():
    roster_sp[k] |= v


# Hand-checked fixes for names the rules above cannot settle: "<ST>:<session>:<chamber>:<voter name>" -> person id
OVR_PATH = os.path.join(WORK, "name_overrides.json")
OVR = {k: v for k, v in (json.load(open(OVR_PATH)) if os.path.exists(OVR_PATH) else {}).items() if not k.startswith("_")}
# A second form, "<ST>:<session>:person:<ocd-person id>" -> person id, for a voter or sponsor Open States DID tie to a
# person, but to the wrong one. South Dakota 2019-2020 (task ID-8): the dump ties the House's "Hansen" and "Perry" to Tom
# Hansen and Tad Perry, members until 2012, whose only memberships end then, so no rule can see the link is wrong; the
# legislature's member lists for those sessions hold one Hansen (Jon) and one Perry (Carl). The label form above is
# never read for such a voter (it has a person id), and a sponsor row carries the bill's chamber, not the member's.
# This form is applied LAST, to whatever person the rules found, in every chamber, for votes and sponsorships alike:
# a hand-checked swap is not undone by the other-chamber rule (Open States seats Carl Perry in the Senate from 2019).
#
# A third form, "<ST>:<session>:person:<ocd-person id>:<printed name>" -> person id, narrows the second to the rows that
# print exactly that name. Utah 2024-2026 (task 80): the dump ties every sponsorship printed "Peterson, Thomas W." to
# Karen M. Peterson's person, while her own rows ("Peterson, Karen M.") are tied right, so a bare person entry would move
# hers too. A named entry is read before a bare one for the same person, and only for a row whose printed name is equal.
PERSON_OVR = {k: v for k, v in OVR.items() if k.split(":")[2:3] == ["person"]}
OVR = {k: v for k, v in OVR.items() if k not in PERSON_OVR}
PERSON_NAMED_OVR = {k: v for k, v in PERSON_OVR.items() if ":" in k.split(":", 3)[3]}
PERSON_OVR = {k: v for k, v in PERSON_OVR.items() if k not in PERSON_NAMED_OVR}
for k, v in {**PERSON_OVR, **PERSON_NAMED_OVR}.items():
    st_, sess_, _, src = k.split(":", 3)
    src, _, printed = src.partition(":")
    if st_ != ST:
        continue
    if k in PERSON_NAMED_OVR and not printed.strip():
        sys.exit(f"name_overrides.json: {k!r} -> {v!r}: no printed name after the person id")
    bad = [p for p in (src, v) if p not in persons]
    if bad or sess_ not in {s["identifier"] for s in sessions.values()}:
        sys.exit(f"name_overrides.json: {k!r} -> {v!r}: " + (f"no such person in the extract: {', '.join(bad)}" if bad else f"no session {sess_!r}"))
PERSON_SWAPPED = collections.Counter()  # (session, from person id, to person id, what) -> rows
PERSON_NAMED_USED = collections.Counter()  # named entry key -> rows it moved


def person_override(sid, pid, what=None, name=None):
    """The person a "<ST>:<session>:person:<id>:<printed name>" entry (row printed `name`) or a
    "<ST>:<session>:person:<id>" entry puts in place of pid, or pid itself. Counted when `what` is given."""
    if not pid:
        return pid
    base = f"{ST}:{sessions[sid]['identifier']}:person:{pid}"
    named = f"{base}:{name}" if name is not None else None
    o = PERSON_NAMED_OVR.get(named) if named else None
    if o:
        if what:
            PERSON_SWAPPED[(sessions[sid]["identifier"], pid, o, f"{what} printed {name!r}")] += 1
            PERSON_NAMED_USED[named] += 1
        return o
    o = PERSON_OVR.get(base)
    if not o:
        return pid
    if what:
        PERSON_SWAPPED[(sessions[sid]["identifier"], pid, o, what)] += 1
    return o


BRIDGED = {}
SPEAKER = re.compile(r"^\s*(?:mr\.?|madame?|madam)\s+speaker\s+", re.I)   # TN: "Mr. Speaker McNally"
# ND 2026-12-06: nine roll calls of the dump print the voter with a title ("Representative Bert Anderson", 261 votes) and
# no person id; read without it, the name is one roster member's. Only a title followed by a name is taken off.
VOTER_TITLE = re.compile(r"^\s*(?:representative|senator|assemblyman|assemblywoman|assemblymember|delegate|rep\.|sen\.)\s+(?=\S)", re.I)


def seated_in(pid, sid, ch):
    """True / False when a membership says which chamber pid sat in during the session; None when unknown."""
    s = seat(pid, sessions[sid])
    if not s or ch not in ("H", "A", "S"):
        return None
    return s[0] == ch


# South Dakota (2026-12-07): Open States puts many House members of 2021-2024 in the Senate for those sessions, or in no
# chamber at all (Chris Karr: Senate 2017-2025; Dean Wink: no seat before 2023), so seated_in() is False or None for
# their labels and the database loader refuses every vote of theirs (acceptLabel). The legislature's own member list
# for the session (sdlegislature.gov/api/SessionMembers/Session/<id>, kept by the fetch in supplements/SD/raw/ under
# the sha256 of its address) seats such a person in a label's chamber when exactly one row of the whole list carries
# the person's first and last name, and that row is in the label's chamber, prints the label itself (UniqueName) and a
# district Open States gives the person in any membership. Used only for the labels file's "seated"; it never
# un-seats anyone. The session ids are the fetch's (SD_SESSIONS, src/lib/stateRollCallEvidence.ts); a test keeps the
# two copies equal.
SD_SESSION_IDS = {"2017": 27, "2017s": 33, "2018": 32, "2018s": 37, "2019": 36, "2020": 43, "2020s": 62, "2021": 44, "2021r": 65,
                  "2021i": 66, "2022": 64, "2023": 68, "2024": 69, "2025": 70, "2025s": 173, "2026": 71}
OFFICIAL_LISTS = {}            # session id -> the member list's rows, or None when none is on disk
OFFICIAL_LIST_MISSING = {}     # session identifier -> the address that was looked for (None: no session id known)
OFFICIAL_LIST_FILES = {}       # session identifier -> (address, path) of the list read from disk
district_key = lambda d: (d or "").strip().lstrip("0").upper()


# California (bill-history 4.x CA, 2026-12-08): the Legislature's PUBINFO download (LEGISLATOR_TBL) lists each member of a
# two-year session by the label its roll calls print (author_name: "Fong", "Gonzalez Fletcher"), with first and last name,
# house_type A / S and district AD51 / SD32. scripts/stage5/openstates/ca_pubinfo.py keeps it as
# <CA_PUBINFO_DIR>/<first year>/legislators.json (default: the work folder's sibling pubinfo/), the document the evidence
# reader (src/lib/stateRollCallEvidence.ts) reads as pubinfo:<first year>/legislators.json. A special session uses its
# two-year session's list. Read into the South Dakota list's fields, so the South Dakota rule applies unchanged.
CA_SESSION = re.compile(r"^(20\d{2})(20\d{2})(?: Special Session \d+)?$")


def ca_official_rows(ident):
    """(address, path, rows in South Dakota's fields or None when the file is missing); (None, None, None) for a session
    with no two-year identifier. Exits on a list of another session or a row it cannot read."""
    m = CA_SESSION.match(ident or "")
    if not m or int(m.group(2)) != int(m.group(1)) + 1:
        return None, None, None
    url = f"pubinfo:{m.group(1)}/legislators.json"
    p = os.path.join(os.path.abspath(os.environ.get("CA_PUBINFO_DIR") or os.path.join(WORK, "..", "pubinfo")), m.group(1), "legislators.json")
    if not os.path.exists(p):
        return url, p, None
    got = json.load(open(p))
    # a seat row that names no one (2019 AD67, 2023 AD32: a vacancy) is no member; any other row must be read whole
    vacant = lambda r: isinstance(r, dict) and not any(r.get(k) for k in ("author_name", "first_name", "last_name", "legislator_name"))
    got = [r for r in got if not vacant(r)] if isinstance(got, list) else got
    ok = lambda r: (isinstance(r, dict) and r.get("session_year") == m.group(1) + m.group(2) and r.get("house_type") in ("A", "S")
                    and re.fullmatch(rf"{r.get('house_type')}D\d+", r.get("district") or "") and r.get("author_name") and r.get("last_name"))
    if not isinstance(got, list) or not got or not all(ok(r) for r in got):
        sys.exit(f"{p}: not the member list of CA session {ident} ({url})")
    return url, p, [{"UniqueName": r["author_name"], "FirstName": r.get("first_name") or "", "LastName": r["last_name"],
                     "MemberType": r["house_type"], "District": r["district"][2:]} for r in got]


def official_rows(sid):
    if sid not in OFFICIAL_LISTS and RULES.get("ca_official_members"):
        ident = sessions[sid]["identifier"]
        url, p, got = ca_official_rows(ident)
        OFFICIAL_LISTS[sid] = got
        if got is None:
            OFFICIAL_LIST_MISSING[ident] = url
        else:
            OFFICIAL_LIST_FILES[ident] = (url, p)
    if sid not in OFFICIAL_LISTS:
        ident = sessions[sid]["identifier"]
        n = SD_SESSION_IDS.get(ident)
        url = f"https://sdlegislature.gov/api/SessionMembers/Session/{n}" if n is not None else None
        p = os.path.join(WORK, "supplements", ST, "raw", hashlib.sha256(url.encode()).hexdigest()[:24]) if url else ""
        if not p or not os.path.exists(p):
            OFFICIAL_LIST_MISSING[ident] = url
            OFFICIAL_LISTS[sid] = None
        else:
            got = json.load(open(p))
            if not isinstance(got, list) or not got or any(not isinstance(r, dict) or r.get("SessionId") != n for r in got):
                sys.exit(f"{p}: not the member list of SD session {ident} ({url})")
            OFFICIAL_LISTS[sid] = got
            OFFICIAL_LIST_FILES[ident] = (url, p)
    return OFFICIAL_LISTS[sid]


def official_seat(pid, sid, ch, label):
    """South Dakota: does the legislature's member list seat pid in chamber ch under this label? See above."""
    rows_ = official_rows(sid) if RULES.get("sd_official_members") and ch in ("H", "S") and pid in persons else None
    if not rows_:
        return False
    p = persons[pid]
    first, last = norm(p["given_name"] or p["name"].split()[0]), norm(p["family_name"] or p["name"].split()[-1])
    fit = [r for r in rows_ if norm(r.get("FirstName")) == first and norm(r.get("LastName")) == last]
    dists = {district_key(posts[m["post_id"]]["label"]) for m in memberships.get(pid, []) if m["post_id"] in posts}
    return (len(fit) == 1 and fit[0].get("MemberType") == ch and fit[0].get("UniqueName") == label
            and district_key(fit[0].get("District")) in dists)



# A dump vote with no person id, linked through the same member list (ADR 0010 § 5, "A vote with no person id", ruled by
# Chris Andrews 2026-12-07). Open States' South Dakota votes of 2018-2020 mostly carry a printed label and no person id.
# The list prints each member's label (UniqueName), so a label that is exactly one row of the list, in the roll call's
# chamber when known (the whole list when not: 2018's committee votes), names one member. When no row prints the label
# and it reads "Surname (First)" (Open States adds a first name the list leaves out: "Otten (Ernie)" for the list's
# "Otten"), the row is found by last and first name instead. The row's first and last name must then fit exactly one
# Open States person with a district Open States gives them (two Open States records for one member fit twice and are
# refused). --override-routes refuses a person two labels of the session give, and lets name_overrides.json win.
FIRST_NAME_LABEL = re.compile(r"^(.+?)\s*\(([^()]+)\)$")


def sd_lead_row(bid):
    """South Dakota (--override-routes `leads`, task 39): the dump's sponsorship row of the bill's lead sponsor, or
    (None, why). The dump marks every SD sponsor primary, so the importer can name no lead; the record can. The lead is
    the record's prime sponsor (type "P") whom the introduced text names ("Introduced by: ..."); when the text names a
    prime of each chamber, the one of the chamber the bill starts in (its number's first letter). It must fit exactly
    one of the dump's person rows of the bill, by sd_same_member, and that row must be primary."""
    spn = SD_SP.get(bid)
    if spn is None:
        return None, "no record"
    if "refused" in spn:
        return None, "record refused"
    on = [m for m in spn["members"] if m["on_text"] and m["type"] == "P"]
    if not on:
        return None, "no prime sponsor named on the text"
    if len(on) > 1:
        origin = bnum(bills[bid]["identifier"])[:1]
        on = [m for m in on if m["chamber"] == origin]
        if len(on) != 1:
            return None, "no single prime of the bill's chamber on the text"
    rows_ = [r for r in by_bill[bid]["billsponsorship"] if r["entity_type"] == "person" and sd_same_member(r["name"] or "", on[0])]
    if len(rows_) != 1:
        return None, f"the lead fits {len(rows_)} dump rows"
    if rows_[0]["primary"] != "t":
        return None, "the lead's dump row is not primary"
    return rows_[0], None


# North Dakota (--override-routes `leads`, 4x ND follow-ups item 5, follow-ups run 3): the dump names no lead sponsor (the
# 65th, 66th and 2021 special session mark every sponsor primary, the 67th none). The Legislative Branch's API file for the
# Assembly (ndlegis.gov/api/assembly/<n>-<year>/data/bills.json, saved in supplements/ND/raw/ under the sha256 of its
# address) marks exactly one sponsor `primary` per bill. That member's dump row is the lead: see nd_lead_row.
ND_API = {}       # (assembly number, "Regular" | "Special") -> {bill number without spaces: API bill}
ND_API_FILE = {}  # session identifier -> (url, path)
ND_API_NAME = re.compile(r"^(?:Rep\.|Sen\.)\s+(.+?),\s*(.+)$")


def nd_api_url(n):
    return f"https://ndlegis.gov/api/assembly/{n}-{2017 + 2 * (n - 65)}/data/bills.json"


def nd_api_bills(ident):
    """(url, path, {bill number: API bill}) for a session identifier ("65", "67S1"), or None when no file is on disk."""
    m = re.fullmatch(r"(\d{2})(S\d+)?", ident or "")
    if not m:
        return None
    n, kind = int(m.group(1)), ("Special" if m.group(2) else "Regular")
    url = nd_api_url(n)
    path = os.path.join(WORK, "supplements", ST, "raw", hashlib.sha256(url.encode()).hexdigest()[:24])
    if not os.path.exists(path):
        return None
    if (n, kind) not in ND_API:
        j = json.load(open(path, encoding="utf-8"))
        if j.get("assembly") != n:
            sys.exit(f"{url} ({path}): the API file is of Assembly {j.get('assembly')}, not the {n}th")
        ND_API[(n, kind)] = {re.sub(r"\s+", "", b["name"]): b for b in j["bills"].values() if kind in (b.get("session_name") or "")}
    return url, path, ND_API[(n, kind)]


def nd_row_fits(label, person_id, family, given):
    """Whether a dump sponsorship row is the API's member (family, given): the label carries the family name and agrees
    with any initial or given name it prints ("B. Anderson", "Rick C. Becker", "Roers Jones"); a row with a person id also
    needs that person's family name, and the first two letters of the given name, to agree (Ron / Ronald, not Rick / Rich)."""
    k = lambda t: re.sub(r"[^a-z]", "", (t or "").lower())
    lab = _text(label or "").strip()
    gl, il = None, None
    if k(lab) == k(family):
        fl = lab
    elif (m := re.fullmatch(r"([A-Z])\.\s+(.+)", lab)):
        il, fl = m.group(1), m.group(2)
    elif (m := re.fullmatch(r"(\S+)(?:\s+[A-Z]\.)?\s+(\S+)", lab)):
        gl, fl = m.group(1), m.group(2)
    else:
        fl = lab
    if k(fl) != k(family):
        return False
    if il and not k(given).startswith(il.lower()):
        return False
    if gl and k(gl) != k(given.split()[0] if given.split() else ""):
        return False
    if person_id:
        pr = persons.get(person_id)
        if not pr or k(pr.get("family_name")) != k(family) or k(pr.get("given_name"))[:2] != k(given)[:2]:
            return False
    return True


def nd_lead_row(bid, ident):
    """North Dakota: (the dump's sponsorship row of the bill's lead, None) or (None, why). See ND_API above."""
    got = nd_api_bills(ident)
    if not got:
        return None, "no API file"
    ab = got[2].get(re.sub(r"\s+", "", bills[bid]["identifier"]))
    if ab is None:
        return None, "the API file holds no such bill"
    prim = [x for x in ab.get("sponsors") or [] if x.get("primary")]
    if len(prim) != 1:
        return None, f"the API marks {len(prim)} primary sponsors"
    if prim[0].get("type") != "legislator":
        return None, "the lead is a committee"
    m = ND_API_NAME.match(prim[0].get("name") or "")
    if not m:
        return None, "the API name is not 'Rep.|Sen. Family, Given'"
    family, given = m.group(1), m.group(2)
    rows_ = [r for r in by_bill[bid]["billsponsorship"] if r["entity_type"] == "person" and nd_row_fits(r["name"], r.get("person_id"), family, given)]
    if len(rows_) != 1:
        return None, f"the lead fits {len(rows_)} dump rows"
    return rows_[0], None


# Michigan (--override-routes `leads`, 4x MI follow-ups item 6, follow-ups run 3): the dump names no lead sponsor in 2017-2018
# and 2019-2020 (every sponsor row a cosponsor). The legislature's bill page names the sponsor first; the LegiScan dataset
# already on disk (<legiscan-root>/MI-<id>/MI/<session>_<n>th_Legislature/bill/, ADR 0010 source order 2; never downloaded
# here) gives the same member sponsor_order 1 (30 of 30 bill pages agreed). That member's dump row is the lead: see
# mi_lead_row. The routes file names the dataset by its hash.md5 (LegiScan's dataset hash), and the bill files' bytes.
MI_DS = {}  # session identifier -> (hash.md5 path, sha256 over the bill files, {bill key: LegiScan bill}) or None


def mi_bill_key(number):
    """'HB 4001', 'HB4001', 'SB0014' -> 'HB4001', 'SB14'; 'HJR A' -> 'HJRA'."""
    m = re.fullmatch(r"([A-Z]+?)0*(\d+)", re.sub(r"\s+", "", number or ""))
    return f"{m.group(1)}{m.group(2)}" if m else re.sub(r"\s+", "", number or "")


def mi_dataset(ident):
    if ident in MI_DS:
        return MI_DS[ident]
    dirs = sorted(_door.files(a.legiscan_root, ST, ST, f"{ident}_*", real=True))
    if len(dirs) > 1:
        sys.exit(f"two LegiScan datasets on disk for {ident}: {', '.join(dirs)}")
    MI_DS[ident] = None
    if dirs and os.path.exists(os.path.join(dirs[0], "hash.md5")):
        h, by = hashlib.sha256(), {}
        for f in sorted(glob.glob(os.path.join(dirs[0], "bill", "*.json"))):
            raw = open(f, "rb").read()
            h.update(raw)
            b = json.loads(raw)["bill"]
            by[mi_bill_key(b["bill_number"])] = b
        MI_DS[ident] = (os.path.join(dirs[0], "hash.md5"), h.hexdigest(), by)
    return MI_DS[ident]


MI_SUFFIX = re.compile(r",?\s+(?:jr|sr|ii|iii|iv)\.?$", re.I)


def mi_lead_row(bid, ident):
    """Michigan: (the dump's sponsorship row of the bill's lead, None) or (None, why). The lead is LegiScan's one sponsor of
    sponsor_order 1, marked primary (type 1) and not a committee. A dump row is a candidate when its family name (the
    person's, or the label's last word when the row has no person id; "Jr." and the like left off) is LegiScan's. A candidate
    fits by its given name (the first two letters of LegiScan's first name or nickname) or, for a person the extract seats,
    by its seat (LegiScan's chamber and district during the session). LegiScan prints the member's latest seat (Rebekah
    Warren: Senate district on her House bills), so a seat alone never refuses. Exactly one row may fit; when two fit, the
    one that fits both ways, if it is the only one sitting in the seat."""
    ds = mi_dataset(ident)
    if not ds:
        return None, "no dataset"
    lb = ds[2].get(mi_bill_key(bills[bid]["identifier"]))
    if lb is None:
        return None, "the dataset holds no such bill"
    sp = lb.get("sponsors") or []
    if not sp:
        return None, "the dataset names no sponsor"
    lo = min(x.get("sponsor_order") or 0 for x in sp)
    first = [x for x in sp if (x.get("sponsor_order") or 0) == lo]
    if len(first) != 1:
        return None, f"the dataset names {len(first)} first sponsors"
    f = first[0]
    if f.get("committee_sponsor"):
        return None, "the lead is a committee"
    if f.get("sponsor_type_id") != 1:
        return None, "the first sponsor is not primary"
    ch = {"Rep": "H", "Sen": "S"}.get(f.get("role"))
    dist = district_key(re.sub(r"^[HS]D-", "", f.get("district") or ""))
    givens = {norm(f.get("first_name"))[:2], norm(f.get("nickname"))[:2]} - {""}
    family = norm(MI_SUFFIX.sub("", f.get("last_name") or ""))
    sess = sessions[bills[bid]["legislative_session_id"]]
    by_given, by_seat = [], []
    for r in by_bill[bid]["billsponsorship"]:
        if r["entity_type"] != "person":
            continue
        pr = persons.get(r.get("person_id") or "")
        if pr:
            fam, giv = pr.get("family_name"), pr.get("given_name")
        else:
            words = MI_SUFFIX.sub("", _text(r.get("name") or "").strip()).split()
            if len(words) < 2:
                continue
            fam, giv = words[-1], words[0]
        if not family or norm(MI_SUFFIX.sub("", fam or "")) != family:
            continue
        if norm(giv)[:2] in givens:
            by_given.append(r)
        st = seat(r["person_id"], sess) if pr else None
        if st and st[0] == ch and district_key(st[1]) == dist:
            by_seat.append(r)
    fit = by_given + [r for r in by_seat if r not in by_given]
    if len(fit) > 1 and len(by_seat) == 1 and by_seat[0] in by_given:
        fit = by_seat
    if len(fit) != 1:
        return None, f"the lead fits {len(fit)} dump rows"
    return fit[0], None


def official_list_person(sid, ch, label):
    """(person id, rule, key[, "seat"]) a legislature's member list links this printed label to, or None. `key` is what the
    "no shared person" rule compares: the printed label in South Dakota, the label's family name in the states below
    ("Rhoads" and "K. Rhoads" are one member printed two ways, not two labels). A fourth item, "seat", says the Open States
    person was found by the row's seat, not its names (Utah)."""
    if RULES.get("member_list_votes"):
        return member_list_person(sid, ch, label)
    got = sd_official_list_person(sid, ch, label)
    return (got[0], got[1], label) if got else None


def sd_official_list_person(sid, ch, label):
    """(person id, "label" | "first_name") the member list links this printed label to, or None. See above."""
    rows_ = official_rows(sid) if RULES.get("sd_official_members") or RULES.get("ca_official_members") else None
    if not rows_ or not label:
        return None
    in_ch = [r for r in rows_ if ch not in ("H", "S", "A") or r.get("MemberType") == ch]   # "A": California's Assembly
    rule, fit = "label", [r for r in in_ch if r.get("UniqueName") == label]
    m = FIRST_NAME_LABEL.match(label.strip())
    if not fit and m:
        rule, fit = "first_name", [r for r in in_ch if norm(r.get("LastName")) == norm(m.group(1)) and norm(r.get("FirstName")) == norm(m.group(2))]
    if len(fit) != 1:
        return None
    r = fit[0]
    first, last, d = norm(r.get("FirstName")), norm(r.get("LastName")), district_key(r.get("District"))
    who = [p for p, x in persons.items()
           if norm(x["given_name"] or x["name"].split()[0]) == first and norm(x["family_name"] or x["name"].split()[-1]) == last
           and d in {district_key(posts[m_["post_id"]]["label"]) for m_ in memberships.get(p, []) if m_["post_id"] in posts}]
    return (who[0], rule) if len(who) == 1 else None


# Colorado, Hawaii, Minnesota (ADR 0010 § 5, "A vote with no person id", extended 2026-12-08, task 43). Their dump votes
# with no person id carry the family name the legislature printed, sometimes with initials: Colorado "McCluskie",
# "Valdez A."; Hawaii "Fevella.", " K. Rhoads", "Lee, C."; Minnesota "Olson", "Johnson, C.", "Anderson, P. E.". None of
# these legislatures' member lists prints that label, so the label is read as a family name plus the initials printed,
# against the list the evidence reader (src/lib/stateRollCallEvidence.ts) already reads for the session, kept by the
# fetch in supplements/<ST>/raw/ under the sha256 of its address:
#   CO  leg.colorado.gov/legislators?sess=2019a: one list for both chambers. Its "Title" is the member's present one
#       (2017a prints Faith Winter as "Senator"; she sat in the House until 2019), so the whole list is read.
#   HI  data.capitol.hawaii.gov/legislature/legislators.aspx?chamber=H&year=2019: one list per chamber and year.
#   MN  www.lrl.mn.gov/legdb/results?search=session&gender=all&sess=91&body=house: one list per chamber and Legislature.
# A vote links only when the family name and every printed initial fit exactly one row (in the roll call's chamber; the
# whole list in Colorado, or when the chamber is unknown), and that row's names and district fit exactly one Open States
# person. A family name two rows share, with no initial to tell them apart, links no one. A cut ("Fevell", "McDermot")
# or joined ("J.Keohokalole") label fits no row and links no one: only a hand-checked name_overrides.json entry moves it.
def _year_of(ident):
    m = re.match(r"^(20\d{2})", ident or "")
    return int(m.group(1)) if m else None


def co_list_urls(ident):
    return [(f"https://leg.colorado.gov/legislators?sess={ident.lower()}", None)] if re.fullmatch(r"20\d{2}[A-Z]", ident or "") else []


def hi_list_urls(ident):
    y = _year_of(ident) if re.fullmatch(r"20\d{2}(?: Regular Session)?", ident or "") else None
    return [(f"https://data.capitol.hawaii.gov/legislature/legislators.aspx?chamber={c}&year={y}", c) for c in "HS"] if y else []


def mn_legislature(ident):
    y = _year_of(ident) if re.fullmatch(r"20\d{2}(?:-20\d{2}|s\d+)", ident or "") else None
    return 90 + (y - 2017) // 2 if y and y >= 2017 else None


def mn_list_urls(ident):
    n = mn_legislature(ident)
    return [(f"https://www.lrl.mn.gov/legdb/results?search=session&gender=all&sess={n}&body={b}", c) for c, b in (("H", "house"), ("S", "senate"))] if n else []


def _text(s):
    import html as html_
    return re.sub(r"\s+", " ", html_.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


NAME_SUFFIX = re.compile(r"^(?:jr|sr|ii|iii|iv)\.?$", re.I)
QUOTED = re.compile(r"[\"“”]([^\"“”]+)[\"“”]")


def split_printed(printed):
    """"Family, Given" (a suffix in either part dropped; a quoted nickname kept as a known name) -> (family, given words, known)."""
    parts = [p.strip() for p in _text(printed).split(",") if p.strip()]
    if len(parts) < 2:
        return None
    fam = [w for w in parts[0].split() if not NAME_SUFFIX.match(w)]
    rest = [p for p in parts[1:] if not NAME_SUFFIX.match(p)]
    if not fam or len(rest) != 1:
        return None
    known = QUOTED.findall(rest[0])
    given = QUOTED.sub(" ", rest[0]).split()
    return (" ".join(fam), given, known) if given else None


def co_list_rows(body, url, ch):
    sess = re.search(r"sess=(20\d{2})([a-z])$", url)
    chosen = re.search(r"<option[^>]*selected[^>]*>([^<]*)<", body)
    if not chosen or chosen.group(1).strip() != f"{sess.group(1)} {'Regular' if sess.group(2) == 'a' else 'Extraordinary'} Session":
        sys.exit(f"{url}: the member list is of {chosen.group(1) if chosen else 'no session'}, not this session")
    out = []
    for m in re.finditer(r'<th scope="row" data-label="Name"[^>]*>\s*<span>\s*<a [^>]*href="/legislators/([a-z0-9-]+)">([^<]*)</a>(?:\s*<div[^>]*>[^<]*</div>)?\s*</span>\s*</th>\s*'
                         r'<td data-label="District">\s*<span>([^<]*)</span>', body):
        sp = split_printed(m.group(2))
        if not sp:
            sys.exit(f"{url}: a member name the reader cannot read: {m.group(2)!r}")
        out.append({"family": sp[0], "given": sp[1], "known": sp[2], "chamber": None, "district": district_key(_text(m.group(3)))})
    rows_seen = body.count('data-label="Name"')
    if not out or len(out) != rows_seen:
        sys.exit(f"{url}: not a Colorado member list ({len(out)} rows read of {rows_seen})")
    return out


def hi_list_rows(body, url, ch):
    y = re.search(r"year=(20\d{2})", url).group(1)
    sel = re.search(r'<select[^>]*name="ctl00\$MainContent\$DropDownListYear"[^>]*>([\s\S]*?)</select>', body, re.I)
    chosen = re.search(r'<option[^>]*selected="selected"[^>]*value="(\d{4})"', sel.group(1), re.I) if sel else None
    if not chosen or chosen.group(1) != y:
        sys.exit(f"{url}: the member list is of {chosen.group(1) if chosen else 'no year'}, not {y}")
    body = re.sub(r"<script[\s\S]*?</script>", "", body, flags=re.I)
    heads = list(re.finditer(r"<h2[^>]*>\s*<strong>([\s\S]*?)</strong>\s*</h2>", body, re.I))
    out = []
    for i, h in enumerate(heads):
        seg = body[h.end(): heads[i + 1].start() if i + 1 < len(heads) else len(body)]
        nm = re.match(r"^(.+?)\s*\([A-Z]{1,3}\)$", _text(h.group(1)))
        d = re.search(r"\b(House|Senate) District (\d+)\b", _text(seg))
        sp = split_printed(nm.group(1)) if nm else None
        if not nm or not d or not sp or d.group(1)[0] != ch:
            sys.exit(f"{url}: a member card the reader cannot read, or of the other chamber: {_text(h.group(1))!r}")
        out.append({"family": sp[0], "given": sp[1], "known": sp[2], "chamber": ch, "district": district_key(d.group(2))})
    if not out:
        sys.exit(f"{url}: the member list holds no member")
    return out


def mn_list_rows(body, url, ch):
    n = int(re.search(r"sess=(\d+)", url).group(1))
    first, last_ = 2017 + 2 * (n - 90), 2018 + 2 * (n - 90)
    head = re.search(r"(\d+) records? matched session search for:\s*<b>\s*(?:<br\s*/?>)?\s*Session = (\d+)(?:st|nd|rd|th) \(\d{4}-\d{4}\)\s*<br\s*/?>\s*Body = (House|Senate)\s*</b>", body)
    if not head or int(head.group(2)) != n or head.group(3)[0] != ch:
        sys.exit(f"{url}: not the LRL list of Legislature {n}, {ch}")
    out = []
    for m in re.finditer(r'href="fulldetail\.aspx\?ID=(\d+)">([^<]*)</a>\s*<span id="[^"]*Label_othername">([^<]*)</span>[\s\S]*?Label_svc">([^<]*)</span>', body):
        sp = split_printed(m.group(2))
        if not sp:
            sys.exit(f"{url}: a member name the reader cannot read: {m.group(2)!r}")
        other = [x.strip() for x in _text(m.group(3)).lstrip("- ").replace('"', "").split(",") if x.strip()]
        # "House 2019-2022 (District 44B); House 2023-Present (District 45B)": the district of the stint in this chamber
        # that covers this Legislature; none, or two, and the row links no one
        ds = {district_key(g.group(4)) for g in re.finditer(r"(House|Senate) (\d{4})-(\d{4}|Present) \(District ([0-9A-Z]+)\)", _text(m.group(4)))
              if g.group(1)[0] == ch and int(g.group(2)) <= last_ and (g.group(3) == "Present" or int(g.group(3)) >= first)}
        out.append({"family": sp[0], "given": sp[1], "known": sp[2] + other, "chamber": ch, "district": ds.pop() if len(ds) == 1 else None})
    if not out or len(out) != int(head.group(1)):
        sys.exit(f"{url}: {len(out)} rows read, the list says {head.group(1)}")
    return out


# Oregon (ADR 0010 § 5, added 2026-12-08, 4x OR follow-ups item 2). The dump prints the voters it left without a person
# id by their full name ("Kate Lieber", "Sara Gelser Blouin"). The Legislature's Open Data Service lists each session's
# members, Legislators?$filter=SessionKey eq '2021R1' (FirstName, LastName, Chamber H/S, DistrictNumber), the list the
# evidence reader (src/lib/stateRollCallEvidence.ts, orQuery) reads. A label links only when it is exactly one row's
# "FirstName LastName" (letters only) in the roll call's chamber, the whole list when the roll call is filed under the
# whole legislature; then the row's names and district must fit one Open States person, as for CO/HI/MN. The list gives
# a member's name of today and holds the members seated at the session's end, so a renamed member or one who left
# during the session fits no row and links no one. OR_SESSIONS: a copy of stateRollCallEvidence.ts's.
OR_SESSIONS = {"2017 Regular Session": "2017R1", "2018 Regular Session": "2018R1", "2018 Special Session": "2018S1",
               "2019 Regular Session": "2019R1", "2020 Regular Session": "2020R1", "2020S1": "2020S1", "2020S2": "2020S2",
               "2020S3": "2020S3", "2021 Regular Session": "2021R1", "2021S1": "2021S1", "2021S2": "2021S2", "2022R1": "2022R1",
               "2023R1": "2023R1", "2024R1": "2024R1", "2024S1": "2024S1", "2025R1": "2025R1", "2025S1": "2025S1", "2026R1": "2026R1"}


def or_list_urls(ident):
    k = OR_SESSIONS.get(ident)
    return [(f"https://api.oregonlegislature.gov/odata/ODataService.svc/Legislators?$filter=SessionKey%20eq%20'{k}'&$format=json", None)] if k else []


def or_list_rows(body, url, ch):
    k = re.search(r"SessionKey%20eq%20'(20\d{2}[RS]\d)'", url).group(1)
    try:
        got = json.loads(body).get("value")
    except (ValueError, AttributeError):
        got = None
    ok = lambda r: (isinstance(r, dict) and r.get("SessionKey") == k and r.get("Chamber") in ("H", "S") and (r.get("FirstName") or "").strip()
                    and (r.get("LastName") or "").strip() and re.fullmatch(r"\d{1,2}", str(r.get("DistrictNumber") or "")))
    if not isinstance(got, list) or not got or not all(ok(r) for r in got):
        sys.exit(f"{url}: not the member list of OR {k}")
    return [{"family": r["LastName"].strip(), "given": r["FirstName"].split(), "known": [], "chamber": r["Chamber"],
             "district": district_key(str(r["DistrictNumber"])), "full": f"{r['FirstName'].strip()} {r['LastName'].strip()}"} for r in got]


# North Dakota (ADR 0010 § 5, added 2026-12-09, 4x ND follow-ups item 3). The 65th Assembly's dump votes with no person id
# carry the family name the journal prints, with an initial where two members share it ("Anderson, B.", "Nelson, J.",
# "Klein"), as Colorado's, Hawaii's and Minnesota's do. The Legislative Branch lists each Assembly's members by district,
# ndlegis.gov/assembly/65-2017/regular/members/members-by-district: one page, both chambers, each member as
# "Representative" / "Senator", the full name ("Jon O. Nelson", "Howard C. Anderson, Jr.", "Karla Rose Hanson") and
# "District 14". The family name is read as the name's last word (a suffix dropped), so a two-word family name
# ("Shannon Roers Jones") fits no label of its own; the row's names and district must still fit one Open States person.
ND_MEMBER = re.compile(r'<li class="member-item[^"]*">([\s\S]*?)</li>')


def nd_list_urls(ident):
    n = int(ident) if re.fullmatch(r"\d{2}", ident or "") else None
    return [(f"https://ndlegis.gov/assembly/{n}-{2017 + 2 * (n - 65)}/regular/members/members-by-district", None)] if n and n >= 60 else []


def split_full(name):
    """"Given [Middle] Family[, Jr.]" -> (family, given words, known): a suffix dropped; a quoted nickname kept as known."""
    s = _text(name)
    known = QUOTED.findall(s)
    w = [x for x in re.split(r"[\s,]+", QUOTED.sub(" ", s)) if x and not NAME_SUFFIX.match(x)]
    return (w[-1], w[:-1], known) if len(w) >= 2 else None


def nd_list_rows(body, url, ch):
    n = re.search(r"/assembly/(\d+)-", url).group(1)
    title = re.search(r"<title>\s*(\d+)(?:st|nd|rd|th) Legislative Assembly Members\b", body)
    if not title or title.group(1) != n:
        sys.exit(f"{url}: the member list is of {title.group(1) + 'th Assembly' if title else 'no Assembly'}, not the {n}th")
    out = []
    for it in ND_MEMBER.findall(body):
        c = re.search(r'member-chamber">\s*(Representative|Senator)\s*<', it)
        nm = re.search(r'member-name">([^<]+)<', it)
        d = re.search(r">\s*District (\d+[AB]?)\s*\|", it)   # 4A / 4B: the two House subdistricts of 2023 on
        sp = split_full(nm.group(1)) if nm else None
        if not c or not d or not sp:
            sys.exit(f"{url}: a member the reader cannot read: {_text(it)[:120]!r}")
        out.append({"family": sp[0], "given": sp[1], "known": sp[2], "chamber": "H" if c.group(1) == "Representative" else "S",
                    "district": district_key(d.group(1))})
    if not out:
        sys.exit(f"{url}: the member list holds no member")
    return out


# Idaho (ADR 0010 § 5, added 2026-12-09, 4x ID follow-ups item 4). The dump's Idaho votes with no person id carry the
# family name the journal prints ("Anthon", "Den Hartog", "Harris"). The Legislature's House and Senate membership pages
# (legislature.idaho.gov/house/membership/, /senate/membership/) list the year's members as cards: the name with its parts
# two spaces apart ("Lori  Den Hartog", "Mathew  W.  “Mat”  Erpelding"), the chamber's e-mail address, "District 14" linked
# as ?yr=<year>&district=14, and a representative's "House Seat A" (Open States' post "14A"). The site no longer serves past years, so the list is the Wayback Machine's capture of each
# page during that year's session (ID_CAPTURES; raw "id_" copies, the publisher's bytes). The dump files many roll calls
# under the wrong chamber (2021: a senator's votes on "lower" roll calls), so the year's two lists are read whole, as
# Colorado's: a family name a representative and a senator share ("Harris") links no one. Special sessions get no list.
ID_CAPTURES = {"2017": ("20170202123448", "20170204123950"), "2018": ("20180319020636", "20180319035808"),
               "2019": ("20190304020936", "20190304035704"), "2020": ("20200205021045", "20200205024551"),
               "2021": ("20210225161936", "20210201080402"), "2022": ("20220312033900", "20220313190520"),
               "2023": ("20230204152736", "20230204154457"), "2024": ("20240302101421", "20240303093038")}
ID_CARD = re.compile(r'<strong>([^<]+)</strong>\s*\((?:R|D|I|L|C)\)\s*<br\s*/?>\s*<strong>\s*<a href="mailto:[^"@]+@(house|senate)\.idaho\.gov"'
                     r'[\s\S]{0,300}?\?yr=(\d{4})(?:&#0?38;|&amp;|&)district=(\d+)"[^>]*>\s*District (\d+)\s*</a>\s*(?:<br\s*/?>\s*House Seat ([AB])\b)?')


def id_list_urls(ident):
    ts = ID_CAPTURES.get(ident or "")
    return [(f"https://web.archive.org/web/{t}id_/https://legislature.idaho.gov/{w}/membership/", c)
            for t, w, c in ((ts[0], "house", "H"), (ts[1], "senate", "S"))] if ts else []


def id_list_rows(body, url, ch):
    y = next(k for k, v in ID_CAPTURES.items() if url.split("/")[4][:-3] in v)
    word = "house" if ch == "H" else "senate"
    cards = ID_CARD.findall(body)
    if not cards:
        sys.exit(f"{url}: the member list holds no member")
    out = []
    for name, chw, yr, d1, d2, seat in cards:
        parts = [p.strip() for p in re.split(r"\s{2,}", html_text_keep_spaces(name)) if p.strip()]
        known = QUOTED.findall(" ".join(parts))
        parts = [p for p in (QUOTED.sub("", p).strip() for p in parts) if p and not NAME_SUFFIX.match(p)]
        if chw != word or d1 != d2 or len(parts) < 2 or bool(seat) != (ch == "H"):
            sys.exit(f"{url}: a member card the reader cannot read, or of the other chamber: {_text(name)!r}")
        if yr != y:
            sys.exit(f"{url}: the member list is of {yr}, not {y}")
        out.append({"family": parts[-1], "given": " ".join(parts[:-1]).split(), "known": known, "chamber": None, "district": district_key(d1 + seat)})
    if body.count("?yr=") != len(cards):
        sys.exit(f"{url}: {len(cards)} member cards read of {body.count('?yr=')}")
    return out


def html_text_keep_spaces(s):
    """Tags dropped and entities read, keeping runs of spaces (an Idaho card parts a name with two of them)."""
    import html as html_
    return html_.unescape(re.sub(r"<[^>]+>", " ", s or "")).replace("\xa0", " ")




# Tennessee (ADR 0010 § 5, added 2026-12-09, 4x TN follow-ups item 2). The dump prints the voters it left without a person
# id as the journals print them: a family name, with the first initial when two members of the chamber share it ("Sexton C",
# "Hill T.", "Johnson G"), and the presiding officer as "Mr. Speaker Sexton C", "Madame Speaker Harwell", "Mr. Speaker
# McNally". The General Assembly keeps each assembly's member list per chamber: the archive pages for the 110th-112th
# (capitol.tn.gov/{house,senate}/archives/<GA>GA/members/index.html) and the directory for the 113th
# (wapp.capitol.tn.gov/apps/LegislatorInfo/Directory?chamber=<H|S>&ga=113): "Family, Given", district, the Speaker marked in
# the name ("Sexton, Cameron Speaker", "Harwell, Speaker Beth", "McNally, Lt. Gov. Randy": the Lieutenant Governor is the
# Speaker of the Senate). A special session reads its assembly's lists. The lists are taken at the assembly's end, so a member
# who left during it fits no row and links no one. The rule is CO/HI/MN's (family name and initials, one row in the roll
# call's chamber), plus: a "Mr./Madam(e) Speaker" label is read as its family name, and when two rows share that name the
# one the list marks Speaker is taken (rule "speaker"). A vacancy row ("Vacant") is skipped. The 111th Senate page heads
# itself "Senate (11th GA)": TN_HEAD_TYPOS.
TN_GA = re.compile(r"^(11[0-3])(?:S\d)?$")
TN_HEAD_TYPOS = {("S", 111): 11}
TN_SPEAKER_LABEL = re.compile(r"^(?:Mr\.?|Madame?)\s+Speaker\s+(.+)$", re.I)
TN_TITLE = re.compile(r"\b(?:Lt\.\s*Gov(?:\.|ernor)|Speaker)(?=\s|$)\s*", re.I)


def tn_list_urls(ident):
    m = TN_GA.match(ident or "")
    if not m:
        return []
    ga = int(m.group(1))
    if ga == 113:
        return [(f"https://wapp.capitol.tn.gov/apps/LegislatorInfo/Directory?chamber={c}&ga=113", c) for c in "HS"]
    return [(f"https://www.capitol.tn.gov/{'house' if c == 'H' else 'senate'}/archives/{ga}GA/members/index.html", c) for c in "HS"]


def tn_list_rows(body, url, ch):
    m = re.search(r"/(\d{3})GA/|ga=(\d{3})", url)
    ga = int(m.group(1) or m.group(2))
    word = "House" if ch == "H" else "Senate"
    head = re.search(r"<h1[^>]*>\s*(House of Representatives|Senate(?: Members)?)\s*\((\d+)\s*(?:st|nd|rd|th) GA\)", body)
    if not head or head.group(1).split()[0] != word or int(head.group(2)) not in (ga, TN_HEAD_TYPOS.get((ch, ga))):
        sys.exit(f"{url}: not the {word} member list of the {ga}th General Assembly")
    tbody = re.search(r"<tbody>([\s\S]*?)</tbody>", re.sub(r"<!--[\s\S]*?-->", "", body))   # the 112th leaves template comments
    out = []
    for tr in re.findall(r"<tr[\s\S]*?</tr>", tbody.group(1) if tbody else ""):
        cells = [_text(c) for c in re.findall(r"<td[^>]*>([\s\S]*?)</td>", tr)]
        if not cells:
            continue
        d = [re.fullmatch(r"District (\d{1,2})", c) for c in cells]
        d = [x.group(1) for x in d if x]
        name = cells[1] if len(cells) > 1 else ""
        if name == "Vacant":
            continue
        speaker = bool(TN_TITLE.search(name))
        sp = split_printed(TN_TITLE.sub("", name))
        # the 113th directory lists the Lieutenant Governor with no district: his row links no one (rule 2 needs one)
        if len(d) > 1 or not sp or (not d and not speaker):
            sys.exit(f"{url}: a member row the reader cannot read: {cells[:5]!r}")
        out.append({"family": sp[0], "given": sp[1], "known": sp[2], "chamber": ch, "district": district_key(d[0]) if d else None,
                    "speaker": speaker})
    if not out or len(out) > (99 if ch == "H" else 33) or sum(r["speaker"] for r in out) > 1:
        sys.exit(f"{url}: {len(out)} member rows read ({sum(r['speaker'] for r in out)} marked Speaker): not a Tennessee member list")
    return out


# Utah (ADR 0010 § 5, added 2026-12-10, 4x UT no-person-id follow-up). The dump gives no person id to any Utah voter of
# 2017-2020 (and to some of 2021-2024) and prints each as the roll calls print them: a family name and initials ("Kennedy,
# M.", "Buxton, D. G.", "Maloy, A.C.", "Strong M.A.", "Kyle, J"), once with a given name ("King, Brian S."). The Legislature
# lists each year's members, both chambers on one page: le.utah.gov/asp/roster/roster.asp?year=<year> ("Family, Given M.",
# Representative / Senator, party, district; robots.txt allows it). A session reads its year's list (2018S2: 2018). The
# list holds everyone who sat that year (a mid-year successor beside the member replaced), except members seated late in
# the year (2018S2 "Judkins, M.", 2019S1 "Christiansen, S."): they fit no row and link no one. A floor vote reads the
# roll call's chamber (its address: house=H / house=S); a committee vote (mtgvotes.jsp), which the dump files under the
# bill's chamber, reads the whole list ("committee_whole_list"). The given name the list prints after an initial ("A. Cory"
# Maloy, "V. Lowry" Snow) is also a name the Open States person may carry ("ut_labels").
UT_ROW = re.compile(r'<tr><th scope="row" class="rowheader">([^<]*)</th><td>([^<]*)</td><td>([^<]*)</td><td>([^<]*)</td></tr>', re.I)


def ut_list_urls(ident):
    y = _year_of(ident) if re.fullmatch(r"20\d{2}(?:S\d[HS]?)?", ident or "") else None
    return [(f"https://le.utah.gov/asp/roster/roster.asp?year={y}", None)] if y else []


def ut_list_rows(body, url, ch):
    y = re.search(r"year=(20\d{2})$", url).group(1)
    head = re.search(r'<h2 id="year-heading">\s*(\d{4}) Legislators\s*</h2>', body)
    chosen = re.search(r"<option\s+selected\s+value\s*=\s*(\d{4})\b", body, re.I)
    if not head or not chosen or head.group(1) != y or chosen.group(1) != y:
        sys.exit(f"{url}: the member list is of {head.group(1) if head else 'no year'}, not {y}")
    out, skipped = [], 0
    for name, title, _party, d in UT_ROW.findall(body):
        if _text(name) == "Citizen Initiative":   # 2018: the sponsor of the year's initiative bills, "District 99"; no member
            skipped += 1
            continue
        sp = split_printed(name)
        if not sp or title.strip() not in ("Representative", "Senator") or not re.fullmatch(r"\d{1,2}", d.strip()):
            sys.exit(f"{url}: a member row the reader cannot read: {_text(name)!r} {title!r} {d!r}")
        out.append({"family": sp[0], "given": sp[1], "known": sp[2], "chamber": "H" if title.strip() == "Representative" else "S",
                    "district": district_key(d.strip())})
    seen = len(re.findall(r'<th scope="row"', body))
    if not out or len(out) + skipped != seen:
        sys.exit(f"{url}: {len(out)} member rows read of {seen}: a member row the reader cannot read")
    return out


# Kansas (ADR 0010 § 5, added 2026-12-10, bill-history follow-ups run 4, 9x KS member list). The dump leaves some Kansas
# voters of 2017-2018 ... 2021S1 with no person id and prints each as the Legislature's member list prints the member: the
# family name ("Thompson", "Ryckman"), with an initial where two members of a chamber share it ("Smith, A."), and once a
# short form ("Lee" for Rep. Lee-Hahn). Where the printed label carried an initial, the dump kept only the initial ("A.",
# "W.", "V."): such a label fits no row and links no one. The list is the biennium's members page,
# kslegislature.org/<li>/<biennium>/members/: both chambers, each member printed "Rep. <label>" / "Sen. <label>" and linked
# to the member's page .../members/<rep|sen>_<family words>_<given>_<n>/ (no district). The host no longer serves past
# bienniums (kslegislature.gov answers 404), so the list is the Wayback Machine's raw (id_) capture taken just after the
# biennium (KS_CAPTURES); a special session reads its biennium's list. Rule 1 is South Dakota's (the label is one row's
# printed label), in the roll call's chamber, and in the whole list for a roll call filed under the whole legislature (all
# of 2017-2018). The list prints no district, so rule 2 reads the seat instead ("ks_labels", ks_list_person): the row's
# family and given names fit exactly one Open States person who holds a seat in the row's chamber during the session; when
# no person fits by name (the page address gives Sen. Ryckman as "ronald", Open States as "Ron"), exactly one person of the
# family name with such a seat, whose given name starts with the row's initial ("person_by": "seat").
KS_CAPTURES = {"li_2018": ("20190118121022", "kslegislature.org", "b2017_18"), "li_2020": ("20210117121257", "kslegislature.org", "b2019_20"),
               "li_2022": ("20230117145314", "www.kslegislature.org", "b2021_22")}
KS_LIST_OF = {"2017-2018": "li_2018", "2019-2020": "li_2020", "2020S1": "li_2020", "2021-2022": "li_2022", "2021S1": "li_2022"}
KS_TITLE = re.compile(r'<a class="module-title" href="([^"]*)">([^<]*)</a>')
KS_PAGE = re.compile(r"^/(li_20\d{2})/(b20\d{2}_\d{2})/members/(rep|sen)_([a-z][a-z_-]*?)_([a-z]+)_(\d+)/$")


def ks_list_urls(ident):
    li = KS_LIST_OF.get(ident or "")
    if not li:
        return []
    ts, host, b = KS_CAPTURES[li]
    return [(f"https://web.archive.org/web/{ts}id_/http://{host}/{li}/{b}/members/", None)]


def ks_list_rows(body, url, ch):
    li, b = re.search(r"/(li_20\d{2})/(b20\d{2}_\d{2})/members/$", url).groups()
    out = []
    for href, shown in KS_TITLE.findall(body):
        m = KS_PAGE.match(href)
        if m and (m.group(1), m.group(2)) != (li, b):
            sys.exit(f"{url}: not the member list of {li}: a member page of {m.group(1)}/{m.group(2)} ({href})")
        t = re.match(r"^(Rep|Sen)\. (\S.*)$", _text(shown))
        if not m or not t or t.group(1).lower() != m.group(3):
            sys.exit(f"{url}: a member row the reader cannot read: {href!r} {_text(shown)!r}")
        family = [w for w in m.group(4).replace("-", "_").split("_") if w and not NAME_SUFFIX.match(w)]
        out.append({"label": t.group(2), "family": "".join(family), "given": [m.group(5)], "known": [],
                    "chamber": "H" if m.group(3) == "rep" else "S", "district": None})
    nh, ns, seen = sum(r["chamber"] == "H" for r in out), sum(r["chamber"] == "S" for r in out), body.count('class="module-title"')
    if not out or len(out) != seen or not 0 < nh <= 125 or not 0 < ns <= 40:
        sys.exit(f"{url}: {nh} House and {ns} Senate member rows read of {seen}: not a Kansas member list")
    return out


def ks_list_person(sid, ch, label, rows_):
    """Kansas: (person id, "label", label key[, "seat"]) the member list links this printed label to, or None. See above."""
    fit = [r for r in rows_ if (ch not in ("H", "S") or r["chamber"] == ch) and norm(r["label"]) and norm(r["label"]) == norm(label)]
    if len(fit) != 1:
        return None
    r, s = fit[0], sessions[sid]
    s0, s1 = s["start_date"] or "0000", s["end_date"] or "9999"

    def seated(p):
        return any(m_["post_id"] in posts and chamber_of(m_["organization_id"]) == r["chamber"]
                   and (m_["start_date"] or "0000") <= s1 and (m_["end_date"] or "9999") >= s0 for m_ in memberships.get(p, []))
    fam = [p for p, x in persons.items() if norm(x["family_name"] or x["name"].split()[-1]) == r["family"] and seated(p)]
    given = lambda x: (x["given_name"] or x["name"].split()[0]).strip()
    who = [p for p in fam if r["given"][0] in {norm(given(persons[p])), norm(given(persons[p]).split()[0])}]
    if who:
        return (who[0], "label", norm(label)) if len(who) == 1 else None
    seat_ = [p for p in fam if norm(given(persons[p]))[:1] == r["given"][0][:1]]
    return (seat_[0], "label", norm(label), "seat") if len(seat_) == 1 else None


MEMBER_LISTS = {"CO": (co_list_urls, co_list_rows), "HI": (hi_list_urls, hi_list_rows), "MN": (mn_list_urls, mn_list_rows),
                "OR": (or_list_urls, or_list_rows), "ND": (nd_list_urls, nd_list_rows), "ID": (id_list_urls, id_list_rows),
                "TN": (tn_list_urls, tn_list_rows), "UT": (ut_list_urls, ut_list_rows), "KS": (ks_list_urls, ks_list_rows)}
MEMBER_LIST_ROWS = {}   # session id -> the rows of every list of the session, or None when one is not on disk


def member_list_rows(sid):
    if sid not in MEMBER_LIST_ROWS:
        ident = sessions[sid]["identifier"]
        urls_of, read = MEMBER_LISTS[ST]
        got, files = [], []
        for url, ch in urls_of(ident):
            p = os.path.join(WORK, "supplements", ST, "raw", hashlib.sha256(url.encode()).hexdigest()[:24])
            if not os.path.exists(p):
                OFFICIAL_LIST_MISSING[ident] = url
                got = None
                break
            got += read(open(p, encoding="utf-8", errors="replace").read(), url, ch)
            files.append((url, p))
        if not urls_of(ident):
            OFFICIAL_LIST_MISSING[ident] = None
            got = None
        if got:
            OFFICIAL_LIST_FILES[ident] = files
        MEMBER_LIST_ROWS[sid] = got or None
    return MEMBER_LIST_ROWS[sid]


def label_name(label):
    """A printed label -> (family name, [initials]), or None when it is not a plain name. Spaces, and the sentence's period
    Hawaii's text leaves after a name ("Fevella."), are dropped. "Lee, C.", "Anderson, P. E.", "K. Rhoads", "Valdez A.",
    "Olson". A joined label ("J.Keohokalole") or one with any other mark is not a plain name."""
    s = re.sub(r"\s+", " ", label or "").strip()
    s = re.sub(r"(?<=[a-z])\.$", "", s).strip()
    m = (re.fullmatch(r"(?P<fam>[^,.]+?),\s*(?P<ini>(?:[A-Z]\.\s*)+)", s) or re.fullmatch(r"(?P<ini>(?:[A-Z]\. ?)*[A-Z]\.)\s+(?P<fam>[^,.]+)", s)
         or re.fullmatch(r"(?P<fam>[^,.]+?)\s+(?P<ini>(?:[A-Z]\.?\s*)*[A-Z]\.?)", s))
    fam, ini = (m.group("fam"), re.findall(r"[A-Z]", m.group("ini"))) if m else (s, [])
    if not re.fullmatch(r"[A-Za-zÀ-ÿ‘'’ -]+", fam) or not norm(fam):
        return None
    return fam.strip(), ini


def initials_fit(r, ini):
    """Each printed initial starts the given name in its place; the first may start a name the member is also known by."""
    for k, i in enumerate(ini):
        names = r["given"][:1] + r["known"] if k == 0 else r["given"][k:k + 1]
        if not any(norm(g)[:1] == i.lower() for g in names):
            return False
    return True


UT_GIVEN_LABEL = re.compile(r"^([^,.]+),\s*([A-Z][a-z]+)((?:\s+[A-Z]\.?)*)$")   # Utah "King, Brian S."
UT_BARE_INITIAL = re.compile(r"^([^,.]+),\s*([A-Z])$")                            # Utah "Kyle, J"


def member_list_person(sid, ch, label):
    """(person id, "surname" | "surname_initials" | "surname_given" | ..., family-name key) the member list links this label
    to, or None. See above."""
    rows_ = member_list_rows(sid)
    if RULES.get("ks_labels"):
        return ks_list_person(sid, ch, label, rows_) if rows_ else None
    ut_given =UT_GIVEN_LABEL.match((label or "").strip()) if RULES.get("ut_labels") else None
    if rows_ and ut_given:   # Utah: the family name, the given name the list prints first, and any initials after it
        fam, ini, rule = ut_given.group(1).strip(), re.findall(r"[A-Z]", ut_given.group(3)), "surname_given"
        in_ch = [r for r in rows_ if r["chamber"] is None or ch not in ("H", "S") or r["chamber"] == ch]
        fit = [r for r in in_ch if norm(r["family"]) == norm(fam) and r["given"] and norm(r["given"][0]) == norm(ut_given.group(2))
               and initials_fit({**r, "given": r["given"][1:], "known": []}, ini)]
    elif rows_ and RULES.get("or_full_names"):   # Oregon: the label is the member's full name (see or_list_rows)
        fam, ini, rule = label, [], "full_name"
        in_ch = [r for r in rows_ if r["chamber"] is None or ch not in ("H", "S") or r["chamber"] == ch]
        fit = [r for r in in_ch if norm(label) and norm(r["full"]) == norm(label)]
    else:
        spk = TN_SPEAKER_LABEL.match((label or "").strip()) if RULES.get("tn_speaker") else None
        bare = UT_BARE_INITIAL.match((label or "").strip()) if RULES.get("ut_labels") else None
        nm = label_name(spk.group(1) if spk else f"{bare.group(1)}, {bare.group(2)}." if bare else label) if rows_ else None
        if not nm:
            return None
        fam, ini = nm
        rule = "speaker" if spk else "surname_initials" if ini else "surname"
        in_ch = [r for r in rows_ if r["chamber"] is None or ch not in ("H", "S") or r["chamber"] == ch]
        fit = [r for r in in_ch if norm(r["family"]) == norm(fam) and initials_fit(r, ini)]
        if spk and len(fit) > 1:   # Tennessee: "Mr. Speaker Sexton" where two Sextons sit: the row the list marks Speaker
            fit = [r for r in fit if r.get("speaker")]
    if len(fit) != 1 or not fit[0]["district"]:
        return None
    r = fit[0]
    firsts = {norm(r["given"][0]), norm(" ".join(r["given"]))} | {norm(k) for k in r["known"]}
    if RULES.get("ut_labels"):   # Utah: "Maloy, A. Cory": the given name after the initial
        firsts |= {norm(g) for g in r["given"][1:] if len(norm(g)) > 1}
    who = []
    for p, x in persons.items():
        given = (x["given_name"] or x["name"].split()[0]).strip()
        if norm(x["family_name"] or x["name"].split()[-1]) != norm(r["family"]) or not ({norm(given), norm(given.split()[0])} & firsts):
            continue
        if r["district"] in {district_key(posts[m_["post_id"]]["label"]) for m_ in memberships.get(p, []) if m_["post_id"] in posts}:
            who.append(p)
    if not who and RULES.get("ut_labels") and r["chamber"]:
        # Utah: Open States often stores the name a member goes by ("Mike Kennedy", "Gregg Buxton") where the list prints the
        # legal one ("Kennedy, Michael S.", "Buxton, David G."). When no person fits by name, the seat decides: exactly one
        # person of the family name holds a membership in the row's chamber and district during the list's year, and that
        # person's given name starts with an initial of the row's given names. Two records for one member still refuse.
        y = str(_year_of(sessions[sid]["identifier"]))
        inits = {norm(g)[:1] for g in r["given"] + r["known"] if norm(g)}
        seat_ = [p for p, x in persons.items()
                 if norm(x["family_name"] or x["name"].split()[-1]) == norm(r["family"])
                 and norm(x["given_name"] or x["name"].split()[0])[:1] in inits
                 and any(m_["post_id"] in posts and district_key(posts[m_["post_id"]]["label"]) == r["district"]
                         and chamber_of(m_["organization_id"]) == r["chamber"]
                         and (m_["start_date"] or "0000")[:4] <= y <= (m_["end_date"] or "9999")[:4] for m_ in memberships.get(p, []))]
        return (seat_[0], rule, norm(fam), "seat") if len(seat_) == 1 else None
    return (who[0], rule, norm(fam)) if len(who) == 1 else None


MS_SUFFIX =re.compile(r"[\s,]+(?:jr|sr|ii|iii|iv|v)\.?$", re.I)
# Maryland's lists print accents ("Joseline A. Peña-Melnyk"): a word is read without them, as norm() reads a name.
ascii_fold = lambda s: unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode()


MS_BY_SEAT = collections.Counter()  # (session, chamber, printed name, Open States name) -> votes linked by the seat rule
MS_BY_NAME = collections.Counter()  # the same, linked by the name alone against a membership in the other chamber


def ms_family_in(p, name):
    """Does person p's family name end this printed name (a suffix dropped; one part of a hyphenated name)?"""
    w = re.findall(r"[A-Za-z][A-Za-z'\-]*", MS_SUFFIX.sub("", ascii_fold(name)))
    fam = norm(MS_SUFFIX.sub("", persons[p]["family_name"] or persons[p]["name"].split()[-1]))
    parts = [norm(x) for x in (persons[p]["family_name"] or "").split("-")]
    return bool(w) and (norm(w[-1]) in [fam] + parts or norm("".join(w[-2:])) == fam)


def ms_resolve(sid, ch, name):
    """Mississippi: a full name from the legislature's member list ("Robert L. Jackson", "Dennis DeBar, Jr.", "Sam
    Creekmore IV", "Theresa Gillespie Isom"), printed in a roll call read from the record -> one person of this session
    and chamber, or None.
    1. The family name (a suffix dropped from both; one part of a hyphenated name, "Hobgood-Wilkes") is the name's
       last word or words, and a given name is one of its other words, starts with an initial it prints, or is the
       start of one of them ("Chris" for "Christopher", "Ed" is too short to count).
    2. Otherwise, because Open States often stores a nickname ("Bubba Carpenter", "Hank Zuber") where the
       legislature prints the legal name ("Lester Carpenter", "Henry Zuber III"): the family name fits exactly one
       person in the session's roster of that chamber, a membership seats that person in it during the session, and
       the record prints only one member of that family name in that chamber that session. Every such link is counted in MS_BY_SEAT and printed at the end, to be checked by hand."""
    if (sid, ch, name) not in RECORD_NAMES:
        return None  # the dump's own labels are misread ("Absent or those Barnett"); only the record's names are linked here
    words = re.findall(r"[A-Za-z][A-Za-z'\-]*", MS_SUFFIX.sub("", ascii_fold(name)))
    if len(words) < 2 or "(" in name:
        return None

    def fam_fits(p, k):
        fam = norm(MS_SUFFIX.sub("", persons[p]["family_name"] or persons[p]["name"].split()[-1]))
        tail = norm("".join(words[-k:]))
        # one part of a hyphenated or two-word family name: "Hobgood-Wilkes"; Maryland's record prints "Heather Bagnall"
        # and "Jennifer White" for Open States' "Bagnall Tudball" and "White Holland"
        return tail == fam or (k == 1 and tail in [norm(x) for x in re.split(r"[-\s]+", persons[p]["family_name"] or "")])
    def name_fits(p, first_only=False):
        given = norm(persons[p]["given_name"] or persons[p]["name"].split()[0])
        fits = lambda f: f and (f == given or given.startswith(f) or (len(given) >= 3 and f.startswith(given)))  # "C." / "Chris"
        for k in (1, 2):
            if len(words) > k and fam_fits(p, k):
                ws = [norm(w) for w in words[:-k]]
                if (fits(ws[0]) and len(ws[0]) > 1) if first_only else any(fits(f) for f in ws):
                    return True
        return False
    # Then every person of the state, not only the session's roster, for two Maryland faults. The dump may link none of
    # a member's votes that session (2017 "Theodore Sophocleus", 2020 "Dana Jones"); and Open States may keep only an
    # undated membership in the member's latest chamber, so a delegate who became a senator (Alonzo Washington, Shaneka
    # Henson) never reads as seated in the House. Each link made here is printed. Because a person whose name fits is
    # always found here, the seat rule below never gives a printed name to a namesake (Alice Sophocleus, or the
    # Speaker Adrienne Jones, whom the record prints by office).
    for i, ros in enumerate((roster, roster_sp, {(sid, ch): list(persons)})):
        # across the whole state the FIRST given word must fit, written out: a middle initial fits too much there
        # (Mississippi's "Robert L. Jackson" is not Lataisha Jackson)
        cand = [p for p in ros.get((sid, ch), []) if p in persons and name_fits(p, first_only=i == 2)]
        if len(cand) > 1:
            seated = [p for p in cand if seated_in(p, sid, ch)]
            cand = seated if len(seated) == 1 else [p for p in cand if seated_in(p, sid, ch) is not False]
        if len(cand) == 1:
            if i == 2:
                MS_BY_NAME[(sessions[sid]["identifier"], ch, name, persons[cand[0]]["name"])] += 1
            return cand[0]
        if cand:
            return None
    # Seated by a membership: the roster also takes voters the dump linked, and a dump link can name a senator in a
    # House vote (Kevin Blackwell beside Rep. Charles "Chuck" Blackwell, 2024).
    fam = [p for p in roster.get((sid, ch), []) if p in persons and seated_in(p, sid, ch)
           and any(len(words) > k and fam_fits(p, k) for k in (1, 2))]
    # The record prints every member of the chamber in each roll call, so the session's printed names stand in for
    # the legislature's roster: two printed members of one family name ("Mac Huddleston", "Robert E. Huddleston",
    # Districts 15 and 30 in 2018, the second unknown to Open States) means the family name settles nothing.
    if len(fam) == 1 and sum(
            1 for (s2, c2, n2) in RECORD_NAMES if s2 == sid and c2 == ch and ms_family_in(fam[0], n2)) == 1:
        MS_BY_SEAT[(sessions[sid]["identifier"], ch, name, persons[fam[0]]["name"])] += 1
        return fam[0]
    return None


def resolve(sid, ch, name):
    return resolve_kind(sid, ch, name)[0]


def resolve_kind(sid, ch, name):
    """resolve(), and HOW the person was found (task 5.b: the database loader accepts only some kinds; ADR 0010 § 4):
    override (name_overrides.json, hand-checked) · ms_rule (ms_resolve: full names against the roster) · dump_link
    (Open States itself linked this label to one person in this session and chamber) · bridge (the label was linked in
    other sessions) · roster (family name + initial fit exactly one roster member) · full_name (the whole name is one
    roster member's). Returns (person id or None, kind or None)."""
    o = OVR.get(f"{ST}:{sessions[sid]['identifier']}:{ch}:{name}")
    if o:
        return o, "override"
    if RULES.get("ms_full_names"):
        p = ms_resolve(sid, ch, name)
        if p:
            return p, "ms_rule"
    c = learned.get((sid, ch, name))
    if c and len(c) == 1 and seated_in(next(iter(c)), sid, ch) is not False:
        return next(iter(c)), "dump_link"
    b = bridge(sid, ch, name)
    if b and seated_in(b, sid, ch) is not False:
        BRIDGED[(sessions[sid]["identifier"], ch, name)] = b
        return b, "bridge"
    return roster_kind(sid, ch, name)


def roster_kind(sid, ch, name):
    """The last two rules of resolve_kind alone: family name + initial among the session's roster, then the whole name.
    Also called by --labels-only on its own, to say whether the roster agrees with a bridged or Open States link."""
    name = VOTER_TITLE.sub("", SPEAKER.sub("", name or ""))
    # SD: "Kolbeck (Jack)", "Smith (V. J.)" (the legislature's UniqueName for a member who shares a family name). Read
    # whole, the label is the family name "kolbeckjack" and fits no one. The bracket's given name must be the person's
    # given name or its first word, written the same ("V. J."; "Kent" for Open States' "Kent S"): a nickname ("Charlie"
    # for Charles) or the start of a longer name ("Jack" for Jackson) fits no one. A bracket that starts with a digit is
    # a district (ID "Crane(13)", MS "Bell (21st)") and is read by the forms below, as before.
    mb = re.match(r"\s*([^()]*?[A-Za-z][^()]*?)\s*\(\s*([A-Za-z][^()]*?)\s*\)\s*$", name)
    if mb:
        sur, given = norm(mb.group(1)), norm(mb.group(2))

        def fits(p):
            g = persons[p]["given_name"] or ""
            return (norm(persons[p]["family_name"] or persons[p]["name"].split()[-1]) == sur
                    and given in (norm(g), norm(g.split()[0] if g.split() else "")))
        for ros in (roster, roster_sp):
            cand = [p for p in ros.get((sid, ch), []) if p in persons and fits(p)]
            if len(cand) > 1:
                seated = [p for p in cand if seated_in(p, sid, ch)]
                if len(seated) == 1:
                    return seated[0], "roster"
                cand = [p for p in cand if seated_in(p, sid, ch) is not False]
            if len(cand) == 1:
                return cand[0], "roster"
            if len(cand) > 1:
                break
        return None, None
    m = re.match(r"\s*([A-Za-z])\.\s*(\S.*?)\s*$", name)          # "C. Wilson"
    # MA Senate: "Barrett, Michael J.", "Creem, Cynthia Stone" (surname, then a given name written out). Read before the
    # TN form below, which would take "Barrett, Michael" for the surname of "J." and match no one. With no middle name
    # ("Collins, Nick") it reads as the UT form does; with one, it linked no person here before. Only the given name's
    # initial is checked, as for UT.
    mc = None if m else re.match(r"\s*([^,]+?)\s*,\s*([A-Za-z][A-Za-z'\-]+)(?:\s+[^,]*)?\s*$", name)
    if m:
        sur, ini = norm(m.group(2)), norm(m.group(1))
    elif mc:
        sur, ini = norm(mc.group(1)), norm(mc.group(2))[:1]
    else:
        m = (re.match(r"\s*(\S.*?)\s+([A-Za-z])\.?\s*$", name)       # TN: "White M." / "Sexton J"
             or re.match(r"\s*([^,]+?)\s*,\s*([A-Za-z])[^,]*$", name)          # UT: "Acton, C.K." / "Adams, J. Stuart"
             or re.match(r"\s*([^,]+?)\s*(?:,\s*([A-Za-z]+)\.?)?\s*$", name))  # "Wilson" / "Wilson, C."
        if not m:
            return None, None
        sur, ini = norm(m.group(1)), norm(m.group(2) or "")
    for ros in (roster, roster_sp):
        cand = [p for p in ros.get((sid, ch), []) if p in persons and norm(persons[p]["family_name"] or persons[p]["name"].split()[-1]) == sur
                and (not ini or norm(persons[p]["given_name"] or persons[p]["name"]).startswith(ini))]
        if len(cand) > 1:
            # Open States links a few votes to a namesake in the other chamber (TN 113: Senate "White" ->
            # Rep. Mark White), which puts both namesakes in the roster. A membership in this chamber settles it.
            seated = [p for p in cand if seated_in(p, sid, ch)]
            if len(seated) == 1:
                return seated[0], "roster"
            cand = [p for p in cand if seated_in(p, sid, ch) is not False]
        if len(cand) == 1:
            return cand[0], "roster"
        if len(cand) > 1:
            break
    # full-name form ("Jane Doe"); a middle initial either side is left out (ND: "Paul J. Thomas" for Open States'
    # "Paul Thomas"), and the name must still be one roster member's alone
    no_initials = lambda n: norm(" ".join(w for w in (n or "").split() if not re.fullmatch(r"[A-Za-z]\.?", w)))
    cand = [p for p in roster.get((sid, ch), []) if p in persons and norm(persons[p]["name"]) == norm(name)]
    if not cand:
        cand = [p for p in roster.get((sid, ch), []) if p in persons and no_initials(persons[p]["name"]) == no_initials(name)]
    return (cand[0], "full_name") if len(cand) == 1 else (None, None)


# ---------------- LegiScan people bridge (read-only) ----------------
PHOTO = re.compile(r"(?:memberphoto/|[?&]m=)(\d+)")
ls_photo, ls_name = {}, collections.defaultdict(set)
for f in _door.files(a.legiscan_root, ST, "*", "*", "people", "*.json"):
    try:
        p = json.load(open(f))["person"]
    except Exception:
        continue
    img = (p.get("bio") or {}).get("social", {}).get("image", "")
    m = PHOTO.search(img or "")
    if m:
        ls_photo[m.group(1)] = p["people_id"]
    for fn in {p.get("first_name"), p.get("nickname")} - {None, ""}:
        ls_name[(norm(p["last_name"]), norm(fn), "S" if p.get("role") == "Sen" else "H")].add(p["people_id"])


# How a person's people_id was found, written per person to .openstates.json (ADR 0009 section 5, Task ID-4):
#   photo    a real LegiScan id, matched by the legislature's member photo number (the only trusted kind)
#   name     a real LegiScan id, matched by first + last name and chamber (a lead, not a link)
#   unknown  a real LegiScan id bridged by an older run that did not record how, and that this run cannot
#            reproduce from the LegiScan people files it can see (a lead)
#   made_up  our own number (9000001+): no LegiScan id at all
# A research tool or loader must refuse every kind but "photo". The database refuses the made-up ranges
# outright (CA_0480).
TRUSTED_HOW = {"photo"}


def bridge_lookup(p, ch):
    """(LegiScan people_id, 'photo' | 'name') from the local LegiScan people files, or (None, None)."""
    m = PHOTO.search(p["image"] or "")
    lsid = ls_photo.get(m.group(1)) if m else None
    if lsid:
        return lsid, "photo"
    c = ls_name.get((norm(p["family_name"]), norm(p["given_name"]), "S" if ch == "S" else "H"), set())
    return (next(iter(c)), "name") if len(c) == 1 else (None, None)


def people_id_for(pid, ch):
    """(people_id, how it was found): see TRUSTED_HOW above."""
    key = f"person:{pid}"
    p = persons[pid]
    if key in REG.get("people", {}):
        got = REG["people"][key]
        # the LegiScan root can hold folders this script wrote (CO-9001xx sits in datasets/), so a "bridged" id
        # can itself be one of ours: the number decides
        if key not in REG.get("people_bridged", {}) or got >= START["people"]:
            return got, "made_up"
        how = REG.get("people_bridged_by", {}).get(key)
        if not how:
            # bridged by a run before 2026-12-05, which kept no method: re-derive it, and say so when we cannot
            lsid, h = bridge_lookup(p, ch)
            how = h if lsid == got else "unknown"
        return got, how
    lsid, how = bridge_lookup(p, ch)
    if lsid:
        REG.setdefault("people", {})[key] = lsid
        if lsid >= START["people"] and "people" in TOP:
            TOP["people"] = max(TOP["people"], lsid)
        REG.setdefault("people_bridged", {})[key] = lsid
        REG.setdefault("people_bridged_by", {})[key] = how
        return lsid, (how if lsid < START["people"] else "made_up")
    return rid("people", key), "made_up"




def person_json(pid, sess, ch_hint):
    p = persons[pid]
    st_ = seat(pid, sess) or (ch_hint, None, "")
    ch, lab = st_[0], st_[1]
    dist = ""
    if lab:
        dist = (f"{'SD' if ch == 'S' else 'HD'}-{int(lab):03d}" if lab.isdigit() else f"{'SD' if ch == 'S' else 'HD'}-{lab}")
    party, party_id = "", "0"  # no Stage 5 tool reads a party, so none is written
    first = p["given_name"] or (p["name"].split()[0] if p["name"] else "")
    last = p["family_name"] or (p["name"].split()[-1] if p["name"] else "")
    people_id, how = people_id_for(pid, ch)
    return {"people_id": people_id, "person_hash": "", "party_id": party_id, "state_id": 0, "party": party,
            "role_id": 2 if ch == "S" else 1, "role": "Sen" if ch == "S" else "Rep", "name": p["name"],
            "first_name": first, "middle_name": "", "last_name": last, "suffix": "", "nickname": "",
            "district": dist, "ftm_eid": 0, "votesmart_id": 0, "opensecrets_id": "", "knowwho_pid": 0,
            "ballotpedia": "", "bioguide_id": "", "committee_sponsor": 0, "committee_id": 0, "state_federal": 0,
            "bio": {"social": {"image": p["image"] or ""}},
            "_openstates": {"person_id": pid, "image": p["image"] or "", "email": p.get("email") or "",
                            "people_id_found_by": how}}


def name_only_json(name, ch, key):
    parts = (name or "").replace(",", " ").split()
    return {"people_id": rid("people", key), "person_hash": "", "party_id": "0", "state_id": 0, "party": "",
            "role_id": 2 if ch == "S" else 1, "role": "Sen" if ch == "S" else "Rep", "name": name,
            "first_name": "", "middle_name": "", "last_name": parts[0] if parts else name, "suffix": "", "nickname": "",
            "district": "", "ftm_eid": 0, "votesmart_id": 0, "opensecrets_id": "", "knowwho_pid": 0, "ballotpedia": "",
            "bioguide_id": "", "committee_sponsor": 0, "committee_id": 0, "state_federal": 0,
            "_openstates": {"person_id": None, "name_only": True, "people_id_found_by": "made_up",
                            "override_key": key[len("name:"):]}}   # the name_overrides.json key that would name this voter


# ---------------- mapping helpers ----------------
BTYPE = {"bill": "B", "resolution": "R", "concurrent resolution": "CR", "joint resolution": "JR",
         "constitutional amendment": "CA", "memorial": "M", "joint memorial": "JM", "concurrent memorial": "CM",
         "proclamation": "P", "appointment": "A"}
VOPT = {"yes": (1, "Yea"), "no": (2, "Nay"), "absent": (4, "Absent"), "excused": (4, "Absent")}


def text_type(note):
    n = (note or "").lower()
    if "session law" in n or "chapter" in n:
        return "Chaptered"
    if "passed legislature" in n or "enrolled" in n:
        return "Enrolled"
    if "engrossed" in n:
        return "Engrossed"
    if "amend" in n:
        return "Amended"
    if "substitute" in n:
        return "Comm Sub"
    return "Introduced"


COMMITTEE_MOTION = re.compile(r"^[^:]*COMMITTEE[^:]*:", re.I)
TRANK = {"Introduced": 0, "Comm Sub": 1, "Amended": 2, "Engrossed": 3, "Enrolled": 4, "Chaptered": 5}


PASS_TXT = re.compile(r"^(third reading,? (and final passage,? )?passed|final passage|passed|adopted)", re.I)
LAW_TXT = re.compile(r"^(governor signed|filed with secretary of state|chapter \d+|effective date)", re.I)


def status_of(actions, btype):
    """LegiScan status: 1 introduced, 2 engrossed (passed one chamber), 3 enrolled (passed both),
    4 passed/law (or a one-chamber resolution adopted), 5 vetoed, 6 failed."""
    st, dt, passed_ch = 1, None, set()
    for ac in sorted(actions, key=lambda r: (r["date"] or "", int(r["order"] or 0))):
        cls = set(pgarr(ac["classification"]))
        d = (ac["date"] or "")[:10]
        txt = (ac["description"] or "").strip()
        if "passage" in cls or PASS_TXT.match(txt):
            passed_ch.add(chamber_of(ac["organization_id"]) or ac["organization_id"])
            new = 4 if btype == "R" else (3 if len(passed_ch) >= 2 else 2)
            if new > st and st < 4:
                st, dt = new, d
        if cls & {"executive-signature", "became-law", "veto-override-passage"} or LAW_TXT.match(txt):
            st, dt = 4, d
        elif "executive-veto" in cls and st != 4:
            st, dt = 5, d
        elif cls & {"failure", "withdrawal"} and st < 4:
            st, dt = 6, d
    return st, dt


# LegiScan zero-pads some states' bill numbers (TN "HB0001"); Open States does not ("HB 1").
# Pad to match, so bill files and bill_number keys line up with LegiScan copies of the same session.
PAD = {"TN": 4}


def bnum(ident):
    n = re.sub(r"\s+", "", ident)
    if re.fullmatch(r"(?:[A-Z]\.)+\d+", n):
        n = n.replace(".", "")  # Utah to 2024: "H.B. 346", "S.J.R. 2"
    if ST in PAD:
        n = re.sub(r"^([A-Z]+)(\d+)$", lambda m: m.group(1) + m.group(2).zfill(PAD[ST]), n)
    if ST == "CO":
        # Colorado's dump writes the year to 2025A ("HB 19-1177", "SB 18-032") and not from 2025B ("HB 1097", "SB 4"). The
        # number is LegiScan's form, the session gives the year: HB1177, SB032, SB004 (a Senate number has three digits, a
        # House number four, as the legislature prints them: SB26-004, HB26-1097)
        n = re.sub(r"^([HS][A-Z]*?)(?:\d{2}B?-)?(\d+)$", lambda m: m.group(1) + m.group(2).zfill(4 if m.group(1)[0] == "H" else 3), n)
    return n


# ---------------- labels for the database loader (task 5.b) ----------------
# The database never links a vote by name (ADR 0010 § 5). For roll calls read from the legislature's own site, the
# loader (scripts/bill-history/legislature-import.ts) takes each printed label's person from this file, and accepts
# only some kinds of link (override, dump_link, roster with a membership seating the person in that chamber that
# session), and only when no other label of the session and chamber gives the same person (shared_person).
def sha256_of(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest() if os.path.exists(path) else None


def name_overrides_state_sha256(path, st):
    """The fingerprint of ONE state's entries of name_overrides.json (keys "<ST>:…"; notes and other states left out):
    sha256 of the JSON array of [key, value] pairs sorted by key, compact, UTF-8. The importer computes the same value
    (legislatureHistory.ts nameOverridesStateSha256) and checks a routes or labels file on it alone, so an entry added
    for another state no longer stales this state's files (fu6: one MS entry staled 19 routes files). None if missing."""
    if not os.path.exists(path):
        return None
    pairs = sorted([k, v] for k, v in json.load(open(path, encoding="utf-8")).items() if k.startswith(st + ":"))
    return hashlib.sha256(json.dumps(pairs, separators=(",", ":"), ensure_ascii=False).encode("utf-8")).hexdigest()


def choose_person(sid, pid, name, ch, vote=False, stats=None):
    """The person convert.py puts on one row: a member vote (vote=True), or a sponsorship or committee vote, given the
    person Open States tied it to (pid, or None), the printed name and the chamber. Returns (person id or None, how
    name_overrides.json chose it: "label", "person" or None). The one place these rules live: the dataset folders
    and --override-routes both read it. Counts into `stats` (and PERSON_SWAPPED) only when `stats` is given."""
    count = stats is not None
    stats = stats if count else collections.Counter()
    how = None
    dump_pid = pid
    if pid and vote and seated_in(pid, sid, ch) is False:
        # a roll-call link to someone seated in the other chamber is wrong (TN 113); match by name instead
        stats["voter_link_other_chamber_redone"] += 1
        pid = None
    if not pid:
        pid, kind = resolve_kind(sid, ch, name)
        how = "label" if kind == "override" else None
        if not pid and not vote:
            # A sponsor row or a committee vote carries the BILL's chamber, not the member's (Utah: a Senate
            # floor sponsor of a House bill; a senator on a joint committee). Look in the other chambers, and
            # take the person only when exactly one fits across all of them.
            other = collections.defaultdict(set)
            for c in ("H", "A", "S"):
                if c != ch:
                    p_, k_ = resolve_kind(sid, c, name)
                    if p_:
                        other[p_].add(k_)
            if len(other) == 1:
                pid, kinds = next(iter(other.items()))
                how = "label" if "override" in kinds else None
                stats["name_resolved_in_other_chamber"] += 1
        if pid:
            stats["name_only_resolved"] += 1
    # A person entry moves the rows the dump ties to a person (or a label entry names). A row with no person id that the
    # roster linked by NAME to that person is swapped in the dataset folders too, but `how` stays None, so
    # --override-routes does not list it: the database never links by name (ADR 0010 § 5). Follow-ups run 2 (B6): an
    # entry for an older Open States record of a member (MI, MO) would otherwise have routed such rows.
    by_name = how is None and pid is not None and pid != dump_pid
    swapped = person_override(sid, pid, ("vote" if vote else "sponsor or committee vote") if count else None, name)
    if swapped != pid:
        stats["person_override_applied"] += 1
        pid, how = swapped, (None if by_name else "person")
    return pid, how


def is_committee(eid):
    """A committee's vote: it says nothing about the member's chamber (a joint committee seats both). TN files committee
    votes under the chamber, with the committee named before a colon in the motion ("HOUSE JUDICIARY COMMITTEE: ...")."""
    org = orgs.get(events[eid]["organization_id"], {})
    return (org.get("classification") == "committee" or bool(COMMITTEE_MOTION.match(events[eid]["motion_text"] or ""))
            or event_committee_link(eid))


if a.override_routes:
    # Task ID-8 step 6. The Open States importer (scripts/bill-history/openstates-import.ts) loads the dump's rows by the
    # person Open States tied each to, and skips a row with none. This lists, by Open States row id, every dump row
    # whose person name_overrides.json decides here, so the importer keeps it under that person with the same rules
    # (choose_person): a label entry for a voter or sponsor with no person id (or a voter seated in the other chamber),
    # a person entry for one tied to the wrong person. Rows the other rules (roster, bridge, ...) move are NOT listed:
    # the database never links by name (ADR 0010 § 5). A roll call the legislature's record replaces is read as the
    # dump has it (the importer loads it). South Dakota bills whose sponsors convert.py takes from the bill's text:
    # the dump's sponsor rows are read with their own name and the bill's chamber.
    for eid, (e, vs, pv) in DUMP_EVENTS.items():
        if eid not in events:
            events[eid], vsrc[eid], pvotes[eid] = e, vs, pv
    out = {"votes": {}, "sponsorships": {}}
    n = collections.Counter()
    # A dump vote with no person id that the legislature's member list links (official_list_person). Held back until
    # every row is read: a person two labels of the session give is refused, and a name_overrides.json entry wins.
    by_list = []                                  # (vote id, session identifier, chamber, label, person, rule)
    list_people = collections.defaultdict(set)    # (session identifier, person) -> labels that gave them
    no_id_sessions = set()
    for eid in DUMP_EVENTS:
        sid, ch = events[eid]["legislative_session_id"], event_chamber(eid)
        if want and sessions[sid]["identifier"] not in want:
            continue
        vote = not is_committee(eid)
        for v in pvotes[eid]:
            pid, how = choose_person(sid, v["voter_id"], v["voter_name"], ch, vote)
            if how and pid != v["voter_id"]:
                out["votes"][v["id"]] = {"session": sessions[sid]["identifier"], "from": v["voter_id"], "to": pid, "by": how}
                n[("votes", how)] += 1
            if not v["voter_id"]:
                no_id_sessions.add(sid)
                # Utah: a committee vote is filed under the bill's chamber, not the committee's: the whole list is read
                got = official_list_person(sid, None if RULES.get("committee_whole_list") and not vote else ch, v["voter_name"])
                if got:
                    ident = sessions[sid]["identifier"]
                    by_list.append((v["id"], ident, ch, v["voter_name"], got[0], got[1], got[3] if len(got) > 3 else None))
                    list_people[(ident, got[0])].add(got[2])
    disagree, agree = collections.Counter(), 0
    for vid, ident, ch, label, pid, rule, person_by in by_list:
        if len(list_people[(ident, pid)]) > 1:
            n[("votes", "official_list refused: two labels give one person")] += 1
            continue
        if vid in out["votes"]:
            if out["votes"][vid]["to"] != pid:
                disagree[(ident, ch, label, out["votes"][vid]["to"], pid)] += 1
            else:
                agree += 1
            continue
        out["votes"][vid] = {"session": ident, "from": None, "to": pid, "by": "official_list", "rule": rule,
                             **({"person_by": person_by} if person_by else {})}
        n[("votes", "official_list")] += 1
    if by_list:
        print(f"  official list agrees with name_overrides.json on {agree} vote(s), disagrees on {sum(disagree.values())}", flush=True)
    for (ident, ch, label, hand, listed), c in sorted(disagree.items()):
        print(f"  official list disagrees with name_overrides.json: {ident} {ch} {label}: entry {hand}, list {listed} ({c} votes; the entry is kept)", flush=True)
    if RULES.get("sd_official_members") or RULES.get("ca_official_members") or RULES.get("member_list_votes"):
        for sid in sorted(no_id_sessions, key=lambda x: sessions[x]["identifier"]):
            if (member_list_rows(sid) if RULES.get("member_list_votes") else official_rows(sid)) is None:
                ident = sessions[sid]["identifier"]
                print(f"  no member list on disk for {ST} {ident} ({OFFICIAL_LIST_MISSING.get(ident)}): its votes with no person id stay unlinked", flush=True)
        # Control (ADR 0010 § 5): Open States' own link of the same label in other sessions. A difference is printed for a
        # person to read, never refused: "Nelson" is Stace Nelson in 2017-2019 and Kameron or Lauren Nelson later.
        own = collections.defaultdict(lambda: collections.defaultdict(set))   # label -> person -> sessions
        for eid in DUMP_EVENTS:
            for v in pvotes[eid]:
                if v["voter_id"]:
                    own[v["voter_name"]][v["voter_id"]].add(sessions[events[eid]["legislative_session_id"]]["identifier"])
        shown = set()
        for vid, ident, ch, label, pid, rule, _ in by_list:
            if out["votes"].get(vid, {}).get("by") != "official_list" or (ident, label) in shown:
                continue
            shown.add((ident, label))
            others = {p: ss - {ident} for p, ss in own.get(label, {}).items() if ss - {ident}}
            if others and set(others) != {pid}:
                pname = lambda p: persons.get(p, {}).get("name", p)
                print(f"  {ident} {label} -> {pname(pid)}; Open States links this label elsewhere to: "
                      + ", ".join(f"{pname(p)} ({', '.join(sorted(ss))})" for p, ss in sorted(others.items()) if p != pid), flush=True)
    used_lists = {r["session"] for r in out["votes"].values() if r["by"] == "official_list"}
    for bid, b in bills.items():
        sid = b["legislative_session_id"]
        num = bnum(b["identifier"])
        body = chamber_of(b["from_organization_id"]) or (num[:1] if num[:1] in "HSA" else "")
        for sp in by_bill[bid]["billsponsorship"]:
            if sp["entity_type"] != "person":
                continue
            pid, how = choose_person(sid, sp["person_id"], sp["name"], body)
            if how and pid != sp["person_id"]:
                out["sponsorships"][sp["id"]] = {"session": sessions[sid]["identifier"], "from": sp["person_id"], "to": pid, "by": how}
                n[("sponsorships", how)] += 1
    # South Dakota: the lead sponsor of each bill, from the record (sd_lead_row). Only where the dump has several
    # primary sponsors: the importer names a lead itself when there is one. The supplement files are named by sha256.
    leads, used_records = {}, set()
    if RULES.get("sd_sponsors_from_text"):
        for bid, b in bills.items():
            sid = b["legislative_session_id"]
            if want and sessions[sid]["identifier"] not in want:
                continue
            people = [r for r in by_bill[bid]["billsponsorship"] if r["entity_type"] == "person"]
            if sum(1 for r in people if r["primary"] == "t") < 2:
                continue
            row, why = sd_lead_row(bid)
            if row is None:
                n[("leads", f"none: {why}")] += 1
                continue
            ident = sessions[sid]["identifier"]
            leads[row["id"]] = {"session": ident, "bill": b["identifier"]}
            used_records.add(ident)
            n[("leads", "record")] += 1
    # North Dakota: the lead from the Legislative Branch's API file (nd_lead_row), where the dump names no single primary.
    if RULES.get("nd_leads_from_api"):
        for bid, b in bills.items():
            sid = b["legislative_session_id"]
            ident = sessions[sid]["identifier"]
            if want and ident not in want:
                continue
            people = [r for r in by_bill[bid]["billsponsorship"] if r["entity_type"] == "person"]
            if not people or sum(1 for r in people if r["primary"] == "t") == 1:
                continue
            row, why = nd_lead_row(bid, ident)
            if row is None:
                if why != "no API file":
                    n[("leads", f"none: {why}")] += 1
                continue
            leads[row["id"]] = {"session": ident, "bill": b["identifier"]}
            ND_API_FILE[ident] = nd_api_bills(ident)[:2]
            n[("leads", "api")] += 1
    # Michigan: the lead from the LegiScan dataset on disk (mi_lead_row), where the dump marks no primary person.
    if RULES.get("mi_leads_from_legiscan"):
        for bid, b in bills.items():
            sid = b["legislative_session_id"]
            ident = sessions[sid]["identifier"]
            if want and ident not in want:
                continue
            people = [r for r in by_bill[bid]["billsponsorship"] if r["entity_type"] == "person"]
            if not people or any(r["primary"] == "t" for r in people):
                continue
            row, why = mi_lead_row(bid, ident)
            if row is None:
                if why != "no dataset":
                    n[("leads", f"none: {why}")] += 1
                continue
            leads[row["id"]] = {"session": ident, "bill": b["identifier"]}
            n[("leads", "legiscan_disk")] += 1
    record_files = {i: {"path": SD_SP_FILE[i], "sha256": sha256_of(SD_SP_FILE[i])} for i in sorted(used_records)}
    record_files.update({i: {"path": p, "url": u, "sha256": sha256_of(p)} for i, (u, p) in sorted(ND_API_FILE.items())})
    record_files.update({i: {"path": d[0], "sha256": sha256_of(d[0]), "bills_sha256": d[1]}
                         for i, d in sorted(MI_DS.items()) if d and any(l["session"] == i for l in leads.values())})
    counts = {f"{k} by {h}": c for (k, h), c in sorted(n.items())}
    json.dump({"state": ST, "extract": os.path.relpath(X, WORK), "extract_meta": {"dump": meta.get("dump"), "extracted_at": meta.get("extracted_at")},
               "name_overrides_sha256": sha256_of(OVR_PATH), "name_overrides_state_sha256": name_overrides_state_sha256(OVR_PATH, ST),
               "sessions": sorted(want) or None,
               "written_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
               # one list a session (South Dakota), or one a chamber (Colorado's one list stands for both: a list of one)
               "official_lists": {i: ({"url": OFFICIAL_LIST_FILES[i][0], "path": OFFICIAL_LIST_FILES[i][1], "sha256": sha256_of(OFFICIAL_LIST_FILES[i][1])}
                                      if isinstance(OFFICIAL_LIST_FILES[i], tuple) else
                                      [{"url": u, "path": f, "sha256": sha256_of(f)} for u, f in OFFICIAL_LIST_FILES[i]])
                                  for i in sorted(used_lists)},
               "counts": counts, **out,
               **({"leads": leads, "record_files": record_files} if leads else {})}, open(a.override_routes, "w"), indent=1, ensure_ascii=False)
    print(f"--override-routes: {a.override_routes}: " + (", ".join(f"{k} {v}" for k, v in counts.items()) or "no row moved"), flush=True)
    sys.exit(0)


if a.labels_only:
    written = 0
    for f in sorted(glob.glob(os.path.join(WORK, "supplements", ST, "*.json"))):
        if f.endswith(".labels.json"):
            continue
        sp = json.load(open(f))
        if sp.get("state", "").upper() != ST or sp.get("session") not in sess_by_ident:
            continue
        sid = sess_by_ident[sp["session"]]
        if want and sp["session"] not in want:
            continue
        uses = collections.Counter()
        for ident, rcs in sp.get("bills", {}).items():
            for rc in rcs:
                for k, names in rc["groups"].items():
                    for name in names:
                        uses[(rc["chamber"], name)] += 1
        rows_out = []
        for (ch, name), nvotes in sorted(uses.items()):
            pid, kind = resolve_kind(sid, ch, name)
            if person_override(sid, pid, name=name) != pid:
                pid, kind = person_override(sid, pid, "label", name), "override"
            rpid, _ = roster_kind(sid, ch, name)
            seated = seated_in(pid, sid, ch) if pid in persons else None
            seated_by = "open_states" if seated else None
            if not seated and official_seat(pid, sid, ch, name):
                seated, seated_by = True, "official_list"
            rows_out.append({"chamber": ch, "label": name, "person_id": pid,
                             "person_name": persons[pid]["name"] if pid in persons else None,
                             "kind": kind, "seated": seated, "seated_by": seated_by,
                             "roster_agrees": (rpid == pid) if pid else None, "roster_person_id": rpid,
                             "override_key": f"{ST}:{sp['session']}:{ch}:{name}", "votes": nvotes})
        by_person = collections.defaultdict(list)
        for r in rows_out:
            if r["person_id"]:
                by_person[(r["chamber"], r["person_id"])].append(r["label"])
        for r in rows_out:
            others = [l for l in by_person.get((r["chamber"], r["person_id"]), []) if l != r["label"]]
            r["shared_person"] = others
        out = f[:-len(".json")] + ".labels.json"
        json.dump({"state": ST, "session": sp["session"],
                   "supplement_sha256": sha256_of(f), "name_overrides_sha256": sha256_of(OVR_PATH),
                   "name_overrides_state_sha256": name_overrides_state_sha256(OVR_PATH, ST),
                   "extract": os.path.relpath(X, WORK), "extract_meta": meta,
                   "written_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                   "kinds": dict(collections.Counter(str(r["kind"]) for r in rows_out)),
                   "labels": rows_out}, open(out, "w"), indent=1, ensure_ascii=False)
        written += 1
        print(f"{out}: {len(rows_out)} labels, kinds " + ", ".join(f"{k} {v}" for k, v in sorted(collections.Counter(str(r['kind']) for r in rows_out).items()))
              + f"; shared person {sum(1 for r in rows_out if r['shared_person'])}"
              + (f"; seated by the legislature's member list {sum(1 for r in rows_out if r['seated_by'] == 'official_list')}"
                 if RULES.get("sd_official_members") else ""), flush=True)
        if RULES.get("sd_official_members") and sp["session"] in OFFICIAL_LIST_MISSING:
            print(f"  no member list on disk for {ST} {sp['session']} ({OFFICIAL_LIST_MISSING[sp['session']]}): labels seated by Open States alone", flush=True)
    print(f"--labels-only: {written} labels file(s) written; no dataset folder or registry written", flush=True)
    sys.exit(0)


# ---------------- build ----------------
now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
by_sess = collections.defaultdict(list)
for bid, b in bills.items():
    by_sess[b["legislative_session_id"]].append(bid)
ev_by_bill = collections.defaultdict(list)
for eid, e in events.items():
    ev_by_bill[e["bill_id"]].append(eid)

for sid, bids in sorted(by_sess.items(), key=lambda kv: sessions[kv[0]]["identifier"]):
    sess = sessions[sid]
    ident = sess["identifier"]
    lsid = rid("session", f"{ST}:{ident}")
    # WA identifiers are years ("2025-2026"); TN's are numbers ("114", "111S1"), so fall back to the
    # years in the name ("114th Regular Session (2025-2026)", "... (August 2019)"), then the dates
    # (TN 106 has empty start and end dates).
    yrs = (re.findall(r"\d{4}", ident) or re.findall(r"\b(?:19|20)\d{2}\b", sess["name"] or "")
           or [d[:4] for d in (sess["start_date"], sess["end_date"]) if d])
    y0, y1 = int(yrs[0]), int(yrs[-1])
    special = 1 if ("special" in (sess["classification"] or "") or "special" in sess["name"].lower()) else 0
    sname = sess["name"]
    sess_obj = {"session_id": lsid, "state_id": 0, "year_start": y0, "year_end": y1, "prefile": 0, "sine_die": 0,
                "prior": 0, "special": special, "session_tag": "Special Session" if special else "Regular Session",
                "session_title": sname, "session_name": sname}
    root = os.path.join(a.out, f"{ST}-{lsid}")
    if os.path.exists(root):
        shutil.rmtree(root)
    base = os.path.join(root, ST, re.sub(r"[^\w-]+", "_", sname).strip("_"))
    for d in ("bill", "vote", "people"):
        os.makedirs(os.path.join(base, d))
    people_out, name_only, stats = {}, collections.Counter(), collections.Counter()
    vch = collections.defaultdict(collections.Counter)  # people_id -> chamber counts from roll calls

    def person_for(pid, name, ch, vote=False):
        pid, _ = choose_person(sid, pid, name, ch, vote, stats)
        if pid and pid in persons:
            pj = person_json(pid, sess, ch)
        else:
            name_only[f"{CH_NAME.get(ch, ch)}: {name}"] += 1
            pj = name_only_json(name, ch, f"name:{ST}:{ident}:{ch}:{name}")
        people_out.setdefault(pj["people_id"], pj)
        return pj

    for bid in bids:
        b = bills[bid]
        ex = by_bill[bid]
        num = bnum(b["identifier"])
        if RULES.get("https"):
            for r in ex["billsource"]:
                r["url"] = re.sub(r"^http://", "https://", r["url"])
        if RULES.get("md_bill_page"):
            for r in ex["billsource"]:
                r["url"] = re.sub(r"^https://mgaleg\.maryland\.gov/webmga/frmMain\.aspx\?id=([HS][BJ])(\d+)&stab=\d+&pid=billpage&tab=subject\d+&ys=(20\d{2})rs$",
                                  lambda g: f"https://mgaleg.maryland.gov/mgawebsite/Legislation/Details/{g.group(1).lower()}{int(g.group(2)):04d}?ys={g.group(3)}RS",
                                  r["url"], flags=re.I)
        if RULES.get("nd_links"):
            for r in ex["billsource"]:
                r["url"] = nd_link(r["url"], b["legislative_session_id"])
        if RULES.get("nv_links"):
            for r in ex["billsource"]:
                if re.match(r"^https?://www\.leg\.state\.nv\.us/Session/\d{2}(?:st|nd|rd|th)20\d{2}/Reports/", r["url"]):
                    if bid in NV_PAGE:
                        r["url"] = NV_PAGE[bid]
                    else:
                        DUPES[b["legislative_session_id"]]["nv_bill_page_not_rewritten"] += 1
        if RULES.get("or_links"):
            for r in ex["billsource"]:
                r["url"] = or_link(r["url"])
        if RULES.get("hi_links"):
            for r in ex["billsource"]:
                r["url"] = hi_link(r["url"])
        if RULES.get("me_links"):
            kept = []
            for r in ex["billsource"]:
                u = me_bill_page(r["url"], b["identifier"], sessions[b["legislative_session_id"]]["identifier"])
                if u is None:
                    DUPES[b["legislative_session_id"]]["me_bill_page_disallowed"] += 1
                elif not any(k["url"] == u for k in kept):
                    kept.append({**r, "url": u})
            ex["billsource"] = kept
        if RULES.get("ks_bill_page"):
            for r in ex["billsource"]:
                r["url"] = ks_bill_page(r["url"], sessions[b["legislative_session_id"]]["identifier"])
            # the API's bill_status and the bill page are one bill page now: keep it once
            seen_src = set()
            ex["billsource"] = [r for r in ex["billsource"] if not (r["url"] in seen_src or seen_src.add(r["url"]))]
        bill_id = rid("bill", bid)
        body = chamber_of(b["from_organization_id"]) or (num[:1] if num[:1] in "HSA" else "")
        cls = pgarr(b["classification"])
        btype = next((BTYPE[c] for c in cls if c in BTYPE), (cls[0][:1].upper() if cls else "B"))
        st_, st_date = status_of(ex["billaction"], btype)
        src = [r["url"] for r in ex["billsource"]]
        sponsors = []
        sp_rows = sorted(ex["billsponsorship"], key=lambda r: 0 if r["primary"] == "t" else 1)
        if bid in SD_SP and "refused" in SD_SP[bid]:
            # South Dakota: the fetch refused this bill's sponsors (its text names someone it cannot tie to one sponsor
            # of the record). The dump's people are not cited instead: their page is a script shell and they are all
            # marked primary. A committee sponsor row is kept.
            stats["sd_sponsor_rows_dropped_sponsors_refused"] += sum(1 for r in sp_rows if r["entity_type"] == "person")
            sp_rows = [r for r in sp_rows if r["entity_type"] == "organization"]
        elif bid in SD_SP:
            # South Dakota: the record's sponsors the introduced text names, cited on that text (see SRC_RULES)
            spn = SD_SP[bid]
            src = [spn["text"]]
            dump_people = [r for r in ex["billsponsorship"] if r["entity_type"] == "person"]
            stats["dump_sponsor_rows_replaced_by_the_record"] += len(sp_rows)
            sp_rows = [r for r in sp_rows if r["entity_type"] == "organization"]
            on = sorted((m for m in spn["members"] if m["on_text"]), key=lambda m: 0 if m["type"] == "P" else 1)
            stats["sd_sponsors_not_named_on_the_text"] += sum(1 for m in spn["members"] if not m["on_text"])
            for i, m in enumerate(on, 1):
                # the dump's row for this sponsor, printed as the dump prints it ("Kolbeck" for "Kolbeck (Jack)"): used
                # only when exactly one row is that member; otherwise the label links it, as any other name does
                rows_ = [r for r in dump_people if sd_same_member(r["name"] or "", m)]
                row = rows_[0] if len(rows_) == 1 else None
                pj = person_for(row["person_id"] if row else None, m["label"], m["chamber"])
                sponsors.append(dict(pj, sponsor_type_id=1 if m["type"] == "P" else 2, sponsor_order=i, committee_sponsor=0, committee_id=0))
                stats["sd_sponsors_named_on_the_text"] += 1
        for i, sp in enumerate(sp_rows, len(sponsors) + 1):
            if sp["entity_type"] == "organization":
                sponsors.append({"people_id": 0, "name": sp["name"], "first_name": "", "last_name": "",
                                 "sponsor_type_id": 1 if sp["primary"] == "t" else 2, "sponsor_order": i,
                                 "committee_sponsor": 1, "committee_id": 0, "role": "", "district": "", "party": ""})
                continue
            pj = person_for(sp["person_id"], sp["name"], body)
            sponsors.append(dict(pj, sponsor_type_id=1 if sp["primary"] == "t" else 2, sponsor_order=i,
                                 committee_sponsor=0, committee_id=0))
        texts = []
        for v in ex["billversion"]:
            ls = links[v["id"]]
            pdf = [l["url"] for l in ls if "pdf" in (l["media_type"] or "")]
            other = [l for l in ls if "pdf" not in (l["media_type"] or "")]
            main = pdf[0] if pdf else (other[0]["url"] if other else "")
            if RULES.get("oh_text_v2"):
                # Ohio, 2026-11-16: .../solarapi/v1/general_assembly_132/bills/hb228/RH/01?format=pdf is dead (404);
                # the same PDF is .../api/v2/general_assembly_132/legislation/hb228/01_RH/pdf/. Other forms are kept.
                main = re.sub(r"^https?://search-prod\.lis\.state\.oh\.us/solarapi/v1/general_assembly_(\d{3})/(?:bills|resolutions)/([a-z]+\d+)/([A-Z]+)/(\d+)\?format=pdf$",
                              r"https://search-prod.lis.state.oh.us/api/v2/general_assembly_\1/legislation/\2/\4_\3/pdf/", main)
            if RULES.get("https_texts"):
                main = re.sub(r"^http://", "https://", main)
            if RULES.get("ks_texts"):
                main = ks_text(main)
            if RULES.get("or_links"):
                main = or_link(main)
            if RULES.get("hi_links"):
                main = hi_link(main)
            if RULES.get("nd_links"):
                main = nd_link(main, b["legislative_session_id"])
            if RULES.get("co_texts"):
                main = re.sub(r"^https?://leg\.colorado\.gov/sites/default/files/", "https://content.leg.colorado.gov/sites/default/files/", main)
                if re.match(r"^https?://leg\.colorado\.gov/bill_files/\d+/download$", main):
                    DUPES[b["legislative_session_id"]]["co_text_robots_disallowed"] += 1
            if not main:
                continue
            t = text_type(v["note"])
            texts.append({"doc_id": rid("doc", v["id"]), "date": (v["date"] or "")[:10], "type": t, "type_id": 0,
                          "mime": "application/pdf" if pdf else (other[0]["media_type"] or ""), "mime_id": 0,
                          "url": main, "state_link": main, "text_size": 0, "text_hash": "",
                          "alt_bill_text": 1 if (pdf and other) else 0,
                          "alt_mime": other[0]["media_type"] if (pdf and other) else "", "alt_mime_id": 0,
                          "alt_state_link": other[0]["url"] if (pdf and other) else "", "alt_text_size": 0,
                          "alt_text_hash": "", "_os_note": v["note"]})
        texts.sort(key=lambda t: (TRANK.get(t["type"], 0), t["date"]))
        history = [{"date": (r["date"] or "")[:10], "action": r["description"], "chamber": chamber_of(r["organization_id"]) or "",
                    "chamber_id": 0, "importance": 1 if pgarr(r["classification"]) else 0}
                   for r in sorted(ex["billaction"], key=lambda r: (r["date"] or "", int(r["order"] or 0)))]
        bvotes = []
        for eid in sorted(ev_by_bill[bid], key=lambda e: (events[e]["start_date"] or "", int(events[e]["order"] or 0))):
            e = events[eid]
            ch = event_chamber(eid)
            org = orgs.get(e["organization_id"], {})
            committee = is_committee(eid)
            rc_id = rid("roll_call", eid)
            mv, tally = [], collections.Counter()
            for v in pvotes[eid]:
                # a committee vote says nothing about the member's chamber (a joint committee seats both)
                pj = person_for(v["voter_id"], v["voter_name"], ch, vote=not committee)
                if not committee:
                    vch[pj["people_id"]][ch] += 1
                vid, vt = VOPT.get(v["option"], (3, "NV"))
                tally[vid] += 1
                mv.append({"people_id": pj["people_id"], "vote_id": vid, "vote_text": vt})
            c = counts[eid]
            yea = tally[1] if mv else c.get("yes", 0)
            nay = tally[2] if mv else c.get("no", 0)
            nv = tally[3] if mv else sum(v for k, v in c.items() if k not in ("yes", "no", "absent", "excused"))
            ab = tally[4] if mv else c.get("absent", 0) + c.get("excused", 0)
            desc = (f"{CH_NAME.get(ch, '')} Committee {org.get('name', '')}: " if committee and org.get("classification") == "committee"
                    else f"{CH_NAME.get(ch, '')} Committee: " if committee else f"{CH_NAME.get(ch, '')} ") + (e["motion_text"] or "")
            sd_why = None
            if FLOOR_FROM_RECORD and not str(eid).startswith("supplement:"):
                # South Dakota: not read from the record, so neither its chamber nor whether it was a committee's is known.
                # Mississippi: its member list is misread from the PDF.
                sd_why = "the bill's record was read and this is not a floor vote on the bill" if bid in CHECKED_BILLS else "the bill's record was not read"
                stats[f"{NP}dump_rollcalls_not_placed"] += 1
                desc = f"{CH_NAME.get(ch, '')} Committee or not placed ({sd_why}): {e['motion_text'] or ''}"
            rc = {"roll_call_id": rc_id, "bill_id": bill_id, "date": (e["start_date"] or "")[:10], "desc": desc.strip(),
                  "yea": yea, "nay": nay, "nv": nv, "absent": ab, "total": yea + nay + nv + ab,
                  "passed": 1 if e["result"] == "pass" else 0, "chamber": ch or "", "chamber_id": 0,
                  "url": (vsrc[eid] or [""])[0], "state_link": (vsrc[eid] or [""])[0], "votes": mv,
                  "_openstates": {"vote_event_id": eid, "counts": c, "committee": committee, **({f"{NP}not_placed": sd_why} if sd_why else {})}}
            if e.get("_supplement") is not None:
                # not from the dump: read from the legislature's own site (see the supplement block above)
                rc["_openstates"]["from_legislature"] = e["_supplement"] or True
                stats["rollcalls_from_legislature"] += 1
            if mv and (c.get("yes") is not None) and (c.get("yes") != yea or c.get("no") != nay):
                stats["rollcalls_count_mismatch"] += 1
            json.dump({"roll_call": rc}, open(os.path.join(base, "vote", f"{rc_id}.json"), "w"), ensure_ascii=False)
            bvotes.append({k: rc[k] for k in ("roll_call_id", "date", "desc", "yea", "nay", "nv", "absent", "total",
                                              "passed", "chamber", "chamber_id", "url", "state_link")})
            stats["rollcalls"] += 1
            stats["committee_rollcalls"] += committee
            stats["member_votes"] += len(mv)
        abstract = next((r["abstract"] for r in ex["billabstract"]), None)
        bill = {"bill_id": bill_id, "change_hash": "", "session_id": lsid, "session": sess_obj,
                "url": f"https://open.pluralpolicy.com/{ST.lower()}/bills/{ident}/{num}/",
                "state_link": src[0] if src else "", "completed": 1 if st_ in (4, 5, 6) else 0,
                "status": st_, "status_date": st_date or "", "progress": [], "state": ST, "state_id": 0,
                "bill_number": num, "bill_type": btype,
                "bill_type_id": 0, "body": body, "body_id": 0, "current_body": body, "current_body_id": 0,
                "title": b["title"], "description": abstract or b["title"], "pending_committee_id": 0,
                "committee": [], "referrals": [], "history": history, "sponsors": sponsors, "sasts": [],
                "subjects": [{"subject_id": 0, "subject_name": s} for s in pgarr(b["subject"])],
                "texts": texts, "votes": bvotes, "amendments": [], "supplements": [], "calendar": [],
                "_openstates": {"bill_id": bid, "sources": src}}
        json.dump({"bill": bill}, open(os.path.join(base, "bill", f"{num}.json"), "w"), ensure_ascii=False)
        stats["bills"] += 1
        stats["sponsorships"] += len(sponsors)
        stats["text_docs"] += len(texts)
    for pid_, pj in people_out.items():
        # Open States seat history can be wrong for former members; trust the chamber they voted in.
        if vch[pid_]:
            vc = vch[pid_].most_common(1)[0][0]
            if ("S" if vc == "S" else "H") != ("S" if pj["role"] == "Sen" else "H"):
                pj.update(role="Sen" if vc == "S" else "Rep", role_id=2 if vc == "S" else 1, district="")
                stats["role_fixed_from_votes"] += 1
        json.dump({"person": pj}, open(os.path.join(base, "people", f"{pid_}.json"), "w"), ensure_ascii=False)
    stats["people"] = len(people_out)
    stats["people_with_legiscan_id"] = sum(1 for p in people_out if p < START["people"])
    found_by = {str(k): pj["_openstates"]["people_id_found_by"] for k, pj in sorted(people_out.items())}
    for how in found_by.values():
        stats[f"people_id_found_by_{how}"] += 1
    marker = {"source": "Open States monthly dump (public domain)", "dump": meta["dump"], "extracted_at": meta["extracted_at"],
              "converted_at": now, "state": ST, "openstates_session": ident, "session_id": lsid, "synthetic_ids": True,
              "counts": dict(stats, **DUPES[sid], **({"bills_from_the_legislature_history_only": RECORD_ONLY_BILLS[sid]} if RECORD_ONLY_BILLS[sid] else {})),
              "name_only_voters_unmatched": dict(name_only),
              # one entry per people_id in this folder; only "photo" is a trusted LegiScan link (see TRUSTED_HOW)
              "people_id_found_by": found_by,
              "rollcalls_from_legislature": ({"count": SUPP_SESSIONS[sid]["added"], "bills": sorted(SUPP_SESSIONS[sid]["bills"]),
                                              "source": SUPP_SESSIONS[sid]["source"],
                                              "note": "The dump holds no roll call for these; each was read from the legislature's own page. "
                                                      "Only the bills listed were looked up: every other bill of this session still has no roll call here."}
                                             if sid in SUPP_SESSIONS else None),
              "labels_bridged_from_other_sessions": {f"{CH_NAME.get(c, c)}: {n}": persons[p]["name"] for (s_, c, n), p in sorted(BRIDGED.items()) if s_ == ident},
              # rows a "<ST>:<session>:person:<id>" entry of name_overrides.json moved from one person to another
              "person_overrides_applied": {f"{persons[f_]['name']} ({f_}) -> {persons[t_]['name']} ({t_}), {w_}": n for (s_, f_, t_, w_), n in sorted(PERSON_SWAPPED.items()) if s_ == ident},
              "warnings": ["Not a LegiScan dataset. doc_id values cannot be used with LegiScan getBillText; fetch texts[].state_link.",
                           "people_id below 9000001 are real LegiScan ids (bridged); others are ours. people_id_found_by says how "
                           "each was found: only 'photo' is a trusted link; 'name' and 'unknown' are leads; 'made_up' is no LegiScan id. "
                           "Never store any of these numbers in the database (ADR 0009 section 5).",
                           "Vote mark 'other' is shown as NV; check absent/excused against the state's journal if it matters.",
                           "Committee votes may be missing."]}
    json.dump(marker, open(os.path.join(root, ".openstates.json"), "w"), indent=1, ensure_ascii=False)
    WROTE.append(root)
    print(f"{ST}-{lsid} {ident}: " + ", ".join(f"{k} {v}" for k, v in stats.items())
          + (f"; unmatched name-only voters {sum(name_only.values())}" if name_only else ""), flush=True)

json.dump(REG, open(REG_PATH, "w"), indent=0, sort_keys=True)
if SUPP:
    print("roll calls read from the legislature's own site: " + ", ".join(f"{k} {v}" for k, v in sorted(SUPP.items())), flush=True)
if PERSON_SWAPPED:
    print("Rows moved by a person entry of name_overrides.json:")
    for (sess, f_, t_, w_), n in sorted(PERSON_SWAPPED.items()):
        print(f"  {sess} {persons[f_]['name']!r} -> {persons[t_]['name']!r}: {n} {w_} row(s)")
unused = sorted(k for k in PERSON_OVR if k.startswith(f"{ST}:") and (not want or k.split(":")[1] in want)
                and not any(s == k.split(":")[1] and f_ == k.split(":", 3)[3] for (s, f_, _, _) in PERSON_SWAPPED))
unused += sorted(k for k in PERSON_NAMED_OVR if k.startswith(f"{ST}:") and (not want or k.split(":")[1] in want)
                 and not PERSON_NAMED_USED[k])
if unused:
    print("🔴 person entries of name_overrides.json that moved nothing (a wrong session or id?): " + ", ".join(unused))
if MS_BY_SEAT:
    print("Full names linked by the seat rule (family name fits one seated member; check each by hand):")
    for (sess, ch, printed, os_name), n in sorted(MS_BY_SEAT.items()):
        print(f"  {sess} {ch} {printed!r} -> {os_name!r} ({n} votes)")
if MS_BY_NAME:
    print("Full names linked by the name alone, no membership seating the person in this chamber that session (check each by hand):")
    for (sess, ch, printed, os_name), n in sorted(MS_BY_NAME.items()):
        print(f"  {sess} {ch} {printed!r} -> {os_name!r} ({n} votes)")

# Store what was made, at once: a rebuild may differ, and until 2026-12-29 somebody had to remember it.
if WROTE:
    TOOLS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "legiscan")
    sys.path.insert(0, TOOLS)
    import sessions as _sessions
    ours = os.path.realpath(_sessions.root() / "research/legiscan-cache")
    if os.path.realpath(a.out) == os.path.join(ours, "datasets-openstates") and os.path.realpath(WORK) == os.path.join(ours, "openstates"):
        import subprocess
        sys.stdout.flush()
        if subprocess.run([sys.executable, "-W", "ignore", os.path.join(TOOLS, "sessions.py"), "keep", *WROTE]).returncode:
            sys.exit("🔴 converted, but not everything is stored (named above). The folders stay on this computer.")
    else:
        print(f"{a.out} is not our shared folder of sessions: nothing was stored")
