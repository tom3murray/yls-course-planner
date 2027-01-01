// Words a new student has not met are explained where they stand, one class is described in one way on every page, and a message never lies on the next button.
import { assert, data, next, nav, mainText } from '../helpers.mjs';
const clinic = data.offerings.find((o) => o.t === next && !o.hid && o.req.includes('exp') && o.req.includes('pr') && !/fieldwork/i.test(o.title)) ?? data.offerings.find((o) => o.t === next && !o.hid && o.req.includes('exp')), ask = data.offerings.find((o) => o.t === next && !o.hid && o.en === 'permission' && !o.yl && o.g && data.offerings.some((x) => x.g === o.g && x.t < next));
const details = (p, o) => p.evaluate(async (id) => { const u = (f) => new URL('js/' + f, location.origin + location.pathname).href, [store, { D }, m] = await Promise.all([import(u('lib/store.js')), import(u('lib/data.js')), import(u('components/offer.js'))]); return m.openOffering(D.offering.get(id), { D, store }); }, o.id).catch(() => {});
export default {
  async 'phone: a press on a word of the school says what it is, and Escape closes only that'(t) {
    for (const width of [390, 1440]) {
      const s = await t.open({ width, height: 844 }), p = s.page; await s.goto(); await details(p, clinic); const dlg = p.getByRole('dialog'), word = dlg.getByRole('button', { name: 'Experiential units' }), tip = dlg.locator('.term-tip', { hasText: 'Learning by doing' });
      await word.waitFor(); assert.equal(await tip.isVisible(), false); await word.focus(); await p.keyboard.press('Enter'); await tip.waitFor();
      const b = await tip.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= width && b.y >= 0 && b.y + b.height <= 844, 'the whole sentence is on the screen');
      await p.keyboard.press('Escape'); await tip.waitFor({ state: 'hidden' }); assert.ok(await dlg.isVisible(), 'the window stays'); assert.ok(await word.evaluate((e) => e === document.activeElement), 'and the focus too');
      await word.click(); await tip.waitFor(); await p.mouse.click(width - 30, 300); await tip.waitFor({ state: 'hidden' }); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'phone: a message never lies on the next main button'(t) {
    for (const [width, height] of [[390, 664], [360, 560], [320, 568], [390, 844], [740, 400], [820, 700], [1440, 900]]) {
      const s = await t.open({ width, height }), p = s.page; await s.goto(); await p.getByRole('button', { name: '1L' }).click(); await p.locator('.toast').waitFor(); await p.waitForTimeout(1200);
      const hit = () => p.evaluate(() => { const a = document.querySelector('.toast')?.getBoundingClientRect(); return a && [...document.querySelectorAll('.week-empty .btn')].filter((e) => { const b = e.getBoundingClientRect(); return b.top < a.bottom && b.bottom > a.top && b.left < a.right && b.right > a.left; }).map((e) => e.textContent); });
      assert.deepEqual(await hit(), [], `${width} by ${height}`); await p.evaluate(() => scrollBy(0, 60)); await p.waitForTimeout(100); assert.deepEqual(await hit() ?? [], [], `${width} by ${height}, scrolled`); await s.close();
    }
  },
  async 'a class that needs the professor’s permission says so in the same words everywhere'(t) {
    const s = await t.open(), p = s.page; await s.goto('next'); await p.getByRole('searchbox').fill(ask.title); await p.locator(`.crow[data-id="${ask.id}"] .c-way`).filter({ visible: true }).first().waitFor(); const seen = [await mainText(p)];
    for (const r of ['course/' + encodeURIComponent(ask.g), 'prof/' + data.profs.find((x) => x.name === ask.prof[0]).id, 'courses', 'bid']) { await nav(p, r); seen.push(await mainText(p)); }
    for (const x of seen) assert.doesNotMatch(x, /Applications closed, ask|need an application|Permission enrollment|limited enrollment|See YLS:Courses to/i); assert.match(seen[2], /Professor’s permission/);
  },
  async 'a professor page has a Print button'(t) {
    const s = await t.open(), p = s.page; await s.goto('prof/' + data.profs.find((x) => x.name === ask.prof[0]).id); await p.evaluate(() => { window.prints = 0; window.print = () => { window.prints++; }; }); await p.getByRole('button', { name: 'Print', exact: true }).click(); assert.equal(await p.evaluate(() => window.prints), 1);
  },
};
