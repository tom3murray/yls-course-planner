# How the site survives changes at YLS

The rule: **a doubtful read never replaces good data.** The site keeps showing the last good copy and says when it was checked.

## Reading (scraper/)
All settings, including the catalog address, are in `scraper/config.json`.
1. **The page's own request** (`strictCourse` in `shape.mjs`), replayed for each term.
2. **By shape** (`looseCourse`): finds the list of records holding a CRN and a title wherever it sits, with synonyms for field names. New name for a field? Add it to `F` in `shape.mjs`.
3. **From the screen** (`viaPage` in `page.mjs`): reads the course cards page by page. It covers only the term on screen, and no exams, seat caps, honors rules or descriptions; those stay as stored. Try it on the real page with `CATALOG_FORCE=page DATA_DIR=<copy of data> node scraper/scrape.mjs`.

Redirects inside yale.edu are followed. A sign-in page, a move outside Yale, an outage and a changed layout are told apart. The last resort asks only whether other Yale sites answer, to tell a catalog outage from a network problem.

## Judging (scraper/judge.mjs)
- Up to 2% malformed rows (at least one): the stored row is used, or the row is skipped.
- Fewer rows than the catalog says it has: refused.
- 15% to 50% fewer courses, under 80% matching CRNs, or over 25% new titles: held, and accepted only if a read at least an hour later agrees (`data/pending.json`). Over 50% fewer: refused.
- Far fewer courses with a professor, time, exam type or description than before: refused.
- A person who has compared the catalog can run "Update and publish" with **accept** ticked.

Courses and exams have separate check times (`parts` in `data/raw/_status.json`). Same term, same CRN, new title: a rename, recorded in `data/aliases.json`, and students' picks follow. Canceled, inactive and unpublished courses are not listed. A summer term, or a new term with under 40% of the usual courses, is announced but not planned on.

## Publishing (.github/workflows/)
`site.yml` reads and builds in a scratch folder, checks it with `tests/data-integrity.mjs`, and deploys exactly those files. If the check fails, the last committed data is published. Unit tests gate code pushes, never data. Saving (`scripts/save-data.sh`) starts from the newest main on each try and never merges.

## Alerts
One GitHub issue labelled `catalog-update` opens on failure, gets a comment only if the cause changes, and closes on recovery. Causes and advice are in `scraper/causes.mjs`. A failed read does not mark the run red. `health.yml` checks the live site weekly.

GitHub disables schedules in public repositories after 60 days without repository activity ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)). The docs do not say whether a workflow's own commits count, so besides a heartbeat commit after 25 quiet days, `health.yml` switches both schedules on again every week.

## Tests
`node tests/chaos/run.mjs` runs the real reader against a fake catalog in every failure listed there. `node tests/chaos/offline.mjs` checks the offline copy across a deploy.
