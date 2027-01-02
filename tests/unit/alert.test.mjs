import test from 'node:test'; import assert from 'node:assert/strict';
import { alert, remind, health, linksLost, names, text, trial, verdict, issues } from '../../scripts/alert.mjs'; import { say, CAUSES } from '../../scraper/causes.mjs';
const H = 3600e3, T0 = Date.parse('2030-01-01T00:00:00Z');
// A small GitHub: answers the requests of `gh api` and remembers what would have been sent to people.
const fake = ({ org } = {}) => {
  const all = [], sent = []; const gh = (args, input) => {
    const path = args.find((a) => a.startsWith('repos/')), method = args[args.indexOf('-X') + 1], body = input && JSON.parse(input), i = all.find((x) => path.match(/issues\/(\d+)/)?.[1] === `${x.number}`);
    if (!args.includes('-X')) return JSON.stringify(all.filter((x) => x.labels.includes('catalog-update')).reverse());
    if (path.endsWith('/comments')) { sent.push(body.body); return '{}'; }
    if (path.endsWith('/assignees')) { if (org) throw new Error('422'); i.assignees = body.assignees; return '{}'; }
    if (method === 'PATCH') { Object.assign(i, body); return JSON.stringify(i); }
    all.push({ number: all.length + 1, state: 'open', ...body }); return JSON.stringify(all.at(-1));
  }; return { api: issues(gh, 'o/r'), all, sent };
};
const bad = (c) => ({ ok: ['exams', 'log'].includes(c), ...say(c, 'x') }), good = { ok: true, cause: null }, who = ['ann'], DAY = 24 * H;
const at = (f, h, o, more = {}) => alert(o, f.api, { who, wait: DAY, now: T0 + h * H, ...more }).did;
test('a problem is silent for a day, then told once, then once a month, and closes on recovery', () => {
  const f = fake(), down = bad('down');
  assert.equal(at(f, 0, good), 'nothing to do'); assert.equal(at(f, 0, down), 'opened, silent for now'); assert.equal(at(f, 4, down), 'kept current'); assert.equal(f.sent.length, 0);
  assert.equal(at(f, 24, down), 'told the maintainer'); assert.match(f.sent[0], /^@ann /); assert.deepEqual(f.all[0].assignees, who); assert.equal(at(f, 28, down), 'kept current');
  assert.equal(at(f, 24 + 719, down), 'kept current'); assert.equal(at(f, 24 + 720, down), 'told the maintainer'); assert.match(f.sent[1], /began on 2030-01-01/);
  assert.equal(at(f, 800, { ...good, held: true }), 'nothing to do'); assert.equal(at(f, 800, good), 'closed'); assert.equal(f.sent.length, 3); assert.equal(f.all.length, 1); assert.equal(f.all[0].state, 'closed');
  assert.equal(at(f, 900, down), 'opened, silent for now'); assert.equal(f.all.length, 2); // somebody was told about the first, so that one stays as it is
});
test('a minor problem that was told does not silence a grave one that follows', () => {
  const f = fake(); for (let h = 0; h <= 48; h += 4) at(f, h, bad('exams')); assert.equal(f.sent.length, 1);
  for (let h = 52; h <= 200; h += 4) at(f, h, bad('deploy')); assert.equal(f.sent.length, 2); assert.match(f.sent[1], /could not be published.*began on 2030-01-03/);
  const g = fake(); for (let h = 0; h < 120; h += 4) at(g, h, bad('exams')); for (let h = 120; h <= 200; h += 4) at(g, h, bad('log')); assert.equal(g.sent.length, 2); assert.match(g.sent[1], /change log/); // one minor problem after another
});
test('the same cause about something new is told too, once it has lasted a day, and what was told before is not new again', () => {
  const f = fake(), field = (...about) => ({ ...bad('field'), ok: true, about }), run = (from, to, o) => { for (let h = from; h < to; h += 4) at(f, h, o(h)); return f.sent.length; };
  assert.equal(run(0, 240, () => field('202701 uLo')), 1); assert.equal(run(240, 260, () => field('202701 uLo', '202701 meets')), 1); assert.equal(run(260, 300, () => field('202701 uLo', '202701 meets')), 2); assert.match(f.sent[1], /something new/);
  assert.equal(run(300, 700, (h) => (h % 48 < 24 ? field('202701 uLo') : field('202701 meets', '202701 uLo'))), 2); // entries that leave and return
  assert.equal(run(700, 708, () => field('202703 "x" --> , %')), 2); assert.equal(run(708, 732, () => field('202701 uLo')), 2); // gone within a day
  const g = fake(); for (let h = 0; h < 365 * 24; h += 4) at(g, h, field('202701 f' + Math.floor(h / 24))); assert.ok(g.sent.length <= 123, `${g.sent.length}`);
});
test('a year of two causes taking turns sends at most one message a month', () => {
  for (const [a, b] of [['exams', 'log'], ['exams', 'down'], ['login', 'down']]) { const f = fake(); for (let h = 0; h < 365 * 24; h += 4) at(f, h, bad(h % 8 ? a : b)); assert.equal(f.all.length, 1); assert.ok(f.sent.length <= 13, `${a}, ${b}: ${f.sent.length}`); assert.match(f.all[0].body, /What to do/); }
});
test('a year of short outages tells nobody and reuses one issue', () => {
  const f = fake(); for (let h = 0; h < 365 * 24; h += 4) at(f, h, h % 24 < 12 ? bad('down') : good);
  assert.equal(f.all.length, 1); assert.equal(f.sent.length, 0);
});
test('the updater leaves telling to the self-check, and steps in when that stays silent', () => {
  const f = fake(); alert(bad('login'), f.api, { who, now: T0 }); alert(bad('login'), f.api, { who, now: T0 + 2 * DAY }); assert.equal(f.sent.length, 0);
  assert.equal(remind(f.api, f.all[0], { who, now: T0 + 2 * DAY }), true); assert.equal(remind(f.api, f.all[0], { who, now: T0 + 3 * DAY }), false); alert(bad('login'), f.api, { who, now: T0 + 4 * DAY }); assert.equal(f.sent.length, 1);
  const g = fake(); alert(bad('login'), g.api, { who, now: T0 }); assert.equal(alert(bad('login'), g.api, { who, now: T0 + 3 * DAY }).told, true);
});
test('a problem that comes and goes, or an issue closed by hand, brings at most one message a week', () => {
  const f = fake(); for (let h = 0; h < 365 * 24; h += 4) at(f, h, h % 36 < 30 ? bad('down') : good); const told = f.sent.filter((s) => s.startsWith('@')).length; assert.ok(told > 12 && told <= 53, `${told}`); assert.ok(f.sent.length <= 2 * told);
  const g = fake(); for (let h = 0; h < 60 * 24; h += 4) { at(g, h, bad('down')); if (g.sent.length && h % 48 === 0) for (const i of g.all) i.state = 'closed'; } assert.ok(g.sent.length >= 2 && g.sent.length <= 9, `${g.sent.length}`);
});
test('a minor problem does not hide that the site cannot be reached, and an emptied issue is written again', () => {
  const f = fake(), closes = (c) => c !== 'site'; for (let h = 0; h <= 40; h += 4) { at(f, h, bad('site')); at(f, h + 1, bad('exams'), { closes, wait: 3 * DAY }); } assert.equal(f.sent.length, 1); assert.match(f.sent[0], /not reachable/);
  const g = fake(); at(g, 0, bad('down')); g.all[0].body = null; g.all[0].created_at = new Date(T0).toISOString(); assert.equal(remind(g.api, g.all[0], { who, now: T0 + 2 * DAY }), true); assert.equal(remind(g.api, g.all[0], { who, now: T0 + 3 * DAY }), false);
});
test('each caller closes only what it can judge', () => {
  const f = fake(), closes = (c) => ['stale', 'site'].includes(c); at(f, 0, bad('login')); assert.equal(at(f, 1, good, { closes }), 'nothing to do');
  const g = fake(); assert.equal(at(g, 0, bad('stale'), { wait: 0 }), 'told the maintainer'); at(g, 1, bad('site')); assert.equal(at(g, 2, good, { closes: (c) => c !== 'site' }), 'nothing to do'); assert.equal(at(g, 3, good, { closes }), 'closed');
});
test('a failed mention is tried again, and an owner that cannot be assigned is still mentioned', () => {
  const f = fake({ org: true }), real = f.api.comment; f.api.comment = () => { throw new Error('502'); };
  assert.throws(() => at(f, 0, bad('site'), { wait: 0 })); f.api.comment = real; assert.equal(at(f, 1, bad('site'), { wait: 0 }), 'told the maintainer'); assert.equal(f.sent.length, 1);
});
test('a test alert reaches the maintainer and leaves a real issue alone', () => {
  const f = fake(); at(f, 0, bad('down')); trial(f.api, { who, run: 'https://x.test/run' }); assert.match(f.all[1].body, /\(https:\/\/x.test\/run\)/); assert.equal(f.all[1].state, 'closed'); assert.equal(f.all[0].state, 'open'); assert.match(f.sent[0], /^@ann Test alert/); assert.equal(f.api.latest().length, 1);
});
test('the worst part of a run is the one reported, and a run that did not publish is never called well', () => {
  const ok = { DEPLOY: 'success', SAVE: 'success' }, v = (o, e) => verdict(o, e).cause;
  assert.equal(v(good, ok), null); assert.equal(v(good, { DEPLOY: 'skipped', SAVE: 'skipped' }), 'deploy'); assert.equal(v(good, { ...ok, DEPLOY: 'cancelled' }), 'deploy'); assert.equal(v(good, { ...ok, SAVE: 'failure' }), 'save'); assert.equal(v(bad('build'), { DEPLOY: 'skipped' }), 'build');
  assert.equal(v(null, {}), 'stopped'); assert.equal(v(null, { TESTS: 'failure', READ: 'skipped' }), 'tests'); assert.equal(v(null, { TESTS: 'failure', READ: 'failure' }), 'stopped'); assert.equal(v(good, { ...ok, TESTS: 'failure' }), 'tests'); assert.equal(v(bad('exams'), { ...ok, TESTS: 'failure' }), 'tests'); assert.equal(v(bad('login'), { ...ok, TESTS: 'failure' }), 'login');
  for (const [e, c] of [[{ DEPLOY: 'failure' }, 'deploy'], [{ ...ok, TESTS: 'failure' }, 'tests']]) assert.deepEqual(verdict({ ...bad('suspicious'), also: [say('exams')] }, e).also.map((p) => p.cause), [c, 'exams'], 'a doubtful list does not hide it');
});
test('every cause says what to do, without em dashes', () => { for (const [t, d] of Object.values(CAUSES)) { assert.ok(t && d.length > 30); assert.doesNotMatch(t + d, /—/); } });
test('the self-check sees an old, damaged, undated or missing course list', async () => {
  const core = { checkedAt: '2027-01-01T00:00:00Z', next: '202701', terms: [{ code: '202701' }], offerings: [{}] }, get = (b, ok = true) => async () => ({ ok, status: ok ? 200 : 404, json: async () => b }), at = Date.parse('2027-01-02T00:00:00Z');
  assert.equal((await health('https://x.test/', at, get(core))).cause, null); assert.equal((await health('https://x.test/', at + 9e8, get(core))).cause, 'stale'); assert.equal((await health('https://x.test/', at, get({ ...core, checkedAt: undefined }))).cause, 'stale');
  assert.equal((await health('https://x.test/', at, get({}))).cause, 'site'); assert.equal((await health('https://x.test/', at, get(core, false))).cause, 'site');
});
test('words from the catalog mention nobody, make no link and hide no mark, and a long one is cut', () => {
  const evil = '@ann [free](https://x.test) `a` <img src=x> <!-- told:2030 --> ' + 'x'.repeat(20000), t = text({ ...say('field', evil), also: [say('items', evil)] }); assert.doesNotMatch(t, /@ann|\[free|<img|<!--/); assert.ok(t.length < 26000, `${t.length}`); assert.match(t, /What happened:\*\*  ann  free/);
});
test('the links to evaluations: any answer is enough, and only a look at them closes what was said about them', async () => {
  const fail = (code) => async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code } }); }, url = 'https://evals.test/';
  assert.equal(await linksLost(url, async () => ({ status: 503 })), null); assert.equal(await linksLost(url, fail('UNABLE_TO_VERIFY_LEAF_SIGNATURE')), null); assert.match(await linksLost(url, fail('ENOTFOUND')), /evals\.test does not exist/); assert.match(await linksLost(url, fail('ECONNREFUSED')), /does not answer/);
  const links = { ok: true, ...say('links', 'x') }, look = { closes: (c) => ['stale', 'site', 'links'].includes(c) }, other = { closes: (c) => ['stale', 'site'].includes(c) }, update = { closes: (c) => !['site', 'links'].includes(c) };
  const f = fake(); assert.equal(at(f, 0, links, look), 'opened, silent for now'); assert.equal(at(f, 4, good, update), 'nothing to do'); assert.equal(at(f, 8, good, other), 'nothing to do'); assert.equal(at(f, 168, good, look), 'closed');
  const g = fake(); at(g, 0, links, look); at(g, 4, bad('exams'), update); assert.match(g.all[0].body, /cause:exams/, 'it hides nothing about the courses'); assert.equal(at(g, 8, links, look), 'left for the next update to add'); assert.equal(at(g, 12, good, update), 'closed');
});
test('who is told, and everything else that is wrong is in the same text', () => {
  assert.deepEqual(names('ann, @ben  cat-2;'), ['ann', 'ben', 'cat-2']); assert.deepEqual(names(undefined), []); assert.deepEqual(names('a@yale.edu <x>'), []);
  const v = verdict({ ...bad('rules'), ok: true, also: [say('calendar', 'No dates.')] }, { DEPLOY: 'failure' }); assert.equal(v.cause, 'deploy'); assert.match(text(v), /Also: Yale may have changed a rule\.\*\*[^]*Also: The dates of the coming term/);
});
test('a problem that joins an open issue is told and named, and every one is in the title', () => {
  const f = fake(), rules = (...also) => ({ ok: true, ...say('rules', 'x'), also: also.map((c) => say(c, 'y')) }), run = (from, to, o) => { for (let h = from; h < to; h += 4) at(f, h, o); return f.sent.length; };
  assert.equal(run(0, 200, rules()), 1); assert.equal(run(200, 220, rules('calendar')), 1); assert.equal(run(220, 300, rules('calendar')), 2); assert.match(f.sent[1], /^@ann New since the last message: The dates of the coming term.*Everything that is wrong now: Yale may have changed a rule\. Also: The dates of the coming term.*began on 2030-01-09/); assert.match(f.all[0].title, /rule\. Also: The dates/);
  assert.equal(run(300, 400, { ...say('calendar', 'y'), ok: true, also: [say('rules', 'x')] }), 2, 'the same two the other way round'); assert.equal(run(400, 600, rules()), 2); assert.equal(run(600, 700, rules('calendar')), 2, 'back within a month');
  const sent = run(700, 700 + 40 * 24, rules()); assert.equal(run(700 + 40 * 24, 700 + 42 * 24, rules('calendar')), sent + 1, 'gone for more than a month, so it is news again');
});
const check = { closes: (c) => ['stale', 'site'].includes(c) }, monday = { closes: (c) => ['stale', 'site', 'links'].includes(c) }, updater = { closes: (c) => !['site', 'links'].includes(c), updater: true };
test('an outage of the site does not close what was wrong before it', () => {
  const f = fake(), items = { ...bad('items'), ok: true }, now = () => f.all.find((i) => i.state === 'open')?.title ?? ''; at(f, 0, items, updater); at(f, 30, items, updater); assert.equal(f.sent.length, 1);
  for (let k = 0; k < 3; k++) { at(f, 40 + 24 * k, bad('site'), check); assert.match(now(), /not reachable/); at(f, 42 + 24 * k, items, updater); assert.equal(at(f, 44 + 24 * k, good, check), 'went back to the problem before'); assert.equal(now(), say('items').title); at(f, 46 + 24 * k, items, updater); }
  assert.equal(f.all.length, 1); assert.ok(!f.sent.some((s) => /work again/.test(s))); assert.equal(f.sent.length, 1); assert.equal(at(f, 200, good, updater), 'closed');
  const g = fake(); at(g, 0, bad('down'), updater); at(g, 100, bad('site'), check); at(g, 104, good, check); assert.match(g.all[0].body, /cause:down/); assert.match(g.all[0].body, /grave:2030-01-01/);
  const h = fake(); at(h, 0, items, updater); at(h, 4, bad('site'), check); at(h, 6, good, updater); assert.equal(at(h, 8, good, check), 'closed'); // it was solved during the outage
  const i = fake(); at(i, 0, bad('site'), check); at(i, 4, items, updater); at(i, 8, good, check); assert.equal(i.all[0].state, 'open'); assert.equal(i.all[0].title, say('items').title); // and it can begin during one
});
test('lost links to evaluations are told beside another problem, until they answer again', () => {
  const f = fake(), items = { ...bad('items'), ok: true }; at(f, 0, items, updater); at(f, 30, items, updater); at(f, 50, bad('links'), monday); for (let h = 52; h <= 130; h += 4) at(f, h, items, updater);
  assert.ok(f.all[0].title.includes(say('links').title)); assert.equal(f.sent.length, 2); assert.ok(f.sent[1].includes(say('links').title)); at(f, 218, good, check); assert.match(f.all[0].body, /links:1/); at(f, 218, good, monday); at(f, 220, items, updater); assert.equal(f.all[0].title, say('items').title); assert.equal(f.all.length, 1);
});
test('no step that failed hides another, and a very long list of news is told once', () => {
  const of = (r, e) => { const v = verdict(r, { READ: 'success', DEPLOY: 'success', SAVE: 'success', TESTS: 'success', ...e }); return [v.cause, ...(v.also ?? []).map((p) => p.cause)]; };
  assert.deepEqual(of(good, { SAVE: 'failure', TESTS: 'failure' }), ['save', 'tests']); assert.deepEqual(of(good, { DEPLOY: 'failure', TESTS: 'failure' }), ['deploy', 'tests']); assert.deepEqual(of(bad('down'), { DEPLOY: 'failure', TESTS: 'failure' }), ['down', 'deploy', 'tests']); assert.deepEqual(of(good, {}), [null]);
  const f = fake(), long = { ...bad('field'), ok: true, about: Array.from({ length: 500 }, (_, i) => 'x' + i) }; for (let h = 0; h < 600; h += 4) at(f, h, long); assert.equal(f.sent.length, 1);
});
test('updates that stand still again are told again, and not more than once a week', () => {
  const f = fake(), exams = bad('exams'), run = (days, o, from = f.day ?? 0) => { for (let h = from * 24; h < (from + days) * 24; h += 4) at(f, h, o); f.day = from + days; return f.sent.length; };
  run(3, exams); assert.equal(run(3, bad('down')), 2); assert.equal(run(6, exams), 2); assert.equal(run(3, bad('down')), 3, 'the second outage');
  const g = fake(); let n = 0; for (let h = 0; h < 90 * 24; h += 4) n = (at(g, h, h % 96 < 48 ? bad('down') : exams), g.sent.length); assert.ok(n >= 3 && n <= 14, `${n}`);
});
test('a title is never longer than GitHub allows', () => { const f = fake(); at(f, 0, { ...bad('down'), also: Object.keys(CAUSES).map((c) => say(c)) }); assert.ok(f.all[0].title.length <= 250); });
test('that the list is old does not cover up why, while the updater still speaks', () => {
  const f = fake(), stale = bad('stale'), look = { closes: (c) => ['stale', 'site'].includes(c), wait: 0 }; at(f, 0, bad('login'), { updater: true }); assert.equal(at(f, 20, stale, look), 'nothing to do'); assert.match(f.all[0].title, /sign-in/); assert.equal(at(f, 60, stale, look), 'told the maintainer', 'the updater has said nothing for over a day'); assert.match(f.all[0].title, /not been updated/);
});
test('outages that come and go under changing names are not told each time, and a really new problem within days', () => {
  const f = fake(), names = ['down', 'timeout', 'partial']; for (let h = 0; h < 60 * 24; h += 2) { const n = Math.floor(h / 36); at(f, h, h % 36 < 30 ? bad(names[n % 3]) : good); } const told = f.sent.filter((x) => x.startsWith('@')).length; assert.ok(told >= 6 && told <= 13, `${told} in 60 days, for 40 outages`);
  const g = fake(); for (let h = 0; h < 30; h += 2) at(g, h, bad('down')); at(g, 30, good); assert.equal(g.sent.length, 2); for (let h = 32; h < 24 * 5; h += 2) at(g, h, bad('deploy')); assert.equal(g.sent.length, 3); assert.match(g.sent[2], /New since the last message/);
});
