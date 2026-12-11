"""pytest for convert.py --override-routes in Kansas: a dump vote with no person id, linked through the Legislature's own
member list (ADR 0010 § 5, "A vote with no person id"; Kansas added 2026-12-10, bill-history follow-ups run 4, 9x KS).

The dump leaves some Kansas voters of 2017-2018 ... 2021S1 with no person id and prints each as the Legislature's member
list prints the member ("Thompson", "Ryckman", "Lee" for Rep. Lee-Hahn); where it lost the family name of a label with an
initial ("Smith, A.") it prints only the initial ("A."), which must never link. The list is the biennium's members page,
kslegislature.org/<li>/<biennium>/members/ (both chambers: "Rep. Smith, A." linked to the member's page
.../members/rep_smith_adam_1/; no district). The host no longer serves past bienniums, so the list is the Wayback Machine's
raw (id_) capture taken just after the biennium. A vote links, `by: "official_list"`, only when:
  1. the label is the printed label of exactly one row, in the roll call's chamber (the whole list when the roll call is
     filed under the whole legislature, as all of 2017-2018 is);
  2. that row's family and given names (from its page address) fit exactly one Open States person who holds a seat in the
     row's chamber during the session; when no person fits by name (Sen. "ronald" Ryckman is Open States' "Ron"), exactly
     one person of the family name with that seat and the given name's initial ("person_by": "seat");
  3. no other label gives the same person in the session;
  4. a name_overrides.json entry for the row wins.
A special session reads its biennium's list. A made-up extract; nothing outside a temporary folder is read or written."""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from test_convert_member_list_routes import base_rows, run, to  # noqa: E402

CAPTURES = {"li_2018": ("20190118121022", "kslegislature.org", "b2017_18"), "li_2020": ("20210117121257", "kslegislature.org", "b2019_20"),
            "li_2022": ("20230117145314", "www.kslegislature.org", "b2021_22")}


def url(li):
    ts, host, b = CAPTURES[li]
    return f"https://web.archive.org/web/{ts}id_/http://{host}/{li}/{b}/members/"


PEOPLE = {  # key: (given, family, [(org, district)])
    "kthompson": ("Kent", "Thompson", [("house", "9")]),
    "mthompson": ("Mike", "Thompson", [("senate", "10")]),
    "jkelly": ("Jim", "Kelly", [("house", "11")]),
    "lkelly": ("Laura", "Kelly", [("senate", "18")]),
    "asmith": ("Adam", "Smith", [("house", "120")]),
    "esmith": ("Eric", "Smith", [("house", "76")]),
    "ryckman": ("Ron", "Ryckman", [("house", "78")]),
    "ryckmansen": ("Ron", "Ryckman", [("senate", "38")]),     # the list's Sen. Ryckman is "ronald": found by the seat
    "wolfemoore": ("Kathy", "Wolfe Moore", [("house", "36")]),
    "leehahn": ("Tatum", "Lee-Hahn", [("house", "85")]),
    "owens": ("Stephen", "Owens", [("house", "74")]),
    "collins1": ("Ken", "Collins", [("house", "2")]),
    "collins2": ("Ken", "Collins", [("house", "2")]),         # a second Open States record for the same member
    "esau": ("Charlotte", "Esau", [("house", "14")]),
}
P = {k: f"ocd-person/{k}" for k in PEOPLE}


def ks_list(li, rows, b=None):
    b = b or CAPTURES[li][2]
    items = "".join(f'<li class="module-item">\n  <a class="module-image" href="/{li}/{b}/members/{slug}/"><img alt="" src="/{li}/s/images/pics/{slug}.jpg" /></a>\n'
                    f'  <a class="module-title" href="/{li}/{b}/members/{slug}/">{shown}</a>\n</li>\n' for slug, shown in rows)
    return f"<html><h1>Legislators</h1><h3>House</h3><ul>{items}</ul></html>"


ROWS = [("rep_thompson_kent_1", "Rep. Thompson"), ("rep_kelly_jim_1", "Rep. Kelly"), ("rep_smith_adam_1", "Rep. Smith, A."),
        ("rep_smith_eric_1", "Rep. Smith, E."), ("rep_ryckman_jr_ron_1", "Rep. Ryckman"), ("rep_wolfe_moore_kathy_1", "Rep. Wolfe Moore"),
        ("rep_leehahn_tatum_1", "Rep. Lee"), ("rep_owens_stephen_1", "Rep. Owens"), ("rep_collins_ken_1", "Rep. Collins"),
        ("rep_esau_charlotte_1", "Rep. Esau"), ("sen_thompson_mike_1", "Sen. Thompson"), ("sen_kelly_laura_1", "Sen. Kelly"),
        ("sen_ryckman_ronald_1", "Sen. Ryckman")]

# (vote id, label, event, person id Open States gave): "vh" a House roll call, "vs" a Senate roll call
VOTES = [("pv1", "Owens", "vh", None), ("pv2", "Thompson", "vh", None), ("pv3", "Thompson", "vs", None), ("pv4", "Kelly", "vh", None),
         ("pv5", "Kelly", "vs", None), ("pv6", "A.", "vh", None), ("pv7", "E.", "vh", None), ("pv8", "Ryckman", "vh", None),
         ("pv9", "Wolfe", "vh", None), ("pv10", "Collins", "vh", None), ("pv11", "Esau", "vh", None), ("pv12", "Owens", "vh", P["owens"]),
         ("pv13", "Lee", "vh", None), ("pv14", "Ryckman", "vs", None)]


def ks(tmp, votes=None, overrides=None, li="li_2020", ident="2019-2020", got=None, whole=False, people=None, end=None):
    people = people or PEOPLE
    pids = {k: f"ocd-person/{k}" for k in people}
    data = base_rows(people, pids, ident, f"{ident} Regular Session", votes or VOTES, "2019-03-05")
    data["legislativesession"][0]["end_date"] = "2020-05-21"
    for e in data["voteevent"]:
        e["organization_id"] = "leg" if whole else "senate" if e["id"] == "vs" else "house"
    for m in data["membership"]:
        m["start_date"], m["end_date"] = "2017-01-09", end
    return run(tmp, "ks", data, {url(li): ks_list(li, ROWS)} if got is None else got, overrides)


def test_ks_a_label_one_row_of_the_chamber_prints_links_the_vote(tmp_path):
    r, j = ks(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["pv1"] == {"session": "2019-2020", "from": None, "to": P["owens"], "by": "official_list", "rule": "label"}
    assert to(j, "pv11") == (P["esau"], "official_list", "label")
    assert to(j, "pv8") == (P["ryckman"], "official_list", "label")                    # "rep_ryckman_jr_ron": the suffix is dropped
    assert to(j, "pv13") == (P["leehahn"], "official_list", "label")                   # the list prints Lee-Hahn as "Lee"
    assert [x["url"] for x in j["official_lists"]["2019-2020"]] == [url("li_2020")]


def test_ks_a_floor_vote_reads_only_its_chamber(tmp_path):
    _, j = ks(str(tmp_path))
    assert to(j, "pv2") == (P["kthompson"], "official_list", "label")
    assert to(j, "pv3") == (P["mthompson"], "official_list", "label")
    assert to(j, "pv4") == (P["jkelly"], "official_list", "label")
    assert to(j, "pv5") == (P["lkelly"], "official_list", "label")


def test_ks_no_name_fits_and_the_seat_in_the_session_decides(tmp_path):
    _, j = ks(str(tmp_path))
    assert j["votes"]["pv14"] == {"session": "2019-2020", "from": None, "to": P["ryckmansen"], "by": "official_list", "rule": "label",
                                  "person_by": "seat"}
    people = {**PEOPLE, "ryckmansen": ("Tom", "Ryckman", [("senate", "38")])}            # no initial of "ronald"
    _, j = ks(str(tmp_path / "t"), people=people)
    assert to(j, "pv14") is None


def test_ks_a_roll_call_filed_under_the_whole_legislature_reads_the_whole_list(tmp_path):
    # 2017-2018: every roll call is filed under the legislature, so a label both chambers print links no one
    _, j = ks(str(tmp_path), whole=True, li="li_2018", ident="2017-2018",
              got={url("li_2018"): ks_list("li_2018", ROWS)})
    assert to(j, "pv2") is None and to(j, "pv3") is None and to(j, "pv4") is None and to(j, "pv5") is None
    assert to(j, "pv1") == (P["owens"], "official_list", "label")
    assert [x["url"] for x in j["official_lists"]["2017-2018"]] == [url("li_2018")]


def test_ks_a_bare_initial_a_shared_family_name_or_part_of_one_links_no_one(tmp_path):
    _, j = ks(str(tmp_path), votes=VOTES + [("pv15", "Smith", "vh", None), ("pv16", "Moore", "vh", None)])
    assert to(j, "pv6") is None and to(j, "pv7") is None                                 # "A.", "E.": Smith's initials alone
    assert to(j, "pv15") is None                                                           # two Smiths
    assert to(j, "pv9") is None and to(j, "pv16") is None                                # "Wolfe Moore" is one printed label


def test_ks_two_open_states_records_for_one_member_link_no_one(tmp_path):
    _, j = ks(str(tmp_path))
    assert to(j, "pv10") is None


def test_ks_the_person_must_hold_a_seat_in_the_rows_chamber_during_the_session(tmp_path):
    r, j = ks(str(tmp_path), end="2018-12-31")                                            # every seat ended before 2019
    assert r.returncode == 0, r.stdout + r.stderr
    assert not any(v["by"] == "official_list" for v in j["votes"].values())
    people = {**PEOPLE, "owens": ("Stephen", "Owens", [("senate", "74")])}               # Owens only ever in the Senate
    _, j = ks(str(tmp_path / "t"), people=people)
    assert to(j, "pv1") is None


def test_ks_a_vote_with_a_person_id_is_left_alone_and_an_entry_wins(tmp_path):
    r, j = ks(str(tmp_path), overrides={"KS:2019-2020:H:Esau": P["owens"]})
    assert r.returncode == 0, r.stdout + r.stderr
    assert "pv12" not in j["votes"]
    assert to(j, "pv11") == (P["owens"], "label", None)
    assert "official list disagrees with name_overrides.json: 2019-2020 H Esau" in r.stdout


def test_ks_without_the_list_nothing_is_linked_and_the_run_says_so(tmp_path):
    # the control: the fixture's votes carry no person id, so every link above comes from the list
    r, j = ks(str(tmp_path), got={})
    assert r.returncode == 0, r.stdout + r.stderr
    assert not any(v["by"] == "official_list" for v in j["votes"].values())
    assert "no member list on disk for KS 2019-2020" in r.stdout


def test_ks_a_special_session_reads_its_bienniums_list(tmp_path):
    for ident, li in (("2020S1", "li_2020"), ("2021S1", "li_2022")):
        r, j = ks(str(tmp_path / ident), votes=[("pv1", "Owens", "vh", None)], ident=ident, li=li)
        assert r.returncode == 0, r.stdout + r.stderr
        assert to(j, "pv1") == (P["owens"], "official_list", "label")
        assert [x["url"] for x in j["official_lists"][ident]] == [url(li)]


def test_ks_a_list_of_another_biennium_stops_the_run(tmp_path):
    r, _ = ks(str(tmp_path), got={url("li_2020"): ks_list("li_2018", ROWS)})
    assert r.returncode != 0 and "not the member list of li_2020" in (r.stdout + r.stderr)


def test_ks_a_row_the_reader_cannot_read_stops_the_run(tmp_path):
    bad = ROWS + [("sen_doe_jane_1", "Rep. Doe")]                                           # a senator's page printed "Rep."
    r, _ = ks(str(tmp_path), got={url("li_2020"): ks_list("li_2020", bad)})
    assert r.returncode != 0 and "cannot read" in (r.stdout + r.stderr)
    bad = ROWS + [("rep_doe_jane", "Rep. Doe")]                                             # a page address of another form
    r, _ = ks(str(tmp_path / "b"), got={url("li_2020"): ks_list("li_2020", bad)})
    assert r.returncode != 0 and "cannot read" in (r.stdout + r.stderr)
