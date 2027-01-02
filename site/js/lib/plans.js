// Several versions of the long-term plan, so that a "what if" never costs a student the plan they have. Loaded with My plan and a shared plan.
// Each version has its own later terms, its own "Want to take" and its own dates: graduation, joint degree and terms away. Next semester is one schedule, the same in all of them, and so are the finished terms.
// state.plan, state.interest and state.prefs.room belong to the plan on screen. The others wait in state.plans.list[i]: { id, name, plan,
//   want: its "Want to take" and its dates ({ interest, room, season, dates: { grad, joint, away, solo } }; the first term, a transfer and earlier credit are facts about the student, the same in all), seen: { groupId: crn }, next semester's classes as it last knew them }.
import { catalog, freeName, get, gidOf, isAway, isTransfer, laterOf, MAX_PLANS, once, onNext, picksOf, planName, plansOf, sync, toRoom, twoOf, update } from './store.js';
import { nextTermCode, prevTerm } from './format.js';

// "Not interested" is a fact about the student, the same in every plan. Every other mark puts a course on the list.
const marks = (s) => Object.fromEntries(Object.entries(s.interest).filter(([, v]) => v !== 'no'));
const datesOf = ({ profile: { grad, joint, away = [], solo } }) => structuredClone({ grad, joint: !!joint, away, ...(solo && { solo }) });
const wantNow = (s) => { const { room, season } = s.prefs; return structuredClone({ interest: marks(s), ...(room && { room }), ...(season && { season }) }); };
/** Call inside update, before the dates on screen change: a version that has none of its own yet keeps those it had until now. */
export function keepDates(s) { sync(s); s.plans.list.forEach((x, i) => { if (i !== s.plans.active && !x.want?.dates) x.want = { ...(x.want ?? wantNow(s)), dates: datesOf(s) }; }); }
/** Call after it: another first term moves every version by as much, and a transfer has the same dates in all. by(term): the term moved, or null. */
export function moveDates(s, by) { s.plans.list.forEach((x, i) => { if (i === s.plans.active || !x.want?.dates) return; const d = x.want.dates; x.want.dates = by ? { ...d, grad: d.grad && by(d.grad), solo: undefined } : datesOf(s); }); }
const over = (s, t) => t < (catalog()?.next ?? '') || !!s.sched[t]?.done; // done: also on a page with an older course list
const step = (t, n) => { for (; n > 0; n--) t = nextTermCode(t); for (; n < 0; n++) t = prevTerm(t); return t; };
/** The profile of s with the dates d of another version. A term that is over was spent the same way in all. */
export function datesIn(s, d) {
  const term = (t) => typeof t === 'string' && /^\d{4}0[13]$/.test(t), { solo: _, ...p } = s.profile;
  const was = p.away ?? [], its = (Array.isArray(d.away) ? d.away : []).filter(term), away = [...was.filter((t) => over(s, t)), ...its.filter((t) => !over(s, t))].sort(); let grad = term(d.grad) && d.grad >= p.start ? d.grad : p.grad;
  const usual = (l) => p.start && step(p.start, (isTransfer(s) ? 3 : 5) + l.length);
  if (p.start && !d.joint && !p.joint && away.length !== its.length && (grad === usual(its) || (p.grad > usual(was) && grad === step(p.grad, its.length - was.length)))) grad = step(grad, away.length - its.length); // it was later by a leave that did not happen
  return { ...p, grad, joint: !!d.joint, away, ...(d.solo && { solo: d.solo }) };
}
function putAway(s) { // the plan on screen, before another takes its place
  const x = s.plans.list[s.plans.active]; x.want = { ...x.want, ...wantNow(s), dates: datesOf(s) }; x.seen = Object.fromEntries(onNext(s));
}
function setWant(s, { interest = {}, room, season } = {}) {
  for (const g of Object.keys(marks(s))) delete s.interest[g]; for (const [g, v] of Object.entries(interest ?? {})) if (v && typeof v === 'string' && v !== 'no') s.interest[g] = v;
  delete s.prefs.room; delete s.prefs.season; if (room) s.prefs.room = room; if (season) s.prefs.season = season;
}
// Another plan's classes for next semester must not pour into the one schedule.
function align(s) {
  const t = catalog()?.next, l = t && s.plan[t]; if (!l || over(s, t) || !picksOf(t, undefined, s).length) return;
  const wait = new Set(); for (const e of l) if (e.g) { const secs = catalog().group.get(e.g)?.off.filter((o) => o.t === t) ?? [], crn = e.crn ?? (secs.length === 1 ? secs[0].crn : null); if (!crn) continue; if (!e.live && !picksOf(t, undefined, s).includes(crn)) { wait.add(e); if (!s.interest[gidOf(e.g)]) { const { crn: _, live, from, ...own } = e; toRoom(s, s.prefs, { ...own, g: gidOf(e.g) }); } const end = nextTermCode(t); if (twoOf(e.g) && s.plan[end]) s.plan[end] = s.plan[end].filter((x) => gidOf(x.g) !== gidOf(e.g)); continue; } /* only planned: it waits in "Want to take", and leaves the term in the same step, so that Undo brings it back whole */ e.crn = crn; e.live = 1; }
  if (wait.size) { s.plan[t] = l.filter((e) => !wait.has(e)); if (!s.plan[t].length) delete s.plan[t]; }
}
function bring(s, i) { // puts plan i on screen
  const was = s.plan, x = s.plans.list[i], next = catalog()?.next; s.plans.active = i; s.plan = x.plan;
  for (const [t, l] of Object.entries(was)) if (over(s, t) && !s.sched[t]?.done && !s.plan[t]?.length) s.plan[t] = structuredClone(l); // what was taken is the same in every plan
  if (x.want?.dates) s.profile = datesIn(s, x.want.dates); if (x.want) setWant(s, x.want); // a plan from before each had a list of its own starts with the one on screen
  align(s); const seen = new Map(Object.entries(x.seen ?? {}).map(([g, crn]) => [gidOf(g), crn])); const { interest, room, season, dates, ...other } = x.want ?? {}; Object.keys(other).length ? (x.want = other) : delete x.want; delete x.seen;
  if (next && !isAway(s, next)) once(s, seen, laterOf(s), 'plans'); // a class that went on the schedule meanwhile leaves the later term it had here, and one that was taken off goes back
}
/** The student as they would be with plan i on screen. Nothing is saved. For Compare. */
export function withPlan(i) { const s = structuredClone(get()); sync(s); if (i !== s.plans.active) { putAway(s); bring(s, i); } return s; }
/** What is a version's own, as text: its terms, its "Want to take" and its dates. */
const ownText = (x) => { const sorted = (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v), { interest, room, season, dates } = x.want ?? {}; return JSON.stringify([Object.entries(x.plan ?? {}).filter(([, l]) => l.length).sort(), interest, room, season, dates], sorted); };
/** A copy of the plan on screen, which takes its place there. fill(s): changes it at once, such as to a classmate's plan. One that was copied before and has not changed since is not there twice: the new copy takes its place and its name. Returns Undo, or null when there is no room. */
export function addPlan(name, fill) {
  if (plansOf().list.length >= MAX_PLANS) return null;
  return update('plans', (s) => {
    sync(s); const l = s.plans.list, n = freeName(planName(name) || [...'BCDEF'].map((x) => `Plan ${x}`).find((x) => !l.some((y) => y.name === x)) || 'Plan B', l); putAway(s);
    l.push({ id: freeName(n, l, 'id'), name: n, plan: structuredClone(s.plan) }); s.plans.active = l.length - 1; s.plan = l.at(-1).plan;
    if (fill) { const was = new Map(); fill(s, (want) => setWant(s, want)); once(s, was, laterOf(s), 'plans');
      const mine = l.at(-1), text = ownText({ plan: s.plan, want: { ...wantNow(s), dates: datesOf(s) } }), i = l.findIndex((x) => x !== mine && ownText(x) === text);
      if (i >= 0) { const [{ id, name: old }] = l.splice(i, 1); Object.assign(mine, { id, name: old }); s.plans.active = l.length - 1; } }
  });
}
export const setActivePlan = (i) => update('plans', (s) => { sync(s); if (!s.plans.list[i] || i === s.plans.active) return; putAway(s); bring(s, i); });
export const renamePlan = (i, name) => update('plans', (s) => { sync(s); const l = s.plans.list; if (l[i] && planName(name)) l[i].name = freeName(planName(name), l.filter((_, k) => k !== i)); });
/** The last plan cannot be removed. One that is left alone keeps its name, which shows again beside the next version. */
export const removePlan = (i) => update('plans', (s) => {
  sync(s); const p = s.plans, l = p.list; if (!l[i] || l.length < 2) return;
  if (p.active === i) bring(s, i ? i - 1 : 1); l.splice(i, 1); if (p.active > i) p.active--;
});
