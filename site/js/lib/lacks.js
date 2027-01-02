// What one saved copy holds that another does not, by name, so that nobody has to guess what loading a copy would cost. Pure, no DOM.
import { surnames, termLabel } from './format.js';
import { plansOf, schedLabel, shownScheds } from './store.js';
import { datesIn } from './plans.js';
import { ROOM, anyOf, clinicName, isTucked, offeringOf, roomOf, startOf, titleOf } from './planops.js';
export { nameAll } from './old.js';

/** Every course id in a saved state. */
export const idsOf = (s) => [...Object.keys(s.interest), ...Object.keys(s.notes), ...Object.values(s.sched).flatMap((x) => Object.values(x.g ?? {})), ...plansOf(s).list.flatMap((p) => Object.values(p.plan).flat().map((e) => !e.custom && e.g))].filter(Boolean);
const own = (e) => [e.u, e.prof, e.tag, e.gr].map((x) => x ?? '').join('|') + (e.ask ? ASK : ''), ASK = '?';
/** Where every course of a saved state stands: Map(name -> Map(place -> what the student noted)). A clinic is one course, and a yearlong one stands where it starts. */
function places(s, D) {
  const out = new Map(), put = (name, place, note = '') => { const m = out.get(name) ?? out.set(name, new Map()).get(name); m.set(place, note); };
  for (const [t, x] of Object.entries(s.sched)) if (t >= D.next) for (const c of new Set(x.list.flatMap((l) => l.picks))) {
    const o = D.offering.get(`${t}-${c}`), many = o?.prof.length && D.byTerm.get(t).some((y) => y.g === o.g && y !== o); put(o ? clinicName(titleOf(o, D)) + (many ? ` with ${surnames(o.prof)}` : '') : x.g?.[c] ? titleOf({ g: x.g[c] }, D) : `class ${c}`, termLabel(t), own(s.plan[t]?.find((e) => e.crn === c) ?? {})); }
  const term = (l, at, t) => { for (const e of l) if (!isTucked(e, l, D) && !(t && e.g && startOf(s, e.g, t, D))) put(e.custom || clinicName(titleOf(e, D)), at, own(t && t < D.next ? { ...e, prof: e.prof ?? offeringOf(e, t, D)?.prof?.join() } : e)); }; // in a finished term the section says who taught it
  for (const [t, l] of Object.entries(s.plan)) term(t === D.next ? l.filter((e) => !e.crn) : l, termLabel(t), t);
  const room = roomOf(s, D); for (const k of new Set(room.map((e) => e.season))) term(room.filter((e) => e.season === k), `${ROOM}, ${anyOf(k)}`); return out;
}
/** The state s with the version of this id on screen, if it has one: two devices may hold the same versions and each show another. */
function showing(s, id) {
  const { active, list, ...rest } = plansOf(s), i = list.findIndex((p) => p.id === id); if (i < 0 || i === active) return s;
  const no = ([, v]) => v === 'no', { interest = {}, room, season, dates } = list[i].want ?? {}, { room: r, season: q, ...prefs } = s.prefs, { grad, joint, away } = s.profile, here = Object.entries(s.interest);
  return { ...s, plan: list[i].plan, interest: { ...Object.fromEntries(here.filter(no)), ...interest }, prefs: { ...prefs, ...(room && { room }), ...(season && { season }) }, profile: dates ? datesIn(s, dates) : s.profile,
    plans: { ...rest, active: i, list: list.map((p, k) => (k === active ? { ...p, want: { ...p.want, interest: Object.fromEntries(here.filter((x) => !no(x))), room: r, season: q, dates: { grad, joint, away } } } : p)) } };
}
/** The things in `a` that are not in `b`: ["Evidence (Fall 2027)", "Your note on Torts"]. */
export function lacks(a, b, D) {
  { const { active, list } = plansOf(a); b = showing(b, list[active].id); }
  const A = places(a, D), B = places(b, D), out = [];
  for (const [name, at] of A) {
    const other = B.get(name), gone = [...at.keys()].filter((p) => !other?.has(p)), both = [...at].filter(([p]) => other?.has(p)).map(([p, v]) => [v, other.get(p)]), bare = (v) => v.replace(ASK, ''), took = both.some(([v, w]) => w.endsWith(ASK) && !v.endsWith(ASK)), noted = both.some(([v, w]) => bare(v) !== bare(w) && bare(v) !== '|||');
    if (gone.length) out.push(`${name} (${gone.join(', ')})`); else if (took) out.push(`your answer that you took ${name}`); else if (noted) out.push(`your professor, units or grading for ${name}`);
  }
  for (const [t, x] of Object.entries(b.sched)) if (x.done && a.sched[t]?.done) for (const e of b.plan[t] ?? []) if (e.ask && !(a.plan[t] ?? []).some((y) => (e.g ? y.g === e.g : y.custom === e.custom))) out.push(`no ${e.custom || clinicName(titleOf(e, D))} in ${termLabel(t)}`); // a "No", or it was never planned here
  // Another section of a course in a finished term, where both have a number: one alone may be filled in by the site, or never have been known.
  for (const [t, x] of Object.entries(a.sched)) if (x.done && b.sched[t]?.done) for (const e of a.plan[t] ?? []) { const one = (l) => { const m = (l ?? []).filter((y) => y.g && y.g === e.g); return m.length === 1 ? m[0].crn : null; }, [n, m] = [one(a.plan[t]), one(b.plan[t])]; if (n && m && n !== m) out.push(`your section of ${clinicName(titleOf(e, D))}`); }
  // A schedule whose classes are all there, but not together.
  const sets = (s) => (s.sched[D.next]?.list ?? []).map((l) => [...l.picks].sort().join()), had = new Set(sets(b)), all = new Set(sets(b).join().split(','));
  for (const [i, k] of sets(a).entries()) if (k && !had.has(k) && k.split(',').every((c) => all.has(c))) out.push(shownScheds(D.next, a).length > 1 ? schedLabel(D.next, i, a) : `your ${termLabel(D.next)} schedule as it is`);
  const names = (s) => shownScheds(D.next, s).map((i) => s.sched[D.next]?.list[i]).filter((l) => l?.picks.length).map((l) => l.name); for (const n of names(a)) if (n.length > 1 && !names(b).includes(n)) out.push(`the name “${n}” of a schedule`);
  const used = (s) => s.sched[D.next]?.active ?? 0; if (used(a) !== used(b) && shownScheds(D.next, a).length > 1) out.push(`${schedLabel(D.next, undefined, a)} as the one in use`);
  for (const [g, text] of Object.entries(a.notes)) if (b.notes[g] !== text) out.push(`your note on ${titleOf({ g }, D)}`);
  const pa = plansOf(a).list, pb = plansOf(b).list, wants = (p) => JSON.stringify(Object.entries(p.want?.interest ?? {}).sort()), text = (p) => JSON.stringify(Object.entries(p.plan).filter(([, l]) => l.length).sort().map(([t, l]) => [t, l.map((e) => e.g ?? e.custom)]));
  if (pa.length > 1) for (const [i, p] of pa.entries()) if (i !== plansOf(a).active && !pb.some((q) => text(q) === text(p) && wants(q) === wants(p))) out.push(`the plan “${p.name}”`);
  const when = (p, s) => { const d = p?.want?.dates && datesIn(s, p.want.dates); return d && JSON.stringify([d.grad, !!d.joint, d.away ?? []]); }; for (const [i, p] of pa.entries()) { const q = pb.find((x) => x.id === p.id); if (i !== plansOf(a).active && when(p, a) && when(q, b) && when(p, a) !== when(q, b)) out.push(`the dates of “${p.name}”`); }
  const paper = (s) => (s.sched[D.next]?.list ?? []).flatMap((l, i) => (l.paper ?? []).map((c) => i + c)); if (paper(a).some((x) => !paper(b).includes(x))) out.push('your choices of a paper');
  const said = (s) => s.bids[D.next]?.status ?? {}; if (Object.entries(said(a)).some(([c, v]) => said(b)[c] !== v)) out.push('your answers on seats');
  if (a.profile.start && (a.profile.start !== b.profile.start || a.profile.grad !== b.profile.grad)) out.push('your class year');
  const only = (f) => { const has = f(b).map(String); return f(a).some((x) => x && !has.includes(String(x))); };
  if (only(({ profile: p }) => [p.joint && 'joint', p.transfer && 'transfer', ...(p.away ?? [])])) out.push('your terms away, transfer or joint degree'); if (only((s) => Object.entries(s.profile.credit ?? {}))) out.push('the units you finished earlier');
  if (only((s) => Object.entries(s.interest).filter(([, v]) => v === 'no'))) out.push('the courses you do not want'); if (only((s) => Object.entries(s.prefs.blackletter ?? {}))) out.push('your choices on black letter');
  return out;
}
