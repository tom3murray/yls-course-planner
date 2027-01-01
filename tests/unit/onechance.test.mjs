// The list, the panel, the course page, the professor page and My plan give a course the same likelihood, and its page names every requirement that My plan counts it for.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { chance, termLabel } from '../../site/js/lib/format.js'; import { offYear } from '../../site/js/lib/regular.js';
import { expectWords } from '../../site/js/views/courses.js'; import { laterWords } from '../../site/js/views/course.js'; import { teachesNext } from '../../site/js/views/prof.js'; import { aheadLine } from '../../site/js/components/coursepane.js';
import { cardLine, onlyIf } from '../../site/js/components/addplan.js'; import { countsLine, reqsView, summary } from '../../site/js/components/reqs.js'; import { ALSO } from '../../site/js/components/reqs.js';
import { audit, dependsOn } from '../../site/js/lib/requirements.js'; import { shownNotes } from '../../site/js/lib/plannotes.js'; import { gate, wayTag } from '../../site/js/lib/bids.js'; import { tooFewTerms } from '../../site/js/components/dates.js';
const D = indexCore(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url), 'utf8'))), AHEAD = ['202703', '202801'];
const me = (plan = {}, p = {}) => { const s = blank(); Object.assign(s.profile, { start: '202603', grad: '202901', ...p }); s.plan = plan; return s; };
const flat = (x) => [x].flat(4).join('');

test('a year that a course may skip is said on every page', () => {
  let n = 0; for (const g of D.groups) for (const t of AHEAD) {
    const off = offYear(g, t, D), on = new Set(g.off.map((o) => o.t)), list = ['', 'fall', 'spring'].map((s) => expectWords(g, on, D, s).join(', ')), words = `may skip ${termLabel(t)}`, at = `${g.id} ${t}`;
    for (const l of list) assert.equal(l.toLowerCase().includes(words.toLowerCase()), off, `list: ${at}: ${l}`);
    if (!off) continue; n++; assert.equal(laterWords(g, t, D).chance, 'May skip this year', at); if (!D.groups.some((x) => x.was === g.id)) assert.ok(aheadLine(g, D).includes(words), at);
    if (g.yl) continue; assert.ok(onlyIf(g, t, D), at); assert.match(shownNotes({ g: g.id }, t, me({ [t]: [{ g: g.id }] }), D)[0].text, new RegExp(`^May skip ${termLabel(t)}`), at); assert.doesNotMatch(flat(cardLine({ g: g.id }, t, D)), /^(Probably|Usually)/, at);
  }
  assert.ok(n > 5, `${n} cases`);
});
test('the professor page and the course page call a course equally likely', () => {
  let n = 0; for (const p of D.profs) for (const t of AHEAD) for (const c of teachesNext(p, t, D)) { n++; assert.equal(c.chance, laterWords(D.group.get(c.g), t, D).chance, `${p.name}, ${c.g}, ${t}`); }
  assert.ok(n > 200);
});
test('a course that is only possible says so on its card, and the line on top counts it', () => {
  let n = 0; for (const g of D.groups) for (const t of AHEAD) { const s = me({ [t]: [{ g: g.id }] }), on = dependsOn({ g: g.id }, t, s, D); if (on?.k !== 'run' || g.yl) continue; const p = chance(g.fc[t.endsWith('03') ? 'fall' : 'spring']); if (p === 'Possible' && !/^(May skip|Not offered)/.test(on.text)) { n++; assert.match(on.text, /^Possible: (offered \d of|every other)/, `${g.id} ${t}`); } }
  assert.ok(n > 50);
  const u = { need: 83, have: 17, planned: 66 }, row = { id: 'pr', status: 'ontrack', have: 0, planned: 1, unsure: 'x' };
  assert.equal(summary({ units: u, open: [], rest: [row], may: 2 }), 'All planned, but 1 requirement is not certain and 2 courses may not run'); assert.equal(summary({ units: u, open: [], rest: [], may: 1 }), 'All planned, but 1 course may not run');
  const id = D.groups.find((g) => !g.yl && offYear(g, '202703', D)).id, full = (l) => reqsView(me({ 202701: [{ g: null, custom: 'A', kind: 'class', u: 14 }], 202703: [{ g: null, custom: 'B', kind: 'class', u: 12 }, ...l], 202801: [{ g: null, custom: 'C', kind: 'class', u: 14 }], 202803: [{ g: null, custom: 'D', kind: 'class', u: 13 }], 202901: [{ g: null, custom: 'E', kind: 'class', u: 14 }] }, { credit: { crim: true, pr: true, saw: true, sp: true, ccc: true, exp: 6, graded: 51 } }), D).sum;
  assert.match(full([{ g: id }]), /1 course may not run/); assert.doesNotMatch(full([]), /may not run/);
});
test('each requirement that My plan counts a course for stands on its page', () => {
  let n = 0; for (const g of D.groups) { const line = countsLine(g, D); for (const t of ['202701', ...AHEAD]) for (const prof of [null, ...new Set(g.off.flatMap((o) => o.prof))]) { if (t === '202701' && prof) continue;
    const e = { g: g.id, ...(prof && t !== '202701' && { prof }) }; for (const i of audit(me({ [t]: [e] }), D).items) if (['crim', 'torts', 'pr', 'exp', 'ccc'].includes(i.id) && i.courses?.some((c) => c.on && c.i != null && c.term === t)) { n++; assert.ok(line.includes(ALSO[i.id]), `${g.id} ${t} ${prof}: ${i.id} in "${line}"`); } } }
  assert.ok(n > 300); assert.equal(countsLine(D.group.get('comparative-constitutional-law'), D), 'Counts for professional responsibility and cross-cultural competency.'); assert.equal(countsLine(D.group.get('bankruptcy'), D), '');
});
test('a clinic that only prefers its former students is not closed to others', () => {
  const o = (title) => ({ title, en: 'clinic', t: '202701' }), note = ' Students may not be enrolled in both, whether as a fieldwork-only returning student, continuing student, or otherwise.';
  assert.equal(gate(o('Advanced A Clinic'), `<p>Preference given to second and third-year students who previously enrolled in the A Clinic in Spring 2026.${note}</p>`).only, false); assert.equal(gate(o('Advanced B Clinic'), `<p>Open only to students who have completed the B Clinic.${note}</p>`).only, true);
  const text = JSON.parse(readFileSync(new URL('../../site/data/desc-202701.json', import.meta.url), 'utf8')); // every one of next semester, so that a new wording is read by someone
  for (const x of D.byTerm.get('202701').filter((y) => y.en === 'clinic' && /^Advanced/.test(y.title) && text[y.crn])) { const plain = text[x.crn].replace(/<[^>]+>/g, ' '), says = wayTag(x, text[x.crn], '2027-01-01', { D, state: me() }); if (/preference given to [^.]*previously/i.test(plain)) assert.doesNotMatch(says ?? '', /^Only/, x.title); if (gate(x, text[x.crn]).only) assert.match(plain, /complet|prerequisite|returning students|were enrolled/i, x.title); }
});
test('dates with too few terms at the Law School say so', () => {
  const j = (grad, away) => tooFewTerms(me({}, { grad, joint: true, away }), D); assert.equal(j('202901', ['202703', '202801']), ' But you need 1 more term at the Law School to graduate.'); assert.equal(j('203001', ['202703', '202801', '202803']), ''); assert.equal(tooFewTerms(me({}, { grad: '202801' }), D), ' But you need 2 more terms at the Law School to graduate.'); assert.equal(tooFewTerms(me(), D), '');
});
