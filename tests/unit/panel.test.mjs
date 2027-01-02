// The class window and the record of a course: a number belongs to whoever stands beside it, and what one page says of a class no other page denies. Walked over the whole catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { personSaid, sizeSaid, whoIn } from '../../site/js/lib/usual.js';
import { limitOf } from '../../site/js/components/offer.js'; import { usualOf, wayFact } from '../../site/js/components/coursepane.js'; import { curve } from '../../site/js/lib/honors.js'; import { lastSize, lastWords } from '../../site/js/lib/sizes.js'; import { wayIn } from '../../site/js/lib/bids.js'; import { quoteOf, SEND } from '../../site/js/lib/says.js'; import { clinicSays, yearCatch } from '../../site/js/lib/clinics.js'; import { entryWord } from '../../site/js/lib/catches.js'; import { wayOf } from '../../site/js/lib/catches.js';
import { recordOf } from '../../site/js/lib/record.js'; import { workLine } from '../../site/js/components/details.js'; import { lawPage } from '../../site/js/lib/lawpages.js'; import { lastName } from '../../site/js/lib/format.js'; import { blank } from '../../site/js/lib/store.js';
const J = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms, texts = J(`desc-${D.next}.json`), now = D.byTerm.get(D.next), today = '2027-01-01';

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
test('what applicants are to send is said in a sentence of the catalog, cut at a word, and never in ours', () => {
  const plain = (t) => t.replace(/<[^>]+>|&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/[“”]/g, '"'); let n = 0;
  for (const o of now) { const q = quoteOf(texts[o.crn], SEND); if (!q) continue; n++; const core = q.slice(1, -1).replace(/^… | …$/g, ''), all = plain(texts[o.crn]), at = all.indexOf(core); assert.ok(at >= 0, `${o.title}: ${q}`); assert.ok(q.length < 185 && !/\w/.test(all[at + core.length] ?? '') , q); }
  assert.ok(n > 30, String(n));
  assert.equal(quoteOf('<p>In addition to listing this clinic, students should submit at least one “hefty” paragraph (but no more than half a page).</p>', SEND), '“In addition to listing this clinic, students should submit at least one "hefty" paragraph (but no more than half a page).”');
  assert.equal(quoteOf('Students must submit by 4:30 p.m. on the last day: (1) a CV; and (2) a transcript. Then wait.', SEND), '“Students must submit by 4:30 p.m. on the last day: (1) a CV; and (2) a transcript.”');
  for (const s of ['Students write two papers.', 'Class sessions will include an overview of the standards and their application.', '', undefined]) assert.equal(quoteOf(s, SEND), '');
});
test('a first-term class is assigned and open to nobody, and the word for open classes does not say that anyone may take them', () => {
  assert.equal(wayFact({ en: 'open', req: ['first'] }), 'assigned by the school'); assert.equal(wayFact({ en: 'open', req: [] }), 'open enrollment'); assert.equal(wayFact({ en: 'permission', req: [] }), '');
});
test('when Yale says everything in other words, the site is silent or says that it found nothing, and never the opposite', () => {
  const said = 'This course is about courts. Persons in their initial twelvemonth are turned away, and work falls on many evenings.';
  for (const o of now) { const all = [workLine(o, null, said, true), clinicSays(o, said, { profile: { start: '202603' } }), entryWord(o), wayIn({ ...o }, { D, state: blank(), html: said, today: '2026-12-01' }), yearCatch({ ...o }, said, { profile: { start: '202603' } })?.text].join(' '); assert.doesNotMatch(all, /anyone|no prerequisite|not required|no application|Not posted:/i, `${o.title}: ${all}`); }
  for (const s of ['Not open to first-year students.', 'For upper-level students.']) assert.doesNotMatch(clinicSays({ en: 'clinic', title: 'X Clinic', t: '202701' }, s, { profile: { start: '202603' } }), /First-year/, s);
});
test('no exam or paper is never said as a promise, and a changed one is named', () => {
  const o = { ev: '', g: 'x', prof: ['A'] }; assert.equal(workLine(o, null, '<p>Students are to submit four reflection papers.</p>'), 'No exam or paper listed, but the description mentions papers'); assert.equal(workLine(o, null, '<p>Students read the speakers’ papers.</p>'), 'No exam or paper listed');
  assert.equal(workLine(o, { t: '202401', ev: 'Exam with Paper Option' }, ''), 'No exam or paper listed. In Spring 2024 it had an exam or a paper'); assert.match(workLine({ ev: 'Exam Required' }, { t: '202401', ev: 'Paper Required' }, null), /In Spring 2024 it had a paper$/);
});
test('a professor’s page at Yale is the one of that name, and is never guessed', () => {
  const all = D.profs.filter((p) => lawPage(p.name)); assert.ok(all.length > 150, String(all.length)); assert.equal(lawPage('Nobody Here'), ''); assert.equal(lawPage('constructor'), '');
  for (const { name } of all) { const at = lawPage(name), last = lastName(name).normalize('NFKD').replace(/[^a-zA-Z -]/g, '').toLowerCase().split(/[ -]/).at(-1); assert.match(at, /^https:\/\/law\.yale\.edu\/[a-z0-9-]+$/); assert.ok(at.includes(last), `${name}: ${at}`); }
});
