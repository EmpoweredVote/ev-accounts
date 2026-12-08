"""Record check for official_list links (ADR 0010 § 5 controls, task 43).

  check_official_list_links.py <routes.json> <extract dir> <supplement.json> <labels.json> [--idmap <json>] [--tamper-swap]

Pairs each roll call the legislature's own record holds (the supplement, read by stateRollCallEvidence.ts) with the one
dump roll call of the same bill, day, chamber and Yea/Nay totals. For every dump vote of that roll call that the routes
file links `by: official_list`, the linked person must stand in the record under the same vote: the record's printed
names reach a person through the labels file (convert.py --labels-only: the full-name rule, which does not use the
member list), never through the rule under test. Prints the counts and every disagreement; exits 1 on any disagreement.
--idmap: the trusted `openstates` rows of essentials.legislative_politician_id_map ({id_value, politician_id}, as
`npm run db:ro -- --json` prints them): two Open States records of one politician then count as one person.
--tamper-swap: before comparing, trade the people of two linked votes that differ in one paired roll call (the control;
asserts that it changed something)."""
import csv, json, sys, collections
csv.field_size_limit(1 << 30)
routes_f, extract, sup_f, lab_f = sys.argv[1:5]
tamper = "--tamper-swap" in sys.argv
# --idmap <json>: the trusted openstates rows of the id map; two Open States records of one politician are one person
idmap = {}
if "--idmap" in sys.argv:
    idmap = {r["id_value"]: r["politician_id"] for r in json.load(open(sys.argv[sys.argv.index("--idmap") + 1]))}
who = lambda p: idmap.get(p, p)
R = json.load(open(routes_f))
sup = json.load(open(sup_f))
lab = json.load(open(lab_f))
session = sup["session"]
linked = {k: v["to"] for k, v in R["votes"].items() if v["by"] == "official_list" and v["session"] == session}
def rows(t):
    with open(f"{extract}/{t}.tsv", newline="") as f:
        yield from csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE)
orgs = {r["id"]: r for r in rows("organization")}
def chamber(org):
    c = orgs.get(org, {}).get("classification")
    return {"lower": "H", "upper": "S"}.get(c)
key = lambda b: b.replace(" ", "").upper()
sess_ids = {r["id"] for r in rows("legislativesession") if r["identifier"] == session}
bills = {r["id"]: key(r["identifier"]) for r in rows("bill") if r["legislative_session_id"] in sess_ids}
events = {}
for r in rows("voteevent"):
    if r["bill_id"] in bills:
        events[r["id"]] = (bills[r["bill_id"]], r["start_date"][:10], chamber(r["organization_id"]))
counts = collections.defaultdict(dict)
for r in rows("votecount"):
    if r["vote_event_id"] in events:
        counts[r["vote_event_id"]][r["option"]] = int(r["value"])
votes = collections.defaultdict(list)
for r in rows("personvote"):
    if r["vote_event_id"] in events:
        votes[r["vote_event_id"]].append(r)
by_key = collections.defaultdict(list)
for e, (b, d, c) in events.items():
    by_key[(b, d, c, counts[e].get("yes", 0), counts[e].get("no", 0))].append(e)
person_of = {(l["chamber"], l["label"]): l["person_id"] for l in lab["labels"] if l.get("person_id")}
canon = lambda o: {"yes": "Yea", "no": "Nay"}.get(o, "other")
rec_canon = lambda g: "Yea" if g in ("Yea", "Aye", "Aye with reservations", "Yes") else "Nay" if g in ("Nay", "No") else "other"
paired = agree = 0
bad, missing, ambiguous = [], [], 0
seen_people = set()
for b, rcs in sup["bills"].items():
    for rc in rcs:
        es = by_key.get((key(b), rc["date"], rc["chamber"], rc["yea"], rc["nay"]), [])
        if len(es) != 1:
            ambiguous += len(es) > 1
            continue
        e = es[0]
        paired += 1
        rec = {}
        for g, names in rc["groups"].items():
            for n in names:
                p = person_of.get((rc["chamber"], n))
                if p:
                    rec[who(p)] = rec_canon(g)
        mine = [(v["id"], linked[v["id"]], canon(v["option"]), v["voter_name"]) for v in votes[e] if v["id"] in linked]
        if tamper and not getattr(sys, "_tampered", False):
            for i in range(len(mine)):
                for k in range(i + 1, len(mine)):
                    if mine[i][2] != mine[k][2]:
                        a, c = mine[i], mine[k]
                        mine[i], mine[k] = (a[0], c[1], a[2], a[3]), (c[0], a[1], c[2], c[3])
                        sys._tampered = True
                        print(f"TAMPER: {rc['url']}: traded the people of {a[3]!r} and {c[3]!r}")
                        break
                if getattr(sys, "_tampered", False):
                    break
        for vid, p, opt, label in mine:
            p = who(p)
            seen_people.add(p)
            if p not in rec:
                missing.append((rc["url"], label, p, opt))
            elif rec[p] != opt:
                bad.append((rc["url"], label, p, opt, rec[p]))
            else:
                agree += 1
if tamper and not getattr(sys, "_tampered", False):
    sys.exit("TAMPER DID NOT APPLY: no paired roll call has two linked votes that differ")
held = sum(1 for p in seen_people if p in idmap.values())
print(f"{session}: record roll calls {sum(len(v) for v in sup['bills'].values())} · paired {paired} (ambiguous {ambiguous}) · linked votes compared {agree + len(bad)} · agree {agree} · DISAGREE {len(bad)} · linked person not in the record {len(missing)} · people {len(seen_people)} (held {held})")
for x in bad:
    print("  DISAGREE", *x)
for x in missing[:20]:
    print("  not in record", *x)
sys.exit(1 if bad else 0)
