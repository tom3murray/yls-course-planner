// Reading the catalog without a browser, and who steps in for whom. The browser itself is tried in tests/chaos/run.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fakeCatalog, LISTS } from '../chaos/server.mjs';
import { openSite } from '../../scraper/page.mjs';
import { openDirect, toRecipe, usable, worthSaving, listsFrom, loginAt } from '../../scraper/direct.mjs';
import { launch } from '../../scraper/browser.mjs';

const base = JSON.parse(readFileSync(new URL('../chaos/catalog.json', import.meta.url), 'utf8')), T = '202701', DAY = 864e5;
const cfg = { attempts: 1, retryMs: 20, openMs: 1500, waitMs: 2500, examMs: 2000, requestMs: 2000, allowedHosts: ['127.0.0.1'], probes: [] }, log = () => {};
const copy = () => structuredClone(base), none = () => { throw new Error('playwright is not installed: run npm ci'); };
const served = async (data, mode, f) => { const s = await fakeCatalog(data, mode); try { return await f({ ...cfg, urls: [s.url] }, s); } finally { await s.stop(); } };
const all = async (s, t) => ({ terms: s.terms, courses: (await s.viaApi(t)).courses, exams: (await s.exams(t)).sort((a, b) => a.crn.localeCompare(b.crn)), lists: s.lists(), log: await s.changeLog([t]) });
// One class whose exam only its own page shows.
const data = copy(), both = data[T].courses.find((c) => c.evalType === 'Paper Required'), entry = { crn: both.crn, title: both.title, what: 'Instructor', now: 'Ann Lee', at: '2026-12-20T00:00:00Z' };
both.evalType = 'Exam and Paper Required'; data[T].exams.push({ crn: both.crn, kind: 'SS', desc: 'Self-Scheduled', start: '2027-05-05', end: '2027-05-19', time: '00:00:00', endTime: '00:00:00', hours: '0.0' });

// What a browser run reads, and the requests it writes down for the others.
const seen = await served(data, { log: [entry] }, async (c) => {
  const s = await openSite({ cfg: c, log, launch: () => launch({ local: true }) });
  try { const t = s.terms.find((x) => x.code === T), got = await all(s, t); got.own = await s.examOf(t, both.crn); return { how: s.how, got, recipes: s.recipes() }; } finally { await s.close(); }
});
const recipes = (age = 0, more = {}) => ({ ...structuredClone(seen.recipes), at: new Date(Date.now() - age).toISOString(), ...more });

test('plain requests read the same as the browser', async () => {
  assert.equal(seen.how, 'browser'); assert.ok(usable(seen.recipes));
  await served(data, { log: [entry] }, async (c, srv) => {
    const s = await openSite({ cfg: c, log, recipes: recipes(), launch: none }), t = s.terms.find((x) => x.code === T), got = await all(s, t); got.own = await s.examOf(t, both.crn);
    assert.equal(s.how, 'direct'); assert.deepEqual(got, seen.got); assert.equal(got.own.start, '2027-05-05'); assert.equal(got.log[0].rows[0].now, 'Ann Lee');
    assert.deepEqual(s.notes, []); assert.equal(s.recipes(), null, 'nothing new to save'); assert.ok(!srv.asked.some((a) => a.browser));
  });
});
test('what is written down holds no cookie, no version stamp and nothing the data check forbids', () => {
  const t = JSON.stringify(seen.recipes, null, 1); assert.doesNotMatch(t, /cookie|csrf|token/i); assert.doesNotMatch(t, /versionInfo/);
  const keys = new Set(); JSON.parse(t, (k, v) => { keys.add(k); return v; }); assert.ok(!keys.has('Enrolled'));
  assert.equal(toRecipe({ url: 'https://x/y', req: JSON.stringify({ a: 'x'.repeat(200) }) }).body, '{"a":""}'); assert.equal(toRecipe({ url: 'https://x/y', req: 'no json' }), null);
});
test('the catalog was updated: the browser learns the requests again', async () => served(data, { version: '2' }, async (c) => {
  const s = await openSite({ cfg: c, log, recipes: recipes(), launch: () => launch({ local: true }) });
  try { assert.equal(s.how, 'browser'); assert.match(s.notes.join(), /learned again/); assert.equal((await s.viaApi(s.terms[0])).courses.length, data[T].courses.length); const r = s.recipes(); assert.equal(r.module, 'module2'); assert.notEqual(r.requests.courses.api, seen.recipes.requests.courses.api); assert.ok(r.requests.examOf, 'requests this run did not make are kept'); } finally { await s.close(); }
}));
test('updated, and no browser either: the new versions come from the catalog\'s own scripts', async () => served(data, { version: '2' }, async (c) => {
  const s = await openSite({ cfg: c, log, recipes: recipes(), launch: none }), t = s.terms.find((x) => x.code === T);
  assert.equal(s.how, 'direct'); assert.match(s.notes.join(), /playwright is not installed/); assert.deepEqual((await s.viaApi(t)).courses, seen.got.courses); assert.equal((await s.exams(t)).length, seen.got.exams.length);
  await assert.rejects(s.examOf(t, both.crn), /cannot be asked/, 'this answer does not say which class it is about, so it is not trusted after an update'); assert.equal(s.recipes().module, 'module2');
}));
test('only the version stamp is new: nothing to learn', async () => served(data, {}, async (c) => {
  const s = await openSite({ cfg: c, log, recipes: recipes(0, { module: 'older' }), launch: none }); assert.equal(s.how, 'direct'); assert.deepEqual(s.notes, []); assert.equal(s.recipes().module, 'module1');
}));
test('the browser has its turn once a week, and its failure is said once a day', async () => served(data, {}, async (c) => {
  let asked = 0; const broken = () => { asked++; throw new Error('no Chrome'); };
  const s = await openSite({ cfg: c, log, recipes: recipes(8 * DAY), launch: broken }); assert.equal(s.how, 'direct'); assert.equal(asked, 1); assert.match(s.notes.join(), /no Chrome/);
  const saved = s.recipes(); assert.ok(saved.tried); assert.equal(saved.at, s.recipes().at);
  const again = await openSite({ cfg: c, log, recipes: saved, launch: broken }); assert.equal(asked, 1); assert.equal(again.how, 'direct');
}));
test('an outage, a sign-in page and a move keep their own causes', async () => {
  const cause = (mode, launcher = none) => served(data, mode, (c) => openSite({ cfg: c, log, recipes: recipes(), launch: launcher }).then(() => 'read', (e) => e.cause));
  assert.equal(await cause({ page: (u, send) => send(500, 'x', 'text/html') ?? null }), 'down');
  assert.equal(await cause({ page: () => null }), 'timeout');
  assert.equal(await cause({ page: (u, send) => send(404, 'x', 'text/html') ?? null }), 'moved');
  assert.equal(await cause({ page: (u, send) => (u.pathname === '/' ? send(302, '', 'text/html', { location: '/cas/login' }) : send(200, '<form><input type=password></form>', 'text/html')) ?? null }), 'login');
  assert.equal(await openDirect({ cfg: { ...cfg, urls: ['http://127.0.0.1:9/'] }, recipes: recipes() }).catch((e) => e.cause), 'down');
  await served(data, {}, async (c) => assert.equal(await openDirect({ cfg: { ...c, allowedHosts: ['yale.edu'] }, recipes: recipes() }).catch((e) => e.cause), 'moved'));
  assert.ok(loginAt('https://login.yale.edu/x')); assert.ok(loginAt('https://secure.its.yale.edu/cas/login?service=x')); assert.ok(!loginAt('https://courses.law.yale.edu/Courses'));
});
test('damaged requests are not used', async () => {
  for (const r of [null, {}, { v: 2 }, recipes(0, { requests: {} }), recipes(0, { requests: { ...seen.recipes.requests, courses: { path: '/x', body: '{' } } })]) assert.equal(usable(r), false);
  await served(data, {}, async (c) => assert.match(await openSite({ cfg: c, log, recipes: { v: 1, requests: 7 }, launch: none }).catch((e) => e.message), /browser could not be started/));
  assert.equal(worthSaving(seen.recipes, recipes()), false); assert.equal(worthSaving(recipes(7 * DAY), recipes()), true); assert.equal(worthSaving(null, recipes()), true);
});
test('what the numbers mean is read by name, and by content under another name', () => {
  assert.equal(seen.got.lists.status[2], 'Published'); assert.equal(seen.got.lists.grade[3], 'Credit or Fail'); assert.deepEqual(Object.keys(seen.got.lists).sort(), ['enroll', 'grade', 'req', 'status', 'work']);
  const rows = Object.entries(LISTS.DataActionGetGradeMode_List).map(([Id, Label]) => ({ Id, Label })); assert.deepEqual(listsFrom([{ url: 'https://x/Anything', status: 200, json: { a: { b: rows } } }]), { grade: LISTS.DataActionGetGradeMode_List });
  assert.deepEqual(listsFrom([{ url: 'https://x/DataActionGetGradeMode_List', status: 500, json: { a: rows } }, { url: 'https://x/DataActionGetGradeMode_List', status: 200, json: null }]), {});
});
