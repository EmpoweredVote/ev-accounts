"""pytest for convert.py --override-routes in Idaho: a dump vote with no person id, linked through the Legislature's own
member list for the year (ADR 0010 § 5, "A vote with no person id"; Idaho added 2026-12-09, 4x ID follow-ups item 4).

Idaho's dump votes with no person id carry the family name the journal prints ("Anthon", "Den Hartog", "Harris"). The
Legislature's House and Senate membership pages list each year's members as cards ("Lori  Den Hartog (R)", the chamber's
e-mail address, "District 14"); the site no longer serves past years, so the list is the Wayback Machine's capture of each
page during the session, kept by hand in supplements/ID/raw/ under the sha256 of its address. The dump files many roll
calls under the wrong chamber (a senator's votes on "lower" roll calls), so both chambers' lists are read whole. A vote
links only when the family name fits exactly one card of the year and that card's names and district fit exactly one Open
States person. A made-up extract; nothing outside a temporary folder is read or written."""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from test_convert_member_list_routes import base_rows, run, to  # noqa: E402

TS = {"H": "20170202123448", "S": "20170204123950"}
URL = {c: f"https://web.archive.org/web/{TS[c]}id_/https://legislature.idaho.gov/{'house' if c == 'H' else 'senate'}/membership/" for c in "HS"}
PEOPLE = {  # key: (given, family, [(org, district)])
    "anthon": ("Kelly", "Anthon", [("senate", "27")]),
    "denhartog": ("Lori", "Den Hartog", [("senate", "22")]),
    "mharris": ("Mark", "Harris", [("senate", "32")]),
    "sharris": ("Steven", "Harris", [("house", "21A")]),
    "erp": ("Mat", "Erpelding", [("house", "19B")]),
    "clow": ("Lance", "Clow", [("house", "24A")]),
    "gannon": ("John", "Gannon", [("house", "17A")]),
    "gannon2": ("Margie", "Gannon", [("senate", "5")]),     # another Gannon, in another year
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}
HOUSE = [("Steven  C.  Harris", "sharris", "21A"), ("Mathew  W.  “Mat”  Erpelding", "merpelding", "19B"), ("Lance  W.  Clow", "lclow", "24A"),
         ("John  Gannon", "jgannon", "17A")]
SENATE = [("Kelly  Arthur  Anthon", "kanthon", "27"), ("Lori  Den Hartog", "ldenhartog", "22"), ("Mark  Harris", "mharris", "32")]

# (vote id, label, event, person id Open States gave): "vs" filed under the Senate, "vh" under the House
VOTES = [("pv1", "Anthon", "vh", None), ("pv2", "Den Hartog", "vs", None), ("pv3", "Harris", "vh", None), ("pv4", "Mr. Speaker", "vh", None),
         ("pv5", "Erpelding", "vh", None), ("pv6", "Clow", "vs", None), ("pv7", "Gannon", "vh", P["gannon"])]


def card(name, mail, d, chamber, y):
    """d: "21A" for a representative (District 21, House Seat A), "27" for a senator."""
    n, seat = d.rstrip("AB"), d[len(d.rstrip("AB")):]
    return (f'<p><strong>{name.replace(" ", "&nbsp;", 1)} </strong>(R) <br /><strong><a href="mailto:{mail}@{chamber}.idaho.gov">{mail}@{chamber}.idaho.gov</a></strong>'
            f'<br /> <a href="/legislators/membership/?yr={y}&#038;district={n}">District {n}</a> <br />'
            + (f'House Seat {seat}  <br />' if seat else '') + '1<sup>st</sup> term</p>')


def page(cards, chamber, y="2017"):
    return "<html><body>" + "".join(card(n, m, d, chamber, y) for n, m, d in cards) + "</body></html>"


def irun(tmp, house=None, senate=None, votes=None, ident="2017", overrides=None):
    data = base_rows(PEOPLE, P, ident, f"{ident} Regular Session", votes or VOTES, "2017-02-22")
    lists = {URL["H"]: house if house is not None else page(HOUSE, "house"), URL["S"]: senate if senate is not None else page(SENATE, "senate")}
    return run(tmp, "id", data, lists, overrides)


def test_id_a_family_name_one_card_of_the_year_carries_links_the_vote_in_either_chamber(tmp_path):
    r, j = irun(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["pv1"] == {"session": "2017", "from": None, "to": P["anthon"], "by": "official_list", "rule": "surname"}   # filed under the House
    assert to(j, "pv6") == (P["clow"], "official_list", "surname")                                                            # filed under the Senate


def test_id_a_two_word_family_name_is_read_from_the_card(tmp_path):
    _, j = irun(str(tmp_path))
    assert to(j, "pv2") == (P["denhartog"], "official_list", "surname")


def test_id_a_family_name_on_two_cards_links_no_one(tmp_path):
    _, j = irun(str(tmp_path))
    assert "pv3" not in j["votes"]   # "Harris": a representative and a senator


def test_id_a_nickname_on_the_card_meets_open_states_given_name(tmp_path):
    _, j = irun(str(tmp_path))
    assert to(j, "pv5") == (P["erp"], "official_list", "surname")   # card "Mathew W. “Mat” Erpelding", Open States "Mat"


def test_id_an_officer_title_or_a_vote_with_a_person_id_is_not_linked(tmp_path):
    _, j = irun(str(tmp_path))
    assert "pv4" not in j["votes"] and "pv7" not in j["votes"]


def test_id_a_page_of_another_year_stops_the_run(tmp_path):
    r, _ = irun(str(tmp_path), house=page(HOUSE, "house", y="2018"))
    assert r.returncode != 0 and "not 2017" in r.stdout + r.stderr


def test_id_a_representatives_district_is_the_seat_open_states_names(tmp_path):
    # the card prints "District 24" and "House Seat A"; Open States' post is "24A". A House card with no seat is unreadable.
    _, j = irun(str(tmp_path))
    assert to(j, "pv6") == (P["clow"], "official_list", "surname")
    body = page(HOUSE, "house").replace("House Seat A  <br />", "", 1)
    r, _ = irun(os.path.join(str(tmp_path), "b"), house=body)
    assert r.returncode != 0 and "cannot read" in r.stdout + r.stderr


def test_id_a_page_of_the_other_chamber_stops_the_run(tmp_path):
    r, _ = irun(str(tmp_path), house=page(HOUSE, "senate"))
    assert r.returncode != 0 and "cannot read" in r.stdout + r.stderr


def test_id_a_capture_that_is_not_the_page_stops_the_run(tmp_path):
    r, _ = irun(str(tmp_path), senate="<html><title>429 Too Many Requests</title></html>")
    assert r.returncode != 0 and "holds no member" in r.stdout + r.stderr


def test_id_a_special_session_has_no_list(tmp_path):
    r, j = irun(str(tmp_path), ident="2020spcl")
    assert r.returncode == 0, r.stdout + r.stderr
    assert not [v for v in j["votes"].values() if v["by"] == "official_list"]
    assert "no member list on disk" in r.stdout
