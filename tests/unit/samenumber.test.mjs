// One professor, one course, one semester: the same number on every page. Checked over the whole catalog, on the texts the pages print.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes, lastSize } from '../../site/js/lib/sizes.js'; import { curve } from '../../site/js/lib/honors.js'; import { OTHERS, sizeIn, whoIn } from '../../site/js/lib/usual.js';
import { cardLine, whoLine } from '../../site/js/components/addplan.js'; import { sizeText } from '../../site/js/components/offer.js'; import { laterWords } from '../../site/js/views/course.js'; import { teachesNext } from '../../site/js/views/prof.js';
const J = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms;
const nums = (t) => (String(t).replace(/,? ?(Offered|Listed|Ran in|Every other) .*$/, '').replace(/(Fall|Spring) \d{4}|\d+ (others?|seats?)/g, '').match(/\d+/g) ?? []).map(Number), ends = (t) => { const l = nums(t.replace(OTHERS, '')); return l.length ? [Math.min(...l), Math.max(...l)] : []; };
const plain = (x) => (Array.isArray(x) ? x.map(plain).join('') : String(x)), card = (e, t) => plain(cardLine(e, t, D, { first: (x) => x })), copy = (e, t) => plain(cardLine(e, t, D)); // on the narrow card of My plan (and on paper), and in a shared plan
const LATER = { fall: '202703', spring: '202801' };

test('a later fall or spring: plan card, shared plan, window of the course, course page and professor page', () => {
  useSizes(E); let seen = 0, named = 0; try {
    for (const g of D.groups) for (const [s, t] of Object.entries(LATER)) {
      const at = `${g.id}, ${s}`, e = { g: g.id }, want = ends(card(e, t)); assert.deepEqual(ends(copy(e, t)), want, at);
      assert.deepEqual(ends(whoLine(g, s, D, D.next + 1, true)[0] ?? ''), want, at + ', window');
      const page = laterWords(g, t, D); if (page.size) { assert.deepEqual(ends(page.size), want, at + ', course page'); seen++; }
      for (const x of page.each ?? []) { const p = whoIn(g, s, D, t).people.find((y) => y.text === x.text); assert.deepEqual(ends(x.size), ends(sizeIn(g, p.names, s, D).size), `${at}, ${x.text} on the course page`); }
      const w = whoIn(g, s, D, t); for (const p of w?.people.flatMap((x) => x.names) ?? []) { const x = teachesNext(D.profs.find((y) => y.name === p), t, D).find((y) => y.g === g.id); if (x) { assert.deepEqual(ends(x.size), want, `${at}, page of ${p}`); named++; } }
      for (const prof of new Set(g.off.flatMap((o) => o.prof))) { const own = ends(sizeIn(g, [prof], s, D).size), hope = { g: g.id, prof }; assert.deepEqual([ends(card(hope, t)), ends(copy(hope, t))], [own, own], `${at}, hoping for ${prof}`); }
    }
  } finally { useSizes(null); } assert.ok(seen > 300 && named > 300, `${seen}, ${named}`);
});
test('next semester: plan card, shared plan, schedule and class details give the number of the last time', () => {
  useSizes(E); let seen = 0; try {
    for (const o of D.byTerm.get(D.next)) {
      const last = lastSize(o, D), e = { g: o.g, crn: o.crn }; if (!last) { assert.deepEqual(nums(card(e, D.next)), [], o.title); continue; } seen++;
      for (const [k, t] of Object.entries({ card: card(e, D.next), copy: copy(e, D.next), row: sizeText(o, D), details: curve(o, { last }).text.split(/[.(]/)[0] })) assert.equal(nums(t)[0], last.n, `${o.title}, ${k}: ${t}`);
    }
  } finally { useSizes(null); } assert.ok(seen > 100, String(seen));
});
test('Kahan, whom a tester found with two ranges', () => {
  useSizes(E); const e = { g: 'criminal-law-and-administration', prof: 'Dan Kahan' }; for (const f of [card, copy]) assert.equal(f(e, '202801'), 'Hoping for Dan Kahan, 16 to 34 enrolled, exam'); useSizes(null);
});
