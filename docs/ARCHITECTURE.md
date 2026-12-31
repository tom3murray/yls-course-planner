# YLS Course Planner: architecture and working rules

A static website (GitHub Pages, no server, no build step, no framework) for Yale Law School students. Live: https://tom3murray.github.io/yls-course-planner/
Goals, in order: (1) next semester planned in minutes, (2) a full three-year plan built around courses that recur, by professor, (3) always current, (4) zero lag on a phone, (5) shareable with classmates by plain link.

## Pipeline
`scraper/scrape.mjs` (public catalog, no sign-in) -> `data/raw/<term>.json` -> `scripts/build-data.mjs` (+ `titles.mjs`, `forecast.mjs`, `relations.mjs`) -> `site/data/*.json`. `.github/workflows/site.yml` runs it every 4 hours (every 2 in busy months) and publishes. How it survives changes at YLS: docs/RESILIENCE.md.

## Data shapes (site/data/core.json, loaded once and indexed by js/lib/data.js as `D`)
- `D.terms[]` {code:'202701', label:'Spring 2027', season:'spring'|'fall', year}. `D.next` = code of the newest fall or spring term that is mostly posted, `D.nextTerm` = its record. Summer terms and terms with only a few courses so far are not in `D.terms`; they are in `D.posting[]` {code, label, count}.
- `D.checkedAt`, `D.examsCheckedAt`: when courses and exams were last read. Views use `D.freshness` {text, note, examsNote, stale}: show `text` ("Course list checked 3 hours ago") and, when not null, `note` and `examsNote`.
- `D.offerings[]` one row per section per term: `id`('202701-22242') `t` `crn` `num` `sec` `g`(group id) `title` `prof`[names] `u` `u2?`(max units if variable) `en`(open|limited|permission|clinic) `ev`(Exam Required | Paper Required | Exam with Paper Option | Multiple/Short Response Papers | ...) `gm`(1 graded, 2 graded or credit/fail, 3 credit/fail) `hl`(honors limit flag: 1 = limit applies even at 15 or fewer, 2 = may be exempt if 15 or fewer enrolled, 3 = n/a, 0 = not stated) `cap?` `req`[exp pr ccc crim torts nybar nodrop first rg remote] `m`[[day 1-7,startMin,endMin]] `ex?`{k kind,d label,s date,e? window end,at? minutes,h? hours}` `exu?` ("Oral Exam" or "Scheduled": an exam with no date yet, never together with `ex`) `hid?` hidden from bidding, `wl?` waitlist open.
- `D.groups[]` one per course across terms: `id` `title` `offered`[ids oldest->newest] `off`[records] `fc`{fall:0-1, spring:0-1} = OUR ESTIMATE of the chance it is offered in a future fall/spring. `D.profs[]` {id,name,offered,off}. Maps: `D.offering D.group D.prof D.byTerm D.term`.
- Descriptions: `await loadDesc(term)` -> {crn: html}. The html is untrusted: render through `descNode()` in `js/lib/desc.js` only.

## What loads when
- `data/next.json` is the coming term cut out of core.json by the build. The Schedule tab opens with it. Then `loadAll()` fetches core.json, adds the earlier terms to the same `D`, and `sizes-changed` fires so the page fills in past enrollment. Every other page, the class details and the schedule builder wait for `loadAll()`. On the Schedule tab, code must cope with a `D` that has only the coming term.
- Style sheets marked `data-later` in `index.html` are for other pages: the browser fetches them last, and `styled()` in `app.js` turns them on after the Schedule tab is up, or before any other page opens. A sheet that the Schedule tab or its dialogs use must not be marked.
- `index.html` preloads the modules of the Schedule tab. After changing an import, run `node scripts/preload.mjs`; a unit test fails until you do.
- Repeat visits open from the saved copy (`site/sw.js`, docs/RESILIENCE.md). `scripts/font.py` made the font file.
- `node scripts/perf.mjs` measures all of this at phone speed.

## Front-end contracts
- `js/lib/dom.js`: `h('tag.class', props, ...kids)`, `icon`, `toast(msg,{label,onClick})`, `dialog`, `mountIn`. `js/lib/format.js`: all wording. `js/lib/store.js`: all student state; change ONLY through `update()` or its helpers, react through `subscribe()` (unsubscribe in `unmount`).
- A view is `export function mount(el, {D, store, params, go})`, may return `{unmount}`. Must render exactly one `h1` in a `div.page`. Routes are in `js/app.js`.
- CSS: use tokens and parts in `css/base.css`. Put view rules in `css/views/<name>.css`, every selector prefixed by that view/component's class. Light and dark must both work (tokens do it).
- Native ES modules, no dependencies in `site/`. No innerHTML with data. No alert/confirm.

## Product rules
- **Listing vs. guess.** Facts from the YLS catalog are plain. Anything we infer (a course coming back, who will teach it, "black letter", ease) is labelled an estimate and uses the purple `.tag.guess` style. Never imply a future listing. Only the terms in `D.terms` are listings.
- **Enrollment is public here, evaluations are not.** On 31 December 2026 the owner decided to publish enrollment counts and seat caps of finished terms (`site/data/enrollment.json`), though Yale shows them only after sign-in. Course evaluations stay private: never commit or publish them, nor anyone's personal picks or notes. Students can load evaluations into their own browser (`js/lib/evals.js`); show them only if loaded. `tests/data-integrity.mjs` enforces both.
- **Refreshing enrollment** (once a term, after add/drop): sign in to the catalog, run `scripts/export-catalog-signed-in.js` in the console, then `node scripts/update-enrollment.mjs <file>`. It refuses input that looks wrong and leaves out the coming term.
- **Honors limit (curve).** Since Fall 2025, courses over 15 students are limited to 40% Honors. At 15 or fewer the instructor MAY elect exemption; `hl===1` means the limit applies regardless; `hl===2` at 15 or fewer means usually exempt (confirm on YLS:Courses). SAW grades are exempt. This matters a lot to students: surface "Usually no Honors cap" vs "40% Honors cap". Use `honorsStatus()` in `js/lib/honors.js`.
- **Advice, not rules:** a common tip is two black-letter courses a YEAR, with the rest lighter (small classes with no Honors cap). Offer it as adjustable, never as a requirement. Black letter is a judgment call, labelled as such, user-overridable (`js/lib/blackletter.js`).
- Degree rules (Bulletin 2026-27): see `js/lib/requirements.js`. Always point to the registrar / Degree Audit for the final word.
- Copy: plain full sentences, sentence case, no slogans, no em dashes, no emoji. Buttons say what they do. Errors say what to do.
- Accessibility: real buttons/labels, keyboard operable, visible focus, 44px targets on phones, no color-only meaning. Nothing may widen a 360px screen.
- Speed: first load under 120 KB gzipped (`scripts/check.mjs`), filter/search response under 50 ms on a phone, no long lists without windowing (`js/components/vlist.js`).

## Checks
Unit tests run in CI on the frozen `tests/fixtures/core.json`, so a new term can never fail them. After changing the shape of core.json: `cp site/data/core.json tests/fixtures/core.json`. `node tests/chaos/run.mjs` (catalog failures) and `node tests/chaos/offline.mjs` (service worker).
`node tests/e2e/monkey.mjs --seeds=20 --steps=400` walks the site at random and checks its promises after each step (about 5 minutes, not part of `npm run check`). Run it after a change to focus, dialogs, lists or saving.
`npm run build`, `npm test` (unit, node:test in `tests/unit/*.test.mjs`), `node tests/e2e/run.mjs` (Chrome). Serve: `node scripts/serve.mjs <port>`.

## Module interfaces (stubs exist; the owner fills them in without changing signatures)
- `components/vlist.js` `vlist({items, render(item,i)->node, key(item), estimate, empty}) -> {el, set(items)}` windowed list.
- `lib/search.js` `makeSearch(D) -> {offerings(term,q), groups(q), profs(q)}` ranked arrays, or `null` for an empty query. Understands student shorthand (crim pro, biz orgs, admin, con law, fed courts, IP, T&E, PR).
- `lib/filters.js`: next term's filters, and `toAddress`/`fromAddress` for `#/courses/plan=in&size=small`. `lib/longfilters.js` `longFilters({D, state, falls, where}) -> {pick(rows, f, all) -> {yes, maybe}, tally(rows, f, all), forget()}`: the long-term ones; `maybe` holds rows our record cannot answer for.
- `lib/schedule.js` `clashesWith(o, list)`, `conflicts(list) -> [[a,b]]`, `examIssues(list) -> [{k:'overlap'|'sameday'|'backtoback', a, b, text}]`, `totals(list) -> {lo,hi,count,graded,days:Set,exams,papers}`.
- `components/week.js` `week({offerings, ghost?, onPick(o)?, compact?}) -> {el, set({offerings, ghost})}`; `ghost` is an offering previewed on hover.
- `components/offer.js` `offeringRow(o, {D, store, term, onChange?})`, `openOffering(o, {D, store})` detail dialog. Used by every view that shows an offering.
- `components/compare.js` `openCompare({D, store, term, onUse(i)})`, loaded with its own CSS when first opened; `compareRows(cols, {D, state, term, texts}) -> [{id, title, same, cells}]` holds the facts.
- `components/addplan.js` `planButton(group, {D, store}) -> node`: the one way into the plan (a press adds to "Want to take"; `openPlan` is the sheet with semesters and years). `state.interest` says which courses are on that list, and `prefs.room` holds their order and what the student noted, `prefs.season` the semester of each (`fall`, `spring`, `either`; without one `regularity().season` decides); change it only through `editRoom`, `leaveRoom` and `addToWant(gid, season?) -> undo` in `lib/planops.js`. `whereInPlan(gid) -> null | {term} | {term, taken: true} | {want: true, room: true, season, rank}` (rank within its group).
- `lib/requirements.js` `audit(state, D) -> {items:[{id,title,need,have,planned,status:'done'|'ontrack'|'short'|'over'|'info',text,source}], terms:[{code,lo,hi,warnings:[]}]}`, `SOURCES`, plus `notes` (rare rules that apply to this student) and `headline`. `components/reqs.js` `reqsPanel({D,store}) -> {el, refresh()}`.
- `lib/suggest.js` `buildSchedules({D, state, choices, keep, skip, shown})` -> up to three schedules `{crns, label, units, exams, free, why, notes}` that obey every choice (`CHOICES`: units, exams, off, size, noPerm) and share at most one class we were free to choose. On the array: `fixes` (the single choices to loosen when nothing fits) and `out` (courses on the student's own list that no schedule has, and why). `openWith({D, state, keep, own})` gives the first answers for this student and which classes stay. `components/suggest.js` `openScheduleBuilder({D, store})`, `miniWeek(offerings)`.
- `lib/profhist.js` `teachers(group, D) -> [{id,name,times,terms:[],last,fall,spring}]`, `likelyTeacher(group, 'fall'|'spring', D) -> {id,name,names,p,why}|null` (an estimate), `likelyWord(it)` "Probably" or "Maybe", `recentTeachers(group, season, D)` for when it is null. `lib/usual.js` `sizeRange(off, D)`, `sizeWith(g, names, D)`, `sizeText(g, D)`: the one rule for a range of class sizes (docs/FORECAST.md).
- `lib/evals.js` `loadEvals()` (async, IndexedDB), `evalsLoaded()`, `evalFor(o)`, `evalForProfCourse(profId, gid)` -> `{rating, rec, work, n}|null`. `components/evals.js` `evalBadge(o)->node|null`, `evalsPanel()->node`.
- `lib/sizes.js` `loadSizes()` (async, once), `sizesLoaded()`, `sizeOf(o) -> {n, cap}|null`, `lastSize(o, D) -> {n, term, sameProf}|null` (a new half of a divided class starts from `group.was`). Fires `sizes-changed`. Data: `data/enrollment.json` `{v, asOf, terms:{term:{crn:[enrolled, seats or 0]}}}`. `components/history.js` `historyTable(gid, {D, current})`, `.
- `lib/share.js` `encodeShare(obj)`, `decodeShare(str)` (async). `components/share.js` `shareButton({D,store,kind:'schedule'|'plan',term})`.
- `lib/blackletter.js` `isBlackLetter(group, state) -> {v,why,userSet}`, `setBlackLetter(store, gid, true|false|null)` (stored in `prefs.blackletter`).
- `lib/changes.js` `loadChanges()`, `logReadAt()`, `newForMe(D, store)` (async count of new changes to classes in the student's schedules, never throws, for a badge), `changesFor(state, D)`, `describe(e)` (finishes a sentence that starts with the class name). `components/changes.js` `changeBanner({D,store})` (async) -> node|null. Data: `data/changes.json` `{logAt, entries:[{at,p?,t,crn?,g?,title,kind:'added'|'removed'|'changed',field?,was?,now?,add?,what?}]}`, next term onward only; `p` is when we first showed it.

## Courses from before the catalog
The site covers the catalog's own terms, Fall 2023 on. `data/old-courses.json` keeps only the title and units of courses last listed before that, for a saved plan, a link or a backup that names one. `lib/old.js` `loadOld(D, ids)` reads it when an id is not in the catalog, and makes `D.old`, which `titleOf`, `unitsOf` and the degree check look in last. Nothing makes the file anew: it is a fixed list.
