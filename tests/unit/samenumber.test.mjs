// One course, one semester: the same names, numbers, count and word on every page. Checked over the whole catalog, on the texts the pages print. The pages themselves: tests/e2e/scenarios/record.mjs.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes, lastSize } from '../../site/js/lib/sizes.js'; import { curve } from '../../site/js/lib/honors.js'; import { lastSaid, sizeIn, sizeSaid } from '../../site/js/lib/usual.js';
import { cardLine, whoThen } from '../../site/js/components/addplan.js'; import { sizeText } from '../../site/js/components/offer.js'; import { taughtIn } from '../../site/js/views/prof.js'; import { lines } from '../../site/js/components/pick.js';
import { conflict, fullName, halfOf, unsureIn } from '../../site/js/lib/planops.js'; import { counted, lately, ranWords, runsWords } from '../../site/js/lib/record.js'; import { nextTermCode, seasonOf } from '../../site/js/lib/format.js';
const J = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms, [A, B] = [nextTermCode(D.next), nextTermCode(nextTermCode(D.next))], LATER = Object.fromEntries([A, B].map((t) => [seasonOf(t), t]));
const plain = (x) => (Array.isArray(x) ? x.map(plain).join('') : String(x)), card = (e, t) => plain(cardLine(e, t, D, { bare: true, first: (x) => x })), copy = (e, t) => plain(cardLine(e, t, D, { bare: true })), nums = (t) => (String(t).match(/\d+/g) ?? []).map(Number); // on the narrow card of My plan (and on paper), and in a shared plan

test('a later fall or spring: plan card, shared plan, the message after a move and the page of the professor give one size for one person', () => {
  useSizes(E); let named = 0; try {
    for (const g of D.groups) for (const [s, t] of Object.entries(LATER)) {
      const at = `${g.id}, ${s}`, want = lastSaid(g, s, D); for (const x of [card({ g: g.id }, t), copy({ g: g.id }, t)]) assert.ok(x.startsWith(want), at); if (want && !g.yl && lately(g.record[s])) assert.equal(whoThen(g, t, D, ''), ` ${counted(g.record[s])}. ${want}.`, at);
      for (const prof of new Set(g.off.flatMap((o) => o.prof))) { const own = sizeSaid(sizeIn(g, [prof], s, D)), hope = { g: g.id, prof }; for (const x of [card(hope, t), copy(hope, t)]) assert.ok(x.startsWith(`Hoping for ${prof}${own && `, ${own}`}`), `${at}, ${prof}: ${x}`);
        const x = taughtIn(D.profs.find((y) => y.name === prof), s, D).find((y) => y.g === g.id); if (x && !/fieldwork/i.test(g.id)) { assert.equal(sizeSaid(x.size), own, `${at}, page of ${prof}`); named++; } }
    }
  } finally { useSizes(null); } assert.ok(named > 300, String(named));
});
test('next semester: plan card, shared plan, schedule and class details give the number of the last time', () => {
  useSizes(E); let seen = 0; try {
    for (const o of D.byTerm.get(D.next)) {
      const last = lastSize(o, D), e = { g: o.g, crn: o.crn }, c = card(e, D.next).replace(/(Fall|Spring) \d{4}|\d+ (others?|seats?)/g, ''); if (!last) { assert.deepEqual(nums(c), [], o.title); continue; } seen++;
      for (const [k, t] of Object.entries({ card: c, copy: copy(e, D.next).replace(/\d+ others?/g, ''), row: sizeText(o, D), details: curve(o, { last }).text.split(/[.(]/)[0] })) assert.equal(nums(t)[0], last.n, `${o.title}, ${k}: ${t}`);
    }
  } finally { useSizes(null); } assert.ok(seen > 100, String(seen));
});
test('every course: the list, the picker, the class window, a warning and the card of a plan give the same counts of the same terms', () => {
  let warned = 0, soft = 0; for (const g of D.groups) { const list = runsWords(g, D), sentence = ranWords(g, D); for (const [s, t] of Object.entries(LATER)) {
    const r = g.record[s], at = `${g.id}, ${s}: ${list} / ${sentence}`; if (!r.ran) { assert.ok(!new RegExp(`\\d (of|${s}s)[^,]* ${s}`).test(sentence), at); continue; } const c = new RegExp(`\\(${r.ran} of (${r.of} (since first listed here|under this name)|the last ${r.of}( on record)?)\\)`);
    if (r.level !== 'new') { assert.match(list, c, at); assert.ok(sentence.includes(`${r.ran} of the last ${r.of} ${s}s`) || sentence.includes(`${r.ran} of the ${r.of} ${s}s ${r.named ? 'under' : 'since'}`) || (r.ran === r.of && / (both|all \d) \w+ (since first listed here|under this name)/.test(sentence)), at); }
    if (g.yl) continue; const w = conflict(g.id, t, null, D), u = unsureIn(g.id, t, D); if (r.level === 'past') { warned++; assert.ok(w.long.startsWith(counted(r)), at); } else assert.ok(w?.level !== 'season', at); if (['some', 'new'].includes(r.level)) { soft++; assert.equal(u.short, counted(r), at); } else assert.equal(u, null, at); } }
  assert.ok(warned > 100 && soft > 20, `${warned}, ${soft}`);
});
test('every row of Add a course says what Courses says of that course, whichever half of a clinic was searched for', () => {
  let n = 0; const shown = (v) => { const g = /\b(fieldwork|seminar)$/i.test(v.g.title) ? v.halves[0] : v.g, o = /fieldwork/i.test(g.title) && halfOf(g.id, D); return o || g; }, field = D.groups.filter((g) => /fieldwork/i.test(g.title)); // a search for "fieldwork" finds these alone
  for (const [l, keepAdvanced] of [[D.groups, false], [D.groups, true], [field, true], ...D.groups.map((g) => [[g], true])]) for (const v of lines(l, D, { keepAdvanced })) { n++; assert.equal(runsWords(v.hist, D), runsWords(shown(v), D), `${v.title} / ${fullName(shown(v), D)}`); } assert.ok(n > 1000, String(n));
});
test('a count beside the past terms of a class says that it holds the class itself', () => {
  if (D.next === '202701') assert.equal(ranWords(D.group.get('election-law'), D, true), 'Ran 3 of the last 4 springs, including this one'); const s = seasonOf(D.next); for (const g of D.groups.filter((x) => x.off.some((o) => o.t === D.next) && x.record[s].level !== 'new')) assert.match(ranWords(g, D, true), new RegExp(`${s}s[^,]*, including this one`), g.id);
});
test('no page has a word of chance about when a course is offered: the site states what happened', () => {
  // what may keep such a word, because it is not about offerings: the limit on Honors, which goes by the size of a class, and black letter, which is our own sorting
  const FINE = [/LIKELY/g, /Probably at most 40%/g, /\^Probably/g, /\^\(Probably \)\?/g, /by our estimate\./g, /\(our estimate\)/g, /\bestimate\b(?=[:,?]| =| \+|\)|\b\?\?)/g, /Estimates are the site’s own/g], root = new URL('../../site/js/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js')); assert.ok(files.length > 60);
  for (const f of files) for (const [i, line] of readFileSync(new URL(f, root), 'utf8').split('\n').entries()) { let t = line.replace(/(^|\s)\/\/ .*$/, ' ').replace(/\/\*.*?\*\//g, ' '); if (/^\s*(\*|\/\*\*)/.test(line)) continue; for (const x of FINE) t = t.replace(x, ''); assert.doesNotMatch(t, /\b([Ll]ikely|[Uu]nlikely|[Pp]robabl[ey]|[Ee]stimates?|[Ff]orecast|[Mm]ay skip|[Nn]ot expected|Possible)\b/, `${f}:${i + 1}`); }
});
