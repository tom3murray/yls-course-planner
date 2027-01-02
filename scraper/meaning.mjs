// What the catalog's numbers and labels mean. The reader stores our own fixed values, so that a number or a label that Yale changes is
// translated here or held back, and never read as something else. Three sources, best first:
//   1. the catalog's own lists ("2 = Published"), matched word for word with scripts/labels.mjs;
//   2. what was learned before (data/meanings.json);
//   3. the classes themselves: they are read again and again, so if a value vanishes and its classes now all carry one new value, that is its new name.
// What none of them explains is `unknown`: reported, and the stored value of a class stays.
import { hints, key, tagOf, REQS, STATUS, GRADES, ENROLLS, EVALS } from '../scripts/labels.mjs'; import { kindOf } from '../site/js/lib/schedule.js'; import { clean } from '../scripts/titles.mjs';
const table = (rows) => new Map(rows.flatMap(([v, ...words]) => words.map((w) => [key(w), v])));
const KINDS = {
  status: { field: 'status', words: table(STATUS), name: 'class status', values: [1, 2, 3, 4], none: 0 },
  grade: { field: 'gradeMode', words: table(GRADES), name: 'grading', values: [1, 2, 3], none: 0 },
  honors: { field: 'honors', words: new Map(), name: 'Honors limit', values: [1, 2, 3], none: 0 }, // the catalog gives no list for this one
  enroll: { field: 'enroll', words: table(ENROLLS), name: 'enrollment type', none: '' },
  work: { field: 'evalType', words: table(EVALS), name: 'exam or paper type', none: '' },
};
const STORED = new Map(REQS.toReversed().map(([l, t]) => [t, l])); // tag -> the label we store
export const negates = (label) => /\b(not|no longer|never|except|without|non|only if|unless|former(ly)?|under review|pending|suspended|ineligible|excluded)\b/i.test(label) && !tagOf(label);
/** Does a new word say something else than the value whose classes it took over? Then it is not a new name for it. */
const contrary = (kind, t, v) => { const l = typeof t === 'string' ? t : ''; return kind === 'grade' ? (v === 1 ? /credit|fail|pass|ungraded/i.test(l) : v === 3 ? /letter|\bgraded\b/i.test(l) : false) : kind === 'enroll' ? /clos|full|wait|cancel|suspend/i.test(l) : kind === 'work' ? /exam/i.test(l) !== /exam/i.test(v) && /exam|paper/i.test(l) : false; };
/** What a new word for grading says in plain terms, or undefined. */
const graded = (l) => { const g = /\b(letter|graded)\b/i.test(l), c = /credit\W*(or\W*)?fail/i.test(l); return negates(l) ? undefined : g && c ? 2 : c ? 3 : undefined; };
export const blank = () => ({ v: 1, lists: {}, status: {}, grade: {}, honors: {}, enroll: {}, work: {}, req: {}, seen: {} });
/** Stored knowledge, whatever state the file is in. */
export function sound(m) { const b = blank(); for (const k in b) if (k !== 'v' && m?.[k] && typeof m[k] === 'object' && !Array.isArray(m[k])) b[k] = Object.assign(Object.create(null), m[k]); return b; }
const top = (values) => { const n = new Map(); for (const v of values) n.set(v, (n.get(v) ?? 0) + 1); const [v, c] = [...n].sort((a, b) => b[1] - a[1])[0] ?? [undefined, 0]; return [v, values.length ? c / values.length : 0]; };
const OFF = /cancel|defer|\bvoid|\bmerged\b|terminat|not (?:offered|running|given)|on hold|inactive|withdr|postpon|suspend|delet|remov|drop|hidden|draft|archiv|expired|unpublish|discontinu|\bnew\b|\b(under|in) review\b/i, ON = /^(full|open|active|closed|wait ?list(ed)?|offered|published.*|posted|listed|available|scheduled)$/i; // words for a class that is not given, and for one that is
const show = (kind, v) => (typeof v === 'string' ? `"${v}"` : `"${[...KINDS[kind].words].find(([, x]) => x === v)?.[0] ?? v}"`);

/**
 * Which new tokens stand for which old values? pairs: [[old values], [new tokens]] of each class that both reads hold.
 * know(token) -> its meaning, or undefined. A value has a new name when it is gone and nearly all its classes now carry tokens that
 * hardly any other class carries: one token, or two when a label was divided. Returns {learned: Map token -> value, gone: values left unexplained}.
 */
export function successors(pairs, know, { least = 5, sure = 0.9 } = {}) {
  const learned = new Map(), gone = new Set(), now = new Set(pairs.flatMap(([, n]) => n.map(know)).filter((v) => v !== undefined));
  const olds = new Map(), news = new Map(); pairs.forEach(([o, n], i) => { for (const v of o) olds.set(v, [...(olds.get(v) ?? []), i]); for (const t of n) if (know(t) === undefined) news.set(t, [...(news.get(t) ?? []), i]); });
  for (const [v, had] of olds) {
    if (now.has(v) || had.length < least) continue;
    const set = new Set(had), names = [...news].filter(([t, on]) => !negates(t) && on.length >= Math.min(3, least) && on.filter((i) => set.has(i)).length / on.length >= sure), covered = had.filter((i) => names.some(([, on]) => on.includes(i))).length;
    // Two values of one class can vanish together. A token then goes to the value whose classes it matches best, and a tie explains nothing.
    const mine = names.filter(([, on]) => [...olds].every(([w, h]) => w === v || now.has(w) || h.length < least || Math.abs(h.length - on.length) > Math.abs(had.length - on.length)));
    if (mine.length && mine.length <= 2 && covered / had.length >= sure) for (const [t] of mine) learned.set(t, v); else gone.add(v);
  }
  return { learned, gone };
}

/**
 * Translates the classes of one term, in place. prev: the stored term or null. lists: the catalog's own, as read now. mem: sound().
 * past: title -> the same course in the newest earlier term. A new name may begin with a new term, where no class has an earlier copy of itself.
 * Returns {kept, told, notes, issues}: told = fields in which the catalog itself explains a new word, a note is worth a line in the log, an issue is reported to the maintainer.
 */
export function translate(rows, prev, lists, mem, now = Date.now(), past = new Map()) {
  const kept = {}, told = new Set(), notes = [], issues = [], old = new Map((prev?.courses ?? []).map((c) => [c.crn, c])), both = rows.filter((c) => old.has(c.crn));
  for (const [kind, K] of Object.entries(KINDS)) {
    const text = K.none === '', list = lists?.[kind], f = K.field, learned = mem[kind];
    const label = (c) => { // the catalog's word for this class's value, or '#5' when it gives none
      const v = c[f]; if (text) return v === undefined ? list?.[c.ids?.[kind]] : v;
      return v === undefined ? undefined : v === 0 ? 0 : list?.[v] ?? '#' + v;
    };
    const base = (t) => (t === 0 || t === '' ? K.none : K.words.get(key(t)) ?? learned[t] ?? (typeof t === 'string' && t[0] === '#' ? (list ? undefined : K.words.get(key(mem.lists[kind]?.[t.slice(1)])) ?? (K.values?.includes(+t.slice(1)) ? +t.slice(1) : undefined)) : undefined));
    const said = new Map(rows.map((c) => [c, label(c)])), pairs = both.filter((c) => said.get(c) !== undefined && old.get(c.crn)[f]).map((c) => [[old.get(c.crn)[f]], said.get(c) ? [said.get(c)] : []]);
    const { learned: found, gone } = successors(pairs, base);
    if (kind !== 'status') for (const [t, v] of successors(rows.filter((c) => said.get(c) && past.get(key(c.title))?.[f]).map((c) => [[past.get(key(c.title))[f]], [said.get(c)]]), base).learned) if (!found.has(t)) found.set(t, v);
    for (const [t, v] of [...found]) if (contrary(kind, t, v)) { found.delete(t); gone.add(v); } // also what an earlier version learned
    for (const t of Object.keys(learned)) if (contrary(kind, t, learned[t])) delete learned[t];
    if (kind === 'grade') for (const t of new Set(said.values())) if (typeof t === 'string' && t[0] !== '#' && !K.words.has(key(t)) && graded(t)) { learned[t] = graded(t); told.add(f); found.delete(t); gone.clear(); } // the catalog says so in words
    // A word learned for another one, and both are in use side by side: two things after all.
    if (kind === 'enroll' || kind === 'work') { const n = new Map(); for (const t of said.values()) n.set(key(t), (n.get(key(t)) ?? 0) + 1); for (const t of Object.keys(learned)) if ([...K.words].some(([w, v]) => v === learned[t] && w !== key(t) && n.get(w) >= 3) && n.has(key(t))) delete learned[t]; }
    for (const [t, v] of found) { learned[t] = v; notes.push(`${K.name}: ${t} now stands where ${show(kind, v)} stood, in the same classes. It is read as that.`); }
    // Without the catalog's list a number is only a number. Values that trade places all at once were renumbered; one that moves alone may be real.
    if (!text && !list && kind !== 'status') {
      const moved = new Map(); for (const v of K.values) { const l = pairs.filter(([o]) => o[0] === v); if (l.length >= 5) { const [t, s] = top(l.map(([, n]) => n[0])); if (s >= 0.9 && t !== undefined && base(t) !== v) moved.set(t, v); } }
      const from = new Set(moved.values()), to = new Set([...moved.keys()].map(base)); if (moved.size > 1 && [...to].every((v) => from.has(v))) for (const [t, v] of moved) { learned[t] = v; notes.push(`${K.name}: number ${t.slice(1)} now means ${show(kind, v)}, judging by the same classes.`); }
    }
    const strange = new Map();
    for (const c of rows) {
      const t = said.get(c), v = t === undefined ? undefined : base(t), was = old.get(c.crn)?.[f];
      if (c.canceled && kind === 'status') { c[f] = 1; continue; }
      if (v !== undefined || t === undefined) { c[f] = v; continue; }
      if (kind === 'status' && /cancel/i.test(t)) { c[f] = 1; continue; }
      strange.set(t, [...(strange.get(t) ?? []), c]); if (text) c[f] = t; // new words are shown as they are
      else c[f] = undefined;
      // A word we do not know tells us that the class is no longer what it was. A bare number, or a word on a great many classes, tells us nothing.
      if (kind === 'status' && t[0] !== '#' && !OFF.test(t) && !negates(t)) { c[f] = was ?? (ON.test(t) ? 2 : K.none); if (was === 2 && !ON.test(t)) (c.differs ??= new Set()).add('status'); continue; } // "Full" does not take a class away
      if (contrary(kind, t, was)) { if (!text) c[f] = K.none; } else if (!text && t[0] !== '#' && !gone.size) c[f] = K.none; else if (was !== undefined && (!text || gone.has(was))) c[f] = was; else if (!text) c[f] = K.none;
    }
    for (const [t, l] of strange) issues.push({ kind, token: t, n: l.length, text: `${K.name} ${typeof t === 'string' && t[0] === '#' ? `number ${t.slice(1)}` : `"${t}"`} on ${l.length} class${l.length === 1 ? '' : 'es'}, for example CRN ${l[0].crn}` });
    // What was learned is a good guess, not knowledge. It is reported for a month.
    if (kind !== 'status') for (const t of new Set(said.values())) if (t && K.words.get(key(t)) === undefined && learned[t] !== undefined) issues.push({ kind, token: t, n: 0, mild: true, text: `${K.name} ${t[0] === '#' ? `number ${t.slice(1)}` : `"${t}"`} is new and ${kind === 'grade' ? `probably means ${show(kind, learned[t])}. Where too many classes would change at once, the website does not state their grading` : `is read as ${show(kind, learned[t])}, judging by its words or its classes`}` });
    if (list) mem.lists[kind] = { ...list };
  }

  // Requirements: each class carries several labels. When most classes lost all of theirs, the list is broken, not empty.
  const had = both.filter((c) => old.get(c.crn).reqs?.length), bare = had.filter((c) => c.reqs && !c.reqs.length);
  if (bare.length >= 8 && bare.length > had.length / 2) { for (const c of rows) if (c.reqs && !c.reqs.length) c.reqs = undefined; issues.push({ kind: 'req', token: 'gone all', n: bare.length, text: `${bare.length} of ${had.length} classes lost all their requirement labels` }); }
  const base = (l) => tagOf(l) ?? tagOf(mem.req[l]), pairs = both.filter((c) => c.reqs).map((c) => [(old.get(c.crn).reqs ?? []).map(tagOf).filter(Boolean), c.reqs]);
  const { learned, gone } = successors(pairs, base); const strange = new Map();
  // Judged by the same courses in earlier terms, a new name can be learned, but what a class had then is not put on it now.
  for (const tag of new Set(rows.flatMap((c) => c.reqs ?? []).map(tagOf))) if ((prev?.term ?? '9999') >= mem.seen[`abolished ${tag}`]) delete mem.seen[`abolished ${tag}`]; // back in that term or a later one
  const again = rows.filter((c) => c.reqs && past.has(key(c.title))).map((c) => [(past.get(key(c.title)).reqs ?? []).map(tagOf).filter(Boolean), c.reqs]), before = successors(again, base);
  for (const [l, tag] of before.learned) if (!learned.has(l)) learned.set(l, tag);
  if (again.length >= 20) for (const tag of before.gone) if (!gone.has(tag) && !mem.seen[`abolished ${tag}`] && ![...learned.values()].includes(tag)) issues.push({ kind: 'req', token: 'gone before ' + tag, n: 0, later: !rows.some((c) => c.reqs?.length), mild: true, text: `no class is marked "${STORED.get(tag)}", though the same courses were in earlier terms` });
  for (const [l, tag] of learned) { mem.req[l] = STORED.get(tag); notes.push(`Requirement "${l}" now stands where "${STORED.get(tag)}" stood, on the same classes. It is read as that.`); }
  for (const l of new Set(rows.flatMap((c) => c.reqs ?? []))) if (!tagOf(l) && mem.req[l]) issues.push({ kind: 'req', token: l, n: 0, mild: true, text: `requirement "${l}" took the place of "${mem.req[l]}" on the same classes and is counted as that` });
  // Gone for four weeks without a successor: the catalog no longer has it. Until then the stored marks stay, and the site says since when.
  for (const tag of new Set([...old.values()].flatMap((c) => c.reqs ?? []).map(tagOf).filter(Boolean))) {
    const k = `${prev.term} without ${tag}`; if (!gone.has(tag)) { delete mem.seen[k]; continue; }
    mem.seen[k] ??= new Date(now).toISOString(); if (now - Date.parse(mem.seen[k]) >= 28 * 864e5) { gone.delete(tag); told.add('reqs'); mem.seen[`abolished ${tag}`] = prev.term; delete mem.seen[k]; notes.push(`No class has been marked "${STORED.get(tag)}" for four weeks. The mark is taken off.`); } else kept.reqs = [kept.reqs, mem.seen[k]].filter(Boolean).sort()[0];
  }
  const denied = new Set(); // requirements whose classes now carry a label that takes something back
  for (const tag of gone) { const l = pairs.filter(([o]) => o.includes(tag)); if (l.filter(([, n]) => n.some((x) => negates(x))).length > l.length / 2) denied.add(tag); }
  for (const c of rows) {
    if (!c.reqs) continue;
    const out = c.reqs.map((l) => { const t = base(l); if (!t) strange.set(l, [...(strange.get(l) ?? []), c]); return t ? (tagOf(l) ? l : STORED.get(t)) : l; });
    for (const l of old.get(c.crn)?.reqs ?? []) { const t = tagOf(l); if (t && gone.has(t) && !denied.has(t)) out.push(l); }
    c.reqs = [...new Set(out)];
  }
  for (const tag of gone) issues.push({ kind: 'req', token: 'gone ' + tag, n: 0, text: `no class is marked "${STORED.get(tag)}" any more${denied.has(tag) ? ', and the new label takes it back' : '. The classes that had the mark keep it'}` });
  for (const [l, on] of strange) issues.push({ kind: 'req', token: l, n: on.length, text: `new requirement label "${l}" on ${on.length} class${on.length === 1 ? '' : 'es'}` });
  // A word that is merely new, and shown as it is, is reported for a month. What may be wrong is reported as long as it lasts.
  // A new term without any labels may only be unfinished, so that is reported when it lasts.
  const mild = (i) => !(i.kind === 'req' && !i.mild && hints(i.token).length) && (i.mild || i.later || !/^(#|gone)/.test(i.token) && ['req', 'enroll', 'work'].includes(i.kind)); // a label that may be about a requirement for the degree is asked about until somebody has answered
  return { kept, told, notes, issues: issues.filter((i) => { if (!mild(i)) return true; const k = `${i.kind} ${i.token}${/^gone before/.test(i.token) ? ' ' + new Date(now).getUTCFullYear() + (new Date(now).getUTCMonth() < 7 ? 'a' : 'b') : ''}`; mem.seen[k] ??= new Date(now).toISOString(); const old_ = now - Date.parse(mem.seen[k]) >= 30 * 864e5; return i.later ? old_ : !old_; }) };
}
/** Kinds of exam we do not know: [{token, text}]. Students see the catalog's own words for them (oddKind in site/js/lib/schedule.js). Said as long as it lasts, like unknown grading. */
export function oddExams(exams) {
  const by = new Map(); for (const e of exams) { const k = clean(e.kind), d = clean(e.desc); if (kindOf({ k, d }) === null) by.set(d || k, [...(by.get(d || k) ?? []), e]); }
  return [...by].map(([w, l]) => ({ token: w, text: `kind of exam "${w}" on ${l.length} class${l.length === 1 ? '' : 'es'}, for example CRN ${l[0].crn}` }));
}
