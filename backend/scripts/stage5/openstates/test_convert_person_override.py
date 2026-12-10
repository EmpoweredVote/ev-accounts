"""pytest for convert.py's person entries in name_overrides.json (task ID-8 step 3).

South Dakota 2019-2020: Open States ties the House's "Hansen" and "Perry" to Tom Hansen and Tad Perry, members until
2012, so their votes and sponsorships land on the wrong men. A "<ST>:<session>:person:<id>" entry moves them, in that
session only, for votes and sponsorships alike, even when the right member's Open States record seats him in the other
chamber (Carl Perry). A made-up state and a made-up extract; nothing outside a temporary folder is read or written."""
import glob, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONVERT = os.path.join(HERE, "convert.py")

COLS = {
    "bill": "created_at,updated_at,extras,id,identifier,title,classification,subject,from_organization_id,legislative_session_id,first_action_date,latest_action_date,latest_action_description,latest_passage_date,citations",
    "billabstract": "id,abstract,note,bill_id",
    "billaction": "id,description,date,classification,order,bill_id,organization_id",
    "billsource": "id,note,url,bill_id",
    "billsponsorship": "id,name,entity_type,primary,classification,bill_id,organization_id,person_id",
    "billversion": "id,note,date,bill_id,extras,classification",
    "billversionlink": "id,media_type,url,version_id",
    "legislativesession": "id,identifier,name,classification,start_date,end_date,jurisdiction_id,active",
    "membership": "created_at,updated_at,extras,id,person_name,role,start_date,end_date,organization_id,person_id,post_id",
    "organization": "created_at,updated_at,extras,id,name,classification,jurisdiction_id,parent_id,links,sources,other_names",
    "person": "created_at,updated_at,extras,id,name,family_name,given_name,image,gender,biography,birth_date,death_date,primary_party,current_jurisdiction_id,current_role,email",
    "personidentifier": "id,identifier,scheme,person_id",
    "personvote": "id,option,voter_name,note,vote_event_id,voter_id",
    "post": "created_at,updated_at,extras,id,label,role,division_id,organization_id,maximum_memberships",
    "votecount": "id,option,value,vote_event_id",
    "voteevent": "created_at,updated_at,extras,id,identifier,motion_text,motion_classification,start_date,result,bill_id,bill_action_id,legislative_session_id,organization_id,order,dedupe_key",
    "votesource": "id,note,url,vote_event_id",
}
J = "ocd-jurisdiction/country:us/state:zz/government"
TAD, CARL, TOM, JON, ANN = (f"ocd-person/{x}" for x in ("tad", "carl", "tom", "jon", "ann"))
ROWS = {
    "legislativesession": [dict(id="s11", identifier="2011", name="2011 Regular Session", start_date="2011-01-11", end_date="2011-03-28"),
                           dict(id="s19", identifier="2019", name="2019 Regular Session", start_date="2019-01-08", end_date="2019-03-29")],
    "organization": [dict(id="leg", name="Legislature", classification="legislature"),
                     dict(id="house", name="House", classification="lower", parent_id="leg"),
                     dict(id="senate", name="Senate", classification="upper", parent_id="leg")],
    "person": [dict(id=TAD, name="Tad Perry", family_name="Perry", given_name="Tad"),
               dict(id=CARL, name="Carl Perry", family_name="Perry", given_name="Carl"),
               dict(id=TOM, name="Tom Hansen", family_name="Hansen", given_name="Tom"),
               dict(id=JON, name="Jon Hansen", family_name="Hansen", given_name="Jon"),
               dict(id=ANN, name="Ann Smith", family_name="Smith", given_name="Ann")],
    "membership": [dict(id="m1", start_date="2011-01-01", end_date="2012-12-31", organization_id="house", person_id=TAD),
                   dict(id="m2", start_date="2009-01-01", end_date="2012-12-31", organization_id="senate", person_id=TOM),
                   # Open States' own fault, kept: Carl Perry sat in the House 2019-2024, it says the Senate
                   dict(id="m3", start_date="2019-01-08", end_date="2025-01-13", organization_id="senate", person_id=CARL),
                   dict(id="m4", start_date="2019-01-08", organization_id="house", person_id=JON),
                   dict(id="m5", start_date="2011-01-01", organization_id="house", person_id=ANN)],
    "bill": [dict(id="hb2", identifier="HB 2", title="t", classification="{bill}", from_organization_id="house", legislative_session_id="s11"),
             dict(id="hb1", identifier="HB 1", title="t", classification="{bill}", from_organization_id="house", legislative_session_id="s19"),
             dict(id="sb1", identifier="SB 1", title="t", classification="{bill}", from_organization_id="senate", legislative_session_id="s19")],
    "billsponsorship": [dict(id="p1", name="Perry", entity_type="person", primary="t", classification="primary", bill_id="hb1", person_id=TAD),
                        dict(id="p2", name="Hansen", entity_type="person", primary="f", classification="cosponsor", bill_id="hb1", person_id=TOM),
                        dict(id="p3", name="Hansen", entity_type="person", primary="t", classification="primary", bill_id="sb1", person_id=TOM),
                        dict(id="p4", name="Perry", entity_type="person", primary="t", classification="primary", bill_id="hb2", person_id=TAD)],
    "billaction": [dict(id="a1", description="Introduced", date="2019-01-10", classification="{introduction}", order="1", bill_id="hb1", organization_id="house"),
                   dict(id="a2", description="Introduced", date="2019-01-10", classification="{introduction}", order="1", bill_id="sb1", organization_id="senate"),
                   dict(id="a3", description="Introduced", date="2011-01-12", classification="{introduction}", order="1", bill_id="hb2", organization_id="house")],
    "voteevent": [dict(id="v19", identifier="", motion_text="Do pass", motion_classification="{passage}", start_date="2019-02-01", result="pass",
                       bill_id="hb1", legislative_session_id="s19", organization_id="house", order="1"),
                  dict(id="v11", identifier="", motion_text="Do pass", motion_classification="{passage}", start_date="2011-02-01", result="pass",
                       bill_id="hb2", legislative_session_id="s11", organization_id="house", order="1")],
    "personvote": [dict(id="pv1", option="yes", voter_name="Perry", vote_event_id="v19", voter_id=TAD),
                   dict(id="pv2", option="no", voter_name="Hansen", vote_event_id="v19", voter_id=TOM),
                   dict(id="pv3", option="yes", voter_name="Smith", vote_event_id="v19", voter_id=ANN),
                   dict(id="pv4", option="yes", voter_name="Perry", vote_event_id="v11", voter_id=TAD),
                   dict(id="pv5", option="yes", voter_name="Smith", vote_event_id="v11", voter_id=ANN)],
    "votecount": [dict(id="c1", option="yes", value="2", vote_event_id="v19"), dict(id="c2", option="no", value="1", vote_event_id="v19"),
                  dict(id="c3", option="yes", value="2", vote_event_id="v11")],
}
SWAPS = {f"ZZ:2019:person:{TAD}": CARL, f"ZZ:2019:person:{TOM}": JON}


def write_extract(tmp, rows=None):
    rows = ROWS if rows is None else rows
    x = os.path.join(tmp, "work", "extracts", "2026-11", "zz")
    os.makedirs(x)
    for t, cols in COLS.items():
        cs = cols.split(",")
        with open(os.path.join(x, t + ".tsv"), "w") as f:
            f.write("\t".join(cs) + "\n")
            for r in rows.get(t, []):
                r = {"jurisdiction_id": J, "extras": "{}", **r}
                f.write("\t".join(r.get(c, "\\N") if r.get(c) is not None else "\\N" for c in cs) + "\n")
    json.dump({"dump": "test", "month": "2026-11", "state": "zz", "jurisdiction": J, "extracted_at": "2026-11-15T00:00:00+00:00"},
              open(os.path.join(x, "extract.json"), "w"))
    os.makedirs(os.path.join(tmp, "legiscan"))
    return x


def run(tmp, overrides, rows=None):
    x = write_extract(tmp, rows)
    work = os.path.join(tmp, "work")
    json.dump({"_note": "test", **overrides}, open(os.path.join(work, "name_overrides.json"), "w"))
    out = os.path.join(tmp, "out")
    r = subprocess.run([sys.executable, "-I", CONVERT, x, "--work", work, "--out", out, "--legiscan-root", os.path.join(tmp, "legiscan")],
                       capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1"})
    return r, out


def read(out):
    """{session: {'votes': {label: person id}, 'sponsors': {bill: [person id]}}, 'marker': {...}}"""
    res = {}
    for root in glob.glob(os.path.join(out, "ZZ-*")):
        marker = json.load(open(os.path.join(root, ".openstates.json")))
        people = {}
        for f in glob.glob(os.path.join(root, "ZZ", "*", "people", "*.json")):
            p = json.load(open(f))["person"]
            people[p["people_id"]] = p["_openstates"]["person_id"]
        votes, sponsors = {}, {}
        for f in glob.glob(os.path.join(root, "ZZ", "*", "vote", "*.json")):
            for v in json.load(open(f))["roll_call"]["votes"]:
                votes.setdefault(people[v["people_id"]], []).append(v["vote_text"])
        for f in glob.glob(os.path.join(root, "ZZ", "*", "bill", "*.json")):
            b = json.load(open(f))["bill"]
            sponsors[b["bill_number"]] = sorted(people[s["people_id"]] for s in b["sponsors"])
        res[marker["openstates_session"]] = {"votes": votes, "sponsors": sponsors, "marker": marker}
    return res


def test_person_entry_moves_votes_and_sponsorships_in_its_session_only(tmp_path):
    r, out = run(str(tmp_path), SWAPS)
    assert r.returncode == 0, r.stdout + r.stderr
    got = read(out)
    s19, s11 = got["2019"], got["2011"]
    # the House vote: Carl Perry and Jon Hansen, not the 2011 men; Ann Smith untouched
    assert s19["votes"] == {CARL: ["Yea"], JON: ["Nay"], ANN: ["Yea"]}
    # sponsorships, a Senate bill's included (a sponsor row carries the bill's chamber)
    assert s19["sponsors"] == {"HB1": sorted([CARL, JON]), "SB1": [JON]}
    # another session keeps Open States' link
    assert s11["votes"] == {TAD: ["Yea"], ANN: ["Yea"]} and s11["sponsors"] == {"HB2": [TAD]}
    applied = s19["marker"]["person_overrides_applied"]
    assert sum(applied.values()) == 5 and s11["marker"]["person_overrides_applied"] == {}
    assert "Rows moved by a person entry" in r.stdout and "moved nothing" not in r.stdout


def test_without_the_entries_open_states_link_stands(tmp_path):
    # the control: the fixture does reproduce the fault, so the test above is not passing on its own
    r, out = run(str(tmp_path), {})
    assert r.returncode == 0, r.stdout + r.stderr
    s19 = read(out)["2019"]
    assert s19["votes"] == {TAD: ["Yea"], TOM: ["Nay"], ANN: ["Yea"]}
    assert s19["sponsors"] == {"HB1": sorted([TAD, TOM]), "SB1": [TOM]}


def test_label_form_cannot_reach_a_voter_with_a_person_id(tmp_path):
    # why the person form exists: a label entry for the same voter changes nothing
    r, out = run(str(tmp_path), {"ZZ:2019:H:Perry": CARL})
    assert r.returncode == 0, r.stdout + r.stderr
    assert read(out)["2019"]["votes"][TAD] == ["Yea"]


def test_an_entry_naming_no_person_of_the_extract_stops_the_run(tmp_path):
    r, _ = run(str(tmp_path), {f"ZZ:2019:person:{TAD}": "ocd-person/nobody"})
    assert r.returncode != 0 and "no such person in the extract: ocd-person/nobody" in (r.stdout + r.stderr)


def test_an_entry_that_moves_nothing_is_printed(tmp_path):
    r, _ = run(str(tmp_path), {f"ZZ:2019:person:{ANN}": CARL, **SWAPS, f"ZZ:2011:person:{TOM}": JON})
    assert r.returncode == 0, r.stdout + r.stderr
    assert f"moved nothing (a wrong session or id?): ZZ:2011:person:{TOM}" in r.stdout


# Task 80 (Utah 2024-2026): the dump ties rows printed "Peterson, Thomas W." to Karen M. Peterson, while her own rows are
# tied right. Here: Ann Smith's own sponsorship of SB 1 ("Smith, Ann") and a row printed "Jones, Bob" both tied to Ann.
BOB = "ocd-person/bob"
NAMED_ROWS = {**ROWS,
              "person": ROWS["person"] + [dict(id=BOB, name="Bob Jones", family_name="Jones", given_name="Bob")],
              "membership": ROWS["membership"] + [dict(id="m6", start_date="2011-01-01", organization_id="house", person_id=BOB)],
              "billsponsorship": ROWS["billsponsorship"] + [
                  dict(id="p5", name="Jones, Bob", entity_type="person", primary="t", classification="primary", bill_id="hb1", person_id=ANN),
                  dict(id="p6", name="Smith, Ann", entity_type="person", primary="f", classification="cosponsor", bill_id="sb1", person_id=ANN)]}
NAMED = {f"ZZ:2019:person:{ANN}:Jones, Bob": BOB}


def test_named_person_entry_moves_only_rows_printing_that_name(tmp_path):
    r, out = run(str(tmp_path), NAMED, NAMED_ROWS)
    assert r.returncode == 0, r.stdout + r.stderr
    s19 = read(out)["2019"]
    assert s19["sponsors"] == {"HB1": sorted([TAD, TOM, BOB]), "SB1": sorted([TOM, ANN])}
    # Ann's vote (printed "Smith") is hers and stays
    assert s19["votes"][ANN] == ["Yea"] and BOB not in s19["votes"]
    assert "moved nothing" not in r.stdout


def test_named_entry_control_without_it_the_row_stays_on_the_wrong_person(tmp_path):
    r, out = run(str(tmp_path), {}, NAMED_ROWS)
    assert r.returncode == 0, r.stdout + r.stderr
    assert read(out)["2019"]["sponsors"] == {"HB1": sorted([TAD, TOM, ANN]), "SB1": sorted([TOM, ANN])}


def test_named_entry_override_routes_lists_only_that_row(tmp_path):
    x = write_extract(str(tmp_path), NAMED_ROWS)
    work = os.path.join(str(tmp_path), "work")
    json.dump({"_note": "test", **NAMED}, open(os.path.join(work, "name_overrides.json"), "w"))
    routes = os.path.join(str(tmp_path), "routes.json")
    r = subprocess.run([sys.executable, "-I", CONVERT, x, "--work", work, "--override-routes", routes,
                        "--legiscan-root", os.path.join(str(tmp_path), "legiscan")],
                       capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1"})
    assert r.returncode == 0, r.stdout + r.stderr
    j = json.load(open(routes))
    assert j["sponsorships"] == {"p5": {"session": "2019", "from": ANN, "to": BOB, "by": "person"}}
    assert j["votes"] == {}


def test_named_entry_that_moves_nothing_is_printed(tmp_path):
    r, _ = run(str(tmp_path), {f"ZZ:2019:person:{ANN}:Jones, Robert": BOB}, NAMED_ROWS)
    assert r.returncode == 0, r.stdout + r.stderr
    assert f"moved nothing (a wrong session or id?): ZZ:2019:person:{ANN}:Jones, Robert" in r.stdout


def test_named_entry_with_no_name_stops_the_run(tmp_path):
    r, _ = run(str(tmp_path), {f"ZZ:2019:person:{ANN}:": BOB}, NAMED_ROWS)
    assert r.returncode != 0 and "no printed name after the person id" in (r.stdout + r.stderr)


# Follow-ups run 2 (B6, 2026-12-09): a person entry for an older Open States record of a member (MI, MO: Open States
# keeps two records for one legislator). The dump also has rows with NO person id that convert.py's roster rule links by
# name to that older record; the entry then moved them too, and --override-routes listed them as `person` routes, so the
# importer would have kept a row the database may only link by name (ADR 0010 § 5). A person entry moves only rows the
# dump itself ties to the person; a name-linked row stays out of the routes file (the dataset folders keep the swap).
NO_ID_ROWS = {**NAMED_ROWS,
              "personvote": ROWS["personvote"] + [dict(id="pv6", option="no", voter_name="Smith", vote_event_id="v19", voter_id=None)],
              "billsponsorship": ROWS["billsponsorship"] + [
                  dict(id="p7", name="Smith", entity_type="person", primary="f", classification="cosponsor", bill_id="sb1", person_id=None),
                  dict(id="p8", name="Smith, Ann", entity_type="person", primary="f", classification="cosponsor", bill_id="hb1", person_id=ANN)]}


def routes_for(tmp, overrides, rows):
    x = write_extract(tmp, rows)
    work = os.path.join(tmp, "work")
    json.dump({"_note": "test", **overrides}, open(os.path.join(work, "name_overrides.json"), "w"))
    routes = os.path.join(tmp, "routes.json")
    r = subprocess.run([sys.executable, "-I", CONVERT, x, "--work", work, "--override-routes", routes,
                        "--legiscan-root", os.path.join(tmp, "legiscan")],
                       capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1"})
    assert r.returncode == 0, r.stdout + r.stderr
    return json.load(open(routes))


def test_person_entry_routes_only_rows_the_dump_ties_to_the_person(tmp_path):
    j = routes_for(str(tmp_path), {f"ZZ:2019:person:{ANN}": BOB}, NO_ID_ROWS)
    # Ann's own rows (pv3, p8) move; the no-id "Smith" rows (pv6, p7), which only a name links to Ann, are not routed
    assert j["votes"] == {"pv3": {"session": "2019", "from": ANN, "to": BOB, "by": "person"}}
    assert j["sponsorships"] == {"p8": {"session": "2019", "from": ANN, "to": BOB, "by": "person"}}


def test_person_entry_routes_control_the_name_link_exists(tmp_path):
    # the control: without the entry, the fixture's no-id rows are not routed either, and the roster does find Ann for
    # them (the dataset folder puts the no-id vote under her), so the test above is not passing for want of a name link
    j = routes_for(str(tmp_path), {}, NO_ID_ROWS)
    assert j["votes"] == {} and j["sponsorships"] == {}
    r, out = run(str(tmp_path / "ds"), {}, NO_ID_ROWS)
    assert r.returncode == 0, r.stdout + r.stderr
    assert sorted(read(out)["2019"]["votes"][ANN]) == ["Nay", "Yea"]
