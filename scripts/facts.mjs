// What one stored class says, made safe to publish. One odd class never stops the others:
//   a fact that cannot be read is left out and named in `odd`; the site then says "not stated", never "no";
//   a class without a usable CRN or title is left out and named in the report;
//   too many of them, or no list at all, means that the whole file is wrong. Then mendTerm() says so, and the last published copy stays.
// The reader (scraper/judge.mjs) uses mend() before storing, and the build uses it again, because it must survive whatever is stored.
import { clean } from './titles.mjs';
import { key, ENROLLS, EVALS } from './labels.mjs';

const DAY = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7 };
/** Plain text of a field: no tags, no control characters, at most `max` long. null when it is no text. */
export const text = (v, max = 300) => { if (typeof v === 'number') v = String(v); if (typeof v !== 'string') return null; const s = clean(v.replace(/<\/?[a-z!][^>]*>/gi, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[\u0000-\u001F\u007F<>]/g, ' ')); return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s; };
const count = (v) => (typeof v === 'number' || (typeof v === 'string' && /^\s*[\d.]+\s*$/.test(v)) ? Number(v) : NaN), yes = (v) => v === true || v === 1 || v === 'true' || v === 'True';
const clock = (v) => /^([01]\d|2[0-3]):[0-5]\d/.exec(v)?.[0], letters = (s) => (s.match(/\p{L}/gu) ?? []).length;
const wordy = (v, max) => { const t = typeof v === 'string' ? text(v, max) : null; return t === '' || (t && letters(t) > 1 && !/\uFFFD/.test(t)) ? t : null; }; // words, or nothing
/** The reader's fields -> the name of the fact in `odd`, which is also how students and the maintainer read it. */
export const ODD = { instructors: 'professor', meets: 'time', uLo: 'units', uHi: 'units', enroll: 'enrollment type', evalType: 'exam or paper', reqs: 'requirements', desc: 'description', gradeMode: 'grading', honors: 'Honors limit', cap: 'seats' };

/** -> {row, odd: [facts that could not be read]}, or {aside: why}. Mending twice changes nothing, because `odd` stays in the row. Units that are not known are null. */
export function mend(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return { aside: 'not a class' };
  const crn = String(c.crn ?? '').trim(); if (!/^\d{3,9}$/.test(crn)) return { aside: 'no usable CRN' };
  const title = text(c.title); if (!title || letters(title) < 2 || /\uFFFD{2}/.test(title)) return { aside: 'no usable title' };
  const odd = new Set(Array.isArray(c.odd) ? c.odd.filter((x) => typeof x === 'string') : []), say = (k, v, otherwise) => { if (v != null) return v; odd.add(k); return otherwise; };
  const unit = (v) => { const n = count(v); return n >= 0 && n <= 20 ? n : null; }, lo = say('units', unit(c.uLo), null), hi = lo == null ? 0 : say('units', unit(c.uHi ?? 0), 0), number = (k, v, max) => { const n = count(v ?? 0); return say(k, n >= 0 && n <= max ? n : null, 0); };
  const list = Array.isArray(c.reqs) ? c.reqs : typeof c.reqs === 'string' && c.reqs.trim() ? [c.reqs] : say('requirements', null, []), reqs = list.map((r) => wordy(r, 80)).filter(Boolean); if (reqs.length < list.length) odd.add('requirements');
  const all = Array.isArray(c.meets) ? c.meets : say('time', null, []), meets = all.map((m) => ({ day: m?.day, start: clock(m?.start), end: clock(m?.end) })).filter((m) => Object.hasOwn(DAY, m.day) && m.start && m.end > m.start); if (meets.length < all.length) odd.add('time');
  const row = {
    ...c, crn, title, num: text(c.num, 20) ?? '', sec: text(c.sec, 20) ?? '', short: text(c.short) ?? '', instructors: say('professor', wordy(c.instructors, 1000), ''), uLo: lo, uHi: hi > lo ? hi : 0,
    enroll: say('enrollment type', wordy(c.enroll, 80) || null, ''), evalType: say('exam or paper', wordy(c.evalType, 80), ''), gradeMode: number('grading', c.gradeMode, 99), honors: number('Honors limit', c.honors, 99), cap: number('seats', c.cap, 5000),
    showCap: yes(c.showCap), wlOpen: yes(c.wlOpen), wlMode: text(c.wlMode) ?? '', hidden: yes(c.hidden), lottery: yes(c.lottery), status: Number.isInteger(count(c.status)) ? count(c.status) : 2,
    reqs, meets, desc: say('description', typeof c.desc === 'string' ? c.desc : null, '').slice(0, 60000), updated: text(c.updated) ?? '',
  };
  delete row.odd; if (odd.size) row.odd = [...odd]; return { row, odd: [...odd] };
}
/** One exam. Without a usable day it counts as "not dated yet". null when it belongs to no class. */
export function mendExam(e) {
  const crn = String(e?.crn ?? '').trim(); if (!/^\d{3,9}$/.test(crn)) return null;
  const day = (v) => (typeof v === 'string' && /^\d{4}-(0\d|1[0-2])-[0-3]\d/.test(v) && !Number.isNaN(Date.parse(v.slice(0, 10))) ? v.slice(0, 10) : ''), start = day(e.start), h = count(e.hours);
  return { ...e, crn, kind: text(e.kind, 20) ?? '', desc: text(e.desc, 80) || (start ? '' : 'Scheduled'), start, end: day(e.end) >= start ? day(e.end) : start, time: /^([01]\d|2[0-3]):[0-5]\d(:\d\d)?$/.test(e.time) ? e.time : '00:00:00', endTime: text(e.endTime, 20) ?? '', hours: h > 0 && h <= 400 ? e.hours : '0' };
}
/** A stored term -> {courses, exams, notes: [lines], aside: [lines], bad?: why the file as a whole cannot be used}. */
export function mendTerm(raw, share = 0.02) {
  if (!Array.isArray(raw?.courses)) return { courses: [], exams: [], notes: [], aside: [], bad: 'there is no list of classes' };
  const seen = new Map(), twice = new Set(), odd = new Map(), out = [], name = (c) => `${c?.title ? `${text(c.title, 60) ?? 'Untitled'} ` : ''}(CRN ${text(c?.crn, 12) || 'missing'})`;
  for (const c of raw.courses) {
    const m = mend(c), same = m.row && seen.get(m.row.crn); if (m.aside) { out.push(`${name(c)}: ${m.aside}`); continue; }
    if (twice.has(m.row.crn)) { out.push(`${name(c)}: its CRN is listed twice`); continue; }
    if (same && same.title === m.row.title) continue; // an exact repeat is no news
    if (same) { for (const x of [same, c]) out.push(`${name(x)}: its CRN is listed twice`); seen.delete(same.crn); twice.add(same.crn); continue; } // a saved pick could turn into the other class, so neither is shown
    seen.set(m.row.crn, m.row); for (const w of m.odd) odd.set(w, [...(odd.get(w) ?? []), name(m.row)]);
  }
  const notes = [...odd].map(([w, l]) => `Could not read ${w} of ${l.length > 4 ? `${l.length} classes, for example ${l.slice(0, 2).join(', ')}` : l.join(', ')}.`), n = raw.courses.length;
  return { courses: [...seen.values()], exams: (Array.isArray(raw.exams) ? raw.exams : []).map(mendExam).filter(Boolean), notes, aside: out, ...(out.length > Math.max(3, Math.floor(n * share)) ? { bad: `${out.length} of ${n} rows are unusable, for example ${out[0]}` } : {}) };
}

// ---- The catalog's words -> our facts. Words we do not know are shown as they are, or as "Not stated" where they could be misread. Never as "no".
export const UNSAID = 'Not stated';
const WAY = new Map(ENROLLS.map(([l], i) => [key(l), ['open', 'limited', 'permission', 'clinic'][i]])), WORK = new Set(EVALS.map(([l]) => key(l))), DENIES = /\b(?:no|not|non|without|none|never)\b/i;
/** How one enrolls: open, limited, permission, clinic, or the catalog's own words. */
export const enrollOf = (c) => WAY.get(key(c.enroll)) ?? (c.enroll || UNSAID);
/** The field for exam or paper. Pages look for "exam" and "paper" in it, so words that deny one ("No Exam") must not stand there, nor new ones that name both: only a plain "Exam or Paper" is known to be a choice. */
const EITHER = /^(a |an )?(final |take-home )*(exam(ination)?|paper)s? or (a |an )?(final |take-home )*(exam(ination)?|paper)s?( (is )?required)?$/i;
export const evalOf = (c) => { const w = clean(c.evalType); return c.odd?.includes('exam or paper') ? UNSAID : WORK.has(key(c.evalType)) ? w : EITHER.test(w) && /exam/i.test(w) && /paper/i.test(w) ? 'Exam with Paper Option' : DENIES.test(w) || /\b(?:lieu|instead|optional|waived|excused)\b|exam.*paper|paper.*exam/i.test(w) ? UNSAID : w; };

// ---- The monitor. When YLS words something in a new way, or our own reading of it breaks, a fact is suddenly found for almost no class. That is no news about the classes: it means that we do not know.
const has = (k) => (o) => o.req.includes(k);
// [key, in words, is it found for this class?]. o: the class as built. s: what its description says (signs() in relations.mjs).
export const FACTS = [
  ['ev', 'exam or paper', (o) => !['', UNSAID].includes(o.evc ?? o.ev ?? '')], ['en', 'how to enroll', (o) => ['open', 'limited', 'permission', 'clinic'].includes(o.en)], ['time', 'meeting times', (o) => o.m.some((m) => m[0])], ['prof', 'professors', (o) => o.prof.length > 0], ['units', 'units', (o) => o.u != null],
  ['cf', 'graded or credit/fail', (o) => o.gm === 3], ['graded', 'graded or credit/fail', (o) => o.gm === 1 || o.gm === 2], ['hl', 'the limit on Honors', (o) => o.hl > 0], ['cap', 'seats', (o) => o.cap > 0],
  ['exp', 'experiential units', has('exp')], ['pr', 'professional responsibility', has('pr')], ['ccc', 'cross-cultural competency', has('ccc')], ['nodrop', 'the no-drop policy', has('nodrop')], ['first', 'first-term classes', has('first')],
  ...[['desc', 'descriptions'], ['pre', 'prerequisites'], ['yl', 'yearlong classes'], ['half', 'clinics with two halves'], ['paper', 'papers that can be written']].map(([k, w]) => [k, w, (o, s) => s.found[k], (s) => s.asked[k]]),
];
/** list: [{t, o, s}]. -> {term: [keys]} of the facts that collapsed: at least a dozen were to be expected, and less than a quarter of them was found.
 *  What to expect: the median of up to three earlier terms of the same season; and for what only descriptions state, how many of them speak of it at all.
 *  A term that collapsed is no measure for a later one, so a fact stays unknown until the words are understood again.
 *  A term that is only posted in part says nothing by what is not there yet: the first-term classes, or the other halves of its clinics. There, only the courses that had the fact the last time are to be expected to have it, and a half only beside its other half. */
export function collapsed(list, terms) {
  const by = new Map(terms.map((t) => [t, []])), out = {}, courses = new Map(); for (const x of list) { by.get(x.t)?.push(x); courses.set(x.o.g, [...(courses.get(x.o.g) ?? []), x]); }
  const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0, inPart = (t) => { const l = terms.filter((x) => x < t && x.slice(4) === t.slice(4)).sort().slice(-3).map((x) => by.get(x).length).filter(Boolean); return by.get(t).length < middle(l) * 0.85; };
  const halves = (x) => (x.o.pair ?? []).map((c) => by.get(x.t).find((y) => y.o.crn === c)?.o.g);
  for (const [key, , found, asked] of FACTS) {
    const good = new Map(); // season -> shares
    for (const t of [...terms].sort()) {
      const l = by.get(t), season = t.slice(4), before = (good.get(season) ?? []).slice(-3).sort((a, b) => a - b); if (!l.length) continue;
      const last = (x) => courses.get(x.o.g).filter((y) => y.t < t && !out[y.t]?.includes(key)).reduce((a, y) => (!a || y.t > a.t ? y : a), null), had = (x) => { const y = last(x); return y && found(y.o, y.s) && (key !== 'half' || halves(y).some((g) => l.some((z) => z !== x && z.o.g === g))); };
      const n = l.filter((x) => found(x.o, x.s)).length, usual = inPart(t) ? l.filter(had).length : Math.max(before.length ? before[before.length >> 1] * l.length : 0, asked ? l.filter((x) => asked(x.s)).length : 0);
      if (usual >= 12 && n < usual / 4) { (out[t] ??= []).push(key); continue; } good.set(season, [...(good.get(season) ?? []), n / l.length]);
    }
  }
  return out;
}
/** Takes back what a collapsed fact would say by its absence. before(o): the same course in the newest earlier term. */
export function forget(list, keys, before) {
  const k = new Set(keys);
  for (const o of list) {
    if (k.has('ev') && !o.ev) o.ev = UNSAID; if (k.has('cf') || k.has('graded')) o.gm = 0; if (k.has('time') && !o.m.length) o.m = [[0, 0, 0]];
    if (k.has('first') && o.en === 'open' && before(o)?.req.includes('first')) o.en = UNSAID;
    const lost = ['exp', 'pr', 'ccc'].filter((x) => k.has(x)); if (lost.length) o.unk = [...new Set([...(o.unk ?? []), ...lost])];
  }
}
/** What the site tells students about it: facts that they would otherwise take for "no". */
export const SAID = ['ev', 'en', 'time', 'units', 'cf', 'graded', 'exp', 'pr', 'ccc', 'first', 'nodrop', 'pre', 'yl', 'half'];
export const inWords = (keys) => [...new Set(FACTS.filter(([k]) => keys.includes(k)).map(([, w]) => w))];
