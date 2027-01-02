// A page that renews itself when a newer list comes out shows what one that is opened now shows, on every page of the site: no file read for the older list may speak beside the newer one.
import { readFileSync } from 'node:fs';
import { assert, data, next, sample, seeded } from '../helpers.mjs';

const read = (f) => JSON.parse(readFileSync(new URL('../../../site/data/' + f, import.meta.url))), AT = '2030-01-01T00:00:00Z';
const { group, a, prof } = sample(), site = readFileSync(new URL('../../../site/js/app.js', import.meta.url), 'utf8');
const routes = { '': '', next: 'next/all', plan: 'plan', courses: 'courses', course: `course/${a.g}`, profs: 'profs', prof: `prof/${data.profs.find((p) => p.name === a.prof[0])?.id ?? prof}`, changes: 'changes', data: 'data', about: 'about', term: `term/${next}`, s: null }; // s: its link is made in the page
const names = [...site.match(/const ROUTES = \{([^]*?)\n\};/)[1].matchAll(/(?:^|[\s,])(''|\w+): \(\) => import/g)].map((m) => m[1].replace("''", ''));
/** The next list: the student's class has moved and has another description, its past class had another size, and the change is in the log. */
function newer() {
  const class_ = (j) => { const o = j.offerings.find((x) => x.t === next && x.crn === a.crn); o.m = o.m.map(([d, s, e]) => [d, s + 65, e + 65]); o.u = 1; j.builtAt = AT; return j; }, desc = read(`desc-${next}.json`), sizes = read('enrollment.json'), changes = read('changes.json');
  desc[a.crn] = '<p>A wholly new description of this class.</p>'; for (const o of data.group.get(a.g).off) if (sizes.terms[o.t]?.[o.crn]) sizes.terms[o.t][o.crn][0] = 77;
  changes.entries.unshift({ at: AT, p: AT, t: next, crn: a.crn, g: a.g, title: a.title, kind: 'changed', field: 'meets', was: 'Mon 9:00 AM', now: 'Mon 10:05 AM' });
  return { 'core.json': class_(read('core.json')), 'next.json': class_(read('next.json')), [`desc-${next}.json`]: desc, 'enrollment.json': sizes, 'changes.json': changes };
}
const files = newer(), serve = (page) => Promise.all(Object.entries(files).map(([f, json]) => page.route((u) => u.pathname.endsWith('/data/' + f), (r) => r.fulfill({ json }))));
const seen = (p) => p.evaluate(() => [document.querySelector('.tabs[data-for=next]').textContent, document.querySelector('main').innerText].join('\n').replace(/\b\d+ (minute|hour|day)s? ago|just now/g, 'now'));
const settled = async (p) => { let was = ''; for (let i = 0; i < 25; i++) { const now = await seen(p); if (now === was && now.length > 80) return now; was = now; await p.waitForTimeout(400); } return was; };
const state = () => { const s = seeded(); s.prefs.changes = { seen: '2026-12-01T00:00:00Z' }; s.sched[next].list[0].picks = [a.crn]; return s; };

async function same(t, l) {
  for (const name of l) {
    const s = await t.open({ state: state() }), f = await t.open({ state: state() }), p = s.page;
    const route = routes[name] ?? await (async () => { await s.goto('about'); return 's/' + await p.evaluate(async ([term, crn]) => (await import(new URL('js/lib/share.js', location.origin + location.pathname))).encodeShare({ kind: 'schedule', term, crns: [crn] }), [next, a.crn]); })();
    for (const x of [s, f]) for (const r of ['changes', routes.course, 'plan', route]) { await x.goto(r); await settled(x.page); } // both walk the same way with the older list, which reads its files
    const was = await settled(p); await serve(p); await serve(f.page);
    const again = p.waitForResponse(/core\.json/); await p.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() + 1e6; document.dispatchEvent(new Event('visibilitychange')); }); await again; await p.waitForTimeout(900);
    assert.equal(await p.locator('.update-note').count(), 0, `${name}: nobody touched it, so it renews itself`);
    await f.page.reload(); let got, want; for (let k = 0; k < 6 && (k === 0 || got !== want); k++) { got = await settled(p); want = await settled(f.page); } // a busy machine draws the last part late
    if (got !== want) { const a_ = got.split('\n'), b_ = want.split('\n'), at = a_.findIndex((x, k) => x !== b_[k]); assert.fail(`#/${name}: renewed it says “${a_.slice(at, at + 3).join(' / ')}”, opened now “${b_.slice(at, at + 3).join(' / ')}”`); } if (['', 'changes', 'course'].includes(name)) assert.notEqual(got, was, `#/${name}: the newer list shows`);
    assert.deepEqual(s.problems, []); await s.close(); await f.close();
  }
}
export default {
  async 'a renewed page is as one opened now: next semester'(t) { await same(t, ['', 'next']); },
  async 'a renewed page is as one opened now: changes and a calendar'(t) { await same(t, ['changes', 'term']); },
  async 'a renewed page is as one opened now: long term'(t) { await same(t, ['plan', 'courses', 'course']); },
  async 'a renewed page is as one opened now: professors'(t) { await same(t, ['profs', 'prof']); },
  async 'a renewed page is as one opened now: the others'(t) { await same(t, ['data', 'about', 's']); assert.deepEqual(names.filter((n) => !(n in routes)), [], 'a new page needs its example here'); },
};
