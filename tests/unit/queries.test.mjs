// What students type, and the courses that must come up: subjects, nicknames, careers, professors, slips. When one fails, the words of its subject in lib/search.js are wrong, not the query.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeSearch, SUBJECTS, isTopic, isShorthand } from '../../site/js/lib/search.js';
import { indexCore } from '../../site/js/lib/data.js';

const D = indexCore(JSON.parse(await readFile(new URL('../fixtures/core.json', import.meta.url)))), S = makeSearch(D);
// [query, the first one, others that match well, those that are only close and stand below]
const Q = [
  ['criminal', 'Criminal Law and Administration', ['Criminal Procedure: Investigation', 'Criminal Procedure: Adjudication', 'Criminal Justice Clinic: Seminar'], ['Prosecution Externship and Instruction', 'Capital Punishment: Race, Poverty, and Disadvantage', 'Sentencing', 'Challenging Mass Incarceration Clinic: Seminar']],
  ['criminal law', 'Criminal Law and Administration', ['Criminal Procedure: Investigation', 'White Collar Criminal Defense: Critical Issues and Strategies'], ['Prosecution Externship and Instruction']],
  ['crim', 'Criminal Law and Administration', ['Criminal Procedure: Adjudication'], ['Prosecution Externship and Instruction']],
  ['crim pro', /^Criminal Procedure/, ['Criminal Procedure: Investigation', 'Criminal Procedure: Adjudication']],
  ['prosecutor', 'Prosecution Externship and Instruction', [], ['Criminal Procedure: Investigation']],
  ['be a prosecutor', 'Prosecution Externship and Instruction'],
  ['public defender', /Mass Incarceration|Criminal Justice/, ['Criminal Justice Clinic: Seminar'], ['Criminal Procedure: Adjudication']],
  ['intellectual property', 'Intellectual Property', ['Copyright Law', 'Intellectual Property Transactions']],
  ['IP', 'Intellectual Property', ['Copyright Law']], ['ip law', 'Intellectual Property', ['Copyright Law']],
  ['trademark', 'Intellectual Property', ['Copyright Law']], ['patent law', 'Intellectual Property'], ['copyright', 'Copyright Law', ['Intellectual Property']],
  ['con law', 'Constitutional Law I', ['Comparative Constitutional Law'], ['First Amendment']],
  ['constitutional law', 'Constitutional Law I', [], ['First Amendment', 'Federal Courts']],
  ['biz orgs', 'Business Organizations'], ['corporations', 'Business Organizations'],
  ['business', 'Business Organizations', ['Corporate Taxation'], ['Antitrust', 'Securities Regulation', 'Bankruptcy']],
  ['corporate lawyer', 'Business Organizations'], ['big law', 'Business Organizations'],
  ['private equity', /Securities|Banks|Capital Markets/], ['startups', /^Entrepreneurship/, [], ['Business Organizations']],
  ['admin law', 'Administrative Law'], ['leg reg', 'Statutory Interpretation in the Regulatory State', ['Legislation']],
  ['fed courts', 'Federal Courts', [], ['Aggregate Litigation']], ['clerkship', 'Federal Courts'], ['scotus', 'Supreme Court Advocacy Clinic'],
  ['tax', /^Federal Income Tax/, ['Corporate Taxation', 'Partnership Taxation', 'Estate and Gift Taxation']], ['estate planning', 'Wills, Trusts and Estates'],
  ['evidence', 'Evidence'], ['evidence law', 'Evidence'], ['trial lawyer', /Trial/, ['Trial Practice'], ['Evidence']], ['litigator', /Litigat|Trial/, ['Trial Practice', 'Aggregate Litigation'], ['Evidence', 'Federal Courts']],
  ['environmental law', /^Environmental Law/, ['Climate Change Policy and Perspectives'], ['Energy Law (Electricity)']], ['climate change', 'Climate Change Policy and Perspectives', [], ['Energy Law (Electricity)']],
  ['health law', 'Health Law', ['Public Health Law', 'Medical Legal Partnerships'], ['Food and Drug Administration Law and Policy']], ['bioethics', 'Bioethics and Law: Seminar'],
  ['immigration law', 'Immigration Law', ['International Refugee Assistance Project']], ['asylum', 'Immigration Law', ['International Refugee Assistance Project']],
  ['human rights', /Human Rights/, ['International Human Rights Law', 'Lowenstein International Human Rights Clinic'], ['International Refugee Assistance Project']],
  ['international law', 'International Law', ['Comparative Law', 'International Business Transactions']], ['law of war', /War|Humanitarian/, ['International Humanitarian Law']],
  ['national security', /Security/, ['U.S. Foreign Relations and National Security Law', 'Intelligence Law'], ['Cybersecurity Policy and Law']],
  ['AI', /\bAI\b|Artificial|Language Models/, ['Regulating Artificial Intelligence']], ['tech law', /Technology|Internet|Cyber/, ['Regulating Artificial Intelligence', 'Cybersecurity Policy and Law']], ['privacy', 'Privacy and Data Governance', [], ['Cybersecurity Policy and Law']],
  ['housing law', /Housing/, ['Housing Clinic: Seminar'], ['Property']], ['real estate', 'Property', ['Land Use'], ['Secured Transactions']],
  ['labor law', 'Employment and Labor Law', ['Worker and Immigrant Rights Advocacy Clinic: Seminar']], ['employment discrimination', 'Theory and Practice of Workplace Discrimination Law', [], ['Employment and Labor Law']],
  ['family law', 'Family Law'], ['abortion', /Reproductive/], ['lgbtq', /LGBTQ/, ['Law and Sexuality']], ['race', /Race/, ['Critical Race Theory'], ['Civil Rights Advocacy Clinic']],
  ['voting rights', 'Election Law'], ['free speech', 'First Amendment', ['Media Freedom and Information Access Clinic']], ['religion', /Relig/, ['Free Exercise Clinic: Seminar']],
  ['death penalty', /^Capital Punishment/], ['police', 'Criminal Procedure: Investigation', ['Policing, Law, and Policy Clinic']], ['native american law', 'Federal Indian Law'], ['guns', /^Gun Violence/],
  ['legal history', /History/, ['American Legal History', 'History of the Common Law', 'Roman Law']], ['jurisprudence', /Jurisprudence/, ['Foundations of American Legal Thought']], ['lpe', 'Law and Political Economy'],
  ['legal writing', /Writing/, ['Persuasive Writing']], ['oral argument', /Advocacy/, ['Advanced Appellate Litigation Project']], ['negotiation', /Negotiat/], ['contract drafting', /Transactions/, ['Negotiating and Drafting Commercial Transactions']],
  ['ethics', 'Professional Responsibility'], ['MPRE', 'Professional Responsibility', [], ['American Legal Profession']], ['class action', 'Aggregate Litigation'], ['medical malpractice', /^Torts/], ['accounting', 'Financial Accounting'],
  ['amar', 'Advanced Constitutional Law: A Second Look', ['Federal Courts']], ['kapczynski', 'Intellectual Property'], ['balkan', 'First Amendment'],
  ['criminl', 'Criminal Law and Administration', [], ['Prosecution Externship and Instruction']], ['intelectual property', 'Intellectual Property', ['Copyright Law']], ['constituional law', 'Constitutional Law I'], ['bankrupcy', 'Bankruptcy'], ['enviromental', /^Environmental Law/], ['immigraton', 'Immigration Law'],
];
test(`${Q.length} ordinary searches find what the student means, and say what is only close`, () => {
  assert.ok(Q.length >= 60); const wrong = [];
  for (const [q, first, well = [], close = []] of Q) {
    const l = S.groups(q), loose = S.loose(q), names = l.filter((g) => !loose.has(g)).map((g) => g.title), far = l.filter((g) => loose.has(g)).map((g) => g.title);
    if (!(first instanceof RegExp ? first.test(names[0] ?? '') : names[0] === first)) wrong.push(`${q}: first is ${names[0]}`);
    for (const t of well) if (!names.includes(t)) wrong.push(`${q}: no ${t}`); for (const t of close) if (!far.includes(t)) wrong.push(`${q}: ${t} is ${names.includes(t) ? 'not apart' : 'missing'}`);
  }
  assert.deepEqual(wrong, []);
});
test('what is only close never stands above what matches well, in all years and in one term', () => {
  for (const [q] of Q) for (const t of [undefined, D.next]) { const l = t ? S.offerings(t, q) : S.groups(q), loose = S.loose(q, t), at = l.findIndex((x) => loose.has(x)); if (at >= 0) assert.ok(l.slice(at).every((x) => loose.has(x)), `${q} ${t}`); }
});
test('every subject to look around in is a topic, and together they reach most of the classes', () => {
  const seen = new Set(); for (const s of SUBJECTS) { assert.ok(isTopic(s), s); const l = S.groups(s); assert.ok(l.length > 5, s); for (const g of l) seen.add(g); }
  const all = D.groups.filter((g) => g.fc && Math.max(g.fc.fall, g.fc.spring) > 0.25), out = all.filter((g) => !seen.has(g)); assert.ok(out.length / all.length < 0.2, out.map((g) => g.title).join('; '));
});
test('a word inside another word is no match where the word itself is', () => { assert.ok(!S.groups('labor').some((g) => /collabor/i.test(g.title))); assert.ok(!S.groups('consumer').some((g) => /Antisemitism/.test(g.title))); assert.ok(isShorthand('IP')); });

// ---- one answer on every page, with a reason
const live = async (f) => JSON.parse(await readFile(new URL(`../../site/data/${f}`, import.meta.url)));
const reading = async (fn) => { const was = globalThis.fetch; globalThis.fetch = async (u) => { const t = await readFile(new URL(u)); return { ok: true, json: async () => JSON.parse(t) }; }; try { const L = indexCore(await live('core.json')); return await fn(L, makeSearch(L)); } finally { globalThis.fetch = was; } };
test('what the list of next semester finds, by title or by description, the list of all years finds too', () => reading(async (L, S) => {
  const all = L.terms.map((t) => t.code); for (const q of [...Q.map(([q]) => q), 'climate', 'literature', 'film', 'water', 'housing', 'insurance', 'insanity defense', 'no exam', 'credit/fail', 'tax paper']) {
    const had = new Set(S.groups(q).map((g) => g.id)), read = S.wantsDesc(q); if (read) for (const x of await S.searchDesc(all, q)) had.add(L.group.get(x.o.g).id);
    for (const o of [...S.offerings(L.next, q), ...(read ? (await S.searchDesc([L.next], q)).map((x) => x.o) : [])]) assert.ok(had.has(L.group.get(o.g).id), `${q}: ${o.title}`);
  }
}));
test('the builder finds for an interest what Courses finds', () => reading(async (L, S) => {
  const { interests } = await import('../../site/js/lib/interests.js'); for (const q of ['clerkship', 'climate', 'literature', 'film', 'human rights', 'criminal justice', 'paper', 'no exam']) {
    let done; const wait = new Promise((ok) => { done = ok; }), read = interests({ D: L, S, onRead: () => done() }); if (read(q)[0].wait) await wait; const [x, ...more] = read(q); assert.equal(more.length, 0, q);
    const here = new Set([...S.offerings(L.next, q), ...(S.wantsDesc(q) ? (await S.searchDesc([L.next], q)).map((y) => y.o) : [])].map((o) => o.crn)); assert.ok(x.crns.every((c) => here.has(c)), q);
  }
}));
test('a clerkship: the classes older students name, each with the reason', () => {
  const l = S.offerings(D.next, 'clerkship'), why = S.why('clerkship'); assert.match(l[0].title, /^Federal Courts/); for (const t of ['Evidence', 'Administrative Law']) assert.ok(l.some((o) => o.title === t), t);
  assert.ok(l.every((o) => why(o.title) === 'Often advised before a clerkship')); assert.equal(S.goal('clerkship'), 'Often advised before a clerkship'); assert.equal(S.goal('climate'), '');
});
test('no exam, credit/fail and graded ask the record of a class and never its description', async () => {
  const { workWords } = await import('../../site/js/lib/format.js'), { gradeRecord } = await import('../../site/js/lib/grading.js'), sure = (q) => { const far = S.loose(q, D.next); return S.offerings(D.next, q).filter((o) => !far.has(o)); }; 
  assert.ok(sure('no exam').length > 50); assert.ok(sure('no exam').every((o) => !/exam/i.test(workWords(o)))); assert.ok([...S.loose('no exam', D.next)].every((o) => workWords(o) === 'Exam or paper'), 'what has a choice stands below');
  for (const q of ['credit/fail', 'pass/fail', 'Credit fail classes', 'not graded']) { const l = S.offerings(D.next, q); assert.ok(l.length > 5, q); assert.ok(l.every((o) => o.gm === 3), q); assert.equal(S.wantsDesc(q), false); }
  assert.ok(S.offerings(D.next, 'graded').every((o) => o.gm !== 3)); for (const g of S.groups('credit/fail')) assert.match(gradeRecord(g.id, D).v, /cf|some/);
  assert.ok(S.groups('tax no exam').every((g) => /tax/i.test(g.title))); assert.ok(S.groups('kahan exam').length); assert.deepEqual(S.people('kahan exam'), ['Dan Kahan']);
});
test('an ordinary word is no slip for a name', () => { for (const q of ['novel', 'faith', 'career', 'news', 'teaching']) assert.deepEqual(S.people(q), [], q); assert.ok(!S.groups('novel').some((g) => /Tax/.test(g.title))); assert.ok(!S.groups('sports').length, 'a film is no answer to sports'); });

// ---- round 50: sixty things a first-time student types, in the words they use. [query, the first one]
const SAID = [
  ['crim law', /^Criminal Law and/], ['crim proc', /^Criminal Procedure/], ['civ pro', /^Procedure I$/], ['civ proc', /^Procedure I$/], ['conlaw', /^Constitutional Law I$/], ['con law 2', /Constitution/], ['bizorgs', /^Business Org/], ['biz org', /^Business Org/], ['corporate law', /^Business Org/], ['admin', /^Administrative Law$/],
  ['fed tax', /^Federal Income Tax/], ['tax law', /^Federal Income Tax/], ['tax laws', /^Federal Income Tax/], ['corp tax', /^Corporate Tax/], ['t&e', /^Wills, Trusts/], ['wills', /^Wills, Trusts/], ['sec reg', /^Securities Reg/], ['PR', /^Professional Resp/], ['legal ethics', /^Professional Resp/], ['M&A', /Merger/],
  ['evidance', /^Evidence$/], ['constitutinal law', /Constitution/], ['bankrupcy', /^Bankruptcy$/], ['negociation', /Negotiat/], ['proffessional responsibility', /^Professional Resp/], ['coporate', /^Business Org/], ['anti-trust', /^Antitrust$/],
  ['akhil', /Constitution|Federal Courts/], ['harold', /Rule of Law/], ['judith', /Liman/], ['abbe', /Medical Legal|Health/], ['bill eskridge', /^Statutory Interp|^AI and/], ['oona', /International Law/], ['gerkin', /San Francisco/], ['kapzinski', /^Intellectual Property$/], ['resnick', /Liman/], ['amy chua', /^International Business/], ['john witt', /Legal History|Legal Theory/], ['professor gluck', /Medical Legal|Health/],
  ['immigration clinic', /Immigrant Rights/], ['immigrant clinics', /Immigrant Rights/], ['housing clinic', /^Housing Clinic/], ['prison clinic', /Mass Incarceration/], ['veterans clinic', /^Veterans/], ['startup clinic', /^Entrepreneurship/], ['environmental clinic', /^Environment/], ['supreme court clinic', /^Supreme Court Adv/], ['education clinic', /^Access to Law School/], ['criminal justice clinic', /^Criminal Justice Clinic/],
  ['clinics', /Clinic/], ['workshop', /Workshop/], ['workshops', /Workshop/], ['seminars', /Seminar/], ['reading groups', /^Reading Group/], ['reading group on race', /^Reading Group/], ['practicums', /Practicum/], ['policy labs', /Policy Lab/], ['first year', /I$|^Criminal Law and/], ['1L classes', /I$|^Criminal Law and/], ['war powers', /National Security|Diplomacy/], ['a class on sentencing', /Sentencing/], ['capital punishment', /^Capital Punishment/], ['supreme court', /Supreme Court/],
];
test(`${SAID.length} more searches in a student's own words`, () => { assert.ok(SAID.length >= 60); assert.deepEqual(SAID.flatMap(([q, re]) => { const [g] = S.groups(q); return g && re.test(g.title) ? [] : [`${q}: ${g?.title}`]; }), []); });
test('one or many is the same search', () => {
  for (const w of ['workshop', 'seminar', 'clinic', 'reading group', 'practicum', 'colloquium', 'tax law', 'externship', 'institution', 'power', 'transaction']) { const more = w.replace(/y$/, 'ie') + 's', set = (q) => S.groups(q).map((g) => g.id).sort(), has = S.groups(w).length; assert.ok(has, w); assert.deepEqual(set(more), set(w), w); assert.equal(S.wantsDesc(more), S.wantsDesc(w), w); }
  assert.ok(!S.groups('news').some((g) => /New Zealand/.test(g.title)), 'news is not many of new');
});
test('a clinic is found as one, also where its title does not say so, and nothing else is', async () => {
  const { partOfCourse } = await import('../../site/js/lib/filters.js'), clinic = (x) => partOfCourse(x.title, x.off ?? [x]) === 1;
  for (const q of ['clinic', 'clinics']) { const l = S.groups(q); assert.ok(l.every(clinic)); assert.deepEqual(D.groups.filter((g) => clinic(g) && !l.includes(g)).map((g) => g.title), []); const now = S.offerings(D.next, q); assert.ok(now.every(clinic)); assert.equal(now.length, D.byTerm.get(D.next).filter(clinic).length); }
  assert.ok(S.groups('immigration clinic').some((g) => /^International Refugee Assistance Project/.test(g.title))); assert.ok(S.groups('prison clinic').every(clinic), 'a reading group is no clinic');
  const none = S.groups('tax clinic'), far = S.loose('tax clinic'); assert.ok(none.length && none.every((g) => far.has(g)), 'there is none, so tax classes are only close');
});
test('hands-on units and first-year classes are read from the record', () => {
  const sure = (q, t) => { const far = S.loose(q, t); return (t ? S.offerings(t, q) : S.groups(q)).filter((x) => !far.has(x)); };
  for (const q of ['experiential', 'hands-on']) { assert.ok(sure(q, D.next).length > 20); assert.ok(sure(q, D.next).every((o) => o.req.includes('exp'))); assert.equal(S.wantsDesc(q), false); }
  assert.ok(S.groups('first year').every((g) => g.off.some((o) => o.req.includes('first')))); assert.ok(!S.groups('first year').some((g) => /Amendment/.test(g.title)));
});
test('a workshop that only its description names is found, and a class that only holds workshops is not', () => reading(async (L, S) => {
  const all = L.terms.map((t) => t.code), of = async (q, t) => (await S.searchDesc(t, q)).map((x) => x.o.title);
  for (const q of ['workshop', 'workshops']) { assert.ok(S.wantsDesc(q)); const l = await of(q, all); for (const t of [/^Law, Economics, and Organization/, /Pleadings Stage/, /^Pathways to Decarbonization/]) assert.ok(l.some((x) => t.test(x)), `${q} ${t}`); assert.ok(!l.some((x) => /Reentry|Access to Law School|Community Lawyering/.test(x)), l.join('; ')); }
  for (const x of await S.searchDesc(all, 'workshop')) assert.match(x.quote()[1], /workshop$/i); assert.ok(new Set(await of('seminar', all)).size > 40);
}));
test('words that are no name find no professor, and two short words do not find half of the catalog', () => { assert.deepEqual(S.profs('no exam'), []); assert.ok(S.profs('kahan exam').length); assert.ok(S.groups('pro bono').length < 5); assert.ok(S.groups('bar exam').length < 5); });
test('the builder keeps one interest whole, also with a slip in it', async () => { const { splitInterests } = await import('../../site/js/lib/interests.js'); for (const q of ['proffessional responsibility', 'immigration clinic']) assert.deepEqual(splitInterests(q, { D, S }), [q]); assert.equal(splitInterests('immigration housing', { D, S }).length, 2); });
