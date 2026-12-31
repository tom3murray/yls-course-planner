// Finds course, term and exam records in the catalog's JSON answers by what they look like, not where they sit.
// strictCourse() reads today's exact format. looseCourse() copes with renamed fields and changed nesting.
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
  grade: ['grademodeid', 'grademode', 'grademode.id', 'gradingmodeid'], honors: ['honorsgradelimitid', 'honorsgradelimit', 'honorslimitid', 'honorslimit', 'honorsgradelimit.id'],
  cap: ['maxcapacity', 'capacity', 'maxenrollment', 'seatcap'], showCap: ['istodisplaycapacity', 'displaycapacity', 'showcapacity'],
  wlOpen: ['iswaitinglistopentostudents', 'waitinglistopen', 'iswaitlistopen'], wlMode: ['waitinglistacceptancestatus', 'waitlistacceptancestatus'],
  status: ['coursestatusid', 'coursestatus.id', 'statusid'], hidden: ['ishidecoursefrombidding', 'hidefrombidding'], lottery: ['haslotteryrun', 'lotteryrun'],
  desc: ['description', 'coursedescription', 'longdescription', 'desc'], updated: ['course.updatedon', 'updatedon', 'lastupdated', 'modifiedon'],
  term: ['term.code', 'termcode', 'term'],
  // the change log
  at: ['updatedon', 'changedon', 'changedate', 'changedat', 'modifiedon', 'date', 'timestamp', 'createdon'], act: ['actionstatusid', 'actionstatus', 'action', 'changetype', 'actiontype'],
  what: ['attributechanged', 'attributename', 'attribute', 'fieldchanged', 'changedfield', 'fieldname', 'field'], to: ['newdata', 'newvalue', 'changedto', 'newtext'], from: ['olddata', 'oldvalue', 'changedfrom', 'oldtext'],
};
const isCourse = (x) => { if (!isRec(x)) return false; const f = flat(x); return /^\d{3,6}$/.test(String(pick(f, F.crn) ?? '')) && String(pick(f, F.title) ?? '').trim() !== ''; };
/** The biggest list of course-like records anywhere in an answer, or null. */
export function findCourses(json) {
  let best = null;
  for (const a of arrays(json)) if (a.length > (best?.length ?? 0) && isRec(a[0]) && a.slice(0, 5).some(isCourse)) best = a;
  return best;
}
/** How many courses the catalog itself says there are, or null. */
export function declared(json) {
  const found = [];
  (function walk(o) { for (const [k, v] of Object.entries(o ?? {})) if (/^(total)?(count|counter|records|rows|items|results)$/.test(norm(k)) && /^\d+$/.test(String(v))) found.push(+v); else if (isRec(v)) walk(v); })(json?.data ?? json);
  return found.length ? Math.max(...found) : null;
}
/** True when the answer is a well-formed list with nothing in it. */
export const isEmptyList = (json) => !findCourses(json) && [...arrays(json?.data ?? json)].length > 0;

const bool = (v) => v === true || v === 'true' || v === 'True' || v === 1;
const hhmm = (v) => { const m = String(v ?? '').match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?/i); if (!m) return ''; let h = +m[1]; if (m[3]) h = (h % 12) + (/p/i.test(m[3]) ? 12 : 0); return `${String(h).padStart(2, '0')}:${m[2]}`; };
export const termOf = (x) => { const c = String(pick(flat(x), F.term) ?? ''); return /^\d{6}$/.test(c) ? c : null; };

export function strictCourse(x) {
  const s = x.STR_CourseInfoForCourseDetailForStudentWB, c = s.Course;
  return {
    crn: String(c.CRN), num: String(c.CourseNumber), sec: c.SectionNumber, title: c.Title, short: c.ShortTitle,
    instructors: s.StringOfInstructors, uLo: +c.LowUnits_New, uHi: +c.HighUnits_New, enroll: s.EnrollmentType.Label,
    evalType: s.ExamType.Label, gradeMode: +c.GradeModeId, honors: +c.HonorsGradeLimitId, cap: +c.MaxCapacity,
    showCap: c.IsToDisplayCapacity, wlOpen: c.IsWaitingListOpenToStudents, wlMode: c.WaitingListAcceptanceStatus,
    status: +c.CourseStatusId, hidden: c.IsHideCourseFromBidding, lottery: s.HasLotteryRun,
    reqs: s.RequirementsList.List ?? [],
    meets: (s.STR_MeetingInfoList.List ?? []).map((m) => ({ day: m.Day, start: m.StartTime.slice(0, 5), end: m.EndTime.slice(0, 5) })),
    desc: c.Description, updated: c.UpdatedOn,
  };
}
export function looseCourse(x) {
  const f = flat(x), get = (k) => pick(f, F[k]), text = (k) => { const v = get(k); return typeof v === 'string' || typeof v === 'number' ? String(v) : ''; };
  let meets = [], reqs = [], who = text('who');
  (function walk(o, name) {
    for (const [k, v] of Object.entries(o)) {
      const key = norm(k), at = name + '.' + key;
      if (Array.isArray(v)) {
        if (isRec(v[0])) {
          const m = v.map((r) => { const g = flat(r), by = (re) => g.find(([p]) => re.test(p.at(-1)))?.[1]; return { day: String(by(/day/) ?? ''), start: hhmm(by(/start|from|begin/)), end: hhmm(by(/end|until/)) }; });
          if (m.every((r) => r.start && r.end)) meets = m;
          else if (/requirement/.test(at)) reqs = v.map((r) => String(pick(flat(r), ['label', 'name', 'text', 'description']) ?? ''));
          else if (!who && /instructor|faculty|professor/.test(at)) who = v.map((r) => String(pick(flat(r), ['name', 'fullname', 'label', 'text']) ?? '')).join(', ');
        } else if (/requirement/.test(at) && v.every((r) => typeof r === 'string')) reqs = v;
      } else if (isRec(v)) walk(v, at);
    }
  })(x, '');
  const n = (k) => { const v = Number(get(k)); return Number.isFinite(v) ? v : 0; };
  return {
    crn: text('crn'), num: text('num'), sec: text('sec'), title: text('title'), short: text('short'), instructors: who, uLo: get('lo') === undefined ? NaN : Number(get('lo')), uHi: n('hi'),
    enroll: text('enroll'), evalType: text('eval'), gradeMode: n('grade'), honors: n('honors'), cap: n('cap'), showCap: bool(get('showCap')), wlOpen: bool(get('wlOpen')), wlMode: text('wlMode'),
    status: get('status') === undefined ? 2 : n('status'), hidden: bool(get('hidden')), lottery: bool(get('lottery')), reqs: reqs.filter(Boolean), meets, desc: text('desc'), updated: text('updated'),
  };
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
  return { at: ms > 0 ? new Date(ms).toISOString() : '', t: termOf(x), crn: get('crn'), title: get('title'), act: act ? ACT(act) : what ? 'changed' : '', what, was: val('from'), now: val('to') };
}

/** The term menu: a list whose records hold a six-digit term code and an id. */
export function findTerms(json) {
  let best = [];
  for (const a of arrays(json)) {
    const t = a.filter(isRec).map((r) => {
      const f = flat(r), code = f.map(([, v]) => String(v)).find((v) => /^20\d\d0[1-3]$/.test(v)), id = pick(f, ['id', 'termid', 'value', 'key']);
      return { id: String(id ?? code), code, label: f.map(([, v]) => String(v)).find((v) => /^(Spring|Summer|Fall) \d{4}$/.test(v)) };
    }).filter((t) => t.code && t.id !== '0');
    if (t.length > best.length) best = t;
  }
  return best;
}
/** One exam record, or null. crn: for an answer about one course, which does not repeat its CRN. */
export function looseExam(json, known) {
  for (const a of arrays(json)) for (const r of a) {
    if (!isRec(r)) continue;
    const f = flat(r), g = (...n) => String(pick(f, n) ?? ''), crn = pick(f, F.crn) ?? known;
    if (!/^\d{3,6}$/.test(String(crn ?? ''))) continue;
    const start = pick(f, ['startdate', 'examstartdate', 'examdate', 'datestart']);
    if (typeof start !== 'string') continue;
    return { crn: String(crn), kind: g('scheduletype', 'schedulecode', 'examscheduletype'), desc: g('scheduledesc', 'scheduledescription', 'schedulelabel'), start: start.slice(0, 10), time: g('starttime') || '00:00:00', end: g('enddate').slice(0, 10) || start.slice(0, 10), endTime: g('endtime') || '00:00:00', hours: g('lenght', 'length', 'hours', 'duration'), building: g('exam.building', 'building'), room: g('exam.room', 'room'), notes: g('exam.notes', 'notes') };
  }
  return null;
}
/** Copies a captured request and points it at another term, wherever the term and paging fields sit. */
export function forTerm(raw, { id, code }, start, max) {
  const body = JSON.parse(raw);
  (function walk(o) {
    for (const [k, v] of Object.entries(o)) {
      const key = norm(k);
      if (/^(filter)?termid$/.test(key) && !isRec(v)) o[k] = typeof v === 'number' ? +id : String(id);
      else if (/^termcode$/.test(key) && !isRec(v)) o[k] = code;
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
