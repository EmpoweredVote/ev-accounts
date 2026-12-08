"""pytest for convert.py's roster rule (roster_kind) on a label that prints the given name in brackets: "Kolbeck (Jack)".

South Dakota's record prints a member who shares a family name with another as "Family (Given)" (sdlegislature.gov
UniqueName). The roster rule read the whole label as the family name ("kolbeckjack") and found no one, so every such
label had no roster person: --labels-only wrote roster_agrees false for a correct bridge or dump link, and the database
loader refused the bridge (kind_bridge: 2021-2023 Jack Kolbeck, 2023 Steve Kolbeck and Drew Peterson). The given name in
the brackets must be the person's given name, or its first word, written the same: a nickname ("Charlie" for Charles)
fits no one. A bracket that holds a district (Idaho "Crane(13)", Mississippi "Bell (21st)") is read as before. A made-up
extract; nothing outside a temporary folder is read or written."""
import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONVERT = os.path.join(HERE, "convert.py")
sys.path.insert(0, HERE)
from test_convert_person_override import COLS  # noqa: E402  the extract's columns, one copy

J = "ocd-jurisdiction/country:us/state:sd/government"
PEOPLE = {  # key: (name, family, given, chamber)
    "jack": ("Jack Kolbeck", "Kolbeck", "Jack", "senate"),
    "steve": ("Steve Kolbeck", "Kolbeck", "Steve", "senate"),
    "vj": ("V. J. Smith", "Smith", "V. J.", "senate"),
    "drew": ("Drew Peterson", "Peterson", "Drew", "house"),
    "sue": ("Sue Peterson", "Peterson", "Sue", "house"),
    "kent": ("Kent S Peterson", "Peterson", "Kent S", "senate"),
    "charles": ("Charles Hoffman", "Hoffman", "Charles", "house"),
    "jackson": ("Jackson Crane", "Crane", "Jackson", "house"),
    "ann": ("Ann Beal", "Beal", "Ann", "house"),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}
S_LABELS = ["Kolbeck (Jack)", "Kolbeck (Steve)", "Smith (V. J.)", "Peterson (Kent)", "Kolbeck (Tom)"]
H_LABELS = ["Peterson (Drew)", "Hoffman (Charlie)", "Crane (Jack)", "Beal (12)", "Beal(12)"]
# A hand-checked override links one label, so --labels-only still asks the roster whether it agrees
OVERRIDES = {"SD:2021:S:Kolbeck (Steve)": "ocd-person/steve"}

ROWS = {
    "legislativesession": [dict(id="s21", identifier="2021", name="2021 Regular Session", start_date="2021-01-12", end_date="2021-03-29")],
    "organization": [dict(id="leg", name="Legislature", classification="legislature"),
                     dict(id="house", name="House", classification="lower", parent_id="leg"),
                     dict(id="senate", name="Senate", classification="upper", parent_id="leg")],
    "post": [dict(id=f"{o}{i}", label=str(i), organization_id=o) for i, (k, (_, _, _, o)) in enumerate(PEOPLE.items())],
    "person": [dict(id=P[k], name=n, family_name=f, given_name=g) for k, (n, f, g, _) in PEOPLE.items()],
    "membership": [dict(id=f"m{i}", start_date="2017-01-10", end_date=None, organization_id=o, person_id=P[k], post_id=f"{o}{i}")
                   for i, (k, (_, _, _, o)) in enumerate(PEOPLE.items())],
    "bill": [dict(id="sb1", identifier="SB 1", title="t", classification="{bill}", from_organization_id="senate", legislative_session_id="s21")],
    "billaction": [dict(id="a1", description="Introduced", date="2021-01-13", classification="{introduction}", order="1", bill_id="sb1", organization_id="senate")],
}


def labels(tmp):
    work = os.path.join(str(tmp), "work")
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
    json.dump({"_note": "test", **OVERRIDES}, open(os.path.join(work, "name_overrides.json"), "w"))
    sup = os.path.join(work, "supplements", "SD")
    os.makedirs(os.path.join(sup, "raw"))
    rc = lambda n, ch, labs: {"url": f"https://sdlegislature.gov/Session/Vote/{n}", "date": "2021-02-10", "motion": "Do Pass",
                              "question": "Do Pass", "chamber": ch, "yea": len(labs), "nay": 0, "absent": 0, "passed": 1, "groups": {"Yea": sorted(labs)}}
    json.dump({"state": "SD", "session": "2021", "source": "test", "fetched_at": "2026-12-07T00:00:00Z",
               "bills": {"SB1": [rc(2, "S", S_LABELS), rc(3, "H", H_LABELS)]},
               "checked": {}, "refused": {}, "sponsors": {}}, open(os.path.join(sup, "2021.json"), "w"))
    os.makedirs(os.path.join(str(tmp), "legiscan"))
    r = subprocess.run([sys.executable, "-I", CONVERT, x, "--work", work, "--labels-only", "--legiscan-root", os.path.join(str(tmp), "legiscan")],
                       capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1"})
    assert r.returncode == 0, r.stdout + r.stderr
    got = json.load(open(os.path.join(sup, "2021.labels.json")))
    return {(l["chamber"], l["label"]): l for l in got["labels"]}


def test_the_bracket_picks_one_of_two_members_of_a_family(tmp_path):
    rows = labels(tmp_path)
    assert (rows[("S", "Kolbeck (Jack)")]["person_id"], rows[("S", "Kolbeck (Jack)")]["kind"]) == (P["jack"], "roster")
    assert (rows[("H", "Peterson (Drew)")]["person_id"], rows[("H", "Peterson (Drew)")]["kind"]) == (P["drew"], "roster")


def test_a_link_in_this_form_is_now_agreed_by_the_roster(tmp_path):
    # the defect itself: before the fix the roster found no one, and roster_agrees was false for a correct link
    r = labels(tmp_path)[("S", "Kolbeck (Steve)")]
    assert (r["person_id"], r["kind"], r["roster_agrees"], r["roster_person_id"]) == (P["steve"], "override", True, P["steve"])


def test_initials_and_the_first_word_of_a_given_name_fit(tmp_path):
    rows = labels(tmp_path)
    assert rows[("S", "Smith (V. J.)")]["person_id"] == P["vj"]
    assert rows[("S", "Peterson (Kent)")]["person_id"] == P["kent"]  # Open States' given name "Kent S"


def test_a_given_name_that_is_not_the_persons_fits_no_one(tmp_path):
    rows = labels(tmp_path)
    assert rows[("S", "Kolbeck (Tom)")]["person_id"] is None
    assert rows[("H", "Hoffman (Charlie)")]["person_id"] is None   # a nickname of "Charles": not guessed
    assert rows[("H", "Crane (Jack)")]["person_id"] is None        # the start of "Jackson" is not his name


def test_a_bracket_holding_a_district_is_read_as_before(tmp_path):
    # Idaho "Crane(13)", Mississippi "Bell (21st)": the bracket rule leaves these alone. The older forms drop the digits
    # and read the family name, so the one Beal of the roster is found, as before this rule existed.
    rows = labels(tmp_path)
    assert rows[("H", "Beal (12)")]["person_id"] == P["ann"]
    assert rows[("H", "Beal(12)")]["person_id"] == P["ann"]
