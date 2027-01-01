// How often a course runs is said once (site/js/lib/regular.js): every list, row, window and message agrees with the record and with each other, for the whole catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { seasonOf } from '../../site/js/lib/format.js'; import { recordOf, regularWords, runsWords, withThis } from '../../site/js/lib/regular.js';
import { lines } from '../../site/js/components/pick.js'; import { fullName, halfOf } from '../../site/js/lib/planops.js'; import { historyOf } from '../../site/js/components/history.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url), 'utf8'))), at = (s) => D.terms.map((t) => t.code).filter((t) => seasonOf(t) === s).sort();
/** What a sentence claims of one semester, as the terms it can stand for: the record has to be one that fits. */
function claim(text, s) {
  const t = text.toLowerCase(), all = at(s), year = new RegExp(`\\b${s} ((?:\\d{4}(?:, | and (?=\\d))?)+)`).exec(t), n = new RegExp(`(\\d) of (?:the last )?${all.length} ${s}s`).exec(t);
  return new RegExp(`\\bevery (fall and )?${s}\\b(?! \\d)`).test(t) ? (r) => r.length === all.length : t.includes(`the last 2 ${s}s`) ? (r) => r.join() === all.slice(-2).join() : n ? (r) => r.length === +n[1] : year ? (r) => r.map((x) => x.slice(0, 4)).join() === year[1].match(/\d{4}/g).join() : (r) => !r.length;
}
const ran = (g, s) => [...new Set(recordOf(g, D).map((o) => o.t))].filter((t) => seasonOf(t) === s).sort(), fits = (text, g, where) => { for (const s of ['fall', 'spring']) assert.ok(claim(text, s)(ran(g, s)), `${where} ${g.title}: "${text}" but ${s} ${ran(g, s)}`); };

test('every course: the sentence and its short form name each semester it ran in, and no other', () => {
  for (const g of D.groups) { fits(regularWords(g, D), g, 'sentence'); fits(runsWords(g, D), g, 'short'); }
  const say = (id) => runsWords(D.group.get(id), D); assert.equal(say('financial-markets-and-corporate-law-clinic'), '3 of 4 falls, and Spring 2027'); assert.equal(say('federal-courts'), 'Every fall, and Spring 2027');
});
test('every row of Add a course says what Courses says of that course, whichever half of a clinic was searched for', () => {
  let n = 0; const shown = (v) => { const g = /\b(fieldwork|seminar)$/i.test(v.g.title) ? v.halves[0] : v.g, o = /fieldwork/i.test(g.title) && halfOf(g.id, D); return o || g; };
  const field = D.groups.filter((g) => /fieldwork/i.test(g.title)); // a search for "fieldwork" finds these alone
  for (const [l, keepAdvanced] of [[D.groups, false], [D.groups, true], [field, true], ...D.groups.map((g) => [[g], true])]) for (const v of lines(l, D, { keepAdvanced })) { n++; assert.equal(runsWords(v.hist, D), runsWords(shown(v), D), `${v.title} / ${fullName(shown(v), D)}`); }
  assert.ok(n > 1000, String(n));
});
test('a count beside the past terms of a class says that it holds the class itself', () => {
  const id = 'election-law', g = D.group.get(id), past = new Set(g.off.filter((o) => o.t < D.next).map((o) => o.t)).size; assert.equal(past, 2); assert.equal(withThis(g, D), 'Offered 3 of the last 4 springs, including this one');
  const s = seasonOf(D.next); for (const g of D.groups.filter((g) => g.off.some((o) => o.t === D.next))) { const t = withThis(g, D), count = new RegExp(`(of the last \\d|the last 2) ${s}s`).test(t); assert.equal(t.includes(`${s}s, including this one`), count, t); fits(t, g, 'class details'); }
});
test('a divided course: no column says Not offered of a semester that its record shows', () => {
  for (const g of D.groups.filter((g) => g.was)) for (const s of ['fall', 'spring']) assert.deepEqual(historyOf(g, D).filter((r) => r[s]?.off.length).map((r) => r[s].t), ran(g, s), g.title);
});
