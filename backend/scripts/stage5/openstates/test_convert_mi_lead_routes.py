"""pytest for convert.py --override-routes `leads` in Michigan (4x MI follow-ups item 6, follow-ups run 3).

The dump names no Michigan lead sponsor in 2017-2018 and 2019-2020: every sponsor row is a cosponsor. The legislature's bill
page names the sponsor first; the LegiScan dataset already on disk (ADR 0010 source order 2) gives the same member
`sponsor_order` 1 (30 of 30 bill pages agreed, follow-ups run 3). The routes file names the dump's sponsorship row of that
member when the bill has no primary person row: the row's family name (the person's, or the label's last word when the row
has no person id) must be LegiScan's, and its given name start with the first two letters of LegiScan's first name or
nickname, or the person sit in LegiScan's chamber and district during the session (LegiScan prints a member's latest seat,
so the seat never refuses alone). Exactly one row may fit; of two, the only one that fits both ways. A committee lead, a
first sponsor LegiScan does not mark primary, or two first sponsors name no row. A made-up extract and dataset; nothing outside a
temporary folder is read or written."""
import hashlib, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from test_convert_member_list_routes import base_rows, run  # noqa: E402

PEOPLE = {  # key: (given, family, [(org, district)])
    "tedder": ("Jim", "Tedder", [("house", "43")]),
    "geiss": ("Erika", "Geiss", [("house", "12")]),
    "cjohnson": ("Cynthia A.", "Johnson", [("house", "5")]),
    "rjohnson": ("Ruth", "Johnson", [("senate", "14")]),
    "shall": ("Matt", "Hall", [("house", "63")]),
    "hall2": ("Matthew", "Hall", [("house", "88")]),          # another Hall, another seat
    "gay": ("Sherry", "Gay-Dagnogo", [("house", "8")]),
    "gone": ("Ed", "McBroom", []),                             # no seat in the extract
    "warren": ("Rebekah", "Warren", [("house", "53")]),        # LegiScan prints her later Senate seat
    "hertel": ("Curtis", "Hertel Jr.", [("senate", "23")]),
    "hope": ("Kara", "Hope", [("house", "67")]),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}


def ls(people_id, first, last, role, district, order, type_id=1, nickname="", committee=0):
    return {"people_id": people_id, "first_name": first, "last_name": last, "nickname": nickname, "role": role, "district": district,
            "sponsor_type_id": type_id, "sponsor_order": order, "committee_sponsor": committee, "committee_id": 0}


TEDDER = ls(1, "James", "Tedder", "Rep", "HD-043", 1, nickname="Jim")
GEISS = ls(2, "Erika", "Geiss", "Rep", "HD-012", 2)
# bill number -> ([(row id, label, person key)], LegiScan sponsors or None for "no such bill")
BILLS = {
    "HB 4001": ([("r1", "Erika Geiss", "geiss"), ("r2", "Jim Tedder", "tedder")], [TEDDER, GEISS]),        # lead Tedder
    "HB 4002": ([("r3", "Cynthia A. Johnson", "cjohnson"), ("r4", "Erika Geiss", "geiss")],
                [ls(3, "Cynthia", "Johnson", "Rep", "HD-005", 1), GEISS]),                                    # a Johnson: the seat
    "SB 14": ([("r5", "Ruth Johnson", "rjohnson")], [ls(4, "Ruth", "Johnson", "Sen", "SD-014", 1)]),          # LegiScan "SB0014"
    "HB 4003": ([("r6", "Matt Hall", "shall"), ("r7", "Matthew Hall", "hall2")],
                [ls(5, "Matthew", "Hall", "Rep", "HD-063", 1, nickname="Matt")]),                             # two Halls: the seat
    "HB 4004": ([("r8", "Sherry Gay-Dagnogo", "gay")], [ls(6, "Sherry", "Gay-Dagnogo", "Rep", "HD-008", 1)]),
    "HB 4005": ([("r9", "Ed McBroom", "gone")], [ls(7, "Edward", "McBroom", "Rep", "HD-108", 1)]),            # unseated: given "Ed"
    "HB 4006": ([("r10", "Erika Geiss", "geiss")], [ls(8, "Frank", "Geiss", "Rep", "HD-099", 1)]),            # another given name, seat: no
    "HB 4007": ([("r11", "Erika Geiss", "geiss")], [ls(0, "", "", "", "", 1, committee=1)]),                  # committee lead
    "HB 4008": ([("r12", "Erika Geiss", "geiss")], [ls(2, "Erika", "Geiss", "Rep", "HD-012", 1, type_id=2)]), # first is a cosponsor
    "HB 4009": ([("r13", "Erika Geiss", "geiss"), ("r14", "Jim Tedder", "tedder")],
                [ls(2, "Erika", "Geiss", "Rep", "HD-012", 1), ls(1, "James", "Tedder", "Rep", "HD-043", 1)]),  # two firsts
    "HB 4010": ([("r15", "Jim Tedder", "tedder")], None),                                                   # not in the dataset
    "HB 4011": ([("r16", "Erika Geiss", "geiss")], [ls(9, "Edward", "McBroom", "Rep", "HD-108", 1)]),       # the lead has no row
    "HJR A": ([("r17", "Jim Tedder", "tedder")], [TEDDER]),                                                 # LegiScan "HJRA"
    "HB 4013": ([("r20", "Rebekah Warren", "warren")], [ls(10, "Rebekah", "Warren", "Rep", "SD-018", 1)]),    # stale seat, the name fits
    "HB 4014": ([("r21", "Curtis Hertel Jr.", None), ("r22", "Erika Geiss", "geiss")],
                [ls(11, "Curtis", "Hertel", "Sen", "SD-023", 1)]),                                            # no person id: the label
    "SB 15": ([("r23", "Curtis Hertel", "hertel")], [ls(11, "Curtis", "Hertel", "Sen", "SD-023", 1)]),        # a person's "Hertel Jr."
    "HB 4015": ([("r24", "Kara Hope", None), ("r25", "Kara Hope", None)], [ls(12, "Kara", "Hope", "Rep", "HD-067", 1)]),  # twice: no
}
PRIMARY_BILL = ("HB 4012", [("r18", "Jim Tedder", "tedder", "t"), ("r19", "Erika Geiss", "geiss", "f")], [GEISS | {"sponsor_order": 1}])


def dataset(tmp, ident="2017-2018", folder="2017-2018_99th_Legislature", skip=()):
    root = os.path.join(tmp, "legiscan")
    d = os.path.join(root, "MI-1414", "MI", folder)
    os.makedirs(os.path.join(d, "bill"))
    with open(os.path.join(d, "hash.md5"), "w") as f:
        f.write("edc71cb7f615a0ba3b0e2eb947cc0bbc")
    for num, (_, sp) in list(BILLS.items()) + [(PRIMARY_BILL[0], (None, PRIMARY_BILL[2]))]:
        if sp is None or num in skip:
            continue
        m = num.replace(" ", "")
        if m[:2] in ("SB",) and len(m) < 6:
            m = "SB" + m[2:].zfill(4)
        with open(os.path.join(d, "bill", m + ".json"), "w") as f:
            json.dump({"status": "OK", "bill": {"bill_number": m, "session": {"session_name": ident}, "sponsors": sp}}, f)
    return d


def mrun(tmp, with_dataset=True, ident="2017-2018"):
    data = base_rows(PEOPLE, P, ident, f"{ident} Regular Session", [("pv1", "Tedder", "vh", P["tedder"])], "2017-02-22")
    data["legislativesession"][0].update(start_date="2017-01-11", end_date="2018-12-28")
    rows = [(n, [(r, lab, k, "f") for r, lab, k in rs]) for n, (rs, _) in BILLS.items()] + [(PRIMARY_BILL[0], PRIMARY_BILL[1])]
    for num, rs in rows:
        bid = "b-" + num.replace(" ", "")
        data["bill"].append(dict(id=bid, identifier=num, title="t", classification="{bill}",
                                 from_organization_id="senate" if num.startswith("S") else "house", legislative_session_id="s1"))
        data.setdefault("billsponsorship", []).extend(
            dict(id=rid, name=lab, entity_type="person", primary=pr, classification="primary" if pr == "t" else "cosponsor",
                 bill_id=bid, person_id=P[key] if key else None) for rid, lab, key, pr in rs)
    if with_dataset:
        dataset(tmp)
    return run(tmp, "mi", data, {})


def test_mi_legiscan_first_sponsor_names_the_lead_row(tmp_path):
    r, j = mrun(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    L = j["leads"]
    assert L["r2"] == {"session": "2017-2018", "bill": "HB 4001"}   # the dump lists Geiss first; LegiScan's order 1 is Tedder
    assert "r1" not in L
    assert "r3" in L and "r4" not in L     # Cynthia A. Johnson in HD-5
    assert "r5" in L                       # SB 14 is LegiScan's SB0014
    assert "r6" in L and "r7" not in L     # the Hall of HD-63, not the one of HD-88
    assert "r8" in L                       # a hyphenated family name
    assert "r9" in L                       # no seat in the extract: Ed / Edward, the first two letters
    assert "r17" in L                      # HJR A is LegiScan's HJRA
    assert "r20" in L                      # LegiScan's seat is her later one; the given name fits
    assert "r21" in L and "r22" not in L   # a row with no person id: "Curtis Hertel Jr." by its label
    assert "r23" in L                      # the person's family name "Hertel Jr."


def test_mi_no_lead_for_a_wrong_seat_a_committee_a_cosponsor_two_firsts_or_no_row(tmp_path):
    _, j = mrun(str(tmp_path))
    L = j["leads"]
    for rid in ("r10", "r11", "r12", "r13", "r14", "r15", "r16", "r24", "r25"):
        assert rid not in L, rid
    assert "r18" not in L and "r19" not in L   # the dump marks a primary: the importer names it itself
    c = j["counts"]
    assert c["leads by legiscan_disk"] == 10
    assert c["leads by none: the lead fits 0 dump rows"] == 2           # HB 4006 (Frank, HD-99), HB 4011 (no McBroom row)
    assert c["leads by none: the lead fits 2 dump rows"] == 1           # HB 4015 (Kara Hope twice)
    assert c["leads by none: the lead is a committee"] == 1
    assert c["leads by none: the first sponsor is not primary"] == 1
    assert c["leads by none: the dataset names 2 first sponsors"] == 1
    assert c["leads by none: the dataset holds no such bill"] == 1


def test_mi_the_file_names_the_dataset_by_its_bytes(tmp_path):
    _, j = mrun(str(tmp_path))
    rec = j["record_files"]["2017-2018"]
    assert rec["path"].endswith(os.path.join("MI-1414", "MI", "2017-2018_99th_Legislature", "hash.md5"))
    assert rec["sha256"] == hashlib.sha256(b"edc71cb7f615a0ba3b0e2eb947cc0bbc").hexdigest()
    assert len(rec["bills_sha256"]) == 64


def test_mi_without_the_dataset_there_are_no_leads(tmp_path):
    # the control: every lead above comes from the dataset on disk
    r, j = mrun(str(tmp_path), with_dataset=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert "leads" not in j and "record_files" not in j


def test_mi_two_datasets_for_one_session_stop_the_run(tmp_path):
    t = str(tmp_path)
    dataset(t)
    d2 = os.path.join(t, "legiscan", "MI-9999", "MI", "2017-2018_99th_Legislature", "bill")
    os.makedirs(d2)
    r, _ = mrun(t, with_dataset=False)
    assert r.returncode != 0 and "two LegiScan datasets" in r.stdout + r.stderr
