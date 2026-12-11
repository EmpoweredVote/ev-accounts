"""pytest for convert.py --override-routes (task ID-8 step 6).

The Open States importer loads the dump's rows by the person Open States tied each to. convert.py --override-routes
lists, by Open States row id, the rows name_overrides.json moves to another person, so the importer can keep them with
convert.py's own rules: a label entry for a voter or sponsor with no person id (a sponsor row through the other-chamber
rule too), a person entry for a row tied to the wrong person. Rows another rule (the roster) settles are not listed.
Reuses the made-up extract of test_convert_person_override.py; nothing outside a temporary folder is read or written."""
import copy, hashlib, json, os, subprocess, sys

import test_convert_person_override as base

TAD, CARL, TOM, JON, ANN = base.TAD, base.CARL, base.TOM, base.JON, base.ANN
LABEL = {"ZZ:2019:H:Smithy": ANN}   # a House voter and sponsor printed "Smithy", no person id


def rows():
    r = copy.deepcopy(base.ROWS)
    r["personvote"] += [dict(id="pv6", option="no", voter_name="Smithy", vote_event_id="v19", voter_id=None),
                        # no person id, but the roster settles it (Ann Smith): not an override, so not listed
                        dict(id="pv7", option="no", voter_name="Smith", vote_event_id="v11", voter_id=None)]
    # a Senate bill's sponsor row: the label entry is for the House, reached by the other-chamber rule
    r["billsponsorship"] += [dict(id="p5", name="Smithy", entity_type="person", primary="f", classification="cosponsor", bill_id="sb1", person_id=None)]
    return r


def routes(tmp, overrides, extra=()):
    base.ROWS, saved = rows(), base.ROWS
    try:
        x = base.write_extract(tmp)
    finally:
        base.ROWS = saved
    work = os.path.join(tmp, "work")
    json.dump({"_note": "test", **overrides}, open(os.path.join(work, "name_overrides.json"), "w"))
    f = os.path.join(tmp, "routes.json")
    r = subprocess.run([sys.executable, "-I", base.CONVERT, x, "--work", work, "--legiscan-root", os.path.join(tmp, "legiscan"),
                        "--override-routes", f, *extra], capture_output=True, text=True, env={**os.environ, "OPENSTATES_NEW_REGISTRY": "1"})
    return r, f, work


def test_lists_each_row_an_override_moves_and_nothing_else(tmp_path):
    r, f, work = routes(str(tmp_path), {**base.SWAPS, **LABEL})
    assert r.returncode == 0, r.stdout + r.stderr
    j = json.load(open(f))
    assert j["votes"] == {
        "pv1": {"session": "2019", "from": TAD, "to": CARL, "by": "person"},
        "pv2": {"session": "2019", "from": TOM, "to": JON, "by": "person"},
        "pv6": {"session": "2019", "from": None, "to": ANN, "by": "label"},
    }
    assert j["sponsorships"] == {
        "p1": {"session": "2019", "from": TAD, "to": CARL, "by": "person"},
        "p2": {"session": "2019", "from": TOM, "to": JON, "by": "person"},
        "p3": {"session": "2019", "from": TOM, "to": JON, "by": "person"},
        "p5": {"session": "2019", "from": None, "to": ANN, "by": "label"},
    }
    assert j["counts"] == {"sponsorships by label": 1, "sponsorships by person": 3, "votes by label": 1, "votes by person": 2}
    # the importer refuses a file written for other overrides or another extract: both are recorded
    assert j["name_overrides_sha256"] and j["extract_meta"]["extracted_at"] == "2026-11-15T00:00:00+00:00"
    # a routes run writes no dataset folder and leaves the registry alone
    assert not os.path.exists(os.path.join(work, "id_registry.json"))


def test_one_entry_removed_its_rows_leave_the_file(tmp_path):
    # the control: the list follows name_overrides.json, row by row
    ovr = {**base.SWAPS, **LABEL}
    del ovr[f"ZZ:2019:person:{TOM}"]
    r, f, _ = routes(str(tmp_path), ovr)
    assert r.returncode == 0, r.stdout + r.stderr
    j = json.load(open(f))
    assert set(j["votes"]) == {"pv1", "pv6"} and set(j["sponsorships"]) == {"p1", "p5"}


def test_no_overrides_no_routes(tmp_path):
    r, f, _ = routes(str(tmp_path), {})
    assert r.returncode == 0, r.stdout + r.stderr
    j = json.load(open(f))
    assert j["votes"] == {} and j["sponsorships"] == {} and "no row moved" in r.stdout


def state_sha(pairs):
    """The state fingerprint restated: sha256 of the sorted [key, value] pairs as compact UTF-8 JSON (the importer's
    legislatureHistory.ts nameOverridesStateSha256 pins the same value for a shared fixture)."""
    return hashlib.sha256(json.dumps(sorted([k, v] for k, v in pairs.items()), separators=(",", ":"), ensure_ascii=False).encode("utf-8")).hexdigest()


def test_records_the_fingerprint_of_its_own_state_entries_only(tmp_path):
    # fu6 (2026-12-11): one MS entry staled every other state's routes file, because each recorded the whole file's
    # bytes. The file now also records its own state's entries' fingerprint, which the importer checks instead.
    own = {**base.SWAPS, **LABEL}
    r, f, _ = routes(str(tmp_path / "a"), own)
    assert r.returncode == 0, r.stdout + r.stderr
    a = json.load(open(f))["name_overrides_state_sha256"]
    assert a == state_sha({k: v for k, v in own.items() if k.startswith("ZZ:")})
    r, f, _ = routes(str(tmp_path / "b"), {**own, "MS:20171E:L:Barnett": "ocd-person/other", "_MS_note": "x"})
    assert r.returncode == 0, r.stdout + r.stderr
    assert json.load(open(f))["name_overrides_state_sha256"] == a
    r, f, _ = routes(str(tmp_path / "c"), {**own, "ZZ:2019:H:Other": ANN})
    assert r.returncode == 0, r.stdout + r.stderr
    assert json.load(open(f))["name_overrides_state_sha256"] != a
