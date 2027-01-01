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
    const latest = kind(g, s).filter((o) => n(o) > 0), now = latest.filter((o) => o.t === latest.at(-1).t), said = nums(w.size); if (w.kind !== 'many') assert.ok(now.every((o) => n(o) >= Math.min(...said) && n(o) <= Math.max(...said)), `${at}: the latest class is left out of ${w.size}`);
    if (!w.people.length) assert.deepEqual(nums(w.size), span(kind(g, s)), at);
    else if (w.each) assert.equal(w.size.replace(/, or [\d to]+ with .*$/, ''), w.people.filter((x) => x.short).map((x) => `${own(g, s, x.names).join(' to ') || x.short} with ${x.names.length > 2 ? lastName(x.names[0]) + ' and others' : x.names.map(lastName).join(' and ')}`).join(', '), at);
    else if (w.people.every((x) => !x.size) && nums(w.size).length) { const who = / with (.+)$/.exec(w.size)?.[1]; assert.ok(who, `${at}: whose is ${w.size}?`); if (who !== 'other professors') for (const x of who.split(/ or | and (?!others)/)) assert.ok(kind(g, s).some((o) => o.prof.some((p) => lastName(p) === x.replace(/ and others$/, ''))), `${at}: ${w.size}`); assert.deepEqual(nums(w.size), span(kind(g, s)), at); }
    else if (w.people.some((x) => own(g, s, x.names).length)) { const l = w.people.flatMap((x) => own(g, s, x.names)); assert.deepEqual(nums(w.size.replace(/, or [\d to]+ with .*$/, '')), [...new Set([Math.min(...l), Math.max(...l)])], at); }
  });
  assert.ok(seen > 600, String(seen));
});
test('every course: a professor named beside a number taught a class of that size in that season', () => {
  let other = 0, apart = 0; each((g, s, w, at) => {
    if (!w) return; const l = kind(g, s).filter((o) => n(o) > 0), taught = (name) => l.filter((o) => o.prof.some((p) => name.startsWith(lastName(p))));
    const rest = /, or ([\d to]+) with (.*)$/.exec(w.size); // everyone who is not named first, and only they
    if (rest) { const theirs = l.filter((o) => !w.off.includes(o)); assert.deepEqual(nums(rest[1]), span(theirs), at); other++; if (rest[2] !== 'other professors') { const names = rest[2].split(' or '); assert.ok(names.every((x) => taught(x).some((o) => theirs.includes(o))), `${at}: ${w.size}`); assert.ok(theirs.every((o) => names.some((x) => taught(x).includes(o))), `${at}: ${w.size}`); } }
    if (w.each) { apart++; for (const [, size, name] of w.size.replace(/, or [\d to]+ with .*$/, '').matchAll(/([\d to]+) with ([^,]+)/g)) for (const k of nums(size)) assert.ok(taught(name).some((o) => n(o) === k), `${at}: ${w.size}`); }
  });
  assert.ok(other > 3 && apart > 3, `${other}, ${apart}`);
});
test('every course: plan card and sheet say the same names and numbers', () => {
  each((g, s, w, at) => {
    assert.deepEqual(whoTeaches(g, s, D), w, at); const card = whoLine(g, s, D); if (!w) { const before = D.groups.find((x) => x.id === g.was)?.off.some((o) => season(o) === s && o.t < g.off[0].t); if (before) assert.ok(card.every((x) => /^(Offered|Every other)/.test(x)), at); else assert.match(card[0], /class on record/); return; }
    const apart = w.people.flatMap((x) => nums(x.short)), two = w.people.length > 1;
    assert.deepEqual(nums(card[0]), two && w.listed ? apart : nums(w.size), `${at}: ${card}`);
    if (two && w.each) for (const x of w.people) if (nums(x.short).length) assert.ok(card[0].includes(`${lastName(x.names.at(x.names.length > 2 ? 0 : -1))}${x.names.length > 2 ? ' and others' : ''}, ${x.short}`), `${at}: ${card[0]}`); // each name with its own numbers
    for (const x of w.people) assert.ok(card[0].includes(lastName(x.names[0])), `${at}: ${card[0]}`);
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
test('every course: Probably only where we expect the course and the person still teaches here; one team is always whole', () => {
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
    if (w.people.length > 1 && w.kind !== 'many' && !w.each) assert.equal(new Set(w.people.map((x) => x.short)).size, 1, at); // one number for several names only when it is the number of each
  });
});
test('how often it runs is said only for a semester it sometimes skips, as the record has it, and never beside a warning about the same', () => {
  const words = (s, l, of) => { const y = l.map((t) => t.slice(0, 4)), alt = l.length === 2 && of.every((t, i) => !i || l.includes(t) !== l.includes(of[i - 1])); return alt ? `Every other ${s} so far: ${y.join(' and ')}` : l.length < 3 ? `Offered ${l.length} of the last ${of.length} ${s}s: ${y.join(' and ')}` : `Offered ${l.length} of the last ${of.length} ${s}s${l.at(-1) === of.at(-1) ? '' : `, not in ${s === 'fall' ? 'Fall' : 'Spring'} ${of.at(-1).slice(0, 4)}`}`; };
  const at3 = (s) => D.terms.filter((t) => t.season === s).map((t) => t.code); let seen = 0;
  each((g, s, w, at) => {
    const before = D.groups.find((x) => x.id === g.was)?.off.filter((o) => o.t < g.off[0].t) ?? [], on = at3(s).filter((t) => [...before, ...g.off].some((o) => o.t === t)), ran = on.length, of = at3(s).length, term = s === 'fall' ? '202703' : '202801';
    for (const when of [null, term]) {
      const said = whoLine(g, s, D, when).filter((x) => /^(Offered|Every other)/.test(x)), c = when ? P.conflict(g.id, when, null, D) ?? P.rareIn(g.id, when, D) : P.conflict(g.id, s, null, D);
      assert.deepEqual(said, c || !ran || ran === of ? [] : [words(s, on, at3(s))], at); seen += said.length;
    }
  });
  assert.ok(seen > 100, String(seen));
});
test('the examples that testers found', () => {
  each((g, s, w) => {
    if (g.id === 'business-organizations' && s === 'spring') { assert.equal(w.size, '10 to 26 with Romano, 73 with Sanga, or 59 to 91 with Morley or Myers'); assert.deepEqual(whoLine(g, s, D, '202801'), ['Romano, 10 to 26, or Sanga, 73, or 59 to 91 with Morley or Myers']); }
    if (g.id === 'federal-courts' && s === 'fall') assert.deepEqual(whoLine(g, s, D), ['Probably Amar, 30 to 81, or 102 with Smith']);
    if (g.id === 'bankruptcy' && s === 'spring') assert.deepEqual(whoLine(g, s, D), ['Janger, 18, or Brunstad, 53.', 'Offered 2 of the last 4 springs: 2025 and 2026']);
    if (g.id === 'american-legal-history' && s === 'spring') { assert.deepEqual(whoLine(g, s, D, '202801'), ['Probably Witt and James, 33']); assert.equal(P.conflict(g.id, '202801', null, D).short, 'May skip Spring 2028: ran in spring 2025 and 2027'); const t = '202901'; assert.deepEqual(whoLine(g, s, D, t), ['Probably Witt and James, 33.', 'Every other spring so far: 2025 and 2027']); const c = P.unsureIn(g.id, t, D); assert.deepEqual([c.rare, c.short], [false, 'Every other spring so far: 2025 and 2027']); }
    if (g.id === 'corporate-taxation' && s === 'spring') assert.equal(w.size, '13 in a fall class');
  });
});
