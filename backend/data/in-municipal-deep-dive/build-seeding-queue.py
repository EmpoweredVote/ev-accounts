"""Build the Indiana municipal seeding queue: the census universe, ranked by population,
with live coverage measured today rather than copied from the September CSV's own
coverage columns (those are three months stale and call all 92 counties uncovered).

🔴 Indianapolis is the reason this cannot be a plain geo_id join. The census PLACE id for
Indianapolis is 1836003; we hold it as the CONSOLIDATED city-county at 18097. A naive join
reports Indiana's largest city as missing.
"""
import csv, json, os

# BOTH OF THESE USED TO BE ABSOLUTE PATHS INTO ANOTHER CHECKOUT. OUT pointed at
# C:/ev-accounts-inmuni, a worktree that no longer exists, so a re-run from anywhere else wrote
# into a tree the author was not working in, or failed. OUT now lands beside this script, whichever
# worktree it runs from. SRC still needs the census-coverage-national download, which is untracked
# and so lives only where it was fetched; override it with CENSUS_COVERAGE_DIR.
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get("CENSUS_COVERAGE_DIR", r"C:/EV-Accounts/backend/data/census-coverage-national")
OUT = os.path.join(HERE, "seeding-queue.json")

# Measured live on 2026-12-02 against production, not read from the CSV's own columns.
SEEDED = {
    "1804204": "Beech Grove", "1805860": "Bloomington", "1806220": "Bluffton",
    "1810342": "Carmel", "1820728": "Elkhart", "1820800": "Ellettsville (town)",
    "1822000": "Evansville", "1825000": "Fort Wayne", "1827000": "Gary",
    "1828386": "Goshen", "1829718": "Greensburg", "1829898": "Greenwood",
    "1831000": "Hammond", "1837782": "Jasper", "1838358": "Jeffersonville",
    "1840392": "Kokomo", "1840788": "Lafayette", "1842426": "Lawrence",
    "1848798": "Michigan City", "1849932": "Mishawaka", "1851876": "Muncie",
    "1852326": "New Albany", "1852992": "New Haven", "1871000": "South Bend",
    "1873232": "Stinesville (town)", "1875428": "Terre Haute", "1880306": "Warsaw",
    "1882700": "Westfield",
    # Indiana municipal deep dive, place 1 (CC_0577, applied 2026-12-02): mayor, nine councillors,
    # city clerk and the elected city court judge, all twelve with dated terms.
    "1823278": "Fishers - CC_0577, the deep dive's first place",
    "1854180": "Noblesville - CC_0579, deep dive place 2",
    "1836003": "Indianapolis - held as the CONSOLIDATED city-county at geo_id 18097",
}

src = [f for f in os.listdir(SRC) if f.startswith("uncovered_by_population_")][0]
rows = [r for r in csv.DictReader(open(os.path.join(SRC, src), encoding="utf-8-sig"))
        if r["state"].upper() == "IN" and r["unit_type"] == "MUNICIPAL"]
for r in rows:
    r["pop"] = int(r["population"] or 0)
rows.sort(key=lambda r: -r["pop"])

queue, rank = [], 0
for r in rows:
    gid = r["fips_key"]
    done = gid in SEEDED
    if not done:
        rank += 1
    queue.append({
        "rank": None if done else rank,
        "geo_id": gid,
        # 🔴 THE CLASS IS CARRIED IN THE NAME ("CITY OF" / "TOWN OF"), AND IT IS STALE.
        # `unit_type` is the useless half - it reads MUNICIPAL for every row. The name is the
        # half that misleads: Fishers is listed TOWN OF FISHERS and is a CITY today, and a
        # town has no mayor at all, so the label decides the office list. The site is stale
        # too (fishers.in.us now redirects to fishersin.gov). Read the place's own site.
        "census_name_class_UNRELIABLE": r["unit_name"].split()[0] + " OF",
        "name": r["unit_name"].title(),
        "county": r["county_area"].title(),
        "population_2023": r["pop"],
        "census_site_UNRELIABLE": r["census_web_address"],
        "seeded": done,
        "seeded_note": SEEDED.get(gid),
    })

tot = sum(q["population_2023"] for q in queue)
cov = sum(q["population_2023"] for q in queue if q["seeded"])
gaps = [q for q in queue if not q["seeded"]]

meta = {
    "measured": "2026-12-02",
    "universe_source": f"backend/data/census-coverage-national/{src} (Sep 2026) - universe and population only",
    "coverage_source": "measured live against production 2026-12-02; the CSV's own coverage columns are stale",
    "units_total": len(queue),
    "units_seeded": len(queue) - len(gaps),
    "population_total": tot,
    "population_seeded": cov,
    "population_seeded_pct": round(100 * cov / tot, 1),
    "projection_if_top_n_gaps_seeded": {
        str(n): round(100 * (cov + sum(g["population_2023"] for g in gaps[:n])) / tot, 1)
        for n in (5, 10, 20, 30, 40, 60)
    },
}

json.dump({"meta": meta, "queue": queue}, open(OUT, "w", encoding="utf-8"), indent=1)
print(json.dumps(meta, indent=1))
print(f"\nwrote {OUT}")
print("\ntop 12 to seed:")
for g in gaps[:12]:
    print(f"  {g['rank']:>2}. {g['population_2023']:>7,}  {g['geo_id']}  {g['name']:<26} {g['county']}")
