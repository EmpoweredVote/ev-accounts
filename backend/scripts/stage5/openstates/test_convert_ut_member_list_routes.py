"""pytest for convert.py --override-routes in Utah: a dump vote with no person id, linked through the Legislature's own
member list (ADR 0010 § 5, "A vote with no person id"; Utah added 2026-12-10, 4x UT no-person-id follow-up).

The dump gives no person id to any Utah voter of 2017-2020 (and to some of 2021-2024) and prints each as the roll calls
print them: a family name and initials ("Kennedy, M.", "Buxton, D. G.", "Maloy, A.C.", "Strong M.A.", "Kyle, J"), once with
a given name ("King, Brian S."). The Legislature publishes each year's members, both chambers on one page
(le.utah.gov/asp/roster/roster.asp?year=<year>: "Family, Given M.", Representative / Senator, party, district). A vote
links, `by: "official_list"`, only when:
  1. the family name and every printed initial (or the printed given name) fit exactly one row, in the roll call's chamber
     for a floor vote (its address says house=H / house=S) and in the whole list for a committee vote (mtgvotes.jsp: the
     dump files it under the bill's chamber, not the committee's);
  2. that row's names and district fit exactly one Open States person;
  3. no label of another family name gives the same person in the session;
  4. a name_overrides.json entry for the row wins.
A session reads its year's list (2018S2 reads 2018). A made-up extract; nothing outside a temporary folder is read or written."""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from test_convert_member_list_routes import base_rows, run, to  # noqa: E402

URL = lambda y: f"https://le.utah.gov/asp/roster/roster.asp?year={y}"
PEOPLE = {  # key: (given, family, [(org, district)])
    "kennedy": ("Michael", "Kennedy", [("house", "27")]),
    "cmoss": ("Carol", "Moss", [("house", "37")]),
    "jmoss": ("Jefferson", "Moss", [("house", "2")]),
    "jpeterson": ("Jeff", "Peterson", [("house", "9")]),
    "jpeterson2": ("Jon", "Peterson", [("house", "10")]),
    "achristensen": ("Allen", "Christensen", [("senate", "19")]),
    "lchristensen": ("LaVar", "Christensen", [("house", "32")]),
    "king": ("Brian", "King", [("house", "28")]),
    "maloy": ("Cory", "Maloy", [("house", "6")]),
    "strong": ("Mark", "Strong", [("house", "41")]),
    "kyle": ("Jason", "Kyle", [("house", "53")]),
    "buxton": ("David", "Buxton", [("senate", "20")]),
    "dmayne": ("Karen", "Mayne", [("senate", "5")]),
    "kmayne": ("Ken", "Mayne", [("house", "70")]),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}
ROWS = [("Kennedy, Michael S.", "Representative", "27"), ("Moss, Carol Spackman", "Representative", "37"),
        ("Moss, Jefferson", "Representative", "2"), ("Peterson, Jeff", "Representative", "9"), ("Peterson, Jon", "Representative", "10"),
        ("Christensen, Allen M.", "Senator", "19"), ("Christensen, LaVar", "Representative", "32"), ("King, Brian S.", "Representative", "28"),
        ("Maloy, A. Cory", "Representative", "6"), ("Strong, Mark A.", "Representative", "41"), ("Kyle, Jason", "Representative", "53"),
        ("Buxton, David G.", "Senator", "20"), ("Mayne, Karen", "Senator", "5"), ("Mayne, Ken", "Representative", "70")]

# (vote id, label, event, person id Open States gave): "vh" a House floor vote, "vs" a Senate floor vote, "vc" a committee
# vote the dump files under the (House) bill's chamber
VOTES = [("pv1", "Kennedy, M.", "vh", None), ("pv2", "Moss, C.", "vh", None), ("pv3", "Moss, J.", "vh", None),
         ("pv4", "Peterson, J.", "vh", None), ("pv5", "Christensen, A.", "vh", None), ("pv6", "Christensen, A.", "vs", None),
         ("pv7", "King, Brian S.", "vh", None), ("pv8", "Maloy, A.C.", "vh", None), ("pv9", "Strong M.A.", "vh", None),
         ("pv10", "Kyle, J", "vh", None), ("pv11", "Buxton, D. G.", "vs", None), ("pv12", "Christensen, A.", "vc", None),
         ("pv13", "Mayne, K.", "vc", None), ("pv14", "Mayne, K.", "vs", None), ("pv15", "Kennedy, M.", "vh", P["kennedy"]),
         ("pv16", "King, Bob S.", "vh", None)]
SRC = {"vh": "http://le.utah.gov/DynaBill/svotes.jsp?sessionid=2019GS&voteid=1&house=H",
       "vs": "http://le.utah.gov/DynaBill/svotes.jsp?sessionid=2019GS&voteid=2&house=S",
       "vc": "http://le.utah.gov/mtgvotes.jsp?voteid=13047"}


def ut_list(rows, year="2019", shown=None):
    trs = "".join(f'<tr><th scope="row" class="rowheader">{n}</th><td>{c}</td><td>Republican</td><td>{d}</td></tr>' for n, c, d in rows)
    return (f'<select name="year" id="year" size="1"><Option value =2018 > 2018 </option><Option SELECTED value ={shown or year} > {shown or year} </option></select>'
            f'<h2 id="year-heading">{shown or year} Legislators</h2><table class="UItable"><thead><TR><th scope="col">Name</th></TR></thead>{trs}</table>')


def ut(tmp, rows=None, votes=None, overrides=None, lists=None, ident="2019", year="2019"):
    votes = votes or VOTES
    data = base_rows(PEOPLE, P, ident, f"{ident} Utah Session", votes, f"{year}-02-20")
    for e in data["voteevent"]:
        e["organization_id"] = "senate" if e["id"] == "vs" else "house"
    data["votesource"] = [dict(id=f"src-{e}", note="", url=SRC[e], vote_event_id=e) for e in sorted({v[2] for v in votes})]
    return run(tmp, "ut", data, {URL(year): ut_list(rows or ROWS, year)} if lists is None else lists, overrides)


def test_ut_a_family_name_and_initial_one_row_of_the_chamber_carries_links_the_vote(tmp_path):
    r, j = ut(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["pv1"] == {"session": "2019", "from": None, "to": P["kennedy"], "by": "official_list", "rule": "surname_initials"}
    assert to(j, "pv11") == (P["buxton"], "official_list", "surname_initials")        # "Buxton, D. G.": two initials
    assert [x["url"] for x in j["official_lists"]["2019"]] == [URL("2019")]


def test_ut_the_initial_tells_two_members_apart_and_a_shared_initial_links_no_one(tmp_path):
    _, j = ut(str(tmp_path))
    assert to(j, "pv2") == (P["cmoss"], "official_list", "surname_initials")
    assert to(j, "pv3") == (P["jmoss"], "official_list", "surname_initials")
    assert to(j, "pv4") is None                                                         # Jeff and Jon Peterson


def test_ut_a_floor_vote_reads_only_its_chamber(tmp_path):
    _, j = ut(str(tmp_path))
    assert to(j, "pv5") is None                                                         # the House's Christensen is LaVar
    assert to(j, "pv6") == (P["achristensen"], "official_list", "surname_initials")
    assert to(j, "pv14") == (P["dmayne"], "official_list", "surname_initials")         # the Senate's one Mayne


def test_ut_a_committee_vote_reads_the_whole_list(tmp_path):
    _, j = ut(str(tmp_path))
    assert to(j, "pv12") == (P["achristensen"], "official_list", "surname_initials")   # filed under a House bill, a senator
    assert to(j, "pv13") is None                                                        # Karen (Senate) and Ken (House) Mayne


def test_ut_the_roll_calls_other_label_forms(tmp_path):
    _, j = ut(str(tmp_path))
    assert to(j, "pv7") == (P["king"], "official_list", "surname_given")               # "King, Brian S."
    assert to(j, "pv16") is None                                                        # a given name no row carries
    assert to(j, "pv8") == (P["maloy"], "official_list", "surname_initials")           # "Maloy, A.C." for "Maloy, A. Cory"
    assert to(j, "pv9") == (P["strong"], "official_list", "surname_initials")          # "Strong M.A.": no comma
    assert to(j, "pv10") == (P["kyle"], "official_list", "surname_initials")           # "Kyle, J": no period


def test_ut_a_vote_with_a_person_id_is_left_alone_and_an_entry_wins(tmp_path):
    r, j = ut(str(tmp_path), overrides={"UT:2019:H:Moss, C.": P["jmoss"]})
    assert r.returncode == 0, r.stdout + r.stderr
    assert "pv15" not in j["votes"]
    assert to(j, "pv2") == (P["jmoss"], "label", None)
    assert "official list disagrees with name_overrides.json: 2019 H Moss, C." in r.stdout


def test_ut_without_the_list_nothing_is_linked_and_the_run_says_so(tmp_path):
    # the control: the fixture's votes carry no person id, so every link above comes from the list
    r, j = ut(str(tmp_path), lists={})
    assert r.returncode == 0, r.stdout + r.stderr
    assert not any(v["by"] == "official_list" for v in j["votes"].values())
    assert "no member list on disk for UT 2019" in r.stdout


def test_ut_a_list_of_another_year_stops_the_run(tmp_path):
    r, _ = ut(str(tmp_path), lists={URL("2019"): ut_list(ROWS, "2019", shown="2018")})
    assert r.returncode != 0 and "not 2019" in (r.stdout + r.stderr)


def test_ut_a_row_the_reader_cannot_read_stops_the_run(tmp_path):
    body = ut_list(ROWS).replace("</table>", '<tr><th scope="row" class="rowheader">Nobody</th><td>Clerk</td><td></td><td>1</td></tr></table>')
    r, _ = ut(str(tmp_path), lists={URL("2019"): body})
    assert r.returncode != 0 and "cannot read" in (r.stdout + r.stderr)


def test_ut_the_citizen_initiative_row_is_no_member_and_is_skipped(tmp_path):
    # 2018's list carries a row for the citizen initiatives (sponsor of the year's initiative bills), "District 99"
    body = ut_list(ROWS).replace("</table>", '<tr><th scope="row" class="rowheader">Citizen Initiative</th><td>Representative</td><td></td><td>99</td></tr></table>')
    r, j = ut(str(tmp_path), lists={URL("2019"): body})
    assert r.returncode == 0, r.stdout + r.stderr
    assert to(j, "pv1") == (P["kennedy"], "official_list", "surname_initials")


# Open States often stores the name a member goes by ("Mike Kennedy", "Gregg Buxton") where the list prints the legal one
# ("Kennedy, Michael S.", "Buxton, David G."). When no Open States person fits the row by name, the row's seat decides:
# exactly one person of the family name holds a membership in the row's chamber and district during the list's year, and
# that person's given name starts with an initial of the row's given names ("person_by": "seat").
SEAT_PEOPLE = {"mkennedy": ("Mike", "Kennedy", [("house", "27")]), "gbuxton": ("Gregg", "Buxton", [("senate", "20")]),
               "bkennedy": ("Bob", "Kennedy", [("house", "28")])}
SP = {k: f"ocd-person/{k}" for k in SEAT_PEOPLE}
SEAT_ROWS = [("Kennedy, Michael S.", "Representative", "27"), ("Buxton, David G.", "Senator", "20"), ("Kennedy, Robert", "Representative", "28")]
SEAT_VOTES = [("sv1", "Kennedy, M.", "vh", None), ("sv2", "Buxton, D. G.", "vs", None), ("sv3", "Kennedy, R.", "vh", None)]


def ut_seat(tmp, people=None, end=None, extra=()):
    people = people or SEAT_PEOPLE
    pids = {k: f"ocd-person/{k}" for k in people}
    data = base_rows(people, pids, "2019", "2019 Utah Session", SEAT_VOTES, "2019-02-20")
    for e in data["voteevent"]:
        e["organization_id"] = "senate" if e["id"] == "vs" else "house"
    data["votesource"] = [dict(id=f"src-{e}", note="", url=SRC[e], vote_event_id=e) for e in ("vh", "vs")]
    for m in data["membership"]:
        m["start_date"], m["end_date"] = "2013-01-01", end
    data["membership"] += list(extra)
    return run(tmp, "ut", data, {URL("2019"): ut_list(SEAT_ROWS)})


def test_ut_no_name_fits_and_the_seat_in_the_lists_year_decides(tmp_path):
    r, j = ut_seat(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["sv1"] == {"session": "2019", "from": None, "to": SP["mkennedy"], "by": "official_list", "rule": "surname_initials",
                                 "person_by": "seat"}
    assert to(j, "sv2") == (SP["gbuxton"], "official_list", "surname_initials")          # "Gregg": the row's second initial
    assert to(j, "sv3") is None                                                            # "Bob" for "Robert": no initial fits


def test_ut_the_seat_reading_needs_the_year_and_the_initial(tmp_path):
    r, j = ut_seat(str(tmp_path), end="2018-12-31")                                       # every membership ended before 2019
    assert r.returncode == 0, r.stdout + r.stderr
    assert to(j, "sv1") is None and to(j, "sv2") is None
    people = {**SEAT_PEOPLE, "mkennedy": ("Thomas", "Kennedy", [("house", "27")])}
    _, j = ut_seat(str(tmp_path / "t"), people=people)
    assert to(j, "sv1") is None                                                            # "Thomas": no initial of "Michael S."


def test_ut_the_seat_reading_refuses_two_people_in_the_seat(tmp_path):
    people = {**SEAT_PEOPLE, "mkennedy2": ("Mikey", "Kennedy", [("house", "27")])}
    _, j = ut_seat(str(tmp_path), people=people)
    assert to(j, "sv1") is None


def test_ut_a_special_session_reads_its_years_list(tmp_path):
    votes = [("pv1", "Kennedy, M.", "vh", None)]
    for ident in ("2018S2", "2021S1H"):
        year = ident[:4]
        r, j = ut(str(tmp_path / ident), votes=votes, ident=ident, year=year)
        assert r.returncode == 0, r.stdout + r.stderr
        assert to(j, "pv1") == (P["kennedy"], "official_list", "surname_initials")
        assert [x["url"] for x in j["official_lists"][ident]] == [URL(year)]
