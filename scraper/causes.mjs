// Every way a catalog read can go wrong, in words the site's owner can act on. Used by scrape.mjs and scripts/alert.mjs.
const KEPT = 'The website still works. It shows the last good copy of the course list and says when that copy was checked.';
const LAYOUT = 'Ask Claude Code (or a developer) to "fix the catalog reader, see docs/RESILIENCE.md". Field names are in `scraper/shape.mjs` and page reading is in `scraper/page.mjs`.';
export const CAUSES = {
  down: ['The YLS course catalog is not answering', 'Usually nothing: Yale outages end by themselves and this issue closes when the catalog is back. If courses.law.yale.edu opens normally in your own browser for more than a day while this issue stays open, the reader needs attention.'],
  timeout: ['The YLS course catalog is too slow to read', 'Usually nothing: the next check tries again. This issue closes by itself.'],
  network: ['Neither the catalog nor other Yale sites could be reached', 'Nothing: this is most likely a network problem where the check runs. The next check tries again.'],
  login: ['The YLS course catalog now asks for a sign-in', 'Open courses.law.yale.edu in a private browser window. If it asks you to sign in, the catalog is no longer public and automatic updates cannot continue. Ask the registrar whether that is on purpose.'],
  moved: ['The YLS course catalog has moved', 'Find the new address of the public course catalog and put it in `scraper/config.json` under "urls". Nothing else needs to change if the page itself is the same.'],
  empty: ['The catalog opened but listed no courses', 'Usually nothing: the registrar may be working on the list. If courses are visible in your own browser for more than a day, the reader needs attention.'],
  partial: ['Only part of the course list could be read', 'Usually nothing: the next check tries again.'],
  changed: ['The YLS course catalog changed its layout', LAYOUT],
  suspicious: ['The course list that was read looks wrong', 'Compare the catalog with the website. Nothing has to be done: a list that says the same for a week is accepted by itself. To accept it now, run the "Update and publish" workflow by hand with "accept" ticked.'],
  meaning: ['The catalog uses a word or a number this site does not know', 'The course list is still updated, and nothing was guessed: what is not understood keeps its stored value or is shown in the catalog\'s own words. Compare the named class with the catalog, then add the new word to `scripts/labels.mjs`.'],
  field: ['Some facts about the classes could not be read', `The course list is still updated. The facts named above are the last good copy, and a new class without them is held back. Open one of the classes in the catalog. If the facts are there, the reader needs attention. ${LAYOUT}`],
  term: ['The catalog lists a semester or session this site does not know', 'The known semesters are updated as usual. Nothing is wrong with them. If the new one matters to students, ask Claude Code to "teach scraper/terms.mjs the new session". Otherwise this issue closes when the catalog stops listing it.'],
  exams: ['Exam dates could not be read', `Course listings are still updated. Exam dates are the last good copy. ${LAYOUT}`],
  build: ['The new course data did not pass the checks', 'Open the linked run and read the "Check the data" step. Ask Claude Code to fix it with that message.'],
  log: ['The catalog\'s own change log could not be read', 'Usually nothing: the course list itself is current, and changes are still found by comparing it with the last read. If this issue stays open for a week, the Change Log tab was probably redesigned. ' + LAYOUT],
  save: ['New course data was published but could not be saved to the repository', 'Check that Actions may write to the main branch (Settings, Actions, General, Workflow permissions) and that no branch rule blocks it.'],
  deploy: ['The website could not be published', 'Open the linked run and try "Re-run failed jobs". If it fails again, check Settings, Pages: the source must be "GitHub Actions".'],
  stale: ['The live website has not been updated lately', 'Open the Actions tab. If "Update and publish" is disabled, enable it. Then run it by hand.'],
  site: ['The live website or its course list is not reachable', 'Open the website. If it does not load, run "Update and publish" by hand and check Settings, Pages.'],
  unknown: ['The catalog reader stopped with an unexpected error', LAYOUT],
};
export const say = (cause, detail = '') => ({ cause, title: (CAUSES[cause] ?? CAUSES.unknown)[0], todo: (CAUSES[cause] ?? CAUSES.unknown)[1], detail, kept: KEPT });
/** An expected failure with a cause from the list above. */
export class ReadError extends Error { constructor(cause, detail) { super(detail); this.cause = cause; } }
