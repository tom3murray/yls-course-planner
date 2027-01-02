# Course identity and the recent record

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
| Seminar in Private Law | Same number (21497) and professor, a new subtitle each year. `baseTitle` leaves the subtitle out, so the next one joins by itself |

Deliberately kept apart: seminar, fieldwork, advanced and directed research versions; clinic fieldwork that
split into separate tracks (housing, veterans, worker and immigrant rights, rule of law, mass incarceration);
federal criminal justice clinic and the older criminal justice advocacy clinic; securities regulation and the
differently numbered securities markets course; secured transactions and its drafting add-ons.

## The recent record (`site/js/lib/record.js`)
The site does not forecast. For each course and each of fall and spring it says what happened: "Ran 3 of the last 4 falls". `indexCore()` makes one record per course at load (`g.record`), and every list, filter, order, window, warning and page reads it. Nothing is stored in `core.json`.

**What is counted.** The last four falls, or springs, that the catalog covers, up to the newest posted term. A term without classes, one that is missing, and one that is only partly posted (`posting`) are not covered: they do not count, and the words then say "on record". Each term counts once, however many sections ran. Renamed and divided courses follow the table above. A yearlong course counts in the terms it is listed in. While the next list still grows, nobody is called absent from it, but a course that stands in it counts as running then (`makeRecord`).

**New courses.** When the first listing ever, in any season, is inside the window and the catalog covers at least four terms (two school years) before it, the count starts there. That is the first listing on this site and no more: at least eight of these courses stand in Bulletins from before Fall 2023, which the site does not read, so no page says that a course is new or when it began. A course first seen earlier than that may be older than our record, so it is counted like any other. With one chance or none in a season it says "First listed here in Fall 2029", otherwise "Ran all 3 falls since first listed here". Where its first class took the number of another course that ran no more, it may be that course under a new name, so the words say "under this name" instead.


**A class that nobody took** did not run. `scripts/build-data.mjs` marks it with `none: 1` from the enrollment of its finished term (not one on the calendar of another school, which may have met without a law student), and `held()` in `record.js` leaves it out of every count. It still says since when the course is listed.

| Word | When |
|---|---|
| Every fall | All that count, at least 2 |
| Most falls | More than half |
| Some falls | Half or fewer, and at least one of the last two. Also a single fall on record |
| Not in the last 2 falls | Ran in the window, but in neither of the last two |
| Did not run in the last 4 falls | Nothing in the window |

**Regular** means every or most in fall or in spring, or in at least three of the last four school years, whichever semester it was. It orders suggestions and sets the filter "How often".

**Warnings** (`conflict` and `unsureIn` in `site/js/lib/planops.js`) come from the record alone:

| Level | When | Says |
|---|---|---|
| `no` | The coming term is posted, and does not list the course or the professor hoped for. Comes before the record | "Not listed yet", "Not in the list so far" or "Did not run in Spring 2027", by the date (`missingIn` in lib/dates.js) |
| `season` | Not lately, or nothing in the window | "Not in the last 2 falls", or the count |
| `prof` | The professor hoped for taught it in none of the last four of this season | "Carter has not taught it in a fall lately" |
| `year` | A yearlong course that starts in the other season, or has no second term in the plan | "Starts in fall" |
| none, a plain note | Some, or new | "Ran 2 of the last 4 falls" |

**Every other year.** A course of every other year reads "Some falls (2 of the last 4)", with the years in its window. We do not say which year it may skip: of courses with that pattern, those not due ran more often than those due.

### Courses that stopped
The table of a course shows as many school years as the counts speak of: four, or five while the coming fall has no spring yet, or where a semester is missing (`shownYears` in components/history.js).

`gone` in the record: no class in the last four school years. Long-term Courses lists them last, under "Not offered in the last four years", and leaves them out of every count. A search still finds them. "Usually" on a course page speaks of the last four terms in which it ran.

### How often each word was followed by a class (`node scripts/backtest.mjs`)
Each term with two earlier ones of its season was held out, and the record made from the terms before it. Fall 2025 to Spring 2027, in January 2027. These figures are for us, and no page shows them.

| The word before the term | Courses | Ran in it | Share |
|---|---|---|---|
| Every fall | 452 | 345 | 76% |
| Most falls | 96 | 40 | 42% |
| Some falls | 300 | 70 | 23% |
| New, one class in that season | 258 | 78 | 30% |
| New, none in that season yet | 464 | 41 | 9% |
| Not in the last 2 | 117 | 10 | 9% |
| Not in this season lately | 323 | 16 | 5% |

Limits: no held out term had four of its season before it, so "3 of 4" and "4 of 4" are not tested yet. "Most falls" here means 2 of 3. Run it again when more terms are in.

### Who taught it, and how many enrolled (`site/js/lib/usual.js`)
Everyone who taught the course in the window, newest first, each with the year: "Jolls in 2026, 46 enrolled". Nobody is named who taught nothing here in the last four terms (`teachesHere` in `lib/profhist.js`, the one test for lists, warnings, grading and the professor hoped for). A number is from the latest class of that person, with its year. If they have none, it is the latest class of someone else, who is then named. Where nothing in the window has a number, an older class stands with its year. Special sections for clerks and first-year small groups are left out where there are others. The size filter and the orders by size go by the numbers that the row shows, those of whoever taught it the last time.

### Did two planned courses meet at the same time? (`metTogether` in `site/js/lib/plannotes.js`)
The later of two cards says "Same time as Professional Responsibility in Fall 2026" when every class of one overlapped every class of the other the last time that fall or spring was held. The window gives both times and says that times can change.

## Relations (`scripts/relations.mjs`)
Prerequisites, first clinics, seminar and fieldwork pairs, and yearlong courses are read from catalog sentences by strict
patterns. A sentence counts only when it states a rule and names a course we know. Statements such as "not a
prerequisite", "preferred" and "or taken in parallel" are ignored. Run `node scripts/relations.mjs` to print every match
with its sentence, and read the list again when the catalog changes. A few of the matches rest on hand-made lists in that file
(first clinics with another name, and subjects such as "criminal law" used in place of a title).

## Renames between terms, found by rule (`scripts/joins.mjs`)
After each read the scraper looks at every stored term, oldest first. A course new to the record takes over the history of an older one
that the term no longer lists, when one of these holds:

| Course number | Professor | What else |
|---|---|---|
| same | any | half of one description is in the other, and at least 15% the other way |
| same | same | 30% of each description is in the other |
| different | same | 90% of each description is in the other, and the titles share a word that says something (not only "law" or "seminar") |
| one of the two is the same | | the title has the same words in another order |

Only runs of four words that at most three courses of a term use are compared, because clinics share whole paragraphs.
Never joined: one course that became two, or two that became one; a seminar and a fieldwork; directed research or a reading group and
anything else; a track ("Fieldwork: X"); names in `SPLITS` or `DIVIDED`; two names that any term lists side by side.
A join is recorded in `data/aliases.json` and stays, whatever happens to the descriptions. It is dropped when a term lists both
names side by side, or when the old name comes back after the new one for another class: then they were two courses. It is the same
course if it has a number it had before, and its professor or text; whoever teaches it later changes nothing. A rename is looked for once a full
term is posted: at least 85% of the median of the last three of its season. It is dropped too when a title
is corrected to what it was before. A line in `ALIASES` always wins. `SPLITS` tells two courses with one title apart by professor, in every term.
Two courses that share a title are joined by it. `twinTitles` names a class of the newest term in the report when its professor, its number and its text are all new to the course while somebody else taught it in the last two years. On Fall 2024 to Spring 2027 that is none to three classes a term, mostly one subject with a new teacher, and Regulating Artificial Intelligence was among them. A person decides.

Tested on Fall 2023 to Spring 2027 without the hand-made list: 25 joins, all 25 on the list, which has 51 old names for these terms. Also none wrong with any one term
missing, with the terms in reverse, or in 12 random orders (310 joins). What it cannot see: a rename with a rewritten description, and reading groups,
which have no description. Those start a new record, which fills up again in two or three years. Add a line to `ALIASES` to join them sooner.
