// The years before the online catalog, from Yale's printed bulletins (data/history.json, written by scripts/bulletins/match.mjs).
// Loaded only by the long-term Courses tab, course pages and professor pages, and kept apart from D: nothing here may reach
// next semester, saved plans, estimates, requirements or usual enrollment. A row is a class as planned, not proof that it ran.
import { loadJSON } from './data.js';
import { nextTermCode, termLabel } from './format.js';

const EV = [undefined, 'Exam Required', 'Paper Required', 'Exam with Paper Option', 'Exam and Paper Required'], EN = [undefined, 'permission', 'limited'], PDF = 'https://bulletin.yale.edu/sites/default/files/';
export function indexPast(j, D) {
  const group = new Map(), prof = new Map(), titles = j.groups.map((g) => (Array.isArray(g) ? g : [g, D.group.get(g)?.title ?? '']));
  const put = (m, k, make, o) => { let x = m.get(k); if (!x) m.set(k, (x = make())); x.off.push(o); };
  j.rows.forEach(([t, g, num, page, prof_, u, u2, ev, en, sec, title], i) => {
    const [id, name] = titles[g], o = { id: `${j.terms[t]}-p${i}`, t: j.terms[t], num: String(num), sec: sec ? String(sec) : '', g: id, title: title ? j.titles[title - 1] : name, prof: prof_.map((x) => j.profs[x]), ...(u ? { u } : {}), ...(u2 ? { u2 } : {}), ev: EV[ev], en: EN[en], m: [], req: [], past: true, href: `${PDF}${j.files[t]}#page=${page}` };
    put(group, id, () => ({ id, title: name, off: [], gone: !D.group.has(id) }), o); for (const n of o.prof) put(prof, n, () => ({ name: n, off: [] }), o);
  });
  return { terms: j.terms, group, prof };
}
let past = null, loading = null;
export const pastLoaded = () => past;
/** Resolves to {terms, group: Map(course id -> {id, title, off, gone}), prof: Map(name -> {off})}, or null when it did not load. */
export const loadPast = (D) => (loading ??= loadJSON('history.json').then((j) => (past = indexPast(j, D))).catch((e) => { console.warn(e); loading = null; return null; }));
/** "Every course from Fall 2001 to Spring 2027, except Fall 2016." codes: every term we have. */
export function spanWords(codes) {
  const l = [...codes].sort(), gaps = []; for (let t = l[0]; t < l.at(-1); t = nextTermCode(t)) if (!l.includes(t)) gaps.push(termLabel(t));
  return `Every course from ${termLabel(l[0])} to ${termLabel(l.at(-1))}${gaps.length ? `, except ${gaps.join(' and ')}` : ''}.`;
}
