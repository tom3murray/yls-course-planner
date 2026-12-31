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

## Recurrence estimates (`scripts/forecast.mjs`)
`g.fc.fall` and `g.fc.spring` estimate the chance of a listing in a future fall or spring. They are guesses,
never listings.

The model is a ridge-regularised logistic regression refit at every build on "what was known before term k,
was it listed in term k?". Inputs: listed last time the season came round; share of past same seasons
(recent years count more); share of the other season; listed in the past year; seen only once; possible
alternate-year pattern; how established the latest instructor is; clinic; reading group; required first-term
course; an unbroken streak in the season, and an unbroken streak for a course that runs only in that season (both
grow with the length of the streak). With fewer than three terms it falls back to the season share.

## Backtest (`node scripts/backtest.mjs`, after `npm run build`)
Each term from Spring 2025 to Spring 2027 is forecast from the terms before it only. The course page speaks of two terms, so
both are tested: the first term after the newest one known, and the term after that. `tests/unit/calibration.test.mjs` fails when a word is no longer
earned. Figures from December 2026:

| One term ahead: 2,382 forecasts, 30% listed | Brier (lower is better) |
|---|---|
| Model | 0.127 |
| Listed same season last year | 0.244 |
| Weighted season share | 0.150 |
| Base rate | 0.212 |

| Wording | Next unlisted term: n, we said, listed | The term after that: n, we said, listed |
|---|---|---|
| Very likely (0.75+) | 406, 87%, 84% | 344, 87%, 81% |
| Likely (0.5 to 0.75) | 221, 63%, 63% | 184, 63%, 65% |
| Possible (0.25 to 0.5) | 358, 35%, 27% | 243, 35%, 29% |
| Unlikely (under 0.25) | 1397, 10%, 10% | 1048, 10%, 10% |

Every word is earned, so these thresholds stayed. Known weakness: a course other than a clinic that was offered in every single term is
listed again about nine times in ten, but gets about 0.79, and so is sometimes only "Likely". Seven extra inputs were tried for it. None improved
the Brier score by more than 0.002, and the one that helped these courses most took far too much from courses that missed a single term, so none was kept.

### The professor (`site/js/lib/profhist.js`)
"Right" means that one of the people we named taught it, among courses that ran with a professor named (both horizons together).

| Estimate | On the site | n | We said | Right |
|---|---|---|---|---|
| 0.7 and up | "Probably Stephen Carter" | 883 | 87% | 95% |
| 0.5 to 0.7 | "Maybe Amy Kapczynski" | 101 | 60% | 58% |
| under 0.5 | "Who will teach it is not clear", with up to three recent teachers | 15 (0.4 to 0.5) | 46% | 40% |

Until December 2026 everything from 0.4 up read "Probably". Half of the "Probably" cases are easy, because the course has only ever had one
teacher or team; for the others it is right 92% of the time. The two limits were chosen on these same terms.

### Streaks
Courses offered every time in one season and never in the other (the streak inputs, added in December 2026):

| Streak so far | Forecasts | Mean estimate before | Mean estimate now | Actually listed |
|---|---|---|---|---|
| All streaks | 115 | 57% | 63% | 70% |
| 2 of 2 | 72 | not measured | 57% | 65% |
| 3 of 3 | 43 | not measured | 73% | 79% |

A course offered in four of four springs and no fall now gets about 0.79 for spring, up from about 0.55. No four-term
streak has been tested yet, because the fifth spring has not happened, so 0.79 rests on the three-term result.

Limits: only four falls and four springs exist, and the inputs and the merged titles were chosen while
looking at this backtest, so treat the figures as somewhat optimistic. The estimates are one term ahead;
courses two or three years out are less certain. Leave and visiting plans are not in the data.

## Class sizes (`site/js/lib/usual.js`)
One rule, wherever a range of class sizes is shown (list of courses, course page, table of professors, My plan): **the smallest and the largest of all the
classes it speaks of whose enrollment we know** (since Fall 2023). For a course, all its classes; for a professor, all of that professor's classes in the course. No class is left out as
old or unusual, so a range always agrees with the table of past classes, and a test checks that for every course.
A wide range is explained, never narrowed: the course page adds what divides it, by kind of class (first-year small groups, large classes, upper-level classes) or by professor.
The word "usually" is not used for a range. An expected size is given next to a professor, because the size follows the professor more than the course.
The filter "Usual class size" needs one number and uses the middle one of the last four terms, never mixing small groups with lectures.

## Relations (`scripts/relations.mjs`)
Prerequisites, first clinics, seminar and fieldwork pairs, and yearlong courses are read from catalog sentences by strict
patterns. A sentence counts only when it states a rule and names a course we know. Statements such as "not a
prerequisite", "preferred" and "or taken in parallel" are ignored. Run `node scripts/relations.mjs` to print every match
with its sentence, and read the list again when the catalog changes. A few of the matches rest on hand-made lists in that file
(first clinics with another name, and subjects such as "criminal law" used in place of a title).
