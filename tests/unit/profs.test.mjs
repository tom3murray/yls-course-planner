// What the list of professors says of each: every course once, a clinic as one line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js';
import { useSizes } from '../../site/js/lib/sizes.js';
import { makeSearch, SUBJECTS } from '../../site/js/lib/search.js';
import { lastWords } from '../../site/js/lib/sizes.js';
import { about, coursesOf, likelyLater, myProfs, ORDER, whoTeaches } from '../../site/js/views/profs.js';
import { teachesNext } from '../../site/js/views/prof.js';
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8')));
test('each professor has every course once, the latest first, and no half of a clinic by itself', () => {
  for (const p of D.profs) {
    const l = coursesOf(p, D); assert.ok(l.length, p.name); assert.equal(new Set(l.map((x) => x.title + x.part)).size, l.length, p.name);
    assert.equal(l.reduce((t, x) => (x.t > t ? x.t : t), ''), p.off.map((o) => o.t).sort().at(-1)); assert.ok(!l.some((x) => x.part === 1 && /fieldwork|seminar/i.test(x.title)), p.name);
  }
});
test('the size is that of their own latest class', () => {
  const p = D.profs.find((x) => x.name === 'Stephen Carter'), off = p.off.filter((o) => o.g === 'evidence' && o.t < D.next).sort((a, b) => a.t.localeCompare(b.t)); assert.ok(off.length > 1);
  useSizes(off.reduce((m, o, i) => ({ ...m, [o.t]: { [o.crn]: [50 + i, 150] } }), {}));
  try { const x = coursesOf(p, D).find((y) => y.ids.includes('evidence')); assert.equal(x.n, 50 + off.length - 1); assert.equal(x.at, off.at(-1).t); } finally { useSizes(null); }
});
test('who stands under "Teaching" on a subject teaches a class on it next semester, and nobody is lost or named twice', () => {
  const S = makeSearch(D); let n = 0;
  for (const s of SUBJECTS) {
    const topic = about(s, D, S), { now, near, before } = whoTeaches(topic, D), all = [...now, ...near, ...before]; assert.equal(new Set(all.map((x) => x.p.id)).size, all.length); n += now.length;
    for (const x of now) assert.ok(x.main.every((m) => m.now.some((i) => topic.ids.has(i))) && x.main[0].now.some((i) => topic.ids.has(i) && !topic.near.has(i)), `${s}: ${x.p.name}`);
    for (const x of near) assert.ok(x.main[0].t === D.next, `${s}: ${x.p.name}`);
    for (const x of before) assert.ok(x.main.every((m) => m.t < D.next) && !x.rest.some((m) => m.now.some((i) => topic.ids.has(i))), `${s}: ${x.p.name}`);
  }
  assert.ok(n > 20, String(n)); const every = whoTeaches(null, D); assert.equal(every.now.length + every.before.length, D.profs.length);
});
test('what is likely later in the list is what the page of the professor calls likely, for them', () => {
  let n = 0; const later = new Map(D.profs.map((p) => [p, likelyLater(p, D)]));
  for (const p of D.profs) for (const x of later.get(p)) { n++; const c = teachesNext(p, x.t, D).find((y) => y.title === x.title); assert.equal(c?.chance, 'Likely', `${p.name}: ${x.title}`); assert.ok(!c.first && !/One of several|Maybe/.test(c.who), `${p.name}: ${x.title}, ${c.who}`); if (/ or /.test(c.who)) assert.ok(x.or, `${p.name}: ${x.title}`); const twins = D.profs.filter((y) => y !== p && later.get(y).some((z) => z.id === x.id && z.t === x.t)).filter((y) => !D.group.get(x.id).off.some((o) => o.prof.includes(p.name) && o.prof.includes(y.name))); if (twins.length && !/^With /.test(c.who)) assert.ok(x.or, `${p.name} and ${twins[0].name}: one class, two rows, ${x.title}`); }
  assert.ok(n > 20, String(n));
});
test('a class they never taught has the size it had with someone else, and says whose, as on every other page', () => {
  const g = D.groups.find((x) => x.off.some((o) => o.t < D.next && o.prof.length === 1 && x.off.some((y) => y.t === D.next && y.en !== 'clinic' && y.prof.length === 1 && !x.off.some((z) => z.t < D.next && z.prof.includes(y.prof[0]))))); assert.ok(g, 'an example in the fixture');
  const was = g.off.filter((o) => o.t < D.next).at(-1), o = g.off.find((y) => y.t === D.next && !g.off.some((z) => z.t < D.next && z.prof.includes(y.prof[0]))); useSizes({ [was.t]: { [was.crn]: [33, 0] } });
  try { const x = coursesOf(D.profs.find((p) => p.name === o.prof[0]), D).find((y) => y.ids.includes(g.id)); assert.equal(x.n, 33); assert.equal(`33 enrolled${x.says}`, lastWords(o, D)); assert.match(x.says, / with /); } finally { useSizes(null); }
});
test('a class of unknown size stands last, whichever size comes first', () => {
  const x = (name, ...n) => ({ p: { name }, main: n.map((v) => ({ n: v })) }), l = [x('A A', 0), x('B B', 90, 5), x('C C', 20)], by = (k) => [...l].sort(ORDER[k]).map((y) => y.p.name[0]).join(''); assert.equal(by('big'), 'BCA'); assert.equal(by('small'), 'BCA'); assert.equal(by('name'), 'ABC');
});
test('my professors: of the schedule, then hoped for, then of classes taken, and no guess where the section is not known', () => {
  const o = D.offerings.find((x) => x.t === D.next && x.g === 'evidence'), past = D.offerings.filter((x) => x.t < D.next && x.prof.length === 1 && D.group.get(x.g).off.filter((y) => y.t === x.t).length === 1 && x.prof[0] !== o.prof[0]).at(-1), two = D.offerings.find((x) => x.t === past.t && x.g !== past.g && D.group.get(x.g).off.filter((y) => y.t === x.t).length > 1);
  const hope = D.profs.find((p) => ![o.prof[0], past.prof[0], ...(two?.prof ?? [])].includes(p.name)).name, state = { profile: { start: '202303', grad: '202801' }, interest: {}, prefs: {}, bids: {}, plan: { [past.t]: [{ g: past.g }, ...(two ? [{ g: two.g }] : [])], 202703: [{ g: 'antitrust', prof: hope }] }, sched: { [D.next]: { active: 0, list: [{ name: 'A', picks: [o.crn] }] } } };
  assert.deepEqual(myProfs(state, D).map((p) => p.name), [o.prof[0], hope, past.prof[0]]); assert.deepEqual(myProfs({ ...state, plan: {}, sched: {} }, D), []);
});
