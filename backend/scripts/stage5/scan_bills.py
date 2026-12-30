"""Scan a state's LegiScan dataset folders for a topic's bills: the input to sponsor_cover.py and the core-bill pick.

usage: python3 -I scripts/stage5/scan_bills.py <ds_root> <XX,YY> <out.json> --topic gun-policy

<ds_root> holds the LegiScan datasets as unzipped (<ST>-<session id>/<...>/bill/*.json). A bill is kept when its
title, description or subjects match the topic's keywords and none of its exclusions (unless it also names a keep
word). One dict per bill: bill_id, st, sid, sess, y, special, num, title, desc, subjects, link, lsurl, status,
sponsors[{pid, name, t, role, district}], res (a resolution), votes[{id, date, desc, yea, nay, chamber, passed}].
Moved from the gun-policy research folder (scan_gun.py, 2026-11); add a topic by adding its three patterns.
"""
import json, re, sys, glob, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir
from _args import opt, positional
import _door
TOPICS = {}
TOPICS["gun-policy"] = (re.compile(r"\b(fire ?arms?|hand ?guns?|guns?|rifles?|shotguns?|pistols?|revolvers?|ammunition|weapons?|"
                 r"concealed carry|license to carry|carry permit|red flag|extreme risk|silencers?|suppressors?|"
                 r"bump stocks?|machine ?guns?|second amendment|2nd amendment|gun show|gunsmith|"
                 r"assault weapon|large.capacity|magazines?|shooting ranges?|castle doctrine|self.defense|gun violence)\b", re.I),
    re.compile(r"chemical weapons?|weapons? of mass destruction|offensive weapons?|nuclear weapons?|"
                 r"awareness (day|week|month)|gun violence survivors week", re.I),
    r"fire ?arm|hand ?gun|ammunition")
# voting-rights (2026-11-23, Utah): wide on purpose, because the ladder's object (proof of identity or citizenship
# to vote or register) sits inside general election bills more often than in their titles. The core set is picked
# by hand and the sponsor triage reads each title against the rungs, so a wide scan costs a longer list, not a seat.
TOPICS["voting-rights"] = (re.compile(r"\b(voter id(entification)?|photo id(entification)?|identification|proof of "
                 r"(citizenship|identity|residence)|citizenship|voter registration|register(ing)? to vote|"
                 r"voter (rolls?|lists?)|absentee|mail(ed)? ballots?|by.mail|vote by mail|ballots?|voting|voters?|"
                 r"polling (place|location)s?|elections? (code|law|procedures?|amendments?|integrity|security|"
                 r"administration|modifications?|changes?)|election integrity|save act)\b", re.I),
    re.compile(r"(primary|presidential|general|special|municipal) election (date|dates|consolidation)|"
                 r"(ballot|voting) (title|question)s? for|ballot propositions? on", re.I),
    r"identification|citizenship|voter id|register")
# border-security (2026-12-22, "Asylum at the Border"): asylum itself is a federal power, so a state bill almost never
# meets a rung; most hits are resolutions urging Congress, which can be a member's own words. Border and illegal-entry
# words are kept because those resolutions are often titled only "border security". Refugee resettlement is another subject.
TOPICS["border-security"] = (re.compile(r"\b(asylum|asylees?|credible fear|remain in mexico|migrant protection protocols|title 42|"
                 r"safe third country|expedited removal|ports? of entry|(southern|southwest(ern)?|u\.?s\.?.mexico|mexican|"
                 r"international) border|border (security|crisis|wall|enforcement|patrol|shutdown|closure)|secure the border|"
                 r"(illegal|unlawful) (entry|crossings?)|migrants?|catch.and.release)\b", re.I),
    re.compile(r"(insane|lunatic|orphan) asylum|migrant (education|farm ?workers?|labor camps?|student)|"
                 r"migrant and seasonal|(state|county|school district) border", re.I),
    r"asylum seeker|seek(ing)? asylum|remain in mexico|title 42|southern border")
# education-library-books (2026-12-22): many of these bills never say "library" in the title. They are filed as "harmful to
# minors", "obscene materials", "sensitive materials" or "parental rights", so those words are kept. "Instructional
# materials" brings in curriculum bills too: a wide scan costs a longer list, not a seat.
# Checked on the 77 bills known to match a rung: 76 found. The miss (FL HB 1467, 2022) never names books in its summary.
TOPICS["education-library-books"] = (re.compile(r"\b(school librar(y|ies)|librar(y|ies|ians?)|book bans?|banned books?|"
                 r"(ban(ning)?|remov(e|al|ing)|challeng(e[ds]?|ing)|restrict(ing|ions?)?) (of )?(school |library )?books?|"
                 r"freedom to read|right to read|harmful (materials?|to minors)|materials?,? (that (is|are) )?harmful|obscen(e|ity)|"
                 r"(sexually )?explicit (sexual )?(materials?|content|books?)|sensitive materials?|pornograph(y|ic)|"
                 r"age.appropriate|instructional materials?|(reading|educational|school) materials?|media (center|specialist)s?|"
                 r"parents?.{0,3} (bill of )?rights?|parental (rights|consent|notification)|transparency in education)\b", re.I),
    re.compile(r"law librar|librar(y|ies) of congress|presidential librar|librar(y|ies) (district )?(bonds?|construction|tax|levy)|"
                 r"child pornography|parental rights (termination|of incarcerated)|terminat\w+ (of )?parental rights|adoption|custody", re.I),
    r"school librar|librar\w* (material|book)|harmful to minors|book|freedom to read|sensitive material")
# 2020-election (2026-12-22): the result of the 2020 presidential election, not election law. Titles are vague ("2020 election;
# resolution"), so electors, certification and audits are kept and the title triage cuts the rest.
TOPICS["2020-election"] = (re.compile(r"\b(2020 (general |presidential )?election|(general|presidential) election (of|in|held (on|in)) (november 3,? )?2020|"
                 r"november 3,? 2020|(de|re)-?certif(y|ied|ies|ying|ication).{0,60}(election|elector|electoral|president\w*)|"
                 r"(presidential|alternate|2020) electors?|electoral (votes?|college|count)|stolen election|election (was )?(stolen|fraud|integrity audit)|"
                 r"forensic audit|(reclaim|recall|rescind|withdraw)\w*.{0,40}electors?|joe biden|donald (j\.? )?trump)\b", re.I),
    re.compile(r"national popular vote|school board election|municipal election|highway|(trump|biden).{0,30}(road|bridge|day)", re.I),
    r"2020|elector|biden|trump|stolen|certif")
# fossil-fuels (2026-12-22): drilling and mining for oil, gas and coal. Wide on purpose: the ladder's act often sits in a bill titled
# only "oil and gas" or "minerals". Pipelines, fuel taxes and clean-up are cut by the title triage, not here.
# The triage must keep taxes, surcharges and fees that producers pay (they place people since revision 5; five were cut by mistake).
# Extraction taxes (2026-12-26): their titles often name no fuel ("severance tax", "severing gases"), so those words are in the list.
TOPICS["fossil-fuels"] = (re.compile(r"\b(fossil fuels?|oil (and|or|&) (natural )?gas|oil,? (natural )?gas,? (and|or) (coal|other)|petroleum|"
                 r"natural gas|gas wells?|oil wells?|oil|coal|frack?ing|hydraulic(ally)? fractur\w*|drilling|well stimulation|"
                 r"offshore|outer continental shelf|mineral (leas\w+|rights?|estates?|interests?)|mining|mines?|mountaintop|strip min\w+|"
                 r"severance tax\w*|sever(ing|ed|ance of) (natural )?gas(es)?|gases from the earth|gas (road|severance)|gross production tax\w*|"
                 r"(oil|gas|coal) ?fields?|stripper wells?)\b", re.I),
    re.compile(r"land ?mines?|data mining|(crypto\w*|bitcoin|digital asset)[^.]{0,30} mining|essential oils?|cooking oil|used oil|"
                 r"motor oil|heating oil|offshore wind|water well|dental|undermin\w+", re.I),
    r"oil (and|or|&) (natural )?gas|fossil|frack?ing|fractur|coal|petroleum|drilling|severance tax")
# homelessness-response (2026-12-23): housing, shelter and services for homeless people. Many of the bills name only the tool ("supportive
# housing", "housing support services", "rapid rehousing"), so those words are kept. Camping bans place nobody but are kept: such a bill
# can also fund shelter. Checked on the 750 bills our own tags gave this topic; the counts are in the pull request.
TOPICS["homelessness-response"] = (re.compile(r"\b(homeless(ness)?|unhoused|unsheltered|houseless(ness)?|housing.first|(permanent )?supportive housing|"
                 r"(housing|tenancy) (and tenancy )?(support(ive|s)?|sustaining|navigat(ion|ors?)|stabili[sz]ation) ?(services?|programs?)?|"
                 r"rapid re.?housing|transitional housing|shelters?|(warming|cooling) centers?|ohana zones?|"
                 r"navigation centers?|continuums? of care|coordinated (entry|access)|(find|obtain|sustain|retain)(ing)? housing|tiny (homes?|houses?)( villages?)?|safe (parking|sleeping|camping|rest)|"
                 r"encamp(ments?|ed)|(public|unauthori[sz]ed|unlawful|street|urban) camping|camping (on|in) public|sleeping (on|in) public|"
                 r"right to (shelter|housing)|recovery (housing|residences?)|sober living|single.room occupancy)\b", re.I),
    re.compile(r"(animal|pet|dog|cat|wildlife) shelters?|tax shelters?|shelter animals?|(state|public) parks? camping|campgrounds?|bus shelters?|"
                 r"(storm|tornado|hurricane) shelters?|shelter.in.place|domestic violence shelters?|(military|student|farm ?worker) housing", re.I),
    r"homeless|unhoused|unsheltered|supportive housing|transitional housing|housing first")
# abortion (2026-12-23): the ladder asks how late the law allows abortion, so a ban or a limit is what places people. Titles often name only
# the unborn child, a heartbeat, viability or "reproductive freedom", so those words are kept. Pills, clinics, funding and consent rules place
# nobody but are kept: a person's explanation names them. Bare "pregnancy", "health care" and "life" bring in too many other bills and are
# left out. Checked on the bills read in full for this topic; the counts are in the pull request.
TOPICS["abortion"] = (re.compile(r"\b(abortions?|abortifacients?|abort(ed|ing)?|unborn|pre.?born|born.alive|fetal heartbeats?|heartbeat|cardiac activity|"
                 r"mifepristone|misoprostol|planned parenthood|viability|"
                 r"(terminat\w+|interrupt\w+|end(ing)?) (of )?(a |the |her )?(human )?pregnanc(y|ies)|pregnancy (termination|resource|help|(crisis|care) cent)\w*|crisis pregnancy|"
                 r"(fetal|foetal|fetus|embryonic|prenatal|preborn) (pain|personhood|homicide|remains|tissue|life|protection|rights?|development|anomal(y|ies))|fetus(es)?|dismemberment|"
                 r"personhood|(human )?life (begins )?at conception|(moment of|from) conception|"
                 r"reproductive (health ?care|health|freedoms?|rights?|autonomy|choices?|decisions?|liberty|services?|justice|care|privacy)|"
                 r"right to life|pro.?life|sanctity of (human )?life|partial.birth|roe v|dobbs|hyde amendment)\b", re.I),
    re.compile(r"(economic|financial|fiscal|commercial|project|long.term) viability|heartbeat (of|detector)|abort(ed|ing)? (a |the )?(launch|landing|takeoff|call)|"
                 r"(livestock|cattle|bovine|animal|plant|crop)\b.{0,40}(abort|fetal)|fetal alcohol|corporat\w+ personhood|animal personhood", re.I),
    r"abortion|unborn|reproductive|planned parenthood|mifepristone|heartbeat bill|fetal heartbeat")
# healthcare (2026-12-28): what government does about health insurance. The ladder's acts are a public plan, help paying for private insurance,
# and rules on whom insurers accept and what they charge. Titles often name only the tool ("reinsurance", "1332 waiver", "short-term
# plans", "small group", "community rating"), so those words are kept. Bills on what a plan must cover, prices, Medicaid and Medicare place
# nobody; their own words are left out unless the bill also names one of these. Checked against the bills read for the forecast; counts are in the pull request.
TOPICS["healthcare"] = (re.compile(r"\b(single.payer|medicare.for.all|medicare.x|(healthy|health ?care|health coverage|coverage) for all|universal\W+(\w+\W+){0,3}(health|coverage)\w*|"
                 r"(publicly|public) (financed|funded) health\w*|(state|public|statewide|\w+)[- ](health (plan|care plan|insurance) )?public option|public (health )?(insurance |health ?care |health )?(plan|option)|"
                 r"(medicaid|medicare|medi-cal|minnesotacare|badgercare|healthchoices?|basic health)\W+(\w+\W+){0,3}buy.?in|buy.?in\W+(\w+\W+){0,4}(medicaid|medicare|medical assistance|minnesotacare|badgercare|public)|"
                 r"minnesotacare|basic health (plan|program)|health care (freedom|compact|authority|trust|system) |health (security|care) act|"
                 r"affordable care act|obamacare|patient protection|federal health ?care (reform|law|act)|health ?care reform|health insurance reform|"
                 r"pre.?existing|guarante\w+ (issu\w+|availab\w+|renew\w+)|(modified |adjusted )?community rat\w+|high.risk (health )?(insurance )?pool|(rating|underwriting) (factors?|rules?|restrictions?)|"
                 r"reinsurance|(1332|innovation) waivers?|state innovation|premium (tax credits?|assistance|subsid\w+|support|reduction|relief|stabili[sz]ation)|cost.sharing (reductions?|assistance|subsid\w+)|"
                 r"(health|insurance|coverage)[^.;]{0,60}(subsid\w+|affordab\w+|assistance program|premiums?|exchanges?|marketplaces?|connector)|(subsid\w+|affordab\w+|premiums?|exchanges?|marketplaces?)[^.;]{0,60}(health|insurance coverage)|"
                 r"short.term,? limited|limited.duration|short.term (health|medical|insurance|plan)\w*|association health|multiple employer welfare|catastrophic (health |coverage |plan)\w*|(farm bureau|nonprofit agricultural|membership organi[sz]ation)[^.;]{0,60}(health|coverage|benefit|plan)|"
                 r"health care sharing|sharing ministr\w+|(across|out.of|other) state(s| lines)?[^.;]{0,60}(health|insur\w+)|(health|insur\w+)[^.;]{0,60}(across state lines|out.of.state (insur\w+|carrier|health))|"
                 r"(individual|small (group|employer)|nongroup)\W+(\w+\W+){0,3}(health|market|insur\w+|coverage|plans?|mandate)|individual (mandate|responsibility)|(minimum essential|essential health) (coverage|benefits?)|"
                 r"health (insurance|coverage|benefit|benefits) (market|access|eligib\w+|protections?|for|consumer protection)\w*|(access to|availability of|eligibility for|denial of|discriminat\w+ in) (health|insurance) (insurance|coverage|plan)\w*)\b", re.I),
    re.compile(r"(flood|property|homeowners?|windstorm|hurricane|catastrophe|crop|wildfire|motor vehicle|automobile|title|life|workers.? compensation|unemployment|earthquake|medical malpractice) (re)?insurance|"
                 r"credit for reinsurance|animal|livestock|pet insurance|long.term care insurance|medicare supplement|medigap", re.I),
    r"affordable care|obamacare|single.payer|public option|medicare for all|pre.?existing|buy.?in|association health|health (insurance|benefit|coverage|care)")
# same-sex-marriage (2026-12-29): legal recognition of same-sex couples. Many titles never say "same-sex": they say "marriage; make gender neutral",
# "religious freedom", "conscience" or only "Equality Act", so those words are kept. Domestic-violence, tax and marriage-licence-fee bills come in through
# "spouse" and "marriage": a longer list, not a seat. Checked against the 883 bills read by hand for this topic; the counts are in the pull request.
TOPICS["same-sex-marriage"] = (re.compile(r"\b(marriages?|marital|marry|married|matrimon\w*|same.?(sex|gender)|opposite.?sex|civil unions?|civil ceremon\w+|domestic partner\w*|permanent partner\w*|spous(e|es|al)|"
                 r"solemni[sz]\w*|obergefell|windsor|husbands?|wife|wives|domestic relations|(make |revis\w+ |remove )?gender.?(neutral|specific)\w*|"
                 r"equality act|refund equality|(pride|globe) act|equality in|sexual orientation|(first amendment|religious freedom|marriage) (defense|protection|restoration)?.?act|"
                 r"religious (freedom|liberty|exercise|belief|organi[sz]ation)s?|(freedom|rights?) of conscience|conscience (clause|protection)|sincerely held|live and let live|pastor protection|clergy|"
                 r"wedding|uniting american families|american families united|government (nondiscrimination|discrimination)|discriminat\w+ (against|on the basis of) (a )?(religio\w+|belief\w*|marr\w+))\b", re.I),
    re.compile(r"(property tax|homestead|disabled veteran|surviving spouse|military spouse|spouses? of (military|service|first responders?|veterans?))|(child|underage|minimum age)[^.;]{0,40}marriage|marriage (and family )?(therap\w+|counsel\w+)|"
                 r"(abuse|assault|violence|battery|stalking)[^.;]{0,60}spous\w+|spous\w+[^.;]{0,60}(abuse|assault|violence|battery)|alimony|spousal (support|maintenance)|horse|livestock", re.I),
    r"same.?(sex|gender)|opposite.?sex|civil union|domestic partner|obergefell|gender.?neutral|solemni|definition of marriage|sexual orientation|marriage equality|equal treatment|lawfully married|freedom of marriage")
# campaign-finance (2026-12-29): who may give to campaigns, how much, and what outside groups may spend. Titles are often only "elections; campaign
# finance" or name an act by number, so reporting, public money and use-of-funds words are kept too: the title sort cuts those, not this list.
# Lobbyist, contractor and utility bans often say "political contribution" only. Checked against the bills read for the forecast; counts are in the pull request.
TOPICS["campaign-finance"] = (re.compile(r"\b(campaign.{0,3} (financ\w*|contribut\w*|fund\w*|donat\w*|spending|expenditures?|disclosure|reports?|money|cash|account\w*|committees?|treasurers?|practices|reform|act)|"
                 r"(political|electoral|election|corporate|candidate|partisan) (contribut\w*|donat\w*|spending|expenditures?|action committees?|committees?|campaign\w*|fundrais\w*|giving|money|activit\w*)|"
                 r"(contribut\w*|donat\w*|expenditures?|money|gifts?|payments?)[^.;]{0,80}(candidates?|campaigns?|political (part(y|ies)|committees?|purposes?)|PACs?|elections?|ballot (measures?|questions?|issues?)|electioneering|elected officials?|officeholders?)|"
                 r"(candidates?|campaigns?|political (part(y|ies)|committees?)|elections?|ballot (measures?|questions?))[^.;]{0,60}(contribut\w*|donat\w*|expenditures?|fund.?rais\w*|financ\w*|money)|"
                 r"contributions?[^.;]{0,20}prohibit\w*|interest groups?[^.;]{0,60}(elections?|government\w*)|contribution (limit\w*|cap\w*|restriction\w*|prohibition\w*)|(limit\w*|cap\w*|prohibit\w*|ban\w*|restrict\w*)[^.;]{0,40}contributions?|"
                 r"independent (expenditures?|spending|committees?)|(coordinated|electioneering) (expenditures?|communications?|spending)|(super |leadership )?PACs?|small donor\w*|clean elections?|fair elections?|"
                 r"citizens united|money in politics|dark money|(big|special interest|outside|soft) money|democracy for all|corporate personhood|"
                 r"(constitutional rights|rights protected|rights)[^.;]{0,80}(natural persons|human beings|individual human)|(artificial entit\w+|corporations?)[^.;]{0,60}(not (people|persons)|constitutional rights|personhood)|money[^.;]{0,30}(is not|not) (free )?speech|"
                 r"federal election (campaign|commission)|fair political practices|political reform act|(raising and spending|raise and spend)[^.;]{0,30}(money|influence|elections?)|"
                 r"foreign (contribut\w*|donat\w*|spending|funding)|(spend\w*|influenc\w*|interfer\w*|expend\w*|limits?)[^.;]{0,60}(elections?|ballot (issues?|measures?|questions?)|political (campaigns?|purposes?))|"
                 r"political purposes|inaugura(l|tion)\w*[^.;]{0,60}(fund|committee|donat\w*|contribut\w*|integrity)|(limits?|regulat\w*)[^.;]{0,30}(spending|expenditures? of funds)|(prohibit\w*|limit\w*)[^.;]{0,20}donations?|"
                 r"article v\b[^.]{0,250}(elections?|corporat\w*|money|contribut\w*)|limited national convention|disclose act|shield act|for the people act|freedom to vote act|super ?pacs?|shareholders? (united|protection) act|"
                 r"foreign[- ](influenced|national\w*|money|principal\w*|government\w*|owned|corporation\w*)[^.;]{0,80}(elections?|contribut\w*|political|ballot|campaign\w*)|pay.to.play)\b", re.I),
    re.compile(r"(advertising|public awareness|awareness|education|outreach|information(al)?|marketing|vaccin\w+|safety|capital|enforcement|eradication) campaign|charitable contribut|"
                 r"retirement contribut|(pension|employer|employee|matching|health savings|college savings) contribut|combined (federal|charitable) campaign|contribut\w* (to|toward) (climate|global|pollution)", re.I),
    r"campaign (financ|contribut|fund|expend|spend|committee|report|disclos)|political (contribut|committee|action|part|purpose)|candidate|independent expenditure|citizens united|electioneering|election")
# school-vouchers (2026-12-29): public money or tax credits that help pay for private school. Titles often name the program only ("empowerment
# scholarship accounts", "opportunity scholarships", "hope scholarship", "education freedom act") or say "nonpublic schools", "tuition" or "tax credit;
# education", so those words are kept. College scholarships are dropped unless the bill also names a school-age program. Charter schools and transfers
# between public schools come in through "school choice": a longer list, not a seat. Checked against the bills read for the forecast; counts are in the pull request.
TOPICS["school-vouchers"] = (re.compile(r"\b(vouchers?|(education\w*|empowerment|learning|student|tuition|opportunity|hope|freedom|flexible|personalized|parental?|individuali[sz]ed|literacy|special needs|k.12|coverdell)\W+(\w+\W+){0,3}(savings?|scholarships?|expense|spending|investment) (accounts?|programs?|acts?|plans?|grants?|funds?|trust)|"
                 r"(education|student|learning|family|families|parent\w*|empowerment|scholarship|freedom|flex|opportunity) (savings |scholarship |spending |choice )?accounts?|coverdell|529|"
                 r"(school|education\w*|parent\w*|learning|student|families|family) (of )?(choice|freedom|empowerment|opportunit\w+|options?)|choice (in|of) (education|school\w*)|choice (scholarships?|programs?|schools?|act)|(freedom|right|power|parents?) to choose|"
                 r"(private|non.?public|independent|parochial|religious|sectarian|church|nongovernmental|participating|denominational|accredited)(,? (and|or) \w+)?,? ((elementary|secondary|k.12|elementary (and|or) secondary) )?(schools?(?! (district|board)s?\b)|education\w*|schooling)|"
                 r"(opportunity|hope|empowerment|freedom|equal opportunity|tax.credit|corporate|choice|low.income|foster\w*|disabilit\w+|autism|dyslexia|special (needs|education)|bullied|bullying|military|displaced|educational improvement|pre.?k|k.12|kindergarten|elementary|private school|organi[sz]ation) (\w+ ){0,3}scholarships?|"
                 r"scholarships?[^.;]{0,80}(tax credits?|granting|organi[sz]ations?|eligible (students?|children|schools?)|(elementary|secondary|private|public|k.12) |disabilit\w+|low.income|kindergarten|foster|tuition|school choice)|"
                 r"(student|school|state|local|qualified|education\w*) (scholarship|tuition) (granting |support |grants? )?(organi[sz]ations?|programs?|tax credits?|grants?|assistance)|scholarships? for (opportunity|kids|children|students?)|"
                 r"tuition (tax|grants?|assistance|vouchers?|credits?|payments?|reimburse\w*|aid|support|expenses?|organi[sz]ations?|deduct\w*|and fees)|"
                 r"tuitioning|town tuition|tuition|(tax )?(credits?|deductions?|exemptions?)[^.;]{0,80}(education\w*|tuition|schools?|scholarships?|home.?school\w*)|(education\w*|tuition|schools?|scholarships?|home.?school\w*)[^.;]{0,60}(tax )?(credits?|deductions?)\b|"
                 r"(public|state|taxpayer|taxpayers.?|school|education\w*|tax) (money|moneys|monies|funds?|funding|dollars?|aid|revenues?)[^.;]{0,80}(private|non.?public|religious|sectarian|parochial|follows?)|"
                 r"(money|funds?|funding|dollars?)[^.;]{0,20}(follows?|following) (the |each |a )?(child|student)\w*|backpack|blaine|(aid|appropriat\w*|support)[^.;]{0,30}(to|for|of) (private|religious|sectarian|non.?public) |"
                 r"(home|micro).?school\w*|pod schools?|learning pods?|parent(al)? choice|failing schools?|low.performing schools?|opportunity (act|schools?|zones? scholarship)|every child|"
                 r"(education|educational|school) (freedom|reform|choice|portability|opportunity|empowerment|equity|finance|funding)[^.;]{0,40}act|education freedom|title i[^.;]{0,30}portab\w*|portability|soar act|choice act|"
                 r"empowerment|gardiner|mckay|succeed scholarship|promise scholarship|utah fits all|students? first|learns act|carson smith|"
                 r"sto|ed.?choice|exceptional needs|(success|savings|improvement|excellence|plan|lifeline|partners in education|needs) (scholarships?|accounts?)|education(al)? (improvement|excellence|success)|individualized education (plan |program )?(account|act)|"
                 r"(section|amendment|constitution)\b[^.;]{0,80}(education funding|common schools)|non.?public (pupils?|students?|school\w*)|education reimbursement|partners in education|workforce tax credit act|schools? act|kids in classes|education assistance)\b", re.I),
    re.compile(r"(college|universit\w+|higher education|postsecondary|graduate|undergraduate|nurs(e|ing)|medical|law|dental|veterinar\w+|teach(er|ing)|merit|community college|technical college|career|workforce|apprentic\w+|rotc|stem|athlet\w+|in.state|resident|nonresident)[^.;]{0,60}(scholarships?|tuition)|"
                 r"(scholarships?|tuition)[^.;]{0,60}(college|universit\w+|higher education|postsecondary|graduate|undergraduate|nurs(e|ing)|medical|institutions? of higher|community college|technical college|teachers?|residency|in.state|nonresident|veterans?|national guard)|"
                 r"housing (choice )?vouchers?|(rental|travel|hotel|motel|food|transportation|child ?care) vouchers?|driver education|license plates?|driving school|barber|cosmetolog|"
                 r"(health|medical|first.time|home ?buyer|retirement|dependent care|able|catastrophe|disaster)[^.;]{0,30} savings|prescription|commend\w*|congratulat\w*|in memory of|hope (scholarship|grant)s?;", re.I),
    r"voucher program|school (choice|voucher)|(private|non.?public|parochial|religious|sectarian|independent)[^.;]{0,30} schools?(?! (district|board))|(elementary|secondary|k.12|kindergarten)|education\w* (savings|freedom|scholarship|empowerment|opportunit|expense|choice)|empowerment|scholarship.granting|tuition organi|opportunity scholarship|tax credit scholarship|home.?school|parental choice|success account|excellence for all")
RES = re.compile(r"^(H|S|A)?(R|JR|CR|J|C|M|JM|CM|SR|HR)\d|R\d", re.I)
def resolution(b):
    return b.get('bill_type') not in ('B',)
USAGE = 'scan_bills.py <ds_root> <XX,YY> <out.json> --topic gun-policy'
root, states, out = positional(3, USAGE)[:3]; states = states.split(',')
topic = opt('--topic', required=True, usage=USAGE)
if topic not in TOPICS: raise SystemExit(f'no keyword list for {topic}: add one to TOPICS ({sorted(TOPICS)})')
POS, NEG, KEEP = TOPICS[topic]
hits = []
for st in states:
    for d in sorted(_door.files(root, st)):
        sid = int(d.rsplit('-', 1)[1])
        for f in glob.glob(os.path.join(d, '*', '*', 'bill', '*.json')):
            b = json.load(open(f))['bill']
            subj = ' '.join(s['subject_name'] for s in b.get('subjects', []))
            text = f"{b['title']} {b['description']} {subj}"
            if not POS.search(text): continue
            res = resolution(b)
            if NEG.search(text) and not re.search(KEEP, text, re.I): continue
            s = b['session']
            hits.append(dict(st=st, sid=sid, sess=s['session_name'], y=s['year_start'], special=s['special'],
                num=b['bill_number'], title=b['title'], desc=b['description'], subjects=subj,
                link=b['state_link'], lsurl=b['url'], bill_id=b['bill_id'], status=b['status'],
                sponsors=[dict(pid=p['people_id'], name=p['name'], t=p['sponsor_type_id'], role=p['role'],
                               district=p['district']) for p in b['sponsors']], res=res,
                votes=[dict(id=v['roll_call_id'], date=v['date'], desc=v['desc'], yea=v['yea'], nay=v['nay'],
                            chamber=v['chamber'], passed=v['passed']) for v in b['votes']]))
json.dump(hits, open(out, 'w'))
print(len(hits))
