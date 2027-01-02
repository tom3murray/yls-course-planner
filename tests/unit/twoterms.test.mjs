// A clinic or a course that takes two terms: both leave and come back together whatever page does it, and next semester's closed classes say so wherever My plan offers them.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
const store = await import('../../site/js/lib/store.js'), { indexCore } = await import('../../site/js/lib/data.js'), P = await import('../../site/js/lib/planops.js'), N = await import('../../site/js/lib/nextterm.js'), C = await import('../../site/js/lib/catches.js');
const { reqsView } = await import('../../site/js/components/reqs.js'), { dependsOn } = await import('../../site/js/lib/requirements.js'), { doubt, removedText, spanWords } = await import('../../site/js/components/addplan.js');
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url)))), T = D.next, F7 = P.addTerms(T, 1), S8 = P.addTerms(T, 2), F8 = P.addTerms(T, 3);
const SEM = 'worker-and-immigrant-rights-advocacy-clinic-seminar', FLD = 'worker-and-immigrant-rights-advocacy-fieldwork', MEDIA = 'media-freedom-and-information-access-clinic', crn = (g) => P.sections(g, T, D)[0].crn;
const start = (plan = {}, profile = {}) => { store.replaceAll({ ...store.blank(), profile: { start: '202603', grad: '202901', joint: false, ...profile }, plan: structuredClone(plan), plans: undefined }); }, at = (g) => Object.entries(store.get().plan).filter(([t, l]) => t > T && l.some((e) => e.g === g)).map(([t]) => t).sort(), picks = () => store.picksOf(T);
const set = (l) => store.update('schedule', (s) => { const x = (s.sched[T] ??= store.schedOf(T, s)); x.list[x.active].picks = l; });
store.useCatalog(D);

test('a yearlong clinic added and removed on the schedule brings and takes its second term, and Undo does both', () => {
  start(); const add = set([crn(SEM), crn(FLD)]); for (const g of [SEM, FLD]) assert.deepEqual(at(g), [F7], g); assert.match(add.also, /second term, Fall 2027, is in My plan/);
  const out = set([]); for (const g of [SEM, FLD]) assert.deepEqual(at(g), [], g); assert.match(out.also, /^The second term of .+, Fall 2027, left My plan too\.$/);
  out(); for (const g of [SEM, FLD]) assert.deepEqual(at(g), [F7], g); assert.equal(picks().length, 2); add(); assert.deepEqual([at(SEM), picks()], [[], []]);
});
test('every way off the schedule: one class for another, the other schedule, "Not in" and back', async () => {
  const { setResult, replace } = await import('../../site/js/lib/results.js'), o = D.offering.get(`${T}-${crn(SEM)}`), ev = P.sections('evidence', T, D)[0]; start(); set([crn(SEM), crn(FLD)]);
  let undo = store.update('schedule', (s) => replace(s, D, o, [ev])); assert.deepEqual([at(SEM), at(FLD), picks()], [[], [], [ev.crn]]); undo();
  store.setActive(T, 1); assert.deepEqual(at(SEM), []); store.setActive(T, 0); assert.deepEqual([at(SEM), at(FLD)], [[F7], [F7]]);
  store.update('schedule', (s) => setResult(s, D, o, 'out')); assert.deepEqual([at(SEM), at(FLD)], [[], []]); store.update('schedule', (s) => setResult(s, D, o, null)); assert.deepEqual([at(SEM), at(FLD)], [[F7], [F7]]);
});
test('one that was planned for later moves to next semester with both terms, and returns to both', () => {
  for (const [a, b] of [[S8, F8], [F7, S8]]) { start({ [a]: [{ g: MEDIA, tag: 'exp' }], [b]: [{ g: MEDIA, tag: 'exp' }] }); set([crn(MEDIA)]); assert.deepEqual(at(MEDIA), [F7]); assert.equal(store.get().plan[F7].find((e) => e.g === MEDIA).tag, 'exp'); const back = set([]); assert.deepEqual(at(MEDIA), [a, b]); assert.match(back.also, /^What you had planned for .* and .* is back in My plan\.$/); }
});
test('a half that was taken stays, a term outside the plan is never filled, and the units of both terms still add up', () => {
  const ELL = 'employment-and-labor-law'; start({ 202603: [{ g: ELL }] }); set([crn(ELL)]); assert.deepEqual(at(ELL), [], 'this is its second term'); set([]); assert.ok(store.get().plan['202603'].some((e) => e.g === ELL));
  start({}, { start: '202403', grad: T }); set([crn(MEDIA)]); assert.deepEqual(at(MEDIA), []);
  start({}, { start: null, grad: null }); set([crn(MEDIA)]); assert.deepEqual(at(MEDIA), [], 'years not known yet');
});
test('the second term moved by itself takes its first along, and never to a semester it cannot start in', () => {
  const run = (g, from, to, a) => { const s = store.blank(); s.profile = { start: '202603', grad: '202901' }; s.plan = { [a]: [{ g }], [P.addTerms(a, 1)]: [{ g }] }; P.together(D, (x) => { N.edit(x, from, D, (l) => { l.pop(); }); N.edit(x, to, D, (l) => { l.push({ g }); }); }, N.edit)(s); return Object.keys(s.plan).filter((t) => s.plan[t].some((e) => e.g === g)).sort(); };
  assert.deepEqual(run(SEM, F8, '202901', S8), ['202901'], 'it starts in spring'); assert.deepEqual(run('employment-and-labor-law', S8, F8, F7), [F8, '202901'], 'it starts in fall'); assert.deepEqual(run(MEDIA, S8, F8, F7), [S8, F8]);
});
test('a class nobody can apply for any more is called so at every place, and never the better term', () => {
  start({}, {}); const g = D.group.get(SEM), day = { D, state: store.get() }, n = C.nextCatch(SEM, day); assert.ok(n.closed); assert.match(n.short, /Bidding over/); assert.equal(doubt(g, T, undefined, D).short, n.short);
  for (const x of D.groups.filter((y) => P.sections(y.id, T, D).length)) { const m = C.nextCatch(x.id, day), d = doubt(x, T, undefined, D); if (m) assert.ok(d.short.includes(m.short), x.id); for (const o of P.sections(x.id, T, D)) { const w = C.wayOf(o, day); if (w && w.k !== 'limited') assert.ok(C.nextCatch(x.id, { ...day, crn: o.crn }).short.includes(w.text), o.title); if (['closed', 'only'].includes(w?.k)) assert.ok(C.nextCatch(x.id, { ...day, crn: o.crn }).closed, o.title); }
    if (m?.closed) assert.notEqual(doubt(x, F7, undefined, D, [T, S8])?.better, T, x.id); }
  set([crn(SEM), crn(FLD)]); const s = store.get(), i = (id) => reqsView(s, D).items.find((x) => x.id === id); for (const id of ['pr', 'ccc']) assert.match(i(id).unsure, /^Bidding over/, id);
  const second = dependsOn(s.plan[F7].find((e) => e.g === SEM), F7, s, D); assert.deepEqual([second.k, second.text, second.late], ['in', '', true], 'the second term asks for nothing of its own');
});
test('what is said about a removed or a standing yearlong course names both terms', () => {
  start({ [S8]: [{ g: MEDIA }], [F8]: [{ g: MEDIA }] }); for (const t of [S8, F8]) assert.equal(removedText('Media', MEDIA, t, D), 'Removed Media, both terms.'); assert.equal(removedText('Evidence', 'evidence', S8, D), 'Removed Evidence.');
  start(); set([crn(MEDIA)]); for (const t of [T, F7]) assert.equal(removedText('Media', MEDIA, t, D, t === T && 'my schedule'), 'Removed Media from my schedule, and its second term, Fall 2027, from your plan.');
  assert.equal(spanWords({ start: T, end: F7 }, D, 'my schedule'), 'Spring 2027, on my schedule, and Fall 2027'); assert.equal(spanWords({ start: S8 }, D), 'Spring 2028');
});

test('the second term of a clinic that began last term brings no third one', () => {
  start({ 202603: [{ g: MEDIA }] }, { start: '202503', grad: '202801' }); set([crn(MEDIA)]); assert.deepEqual(at(MEDIA), []);
  start({}, { start: '202503', grad: '202801' }); set([crn(MEDIA)]); assert.deepEqual(at(MEDIA), [F7], 'one that begins now has its second term');
});
