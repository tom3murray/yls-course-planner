# Degree rules in the audit

Implemented in `site/js/lib/requirements.js`. This is a planning aid. The registrar and Degree Audit (degreeaudit.yale.edu) have the final word.

Sources, all public, read December 31, 2026:
- **B**: the 2026-27 Bulletin PDF, chapter Academic Requirements and Options, pages 56 to 74 (printed numbers), calendar on page 5, and Transfer Students/Advanced Standing in the admissions chapter. The same text is [online](https://catalog.yale.edu/law/academic-requirements-options/).
- **W**: Registrar, [Writing Requirements](https://law.yale.edu/about-yale-law-school/offices-services/registrar/forms-policies/writing-requirements).
- **C**: Registrar, [Course Registration](https://law.yale.edu/about-yale-law-school/offices-services/registrar/course-registration) and the [Spring 2027 slides](https://law.yale.edu/sites/default/files/Groups/Departments/Registrar/course-selection-spring-2027.pdf).
- **G**: Registrar, [Grades at Yale Law School](https://law.yale.edu/about-yale-law-school/offices-services/registrar/grades-yale-law-school).
- **J**: Registrar, [Joint Degrees](https://law.yale.edu/sites/default/files/area/department/registrar/document/joint-degree-policies.pdf), dated 9/11/2026.
- **M**: Registrar, [ABA 303 Requirements memo](https://law.yale.edu/sites/default/files/area/department/registrar/document/aba-standard-303.pdf) to all students.
- **P**: earlier Bulletins, chapter Academic Requirements and Options: 2023-24, 2024-25, and 2025-26. A student follows the first-term rules of the year they started.
- **K**: the official calendars for [2026-27](https://law.yale.edu/sites/default/files/area/department/academic-affairs/documents/26-27calendar.pdf) and [2027-28](https://law.yale.edu/sites/default/files/area/department/academic-affairs/documents/27-28calendar.pdf).

| Rule | Source |
|---|---|
| 83 units; 66 after the first term (67 for Fall 2023 and earlier); 64 in scheduled classes or direct instruction | B 59, P |
| Units from another school or department, field placements, and co-curricular work are never part of the 64, so joint-degree units are not | B 61, footnote |
| No degree while incomplete work is on the record | B 59 |
| Six full terms in residence; 12 to 16 units a term unless a dean and the registrar approve. The minimum covers the last term too | B 59 |
| First term from Fall 2025: Constitutional Law, Contracts, Procedure, Torts and Regulation, and Introduction to Legal Analysis and Writing, credit/fail, 17 units. Criminal Law and Administration comes later | B 59-61, P (2025-26) |
| Fall 2024: the same, but either Torts or Criminal Law in the first term, and the other one later | P (2024-25) |
| Fall 2023: Constitutional Law, Contracts, Criminal Law and Administration, and Procedure, 16 units. Torts and Regulation comes later | P (2023-24) |
| Professional responsibility: one course of at least 2 units | B |
| 6 experiential units | B |
| Two cross-cultural competency experiences if matriculating Fall 2023 or later: orientation, then a designated program, clinic, or placement. A student in any clinic or placement needs the second one by the first of these, whatever supplies it. YLS:Courses also marks some regular classes | B 60 |
| Supervised Analytic Writing: 3 units, certified with a grade of Pass or higher, only one. In a credit/fail course, a student who meets it there must receive a grade | B 57, 62-63, W |
| Substantial Paper: 2 units, graded (Pass or higher) or credit/fail. Written in a seminar or course, supervised research, or the Intensive Semester, so not in a reading group, a supervised reading or on a journal | B 62-63, W |
| One of the two certified with a final grade before registering for the penultimate term: August 1 for a fall penultimate term, last day of fall exams for a spring one (December 22 in 2026 and in 2027, K). Usually the fifth term, the fourth for joint-degree students | B, W |
| 51 graded units after the first term, 9 of them in the second term | B |
| Credit/fail: all first-term required classes and "certain advanced courses" are offered only that way (G). A student may request a change of grading basis, by a "firm deadline" (S27 slides under C; [form](https://law.yale.edu/about-yale-law-school/offices-services/registrar/forms-policies)). [Important dates](https://law.yale.edu/about-yale-law-school/offices-services/registrar/important-dates), read January 1, 2027: October 9, 2026 and March 12, 2027, "for any course or clinic". Some descriptions say that a class is not available credit/fail. The dates come from the registrar's feed (`grading` in `data/calendar.json`) | C, G |
| Waitlists: the registrar keeps them, except for experiential courses and some limited or permission courses. An email offers the place, with 24 hours to answer (read January 1, 2027). In that break YLS:Courses announced "extended response times" without a length | C |
| Grades: Honors, Pass, Low Pass, Credit, Failure | G |
| One course meets at most one of PR, SAW, Substantial Paper, experiential | B 60, M |
| The seminar and fieldwork of one clinic meet only one of these in a semester | M |
| Up to 5 ungraded units in student-directed programs | B |
| Supervised research, supervised reading, and reading groups: 10 units in total, 6 of research and reading a term, 3 of reading a term, 4 of reading groups in total. More than 3 of research and reading with one supervisor in a term needs the registrar's permission | B 66 (the 3-unit reading limit is also in the 2025-26 text) |
| Outside courses: up to 12 units, ordinarily one a term, never for a writing requirement; no more than 6 units of foreign language study. They are graded on the Law School scale | B 68, C |
| Work at another law school: only if the dean permits it, "ordinarily ... only in cases of significant personal hardship". At most 24 units and one year of residence, earned in residence there, never for a writing requirement. These units are not part of the 64 | B 74, B 61 footnote |
| Leave of absence: only with the permission of the dean or the dean's delegate, and for a fixed time. It earns no units and no term in residence | B 70, B 59 |
| No enrollment in another school during a term in residence | B 59 |
| Joint degrees: up to 12 units and one of the six terms come from the other program. The credit counts toward the graded units. Transfer students are not eligible | J, B 68, G |
| Transfers: at most 28 units, and at least four terms at Yale. Graded transfer credit counts toward the graded units | B (Advanced Standing), G |
| Intensive Semester: up to 12 units, at least 3 graded, only once, in the fourth or fifth term and never the last | B 66-67 |
| A failed course may be repeated for credit, and a required one must be | B 61 |
| Clinic fieldwork earns experiential credit only with its seminar in the same term | B 60 |

## Our interpretations
- **64 units.** The Bulletin's footnote lists what counts and excludes field placements, co-curricular credit, and other schools. It does not name supervised research or reading groups, so we leave them out to be safe, and say that the Bulletin does not settle it. When a joint-degree student's running total covers a term at the other school, up to 12 units of it are left out here, in case they come from there. An externship listing with no separate seminar is left out whole.
- **Graded units.** Units over a limit (outside courses, languages, research) do not count toward the 83, so the planner does not count them as graded either. The Bulletin does not say so in words. "Graded or credit/fail" courses count as graded. Courses outside the Law School count as graded, because the registrar says they are graded on the Law School scale (C, G). One taken credit/fail would not count. A planned course follows the last two terms of the professor it is planned with (`lib/grading.js`); when those differ, or professors differ, its units are not counted as graded and the rule says so.
- **A term at another law school** (`kind: 'visit'`) is one entry of 12 units that fills its term. The term counts toward the six, for at most two terms, and the units toward the 83, for at most 24, always with the words that it counts only if the dean agrees. For a transfer student it is no term of the four at Yale. Whether its units are graded is not known in advance (the registrar lists both graded and ungraded transfer credit, G), so they are not counted as graded and the rule says so. An outside course of more than 4 units reads as more than one course: that number is ours.
- **Directed research and directed reading listed as classes** (“Administrative Law and Bureaucracy: Directed Research”). The Bulletin limits supervised research and reading that “must be arranged with the faculty member and filed with the Office of the Registrar”, and counts “direct faculty instruction” toward the 64. It does not say which of the two such a class is. Its units count as those of a class. Where the 83, the 64, the 10 or the limits of a term would come out otherwise if it were supervised work, the line, the term and the verdict say to ask the registrar, and nothing is said elsewhere. A title without these words is an ordinary class.
- **The student’s own mark “experiential”**, like the one for professional responsibility, on a course that YLS:Courses does not list for it reads “May count” while planned and “Check” once taken, never “Done”.
- **No verdict passes over a term that breaks a rule.** `breaks` of a term in `audit()` holds what the rules do not allow in it, and “Nothing blocks graduation” and “Everything you need is planned” are not said while a coming term has one. `tests/unit/verdict.test.mjs` compares them with a second reading of the Bulletin over thousands of random plans.
- **Student-directed programs** are not defined in that sentence. We count journals, moot court, and similar entries, not reading groups.
- **SAW and Substantial Paper** count only when the student sets `tag`. A listing cannot show which paper a supervisor accepted.
- **Criminal law** accepts any listing YLS:Courses flags as criminal law, though the Bulletin names only Criminal Law and Administration.
- **Shared PR and experiential courses** are placed so that the fewest of the two stay unmet, then so that the fewest units are still needed (`assign`, checked against every possible placement in the tests). A student can move a course with one click, which sets `tag`, and `tag` always wins.
- **Fieldwork without its seminar** (`pair` in the catalog) keeps its units but adds nothing to the experiential total until the seminar is in the same term.
- **Cross-cultural competency.** Orientation is taken as done. The second experience is a course YLS:Courses marks, or `credit.ccc` when the student says that a clinic or an approved program supplied it. If it comes after a first clinic or placement that is still ahead, it is unmet, and only terms up to that clinic are offered. A clinic that is sure to be designated supplies the experience itself, so it sets no date for another course: whoever does not get in has no first clinic yet. If that clinic is over, nothing the student adds can change the timing, so the item is met with `check` ("Check timing") and names both courses. Simulations that enroll like clinics are not clinics here.
- **A passed writing deadline** is shown only once every finished term has courses.
- **Taken** means any term before the newest listed term. Future entries take their units from `usualClass()` in lib/regular.js (docs/ARCHITECTURE.md, Units), which may change.
- The 17 first-term units are credited until the first term is over, whatever the student has added to it, and afterwards while it has no courses. Not for transfers.
- **Which courses fill a term.** The plan's entries. If a term up to the next one has none, the picks in its active schedule (`effectiveTerm` in `planops.js`, used by the board too). Terms before the start or marked away hold nothing.
- **Units** come from `unitsOf` in `planops.js` only. A variable-unit course counts at its minimum, and totals show the range.
- **Papers and professors.** Whether a class has a paper often depends on who teaches it. A course marked for one of the two papers counts without a condition only if every recent class of the professor hoped for, or of every professor, had a paper or a choice of one. Where the catalog gives no evaluation type, nothing is said, and the professor's agreement is the only condition.
- **Repeats.** The Bulletin has no general rule against credit for a repeated course, and no promise of it either, so the units of a repeat are not sure: they stay out of every sum and only raise the upper end of the total ("82–85 of 83 units", "3 may not count"), and the card says so. `repeats` in `lib/requirements.js` decides it for the audit, the card and a shared plan, also for the same course under another name. Near the end the headline asks too, if the degree depends on them. Reading groups, supervised work, directed research, externships, clinics, and yearlong courses carry no note. Workshops do: neither the Bulletin nor the catalog says that a second one earns units. The same course twice in one term is a slip and counts once.
- **First-term courses.** The plan fills in what the catalog tagged "First Term" in the fall the student started, when those classes make up the units of a first term (`scripts/firstterm.mjs`). Otherwise it fills in nothing and counts the units. In Fall 2024 both Criminal Law and Torts were tagged, so it fills in four and asks on the board whether the fifth was Criminal Law or Torts, unless a later term already holds one of them. Until it knows, the 4 units count and the item reads "Criminal Law or Torts". Older versions filled in the five of Fall 2025 for everyone: such an untouched list (`wrongFirst`) is no proof of Torts, and is put right when My plan opens. A 2024 student who names Torts has it last on the list, which is how the two are told apart. Transfers follow the current rule.
- **Clinic halves** (`set`, from `pair` in the catalog) move together. The half that can meet both requirements carries the choice.
- **May count and Check.** Professional responsibility and the second cross-cultural experience read "May count" when the term has no listing yet and the course has not carried the mark every time, or when the student chose a course that YLS:Courses does not list for it. For a finished term, professional responsibility then reads "Check".
- **Intensive Semester** is supervised research with "Intensive Semester" in its title. It stays out of the 10-unit limit and the per-term limits, and 3 of its units count as graded, the least allowed.
- **A verdict before every past term is entered.** "On track so far" means that no gap is larger than 16 units in every open or missing term could close. It says nothing about terms not entered.
- **Two marked papers.** Of the courses that are large enough on their own, a finished one counts, then one that surely has a paper, then the earliest. The same holds for the Substantial Paper, professional responsibility and cross-cultural competency. A second SAW that is as sure as the first gets a warning. Smaller marked pieces may be parts of one paper.
- **Earlier credit** (`profile.credit`). For a transfer it is added to everything here. For anyone else it is a running total through the term before `credit.asOf` (or before the next term if unset), so listed courses are never counted twice. All of it counts as scheduled classes.
- **Transfers** get two terms of residence for their first school and no first-term or second-term rules. The number of terms and the 28-unit limit come from the Bulletin.
- **Open slots** (an own entry with no kind) may turn out graded or not, so the rule is planned with a condition, never met: "Met only if 27 of your 41 units without a chosen class are graded".
- **"Can it fit"** near the end is a rough count: up to 16 units a term, plus slots with no class chosen.

## Not confirmed
- Which classes allow a change to credit/fail, and whether the professor must agree: the request form needs a Yale sign-in. Nor is anything public on how employers see it.
- Whether study at a law school abroad, or a program abroad, counts. The Bulletin speaks only of "another law school". The planner says so and leads to the dean.
- Whether a term at another law school can be the penultimate term, and then moves the date of the first paper. We keep the date.
- Which appointments may supervise a SAW or Substantial Paper. W says only instructors with particular appointments may, and the list is on a page that needs a Yale sign-in.
- Any cap on field placements or on the number of clinics. None is printed in the public sources.
- Whether the 5-unit limit on ungraded student-directed programs also covers reading groups.
- How the Intensive Semester relates to the 10-unit limit on supervised research. The planner tells the student to ask.

## Plan entries without a listing
`{custom: title, u, kind?}`. `kind` is `research`, `reading`, `group`, `student`, `outside`, `language`, `field`, `visit`, or `class`. `language` is a course outside the Law School that also has the limit of 6 units. Without it, the kind is guessed from the title.

## When does a course count in a later term?
Designations change from year to year, and cross-cultural competency was first designated in Spring 2024. A planned course counts as "Planned" when every class of the last two terms in which it ran was designated (`steady()` in `lib/requirements.js`). Otherwise the checklist says that it "may count", and the picker says in how many of its classes it did.
