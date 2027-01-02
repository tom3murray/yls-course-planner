// Decides whether a read of one term may replace the stored copy. Pure functions, no network.
import { goodTitle, listed, people, realTime } from '../scripts/diff.mjs';
import { mend as sound, ODD } from '../scripts/facts.mjs';
import { namesOf, textOf } from './fields.mjs';
import { bareKey, nameKey, sameNames } from '../scripts/names.mjs';
import { clean, isPlaceholder } from '../scripts/titles.mjs';
import { key, tagOf, ENROLLS, EVALS } from '../scripts/labels.mjs';
import { numbered, alikeCourse } from '../scripts/joins.mjs';
const pc = (x) => Math.round(x * 100) + '%';

const top = (c) => (c.uHi > c.uLo ? c.uHi : 0); // the upper end of a range of units
const say = (f, c) => (f === 'uLo' ? [c.uLo, c.uHi].filter(Boolean).join(' to ') : JSON.stringify(c[f]));
export const FIELDS = { title: 'titles', instructors: 'professors', meets: 'meeting times', uLo: 'units', uHi: 'units', enroll: 'enrollment types', evalType: 'exam or paper types', reqs: 'requirements', desc: 'descriptions', num: 'course numbers', sec: 'section numbers', gradeMode: 'grading', honors: 'Honors limits', status: 'class states', cap: 'class sizes', showCap: 'class sizes' };
const EMPTY = { uLo: null, meets: [], instructors: '', enroll: '', evalType: '', reqs: [], desc: '', num: '', sec: '', gradeMode: 0, honors: 0, uHi: 0, cap: 0, showCap: false };
const SIDE = { short: '', wlOpen: false, wlMode: '', hidden: false, lottery: false, updated: '' }; // not worth a word when they are missing
const isBlank = (v) => v == null || v === '' || v === 0 || (typeof v === 'string' ? clean(v) === '' : Array.isArray(v) && !v.length);
const sameValue = (f, a, b) => (f === 'instructors' ? sameNames(people(a), people(b)) : typeof a === 'string' ? clean(a) === clean(b) : JSON.stringify(a) === JSON.stringify(b));

/**
 * One list of usable classes from what was read: several rows of one class are joined, and a row with an unusable CRN or title gives way
 * its stored ones. Fields that could not be read stay undefined; mend() deals with them. Returns {courses, notes, issues, left} or {bad}. left: how many classes could not be placed, so that the site can say that they are missing.
 */
export function tidy(rows, prev, L, titles = []) {
  const old = new Map((prev?.courses ?? []).map((c) => [c.crn, c])), seen = new Map(), notes = [], bad = [], issues = [];
  common(rows); alike(rows, 'title', isPlaceholder); const loud = (c) => /\p{Lu}{2}/u.test(c.title ?? '') && c.title === c.title.toUpperCase();
  if (rows.length >= 20 && rows.filter(loud).length > rows.length * 0.8) { const known = new Map([...titles, ...old.values()].map((c) => [clean(c.title).toUpperCase(), c.title])); for (const c of rows) if (loud(c)) c.title = known.get(clean(c.title)) ?? calm(c.title); } // all in capitals is a new style, and no new titles
  for (const c of rows) if (textOf(c.title) === undefined) c.title = undefined;
  for (const c of rows) {
    const why = !c.crn ? 'no usable CRN' : !goodTitle(c.title) ? 'no usable title' : null;
    if (why) { bad.push([c, why]); continue; }
    const a = seen.get(c.crn); if (!a) { seen.set(c.crn, c); continue; }
    if (clean(a.title) !== clean(c.title)) { const was = old.get(c.crn); if (was && clean(was.title) === clean(c.title)) seen.set(c.crn, c); notes.push(`CRN ${c.crn}: listed twice with different titles; ${was ? 'kept the one we know' : 'kept the first'}`); continue; }
    // One row for each professor, meeting or requirement.
    for (const k of ['meets', 'reqs']) a[k] = a[k] && c[k] && [...new Map([...a[k], ...c[k]].map((x) => [JSON.stringify(x), x])).values()];
    if (a.instructors !== undefined && c.instructors !== undefined) a.instructors = namesOf([...new Set([...people(a.instructors), ...people(c.instructors)])].join('; ')); else a.instructors = undefined;
  }
  // A class we know by its title and section keeps its CRN, and one we know by its CRN keeps its title. What is left cannot be placed.
  const lost = [], few = Math.max(1, Math.floor(rows.length * L.badRows)); let mended = 0;
  for (const [c, why] of bad) {
    const twins = c.crn ? [old.get(c.crn)].filter(Boolean) : goodTitle(c.title) ? [...old.values()].filter((o) => !seen.has(o.crn) && clean(o.title) === clean(c.title) && (c.sec === undefined || o.sec === c.sec)) : [], was = twins.length === 1 && !seen.has(twins[0].crn) ? twins[0] : null;
    if (!was) { for (const o of twins) if (!seen.has(o.crn)) seen.set(o.crn, structuredClone(o)); // two classes alike: nobody can say which is which
      if (twins.length) { mended++; continue; } lost.push([c, why]); notes.push(`CRN ${c.crn || 'missing'}: ${why}; skipped`); continue; }
    mended++; seen.set(was.crn, c.crn ? { ...c, title: was.title } : { ...c, crn: was.crn }); if (bad.length <= few) notes.push(`CRN ${was.crn}: ${why}; kept the stored one`);
  }
  if (lost.length > Math.max(few, rows.length * 0.2)) return { bad: `${lost.length} of ${rows.length} rows are unusable, for example CRN ${lost[0][0]?.crn || 'missing'}: ${lost[0][1]}` };
  if (lost.length > few) issues.push({ field: 'class', text: `${lost.length} of ${rows.length} rows are unusable and were left out, for example CRN ${lost[0][0]?.crn || 'missing'}: ${lost[0][1]}` });
  if (mended > few) issues.push({ field: 'crn', text: `${mended} of ${rows.length} classes have ${bad[0][1]}, so the stored one is shown` });
  return { courses: [...seen.values()].sort((a, b) => a.crn.localeCompare(b.crn)), notes, issues, left: lost.filter(([c]) => c?.crn || goodTitle(c?.title)).length };
}
/** "Description forthcoming", "TBA": a text that says there is none yet. */
const noText = (v) => /^\W*(<\w+>)?(course |full |class )?(descriptions? )?(is |are |will be )?(forthcoming|coming soon|pending|tb[ad]|to (be (announced|determined|posted|added)|follow))\b.{0,20}$/i.test(v);
/** One and the same long text, professor or title in very many classes is a notice or a fault, not a fact about each of them. */
function alike(rows, f, fine = () => false, of = rows.length) {
  const n = new Map(); for (const c of rows) if (!isBlank(c[f])) n.set(c[f], (n.get(c[f]) ?? 0) + 1);
  for (const [v, k] of n) if (k >= 20 && k > of * 0.3 && !fine(v)) for (const c of rows) if (c[f] === v) c[f] = undefined;
}
const SMALL = /^(a|an|and|as|at|by|for|from|in|into|of|on|or|the|to|with)$/, SHORT = /^(i{1,3}|iv|vi{0,3}|ix|x|us|u\.s\.|usa|uk|eu|un|ai|ip|llm|jd|msl|hiv|aids|ccc|nyc|wto|ngo|esg|ada|sec|irs|fda|epa|lgbtq?|lso)$/;
/** "LAW OF THE SEA: II" -> "Law of the Sea: II". */
const calm = (t) => t.toLowerCase().split(' ').map((w, i, l) => { const bare = w.replace(/^\W+|[^\w.]+$/g, ''); return SHORT.test(bare) ? w.toUpperCase() : SMALL.test(bare) && i && !/[:–—-]$/.test(l[i - 1]) ? w : w.replace(/(^|[-/("“'‘&])(\p{L})/gu, (x, a, b) => (a === "'" && w[0] !== "'" ? x : a + b.toUpperCase())); }).join(' ');
/** A course number in front of nearly every title, or one ending behind them, is decoration and not part of the name. */
function common(rows) {
  if (rows.length < 20) return;
  const t = rows.filter((c) => c.title), most = (f) => t.filter(f).length > t.length * 0.8, esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const front = (c) => new RegExp(`^(?:[A-Z]{2,5}\\s*)?${esc(c.num)}(?:-\\w{1,4})?\\s*[:.–-]?\\s+`, 'i');
  if (most((c) => c.num && front(c).test(c.title))) for (const c of t) if (c.num) c.title = c.title.replace(front(c), '');
  const end = (c) => c.title.match(/\s*[([][^()[\]]{2,40}[)\]]\s*$/)?.[0], ends = new Map(); for (const c of t) { const e = end(c); if (e) ends.set(e, (ends.get(e) ?? 0) + 1); }
  for (const [e, n] of ends) if (n > t.length * 0.8) for (const c of t) if (c.title.endsWith(e)) c.title = c.title.slice(0, -e.length);
}

/**
 * Fills what could not be read and doubts what changed everywhere at once. Each field is judged on its own, so one that Yale hides or
 * reformats does not stop the others. `believe(field, signature)`: true once the same mass change has been read for a week.
 * Units and professors never change for a quarter of a term's classes at once, so such a change is a new format and is not believed at all.
 * Returns {courses, notes, issues: [{field, text}], kept: [field]} (kept: fields whose stored values stand in for the whole term).
 */
/** Nearly every class moved by the same whole number of hours: that is another time zone, not another timetable. */
function hours(moved, was, of) {
  const n = new Map(), at = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5); for (const c of moved) { const a = was(c).meets[0], b = c.meets[0], d = a && b ? at(b.start) - at(a.start) : 1; n.set(d, (n.get(d) ?? 0) + 1); }
  const [d, k] = [...n].sort((a, b) => b[1] - a[1])[0] ?? [1, 0]; return d !== 0 && d % 60 === 0 && k > of * 0.6;
}
export function mend(rows, prev, L, believe = () => false, known = new Map(), { past = new Map(), told = new Set(), blind = () => false } = {}) {
  const old = new Map((prev?.courses ?? []).map((c) => [c.crn, c])), both = rows.filter((c) => old.has(c.crn)), notes = [], issues = [], kept = new Set(), out = [];
  const was = (c) => old.get(c.crn), many = (n, of) => n >= L.fewest && n > of * L.shareFall;
  // "Description forthcoming" on many classes is what the catalog says, but it is never put in place of a real description.
  alike(rows, 'desc', noText); alike(rows, 'instructors');
  const real = rows.filter((c) => !isBlank(was(c)?.desc) && was(c).desc !== c.desc); alike(real, 'desc', () => false, rows.length);
  // Nor do a third of the classes meet at the same hours. Days may differ: a default hour is put on every day.
  const at = (c) => [...new Set(c.meets.map((m) => m.start + m.end))].join(), slots = new Map(), timed = rows.filter((c) => c.meets?.length && !was(c)?.meets?.length); for (const c of timed) slots.set(at(c), (slots.get(at(c)) ?? 0) + 1);
  for (const c of timed) if (slots.get(at(c)) >= 20 && slots.get(at(c)) > rows.length * 0.3) c.meets = undefined;
  // A title cut short or set in capitals is the title we have.
  for (const c of both) { const a = clean(was(c).title), b = clean(c.title); if (a !== b && ((b === b.toUpperCase() && a.toUpperCase() === b) || (/(\.\.\.|…)$/.test(b) && a.startsWith(b.replace(/\s*(\.\.\.|…)$/, ''))))) c.title = was(c).title; }
  for (const c of rows) { const o = !was(c) && c.title && c.title === c.title.toUpperCase() && past.get(key(c.title)); if (o) c.title = o.title; }
  for (const c of rows) { if (c.uLo === undefined || c.uLo === 0 && c.uHi > 0 || c.uLo > 20 || c.uHi > 20) c.uLo = c.uHi = undefined; else if (c.uHi === undefined && !was(c)) c.uHi = 0; }
  // New classes, and those that had nothing stored, arrive in the same doubtful format. What they say there is not believed either.
  // In a term that is filling up, people we know who now appear are no sign of a new format.
  const names = new Set([...old.values()].map((c) => clean(c.title))), usual = new Set([...old.values()].map((c) => c.uLo)), met = (f, c, share) => (f === 'uLo' && share < 0.6 && usual.has(c.uLo)) || f === 'instructors' && share < 0.6 && typeof c.instructors === 'string' && people(c.instructors).every((n) => known.has(nameKey(n))) || f === 'title' && !names.has(clean(c.title)) && goodTitle(c.title) && share < 0.6;
  const doubt = (f, l) => { for (const c of l) { c[f] = undefined; if (f === 'uLo') c.uHi = undefined; } };
  for (const [f, name] of Object.entries(FIELDS)) {
    const unread = rows.filter((c) => c[f] === undefined), had = both.filter((c) => !isBlank(was(c)[f])), fresh = rows.filter((c) => !old.has(c.crn) || isBlank(was(c)[f])), lost = had.filter((c) => c[f] !== undefined && isBlank(c[f]));
    if (many(unread.length, rows.length)) { kept.add(f); issues.push({ field: f, text: `the ${name} of ${unread.length} of ${rows.length} classes could not be read` }); if (f === 'meets') doubt(f, rows); }
    if (['instructors', 'meets', 'uLo', 'enroll', 'evalType', 'reqs', 'desc', 'gradeMode', 'honors', 'num'].includes(f) && many(lost.length, had.length) && !(lost.length < had.length * 0.9 && believe(f + '!', lost.map((c) => c.crn), L.holdLong * 4))) { kept.add(f); issues.push({ field: f, text: `${lost.length} of ${had.length} classes lost their ${name}` }); doubt(f, [...lost, ...fresh.filter((c) => isBlank(c[f]))]); }
    if (['title', 'instructors', 'meets', 'uLo', 'honors'].includes(f)) {
      const moved = had.filter((c) => c[f] !== undefined && !isBlank(c[f]) && !(f === 'uLo' ? c.uLo === was(c).uLo && (c.uHi === undefined || top(c) === top(was(c))) : sameValue(f, was(c)[f], c[f])));
      if (many(moved.length, had.length) && !(!(f === 'uLo' && moved.length > had.length * 0.6) && !(f === 'meets' && hours(moved, was, had.length)) && believe(f, moved.map((c) => `${c.crn}:${JSON.stringify(f === 'uLo' ? [c.uLo, top(c)] : c[f])}`), ['instructors', 'uLo'].includes(f) ? L.holdLong * 4 : L.holdLong))) { kept.add(f); issues.push({ field: f, text: `${moved.length} of ${had.length} classes changed their ${name} at once, for example CRN ${moved[0].crn} from ${say(f, was(moved[0]))} to ${say(f, moved[0])}` }); doubt(f, [...moved, ...fresh.filter((c) => !met(f, c, moved.length / had.length))]); }
    }
  }
  one(rows, was, past, L, (f, v, changed, ids, how, days = L.holdLong) => {
    if (kept.has(f)) return doubt(f, changed); // the field is in doubt already
    if (told.has(f) || believe(f + '=', ids, days)) return;
    kept.add(f); issues.push({ field: f, text: how === 'all' ? `all ${rows.length} classes now have the same ${FIELDS[f]}, ${JSON.stringify(v)}, which ${ids.length} of them did not have before` : `${ids.length} of ${rows.length} classes changed their ${FIELDS[f]} to ${JSON.stringify(typeof v === 'string' ? v.slice(0, 80) : v)} at once` }); doubt(f, changed);
  });
  const unread = new Map(); // fact -> the classes for which it could not be read, where the rest of the term could
  for (const c of rows) {
    for (const f in SIDE) c[f] ??= was(c)?.[f] ?? SIDE[f];
    const o = was(c), miss = Object.keys(FIELDS).filter((f) => c[f] === undefined);
    // What nobody could read yet is named in `odd`, and the site says "not stated" (scripts/facts.mjs). It goes as soon as the fact is read.
    // A stored fact stands in for an unreadable one for a day. After that it would be an old fact under a new date, unless the whole field is kept and dated.
    const alone = miss.filter((f) => ODD[f] && !kept.has(f)), old_ = new Set(miss.filter((f) => ODD[f] && (!o || o[f] == null || o.odd?.includes(ODD[f]))).map((f) => ODD[f])), gone = new Set([...new Set(alone.map((f) => ODD[f]))].filter((w) => o && !old_.has(w) && blind(c.crn, w)));
    for (const w of new Set(alone.map((f) => ODD[f]))) unread.set(w, [...(unread.get(w) ?? []), c.crn]);
    const odd = [...old_, ...gone]; delete c.odd; if (odd.length) c.odd = odd;
    for (const f of miss) c[f] = (gone.has(ODD[f]) ? undefined : o?.[f]) ?? (f === 'status' ? 2 : structuredClone(EMPTY[f])); // the public list shows published classes only
    const m = sound(c); if (!m.row) { notes.push(`CRN ${c.crn}: ${m.aside}; ${o ? 'kept the stored row' : 'skipped'}`); if (o) out.push(structuredClone(o)); continue; }
    out.push(m.row); const l = [...new Set(miss.filter((f) => !kept.has(f)).map((f) => FIELDS[f]))]; if (l.length) notes.push(`CRN ${c.crn}: ${l.join(', ')} not readable; ${odd.length ? 'not stated on the site' : 'kept the stored value'}`);
  }
  for (const [w, l] of unread) issues.push({ field: w, text: `the ${w} of ${l.length} of ${rows.length} classes could not be read: CRN ${l.slice(0, 5).join(', ')}${l.length > 5 ? ' and others' : ''}` });
  return { courses: out, notes, issues: [...new Map(issues.map((i) => [i.text, i])).values()], kept: [...kept] };
}
/**
 * Classes never all have one enrollment type, exam type, grading, size or requirement. When they seem to, a default stands in for what the
 * catalog did not fill in. Compared with the stored class or, for a new one, the same course in an earlier term.
 */
const MIXED = ['enroll', 'evalType', 'gradeMode', 'honors', 'cap', 'reqs'], USED = { enroll: (x) => ENROLLS.some(([w]) => key(w) === key(x)), evalType: (x) => EVALS.some((l) => l.some((w) => key(w) === key(x))), reqs: (x) => !!tagOf(x) }, UNREAD = { evalType: 'Could not be read', reqs: 'Requirements could not be read' };
function one(rows, was, past, L, found) {
  if (rows.length < L.smallTerm) return;
  for (const f of MIXED) {
    const vals = (c) => (f === 'reqs' ? c?.reqs ?? [] : isBlank(c?.[f]) ? [] : [c[f]]).filter((v) => v !== UNREAD[f]), n = new Map(); for (const c of rows) for (const v of new Set(vals(c))) n.set(v, (n.get(v) ?? 0) + 1);
    const before = (c) => (vals(was(c)).length || f === 'reqs' && was(c)?.reqs ? was(c) : past.get(key(c.title))), stored = rows.filter((c) => was(c) && before(c) === was(c)), used = new Set(stored.flatMap((c) => vals(was(c))));
    for (const [v, k] of n) {
      const all = k >= rows.length * 0.98, other = (c) => { const o = before(c); return o && !vals(o).includes(v); }, mine = (c) => vals(c).includes(v);
      const changed = rows.filter((c) => mine(c) && other(c)), turned = stored.filter((c) => mine(c) && other(c) && vals(was(c)).every((x) => USED[f]?.(x) ?? true)); // a part of the classes: only those we know, and only a word in use, since a new one is judged by its meaning. The way back from a strange word is open
      if (all && changed.length >= 5) { found(f, v, rows.filter((c) => other(c) || !before(c)), changed.map((c) => c.crn), 'all'); break; }
      if (used.has(v) && turned.length >= L.fewest && turned.length > stored.length * L.shareFall) { found(f, v, [...turned, ...rows.filter((c) => !was(c) && mine(c))], turned.map((c) => c.crn), 'part'); break; }
      if (used.has(v) && turned.length >= L.same) { found(f, v, turned, turned.map((c) => c.crn), 'few'); break; }
    }
  }
  // Units that grow threefold, to more than any class had, are a slipped decimal point, even in one class.
  const most = (c) => Math.max(c?.uLo ?? 0, c?.uHi ?? 0), top_ = Math.max(...rows.map((c) => most(was(c)))), leap = rows.filter((c) => was(c)?.uLo > 0 && c.uLo !== undefined && most(c) > top_ && (most(c) >= 3 * most(was(c)) || c.uLo >= 3 * was(c).uLo));
  const none = rows.filter((c) => was(c)?.uLo > 0 && c.uLo === 0); if (none.length >= 2) found('uLo', 0, none, none.map((c) => c.crn), 'few', L.holdLong * 4);
  if (leap.length) found('uLo', most(leap[0]), leap, leap.map((c) => c.crn), 'few', L.holdLong * 4);
  // The same hours, text, name or title in place of several different ones, even if only a few classes have it. It cannot be true of a text; the rest may be.
  for (const [f, least, days] of [['meets', L.same, L.holdLong], ['desc', 3, L.holdLong * 4], ['title', 4, L.holdLong * 4], ['instructors', 4, L.holdLong]]) {
    const say = (c) => (f === 'meets' ? [...new Set((c.meets ?? []).map((m) => `${m.start} to ${m.end}`))].sort().join(', ') : clean(c[f])), to = new Map();
    for (const c of rows) { const o = was(c), a = o && o[f] && say(o), b = c[f] !== undefined && say(c); if (a && b && a !== b && !(f === 'desc' && noText(b))) to.set(b, [...(to.get(b) ?? []), [c, a]]); }
    for (const [v, l] of to) if (l.length >= least && new Set(l.map(([, a]) => a)).size >= 3) { found(f, v, [...l.map(([c]) => c), ...rows.filter((c) => f !== 'meets' && !was(c) && c[f] !== undefined && say(c) === v)], l.map(([c]) => c.crn), 'few', days); break; }
  }
}

const EXAM = { kind: ['kinds', (e) => !e.kind], desc: ['descriptions', (e) => !e.desc], start: ['dates', (e) => !(e.start > '2000')], end: ['last days', (e, was) => was && !(e.end > e.start) && was.end > was.start && e.start === was.start], time: ['times', (e) => !realTime(e.time)], endTime: ['end times', () => false], hours: ['lengths', (e) => !(+e.hours)] };
/** As mend(), for exam records: what most of them lost at once stays as stored. In place. Returns a list of issues. */
export function mendExams(list, stored, L, believe = () => true) {
  const old = new Map(stored.map((e) => [e.crn, e])), out = [], dated = (e) => e?.start > '2000', slot = (e) => `${e.start} ${realTime(e.time) ? e.time.slice(0, 5) : ''}`;
  // Exams do not all have one length, filled in on one day: that is a default until it has lasted. Lengths that change are judged below.
  const long = list.filter((e) => +e.hours > 0), filled = long.filter((e) => !(+old.get(e.crn)?.hours > 0));
  if (long.length >= 12 && filled.length >= 8 && new Set(long.map((e) => +e.hours)).size === 1 && !believe(filled.map((e) => `${e.crn}:${+e.hours} hours`))) for (const e of long) if (+old.get(e.crn)?.hours !== +e.hours) e.hours = undefined;
  // Many exams do not move at once. When they seem to, the same is asked of them as of meeting times.
  const both = list.filter((e) => dated(e) && dated(old.get(e.crn)) && e.time !== undefined), other = (e, o, f) => !!e[f] && !!o[f] && (f === 'hours' ? +e[f] > 0 && +o[f] > 0 && +e[f] !== +o[f] : clean(e[f]) !== clean(o[f]));
  // A kind, a length or a last day tells students as much as the first day. One that is filled in where there was none is not a change.
  const facts = ['end', 'kind', 'desc', 'hours'], changed = (e, o) => facts.filter((f) => other(e, o, f) && !(f === 'end' && !(e.end > e.start))), moved = both.filter((e) => { const o = old.get(e.crn); return (slot(e) !== slot(o) && realTime(e.time) >= realTime(o.time)) || changed(e, o).length > 0; });
  const zone = () => { const n = new Map(), at = (e) => +e.time.slice(0, 2) * 60 + +e.time.slice(3, 5); for (const e of moved) { const o = old.get(e.crn), d = e.start === o.start && realTime(o.time) ? at(e) - at(o) : 1; n.set(d, (n.get(d) ?? 0) + 1); } return [...n].some(([d, k]) => d !== 0 && d % 60 === 0 && k > both.length * 0.6); }; // as hours()
  if (moved.length >= 4 && moved.length > both.length * L.shareFall && (zone() || !believe(moved.map((e) => `${e.crn}:${slot(e)}${changed(e, old.get(e.crn)).map((f) => ' ' + e[f]).join('')}`)))) {
    const all = (e) => [slot(e), ...changed(moved[0], old.get(moved[0].crn)).map((f) => e[f])].join(' ');
    out.push(`${moved.length} of ${both.length} exams moved or changed at once, for example that of CRN ${moved[0].crn} from ${all(old.get(moved[0].crn))} to ${all(moved[0])}`);
    for (const e of moved) { const o = old.get(e.crn), { start, end, time, endTime } = o; Object.assign(e, { start, end, time, endTime }); for (const f of ['kind', 'desc', 'hours']) if (other(e, o, f)) e[f] = o[f]; }
  }
  for (const [f, [name, none]] of Object.entries(EXAM)) {
    const had = list.filter((e) => { const o = old.get(e.crn); return o && (f === 'end' ? o.end > o.start : !none(o)); }), lost = had.filter((e) => e[f] === undefined || none(e, old.get(e.crn))), all = lost.length >= 4 && lost.length > had.length * L.shareFall;
    const unread = list.filter((e) => e[f] === undefined).length; if (all || (unread >= 4 && unread > list.length * L.shareFall)) out.push(`the exam ${name} of ${Math.max(lost.length, unread)} classes could not be read`);
    for (const e of list) {
      const o = old.get(e.crn); if (e[f] !== undefined && !(all && lost.includes(e))) continue;
      if (f === 'start' && o) Object.assign(e, { start: o.start, end: o.end }); else if (f === 'end' && !o) Object.assign(e, { start: '1900-01-01', end: '1900-01-01' }); // without its last day a date would say too much
      else e[f] = o?.[f] ?? (/time/i.test(f) ? '00:00:00' : '');
    }
  }
  return out;
}
/** Exam dates outside their own semester are typing errors or another format. Returns {list, odd}: those keep the stored record, or none. */
export function examsIn(code, list, stored = []) {
  const y = +code.slice(0, 4), [lo, hi] = { '01': [`${y}-01`, `${y}-08`], '02': [`${y}-05`, `${y}-10`], '03': [`${y}-08`, `${y + 1}-02`] }[code.slice(4)], ok = (e) => !(e.start > '2000') || (e.start.slice(0, 7) >= lo && (e.end || e.start).slice(0, 7) <= hi), odd = list.filter((e) => !ok(e));
  return { list: list.flatMap((e) => (ok(e) ? [e] : stored.filter((o) => o.crn === e.crn && ok(o)).slice(0, 1))), odd };
}
/** Has a term begun? Before that its list can be taken down again. */
export const hasBegun = (code, now) => new Date(now).toISOString().slice(0, 10) >= `${code.slice(0, 4)}-${{ '01': '01-10', '02': '05-15', '03': '08-20' }[code.slice(4)]}`;
/** Is a term over? Its record is history then. */
export const isOver = (code, now) => new Date(now).toISOString().slice(0, 7) >= ({ '01': `${code.slice(0, 4)}-07`, '02': `${code.slice(0, 4)}-10`, '03': `${+code.slice(0, 4) + 1}-02` }[code.slice(4)] ?? '9999');
const nameOf = (c) => c.crn + '|' + clean(c.title);
const no = (why) => ({ verdict: 'refuse', why }), hold = (days, why, part = true) => ({ verdict: 'hold', days, why, part });
/**
 * THE RULE for a finished term that comes back with new numbers: plans, seat counts and links know its classes by the old ones, so a class whose title
 * we know keeps its stored row, and the new number is not taken over. -> {courses, other: Map(new number -> the one we know)}
 */
export function ownNumbers(prev, rows) {
  const title = (c) => clean(c.title), old = new Map((prev?.courses ?? []).map((c) => [c.crn, c])), same = (c) => old.has(c.crn) && title(old.get(c.crn)) === title(c), free = new Map([...old].filter(([crn]) => !rows.some((c) => c.crn === crn && same(c)))), other = new Map();
  const like = (c, o) => 2 * (c.instructors === o.instructors) + (c.sec === o.sec);
  for (const c of rows) if (!same(c)) { const o = [...free.values()].filter((x) => title(x) === title(c)).sort((a, b) => like(c, b) - like(c, a))[0]; if (o) { other.set(c.crn, o.crn); free.delete(o.crn); } }
  if (!other.size) return { courses: rows, other };
  const taken = new Set(other.values()); return { courses: [...rows.filter((c) => !other.has(c.crn) && !taken.has(c.crn)), ...[...taken].map((crn) => structuredClone(old.get(crn)))].sort((a, b) => a.crn.localeCompare(b.crn)), other };
}
/** Is this the term we asked for? Asked of the rows as they were read, before anything stored is mixed in. null: yes, as far as one can tell. */
export function whose(prev, rows, L, { over = false, others = [] } = {}) {
  const a = (prev?.courses ?? []).filter(listed), names = new Set(rows.map(nameOf)), like = (l) => l.filter((c) => names.has(nameOf(c))).length / Math.max(1, Math.min(l.length, rows.length));
  if (rows.length >= L.smallTerm) { const twin = others.find((o) => o.courses.length >= L.smallTerm && like(o.courses) > 0.5); if (twin && !(a.length && like(a) > like(twin.courses))) return no(`these are the courses of ${twin.label}`); }
  const now = new Set((over ? ownNumbers(prev, rows).courses : rows).map((c) => c.crn)), overlap = a.filter((c) => now.has(c.crn)).length / Math.min(a.length, rows.length);
  if (Math.min(a.length, rows.length) >= 10 && overlap < L.overlap) return over ? no(`only ${pc(overlap)} of the classes of a finished term are still the same, so its record stays as it is`) : hold(L.holdShort, `only ${pc(overlap)} of course reference numbers (CRNs) match the last read`, false);
  return null;
}
/**
 * May this list of classes replace the stored one? {verdict: 'ok' | 'refuse' | 'hold', why, days}. 'hold': believable only if reads over
 * that many days say the same. others: the other stored terms. short: "30 of 96 courses", when the catalog itself says there are more.
 */
export function judge(prev, courses, L, { over = false, others = [], short = null, uncounted = false } = {}) {
  const a = (prev?.courses ?? []).filter(listed), b = courses.filter(listed); if (!courses.length) return no('the list is empty');
  if (!b.length && (a.length || courses.length >= L.smallTerm)) return a.length ? hold(L.holdLong, 'every course is marked as not published') : no('every course is marked as not published');
  if (!a.length) {
    // A term seen for the first time has no earlier copy of itself. Its courses ran before, mostly with the same units, and most of its professors taught before.
    const blind = (w) => b.filter((c) => c.odd?.includes(w)).length; for (const w of ['units', 'time']) if (blind(w) >= L.fewest && blind(w) > b.length * L.shareFall) return no(`a new term, and the ${w} of ${blind(w)} of ${b.length} classes could not be read`);
    const ran = new Map(others.flatMap((o) => o.courses.map((c) => [clean(c.title), c]))), again = b.filter((c) => ran.has(clean(c.title))), same = again.filter((c) => c.uLo === ran.get(clean(c.title)).uLo).length;
    const all = (l) => new Set(l.flatMap((c) => people(c.instructors).map(bareKey))), who = all(b), met = all(others.flatMap((o) => o.courses)), seen = [...who].filter((n) => met.has(n)).length;
    if (again.length >= L.smallTerm && same < again.length * 0.5) return hold(L.holdLong, `a new term in which ${again.length - same} of ${again.length} courses have other units than before`);
    if (who.size >= L.smallTerm && others.length >= 3 && seen < who.size * 0.2) return hold(L.holdLong, `a new term in which only ${seen} of ${who.size} professors have taught before`);
    return short ? hold(L.holdLong, short) : { verdict: 'ok' };
  }
  if (over) return { verdict: 'ok' }; // what is missing from a finished term is kept, see withPast()
  const why = `${b.length} courses, against ${a.length} before`;
  if (uncounted && b.length < a.length * 0.98) return hold(L.holdLong, `${why}, and the catalog does not say how many there are`);
  if (short && b.length < a.length * 0.98) return hold(L.holdLong, short);
  // Under 40% the site would go back to the semester before (scripts/build-data.mjs), so that takes a month.
  if (a.length >= 10 && b.length < a.length * (1 - L.refuseDrop)) return hold(b.length < a.length * 0.4 ? L.holdLong * 4 : L.holdLong, why);
  if (a.length >= 10 && b.length < a.length * (1 - L.drop)) return hold(L.holdShort, why);
  return { verdict: 'ok' };
}
/** The new list, with the stored classes that it lacks. For a finished term, and while a shrunken list is not yet believed. */
export const withPast = (prev, courses) => { const now = new Set(courses.map((c) => c.crn)); return [...courses.map((c) => (listed(c) ? c : prev.courses.find((o) => o.crn === c.crn && listed(o)) ?? c)), ...prev.courses.filter((c) => !now.has(c.crn))].sort((a, b) => a.crn.localeCompare(b.crn)); };
/** Do two reads say the same? Lists of CRNs or other marks. */
export function similar(a, b) { const s = new Set(a); return b.filter((c) => s.has(c)).length / Math.max(s.size, b.length, 1) >= 0.95; }

/** Does a mass change go on as it began? A few more may join it, and a few may be corrected. a: how it was first seen. */
export function goesOn(a, b) { const s = new Set(b), n = a.filter((c) => s.has(c)).length; return n >= a.length * 0.85 && n >= b.length * 0.5; }

const COMMON = /^(the|and|of|in|for|law|laws|legal|seminar|clinic|fieldwork|advanced|introduction|topics|policy|practice|rights|history|theory|workshop|practicum|research|studies|american|international|with|from)$/;
/** Do two names share a word that says something? */
const sharesName = (a, b) => { const w = (id) => id.split('-').filter((x) => x.length > 3 && !COMMON.test(x)), s = new Set(w(a)); return w(b).some((x) => s.has(x)); };

/**
 * Same term, same CRN, new title, and the same number or professor: a rename. Returns [[oldId, newId]]. `inUse(id)`: other terms list it.
 * `still(id, class)`: is this class, under its new title, the course that other terms list under the old one? If not, the history stays where it is.
 */
export function renames(prev, next, groupId, inUse, still = () => true) {
  const idOf = (c, title = c.title) => groupId(title, `${next.term}-${c.crn}`, c.instructors), now = new Map(next.courses.map((c) => [c.crn, c])), here = new Set(next.courses.map((c) => idOf(c))), before = new Set((prev?.courses ?? []).map((c) => idOf(c))), out = new Map(), named = [];
  for (const o of prev?.courses ?? []) {
    const c = now.get(o.crn); if (!c || isPlaceholder(c.title)) continue;
    const from = idOf(o), to = idOf(c); if (isPlaceholder(o.title)) { named.push([from, to]); continue; } // a class without a name had an id of its own
    if (from === to || here.has(from) || before.has(to)) continue; // the old course is still listed, or the new one already was: two courses
    if (inUse(from) && (inUse(to) || !still(from, c))) continue; // both have their own history, or another topic took the place of this one
    if (numbered(from, to)) continue;
    const who = people(o.instructors).length > 0 && sameNames(people(o.instructors), people(c.instructors)), num = clean(o.num) !== '' && o.num === c.num, told = [o, c].every((x) => clean(x.desc) !== '' && !noText(x.desc));
    if (!(told ? alikeCourse(o, c) && (who || num) : sharesName(from, to) && (who || num) || (who && num && !clean(o.desc + c.desc)))) continue; // the CRN was reused: neither name nor text is alike
    out.set(from, to);
  }
  const from = new Map(); for (const [f, t] of out) from.set(t, [...(from.get(t) ?? []), f]);
  return [...out].filter(([, t]) => from.get(t).length === 1).concat(named); // two courses that take one name are not one course
}
/** Takes back what a wrong title left behind: classes that have the title again that they had before it. In place. Returns [[id, what it no longer leads to]]. ownId: a title's id before any rename is followed. */
export function takenBack(prev, next, aliases, ownId, inUse) {
  const was = new Map((prev?.courses ?? []).map((c) => [c.crn, c])), out = [];
  for (const c of next.courses) { const o = was.get(c.crn), to = o && ownId(c.title), from = o && ownId(o.title); if (o && from !== to && aliases[to] === from) { out.push([to, from]); delete aliases[to]; if (!inUse(from)) for (const k of Object.keys(aliases)) if (aliases[k] === from) aliases[k] = to; } }
  return out;
}

/** Checks one term's change log. `crns`: the classes of that term. Returns {entries, notes}, or {bad} when it should not be believed. */
export function judgeLog({ rows, total }, code, crns, now, L) {
  if (total != null && rows.length < total) return { bad: `${rows.length} of ${total} entries` };
  const other = rows.find((r) => r.t && r.t !== code); if (other) return { bad: `asked for term ${code} and got ${other.t}` };
  const ok = rows.filter((r) => /^\d{3,6}$/.test(r.crn) && r.act && goodTitle(r.title) && r.at > '2015' && Date.parse(r.at) < now + 864e5 && (r.act !== 'changed' || r.what) && !/[\uFFFD]/.test(r.what + r.now)), bad = rows.length - ok.length;
  if (bad > Math.max(1, Math.floor(rows.length * L.badLogRows))) return { bad: `${bad} of ${rows.length} entries are unusable` };
  const edits = ok.filter((r) => r.act === 'changed'), lost = edits.filter((r) => !crns.has(r.crn)).length;
  if (lost >= 5 && lost > edits.length / 2) return { bad: `${lost} of ${edits.length} changed classes are not in the course list` };
  return { entries: ok.map((r) => ({ ...r, t: code })), notes: bad ? [`Change log: ${bad} unusable entr${bad === 1 ? 'y' : 'ies'} skipped.`] : [] };
}
/** Adds a new read to what is stored. The catalog may drop entries from its log; we keep them. `got`: when we first saw an entry. */
export function mergeLog(stored, fresh, got) {
  const by = (e) => [e.t, e.crn, e.act, e.what].join('|'), all = [...stored], have = new Set(all.map((e) => by(e) + e.at + e.now));
  for (const e of fresh) if (!have.has(by(e) + e.at + e.now)) { have.add(by(e) + e.at + e.now); all.push({ ...e, got }); }
  all.sort((a, b) => a.at.localeCompare(b.at) || a.crn.localeCompare(b.crn));
  // The same value logged again with nothing in between is the same change with a new date. The first one stands.
  const last = new Map();
  return all.filter((e) => { const k = by(e) + (/additional/i.test(e.what) ? e.now : ''), p = last.get(k), again = p && e.now != null && p.now === e.now; if (!again) last.set(k, e); return !again; }).slice(-3000);
}
