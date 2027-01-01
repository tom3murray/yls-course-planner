// Clinics say one thing on every page: their units, what may stand beside them, when one can get in, who teaches them. Each test is a contradiction that stood on the site.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import * as P from '../../site/js/lib/planops.js';
import { audit } from '../../site/js/lib/requirements.js'; import { oneClinic } from '../../site/js/components/reqs.js'; import { catchesOf, sound } from '../../site/js/lib/catches.js'; import { cardNotes } from '../../site/js/lib/plannotes.js';
import { wayIn, datesFor } from '../../site/js/lib/bids.js'; import { teachesNext } from '../../site/js/views/prof.js';
const json = (f) => JSON.parse(readFileSync(new URL(`../../site/data/${f}.json`, import.meta.url), 'utf8')), D = indexCore(json('core')), descs = json('desc-202701');
const CMI = 'challenging-mass-incarceration-clinic-seminar', CMIF = 'challenging-mass-incarceration-clinic-fieldwork', RE = 'legal-assistance-reentry-clinic', NEXT = '202701';
const state = (x) => ({ ...blank(), profile: { start: '202603', grad: '202901' }, ...x }), of = (g, t = NEXT) => P.sections(g, t, D)[0], pair = (a, b, t = '202703', s = state()) => P.clinicPair(a, t, [b], s, D);
const picked = (...gs) => state({ sched: { [NEXT]: { active: 0, list: [{ name: 'A', picks: gs.map((g) => of(g).crn) }] } } }), two = (g, s) => catchesOf(of(g), { D, state: s, html: '' }).find((x) => x.k === 'two');

test('the two halves of a clinic are never counted twice, in any requirement', () => {
  let n = 0; for (const g of D.groups) {
    const h = P.halfOf(g.id, D); if (!h || /fieldwork/i.test(g.title)) continue; n++;
    for (const t of ['202703', '202801']) { const s = state({ plan: { [t]: [{ g: g.id }, { g: h.id }] } }), want = P.unitsOf({ g: g.id }, t, D).v + P.unitsOf({ g: h.id }, t, D).v;
      for (const i of audit(s, D).items) { const rows = oneClinic(i.courses ?? []).filter((c) => c.term === t); assert.ok(rows.length <= 1, `${g.id} ${i.id}: ${rows.length} rows`); for (const c of rows) assert.equal(c.u, want, `${g.id} ${i.id}`); } }
  } assert.ok(n >= 10, `${n} clinics with halves`);
});
test('a half whose description asks for the other one is linked to it, so a seminar alone is never silent', () => {
  assert.equal(P.halfOf('criminal-justice-clinic-seminar', D)?.id, 'criminal-justice-clinic-fieldwork');
  const s = state({ plan: { 202801: [{ g: 'criminal-justice-clinic-seminar' }] } }); assert.match(JSON.stringify(cardNotes(s.plan[202801][0], '202801', s, D)), /Needs its fieldwork/);
  s.plan[202801].push({ g: 'criminal-justice-clinic-fieldwork' }); assert.doesNotMatch(JSON.stringify(cardNotes(s.plan[202801][0], '202801', s, D)), /Needs its/);
});
test('a clinic that forbids another one in its term says so from both sides, and every page gives the same words', () => {
  const words = 'Not allowed in the same term as Legal Assistance: Reentry Clinic'; assert.equal(pair(CMI, RE).short, words); assert.equal(pair(CMIF, RE).short, words); assert.equal(pair(RE, CMI).short, 'Not allowed in the same term as Challenging Mass Incarceration Clinic');
  assert.equal(two(CMI, picked(RE)).text, words); assert.equal(sound(picked(CMI, CMIF, RE), D), false); assert.notEqual(sound(picked(CMI, CMIF), D), false);
  const s = state({ plan: { 202703: [{ g: CMI }, { g: CMIF }, { g: RE }] } }); assert.deepEqual([P.conflict(CMI, '202703', null, D, [], s).level, P.conflict(CMI, '202703', null, D, [], s).short], ['two', words]); assert.ok(cardNotes(s.plan[202703][0], '202703', s, D).some((x) => x.text === words && x.clash));
  for (const a of D.groups.filter((g) => g.solo || g.no)) for (const b of D.groups.filter((g) => g.solo || g.no)) assert.equal(pair(a.id, b.id)?.soft, pair(b.id, a.id)?.soft, `${a.id} and ${b.id}`);
});
test('only beginning two clinics is forbidden: not its own halves, nor an advanced one, nor one begun before', () => {
  assert.equal(pair(CMI, CMIF), null); assert.equal(pair(CMI, 'advanced-challenging-mass-incarceration-clinic'), null); assert.equal(pair(CMI, 'advanced-veterans-legal-services-clinic-seminar'), null); assert.equal(pair(CMI, 'evidence'), null);
  assert.ok(pair(CMI, 'private-law-clinic')); assert.equal(pair(CMI, 'private-law-clinic', '202703', state({ plan: { 202603: [{ g: 'private-law-clinic' }] } })), null);
  const rule = D.groups.find((g) => g.title === 'Rule of Law Clinic'); assert.equal(rule.yl.from, 'fall'); assert.equal(two(rule.id, picked(CMI, CMIF)), undefined); assert.equal(two(CMI, picked(rule.id)), undefined); assert.ok(pair(CMI, rule.id, '202703')); // its second half goes on for those who began it in fall
  assert.equal(pair('local-government-in-action-san-francisco-affirmative-litigation-project', RE)?.short.startsWith('Not advised'), true);
});
test('each clinic gives the dates of the next bidding as the calendar has them', () => {
  const starts = ['202703', '202801'].map((t) => +datesFor(t).find((x) => x.id === 'bidding').start.slice(8)); let june = 0, october = 0;
  for (const o of D.offerings.filter((x) => x.t === NEXT && x.en === 'clinic' && !x.hid)) { const m = /The next chance is normally bidding for ([^,]+), (about [^.]+)\./.exec(wayIn(o, { D, state: state(), html: descs[o.crn] ?? '', today: '2027-01-01' })); if (!m) continue; /^Fall/.test(m[1]) ? june++ : october++; assert.ok(starts.some((d) => m[2].includes(` ${d} to `)), `${o.title}: ${m[0]}`); }
  assert.ok(june && october, `${june} in June, ${october} in October`);
});
test('the externship whose places are arranged before bidding never sends one to bidding', () => {
  const g = D.group.get('prosecution-externship-and-instruction'), o = of(g.id); assert.equal(g.early, 1); const way = wayIn(o, { D, state: state(), html: descs[o.crn], today: '2027-01-01' }); assert.match(way, /at least four months ahead/); assert.doesNotMatch(way, /normally bidding/);
});
test('a professor’s page names the clinics that they regularly teach with others', () => {
  const on = (name, t) => teachesNext(D.profs.find((p) => p.name === name), t, D).map((x) => x.title).join('; ');
  assert.match(on('Jack Balkin', '202703'), /(^|; )Media Freedom and Information Access Clinic/); assert.match(on('Muneer Ahmad', '202801'), /(^|; )Worker and Immigrant Rights Advocacy Clinic/);
});
