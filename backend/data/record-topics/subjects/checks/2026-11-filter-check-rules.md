# Draft coding rules from the filter check — proposal

Date: 2026-11-30. **Status: ADOPTED 2026-11-30 (Chris Andrews), all four**, as coding rules 16-19 of subject list
**v1.1** (`make_subjects.py` → `subject-list.json`, ruling recorded there; migration drafts regenerated). A clarifying
edit: none of them adds, splits, narrows or widens a subject. Each one says where items go that the existing wording
already allows but the tagger missed. The coding-rules hash changes with them; no item had been coded with subjects
yet, so nothing is re-queued.

Source: the human filter check (`2026-11-filter-check.md`). Test files: `2026-11-filter-check/rule-test/`.

## The four rules

1. **Sex and gender identity → civil-rights.** Sex and gender identity outside schools, sports and marriage is
   civil-rights: how the law defines sex, the sex shown on birth certificates, licences and other government records,
   access to facilities by sex, limits on gender-transition medical care (also healthcare), and protection from
   discrimination by sexual orientation or gender identity. Schools go to education-gender-identity, sports to
   trans-athletes, marriage to same-sex-marriage.
   *Why:* `same-sex-marriage` already sends "other LGBTQ items" to civil-rights, but civil-rights' own wording
   ("racial and social inequality …") never says so. The tagger put Texas SB406 (birth certificates) and HB229
   (definitions of biological sex) in the category's Other box; the operator ruled both civil-rights.
2. **College items → higher-education; civil-rights only when named.** A college or university item (admissions,
   coursework, hiring) is higher-education. Add civil-rights only when the title or summary itself names DEI, race- or
   sex-based preferences, or discrimination.
   *Why:* Texas HB5294 (medical school admissions, coursework, hiring) was tagged civil-rights; the operator ruled no.
   Its text names no DEI or discrimination, and coding rule 1 says to tag what the item says.
3. **Traffic cameras → traffic-and-vehicles and public-safety-approach.** Automated traffic enforcement (speed cameras,
   red-light cameras, photo radar), including who may run it and whether voters must approve it, is
   traffic-and-vehicles and public-safety-approach: it is a traffic rule and a choice about how enforcement is run.
   *Why:* Arizona SCR1004 and SB1624 were missed under public-safety-approach; the operator ruled both yes.
4. **Police and fire staff pay → their public-safety subject, not government-workforce.** Pay, recruitment and retention
   of police, corrections and other law-enforcement staff are public-safety-approach, and of fire and EMS staff
   fire-and-ems, not government-workforce. The salary ruling covers other public officials and employees.
   *Why:* found by the rule test, not by the operator. The 2026-11-30 salary ruling pulls these items to
   government-workforce, though government-workforce's own `not_this` already sends police and fire staffing to
   public-safety-approach. Arizona HB2386 (law-enforcement pay parity) and SB1584 (corrections recruitment and
   retention) were both tagged government-workforce.

Rule 1's clause on gender-transition care was added after the first test run, for the same reason as rule 4: Texas SB14
(gender-transition care for minors) is civil-rights in the check's final answers, and the tagger gave it healthcare
only.

## Test

The tagger's own model (Haiku), given the full v1 subject list and coding rules, tagged 52 items from the check with
and without the draft rules. The items: the 5 disputed items behind rules 1–3, and every other decided item of the two
pairs they came from (Texas civil-rights, Arizona public-safety-approach). The expected answer for each item is the
check's final answer for that pair's subject. The tagger was not given the expected answers.

| Run | Rules | Disputed items (5) | Rule 4 and care items (3) | Other items (44) |
|---|---|---:|---:|---:|
| Baseline | v1 only | 1 | 0 | 43 |
| Run 1 | v1 + rules 1–3 | **5** | 0 | **44** |
| Run 2 | v1 + rules 1–4 (rule 1 with the care clause) | **5** | **3** | 43 |

- The baseline is the control: it reproduces the misses the check found (4 of the 5 disputed items wrong), so the test
  can fail.
- The baseline's one miss among the other items is Texas SB1999 (a public employee's or student's use of terms
  consistent with biological sex; expected civil-rights, the baseline gave education-gender-identity only). Both runs
  with the rules added civil-rights, since the bill covers public employees as well as schools.
- **One item changed for the worse in run 2:** Texas SB1073 ("discrimination against or burdening certain constitutional
  rights of an applicant for … a license to practice law") gained civil-rights. Its expected answer is "no" on two
  models' agreement only (the judge read it as a religious or speech exemption, which is religious-freedom). Run 1,
  with rules 1–3, did not tag it. It may be run-to-run variation or the word "discrimination" in rule 2; one run cannot
  tell which.
- Each arm ran once. A model tagger varies between runs, so these are counts from one draw, not rates.

## Seen in the check, not made into rules

- **Bloomington Ord 2025-22**, a payment in lieu of taxes for an affordable housing project: the operator's first pass
  said residential-zoning; the tag and the judge said no. Coding rule 11 (city zoning) does not cover tax agreements, so
  under v1 this is housing or economic-development, not residential-zoning. Left for the operator.
- **Ambulance response times** (Arizona SB1345) and **mass-casualty preparedness** (SB1390) were "Can't tell" under
  public-safety-approach. v1 already has fire-and-ems and emergency-management for them; no rule needed.
- **Tennessee SB1593**, a reporting deadline for the mineral severance tax, was tagged taxes; the operator ruled no.
  The existing taxes rule ("tax rates, credits, levies and whole-government budgets") already excludes it.
