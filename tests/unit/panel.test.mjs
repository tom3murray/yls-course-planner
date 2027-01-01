// The class window and the record of a course: a number belongs to whoever stands beside it, and what one page says of a class no other page denies. Walked over the whole catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { personSaid, sizeSaid, whoIn } from '../../site/js/lib/usual.js';
import { limitOf } from '../../site/js/components/offer.js'; import { usualOf } from '../../site/js/components/coursepane.js'; import { curve } from '../../site/js/lib/honors.js'; import { lastSize, lastWords } from '../../site/js/lib/sizes.js'; import { asksFor, wayIn } from '../../site/js/lib/bids.js'; import { wayOf } from '../../site/js/lib/catches.js';
import { recordOf } from '../../site/js/lib/record.js'; import { workLine } from '../../site/js/components/details.js'; import { lawPage } from '../../site/js/lib/lawpages.js'; import { lastName } from '../../site/js/lib/format.js'; import { blank } from '../../site/js/lib/store.js';
const J = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms, texts = J(`desc-${D.next}.json`), now = D.byTerm.get(D.next), today = '2027-01-01';

test('a class size beside a professor is their own, or says whose it is', () => {
  useSizes(E); let borrowed = 0; try {
    for (const g of D.groups) for (const s of ['fall', 'spring']) for (const p of whoIn(g, s, D)?.people ?? []) {
      if (!p.size || recordOf(g, D).some((o) => o.prof.some((n) => p.names.includes(n)) && E[o.t]?.[o.crn]?.[0] > 0)) continue; borrowed++; // they never had a class with a number
      assert.match(personSaid(p), / with \S/, `${g.title}, ${s}`); assert.match(sizeSaid(p.size), / in (\w+ )?\d{4} with \S/);
    }
    for (const o of now) { // next semester: the number of the last time names the professor unless one of today's taught it
      const n = /^(\d+) enrolled.* in (\w+ \d{4})(.*)$/.exec(lastWords(o, D)); if (!n || / with /.test(n[3])) continue; const was = [...D.group.get(o.g).off, ...(D.group.get(D.group.get(o.g).was)?.off ?? [])].filter((x) => D.term.get(x.t).label === n[2] && E[x.t]?.[x.crn]?.[0] === +n[1]);
      assert.ok(was.some((x) => !x.prof.length || x.prof.some((p) => o.prof.includes(p))), `${o.title}: ${n[0]}`);
    }
  } finally { useSizes(null); } assert.ok(borrowed > 2, String(borrowed));
});
test('the limit on Honors reads the same in the list and on the course page', () => {
  useSizes(E); try { for (const o of now) { const row = curve(o, { last: lastSize(o, D) }).short; assert.equal(limitOf(o, D), row, o.title); const u = usualOf(D.group.get(o.g), D, true), mine = now.filter((x) => x.g === o.g); if (!u.mixed && mine.length === 1 && D.group.get(o.g).off.length === 1) assert.equal(u.honors, row, o.title); /* with earlier classes: honors.test.mjs */ if (u.seats) assert.ok(u.text.includes(`${u.seats} seats`), o.title); } } finally { useSizes(null); }
});
test('one way into a class: once bidding is over its window says so in the words of its row', () => {
  const state = blank(); for (const o of now) for (const day of [today, '2027-01-20']) { const html = texts[o.crn], w = wayOf(o, { D, state, html, today: day }), says = wayIn(o, { D, state, html, today: day }); assert.doesNotMatch(says, /Applications closed/, o.title); if (/^Bidding over/.test(w?.text)) assert.match(says, /^Bidding is over\. Ask /, o.title); if (w?.k === 'only') assert.match(says, /^Only if/, o.title); }
});
test('what a class asks applicants for stands in its description', () => {
  let n = 0; const words = (t) => t.toLowerCase().replace(/<[^>]+>|&nbsp;/g, ' ').replace(/c\.\s?v\.?/g, 'cv').replace(/résumé/g, 'resume').match(/[a-z0-9]+/g) ?? [];
  for (const o of now) { const a = asksFor(texts[o.crn]); if (!a) continue; n++; const has = new Set(words(texts[o.crn])); for (const x of words(a)) assert.ok(has.has(x) || has.has(x + 's') || ['a', 'and'].includes(x), `${o.title}: “${x}” in ${a}`); assert.ok(a.length < 170 && /CV|sum[eé]|statement|paragraph/i.test(a) && !/\b(their|your|by \d)\b/.test(a), `${o.title}: ${a}`); }
  assert.ok(n > 30, String(n)); assert.equal(asksFor('<p>In addition to ranking the clinic, students should submit their CV by 4:30 p.m. on the last day of the bidding period.</p>'), 'a CV'); assert.equal(asksFor('<p>Students write two papers.</p>'), ''); assert.equal(asksFor(undefined), '');
});
test('no exam or paper is never said as a promise, and a changed one is named', () => {
  const o = { ev: '', g: 'x', prof: ['A'] }; assert.equal(workLine(o, null, '<p>Students are to submit four reflection papers.</p>'), 'No exam or paper listed, but the description mentions papers'); assert.equal(workLine(o, null, '<p>Students read the speakers’ papers.</p>'), 'No exam or paper listed');
  assert.equal(workLine(o, { t: '202401', ev: 'Exam with Paper Option' }, ''), 'No exam or paper listed. In Spring 2024 it had an exam or a paper'); assert.match(workLine({ ev: 'Exam Required' }, { t: '202401', ev: 'Paper Required' }, null), /In Spring 2024 it had a paper$/);
});
test('a professor’s page at Yale is the one of that name, and is never guessed', () => {
  const all = D.profs.filter((p) => lawPage(p.name)); assert.ok(all.length > 150, String(all.length)); assert.equal(lawPage('Nobody Here'), ''); assert.equal(lawPage('constructor'), '');
  for (const { name } of all) { const at = lawPage(name), last = lastName(name).normalize('NFKD').replace(/[^a-zA-Z -]/g, '').toLowerCase().split(/[ -]/).at(-1); assert.match(at, /^https:\/\/law\.yale\.edu\/[a-z0-9-]+$/); assert.ok(at.includes(last), `${name}: ${at}`); }
});
