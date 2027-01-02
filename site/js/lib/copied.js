// When the student last made a copy (a link for their other device, or a backup file) or received one here, and whether anything changed since.
// It is a note about this browser, so it never travels in a link or a backup. Pages use it to say that a copy is out of date.
import { h } from './dom.js';
import { AT, catalog, changedAt, finishAll, follow, get, migrate, plansOf, renumber, update } from './store.js';
import { clock, date, dayIn, yaleDay } from './format.js';
import { wasOver } from './dates.js';
import { inReach } from './share.js';

export { changedAt };
const KEY = 'yls-planner.copied', read = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** A copy can say what is not so. `done` on a term that is still planned here would close it to every change (ahead() in store.js) until the site moves on. It stands only where the calendar says that this page is the one that is behind. A term out of reach goes. */
function trim(s, D) {
  const far = (t) => !!t && !inReach(t, D.next), dates = (d) => { if (far(d.grad)) d.grad = null; if (Array.isArray(d.away)) d.away = d.away.filter((t) => !far(t)); }, plans = plansOf(s).list.map((p) => p.plan);
  for (const o of [s.sched, s.bids, ...plans]) for (const t of Object.keys(o)) if (far(t)) delete o[t];
  if (far(s.profile.start)) s.profile.start = null; for (const d of [s.profile, ...s.plans.list.map((p) => p.want?.dates)]) if (isObj(d)) dates(d);
  for (const [t, x] of Object.entries(s.sched)) if (x.done && t >= D.next && !wasOver(t, yaleDay())) { delete x.done; for (const p of plans) for (const e of p[t] ?? []) delete e.ask; }
}
/** A copy made earlier, as store.js would hold it with this catalog: renamed courses under their new id, and finished semesters as their record. It may be years old, so this comes before it is counted, compared or loaded. Changes s. next: where "finished" ends. */
export function today(s, D, next = D.next) {
  if (next === D.next) trim(s, D);
  follow(s, (g) => D.group.get(g)?.id, (t) => t >= next && !!s.sched[t]?.done, (n) => D.named?.get(n)); renumber(s, D);
  finishAll(s, D, next);
  return s;
}
const sorted = (o) => Object.entries(o ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
const hash = (text) => { let n = 5381; for (let i = 0; i < text.length; i++) n = (n * 33 + text.charCodeAt(i)) | 0; return n; };
/** Is what is here, to the last detail, what was loaded from elsewhere? */
export const untouched = () => read().got?.whole === hash(JSON.stringify(get()));
/** A short number for what the student chose. What the site fills in or tidies by itself is left out, so it never counts as a change. */
export function sumOf(s, plain) { // plain: without the order and the classes, as copies from before January 2, 2027 were counted
  const entry = (e) => [e.g ?? e.custom, e.u, e.prof, e.tag, e.kind, ...(e.ask ? ['ask'] : [])], filled = ([, v]) => String(v) !== '';
  const { active, list } = plansOf(s), own = list.some((p) => p.want) && list.map((p, i) => (i === active ? [sorted(s.interest), sorted(s.prefs?.season)] : [sorted(p.want?.interest), sorted(p.want?.season)]).map((l) => l.filter(([, v]) => v !== 'no'))), dated = list.some((p) => p.want?.dates), OWN = ['grad', 'joint', 'away', 'solo'], when = (d) => [d?.grad, !!d?.joint, String(d?.away ?? ''), d?.solo]; // each version's "Want to take", whichever is on screen
  const text = JSON.stringify([...(own ? [own] : []), ...(dated ? [list.map((p, i) => when(i === active ? s.profile : p.want?.dates ?? s.profile))] : []), sorted(s.sched).map(([t, x]) => [t, (x.list ?? []).map((l) => [l.name, [...l.picks].sort(), l.out])]), list.map((p) => sorted(p.plan).map(([t, l]) => [t, l.filter((e) => !e.live).map(entry)]).filter((x) => x[1].length)),
    own ? sorted(s.interest).filter(([, v]) => v === 'no') : sorted(s.interest), sorted(s.notes), sorted(s.bids).map(([t, b]) => [t, sorted(b.status), sorted(b.order), sorted(b.skip)]).filter((x) => x.slice(1).some((l) => l.length)), own ? [] : sorted(s.prefs?.season), sorted(s.profile).filter(([k, v]) => v && !(dated && OWN.includes(k))).filter(filled)]);
  const order = (room) => { const l = (Array.isArray(room) ? room : []).filter(isObj).map((e) => e.g ?? e.custom); return l.length > 1 ? l : []; }; // the student's own order of "Want to take"
  const noted = (l) => l.filter((e) => e.gr || (e.live && [e.u, e.prof, e.tag].some((v) => v != null))).map((e) => [...entry(e), e.gr]), more = [list.map((p) => sorted(p.plan).map(([t, l]) => [t, noted(l)]).filter((x) => x[1].length)), sorted(s.sched).flatMap(([t, x]) => (x.list ?? []).flatMap((l, i) => (l.paper?.length || isObj(l.backup) ? [[t, i, l.paper, sorted(l.backup)]] : []))), sorted(s.prefs?.blackletter), list.length > 1 ? list.map((p) => p.name) : [], (Array.isArray(s.prefs?.room) ? s.prefs.room : []).filter((e) => e && [e.u, e.prof, e.tag, e.gr].some((v) => v != null)).map((e) => entry(e).concat(e.gr ?? [])), ...(plain ? [] : [order(s.prefs?.room), list.map((p, i) => (i === active ? [] : order(p.want?.room))), list.map((p) => sorted(p.plan).flatMap(([t, l]) => (s.sched[t]?.done ? l.filter((e) => e.g && e.crn).map((e) => [t, e.g, e.crn]) : [])))])]; // came later, so it counts only where there is some, and the number of an older copy stays right
  const all = more.some((l) => l.flat().length) ? text + JSON.stringify(more) : text;
  return hash(all);
}
const thens = (s, D) => [...new Set([...Object.keys(s.sched), ...plansOf(s).list.flatMap((p) => Object.keys(p.plan))])].filter((t) => t >= D.next).sort().slice(0, 20).map((t) => sumOf(today(structuredClone(s), D, t + 'z')));
/** how: 'link' or 'file' made here, 'got' loaded here. then: the numbers this copy will have as its semesters end one by one, when the site records what was taken. That is no change of the student's. */
export function markCopy(how, at = new Date(clock())) { try { const s = get(), D = catalog(); localStorage.setItem(KEY, JSON.stringify({ ...read(), [how]: { at: at.toISOString(), v: 2, sum: sumOf(s), ...(how === 'got' && { whole: hash(JSON.stringify(s)) }), ...(D && { then: thens(s, D) }) } })); } catch { /* storage is full or off: nothing to remind of */ } }
/** The site itself changed the saved text, for a renamed course or by putting a planned one on the schedule: a copy that was up to date stays so. was, now: that text, as the Undo of update() carries it. */
export function sameCopy(was, now) { if (was) try { const x = read(), n = sumOf(migrate(JSON.parse(was))), s = migrate(JSON.parse(now)); for (const c of Object.values(x)) if (isObj(c) && [c.sum, ...(c.then ?? [])].includes(n)) Object.assign(c, { sum: sumOf(s), then: thens(s, catalog()) }); localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* as above */ } }
/** update() for what the site does by itself. */
export const tidily = (fn) => { const { was, now } = update('next semester', fn); sameCopy(was, now); };
/** What is here now is a copy that came from elsewhere, last changed at that time. set: when it came. An earlier copy does not hold it, whatever its own date says. */
export const setChanged = (at) => { try { at ? localStorage.setItem(AT, at) : localStorage.removeItem(AT); localStorage.setItem(KEY, JSON.stringify({ ...read(), set: new Date(clock()).toISOString() })); } catch { /* as above */ } };
/** What is here is no longer what was loaded. */
export const dropCopy = (how) => { try { const x = read(); delete x[how]; localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* as above */ } };
/** The last copy of these kinds: {how, day: "December 31", same: nothing changed since}, or null. same: the student changed nothing after that moment, or what they chose is the same again. What the site tidies is neither. */
export function lastCopy(...kinds) {
  const [x] = Object.entries(read()).filter(([k, v]) => (!kinds.length || kinds.includes(k)) && Date.parse(v?.at)).sort((a, b) => b[1].at.localeCompare(a[1].at)); if (!x) return null;
  const at = new Date(x[1].at); return { how: x[0], day: date(dayIn(at), { month: 'long', day: 'numeric', ...(Math.abs(Date.now() - at) > 300 * 864e5 && { year: 'numeric' }) }), same: (+at < clock() + 9e5 && changedAt() > 0 && changedAt() <= +at && !(Date.parse(read().set) > +at)) || [x[1].sum].concat(x[1].then ?? []).some((n) => n === sumOf(get()) || (!x[1].v && n === sumOf(get(), true))) };
}
/** Safari, and every other browser on an iPhone, may clear a site that has not been used for a week or more. An app on the Home Screen is spared, but its storage is its own. */
export const inApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const forgets = () => /AppleWebKit\//.test(navigator.userAgent) && !/Chrom(e|ium)\//.test(navigator.userAgent) && !inApp();
/** The line under My plan: where the plan is saved, and whether the last copy still holds all of it. risk: only where the browser may clear it, and only while no copy is up to date (the Schedule tab). */
export function keptLine(risk) {
  const c = lastCopy(), may = forgets(), link = (text) => h('a', { href: may || (c && c.how !== 'file') ? '#/data' : '#/data/backup', 'data-f': 'top|keep' }, text); if (risk && (!may || c?.same)) return null;
  const only = may ? 'Saved only in this browser, which may delete it if you do not come back for a week or more. ' : inApp() ? 'Saved only in this app. ' : 'Saved only in this browser. ';
  return !c ? [only, link('Keep a copy')] : c.same ? [`Saved in this ${inApp() ? 'app' : 'browser'}. Your copy from ${c.day} is up to date.`] : [`${only}Your copy from ${c.day} lacks your latest changes. `, link('Make a new copy')];
}
