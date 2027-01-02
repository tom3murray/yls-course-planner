# What ages on this site, and what a student sees then

Each fact below comes from a source that can stop: a page can move, a robot can be turned off, a person can leave. The table says what a student sees if that happens. "By itself" means that nobody has to do anything.

## Facts that come from Yale by themselves

| Fact | Source | If the source stops: after 1 year | After 3 and 10 years |
|---|---|---|---|
| Classes, professors, times, units, seats | Public course catalog, several times a day | After a week a line gives the date of the list. Once the semester is over, or bidding for the next one has begun, a box on every page says "This site is out of date" with the date and a link to YLS:Courses | The same |
| Exam dates | Exam schedule in the catalog | After a week a line says when they were last checked | The out-of-date box |
| Changes to classes | The catalog's change log, and our own comparison | The page says what was checked last, and when | The same |
| School's notice | Catalog | Hidden as soon as the list is a week old | Hidden |
| First and last day, holidays, exam period, last day to change grading | YLS calendar and the registrar's feed, read by robot | Nothing is said of a later semester's days. A calendar file asks the student for them | The same |
| Bidding and add/drop | The catalog gives the days of the semester it is working on with every list of courses. `data/calendar.json` (`enroll`) says where and when they were read | No stage and no day. A page says when bidding usually is ("in late October", by the newest year we know) and links to YLS:Courses | The same |
| Courses of the first term | The classes that the catalog of that fall tags "First Term" (`scripts/firstterm.mjs`) | A student who starts in a fall we do not have is asked nothing and shown none. The units are counted | The same |
| Degree rules | `data/degree-rules.json`, compared with the Bulletin and the registrar's pages by robot | If Yale's words change, My plan names the rule and links to the page. If nobody has looked for half a year, My plan says when we last did. Students who start after the last Bulletin we compared (`bulletin` in the file, raised by the robot when the page names a newer year and every rule is still worded the same) see whose rules these are, and are never told that nothing is missing | The same |
| Limit on Honors (40%, 15 students) | Registrar's page, compared in the same way | As for degree rules | As for degree rules |
| The name of the semester, its tabs, all lists of semesters | The catalog | They stay at the last one, under the out-of-date box | The same |
| Course history, and how often each course ran | Made from the classes above | They stay at the last semester read | The same |

## Facts that a person typed or brought once

| Fact | Source | After 1 year without a person | After 3 and 10 years |
|---|---|---|---|
| Number enrolled in past classes | A spreadsheet, up to Fall 2026 | In past classes each number stands beside its semester. Once two finished semesters in a row have none, lists say once that sizes stop at Fall 2026. From then on sizes order nothing, filter nothing and suggest nothing | A number from more than eight semesters back is also no longer used to say what to expect. It stays in the history, in its own year |
| Professors' pages at Yale | List of addresses, opened January 1, 2027 | New professors have no link. A professor who left may lead to Yale's "not found" page | More of both. Nothing false is shown |
| Topics and everyday words in search | List in `lib/search.js`, matched against titles | New courses are found by title, professor and description, and by topic where a title has a known word | A new field of law has no topic of its own |
| Basic courses ("black letter") | List of title words, our opinion | A new basic course is not marked. The student can mark it | The same |
| Rules for entering classes of Fall 2023, 2024 and 2025 | Typed, with their years | Right for good: they describe the past: the units of the first term, the limit on Honors, the cross-cultural requirement | The same |
| Links to YLS:Courses, the Bulletin, the registrar and evaluations | Typed addresses | A moved page shows Yale's own error | The same |
| Explanation of grades and credit/fail | Typed from the registrar's pages and the Bulletin. Their sentences on both are compared by robot (`WATCH` in `scraper/rules.mjs`) | A new or changed sentence goes to the maintainer. The explanation stays until a person changes it | The same |
| Who runs the site, privacy, where to write (About) | Typed | True while the site stays at the same address on GitHub | The same |

## Years typed in the code

Looked for on January 2, 2027, outside tests, docs and data. Examples in comments are left out.

| Where | What it says | In ten years |
|---|---|---|
| `site/index.html` | It said "Spring 2027" until the scripts ran. Now "Next semester", and publishing writes the real name (`scripts/address.mjs`) | Right |
| `202503` in `lib/honors.js` | The limit on Honors began in Fall 2025 | Right, it is history. If Yale ends the limit, the robot names the rule |
| `202303` in `lib/requirements.js` | Cross-cultural competency is for classes from Fall 2023 on | Right. An end is set under "dropped" in `data/degree-rules.json` |
| `202503` in `lib/planops.js`, `202701` in `lib/store.js`, `2026-12-31` in `views/shared.js` | How to read plans and links saved before 2027 | Right, and hardly used |
| `lib/share.js`, and the patterns `20\d\d` | Dates up to the year 2099 count as dates | Right until then |
| `scripts/degree.mjs` | The Bulletin's year must be from 2020 to 2100 | Right until then |
| `lib/evalpages.js`, `lib/dates.js`, `scripts/nextterm.mjs`, `scraper/judge.mjs`, `clock.yml` | Days and months of any year, such as February 1, used where Yale's calendar is missing | Right while the school year keeps its shape |
| `SEATS_150` in `lib/says.js` | Yale lists 150 seats for most open classes | Said only beside a class with exactly 150. Wrong if Yale stops doing so |
| `scraper/requests.seed.json` | The catalog's requests as of January 1, 2027 | A spare. If Yale's page has changed by then, it no longer helps, and the browser reads |
| `package.json`, `uses:` in `site.yml` | Versions of Playwright and of GitHub's actions | They stop working one day. Without Playwright the plain requests go on, but new code cannot pass its tests. Without an action nothing is published, and a note says which to renew |

## Class sizes have no public source

On January 1, 2027 we looked at the Bulletin's list of courses, the registrar's page and the school's ABA disclosures page, and searched law.yale.edu and bulletin.yale.edu. None gives the size of a class. Two things were not read: the PDF "Standard 509 Information Report", and the Bulletin as a PDF. Sizes appear only after sign-in, which this site does not use. So the site is built to do without them.

## How freshness is said

- Under a week: only a date, on Courses and in About.
- A week or more: one line on the pages of next semester.
- The semester is over, or bidding for the next has begun, and nothing newer came: a box on every page.
- The semester is over, and the site still reads the catalog, but the next one is not posted: one line says so.
- A wrong clock: before any of these shows, the site asks its own server for the time. Without a connection it goes by the device, but never earlier than the day its copy was made.
- A copy kept for use without a connection follows the same rules, so one that is months old says that it is out of date.

## Growth

The site loads the newest 12 falls and springs, which is six years (`KEEP` in `scripts/build-data.mjs`). Older classes go to `past.json`. It is read when a student presses "Show classes before ..." or when a saved plan names an older class.

Measured with a made-up catalog of 28 semesters, on a phone-like connection with a slow processor (median of five):

| | 8 semesters (today) | 28, limited | 28, all loaded |
|---|---|---|---|
| Course list, compressed | 103 KB | 110 KB | 279 KB |
| Coming semester, compressed | 17 KB | 14 KB | 14 KB |
| Older classes, only when asked | none | 170 KB | none |
| Schedule appears | 1.7 s | 1.9 s | 1.9 s |
| All courses appears | 4.2 s | 4.3 s | 5.2 s |
| My plan appears | 3.9 s | 4.0 s | 4.9 s |
| Memory, My plan | 7 MB | 7 MB | 11 MB |

Plans and notes of a made-up student with seven semesters take 12 KB of the browser's storage. Browsers usually allow about 5,000 KB. Tables show the latest four school years first, and one button at a time goes further back.

## Browsers

The pages load nothing from another host: no fonts, scripts or analytics. Links to Yale and GitHub open only when pressed.

- **The oldest browsers that work: Safari and every browser on iOS 16.4 (March 2023), Chrome and Edge 111 (March 2023), Firefox 121 (December 2023).** Worked out from what the code uses, and tried by taking those features away from a new Chrome (`tests/e2e/scenarios/odd-browsers.mjs`), not in the old browsers themselves.
- What sets the limit: `(?<=…)` in regular expressions (Safari 16.4; an older one cannot even read the scripts), `color-mix()` (Chrome 111), `:has()` (Firefox 121). Also needed: modules, `dialog`, container queries, `structuredClone`, `findLast`. Just below the limit the pages may open and look wrong in places.
- `light-dark()` is from 2024 (Safari 17.5, Chrome 123, Firefox 120). Without it every color would be missing, so `@supports not (color:light-dark(...))` in `css/base.css`, `week.css` and `plan.css` gives the light ones, also on a dark device. A new color needs its light value there: `tests/unit/oldbrowsers.test.mjs` fails until it has one.
- Popover is from 2023 and 2024 (Chrome 114, Safari 17, Firefox 125). Without it `js/lib/popover.js` opens and closes the menu and the words that explain themselves.
- Milder without: nested CSS (Safari 16.5, Chrome 112; only for large text, a crowded printed plan and the filter window), `subgrid` (Chrome 117; rows of cards do not line up), `text-wrap`, `field-sizing`, `content-visibility`.
- A browser that cannot run the scripts reads at once that it is too old: the script under `<main>` in `index.html`, in words that old browsers know. Not used, because too new: `toSorted`, `Object.groupBy`, the `v` flag, iterator helpers. The same test watches for them.
- Used only where present: `CompressionStream` (else share links are longer), `requestIdleCallback`, `checkVisibility`, `navigator.connection`.
- Removed: `navigator.platform`, which is deprecated.
- If the scripts do not run, the page itself shows a message after 12 seconds, with the way to YLS:Courses. If the browser blocks storage or cookies, or the storage is full, the site works and says at the first change that nothing is saved. Without the offline worker (a private window) it loads from the server, and a button whose file does not arrive says so. Nobody can tell a private window from another one, so only About says that closing it erases the plan.
- A page left open over midnight at Yale is drawn again when it is looked at next, but not under an open window (`lib/uptodate.js`). One that comes back with the Back button reads the saved plan again.
- A browser that translates the page replaces its words. So a press is found with `around()` in `lib/dom.js` and not with `event.target.closest`, and no code decides by a word on the screen.
