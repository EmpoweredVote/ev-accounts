"""pytest for convert.py --override-routes in North Dakota: a dump vote with no person id, linked through the Legislative
Branch's own member list for the Assembly (ADR 0010 § 5, "A vote with no person id"; North Dakota added 2026-12-09, 4x ND
follow-ups item 3).

The 65th Assembly's dump votes with no person id carry the family name the journal prints, with an initial where two
members of a chamber share it ("Anderson, B.", "Nelson, J.", "Klein"; 27,683 votes). ndlegis.gov lists each Assembly's
members by district (assembly/65-2017/regular/members/members-by-district: chamber, full name, district), kept by hand in
supplements/ND/raw/ under the sha256 of its address. The label is read as for Colorado, Hawaii and Minnesota: the family
name and every printed initial fit exactly one row in the roll call's chamber, and that row's names and district fit
exactly one Open States person. A made-up extract; nothing outside a temporary folder is read or written."""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from test_convert_member_list_routes import base_rows, run, to  # noqa: E402

ND_URL = "https://ndlegis.gov/assembly/65-2017/regular/members/members-by-district"
PEOPLE = {  # key: (given, family, [(org, district)])
    "bert": ("Bert", "Anderson", [("house", "2")]),
    "dick": ("Dick", "Anderson", [("house", "6")]),
    "howard": ("Howard C.", "Anderson", [("senate", "8")]),
    "jon": ("Jon", "Nelson", [("house", "14")]),
    "carolyn": ("Carolyn C.", "Nelson", [("senate", "21")]),
    "dan": ("Dan", "Ruby", [("house", "38")]),
    "matt": ("Matthew", "Ruby", [("house", "40")]),
    "hat1": ("Patrick", "Hatlestad", [("house", "1")]),
    "hat2": ("Patrick R.", "Hatlestad", [("house", "1")]),   # a second Open States record for the same member
    "klein": ("Jerry", "Klein", [("senate", "14")]),
    "bellew": ("Larry", "Bellew", [("house", "38")]),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}
ROWS = [  # (district, chamber word, printed name)
    ("2", "Representative", "Bert Anderson"), ("6", "Representative", "Dick Anderson"),
    ("8", "Senator", "Howard C. Anderson, Jr."), ("14", "Representative", "Jon O. Nelson"), ("21", "Senator", "Carolyn C. Nelson"),
    ("38", "Representative", "Dan Ruby"), ("40", "Representative", "Matthew Ruby"), ("1", "Representative", "Patrick R. Hatlestad"),
    ("14", "Senator", "Jerry Klein"), ("38", "Representative", "Larry Bellew")]

# (vote id, label, event, person id Open States gave): "vs" a Senate vote, "vh" a House vote
VOTES = [("pv1", "Anderson, B.", "vh", None), ("pv2", "Anderson", "vs", None), ("pv3", "Nelson", "vs", None),
         ("pv4", "Nelson, J.", "vh", None), ("pv5", "Ruby", "vh", None), ("pv6", "Ruby, M.", "vh", None),
         ("pv7", "Hatlestad", "vh", None), ("pv8", "Speaker Bellew", "vh", None), ("pv9", "Klein", "vs", None),
         ("pv10", "Anderson", "vh", None), ("pv11", "Klein", "vh", None), ("pv12", "Anderson, D.", "vh", P["dick"])]


def item(d, chamber, name):
    return (f'<li class="member-item odd"><div class="member-wrapper"><a href="/biography/x"><div class="strong member-chamber">{chamber}</div>'
            f'<div class="strong member-name">{name}</div></a><div class="district">\n      District {d} | <span class="sr-only">R</span>R </div></div></li>')


def nd_list(rows, n=65):
    return (f"<html><head><title>{n}th Legislative Assembly Members | North Dakota Legislative Branch</title></head><body>"
            + "".join(f'<h3><button id="ac-trigger-district-{d}-">District {d}</button></h3><ul>{item(d, c, nm)}</ul>' for d, c, nm in rows)
            + "</body></html>")


def nrun(tmp, rows=None, votes=None, overrides=None, body=None, lists=True):
    data = base_rows(PEOPLE, P, "65", "2017 North Dakota Regular Session", votes or VOTES, "2017-02-22")
    return run(tmp, "nd", data, {ND_URL: body if body is not None else nd_list(rows or ROWS)} if lists else {}, overrides)


def test_nd_family_name_and_initial_fit_one_row_in_the_chamber(tmp_path):
    r, j = nrun(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["pv1"] == {"session": "65", "from": None, "to": P["bert"], "by": "official_list", "rule": "surname_initials"}
    assert to(j, "pv4") == (P["jon"], "official_list", "surname_initials")   # the list prints "Jon O. Nelson"


def test_nd_a_family_name_alone_links_when_one_row_of_the_chamber_carries_it(tmp_path):
    _, j = nrun(str(tmp_path))
    assert to(j, "pv2") == (P["howard"], "official_list", "surname")   # "Howard C. Anderson, Jr.": the suffix is dropped
    assert to(j, "pv3") == (P["carolyn"], "official_list", "surname")
    assert to(j, "pv9") == (P["klein"], "official_list", "surname")


def test_nd_a_family_name_two_rows_of_the_chamber_share_links_no_one(tmp_path):
    _, j = nrun(str(tmp_path))
    assert "pv5" not in j["votes"]    # "Ruby": Dan and Matthew
    assert "pv10" not in j["votes"]   # "Anderson" in the House: Bert and Dick


def test_nd_the_chamber_comes_from_the_list(tmp_path):
    _, j = nrun(str(tmp_path))
    assert "pv11" not in j["votes"]   # "Klein" on a House roll call: the one Klein row is a Senator


def test_nd_two_open_states_records_for_one_member_are_refused(tmp_path):
    _, j = nrun(str(tmp_path))
    assert "pv7" not in j["votes"]


def test_nd_a_title_or_a_vote_with_a_person_id_is_not_linked(tmp_path):
    _, j = nrun(str(tmp_path))
    assert "pv8" not in j["votes"]    # "Speaker Bellew" fits no row
    assert "pv12" not in j["votes"]   # Open States gave a person id


def test_nd_an_initial_must_start_the_rows_given_name(tmp_path):
    _, j = nrun(str(tmp_path))
    assert to(j, "pv6") == (P["matt"], "official_list", "surname_initials")
    _, j = nrun(os.path.join(str(tmp_path), "b"), votes=[("pv1", "Anderson, X.", "vh", None)])
    assert "pv1" not in j["votes"]


def test_nd_a_list_of_another_assembly_stops_the_run(tmp_path):
    r, _ = nrun(str(tmp_path), body=nd_list(ROWS, n=66))
    assert r.returncode != 0 and "not the 65th" in r.stdout + r.stderr


def test_nd_a_member_the_reader_cannot_read_stops_the_run(tmp_path):
    body = nd_list(ROWS).replace("District 6 |", "District six |")
    r, _ = nrun(str(tmp_path), body=body)
    assert r.returncode != 0 and "cannot read" in r.stdout + r.stderr


def test_nd_no_list_on_disk_links_no_one(tmp_path):
    r, j = nrun(str(tmp_path), lists=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert not [v for v in j["votes"].values() if v["by"] == "official_list"]
    assert "no member list on disk" in r.stdout


def test_nd_the_routes_name_the_list_by_its_bytes(tmp_path):
    _, j = nrun(str(tmp_path))
    lists = j["official_lists"]["65"]
    assert [x["url"] for x in (lists if isinstance(lists, list) else [lists])] == [ND_URL]


def test_nd_the_real_pages_are_read_whole(tmp_path):
    """The record reader's fixtures (src/lib/__fixtures__/stateRollCall): 65th 142 members, 69th 148 (subdistricts 4A/4B)."""
    fx = os.path.join(HERE, "..", "..", "..", "src", "lib", "__fixtures__", "stateRollCall")
    for n, f, want in ((65, "nd-65-2017-members.html", 142), (69, "nd-69-2025-members.html", 148)):
        body = open(os.path.join(fx, f), encoding="utf-8").read()
        url = f"https://ndlegis.gov/assembly/{n}-{2017 + 2 * (n - 65)}/regular/members/members-by-district"
        data = base_rows(PEOPLE, P, str(n), "s", [("pv1", "Klein", "vs", None)], "2017-02-22")
        r, j = run(os.path.join(str(tmp_path), str(n)), "nd", data, {url: body})
        assert r.returncode == 0, r.stdout + r.stderr
        assert body.count('class="member-item') == want
