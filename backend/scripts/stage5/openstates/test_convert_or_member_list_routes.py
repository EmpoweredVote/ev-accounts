"""pytest for convert.py --override-routes in Oregon: a dump vote with no person id, linked through the Legislature's own
member list for the session (ADR 0010 § 5, "A vote with no person id"; Oregon added 2026-12-08, 4x OR follow-ups item 2).

The Open States dump prints most Oregon voters it left without a person id by their full name ("Kate Lieber", "Dick
Anderson", "Sara Gelser Blouin": 2021 Regular Session 21,964 votes). The Legislature's Open Data Service lists each
session's members (Legislators?$filter=SessionKey eq '2021R1': FirstName, LastName, Chamber, DistrictNumber), the list
the evidence reader (src/lib/stateRollCallEvidence.ts) already reads, kept by the fetch in supplements/OR/raw/ under the
sha256 of its address. A vote links, `by: "official_list"`, `rule: "full_name"`, only when:
  1. the label is exactly one row's "FirstName LastName" (letters only, case and accents ignored), in the roll call's
     chamber (the whole list for a roll call filed under the whole legislature: 2017, 2018, joint committees);
  2. that row's names and district fit exactly one Open States person;
  3. no other label gives the same person in the session;
  4. a name_overrides.json entry for the row wins.
A code label ("Rep Leif", "Sen Winters") fits no row's full name and links no one. A made-up extract; nothing outside a
temporary folder is read or written."""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from test_convert_member_list_routes import base_rows, run, to  # noqa: E402

OR_URL = "https://api.oregonlegislature.gov/odata/ODataService.svc/Legislators?$filter=SessionKey%20eq%20'2021R1'&$format=json"
PEOPLE = {  # key: (given, family, [(org, district)])
    "lieber": ("Kate", "Lieber", [("senate", "14")]),
    "anderson": ("Dick", "Anderson", [("senate", "5")]),
    "gelser": ("Sara", "Gelser Blouin", [("senate", "8")]),
    "reynolds": ("Lisa", "Reynolds", [("house", "36")]),
    "wright": ("Boomer", "Wright", [("house", "9")]),
    "tw1": ("Tawna", "Sanchez", [("house", "43")]),
    "tw2": ("Tawna", "Sanchez", [("house", "43")]),   # a second Open States record for the same member
    "ken": ("Ken", "Helm", [("house", "34")]),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}
ROWS = [("Kate", "Lieber", "S", "14"), ("Dick", "Anderson", "S", "5"), ("Sara", "Gelser Blouin", "S", "8"),
        ("Lisa", "Reynolds", "H", "36"), ("Boomer", "Wright", "H", "9"), ("Tawna", "Sanchez", "H", "43"), ("Ken", "Helm", "H", "34")]

# (vote id, label, event, person id Open States gave): "vs" a Senate vote, "vh" a House vote, "vl" one under the legislature
VOTES = [("pv1", "Kate Lieber", "vs", None), ("pv2", "Sara Gelser Blouin", "vs", None), ("pv3", "Lisa Reynolds", "vs", None),
         ("pv4", "Lisa Reynolds", "vh", None), ("pv5", "Tawna Sanchez", "vh", None), ("pv6", "Rep Wright", "vh", None),
         ("pv7", "Dick Anderson", "vl", None), ("pv8", "Ken Helm", "vh", None), ("pv9", "Kate Lieber", "vs", P["lieber"]),
         ("pv10", "KATE  LIEBER", "vs", None)]


def or_list(rows, key="2021R1"):
    return json.dumps({"odata.metadata": "x", "value": [
        {"SessionKey": key, "LegislatorCode": f"{'Sen' if c == 'S' else 'Rep'} {l}", "FirstName": f, "LastName": l, "Chamber": c,
         "DistrictNumber": d, "Party": "never read"} for f, l, c, d in rows]})


def orun(tmp, rows=None, people=None, votes=None, overrides=None, lists=True):
    people = people or PEOPLE
    data = base_rows(people, {k: f"ocd-person/{k}" for k in people}, "2021 Regular Session", "2021 Regular Session", votes or VOTES, "2021-03-05")
    for e in data["voteevent"]:   # base_rows files "vs" under the Senate and every other event under the House
        if e["id"] == "vl":
            e["organization_id"] = "leg"
    return run(tmp, "or", data, {OR_URL: or_list(rows or ROWS)} if lists else {}, overrides)


def test_or_a_full_name_one_row_carries_in_the_chamber_links_the_vote(tmp_path):
    r, j = orun(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["pv1"] == {"session": "2021 Regular Session", "from": None, "to": P["lieber"], "by": "official_list", "rule": "full_name"}
    assert to(j, "pv2") == (P["gelser"], "official_list", "full_name")          # a family name of two words
    assert to(j, "pv10") == (P["lieber"], "official_list", "full_name")         # case and spacing ignored


def test_or_only_the_roll_calls_chamber_is_read_unless_it_is_filed_under_the_legislature(tmp_path):
    _, j = orun(str(tmp_path))
    assert to(j, "pv3") is None                                                  # a House member on a Senate vote
    assert to(j, "pv4") == (P["reynolds"], "official_list", "full_name")
    assert to(j, "pv7") == (P["anderson"], "official_list", "full_name")        # filed under the whole legislature


def test_or_a_code_label_and_two_open_states_records_link_no_one(tmp_path):
    _, j = orun(str(tmp_path))
    assert to(j, "pv6") is None                                                  # "Rep Wright": a code, not a full name
    assert to(j, "pv5") is None                                                  # two Open States records for Tawna Sanchez


def test_or_a_district_or_name_the_open_states_person_does_not_carry_links_no_one(tmp_path):
    rows = [r if r[1] != "Helm" else ("Ken", "Helm", "H", "35") for r in ROWS]
    _, j = orun(str(tmp_path), rows=rows)
    assert to(j, "pv8") is None                                                  # list district 35, Open States 34
    people = {**PEOPLE, "ken": ("Kenneth", "Helm", [("house", "34")])}
    _, j = orun(str(tmp_path / "n"), people=people)
    assert to(j, "pv8") is None                                                  # Open States "Kenneth": another given name


def test_or_a_vote_with_a_person_id_is_left_alone_and_an_entry_wins(tmp_path):
    r, j = orun(str(tmp_path), overrides={"OR:2021 Regular Session:S:Kate Lieber": P["anderson"]})
    assert r.returncode == 0, r.stdout + r.stderr
    assert "pv9" not in j["votes"]
    assert to(j, "pv1") == (P["anderson"], "label", None)
    assert "official list disagrees with name_overrides.json: 2021 Regular Session S Kate Lieber" in r.stdout


def test_or_without_the_list_nothing_is_linked_and_the_run_says_so(tmp_path):
    # the control: the fixture's votes carry no person id, so every link above comes from the list
    r, j = orun(str(tmp_path), lists=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert not any(v["by"] == "official_list" for v in j["votes"].values())
    assert "no member list on disk for OR 2021 Regular Session" in r.stdout


def test_or_a_list_of_another_session_stops_the_run(tmp_path):
    data = base_rows(PEOPLE, P, "2021 Regular Session", "2021 Regular Session", VOTES, "2021-03-05")
    r, _ = run(str(tmp_path), "or", data, {OR_URL: or_list(ROWS, key="2023R1")})
    assert r.returncode != 0 and "not the member list of OR 2021R1" in (r.stdout + r.stderr)


def test_or_the_routes_file_records_the_list_by_its_bytes(tmp_path):
    _, j = orun(str(tmp_path))
    got = j["official_lists"]["2021 Regular Session"]
    assert len(got) == 1 and got[0]["url"] == OR_URL
