// The course page names whose class each description is of, and the professor list makes room for the next name.
import { readFileSync } from 'node:fs';
import { assert, data, next, nav, ready } from '../helpers.mjs';
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
export default {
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
};
