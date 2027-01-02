// Course relations the catalog states in words: prerequisites, advanced clinics, seminar and fieldwork pairs, yearlong courses.
// Precision matters more than recall: a sentence counts only when it names a course we know, in the form of a rule.
// `node scripts/relations.mjs` prints every match with its sentence, for review by eye.
//   group.pre  [gid]  must be taken in an earlier term. group.preAny = 1 when any one of them is enough.
//   group.near 1       the course it asks for may also be taken in the same term
//   group.know text    what it asks for that is no course of ours, such as introductory economics
//   group.rec  [gid]  recommended, preferred or assumed, while the text says that it is not required. group.recWith = 1 when it is recommended for the same term
//   group.base gid    advanced clinic -> the first clinic (its seminar where seminar and fieldwork are listed apart)
//   offering.pair [crn]  sections to take in the same term. Several entries are alternatives (tracks): any one is enough.
//   offering.yl 1     yearlong: it goes on for a second term
//   group.yl {from?: 'fall'|'spring', u?}  yearlong when it last ran. from: new students start only in this season. u: the units of both terms together, where the student divides them
//   group.no 'n'|'a'|'p'  clinics that may not stand in one term with one of another letter: 'a' Legal Assistance, 'p' the Prosecution Externship, 'n' those whose text names these two
//   group.solo 1|2|3  a new student may not start another clinic in that term, may not be in any other, or is advised against starting one
//   group.early 1     its students are chosen before bidding
//   group.how text    how one gets into this clinic, where its latest description says so: the words of its panel (howIn), for the cards and lists that do not load descriptions
//   offering.saw, offering.sp 1|0  the description says that this paper can, or cannot, be written in the class
//   offering.evc      the catalog's own field for exam or paper, where the description says more and `ev` therefore has the whole answer (scripts/graded.mjs)
//   offering.wk 1     graded work that is neither exam nor paper, named only by the description
import { pathToFileURL } from 'node:url';
import { gradedBy } from './graded.mjs';
import { inMap } from '../site/js/lib/format.js';
import { denies } from '../site/js/lib/denies.js';
import { howIn } from '../site/js/lib/filters.js';

const plain = (html) => (html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&rsquo;|&#8217;|’/g, "'").replace(/&ndash;|&mdash;|[–—]/g, '-').replace(/\s+/g, ' ').replace(/ ([.,;:])/g, '$1').trim();
const sentences = (t) => t.split(/(?<=[.;!?]["”]?)\s+(?=["“]?[A-Z(])/);
const get = (m, id) => (m instanceof Map ? m.get(id) : inMap(m, id));

// A sentence that denies anything, or speaks of some students only, gives no prerequisite: "students who have not taken X" holds the words of one.
const LESS = /preference|preferred|priority|encouraged|helpful|useful|instead of|in lieu of|rather than|\bLL\.?M\b|\bJ\.?S\.?D\b|non-law|graduate and professional|prerequisite (?:only )?for (?:the )?(?:fieldwork|those)|\bonly for\b/i, NOT = { test: (s) => denies(s) || LESS.test(s) };
const PRE = [
  /^\W*(?:note:?\s*)?pre-?requisites?\s*:\s*(.+)/i,                                                    // Prerequisite: X.
  /^(.+?) (?:is|which is|are) (?:a |an )?pre-?requisites?\b/i,                                         // X is a prerequisite
  /(?:open|limited|restricted)(?: only)? to .*?(?:completed|have (?:previously )?taken|taken|previously enrolled in) (.+)/i, // Open only to students who have completed X
  /(?:students )?must (?:either )?have (?:previously )?(?:taken|completed) (.+)/i,
  /\b(?:enrollment in (.+? concurrent with .+)|(?:prior|previous) course in (.+)|background in (.+)),? is required\b/i, // A prior course in X is required
  /\bintended for students who have already completed (.+)/i,
  /^\W*knowledge of (.+) will be assumed/i,                                                           // Knowledge of X through the course Y or otherwise will be assumed
];
const REC = /\brecommended\b(?! for\b)/i, SOFT = /not a prerequisite[;,] it is preferred|(?<!\bno (?:prior |previous )?)familiarity with [^.]* will be assumed/i; // SOFT: advice in a sentence that also says it is not required. "Helpful, although not required" is less than advice, and is left to the description
const SAME_TERM = /co-?enrolled|taken in parallel|in parallel with|concurrent/i;
// What is asked for and is no course of ours. Another sentence of this kind that names nothing we know is printed as `unread`.
const KNOW = [[/course in introductory economics/i, 'introductory economics'], [/microeconomics or similar/i, 'microeconomics'], [/basic coding skills/i, 'basic coding skills']];
const YEAR = /\b(?:yearlong|year-long|full-year|all-year)\b[^.]{0,60}\b(?:course|offering|class|seminar|clinic|enroll|commit|and students)|\b(?:course|offering|class|clinic|seminar)(?: is| will be)?(?: a)? (?:yearlong|year-long|full-year)\b|two-term offering|must (?:be enrolled|enroll) (?:in|for) (?:both|two consecutive) (?:terms|semesters)|expected to (?:participate|enroll) for two semesters|two-semester requirement|begins in the fall and culminates in (?:the )?spring|continuation of the fall|enrolled in [^.]* in the previous fall term|simultaneously in both terms/i;
// In which season a yearlong course takes new students. Only what the description says: that one term is closed to them, or that the other one begins it or is carried over.
const FROM = { fall: /new students will not be (?:permitted|accepted|able)[^.]*\bspring|no new students[^.]*\bspring|continuation of the fall|in the previous fall term|(?:first \w+ weeks|start|beginning) of the fall|fall term section is open to new students|begins in the fall|enrolled in the fall (?:term )?will be added/i, spring: /new students will not be (?:permitted|accepted|able)[^.]*\bfall|no new students[^.]*\bfall|beginning in the spring/i };
const TOTAL = /earn a total of (\d+) units/i;
// Whether a paper of each kind can be written in a class. The catalog's own two ways of saying no are a no for every paper in the sentence. Any other denial, and a sentence that says no to one paper and something else of the other, means that nothing is known of them.
const SAW = /supervised analytic|\bSAW\b/i, SP = /substantial (?:paper|writing credit|or (?:supervised|SAW))/i, NO_CREDIT = /\bneither\b|credit will not be available/i, CREDIT = /credit (?:is |will be )?available|satisf(?:y|action)|fulfill the|qualify for|eligible for|for substantial|as either|substantial paper or saw|papers and saws will earn|for a substantial paper|writing a substantial paper|including SAW/i, APART = /supervised research|associated directed research|applicants should indicate|already completed|into their/i;
export function papersIn(all) { // {saw?: 1|0, sp?: 1|0} from the sentences of a description
  const out = {}, unsure = new Set(); for (const s of all) { const no = NO_CREDIT.test(s) && !/\b(?:unless|except|only)\b/i.test(s), yes = CREDIT.test(s) && !APART.test(s); if (no || yes) for (const [k, re] of [['saw', SAW], ['sp', SP]]) if ((re.test(s) || /\bpaper\b.*including SAW/i.test(s)) && out[k] !== 0) { if (!no && denies(s) || no && SAW.test(s) && SP.test(s) && /\b(?:but|while|whereas|although|though|however)\b/i.test(s)) unsure.add(k); else out[k] = no ? 0 : 1; } }
  for (const k of unsure) if (out[k] === 1) delete out[k]; return out;
}
const TOGETHER = /must be taken (?:simultaneously|together|in conjunction|concurrently)|must (?:also )?enroll (?:simultaneously )?in (?:both )?the (?:advanced )?seminar and|must (?:also )?be enrolled (?:simultaneously )?in (?:both )?(?:the )?|must also enroll in (?:a|the) fieldwork|is a co-?requisite|accepted[^.]*will be enrolled in both the seminar and|will (?:automatically be enrolled|be enrolled automatically) in the fieldwork|returning students who are also enrolled in/i;

// Which clinics may not be taken together, in the words of the catalog: "Students may not be enrolled in an LSO clinic and any of the following non-LSO clinics in the same semester: Legal Assistance (all versions); Prosecution Externship".
const APARTS = /may not (?:simultaneously )?(?:be enrolled|enroll) in (?:an LSO clinic|the [^.]*Clinic) and any of the following|may not simultaneously enroll in [^.]* and the Prosecution Externship/i;
const SOLO = [[1, /may not (?:begin|start) (?:the [^.]*? and any other|another) clinic/i], [2, /not permitted to concurrently enroll in their first semester of [^.]* and any other clinic/i], [3, /discourage students from starting more than one new clinic/i]];
const BUT = /\b(?:unless|except|no longer)\b/i; // these rules are denials themselves; only what takes them back leaves them open
const EARLY = /selection for this course takes place before|before limited-enrollment course bidding/i;
// Words that say which half of a clinic a listing is, or which track, but not which clinic.
const ADV = /^(\[?the\]? )?advanced\b/i;
const stem = (title) => title.replace(/^(\[?the\]? )?(advanced )?/i, '').replace(/[:,]? *(clinic)?[:,]? *\b(seminar|fieldwork)\b.*$/i, '').replace(/\bclinic\b.*$/i, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/gi, ' ').trim().toLowerCase();
// Phrases that name a subject rather than a listed title, and phrases that only look like one of our titles.
const SAID = [['secured transactions', 'secured-transactions'], ['administrative law', 'administrative-law'], ['corporate law', 'business-organizations'], ['immigration law', 'immigration-law'], ['TWAIL seminar', 'third-world-approaches-to-international-law-seminar'], ['intellectual property class', 'intellectual-property'], ['intellectual property class', 'copyright-law'], ['criminal law', 'criminal-law-and-administration'], ['criminal procedure', 'criminal-procedure-investigation'], ['criminal procedure', 'criminal-procedure-adjudication'], ['Introduction to the Regulatory State', ''], ['International Law and Foreign Relations in Practice', '']];
const half = (title) => (/\bfieldwork\b/i.test(title) ? 'field' : /\bseminar\b/i.test(title) ? 'sem' : '');
// First clinics whose title differs from the advanced one. Checked by hand against the descriptions.
const BASE = {
  'advanced-climate-animals-food-and-environment-law-and-policy-lab': 'climate-animals-food-and-environment-law-and-policy-lab',
  'advanced-federal-criminal-justice-clinic-fieldwork': 'criminal-justice-clinic-seminar',
  'advanced-san-francisco-affirmative-litigation-project': 'local-government-in-action-san-francisco-affirmative-litigation-project',
  'advanced-challenging-mass-incarceration-clinic-seminar': 'challenging-mass-incarceration-clinic-seminar',
  'advanced-international-refugee-assistance-project': 'international-refugee-assistance-project',
  'advanced-foreign-relations-and-international-law-in-practice': 'foreign-relations-and-international-law-in-practice',
  'advanced-housing-and-community-development-seminar': 'housing-clinic-seminar',
};

/** What a description speaks of, in simple words, next to what was found: for the monitor in facts.mjs. Words that YLS changed are still spoken of, but found no more. */
export function signs(html, o, g = {}) {
  const t = plain(html);
  return { found: { desc: t.length > 0, pre: Boolean(g.pre || g.know || g.rec || g.base), yl: o.yl === 1, half: Boolean(o.pair), paper: o.saw != null || o.sp != null },
    asked: { desc: false, pre: /prerequisite|must have (?:taken|completed)/i.test(t), yl: /year-?long|full-year|two-semester|two-term/i.test(t), half: /must (?:also )?(?:be enrolled|enroll) |co-?requisite|taken simultaneously|automatically be enrolled/i.test(t), paper: /supervised analytic|\bSAW\b|substantial (?:paper|writing)/i.test(t) } };
}

/** Fills in the relations. No single course may stop the others: what fails for one is left out for that one. -> [{id, why}] of those. */
export function relate(groupsIn, offerings, descById, log = () => {}) {
  const failed = new Map(), safe = (id, work) => { try { work(); } catch (e) { if (!failed.has(id)) failed.set(id, { id, why: e.message }); } };
  const groups = [...(groupsIn.values?.() ?? groupsIn)], byGroup = new Map(groups.map((g) => [g.id, g])), offs = new Map(groups.map((g) => [g.id, []]));
  for (const o of offerings) offs.get(o.g)?.push(o);
  const idOf = (o) => o.id ?? `${o.t}-${o.crn}`, text = (o) => plain(get(descById, idOf(o)));
  for (const l of offs.values()) l.sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));

  // Course names as they appear inside a sentence, longest first so that "Federal Criminal Law" is not read as "Criminal Law".
  const names = []; const add = (n, id) => { if (n.length > 4) names.push([n, id]); };
  for (const g of groups) {
    for (const t of new Set([g.title, ...offs.get(g.id).map((o) => o.title)])) { add(t, g.id); }
    if (/^torts and regulation/i.test(g.title)) add('Torts', g.id);
  }
  for (const g of groups) if (half(g.title) && !ADV.test(g.title)) { const s = g.title.replace(/:? *(seminar|fieldwork).*$/i, ''); if (!names.some(([n]) => n === s)) add(s, g.id); }
  for (const [n, id] of SAID) if (!id || byGroup.has(id)) names.push([n, id]);
  names.sort((a, b) => b[0].length - a[0].length);
  const named = (s, self) => { // [gid] in the order the sentence names them. Case counts: "property" in a sentence is not the course Property.
    let rest = s, prev = null; const hit = [];
    for (const [n, id] of names) { if (prev?.n === n) { if (id && id !== self) hit.push({ id, i: prev.i }); continue; } const i = rest.search(new RegExp('(?<![A-Za-z])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z])')); if (i < 0) continue; rest = rest.slice(0, i) + '#'.repeat(n.length) + rest.slice(i + n.length); prev = { n, i }; if (id && id !== self && !hit.some((x) => x.id === id)) hit.push({ id, i }); }
    return hit.sort((a, b) => a.i - b.i).map((x) => x.id);
  };

  const plainClinics = new Map(); // stem -> first clinic, the seminar when both halves are listed
  for (const g of groups) {
    if (/^(advanced|reading group)/i.test(g.title) || /evidence law and practice/i.test(g.title) || /directed research/i.test(g.title)) continue;
    const s = stem(g.title), was = plainClinics.get(s); if (!was || half(was.title) === 'field' || (half(was.title) === 'sem' && !half(g.title))) plainClinics.set(s, g);
  }
  for (const g of groups) safe(g.id, () => {
    delete g.pre; delete g.preAny; delete g.rec; delete g.recWith; delete g.near; delete g.know; delete g.base;
    const mine = offs.get(g.id), lastTerm = mine.at(-1)?.t, latest = mine.filter((o) => o.t === lastTerm); if (!latest.length) return;
    if (ADV.test(g.title) && !/directed research/i.test(g.title)) {
      const clinical = mine.at(-1).en === 'clinic' || /clinic|fieldwork|practicum|partnerships/i.test(g.title);
      const b = inMap(BASE, g.id) ?? (clinical && plainClinics.get(stem(g.title))?.id); if (b && byGroup.has(b)) { g.base = b; log('base', g.id, b); }
    }
    const pre = new Set(), rec = new Set(), given = (x) => offs.get(x).at(-1)?.req?.includes('first'); let any = false; // given: everyone has it from the first term
    for (const o of latest) for (const s of sentences(text(o))) {
      if (!NOT.test(s)) for (const re of PRE) {
        const m = re.exec(s); if (!m) continue; const said = m.slice(1).find(Boolean);
        const all = named(said, g.id).filter((x) => x !== g.base), ids = all.some((x) => !given(x)) ? all.filter((x) => !given(x)) : all; if (!ids.length || g.base) { const know = !g.base && KNOW.find(([k]) => k.test(s))?.[1]; if (know) { g.know = know; log('know', g.id, know, s); } else if (!g.base && /prerequisite/i.test(s)) log('unread', g.id, '', s); break; }
        if (SAME_TERM.test(s)) g.near = 1;
        if (ids.length > 1 && (/\bor\b/.test(said) || ids.every((x) => x.startsWith('torts')))) any = true; ids.forEach((x) => pre.add(x)); log('pre', g.id, ids.join(any ? ' | ' : ' + '), s); break;
      }
      if (((REC.test(s) && !/\bnot\b|\bno\b/i.test(s)) || SOFT.test(s)) && !half(g.title)) for (const x of named(s, g.id)) { rec.add(x); if (SAME_TERM.test(s)) g.recWith = 1; log('rec', g.id, x, s); }
    }
    if (pre.size) { g.pre = [...pre]; if (any && pre.size > 1) g.preAny = 1; }
    const r = [...rec].filter((x) => !pre.has(x) && x !== g.base); if (r.length) g.rec = r;
  });

  for (const g of groups) safe(g.id, () => { // what its latest text says. The other half and the advanced clinic share it: "whether as a student director, fieldwork-only returning student, continuing student, or otherwise"
    delete g.no; delete g.solo; delete g.early; delete g.how; const mine = offs.get(g.id), latest = mine.filter((o) => o.t === mine.at(-1)?.t && o.en === 'clinic'); if (!latest.length) return;
    if (mine.at(-1).en === 'clinic') { const how = howIn(get(descById, idOf(mine.at(-1)))); if (/^Needs/.test(how)) g.how = how; }
    const all = latest.flatMap((o) => sentences(text(o))), find = (re, out = BUT) => all.find((s) => re.test(s) && !out.test(s)), no = /^(?:advanced )?legal assistance\b/i.test(g.title) ? 'a' : /prosecution externship/i.test(g.title) ? 'p' : find(APARTS) ? 'n' : '';
    if (no) { g.no = no; log('no', g.id, no, find(APARTS)); } const solo = SOLO.find(([, re]) => find(re)); if (solo && !ADV.test(g.title)) { g.solo = solo[0]; log('solo', g.id, solo[0], find(solo[1])); } const soon = find(EARLY, { test: denies }); if (soon) { g.early = 1; log('early', g.id, 1, soon); }
  });
  for (const g of groups) { const b = g.base && byGroup.get(g.base); if (b?.no && !g.no && offs.get(g.id).at(-1)?.en === 'clinic') { g.no = b.no; log('no', g.id, b.no, `as ${b.id}`); } }

  const byTerm = new Map(); for (const o of offerings) { delete o.pair; delete o.yl; delete o.saw; delete o.sp; delete o.wk; if ('evc' in o) { o.ev = o.evc; delete o.evc; } byTerm.has(o.t) ? byTerm.get(o.t).push(o) : byTerm.set(o.t, [o]); }
  const link = (o, l, s) => { const c = l.map((x) => x.crn).filter((x) => x !== o.crn && !o.pair?.includes(x)); if (c.length) { (o.pair ??= []).push(...c); log('pair', `${o.t} ${o.g}`, l.map((x) => x.g).join(' | '), s); } };
  for (const o of offerings) safe(o.g, () => {
    const all = sentences(text(o)), y = all.find((s) => YEAR.test(s) && !denies(s)); if (y) { o.yl = 1; log('yl', `${o.t} ${o.g}`, '', y); }
    const w = papersIn(all); if (Object.keys(w).length) { Object.assign(o, w); log('paper', `${o.t} ${o.g}`, JSON.stringify(w), all.filter((x) => SAW.test(x) || SP.test(x)).join(' ')); }
    const a = gradedBy(get(descById, idOf(o)), o.ev); if (a.ev) { o.evc = o.ev ?? ''; o.ev = a.ev; } else if (a.other) o.wk = 1; if (a.why) log('graded', `${o.t} ${o.g}`, `${o.evc ?? o.ev ?? ''} => ${a.ev ?? 'other graded work'}`, a.why);
    const s = all.find((x) => TOGETHER.test(x) && !denies(x) && !/experiential credit/i.test(x)); if (!s) return;
    const adv = ADV.test(o.title), h = half(o.title), st = stem(o.title); if (adv && h === 'field' && !/\bboth\b/i.test(s)) return;
    const mates = byTerm.get(o.t).filter((x) => x.g !== o.g && !/evidence law/i.test(x.title + o.title) && stem(x.title) === st && ADV.test(x.title) === adv && /seminar|fieldwork|clinic/i.test(x.title) && half(x.title) !== h);
    if (mates.length && (h || mates.some((x) => half(x.title)))) { link(o, mates, s); if (!adv) for (const x of mates) link(x, [o], s); return; }
    const m = /must be taken in conjunction with (.+)/i.exec(s); if (m) { const ids = named(m[1], o.g); link(o, byTerm.get(o.t).filter((x) => ids.includes(x.g)), s); }
  });
  for (const o of offerings) safe(o.g, () => { const g = byGroup.get(o.g); if (!g || (!g.no && !g.solo) || offs.get(g.id).at(-1) !== o) return; for (const x of byTerm.get(o.t)) if (o.pair?.includes(x.crn) && x.pair?.includes(o.crn)) { const h = byGroup.get(x.g); if (g.no) h.no ??= g.no; if (g.solo) h.solo ??= g.solo; } });
  // Two halves of one clinic share the yearlong commitment.
  for (const o of offerings) if (o.yl && half(o.title)) for (const x of byTerm.get(o.t)) if (o.pair?.includes(x.crn) && x.pair?.includes(o.crn)) x.yl = 1;
  for (const g of groups) safe(g.id, () => { // what its last two yearlong terms say, when it was still yearlong the last time it ran
    delete g.yl; const mine = offs.get(g.id), last = mine.at(-1)?.t; if (!mine.some((o) => o.t === last && o.yl)) return;
    const ran = [...new Set(mine.filter((o) => o.yl).map((o) => o.t))].slice(-2), l = mine.filter((o) => ran.includes(o.t)), both = l.flatMap((o) => [o, ...byTerm.get(o.t).filter((x) => x.yl && half(o.title + x.title) && o.pair?.includes(x.crn))]), said = both.flatMap((o) => sentences(text(o)));
    const from = ['fall', 'spring'].filter((k) => said.some((s) => FROM[k].test(s))), total = l.flatMap((o) => sentences(text(o))).map((s) => TOTAL.exec(s)?.[1]).findLast(Boolean);
    g.yl = { ...(from.length === 1 && { from: from[0] }), ...(total && { u: +total }) }; log('year', g.id, JSON.stringify(g.yl), said.filter((s) => FROM.fall.test(s) || FROM.spring.test(s))[0] ?? '');
  });
  return [...failed.values()];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { readFile } = await import('node:fs/promises'), at = (f) => new URL('../site/data/' + f, import.meta.url), json = async (f) => JSON.parse(await readFile(at(f), 'utf8'));
  const core = await json('core.json'), desc = new Map(); for (const t of core.terms) for (const [crn, d] of Object.entries(await json(`desc-${t.code}.json`))) desc.set(`${t.code}-${crn}`, d);
  const seen = new Set(), only = process.argv[2];
  relate(core.groups, core.offerings, desc, (k, a, b, s = '') => { const key = k + a.replace(/^\d+ /, '') + b; if ((only && k !== only) || seen.has(key)) return; seen.add(key); console.log(`${k.padEnd(5)} ${a} -> ${b}${s ? `\n        ${s.slice(0, 200)}` : ''}`); });
}
