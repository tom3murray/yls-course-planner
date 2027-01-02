// "Black letter" is our judgment call, never a catalog fact. Students can override it (prefs.blackletter).
import { update } from './store.js';
import { inMap } from './format.js';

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

function guess(group) {
  const title = (group?.title ?? '').trim(), o = group?.off?.at(-1);
  if (/directed (research|reading)|fieldwork|supervised/i.test(title)) return false;
  if (core.test(title)) return !o || (!(o.u < 2) && (!o.ev || /exam/i.test(o.ev)));
  return !!o && !notDoctrine.test(title) && o.ev === 'Exam Required' && o.u >= 3 && o.en === 'open' && o.cap > 40; // a large open course with an exam
}
/** v: is it black letter? userSet: the student said so. */
export function isBlackLetter(group, state) {
  const own = inMap(state?.prefs?.blackletter, group?.id);
  return typeof own === 'boolean' ? { v: own, userSet: true } : { v: guess(group), userSet: false };
}
export const setBlackLetter = (store, gid, v) => (store?.update ?? update)('black letter', (s) => {
  const m = { ...s.prefs.blackletter };
  if (v == null) delete m[gid]; else m[gid] = !!v;
  s.prefs.blackletter = m;
});
