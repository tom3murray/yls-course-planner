// What credit/fail is, who decides and by when: one explanation (site/js/lib/creditfail.js), and a planned course whose grading goes by the professor.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import * as P from '../../site/js/lib/planops.js'; import { RULES } from '../../site/js/lib/requirements.js';
import { inShort, meaning } from '../../site/js/lib/creditfail.js'; import { creditFail } from '../../site/js/lib/rules.js'; import { lineOf, reqsView } from '../../site/js/components/reqs.js'; import { cardLine } from '../../site/js/components/addplan.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../../site/data/core.json', import.meta.url)))), CRIM = 'criminal-law-and-administration';
const me = (plan) => { const s = blank(); Object.assign(s.profile, { start: '202603', grad: '202901' }); s.plan = { 202603: P.prefill(D, '202603'), ...plan }; return s; }, row = (s, id = 'graded') => lineOf(reqsView(s, D), id);

test('the explanation names the last day of the term that is ahead, and no day that has passed or is not posted', () => {
  assert.match(meaning('2026-10-01'), /For Fall 2026 the last day is October 9\./); assert.match(meaning('2027-01-01'), /For Spring 2027 the last day is March 12\./); assert.match(meaning('2027-03-12'), /March 12/);
  assert.doesNotMatch(meaning('2027-03-13'), /March|Spring 2027|undefined/);
});
test('its numbers are those of the degree rules', () => assert.match(inShort('2027-01-01'), new RegExp(`at least ${RULES.graded} units must be graded, ${RULES.graded2} of them in the second term`)));
test('where the professor decides, the card, the line and the window say so, and choosing one settles it', { skip: D.next !== '202701' }, () => {
  const s = me({ 202703: [{ g: CRIM }] }), i = row(s); assert.equal(i.free, 11); assert.equal(creditFail(i).line, '11 to 15 left. Choose a professor for Criminal Law and Administration'); assert.match(creditFail(i).long, /is credit\/fail with Forman\. Until you choose its professor, we count its 4 units as credit\/fail\./);
  assert.match(cardLine({ g: CRIM }, '202703', D), /credit\/fail with Forman$/);
  for (const [prof, left] of [['James Whitman', 15], ['James Forman', 11]]) assert.match(creditFail(row(me({ 202703: [{ g: CRIM, prof }] }))).line, new RegExp(`^${left} left\\. At least 51`), prof);
  assert.match(creditFail(row(me({ 202703: [{ g: 'business-of-law-firms' }] }))).line, /^\d+ left\. At least 51/, 'no professor to choose where it differs by year');
});
test('a course that counts for cross-cultural competency says that the catalog marks it', { skip: D.next !== '202701' }, () => {
  assert.match(row(me({ 202703: [{ g: 'advanced-constitutional-law-originalism-and-the-living-constitution' }] }), 'ccc').text, /The catalog marks it for this requirement\.$/);
});
