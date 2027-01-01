// Every page names the same people for a course in a season, and the numbers beside them are those of their own classes. Checked on every course in the real data,
// against the offerings and the enrollment file themselves, without the helpers of the site.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import * as P from '../../site/js/lib/planops.js'; import { whoIn, sizeIn, sizeText } from '../../site/js/lib/usual.js'; import { lastName } from '../../site/js/lib/format.js';
import { whoTeaches, whoLine } from '../../site/js/components/addplan.js'; import { oftenWords } from '../../site/js/components/pick.js';
const J = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms;
const season = (o) => (o.t.endsWith('3') ? 'fall' : 'spring'), n = (o) => (o.t < D.next ? E[o.t]?.[o.crn]?.[0] ?? 0 : 0), first = (o) => o.req.includes('first'), nums = (t) => (t.replace(/(Fall|Spring) \d{4}|\d+ others/g, '').match(/\d+/g) ?? []).map(Number);
const small = (o, g) => first(o) && n(o) > 0 && n(o) <= 22 && g.off.some((x) => first(x) && n(x) >= 40);
const kind = (g, s) => { const ran = g.off.filter((o) => season(o) === s), open = ran.filter((o) => !/for federal clerks/i.test(o.title)), l = open.length ? open : ran, up = l.filter((o) => !first(o)), big = l.filter((o) => !small(o, g)); return up.length ? up : big.length ? big : l; };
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
      else if (x.size) { const o = s === 'fall' ? 'spring' : 'fall'; assert.match(x.size, new RegExp(` in (a ${o} class|${o} classes)$`), at); assert.equal(x.short, x.size, at); assert.deepEqual(nums(x.size), own(g, o, x.names), at); }
    }
    if (!w.people.length || w.varies) assert.deepEqual(nums(w.size), span(kind(g, s)), at);
    else if (/^[\d to]+ with other professors$/.test(w.size)) { assert.ok(w.people.every((x) => !x.size), at); assert.deepEqual(nums(w.size), span(kind(g, s)), at); }
    else if (w.people.some((x) => own(g, s, x.names).length)) { const l = w.people.flatMap((x) => own(g, s, x.names)); assert.deepEqual(nums(w.size.replace(/, or [\d to]+ with .*$/, '')), [...new Set([Math.min(...l), Math.max(...l)])], at); }
  });
  assert.ok(seen > 600, String(seen));
});
test('every course: a professor named beside a number taught a class of that size in that season', () => {
  let other = 0, apart = 0; each((g, s, w, at) => {
    if (!w) return; const l = kind(g, s).filter((o) => n(o) > 0), taught = (name) => l.filter((o) => o.prof.some((p) => name.startsWith(lastName(p))));
    const rest = /, or ([\d to]+) with (.*)$/.exec(w.size); // everyone who is not named first, and only they
    if (rest) { const theirs = l.filter((o) => !w.off.includes(o)); assert.deepEqual(nums(rest[1]), span(theirs), at); other++; if (rest[2] !== 'other professors') { const names = rest[2].split(' or '); assert.ok(names.every((x) => taught(x).some((o) => theirs.includes(o))), `${at}: ${w.size}`); assert.ok(theirs.every((o) => names.some((x) => taught(x).includes(o))), `${at}: ${w.size}`); } }
    const ends = w.varies && /^(\d+) with (.*), up to (\d+) with (.*)$/.exec(w.size);
    if (ends) { apart++; for (const [size, name] of [[ends[1], ends[2]], [ends[3], ends[4]]]) assert.ok(taught(name).some((o) => n(o) === +size), `${at}: ${w.size}`); }
  });
  assert.ok(other > 3 && apart > 3, `${other}, ${apart}`);
});
test('every course: plan card and sheet say the same names and numbers', () => {
  each((g, s, w, at) => {
    assert.deepEqual(whoTeaches(g, s, D), w, at); const card = whoLine(g, s, D); if (!w) { const before = D.groups.find((x) => x.id === g.was)?.off.some((o) => season(o) === s && o.t < g.off[0].t); if (before) assert.ok(card.every((x) => /^Offered/.test(x)), at); else assert.match(card[0], /class on record/); return; }
    const apart = w.people.flatMap((x) => nums(x.short)), two = w.people.length > 1;
    const split = two && (w.listed || (w.varies && !/up to|depending/.test(card[0]))); assert.deepEqual(nums(card[0]), split ? apart : nums(w.size), `${at}: ${card}`);
    if (split && !w.listed) assert.deepEqual([Math.min(...apart), Math.max(...apart)], span(kind(g, s)), at); // two names stand for the whole range only when they cover it
    for (const x of w.people) if (!/up to|depending/.test(card[0])) assert.ok(card[0].includes(lastName(x.names[0])), `${at}: ${card[0]}`);
    assert.equal(/^Last taught by/.test(card[0]), w.word === 'Last taught by', at); assert.equal(/^Usually/.test(card[0]), w.word === 'Usually', at); assert.equal(/^Probably/.test(card[0]), w.word === 'Probably', at);
  });
});
test('every course: how often the picker says it runs is what the record shows', () => {
  each((g, s, w, at) => {
    const t = oftenWords(g, D), all = D.terms.filter((x) => x.season === s).map((x) => x.code), was = D.group.get(g.was)?.off.filter((o) => o.t < g.off[0].t) ?? [], ran = all.filter((c) => [...was, ...g.off].some((o) => o.t === c)).length; if (/^(Once|Not since)/.test(t)) return assert.ok(ran < 2, `${at}: ${t}`);
    if (ran === all.length) assert.match(t, new RegExp(`every (fall and )?${s}`, 'i'), at); else assert.doesNotMatch(t, new RegExp(`every (fall and )?${s}\\b`, 'i'), `${at}: ${t}`);
    if (!ran) assert.ok(!t.toLowerCase().includes(s), `${at}: ${t}`); if (ran > 1) assert.ok(t.toLowerCase().includes(s), `${at}: ${t}`);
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
test('every course: a summary never hides a class of 20 more or 20 fewer, and a professor it names has taught, or will teach, in that season', () => {
  each((g, s, w, at) => {
    if (!w || w.kind === 'many') return; const all = span(kind(g, s)), said = nums(w.size), l = g.off.filter((o) => season(o) === s);
    for (const x of w.people) for (const p of x.names) assert.ok(l.some((o) => o.prof.includes(p)), `${at}: ${p}`);
    if (all.length) { assert.ok(said.length, at); assert.ok(Math.min(...said) - Math.min(...all) < 20 && Math.max(...all) - Math.max(...said) < 20, `${at}: ${w.size}, but ${all}`); }
    if (w.varies) { const by = new Map(); for (const o of kind(g, s)) if (n(o) > 0) by.set([...o.prof].sort().join(), [...(by.get([...o.prof].sort().join()) ?? []), n(o)]); const m = [...by.values()].map((v) => v.reduce((a, b) => a + b) / v.length); assert.ok(Math.max(...m) - Math.min(...m) >= 20, at); }
  });
});
test('how often it runs is said only for a semester it sometimes skips, as the record has it, and never beside a warning about the same', () => {
  const at3 = (s) => D.terms.filter((t) => t.season === s).map((t) => t.code); let seen = 0;
  each((g, s, w, at) => {
    const before = D.groups.find((x) => x.id === g.was)?.off.filter((o) => o.t < g.off[0].t) ?? [], ran = at3(s).filter((t) => [...before, ...g.off].some((o) => o.t === t)).length, of = at3(s).length, term = s === 'fall' ? '202703' : '202801';
    for (const when of [null, term]) {
      const said = whoLine(g, s, D, when).filter((x) => /^Offered/.test(x)), c = when ? P.conflict(g.id, when, null, D) ?? P.rareIn(g.id, when, D) : P.conflict(g.id, s, null, D);
      assert.deepEqual(said, c || !ran || ran === of ? [] : [`Offered ${ran} of the last ${of} ${s}s`], at); seen += said.length;
    }
  });
  assert.ok(seen > 100, String(seen));
});
test('the examples that testers found', () => {
  each((g, s, w) => {
    if (g.id === 'business-organizations' && s === 'spring') { assert.equal(w.size, '10 with Romano, up to 91 with Myers'); assert.deepEqual(whoLine(g, s, D, '202801'), ['10 with Romano, up to 91 with Myers']); }
    if (g.id === 'federal-courts' && s === 'fall') assert.deepEqual(whoLine(g, s, D), ['Probably Amar, 30 to 81, or 102 with Smith']);
    if (g.id === 'bankruptcy' && s === 'spring') assert.deepEqual(whoLine(g, s, D), ['Janger, 18, or Brunstad, 53.', 'Offered 2 of the last 4 springs']);
    if (g.id === 'corporate-taxation' && s === 'spring') assert.equal(w.size, '13 in a fall class');
  });
});
