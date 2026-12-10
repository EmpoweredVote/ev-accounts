"""pytest for convert.py --override-routes in Colorado, Hawaii and Minnesota: a dump vote with no person id, linked
through the legislature's own member list (ADR 0010 § 5, "A vote with no person id", extended 2026-12-08, task 43).

These legislatures' lists do not print the roll call's label, so the label is read as a family name plus the initials it
prints ("Rhoads", "K. Rhoads", "Lee, C.", "Valdez A.", "Fevella." with Hawaii's stray period). A vote links,
`by: "official_list"`, only when:
  1. the family name and every printed initial fit exactly one row of the list, in the roll call's chamber (Hawaii and
     Minnesota keep one list per chamber; Colorado's one list for both is read whole);
  2. that row's names and district fit exactly one Open States person;
  3. no label of another family name gives the same person in the session;
  4. a name_overrides.json entry for the row wins.
A cut ("Fevell") or joined ("J.Keohokalole") label fits no row. A made-up extract; nothing outside a temporary folder
is read or written."""
import hashlib, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
CONVERT = os.path.join(HERE, "convert.py")
sys.path.insert(0, HERE)
from test_convert_person_override import COLS  # noqa: E402  the extract's columns, one copy

# ── Hawaii ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
HI_URL = {c: f"https://data.capitol.hawaii.gov/legislature/legislators.aspx?chamber={c}&year=2019" for c in "HS"}
HI_PEOPLE = {  # key: (given, family, [(org, district)])
    "rhoads": ("Karl", "Rhoads", [("senate", "13")]),
    "fevella": ("Kurt", "Fevella", [("senate", "19")]),
    "clee": ("Chris", "Lee", [("senate", "25")]),
    "mlee": ("Matthew", "Lee", [("house", "51")]),
    "kim": ("Donna", "Kim", [("senate", "14")]),
    "kkim": ("Ken", "Kim", [("senate", "9")]),
    "keo": ("Jarrett", "Keohokalole", [("senate", "24")]),
    "tam1": ("Adrian", "Tam", [("house", "22")]),
    "tam2": ("Adrian", "Tam", [("house", "22")]),     # a second Open States record for the same member
    "belatti": ("Della Au", "Belatti", [("house", "24")]),
    "wakai": ("Glenn", "Wakai", [("senate", "15")]),
    "okimoto": ("Gene", "Ward", [("house", "17")]),
}
HP = {k: f"ocd-person/{k}" for k in HI_PEOPLE}


def hi_card(family_given, district, chamber):
    return f'<h2 class="x"><strong>{family_given} (D)</strong></h2><div>{"Senate" if chamber == "S" else "House"} District {district}</div>'


def hi_list(chamber, cards, year="2019"):
    return (f'<select name="ctl00$MainContent$DropDownListYear"><option selected="selected" value="{year}">{year}</option></select>'
            + "".join(hi_card(n, d, chamber) for n, d in cards))


HI_SENATE = [("Rhoads, Karl", 13), ("Fevella, Kurt", 19), ("Lee, Chris", 25), ("Kim, Donna Mercado", 14), ("Kim, Ken", 9),
             ("Keohokalole, Jarrett", 24), ("Wakai, Glenn", 15)]
HI_HOUSE = [("Lee, Matthew", 51), ("Tam, Adrian", 22), ("Belatti, Della Au", 24), ("Ward, Gene", 17)]

# (vote id, label, event, person id Open States gave): "vs" a Senate floor vote, "vh" a House floor vote.
HI_VOTES = [("pv1", "Rhoads", "vs", None), ("pv2", " K. Rhoads", "vs", None), ("pv3", "Fevella.", "vs", None),
            ("pv4", "Lee", "vs", None), ("pv5", "Lee, C.", "vs", None), ("pv6", "Kim", "vs", None), ("pv7", "D. Kim", "vs", None),
            ("pv8", "Fevell", "vs", None), ("pv9", "J.Keohokalole", "vs", None), ("pv10", "Tam", "vh", None),
            ("pv11", "Belatti", "vh", None), ("pv12", "Wakai", "vh", None), ("pv13", "Ward", "vh", None), ("pv14", "Wakai.", "vs", None),
            ("pv15", "Lee", "vh", None), ("pv16", "Rhoads", "vs", HP["rhoads"])]


def base_rows(people, pids, sess_ident, sess_name, votes, start):
    posts, members = [], []
    for k, (given, family, seats) in people.items():
        for i, (org, d) in enumerate(seats):
            posts.append(dict(id=f"{org}{d}", label=d, organization_id=org))
            members.append(dict(id=f"m-{k}-{i}", start_date="2017-01-10", end_date=None, organization_id=org, person_id=pids[k], post_id=f"{org}{d}"))
    posts = list({p["id"]: p for p in posts}.values())
    ev = lambda i, org: dict(id=i, identifier="", motion_text="Passed Third Reading", motion_classification="{passage}", start_date=start,
                             result="pass", bill_id="hb-1", legislative_session_id="s1", organization_id=org, order="1")
    events = sorted({e for _, _, e, _ in votes})
    return {
        "legislativesession": [dict(id="s1", identifier=sess_ident, name=sess_name, start_date=start, end_date=start)],
        "organization": [dict(id="leg", name="Legislature", classification="legislature"),
                         dict(id="house", name="House", classification="lower", parent_id="leg"),
                         dict(id="senate", name="Senate", classification="upper", parent_id="leg")],
        "post": posts,
        "person": [dict(id=pids[k], name=f"{g} {f}", family_name=f, given_name=g) for k, (g, f, _) in people.items()],
        "membership": members,
        "bill": [dict(id="hb-1", identifier="HB 1", title="t", classification="{bill}", from_organization_id="house", legislative_session_id="s1")],
        "billaction": [dict(id="a-1", description="Introduced", date=start, classification="{introduction}", order="1", bill_id="hb-1", organization_id="house")],
        "voteevent": [ev(e, "senate" if e == "vs" else "house") for e in events],
        "votesource": [],
        "personvote": [dict(id=i, option="yes", voter_name=lab, vote_event_id=e, voter_id=pid) for i, lab, e, pid in votes],
        "votecount": [dict(id=f"c-{e}", option="yes", value=str(sum(1 for v in votes if v[2] == e)), vote_event_id=e) for e in events],
    }


def run(tmp, st, data, lists, overrides=None):
    """Write the extract, the work folder and each member list {url: body}; run --override-routes. -> (process, routes)."""
    J = f"ocd-jurisdiction/country:us/state:{st}/government"
    work = os.path.join(tmp, "work")
    x = os.path.join(work, "extracts", "2026-11", st)
    os.makedirs(x)
    for t, cols in COLS.items():
        cs = cols.split(",")
        with open(os.path.join(x, t + ".tsv"), "w") as f:
            f.write("\t".join(cs) + "\n")
            for r in data.get(t, []):
                r = {"jurisdiction_id": J, "extras": "{}", **r}
                f.write("\t".join(r.get(c) if r.get(c) is not None else "\\N" for c in cs) + "\n")
    json.dump({"dump": "test", "month": "2026-11", "state": st, "jurisdiction": J, "extracted_at": "2026-11-15T00:00:00+00:00"},
              open(os.path.join(x, "extract.json"), "w"))
    json.dump({"_note": "test", **(overrides or {})}, open(os.path.join(work, "name_overrides.json"), "w"))
    raw = os.path.join(work, "supplements", st.upper(), "raw")
    os.makedirs(raw)
    for url, body in lists.items():
        with open(os.path.join(raw, hashlib.sha256(url.encode()).hexdigest()[:24]), "w") as f:
            f.write(body)
    out = os.path.join(tmp, "routes.json")
    os.makedirs(os.path.join(tmp, "legiscan"), exist_ok=True)
    r = subprocess.run([sys.executable, "-I", CONVERT, x, "--work", work, "--legiscan-root", os.path.join(tmp, "legiscan"), "--override-routes", out],
                       capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1"})
    return r, (json.load(open(out)) if os.path.exists(out) else None)


def hi(tmp, senate=None, house=None, overrides=None, votes=None):
    data = base_rows(HI_PEOPLE, HP, "2019 Regular Session", "2019 Regular Session", votes or HI_VOTES, "2019-03-05")
    lists = {}
    if senate is not False:
        lists[HI_URL["S"]] = hi_list("S", senate or HI_SENATE)
    if house is not False:
        lists[HI_URL["H"]] = hi_list("H", house or HI_HOUSE)
    return run(tmp, "hi", data, lists, overrides)


def to(j, vid):
    v = j["votes"].get(vid)
    return v and (v["to"], v["by"], v.get("rule"))


def test_hi_a_family_name_one_row_carries_links_the_vote(tmp_path):
    r, j = hi(str(tmp_path))
    assert r.returncode == 0, r.stdout + r.stderr
    assert j["votes"]["pv1"] == {"session": "2019 Regular Session", "from": None, "to": HP["rhoads"], "by": "official_list", "rule": "surname"}


def test_hi_the_same_member_printed_two_ways_is_one_label(tmp_path):
    _, j = hi(str(tmp_path))
    assert to(j, "pv2") == (HP["rhoads"], "official_list", "surname_initials")   # " K. Rhoads" and "Rhoads": both link
    assert to(j, "pv14") == (HP["wakai"], "official_list", "surname")             # "Wakai." (the sentence's period)
    assert to(j, "pv3") == (HP["fevella"], "official_list", "surname")


def test_hi_a_family_name_two_rows_share_links_no_one_unless_an_initial_tells_them_apart(tmp_path):
    _, j = hi(str(tmp_path))
    assert to(j, "pv6") is None                                                    # "Kim": two senators
    assert to(j, "pv4") == (HP["clee"], "official_list", "surname")              # "Lee": one senator (Matthew Lee is House)
    assert to(j, "pv5") == (HP["clee"], "official_list", "surname_initials")     # "Lee, C."
    assert to(j, "pv7") == (HP["kim"], "official_list", "surname_initials")      # "D. Kim": Donna Mercado Kim


def test_hi_a_cut_or_joined_label_links_no_one(tmp_path):
    _, j = hi(str(tmp_path))
    assert to(j, "pv8") is None and to(j, "pv9") is None


def test_hi_only_the_roll_calls_chamber_is_read(tmp_path):
    _, j = hi(str(tmp_path))
    assert to(j, "pv12") is None                                                   # "Wakai" on a House vote: a senator
    assert to(j, "pv15") == (HP["mlee"], "official_list", "surname")              # "Lee" on a House vote: one House Lee


def test_hi_two_open_states_records_for_one_member_link_no_one(tmp_path):
    _, j = hi(str(tmp_path))
    assert to(j, "pv10") is None


def test_hi_given_names_of_two_words_and_a_mismatched_name_or_district(tmp_path):
    _, j = hi(str(tmp_path))
    assert to(j, "pv11") == (HP["belatti"], "official_list", "surname")          # "Della Au" both sides
    assert to(j, "pv13") == (HP["okimoto"], "official_list", "surname")
    _, j = hi(str(tmp_path / "d"), house=[("Lee, Matthew", 51), ("Tam, Adrian", 22), ("Belatti, Della Au", 24), ("Ward, Gene", 18)])
    assert to(j, "pv13") is None                                                   # district 18: Open States gives 17
    _, j = hi(str(tmp_path / "n"), house=[("Lee, Matthew", 51), ("Tam, Adrian", 22), ("Belatti, Della Au", 24), ("Ward, Eugene", 17)])
    assert to(j, "pv13") is None                                                   # another given name


def test_hi_a_hand_checked_entry_wins(tmp_path):
    r, j = hi(str(tmp_path), overrides={"HI:2019 Regular Session:S:Fevell": HP["fevella"], "HI:2019 Regular Session:S:Rhoads": HP["wakai"]})
    assert r.returncode == 0, r.stdout + r.stderr
    assert to(j, "pv8") == (HP["fevella"], "label", None)
    assert to(j, "pv1") == (HP["wakai"], "label", None)
    assert "official list disagrees with name_overrides.json: 2019 Regular Session S Rhoads" in r.stdout


def test_hi_a_vote_with_a_person_id_is_left_alone(tmp_path):
    _, j = hi(str(tmp_path))
    assert "pv16" not in j["votes"]


def test_hi_the_routes_file_records_both_lists_by_their_bytes(tmp_path):
    _, j = hi(str(tmp_path))
    got = j["official_lists"]["2019 Regular Session"]
    raw = os.path.join(str(tmp_path), "work", "supplements", "HI", "raw")
    want = []
    for c in "HS":
        p = os.path.join(raw, hashlib.sha256(HI_URL[c].encode()).hexdigest()[:24])
        want.append({"url": HI_URL[c], "path": p, "sha256": hashlib.sha256(open(p, "rb").read()).hexdigest()})
    assert got == want
    assert j["counts"]["votes by official_list"] == 10


def test_hi_without_either_list_nothing_is_linked_and_the_run_says_so(tmp_path):
    # the control: the fixture's votes carry no person id, so every link above comes from the lists
    r, j = hi(str(tmp_path), house=False)
    assert r.returncode == 0, r.stdout + r.stderr
    assert not any(v["by"] == "official_list" for v in j["votes"].values())
    assert f"no member list on disk for HI 2019 Regular Session ({HI_URL['H']})" in r.stdout


def test_hi_a_list_of_another_year_stops_the_run(tmp_path):
    data = base_rows(HI_PEOPLE, HP, "2019 Regular Session", "2019 Regular Session", HI_VOTES, "2019-03-05")
    r, _ = run(str(tmp_path), "hi", data, {HI_URL["S"]: hi_list("S", HI_SENATE, year="2020"), HI_URL["H"]: hi_list("H", HI_HOUSE)})
    assert r.returncode != 0 and "the member list is of 2020, not 2019" in (r.stdout + r.stderr)


def test_hi_swapped_family_names_on_the_list_move_the_links(tmp_path):
    # the tamper the gate must catch: two senators' family names traded on the list. Fevella's district then fits no
    # one named Rhoads, so neither label links: a swapped list never links a vote to the wrong member silently.
    senate = [("Fevella, Karl", 13), ("Rhoads, Kurt", 19)] + HI_SENATE[2:]
    _, j = hi(str(tmp_path), senate=senate)
    assert to(j, "pv1") is None and to(j, "pv3") is None
    assert to(j, "pv5") == (HP["clee"], "official_list", "surname_initials")    # nothing else moved


# ── Colorado: one list for both chambers ─────────────────────────────────────────────────────────────────────────────
CO_URL = "https://leg.colorado.gov/legislators?sess=2019a"
CO_PEOPLE = {"avaldez": ("Alex", "Valdez", [("house", "5")]), "dvaldez": ("Donald", "Valdez", [("house", "62")]),
             "exum": ("Tony", "Exum", [("house", "17")]), "winter": ("Faith", "Winter", [("house", "35"), ("senate", "25")])}
CP = {k: f"ocd-person/{k}" for k in CO_PEOPLE}


def co_list(rows, session="2019 Regular Session"):
    return (f'<select><option selected="selected">{session}</option></select>' + "".join(
        f'<tr class="mb-0"><td data-label="Title"> <span>{t}</span> </td> <th scope="row" data-label="Name" class="font-400"> <span> '
        f'<a data-turbo="false" class="link-primary" href="/legislators/{n.lower().replace(", ", "-")}">{n}</a> </span> </th> '
        f'<td data-label="District"> <span>{d}</span> </td></tr>' for t, n, d in rows))


CO_ROWS = [("Representative", "Valdez, Alex", "5"), ("Representative", "Valdez, Donald", "62"), ("Representative", "Exum, Tony", "17"),
           ("Senator", "Winter, Faith", "25")]   # Winter's title is her present one: she sat in the House in 2019
CO_VOTES = [("cv1", "Valdez", "vh", None), ("cv2", "Valdez A.", "vh", None), ("cv3", "Exum", "vh", None), ("cv4", "Winter", "vh", None)]


def test_co_reads_the_whole_list_and_the_initial_after_the_name(tmp_path):
    data = base_rows(CO_PEOPLE, CP, "2019A", "2019 Regular Session", CO_VOTES, "2019-03-28")
    r, j = run(str(tmp_path), "co", data, {CO_URL: co_list(CO_ROWS)})
    assert r.returncode == 0, r.stdout + r.stderr
    assert to(j, "cv1") is None                                                    # two Valdezes
    assert to(j, "cv2") == (CP["avaldez"], "official_list", "surname_initials")
    assert to(j, "cv3") == (CP["exum"], "official_list", "surname")
    assert to(j, "cv4") == (CP["winter"], "official_list", "surname")             # the list's title is not read
    assert j["official_lists"]["2019A"][0]["url"] == CO_URL


def test_co_a_list_of_another_session_stops_the_run(tmp_path):
    data = base_rows(CO_PEOPLE, CP, "2019A", "2019 Regular Session", CO_VOTES, "2019-03-28")
    r, _ = run(str(tmp_path), "co", data, {CO_URL: co_list(CO_ROWS, session="2020 Regular Session")})
    assert r.returncode != 0 and "not this session" in (r.stdout + r.stderr)


# ── Minnesota: the LRL list per chamber and Legislature ──────────────────────────────────────────────────────────────
MN_URL = {c: f"https://www.lrl.mn.gov/legdb/results?search=session&gender=all&sess=91&body={b}" for c, b in (("H", "house"), ("S", "senate"))}
MN_PEOPLE = {"cjohnson": ("Carl", "Johnson", [("house", "44B")]), "bjohnson": ("Brian", "Johnson", [("house", "32A")]),
             "olson": ("Liz", "Olson", [("house", "7B")]), "bolson": ("Bjorn", "Olson", [("senate", "22")]),
             "murphy": ("Erin", "Murphy", [("house", "64A"), ("senate", "64")])}
MP = {k: f"ocd-person/{k}" for k in MN_PEOPLE}


def mn_list(chamber, rows):
    body = "House" if chamber == "H" else "Senate"
    return (f'<span id="ctl00_Main_Label_results">{len(rows)} records matched session search for:<b><br />Session = 91st (2019-2020)<br />Body = {body}</b></span>'
            + "".join(f'<tr><td><a id="r{i}" href="fulldetail.aspx?ID={100 + i}">{n} </a> <span id="r{i}_Label_othername">{o}</span></td>'
                      f'<td><span id="r{i}_Label_svc"> {svc}</span></td></tr>' for i, (n, o, svc) in enumerate(rows)))


# Carl Johnson's second stint (another district) is outside the 91st Legislature: only 44B is his district here
MN_HOUSE = [("Johnson, Carl", "", "House 2019-2022 (District 44B); House 2023-Present (District 45B)"), ("Johnson, Brian", "", "House 2013-2022 (District 32A)"),
            ("Olson, Liz", "", "House 2017-2020 (District 7B)"), ("Murphy, Erin", "", "House 2007-2012 (District 64A); House 2019-2020 (District 64A); Senate 2023-Present (District 64)")]
MN_SENATE = [("Olson, Bjorn", "", "Senate 2023-Present (District 22)")]
MN_VOTES = [("mv1", "Johnson", "vh", None), ("mv2", "Johnson, C.", "vh", None), ("mv3", "Olson", "vh", None), ("mv4", "Murphy, E.", "vh", None)]


def test_mn_reads_the_initial_and_the_district_of_this_legislature(tmp_path):
    data = base_rows(MN_PEOPLE, MP, "2019-2020", "2019-2020 Regular Session", MN_VOTES, "2020-02-27")
    r, j = run(str(tmp_path), "mn", data, {MN_URL["H"]: mn_list("H", MN_HOUSE), MN_URL["S"]: mn_list("S", MN_SENATE)})
    assert r.returncode == 0, r.stdout + r.stderr
    assert to(j, "mv1") is None
    assert to(j, "mv2") == (MP["cjohnson"], "official_list", "surname_initials")
    assert to(j, "mv3") == (MP["olson"], "official_list", "surname")              # the House's Olson, not the senator
    assert to(j, "mv4") == (MP["murphy"], "official_list", "surname_initials")
