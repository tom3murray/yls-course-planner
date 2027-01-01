# Course identity and recurrence estimates

## Course identity (`scripts/titles.mjs`)
A course is identified by its normalised title, because course numbers are not reliable across terms.
`ALIASES` maps an old slug to the slug used now. Students' saved picks store group ids, so the rules are:
never delete an alias line, and point every alias straight at the final id (one hop, checked by a test).
Each group with old ids carries `aliases: [old ids]` in `core.json`, so the site can map a saved or shared
old id forward.

Candidates were found by comparing titles, descriptions, instructors and course numbers, then judged by hand.

| Merged | Why |
|---|---|
| Corruption / democracy (words reordered); state constitutional law / rights; tax "financial" / "finance" basics; memos, briefs (and sentences); international trade seminar / course | Same instructors and number or description; wording change only |
| Originalism and the Living Constitution (now "Advanced Constitutional Law: ...") | Same number, instructors, description |
| Brain injury directed research (punctuation); advanced foreign relations and international law (word order); poetry and law reading group | Same instructor, only the title differs |
| Advanced reentry clinic with and without "Fieldwork" | Same number and instructor |
| Advanced civil rights advocacy clinic into its seminar | Keeps the number; the fieldwork became a new separate course |
| Reproductive Rights and Justice Project into Gender and Reproductive Justice Clinic (all four parts) | Clinic renamed; fieldwork, seminar and advanced parts kept apart |
| Discrimination analyses; Department of Justice; litigating civil rights; reconsideration of the administrative state | Retitled, same instructor, number and description |
| Employment Discrimination Law into Theory and Practice of Workplace Discrimination Law | Same number, instructor, description |
| Trade secrets and patents (three titles) | Same number and instructor |
| History of the common law | Same number and description (new instructor) |
| Essentials of Research and Writing into Writing and Research for Legal Practice | Same number and description |
| Property "seminar" (one term) into Property | Same number and description |
| Criminal Law, and Criminal Law and Administration I, into Criminal Law and Administration | Same basic course |
| Criminal procedure investigation(s) titles; adjudication with right to counsel | Same subject taught by different professors, so students can compare them |
| Workplace workshop, human rights workshop, negotiating professionally, Green Haven and two other reading groups | A yearly subtitle on a continuing course |

Deliberately kept apart: seminar, fieldwork, advanced and directed research versions; clinic fieldwork that
split into separate tracks (housing, veterans, worker and immigrant rights, rule of law, mass incarceration);
federal criminal justice clinic and the older criminal justice advocacy clinic; securities regulation and the
differently numbered securities markets course; secured transactions and its drafting add-ons.

### Renames between terms, found by rule (`scripts/joins.mjs`)
After each read the scraper looks at every stored term, oldest first. A course new to the record takes over the history of an older one
that the term no longer lists, when one of these holds:

| Course number | Professor | What else |
|---|---|---|
| same | any | half of one description is in the other, and at least 15% the other way |
| same | same | 30% of each description is in the other |
| different | same | 90% of each description is in the other |
| one of the two is the same | | the title has the same words in another order |

Only runs of four words that at most three courses of a term use are compared, because clinics share whole paragraphs.
Never joined: one course that became two, or two that became one; a seminar and a fieldwork; directed research or a reading group and
anything else; a track ("Fieldwork: X"); names in `SPLITS` or `DIVIDED`; two names that any term lists side by side.
A join is recorded in `data/aliases.json` and stays, whatever happens to the descriptions. It is dropped only when a term lists both
names side by side: then they were two courses. A line in `ALIASES` always wins.

Tested on Fall 2023 to Spring 2027 without the hand-made list: 26 joins, all 26 on the list, which has 51 old names for these terms. Also none wrong with any one term
missing, with the terms in reverse, or in 12 random orders (310 joins). What it cannot see: a rename with a rewritten description, and reading groups,
which have no description. Those start a new record, which fills up again in two or three years. Add a line to `ALIASES` to join them sooner.

## Recurrence estimates (`seasonChance` in `site/js/lib/regular.js`)
`g.fc.fall` and `g.fc.spring` estimate the chance of a listing in a future fall or spring. They are guesses, never listings.

One rule: the share of that season's covered terms in which the course ran, and nothing else. `0.05 + 0.75 * share ^ 1.5`, where one past term alone
counts as one of two. A class that was divided (`DIVIDED` in `scripts/titles.mjs`) also counts the terms in which it ran whole, before its own first term (`recordOf`): the history, the words and the number all use that one record. A student sees the same count beside the word ("Offered 3 of the last 4 falls"), so the two cannot contradict each other: more terms never
give less, and the same record gives the same word in fall and spring. `scripts/forecast.mjs` stores the number at every build, and every page reads it there.

| Of the last 4 falls | Number | Word |
|---|---|---|
| 4 | 0.80 | Likely |
| 3 | 0.54 | Likely |
| 2 | 0.32 | Possible |
| 1 | 0.14 | Unlikely |
| 0 | 0.05 | Unlikely |

**The words say when it ran, and promise nothing.** Beside the estimate stands the record of that semester (`someYears`): "Every other spring so far: 2025 and 2027", "Ran in spring 2025 and 2026", "Offered 3 of the last 4 falls, not in 2026" (the year is named when it was the latest one).
A course that is only Possible in a later term says so on its card in My plan too, in its window and in a shared plan, and a requirement that rests on it reads "Planned, if the course runs" (`unsureIn` in `site/js/lib/planops.js`).

The number does not follow the pattern of every other year. We tried it, and it forecasts worse: of the courses that had run every other year for three terms of a season, those not due ran in 53% of cases (n = 76) and those due in 17% (n = 234).
On these cases the rule scores 0.169, and one that says 0.32 for the due year and 0.14 for the other scores 0.221. Over all forecasts it would go from 0.147 to 0.151. So Spring 2028 and Spring 2029 have one estimate, and the years stand beside it for the student to judge.

**A warning follows the pattern where the number does not** (`offYear`). Of the 25 courses that ran, skipped a year, and ran again in one semester and never in the other, 10 (40%) ran in the next year they were due to skip, so three in five did skip it. Of the 13 that also run in the other semester, 10 ran, so they get no warning. The card then says "May skip Fall 2028: ran in fall 2023 and 2025", and the window calls it a pattern, not a promise. The numbers are small, and the warning says "may".
A course that ran most years of a semester but not the last time (`leftOut`) says so in place of a plain "Likely": "Not offered in Fall 2026". Such courses ran again the next year in 16 of 53 cases (run, run, skipped).

The filter "When to expect it" passes a course for a season when it is at least Possible there.

### Backtest (`node scripts/backtest.mjs`, after `npm run build`)
Each term from Spring 2025 to Spring 2027 is forecast from the terms before it only, one term ahead and two. Figures from January 2027:

| | Next unlisted term (2,369) | The term after that (1,810) |
|---|---|---|
| Brier score (lower is better), this rule | 0.151 | 0.143 |
| The regression used until December 2026 | 0.127 | 0.129 |
| Listed same season last year | 0.245 | 0.244 |
| Base rate | 0.213 | 0.216 |

| Wording | Next unlisted term: n, we said, listed | The term after that: n, we said, listed |
|---|---|---|
| Likely (0.5+) | 412, 80%, 78% | 405, 80%, 78% |
| Possible (0.25 to 0.5) | 660, 35%, 39% | 452, 36%, 32% |
| Unlikely (under 0.25) | 1297, 9%, 11% | 953, 10%, 12% |

What it costs: the old regression was on the right side of one half in 83.5% of forecasts, this rule in 80.0%. It also used the other season, the
professor and the kind of course, which a student could not see, and so it called a course offered every fall only "Possible".

Limits: no forecast in this test had four terms of one season behind it, so "3 of 4" and "4 of 4" are untested. The nearest tested records are
2 of 3 (listed 47% of the time, n = 273) and 3 of 3 (80%, n = 362). "Likely" for 3 of 4 is therefore an interpolation, and the weakest claim here.
A course that began recently is judged by the whole record, so it looks weaker than it may be. The curve was fitted on these same terms. Leave and visiting plans are not in the data.

### The professor (`site/js/lib/profhist.js`)
Four forms: "Probably Stephen Carter"; "Usually Christine Jolls", where the same people taught it every time, three times or more, but the estimate stays below the mark for "Probably"; "Last taught by Stephen Carter", which only states the past, where the course is Unlikely that season, or one person or team taught it but too little speaks for a return, or they taught nothing at YLS in the last two terms (no past forecast tests such a name); or that it is not clear yet, with two recent teachers. Every page takes the words and numbers from `whoIn` in `site/js/lib/usual.js`. A name without a word is in the catalog for next semester; a plan card under Either leaves out "Probably" to stay short. "Right" means that one of the people we named taught it.

A team also names its regulars: whoever taught it in each of its last two terms of that season, and in its latest term. They came back in 278 of 320 clinics (87%) and in 84 of 105 other co-taught courses (80%).

| Estimate | On the site | n | We said | Right |
|---|---|---|---|---|
| 0.7 and up | "Probably Stephen Carter" | 847 | 87% | 94% |
| 0.4 to 0.7 | "Not clear yet", with recent teachers | 114 | 58% | 57% |

The list of all courses says "Usually" only of the people named this way in every season the course is expected in (`usualTeachers`).

### Does this semester fit? (`conflict` in `site/js/lib/planops.js`)
The one answer behind every warning: cards, the sheet's choices, drag hints, messages and shared plans. It reads the same record as the history, and says nothing where it cannot tell.

| Level | When | Says |
|---|---|---|
| `no` | The coming term is posted, and does not list the course or the professor hoped for | "Not listed in Spring 2027" |
| `unlikely` | At most 1 of 4 in this season, and more in the other | "Usually in fall", "Rarely in spring", "Only in fall so far", "Offered once, in fall" |
| `year` | A yearlong course that starts in the other season, or has no second term in the plan | "Starts in fall", or "Yearlong since 2025, starts in fall" where the record shows one-term classes before |
| `prof` | The professor hoped for taught it only in the other season; or once in this one, not the last time it ran, and more often in the other | "Carter teaches it in spring", "Kahan mostly teaches it in spring" |
| `off` | A course of every other year, in the year between | "May skip Fall 2028: ran in fall 2023 and 2025" |

Apart from the off years it never speaks against the semester where the site itself puts a course, nor against a professor the pages name for that season. `better` is the nearest open term without a conflict of its own, or nothing: a course offered
once has none. The caller passes the open terms, without leaves, the assigned first term and terms after graduation. `rareIn` covers the rest: thin in both seasons, so no other semester would help.
`tests/unit/conflict.test.mjs` checks every course, season and professor against the offerings themselves.

### Did two planned courses meet at the same time? (`metTogether` in `site/js/lib/plannotes.js`)
Times of a later term are not known. But of 1120 pairs of courses that overlapped in one year, 505 (45%) overlapped again the year after, and 436 of 794 (55%) when both kept their professors. Of any two courses 1 in 13 does. So the later of two cards warns "Same time as Professional Responsibility in Fall 2026", and its window gives both times and says that times can change. It speaks only when every class the student could expect of one overlaps every class of the other.

## Class sizes (`site/js/lib/usual.js`)
One rule, wherever a range of class sizes is shown (list of courses, course page, table of professors, My plan): **the smallest and the largest of all the
classes it speaks of whose enrollment we know** (since Fall 2023). For a course, all its classes; for a professor, all of that professor's classes in the course. No class is left out as
old or unusual, so a range always agrees with the table of past classes, and a test checks that for every course.
**In the short summaries** (a course's fall or spring in a list, a plan card, the estimate) a named professor leads with their own classes in that semester, and classes of others
that had 20 students more or fewer (or 8, when that is also half as large again) are added with their names: "30 to 81, or 102 with Smith" ("with other professors" when there are more than two to name). Where several could teach it, the line gives the
whole range of each one's own classes, and then the others: "10 to 26 with Romano, 73 with Sanga, or 59 to 91 with Morley or Myers". A single class is never picked out of a professor's range. The latest class of the semester is never left out, however close it is. The cards have only the names and their own numbers: "Romano, 10 to 26 enrolled, or Sanga, 73". One kind of class is left out there when the course has others in that semester: one whose title says that it is for clerks, such as "Federal Courts for
Federal Clerks". Nothing else in the catalog marks a special section reliably. Numbers from the other semester say so: "15 in a fall class". The plan card and the estimate add the record of that semester (`someYears`) for a
semester the course sometimes skips, unless a warning says the same. `tests/unit/truth.test.mjs` holds every course to this.
A wide range is explained, never narrowed: the course page adds what divides it, by kind of class (first-year small groups, large classes, upper-level classes) or by professor.
The word "usually" is not used for a range. An expected size is given next to a professor, because the size follows the professor more than the course.
The filter "Usual class size" needs one number and uses the middle one of the last four terms, never mixing small groups with lectures.

## Relations (`scripts/relations.mjs`)
Prerequisites, first clinics, seminar and fieldwork pairs, and yearlong courses are read from catalog sentences by strict
patterns. A sentence counts only when it states a rule and names a course we know. Statements such as "not a
prerequisite", "preferred" and "or taken in parallel" are ignored. Run `node scripts/relations.mjs` to print every match
with its sentence, and read the list again when the catalog changes. A few of the matches rest on hand-made lists in that file
(first clinics with another name, and subjects such as "criminal law" used in place of a title).
