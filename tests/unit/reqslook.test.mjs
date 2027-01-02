// Done, planned and open look and read the same on every list, and what is not sure is never called done.
import { onDay } from '../onday.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { audit, repeats, tooFew } from '../../site/js/lib/requirements.js';
import { byWhat, oneClinic, reqsView, says } from '../../site/js/components/reqs.js';
import { sheetRows } from '../../site/js/components/reqssheet.js';
import { cardNotes } from '../../site/js/lib/plannotes.js';
import { LOOK, lookOf } from '../../site/js/lib/rules.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url))));
const own = (custom, u, kind = 'class', tag) => ({ g: null, custom, u, kind, ...(tag && { tag }) }), S = (plan, profile) => ({ v: 1, profile: { start: '202503', grad: '202801', ...profile }, plan, sched: {}, interest: {}, bids: {}, prefs: {} });
const item = (s, id) => audit(s, D).items.find((i) => i.id === id), WORK = 'workplace-theory-and-policy-workshop', STAT = 'statutory-interpretation-in-the-regulatory-state';
const CLINIC = ['worker-and-immigrant-rights-advocacy-clinic-seminar', 'worker-and-immigrant-rights-advocacy-fieldwork'];

test('graded units that rest on undecided classes are planned with a condition, in the list, in the count on top and on paper', () => {
  const s = S({ 202601: [own('A', 14)], 202603: [own('B', 14)], 202701: [own('C', 14)], 202703: [own('D', 14)], 202801: [own('E', 14)] }), v = reqsView(s, D), i = v.rows.find((x) => x.id === 'graded');
  assert.ok(i, 'it stands in the list'); assert.equal(lookOf(i), 'ontrack'); assert.equal(says(i), 'Up to 19 left. At least 51 units must be graded');
  assert.match(v.sum, /not certain/); const paper = sheetRows(s, D, v).rules.find((r) => r.id === 'graded').text; assert.match(paper, /^0 of at least 51 graded units in your plan\. Met if no more than 19 units are credit\/fail$/); assert.doesNotMatch(paper, /^Met|^Done/);
});
test('only what is finished is called done, on the screen and on paper', () => {
  const plan = { 202601: [{ g: 'criminal-law-and-administration' }, own('A', 10)], 202603: [own('B', 13)], 202701: [own('C', 14)], 202703: [{ g: WORK, tag: 'saw', u: 3 }], 202801: [own('E', 14)] }, s = S(plan), v = reqsView(s, D), rules = sheetRows(s, D, v);
  for (const i of v.items) { const now = (i.courses ?? []).some((c) => c.on && c.term >= D.next); if (lookOf(i) === 'done') assert.ok(i.have >= i.need || !now, i.id); }
  for (const r of [...rules.ones, ...rules.rules]) { const i = v.items.find((x) => x.id === r.id); if (/^Done/.test(r.text)) assert.equal(i.status, 'done', r.id); assert.doesNotMatch(r.text, /^Met by|^Met:/); }
  assert.equal(LOOK[lookOf(item(s, 'terms'))], 'Planned'); assert.equal(LOOK[lookOf(item(s, 'crim'))], 'Done');
});
test('the units of a repeat stay out of the total, also of the same course under another name', () => {
  for (const g of ['administrative-law', 'legislation']) {
    const s = S({ 202601: [{ g: g === 'legislation' ? STAT : g }], 202703: [{ g }] }), u = item(s, 'units'), n = (t) => audit(s, D).terms.find((x) => x.code === t).lo;
    assert.equal(u.have + u.planned, 17 + n('202601')); assert.equal(u.hi, 17 + n('202601') + n('202703')); assert.equal(u.twice, D.group.get(g).title);
    assert.equal(item(s, 'graded').have + item(s, 'graded').planned, n('202601')); assert.ok(cardNotes(s.plan['202703'][0], '202703', s, D).some((x) => x.text === 'Repeats Spring 2026, so its units may not count'));
  }
  const all = S({ 202601: [{ g: STAT }, own('A', 11)], 202603: [own('B', 13)], 202701: [own('C', 13)], 202703: [{ g: 'legislation' }, own('D', 10)], 202801: [own('E', 15)] }), sum = reqsView(all, D).sum; assert.match(sum, /^Up to 1 unit/); assert.doesNotMatch(sum, /All planned/);
  assert.equal(repeats({ g: CLINIC[0], t: '202801', title: D.group.get(CLINIC[0]).title }, S({ 202701: [{ g: CLINIC[0] }] }), D), null, 'a clinic can be taken for more than one term');
});
test('a paper with too few units says so on its card, where the units are chosen', () => {
  const at = (u) => S({ 202703: [{ g: WORK, tag: 'saw', u }] }), note = (s) => cardNotes(s.plan['202703'][0], '202703', s, D).map((x) => x.text);
  assert.ok(note(at(2)).includes('Needs 3 units to count for Supervised Analytic Writing')); assert.ok(!note(at(2)).includes('Paper, if the professor agrees')); assert.ok(!note(at(3)).some((t) => /^Needs 3/.test(t)));
  const mine = S({ 202703: [own('My paper', 1, 'research', 'sp')] }); assert.deepEqual(note(mine), ['Needs 2 units to count for the Substantial Paper']);
  const parts = S({ 202603: [own('My paper', 1, 'research', 'saw')], 202703: [own('My paper', 2, 'research', 'saw')] }); assert.equal(tooFew(parts.plan['202703'][0], '202703', parts, D), '', 'two parts of one paper');
  for (const u of [2, 3]) assert.equal(item(at(u), 'saw').status === 'short', !!tooFew(at(u).plan['202703'][0], '202703', at(u), D), 'the card and the checklist agree');
});
test('a clinic is one course in every line of a requirement', () => {
  const s = S({ 202801: CLINIC.map((g) => ({ g })) }, { start: '202603', grad: '202901' });
  for (const id of ['exp', 'pr', 'ccc']) { const i = item(s, id), on = (i.courses ?? []).filter((c) => c.on), off = (i.courses ?? []).filter((c) => !c.on); assert.ok(oneClinic(on).length < 2 && oneClinic(off).length < 2, id); assert.ok((byWhat(i).match(/Worker and Immigrant/g) ?? []).length < 2, id); assert.doesNotMatch(i.text, /Seminar|Fieldwork/, id); }
  const [one] = oneClinic([...item(s, 'exp').courses]); assert.equal(one.label, 'Worker and Immigrant Rights Advocacy Clinic'); assert.equal(one.u, 4);
});
test('the window of a planned first paper says what a missed date costs', onDay('2027-01-01', () => {
  const s = S({ 202603: [], 202701: [{ g: WORK, tag: 'saw', u: 3 }] }); assert.match(item(s, 'saw').text, /Its final grade must be in by August 1, 2027, or you cannot register for Fall 2027\.$/); assert.match(item(s, 'writingdeadline').text, /by August 1, 2027, or you cannot register for Fall 2027, your next-to-last term\./);
}));
