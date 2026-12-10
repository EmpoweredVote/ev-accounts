"""pytest for convert.py --override-routes `leads` in North Dakota (4x ND follow-ups item 5, follow-ups run 3).

The dump names no North Dakota lead sponsor: the 65th, 66th and 2021 special session mark every sponsor primary, the 67th
marks none. The Legislative Branch's own API (ndlegis.gov/api/assembly/<n>-<year>/data/bills.json, one static file per
Assembly, kept by hand in supplements/ND/raw/ under the sha256 of its address) marks exactly one sponsor `primary`. The
routes file names the dump's sponsorship row of that member when the bill has no single primary row: the row's label must
carry the API sponsor's family name (and agree with any initial or given name it prints), and when the row has a person id,
that person's family name and the first two letters of the given name must agree too; exactly one row of the bill may fit.
A committee lead names no row. A made-up extract; nothing outside a temporary folder is read or written."""
import hashlib, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from test_convert_member_list_routes import base_rows, run  # noqa: E402

API_URL = "https://ndlegis.gov/api/assembly/65-2017/data/bills.json"
PEOPLE = {  # key: (given, family, [(org, district)])
    "delzer": ("Jeff", "Delzer", [("house", "8")]),
    "bellew": ("Larry", "Bellew", [("house", "38")]),
    "bert": ("Bert", "Anderson", [("house", "2")]),
    "howard": ("Howard C.", "Anderson", [("senate", "8")]),
    "ron": ("Ron", "Sorvaag", [("senate", "45")]),
    "rick": ("Rick C.", "Becker", [("house", "7")]),
    "rich": ("Rich S.", "Becker", [("house", "43")]),
    "roers": ("Shannon", "Roers Jones", [("house", "46")]),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}

# bill number -> [(row id, label, person key or None, primary)]
BILLS = {
    "HB 1001": [("r1", "Delzer", "delzer", "t"), ("r2", "Bellew", "bellew", "t")],                # lead Delzer
    "HB 1002": [("r3", "B. Anderson", "bert", "f"), ("r4", "Bellew", "bellew", "f")],             # 67th style: no primary
    "SB 2001": [("r5", "Sorvaag", "ron", "t"), ("r6", "Bellew", "bellew", "t")],                  # API "Ronald": nickname, "Ro"
    "HB 1003": [("r7", "Rick C. Becker", "rick", "t"), ("r8", "Rich S. Becker", "rich", "t")],    # lead Rich: the given name decides
    "HB 1004": [("r9", "Roers Jones", "roers", "t"), ("r10", "Delzer", "delzer", "t")],           # a two-word family name
    "HB 1005": [("r11", "Anderson", None, "t"), ("r12", "Bellew", "bellew", "t")],                # no person id: the label decides
    "HB 1006": [("r13", "Anderson", "howard", "t"), ("r14", "Bellew", "bellew", "t")],            # lead Bert; the row is Howard: no
    "HB 1007": [("r15", "Delzer", "delzer", "t"), ("r16", "Bellew", "bellew", "t")],              # committee lead
    "HB 1008": [("r17", "Delzer", "delzer", "t")],                                                # one primary: the importer's
    "HB 1009": [("r18", "Anderson", None, "t"), ("r19", "B. Anderson", "bert", "t")],             # two rows fit: none
}
LEADS = {"HB 1001": ("Rep. Delzer, Jeff", "legislator"), "HB 1002": ("Rep. Anderson, Bert", "legislator"),
         "SB 2001": ("Sen. Sorvaag, Ronald", "legislator"), "HB 1003": ("Rep. Becker, Rich S.", "legislator"),
         "HB 1004": ("Rep. Roers Jones, Shannon", "legislator"), "HB 1005": ("Rep. Anderson, Bert", "legislator"),
         "HB 1006": ("Rep. Anderson, Bert", "legislator"), "HB 1007": ("House Appropriations", "committee"),
         "HB 1008": ("Rep. Delzer, Jeff", "legislator"), "HB 1009": ("Rep. Anderson, Bert", "legislator")}


def api(leads=LEADS, assembly=65):
    bills = {}
    for num, (name, typ) in leads.items():
        bills[num.split()[1]] = {"name": num, "number": num.split()[1], "session_id": "201701", "session_name": "2017 Regular Session",
                                 "sponsors": [{"id": 1, "name": name, "type": typ, "chamber": "House", "primary": True},
                                              {"id": 2, "name": "Rep. Bellew, Larry", "type": "legislator", "chamber": "House", "primary": False}]}
    return json.dumps({"assembly": assembly, "assembly_name": f"{assembly}th Legislative Assembly", "bills": bills})


def nrun(tmp, body=None, lists=True):
    data = base_rows(PEOPLE, P, "65", "2017 North Dakota Regular Session", [("pv1", "Delzer", "vh", P["delzer"])], "2017-02-22")
    for num, rows_ in BILLS.items():
        bid = "b-" + num.replace(" ", "")
        data["bill"].append(dict(id=bid, identifier=num, title="t", classification="{bill}", from_organization_id="house", legislative_session_id="s1"))
        data.setdefault("billsponsorship", []).extend(
            dict(id=rid, name=lab, entity_type="person", primary=pr, classification="primary" if pr == "t" else "cosponsor",
                 bill_id=bid, person_id=P[key] if key else None) for rid, lab, key, pr in rows_)
    return run(tmp, "nd", data, {API_URL: body if body is not None else api()} if lists else {})


def test_nd_the_api_primary_names_the_lead_row(tmp_path):
    r, j = nrun(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    L = j["leads"]
    assert L["r1"] == {"session": "65", "bill": "HB 1001"}
    assert "r3" in L          # the 67th's shape: no row is primary, the API names one
    assert "r5" in L          # Ronald / Ron: the first two letters agree
    assert "r8" in L and "r7" not in L   # Rich S., not Rick C.
    assert "r9" in L          # "Roers Jones"
    assert "r11" in L         # no person id: the label alone (the importer resolves it, or skips it)


def test_nd_no_lead_for_a_committee_a_single_primary_a_wrong_person_or_two_fits(tmp_path):
    _, j = nrun(str(tmp_path))
    L = j["leads"]
    assert not {"r13", "r14"} & set(L)    # the only "Anderson" row is Howard, the lead is Bert
    assert not {"r15", "r16"} & set(L)    # a committee is the lead
    assert "r17" not in L                 # one primary row: the importer names it itself
    assert not {"r18", "r19"} & set(L)    # two rows fit Bert Anderson
    c = j["counts"]
    assert c["leads by none: the lead is a committee"] == 1
    assert c["leads by none: the lead fits 0 dump rows"] == 1
    assert c["leads by none: the lead fits 2 dump rows"] == 1
    assert c["leads by api"] == 6


def test_nd_the_file_names_the_api_by_its_bytes(tmp_path):
    _, j = nrun(str(tmp_path))
    p = j["record_files"]["65"]["path"]
    assert j["record_files"]["65"] == {"path": p, "url": API_URL, "sha256": hashlib.sha256(api().encode()).hexdigest()}


def test_nd_another_assemblys_file_stops_the_run(tmp_path):
    r, _ = nrun(str(tmp_path), body=api(assembly=66))
    assert r.returncode != 0 and "not the 65th" in r.stdout + r.stderr


def test_nd_without_the_api_file_there_are_no_leads(tmp_path):
    # the control: every lead above comes from the API file
    r, j = nrun(str(tmp_path), lists=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert "leads" not in j and "record_files" not in j
