import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js';
import { blank } from '../../site/js/lib/store.js';
import { relate } from '../../scripts/relations.mjs';
import { missingPre, missingPair, repeatOf, siblingOf } from '../../site/js/lib/relations.js';

const read = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url), 'utf8'));
const core = read('core.json'), desc = new Map(); for (const t of core.terms) for (const [c, d] of Object.entries(read(`desc-${t.code}.json`))) desc.set(`${t.code}-${c}`, d);
relate(core.groups, core.offerings, desc); const D = indexCore(core), g = (id) => D.group.get(id), sec = (id, t) => g(id).off.find((o) => !t || o.t === t);

test('stated prerequisites are found, and denials, preferences and advice are not', () => {
  assert.deepEqual(g('corporate-taxation').pre, ['federal-income-taxation']);
  assert.deepEqual(g('federal-criminal-law').pre, ['criminal-law-and-administration']);
  for (const id of ['federal-income-taxation', 'antitrust', 'land-use', 'criminal-procedure-adjudication', 'federal-income-taxation-business-and-finance-basics', 'housing-connecticut-developing-healthy-and-sustainable-neighborhoods']) if (g(id)) assert.equal(g(id).pre, undefined, id);
});
test('relations point at real courses, never at themselves', () => {
  for (const x of D.groups) for (const y of [...(x.pre ?? []), ...(x.rec ?? []), x.base].filter(Boolean)) { assert.ok(D.group.has(y), y); assert.notEqual(y, x.id); }
  for (const o of D.offerings) for (const c of o.pair ?? []) { assert.ok(D.offering.has(`${o.t}-${c}`)); assert.notEqual(c, o.crn); }
});
test('every advanced clinic has its first clinic, except the one that has none', () => {
  const none = D.groups.filter((x) => /^advanced/i.test(x.title) && x.off.at(-1).en === 'clinic' && !x.base).map((x) => x.id);
  assert.deepEqual(none, ['advanced-appellate-litigation-project']);
});
test('a prerequisite has to be in an earlier term, and either half of a clinic counts', () => {
  const o = sec('corporate-taxation', '202701'), s = blank(), ids = () => missingPre(o, s, D).map((x) => x.id);
  assert.deepEqual(ids(), ['federal-income-taxation']); s.plan['202701'] = [{ g: 'federal-income-taxation' }]; assert.equal(ids().length, 1);
  s.plan['202603'] = [{ g: 'federal-income-taxation' }]; assert.equal(ids().length, 0);
  const a = sec('advanced-veterans-legal-services-clinic-seminar', '202701'), v = blank(); assert.equal(missingPre(a, v, D).length, 1);
  v.plan['202603'] = [{ g: 'veterans-legal-services-clinic-fieldwork' }]; assert.equal(missingPre(a, v, D).length, 0);
});
test('seminar and fieldwork go together; an advanced seminar accepts any fieldwork track', () => {
  const a = sec('veterans-legal-services-clinic-seminar', '202701'), b = sec('veterans-legal-services-clinic-fieldwork', '202701');
  assert.deepEqual(missingPair(a, [a.crn], D).map((x) => x.crn), [b.crn]); assert.deepEqual(missingPair(b, [b], D).map((x) => x.crn), [a.crn]); assert.equal(missingPair(a, [a.crn, b.crn], D).length, 0);
  const s = sec('advanced-veterans-legal-services-clinic-seminar', '202701'), alt = missingPair(s, [], D); assert.equal(alt.length, 2); assert.equal(missingPair(s, [alt[1]], D).length, 0); assert.equal(missingPair(alt[0], [], D).length, 0);
});
test('repeats, siblings and yearlong courses', () => {
  const s = blank(); s.plan['202603'] = [{ g: 'evidence' }, { g: 'employment-and-labor-law' }];
  assert.equal(repeatOf(sec('evidence', '202701') ?? { g: 'evidence', t: '202701', title: 'Evidence' }, s, D), '202603');
  const e = sec('employment-and-labor-law', '202701'); assert.equal(e.yl, 1); assert.equal(repeatOf(e, s, D), null);
  assert.equal(siblingOf('us-international-taxation', ['international-taxation'], D), 'international-taxation'); assert.equal(siblingOf('evidence', ['antitrust'], D), null);
});
