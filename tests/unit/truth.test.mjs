// Whom every page names for a course in a fall or spring, and the numbers beside them. Checked on every course in the real data, against the offerings and the enrollment file themselves, without the helpers of the site.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { lastName } from '../../site/js/lib/format.js'; import { lastSaid, lastSizes, personSaid, sizeIn, whoIn } from '../../site/js/lib/usual.js';
const J = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms, SIDES = ['fall', 'spring'];
const season = (o) => (o.t.endsWith('3') ? 'fall' : 'spring'), n = (o) => E[o.t]?.[o.crn]?.[0] ?? 0, first = (o) => o.req.includes('first'), terms = [...new Set(D.offerings.map((o) => o.t))].sort(), win = (s) => terms.filter((t) => season({ t }) === s).slice(-4), from = terms.slice(-4)[0];
const held = (o) => n(o) || (o.cap ?? 0), small = (o, g) => first(o) && held(o) > 0 && held(o) <= 22 && g.off.some((x) => first(x) && held(x) >= 40);
// the classes that a student choosing courses can compare
const all = (g) => [...(g.was ? D.group.get(g.was).off.filter((o) => o.t < g.off[0].t) : []), ...g.off]; // a divided course: with its classes from before
const kind = (g, s) => { const ran = all(g).filter((o) => season(o) === s && !o.none), open = ran.filter((o) => !/for federal clerks/i.test(o.title)), l = open.length ? open : ran, up = l.filter((o) => !first(o)), big = l.filter((o) => !small(o, g)); return up.length ? up : big.length ? big : l; };
const recent = (g, s) => { const l = kind(g, s), w = l.filter((o) => win(s).includes(o.t)); return w.length ? w : l.filter((o) => o.t === l.at(-1).t); }, here = (p) => D.offerings.some((o) => o.t >= from && o.prof.includes(p));
const each = (fn) => { useSizes(E); try { for (const g of D.groups) for (const s of SIDES) fn(g, s, whoIn(g, s, D), `${g.id}, ${s}`); } finally { useSizes(null); } };
const fits = (size, l, at) => { const at_ = l.filter((o) => o.t === size.t && n(o) > 0).map(n), ns = size.n.match(/\d+/g).map(Number); assert.ok(ns.every((x) => at_.includes(x)) && Math.min(...ns) === Math.min(...at_) && Math.max(...ns) === Math.max(...at_), `${at}: ${size.n} in ${size.t}, but ${at_}`); assert.ok(!l.some((o) => o.t > size.t && n(o) > 0), `${at}: a later class has a number`); assert.ok(size.when.endsWith(size.t.slice(0, 4)), at); };

test('every course: everyone who taught it in the last four falls or springs and still teaches here is named once, the newest first, and nobody else', () => {
  let seen = 0; each((g, s, w, at) => {
    const l = kind(g, s); if (!l.length) return assert.equal(w, null, at); const off = recent(g, s), want = new Set(off.flatMap((o) => o.prof).filter(here)), names = w.people.flatMap((p) => p.names); assert.deepEqual([...names].sort(), [...want].sort(), at);
    for (const p of w.people) { seen++; assert.equal(p.t, off.filter((o) => p.names.some((x) => o.prof.includes(x))).map((o) => o.t).sort().at(-1), at); } assert.deepEqual(w.people.map((p) => p.t), w.people.map((p) => p.t).sort().reverse(), at);
  }); assert.ok(seen > 600, String(seen));
});
test('every course: the number beside a name is from the latest class of their own, with its year, or says whose it is', () => {
  let own = 0, other = 0; each((g, s, w, at) => {
    for (const p of w?.people ?? []) { const his = (k) => kind(g, k).filter((o) => o.prof.some((x) => p.names.includes(x))), here_ = his(s).some((o) => n(o) > 0), there = his(s === 'fall' ? 'spring' : 'fall'), line = personSaid(p);
      if (here_ || there.some((o) => n(o) > 0)) { own++; fits(p.size, here_ ? his(s) : there, at); assert.equal(p.size.with, undefined, at); if (!here_) assert.match(p.size.when, /^(Fall|Spring) /, at); } else if (p.size) { other++; assert.ok(p.size.with, at); assert.match(line, / enrolled in (\w+ )?\d{4} with /, at); }
      assert.ok(line.startsWith(`${p.names.length > 2 ? lastName(p.names[0]) + ' and others' : p.names.map(lastName).join(' and ')} in ${p.t.slice(0, 4)}`), line); }
  }); assert.ok(own > 400 && other > 3, `${own}, ${other}`);
});
test('the sizes to filter and order by are the numbers beside those who taught it the last time', () => {
  each((g, s, w, at) => { const l = lastSizes(g, s, D); if (!w) return assert.deepEqual(l, [], at); const said = w.many || !w.people.length ? [w.size] : w.people.filter((p) => p.t === w.people[0].t).map((p) => p.size), ns = said.flatMap((x) => x?.n.match(/\d+/g).map(Number) ?? []); assert.ok(ns.every((x) => l.includes(x)), at); assert.equal(Math.max(0, ...l), Math.max(0, ...ns), at); assert.equal(l.length > 0, ns.length > 0, at); });
});
test('a professor hoped for in either semester has the number of their latest class in both, with its semester', () => {
  useSizes(E); for (const g of D.groups) for (const p of new Set(all(g).flatMap((o) => o.prof))) { const l = SIDES.flatMap((s) => kind(g, s)).filter((o) => o.prof.includes(p)), x = sizeIn(g, [p], 'either', D); if (!l.some((o) => n(o) > 0)) assert.equal(x, null, g.id + p); else { fits(x, l, g.id + p); assert.match(x.when, /^(Fall|Spring) \d{4}$/); } } useSizes(null);
});
test('the line on a card is a past class with its year, and never a promise', () => {
  each((g, s, w, at) => { const t = lastSaid(g, s, D); if (!t) return; assert.match(t, / in (\w+ )?20\d\d/, at); assert.doesNotMatch(t, /undefined|null|NaN|  |[Uu]sually|[Pp]robably|[Ll]ikely|[Pp]ossible/, at); });
});
