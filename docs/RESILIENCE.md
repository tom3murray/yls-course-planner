# How the site survives changes at YLS

The rule: **a doubtful read never replaces good data.** The site keeps showing the last good copy and says when it was checked.

## Reading (scraper/)
All settings, including the catalog address, are in `scraper/config.json`.
1. **The page's own request** (`strictCourse` in `shape.mjs`), replayed for each term.
2. **By shape** (`looseCourse`): finds the list of records holding a CRN and a title wherever it sits, with synonyms for field names. New name for a field? Add it to `F` in `shape.mjs`.
3. **From the screen** (`viaPage` in `page.mjs`): reads the course cards page by page. It covers only the term on screen, and no exams, seat caps, honors rules or descriptions; those stay as stored. Try it on the real page with `CATALOG_FORCE=page DATA_DIR=<copy of data> node scraper/scrape.mjs`.

Redirects inside yale.edu are followed. A sign-in page, a move outside Yale, an outage and a changed layout are told apart. The last resort asks only whether other Yale sites answer, to tell a catalog outage from a network problem.

**The catalog's Change Log tab** (`changeLog` in `page.mjs`, `judgeLog` in `judge.mjs`) is an extra, read after the course files are saved and within 90 seconds. It gives a date and the new value, never the old one. Entries are kept in `data/yls-log.json`, because the catalog may drop them. A failure keeps the stored log, is reported as cause `log`, and does not touch the course update. Room values are never stored: the catalog's page hides them from visitors, though its answer contains them. `scripts/changes.mjs` merges the log with our own comparison (`data/changelog.json`): their date, our old value. The course list decides what is offered, so a listed class is never reported as canceled.

## Judging (scraper/judge.mjs)
- Up to 2% malformed rows (at least one): the stored row is used, or the row is skipped.
- Fewer rows than the catalog says it has: refused.
- 15% to 50% fewer courses, under 80% matching CRNs, or over 25% new titles: held, and accepted only if a read at least an hour later agrees (`data/pending.json`). Over 50% fewer: refused.
- Far fewer courses with a professor, time, exam type or description than before: refused.
- A person who has compared the catalog can run "Update and publish" with **accept** ticked.

Courses and exams have separate check times (`parts` in `data/raw/_status.json`). Same term, same CRN, new title: a rename, recorded in `data/aliases.json`, and students' picks follow. Canceled, inactive and unpublished courses are not listed. A summer term, or a new term with under 40% of the usual courses, is announced but not planned on.

## Publishing (.github/workflows/)
- **When.** `clock.yml` asks twice an hour whether an update is due (about every 4 hours, 2 in the months of bidding and add/drop), and `health.yml` does so four times a day as a spare. Both start `site.yml`, which has no schedule. GitHub starts timed runs hours late and drops most of them: on December 31, 2026, 4 of about 12 ran.
- **Which code.** The tag `tested` marks the last code that passed `scripts/test.sh`. Each run compares main with it, apart from the data that runs write themselves. Other code is tested first; if it fails, the site keeps the tested code and still gets new course data. So a failed or replaced run can neither publish untested code nor lose a push. To test again after a fix, push it. If the tag is deleted, the next run tests main and sets it again.
- **Which data.** `site.yml` reads and builds in a scratch folder, checks it with `tests/data-integrity.mjs`, and deploys exactly those files. If the check fails, the last committed data is published. The page keeps the live check time only if the live list is the very same. Tests never run because of data alone, so a test that ages cannot block updates.
- **Saving** (`scripts/save-data.sh`) starts from the newest main on each try and never merges. It saves only files that the reading changed, and nothing if one of them changed on main meanwhile.
- **Add-on actions.** GitHub retires versions of its `actions/...` every year or two, sometimes with 8 weeks' notice, and a job that names a retired one cannot start. So everything that a plain command can do is one. Left are `upload-pages-artifact`, `upload-artifact` and `deploy-pages`, all in `site.yml`; the alarm uses none. When one is retired, raise its version there.

## In the browser (site/sw.js)
A course list saved within the last day opens the page at once while the newest is downloaded. If that says something else, or was checked later, it takes its place, or, once the student has touched the page, a note offers a reload when classes changed. The page always shows the check time of the list it is showing. An older saved list waits up to 2.5 seconds for the network first. A broken answer is never saved.

## Alerts
One GitHub issue labelled `catalog-update` opens on failure, is rewritten as the cause changes, and closes on recovery (`scripts/alert.mjs`). It is silent for a day, because most outages at Yale end by themselves. Then the self-check (`health.yml`) assigns and mentions the owner and turns red, and again once a month while the problem lasts, or when a minor problem becomes a grave one. The same problem coming back within a week is not announced again before that week is over. The red run is on purpose: of two tests on January 1, 2027, the first email about a mention landed in spam, while GitHub's emails about failed runs reached the inbox each time. An update itself speaks up only after three days, in case the self-check does not run. To try it: Actions, Self-check, Run workflow, tick "test".

GitHub sends the email about a red timed run to the person who last changed the workflow's `cron` line, or last switched it on. **A new maintainer should therefore change the `cron` line in `health.yml` and commit it under their own name.** If the repository moves to an organization, which cannot be mentioned, also put the maintainers' names in `TELL` in `scripts/alert.mjs`. If that person's account is closed, GitHub stops the schedules.

GitHub disables schedules in public repositories after 60 days without repository activity ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)). The docs do not say whether a workflow's own commits count, so besides a heartbeat commit after 25 quiet days, `health.yml` switches a schedule on again if it was turned off. Nothing inside GitHub can report that GitHub itself stopped running schedules; then only the website shows it, by the age of its course list.

## Tests
`node tests/chaos/run.mjs` runs the real reader against a fake catalog in every failure listed there. `node tests/chaos/offline.mjs` checks the offline copy across a deploy.
