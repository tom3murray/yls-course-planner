// When the student last made a copy (a link for their other device, or a backup file) or received one here, and whether anything changed since.
// It is a note about this browser, so it never travels in a link or a backup. Pages use it to say that a copy is out of date.
import { h } from './dom.js';
import { AT, get, plansOf } from './store.js';
import { date, dayIn } from './format.js';

const KEY = 'yls-planner.copied', read = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && typeof x === 'object' ? x : {}; } catch { return {}; } };
const sorted = (o) => Object.entries(o ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
/** A short number for what the student chose. What the site fills in or tidies by itself is left out, so it never counts as a change. */
export function sumOf(s) {
  const entry = (e) => [e.g ?? e.custom, e.u, e.prof, e.tag, e.kind], filled = ([, v]) => String(v) !== '';
  const { active, list } = plansOf(s), own = list.some((p) => p.want) && list.map((p, i) => (i === active ? [sorted(s.interest), sorted(s.prefs?.season)] : [sorted(p.want?.interest), sorted(p.want?.season)]).map((l) => l.filter(([, v]) => v !== 'no'))), dated = list.some((p) => p.want?.dates), OWN = ['grad', 'joint', 'away', 'solo'], when = (d) => [d?.grad, !!d?.joint, (d?.away ?? []).join(), d?.solo]; // each version's "Want to take", whichever is on screen
  const text = JSON.stringify([...(own ? [own] : []), ...(dated ? [list.map((p, i) => when(i === active ? s.profile : p.want?.dates ?? s.profile))] : []), sorted(s.sched).map(([t, x]) => [t, (x.list ?? []).map((l) => [l.name, [...l.picks].sort(), l.out])]), list.map((p) => sorted(p.plan).map(([t, l]) => [t, l.filter((e) => !e.live).map(entry)]).filter((x) => x[1].length)),
    own ? sorted(s.interest).filter(([, v]) => v === 'no') : sorted(s.interest), sorted(s.notes), sorted(s.bids).map(([t, b]) => [t, sorted(b.status), sorted(b.order), sorted(b.skip)]).filter((x) => x.slice(1).some((l) => l.length)), own ? [] : sorted(s.prefs?.season), sorted(s.profile).filter(([k, v]) => v && !(dated && OWN.includes(k))).filter(filled)]);
  let n = 5381; for (let i = 0; i < text.length; i++) n = (n * 33 + text.charCodeAt(i)) | 0; return n;
}
/** how: 'link' or 'file' made here, 'got' loaded here. */
export function markCopy(how, at = new Date()) { try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [how]: { at: at.toISOString(), sum: sumOf(get()) } })); } catch { /* storage is full or off: nothing to remind of */ } }
/** When the student last changed something in this browser, as a number, or 0 when that is not known. It travels with a copy, so that two copies can say which is newer. */
export const changedAt = () => { try { return +localStorage.getItem(AT) || 0; } catch { return 0; } };
/** What is here now is a copy that came from elsewhere, last changed at that time. */
export const setChanged = (at) => { try { at ? localStorage.setItem(AT, at) : localStorage.removeItem(AT); } catch { /* as above */ } };
/** What is here is no longer what was loaded. */
export const dropCopy = (how) => { try { const x = read(); delete x[how]; localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* as above */ } };
/** The last copy of these kinds: {how, day: "December 31", same: nothing changed since}, or null. */
export function lastCopy(...kinds) {
  const [x] = Object.entries(read()).filter(([k, v]) => (!kinds.length || kinds.includes(k)) && Date.parse(v?.at)).sort((a, b) => b[1].at.localeCompare(a[1].at)); if (!x) return null;
  const at = new Date(x[1].at); return { how: x[0], day: date(dayIn(at), { month: 'long', day: 'numeric', ...(Date.now() - at > 300 * 864e5 && { year: 'numeric' }) }), same: x[1].sum === sumOf(get()) };
}
/** The line under My plan: where the plan is saved, and whether the last copy still holds all of it. */
export function keptLine() {
  const c = lastCopy(), link = (text) => h('a', { href: c && c.how !== 'file' ? '#/data' : '#/data/backup', 'data-f': 'top|keep' }, text);
  return !c ? ['Saved only in this browser. ', link('Keep a copy')] : c.same ? [`Saved in this browser. Your copy from ${c.day} is up to date.`] : [`Saved only in this browser. Your copy from ${c.day} lacks your latest changes. `, link('Make a new copy')];
}
