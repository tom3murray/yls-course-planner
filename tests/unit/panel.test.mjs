// The class window and the record of a course: a number belongs to whoever stands beside it, and what one page says of a class no other page denies. Walked over the whole catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { sizeBrief, whoIn } from '../../site/js/lib/usual.js'; import { cardLine, whoLine } from '../../site/js/components/addplan.js'; import { laterWords } from '../../site/js/views/course.js';
import { teachesNext } from '../../site/js/views/prof.js'; import { limitOf } from '../../site/js/components/offer.js'; import { usualOf } from '../../site/js/components/coursepane.js'; import { curve } from '../../site/js/lib/honors.js'; import { lastSize, lastWords } from '../../site/js/lib/sizes.js'; import { asksFor, wayIn } from '../../site/js/lib/bids.js'; import { wayOf } from '../../site/js/lib/catches.js'; import { missed, recordOf, regularWords, someYears } from '../../site/js/lib/regular.js';
import { workLine } from '../../site/js/components/details.js'; import { lawPage } from '../../site/js/lib/lawpages.js'; import { lastName, seasonOf } from '../../site/js/lib/format.js'; import { blank } from '../../site/js/lib/store.js';
const J = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms, texts = J(`desc-${D.next}.json`), now = D.byTerm.get(D.next), today = '2027-01-01';
const late = (y) => `${+D.next.slice(0, 4) + (D.next.endsWith('01') ? y : y + 1)}`, LATER = { fall: `${late(0)}03`, spring: `${late(1)}01` };

test('a class size beside a professor is their own, or says whose it is', () => {
  useSizes(E); let borrowed = 0; try {
    for (const g of D.groups) for (const [s, t] of Object.entries(LATER)) for (const later of [false, t]) {
      const w = whoIn(g, s, D, later); if (!w?.people.length || w.people.some((x) => x.size) || !/\d/.test(w.short)) continue;
      const at = `${g.title}, ${s}`, page = laterWords(g, t, D), texts = later ? [w.size, sizeBrief(w.short), cardLine({ g: g.id }, t, D), whoLine(g, s, D, t)[0], page.size] : [w.size, sizeBrief(w.short), cardLine({ g: g.id, season: s }, 'room', D)]; borrowed++;
      for (const x of texts) if (/\d/.test(String(x))) assert.match(String(x), / with \S/, `${at}: ${x}`);
      if (later) for (const n of w.people.flatMap((x) => x.names)) { const x = teachesNext(D.profs.find((p) => p.name === n), t, D).find((y) => y.g === g.id); if (/\d/.test(x?.size ?? '')) assert.match(x.size, / with \S/, `${at}, page of ${n}`); }
    }
    for (const o of now) { // next semester: the number of the last time names the professor unless one of today's taught it
      const n = /^(\d+) enrolled.* in (\w+ \d{4})(.*)$/.exec(lastWords(o, D)); if (!n || / with /.test(n[3])) continue; const was = [...D.group.get(o.g).off, ...(D.group.get(D.group.get(o.g).was)?.off ?? [])].filter((x) => D.term.get(x.t).label === n[2] && E[x.t]?.[x.crn]?.[0] === +n[1]);
      assert.ok(was.some((x) => !x.prof.length || x.prof.some((p) => o.prof.includes(p))), `${o.title}: ${n[0]}`);
    }
  } finally { useSizes(null); } assert.ok(borrowed > 2, String(borrowed));
  assert.equal(sizeBrief('3 with Klee'), '3 with Klee'); assert.equal(sizeBrief('10 to 26 with Romano, 73 with Sanga, or 91 with Myers'), '10 to 73'); assert.equal(sizeBrief('38 to 55 with other professors'), '38 to 55 with others');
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
test('a course that was left out of the latest year says so wherever it is called likely', () => {
  let n = 0; for (const g of D.groups) for (const s of ['fall', 'spring']) {
    const of = D.terms.filter((t) => t.season === s).map((t) => t.code), ran = new Set(recordOf(g, D).map((o) => o.t)); if (!ran.size) continue; const gone = !ran.has(of.at(-1)), text = someYears(g, s, D);
    if (gone && of.some((t) => ran.has(t))) { n++; assert.ok(/: \d{4}/.test(text) ? !text.includes(of.at(-1).slice(0, 4)) : text.endsWith(`, not in ${s === 'fall' ? 'Fall' : 'Spring'} ${of.at(-1).slice(0, 4)}`), `${g.title}: ${text}`); } else assert.doesNotMatch(text, /not in/, g.title);
    assert.equal(/not this school year/.test(regularWords(g, D)), missed(g, D) && / (of the last|every|the last) /.test(regularWords(g, D)), g.title);
  } assert.ok(n > 50, String(n));
});
test('no exam or paper is never said as a promise, and a changed one is named', () => {
  const o = { ev: '', g: 'x', prof: ['A'] }; assert.equal(workLine(o, null, '<p>Students are to submit four reflection papers.</p>'), 'No exam or paper listed, but the description mentions papers'); assert.equal(workLine(o, null, '<p>Students read the speakers’ papers.</p>'), 'No exam or paper listed');
  assert.equal(workLine(o, { t: '202401', ev: 'Exam with Paper Option' }, ''), 'No exam or paper listed. In Spring 2024 it had an exam or a paper'); assert.match(workLine({ ev: 'Exam Required' }, { t: '202401', ev: 'Paper Required' }, null), /In Spring 2024 it had a paper$/);
});
test('a professor’s page at Yale is the one of that name, and is never guessed', () => {
  const all = D.profs.filter((p) => lawPage(p.name)); assert.ok(all.length > 150, String(all.length)); assert.equal(lawPage('Nobody Here'), ''); assert.equal(lawPage('constructor'), '');
  for (const { name } of all) { const at = lawPage(name), last = lastName(name).normalize('NFKD').replace(/[^a-zA-Z -]/g, '').toLowerCase().split(/[ -]/).at(-1); assert.match(at, /^https:\/\/law\.yale\.edu\/[a-z0-9-]+$/); assert.ok(at.includes(last), `${name}: ${at}`); }
});
