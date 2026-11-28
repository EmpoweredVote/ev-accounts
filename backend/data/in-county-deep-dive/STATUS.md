# Indiana county deep dive — status

Per-county state of the officials seeding (step 2). Step 1, council district boundaries for every county (X0062),
is done; see `scripts/load-indiana-wayeo-council-boundaries.ts`.

| County | FIPS | State | Migration | Notes |
|---|---|---|---|---|
| Hamilton | 18057 | applied 2026-11-28 | CC_0537 | Tim Griffin has an Arkansas AG namesake |
| Tippecanoe | 18157 | applied 2026-11-28 | CC_0538 | |
| Vanderburgh | 18163 | applied 2026-11-28 | CC_0538 | auditor and council D3 filled by caucus; assessor Bill Fluty named on no county page (seated on the election record, said so in his term's source); sheriff has an Oregon senator namesake |
| Porter | 18127 | applied 2026-11-28 | CC_0538 | council D4 filled by caucus; Barb Regnitz reuses her existing row (she ran for IN-1 in 2026) |
| Elkhart | 18039 | **blocked** | — | elkhartcounty.com answers every request (curl, Node, headless Chrome) with a Cloudflare "Attention Required" block page. Internet Archive holds only the commissioners page (2026-10-11), treasurer (2026-08-31) and prosecutor (2026-09-27) pages from 2026; the council page's latest copy is 2020. Needs another source for the council and officers. |

Statewide sources that cover one office in every county:
- Prosecutors: in.gov/ipac/find-your-prosecutor.
- Sheriffs: indianasheriffs.org/resources/find-your-sheriff-office/ exists but its search runs in the browser; not scripted.
