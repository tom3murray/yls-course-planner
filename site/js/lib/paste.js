// Reads a pasted list of classes, or an unofficial transcript, and finds the classes in the catalog. Pure, and never leaves the browser.
// Only courses, sections and units come out. Grades are cut away before anything is looked up or shown.
import { termLabel } from './format.js';
import { norm, isShorthand } from './search.js';

const MAX = 60000, ORDER = { fall: '03', autumn: '03', spring: '01', winter: '01', summer: '02' };
const words = (s) => norm(s).split(' ').filter(Boolean), SMALL = new Set(['and', 'the', 'of', 'in', 'a', 'an', 'to', 'for', 'on', 'prof', 'professor', 'with', 'by', 'law', 'class', 'course', 'seminar', 'clinic', 'i', 'section', 'group', 'reading', 'rdggrp']);
const big = (s) => words(s).filter((w) => !SMALL.has(w));
// Lines of a transcript or a message that are about the student or the page, not about a class.
const NOISE = /^(name\b|student\b|net ?id|date\b|dob\b|birth|page \d|gpa\b|term (units|total|gpa|honors)|cum(ulative)?\b|total|earned|attempted|units?\b|credits?\b|course (no|num|title|history)|subj|title\b|grad(e|ing|uat(?!e seminar))|instructor|transcript|unofficial|yale (university|law school)|new haven|degree|program\b|major\b|juris doctor|j\.? ?d\.?\b|advis[eo]r|dean\b|good standing|academic (standing|year|record)|end of|beginning|issued|print|current|career|status|address\b|semester|key\b|legend|overall|institution|expected|admitted|matriculat|my (classes|courses|schedule)|(classes|courses)( i)?( took| taken)?:?$|notes?:|h ?=|[\w.+-]+@|https?:)/i;
const ELSEWHERE = /transfer(red)? (credit|work|units)|credit(s|ed)? from (another|other)/i;

const year = (y) => (y.length === 2 ? 2000 + +y : +y), SEASON = '(fall|autumn|spring|summer|winter)';
const FORMS = [
  // "Fall 2024", "Spring Term, 2025", "Fall '24", and by school year: "Spring 2024-2025"
  [new RegExp(`\\b${SEASON}\\b[\\s,]*(?:term|semester|sem)?[\\s,:-]*(?:of\\s+)?['’]?(20\\d\\d|\\d\\d)(?:\\s*[-–/]\\s*['’]?(20\\d\\d|\\d\\d))?(?![\\d.])(?:\\s*(?:term|semester)\\b)?`, 'i'), (m) => [m[1], m[3] && /^(sp|wi|su)/i.test(m[1]) ? year(m[2]) + 1 : year(m[2])]],
  [new RegExp(`\\b(20\\d\\d)(?:\\s*[-–/]\\s*['’]?(20\\d\\d|\\d\\d))?[\\s,:-]*${SEASON}\\b(?:\\s*(?:term|semester)\\b)?`, 'i'), (m) => [m[3], m[2] && /^(sp|wi|su)/i.test(m[3]) ? year(m[1]) + 1 : year(m[1])]],
  [/\b(FA|SP|SU|F|S)['’]?(\d\d)\b/, (m) => [{ F: 'fall', S: 'spring', U: 'summer' }[m[1] === 'SU' ? 'U' : m[1][0]], year(m[2])]],
  [/\b(20\d\d)0([123])\b/, (m) => [['spring', 'summer', 'fall'][m[2] - 1], +m[1]]],
];
const YEARS = [/\b(?:1L|first[- ]year)\b/i, /\b(?:2L|second[- ]year)\b/i, /\b(?:3L|third[- ]year)\b/i];

/** The term a line names: { term, rest } with the line without it, or null. ctx.fall is the autumn of the school year that was named last ("2L", "2025-2026"). */
function termIn(line, ctx) {
  for (const [re, read] of FORMS) { const m = re.exec(line); if (m) { const [s, y] = read(m); return { term: y + ORDER[s.toLowerCase()], rest: `${line.slice(0, m.index)} ${line.slice(m.index + m[0].length)}` }; } }
  const n = YEARS.findIndex((re) => re.test(line)); let rest = line, named = false;
  if (n >= 0 && ctx.first) { ctx.fall = ctx.first + n; rest = rest.replace(YEARS[n], ' '); named = true; }
  const range = /\b(20\d\d)\s*[-–/]\s*(20\d\d|\d\d)\b/.exec(rest); if (range && year(range[2]) === +range[1] + 1) { ctx.fall = +range[1]; rest = rest.replace(range[0], ' '); named = true; }
  const s = new RegExp(`^\\W*${SEASON}\\b(?:\\s*(?:term|semester))?(?=\\W*$|\\s*[:–-])`, 'i').exec(rest);
  if (s && ctx.fall) return { term: ctx.fall + (/^(fall|autumn)/i.test(s[1]) ? 0 : 1) + ORDER[s[1].toLowerCase()], rest: rest.slice(s[0].length) };
  return named ? { term: null, rest: rest.replace(/\b(year|academic)\b/gi, ' ') } : null;
}

const GRADE = '(HP|H|LP|P|CR|NC|INC|TC|IP|[A-DF][+-]?|S|U|W|Honors|High Pass|Low Pass|Pass|Credit|Fail|Graded|Ungraded|In Progress|WD|Failure|Withdrawn|Withdrew|Incomplete)', AFTER = '(?![\\w+.-])';
// These grades earn no units.
const NONE = [[/^(WD?|Withdrawn|Withdrew)$/i, 'Withdrawn'], [/^(F|Fail|Failure)$/i, 'Failed'], [/^NC$/i, 'No credit'], [/^(INC|Incomplete)$/i, 'Incomplete']];
/** Cuts the code, the units and the grade out of a line: { num, sec, crn, subj, u, text, none: why it earned no units }. */
function parts(line) {
  let grade; const out = {}, cut = (g) => { if (!/^(un)?graded$/i.test(g)) grade ??= g; }; let s = ` ${line.replace(/^\W*(?:LAWS?\s+|Law\t\s*)(?=[A-Z]|\d{1,3}\b)/, '').replace(/[\t|•·●▪*]+/g, '  ')} `.replace(/^\s*(?:[-–—]+|\d{1,2}[.)])\s+/, ' ').replace(/\bw\//gi, ' ');
  const code = /(?:^|[\s(])(?:([A-Z]{2,5})\s*[-:]?\s*)?(\d{5})(?:\s*[-./ ]\s*(\d{1,2}|[A-E])(?=\s))?(?=[\s):,])/.exec(s), other = !code && /(?:^|\s)([A-Z]{3,5})\s*(\d{3,4}[a-z]?)(?=[\s:,])/.exec(s);
  if (code) { out.subj = code[1]; out.num = code[2]; out.sec = code[3]; s = s.replace(code[0], '  '); } else if (other) { out.subj = other[1]; s = s.replace(other[0], '  '); }
  s = s.replace(/(\d)\.(0{1,3}|50{0,2})\s*\/\s*\d+(\.\d+)?/g, '$1.$2'); // "4.00 / 4.00"
  const units = /(?:^|[\s(,])(\d{1,2}(?:\.\d{1,3})|\d{1,2}(?=\s*(?:units?|credits?|cr|hrs?|hours?|u)\b))\s*(?:units?|credits?|cr\b|hrs?|hours?|u\b)?\)?/i;
  for (let m; (m = units.exec(s));) { if (out.u == null && +m[1] > 0 && +m[1] <= 16) out.u = +m[1]; s = s.replace(m[0], ' \u0001 '); } // \u0001 marks where the numbers stood: a grade is beside them
  s = s.replace(/\b(?:grade|mark)d?\s*[:=]\s*(\S+)/gi, (_, g) => { cut(g); return ' \u0001 '; }).replace(/(^|\s)\d\.\d+(?=\s)/g, ' \u0001 ');
  if (out.u == null) s = s.replace(/\s(\d{1,2})\s*$/, (m, n) => { if (+n > 0 && +n <= 12) { out.u = +n; return ' \u0001 '; } return m; });
  for (let was; was !== s;) { was = s; s = s.replace(new RegExp(`(\\u0001[\\s,(\\[]*)${GRADE}${AFTER}(?!\\s+\\d{1,2}:)[\\])]?`, 'i'), (_, a, g) => (cut(g), a)).replace(new RegExp(`([\\s,(:–-])${GRADE}${AFTER}[\\])]?(?=\\s*\\u0001)`), (_, a, g) => (cut(g), a)).replace(new RegExp(`[\\s,(\\[:–-]+${GRADE}[\\])]?[\\s\\u0001]*$`), (m, g, at, all) => (/^\s+[WF]\s*$/.test(m) && /\b(M|Tu?|W|Th|Sec|Section)\.?$/.test(all.slice(0, at)) ? m : (cut(g), ' '))) /* a day of the week, or a section */; }
  s = s.replace(/(^|\s)(HP|H|LP|P|CR|[A-D][+-])(?=[\s)])/g, ' ').replace(/\s\d{1,2}\s*$/, (m) => { if (+m > 0 && +m <= 12 && out.u == null) { out.u = +m; return ' '; } return m; });
  if (/^(CR|Credit)$/i.test(grade ?? (/\d\.\d+\s+CR\b/.test(line) ? 'CR' : ''))) out.cf = true; // "4.00 CR" with no grade behind it is the grade
  out.none = NONE.find(([re]) => re.test(grade ?? ''))?.[1];
  out.text = s.replace(/\u0001/g, ' ').replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,:;()–—-]+|[\s,:;(–—-]+$/g, '').replace(/\s\((?=\s)/g, '').trim(); if (!out.text && !out.num && /^\W*IP\W*$/.test(line)) out.text = 'IP'; return out; // Intellectual Property, not In Progress
}

// "Wrtg" for Writing, "Analys" for Analysis: the same first letter, and the rest in order.
const short = (a, b) => { if (b.startsWith(a) || a.startsWith(b)) return Math.min(a.length, b.length) > 2 || a === b; if (a.length < 3 || a[0] !== b[0]) return false; let i = 0; for (const c of b) if (c === a[i]) i++; return i === a.length; };

/** text -> { found: [{ term, g, crn?, u?, title, said? }], left: [{ text, why }], outside: transfer credit was named }.
 *  start: the fall of the first year of law school, for lists that say "2L".
 *  first: the term whose courses the school assigned, if any.
 *  term: where classes without a term belong. terms: the student's finished terms. said: what the text called it, when the match needs a look. */
export function readPaste(text, { D, search, term, terms, start = terms[0], first }) {
  const found = [], left = [], ctx = { first: start ? +start.slice(0, 4) - (start.endsWith('01') ? 1 : 0) : null, fall: null }; let cur = null, now = null, lost = null, transfer = false, outside = false;
  let raw = String(text ?? '').slice(0, MAX).replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
  raw = raw.split('\n').flatMap((l) => ((l.match(/\bLAW\s*\d{5}\b/g) ?? []).length > 1 ? l.replace(new RegExp(`(?=\\bLAW\\s*\\d{5}\\b)|(?=\\b${SEASON}\\s+(?:term\\s+)?20\\d\\d\\b)`, 'gi'), '\n').split('\n') : [l])).join('\n'); // some PDFs come out as one long line
  const lines = []; let hold = ''; // a table can come out one cell to a line: a code waits for its title
  for (const l of raw.split('\n').map((x) => x.trim()).filter(Boolean)) { if (/^(?:[A-Z]{2,5}\s*)?(?:\d{5}(?:[\s-]+\w{1,2})?)?$/.test(l) && !/^(?:HP|LP|CR|NC|TC|IP)$/.test(l) && !/^20\d\d0[123]$/.test(l) && (/\d{5}/.test(l) || /^LAW$/.test(l))) { hold = `${hold} ${l}`.trim(); continue; } lines.push(hold ? `${hold}  ${l}` : l); hold = ''; }
  const coded = lines.filter((l) => /\b\d{5}\b/.test(l) && /[a-z]{3}/i.test(l)).length > 1; // a transcript: a line without a code is not a class
  const inTerm = (t) => D.byTerm.get(t) ?? [], memo = (fn) => { const m = new Map(); return (k) => { if (!m.has(k)) m.set(k, fn(k)); return m.get(k); }; };
  const names = memo((t) => new Set(inTerm(t).flatMap((o) => o.prof.flatMap(words)))), bare = memo((o) => [big(o.title.replace(/:? (Group|Section) \w+$/, '')), o.prof.flatMap(words)]);

  const near = (o, q) => { // how much of what was said, and of the title, the other explains
    const [t, p] = bare(o), hit = t.filter((w) => q.some((x) => short(x, w))).length, said = q.filter((x) => t.some((w) => short(x, w)) || p.includes(x)).length;
    return { title: t.length ? hit / t.length : 0, said: q.length ? said / q.length : 0, hit };
  };
  const seen = new Map(), look = (t, text) => { const k = `${t} ${text}`; if (!seen.has(k)) seen.set(k, find(t, text)); return seen.get(k); };
  function find(t, text) { // the class of term t these words mean, or null
    const q = big(text); if (!q.length || q.length > 14) return null; // nothing to go by, or a sentence
    const people = names(t), subject = q.filter((w) => !people.has(w));
    const hits = (search.offerings(t, text) ?? []).filter((o) => D.group.has(o.g)), top = hits.find((o) => o.req.includes('first') === (t === first)) ?? hits[0]; // "Torts" in the first term is the assigned one
    if (top) { const n = near(top, q); const nick = subject.length > 0 && isShorthand(words(text).filter((w) => !people.has(w) && !/^(prof|professor|with)$/.test(w)).join(' ')); if (n.title >= 0.25 || nick) { const sure = n.title >= 0.6 && n.said >= 0.75; if (sure || q.length < 5) return { o: top, sure, nick }; } }
    const best = inTerm(t).filter((o) => D.group.has(o.g)).map((o) => ({ o, ...near(o, q) })).filter((x) => (x.hit > 1 || (x.title === 1 && x.said === 1)) && x.said >= 0.75 && x.title >= 0.5).sort((a, b) => b.title + b.said - a.title - a.said)[0];
    return best ? { o: best.o, sure: true } : null;
  }
  function exact(t, p) { // the class with this code. Reading groups share one, and the title decides
    const l = p.num ? inTerm(t).filter((o) => D.group.has(o.g) && (o.crn === p.num || o.num === p.num)) : [], q = big(p.text), score = (o) => { const n = near(o, q); return (o.crn === p.num ? 9 : 0) + n.title + n.said + (p.sec && (o.sec === p.sec || o.sec === p.sec.padStart(2, '0')) ? 0.5 : 0); };
    l.sort((a, b) => score(b) - score(a)); const [o, next] = l; return o ? { o, sure: !next || next.g === o.g || score(o) > score(next) } : null;
  }
  function match(t, p) {
    const by = exact(t, p), q = big(p.text); if (by && (!q.length || near(by.o, q).hit)) return { ...by, whole: p.text };
    let x = look(t, p.text); if (x) return { ...x, whole: p.text };
    const cut = p.text.split(/\s+(?:[-–—(]|by|with|prof\.?|professor)\s*|[,(:]\s*/i).filter(Boolean)[0]; // "Evidence (Smith)", when that professor is not in the catalog
    if (cut && cut !== p.text && (x = look(t, cut))) return { ...x, sure: x.sure && near(x.o, big(cut)).title >= 0.6, whole: p.text };
    const w = p.text.split(' '); for (let n = w.length - 1; n >= Math.max(1, w.length - 3); n--) { x = look(t, w.slice(0, n).join(' ')); if (x?.sure || x?.nick) return { ...x, sure: x.sure && !x.nick, whole: p.text }; }
    return by ? { o: by.o, sure: false, whole: p.text } : null;
  }
  function section(t, { o, whole }, p) { // the one class, when the code or the professor says which
    const secs = inTerm(t).filter((x) => x.g === o.g); if (secs.length === 1) return secs[0].crn;
    const by = secs.filter((x) => x.crn === p.num || (p.sec && x.num === p.num && (x.sec === p.sec || x.sec === p.sec.padStart(2, '0')))); if (by.length === 1) return by[0].crn;
    const said = new Set(words(whole)), l = secs.filter((x) => x.prof.some((n) => said.has(words(n).at(-1)))); return l.length === 1 ? l[0].crn : null;
  }
  const miss = (text, why) => { const s = text.slice(0, 90); if (s && !left.some((x) => x.text === s)) left.push({ text: s, why }); };
  const can = (t) => terms.includes(t);
  function put(p, t) { // one class: true when it was found
    now = lost = null; if (p.none) { miss(p.text, p.none); return true; }
    let m = null, at = t; if (t) { if (!can(t)) return false; m = match(t, p); }
    else { at = term; m = match(term, p); if (!m?.sure) { const l = terms.filter((x) => x !== term).map((x) => [x, match(x, p)]).filter(([, x]) => x?.sure); if (l.length === 1) [at, m] = l[0]; else if (l.length && !m) { miss(p.text, `Ran in ${l.map(([x]) => termLabel(x)).join(' and ')}. Say which`); return true; } } }
    if (!m) return false; const { g } = m.o, crn = section(at, m, p), was = found.find((x) => x.term === at && x.g === g);
    if (was) { now = was; was.crn ??= crn; was.u ??= p.u; return true; }
    found.push(now = { term: at, g, title: D.group.get(g).title, ...(crn && { crn }), ...(p.u && { u: p.u }), ...(p.cf && { cf: true }), ...(!m.sure && { said: p.text.slice(0, 90) }) }); return true;
  }
  const why = (t, p) => (p.subj && p.subj !== 'LAW' && p.subj !== 'LAWS' ? 'Not a Law School class' : !t ? 'Not in the catalog' : t.endsWith('02') ? 'Summer' : t === D.next ? `${termLabel(t)} goes on your schedule` : t > D.next ? 'A later term' : can(t) ? `Not listed in ${termLabel(t)}` : D.term.has(t) ? `${termLabel(t)} is outside your dates` : 'Before our records');

  let read = 0; // what was read before the last heading
  for (let line of lines.slice(0, 400)) { if (left.length > (found.length ? 80 : 20)) break; // this is not a list of classes
    const named = termIn(line, ctx); if (named) { cur = named.term ?? (cur && (read === found.length + left.length || +cur.slice(0, 4) - cur.endsWith('01') === ctx.fall) ? cur : null); read = found.length + left.length; transfer = false; /* a year beside a semester says it again, another year after its classes ends it */ line = named.rest; if (!/[a-z]{3}/i.test(line)) continue; }
    if (ELSEWHERE.test(line)) { transfer = outside = true; continue; } if (transfer) continue;
    if (NOISE.test(line.replace(/^\W+/, ''))) continue;
    const p = parts(line); if (!/[a-z]{2}/i.test(p.text)) { // the units or the grade of the line before
      const last = found.at(-1); if (p.none && now) { found.splice(found.indexOf(now), 1); miss(now.title, p.none); now = null; } else if (last && p.u && last.u == null && !p.num) last.u = p.u; else if (p.u && lost) { miss(lost, why(cur, p)); now = lost = null; }
      continue; }
    if (coded && !p.num && !p.subj) { const m = cur && can(cur) && match(cur, p); if (!m?.sure || m.o.title.length > p.text.length + 20) { if (p.u) miss(p.text, p.none ?? why(cur, p)); else lost = p.text; continue; } }
    if (p.subj && p.subj !== 'LAW' && p.subj !== 'LAWS' && !p.num) { miss(p.text, why(cur, p)); continue; }
    const last = found.at(-1), who = !p.num && last && last.term === (cur ?? last.term) && !last.crn && inTerm(last.term).filter((o) => o.g === last.g && o.prof.some((n) => big(p.text).includes(words(n).at(-1)))); // a professor on a line of their own
    if (who?.length === 1 && big(p.text).length < 4) { last.crn = who[0].crn; continue; }
    const split = p.num ? [] : line.split(/\s*[;,+]\s*|\s+\/\s+/).map(parts).filter((x) => /[a-z]{2}/i.test(x.text));
    if (split.length > 1) { // "Evidence, Admin, Fed Courts" is three classes, "Evidence, Carter" and "Animals, Food, and the Environment" are one
      const t = cur ?? term, whole = can(t) && look(t, p.text), got = split.map((x) => (can(t) ? look(t, x.text) ?? match(t, x) : null));
      const sum = whole && near(whole.o, big(p.text)), one = sum && sum.title === 1 && sum.said === 1, kinds = new Set(got.filter(Boolean).map((x) => x.o.g)).size;
      if (!one && (kinds > 1 || (!whole && split.length > 2))) { let prev = -1; split.forEach((x, i) => { if (got[i]) { put(x, cur); prev = i; } else if (prev === i - 1 && i && inTerm(t).some((o) => o.g === got[prev].o.g && o.prof.some((n) => words(x.text).includes(words(n).at(-1))))) put({ ...split[prev], text: `${split[prev].text} ${x.text}` }, cur); else if (!put(x, cur)) miss(x.text, why(cur, x)); }); continue; }
    }
    if (!put(p, cur)) miss(p.text, why(cur, p));
  }
  const rank = (x) => x.term; found.sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0)); return { found, left, outside };
}
