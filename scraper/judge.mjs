// Decides whether a read of one term may replace the stored copy. Pure functions, no network.
import { goodTitle, listed, people, realTime } from '../scripts/diff.mjs';
import { mend as sound, ODD } from '../scripts/facts.mjs';
import { namesOf, textOf } from './fields.mjs';
import { bareKey, nameKey, sameNames } from '../scripts/names.mjs';
import { clean, isPlaceholder } from '../scripts/titles.mjs';
import { key, tagOf, REQS, ENROLLS, EVALS } from '../scripts/labels.mjs';
import { negates } from './meaning.mjs';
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
    if (clean(a.title) !== clean(c.title)) { const was = old.get(c.crn), known = !!was && clean(was.title) === clean(c.title); if (known) seen.set(c.crn, c); bad.push([{ ...(known ? a : c), crn: undefined }, `the number of another class, ${c.crn}`]); notes.push(`CRN ${c.crn}: listed twice with different titles; ${was ? 'kept the one we know' : 'kept the first'}`); continue; } // the other has lost its number, and may be one we know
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
  if (lost.length > Math.max(few, rows.length * 0.5)) return { bad: `${lost.length} of ${rows.length} rows are unusable, for example CRN ${lost[0][0]?.crn || 'missing'}: ${lost[0][1]}` };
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
 * Returns {courses, notes, issues: [{field, text}], kept: [field], few: [field]} (kept: fields whose stored values stand in for the whole term; few: only for some classes, which say so in `differs`).
 */
/** Nearly every class moved by the same whole number of hours: that is another time zone, not another timetable. */
function hours(moved, was, of) {
  const n = new Map(), at = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5); for (const c of moved) { const a = was(c).meets[0], b = c.meets[0], d = a && b ? at(b.start) - at(a.start) : 1; n.set(d, (n.get(d) ?? 0) + 1); }
  const [d, k] = [...n].sort((a, b) => b[1] - a[1])[0] ?? [1, 0]; return d !== 0 && d % 60 === 0 && k > of * 0.6;
}
/**
 * How well hours and weekdays fit the timetable of earlier terms: Yale's classes begin at ten past, mostly at 10, 12, 2 and 4, and few meet on a Friday.
 * -> (classes) => the worse of the two, in standard errors from the usual. In 2023 to 2027 no term was below -2, and none moved by an hour or a day
 * was above -12. null: too little to go by.
 */
export function timetable(past) {
  const base = [...past.values()].flatMap((c) => c.meets ?? []); if (base.length < 100) return Object.assign(() => null, { rare: () => false });
  const sides = [[(m) => m.start.slice(0, 5), 20], [(m) => m.day, 4]].map(([part, room]) => {
    const n = new Map(); for (const m of base) n.set(part(m), (n.get(part(m)) ?? 0) + 1); const at = (m) => Math.log2(((n.get(part(m)) ?? 0) + 0.5) / (base.length + room)), v = base.map(at), mean = v.reduce((a, x) => a + x, 0) / v.length;
    return { at, mean, sd: Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / v.length) || 1 };
  });
  const score = (classes) => { const l = classes.flatMap((c) => c.meets ?? []); return l.length < 4 ? null : Math.min(...sides.map(({ at, mean, sd }) => (l.reduce((a, m) => a + at(m), 0) / l.length - mean) / (sd / Math.sqrt(l.length)))); };
  return Object.assign(score, { rare: (c) => c.meets.some((m) => base.filter((x) => x.start.slice(0, 5) === m.start.slice(0, 5)).length < base.length * 0.01) });
}
/** The classes that now meet when others that moved with them met. In a new timetable these are few. */
function shuffled(moved, was, f = 'meets') { const k = (c) => (f === 'uLo' ? [`${c.uLo}-${top(c)}`] : f === 'instructors' ? people(c[f]) : c[f]).map((m) => (typeof m === 'string' ? clean(m) : `${m.day} ${m.start} ${m.end}`)).sort().join(), left = new Map(); for (const c of moved) left.set(k(was(c)), (left.get(k(was(c))) ?? 0) + 1); const l = []; for (const c of moved) { const x = k(c), h = left.get(x) ?? 0; if (h) { l.push(c); left.set(x, h - 1); } } return l; }
export function mend(rows, prev, L, believe = () => false, known = new Map(), { past = new Map(), told = new Set(), blind = () => false } = {}) {
  // THE PRINCIPLE: a fact in doubt is not stated, or shown with a mark. No rule here hides a class or a term. A class without a name cannot be shown, so a name
  // in doubt is shown as the catalog has it, marked "mixed", and what was stored under such a mark is no measure for what comes next.
  const doubted = (c) => c.differs?.includes('mixed'), said = new Map(rows.map((c) => [c, c.title]));
  const old = new Map((prev?.courses ?? []).filter((c) => !doubted(c)).map((c) => [c.crn, c])), both = rows.filter((c) => old.has(c.crn)), notes = [], issues = [], kept = new Set(), out = [];
  const was = (c) => old.get(c.crn), many = (n, of) => n >= L.fewest && n > of * L.shareFall;
  const unsaid = new Set(rows.filter((c) => c.meets === undefined)); // the catalog itself gives no time that can be read, which says nothing against the times of the others
  // "Description forthcoming" on many classes is what the catalog says, but it is never put in place of a real description.
  alike(rows, 'desc', noText); alike(rows, 'instructors');
  const real = rows.filter((c) => !isBlank(was(c)?.desc) && was(c).desc !== c.desc); alike(real, 'desc', () => false, rows.length);
  // Nor do a third of the classes meet at the same hours. Days may differ: a default hour is put on every day.
  const at = (c) => [...new Set(c.meets.map((m) => m.start + m.end))].join(), slots = new Map(), timed = rows.filter((c) => c.meets?.length && !was(c)?.meets?.length); for (const c of timed) slots.set(at(c), (slots.get(at(c)) ?? 0) + 1);
  for (const c of timed) if (slots.get(at(c)) >= 20 && slots.get(at(c)) > rows.length * 0.3) c.meets = undefined;
  const fit = timetable(past), righted = (l) => { const a = fit(l.map(was)), b = fit(l); return a !== null && b !== null && a < -4 && b > -3.5 && b - a > 4; }; // the stored times were the mistake
  const late = rows.filter((c) => c.meets?.length && !was(c)?.meets?.length), fits_ = late.length >= 4 ? fit(late) : null;
  if (fits_ !== null && fits_ < -6 && !believe('meets<new', late.map((c) => c.crn), L.holdLong * 2)) { issues.push({ field: 'meets', text: `the meeting times of ${late.length} new classes are not like those of any earlier term, for example CRN ${late[0].crn}, ${say('meets', late[0])}` }); const rest = late.filter((c) => !fit.rare(c)), fine = rest.length < late.length && !(fit(rest) < -4); for (const c of late) if (!fine || fit.rare(c)) c.meets = undefined; }
  const sundays = rows.filter((c) => c.meets?.some((m) => m.day === 'Sunday')); if (sundays.length > 1) for (const c of sundays) c.meets = undefined; // no class has met on one, and several are a mistake
  // A title cut short or set in capitals is the title we have.
  for (const c of both) { const a = clean(was(c).title), b = clean(c.title); if (a !== b && ((b === b.toUpperCase() && a.toUpperCase() === b) || (/(\.\.\.|…)$/.test(b) && a.startsWith(b.replace(/\s*(\.\.\.|…)$/, ''))))) c.title = was(c).title; }
  // Every class has a grading and an enrollment type. One that had it and now has none was not read.
  for (const c of both) for (const f of ['gradeMode', 'enroll']) if (!isBlank(was(c)[f]) && c[f] !== undefined && (isBlank(c[f]) || /^(unknown|undefined|null|n\/?a|error\b.*)$/i.test(clean(c[f])))) c[f] = undefined;
  // So is a text cut off in the middle of a sentence or of a name. A name or a professor taken off the end is a real change. What looks cut for a week is the new text.
  const few = new Set(), cuts = { title: [], desc: [], instructors: [] }; // few: fields of which only some classes wait
  const called = new Set([...old.values()].map((c) => clean(c.title))), swapped = (c) => clean(c.title) !== clean(was(c).title) && called.has(clean(c.title)) && clean(c.desc) !== clean(was(c).desc); // the row of another class, not a name cut short
  for (const c of both) for (const f of ['title', 'desc', 'instructors']) { const a = clean(was(c)[f]), b = clean(c[f]); if (!swapped(c) && (b || f === 'desc' && a && !noText(a) && c[f] !== undefined) && b !== a && a.startsWith(b) && (f === 'desc' ? b.length < a.length * 0.9 && /(^|[^.!?…”"'’)\]])$/u.test(b.replace(/(\s*<[^>]*>?)+$/, '')) : /[\p{L}]$/u.test(b) && (/^[\p{L}]/u.test(a.slice(b.length)) || f === 'instructors' && /^ (?!and\b)[\p{L}]/u.test(a.slice(b.length))))) cuts[f].push(c); }
  const ends = both.filter((c) => { const a = clean(was(c).title), b = clean(c.title); return b && b !== a && a.startsWith(b) && !swapped(c); }); if (ends.length >= 3) cuts.title = [...new Set([...cuts.title, ...ends])];
  if (cuts.desc.length >= 3) cuts.desc = both.filter((c) => { const a = clean(was(c).desc), b = clean(c.desc); return cuts.desc.includes(c) || b && b !== a && a.startsWith(b); }); // then one that happens to end with a sentence as well
  for (const [f, l] of Object.entries(cuts)) if (l.length && !believe(f + '<', l.map((c) => c.crn), L.holdLong)) { few.add(f); issues.push({ field: f, text: `the ${FIELDS[f]} of ${l.length} of ${rows.length} classes end${l.length === 1 ? 's' : ''} earlier than before, as if cut off, for example CRN ${l[0].crn}` }); for (const c of l) { (c.differs ??= new Set()).add(f === 'title' ? 'name' : ODD[f]); c[f] = was(c)[f]; } }
  for (const c of rows) { const o = !was(c) && c.title && c.title === c.title.toUpperCase() && past.get(key(c.title)); if (o) c.title = o.title; }
  // A new class whose name breaks off inside a word of a course we know has that course's name.
  // With several such courses nobody can say which one it is, and the class waits for a week.
  const cutNew = []; for (const c of rows) if (!was(c) && clean(c.title).length >= 12 && /\p{L}$/u.test(clean(c.title)) && !past.has(key(c.title))) { const b = clean(c.title), l = [...new Set([...past.values()].map((o) => clean(o.title)).filter((a) => a.startsWith(b) && /^\p{Ll}(\p{Ll}|\s)/u.test(a.slice(b.length))))]; if (l.length === 1) c.title = l[0]; else if (l.length) cutNew.push(c); }
  if (cutNew.length && !believe('title<new', cutNew.map((c) => c.crn), L.holdLong)) { few.add('title'); issues.push({ field: 'title', text: `the names of ${cutNew.length} new classes look cut off, for example CRN ${cutNew[0].crn}, ${say('title', cutNew[0])}` }); for (const c of cutNew) c.title = undefined; }
  // A course keeps its description from year to year. New classes that have the name of one known course and the description of another are mixed up.
  const texts = new Map(); for (const o of past.values()) if (clean(o.desc).length >= 80) texts.set(clean(o.desc), (texts.get(clean(o.desc)) ?? new Set()).add(clean(o.title)));
  const fits = (title, c) => !!texts.get(clean(c.desc))?.has(clean(title)), crossed = rows.filter((c) => !was(c) && past.has(key(c.title)) && texts.has(clean(c.desc)) && !fits(c.title, c));
  // The same told by the numbers, where descriptions say nothing: most known names stand beside the number of another course.
  const numOf = new Map(); for (const o of past.values()) if (o.num) numOf.set(o.num, (numOf.get(o.num) ?? new Set()).add(clean(o.title)));
  const titled = rows.filter((c) => !was(c) && c.num && past.has(key(c.title))), strayed = titled.filter((c) => past.get(key(c.title)).num !== c.num && numOf.has(c.num) && !numOf.get(c.num).has(clean(c.title)));
  if (strayed.length >= L.fewest && strayed.length > titled.length * 0.5) for (const c of strayed) if (!crossed.includes(c)) crossed.push(c);
  // Most still have their course's usual number: then the names are right, and only the descriptions wait. Otherwise nobody can say which names are.
  if (crossed.length >= 3) { const f = crossed.filter((c) => c.num && past.get(key(c.title)).num === c.num).length * 2 > crossed.length ? 'desc' : 'title', l = rows.filter((c) => !was(c) && c.title && !fits(c.title, c)); if (!believe(f + '<mix', l.map((c) => c.crn), L.holdLong * 4)) { few.add(f); issues.push({ field: f, text: `${crossed.length} new classes have the name of one course and the description of another, for example CRN ${crossed[0].crn}, ${say('title', crossed[0])}` }); if (f === 'title') for (const c of l) c.title = undefined; else for (const c of crossed) c.desc = undefined; } }
  // The same for classes that are there without a description.
  const filled_ = rows.filter((c) => was(c) && isBlank(was(c).desc) && past.has(key(c.title)) && texts.has(clean(c.desc)) && !fits(c.title, c));
  if (filled_.length >= 3 && !believe('desc<fill', filled_.map((c) => c.crn), L.holdLong)) { few.add('desc'); issues.push({ field: 'desc', text: `${filled_.length} classes got the description of another course, for example CRN ${filled_[0].crn}, ${say('title', filled_[0])}` }); for (const c of filled_) c.desc = undefined; }
  // A new class whose professor's name breaks off inside the name of one we know: it was not read, unless it stays so for a week.
  const everyone = [...known.values()], broken = (n) => n.length > 3 && !known.has(n.toLowerCase()) && everyone.some((a) => a.startsWith(n) && /^\p{Ll}/u.test(a.slice(n.length))), torn = rows.filter((c) => isBlank(was(c)?.instructors) && typeof c.instructors === 'string' && people(c.instructors).some(broken));
  if (torn.length && !believe('instructors<new', torn.map((c) => c.crn), L.holdLong)) for (const c of torn) c.instructors = undefined;
  // The stored names were cut off, and now the rest of each is there.
  const rest = new Map(both.flatMap((c) => ['title', 'instructors'].flatMap((f) => { const a = clean(was(c)[f]), b = clean(c[f]); return a && b !== a && b.startsWith(a) && /^\p{Ll}/u.test(b.slice(a.length)) ? [[f + c.crn, b.slice(a.length)]] : []; }))), whole = new Set(rest.values()).size > 1 || rest.size < 3 ? rest : new Map();
  for (const c of rows) { if (c.uLo === undefined || c.uLo === 0 && (c.uHi > 0 || isBlank(was(c)?.uLo)) || c.uLo > 20 || c.uHi > 20) c.uLo = c.uHi = undefined; else if (c.uHi === undefined && !was(c)) c.uHi = 0; }
  // New classes, and those that had nothing stored, arrive in the same doubtful format. What they say there is not believed either.
  // In a term that is filling up, people we know who now appear are no sign of a new format.
  const names = new Set([...old.values()].map((c) => clean(c.title))), usual = new Set([...old.values()].map((c) => c.uLo)), met = (f, c, share) => (f === 'uLo' && share < 0.6 && usual.has(c.uLo)) || f === 'instructors' && share < 0.6 && typeof c.instructors === 'string' && people(c.instructors).every((n) => known.has(nameKey(n))) || f === 'title' && !names.has(clean(c.title)) && goodTitle(c.title) && share < 0.6;
  const doubt = (f, l) => { for (const c of l) { if (was(c) && c[f] !== undefined && !sameValue(f, was(c)[f], c[f])) (c.differs ??= new Set()).add(ODD[f] ?? { title: 'name', num: 'number', sec: 'number' }[f] ?? f); c[f] = undefined; if (f === 'uLo') c.uHi = undefined; } };
  const here = new Set(rows.map((c) => c.crn)), wait = new Map(), odd_ = patterns(rows, was, [...old.values()].filter((o) => !here.has(o.crn)), L, righted), strange = new Set(odd_.map((p) => p.f));
  const waits = (f, l) => { doubt(f, l); for (const c of l) wait.set(c.crn, (wait.get(c.crn) ?? new Set()).add(f)); };
  // Classes that now have the names of others may have their other facts as well: the whole row waits. Two that trade places are believed.
  // Names that go to the professors who taught those courses before, and did not teach the stored ones, are put right and not mixed up.
  const home = (c, title) => { const o = past.get(key(title)); return !!o && people(o.instructors).some((n) => people(c.instructors).map(nameKey).includes(nameKey(n))); }, backHome = (l) => l.filter((c) => was(c) && home(c, c.title) && !home(c, was(c).title)).length * 2 > l.length;
  for (const p of [...odd_]) if (['title', 'desc'].includes(p.f) && backHome(p.classes)) odd_.splice(odd_.indexOf(p), 1);
  for (const p of odd_) if (p.f === 'title') { const mixed = (c) => was(c) && names.has(clean(c.title)) && clean(c.title) !== clean(was(c).title) && !(clean(c.desc) === clean(was(c).desc) && fits(c.title, c) && !fits(was(c).title, c)); if (p.classes.filter(mixed).length < 3 || believe('title~', p.classes.map((c) => c.crn), p.days)) continue; const l = rows.filter(mixed); // in a mix-up, every class with the name of another is in doubt
    few.add('title'); issues.push({ field: 'title', text: `${l.length} classes now have the names of other classes, for example CRN ${l[0].crn}, from ${say('title', was(l[0]))} to ${say('title', l[0])}` }); for (const c of l) { const o = structuredClone(was(c)); delete o.differs; Object.assign(c, o, { differs: new Set(['name']) }); } for (const c of rows) if (!was(c) && names.has(clean(c.title))) c.title = undefined; }
  // Units that go back to what the same courses had in earlier terms: the stored ones were the mistake.
  const asBefore = (l) => { const o = l.filter((c) => past.has(key(c.title))), eq = (c, x) => x.uLo === past.get(key(c.title)).uLo && top(x) === top(past.get(key(c.title))); return o.length >= 3 && o.filter((c) => eq(c, c)).length >= o.length * 0.8 && o.filter((c) => eq(c, was(c))).length < o.length * 0.5; };
  for (const [f, name] of Object.entries(FIELDS)) {
    const unread = rows.filter((c) => c[f] === undefined), had = both.filter((c) => !isBlank(was(c)[f])), fresh = rows.filter((c) => !old.has(c.crn) || isBlank(was(c)[f])), lost = had.filter((c) => c[f] !== undefined && isBlank(c[f]));
    if (many(unread.length, rows.length)) { kept.add(f); issues.push({ field: f, text: `the ${name} of ${unread.length} of ${rows.length} classes could not be read` }); if (f === 'meets' && (prev || unread.some((c) => !unsaid.has(c)))) doubt(f, rows); }
    if (['instructors', 'meets', 'uLo', 'enroll', 'evalType', 'reqs', 'desc', 'gradeMode', 'honors', 'num'].includes(f) && many(lost.length, had.length) && !(lost.length < had.length * 0.9 && believe(f + '!', lost.map((c) => c.crn), L.holdLong * 4))) { kept.add(f); issues.push({ field: f, text: `${lost.length} of ${had.length} classes lost their ${name}` }); doubt(f, [...lost, ...fresh.filter((c) => isBlank(c[f]))]); }
    if (['title', 'instructors', 'meets', 'uLo', 'cap'].includes(f)) { // the Honors limit has few values, see one()
      const moved = had.filter((c) => c[f] !== undefined && !isBlank(c[f]) && !whole.has(f + c.crn) && !(f === 'uLo' ? c.uLo === was(c).uLo && (c.uHi === undefined || top(c) === top(was(c))) : sameValue(f, was(c)[f], c[f])));
      if (many(moved.length, had.length) && !(f === 'uLo' && asBefore(moved)) && !(f === 'meets' && righted(moved)) && !(!(f === 'uLo' && moved.length > had.length * 0.6) && !(f === 'meets' && hours(moved, was, had.length)) && believe(f, moved.map((c) => `${c.crn}:${JSON.stringify(f === 'uLo' ? [c.uLo, top(c)] : c[f])}`), ['instructors', 'uLo'].includes(f) ? L.holdLong * 4 : f === 'cap' || f === 'meets' && !strange.has(f) && !(shuffled(moved, was).length >= moved.length * 0.8) ? L.holdShort : L.holdLong))) { kept.add(f); issues.push({ field: f, text: `${moved.length} of ${had.length} classes changed their ${name} at once, for example CRN ${moved[0].crn} from ${say(f, was(moved[0]))} to ${say(f, moved[0])}` }); doubt(f, [...moved, ...fresh.filter((c) => !met(f, c, moved.length / had.length))]); }
    }
  }
  one(rows, was, past, L, (f, v, changed, ids, how) => {
    if (kept.has(f)) return doubt(f, changed); // the field is in doubt already
    if (told.has(f) || believe(f + '=', ids, L.holdLong)) return;
    (how === 'few' ? few : kept).add(f); issues.push({ field: f, text: how === 'all' ? `all ${rows.length} classes now have the same ${FIELDS[f]}, ${JSON.stringify(v)}, which ${ids.length} of them did not have before` : `${ids.length} of ${rows.length} classes changed their ${FIELDS[f]} to ${JSON.stringify(typeof v === 'string' ? v.slice(0, 80) : v)} at once` }); (how === 'few' ? waits : doubt)(f, changed);
  });
  for (const { f, text, classes, days } of odd_) { if (told.has(f)) continue;
    const mine = classes.filter((c) => c[f] !== undefined && (!was(c) || !sameValue(f, was(c)[f], c[f]) || f === 'uLo' && top(c) !== top(was(c)))), sure = believe(f + '~', classes.map((c) => c.crn), days); if (!mine.length || sure || f === 'uLo' && asBefore(mine)) continue;
    if (!kept.has(f)) { few.add(f); issues.push({ field: f, text: `${mine.length} of ${rows.length} classes changed their ${FIELDS[f]} in one and the same way, ${text}, for example CRN ${mine[0].crn}` }); } waits(f, mine);
  }
  // Courses mostly return as they were: in eight terms, at most a fifth had other requirements, and fewer had other units or types. New classes of which
  // many differ were not read right. They say so for a week, and then what the catalog says is true.
  const tags = (c) => (c.reqs ?? []).map((x) => tagOf(x) ?? clean(x)), ago = rows.map((c) => past.get(key(c.title))).filter(Boolean), then_ = new Set(ago.flatMap(tags)), both_ = new Set(rows.flatMap(tags).filter((x) => then_.has(x))); // a label that came or went has its own rule in meaning.mjs
  const plain = { uLo: (c) => `${c.uLo} ${top(c)}`, enroll: (c) => key(c.enroll), gradeMode: (c) => c.gradeMode, evalType: (c) => key(c.evalType ?? ''), reqs: (c) => tags(c).filter((x) => both_.has(x)).sort().join() };
  for (const [f, say_] of Object.entries(plain)) { if (told.has(f)) continue;
    const known_ = rows.filter((c) => (!was(c) || was(c).odd?.includes(ODD[f])) && c[f] !== undefined && past.has(key(c.title))), other = known_.filter((c) => say_(c) !== say_(past.get(key(c.title))));
    const filled = (l) => l.filter((c) => !isBlank(c[f])).length; if (filled(other) < L.fewest || filled(other) < filled(known_) * 0.4 || // what is still empty in a term that is being prepared proves nothing
       believe(f + '<past', other.map((c) => c.crn), L.holdLong)) continue;
    few.add(f); issues.push({ field: f, text: `the ${FIELDS[f]} of ${other.length} of ${known_.length} new classes differ from the same courses in earlier terms, for example CRN ${other[0].crn}` }); for (const c of other) { c[f] = undefined; if (f === 'uLo') c.uHi = undefined; wait.set(c.crn, (wait.get(c.crn) ?? new Set()).add(f)); }
  }
  const waits_ = (c, f) => wait.get(c.crn)?.has(f === 'uHi' ? 'uLo' : f); // both ends of the units wait together
  const unread = new Map(); // fact -> the classes for which it could not be read, where the rest of the term could
  for (const c of rows) {
    if (c.title === undefined && !was(c) && goodTitle(said.get(c))) { c.title = said.get(c); (c.differs ??= new Set()).add('mixed'); }
    for (const f in SIDE) c[f] ??= was(c)?.[f] ?? SIDE[f];
    const o = was(c), miss = Object.keys(FIELDS).filter((f) => c[f] === undefined);
    // What nobody could read yet is named in `odd`, and the site says "not stated" (scripts/facts.mjs). It goes as soon as the fact is read.
    // A stored fact stands in for an unreadable one for a day. After that it would be an old fact under a new date, unless the whole field is kept and dated.
    const alone = miss.filter((f) => ODD[f] && !kept.has(f) && !waits_(c, f)), old_ = new Set(miss.filter((f) => ODD[f] && (!o || o[f] == null || o.odd?.includes(ODD[f]))).map((f) => ODD[f])), gone = new Set([...new Set(alone.map((f) => ODD[f]))].filter((w) => o && !old_.has(w) && blind(c.crn, w)));
    for (const w of new Set(alone.map((f) => ODD[f]))) unread.set(w, [...(unread.get(w) ?? []), c.crn]);
    const odd = [...old_, ...gone]; delete c.odd; if (odd.length) c.odd = odd;
    for (const f of miss) c[f] = (gone.has(ODD[f]) ? undefined : o?.[f]) ?? (f === 'status' ? 2 : structuredClone(EMPTY[f])); // the public list shows published classes only
    if (c.differs) c.differs = [...c.differs]; // what the catalog says now, and we do not repeat: the page of the class says so
    const m = sound(c); if (!m.row) { notes.push(`CRN ${c.crn}: ${m.aside}; ${o ? 'kept the stored row' : 'skipped'}`); if (o) out.push(structuredClone(o)); continue; }
    out.push(m.row); const l = [...new Set(miss.filter((f) => !kept.has(f) && !waits_(c, f)).map((f) => FIELDS[f]))]; if (l.length) notes.push(`CRN ${c.crn}: ${l.join(', ')} not readable; ${odd.length ? 'not stated on the site' : 'kept the stored value'}`);
  }
  for (const [w, l] of unread) issues.push({ field: w, text: `the ${w} of ${l.length} of ${rows.length} classes could not be read: CRN ${l.slice(0, 5).join(', ')}${l.length > 5 ? ' and others' : ''}` });
  return { courses: out, notes, issues: [...new Map(issues.map((i) => [i.text, i])).values()], kept: [...kept], few: [...few] };
}
/** The semester that must be in the catalog on this day, when it has no more than a few classes: the fall from July 15, the spring from December 1. null: all is well. */
export function absentTerm(now, classes, L) {
  const d = new Date(now).toISOString(), y = +d.slice(0, 4), code = d.slice(5, 10) >= '12-01' ? `${y + 1}01` : d.slice(5, 10) >= '07-15' ? `${y}03` : `${y}01`; return classes(code) < L.fewest ? code : null;
}
/**
 * Classes never all have one enrollment type, exam type, grading, size or requirement. When they seem to, a default stands in for what the
 * catalog did not fill in. Compared with the stored class or, for a new one, the same course in an earlier term.
 */
const TAGS = new Set(REQS.map(([, t]) => t)), MIXED = ['enroll', 'evalType', 'gradeMode', 'honors', 'cap', 'reqs'], USED = { enroll: (x) => ENROLLS.some(([w]) => key(w) === key(x)), evalType: (x) => EVALS.some((l) => l.some((w) => key(w) === key(x))), reqs: (x) => TAGS.has(x) }, UNREAD = { evalType: 'Could not be read', reqs: 'Requirements could not be read' };
function one(rows, was, past, L, found) {
  if (rows.length < L.smallTerm) return;
  for (const f of MIXED) {
    const vals = (c) => (f === 'reqs' ? (c?.reqs ?? []).map((x) => tagOf(x) ?? x) : isBlank(c?.[f]) ? [] : [c[f]]).filter((v) => v !== UNREAD[f]), n = new Map(); for (const c of rows) for (const v of new Set(vals(c))) n.set(v, (n.get(v) ?? 0) + 1);
    const before = (c) => (vals(was(c)).length || f === 'reqs' && was(c)?.reqs ? was(c) : past.get(key(c.title))), stored = rows.filter((c) => was(c) && before(c) === was(c)), used = new Set(stored.flatMap((c) => vals(was(c))));
    const settled = rows.filter((c) => c.curbed).length < rows.length * 0.5; // after add/drop the catalog says for which classes the Honors limit applies: many at once, and true
    for (const [v, k] of n) {
      const filled = rows.filter((c) => was(c) && !vals(was(c)).length && vals(c).includes(v)); // had none, and has the doubtful one now
      const all = k >= rows.length * 0.98, other = (c) => { const o = before(c); return o && !vals(o).includes(v); }, mine = (c) => vals(c).includes(v);
      const changed = rows.filter((c) => mine(c) && other(c)), again = (c) => f === 'reqs' && !vals(was(c)).length && (!past.has(key(c.title)) || vals(past.get(key(c.title))).includes(v)), turned = stored.filter((c) => mine(c) && other(c) && !again(c) && !(f === 'honors' && v === 1 && c.curbed && was(c).honors === 2 && settled) && vals(was(c)).every((x) => USED[f]?.(x) ?? true)); // a part of the classes: only those we know, and only a word in use, since a new one is judged by its meaning. The way back from a strange word is open, and so is a label that the course had last year, in a term that is being filled in
      if (all && changed.length >= 5) { found(f, v, rows.filter((c) => other(c) || !before(c)), changed.map((c) => c.crn), 'all'); break; }
      if (used.has(v) && turned.length >= L.fewest && turned.length > stored.length * L.shareFall) { found(f, v, [...new Set([...turned, ...filled, ...rows.filter((c) => !was(c) && mine(c))])], turned.map((c) => c.crn), 'part'); break; }
      if (f === 'reqs' && used.size > 0 && !used.has(v) && !negates(v) && turned.length >= L.fewest && turned.length > stored.length * L.shareFall) { found(f, v, turned, turned.map((c) => c.crn), 'part'); break; } // a new label on so many classes at once. Where no class of the term had any, the labels have only now been filled in, and are read as in a new term
      if (used.has(v) && turned.length >= (f === 'cap' ? L.fewest : L.same)) { // sizes change in every add/drop period
        found(f, v, [...new Set([...turned, ...filled])], turned.map((c) => c.crn), 'few'); break; }
    }
  }
}

const KEEP = { meets: 4, instructors: 4, uLo: 4, desc: 3, title: 3, reqs: 4, evalType: 4 }; // from this many classes on, one pattern is no accident
/**
 * Changes that follow one pattern in several classes of one read: a fault does that, and a registrar does not. Each value may look right.
 * The same new value in place of different ones, the same step (an hour, a day, a unit), the same thing added, or values that traded places.
 * Different changes in different classes are believed at once. -> [{f, text, classes, days}]
 */
function patterns(rows, was, gone, L, righted = () => false) {
  if (rows.length < L.smallTerm) return [];
  const out = [], min = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5), DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], slot = (m) => `${m.day} ${m.start.slice(0, 5)} to ${m.end.slice(0, 5)}`, known = rows.filter(was), now = new Map(rows.map((c) => [c.crn, c]));
  const same = (l) => (l.length && l.every((x) => x === l[0]) ? l[0] : null), whole = (f, c) => (f === 'meets' ? c.meets.map(slot).sort().join(', ') : f === 'uLo' ? `${c.uLo} to ${top(c)}` : clean(c[f]));
  for (const [f, least] of Object.entries(KEEP)) {
    const groups = new Map(), put = (k, c, old) => groups.set(k, [...(groups.get(k) ?? []), [c, old]]), ok = (c) => c?.[f] !== undefined && !isBlank(c[f]) && !(f === 'desc' && noText(c[f]));
    const moved = known.filter((c) => ok(c) && whole(f, c) !== whole(f, was(c)) && (f === 'uLo' || !sameValue(f, was(c)[f], c[f]))), holders = new Map(); for (const o of known.map(was).concat(gone)) if (ok(o)) holders.set(whole(f, o), [...(holders.get(whole(f, o)) ?? []), o]);
    for (const c of ['reqs', 'evalType'].includes(f) ? [] : moved) { // those two have few values, see one()
      const o = was(c), none = !ok(o), a = none ? null : whole(f, o), b = whole(f, c); // null: had none before, and only joins what others show
      if (f === 'meets') {
        const A = [...o.meets].sort((x, y) => slot(x).localeCompare(slot(y))), B = [...c.meets].sort((x, y) => slot(x).localeCompare(slot(y))), hrs = (l) => [...new Set(l.map((m) => slot(m).replace(/^\w+ /, '')))].sort().join(', ');
        if (!none && hrs(A) !== hrs(B)) put(`to ${hrs(B)}`, c, hrs(A));
        if (!none && A.length === B.length) { const d = same(A.flatMap((m, i) => (m.day === B[i].day ? [min(B[i].start) - min(m.start), min(B[i].end) - min(m.end)] : [NaN]))); if (d && d % 60 === 0) put(`by ${d / 60} hour${Math.abs(d) > 60 ? 's' : ''}`, c, a + d + c.crn); }
        const k = same(c.meets.map((m) => m.day).length === o.meets.length ? o.meets.map((m, i) => (c.meets[i].start === m.start ? (DAYS.indexOf(c.meets[i].day) - DAYS.indexOf(m.day) + 7) % 7 : NaN)) : []); if (k && o.meets.length) put(`by ${k} day${k > 1 ? 's' : ''}`, c, a + c.crn);
        const had = new Set(o.meets.map(slot)), more = c.meets.map(slot).filter((x) => !had.has(x)); if (more.length && more.length === c.meets.length - o.meets.length) for (const x of more) put(`by adding ${x}`, c, none ? null : a + c.crn);
        if (!none && !more.length && c.meets.length < o.meets.length) put('by losing some of their meetings', c, a + c.crn);
      } else if (none) { if (f === 'desc' && !noText(b)) put(`to "${b.slice(0, 80)}"`, c, clean(c.title)); } else if (f === 'uLo') { const d = c.uLo - o.uLo; put(d ? `by ${d}` : 'at the upper end', c, a + c.crn); } else put(`to "${b.slice(0, 80)}"`, c, a);
      if (f === 'instructors' && !none) { const had = people(o[f]), more = people(c[f]).filter((n) => !had.includes(n)); if (more.length && had.every((n) => people(c[f]).includes(n))) put(`by adding ${more.join(', ')}`, c, a + c.crn); }
      const from = holders.get(b); if (f !== 'uLo' && from?.length && from[f === 'desc' ? 'some' : 'every']((x) => { const n = now.get(x.crn); return x.crn !== c.crn && (!n || !ok(n) || whole(f, n) !== b); })) put('to what other classes had', c, b);
    }
    if (f === 'reqs') for (const c of known) if (ok(c)) { // what each lost differs, or else it is one label with a new name, see meaning.mjs
      const old = (was(c).reqs ?? []), lost = old.filter((x) => !c.reqs.some((y) => clean(x) === clean(y) || tagOf(x) && tagOf(x) === tagOf(y))); if (lost.length || !old.length) put(`to "${c.reqs.map(clean).sort().join('; ').slice(0, 80)}"`, c, old.length ? lost.map(clean).sort().join() : null);
    }
    if (['meets', 'reqs', 'uLo', 'instructors'].includes(f)) { const all = known.filter((c) => c[f] !== undefined && was(c)[f] != null && (f === 'uLo' ? whole(f, c) !== whole(f, was(c)) : !sameValue(f, was(c)[f], c[f]))), l = shuffled(all, was, f); if (l.length >= all.length * 0.5) for (const c of l) put('to what the others of them had', c, c.crn); }
    if (f !== 'uLo' && f !== 'title') for (const c of known) if (c[f] !== undefined && isBlank(c[f]) && ok(was(c))) put('by losing them', c, c.crn);
    const hit = new Map(); let text = ''; // a text that several different classes now share is wrong whatever else happens
    // In add/drop, a few classes do move to one hour on one day. The same step for several is still no accident.
    if (f === 'meets') for (const [k, l] of groups) if (/^by -?\d/.test(k) && righted(l.map(([c]) => c))) groups.delete(k);
    for (const [k, l] of groups) if (l.filter(([, o]) => o !== null).length >= (f === 'meets' && /^to (?!what)/.test(k) ? L.fewest : least) && new Set(l.map(([, o]) => o)).size >= Math.min(3, least)) { text ||= k; for (const [c] of l) hit.set(c.crn, c); }
    if (f === 'uLo') { // a slipped decimal point, and units that fall to nothing
      const most = (c) => Math.max(c?.uLo ?? 0, c?.uHi ?? 0), limit = Math.max(...known.map((c) => most(was(c)))), paid = known.filter((c) => was(c).uLo > 0 && c.uLo !== undefined), none = paid.filter((c) => c.uLo === 0);
      for (const c of paid) if (most(c) > limit && (most(c) >= 3 * most(was(c)) || c.uLo >= 3 * was(c).uLo) || none.length >= 2 && c.uLo === 0) { text ||= `to ${most(c)}`; hit.set(c.crn, c); }
    }
    if (hit.size && f === 'desc') for (const c of moved) if (holders.get(whole(f, c))?.some((x) => x.crn !== c.crn)) hit.set(c.crn, c);
    if (hit.size) { const l = [...hit.values()], v = f === 'desc' || f === 'title' ? clean(l[0][f]) : null; out.push({ f, text, classes: v && l.every((c) => clean(c[f]) === v) ? [...l, ...rows.filter((c) => !was(c) && clean(c[f]) === v)] : l, days: f === 'uLo' || f === 'desc' || f === 'title' ? L.holdLong * 4 : L.holdLong }); }
  }
  return out;
}

const EXAM = { kind: ['kinds', (e) => !e.kind], desc: ['descriptions', (e) => !e.desc], start: ['dates', (e) => !(e.start > '2000')], end: ['last days', (e, was) => was && !(e.end > e.start) && was.end > was.start && e.start === was.start], time: ['times', (e) => !realTime(e.time)], endTime: ['end times', () => false], hours: ['lengths', (e) => !(+e.hours)] };
/** As mend(), for exam records: what most of them lost at once stays as stored. In place. Returns a list of issues. */
export function mendExams(list, stored, L, believe = () => true, gone = []) {
  const old = new Map(stored.map((e) => [e.crn, e])), out = [], dated = (e) => e?.start > '2000', slot = (e) => `${e.start} ${realTime(e.time) ? e.time.slice(0, 5) : ''}`;
  // gone: the stored exams that the catalog no longer has, of classes that are still there. Several on one day, perhaps given to others: the exams were put
  // under wrong classes. For a week they all stay as they were.
  if (gone.length >= 4) {
    const fresh = list.filter((e) => dated(e) && !old.has(e.crn)), lost = new Set(gone.map((e) => e.crn));
    if (believe(['exams gone'])) list.splice(0, list.length, ...list.filter((e) => !lost.has(e.crn)));
    else { const rest = (fresh.length >= 4 ? list.filter((e) => !dated(e) && !old.has(e.crn)) : list).filter((e) => !lost.has(e.crn)); list.splice(0, list.length, ...rest, ...(fresh.length >= 4 ? stored : gone).map((e) => structuredClone(e))); return [`${gone.length} classes lost their exams at once${fresh.length >= 4 ? `, and ${fresh.length} others got one` : ''}, for example CRN ${gone[0].crn}`]; }
  }
  const night = list.filter((e) => realTime(e.time) && (e.time < '07' || e.time >= '19') && old.get(e.crn)?.time !== e.time); // no exam begins at night
  for (const e of night.length >= 4 ? list.filter((x) => old.has(x.crn) && x.time !== old.get(x.crn).time) : night) e.time = undefined; // several: that day's other new hours are no better
  // Exams do not all have one length, filled in on one day: that is a default until it has lasted. Lengths that change are judged below.
  const long = list.filter((e) => +e.hours > 0), filled = long.filter((e) => !(+old.get(e.crn)?.hours > 0));
  if (long.length >= 12 && filled.length >= 8 && new Set(long.map((e) => +e.hours)).size === 1 && !believe(filled.map((e) => `${e.crn}:${+e.hours} hours`))) for (const e of long) if (+old.get(e.crn)?.hours !== +e.hours) e.hours = undefined;
  // Many exams do not move at once. When they seem to, the same is asked of them as of meeting times.
  const both = list.filter((e) => dated(e) && dated(old.get(e.crn)) && e.time !== undefined), other = (e, o, f) => !!e[f] && !!o[f] && (f === 'hours' ? +e[f] > 0 && +o[f] > 0 && +e[f] !== +o[f] : clean(e[f]) !== clean(o[f]));
  // A kind, a length or a last day tells students as much as the first day. One that is filled in where there was none is not a change.
  const facts = ['end', 'kind', 'desc', 'hours'], changed = (e, o) => facts.filter((f) => other(e, o, f) && !(f === 'end' && !(e.end > e.start))), moved = both.filter((e) => { const o = old.get(e.crn); return (slot(e) !== slot(o) && realTime(e.time) >= realTime(o.time)) || changed(e, o).length > 0; });
  const zone = () => { const n = new Map(), at = (e) => +e.time.slice(0, 2) * 60 + +e.time.slice(3, 5); for (const e of moved) { const o = old.get(e.crn), d = e.start === o.start && realTime(o.time) ? at(e) - at(o) : 1; n.set(d, (n.get(d) ?? 0) + 1); } return [...n].some(([d, k]) => d !== 0 && d % 60 === 0 && k > both.length * 0.6); }; // as hours()
  // A few that change in one and the same way are no accident either: the same step for several dates, one date or hour for all, or nothing at all.
  const min = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5), ways = new Map(), way = (k, e, was) => ways.set(k, [...(ways.get(k) ?? []), [e, was]]);
  for (const e of list) { const o = old.get(e.crn); if (!dated(o) || e.start === undefined) continue;
    if (!dated(e)) way('no date', e, e.crn); else if (e.start !== o.start) { way(`by ${(Date.parse(e.start) - Date.parse(o.start)) / 864e5} days`, e, o.start); way(`to ${e.start}`, e, o.start); if (stored.some((x) => x.crn !== e.crn && x.start === e.start && x.kind !== 'SS')) way('dates of others', e, e.crn); }
    if (e.time !== undefined && realTime(o.time)) { if (!realTime(e.time)) { if (clean(e.kind) === clean(o.kind)) way('no time', e, e.crn); } else if (e.time !== o.time) way(`by ${min(e.time) - min(o.time)} minutes`, e, e.crn); } if (o.kind && e.kind === '') way('no kind', e, e.crn); }
  const alike_ = new Set([...ways].filter(([k, l]) => l.length >= 4 && new Set(l.map(([, w]) => w)).size >= 3).flatMap(([, l]) => l.map(([e]) => e)));
  if (!(moved.length >= 4 && moved.length > both.length * L.shareFall)) moved.splice(0, moved.length, ...alike_); else for (const e of alike_) if (!moved.includes(e)) moved.push(e);
  if (moved.length >= 4 && (zone() || !believe(moved.map((e) => `${e.crn}:${slot(e)}${changed(e, old.get(e.crn)).map((f) => ' ' + e[f]).join('')}`)))) {
    const all = (e) => [slot(e), ...changed(moved[0], old.get(moved[0].crn)).map((f) => e[f])].join(' ');
    out.push(`${moved.length} of ${both.length} exams moved or changed at once, for example that of CRN ${moved[0].crn} from ${all(old.get(moved[0].crn))} to ${all(moved[0])}`);
    if (moved.length > both.length * L.shareFall) for (const e of list) { const o = old.get(e.crn); if (o && !moved.includes(e) && ['start', 'end', 'time', 'hours'].some((f) => e[f] !== undefined && clean(e[f]) !== clean(o[f]))) moved.push(e); } // then none of that day's news is believed
    for (const e of moved) { const o = old.get(e.crn), { start, end, time, endTime } = o; Object.assign(e, { start, end, time, endTime }); for (const f of ['kind', 'desc', 'hours']) if (other(e, o, f) || o[f] && !(f === 'hours' ? +e[f] : e[f])) e[f] = o[f]; }
  }
  for (const [f, [name, none]] of Object.entries(EXAM)) {
    const had = list.filter((e) => { const o = old.get(e.crn); return o && (f === 'end' ? o.end > o.start : !none(o)); }), lost = had.filter((e) => e[f] === undefined || none(e, old.get(e.crn))), all = lost.length >= 4 && lost.length > had.length * L.shareFall && !(['end', 'hours'].includes(f) && believe(lost.map((e) => `${e.crn}:gone`)));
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
/** The exam period of a term, by Yale's calendar or else by what is usual: [first day, last day]. */
export const examDays = (code, cal) => { const e = cal?.terms?.[code]?.exams; return Array.isArray(e) && /^\d{4}-\d\d-\d\d$/.test(e[0]) && e[1] >= e[0] ? e : code.endsWith('03') ? [`${code.slice(0, 4)}-12-08`, `${code.slice(0, 4)}-12-22`] : [`${code.slice(0, 4)}-04-28`, `${code.slice(0, 4)}-05-14`]; };
/**
 * What is wrong with the exam dates of a term, whatever its last read said: with exams a month away, most classes that end in one need a date (in eight terms,
 * 84% to 100% had one), and the dates of a running term must not be a week old. null: nothing. part: what the status file says of the term.
 */
export function examsLate(r, part, cal, now) {
  const [from, to] = examDays(r.term, cal), day = new Date(now).toISOString().slice(0, 10), stale = (at) => !(now - Date.parse(at) < 7 * 864e5); if (r.term.endsWith('02') || day > to) return null;
  const need = r.courses.filter((c) => listed(c) && /exam/i.test(c.evalType)), dated = new Set((r.exams ?? []).filter((e) => e.start > '2000').map((e) => e.crn)), none = need.filter((c) => !dated.has(c.crn));
  if (Date.parse(from) - now < 30 * 864e5 && need.length >= 5 && none.length > need.length * 0.5) return `exams begin on ${from}, and ${none.length} of the ${need.length} classes that have one are without a date`;
  return hasBegun(r.term, now) && need.length && stale(part?.exams) ? `the exam dates of this running term were last read ${part?.exams?.slice(0, 10) ?? 'never'}` : null;
}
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
/**
 * Class numbers that slipped: many classes stand, whole, under the number of another class that is still offered. For a week the classes we know keep their
 * numbers, with what the catalog says about them today, and none is added, since its number would be wrong as well. What lasts longer is true: the slip was in what we stored. Then the stored term
 * takes the new numbers, and is compared with the catalog class by class as ever. -> {n, example, left: how many are not shown meanwhile, which the site says, courses, prev: the stored term under the new numbers}, or null.
 */
export function slipped(prev, rows, L) {
  const whole = (c) => [c.title, c.sec, c.instructors].map(clean).join('|') + (c.meets ?? []).map((m) => `|${m.day} ${m.start}`).sort().join(''), old = new Map((prev?.courses ?? []).map((c) => [c.crn, c])), at = new Map();
  const stays = new Set(rows.filter((c) => old.has(c.crn) && whole(old.get(c.crn)) === whole(c)).map((c) => c.crn)); for (const c of old.values()) if (!stays.has(c.crn)) at.set(whole(c), [...(at.get(whole(c)) ?? []), c.crn]);
  const to = new Map(), moved = rows.filter((c) => { const from = stays.has(c.crn) ? null : at.get(whole(c))?.shift(); if (from) to.set(from, c.crn); return from; }), onto = moved.filter((c) => old.has(c.crn));
  if (moved.length < L.fewest || onto.length < 3 || onto.length * 2 < rows.filter((c) => old.has(c.crn) && !stays.has(c.crn)).length) return null; // most classes that differ are found under another number. Otherwise it is their names or times that changed
  const taken = new Set(to.values()), put = (l) => l.filter((x) => to.has(x.crn) || !taken.has(x.crn)).map((x) => ({ ...structuredClone(x), crn: to.get(x.crn) ?? x.crn }));
  return { n: moved.length, example: onto[0].crn, left: Math.max(0, rows.length - old.size), courses: [...old.values()].map((c) => { const row = rows.find((x) => (to.has(c.crn) ? x.crn === to.get(c.crn) : stays.has(c.crn) && x.crn === c.crn)); return { ...structuredClone(row ?? c), crn: c.crn }; }), prev: { ...prev, courses: put(prev.courses), exams: put(prev.exams ?? []) } };
}
/**
 * A class of a coming term that is listed anew under another number (one class, or the whole term) is still that class: same title and professors, and no doubt
 * which one it is. It keeps its earlier numbers in `was`, so that students' schedules follow it and nobody is told that it is gone.
 */
export function newNumbers(prev, courses) {
  const here = new Set(courses.filter(listed).map((c) => c.crn)), old = new Map((prev?.courses ?? []).map((c) => [c.crn, c])), gone = [...old.values()].filter((c) => listed(c) && !here.has(c.crn)), fresh = courses.filter((c) => listed(c) && !(old.has(c.crn) && listed(old.get(c.crn)))), to = new Map();
  const times = (c) => c.meets.map((m) => `${m.day} ${m.start} ${m.end}`).sort().join();
  for (const key of [(c) => `${clean(c.title)}|${people(c.instructors).sort().join()}|${times(c)}|${c.sec}`, (c) => `${clean(c.title)}|${people(c.instructors).sort().join()}|${times(c)}`, (c) => `${clean(c.title)}|${people(c.instructors).sort().join()}`]) {
    const by = (l) => { const m = new Map(); for (const c of l) m.set(key(c), [...(m.get(key(c)) ?? []), c]); return m; }, a = by(gone.filter((c) => ![...to.values()].includes(c))), b = by(fresh.filter((c) => !to.has(c.crn)));
    for (const [k, l] of b) if (l.length === 1 && a.get(k)?.length === 1) to.set(l[0].crn, a.get(k)[0]);
  }
  for (const c of courses) { const o = to.get(c.crn) ?? old.get(c.crn), l = [...new Set([...(Array.isArray(o?.was) ? o.was : []), ...(to.has(c.crn) ? [o.crn] : []), ...(c.was ?? [])])].filter((n) => n !== c.crn && !here.has(n)); if (l.length) c.was = l; else delete c.was; }
  return to.size;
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
export function judge(prev, courses, L, { over = false, others = [], short = null, uncounted = false, begun = false } = {}) {
  const a = (prev?.courses ?? []).filter(listed), b = courses.filter(listed); if (!courses.length) return no('the list is empty');
  if (!b.length && (a.length || courses.length >= L.smallTerm)) return a.length ? begun ? no('every course of a term that has begun is marked as not published') : hold(L.holdLong * 4, 'every course is marked as not published') : no('every course is marked as not published');
  const most = Math.max(...others.map((o) => o.courses.filter(listed).length), a.length), much = b.length > Math.max(most, 60) * 1.5 && (others.length || a.length) ? `${b.length} courses, and no stored term has more than ${most}` : null; // another school's courses, perhaps
  if (much && !over && (a.length || b.length > most * 3)) return b.length > most * 3 ? no(much) : hold(L.holdLong, much);
  if (!a.length) {
    // A term seen for the first time has no earlier copy of itself, but most of its professors taught before.
    const all = (l) => new Set(l.flatMap((c) => people(c.instructors).map(bareKey))), who = all(b), met = all(others.flatMap((o) => o.courses)), seen = [...who].filter((n) => met.has(n)).length;
    const titles = new Set(others.flatMap((o) => o.courses.map((c) => clean(c.title)))), strange = who.size >= L.smallTerm && others.length >= 3 && seen < who.size * 0.2 ? `only ${seen} of ${who.size} professors have taught before` : null;
    if (strange && b.filter((c) => titles.has(clean(c.title))).length < b.length * 0.1) return hold(L.holdLong, `a new term in which ${strange}, and hardly any course has run before`); // another school's
    const doubt = [much, strange, short].filter(Boolean).join(', and '); return { verdict: 'ok', ...(doubt && { doubt: `a new term, shown as the catalog lists it: ${doubt}` }) };
  }
  if (over) return { verdict: 'ok' }; // what is missing from a finished term is kept, see withPast()
  const why = `${b.length} courses, against ${a.length} before`;
  if (uncounted && b.length < a.length * 0.98) return hold(L.holdLong, `${why}, and the catalog does not say how many there are`);
  if (short && b.length < a.length * 0.98) return hold(b.length < a.length * (1 - L.drop) ? Infinity : L.holdLong, short); // a list much shorter than its own count is never complete, and a count that is a little off must not keep canceled classes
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
  for (const c of next.courses) { const o = was.get(c.crn), to = o && ownId(c.title), from = o && ownId(o.title); if (o && from !== to && aliases[to] === from) { out.push([to, from]); delete aliases[to]; if (!inUse(from) && !next.courses.some((x) => ownId(x.title) === from)) { for (const k of Object.keys(aliases)) if (aliases[k] === from) aliases[k] = to; if (!isPlaceholder(o.title) && !Object.hasOwn(aliases, from)) aliases[from] = to; } } } // plans that were opened meanwhile follow the wrong name back. A real course that takes it later parts from it, see scripts/joins.mjs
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
