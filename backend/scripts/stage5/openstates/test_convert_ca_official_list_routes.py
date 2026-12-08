"""pytest for convert.py --override-routes in California: a dump vote with no person id, linked through the Legislature's
own member list for the session (ADR 0010 § 5, "A vote with no person id"; California added in bill-history 4.x CA,
2026-12-08).

Open States' California votes of 2017-2022 carry the label the Legislature prints ("Fong", "Gonzalez Fletcher") and,
for 2-15% of them, no person id. The Legislature's PUBINFO download holds LEGISLATOR_TBL, one row per member of the
session with that same label (author_name), first and last name, chamber (house_type A / S) and district (AD51, SD32);
scripts/stage5/openstates/ca_pubinfo.py keeps it as <CA_PUBINFO_DIR>/<first year>/legislators.json, the document
src/lib/stateRollCallEvidence.ts reads. The South Dakota rule then applies unchanged: one row printing the label in the
roll call's chamber, whose names and district fit one Open States person, and no other label giving that person.
A made-up extract; nothing outside a temporary folder is read or written."""
import hashlib, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONVERT = os.path.join(HERE, "convert.py")
sys.path.insert(0, HERE)
from test_convert_person_override import COLS  # noqa: E402  the extract's columns, one copy

J = "ocd-jurisdiction/country:us/state:ca/government"
PEOPLE = {  # key: (given, family, [(org, district)])
    "fong": ("Vince", "Fong", [("assembly", "34")]),
    "lorena": ("Lorena", "Gonzalez", [("assembly", "80")]),
    "portantino": ("Anthony", "Portantino", [("senate", "25")]),
    "jones": ("Brian", "Jones", [("senate", "38")]),
    "jones_asm": ("Brian", "Jones", [("assembly", "71"), ("senate", "38")]),   # a second Open States record for the same member
    "gray": ("Adam", "Gray", [("assembly", "21")]),
    "calderon": ("Ian", "Calderon", [("assembly", "57")]),
    "linked": ("Sue", "Linked", [("assembly", "3")]),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}


def lrow(label, first, last, house, district, year="20172018"):
    return {"author_name": label, "district": district, "first_name": first, "house_type": house, "last_name": last,
            "legislator_name": f"{last}, {first}", "middle_initial": None, "name_suffix": None, "session_year": year}


LIST_2017 = [lrow("Fong", "Vince", "Fong", "A", "AD34"), lrow("Gonzalez Fletcher", "Lorena", "Gonzalez", "A", "AD80"),
             lrow("Portantino", "Anthony", "Portantino", "S", "SD25"), lrow("Jones", "Brian", "Jones", "S", "SD38"),
             lrow("Gray", "Adam", "Gray", "A", "AD22"), lrow("Calderon", "Ian", "Calderon", "A", "AD57"),
             lrow("Calderon", "Charles", "Calderon", "S", "SD30"), lrow("Linked", "Sue", "Linked", "A", "AD03")]

# (vote id, label, event, person id Open States gave). Assembly floor "va", Senate floor "vs", Assembly committee "vc".
VOTES = [("pv1", "Fong", "va", None), ("pv2", "Gonzalez Fletcher", "va", None), ("pv3", "Portantino", "vs", None),
         ("pv4", "Jones", "vs", None), ("pv5", "Gray", "va", None), ("pv6", "Calderon", "vc", None),
         ("pv7", "Portantino", "va", None), ("pv8", "Linked", "va", P["linked"]), ("pv9", "Nobody", "va", None)]


def rows():
    posts, members = [], []
    for k, (given, family, seats) in PEOPLE.items():
        for i, (org, d) in enumerate(seats):
            posts.append(dict(id=f"{org}{d}", label=d, organization_id=org))
            members.append(dict(id=f"m-{k}-{i}", start_date="2016-12-05", end_date=None, organization_id=org, person_id=P[k], post_id=f"{org}{d}"))
    posts = list({p["id"]: p for p in posts}.values())
    ev = lambda i, org, d: dict(id=i, identifier="", motion_text="Do pass", motion_classification="{}", start_date=d, result="pass",
                                bill_id="ab-1", legislative_session_id="s2017", organization_id=org, order="1")
    return {
        "legislativesession": [dict(id="s2017", identifier="20172018", name="2017-2018 Regular Session", classification="primary",
                                    start_date="2016-12-05", end_date="2018-09-15")],
        "organization": [dict(id="leg", name="Legislature", classification="legislature"),
                         dict(id="assembly", name="Assembly", classification="lower", parent_id="leg"),
                         dict(id="senate", name="Senate", classification="upper", parent_id="leg")],
        "post": posts,
        "person": [dict(id=P[k], name=f"{g} {f}", family_name=f, given_name=g) for k, (g, f, _) in PEOPLE.items()],
        "membership": members,
        "bill": [dict(id="ab-1", identifier="AB 1", title="t", classification="{bill}", from_organization_id="assembly", legislative_session_id="s2017")],
        "billaction": [dict(id="a-1", description="Introduced", date="2017-01-13", classification="{introduction}", order="1", bill_id="ab-1",
                            organization_id="assembly")],
        "voteevent": [ev("va", "assembly", "2017-05-01"), ev("vs", "senate", "2017-08-10"), ev("vc", "assembly", "2017-04-05")],
        "votesource": [],
        "personvote": [dict(id=i, option="yes", voter_name=lab, vote_event_id=e, voter_id=pid) for i, lab, e, pid in VOTES],
        "votecount": [dict(id=f"c-{e}", option="yes", value=str(sum(1 for v in VOTES if v[2] == e)), vote_event_id=e) for e in ("va", "vs", "vc")],
    }


def run(tmp, official=None, overrides=None):
    """Write the extract, the work folder and the 2017 PUBINFO list; run --override-routes. Returns (process, routes json or None)."""
    work = os.path.join(tmp, "work")
    x = os.path.join(work, "extracts", "2026-11", "ca")
    os.makedirs(x)
    data = rows()
    for t, cols in COLS.items():
        cs = cols.split(",")
        with open(os.path.join(x, t + ".tsv"), "w") as f:
            f.write("\t".join(cs) + "\n")
            for r in data.get(t, []):
                r = {"jurisdiction_id": J, "extras": "{}", **r}
                f.write("\t".join(r.get(c) if r.get(c) is not None else "\\N" for c in cs) + "\n")
    json.dump({"dump": "test", "month": "2026-11", "state": "ca", "jurisdiction": J, "extracted_at": "2026-11-15T00:00:00+00:00"},
              open(os.path.join(x, "extract.json"), "w"))
    json.dump({"_note": "test", **(overrides or {})}, open(os.path.join(work, "name_overrides.json"), "w"))
    pub = os.path.join(tmp, "pubinfo")
    os.makedirs(os.path.join(pub, "2017"))
    lst = LIST_2017 if official is None else official
    if lst is not False:
        json.dump(lst, open(os.path.join(pub, "2017", "legislators.json"), "w"))
    out = os.path.join(tmp, "routes.json")
    os.makedirs(os.path.join(tmp, "legiscan"), exist_ok=True)
    r = subprocess.run([sys.executable, "-I", CONVERT, x, "--work", work, "--legiscan-root", os.path.join(tmp, "legiscan"), "--override-routes", out],
                       capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1", "CA_PUBINFO_DIR": pub})
    return r, (json.load(open(out)) if os.path.exists(out) else None)


def to(j, vid):
    v = j["votes"].get(vid)
    return v and (v["to"], v["by"], v.get("rule"))


def test_one_row_printing_the_label_in_the_chamber_links_the_vote(tmp_path):
    r, j = run(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["pv1"] == {"session": "20172018", "from": None, "to": P["fong"], "by": "official_list", "rule": "label"}
    assert to(j, "pv3") == (P["portantino"], "official_list", "label")


def test_the_label_may_differ_from_the_last_name(tmp_path):
    # PUBINFO prints "Gonzalez Fletcher" as the label of Lorena Gonzalez (last name Gonzalez): the names find the person
    _, j = run(str(tmp_path))
    assert to(j, "pv2") == (P["lorena"], "official_list", "label")


def test_two_open_states_records_for_one_member_link_no_one(tmp_path):
    _, j = run(str(tmp_path))
    assert to(j, "pv4") is None


def test_a_district_open_states_does_not_give_links_no_one(tmp_path):
    _, j = run(str(tmp_path))
    assert to(j, "pv5") is None   # the list says AD22, Open States AD21


def test_the_chamber_picks_one_of_two_rows_printing_the_label(tmp_path):
    _, j = run(str(tmp_path))
    assert to(j, "pv6") == (P["calderon"], "official_list", "label")   # "Calderon" in both chambers; the vote is the Assembly's


def test_a_row_in_the_other_chamber_links_no_one(tmp_path):
    _, j = run(str(tmp_path))
    assert to(j, "pv7") is None   # "Portantino" is a Senate row; the vote is the Assembly's


def test_a_vote_with_a_person_id_and_an_unknown_label_are_left_alone(tmp_path):
    _, j = run(str(tmp_path))
    assert "pv8" not in j["votes"] and "pv9" not in j["votes"]


def test_the_routes_file_records_the_list_by_its_bytes(tmp_path):
    _, j = run(str(tmp_path))
    p = os.path.join(str(tmp_path), "pubinfo", "2017", "legislators.json")
    assert j["official_lists"]["20172018"] == {"url": "pubinfo:2017/legislators.json", "path": p, "sha256": hashlib.sha256(open(p, "rb").read()).hexdigest()}
    assert j["counts"]["votes by official_list"] == 4


def test_without_the_list_nothing_is_linked_and_the_run_says_so(tmp_path):
    # the control: the fixture's votes carry no person id, so every link above comes from the list
    r, j = run(str(tmp_path), official=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert not any(v["by"] == "official_list" for v in j["votes"].values())
    assert "no member list on disk for CA 20172018 (pubinfo:2017/legislators.json)" in r.stdout


def test_a_list_of_another_session_is_refused(tmp_path):
    r, j = run(str(tmp_path), official=[lrow(*x[:5], year="20192020") for x in [("Fong", "Vince", "Fong", "A", "AD34")]])
    assert r.returncode != 0 and j is None
    assert "not the member list of CA session 20172018" in r.stdout + r.stderr


def test_a_district_of_the_other_chamber_is_refused(tmp_path):
    r, j = run(str(tmp_path), official=LIST_2017 + [lrow("Odd", "Pat", "Odd", "A", "SD12")])
    assert r.returncode != 0 and j is None
    assert "not the member list of CA session 20172018" in r.stdout + r.stderr


def test_a_list_row_with_another_label_tampered_in_links_no_one(tmp_path):
    # one change: the list prints "Fong" on a second Assembly row (another person). The label is no longer one row.
    _, j = run(str(tmp_path), official=LIST_2017 + [lrow("Fong", "Pat", "Fong", "A", "AD14")])
    assert to(j, "pv1") is None
    assert to(j, "pv3") == (P["portantino"], "official_list", "label")   # nothing else moved


def test_a_seat_row_naming_no_one_is_a_vacancy_and_is_skipped(tmp_path):
    # PUBINFO 2019 AD67 and 2023 AD32: a row with the district and every name empty
    vacancy = {**lrow("x", "x", "x", "A", "AD67"), "author_name": None, "first_name": None, "last_name": None, "legislator_name": None}
    r, j = run(str(tmp_path), official=LIST_2017 + [vacancy])
    assert r.returncode == 0, r.stdout + r.stderr
    assert to(j, "pv1") == (P["fong"], "official_list", "label")


def test_a_row_with_a_label_but_no_last_name_is_refused(tmp_path):
    r, j = run(str(tmp_path), official=LIST_2017 + [{**lrow("Odd", "Pat", "Odd", "A", "AD12"), "last_name": None}])
    assert r.returncode != 0 and j is None
