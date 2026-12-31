// Pure helpers for the "All of law school" board. Nothing here touches the DOM or the store.
// A plan entry is { g: groupId|null, crn?, u?, tag?: 'sp'|'saw'|'pr'|'exp', custom?: title, kind?: a KINDS key, the same words lib/requirements.js uses }.
import { nextTermCode, seasonOf, termLabel, chance } from './format.js';
import { isTransfer, isAway, termsOf, picksOf } from './store.js';
export { isTransfer, isAway };

export const REQUIRED = ['constitutional-law-i', 'contracts-i', 'procedure-i', 'torts-and-regulation-i', 'introduction-to-legal-analysis-and-writing'];
export const KINDS = { outside: 'Course outside the Law School', research: 'Supervised research or writing', reading: 'Supervised reading', student: 'Journal, moot court or other student activity', group: 'Reading group', field: 'Externship fieldwork', class: 'Law School course not in our list' };
export const TAGS = { sp: 'Substantial Paper', saw: 'SAW (Supervised Analytic Writing)', pr: 'Professional responsibility', exp: 'Experiential' };
export const TAG_SHORT = { sp: 'Substantial Paper', saw: 'SAW', pr: 'Professional responsibility', exp: 'Experiential' };
export const LOW = 12, HIGH = 16, BL_PER_YEAR = 2;
const WEAK = 0.25;

// ---- terms and years
export const addTerms = (code, n) => { let c = code; for (let i = 0; i < n; i++) c = nextTermCode(c); return c; };
const fallOf = (code) => (seasonOf(code) === 'fall' ? code : +code.slice(0, 4) - 1 + '03'); // the fall that opens this school year
export function classChoices(next) { // who is planning `next` right now
  const y = +fallOf(next).slice(0, 4);
  return ['1L', '2L', '3L'].map((label, i) => { const start = y - i + '03'; return { label, start, grad: addTerms(start, 5), text: `Started in ${termLabel(start)}` }; });
}
export function yearsOf(terms, transfer) { // [{label, terms}] grouped by school year
  const out = [];
  for (const t of terms) { const k = fallOf(t); if (out.at(-1)?.k !== k) { const n = out.length + 1 + (transfer ? 1 : 0); out.push({ k, label: n <= 3 ? n + 'L' : 'Year ' + n, terms: [] }); } out.at(-1).terms.push(t); }
  return out;
}
export const phase = (term, D) => (term < D.next ? 'taken' : term === D.next ? 'next' : 'future');

// ---- entries
export const prefill = (D) => REQUIRED.filter((g) => D.group.has(g)).map((g) => ({ g }));
export const sections = (g, term, D) => { const x = D.group.get(g); return x ? x.off.filter((o) => o.t === term) : []; };
export const offeringOf = (e, term, D) => { if (!e.g) return null; const s = sections(e.g, term, D); return (e.crn && s.find((o) => o.crn === e.crn)) || (s.length === 1 ? s[0] : null); };
// The listing an entry stands for: the chosen section, else that term's own listing, else the course's latest one.
export const listingOf = (e, term, D) => (e.g ? offeringOf(e, term, D) ?? sections(e.g, term, D)[0] ?? D.group.get(e.g)?.off.at(-1) ?? null : null);
// The only unit math in the site. v is what we count; max is higher while a variable-unit course (or a choice of sections) is still open.
export function unitsOf(e, term, D) { // {v, lo, hi, max}
  if (!e.g) { const v = Math.max(0, Number(e.u) || 0); return { v, lo: 0, hi: 8, max: v }; }
  const s = sections(e.g, term, D), one = offeringOf(e, term, D), from = one ? [one] : s.length ? s : [listingOf(e, term, D)];
  const lo = Math.min(...from.map((o) => o?.u ?? 3)), hi = Math.max(lo, ...from.map((o) => o?.u2 ?? o?.u ?? 3)), set = e.u != null && Number.isFinite(+e.u), v = set ? Math.min(hi, Math.max(lo, +e.u)) : lo;
  return { v, lo, hi, max: set ? v : hi };
}
export const rangeText = (lo, hi = lo) => `${lo === hi ? lo : `${lo}–${hi}`} ${lo === 1 && hi === 1 ? 'unit' : 'units'}`; // "8–9 units", the one way we write a range
export const makeEntry = (g, term, D) => { const s = sections(g, term, D); return s.length === 1 ? { g, crn: s[0].crn } : { g }; };
export const totalUnits = (list, term, D) => (list ?? []).reduce((n, e) => n + unitsOf(e, term, D).v, 0);
export const maxUnits = (list, term, D) => (list ?? []).reduce((n, e) => n + unitsOf(e, term, D).max, 0);
// What a term really holds. The plan's entries come first. A term that has started or is next and has none uses the picks of its active schedule.
// origin: 'plan' | 'schedule' | 'away' | 'before' (earlier than the student's start) | 'none'
export function readNext(s, D) { // the entries of next semester, for the board
  const t = D.next, picks = picksOf(t, undefined, s), left = (s.plan[t] ?? []).filter((e) => !(e.live && e.crn && !picks.includes(e.crn)));
  const out = [];
  for (const crn of picks) {
    const o = D.offering.get(`${t}-${crn}`); if (!o) continue;
    let i = left.findIndex((e) => e.g === o.g && e.crn === crn); if (i < 0) i = left.findIndex((e) => e.g === o.g && !picks.includes(e.crn));
    out.push({ ...(i < 0 ? {} : left.splice(i, 1)[0]), g: o.g, crn, live: 1 });
  }
  return [...out, ...left.filter((e) => !e.g || !out.some((x) => x.g === e.g))];
}
export function effectiveTerm(state, term, D) {
  const none = (origin) => ({ entries: [], origin }), { start } = state.profile;
  if (isAway(state, term)) return none('away');
  if (start && term < start) return none('before');
  if (term === D.next) { const entries = readNext(state, D); return entries.length ? { entries, origin: state.plan[term]?.length ? 'plan' : 'schedule' } : none('none'); }
  if (state.plan[term]?.length) return { entries: state.plan[term], origin: 'plan' };
  if (term > D.next) return none('none');
  const entries = picksOf(term, undefined, state).map((crn) => ({ crn, g: D.offering.get(`${term}-${crn}`)?.g })).filter((e) => e.g);
  return entries.length ? { entries, origin: 'schedule' } : none('none');
}
export function termUnits(state, term, D) { const { entries, origin } = effectiveTerm(state, term, D), lo = totalUnits(entries, term, D), hi = maxUnits(entries, term, D); return { entries, origin, lo, hi, text: rangeText(lo, hi) }; }
export const canonical = (g, D) => D.group.get(g)?.id ?? g; // an old id of a renamed course gives the current one
// Every term that can hold something: the student's own span, or any term with data while we do not know the start.
export const termCodes = (state, D) => { const span = termsOf(state); return span.length ? span : [...new Set([...Object.keys(state.plan), ...Object.keys(state.sched).filter((t) => t <= D.next)])].sort(); };
// Courses already taken: Map(group id -> the first term it was taken). Only terms before D.next.
export function takenMap(state, D) {
  const m = new Map(), { start } = state.profile;
  for (const t of termCodes(state, D)) {
    if (t >= D.next) continue; const { entries, origin } = effectiveTerm(state, t, D);
    for (const e of entries) if (e.g) { const g = canonical(e.g, D); if (!m.has(g)) m.set(g, t); }
    if (t === start && origin === 'none' && !isTransfer(state)) for (const g of REQUIRED) if (!m.has(g)) m.set(g, t);
  }
  return m;
}
export const titleOf = (e, D) => e.custom || D.group.get(e.g)?.title || 'Course no longer in the catalog';
export const chanceIn = (g, term, D) => (D.term.has(term) ? (sections(g, term, D).length ? 1 : 0) : D.group.get(g)?.fc?.[seasonOf(term)] ?? 0);

// The nearest other open term where this course has a clearly better chance. null when there is none.
export function betterTerm(g, term, terms, D) {
  const even = (p) => Math.min(p, 0.8); // a posted listing and a sure-looking estimate count the same here
  const here = chanceIn(g, term, D), at = terms.indexOf(term);
  const c = terms.filter((t) => t !== term && t >= D.next).map((t) => ({ t, p: even(chanceIn(g, t, D)), d: Math.abs(terms.indexOf(t) - at) })).filter((x) => x.p >= WEAK && x.p >= here + 0.25);
  const top = Math.max(0, ...c.map((x) => x.p)); // near ties go to the closest term, later before earlier
  return c.filter((x) => x.p >= top - 0.15).sort((a, b) => a.d - b.d || (a.t < b.t ? 1 : -1))[0]?.t ?? null;
}
// What we can say about a course in a term: a catalog fact when the term is posted, otherwise an estimate.
export function status(e, term, terms, D) {
  if (!e.g) return { k: 'custom', ok: true };
  if (!D.group.has(e.g)) return { k: 'gone', ok: false, warn: 'This course is no longer in our copy of the catalog.', to: null };
  if (D.term.has(term)) {
    const n = sections(e.g, term, D).length, l = termLabel(term);
    if (n) return { k: 'listed', ok: true, text: `Listed for ${l}`, n };
    const past = term < D.next;
    return { k: 'notlisted', ok: false, text: `Not listed for ${l}`, warn: past ? null : `The catalog does not list this course for ${l}.`, to: past ? null : betterTerm(e.g, term, terms, D) };
  }
  if (term < D.next) return { k: 'old', ok: true };
  const season = seasonOf(term), p = chanceIn(e.g, term, D), other = season === 'fall' ? 'spring' : 'fall', q = D.group.get(e.g).fc?.[other] ?? 0;
  const s = { k: 'estimate', p, text: `${chance(p)} in ${season}, estimate`, ok: p >= WEAK };
  if (!s.ok) { s.warn = q >= p + 0.25 ? `This course has usually been offered in ${other}, not ${season}.` : `This course may not be offered in ${season}.`; s.to = betterTerm(e.g, term, terms, D); }
  return s;
}
// Best open term for a course that is not placed yet: high chance first, then room under 16 units, then sooner.
export function bestTerm(g, state, terms, D) {
  let best = null; const open = terms.filter((t) => t >= D.next);
  open.forEach((t, i) => {
    const p = chanceIn(g, t, D); if (p < 0.05) return;
    const u = totalUnits(state.plan[t], t, D) + unitsOf({ g }, t, D).v;
    const score = p - Math.max(0, u - HIGH) * 0.12 - i * 0.04 - (t === terms[0] ? 1 : 0);
    if (!best || score > best.score) best = { t, p, score, over: u > HIGH, listed: D.term.has(t) };
  });
  return best;
}
export const placedIn = (state, terms) => { const m = new Map(); for (const t of terms) for (const e of state.plan[t] ?? []) if (e.g) m.has(e.g) ? m.get(e.g).push(t) : m.set(e.g, [t]); return m; };
export function shelf(state, terms, D) { // must/want courses with no term yet
  const placed = placedIn(state, terms), rank = { must: 0, want: 1 };
  return Object.entries(state.interest).filter(([g, v]) => v in rank && D.group.has(g) && !placed.has(g)).map(([g, v]) => ({ g, v, best: bestTerm(g, state, terms, D) }))
    .sort((a, b) => rank[a.v] - rank[b.v] || D.group.get(a.g).title.localeCompare(D.group.get(b.g).title));
}

// ---- changes (mutate the state passed in; call inside store.update)
export const add = (s, term, entry, at) => { const l = (s.plan[term] ??= []); at == null ? l.push(entry) : l.splice(at, 0, entry); };
export const remove = (s, term, i) => { s.plan[term]?.splice(i, 1); };
export function move(s, from, i, to, D) { // a section belongs to one term, so it is chosen again
  const [e] = s.plan[from]?.splice(i, 1) ?? []; if (!e) return;
  if (e.g && from !== to && s.plan[to]?.some((x) => x.g === e.g)) return; // already there: keep that one
  const { crn, ...rest } = e; add(s, to, from === to ? e : e.g ? { ...rest, ...makeEntry(e.g, to, D) } : e);
}

// ---- keeping the next term in step with the "Next semester" page
export function syncDiff(entries, picks, term, D) {
  const mine = (entries ?? []).filter((e) => e.g), off = mine.map((e) => offeringOf(e, term, D)), have = new Set(off.filter(Boolean).map((o) => o.crn));
  const real = picks.filter((c) => D.offering.has(term + '-' + c)), set = new Set(real);
  return { same: off.every((o) => o && set.has(o.crn)) && real.every((c) => have.has(c)), onlySched: real.filter((c) => !have.has(c)), onlyPlan: mine.filter((e, i) => !off[i] || !set.has(off[i].crn)), unchosen: mine.filter((e, i) => !off[i]) };
}
export function planFromSchedule(entries, picks, term, D) { // schedule wins; own items and settings stay
  const left = [...(entries ?? [])]; const out = [];
  for (const c of picks) {
    const o = D.offering.get(term + '-' + c); if (!o) continue;
    let i = left.findIndex((e) => e.g === o.g && e.crn === c); if (i < 0) i = left.findIndex((e) => e.g === o.g && !picks.includes(e.crn));
    const old = i < 0 ? null : left.splice(i, 1)[0]; out.push({ ...(old ?? {}), g: o.g, crn: c });
  }
  return [...out, ...left.filter((e) => !e.g)];
}
export const scheduleFromPlan = (entries, term, D) => [...new Set((entries ?? []).map((e) => offeringOf(e, term, D)?.crn).filter(Boolean))];

// ---- picker order
const LIKE = { must: 1, want: 0.6, maybe: 0.25, no: -1 };
const NARROW = /clinic|fieldwork|directed research|externship|project|reading group|rdggrp|forum|colloquium|workshop/i;
const standing = (g) => { const o = g.off.at(-1); return Math.min(new Set(g.off.map((x) => x.t)).size, 6) * 0.05 + (o ? Math.min(o.cap ?? 0, 80) / 80 * 0.4 : 0) - (NARROW.test(g.title) ? 0.4 : 0); }; // broad, recurring courses first
export function rankFor(term, state, D, groups) { // no groups given: browse, best first; given (search hits): keep offered ones first
  const placed = placedIn(state, Object.keys(state.plan)), first = term === state.profile.start && !isTransfer(state);
  return (groups ?? D.groups).map((g, i) => {
    const p = chanceIn(g.id, term, D), like = LIKE[state.interest[g.id]] ?? 0;
    return { g, p, placed: placed.get(g.id), s: groups ? (p >= WEAK ? 100 : 0) + like * 4 - i : p * 2 + like * 2 + standing(g) - (placed.has(g.id) ? 3 : 0) };
  }).filter((x) => groups || (x.p > 0.05 && state.interest[x.g.id] !== 'no' && (first || !x.g.off.at(-1)?.req.includes('first')))).sort((a, b) => b.s - a.s || a.g.title.localeCompare(b.g.title));
}

// ---- term footer
export function termWarnings(list, term, state, D) {
  const u = totalUnits(list, term, D), first = term === state.profile.start && !isTransfer(state), out = [];
  if (!list?.length) return out;
  if (u > HIGH && !first) out.push(`${u} units is over the usual limit of ${HIGH}.`);
  if (u < LOW) out.push(term < D.next ? `${u} units is under the usual minimum of ${LOW}. Add anything that is missing.` : `Add ${LOW - u} more unit${LOW - u === 1 ? '' : 's'} to reach the usual minimum of ${LOW}.`);
  return out;
}
