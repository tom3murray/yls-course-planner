// The history of a course as the student sees it: drawn for every course, and opened in each place that shows it. Compared with the offerings and the enrollment file themselves.
import { readFileSync } from 'node:fs';
import { assert, data, next, nav } from '../helpers.mjs';
import { lastName } from '../../../site/js/lib/format.js';
import { smallGroup, useSizes } from '../../../site/js/lib/sizes.js';
const E = JSON.parse(readFileSync(new URL('../../../site/data/enrollment.json', import.meta.url), 'utf8')).terms, me = { v: 1, profile: { start: '202603', grad: '202901' } }; useSizes(E);
const record = (g) => { const was = data.groups.find((x) => x.id === g.was)?.off ?? []; return [...was.filter((o) => o.t < g.off[0].t), ...g.off]; };
/** What the table must say: {"2023–24": [fall, spring]}, each cell a list of classes [[names], "116 enrolled"], or null for a term outside our records. */
const wanted = (g) => { const out = {}; for (const { code: t } of data.terms) { const s = t.endsWith('3') ? 0 : 1, y = +t.slice(0, 4) - s, k = `${y}–${String(y + 1).slice(2)}`; (out[k] ??= [null, null])[s] = { t, off: record(g).filter((o) => o.t === t).map((o) => [o.prof, t === next ? (o.cap ? `${o.cap} seats` : 'Listed') : E[t]?.[o.crn] ? `${E[t][o.crn][0]} enrolled${smallGroup(o, data) ? ', small group' : ''}` : 'Size not recorded']) }; } return out; };
// A season without one class is a single tall cell, which stands for every row.
export const readTable = (table) => { const tall = []; return [...(table.querySelector('.hg-past') ?? table.querySelector('tbody')).rows].filter((r) => !r.querySelector('.hg-title') && !r.matches('.hg-sides, .hg-lately')).map((r) => { const own = [...r.cells].slice(1), cells = [0, 1].map((i) => { if (tall[i]) return tall[i]; const c = own.shift(); if (c.rowSpan > 1) tall[i] = c; return c; }); return [r.cells[0].textContent, cells.map((c) => ({ text: c.textContent, classes: [...c.querySelectorAll('.hg-class')].map((d) => [d.querySelector('.hg-who').textContent, [...d.querySelectorAll('.hg-n')].map((n) => n.textContent)]) }))]; }); };
export function compare(g, rows, where = '') {
  const want = wanted(g); assert.deepEqual(rows.map(([y]) => y), Object.keys(want).sort().reverse(), `${g.id} ${where}: the years, latest first`);
  for (const [y, cells] of rows) cells.forEach((c, i) => {
    const w = want[y][i], at = `${g.id} ${where} ${y} ${i ? 'spring' : 'fall'}: ${c.text}`; if (!w) return assert.equal(c.text, '', at); assert.equal(c.classes.length, w.off.length, at);
    if (!w.off.length) return assert.match(c.text, /^(Not listed yet|Not in the list so far|Did not run)/, at);
    const left = [...c.classes]; for (const [names, n] of w.off) { const k = left.findIndex(([who, facts]) => facts.includes(n) && names.every((p) => who.includes(names.length > 2 ? lastName(p) : p)) && (names.length || /not posted/.test(who))); assert.ok(k >= 0, `${at}, wanted ${names} ${n}`); left.splice(k, 1); }
  });
}
export default {
  async 'every course: the table names each semester, professor and enrollment of the record, and says where it was not offered'(t) {
    const s = await t.open({ state: me }); await s.goto('courses');
    const all = await s.page.evaluate(async (read) => {
      const url = (f) => new URL(f, location.origin + location.pathname).href, { loadAll } = await import(url('js/lib/data.js')), { loadSizes } = await import(url('js/lib/sizes.js')), { historyGrid } = await import(url('js/components/history.js')), D = await loadAll(); await loadSizes();
      const table = new Function('return ' + read)(); return D.groups.map((g) => [g.id, table(historyGrid(g, D))]);
    }, readTable.toString()); assert.equal(all.length, data.groups.length); for (const [id, rows] of all) compare(data.group.get(id), rows);
  },
  async 'the history opens the same from the list, from My plan and on the course page'(t) {
    const split = data.groups.find((g) => g.was && record(g).length > g.off.length), many = data.groups.find((g) => g.off.filter((o) => o.t === '202603').length > 3), ids = [...new Set(['evidence', split?.id, many?.id].filter(Boolean))];
    const s = await t.open({ width: 1366, height: 900, state: { ...me, plan: { 202703: ids.map((g) => ({ g })) } } }), p = s.page, d = p.locator('dialog[open]'), read = async (box, g, where) => { const table = box.locator('table.hg').first(); await table.getByText(/\d enrolled/).first().waitFor(); const rows = await table.evaluate(readTable); compare(g, rows, where); };
    for (const [i, id] of ids.entries()) {
      const g = data.group.get(id); await s.goto('plan'); await p.locator(`[data-f="202703|${i}"]`).click(); await read(d, g, 'in My plan'); await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('dialog[open]') && !history.state?.dlg);
      await nav(p, 'courses'); await p.getByRole('searchbox').first().fill(g.title); await p.locator(`article[data-gid="${id}"] .c-soon`).click(); await read(d, g, 'from the list'); await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('dialog[open]') && !history.state?.dlg);
      await nav(p, 'course/' + id); await read(p.locator('main'), g, 'on its page');
    }
  },
};
