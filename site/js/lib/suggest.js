// Automatic builders. Pure functions, no DOM. buildSchedules() picks sections for one posted term; suggestPlan() fills future terms.
import { DAYS_LONG, time, termLabel, chance, seasonOf } from './format.js';
import { termsOf, picksOf } from './store.js';
import { honorsStatus } from './honors.js';
import { isBlackLetter } from './blackletter.js';
import { examIssues, freeDays } from './schedule.js';
import { evalFor, evalForProfCourse } from './evals.js';
import { profId, likelyTeacher } from './profhist.js';
import { audit } from './requirements.js';
import { chanceIn, unitsOf, totalUnits, sections, makeEntry, titleOf } from './planops.js';

// Times are minutes after midnight, `longest` is minutes from first class to last. null means no limit.
// prefer / avoid: professor ids. black / small: target counts for the term, null means ignore.
export const DEFAULTS = { min: 12, max: 16, off: [], early: null, late: null, longest: null, exams: null, spread: true, black: 1, small: null, exp: false, pr: false, ccc: false, noPerm: false, prefer: [], avoid: [], fill: true };
const FLAGS = { exp: 'experiential', pr: 'professional responsibility', ccc: 'cross-cultural competency' };
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
const list = (a) => (a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ', and ' + a.at(-1));
const n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
const hours = (m) => n(+(m / 60).toFixed(1), 'hour');
const hasExam = (o) => !!o.ex || /^Exam (Required|and)/.test(o.ev ?? '');
const last = (name) => name.replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, '').split(' ').at(-1);
export const who = (o) => (o.prof.length ? list(o.prof.map(last)) : `section ${o.sec}`);
const overlap = (a, b) => { for (const x of a.m ?? []) for (const y of b.m ?? []) if (x[0] === y[0] && x[1] < y[2] && y[1] < x[2]) return [x[0], Math.max(x[1], y[1]), Math.min(x[2], y[2])]; return null; };
const when = (c) => `${DAYS_LONG[c[0]]}, ${time(c[1])} to ${time(c[2])}`;
const sideWork = /reading group|directed research|supervised|fieldwork|workshop|independent|externship/i;

// Why one section breaks the student's limits on its own. key names the constraint.
export function sectionBlocks(o, c) {
  const out = [], m = o.m ?? [], off = [...new Set(m.map((x) => x[0]).filter((d) => c.off.includes(d)))];
  if (off.length) out.push({ key: 'off', days: off, text: `meets on ${list(off.map((d) => DAYS_LONG[d]))}` });
  if (c.early != null) { const s = Math.min(...m.map((x) => x[1])); if (s < c.early) out.push({ key: 'early', text: `starts at ${time(s)}` }); }
  if (c.late != null) { const e = Math.max(...m.map((x) => x[2])); if (e > c.late) out.push({ key: 'late', text: `ends at ${time(e)}` }); }
  if (c.noPerm && (o.en === 'permission' || o.en === 'clinic')) out.push({ key: 'noPerm', text: o.en === 'clinic' ? 'needs a clinic application' : 'needs permission' });
  if (o.u > c.max) out.push({ key: 'max', text: `is ${o.u} units` });
  return out;
}
const evaluation = (o, D) => {
  const own = evalFor(o); if (own?.rating != null) return own;
  for (const p of o.prof) { const e = evalForProfCourse(profId(p, D), o.g); if (e?.rating != null) return e; }
  return null;
};

function describe(o, role, c, state, D) { // one candidate section, with everything the search needs precomputed
  const ids = o.prof.map((p) => profId(p, D)), ev = evaluation(o, D), g = D.group.get(o.g);
  const pref = ids.some((x) => c.prefer.includes(x)), avoid = ids.some((x) => c.avoid.includes(x));
  let s = { must: 0, want: 30, maybe: 8, fill: -4 }[role];
  if (ev) s += Math.max(-10, Math.min(10, (ev.rating - 3.9) * 9)) - ((ev.work ?? 3) - 3) * 1.5;
  if (pref) s += 12; if (avoid) s -= 30;
  const again = Math.max(g?.fc?.fall ?? 0, g?.fc?.spring ?? 0), rare = again < 0.35;
  if (rare && (role === 'want' || role === 'maybe')) s += 4;
  return { o, role, s, ev, pref, avoid, rare, black: isBlackLetter(g ?? { id: o.g, title: o.title, off: [o] }, state).v, small: honorsStatus(o).k === 'maybe', exam: hasExam(o) ? 1 : 0,
    flags: (o.req.includes('exp') ? 1 : 0) | (o.req.includes('pr') && o.u >= 2 ? 2 : 0) | (o.req.includes('ccc') ? 4 : 0), days: (o.m ?? []).reduce((b, x) => b | (1 << x[0]), 0), hi: o.u2 ?? o.u };
}
const bits = (x) => { let k = 0; while (x) { k += x & 1; x >>= 1; } return k; };

function problem({ D, term, state, must, want, c }) {
  const by = new Map(); for (const o of D.byTerm.get(term) ?? []) by.has(o.g) ? by.get(o.g).push(o) : by.set(o.g, [o]);
  const roles = new Map(); for (const g of want) roles.set(g, 'want'); for (const g of must) roles.set(g, 'must');
  for (const [g, v] of Object.entries(state.interest ?? {})) if (v === 'maybe' && !roles.has(g)) roles.set(g, 'maybe');
  const groups = [];
  for (const [g, role] of roles) {
    const all = (by.get(g) ?? []).map((o) => describe(o, role, c, state, D)), ok = all.filter((x) => !sectionBlocks(x.o, c).length);
    groups.push({ g, role, all, ok, title: D.group.get(g)?.title ?? g });
  }
  if (c.fill) {
    const used = new Set(Object.values(state.plan ?? {}).flat().map((e) => e.g)); // taken or planned in some term
    const pool = [];
    for (const [g, os] of by) {
      if (roles.has(g) || used.has(g) || state.interest?.[g] === 'no') continue;
      const all = os.map((o) => describe(o, 'fill', c, state, D));
      const ok = all.filter(({ o, avoid }) => !avoid && (o.en === 'open' || o.en === 'limited') && o.m?.length && o.u >= 2 && !o.req.includes('first') && !o.req.includes('rg') && !sideWork.test(o.title) && !sectionBlocks(o, c).length);
      if (ok.length) pool.push({ g, role: 'fill', all, ok, title: os[0].title, q: Math.max(...ok.map((x) => x.s)) + Math.min(D.group.get(g).offered.length, 8) * 0.3 });
    }
    pool.sort((a, b) => b.q - a.q);
    const chosen = new Set(), take = (k, f) => { for (const x of pool.filter(f).slice(0, k)) chosen.add(x); };
    take(5, () => true); take(4, (x) => !x.ok[0].black);
    if (c.black) take(6, (x) => x.ok[0].black);
    if (c.small || c.black != null) take(c.small ? 8 : 3, (x) => x.ok[0].small && !x.ok[0].black);
    ['exp', 'pr', 'ccc'].forEach((k, i) => c[k] && take(6, (x) => x.ok.some((y) => y.flags & (1 << i))));
    groups.push(...pool.filter((x) => chosen.has(x)));
  }
  const rank = { must: 0, want: 1, maybe: 2, fill: 3 };
  return groups.sort((a, b) => rank[a.role] - rank[b.role]);
}

// Beam search over courses. States are kept in separate buckets by units so that light and full schedules both survive.
function search(groups, c, width) {
  const cand = []; for (const g of groups) { g.idx = g.ok.map((x) => cand.push(x) - 1); }
  const N = cand.length, clash = new Uint8Array(N * N), pile = new Float32Array(N * N);
  for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) {
    const a = cand[i].o, b = cand[j].o; if (overlap(a, b)) { clash[i * N + j] = clash[j * N + i] = 1; continue; }
    if (a.ex && b.ex) for (const x of examIssues([a, b])) pile[i * N + j] = pile[j * N + i] = x.k === 'overlap' ? 14 : c.spread ? (x.k === 'sameday' ? 9 : 4) : 0;
  }
  const need = (c.exp ? 1 : 0) | (c.pr ? 2 : 0) | (c.ccc ? 4 : 0);
  const long = (sel, k) => { const lo = {}, hi = {}; for (const i of [...sel, k]) for (const [d, a, b] of cand[i].o.m ?? []) { lo[d] = Math.min(lo[d] ?? a, a); hi[d] = Math.max(hi[d] ?? b, b); if (hi[d] - lo[d] > c.longest) return true; } return false; };
  const finish = (s) => {
    let v = s.s - bits(s.days) * 1.2 - Math.abs(Math.max(s.lo, Math.min(s.hi, 14)) - 14) * 0.6 + bits(s.flags & need) * 6;
    if (c.black != null) v += c.black ? Math.min(s.nb, c.black) * 10 - Math.max(0, s.nb - c.black) * 7 : -s.nb * 10;
    if (c.small) v += Math.min(s.ns, c.small) * 10;
    s.v = v; return s;
  };
  let beam = [finish({ sel: [], lo: 0, hi: 0, s: 0, nb: 0, ns: 0, ex: 0, flags: 0, days: 0 })]; const done = [], musts = groups.filter((g) => g.role === 'must').length;
  const complete = (s) => { if (s.sel.length >= Math.max(1, musts) && s.hi >= c.min && (s.flags & need) === need) done.push(s); };
  groups.forEach((g, at) => {
    const next = g.role === 'must' ? [] : beam.slice();
    for (const s of beam) for (const k of g.idx) {
      const x = cand[k]; if (s.lo + x.o.u > c.max) continue;
      if (c.exams != null && s.ex + x.exam > c.exams) continue;
      let bad = false, p = 0; for (const i of s.sel) { if (clash[k * N + i]) { bad = true; break; } p += pile[k * N + i]; }
      if (bad || (c.longest && long(s.sel, k))) continue;
      const t = finish({ sel: [...s.sel, k], lo: s.lo + x.o.u, hi: s.hi + x.hi, s: s.s + x.s - p, nb: s.nb + x.black, ns: s.ns + x.small, ex: s.ex + x.exam, flags: s.flags | x.flags, days: s.days | x.days });
      next.push(t); if (at >= musts - 1) complete(t);
    }
    next.sort((a, b) => b.v - a.v); const seen = new Int32Array(64);
    beam = next.filter((s) => seen[Math.min(63, Math.floor(s.lo))]++ < width);
  });
  return { cand, done: done.sort((a, b) => b.v - a.v), beam };
}

const same = (a, b) => { // 0 to 1: how alike two schedules look to a student
  const B = new Map(b.map((x) => [x.o.g, x.o.id])); let k = 0;
  for (const x of a) if (B.has(x.o.g)) k += B.get(x.o.g) === x.o.id ? 1 : 0.6;
  return k / (a.length + b.length - Math.min(k, a.length, b.length));
};
function pickDistinct(done, cand, max = 6) {
  const pool = done.slice(0, 500).map((s) => ({ s, l: s.sel.map((i) => cand[i]) })), out = [];
  while (out.length < max && pool.length) {
    let best = -1, bv = -Infinity;
    pool.forEach((x, i) => { const sim = out.reduce((m, y) => Math.max(m, same(x.l, y.l)), 0), v = x.s.v - 45 * sim * sim; if (sim < 0.86 && v > bv) { bv = v; best = i; } });
    if (best < 0) break; const [x] = pool.splice(best, 1);
    if (out.length >= 3 && x.s.v < out[0].s.v - 45) continue;
    out.push(x);
  }
  return out;
}

const rating = (x) => x.ev.rating.toFixed(1);
// Why this section and not the others offered the same term.
function explainSection(x, group, l, c) {
  const others = group.all.filter((y) => y.o.id !== x.o.id); if (!others.length) return null;
  const rest = l.filter((y) => y !== x), bits_ = [], also = [];
  for (const y of others.slice(0, 3)) {
    const b = sectionBlocks(y.o, c), hit = rest.find((z) => overlap(z.o, y.o)), name = who(y.o) === who(x.o) ? `the ${y.o.sec} section` : who(y.o);
    if (b.length) bits_.push(`${name}'s section ${b[0].text}`);
    else if (hit) bits_.push(`${name}'s section overlaps ${hit.o.title}`);
    else if (x.pref && !y.pref) bits_.push(`you prefer ${who(x.o)}`);
    else if (y.avoid && !x.avoid) bits_.push(`you asked to avoid ${name}`);
    else if (x.ev && y.ev && x.ev.rating - y.ev.rating >= 0.1) bits_.push(`${who(x.o)} is rated ${rating(x)} and ${name} ${rating(y)} in the evaluations you loaded`);
    else if (examIssues([y.o, ...rest.map((z) => z.o)]).length > examIssues(l.map((z) => z.o)).length) bits_.push(`${name}'s exam falls close to another one`);
    else if (x.ev && y.ev && y.ev.rating - x.ev.rating >= 0.1) bits_.push(`${name} is rated higher (${rating(y)} against ${rating(x)}) and also fits, so compare the two`);
    else also.push(name);
  }
  if (also.length) bits_.push(also.length === 1 ? `${also[0]}'s section also fits, so choose by professor and time` : `the sections ${list(also.map((x) => 'with ' + x))} also fit, so choose by professor and time`);
  return `${x.o.title} with ${who(x.o)}: ${[...new Set(bits_)].join('; ')}.`;
}

function report({ s, l }, groups, c, D) {
  const os = l.map((x) => x.o), reasons = [], tradeoffs = [], role = (r) => l.filter((x) => x.role === r), all = (r) => groups.filter((g) => g.role === r);
  const got = [all('must').length && `${['', 'your must-have', 'both must-haves'][all('must').length] ?? `all ${all('must').length} must-haves`}`, all('want').length && (all('want').length === 1 ? (role('want').length ? 'the course you want' : '') : `${role('want').length} of the ${all('want').length} courses you want`)].filter(Boolean);
  if (got.length) reasons.push(`Includes ${list(got)}.`);
  for (const x of l) { const t = explainSection(x, groups.find((g) => g.g === x.o.g), l, c); if (t) reasons.push(t); }
  const free = freeDays(os); if (free.length) reasons.push(`No class on ${list(free.map((d) => DAYS_LONG[d])).replace(' and ', ' or ')}.`);
  if (c.black != null) (s.nb === c.black || (c.black && s.nb >= c.black) ? (s.nb > c.black ? tradeoffs : reasons) : tradeoffs).push(s.nb ? `${n(s.nb, 'black-letter course')} (our estimate): ${list(l.filter((x) => x.black).map((x) => x.o.title))}.${s.nb === c.black ? '' : ` Your target is ${c.black}.`}` : c.black ? `No black-letter course. Your target is ${c.black}.` : 'No black-letter courses, as you asked.');
  if (c.small || s.ns) (c.small && s.ns < c.small ? tradeoffs : reasons).push(`${n(s.ns, 'small course')} usually without an Honors cap${s.ns ? ': ' + list(l.filter((x) => x.small).map((x) => x.o.title)) : ''}.${c.small && s.ns < c.small ? ` Your target is ${c.small}.` : ' Confirm on YLS:Courses.'}`);
  ['exp', 'pr', 'ccc'].forEach((k, i) => { if (c[k]) reasons.push(`${cap1(FLAGS[k])}: ${list(l.filter((x) => x.flags & (1 << i)).map((x) => x.o.title))}.`); });
  if (c.exp && c.pr && l.filter((x) => x.flags & 3).length === 1) tradeoffs.push('One course carries both the experiential and the professional responsibility label, but it can count for only one of them.');
  const fill = role('fill'); if (fill.length) reasons.push(`Added to round out the term, though you have not marked ${fill.length === 1 ? 'it' : 'them'}: ${list(fill.map((x) => x.o.title))}.`);
  for (const x of l) if (x.rare && x.role !== 'fill') reasons.push(`${x.o.title} may not come back soon (our estimate), so this could be the term for it.`);
  for (const g of all('want')) if (!l.some((x) => x.o.g === g.g)) tradeoffs.push(whyOut(g, l, s, c));
  for (const e of examIssues(os)) tradeoffs.push(e.text);
  for (const x of l) {
    if (x.avoid) tradeoffs.push(`${x.o.title} is with ${who(x.o)}, whom you asked to avoid. No other section fits.`);
    if (x.o.en === 'permission') tradeoffs.push(`${x.o.title} needs permission, so keep a backup.`);
    if (x.o.en === 'clinic') tradeoffs.push(`${x.o.title} fills by application, so keep a backup.`);
    const pair = /^(.*?):? (Seminar|Fieldwork)$/i.exec(x.o.title);
    if (pair && x.o.en === 'clinic') { const mate = D.byTerm.get(x.o.t).find((y) => y.g !== x.o.g && y.title.startsWith(pair[1]) && /(Seminar|Fieldwork)$/i.test(y.title)); if (mate && !os.some((y) => y.g === mate.g)) tradeoffs.push(`${mate.title} is listed separately. Check whether you need both.`); }
  }
  return { crns: os.map((o) => o.crn), score: +s.v.toFixed(1), reasons, tradeoffs, units: { lo: s.lo, hi: s.hi }, exams: s.ex, days: bits(s.days), black: s.nb, small: s.ns, wants: role('want').length };
}
function whyOut(g, l, s, c) {
  const t = g.title;
  if (!g.all.length) return `${t} is not offered this term.`;
  if (!g.ok.length) { const b = sectionBlocks(g.all[0].o, c)[0]; return `Leaves out ${t}, which ${b.text}.`; }
  const free = g.ok.filter((x) => !l.some((y) => overlap(x.o, y.o)));
  if (!free.length) { const y = l.find((z) => overlap(g.ok[0].o, z.o)); return `Leaves out ${t}, which meets at the same time as ${y.o.title}.`; }
  if (free.every((x) => s.lo + x.o.u > c.max)) return `Leaves out ${t}, which would bring you to ${s.lo + free[0].o.u} units.`;
  if (c.exams != null && free.every((x) => s.ex + x.exam > c.exams)) return `Leaves out ${t}, which would go over your limit of ${n(c.exams, 'exam')}.`;
  return `Leaves out ${t}, to give you a different mix.`;
}
function headline(rs) { // a short, true label that sets each card apart
  const used = new Set(), uniq = (f, dir) => { const v = rs.map(f), m = dir < 0 ? Math.min(...v) : Math.max(...v); return v.filter((x) => x === m).length === 1 ? v.indexOf(m) : -1; };
  const give = (i, t) => { if (i >= 0 && !rs[i].label && !used.has(t)) { rs[i].label = t; used.add(t); } };
  if (rs[0]) give(0, 'Best match');
  give(uniq((r) => r.days, -1), 'Fewest class days'); give(uniq((r) => r.exams, -1), 'Fewest exams'); give(uniq((r) => r.units.lo, -1), 'Fewest units');
  give(uniq((r) => r.small, 1), 'Most small courses'); give(uniq((r) => r.black, 1), 'Most black letter'); give(uniq((r) => r.units.lo, 1), 'Most units');
  rs.forEach((r, i) => { r.label ??= `Option ${i + 1}`; });
}

// Exactly what stands in the way, with a one-step fix where there is one.
function diagnose(ctx, groups) {
  const { c, D, term } = ctx, out = [], musts = groups.filter((g) => g.role === 'must'), L = termLabel(term);
  const demote = (g) => ({ label: `Treat ${g.title} as a want`, demote: g.g }), relax = { off: 'Allow classes on those days', early: 'Remove the earliest start', late: 'Remove the latest end', noPerm: 'Allow permission and clinic courses', max: 'Raise the unit limit to 16' };
  const undo = (b) => (b.key === 'off' ? { label: `Allow classes on ${list(b.days.map((d) => DAYS_LONG[d]))}`, patch: { off: c.off.filter((d) => !b.days.includes(d)) } } : b.key === 'max' ? (c.max < 16 ? { label: relax.max, patch: { max: 16 } } : null) : { label: relax[b.key], patch: { [b.key]: b.key === 'noPerm' ? false : null } });
  for (const g of musts) {
    if (!g.all.length) { out.push({ text: `${g.title} is not offered in ${L}.`, fix: { label: `Leave out ${g.title}`, drop: g.g } }); continue; }
    if (g.ok.length) continue;
    const b = g.all.map((x) => sectionBlocks(x.o, c)[0]);
    out.push({ text: g.all.length === 1 ? `${g.title} ${b[0].text}, which your limits rule out.` : `No section of ${g.title} fits your limits: ${list(g.all.map((x, i) => `${who(x.o)}'s ${b[i].text}`))}.`, fix: undo(b[0]) });
  }
  const live = musts.filter((g) => g.ok.length);
  live.forEach((a, i) => live.slice(i + 1).forEach((b) => {
    let hit = null; for (const x of a.ok) for (const y of b.ok) { const z = overlap(x.o, y.o); if (!z) return; hit ??= z; }
    const cut = a.all.length > a.ok.length || b.all.length > b.ok.length;
    out.push({ text: `${a.title} and ${b.title} meet at the same time (${when(hit)}).${a.ok.length + b.ok.length > 2 ? ' Every pairing of their sections clashes.' : ''}${cut ? ' Another section exists, but your limits rule it out.' : ''}`, fix: demote(b) });
  }));
  const least = live.reduce((k, g) => k + Math.min(...g.ok.map((x) => x.o.u)), 0);
  if (least > c.max) out.push({ text: `Your must-haves add up to at least ${least} units, over your limit of ${c.max}.`, fix: c.max < 16 && least <= 16 ? { label: 'Raise the unit limit to 16', patch: { max: 16 } } : live.length ? demote(live.at(-1)) : null });
  const ex = live.reduce((k, g) => k + Math.min(...g.ok.map((x) => x.exam)), 0);
  if (c.exams != null && ex > c.exams) out.push({ text: `Your must-haves have ${n(ex, 'exam')}, over your limit of ${c.exams}.`, fix: { label: `Allow ${n(ex, 'exam')}`, patch: { exams: ex } } });
  if (c.min > c.max) out.push({ text: `The fewest units (${c.min}) is higher than the most (${c.max}).`, fix: { label: 'Use 12 to 16 units', patch: { min: 12, max: 16 } } });
  if (out.length) return out;
  // Nothing obvious: lift one limit at a time and report each that would be enough.
  const works = (patch, must = ctx.must, want = ctx.want) => { const c2 = { ...c, ...patch }; return search(problem({ ...ctx, must, want, c: c2 }), c2, 6).done.length > 0; };
  const tries = [
    c.longest && ['longest', null, `No schedule keeps every day within ${hours(c.longest)}.`, 'Remove the longest-day limit'],
    c.exams != null && ['exams', null, `No schedule stays within ${n(c.exams, 'exam')}.`, 'Remove the exam limit'],
    ...['exp', 'pr', 'ccc'].map((k) => c[k] && [k, false, `No ${FLAGS[k]} course fits with the rest.${k === 'pr' ? '' : ' Clinics are not added for you, so mark one you want.'}`, `Stop requiring ${FLAGS[k]}`]),
    c.off.length && ['off', [], `No schedule keeps ${list(c.off.map((d) => DAYS_LONG[d]))} free.`, 'Allow classes on any day'],
    c.early != null && ['early', null, `Too few courses start at ${time(c.early)} or later.`, 'Remove the earliest start'], c.late != null && ['late', null, `Too few courses end by ${time(c.late)}.`, 'Remove the latest end'],
    c.noPerm && ['noPerm', false, 'Skipping permission and clinic courses leaves too few.', 'Allow permission and clinic courses'],
    !c.fill && ['fill', true, `The courses you marked do not reach ${c.min} units together.`, 'Suggest courses to fill the gap'],
  ].filter(Boolean);
  for (const [k, v, text, label] of tries) if (works({ [k]: v })) out.push({ text, fix: { label, patch: { [k]: v } } });
  if (!out.length) for (const g of musts) if (musts.length > 1 && works({}, ctx.must.filter((x) => x !== g.g), [...ctx.want, g.g])) out.push({ text: `Your must-haves do not all fit together. They fit if ${g.title} is not required.`, fix: demote(g) });
  if (!out.length) out.push(!groups.length ? { text: `There is nothing to build from yet. Add a course you want in ${L}${c.fill ? '' : ', or let us suggest courses'}.` } : { text: `No combination reaches ${c.min} units within all of your limits. Loosen two or more of them.`, fix: { label: 'Clear every limit', patch: { ...DEFAULTS, black: c.black, prefer: c.prefer, avoid: c.avoid } } });
  return out;
}

/** Best distinct, clash-free schedules for a posted term. When there are none, the array is empty and `.blocked` says why: [{text, fix?: {label, patch?|drop?|demote?}}]. */
export function buildSchedules({ D, term = D.next, state = {}, must, want, constraints = {} }) {
  const interest = Object.entries(state.interest ?? {}), offered = new Set((D.byTerm.get(term) ?? []).map((o) => o.g));
  must ??= interest.filter(([g, v]) => v === 'must' && offered.has(g)).map(([g]) => g);
  want ??= interest.filter(([g, v]) => v === 'want' && offered.has(g)).map(([g]) => g);
  must = [...new Set(must)]; want = [...new Set(want)].filter((g) => !must.includes(g));
  const c = { ...DEFAULTS, ...constraints }, ctx = { D, term, state, must, want, c }, groups = problem(ctx);
  const { cand, done } = search(groups, c, 36), out = pickDistinct(done, cand).map((x) => report(x, groups, c, D));
  headline(out); out.blocked = out.length ? [] : diagnose(ctx, groups); return out;
}

// ---------------------------------------------------------------- the whole-school plan
export const PLAN_DEFAULTS = { min: 12, max: 16, black: 2, fill: true };
const yearOf = (t) => (seasonOf(t) === 'fall' ? +t.slice(0, 4) : +t.slice(0, 4) - 1);
const AFTER = { 'securities-regulation': 'business-organizations', 'corporate-taxation': 'federal-income-taxation', 'partnership-taxation': 'federal-income-taxation', 'international-taxation': 'federal-income-taxation' };
const WEAK = 0.25;

/** Fills open terms (never past ones, never touching entries already there). plan holds only the ADDITIONS.
 *  reasons: [{t, g, title, text, est}], est = the term is not posted yet, so the placement is our estimate. */
export function suggestPlan({ D, state, options = {} }) {
  const opt = { ...PLAN_DEFAULTS, ...options }, out = { plan: {}, reasons: [], unplaced: [], left: [], notes: [], problem: null };
  const span = termsOf(state), first = state.profile?.transfer ? null : state.profile?.start;
  if (!first && !span.length) { out.problem = 'Tell us when you started so that we know which terms to fill.'; return out; }
  const open = span.filter((t) => t >= D.next && t !== first);
  if (span.includes(first) && first >= D.next) out.notes.push(`${termLabel(first)} is left alone because the school assigns your first-term courses.`);
  const blank = span.filter((t) => t < D.next && t !== first && !(state.plan?.[t]?.length));
  if (blank.length) out.notes.push(`You have not entered your courses for ${list(blank.map(termLabel))}. Add them to your plan first, or this will suggest requirements you may have met.`);
  if (!open.length) { out.problem = 'There are no open terms left in your plan. Check your graduation term.'; return out; }
  const sim = { ...state, plan: structuredClone(state.plan ?? {}) }, at = (t) => (sim.plan[t] ??= []), title = (g) => D.group.get(g)?.title ?? g;
  const push = (t, e, text) => { at(t).push(e); (out.plan[t] ??= []).push(e); const est = !D.term.has(t); out.reasons.push({ t, g: e.g, title: titleOf(e, D), text, est }); };
  // A schedule already chosen for the next term is the student's own choice, so it goes into the plan first.
  if (open.includes(D.next) && !at(D.next).length) for (const crn of picksOf(D.next, undefined, state)) { const o = D.offering.get(`${D.next}-${crn}`); if (o) push(D.next, { g: o.g, crn }, 'Already in your schedule for this term.'); }
  const has = (g) => Object.values(sim.plan).some((l) => l?.some((e) => e.g === g)), units = (t) => totalUnits(at(t), t, D), bl = (g) => D.group.has(g) && isBlackLetter(D.group.get(g), state).v;
  const inTerm = (t) => at(t).filter((e) => bl(e.g)).length, inYear = (t) => Object.keys(sim.plan).filter((x) => x !== first && yearOf(x) === yearOf(t)).reduce((k, x) => k + inTerm(x), 0);
  const p = (g, t) => Math.min(chanceIn(g, t, D), D.term.has(t) ? 1 : 0.9), rarity = (g) => open.reduce((k, t) => k + p(g, t), 0);
  const fits = (g, t) => { // a listed term must have a section that does not clash with the rest
    if (!D.term.has(t)) return makeEntry(g, t, D);
    const here = at(t).map((e) => e.g && ((e.crn && D.offering.get(`${t}-${e.crn}`)) || sections(e.g, t, D)[0])).filter(Boolean);
    const ok = sections(g, t, D).filter((o) => !here.some((x) => overlap(o, x))).sort((a, b) => (evaluation(b, D)?.rating ?? 0) - (evaluation(a, D)?.rating ?? 0));
    return ok.length ? { g, crn: ok[0].crn } : null;
  };
  function place(g, why, { by = null, cap = opt.max, only = open, floor = WEAK, tag } = {}) {
    if (has(g)) return true; let best = null, clash = false, full = false;
    const base = AFTER[g] ?? (/^advanced-/.test(g) ? g.slice(9) : null), baseAt = base && Object.keys(sim.plan).filter((t) => at(t).some((e) => e.g === base)).sort()[0];
    only.forEach((t) => {
      const q = p(g, t), i = open.indexOf(t); if (q < floor || (baseAt && t <= baseAt)) return;
      const u = unitsOf({ g }, t, D).v; if (units(t) + u > cap) { full = true; return; }
      const e = fits(g, t); if (!e) { clash = true; return; }
      const v = q - i * (rarity(g) < 1 ? 0.06 : 0.02) - Math.max(0, units(t) + u - 14) * 0.05 - units(t) * 0.012 - (bl(g) ? (opt.black != null && inYear(t) >= opt.black ? 0.35 : 0) + inTerm(t) * 0.12 : 0) - (by && t > by ? 0.5 : 0);
      if (!best || v > best.v) best = { t, v, e, q };
    });
    if (!best) { out.lastWhy = clash ? 'it clashes with other courses in the only term where it is likely' : full ? 'the terms when it is likely are already full' : 'we do not expect it to be offered in the terms you have left'; return false; }
    const listed = D.term.has(best.t), likely = !listed && likelyTeacher(D.group.get(g), seasonOf(best.t), D);
    const odds = listed ? `It is listed for ${termLabel(best.t)}.` : `${chance(best.q)} to be offered that term${likely ? `, likely with ${likely.name}` : ''} (our estimate).`;
    const rare = !listed && rarity(g) < 1.2 || (listed && rarity(g) < 1.5) ? ' It is not offered often, so it goes in early.' : '';
    push(best.t, tag ? { ...best.e, tag } : best.e, `${why} ${odds}${rare}`); return true;
  }
  const marked = (v) => Object.entries(state.interest ?? {}).filter(([g, x]) => x === v && D.group.has(g) && !has(g)).map(([g]) => g).sort((a, b) => rarity(a) - rarity(b));
  const item = (id) => audit(sim, D).items.find((x) => x.id === id), short = (id) => item(id)?.status === 'short';

  for (const g of marked('must')) if (!place(g, 'You marked it as a must.')) out.unplaced.push({ g, title: title(g), text: `Not placed, because ${out.lastWhy}.` });

  // Requirements, using courses the student already likes whenever one fits.
  const like = { must: 3, want: 2, maybe: 1 };
  const pool = (f) => D.groups.filter((g) => { const o = g.off.at(-1); return f(o, g) && state.interest?.[g.id] !== 'no' && !has(g.id) && !o.req.includes('first') && ((o.en !== 'permission' && o.en !== 'clinic' && !sideWork.test(g.title)) || like[state.interest?.[g.id]]); })
    .map((g) => ({ g, s: (like[state.interest?.[g.id]] ?? 0) + Math.min(1, Math.max(...open.map((t) => p(g.id, t)))) * 2 + Math.min(g.off.length, 8) * 0.05 })).sort((a, b) => b.s - a.s);
  const need = (f, why, o) => { for (const { g } of pool(f).slice(0, 25)) if (place(g.id, why, { floor: 0.45, ...o })) return true; return false; };
  const early = open[Math.min(1, open.length - 1)], mid = open[Math.max(0, open.length - 2)], room = opt.max - 1;
  if (short('crim')) place('criminal-law-and-administration', 'Required for the degree, and useful early.', { by: early, cap: room });
  if (short('pr')) need((o) => o.req.includes('pr') && o.u >= 2, 'Meets the professional responsibility requirement.', { by: mid, cap: room, tag: 'pr' });
  for (let i = 0; i < 4 && short('exp'); i++) if (!need((o) => o.req.includes('exp'), 'Counts toward the 6 experiential units.', { by: mid, cap: room, tag: 'exp' })) break;
  if (short('ccc')) need((o) => o.req.includes('ccc'), 'Meets the second cross-cultural competency experience.', { by: mid, cap: room });

  // One paper has to be finished before the student registers for the next-to-last term.
  if (short('writingdeadline')) {
    const pen = state.profile.joint ? span[3] : span.at(-2), ok = open.filter((t) => t < pen && units(t) + 3 <= opt.max), t = ok.sort((a, b) => units(a) - units(b) || (a < b ? 1 : -1))[0] ?? open.find((x) => units(x) + 3 <= opt.max);
    if (t) push(t, { g: null, custom: 'Supervised Analytic Writing paper', kind: 'research', tag: 'saw', u: 3 }, t < pen ? `One writing requirement must be finished before you register for ${termLabel(pen)}. Find a supervisor, or move this onto a paper course you like.` : `The first writing requirement was due before ${termLabel(pen)}. Talk to the registrar about timing.`);
  }
  const paper = (id, u, tag, name, why) => {
    if (!short(id) || at_(tag)) return;
    const wr = (t) => at(t).some((e) => e.tag === 'saw' || e.tag === 'sp'), t = open.filter((x) => !wr(x) && units(x) + u <= opt.max).sort((a, b) => units(a) - units(b))[0];
    if (t) push(t, { g: null, custom: name, kind: 'research', tag, u }, why);
  };
  const at_ = (tag) => Object.values(sim.plan).some((l) => l?.some((e) => e.tag === tag));
  paper('saw', 3, 'saw', 'Supervised Analytic Writing paper', 'Meets the Supervised Analytic Writing requirement. You can move it onto a paper course.');
  paper('sp', 2, 'sp', 'Substantial Paper', 'Meets the Substantial Paper requirement. Many seminars allow one, so you can move it onto a course you like.');

  for (const g of marked('want')) if (!place(g, 'You marked it as a want.')) out.unplaced.push({ g, title: title(g), text: `Not placed, because ${out.lastWhy}.` });

  if (opt.fill) {
    if (opt.black) for (const y of [...new Set(open.map(yearOf))]) {
      const ts = open.filter((t) => yearOf(t) === y); let guard = 0;
      while (inYear(ts[0]) < opt.black && guard++ < opt.black) {
        const c = D.groups.filter((g) => bl(g.id) && !has(g.id) && state.interest?.[g.id] !== 'no' && !g.off.at(-1).req.includes('first') && !/^(criminal-law|torts|contracts|constitutional-law-i|procedure-i)/.test(g.id)).map((g) => ({ g, s: g.off.length + (like[state.interest?.[g.id]] ?? 0) * 4 })).sort((a, b) => b.s - a.s);
        if (!c.slice(0, 15).some(({ g }) => place(g.id, `A black-letter course (our label) to reach about ${opt.black} this year. You have not marked it, so swap it freely.`, { only: ts, cap: 14, floor: 0.5 }))) break;
      }
    }
    for (const g of marked('maybe')) if (open.some((t) => units(t) < opt.min)) place(g, 'You marked it as a maybe.', { only: open.filter((t) => units(t) < opt.min) });
    const rest = item('units'), missing = rest ? rest.need - rest.have - rest.planned : 0, extra = open.reduce((k, t) => k + Math.max(0, opt.min - units(t)), 0);
    let more = blank.length ? 0 : Math.max(0, missing - extra); // units past the minimum that the degree still needs
    for (const t of [...open].sort((a, b) => units(a) - units(b))) {
      const goal = Math.min(opt.max, Math.max(opt.min, units(t)) + Math.min(more, Math.max(0, Math.ceil(more / open.length)))); more -= Math.max(0, goal - Math.max(opt.min, units(t)));
      let gap = goal - units(t); while (gap > 0) { const u = Math.min(gap === 4 ? 2 : 3, gap) || gap; push(t, { g: null, custom: 'Open slot: a class you choose later', u }, `Holds ${n(u, 'unit')} so the term reaches ${goal}. Small classes, which usually have no Honors cap, work well here.`); gap -= u; }
    }
  }
  const order = new Map(open.map((t, i) => [t, i])); out.reasons.sort((a, b) => order.get(a.t) - order.get(b.t));
  const end = audit(sim, D); out.left = end.items.filter((x) => x.status === 'short' || x.status === 'over'); out.terms = open.map((t) => ({ t, units: units(t), listed: D.term.has(t), warnings: end.terms.find((x) => x.code === t)?.warnings ?? [] })); delete out.lastWhy;
  return out;
}
