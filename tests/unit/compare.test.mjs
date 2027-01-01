import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { useSizes } from '../../site/js/lib/sizes.js';
import { unitNote, compareRows } from '../../site/js/components/compare.js'; import { nicks } from '../../site/js/components/week.js'; import { lineOf, wholeOf } from '../../site/js/lib/filters.js'; import { examDays } from '../../site/js/lib/schedule.js'; import { wayOf } from '../../site/js/lib/catches.js';
const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), term = D.next, now = D.byTerm.get(term);
test('a shortfall or an excess of units, in words', () => {
  const w = (lo, hi = lo) => unitNote({ lo, hi, count: 3 });
  assert.deepEqual([w(12), w(16), w(11), w(9), w(18)], ['', '', '1 unit short of the minimum of 12', '3 units short of the minimum of 12', '2 units over the maximum of 16']);
  assert.equal(w(11, 13), 'Short of the minimum of 12 unless you choose more units'); assert.equal(w(15, 17), 'Over the maximum of 16 if you choose the most units'); assert.equal(unitNote({ lo: 0, hi: 0, count: 0 }), '');
});
test('exams on one day, at one time and on consecutive days', () => {
  let id = 0; const x = (s, at = 540, k = 'SE', e) => ({ id: String(++id), t: term, title: 'T', ex: { k, s, at, h: 3, e } });
  assert.deepEqual(examDays([x('2027-05-05'), x('2027-05-07')]), []);
  assert.deepEqual(examDays([x('2027-04-30'), x('2027-05-01')]), ['Exams on consecutive days, April 30 and May 1']);
  assert.deepEqual(examDays([x('2027-05-05'), x('2027-05-05', 840)]), ['Exams on the same day, May 5']);
  assert.deepEqual(examDays([x('2027-05-05'), x('2027-05-05', 600), x('2027-05-06'), x('2027-05-07')]), ['Exams at the same time on May 5', 'Exams on 3 days in a row, May 5 to May 7']);
  assert.deepEqual(examDays([x('2027-05-05'), x('2027-05-05', null, 'SS', '2027-05-19'), { id: 'z', t: term, title: 'U', exu: 'Scheduled' }]), [], 'the student picks the day, or there is none yet');
});
test('rows that are equal are marked, and shared classes come last', () => {
  const pick = (f) => now.find((o) => o.gm === 1 && o.en === 'open' && !o.req.length && f(o)), a = pick((o) => o.ex), b = pick((o) => o.ex && o.g !== a.g), p = now.find((o) => o.en === 'permission' && /^Paper/.test(o.ev)), crim = now.find((o) => o.req.includes('crim'));
  const prev = D.group.get(a.g).off.filter((o) => o.t < term).at(-1); if (prev) useSizes({ [prev.t]: { [prev.crn]: [121, 0] } });
  const lists = [[a, b], [a, p, crim]], state = blank(); state.profile = { ...state.profile, start: '202603', grad: '202901' }; state.sched[term] = { active: 0, list: [...lists, []].map((l, i) => ({ name: 'ABC'[i], picks: l.map((o) => o.crn) })) };
  const before = JSON.stringify(state), rows = (l) => new Map(compareRows(l.map((os, i) => ({ i, os, lost: 0 })), { D, state, term }).map((r) => [r.id, r])), r = rows(lists), text = (id, i) => JSON.stringify(r.get(id).cells[i]);
  assert.deepEqual(r.get('classes').cells[1].items.map((x) => [x.text, x.same]).at(-1), [a.title, true]); assert.equal(r.get('classes').same, false);
  if (prev) { assert.match(text('sizes', 0), /121 enrolled in (Spring|Fall) 20\d\d/); assert.doesNotMatch(text('sizes', 0), /150 seats/, 'seats only where they can keep someone out'); assert.match(text('honors', 0), /at most 40% get Honors/i); }
  assert.equal(r.get('enroll').cells[0].lead, 'None'); assert.ok(text('enroll', 1).includes(wayOf(p, { D, state: blank() }).text), 'in the words of every page'); assert.equal(r.get('papers').cells[0].lead, 'None');
  assert.doesNotMatch(text('degree', 0), /Criminal Law/); assert.match(text('degree', 1), /Criminal Law/); assert.match(text('degree', 0), /Graded units in your second term/);
  assert.equal(JSON.stringify(state), before, 'comparing changes nothing'); state.sched[term].list[1].picks = [b.crn, a.crn]; assert.ok([...rows([[a, b], [b, a]]).values()].every((x) => x.same), 'the order of the picks does not matter');
});
test('what stands before a seat', () => {
  const way = (en, html) => wayOf({ t: term, crn: '1', g: 'x', title: 'X', req: [], en }, { D, state: blank(), html, today: '2026-10-25' })?.text ?? ''; // while bidding is open
  assert.deepEqual([way('open'), way('limited'), way('permission'), way('clinic'), way('clinic', 'Permission of the instructor required. Submit a statement.'), way('clinic', 'About law.')],
    ['', 'Limited seats', 'Needs the professor’s permission', 'May need an application', 'Needs the professor’s permission and an application', 'Ask the clinic how to enroll']);
});
test('no two classes of next semester read the same, and the professor tells them apart', () => {
  const l = now.filter((o) => lineOf(o, D) === o).map((o) => ({ crn: o.crn, prof: o.prof, title: wholeOf(o, D).title })), by = new Map(); for (const [o, name] of nicks(l)) by.set(name, [...(by.get(name) ?? []), o]);
  for (const [name, x] of by) assert.ok(x.length === 1, name + ' ' + x.map((o) => o.crn));
  const con = l.filter((o) => /^Advanced Constitutional Law: (Fed|A Sec)/.test(o.title)); assert.deepEqual([...nicks(con).values()].sort(), ['Adv. Con Law (Amar)', 'Adv. Con Law (Whittington)']); assert.deepEqual([...nicks(con.slice(0, 1)).values()], ['Adv. Con Law'], 'alone it needs no professor');
  const os = con.map((o) => D.offering.get(`${term}-${o.crn}`)), state = blank(); state.sched[term] = { active: 0, list: [os, os.slice(0, 1), []].map((x, i) => ({ name: 'ABC'[i], picks: x.map((o) => o.crn) })) }; const rows = compareRows([{ i: 0, os, lost: 0 }, { i: 1, os: os.slice(0, 1), lost: 0 }], { D, state, term }), text = JSON.stringify(rows.filter((r) => r.id !== 'classes')); assert.match(text, /Adv\. Con Law \(Amar\)/); assert.doesNotMatch(text, /Adv\. Con Law(?! \()/, 'the same name in both columns'); assert.deepEqual(rows[0].cells[0].items.map((x) => x.sub).sort(), ['Amar', 'Whittington']);
});
