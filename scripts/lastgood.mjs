// What was published last, turned back into the rows of a stored term. It stands in for a file in data/raw/ that is gone, damaged or suddenly much shorter,
// so that one bad file costs nobody anything: the other terms are updated, and this one stays as students saw it. Reads OUT_DIR as it is before a build.
import { readFile } from 'node:fs/promises';
import { inMap } from '../site/js/lib/format.js';
import { examsOf } from '../site/js/lib/schedule.js';
import { REQS } from './labels.mjs';
const DAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], WAYS = { open: 'Open Enrollment', limited: 'Limited Enrollment', permission: 'Faculty Permission', clinic: 'Clinic/Practicum' }, LABEL = new Map(REQS.map(([l, t]) => [t, l]));
const clock = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`, names = (l) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')}, and ${l.at(-1)}`);
const exam = (e) => ({ kind: e.k ?? '', desc: e.d ?? '', start: e.s ?? '', end: e.e ?? e.s ?? '', time: e.at != null ? clock(e.at) + ':00' : '00:00:00', endTime: '', hours: String(e.h ?? '0') });
const json = (url) => readFile(url, 'utf8').then(JSON.parse).catch(() => null);

/** OUT: the folder of site/data. -> {core, profs: [[name, ...earlier spellings]], size(term), raw(term), aliases()}. Whatever cannot be read there counts as nothing. */
export async function lastGood(OUT) {
  const core = await json(new URL('core.json', OUT)), past = await json(new URL('past.json', OUT)), by = new Map();
  for (const o of [...(past?.offerings ?? []), ...(core?.offerings ?? [])]) if (/^\d{6}$/.test(o?.t) && o.crn) by.set(o.t, [...(by.get(o.t) ?? []), o]);
  return {
    core, profs: [...(core?.profs ?? []), ...(past?.profs ?? [])].filter((p) => typeof p?.name === 'string').map((p) => [p.name, ...Object.keys(p.was ?? {})]), terms: [...by.keys()].sort(), size: (t) => by.get(t)?.length ?? 0,
    /** {term, label, courses, exams}, or null when this term was never published. */
    async raw(t) {
      const l = by.get(t); if (!l) return null; const desc = (await json(new URL(`desc-${t}.json`, OUT))) ?? {};
      return { term: t, label: core?.terms?.find((x) => x.code === t)?.label,
        courses: l.map((o) => { const ev = o.evc ?? o.ev, odd = [ev === 'Not stated' && 'exam or paper', o.u == null && 'units', o.en === 'Not stated' && 'enrollment type', o.m.some((m) => !m[0]) && 'time', o.unk && 'requirements', desc[o.crn] == null && 'description'].filter(Boolean);
          return { crn: o.crn, num: o.num, sec: o.sec, title: o.title, instructors: names(o.prof), uLo: o.u, uHi: o.u2 ?? 0, enroll: inMap(WAYS, o.en) ?? (o.en === 'Not stated' ? '' : o.en), evalType: ev === 'Not stated' ? '' : ev, gradeMode: o.gm, honors: o.hl, cap: o.cap ?? 0, showCap: Boolean(o.cap), wlOpen: o.wl === 1, hidden: o.hid === 1, status: 2,
            reqs: o.req.map((r) => LABEL.get(r) ?? inMap(core?.labels, r) ?? r), meets: o.m.filter((m) => m[0]).map(([d, a, b]) => ({ day: DAYS[d], start: clock(a), end: clock(b) })), desc: desc[o.crn] ?? '', ...(odd.length && { odd }) }; }),
        exams: l.filter((o) => o.ex || o.exu).map((o) => { const all = examsOf(o).map(exam); return { crn: o.crn, ...(all.pop() ?? exam({ d: o.exu })), ...(all.length && { also: all }) }; }) };
    },
    /** The renames that were published: old id -> new id. */
    aliases: () => Object.fromEntries((core?.groups ?? []).flatMap((g) => (g.aliases ?? []).map((a) => [a, g.id]))),
  };
}
