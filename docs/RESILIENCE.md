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
`clock.yml` asks twice an hour whether a reading is due (about every 4 hours, 2 in the months of bidding and add/drop) and starts `site.yml`, because GitHub starts scheduled runs late and drops some. `site.yml` also has a schedule of its own, four times a day, as a spare. `site.yml` reads and builds in a scratch folder, checks it with `tests/data-integrity.mjs`, and deploys exactly those files. If the check fails, the last committed data is published. Unit, chaos and offline tests and a browser check that every page opens (`tests/smoke.mjs`) gate code pushes, never data. Saving (`scripts/save-data.sh`) starts from the newest main on each try and never merges.

## In the browser (site/sw.js)
A course list saved within the last day opens the page at once while the newest is downloaded. If that says something else, or was checked later, it takes its place, or, once the student has touched the page, a note offers a reload when classes changed. The page always shows the check time of the list it is showing. An older saved list waits up to 2.5 seconds for the network first. A broken answer is never saved.

## Alerts
One GitHub issue labelled `catalog-update` opens on failure, gets a comment only if the cause changes, and closes on recovery. Causes and advice are in `scraper/causes.mjs`. A failed read does not mark the run red. `health.yml` checks the live site weekly.

GitHub disables schedules in public repositories after 60 days without repository activity ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)). The docs do not say whether a workflow's own commits count, so besides a heartbeat commit after 25 quiet days, `health.yml` switches both schedules on again every week.

## Tests
`node tests/chaos/run.mjs` runs the real reader against a fake catalog in every failure listed there. `node tests/chaos/offline.mjs` checks the offline copy across a deploy.
