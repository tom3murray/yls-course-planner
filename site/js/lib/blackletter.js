// "Black letter" is our judgment call, never a catalog fact. Students can override it (prefs.blackletter).
import { update } from './store.js';
import { inMap } from './format.js';
import { curve } from './honors.js';
import { lastSize } from './sizes.js';

// Core doctrinal courses, matched against the whole course title.
const CORE = [
  '(advanced )?administrative law', 'advanced constitutional law(: .*)?', 'antitrust', 'bankruptcy', 'business organizations', 'civil procedure( ii)?', 'procedure i', 'commercial (law|transactions)',
  'conflict of laws', 'conflicts', 'constitutional law i', 'contracts i', 'copyright( law)?', '(corporate|partnership) taxation',
  'federal income taxation(: .*)?', '(u\\.s\\. )?international taxation', 'estate and gift taxation', 'criminal law( and administration( i)?)?',
  'criminal procedure: .*', 'employment (discrimination|and labor) law', 'environmental law( and policy)?', 'evidence', 'family law', 'federal courts',
  'federal and state courts in a federal system', 'federal jurisdiction', 'federal criminal law', 'federal indian law', 'first amendment',
  'immigration law', 'insurance law( and insurance tax law)?', 'intellectual property', 'patent law', 'trademark law', 'international law',
  'international business transactions', 'labor law', 'collective action in the workplace: .*', 'land use', 'legislation',
  'statutory interpretation in the regulatory state', 'local government law', 'property( and regulation)?', 'remedies', 'secured transactions',
  'securities regulation', 'law and regulation of (securities|banks) .*', 'torts( and regulation( i)?)?', '(wills, )?trusts and estates',
  'u\\.s\\. foreign relations and national security law',
];
const core = new RegExp('^(' + CORE.join('|') + ')$', 'i');
// Formats and subjects the fallback heuristic must not pick up.
const notDoctrine = /^(advanced|reading group)|clinic|fieldwork|seminar|directed|workshop|colloquium|practicum|accounting|finance|financial|history|philosophy|sexuality|economics|theory|theories/i;

export function guessBlackLetter(group) {
  const title = (group?.title ?? '').trim(); const o = group?.off?.at(-1);
  if (/directed (research|reading)|fieldwork|supervised/i.test(title)) return { v: false, why: 'It is research or fieldwork beside a course, not the course itself.' };
  if (core.test(title)) return !o || (!(o.u < 2) && (!o.ev || /exam/i.test(o.ev))) ? { v: true, why: 'It is on our list of core doctrinal courses.' }
    : { v: false, why: o.u < 2 ? 'The subject is on our list of core doctrinal courses, but this version is under 2 units.' : 'The subject is on our list of core doctrinal courses, but this version has no exam.' };
  if (o && !notDoctrine.test(title) && o.ev === 'Exam Required' && o.u >= 3 && o.en === 'open' && o.cap > 40)
    return { v: true, why: 'It is a large open-enrollment course of 3 or more units with a required exam.' };
  return { v: false, why: 'It is not on our list of core doctrinal courses and does not look like a large exam course.' };
}
export function isBlackLetter(group, state) {
  const own = inMap(state?.prefs?.blackletter, group?.id);
  return typeof own === 'boolean' ? { v: own, why: 'You set this yourself.', userSet: true } : { ...guessBlackLetter(group), userSet: false };
}
export const setBlackLetter = (store, gid, v) => (store?.update ?? update)('black letter', (s) => {
  const m = { ...s.prefs.blackletter };
  if (v == null) delete m[gid]; else m[gid] = !!v;
  s.prefs.blackletter = m;
});
const n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
export function balance(offerings, state) {
  const list = [...new Map((offerings ?? []).map((o) => [o.g, o])).values()];
  const blackLetter = list.filter((o) => isBlackLetter({ id: o.g, title: o.title, off: [o] }, state).v).length;
  const smallNoCap = list.filter((o) => /^Usually no/.test(curve(o, { last: lastSize(o) }).short)).length;
  const graded = list.filter((o) => o.gm !== 3).length;
  const exams = list.filter((o) => /^Exam (Required|with)/.test(o.ev ?? '')).length;
  const text = list.length
    ? `${n(blackLetter, 'course')} here ${blackLetter === 1 ? 'looks' : 'look'} like black letter (our estimate), ${n(smallNoCap, 'is a small class', 'are small classes')} usually without an Honors limit, ${graded} can be graded, and ${n(exams, 'has an exam', 'have exams')}. A common student tip, which many ignore, is about two black-letter courses a year with lighter courses beside them.`
    : 'Add courses to see how they balance.';
  return { blackLetter, smallNoCap, graded, exams, text };
}
