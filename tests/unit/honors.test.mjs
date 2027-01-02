// The limit on Honors: whatever page one looks at, it says the same of a class. Walked over the whole catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { lastSize, sizeOf, useSizes } from '../../site/js/lib/sizes.js'; import { curve, noLimit } from '../../site/js/lib/honors.js'; import { keeps, NONE } from '../../site/js/lib/filters.js';
import { limitOf } from '../../site/js/components/offer.js'; import { curveOf, usualOf } from '../../site/js/components/coursepane.js'; import { gradingWords } from '../../site/js/components/offered.js'; import { honorsFact } from '../../site/js/views/course.js';
import { ruleNews, useDates, lastDay } from '../../site/js/lib/dates.js'; import { RULES } from '../../scraper/rules.mjs'; import { SAYS } from '../../site/js/components/term.js';
const J = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms, now = D.byTerm.get(D.next);
const limit = (t) => (/even with 15 or fewer|40% get Honors(?! if)/i.test(t) ? 'yes' : /40% get Honors if/i.test(t) ? 'over 15' : /no limit/i.test(t) ? 'no' : /credit\/fail/i.test(t) ? 'cf' : '');
const last = (o) => lastSize(o, D), of = (o) => curve(o, { size: o.t < D.next ? sizeOf(o, D) : null, last: last(o) });

test('next semester: the list, the window, the course page, the professor’s page and the filter agree on Honors', () => {
  useSizes(E); try { for (const o of now) {
    const row = limitOf(o, D), text = of(o).text; assert.equal(of(o).short, row, o.title); assert.equal(gradingWords(o, D), row || 'Not stated', `${o.title}, professor’s page`);
    if (row) assert.equal(limit(text), limit(row.replace(/^Probably at most 40% get Honors$/, 'At most 40% get Honors if')), `${o.title}: ${row}, but ${text}`);
    assert.equal(keeps(o, { ...NONE, q: 'x', nocap: true }, { last }), noLimit(row), `${o.title}, filter: ${row}`);
  } } finally { useSizes(null); }
});
test('what a course page says of Honors holds for each class below it, and a class that differs says so', () => {
  let many = 0; useSizes(E); try { for (const g of D.groups) {
    const u = usualOf(g, D, true); if (u.mixed) continue; const all = g.off.filter((o) => o.t >= '202503' && o.gm !== 3);
    for (const o of all) {
      const c = limit(of(o).short), said = limit(u.honors), at = `${g.title} ${o.t}: ${u.honors} / ${of(o).short}`; if (!c) continue;
      if (c === 'yes' && !/^Probably/.test(of(o).short)) assert.ok(['yes', 'over 15'].includes(said) || /depends/.test(u.honors), at); if (c === 'no') assert.notEqual(said, 'yes', at); if (c === 'over 15') assert.notEqual(said, 'no', at);
      if (o.t < D.next && said !== c && c !== 'over 15') { many++; assert.equal(limit(honorsFact(o, D, u) || ''), c, at); }
    }
  } } finally { useSizes(null); } assert.ok(many > 5, String(many));
});
test('the words for a course whose classes differ', () => {
  const x = (short, hl = 2) => ({ o: { hl }, short }), cap = 'At most 40% get Honors', over = `${cap} if over 15 enroll`, free = 'Usually no limit on Honors';
  assert.equal(curveOf([x(cap), x(cap)]), cap); assert.equal(curveOf([x(free), x('No limit on Honors')]), free); assert.equal(curveOf([x(cap), x(free)]), over); assert.equal(curveOf([x(cap, 1), x(free)]), 'The limit on Honors depends on the class');
  assert.equal(curveOf([x(cap), x('Probably at most 40% get Honors')]), 'Probably at most 40% get Honors'); assert.equal(curveOf([x(''), x('Credit/fail')]), '');
  assert.match(curve({ t: '202701', hl: 1, cap: 12, gm: 1 }).text, /At most 40% get Honors, in this class even with 15 or fewer\.$/);
});
test('a course that was larger than 15 before the limit began, and is not offered next semester, promises no unlimited Honors', () => {
  useSizes(E); try { const u = usualOf(D.group.get('securities-regulation'), D, true); assert.equal(u.honors, 'At most 40% get Honors if over 15 enroll'); } finally { useSizes(null); }
});
test('once Yale no longer states the limit the way we know it, no class that it can touch is given the old one', () => {
  const was = { ...ruleNews }, now = D.byTerm.get(D.next), tell = (id, since) => useDates({ rules: { at: since, changed: [{ what: RULES[id][1], page: 'x', see: 'x', since }] } });
  const first = D.terms.find((t) => t.code >= '202503').code, after = new Date(Date.parse(lastDay(first)) + 864e5).toISOString().slice(0, 10), old = D.byTerm.get(first).filter((o) => o.gm !== 3).map((o) => curve(o).text);
  try {
    for (const id of ['honors', 'small']) {
      tell(id, after); assert.ok(now.some((o) => /has changed what it says/.test(of(o).text)), id);
      for (const o of now) assert.ok(!/40%|Usually no/.test(of(o).text + of(o).short + gradingWords(o, D)), `${id}, ${o.title}: ${of(o).text}`);
      for (const o of now.filter((x) => x.hl === 3 && x.gm !== 3)) assert.equal(of(o).short, 'No limit on Honors', 'what the catalog says of the class itself stays');
      for (const g of D.groups.filter((g) => g.off.at(-1).hl !== 3)) assert.doesNotMatch(usualOf(g, D, true).text, /40%|limit on Honors(?!, so check)/, g.title);
      assert.doesNotMatch(SAYS.honors, /40%/); assert.deepEqual(D.byTerm.get(first).filter((o) => o.gm !== 3).map((o) => curve(o).text), old, 'a term that was over kept its limit');
    }
    tell('exp', after); assert.ok(now.some((o) => /40%/.test(of(o).text)), 'another rule says nothing of it');
  } finally { Object.assign(ruleNews, was); }
});
