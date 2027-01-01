// The course page names whose class each description is of, and the professor list makes room for the next name.
import { readFileSync } from 'node:fs';
import { assert, data, next, nav, ready } from '../helpers.mjs';
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
export default {
  async 'the classes of a professor never run off the right edge'(t) {
    const s = await t.open({ width: 1440, height: 800 }), p = s.page;
    for (const who of ['abbe-gluck', 'monica-bell', 'harold-hongju-koh']) { await s.goto('prof/' + who); await p.locator('.past tbody tr').first().waitFor(); for (const width of [1440, 1366, 1280, 1180, 1024, 940, 800, 390, 360]) { await p.setViewportSize({ width, height: 800 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${who} at ${width} px`); } }
    await s.close();
  },
  async 'sections with their own descriptions each show theirs, under the professor and term'(t) {
    const D = JSON.parse(readFileSync(new URL(`../../../site/data/desc-${next}.json`, import.meta.url), 'utf8'));
    const g = data.groups.find((x) => { const l = x.off.filter((o) => o.t === next && o.prof.length === 1); return l.length === 2 && l.every((o) => D[o.crn]) && text(D[l[0].crn]) !== text(D[l[1].crn]); }); if (!g) return;
    for (const width of [1366, 390]) {
      const s = await t.open({ width, height: 844 }), p = s.page; await s.goto('course/' + g.id);
      for (const o of g.off.filter((x) => x.t === next)) {
        const part = p.locator('.course-text', { has: p.getByRole('heading', { name: `${o.prof[0]}, ${data.term.get(next).label}` }) }); await part.waitFor();
        assert.ok((await part.locator('.desc').textContent()).replace(/\s+/g, ' ').trim().startsWith(text(D[o.crn]).slice(0, 60)), `${g.id}, ${o.prof[0]}`);
      }
    }
  },
  async 'a professor search is replaced by the next name after Back, and empty from elsewhere'(t) {
    for (const width of [1366, 390]) {
      const s = await t.open({ width, height: 844 }), p = s.page, box = p.getByRole('searchbox', { name: 'Search professors' }); await s.goto('profs');
      await box.click(); await p.keyboard.type('jolls'); await p.getByRole('link', { name: 'Christine Jolls' }).click(); await p.getByRole('heading', { level: 1, name: 'Christine Jolls' }).waitFor(); await p.goBack(); await ready(p);
      assert.equal(await box.inputValue(), 'jolls'); await box.click(); await p.keyboard.type('gerken'); assert.equal(await box.inputValue(), 'gerken'); await p.getByRole('link', { name: 'Heather Gerken' }).waitFor();
      await nav(p, 'courses'); await nav(p, 'profs'); assert.equal(await box.inputValue(), '');
    }
  },
  async 'the professors who teach next semester stand first, with their classes and sizes, and a class finds its professors'(t) {
    const label = data.term.get(next).label;
    for (const width of [1366, 390]) {
      const s = await t.open({ width, height: 844 }), p = s.page; await s.goto('profs'); await p.getByRole('heading', { name: `Teaching in ${label}`, exact: true }).waitFor(); await p.getByRole('searchbox').fill('carter');
      const carter = p.locator('.prof-row', { has: p.getByRole('link', { name: 'Stephen Carter' }) }); assert.match((await carter.locator('li').first().textContent()).replace(/\s+/g, ' '), /^Evidence\s*121 enrolled in Spring 2026$/);
      await p.getByRole('searchbox').fill('evidence'); await p.getByRole('link', { name: 'Paul Shechtman' }).waitFor(); const heads = await p.locator('.vlist .prof-head').allTextContents(); assert.match(heads[0], new RegExp(`^Teaching in ${label}`)); assert.match(heads[1], /^Taught before/); assert.ok((await p.locator('.prof-row', { has: p.getByRole('link', { name: 'Paul Shechtman' }) }).innerText()).includes(`Not in ${label}`), 'the row says it by itself'); assert.match(await p.locator('.prof-row', { has: p.getByRole('link', { name: 'Dan Kahan' }) }).innerText(), new RegExp(`Other classes in ${label}`), 'teaches then, but not this'); assert.doesNotMatch(await carter.innerText(), /Not in|Other classes/); assert.ok(await carter.isVisible()); assert.equal(await p.getByRole('link', { name: 'Akhil Reed Amar' }).count(), 0);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepEqual(s.problems, []); await s.close();
    }
  },
  async 'on a phone the record opens the course page, and the description stands under it, short, before the buttons'(t) {
    const s = await t.open({ width: 390, height: 844 }), p = s.page; await s.goto('course/evidence'); const about = p.locator('.course-about'), record = p.locator('.course-record'); await p.getByRole('button', { name: 'Read all of it' }).waitFor();
    const a = await about.boundingBox(), b = await record.boundingBox(); assert.ok(b.y < 200 && a.y >= b.y + b.height, `${a.y} ${b.y}`); assert.ok((await p.locator('.course-side').boundingBox()).y > a.y); await p.getByRole('button', { name: 'Read all of it' }).click(); assert.ok((await about.boundingBox()).height > a.height); assert.deepEqual(s.problems, []);
  },
};
