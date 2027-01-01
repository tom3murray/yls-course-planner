// Every page names the same people for a course in a season, and the numbers beside them are those of their own classes. Checked on every course in the real data,
// against the offerings and the enrollment file themselves, without the helpers of the site.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { whoIn, sizeIn, sizeText } from '../../site/js/lib/usual.js'; import { lastName } from '../../site/js/lib/format.js';
import { whoTeaches, whoLine } from '../../site/js/components/addplan.js'; import { bySemester } from '../../site/js/components/pick.js';
const J = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms;
const season = (o) => (o.t.endsWith('3') ? 'fall' : 'spring'), n = (o) => (o.t < D.next ? E[o.t]?.[o.crn]?.[0] ?? 0 : 0), first = (o) => o.req.includes('first'), nums = (t) => (t.replace(/(Fall|Spring) \d{4}|\d+ others/g, '').match(/\d+/g) ?? []).map(Number);
const small = (o, g) => first(o) && n(o) > 0 && n(o) <= 22 && g.off.some((x) => first(x) && n(x) >= 40);
const kind = (g, s) => { const l = g.off.filter((o) => season(o) === s), up = l.filter((o) => !first(o)), big = l.filter((o) => !small(o, g)); return up.length ? up : big.length ? big : l; };
const span = (l) => { const ns = l.map(n).filter((x) => x > 0); return ns.length ? [...new Set([Math.min(...ns), Math.max(...ns)])] : []; };
// What a person or team should have beside them: classes of this semester they all taught, else any of them did.
const own = (g, s, names) => { const l = kind(g, s), all = span(l.filter((o) => names.every((x) => o.prof.includes(x)))); return all.length ? all : span(l.filter((o) => o.prof.some((x) => names.includes(x)))); };
const each = (fn) => { useSizes(E); try { for (const g of D.groups) for (const s of ['fall', 'spring']) fn(g, s, whoIn(g, s, D), `${g.id}, ${s}`); } finally { useSizes(null); } };

test('every course: the number beside a name is from that person\'s own classes in that season and of that kind, or says that it is not', () => {
  let seen = 0; each((g, s, w, at) => {
    if (!w) return assert.ok(!g.off.some((o) => season(o) === s), at);
    for (const x of w.people) {
      const mine = own(g, s, x.names); assert.ok(x.names.every((p) => g.off.some((o) => o.prof.includes(p))), at); seen++;
      if (mine.length) assert.deepEqual([nums(x.size), nums(x.short)], [mine, mine], `${at}: ${x.text}, ${x.size}`);
      else if (x.size) { const o = s === 'fall' ? 'spring' : 'fall'; assert.match(x.size, new RegExp(`in ${o}`, 'i'), at); assert.match(x.short, new RegExp(`in ${o}`, 'i'), at); assert.deepEqual(nums(x.size), own(g, o, x.names), at); }
    }
    if (!w.people.length) assert.deepEqual(nums(w.size), span(kind(g, s)), at);
    else if (/with others/.test(w.size)) { assert.ok(w.people.every((x) => !x.size), at); assert.deepEqual(nums(w.size), span(kind(g, s)), at); }
    else if (w.people.some((x) => own(g, s, x.names).length)) { const l = w.people.flatMap((x) => own(g, s, x.names)); assert.deepEqual(nums(w.size), [...new Set([Math.min(...l), Math.max(...l)])], at); }
  });
  assert.ok(seen > 600, String(seen));
});
test('every course: plan card, sheet and requirement picker say the same names and numbers', () => {
  each((g, s, w, at) => {
    assert.deepEqual(whoTeaches(g, s, D), w, at); const card = whoLine(g, s, D), pick = bySemester(g, D).find((x) => x.toLowerCase().startsWith(s)); if (!w) { const before = D.groups.find((x) => x.id === g.was)?.off.some((o) => season(o) === s && o.t < g.off[0].t); if (before) assert.deepEqual(card, [], at); else assert.match(card[0], /class on record/); assert.equal(pick, undefined, at); return; }
    const apart = w.people.length > 1 ? w.people.flatMap((x) => nums(x.short)) : nums(w.size); assert.deepEqual(nums(pick), w.kind === 'listed' ? apart : nums(w.size), `${at}: ${pick}`); assert.deepEqual(nums(card[0]), apart, `${at}: ${card}`);
    for (const x of w.people) for (const t of [card[0], pick]) assert.ok(t.includes(lastName(x.names[0])), `${at}: ${t}`);
    assert.equal(/last with/i.test(pick), w.word === 'Last with', at); assert.equal(/last with/i.test(card[0]), w.word === 'Last with', at);
  });
});
test('every course: Probably only where we expect the course and the person still teaches here; one team is never "varies"', () => {
  const late = D.terms.map((t) => t.code).sort().slice(-2);
  each((g, s, w, at) => {
    if (!w) return; const l = kind(g, s), teams = new Set(l.filter((o) => o.prof.length).map((o) => [...o.prof].sort().join()));
    if (w.word === 'Probably') { assert.ok(g.fc[s] >= 0.25, at); assert.ok(w.people[0].names.some((p) => D.profs.find((x) => x.name === p).off.some((o) => late.includes(o.t))), at); }
    if (w.kind === 'listed') assert.ok(w.people.every((x) => l.some((o) => o.t === D.next && x.names.every((p) => o.prof.includes(p)))), at);
    if (teams.size === 1 && !w.listed) { assert.equal(w.people.length, 1, at); assert.equal([...w.people[0].names].sort().join(), [...teams][0], `${at}: a co-teacher is missing`); }
  });
});
test('a professor hoped for in either semester has the range of both, and empty classes are explained where they are shown', () => {
  useSizes(E); for (const g of D.groups) {
    for (const p of new Set(g.off.flatMap((o) => o.prof))) assert.deepEqual(nums(sizeIn(g, [p], 'either', D).size), span(['fall', 'spring'].flatMap((s) => kind(g, s)).filter((o) => o.prof.includes(p))), g.id + p);
    if (g.off.some((o) => o.t < D.next && E[o.t]?.[o.crn]?.[0] === 0)) assert.match(sizeText(g, D), /no students|No students/, g.id);
  }
  useSizes(null);
});
