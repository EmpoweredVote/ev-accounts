"""pytest for convert.py --override-routes in Tennessee: a dump vote with no person id, linked through the General
Assembly's own member list (ADR 0010 § 5, "A vote with no person id"; Tennessee added 2026-12-09, 4x TN follow-ups item 2).

The dump leaves many Tennessee voters without a person id and prints them as the journals do: a family name, with the
first initial when two members of the chamber share it ("Sexton C", "Hill T.", "Johnson G"), and the presiding officer as
"Mr. Speaker Sexton C", "Madame Speaker Harwell", "Mr. Speaker McNally". The General Assembly publishes each assembly's
members per chamber (capitol.tn.gov/{house,senate}/archives/<GA>GA/members/index.html; the 113th on
wapp.capitol.tn.gov/apps/LegislatorInfo/Directory?chamber=<H|S>&ga=113): "Family, Given", district, and the Speaker marked
in the name ("Sexton, Cameron Speaker", "McNally, Lt. Gov. Randy", "Harwell, Speaker Beth"). A vote links, `by:
"official_list"`, only when:
  1. the family name and every printed initial fit exactly one row of the roll call's chamber (both lists when the
     chamber is unknown); a "Mr./Madam(e) Speaker" label whose family name two rows share takes the row the list marks
     Speaker (`rule: "speaker"`);
  2. that row's names and district fit exactly one Open States person;
  3. no label of another family name gives the same person in the session;
  4. a name_overrides.json entry for the row wins.
A made-up extract; nothing outside a temporary folder is read or written."""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from test_convert_member_list_routes import base_rows, run, to  # noqa: E402

URL = {"H": "https://www.capitol.tn.gov/house/archives/111GA/members/index.html",
       "S": "https://www.capitol.tn.gov/senate/archives/111GA/members/index.html"}
PEOPLE = {  # key: (given, family, [(org, district)])
    "csexton": ("Cameron", "Sexton", [("house", "25")]),
    "jsexton": ("Jerry", "Sexton", [("house", "35")]),
    "casada": ("Glen", "Casada", [("house", "63")]),
    "cjohnson": ("Curtis", "Johnson", [("house", "68")]),
    "gjohnson": ("Gloria", "Johnson", [("house", "13")]),
    "jjohnson": ("Jack", "Johnson", [("senate", "23")]),
    "mwhite": ("Mark", "White", [("house", "83")]),
    "dwhite": ("Dawn", "White", [("senate", "13")]),
    "mcnally": ("Randy", "McNally", [("senate", "5")]),
    "eldridge": ("Rick", "Eldridge", [("house", "10")]),
    "vanhuss": ("Micah", "Van Huss", [("house", "6")]),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}
HOUSE = [("Sexton", "Cameron Speaker", 25), ("Sexton", "Jerry", 35), ("Casada", "Glen<!--last</a>, first-->", 63), ("Johnson", "Curtis", 68),
         ("Johnson", "Gloria", 13), ("White", "Mark", 83), ("Eldridge", "Rick", 10), ("Van Huss", "Micah", 6)]
SENATE = [("Johnson", "Jack", 23), ("White", "Dawn", 13), ("McNally", "Lt. Gov. Randy", 5)]

# (vote id, label, event, person id Open States gave): "vs" a Senate floor vote, "vh" a House floor vote
VOTES = [("pv1", "Sexton C", "vh", None), ("pv2", "Sexton J.", "vh", None), ("pv3", "Sexton", "vh", None),
         ("pv4", "Mr. Speaker Sexton C", "vh", None), ("pv5", "Mr. Speaker Casada", "vh", None),
         ("pv6", "Mr. Speaker McNally", "vs", None), ("pv7", "Johnson", "vs", None), ("pv8", "Johnson", "vh", None),
         ("pv9", "Johnson G", "vh", None), ("pv10", "White", "vh", None), ("pv11", "White", "vs", None),
         ("pv12", "Eldridge", "vs", None), ("pv13", "Shane", "vs", None), ("pv14", "VanHuss", "vh", None),
         ("pv15", "Eldridge", "vh", P["eldridge"]), ("pv16", "Mr. Speaker Sexton", "vh", None)]


def tn_list(chamber, rows, ga="111", head=None):
    title = head or (f"House of Representatives ({ga}th GA)" if chamber == "H" else f"Senate ({ga}th GA)")
    trs = "".join(f'<tr><td><a href="mailto:x@capitol.tn.gov"></a></td><td><a href="{chamber.lower()}{d}.html">{fam}</a>, {given}</td>'
                  f'<td>R</td><td><a href="x">Bills</a></td><td><a href="/districtmaps/D{d}.pdf">District {d}</a></td><td>1 CHB</td>'
                  f'<td>(615) 741-0000</td></tr>' for fam, given, d in rows)
    return f'<html><h1>{title}</h1><table><thead><tr><th>Email</th></tr></thead><tbody>{trs}</tbody></table></html>'


def tn(tmp, house=None, senate=None, votes=None, overrides=None, people=None, lists=True, ident="111"):
    people = people or PEOPLE
    data = base_rows(people, {k: f"ocd-person/{k}" for k in people}, ident, "111th General Assembly", votes or VOTES, "2019-03-05")
    got = {}
    if lists:
        got = {URL["H"]: house if isinstance(house, str) else tn_list("H", house or HOUSE),
               URL["S"]: senate if isinstance(senate, str) else tn_list("S", senate or SENATE)}
    return run(tmp, "tn", data, got, overrides)


def test_tn_a_family_name_one_row_of_the_chamber_carries_links_the_vote(tmp_path):
    r, j = tn(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["pv7"] == {"session": "111", "from": None, "to": P["jjohnson"], "by": "official_list", "rule": "surname"}
    assert to(j, "pv10") == (P["mwhite"], "official_list", "surname")          # the House's one White
    assert to(j, "pv11") == (P["dwhite"], "official_list", "surname")          # the Senate's one White
    assert to(j, "pv14") == (P["vanhuss"], "official_list", "surname")         # "VanHuss" for the list's "Van Huss"


def test_tn_the_initial_tells_two_members_apart_and_a_bare_shared_name_links_no_one(tmp_path):
    _, j = tn(str(tmp_path))
    assert to(j, "pv1") == (P["csexton"], "official_list", "surname_initials")
    assert to(j, "pv2") == (P["jsexton"], "official_list", "surname_initials")
    assert to(j, "pv9") == (P["gjohnson"], "official_list", "surname_initials")
    assert to(j, "pv3") is None                                                 # "Sexton": two House rows
    assert to(j, "pv8") is None                                                 # "Johnson" in the House: Curtis and Gloria


def test_tn_the_speaker_label_reads_the_family_name_and_the_row_the_list_marks_speaker(tmp_path):
    _, j = tn(str(tmp_path))
    assert to(j, "pv4") == (P["csexton"], "official_list", "speaker")          # "Mr. Speaker Sexton C"
    assert to(j, "pv16") == (P["csexton"], "official_list", "speaker")         # two Sextons: the list marks Cameron Speaker
    assert to(j, "pv5") == (P["casada"], "official_list", "speaker")           # one Casada (Speaker before Sexton)
    assert to(j, "pv6") == (P["mcnally"], "official_list", "speaker")          # "Lt. Gov." is read off the given name


def test_tn_a_speaker_label_with_a_shared_name_and_no_marked_row_links_no_one(tmp_path):
    house = [r if r[0] != "Sexton" or r[1] != "Cameron Speaker" else ("Sexton", "Cameron", 25) for r in HOUSE]
    _, j = tn(str(tmp_path), house=house)
    assert to(j, "pv16") is None
    assert to(j, "pv4") == (P["csexton"], "official_list", "speaker")          # the initial still tells them apart


def test_tn_a_member_of_the_other_chamber_or_a_first_name_links_no_one(tmp_path):
    _, j = tn(str(tmp_path))
    assert to(j, "pv12") is None                                                # Eldridge is a representative
    assert to(j, "pv13") is None                                                # "Shane": no family name of the list


def test_tn_a_district_the_open_states_person_does_not_carry_links_no_one(tmp_path):
    house = [r if r[0] != "Eldridge" else ("Eldridge", "Rick", 11) for r in HOUSE]
    votes = VOTES + [("pv17", "Eldridge", "vh", None)]
    _, j = tn(str(tmp_path), house=house, votes=votes)
    assert to(j, "pv17") is None


def test_tn_a_vote_with_a_person_id_is_left_alone_and_an_entry_wins(tmp_path):
    r, j = tn(str(tmp_path), overrides={"TN:111:H:White": P["eldridge"]})
    assert r.returncode == 0, r.stdout + r.stderr
    assert "pv15" not in j["votes"]
    assert to(j, "pv10") == (P["eldridge"], "label", None)
    assert "official list disagrees with name_overrides.json: 111 H White" in r.stdout


def test_tn_without_the_lists_nothing_is_linked_and_the_run_says_so(tmp_path):
    # the control: the fixture's votes carry no person id, so every link above comes from the lists
    r, j = tn(str(tmp_path), lists=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert not any(v["by"] == "official_list" for v in j["votes"].values())
    assert "no member list on disk for TN 111" in r.stdout


def test_tn_a_list_of_another_assembly_or_chamber_stops_the_run(tmp_path):
    r, _ = tn(str(tmp_path), house=tn_list("H", HOUSE, ga="112"))
    assert r.returncode != 0 and "not the House member list of the 111th General Assembly" in (r.stdout + r.stderr)
    r, _ = tn(str(tmp_path / "s"), senate=tn_list("H", SENATE))
    assert r.returncode != 0 and "not the Senate member list of the 111th General Assembly" in (r.stdout + r.stderr)


def test_tn_a_special_session_reads_its_assemblys_lists(tmp_path):
    votes = [("pv1", "Sexton C", "vh", None)]
    r, j = tn(str(tmp_path), votes=votes, ident="111S1")
    assert r.returncode == 0, r.stdout + r.stderr
    assert to(j, "pv1") == (P["csexton"], "official_list", "surname_initials")
    assert [x["url"] for x in j["official_lists"]["111S1"]] == [URL["H"], URL["S"]]


def test_tn_the_113th_directory_lists_the_lieutenant_governor_with_no_district_and_he_links_no_one(tmp_path):
    senate = tn_list("S", SENATE[:2]).replace("</tbody>", '<tr><td></td><td>McNally, Randy Lt. Governor</td><td>R</td><td></td><td></td>'
                                               '<td>700 CHB</td><td>(615) 741-6806</td></tr></tbody>')
    r, j = tn(str(tmp_path), senate=senate)
    assert r.returncode == 0, r.stdout + r.stderr
    assert to(j, "pv6") is None                                                 # no district: no Open States person is checked
    assert to(j, "pv7") == (P["jjohnson"], "official_list", "surname")
