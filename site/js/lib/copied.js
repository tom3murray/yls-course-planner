// When the student last made a copy (a link for their other device, or a backup file) or received one here, and whether anything changed since.
// It is a note about this browser, so it never travels in a link or a backup. Pages use it to say that a copy is out of date.
import { h } from './dom.js';
import { AT, catalog, finish, get, isAway, plansOf } from './store.js';
import { date, dayIn } from './format.js';

const KEY = 'yls-planner.copied', read = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** The entries of one term, with renamed courses under their new id. One that the term has already does not come twice. */
export const renamed = (l, D) => { const now = (g) => D.group.get(g)?.id ?? g, had = new Set(l.filter((e) => e.g && now(e.g) === e.g).map((e) => e.g)); return l.filter((e) => !e.g || now(e.g) === e.g || !had.has(now(e.g))).map((e) => (e.g ? { ...e, g: now(e.g) } : e)); };
/** A copy made earlier, as store.js would hold it with this catalog: renamed courses under their new id, and finished semesters as their record. It may be years old, so this comes before it is counted, compared or loaded. Changes s. next: where "finished" ends. */
export function today(s, D, next = D.next) {
  const now = (g) => D.group.get(g)?.id ?? g, boards = s.plans.list.map((p, i) => (i === s.plans.active ? s.plan : (p.plan ??= {})));
  for (const o of [s.interest, s.notes, s.prefs.blackletter].filter(isObj)) for (const g of Object.keys(o)) { const to = now(g); if (to === g) continue; if (o === s.notes && o[to] && o[to] !== o[g]) o[to] += '\n\n' + o[g]; o[to] ??= o[g]; delete o[g]; }
  for (const p of boards) for (const [t, l] of Object.entries(p)) if (!(t >= next && s.sched[t]?.done)) p[t] = renamed(l, D);
  for (const [t, x] of Object.entries(s.sched)) {
    if (t >= next || x.done || isAway(s, t) || (s.profile.start && t < s.profile.start)) continue;
    finish(s, t, D);
  }
  return s;
}
const sorted = (o) => Object.entries(o ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
/** A short number for what the student chose. What the site fills in or tidies by itself is left out, so it never counts as a change. */
export function sumOf(s) {
  const entry = (e) => [e.g ?? e.custom, e.u, e.prof, e.tag, e.kind], filled = ([, v]) => String(v) !== '';
  const { active, list } = plansOf(s), own = list.some((p) => p.want) && list.map((p, i) => (i === active ? [sorted(s.interest), sorted(s.prefs?.season)] : [sorted(p.want?.interest), sorted(p.want?.season)]).map((l) => l.filter(([, v]) => v !== 'no'))), dated = list.some((p) => p.want?.dates), OWN = ['grad', 'joint', 'away', 'solo'], when = (d) => [d?.grad, !!d?.joint, (d?.away ?? []).join(), d?.solo]; // each version's "Want to take", whichever is on screen
  const text = JSON.stringify([...(own ? [own] : []), ...(dated ? [list.map((p, i) => when(i === active ? s.profile : p.want?.dates ?? s.profile))] : []), sorted(s.sched).map(([t, x]) => [t, (x.list ?? []).map((l) => [l.name, [...l.picks].sort(), l.out])]), list.map((p) => sorted(p.plan).map(([t, l]) => [t, l.filter((e) => !e.live).map(entry)]).filter((x) => x[1].length)),
    own ? sorted(s.interest).filter(([, v]) => v === 'no') : sorted(s.interest), sorted(s.notes), sorted(s.bids).map(([t, b]) => [t, sorted(b.status), sorted(b.order), sorted(b.skip)]).filter((x) => x.slice(1).some((l) => l.length)), own ? [] : sorted(s.prefs?.season), sorted(s.profile).filter(([k, v]) => v && !(dated && OWN.includes(k))).filter(filled)]);
  const noted = (l) => l.filter((e) => e.gr || (e.live && [e.u, e.prof, e.tag].some((v) => v != null))).map((e) => [...entry(e), e.gr]), more = [list.map((p) => sorted(p.plan).map(([t, l]) => [t, noted(l)]).filter((x) => x[1].length)), sorted(s.sched).flatMap(([t, x]) => (x.list ?? []).flatMap((l, i) => (l.paper?.length || isObj(l.backup) ? [[t, i, l.paper, sorted(l.backup)]] : []))), sorted(s.prefs?.blackletter), list.length > 1 ? list.map((p) => p.name) : [], (Array.isArray(s.prefs?.room) ? s.prefs.room : []).filter((e) => e && [e.u, e.prof, e.tag].some((v) => v != null)).map(entry)]; // came later, so it counts only where there is some, and the number of an older copy stays right
  const all = more.some((l) => l.flat().length) ? text + JSON.stringify(more) : text;
  let n = 5381; for (let i = 0; i < all.length; i++) n = (n * 33 + all.charCodeAt(i)) | 0; return n;
}
/** how: 'link' or 'file' made here, 'got' loaded here. then: the number this copy will have once its semesters are over, when the site records what was taken. That is no change of the student's. */
export function markCopy(how, at = new Date()) { try { const s = get(), D = catalog(); localStorage.setItem(KEY, JSON.stringify({ ...read(), [how]: { at: at.toISOString(), sum: sumOf(s), ...(D && { then: sumOf(today(structuredClone(s), D, '9')) }) } })); } catch { /* storage is full or off: nothing to remind of */ } }
/** When the student last changed something in this browser, as a number, or 0 when that is not known. It travels with a copy, so that two copies can say which is newer. */
export const changedAt = () => { try { return +localStorage.getItem(AT) || 0; } catch { return 0; } };
/** What is here now is a copy that came from elsewhere, last changed at that time. */
export const setChanged = (at) => { try { at ? localStorage.setItem(AT, at) : localStorage.removeItem(AT); } catch { /* as above */ } };
/** What is here is no longer what was loaded. */
export const dropCopy = (how) => { try { const x = read(); delete x[how]; localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* as above */ } };
/** The last copy of these kinds: {how, day: "December 31", same: nothing changed since}, or null. */
export function lastCopy(...kinds) {
  const [x] = Object.entries(read()).filter(([k, v]) => (!kinds.length || kinds.includes(k)) && Date.parse(v?.at)).sort((a, b) => b[1].at.localeCompare(a[1].at)); if (!x) return null;
  const at = new Date(x[1].at); return { how: x[0], day: date(dayIn(at), { month: 'long', day: 'numeric', ...(Math.abs(Date.now() - at) > 300 * 864e5 && { year: 'numeric' }) }), same: [x[1].sum, x[1].then].includes(sumOf(get())) };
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
