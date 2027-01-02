// The recent record as the pages show it: one course has the same count and word everywhere, and no page speaks of chances.
import { assert, data, nav, mainText } from '../helpers.mjs';
import { runsWords, counted, word } from '../../../site/js/lib/record.js';
import { blank } from '../../../site/js/lib/store.js';
const S = { fall: '202703', spring: '202801' }, CHANCE = /\b(?:[Ll]ikely|[Uu]nlikely|Possible|[Pp]robably(?! at most 40% get Honors)|[Mm]ay skip|[Nn]ot expected|[Ff]orecast)\b|\b[Ee]stimates?\b/, plain = (t) => t.replace(/\s+/g, ' ').replace(/by our estimate|\(our estimate\)|Estimates are the site’s own/gi, '');
const pick = (level, s) => data.groups.find((g) => !g.yl && !g.was && !data.groups.some((x) => x.was === g.id) && /^[A-Z][a-zA-Z ]+$/.test(g.title) && g.record[s].level === level && g.record[s].ran && g.off.every((o) => o.en === 'open' || o.en === 'limited') && !g.off.some((o) => o.req.includes('first')) && data.groups.filter((x) => x.title.includes(g.title)).length === 1);
const cases = [['every', 'fall'], ['most', 'spring'], ['some', 'fall'], ['past', 'spring'], ['new', 'fall']].map(([l, s]) => [pick(l, s), s]).filter(([g]) => g);
const state = (plan) => { const s = blank(); Object.assign(s.profile, { start: '202603', grad: '202901' }); s.plan = plan; return s; };
export default {
  async 'one course has the same count and word in the list, on its page, in the window, on its card and in the picker'(t) {
    assert.ok(cases.length >= 4, `${cases.length} examples`); const say = (x) => x.replace(/\s+/g, ' ');
    for (const [g, s] of cases) {
      const r = g.record[s], w = await t.open({ width: 1440, height: 900, state: state({ [S[s]]: [{ g: g.id }] }) }), p = w.page, at = `${g.title}, ${s}`, row = async (box) => say(await box.locator('.hg-lately').innerText());
      await w.goto('courses/q=' + encodeURIComponent(g.title)); await p.locator('.crow').first().waitFor(); const line = p.locator('.crow').filter({ has: p.getByRole('link', { name: g.title, exact: true }) }); assert.equal(say(await line.locator('.c-soon').innerText()).trim(), runsWords(g, data), at);
      await nav(p, 'course/' + encodeURIComponent(g.id)); const page = await row(p.locator('main')); assert.ok(page.includes(counted(r)) && page.includes(word(r)), `${at}: ${page}`);
      await nav(p, 'plan'); const card = p.locator('.plan-card', { hasText: g.title }), said = say(await card.innerText()); if (/Check the semester: Usually needs/.test(said)) { /* a card has one caution, and what it needs first weighs more */ } else if (['some', 'new'].includes(r.level)) assert.ok(said.includes(counted(r)), `${at}: ${said}`); else if (r.level === 'past') assert.ok(said.includes(`Not in the last 2 ${s}s`), `${at}: ${said}`); else assert.doesNotMatch(said, /Ran \d|Not in the last/, at);
      await card.click(); const d = p.getByRole('dialog'); await d.locator('.hg-lately').waitFor(); const win = await row(d); assert.ok(win.includes(counted(r)) && win.includes(word(r)), `${at}: ${win}`); await d.getByRole('button', { name: 'Done' }).click(); await p.locator('dialog[open]').waitFor({ state: 'detached' }).catch(() => {});
      await w.close();
    }
  },
  async 'phone: no page, window, shared plan or print speaks of chances when it speaks of offerings'(t) {
    const plan = { 202703: cases.filter(([, s]) => s === 'fall').map(([g]) => ({ g: g.id })), 202801: [...cases.filter(([, s]) => s === 'spring').map(([g]) => ({ g: g.id })), { g: 'evidence', prof: 'Dan Kahan' }, { g: 'professional-responsibility', tag: 'sp' }], 202803: [{ g: 'evidence', prof: 'Stephen Carter' }] };
    for (const width of [390, 1440]) {
      const w = await t.open({ width, height: 900, state: state(plan) }), p = w.page, look = async (name) => { const x = plain(await p.locator('body').innerText()), hit = CHANCE.exec(x); assert.ok(!hit, `${name}, ${width}: …${x.slice(Math.max(0, hit?.index - 60), hit?.index + 60)}…`); };
      await w.goto('plan'); await p.locator('.plan-card', { hasText: cases[0][0].title }).first().waitFor(); await look('My plan'); for (const [g] of cases) { await p.locator('.plan-card', { hasText: g.title }).first().click(); const d = p.getByRole('dialog'); await d.locator('.hg-lately').waitFor(); await look('the window of ' + g.title); await d.getByRole('button', { name: 'Done' }).click(); await p.waitForFunction(() => !document.querySelector('dialog[open]')); await p.waitForTimeout(500); }
      await p.emulateMedia({ media: 'print' }); await look('My plan on paper'); await p.emulateMedia({ media: 'screen' });
      for (const r of ['courses', 'courses/q=law', 'next', 'next/q=law', 'profs', 'about', ...cases.map(([g]) => 'course/' + encodeURIComponent(g.id)), 'course/evidence', ...['Stephen Carter', 'Dan Kahan', 'Akhil Reed Amar'].map((n) => 'prof/' + data.profs.find((x) => x.name === n).id)]) { await nav(p, r); assert.ok((await mainText(p)).length > 100, r); await look(r); }
      await w.close();
    }
  },
};
