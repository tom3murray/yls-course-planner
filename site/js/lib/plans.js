// Several versions of the long-term plan, so that a "what if" never costs a student the plan they have. Loaded with My plan and a shared plan.
// Each version has its own later terms and its own "Want to take". Next semester is one schedule, the same in all of them, and so are the finished terms.
// state.plan, state.interest and state.prefs.room belong to the plan on screen. The others wait in state.plans.list[i]: { id, name, plan,
//   want: its "Want to take" ({ interest, room, season }), seen: { groupId: crn }, next semester's classes as it last knew them }.
import { catalog, freeName, get, gidOf, isAway, laterOf, MAX_PLANS, once, onNext, picksOf, planName, plansOf, sync, update } from './store.js';

// "Not interested" is a fact about the student, the same in every plan. Every other mark puts a course on the list.
const marks = (s) => Object.fromEntries(Object.entries(s.interest).filter(([, v]) => v !== 'no'));
function putAway(s) { // the plan on screen, before another takes its place
  const x = s.plans.list[s.plans.active], { room, season } = s.prefs;
  x.want = structuredClone({ interest: marks(s), ...(room && { room }), ...(season && { season }) }); x.seen = Object.fromEntries(onNext(s));
}
function setWant(s, { interest = {}, room, season } = {}) {
  for (const g of Object.keys(marks(s))) delete s.interest[g]; for (const [g, v] of Object.entries(interest ?? {})) if (['must', 'want', 'maybe'].includes(v)) s.interest[g] = v;
  delete s.prefs.room; delete s.prefs.season; if (room) s.prefs.room = room; if (season) s.prefs.season = season;
}
// Another plan's classes for next semester must not pour into the one schedule.
function align(s) {
  const t = catalog()?.next, l = t && s.plan[t]; if (!l || !picksOf(t, undefined, s).length) return;
  for (const e of l) if (e.g) { const secs = catalog().group.get(e.g)?.off.filter((o) => o.t === t) ?? [], crn = e.crn ?? (secs.length === 1 ? secs[0].crn : null); if (crn) { e.crn = crn; e.live = 1; } }
}
function bring(s, i) { // puts plan i on screen
  const was = s.plan, x = s.plans.list[i], next = catalog()?.next; s.plans.active = i; s.plan = x.plan;
  for (const [t, l] of Object.entries(was)) if (t < next && !s.plan[t]?.length) s.plan[t] = structuredClone(l); // what was taken is the same in every plan
  if (x.want) setWant(s, x.want); // a plan from before each had a list of its own starts with the one on screen
  align(s); const seen = new Map(Object.entries(x.seen ?? {}).map(([g, crn]) => [gidOf(g), crn])); delete x.want; delete x.seen;
  if (next && !isAway(s, next)) once(s, seen, laterOf(s), 'plans'); // a class that went on the schedule meanwhile leaves the later term it had here, and one that was taken off goes back
}
/** The student as they would be with plan i on screen. Nothing is saved. For Compare. */
export function withPlan(i) { const s = structuredClone(get()); sync(s); if (i !== s.plans.active) { putAway(s); bring(s, i); } return s; }
/** A copy of the plan on screen, which takes its place there. fill(s): changes it at once, such as to a classmate's plan. Returns Undo, or null when there is no room. */
export function addPlan(name, fill) {
  if (plansOf().list.length >= MAX_PLANS) return null;
  return update('plans', (s) => {
    sync(s); const l = s.plans.list, n = freeName(planName(name) || `Plan ${'ABCDEF'[l.length]}`, l); putAway(s);
    l.push({ id: freeName(n, l, 'id'), name: n, plan: structuredClone(s.plan) }); s.plans.active = l.length - 1; s.plan = l.at(-1).plan;
    if (fill) { const was = new Map(); fill(s, (want) => setWant(s, want)); once(s, was, laterOf(s), 'plans'); }
  });
}
export const setActivePlan = (i) => update('plans', (s) => { sync(s); if (!s.plans.list[i] || i === s.plans.active) return; putAway(s); bring(s, i); });
export const renamePlan = (i, name) => update('plans', (s) => { sync(s); const l = s.plans.list; if (l[i] && planName(name)) l[i].name = freeName(planName(name), l.filter((_, k) => k !== i)); });
/** The last plan cannot be removed. One that is left alone is simply "My plan" again. */
export const removePlan = (i) => update('plans', (s) => {
  sync(s); const p = s.plans, l = p.list; if (!l[i] || l.length < 2) return;
  if (p.active === i) bring(s, i ? i - 1 : 1); l.splice(i, 1); if (p.active > i) p.active--; if (l.length < 2) l[0].name = 'My plan';
});
