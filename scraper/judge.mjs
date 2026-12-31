// Decides whether a read of one term may replace the stored copy. Pure functions, no network.
import { checkRow } from '../scripts/diff.mjs';
import { clean } from '../scripts/titles.mjs';
const share = (l, f) => (l.length ? l.filter(f).length / l.length : 1);
const pc = (x) => Math.round(x * 100) + '%';

/** Sorts rows, drops exact repeats, and repairs a few malformed ones from the stored copy. Returns {courses, notes} or {bad}. */
export function tidy(rows, prev, L) {
  const old = new Map((prev?.courses ?? []).map((c) => [c.crn, c])), seen = new Map(), notes = [], bad = [];
  for (const c of rows) {
    const why = checkRow(c);
    if (why) { bad.push([c, why]); continue; }
    if (seen.has(c.crn)) { if (clean(seen.get(c.crn).title) !== clean(c.title)) bad.push([c, 'CRN listed twice']); continue; }
    seen.set(c.crn, c);
  }
  if (bad.length > Math.max(1, Math.floor(rows.length * L.badRows))) return { bad: `${bad.length} of ${rows.length} rows are unusable, for example CRN ${bad[0][0]?.crn || 'missing'}: ${bad[0][1]}` };
  for (const [c, why] of bad) {
    const kept = c?.crn && !seen.has(c.crn) && old.get(c.crn);
    if (kept) seen.set(kept.crn, kept);
    notes.push(`CRN ${c?.crn || 'missing'}: ${why}; ${kept ? 'kept the stored row' : 'skipped'}`);
  }
  return { courses: [...seen.values()].sort((a, b) => a.crn.localeCompare(b.crn)), notes };
}

/** {verdict: 'ok' | 'refuse' | 'hold', why}. 'hold' means: believable only if the next read says the same. */
export function judge(prev, courses, L) {
  const no = (why) => ({ verdict: 'refuse', why });
  if (!courses.length) return no('the list is empty');
  if (courses.length >= L.smallTerm) {
    const unpub = share(courses, (c) => [1, 3, 4].includes(c.status));
    if (unpub > L.unpublished) return no(`${pc(unpub)} of courses are marked as not published`);
    const prof = share(courses, (c) => clean(c.instructors) !== ''), was = prev && share(prev.courses, (c) => clean(c.instructors) !== '');
    if (prof < L.professors && !(prev && prof >= was - L.shareFall)) return no(`only ${pc(prof)} of courses name a professor`);
    if (prev && prev.courses.length >= L.smallTerm) {
      if (prof < was - L.shareFall) return no(`only ${pc(prof)} of courses name a professor, against ${pc(was)} before`);
      for (const [name, f] of [['a meeting time', (c) => c.meets.length > 0], ['an enrollment type', (c) => c.enroll !== ''], ['an exam or paper type', (c) => c.evalType !== ''], ['a description', (c) => clean(c.desc) !== '']]) {
        const now = share(courses, f), then = share(prev.courses, f);
        if (now < then - L.shareFall) return no(`only ${pc(now)} of courses have ${name}, against ${pc(then)} before`);
      }
    }
  }
  if (!prev?.courses.length) return { verdict: 'ok' };
  const a = prev.courses, now = new Map(courses.map((c) => [c.crn, c])), both = a.filter((c) => now.has(c.crn));
  if (a.length >= 10 && courses.length < a.length * (1 - L.refuseDrop)) return no(`${courses.length} courses, against ${a.length} before`);
  if (a.length >= 10 && courses.length < a.length * (1 - L.drop)) return { verdict: 'hold', why: `${courses.length} courses, against ${a.length} before` };
  if (Math.min(a.length, courses.length) >= 10) {
    const overlap = both.length / Math.min(a.length, courses.length);
    if (overlap < L.overlap) return { verdict: 'hold', why: `only ${pc(overlap)} of course reference numbers (CRNs) match the last read` };
  }
  const retitled = both.filter((c) => clean(c.title) !== clean(now.get(c.crn).title)).length;
  if (both.length >= 10 && retitled > both.length * L.retitled) return { verdict: 'hold', why: `${retitled} of ${both.length} courses have a new title` };
  return { verdict: 'ok' };
}
/** Does this read agree with the one held earlier? `held` = {at, crns, tries}. */
export function agrees(held, ids, now, holdMinutes) {
  if (!held || now - Date.parse(held.at) < holdMinutes * 60000) return false;
  const a = new Set(held.crns), same = ids.filter((c) => a.has(c)).length;
  return same / Math.max(a.size, ids.length, 1) >= 0.95;
}
/** Same term, same CRN, new title, and the same number or professor: a rename. Returns [[oldId, newId]]. `inUse(id)` = other terms list it. */
export function renames(prev, next, groupId, inUse) {
  const now = new Map(next.courses.map((c) => [c.crn, c])), here = new Set(next.courses.map((c) => groupId(c.title))), before = new Set((prev?.courses ?? []).map((c) => groupId(c.title))), out = new Map();
  for (const o of prev?.courses ?? []) {
    const c = now.get(o.crn); if (!c) continue;
    const from = groupId(o.title), to = groupId(c.title);
    if (from === to || here.has(from) || before.has(to)) continue; // the old course is still listed, or the new one already was: two courses
    if (inUse(from) && inUse(to)) continue; // both have their own history
    if (o.num !== c.num && clean(o.instructors) !== clean(c.instructors)) continue; // the CRN was reused
    out.set(from, to);
  }
  return [...out];
}
