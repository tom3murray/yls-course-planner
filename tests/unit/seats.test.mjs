// Seats nobody has confirmed: one rule on the Schedule page, in My plan, under Bidding, on paper and in a link. And what the builder was asked for is kept by its first answer and by the backups.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as S from '../../site/js/lib/store.js'; import { openNeeds, seatNeeds } from '../../site/js/lib/needs.js'; import { confirmed, unsure, seatNote, PLAN_ONLY } from '../../site/js/lib/waiting.js';
import { dependsOn, reqsView } from '../../site/js/components/reqs.js'; import { workCount, workLine, eitherWay, mustSit } from '../../site/js/lib/exams.js'; import { buildSchedules } from '../../site/js/lib/suggest.js'; import { askFor, answers, setResult } from '../../site/js/lib/results.js'; import { otherHalf } from '../../site/js/lib/filters.js'; import { worksOfTerm } from '../../site/js/lib/usual.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), T = D.next, now = D.byTerm.get(T), one = (re, f = () => true) => now.find((o) => re.test(o.title) && f(o)); S.useCatalog(D);
const ev = one(/^Evidence$/), admin = one(/^Administrative Law$/), crim = one(/^Criminal Law and Administration/, (o) => o.en === 'open'), L1 = { start: '202603', grad: '202901' };
const student = (picks, marks = {}, more = {}) => S.migrate({ v: 1, profile: L1, plan: {}, sched: { [T]: { active: 0, list: [{ name: 'A', picks: picks.map((o) => o.crn) }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, bids: { [T]: { status: Object.fromEntries(picks.filter((o) => marks[o.crn]).map((o) => [o.crn, marks[o.crn]])) } }, ...more });
const says = (s) => openNeeds(s, D).map((x) => x.before + (x.text ?? '')).join('').trim(), In = { [ev.crn]: 'in', [admin.crn]: 'wait' };

test('what is needed is counted by confirmed seats from the first moment, and adding an unconfirmed class changes nothing', () => {
  const need = 'You still need 5 more graded units (not credit/fail) this term, and Criminal Law now or later.';
  assert.equal(says(student([ev, admin], In)), `Your confirmed seats make 4 units. ${need}`); assert.equal(says(student([ev, admin, crim], In)), `Your confirmed seats make 4 of at least 12 units. ${need}`, 'Criminal Law without a seat is still needed');
  assert.match(says(student([ev, admin, crim])), /^Your classes meet the rules for this term/, 'before any answer nothing is called unsure'); assert.match(says(student([ev, admin, crim], { [ev.crn]: 'in', [admin.crn]: 'in', [crim.crn]: 'in' })), /^Your classes meet the rules/);
  for (const l of [[ev, admin], [ev, admin, crim]]) { const s = student(l, In), v = reqsView(s, D), row = v.now.rows.find((i) => i.id === 'graded2'); assert.equal(row.note, '4 with a confirmed seat, 5 more'); assert.equal(v.now.text, confirmed(s, D).text, 'My plan says the same'); }
  const at = (o, s) => dependsOn({ g: o.g, crn: o.crn }, T, s, D)?.text, s = student([ev, admin, crim], In); assert.deepEqual([ev, admin, crim].map((o) => at(o, s)), [undefined, 'Waitlisted', 'No confirmed seat yet'], 'and so does each card'); assert.equal(at(crim, student([ev, admin, crim])), undefined);
});
test('every mix of answers: nothing is called met that rests on a seat nobody has', () => {
  const l = [ev, admin, crim], kinds = [undefined, 'in', 'wait']; let k = 0;
  for (const a of kinds) for (const b of kinds) for (const c of kinds) { const marks = { [ev.crn]: a, [admin.crn]: b, [crim.crn]: c }, s = student(l, marks), some = [a, b, c].includes('in'), loose = l.filter((o) => (some ? marks[o.crn] !== 'in' : marks[o.crn] === 'wait')), text = says(s);
    assert.deepEqual(unsure(s, D), loose); assert.equal(/meet the rules/.test(text), !loose.length, text); assert.equal(seatNeeds(s, D), loose.length ? text : ''); if (loose.length) { k++; assert.equal(text, text.replace(/^(Your confirmed seats make \d+ of|You have no confirmed seat)/, '$1')); const sure = l.filter((o) => !loose.includes(o)).reduce((n, o) => n + o.u, 0); assert.match(text, sure ? new RegExp(some ? `^Your confirmed seats make ${sure} of at least 12 units\\. ` : `^Without the class(es)? you are waitlisted for, you have ${sure} of at least 12 units\\. `) : /^You have no confirmed seat yet\. /); assert.equal(/Criminal Law/.test(text), loose.includes(crim), text); } }
  assert.equal(k, 25); // the two without a loose class: no answer at all, and every seat confirmed
});
test('a schedule on paper never reads as an enrollment', () => {
  const l = [ev, admin, crim]; assert.equal(seatNote(student(l), D), PLAN_ONLY); assert.equal(seatNote(student(l, In), D), `No confirmed seat yet in ${admin.title} and ${crim.title}.`); assert.equal(seatNote(student(l, { [ev.crn]: 'in', [admin.crn]: 'in', [crim.crn]: 'in' }), D), ''); assert.equal(seatNote(student([]), D), '');
  const c = now.find((o) => /: seminar$/i.test(o.title) && otherHalf(o, D)), f = otherHalf(c, D); assert.equal(seatNote(student([ev, c, f], { [ev.crn]: 'in' }), D), `No confirmed seat yet in ${c.title.replace(/: seminar$/i, '')}.`, 'a clinic is one class');
  const five = [...l, ...now.filter((o) => o.m.length && !o.pair?.length).slice(0, 2)]; assert.equal(seatNote(student(five, { [ev.crn]: 'in' }), D), 'No confirmed seat yet in 4 of 5 classes.'); assert.equal(seatNote(student(five, { [ev.crn]: 'wait' }), D), `${PLAN_ONLY} Waitlisted for Evidence.`, 'what was not answered is not called confirmed');
});
test('an exam that a paper replaces is counted as a paper, on the cards, under My classes and in My plan', () => {
  const either = now.filter((o) => eitherWay(o) && !o.hid).slice(0, 2), paper = now.filter((o) => o.ev === 'Paper Required' && !o.hid).slice(0, 3), l = [...either, ...paper], crns = either.map((o) => o.crn);
  assert.equal(workLine(l, true, crns), 'No exams, 5 papers (choose the paper in 2)'); assert.equal(workLine(l, true), '2 exam or paper, 3 papers', 'nothing was chosen'); assert.equal(workLine([either[0]], true, crns), 'No exams, 1 paper (choose the paper)'); assert.deepEqual(workCount(l, true, [crns[0]]).map((x) => x[0]), [1, 4]);
  const entries = l.map((o) => ({ g: o.g, crn: o.crn })); assert.equal(worksOfTerm(entries, T, D, crns), '5 papers'); assert.equal(worksOfTerm(entries, T, D), workLine(l, true), 'the words of the Schedule page');
});
test('asked for no exams: our pick has about four classes, and no backup begins with an exam', () => {
  const own = { exams: 0, papers: true }, s = student([], {}, { prefs: { suggest: { own } } }), rs = buildSchedules({ D, state: s, choices: { ...own, closed: true } }); assert.ok(rs.length > 1); const pick = rs.find((r) => r.label === 'Our pick'); if (pick && rs.some((r) => r.classes <= 4)) assert.ok(pick.classes <= 4, `${pick.classes} classes`);
  let twins = 0; for (const o of now.filter((x) => !x.hid && !mustSit(x) && x.m.length && now.some((y) => y.g === x.g && y !== x && mustSit(y)))) { const st = student([o], {}, { prefs: { suggest: { own } } }), l = answers(askFor(o, { D, state: st })).get(o.crn), other = l.find((x) => x.o.g === o.g); if (!other) continue; twins++;
    if (l.some((x) => !mustSit(x.o))) assert.ok(!mustSit(l[0].o), `${o.title}: ${l[0].o.crn}`); if (mustSit(other.o)) assert.ok(other.against.includes('an exam'), 'and it says so'); }
  const plain = student([crim], {}, { prefs: { suggest: { own } } }), twin = now.find((o) => o.g === crim.g && o !== crim && !o.hid); if (twin) { const first = answers(askFor(crim, { D, state: plain })).get(crim.crn)[0]; assert.equal(first.o.g, crim.g, 'a section with an exam in the place of one with an exam breaks nothing new'); assert.deepEqual(first.against, []); }
  assert.ok(twins > 0, 'there is such a course');
});
