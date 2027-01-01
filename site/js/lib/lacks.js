// What one saved copy holds that another does not, by name, so that nobody has to guess what loading a copy would cost. Pure, no DOM.
import { surnames, termLabel } from './format.js';
import { plansOf, schedLabel, shownScheds } from './store.js';
import { ROOM, clinicName, isTucked, roomOf, startOf, titleOf } from './planops.js';
import { loadOld, readOld } from './old.js';

/** Gives every course of these ids a name, also one that left the catalog long after the copy was made: from the record of old courses, or else from its id, which spells the title. */
export async function nameAll(D, ids) {
  await loadOld(D, ids); const lost = ids.filter((g) => g && !D.group.has(g) && !D.old?.has(g));
  if (lost.length) for (const [g, x] of readOld(Object.fromEntries(lost.map((g) => [g, 0])))) (D.old ??= new Map()).set(g, x);
}
/** Every course id in a saved state. */
export const idsOf = (s) => [...Object.keys(s.interest), ...Object.keys(s.notes), ...Object.values(s.sched).flatMap((x) => Object.values(x.g ?? {})), ...plansOf(s).list.flatMap((p) => Object.values(p.plan).flat().map((e) => !e.custom && e.g))].filter(Boolean);
const own = (e) => [e.u, e.prof, e.tag].map((x) => x ?? '').join('|');
/** Where every course of a saved state stands: Map(name -> Map(place -> what the student noted)). A clinic is one course, and a yearlong one stands where it starts. */
function places(s, D) {
  const out = new Map(), put = (name, place, note = '') => { const m = out.get(name) ?? out.set(name, new Map()).get(name); m.set(place, note); };
  for (const [t, x] of Object.entries(s.sched)) if (t >= D.next) for (const c of new Set(x.list.flatMap((l) => l.picks))) {
    const o = D.offering.get(`${t}-${c}`), many = o?.prof.length && D.byTerm.get(t).some((y) => y.g === o.g && y !== o); put(o ? clinicName(titleOf(o, D)) + (many ? ` with ${surnames(o.prof)}` : '') : x.g?.[c] ? titleOf({ g: x.g[c] }, D) : `class ${c}`, termLabel(t)); }
  const term = (l, at, t) => { for (const e of l) if (!isTucked(e, l, D) && !(t && e.g && startOf(s, e.g, t, D))) put(e.custom || clinicName(titleOf(e, D)), at, own(e)); };
  for (const [t, l] of Object.entries(s.plan)) term(t === D.next ? l.filter((e) => !e.crn) : l, termLabel(t), t);
  term(roomOf(s, D), ROOM); return out;
}
/** The things in `a` that are not in `b`: ["Evidence (Fall 2027)", "Your note on Torts"]. */
export function lacks(a, b, D) {
  const A = places(a, D), B = places(b, D), out = [];
  for (const [name, at] of A) {
    const other = B.get(name), gone = [...at.keys()].filter((p) => !other?.has(p)), noted = [...at].filter(([p, v]) => other?.has(p) && other.get(p) !== v && v !== '||').map(([p]) => p);
    if (gone.length) out.push(`${name} (${gone.join(', ')})`); else if (noted.length) out.push(`your professor or units for ${name}`);
  }
  // A schedule whose classes are all there, but not together.
  const sets = (s) => (s.sched[D.next]?.list ?? []).map((l) => [...l.picks].sort().join()), had = new Set(sets(b)), all = new Set(sets(b).join().split(','));
  for (const [i, k] of sets(a).entries()) if (k && !had.has(k) && k.split(',').every((c) => all.has(c))) out.push(shownScheds(D.next, a).length > 1 ? schedLabel(D.next, i, a) : `your ${termLabel(D.next)} schedule as it is`);
  for (const [g, text] of Object.entries(a.notes)) if (b.notes[g] !== text) out.push(`your note on ${titleOf({ g }, D)}`);
  const pa = plansOf(a).list, pb = plansOf(b).list, wants = (p) => JSON.stringify(Object.entries(p.want?.interest ?? {}).sort()), text = (p) => JSON.stringify(Object.entries(p.plan).filter(([, l]) => l.length).sort().map(([t, l]) => [t, l.map((e) => e.g ?? e.custom)]));
  if (pa.length > 1) for (const [i, p] of pa.entries()) if (i !== plansOf(a).active && !pb.some((q) => text(q) === text(p) && wants(q) === wants(p))) out.push(`the plan “${p.name}”`);
  const paper = (s) => (s.sched[D.next]?.list ?? []).flatMap((l, i) => (l.paper ?? []).map((c) => i + c)); if (paper(a).some((x) => !paper(b).includes(x))) out.push('your choices of a paper');
  const said = (s) => s.bids[D.next]?.status ?? {}; if (Object.entries(said(a)).some(([c, v]) => said(b)[c] !== v)) out.push('your answers on seats');
  if (a.profile.start && (a.profile.start !== b.profile.start || a.profile.grad !== b.profile.grad)) out.push('your class year');
  const only = (f) => { const has = f(b).map(String); return f(a).some((x) => x && !has.includes(String(x))); };
  if (only(({ profile: p }) => [p.joint && 'joint', p.transfer && 'transfer', ...(p.away ?? [])])) out.push('your terms away, transfer or joint degree'); if (only((s) => Object.entries(s.profile.credit ?? {}))) out.push('the units you finished earlier');
  if (only((s) => Object.entries(s.interest).filter(([, v]) => v === 'no'))) out.push('the courses you do not want'); if (only((s) => Object.entries(s.prefs.blackletter ?? {}))) out.push('your choices on black letter');
  return out;
}
