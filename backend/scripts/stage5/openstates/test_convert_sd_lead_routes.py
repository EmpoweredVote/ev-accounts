"""pytest for convert.py --override-routes `leads` (South Dakota, bill-history task 39).

The dump marks every South Dakota sponsor primary, so the importer can name no lead sponsor. The legislature's record
(supplements/SD/<session>.json 'sponsors', read by fetch-legislature-rollcalls.ts) can: the lead is the prime sponsor
(type "P") the introduced text names; when the text names a prime of each chamber, the one of the bill's own chamber.
The routes file names the dump's sponsorship row of that member (exactly one row must fit, and it must be primary),
for bills with several primary sponsors only, and the supplement it was read from by path and sha256.
A made-up extract; nothing outside a temporary folder is read or written."""
import hashlib, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONVERT = os.path.join(HERE, "convert.py")
sys.path.insert(0, HERE)
from test_convert_person_override import COLS  # noqa: E402
from test_convert_official_list_routes import J, P, rows  # noqa: E402  the SD extract of the member-list test

# bill id -> (number, chamber org, [(row id, printed name, person key, primary)])
BILLS = {
    "b-lead": ("HB 1010", "house", [("r1", "Karr", "karr", "t"), ("r2", "Beal", "beal", "t"), ("r3", "Reed", "reed", "t")]),
    "b-sen": ("SB 20", "senate", [("r4", "Karr", "karr", "t"), ("r5", "Reed", "reed", "t")]),
    "b-cosp": ("HB 1011", "house", [("r6", "Karr", "karr", "t"), ("r7", "Beal", "beal", "t")]),
    "b-two": ("HB 1012", "house", [("r8", "Otten", "ernie", "t"), ("r9", "Otten", "herman", "t")]),
    "b-ref": ("HB 1013", "house", [("r10", "Karr", "karr", "t"), ("r11", "Beal", "beal", "t")]),
    "b-one": ("HB 1014", "house", [("r12", "Karr", "karr", "t"), ("r13", "Beal", "beal", "f")]),
    "b-norec": ("HB 1015", "house", [("r14", "Karr", "karr", "t"), ("r15", "Beal", "beal", "t")]),
}
M = lambda name, label, ch, t, on: {"name": name, "label": label, "chamber": ch, "type": t, "on_text": on}
KARR, BEAL, REED = ("Chris Karr", "Karr", "H"), ("Ann Beal", "Beal", "H"), ("Tim Reed", "Reed", "S")
SPONSORS = {
    "HB 1010": {"text": "t1", "introduced_by": "Representative Karr and Senator Reed",
                "members": [M(*KARR, "P", True), M(*REED, "P", True), M(*BEAL, "C", False)]},
    "SB 20": {"text": "t2", "introduced_by": "Senator Reed and Representative Karr",
              "members": [M(*KARR, "P", True), M(*REED, "P", True)]},
    "HB 1011": {"text": "t3", "introduced_by": "Representative Beal", "members": [M(*KARR, "P", False), M(*BEAL, "C", True)]},
    "HB 1012": {"text": "t4", "introduced_by": "Representative Otten", "members": [M("Ernie Otten", "Otten", "H", "P", True)]},
    "HB 1013": {"refused": "the introduced text names someone the record does not"},
    "HB 1014": {"text": "t6", "introduced_by": "Representative Karr", "members": [M(*KARR, "P", True)]},
}


def tamper(data):
    for bid, (num, org, sps) in BILLS.items():
        data["bill"].append(dict(id=bid, identifier=num, title="t", classification="{bill}", from_organization_id=org, legislative_session_id="s2019"))
        data.setdefault("billsponsorship", []).extend(
            dict(id=rid, name=name, entity_type="person", primary=pr, classification="primary" if pr == "t" else "cosponsor",
                 bill_id=bid, person_id=P[key]) for rid, name, key, pr in sps)


def run(tmp, sponsors=SPONSORS):
    work = os.path.join(tmp, "work")
    x = os.path.join(work, "extracts", "2026-11", "sd")
    os.makedirs(x)
    data = rows()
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
    json.dump({"_note": "test"}, open(os.path.join(work, "name_overrides.json"), "w"))
    sup = os.path.join(work, "supplements", "SD")
    os.makedirs(os.path.join(sup, "raw"))
    if sponsors is not None:
        json.dump({"state": "SD", "session": "2019", "bills": {}, "checked": {}, "refused": {}, "sponsors": sponsors},
                  open(os.path.join(sup, "2019.json"), "w"))
    out = os.path.join(tmp, "routes.json")
    os.makedirs(os.path.join(tmp, "legiscan"), exist_ok=True)
    r = subprocess.run([sys.executable, "-I", CONVERT, x, "--work", work, "--legiscan-root", os.path.join(tmp, "legiscan"), "--override-routes", out],
                       capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1"})
    return r, (json.load(open(out)) if os.path.exists(out) else None), os.path.join(sup, "2019.json")


def test_the_prime_the_text_names_in_the_bills_own_chamber_is_the_lead(tmp_path):
    r, j, _ = run(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["leads"]["r1"] == {"session": "2019", "bill": "HB 1010"}   # House bill: Karr, not Senator Reed
    assert j["leads"]["r5"] == {"session": "2019", "bill": "SB 20"}     # Senate bill: Reed
    assert not {"r2", "r3", "r4"} & set(j["leads"])


def test_no_lead_when_the_text_names_no_prime_two_rows_fit_the_record_refused_or_none(tmp_path):
    _, j, _ = run(str(tmp_path))
    assert not {"r6", "r7"} & set(j["leads"])     # the text names only a cosponsor
    assert not {"r8", "r9"} & set(j["leads"])     # "Otten" fits two dump rows
    assert not {"r10", "r11"} & set(j["leads"])   # the fetch refused the record's sponsors
    assert not {"r14", "r15"} & set(j["leads"])   # no record for the bill
    c = j["counts"]
    assert c["leads by none: no prime sponsor named on the text"] == 1
    assert c["leads by none: the lead fits 2 dump rows"] == 1
    assert c["leads by none: record refused"] == 1
    assert c["leads by none: no record"] == 1


def test_a_bill_with_one_primary_is_left_to_the_importer(tmp_path):
    _, j, _ = run(str(tmp_path))
    assert "r12" not in j["leads"]


def test_the_file_names_the_record_by_its_bytes(tmp_path):
    _, j, sup = run(str(tmp_path))
    assert j["record_files"] == {"2019": {"path": sup, "sha256": hashlib.sha256(open(sup, "rb").read()).hexdigest()}}
    assert j["counts"]["leads by record"] == 2


def test_without_the_record_there_are_no_leads(tmp_path):
    # the control: every lead above comes from the record
    r, j, _ = run(str(tmp_path), sponsors=None)
    assert r.returncode == 0, r.stdout + r.stderr
    assert "leads" not in j and "record_files" not in j
