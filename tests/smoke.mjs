// Does every page open? The last look before publishing.  node tests/smoke.mjs
// Opens each kind of page, and the windows that load code of their own, on a computer and on a phone, for a new student and for one with a full plan, on the site as it stands in site/.
// It fails on an error in the page, a file that is missing, "did not load", and a page that stays empty. What the pages say is the job of tests/e2e and tests/unit.
import { readFileSync, readdirSync } from 'node:fs';
import { launch } from '../scraper/browser.mjs';
import { startServer, open, ready, sample, seeded, data, next } from './e2e/helpers.mjs';

const NEW = { v: 1, profile: { start: seeded().profile.start, grad: `${+seeded().profile.start.slice(0, 4) + 3}05` } }, started = Date.now(), site = new URL('../site/', import.meta.url), bad = [], { group, prof, a } = sample();
// The list of pages is read from the site, so a new page that has no example here fails until it gets one.
const names = [...readFileSync(new URL('js/app.js', site), 'utf8').match(/const ROUTES = \{([^]*?)\n\};/)[1].matchAll(/(?:^|[\s,])(''|\w+): \(\) => import/g)].map((m) => m[1].replace("''", ''));
const split = data.groups.find((g) => g.was)?.id ?? group, old = Object.keys(JSON.parse(readFileSync(new URL('data/old-courses.json', site), 'utf8')))[0];
const PAGES = { '': [''], next: ['next'], plan: ['plan'], courses: ['courses'], course: [`course/${group}`, `course/${split}`, ...(old ? [`course/${old}`] : [])], profs: ['profs'], prof: [`prof/${prof}`], changes: ['changes'], data: ['data'], about: ['about'], term: [`term/${next}`], s: null };
const BROKEN = /did not load|went wrong|not found|could not be (read|opened)/i, modules = readdirSync(new URL('js/', site), { recursive: true }).filter((f) => f.endsWith('.js') && f !== 'app.js');

const server = await startServer(), browser = await launch({ local: true }); let opened = 0;
async function visit(who, state, size) {
  const s = await open(browser, server.base, { ...size, state }), p = s.page, at = (x) => `${who}, ${size.width} wide, ${x}`, seen = () => s.problems.splice(0);
  const step = async (name, fn) => { opened++; try { await fn(); } catch (e) { bad.push(`${at(name)}: ${e.message.split('\n')[0].slice(0, 300)}`); } for (const x of seen()) bad.push(`${at(name)}: ${x}`); };
  const page = (route) => step(`#/${route.slice(0, 40)}`, async () => {
    await p.goto('about:blank'); await p.goto(server.base + '#/' + route); await ready(p);
    const { h1, text, stray } = await p.evaluate(() => ({ h1: document.querySelector('main h1')?.textContent.trim() ?? '', text: document.querySelector('main').textContent.trim(),
      stray: (() => { const l = [], w = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT); while (w.nextNode()) { const x = w.currentNode, t = x.data.trim(); if (/undefined|NaN|\[object/.test(t) || (/^(0|null|false|true)$/.test(t) && /[a-z.]$/i.test(x.previousSibling?.textContent ?? ''))) l.push((x.previousSibling?.textContent ?? '').slice(-30) + x.data); } return l; })() }));
    if (stray.length) throw new Error(`a value stands in the text: "${stray[0]}"`); // such as "No classes yet0"
   
    if (!h1) throw new Error('no heading, so the page did not open'); if (BROKEN.test(h1)) throw new Error(`the page says "${h1}"`); if (text.length < h1.length + 40) throw new Error('the page is empty below its heading');
  });
  const dialog = (name, fn, has) => step(name, async () => { await fn(); const d = p.locator('dialog[open]').last(); await d.waitFor(); if (has) await d.locator(has).first().waitFor(); await p.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); }); await p.waitForFunction(() => !document.querySelector('dialog[open]') && !history.state?.dlg); });
  const part = (file, fn, arg) => p.evaluate(`(async () => { const u = (f) => new URL('js/' + f, location.origin + location.pathname).href, store = await import(u('lib/store.js')), { D } = await import(u('lib/data.js')), m = await import(u(${JSON.stringify(file)})); (${fn})(m, { D, store }, ${JSON.stringify(arg)}); })()`);
  for (const name of names) {
    if (name === 's') { // a shared plan and a shared schedule, each from a real link
      const links = await p.evaluate(async ([plan, sched, term]) => { const { encodeShare } = await import(new URL('js/lib/share.js', location.origin + location.pathname)); return [await encodeShare(plan), await encodeShare(sched)]; }, [{ kind: 'plan', start: '202603', grad: '202901', plan: { [next]: [{ g: a.g, crn: a.crn }] } }, { kind: 'schedule', term: next, crns: [a.crn] }]);
      for (const l of links) await page('s/' + l); continue;
    }
    if (!PAGES[name]) { bad.push(`the page "${name}" is new: give it an example in tests/smoke.mjs`); continue; }
    for (const r of PAGES[name]) await page(r);
  }
  await page('courses'); await dialog('the history of a course, from the list', () => p.locator('.crow .c-soon').first().evaluate((e) => e.click()), 'table.hg');
  await dialog('the sheet of My plan', () => part('components/addplan.js', '(m, x, id) => m.openPlan(x.D.group.get(id), x)', group), 'table.hg');
  await dialog('the details of a class', () => part('components/offer.js', '(m, x, id) => m.openOffering(x.D.offering.get(id), x)', `${next}-${a.crn}`));
  await dialog('the schedule builder', () => part('components/suggest.js', '(m, x) => m.openScheduleBuilder(x)'));
  if (state && state !== NEW) { await page('plan'); await dialog('a course of My plan', () => p.locator('.plan-term.future .plan-card').first().click(), 'table.hg'); }
  if (!state && size.width > 500) await step('every module by itself', async () => { const no = await p.evaluate((l) => Promise.all(l.map((f) => import(new URL('js/' + f, location.origin + location.pathname)).then(() => null, (e) => `${f}: ${e.message}`))), modules); if (no.some(Boolean)) throw new Error(no.filter(Boolean).join('; ')); });
  await s.close();
}
try { await Promise.all([[undefined, { width: 1280, height: 800 }], [seeded(), { width: 1280, height: 800 }], [undefined, { width: 390, height: 844 }], [NEW, { width: 1280, height: 800 }], [seeded(), { width: 390, height: 844 }]].map(([state, size]) => visit(state === NEW ? 'a 1L with nothing chosen' : state ? 'a full plan' : 'a new student', state, size))); }
finally { await browser.close(); await server.stop(); }
for (const x of [...new Set(bad)]) console.log('FAIL ' + x);
console.log(`smoke: ${opened} pages and windows opened, ${bad.length} problems, in ${((Date.now() - started) / 1000).toFixed(1)}s`);
process.exit(bad.length || opened < 60 ? 1 : 0);
