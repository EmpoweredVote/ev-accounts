"""pytest for convert.py --labels-only in South Dakota: a label's "seated" from the legislature's own member list.

Open States puts many South Dakota House members of 2021-2024 in the Senate, or in no chamber at all, for those
sessions (Chris Karr: Senate 2017-2025; the legislature's member lists for 2021-2024 hold him in the House, district 11).
The database loader accepts a dump_link or roster label only when "seated" is true (acceptLabel), so all their votes
were refused. The legislature's member list for the session (sdlegislature.gov/api/SessionMembers/Session/<id>, kept by
the fetch in supplements/SD/raw/) seats such a person when ONE row of it, in the label's chamber, prints the label
(UniqueName) and the person's first name, last name and a district Open States gives them. A made-up extract; nothing
outside a temporary folder is read or written."""
import ast, hashlib, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONVERT = os.path.join(HERE, "convert.py")
EVIDENCE_TS = os.path.join(HERE, "..", "..", "..", "src", "lib", "stateRollCallEvidence.ts")
sys.path.insert(0, HERE)
from test_convert_person_override import COLS  # noqa: E402  the extract's columns, one copy

J = "ocd-jurisdiction/country:us/state:sd/government"
P = {k: f"ocd-person/{k}" for k in ("karr", "wink", "herman", "kent", "jamie", "tim", "ann", "olson")}
LIST_URL = "https://sdlegislature.gov/api/SessionMembers/Session/44"
H_LABELS = {"Karr": "karr", "Wink": "wink", "Peterson": "kent", "Smith": "jamie", "Reed": "tim", "Beal": "ann", "Olson": "olson"}
S_LABELS = {"Otten (Herman)": "herman"}


def m(i, who, org, post, start, end=None):
    return dict(id=f"m{i}", start_date=start, end_date=end, organization_id=org, person_id=P[who], post_id=post)


ROWS = {
    "legislativesession": [dict(id="s21", identifier="2021", name="2021 Regular Session", start_date="2021-01-12", end_date="2021-03-29")],
    "organization": [dict(id="leg", name="Legislature", classification="legislature"),
                     dict(id="house", name="House", classification="lower", parent_id="leg"),
                     dict(id="senate", name="Senate", classification="upper", parent_id="leg")],
    "post": [dict(id=f"{o}{d}", label=d, organization_id=o) for o, d in
             [("senate", "11"), ("senate", "29"), ("house", "6"), ("senate", "5"), ("senate", "15"), ("senate", "7"), ("house", "12"), ("senate", "30")]],
    "person": [dict(id=P["karr"], name="Chris Karr", family_name="Karr", given_name="Chris"),
               dict(id=P["wink"], name="Dean Wink", family_name="Wink", given_name="Dean"),
               dict(id=P["herman"], name="Herman Otten", family_name="Otten", given_name="Herman"),
               dict(id=P["kent"], name="Kent Peterson", family_name="Peterson", given_name="Kent"),
               dict(id=P["jamie"], name="Jamie Smith", family_name="Smith", given_name="Jamie"),
               dict(id=P["tim"], name="Tim Reed", family_name="Reed", given_name="Tim"),
               dict(id=P["ann"], name="Ann Beal", family_name="Beal", given_name="Ann"),
               dict(id=P["olson"], name="Ryan Olson", family_name="Olson", given_name="Ryan")],
    # Open States' own faults, as in the 2026-11 dump: the wrong chamber, or no seat overlapping 2021
    "membership": [m(1, "karr", "senate", "senate11", "2017-01-10", "2025-01-13"),
                   m(2, "wink", "senate", "senate29", "2023-01-10", "2025-01-13"),
                   m(3, "herman", "house", "house6", "2025-01-14", "2025-02-03"),
                   m(4, "kent", "senate", "senate5", "2017-01-10"),
                   m(5, "jamie", "senate", "senate15", "2017-01-10", "2023-01-09"),
                   m(6, "tim", "senate", "senate7", "2017-01-10"),
                   m(7, "ann", "house", "house12", "2021-01-12"),
                   m(8, "olson", "senate", "senate30", "2017-01-10")],
    "bill": [dict(id="hb1", identifier="HB 1", title="t", classification="{bill}", from_organization_id="house", legislative_session_id="s21")],
    "billaction": [dict(id="a1", description="Introduced", date="2021-01-13", classification="{introduction}", order="1", bill_id="hb1", organization_id="house")],
    # the dump's copies of the two record roll calls link every voter (they only teach which person a label is)
    "voteevent": [dict(id="vh", identifier="", motion_text="Do Pass", motion_classification="{passage}", start_date="2021-02-01", result="pass",
                       bill_id="hb1", legislative_session_id="s21", organization_id="house", order="1"),
                  dict(id="vs", identifier="", motion_text="Do Pass", motion_classification="{passage}", start_date="2021-02-10", result="pass",
                       bill_id="hb1", legislative_session_id="s21", organization_id="senate", order="2")],
    "votesource": [dict(id="vsh", url="https://sdlegislature.gov/Session/Vote/1", vote_event_id="vh"),
                   dict(id="vss", url="https://sdlegislature.gov/Session/Vote/2", vote_event_id="vs")],
    "personvote": [dict(id=f"pv{i}", option="yes", voter_name=lab, vote_event_id=ev, voter_id=P[who])
                   for i, (lab, who, ev) in enumerate([(k, v, "vh") for k, v in H_LABELS.items()] + [(k, v, "vs") for k, v in S_LABELS.items()])],
    "votecount": [dict(id="c1", option="yes", value=str(len(H_LABELS)), vote_event_id="vh"),
                  dict(id="c2", option="yes", value=str(len(S_LABELS)), vote_event_id="vs")],
}


def row(t, unique, first, last, district):
    return {"SessionId": 44, "MemberType": t, "UniqueName": unique, "FirstName": first, "LastName": last, "District": district, "InactiveDate": None}


# The legislature's list. Kent Peterson's label is Sue's; Jamie Smith's district is not the one Open States gives; Tim
# Reed's row prints another label; Ryan Olson's row is in the Senate: none of the four may be seated in the House by it.
OFFICIAL = [row("H", "Karr", "Chris", "Karr", "11"), row("H", "Wink", "Dean", "Wink", "29"), row("S", "Otten (Herman)", "Herman", "Otten", "06"),
            row("H", "Peterson", "Sue", "Peterson", "05"), row("H", "Smith", "Jamie", "Smith", "16"), row("H", "Reed (Tim)", "Tim", "Reed", "07"),
            row("H", "Beal", "Ann", "Beal", "12"), row("S", "Olson", "Ryan", "Olson", "30")]


def write_work(tmp, official):
    work = os.path.join(tmp, "work")
    x = os.path.join(work, "extracts", "2026-11", "sd")
    os.makedirs(x)
    for t, cols in COLS.items():
        cs = cols.split(",")
        with open(os.path.join(x, t + ".tsv"), "w") as f:
            f.write("\t".join(cs) + "\n")
            for r in ROWS.get(t, []):
                r = {"jurisdiction_id": J, "extras": "{}", **r}
                f.write("\t".join(r.get(c) if r.get(c) is not None else "\\N" for c in cs) + "\n")
    json.dump({"dump": "test", "month": "2026-11", "state": "sd", "jurisdiction": J, "extracted_at": "2026-11-15T00:00:00+00:00"},
              open(os.path.join(x, "extract.json"), "w"))
    json.dump({"_note": "test"}, open(os.path.join(work, "name_overrides.json"), "w"))
    sup = os.path.join(work, "supplements", "SD")
    os.makedirs(os.path.join(sup, "raw"))
    rc = lambda n, ch, labels, d: {"url": f"https://sdlegislature.gov/Session/Vote/{n}", "date": d, "motion": "Do Pass", "question": "Do Pass",
                                   "chamber": ch, "yea": len(labels), "nay": 0, "absent": 0, "passed": 1, "groups": {"Yea": sorted(labels)}}
    json.dump({"state": "SD", "session": "2021", "source": "test", "fetched_at": "2026-12-07T00:00:00Z",
               "bills": {"HB1": [rc(1, "H", H_LABELS, "2021-02-01"), rc(2, "S", S_LABELS, "2021-02-10")]},
               "checked": {"HB1": {"vote_list": "https://sdlegislature.gov/api/Bills/ActionLog/1", "floor": 2, "read": 2}},
               "refused": {}, "sponsors": {}}, open(os.path.join(sup, "2021.json"), "w"))
    if official is not None:
        with open(os.path.join(sup, "raw", hashlib.sha256(LIST_URL.encode()).hexdigest()[:24]), "w") as f:
            json.dump(official, f)
    return work, x, sup


def labels(tmp, official=OFFICIAL):
    work, x, sup = write_work(str(tmp), official)
    os.makedirs(os.path.join(str(tmp), "legiscan"))
    r = subprocess.run([sys.executable, "-I", CONVERT, x, "--work", work, "--labels-only", "--legiscan-root", os.path.join(str(tmp), "legiscan")],
                       capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1"})
    assert r.returncode == 0, r.stdout + r.stderr
    got = json.load(open(os.path.join(sup, "2021.labels.json")))
    return {(l["chamber"], l["label"]): l for l in got["labels"]}, r.stdout


def who(rows, ch, label):
    l = rows[(ch, label)]
    assert l["person_id"] == P[(H_LABELS if ch == "H" else S_LABELS)[label]], l  # the label is linked to the fixture's person
    return l["seated"], l.get("seated_by")


def test_the_official_list_seats_a_member_open_states_puts_in_the_other_chamber(tmp_path):
    rows, _ = labels(tmp_path)
    assert who(rows, "H", "Karr") == (True, "official_list")


def test_the_official_list_seats_a_member_open_states_seats_nowhere(tmp_path):
    rows, _ = labels(tmp_path)
    assert who(rows, "H", "Wink") == (True, "official_list")
    assert who(rows, "S", "Otten (Herman)") == (True, "official_list")  # "06" on the list, "6" in Open States


def test_a_member_open_states_seats_keeps_its_seat(tmp_path):
    rows, _ = labels(tmp_path)
    assert who(rows, "H", "Beal") == (True, "open_states")


def test_another_first_name_on_the_row_seats_no_one(tmp_path):
    rows, _ = labels(tmp_path)
    assert who(rows, "H", "Peterson") == (False, None)


def test_another_district_on_the_row_seats_no_one(tmp_path):
    rows, _ = labels(tmp_path)
    assert who(rows, "H", "Smith") == (False, None)


def test_a_row_printing_another_label_seats_no_one(tmp_path):
    rows, _ = labels(tmp_path)
    assert who(rows, "H", "Reed") == (False, None)


def test_a_row_in_the_other_chamber_seats_no_one(tmp_path):
    rows, _ = labels(tmp_path)
    assert who(rows, "H", "Olson") == (False, None)


def test_two_rows_fitting_the_person_seat_no_one(tmp_path):
    rows, _ = labels(tmp_path, OFFICIAL + [row("H", "Karr", "Chris", "Karr", "11")])
    assert who(rows, "H", "Karr") == (False, None)


def test_without_the_list_nothing_changes_and_the_run_says_so(tmp_path):
    # the control: the fixture reproduces Open States' fault, so the tests above do not pass on their own
    rows, out = labels(tmp_path, None)
    assert who(rows, "H", "Karr") == (False, None)
    assert who(rows, "H", "Wink") == (None, None)
    assert who(rows, "H", "Beal") == (True, "open_states")
    assert f"no member list on disk for SD 2021 ({LIST_URL})" in out


def test_convert_knows_the_same_sd_session_ids_as_the_fetch():
    # the member list is found by the legislature's session id; convert.py keeps its own copy of the fetch's map
    ts = open(EVIDENCE_TS).read()
    body = re.search(r"export const SD_SESSIONS[^=]*=\s*\{(.*?)\};", ts, re.S).group(1)
    want = {name: int(i) for i, name in re.findall(r"(\d+):\s*'([^']+)'", body)}
    src = open(CONVERT).read()
    got = ast.literal_eval(re.search(r"^SD_SESSION_IDS = (\{.*?\})", src, re.S | re.M).group(1))
    assert want and got == want
