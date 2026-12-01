# Topic codebook (v2, 2026-11-30)

Tag each legislative item with the TOPICS it is about. A tag says what the item is about, never what anyone thinks of it.

## Rules

1. Read the item's number, title and summary. Tag what the item would actually do or say, not words that merely appear in it.
2. Tick every topic the item substantially addresses. Most items get 0, 1 or 2 topics; more than 3 is rare.
3. A topic fits when the item would change, fund, study or formally urge action on the thing the topic's question is about. A passing mention does not count.
4. If the item clearly belongs to a category but no topic in it fits, tick the category's 'Other' box instead of forcing a topic.
5. If the item is ceremonial, tick 'Ceremonial' and nothing else.
6. If nothing fits — routine administration, technical corrections, salaries, naming a road, a vehicle bill with no content — tick 'No Compass topic fits'.
7. Budgets and appropriations: tag the policy areas the money is aimed at when the title names them; a whole-government budget with no named purpose gets 'taxes' only.
8. Never use the sponsor, their party, or how anyone voted to decide a tag. The coder is not given them.
9. Tie-break rules (2026-11-30). A bill that covers a whole department or a broad area (an omnibus bill, a department's finance-and-policy bill, a department appropriation) gets the category's 'Other' box only. Use a specific topic only when the title or summary names that topic's subject.
10. Creating or changing a crime or a penalty: tick Public Safety 'Other', plus the topic of the crime's subject (a gun crime also gets gun-policy). Use judicial-criminal-justice only for sentencing levels, bail and pretrial release, diversion, reentry and expungement.
11. City zoning: a text change to what may be built in residential areas is residential-zoning. Rezoning one parcel, or a planned development for one site, is 'No Compass topic fits'. A comprehensive or land-use plan is growth-and-development.
12. Designating or supporting an awareness day, week or month, or authorizing a commemorative coin, is Ceremonial, even when its subject is a policy area.
13. Add a second tag only when the bill does a separate thing in that area, not when the area is a side effect. Test: would a voter filtering by that topic want to see this bill?
14. Appropriations: one that names its purpose gets the purpose only, not 'taxes'. A grant to one named town or county for one local project (a pump, a well, a building) is 'No Compass topic fits' unless the project itself is a Compass topic. 'taxes' is for tax rates, credits, levies and whole-government budgets.
15. Regulating health professions, health facilities, or health and food safety (licensing pharmacy technicians, allergen labels) is Healthcare 'Other', not Economic Policy. General occupational licensing is Economic Policy 'Other'.
16. Tag Technology only when the bill regulates technology itself (data privacy, AI, devices as products), not when technology is only how a crime is committed.
17. A rule or order for floor consideration of another bill ('Providing for consideration of H.R. ...') is 'No Compass topic fits', whatever the scheduled bill is about.

## Ceremonial

The item only recognizes, honors, congratulates, commends, commemorates, mourns or memorializes a person, group, team, event, anniversary, day, week or month.
Not ceremonial: A resolution that URGES a government to do something ('urging Congress to pass the PRO Act') is substantive: tag its subject. A memorial in the old legal sense that petitions Congress to act is substantive. A bill that names a highway or building and does nothing else is 'No Compass topic fits', not ceremonial.

## No Compass topic fits

Routine or technical items: salaries of officials, technical corrections, bonds for general purposes, procedure of the chamber, vehicle bills, appointments, annexation fiscal plans, historic-district designations, parking zones, alley vacations. Single-parcel rezonings and site plans; floor-consideration rules; grants to one town for one local project.

## Topics by category

### Civil Rights and Social Policy
- `border-security` (Border Security): Controlling entry at the national border: barriers, border patrol, asylum and entry processing, unlawful entry. NOT: Deporting people already living in the US (deportation); local police cooperation with ICE (local-immigration).
- `civil-rights` (Civil Rights): Racial and social inequality: anti-discrimination law, hate crimes, reparations, DEI in government, civil-rights enforcement. NOT: Religious exemptions (religious-freedom); school equity programs (education-equity-programs); same-sex marriage.
- `deportation` (Deportation): Removing or protecting undocumented immigrants already in the country: removal priorities, detention, DACA, legal status. NOT: Border crossing (border-security); city or county police and ICE (local-immigration).
- `local-immigration` (Local Immigration Enforcement): Whether state or local police and jails cooperate with federal immigration enforcement: sanctuary policies, 287(g), detainers. NOT: Federal removal policy (deportation).
- `same-sex-marriage` (Same-Sex Marriage): Legal recognition of same-sex marriage or unions. NOT: Other LGBTQ items (civil-rights, trans-athletes, education-gender-identity).
- `trans-athletes` (Trans Athletes): Eligibility of transgender athletes for sports teams. NOT: Names and pronouns at school (education-gender-identity).
- `education-equity-programs` (School Equity Programs): School programs that address gaps between groups of students: DEI offices in schools, targeted funding, discipline disparities. NOT: Curriculum content (education-curriculum); general school funding (education-school-budget).
- `education-gender-identity` (Student Gender Identity): Schools and students' names, pronouns or gender identity, including notifying parents. NOT: Sports eligibility (trans-athletes).
- `religious-freedom` (Religious Freedom): Religious exemptions and the balance between religious liberty and anti-discrimination law; religion in public institutions. NOT: General anti-discrimination law (civil-rights).
- `abortion` (Abortion): Abortion access, limits, funding, or related reproductive-rights law (including IVF where framed as reproductive rights). NOT: General maternal health (category: Healthcare 'Other').
- `homelessness` (Homelessness (public camping)): Rules or penalties for sleeping or camping in public spaces; encampment clearing. NOT: Funding housing and services for homeless people (homelessness-response).
- Other box for this category: tick the category title "Civil Rights and Social Policy" when the item belongs here and no topic above fits. (Civil rights or social policy items that fit no topic below (e.g. disability rights, human rights commissions, anti-discrimination law outside religion).)

### Economic Policy and Labor
- `economic-development` (Economic Development Incentives): Tax breaks, grants, TIF districts, abatements or other incentives to attract or keep businesses; local income tax shares for economic development. NOT: General tax rates (taxes); data center incentives (data-centers).
- `growth-and-development` (Growth and Development Pace): How fast a place grows: annexation policy, growth limits, comprehensive and land-use plans. NOT: Housing density rules (residential-zoning); environment vs development trade-offs (local-environment). Routine annexation fiscal plans are 'No Compass topic fits' unless they set growth policy.
- `housing` (Affordable Housing): Making housing affordable: subsidies, housing authorities, housing trust funds, first-time buyer help, affordable-housing requirements. NOT: Rent limits and tenant protections (rent-regulation); zoning density (residential-zoning).
- `minimum-wage` (Minimum Wage): Minimum or living wage levels and who they cover. NOT: Pay of public employees (none, or category 'Other').
- `rent-regulation` (Rent Regulation): Rent control or stabilization, eviction rules, tenant protections, landlord duties. NOT: Affordable-housing funding (housing).
- `residential-zoning` (Residential Zoning): Rules on housing density and type: single-family zoning, accessory dwellings, single-room occupancy, development-code changes to residential uses. NOT: Purely technical code corrections ('No Compass topic fits').
- `tariffs` (Tariffs): Tariffs, import duties and trade agreements. NOT: Domestic business regulation (category 'Other').
- `taxes` (Taxes and Public Spending): Tax rates, tax credits and deductions, overall budgets and appropriations, property-tax levies, debt limits. NOT: Business incentives (economic-development); school levies and budgets (education-school-budget).
- `childcare` (Childcare): Cost and availability of childcare and early childhood care; pre-K when framed as childcare. NOT: K-12 schooling (Education).
- `social-security` (Social Security): Social Security benefits, funding, eligibility, payroll tax for it, and taxation of benefits. NOT: Public-employee pensions (category 'Other').
- `data-centers` (Data Centers): Siting, incentives, energy and water use, or utility costs of large data centers. NOT: General AI rules (ai-regulation).
- Other box for this category: tick the category title "Economic Policy and Labor" when the item belongs here and no topic above fits. (Economic or labor items that fit no topic below (e.g. collective bargaining, occupational licensing, business regulation, consumer protection, insurance, banking).)

### Education and Schools
- `education-charter-authorization` (Charter Schools): Creating, authorizing, funding or closing charter schools. NOT: Vouchers for private schools (school-vouchers).
- `education-curriculum` (Curriculum Content): What schools must or must not teach on contested subjects (race, gender, history, sex education, religion). NOT: Required non-contested subjects like financial literacy (category 'Other'); library books (education-library-books).
- `education-library-books` (School Library Books): Challenges to, removal of, or rules for books and materials in school or public libraries. NOT: Curriculum standards (education-curriculum).
- `education-school-budget` (School Budget): School funding levels, school funding formulas, school levies and referendums, teacher pay as a budget item. NOT: Vouchers (school-vouchers); charter funding (education-charter-authorization).
- `school-vouchers` (School Vouchers): Vouchers, education savings accounts, tax-credit scholarships and other public money for private or home schooling. NOT: Charter schools (education-charter-authorization).
- `education-school-police` (Police in Schools): School resource officers, armed staff and police presence in schools. NOT: General school safety drills (Education 'Other').
- `education-ai` (AI in Schools): Use of AI in classrooms, schoolwork and school operations. NOT: General AI rules (ai-regulation).
- Other box for this category: tick the category title "Education and Schools" when the item belongs here and no topic above fits. (School or university items that fit no topic below (e.g. teacher licensing, higher education, student loans, school safety drills, testing).)

### Environment and Climate Policy
- `climate-change` (Clean Energy): Expanding clean or renewable energy, emissions limits, climate goals, EV incentives, energy efficiency. NOT: Oil, gas and coal policy (fossil-fuels).
- `fossil-fuels` (Fossil Fuels): Oil, gas and coal: drilling, pipelines, fracking, leases, fuel taxes and subsidies. NOT: Renewable energy (climate-change).
- `local-environment` (Environmental Protection vs. Development): Protecting land, trees, wetlands or open space against development; environmental review of projects. NOT: Statewide water or wildlife law with no development trade-off (Environment 'Other').
- `transportation-priorities` (Transportation Priorities): Where transportation money goes: roads, transit, rail, bike and pedestrian infrastructure, transportation budgets and funds. NOT: Parking zones, traffic rules and speed limits (Public Safety 'Other' or 'No Compass topic fits').
- Other box for this category: tick the category title "Environment and Climate Policy" when the item belongs here and no topic above fits. (Environmental items that fit no topic below (e.g. water quality, wildlife, parks and public lands, waste and recycling, forestry).)

### Foreign Policy and National Security
- `defense-spending` (Defense Spending): Military budgets, defense authorization, weapons procurement, size of the armed forces. NOT: Veterans' benefits (Foreign Policy 'Other').
- `israel-military-aid` (Israel Military Aid): US military aid, arms sales or security cooperation with Israel; state measures on Israel such as boycott (BDS) laws. NOT: Other Middle East policy (Foreign Policy 'Other').
- `military-intervention` (Military Intervention): Using US military force abroad: war powers, authorizations for use of force, troop deployments. NOT: Defense budgets (defense-spending).
- `ukraine-support` (Ukraine Support): Military or financial support for Ukraine; sanctions on Russia over the war. NOT: Other foreign aid (Foreign Policy 'Other').
- Other box for this category: tick the category title "Foreign Policy and National Security" when the item belongs here and no topic above fits. (Foreign policy or security items that fit no topic below (e.g. veterans, sanctions, treaties, foreign aid other than Israel and Ukraine, intelligence).)

### Governance, Democracy, and Institutional Reform
- `2020-election` (2020 Election): Items specifically about the 2020 presidential election: its certification, audits of it, or claims about its outcome. NOT: General election rules (voting-rights, Governance 'Other').
- `campaign-finance` (Campaign Finance): Rules on money in campaigns: contribution limits, disclosure, public financing, PACs, dark money. NOT: Ethics rules for officials unrelated to campaigns (Governance 'Other').
- `ranked-choice-voting` (Ranked-Choice Voting): How votes are cast and counted: ranked-choice, runoffs, approval voting, primaries' format. NOT: Voter ID and eligibility (voting-rights).
- `redistricting` (Redistricting): Drawing legislative, congressional or council district lines; redistricting commissions. NOT: Precinct administration (Governance 'Other').
- `voting-rights` (Voting Rights): Who may vote and how eligibility is checked: voter ID, registration, proof of citizenship, voter-roll maintenance, mail and early voting access, felon voting. NOT: Counting method (ranked-choice-voting); district lines (redistricting).
- `misinformation` (Misinformation): Online misinformation, platform content moderation, deepfakes in elections, rules on social-media speech. NOT: Data privacy and children's online safety (Technology 'Other').
- Other box for this category: tick the category title "Governance, Democracy, and Institutional Reform" when the item belongs here and no topic above fits. (Government-process items that fit no topic below (e.g. open records, ethics rules, term limits, government reorganization, election administration not about voter eligibility or counting method).)

### Healthcare and Social Safety Nets
- `healthcare` (Healthcare Access): Access to and cost of health care and insurance: coverage mandates, ACA, insurance rules, hospital and provider access, prescription drug costs. NOT: Medicare and Medicaid specifically (medicare/aid); abortion.
- `homelessness-response` (Homelessness Funding): Spending on shelters, supportive housing and services to reduce homelessness. NOT: Penalties for public camping (homelessness).
- `medicare/aid` (Medicare / Medicaid): Medicare or Medicaid funding, eligibility, expansion, work requirements, CHIP. NOT: Private insurance (healthcare).
- Other box for this category: tick the category title "Healthcare and Social Safety Nets" when the item belongs here and no topic above fits. (Health or safety-net items that fit no topic below (e.g. public health, mental health, drug pricing, food assistance, unemployment benefits).)

### Judicial & Legal
- `judicial-access-to-justice` (Court Access): How easy it is to use the courts: court fees, legal aid, public defenders' funding, self-help and language access. NOT: Judges' conduct in individual cases (not used for bills).
- `judicial-bail-pretrial` (Prosecutorial Deference): Judge-only topic about how a judge weighs prosecutors. Do not tick for bills; a bail or pretrial-release bill goes to judicial-criminal-justice. NOT: Any bill.
- `judicial-criminal-justice` (Criminal Justice Approach): How the system responds to lawbreaking: sentencing levels, bail and pretrial release, diversion, reentry, expungement, death penalty. NOT: Creating a new crime (Public Safety 'Other'); jail building (jail-capacity).
- `judicial-government-deference` (Government Deference): Judge-only topic. Do not tick for bills. NOT: Any bill; agency rulemaking review bills go to Governance 'Other'.
- `judicial-interpretation` (Interpretation): Judge-only topic. Do not tick for bills. NOT: Any bill.
- `judicial-prosecution-priorities` (Prosecution Priorities): Prosecutor-office topic. Do not tick for bills; bills on charging or sentencing go to judicial-criminal-justice. NOT: Any bill.
- `judicial-transparency` (Legal Transparency): Public access to court proceedings and records: cameras in court, sealing and openness of court records. NOT: Public records of other agencies (Governance 'Other').
- `jail-capacity` (Jail Capacity): Jail and prison capacity, new jails or prisons, overcrowding, alternatives to incarceration as a capacity measure. NOT: Sentencing policy (judicial-criminal-justice).
- Other box for this category: tick the category title "Judicial & Legal" when the item belongs here and no topic above fits. (Court and legal-system items that fit no topic below (e.g. civil procedure, judges' pay and number, sentencing structure, juvenile courts).)

### Public Safety and Law Enforcement
- `cannabis-policy` (Cannabis Policy): Legalizing, decriminalizing, regulating or taxing cannabis, medical marijuana, hemp-derived THC. NOT: Other drugs (Public Safety 'Other').
- `city-sanitation` (City Sanitation): Street cleaning, litter, trash collection services, public restrooms, graffiti. NOT: Recycling and waste law at state level (Environment 'Other').
- `gun-policy` (Gun Policy): Regulating firearms: permits and carry, background checks, red-flag laws, assault weapons, where guns may be carried. NOT: Hunting seasons (Environment 'Other').
- `judicial-police-accountability` (Police Accountability): Oversight and discipline of police and other officials accused of misconduct: body cameras, civilian review boards, qualified immunity, use-of-force rules. NOT: Police budgets and staffing (public-safety-approach).
- `public-safety-approach` (Public Safety Approach): How public safety is funded and run: police and fire budgets and staffing, alternative responders, crime-prevention programs. NOT: Individual crimes and penalties (Public Safety 'Other'); misconduct oversight (judicial-police-accountability).
- Other box for this category: tick the category title "Public Safety and Law Enforcement" when the item belongs here and no topic above fits. (Public safety items that fit no topic below (e.g. new crimes and penalties, fire and EMS, emergency management, traffic safety, drug crimes other than cannabis).)

### Technology, Data, and Innovation
- `ai-regulation` (AI Oversight): Rules for developing or using artificial intelligence: disclosure, safety testing, automated decisions, government use of AI. NOT: AI in classrooms (education-ai); election deepfakes (misinformation).
- Other box for this category: tick the category title "Technology, Data, and Innovation" when the item belongs here and no topic above fits. (Technology items that fit no topic below (e.g. data privacy, broadband, cybersecurity, children's online safety).)
