// One list of changes from two sources: the catalog's own change log, and our comparison of one read with the next.
// The catalog gives the true time of a change but only the new value. We see the old value too, but only at the next read.
import { clean, groupId } from './titles.mjs';
import { listed, shown, whoWhen, people } from './diff.mjs';

const MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR, ms = Date.parse;
// The catalog's name for what changed -> our field. The first match wins. No match: `other`, shown in the catalog's words.
const FIELD = [
  [/location|building|room/i, 'room'], [/notes?\b|online|question/i, 'other'], [/exam.*(type|method)|evaluation|paper/i, 'eval'], [/exam/i, 'exam'], [/desc/i, 'desc'], [/instructor|faculty|professor/i, 'prof'],
  [/enrollment type/i, 'enroll'], [/capacity|max.*enroll|seats/i, 'cap'], [/honors/i, 'honors'], [/grad(e|ing)/i, 'grading'], [/requirement/i, 'req'], [/units|credits/i, 'units'], [/title/i, 'title'],
  [/meeting|\bdays?\b|\btimes?\b|schedule/i, 'meets'],
];
export const fieldOf = (what) => (/exam sched/i.test(what) ? 'exam' : FIELD.find(([re]) => re.test(what))?.[1] ?? 'other');
const isCode = (v) => !v || /^(true|false|yes|no|y|n|[\d.:/ -]+|\d{4}-\d\d-\d\dT.*)$/i.test(v); // a number, a date or a yes/no means nothing by itself
const etDay = (at) => new Date(at).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/** Rows of the catalog's log that describe one edit (two professors added at once, a day and a time) become one entry. */
export function grouped(yls) {
  const out = [], open = new Map();
  for (const e of [...yls].sort((a, b) => a.at.localeCompare(b.at))) {
    const kind = { added: 'added', canceled: 'removed' }[e.act] ?? 'changed', field = kind === 'changed' ? fieldOf(e.what) : kind === 'removed' ? 'canceled' : null;
    const add = field === 'prof' && /additional/i.test(e.what), key = [e.t, e.crn, kind, field, field === 'other' ? e.what : add].join('|'), g = open.get(key);
    if (g && ms(e.at) - ms(g.at) <= 5 * MIN) { g.at = e.at; g.rows.push(e); continue; }
    const n = { at: e.at, got: e.got, t: e.t, crn: e.crn, title: e.title, kind, field, add, rows: [e] }; open.set(key, n); out.push(n);
  }
  return out;
}

/** held(entry, class): what we show for this field is from before the entry. own: our comparisons. yls: the catalog's log. raws: the terms to publish. running: {code: day}, the terms before `next` that are not over, with what changed after that day (a moved exam). Newest first. */
export function publishedChanges({ own, yls, raws, next, running = {}, held = () => false, max = 400 }) {
  const live = new Map(), exams = new Map(), terms = new Map(raws.map((r) => [r.term, r]));
  for (const r of raws) { for (const c of r.courses.filter(listed)) live.set(`${r.term}|${c.crn}`, c); for (const e of r.exams ?? []) exams.set(`${r.term}|${e.crn}`, e); }
  const id = (e) => `${e.t}|${e.crn}`, wanted = (e) => e.t >= next || (e.t in running && etDay(e.at) > running[e.t]), mine = own.filter(wanted).map((e) => ({ ...e })).sort((a, b) => a.at.localeCompare(b.at));
  const renumbered = new Set([...live].flatMap(([k, c]) => (Array.isArray(c.was) ? c.was : []).map((n) => `${k.slice(0, 6)}|${n}`))); let logged = grouped(yls.filter(wanted));

  // A term being posted is one piece of news, not a hundred.
  const news = [], perDay = new Map();
  for (const g of logged) if (g.kind === 'added') { const k = g.t + etDay(g.at); perDay.set(k, [...(perDay.get(k) ?? []), g]); }
  for (const l of perDay.values()) if (l.length > 30) {
    logged = logged.filter((g) => !l.includes(g));
    if (!mine.some((e) => e.field === 'term' && e.t === l[0].t && Math.abs(ms(e.at) - ms(l[0].at)) < 2 * DAY)) news.push({ at: l.at(-1).at, got: l.at(-1).got, t: l[0].t, crn: null, title: `${terms.get(l[0].t)?.label ?? 'New term'}: classes were posted`, kind: 'added', field: 'term', now: `${l.length} classes`, crns: [...new Set(l.map((g) => g.crn))] });
  }

  // The same change from both sides: keep our old and new values, and the catalog's date.
  for (const e of mine) {
    if (!e.crn) continue;
    const from = (e.since ? ms(e.since) : ms(e.at) - 2 * DAY) - HOUR, same = logged.filter((g) => id(g) === id(e) && g.kind === e.kind && (e.kind !== 'changed' || g.field === e.field));
    const said = (g) => g.field !== 'other' && g.rows.every((r) => r.now && String(e.now).toLowerCase().includes(r.now.toLowerCase()));
    const hit = same.filter((g) => { const at = ms(g.at); return (at >= from && at <= ms(e.at) + HOUR) || (at > ms(e.at) && at < ms(e.at) + 14 * DAY && said(g)); });
    if (!hit.length) continue;
    e.got = [e.at, ...hit.map((g) => g.got)].filter(Boolean).sort()[0]; e.at = hit.at(-1).at; if (e.kind === 'removed') e.field = 'canceled';
    logged = logged.filter((g) => !hit.includes(g));
  }

  // What only the catalog's log says. Its old value is never given, so none is shown.
  const only = logged.flatMap((g) => {
    const c = live.get(id(g)), later = (f) => [...mine, ...logged].some((x) => x !== g && id(x) === id(g) && x.field === f && x.at > g.at), was = [...new Set(g.rows.map((r) => r.was).filter(Boolean))];
    const now = [...new Set(g.rows.map((r) => r.now).filter(Boolean))], base = { at: g.at, got: g.got, t: g.t, crn: g.crn, title: g.title, kind: g.kind, field: g.field }, today = c && !later(g.field) && !held(g, c) ? shown(g.field, c, exams.get(id(g))) : null;
    // The course list decides what is offered. A class that is listed is not reported as canceled, nor one that is not listed as new.
    const undone = [...mine, ...logged].some((x) => x !== g && id(x) === id(g) && x.at > g.at && x.kind === (g.kind === 'added' ? 'removed' : 'added'));
    if (g.kind !== 'changed' && (c?.was || renumbered.has(id(g)))) return []; // one class under two numbers
    if (g.kind === 'removed') return c && !undone ? [] : [base];
    if (g.kind === 'added') return c ? [{ ...base, now: whoWhen(c) }] : undone ? [base] : [];
    if (g.add) return [{ ...base, add: now.flatMap(people) }];
    const say = now.filter((v) => !isCode(v)).join(', ');
    if (g.field === 'exam' && c && held(g, c)) return [{ ...base, now: /\d/.test(say) ? say : null }]; // the new date waits, and a kind of exam alone says nothing
    if (g.field === 'exam') return [{ ...base, now: say && today && today !== 'not posted' && !today.includes(say) ? `${say}, ${today}` : today && today !== 'not posted' ? today : say }];
    if (['desc', 'room'].includes(g.field)) return [base];
    if (g.field === 'other') return [{ ...base, what: clean(g.rows[0].what), now: say }];
    if (['meets', 'units', 'cap', 'req'].includes(g.field)) return [{ ...base, now: today }];
    return [{ ...base, was: was.length === 1 && !isCode(was[0]) ? was[0] : null, now: say || today }];
  });

  let quotes = 0; // sentences of descriptions are long, so only the newest hundred are published
  // `p`: when students could first see it, if that was after the change itself.
  return [...mine, ...news, ...only].sort((a, b) => b.at.localeCompare(a.at) || String(a.title).localeCompare(String(b.title))).slice(0, max).map((e) => {
    if (e.field === 'desc' && (e.was || e.now) && ++quotes > 100) e = { ...e, was: null, now: null };
    const c = live.get(id(e)), title = clean(c?.title ?? e.title);
    return Object.fromEntries(Object.entries({ at: e.at, p: e.got > e.at ? e.got : null, t: e.t, crn: e.crn, g: e.crn ? groupId(title, `${e.t}-${e.crn}`, c?.instructors) : null, title, kind: e.kind, field: e.field, what: e.what, add: e.add, was: e.was, now: e.now, crns: e.crns }).filter(([, v]) => v != null && v !== ''));
  });
}
