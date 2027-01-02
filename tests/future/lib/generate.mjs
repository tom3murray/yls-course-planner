// Ten invented years of the catalog, in the exact format of data/raw. The same seed always gives the same years.
// It starts from the real terms: each course keeps its own habit (every fall, every other spring, now and then), and every term some things happen to it that happen in life.
// What happened is kept in `events`, and which classes are truly one course in `truth`, so that a check can tell a wrong answer from a hard question.
import { recount } from '../../recount/recount.mjs';

const label = (t) => `${{ '01': 'Spring', '02': 'Summer', '03': 'Fall' }[t.slice(4)]} ${t.slice(0, 4)}`, season = (t) => ({ '01': 'spring', '02': 'summer', '03': 'fall' })[t.slice(4)];
const copy = (x) => structuredClone(x), shift = (d, days) => new Date(Date.parse(d + 'T12:00:00Z') + days * 864e5).toISOString().slice(0, 10);
/** The first exam day of the real term that an exam date comes from, near enough: early December or early May. */
const firstExam = (d) => (d > '2000' ? `${d.slice(0, 4)}-${+d.slice(5, 7) > 8 ? '12-08' : '05-03'}` : '2000-01-01');
const FIRST = 'Amara Bilal Chen Dolores Emeka Farah Goran Hana Ines Jonas Keiko Lars Mina Noor Omar Petra Quinn Rosa Sana Tomas Uma Viktor Wren Ximena Yusuf Zora'.split(' '), LAST = 'Abebe Brandt Castellanos Diop Eriksen Ferrante Goldwater Hollis Ibanez Jankowski Kaplan-Reyes Lindqvist Moreau Nakamura Oyelaran Petrov Quiroga Rautio Soares Tanaka Ueda Vance Whitcombe Xu Yildiz Zielinski'.split(' ');
const ABOUT = 'Algorithmic Governance|Antarctic Treaties|Biometric Evidence|Carbon Markets|Data Trusts|Election Technology|Fiduciary Duties|Gene Editing|Housing Finance|Insurance Regulation|Judicial Biography|Kinship and Property|Labor Platforms|Maritime Security|Nuclear Waste|Ocean Resources|Pandemic Powers|Quantum Communications|Refugee Status|Space Commerce|Tribal Courts|Urban Water|Voting Rights|Wildfire Liability'.split('|');
const FORM = ['{}', 'Law of {}', '{}: Seminar', 'Advanced {}', '{} and the Constitution', 'Reading Group: {}', 'Comparative {}', '{}: Theory and Practice'];
const bareOf = (n) => n.normalize('NFD').replace(/[^A-Za-z]/g, '').toLowerCase();
/** Names as a catalog may one day write them. */
export const ODD_NAMES = ['Staff', 'TBA', 'Prospera', 'Ann Lee, J.D., Robert Díaz, Ph.D., and Mei-Ling O’Hara, LL.M.', 'Thurgood K. Hale, Jr. and Staff', ''];

export class Catalog {
  constructor({ raws, tables, auto = {}, seed = 2037 }) {
    this.seed = seed; this.events = []; this.truth = new Map(); this.years = new Map(); this.crns = new Map(); this.names = 0;
    const R = recount({ raws, tables, auto }), rows = new Map(); this.byCrn = new Map();
    for (const r of raws) for (const c of r.courses) { rows.set(`${r.term}-${c.crn}`, { row: c, exam: r.exams.find((e) => e.crn === c.crn) }); } for (const r of raws) this.crns.set(r.term, r.courses.map((c) => c.crn));
    this.size = raws.slice(-4).reduce((n, r) => n + r.courses.length, 0) / 4; const last = raws.at(-1).term;
    this.courses = [...R.courses.values()].map((c) => {
      const habit = {}, from = {}; for (const s of ['fall', 'spring']) { const ran = c[s].ran, w = c[s].window, mine = ran.at(-1); if (!mine) { habit[s] = 0; continue; } from[s] = c.classes.filter((x) => x.t === mine).map((x) => rows.get(x.id));
        const other = ran.length > 1 && w.length > 3 && w.every((t, i) => !i || ran.includes(t) !== ran.includes(w[i - 1])); habit[s] = other ? { every: 2, year: +ran.at(-1).slice(0, 4) % 2 } : { 1: 0.97, 0.75: 0.8, 0.5: 0.45, 0.25: 0.2 }[ran.length / w.length] ?? 0.3; if (c.first === last) habit[s] = 0.6; }
      for (const s of ['fall', 'spring']) from[s] ??= from[s === 'fall' ? 'spring' : 'fall'] ?? [];
      for (const x of c.classes) this.truth.set(x.id, c.key); return { key: c.key, title: null, habit, from };
    }).filter((c) => c.from.fall.length);
    for (const c of this.courses) { const name = c.from.fall[0].row.title; if (/clinic|fieldwork/i.test(name)) c.clinic = name.replace(/\b(clinic|seminar|fieldwork)\b.*$/i, '').replace(/[^a-z]/gi, '').toLowerCase(); } for (const c of this.courses) c.half = !!c.clinic && /fieldwork/i.test(c.from.fall[0].row.title) && this.courses.some((x) => x !== c && x.clinic === c.clinic && !/fieldwork/i.test(x.from.fall[0].row.title));
    this.profs = [...R.people.keys()];
  }
  rnd() { let t = (this.seed += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  some(l) { return l[Math.floor(this.rnd() * l.length)]; }
  happened(t, kind, what) { this.events.push({ t, kind, ...what }); }
  person() { // every fifth has the surname of someone who teaches here already
    const n = this.names++, kin = n % 5 === 4 && this.some(this.profs.filter((p) => /^\S+ \S+$/.test(p)))?.split(' ')[1], name = `${FIRST[(n * 7) % FIRST.length]} ${kin || LAST[(n * 11 + Math.floor(n / 26)) % LAST.length]}${n % 9 ? '' : ', Jr.'}`; return this.profs.includes(name) ? this.person() : name; }

  /** Another way to write a name, or the same where this one offers none: an accent, a hyphen, an apostrophe or a middle initial comes or goes. */
  respell(n) {
    const [first, ...rest] = n.split(' '), ways = [/^[A-Z]\.$/.test(rest[0] ?? '') && rest.length > 1 && first.length > 2 ? [first, ...rest.slice(1)].join(' ') : rest.length === 1 && first.length > 2 && `${first} ${'ABCDEFGHJKLMNPRSTW'[[...first + rest[0]].reduce((n, x) => n + x.charCodeAt(0), 0) % 18]}. ${rest[0]}`, // an initial, for one person always the same: under two of them nobody could tell
      /\p{M}/u.test(n.normalize('NFD')) ? n.normalize('NFD').replace(/\p{M}/gu, '') : n.replace(/[aeiou](?=[a-z]*$)/, (x) => x + '\u0301').normalize('NFC'), /[a-z]-[A-Z]/.test(n) && n.replace('-', ' '), /['’]/.test(n) && (n.includes('’') ? n.replace('’', "'") : this.some([n.replace("'", '’'), n.replace("'", '')]))].filter((x) => x && x !== n);
    return ways.length ? this.some(ways) : n;
  }
  /** What changes before a term is posted. */
  #live(t) {
    const s = season(t), runs = (c) => c.habit[s] && !c.gone, pool = () => { let c; do c = this.some(this.courses); while (c.gone || !runs(c) || c.from[s].length > 3 || c.from[s][0].row.reqs.includes('First Term JD')); return c; }, titleOf = (c) => c.title ?? c.from[s][0].row.title;
    for (const c of this.courses) if (!c.gone && !c.half && this.rnd() < 0.025) for (const x of [c, ...this.courses.filter((x) => x.half && x.clinic === c.clinic)]) { x.gone ??= t; this.happened(t, 'stopped', { key: x.key }); } // a clinic stops with its fieldwork
    for (let k = 0; k < 3; k++) { // small edits of a title: the same course to any reader
      const c = pool(), was = titleOf(c), now = this.some([(x) => (/ and /.test(x) ? x.replace(' and ', ' & ') : x + '.'), (x) => (/: /.test(x) ? x.replace(/: +/, ' - ') : x + ' '), (x) => (/,/.test(x) ? x.replace(/,/g, '') : x.replace(' ', '\u00a0')), (x) => (/ Law\b/.test(x) ? x.replace(/ Law\b/, ' Laws') : x.replace(/^(The )?/, (y) => (y || /^\[The\]/i.test(x) ? '' : 'The ')))])(was);
      c.title = now; this.happened(t, 'small retitle', { key: c.key, was, now }); }
    { const c = pool(), was = titleOf(c); c.title = this.fresh(); this.happened(t, 'new title', { key: c.key, was, now: c.title }); } // the same course under a truly different title
    if (this.rnd() < 0.35) { const c = pool(), was = titleOf(c); c.gone = t; for (const part of ['Direct Representation', 'Policy and Research']) { const n = { key: `${c.key}|${part}`, was: c.key, since: t, title: `${was}: ${part}`, habit: { ...c.habit }, from: copy(c.from) }; this.courses.push(n); } this.happened(t, 'divided', { key: c.key, was }); }
    for (const c of this.courses) if (c.was && !c.gone && +t - c.since >= 200 && this.rnd() < 0.5) { const whole = this.courses.find((x) => x.key === c.was), parts = this.courses.filter((x) => x.was === c.was); if (!whole) continue; for (const x of parts) x.gone = t; delete whole.gone; this.happened(t, 'joined again', { key: whole.key, now: titleOf(whole) }); } // two tracks are one course again, under its old name
    if (this.rnd() < 0.35) { const a = pool(), b = pool(); if (a !== b) { b.gone = t; this.happened(t, 'merged', { key: a.key, was: titleOf(b), now: titleOf(a) }); } }
    for (const n of this.profs) if (this.rnd() < 0.02) { const heir = this.rnd() < 0.5 ? this.person() : this.some(this.profs); for (const c of this.courses) for (const k of ['fall', 'spring']) for (const x of c.from[k]) if (x.row.instructors === n) { x.row = { ...x.row, instructors: heir }; } this.profs = this.profs.filter((p) => p !== n); if (!this.profs.includes(heir)) this.profs.push(heir); this.happened(t, 'left', { who: n, heir }); }
    for (let k = 0; k < 4; k++) { // the catalog writes the name of someone in another way, everywhere or, for an accent or a sign, only in some classes
      const n = this.some(this.profs), now = this.respell(n), signs = bareOf(n) === bareOf(now), kin = (x) => `${x.split(' ')[0]} ${x.split(' ').at(-1)}`; if (now === n || / and |, /.test(n) || (!signs && this.profs.some((p) => p !== n && kin(p) === kin(n)))) continue; let half = 0;
      const partly = signs && this.rnd() < 0.3; for (const c of this.courses) for (const s of ['fall', 'spring']) for (const x of c.from[s]) { const l = x.row.instructors.split(/(, and | and |, )/); if (l.includes(n) && !(partly && half++ % 2)) x.row = { ...x.row, instructors: l.map((y) => (y === n ? now : y)).join('') }; }
      if (!partly) this.profs = this.profs.map((p) => (p === n ? now : p)); this.happened(t, 'respelled', { was: n, now }); }
    for (let k = 0; k < 9; k++) { // new courses, some for one time only
      const like = copy(this.some(this.courses.filter((c) => c.from.fall.length === 1 && !/clinic|fieldwork/i.test(c.from.fall[0].row.title))).from.fall), title = this.fresh(), who = this.person(), once = this.rnd() < 0.3; like[0].row = { ...like[0].row, title, short: title.slice(0, 30), instructors: who, num: String(21900 + this.courses.length), desc: `This course considers ${title.toLowerCase()} in its historical and institutional setting. Paper required.`, reqs: [] }; like[0].exam = undefined; this.profs.push(who);
      const yearly = this.some([0.97, 0.97, 0.8, 0.45, { every: 2, year: +t.slice(0, 4) % 2 }]), c = { key: `new ${t} ${k}`, title, habit: { fall: 0, spring: 0, [s]: yearly }, from: { fall: like, spring: copy(like) }, due: t, ...(once && { once }) }; this.courses.push(c); this.happened(t, 'began', { key: c.key, title }); }
  }
  fresh() { const used = (this.used ??= new Set()); for (;;) { const x = this.some(FORM).replace('{}', this.some(ABOUT)) + (used.size > 120 ? ` ${['in Practice', 'after 2030', 'Workshop', 'Today'][used.size % 4]}` : ''); if (!used.has(x)) { used.add(x); return x; } } }

  /** One whole term as Yale would post it. size: 1 is the usual number of classes. exams: first and last day. -> {term, label, courses, exams} */
  term(t, { size = 1, exams = [t.endsWith('03') ? `${t.slice(0, 4)}-12-08` : `${t.slice(0, 4)}-05-03`] } = {}) {
    const s = season(t), y = +t.slice(0, 4), ran = {}, out = [], ex = [], used = new Set(), before = this.crns.get(`${y - 1}${t.slice(4)}`) ?? [], older = this.crns.get(`${y - 2}${t.slice(4)}`) ?? [];
    const crnOf = () => { for (;;) { const c = this.rnd() < 0.15 && before.length ? this.some(before) : this.rnd() < 0.15 && older.length ? this.some(older) : String(20000 + Math.floor(this.rnd() * 19999)); if (!used.has(c)) { used.add(c); return c; } } }; // numbers come back from earlier years, on other classes
    if (s !== 'summer') this.#live(t);
    const add = (c, { row, exam }) => {
      const x = copy(row), crn = crnOf(); Object.assign(x, { crn, status: 2, updated: `${y}-01-01T00:00:00Z` }); if (c.title) x.title = c.title; if (this.rnd() < 0.08 && !/First Term/.test(x.reqs.join())) x.instructors = this.some(this.profs); if (this.rnd() < 0.02) { x.uLo = 2; x.uHi = 4; }
      out.push(x); this.truth.set(`${t}-${crn}`, c.key); if (exam) { const e = { ...exam, crn }, days = Math.round((Date.parse(exams[0]) - Date.parse(firstExam(exam.start))) / 864e5); for (const k of ['start', 'end']) if (e[k] > '2000') e[k] = shift(e[k], days); ex.push(e); } };
    for (const c of this.courses) { const h = c.habit[s === 'summer' ? 'spring' : s]; if (!h || c.gone) continue; if (c.clinic) ran[c.clinic] ??= this.rnd(); if (c.due !== t && !(typeof h === 'object' ? y % h.every === h.year : (c.clinic ? ran[c.clinic] : this.rnd()) < h * Math.min(1, size))) continue; if (c.once) c.gone = t; for (const x of c.from[s === 'summer' ? 'spring' : s]) add(c, x); if (s === 'summer' && out.length > 7) break; }
    while (size > 1 && out.length < this.size * size) { const c = this.some(this.courses.filter((x) => !x.gone)), title = this.fresh(); add({ key: `extra ${t} ${out.length}`, title }, { row: { ...c.from.fall[0].row, reqs: [], short: title.slice(0, 30), num: String(26000 + out.length), instructors: this.person(), desc: `This course considers ${title.toLowerCase()}.` } }); } // more courses than ever, each of its own
    if (s !== 'summer') this.#odd(t, out); this.crns.set(t, out.map((c) => c.crn)); const r = { term: t, label: label(t), courses: out.sort((a, b) => a.crn.localeCompare(b.crn)), exams: ex }; return r;
  }
  /** The things a catalog does now and then: names, words and gaps nobody planned for. */
  #odd(t, out) {
    const plain = out.filter((c) => !c.reqs.length && c.enroll !== 'Clinic/Practicum'), take = () => plain.splice(Math.floor(this.rnd() * plain.length), 1)[0] ?? out[0], mark = (c, kind) => this.happened(t, kind, { crn: c.crn, title: c.title });
    for (const n of ODD_NAMES) { const c = take(); c.instructors = n; mark(c, 'odd name'); }
    const a = take(); a.meets = []; mark(a, 'no meeting time'); const b = take(); b.meets = [{ day: '', start: '00:00', end: '00:00' }]; mark(b, 'empty meeting time'); const c = take(); c.enroll = 'Lottery Enrollment'; mark(c, 'unknown enrollment type');
    const d = take(); d.evalType = 'Take-Home Portfolio'; mark(d, 'unknown exam type'); const e = take(); e.reqs = ['Statutory Interpretation']; mark(e, 'unknown requirement'); const f = take(); Object.assign(f, { evalType: '', desc: '', sec: '', gradeMode: 0, honors: 0, cap: 0, short: '' }); mark(f, 'empty fields'); const g = take(); g.uLo = 2; g.uHi = 4; mark(g, 'units 2 to 4');
    const h = take(); h.uLo = undefined; h.uHi = undefined; mark(h, 'no units'); const i = take(); i.title = `${i.title}: ${ABOUT.join(', ')}`.slice(0, 200).replace(/[\s,]+$/, ''); mark(i, 'a title of 200 characters');
  }
  /** The same term some weeks later: a few professors, times and seats changed, one class canceled, two retitled, one replaced by another topic. reuse: a number that the school takes from its class and gives to another one. */
  later(r, { reuse } = {}) {
    const x = copy(r), t = r.term, l = x.courses.filter((c) => !c.reqs.length), take = () => l.splice(Math.floor(this.rnd() * l.length), 1)[0];
    for (let k = 0; k < 4; k++) take().instructors = this.some(this.profs); for (let k = 0; k < 4; k++) { const c = take(); if (c.meets[0]?.day) c.meets = [{ ...c.meets[0], start: '16:10', end: '18:00' }]; }
    const gone = take(); gone.status = 1; this.happened(t, 'canceled', { crn: gone.crn, title: gone.title }); const c = take(), was = c.title; c.title = this.fresh(); this.happened(t, 'retitled in the term', { crn: c.crn, was, now: c.title }); this.rename(t, c.crn, c.title);
    const other = l.find((c) => c.crn === reuse); if (other) { l.splice(l.indexOf(other), 1); const title = this.fresh(); this.happened(t, 'number reused', { crn: reuse, was: other.title, now: title }); Object.assign(other, { title, num: '29999', instructors: this.person(), desc: '' }); this.truth.set(`${t}-${reuse}`, `reused ${t}`); }
    { const a = take(), b = take(), keys = [a, b].map((z) => this.truth.get(`${t}-${z.crn}`)); for (const k of ['title', 'short', 'num', 'desc']) [a[k], b[k]] = [b[k], a[k]]; [a, b].forEach((z, k) => this.truth.set(`${t}-${z.crn}`, keys[1 - k])); this.happened(t, 'titles swapped', { crn: a.crn, other: b.crn, title: a.title }); } // two classes trade places
    const e = take(), topic = this.fresh(); this.happened(t, 'another topic', { crn: e.crn, was: e.title, now: topic }); Object.assign(e, { title: topic, num: String(28000 + this.events.length), desc: '' }); this.truth.set(`${t}-${e.crn}`, `topic ${t}`); // the professor teaches something else in its place, under a new course number
    const d = take(), old = d.title; d.title = old.replace(/[.:,]/g, '').trim() + ' II'; this.happened(t, 'retitled in the term', { crn: d.crn, was: old, now: d.title }); this.rename(t, d.crn, d.title);
    return x;
  }
  /** The same term when the catalog shows nothing for one fact, in any class. */
  without(r, field) { const x = copy(r); for (const c of x.courses) c[field] = { reqs: [], gradeMode: 0, honors: 0, cap: 0, meets: [] }[field] ?? ''; this.happened(r.term, 'nobody has', { field }); return x; }
  rename(t, crn, title) { const key = this.truth.get(`${t}-${crn}`), c = this.courses.find((x) => x.key === key); if (c) c.title = title; }
  /** How many enrolled in each class of a finished term, as the signed-in catalog would say. */
  enrolled(r) { return Object.fromEntries(r.courses.filter((c) => c.status === 2).map((c) => [c.crn, [Math.max(1, Math.round((c.cap && c.cap < 150 ? c.cap : 60) * (0.35 + this.rnd() * 0.6))), c.cap ?? 0]])); }
}
/** The calendar Yale would post for a term, in the format of data/calendar.json. */
export function calendarOf(t) {
  const y = +t.slice(0, 4), on = (md, wd) => { let d = `${y}-${md}`; while (new Date(d + 'T12:00:00Z').getUTCDay() !== wd) d = shift(d, 1); return d; }, source = 'https://law.yale.edu/study-law-yale/academic-calendar-resources'; // wd: 1 is Monday
  if (t.endsWith('03')) { const start = on('08-22', 3), thanks = on('11-22', 4), end = shift(thanks, 5); return { start, end, exams: [shift(end, 8), shift(end, 22)], noClass: [on('09-01', 1), on('10-08', 1), shift(thanks, -1), thanks, shift(thanks, 1)], swaps: [[end, 5]], adddrop: [shift(start, -1), shift(start, 9)], source }; }
  const start = on('01-16', 2), end = shift(start, 97), rest = shift(start, 55); return { start, end, exams: [shift(end, 9), shift(end, 23)], noClass: [0, 1, 2, 3, 4].map((k) => shift(rest, k)), swaps: [], recess: [shift(rest, -3), 1080], adddrop: [shift(start, -5), shift(start, 7)], source };
}
