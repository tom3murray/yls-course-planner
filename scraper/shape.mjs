// Finds course, term and exam records in the catalog's JSON answers by what they look like, not where they sit.
// readRow() reads a class: each field from its place today, or else, by other names and nesting, from wherever it sits. Formats: fields.mjs.
import { crnOf, dateOf, meetsOf, namesOf, numOf, reqsOf, secOf, textOf, timeOf, titleOf, unitsOf } from './fields.mjs';
import { isCode, placeLabel, placeTerms, termLike } from './terms.mjs';
const norm = (k) => k.toLowerCase().replace(/[^a-z0-9]/g, '');
/** [['course.crn', 22242], ...] for every plain value. Lists are skipped. */
function flat(o, path = [], out = []) {
  for (const [k, v] of Object.entries(o ?? {})) {
    if (v && typeof v === 'object') { if (!Array.isArray(v)) flat(v, [...path, norm(k)], out); } else out.push([[...path, norm(k)], v]);
  }
  return out;
}
/** First value whose field name matches one of `names` ('title', or 'examtype.label' for a nested one). The shallowest wins. */
function pick(fields, names) {
  for (const n of names) {
    const want = n.split('.');
    const hit = fields.filter(([p]) => want.every((w, i) => p.at(i - want.length) === w)).sort((a, b) => a[0].length - b[0].length);
    const full = hit.find(([, v]) => v !== '' && v != null) ?? hit[0];
    if (full) return full[1];
  }
}
export function* arrays(o) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) yield o;
  for (const v of Object.values(o)) yield* arrays(v);
}
const isRec = (x) => x && typeof x === 'object' && !Array.isArray(x);

const F = {
  crn: ['crn', 'crnnumber', 'crncode', 'coursecrn', 'coursereferencenumber', 'coursereferencenum', 'referencenumber'],
  title: ['title', 'coursetitle', 'longtitle', 'fulltitle', 'coursename'],
  short: ['shorttitle', 'courseshorttitle', 'abbreviatedtitle'],
  num: ['coursenumber', 'coursenum', 'courseno', 'number', 'catalognumber'],
  sec: ['sectionnumber', 'section', 'sectionnum', 'sectionno', 'sectioncode'],
  who: ['stringofinstructors', 'instructors', 'instructornames', 'instructorsstring', 'instructor', 'instructorname', 'faculty', 'professors', 'professor'],
  lo: ['lowunitsnew', 'lowunits', 'minunits', 'unitslow', 'unitsmin', 'units', 'credits', 'mincredits', 'credithours'],
  hi: ['highunitsnew', 'highunits', 'maxunits', 'unitshigh', 'unitsmax', 'maxcredits'],
  enroll: ['enrollmenttype.label', 'enrollmenttypelabel', 'enrollmenttype', 'enrollmenttypename', 'enrollmenttype.name', 'enrollmenttype.text'],
  eval: ['examtype.label', 'examtypelabel', 'evaluationtype.label', 'evaluationtypelabel', 'examtype', 'evaluationtype', 'examtype.name', 'evaluationtype.name', 'evaluationtype.text'],
  grade: ['grademodeid', 'grademode', 'grademode.id', 'gradingmodeid'], honors: ['honorsgradelimitid', 'honorsgradelimit', 'honorslimitid', 'honorslimit', 'honorsgradelimit.id'], curbed: ['honorsindicator'],
  cap: ['maxcapacity', 'capacity', 'maxenrollment', 'seatcap'], showCap: ['istodisplaycapacity', 'displaycapacity', 'showcapacity'],
  wlOpen: ['iswaitinglistopentostudents', 'waitinglistopen', 'iswaitlistopen'], wlMode: ['waitinglistacceptancestatus', 'waitlistacceptancestatus'],
  status: ['coursestatusid', 'coursestatus.id', 'coursestatus'], hidden: ['ishidecoursefrombidding', 'hidefrombidding'], lottery: ['haslotteryrun', 'lotteryrun'],
  desc: ['description', 'coursedescription', 'longdescription', 'desc'], updated: ['course.updatedon', 'updatedon', 'lastupdated', 'modifiedon'],
  term: ['term.code', 'termcode', 'term'],
  // the change log
  at: ['updatedon', 'changedon', 'changedate', 'changedat', 'modifiedon', 'date', 'timestamp', 'createdon'], act: ['actionstatusid', 'actionstatus', 'action', 'changetype', 'actiontype'],
  what: ['attributechanged', 'attributename', 'attribute', 'fieldchanged', 'changedfield', 'fieldname', 'field'], to: ['newdata', 'newvalue', 'changedto', 'newtext'], from: ['olddata', 'oldvalue', 'changedfrom', 'oldtext'],
};
const isCourse = (x) => { if (!isRec(x)) return false; const f = flat(x); return crnOf(pick(f, F.crn)?.toString().replace(/^.*\D(?=\d{3,6}$)/, '')) !== undefined && String(pick(f, F.title) ?? '').trim() !== ''; };
/** The biggest list of course-like records anywhere in an answer, or null. */
export function findCourses(json) {
  let best = null;
  for (const a of arrays(json)) if (a.length > (best?.length ?? 0) && a.slice(0, 8).some(isCourse)) best = a;
  return best;
}
/** How many courses the catalog itself says there are, or null. n: how many it gave: of several counts, the nearest that is not below. */
export function declared(json, n = 0) {
  const found = [];
  (function walk(o) { for (const [k, v] of Object.entries(o ?? {})) if (/^(total)?(count|counter|records|rows|items|results)$/.test(norm(k)) && /^\d+$/.test(String(v))) found.push(+v); else if (isRec(v)) walk(v); })(json?.data ?? json);
  const ok = found.filter((x) => x >= n); return ok.length ? Math.min(...ok) : found.length ? Math.max(...found) : null;
}
/** True when the answer is a well-formed list with nothing in it. */
export const isEmptyList = (json) => !findCourses(json) && [...arrays(json?.data ?? json)].length > 0;

const bool = (v) => (v === true || v === 1 || /^(true|1)$/i.test(v) ? true : v === false || v === 0 || /^(false|0)$/i.test(v) ? false : undefined); // undefined: not readable
const termSaid = (x) => { const f = flat(x), code = String(pick(f, F.term) ?? '').trim().replace(/^.*[^\w-].*$/, ''), full = pick(f, ['termfulllabel', 'term.fulllabel']), part = pick(f, ['term.label', 'termlabel']), year = pick(f, ['term.year', 'termyear']); return { code, ours: placeLabel(full) ?? placeLabel(part) ?? placeLabel(`${part ?? ''} ${year ?? ''}`) }; };
/** The term a record says it belongs to, in our code where its label names a semester. */
export const termOf = (x) => { const { code, ours } = termSaid(x); return ours ?? (/^\d{6}$/.test(code) ? code : null); };
/** Does a record belong to this term, by its code or its label? null: it does not say. */
export const inTerm = (x, { code, yale }) => { const t = termSaid(x); return !t.code && !t.ours ? null : t.code !== '' && t.code === (yale ?? code) || t.ours === code; };

// Parts of a record that say something about anything but the class itself. Their titles, units and times are never the class's own.
const ASIDE = /^(active)?term|^room|^office|book|crosslist|^(yls)?student|perstudent$|^bid|lottery(list)?$|syllab|configuration|^exam(s|list|info)?$/;
const own = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => !(v && typeof v === 'object' && !Array.isArray(v) && ASIDE.test(norm(k)) && norm(k) !== 'examtype')).map(([k, v]) => [k, isRec(v) ? own(v) : v]));
/** The fields of a class wherever they sit, by every name we know for them. Values are as the catalog gives them; missing ones are undefined. */
export function looseFields(x) {
  const o = own(x), f = flat(o), get = (k) => pick(f, F[k]); let meets, reqs, who = get('who');
  (function walk(o, name) {
    for (const [k, v] of Object.entries(o)) {
      const at = name + '.' + norm(k);
      if (Array.isArray(v)) {
        if (/office|book|crosslist|syllab/.test(at)) continue;
        if (isRec(v[0])) { const v_ = weekly(v) ?? [];
          const m = v_.map((r) => { const g = flat(r), by = (re) => g.filter(([p]) => !/date/.test(p.at(-1))).find(([p]) => re.test(p.at(-1)))?.[1]; return { day: by(/day/), start: by(/start|from|begin/), end: by(/end|until|finish/) }; });
          if (m.length && m.every((r) => r.start !== undefined && r.end !== undefined)) meets ??= m;
          else if (/requirement/.test(at)) reqs ??= v;
          else if (who === undefined && /instructor|faculty|professor/.test(at)) who = v;
        } else if (/requirement/.test(at)) reqs ??= v; else if (/meeting|session|schedule/.test(at) && !v.length) meets ??= [];
      } else if (isRec(v)) walk(v, at); else if (/requirements?(list)?$/.test(at) && typeof v === 'string') reqs ??= v;
    }
  })(o, '');
  return { crn: get('crn'), num: get('num'), sec: get('sec'), title: get('title'), short: get('short'), who, lo: get('lo'), hi: get('hi'), enroll: get('enroll'), eval: get('eval'), grade: get('grade'), honors: get('honors'), curbed: get('curbed'), cap: get('cap'), showCap: get('showCap'), wlOpen: get('wlOpen'), wlMode: get('wlMode'), status: get('status'), hidden: get('hidden'), lottery: get('lottery'), reqs, meets, desc: get('desc'), updated: get('updated') };
}
/** Today's exact format. */
function strictFields(x) {
  const s = x?.STR_CourseInfoForCourseDetailForStudentWB, c = s?.Course; if (!isRec(c)) return null;
  const l = weekly(s.STR_MeetingInfoList?.List);
  return { crn: c.CRN, num: c.CourseNumber, sec: c.SectionNumber, title: c.Title, short: c.ShortTitle, who: s.StringOfInstructors, lo: c.LowUnits_New, hi: c.HighUnits_New, enroll: s.EnrollmentType?.Label, enrollId: s.EnrollmentType?.Id, eval: s.ExamType?.Label, evalId: s.ExamType?.Id,
    grade: c.GradeModeId, honors: c.HonorsGradeLimitId, curbed: c.HonorsIndicator, cap: c.MaxCapacity, showCap: c.IsToDisplayCapacity, wlOpen: c.IsWaitingListOpenToStudents, wlMode: c.WaitingListAcceptanceStatus, status: c.CourseStatusId, hidden: c.IsHideCourseFromBidding, lottery: s.HasLotteryRun,
    reqs: s.RequirementsList && (Array.isArray(s.RequirementsList.List) || !isRec(s.RequirementsList) ? s.RequirementsList.List ?? s.RequirementsList : undefined), meets: Array.isArray(l) && !l.some((m) => isRec(m) && (m.Day === undefined || m.StartTime === undefined || m.EndTime === undefined)) ? (l.every(isRec) ? l.filter((m) => !/exam/i.test(m.Type ?? '')).map((m) => ({ day: m.Day, start: m.StartTime, end: m.EndTime })) : null) : undefined, desc: c.Description, updated: c.UpdatedOn };
}
/** The weekly meetings among those of a record. One that is switched off, or that takes place within one week, is not weekly. undefined: there are only such. */
function weekly(l) {
  if (!Array.isArray(l) || !l.some(isRec)) return l; const day = (m, re) => { const v = flat(m).find(([p]) => re.test(p.at(-1)))?.[1]; return /^20\d\d-\d\d-\d\d/.test(v) ? Date.parse(String(v).slice(0, 10)) : NaN; };
  const on = l.filter((m) => !isRec(m) || !flat(m).some(([p, v]) => /^(is)?active$/.test(p.at(-1)) && bool(v) === false)), own = on.filter((m) => !isRec(m) || !(day(m, /^((end|last|to|meeting|session|class)?date)$/) - day(m, /^((start|begin|first|from|meeting|session|class)?date)$/) < 7 * 864e5)); return on.length && !own.length ? undefined : own;
}
const code = (v) => (v === null || v === '' || v === undefined || !Number.isFinite(Number(v)) ? undefined : Number(v));
/** One class of the catalog in our form. A field that could not be read is undefined. `shape`: some of it was found under another name. null: not a record. */
export function readRow(x, { term, known } = {}) {
  if (!isRec(x)) return null;
  const s = strictFields(x), names = ['crn', 'num', 'sec', 'title', 'short', 'who', 'lo', 'hi', 'enroll', 'eval', 'grade', 'honors', 'cap', 'showCap', 'wlOpen', 'wlMode', 'status', 'hidden', 'lottery', 'reqs', 'meets', 'desc', 'updated'];
  let v = s, shape = false; if (!s || names.some((k) => s[k] === undefined)) { const l = looseFields(x); shape = !s || names.some((k) => s[k] === undefined && l[k] !== undefined); v = { ...l, ...Object.fromEntries(Object.entries(s ?? {}).filter(([, y]) => y !== undefined)) }; }
  const { title, canceled } = titleOf(v.title); let [lo, top] = unitsOf(v.lo), [hi] = unitsOf(v.hi); hi = top ?? hi; if (lo > hi && hi > 0) [lo, hi] = [hi, lo];
  const row = {
    crn: crnOf(v.crn, term), num: numOf(v.num), sec: secOf(v.sec), title, short: textOf(v.short) ?? '', instructors: namesOf(v.who, known), uLo: lo, uHi: hi === lo ? (v.hi === undefined ? 0 : hi) : hi,
    enroll: textOf(v.enroll), evalType: textOf(v.eval), gradeMode: code(v.grade), honors: code(v.honors) === 2 && bool(v.curbed) === true ? 1 : code(v.honors), cap: code(v.cap), showCap: bool(v.showCap), wlOpen: bool(v.wlOpen), wlMode: textOf(v.wlMode) ?? '',
    status: code(v.status), hidden: bool(v.hidden), lottery: bool(v.lottery), reqs: reqsOf(v.reqs), meets: Array.isArray(v.meets) ? meetsOf(v.meets) : undefined, desc: textOf(v.desc), updated: textOf(v.updated) ?? '',
  };
  return Object.defineProperties(row, { shape: { value: shape }, canceled: { value: !!canceled }, curbed: { value: bool(v.curbed) === true }, ids: { value: { enroll: code(v.enrollId), work: code(v.evalId) } } });
}

/** The biggest list of change log records anywhere in an answer, or null. A course list is not one: its rows do not say what changed. */
export function findLog(json) {
  let best = null;
  const is = (x) => { if (!isRec(x)) return false; const f = flat(x); return pick(f, F.crn) !== undefined && pick(f, F.at) !== undefined && (pick(f, F.what) !== undefined || pick(f, F.act) !== undefined); };
  for (const a of arrays(json)) if (a.length > (best?.length ?? 0) && a.slice(0, 5).some(is)) best = a;
  return best;
}
const plain = (v) => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// The catalog's own numbers: 1 changed, 2 canceled, 3 added.
const ACT = (v) => ({ 1: 'changed', 2: 'canceled', 3: 'added' }[v] ?? (/cancel|remov|delet/i.test(v) ? 'canceled' : /add|new/i.test(v) ? 'added' : /chang|updat|edit/i.test(v) ? 'changed' : ''));
/** One change log record. Long texts are not kept, and neither are rooms: the catalog's page shows those only after sign-in. */
export function logEntry(x) {
  const f = flat(x), get = (k) => plain(pick(f, F[k])), act = get('act'), what = get('what'), iso = String(pick(f, F.at) ?? ''), ms = Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : iso + 'Z');
  const quiet = /desc|location|building|room|syllabus|note/i.test(what), val = (k) => { const v = quiet ? '' : get(k); return v && v.length <= 200 ? v : null; };
  return { at: ms > 0 ? new Date(ms).toISOString() : '', t: termOf(x), crn: get('crn'), title: get('title'), act: what && !/status/i.test(what) ? 'changed' : act ? ACT(act) : what ? 'changed' : '', what, // only a change of status adds or cancels a class
    was: val('from'), now: val('to') };
}

/** The term menu: the list that names the most different semesters. [{id, code, label, yale?}], with `unknown` and `notes` from placeTerms() on the array. */
export function findTerms(json, now = Date.now()) {
  let best = { terms: [], unknown: [], notes: [], disputed: [] }, rows = Infinity;
  for (const a of arrays(json)) {
    if (!a.length || a.length > 200) continue;
    const l = a.filter(isRec).map(termRow).filter((r) => r && r.id !== '0'); if (!l.length || l.length < a.length / 2) continue;
    if (l.length > 1 && new Set(l.map((r) => r.id)).size < l.length) continue; // a menu lists each term once; classes or exams repeat theirs
    const got = placeTerms(l, now);
    if (got.terms.length > best.terms.length || (got.terms.length && got.terms.length === best.terms.length && a.length < rows)) { best = got; rows = a.length; }
  }
  return Object.defineProperties(best.terms, { unknown: { value: best.unknown }, notes: { value: best.notes }, disputed: { value: best.disputed } });
}
/** {id, label, yale} of a record that names a semester, or null. */
function termRow(r) {
  const f = flat(r), texts = f.map(([, v]) => v).filter((v) => typeof v === 'string' && v), year = pick(f, ['year', 'termyear', 'academicyear']);
  if (f.length > 40) return null;
  const season = texts.find((v) => /^(spring|summer|fall|autumn|winter)$/i.test(v.trim())), own = pick(f, ['termcode', 'code']), id = pick(f, ['id', 'termid', 'value', 'key']);
  const label = texts.find((v) => placeLabel(v)) ?? (season && /^20\d\d$/.test(String(year ?? '')) ? `${season} ${year}` : texts.find(termLike)), code = own !== undefined && own !== '' ? String(own).trim() : f.map(([, v]) => String(v)).find(isCode);
  return label || isCode(code) ? { id: String(id ?? code ?? ''), label, yale: code } : null;
}
/** One exam record, or null. Apart from the date, what could not be read is undefined: see mendExams() in judge.mjs. crn: for an answer about one course, which does not repeat its CRN. */
export function looseExam(json, known) {
  for (const a of arrays(json)) for (const r of a) {
    if (!isRec(r)) continue;
    const f = flat(r), g = (...n) => textOf(pick(f, n)), word = (...n) => { const v = g(...n); return v && !/\p{L}/u.test(v) ? undefined : v; }, crn = crnOf(pick(f, F.crn)) ?? known, t = (...n) => { const v = g(...n); return v === undefined ? undefined : v === '' ? '00:00:00' : timeOf(v) && (/^\d\d:\d\d:\d\d$/.test(v) ? v : timeOf(v) + ':00'); };
    if (!crn) continue;
    const start = pick(f, ['startdate', 'examstartdate', 'examdate', 'datestart']); if (typeof start !== 'string') continue;
    let from = start === '' ? '1900-01-01' : dateOf(start), to = g('enddate') === undefined ? undefined : g('enddate') === '' ? from : dateOf(g('enddate')), time = t('starttime'), endTime = t('endtime');
    if (!from || (g('enddate') !== undefined && !to) || (g('starttime') !== undefined && !time)) continue; // a date we cannot read is not a date
    if (to < from) [from, to] = [to, from];
    return { crn: String(crn), kind: word('scheduletype', 'schedulecode', 'examscheduletype'), desc: word('scheduledesc', 'scheduledescription', 'schedulelabel'), start: from, time, end: to, endTime, hours: g('lenght', 'length', 'hours', 'duration'), building: g('exam.building', 'building') ?? '', room: g('exam.room', 'room') ?? '', notes: g('exam.notes', 'notes') ?? '' };
  }
  return null;
}
/** Copies a captured request and points it at another term, wherever the term and paging fields sit. */
export function forTerm(raw, { id, code, yale }, start, max) {
  const body = JSON.parse(raw);
  (function walk(o) {
    for (const [k, v] of Object.entries(o)) {
      const key = norm(k);
      if (/^(filter)?termid$/.test(key) && !isRec(v)) o[k] = typeof v === 'number' ? +id : String(id);
      else if (/^termcode$/.test(key) && !isRec(v)) o[k] = yale ?? code;
      else if (/^listtermid$/.test(key) && Array.isArray(v?.List)) v.List = [String(id)];
      else if (key === 'auxtermslist') o[k] = `,${id},`;
      else if (key === 'dropdownoptionlisttermslist' && Array.isArray(v?.List)) v.List = [{ Description: '', GroupName: '', ImageUrlOrIconClass: '', Label: '', Value: String(id) }];
      else if (/^(startindex|offset|skip)$/.test(key)) o[k] = start;
      else if (/^(maxrecords|pagesize|limit|take|recordsperpage)$/.test(key)) o[k] = max;
      else if (v && typeof v === 'object') walk(v);
    }
  })(body);
  return body;
}
