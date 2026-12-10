"""pytest for convert.py --override-routes: a dump vote with no person id, linked through the legislature's own member
list (ADR 0010 § 5, "A vote with no person id", amended 2026-12-07).

Open States' South Dakota votes of 2018-2020 mostly carry a printed label ("Karr") and no person id. The legislature's
member list for the session (sdlegislature.gov/api/SessionMembers/Session/<id>, kept by the fetch in supplements/SD/raw/)
prints each member's label (UniqueName), name, chamber and district. A vote links, `by: "official_list"`, only when:
  1. exactly one list row prints the label, in the roll call's chamber when known (whole list when not); or, when no
     row prints it and the label reads "Surname (First)", exactly one row has that last and first name;
  2. that row's first and last name fit exactly one Open States person, with a district Open States gives them;
  3. no other label of the session links to the same person by this rule;
  4. a name_overrides.json entry for the row wins.
A made-up extract; nothing outside a temporary folder is read or written."""
import copy, hashlib, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONVERT = os.path.join(HERE, "convert.py")
sys.path.insert(0, HERE)
from test_convert_person_override import COLS  # noqa: E402  the extract's columns, one copy

J = "ocd-jurisdiction/country:us/state:sd/government"
URL = {"2019": "https://sdlegislature.gov/api/SessionMembers/Session/36", "2023": "https://sdlegislature.gov/api/SessionMembers/Session/68"}
PEOPLE = {  # key: (given, family, [(org, district)])
    "karr": ("Chris", "Karr", [("house", "11")]),
    "ernie": ("Ernie", "Otten", [("senate", "6")]),
    "herman": ("Herman", "Otten", [("house", "6")]),
    "vj": ("V.J.", "Smith", [("senate", "7")]),
    "ahlers1": ("Dan", "Ahlers", [("house", "25")]),
    "ahlers2": ("Dan", "Ahlers", [("senate", "25")]),       # a second Open States record for the same member
    "beal": ("Ann", "Beal", [("house", "12")]),
    "reed": ("Tim", "Reed", [("senate", "7")]),
    "stace": ("Stace", "Nelson", [("senate", "19")]),
    "kameron": ("Kameron", "Nelson", [("house", "10")]),
    "dean": ("Dean", "Wink", [("house", "29")]),
    "les": ("Les", "Heinemann", [("house", "8")]),
    "lake": ("John", "Lake", [("house", "23"), ("senate", "23")]),
    "linked": ("Sue", "Linked", [("house", "3")]),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}


def lrow(sid, t, unique, first, last, district):
    return {"SessionId": sid, "MemberType": t, "UniqueName": unique, "FirstName": first, "LastName": last, "District": district, "InactiveDate": None}


LIST_2019 = [lrow(36, "H", "Karr", "Chris", "Karr", "11"), lrow(36, "S", "Otten", "Ernie", "Otten", "06"),
             lrow(36, "H", "Otten (Herman)", "Herman", "Otten", "06"), lrow(36, "S", "Smith (V. J.)", "V. J.", "Smith", "07"),
             lrow(36, "H", "Ahlers", "Dan", "Ahlers", "25"), lrow(36, "H", "Beal", "Ann", "Beal", "13"),
             lrow(36, "S", "Reed", "Tim", "Reed", "07"), lrow(36, "S", "Nelson", "Stace", "Nelson", "19"),
             lrow(36, "H", "Wink", "Dean", "Wink", "29"), lrow(36, "H", "Heinemann", "Leslie", "Heinemann", "08"),
             lrow(36, "H", "Lake", "John", "Lake", "23"), lrow(36, "S", "Lake", "John", "Lake", "23"),
             lrow(36, "H", "Linked", "Sue", "Linked", "03")]

# (vote id, label, event, person id Open States gave). House floor "vh", Senate floor "vs", a joint committee "vj" (no
# chamber), and 2023's House floor "v23" where Open States itself links "Nelson" to Kameron.
VOTES = [("pv1", "Karr", "vh", None), ("pv2", "Otten (Ernie)", "vs", None), ("pv3", "Smith (VJ)", "vs", None),
         ("pv4", "Ahlers", "vh", None), ("pv5", "Beal", "vh", None), ("pv6", "Reed", "vh", None),
         ("pv7", "Nelson", "vj", None), ("pv8", "Wink", "vh", None), ("pv9", "Wink (Dean)", "vh", None),
         ("pv10", "Heinemann", "vh", None), ("pv11", "Lake", "vj", None), ("pv12", "Lake", "vh", None),
         ("pv13", "Linked", "vh", P["linked"]), ("pv14", "Nelson", "v23", P["kameron"]), ("pv15", "Nobody", "vh", None)]


def rows():
    posts, members = [], []
    for k, (given, family, seats) in PEOPLE.items():
        for i, (org, d) in enumerate(seats):
            posts.append(dict(id=f"{org}{d}", label=d, organization_id=org))
            members.append(dict(id=f"m-{k}-{i}", start_date="2017-01-10", end_date=None, organization_id=org, person_id=P[k], post_id=f"{org}{d}"))
    posts = list({p["id"]: p for p in posts}.values())
    ev = lambda i, org, sess, d: dict(id=i, identifier="", motion_text="Do Pass", motion_classification="{passage}", start_date=d, result="pass",
                                      bill_id=f"hb-{sess}", legislative_session_id=f"s{sess}", organization_id=org, order="1")
    return {
        "legislativesession": [dict(id="s2019", identifier="2019", name="2019 Regular Session", start_date="2019-01-08", end_date="2019-03-29"),
                               dict(id="s2023", identifier="2023", name="2023 Regular Session", start_date="2023-01-10", end_date="2023-03-27")],
        "organization": [dict(id="leg", name="Legislature", classification="legislature"),
                         dict(id="house", name="House", classification="lower", parent_id="leg"),
                         dict(id="senate", name="Senate", classification="upper", parent_id="leg"),
                         dict(id="joint", name="Joint Committee on Appropriations", classification="committee", parent_id="leg")],
        "post": posts,
        "person": [dict(id=P[k], name=f"{g} {f}", family_name=f, given_name=g) for k, (g, f, _) in PEOPLE.items()],
        "membership": members,
        "bill": [dict(id=f"hb-{s}", identifier="HB 1", title="t", classification="{bill}", from_organization_id="house", legislative_session_id=f"s{s}")
                 for s in ("2019", "2023")],
        "billaction": [dict(id=f"a-{s}", description="Introduced", date=f"{s}-01-13", classification="{introduction}", order="1", bill_id=f"hb-{s}",
                            organization_id="house") for s in ("2019", "2023")],
        "voteevent": [ev("vh", "house", "2019", "2019-02-01"), ev("vs", "senate", "2019", "2019-02-10"), ev("vj", "joint", "2019", "2019-02-05"),
                      ev("v23", "house", "2023", "2023-02-01")],
        "votesource": [],
        "personvote": [dict(id=i, option="yes", voter_name=lab, vote_event_id=e, voter_id=pid) for i, lab, e, pid in VOTES],
        "votecount": [dict(id=f"c-{e}", option="yes", value=str(sum(1 for v in VOTES if v[2] == e)), vote_event_id=e) for e in ("vh", "vs", "vj", "v23")],
    }


def run(tmp, official=None, overrides=None, tamper=None):
    """Write the extract, the work folder and the 2019 list; run --override-routes. Returns (process, routes json or None)."""
    work = os.path.join(tmp, "work")
    x = os.path.join(work, "extracts", "2026-11", "sd")
    os.makedirs(x)
    data = rows()
    if tamper:
        tamper(data)
    for t, cols in COLS.items():
        cs = cols.split(",")
        with open(os.path.join(x, t + ".tsv"), "w") as f:
            f.write("\t".join(cs) + "\n")
            for r in data.get(t, []):
                r = {"jurisdiction_id": J, "extras": "{}", **r}
                f.write("\t".join(r.get(c) if r.get(c) is not None else "\\N" for c in cs) + "\n")
    json.dump({"dump": "test", "month": "2026-11", "state": "sd", "jurisdiction": J, "extracted_at": "2026-11-15T00:00:00+00:00"},
              open(os.path.join(x, "extract.json"), "w"))
    json.dump({"_note": "test", **(overrides or {})}, open(os.path.join(work, "name_overrides.json"), "w"))
    raw = os.path.join(work, "supplements", "SD", "raw")
    os.makedirs(raw)
    lst = LIST_2019 if official is None else official
    if lst is not False:
        with open(os.path.join(raw, hashlib.sha256(URL["2019"].encode()).hexdigest()[:24]), "w") as f:
            json.dump(lst, f)
    out = os.path.join(tmp, "routes.json")
    os.makedirs(os.path.join(tmp, "legiscan"), exist_ok=True)
    r = subprocess.run([sys.executable, "-I", CONVERT, x, "--work", work, "--legiscan-root", os.path.join(tmp, "legiscan"), "--override-routes", out],
                       capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1"})
    return r, (json.load(open(out)) if os.path.exists(out) else None)


def to(j, vid):
    v = j["votes"].get(vid)
    return v and (v["to"], v["by"], v.get("rule"))


def test_one_row_printing_the_label_links_the_vote(tmp_path):
    r, j = run(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["pv1"] == {"session": "2019", "from": None, "to": P["karr"], "by": "official_list", "rule": "label"}


def test_surname_and_first_name_find_the_row_the_list_prints_without_it(tmp_path):
    r, j = run(str(tmp_path))
    assert to(j, "pv2") == (P["ernie"], "official_list", "first_name")   # list "Otten"; Herman is "Otten (Herman)"
    assert to(j, "pv3") == (P["vj"], "official_list", "first_name")      # "VJ" = "V. J." = "V.J.", letters only


def test_two_open_states_records_for_one_member_link_no_one(tmp_path):
    _, j = run(str(tmp_path))
    assert to(j, "pv4") is None


def test_a_district_open_states_does_not_give_links_no_one(tmp_path):
    _, j = run(str(tmp_path))
    assert to(j, "pv5") is None


def test_a_row_in_the_other_chamber_links_no_one(tmp_path):
    _, j = run(str(tmp_path))
    assert to(j, "pv6") is None   # "Reed" is a Senate row; the vote is the House's


def test_a_roll_call_with_no_chamber_reads_the_whole_list(tmp_path):
    _, j = run(str(tmp_path))
    assert to(j, "pv7") == (P["stace"], "official_list", "label")
    assert to(j, "pv11") is None                                        # "Lake" twice on the whole list
    assert to(j, "pv12") == (P["lake"], "official_list", "label")       # once in the House


def test_two_labels_giving_one_person_link_neither(tmp_path):
    _, j = run(str(tmp_path))
    assert to(j, "pv8") is None and to(j, "pv9") is None


def test_a_hand_checked_entry_wins_and_a_disagreement_is_printed(tmp_path):
    r, j = run(str(tmp_path), overrides={"SD:2019:H:Heinemann": P["les"], "SD:2019:H:Karr": P["beal"], "SD:2019:S:Otten (Ernie)": P["ernie"]})
    assert r.returncode == 0, r.stdout + r.stderr
    assert to(j, "pv10") == (P["les"], "label", None)   # list "Leslie": the rule alone would not link him
    assert to(j, "pv1") == (P["beal"], "label", None)
    assert "official list disagrees with name_overrides.json: 2019 H Karr" in r.stdout
    assert to(j, "pv2") == (P["ernie"], "label", None)
    assert "official list agrees with name_overrides.json on 1 vote(s), disagrees on 1" in r.stdout


def test_a_vote_with_a_person_id_and_an_unknown_label_are_left_alone(tmp_path):
    _, j = run(str(tmp_path))
    assert "pv13" not in j["votes"] and "pv14" not in j["votes"] and "pv15" not in j["votes"]


def test_the_routes_file_records_each_list_by_its_bytes(tmp_path):
    _, j = run(str(tmp_path))
    got = j["official_lists"]["2019"]
    p = os.path.join(str(tmp_path), "work", "supplements", "SD", "raw", hashlib.sha256(URL["2019"].encode()).hexdigest()[:24])
    assert got == {"url": URL["2019"], "path": p, "sha256": hashlib.sha256(open(p, "rb").read()).hexdigest()}
    assert j["counts"]["votes by official_list"] == 5


def test_open_states_own_link_of_the_label_elsewhere_is_printed_when_it_differs(tmp_path):
    r, _ = run(str(tmp_path))
    assert "2019 Nelson -> Stace Nelson; Open States links this label elsewhere to: Kameron Nelson (2023)" in r.stdout


def test_without_the_list_nothing_is_linked_and_the_run_says_so(tmp_path):
    # the control: the fixture's votes carry no person id, so every link above comes from the list
    r, j = run(str(tmp_path), official=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert not any(v["by"] == "official_list" for v in j["votes"].values())
    assert f"no member list on disk for SD 2019 ({URL['2019']})" in r.stdout


def test_a_list_row_with_another_label_tampered_in_links_no_one(tmp_path):
    # one change: the list prints "Karr" on a second House row (another person). The label is no longer one row.
    _, j = run(str(tmp_path), official=LIST_2019 + [lrow(36, "H", "Karr", "Pat", "Karr", "14")])
    assert to(j, "pv1") is None
    assert to(j, "pv2") == (P["ernie"], "official_list", "first_name")   # nothing else moved
