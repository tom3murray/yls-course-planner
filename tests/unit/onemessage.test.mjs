// A change says all it did in one message, whose Undo stays; what Undo is called; and a class that left the catalog, which both pages name in the same words.
import { draw } from '../future/lib/page.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import * as store from '../../site/js/lib/store.js'; import { termLabel } from '../../site/js/lib/format.js'; import { firstSentence, toast, undoable } from '../../site/js/lib/dom.js'; import { lostLine, lostTitle } from '../../site/js/lib/schedule.js';
import { toggle } from '../../site/js/components/offer.js'; import { paperMoved } from '../../site/js/components/dates.js'; import { mount } from '../../site/js/views/plan.js';

const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), T = D.next, LATER = `${T.slice(0, 4)}03`, alone = (o) => D.byTerm.get(T).filter((x) => x.g === o.g).length === 1 && !o.pair?.length && !D.group.get(o.g).yl && !o.hid && !o.u2;
const begin = (x = {}) => { store.replaceAll(store.migrate({ v: 1, profile: { start: '202603', grad: '202901' }, ...x })); store.useCatalog(D); }, toasts = () => document.querySelectorAll('.toast'), said = () => toasts().map((t) => t.textContent), wait = () => new Promise((ok) => setTimeout(ok, 150));
const add = async (o, x, ctx) => { begin(x); for (const t of toasts()) t.remove(); toggle(o, { D, store, ...ctx }); await wait(); return said(); };

test('a class that comes from a later term: one message says so, what the class needs next, and has Undo', async () => {
  const o = D.byTerm.get(T).find((o) => alone(o) && o.en === 'limited' && o.gm === 1), l = await add(o, { plan: { [LATER]: [{ g: o.g }] } }); assert.equal(l.length, 1);
  assert.match(l[0], new RegExp(`^Moved here from ${termLabel(LATER)} in your plan\\. .*Undo$`)); assert.ok(l[0].length > 75, 'and what it needs next'); assert.equal(undoable(), `Moved here from ${termLabel(LATER)} in your plan`);
});
test('a class that uses up the credit/fail units says so and what it needs next, in one message with Undo', async () => {
  const o = D.byTerm.get(T).find((o) => alone(o) && o.gm === 3 && o.u > 1 && o.en === 'limited'), l = await add(o, { plan: { 202803: [{ g: null, custom: 'Externship', kind: 'field', u: 15 }] } });
  assert.equal(l.length, 1); assert.match(l[0], /credit\/fail units? too many.*(Seats|Bidding).*Undo$/);
});
test('one unit is one unit', async () => {
  const o = D.byTerm.get(T).find((o) => alone(o) && o.u === 1); const [l] = await add(o, {}, { said: true }); assert.match(l, /now 1 unit(?!s)/);
});
test('Undo is called by what was done, and a dot in a title ends nothing', () => {
  for (const [text, what] of [['Marbury v. Madison removed. Evidence is open again.', 'Marbury v. Madison removed'], ['Added Thirteen Ways of Looking at Brown v. Board of Education to Fall 2027. It ran 3 of the last 4 falls.', 'Added Thirteen Ways of Looking at Brown v. Board of Education to Fall 2027'], ['Moved U.S. International Taxation to Want to take, any fall. Good.', 'Moved U.S. International Taxation to Want to take, any fall'], ['Schedule cleared', 'Schedule cleared'], ['Dates saved.', 'Dates saved']]) assert.equal(firstSentence(text), what);
  for (const { title } of D.groups) assert.equal(firstSentence(`Added ${title} to Fall 2027. More about it.`), `Added ${title} to Fall 2027`);
  begin(); toast('Torts is now with Romano. Bidding is over.', { label: 'Undo', onClick() {}, what: 'Torts is now with Romano' }); assert.equal(undoable(), 'Torts is now with Romano');
});
test('new dates say when the first paper is due, unless that day has passed', () => {
  const now = { due: 'August 1, 2026', pen: '202703' }, was = { due: 'August 1, 2027' }; assert.match(paperMoved(was, now, true), /now due by August 1, 2026, before you register for Fall 2027, your fourth term here\.$/);
  assert.equal(paperMoved(was, { ...now, passed: true }, true), ''); assert.equal(paperMoved(was, was), ''); assert.equal(paperMoved(null, now), '');
});
test('a class on the schedule that left the catalog is named in My plan, in the words of the Schedule page', () => {
  const o = D.byTerm.get(T).find(alone); begin({ sched: { [T]: { active: 0, g: { 99999: o.g }, list: [{ name: 'A', picks: ['99999', '99998'] }] } } });
  const { lines } = draw(mount, { D, store }); for (const c of ['99999', '99998']) assert.ok(lines.includes(lostLine(c, lostTitle(c, T, store.get(), D))), c); assert.equal(lostTitle('99999', T, store.get(), D), o.title);
  assert.equal(lostLine('99999', 'Torts', new Map()), 'Torts (CRN 99999) is no longer in the YLS catalog.'); assert.equal(lostLine('99999', 'Torts', new Map([['99999', 'Torts II']])), 'Torts II is not in the list on this page, which may be old.');
  assert.equal(lines.filter((x) => /catalog\.|may be old/.test(x)).length, 2);
});
