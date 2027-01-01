# How the site survives changes at YLS

The rule: **a doubtful read never replaces good data.** The site keeps showing the last good copy and says when it was checked.

## Reading (scraper/)
All settings, including the catalog address, are in `scraper/config.json`.
1. **Without a browser** (`scraper/direct.mjs`): repeats the page's own requests with plain fetch. A browser run writes them down in `data/requests.json`; nothing in it is personal.
2. **With a browser** (`openCatalog` in `page.mjs`): opens the page, repeats the request it makes, and writes the requests down again. It takes over when the catalog was updated, or when plain requests fail or give a doubtful list. It also has a turn once a week, so neither way breaks unnoticed. If the browser or Playwright is gone, plain requests carry on alone, taking new request versions from the catalog's scripts.
3. **From the screen** (`viaPage` in `page.mjs`): reads the course cards page by page. It covers only the term on screen, and no exams, seat caps, honors rules or descriptions; those stay as stored.

To try one way on the real catalog: `CATALOG_FORCE=direct|browser|page DATA_DIR=<copy of data> node scraper/scrape.mjs`.

**Each field is read on its own** (`readRow` in `shape.mjs`): from its place today, or else from wherever it sits, by the names in `F`. `scraper/fields.mjs` turns every format we could think of into ours ("1:30 PM", "MW", "Last, First"). A value it cannot read is `undefined`, never a guess.

**What numbers and labels mean** (`scraper/meaning.mjs`): the reader takes it from the catalog's own lists ("2 = Published"), matched word for word with `scripts/labels.mjs`. If a value vanishes and at least 90% of its classes now carry one new value, that is its new name, kept in `data/meanings.json`. A new name that begins with a new semester is recognized by the same courses in earlier ones. A label that says "not" is never taken for a new name. What nothing explains is reported: a class keeps its stored value, and a new label is shown in the catalog's own words.

**Which semester** (`scraper/terms.mjs`): the label decides ("Spring 2027"), so the catalog's codes may take any form. They are used only to ask the catalog and to link to it.

**When Yale refuses the reader** (`refused` in `direct.mjs`: error 403 or 429, or the page of a robot check), the reading stops at the first refusal. No other way is tried and no check is passed. The cause is `blocked`, and while its issue is open `scripts/start-if-due.sh` starts a reading only every 8 hours.

**How much is asked.** Exam dates take a request for each exam, over a hundred in all. They are read about once a day, and sooner for a term in which a class came, went or changed its title, times or kind of exam. The live site carries the reader's own check times (`data/status.json`), and the next run goes by them, but only if the live exam dates are the saved ones. The calendar and the degree pages are read once a day in the same way.

Redirects inside yale.edu are followed. A sign-in page, a move outside Yale, an outage and a changed layout are told apart. The last resort asks only whether other Yale sites answer, to tell a catalog outage from a network problem.

**The catalog's Change Log tab** (`changeLog` in `page.mjs`, `judgeLog` in `judge.mjs`) is an extra, read after the course files are saved and within 90 seconds. It gives a date and the new value, never the old one. Entries are kept in `data/yls-log.json`, because the catalog may drop them. A failure keeps the stored log, is reported as cause `log`, and does not touch the course update. Room values are never stored: the catalog's page hides them from visitors, though its answer contains them. `scripts/changes.mjs` merges the log with our own comparison (`data/changelog.json`): their date, our old value. The course list decides what is offered, so a listed class is never reported as canceled.

## The calendar and the degree rules (scraper/yearly.mjs)
A page that is down, has moved, asks for a sign-in, is half there or looks different changes nothing. Stored dates and rules stay with their date. A term is taken only if all its dates are there, agree with their weekdays and make sense, and if it has not lost most of its days without classes. A rule counts as changed only if the page is the one we mean and still states most of the others (`isPage` in `rules.mjs`). The alert names the page: at once when the dates of the coming term cannot be read from it, else after three weeks. `also` in the outcome carries everything that is wrong beside the main cause, and the issue lists it.

People edit `data/degree-rules.json` by hand. If it has a mistake, `scripts/good-rules.mjs` takes the newest earlier version that works, the run of that commit turns red, and the issue says what to correct.

## Judging (scraper/judge.mjs)
In this order, for each term on its own:
- **Rows** (`tidy`): a class with an unusable CRN or title keeps its stored one. A row that cannot be placed is left out, and over 20% of them refuse the term.
- **Whose courses** (`whose`): the courses of another term are refused, and so is a finished term with under 80% of its CRNs. New CRNs for a coming term are believed after a day.
- **Fields** (`mend`): when over 25% of a term's classes lose a field, or change their professors, units, times or titles at once, the stored values stay, the rest of the read is used, and the site says from which day those values are. A new class without readable times or units is held back. Times and titles that changed everywhere are believed after a week; units and professors never are, because that is a new format.
- **Size** (`judge`): 15% to 50% fewer courses are believed after the catalog has said the same for a day, a list that is shorter than its own count or over 50% smaller after a week, over 60% smaller after four weeks. Until then nothing is taken away, and what was read is used (`data/pending.json`).
- **Exams** (`mendExams`, `examsIn`): the same per field. A date outside its semester is not used.
- A finished term never loses classes or exams.
- A person who has compared the catalog can run "Update and publish" with **accept** ticked.

Courses and exams have separate check times (`parts` in `data/raw/_status.json`). Same term, same CRN, new title: a rename, recorded in `data/aliases.json`, and students' picks follow. A course renamed between two terms is joined by its number, professor and description (`scripts/joins.mjs`), and parted again if both names turn up in one term. A class called "Title TBD" has an id of its own until it gets a name. A damaged file in `data/` counts as missing and is written anew. Canceled, inactive and unpublished courses are not listed. A summer term, or a new term with under 40% of the usual courses, is announced but not planned on.

## Publishing (.github/workflows/)
- **When.** `clock.yml` asks twice an hour whether an update is due (about every 4 hours, 2 in the months of bidding and add/drop), and `health.yml` does so four times a day as a spare. Both start `site.yml`, which has no schedule. GitHub starts timed runs hours late and drops most of them: on December 31, 2026, 4 of about 12 ran.
- **Which code.** The tag `tested` marks the last code that passed `scripts/test.sh`. Each run compares main with it, apart from the data that runs write themselves. Other code is tested first; if it fails, the site keeps the tested code and still gets new course data. So a failed or replaced run can neither publish untested code nor lose a push. To test again after a fix, push it. If the tag is deleted, the next run tests main and sets it again.
- **Which data.** `site.yml` reads and builds in a scratch folder, checks it with `tests/data-integrity.mjs`, and deploys exactly those files. If the check fails, the last committed data is published. The page keeps the live check time only if the live list is the very same. Tests never run because of data alone, so a test that ages cannot block updates.
- **A run that hangs**, or waits for an approval, would keep every later one waiting. `scripts/start-if-due.sh` cancels one that is older than 100 minutes; all time limits of a run together are less.
- **The address** of the site stands only in `site/index.html`, for local use. `scripts/address.mjs` writes the real one into the published copy, made from the name of the repository, or from the repository variable `SITE_URL`.
- **Saving** (`scripts/save-data.sh`) starts from the newest main on each try and never merges. It saves only files that the reading changed, and nothing if one of them changed on main meanwhile.
- **Add-on actions.** GitHub retires versions of its `actions/...` every year or two, sometimes with 8 weeks' notice, and a job that names a retired one cannot start. So everything that a plain command can do is one. Left are `upload-pages-artifact`, `upload-artifact` and `deploy-pages`, all in `site.yml`; the alarm uses none. When one is retired, raise its version there.

## In the browser (site/sw.js)
A course list saved within the last day opens the page at once while the newest is downloaded. If that says something else, or was checked later, it takes its place, or, once the student has touched the page, a note offers a reload when classes changed. The page always shows the check time of the list it is showing. An older saved list waits up to 2.5 seconds for the network first. A broken answer is never saved.

## Alerts
One GitHub issue labelled `catalog-update` opens on failure, is rewritten as the cause changes, and closes on recovery (`scripts/alert.mjs`). It is silent for a day, because most outages at Yale end by themselves. Then the self-check (`health.yml`) assigns and mentions the owner and turns red, and again once a month while the problem lasts, or when a minor problem becomes a grave one. The same problem coming back within a week is not announced again before that week is over. The red run is on purpose: of two tests on January 1, 2027, the first email about a mention landed in spam, while GitHub's emails about failed runs reached the inbox each time. An update itself speaks up only after three days, in case the self-check does not run. To try it: Actions, Self-check, Run workflow, tick "test".

GitHub sends the email about a red timed run to the person who last changed the workflow's `cron` line, or last switched it on. **A new maintainer should therefore change the `cron` line in `health.yml` and commit it under their own name** (docs/HANDOVER.md). Whom to mention is in the repository variable `MAINTAINERS`, or else it is the owner. An organization cannot be mentioned. If that person's account is closed, GitHub stops the schedules.

GitHub disables schedules in public repositories after 60 days without repository activity ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)). The docs do not say whether a workflow's own commits count, so besides a heartbeat commit after 25 quiet days, `health.yml` switches a schedule on again if it was turned off. Nothing inside GitHub can report that GitHub itself stopped running schedules; then only the website shows it, by the age of its course list (`site/js/components/age.js`): after a week a line, after a month also where to tell us, and once the semester is over a box on every page. A spare timer outside GitHub would be one more account to look after, so there is none.

## Tests
`node tests/chaos/run.mjs` runs the real reader against a fake catalog in every failure listed there. `node tests/chaos/machine.mjs` does the same for Yale's yearly pages, mistakes in the rules file, the clock, the alert and the steps that build what is published, with a stand-in for GitHub. `node tests/chaos/mutations.mjs` alters the catalog in 186 ways (with `--all`, every field in every kind of damage too) and compares each published fact with the truth; what still goes wrong is listed in `KNOWN`. `--pairs=200` tries random pairs of changes at once. `node tests/chaos/years.mjs` plays ten years of semesters in which Yale changes something in eight of them, and checks every class. `node tests/chaos/offline.mjs` checks the offline copy across a deploy.
