// Is each degree rule still on Yale's own pages? For every rule the site counts with we keep the sentence that states it. While its numbers, its years and the students it
// speaks of are the same, the rule was checked today, however it is worded. When they differ, the site says so beside the rule, and the owner gets both sentences. Nothing changes by itself.
import { readFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
const REG = 'https://law.yale.edu/about-yale-law-school/offices-services/registrar/';
export const PAGES = {
  bulletin: { name: 'the Bulletin', see: 'https://catalog.yale.edu/law/academic-requirements-options/', urls: ['https://catalog.yale.edu/law/academic-requirements-options/', 'https://bulletin.yale.edu/bulletins/law/academic-requirements-and-options'] },
  grades: { name: 'the registrar’s page on grades', see: REG + 'grades-yale-law-school' },
  registration: { name: 'the registrar’s page on registration', see: REG + 'course-registration' },
};
const U = '(?:units?|credit hours?|credits?)', WORDS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' '), TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const TEN = `(${TENS.join('|')})(?:[- ](${WORDS.slice(1, 10).join('|')}))?`, N = `(?:\\d+|${TEN.replace(/\((?!\?)/g, '(?:')}|${WORDS.slice(1).join('|')})`;
// The numbers stand in data/degree-rules.json, so a rule is changed in one place. In the words below {units} is any number, so that a changed one is found and shown, and {=units} is the one of the newest class.
const at = (f) => JSON.parse(readFileSync(f, 'utf8')), published = () => ({ numbers: Object.fromEntries(Object.entries(at(new URL('../site/data/core.json', import.meta.url)).degree.numbers).map(([k, l]) => [k, { is: l.map(([, is]) => ({ is })) }])) });
const FILE = (() => { try { const f = at(process.env.DEGREE_FILE ?? new URL('../data/degree-rules.json', import.meta.url)); if (f.numbers) return f; } catch {} return published(); })(), newest = (k, f = FILE) => f.numbers[k]?.is.at(-1).is;
const KEY = /\{=?([a-zA-Z]\w*)\}/g, filled = (s) => s.replace(KEY, (m, k) => newest(k) ?? m), searched = (s) => s.replace(KEY, (m, k) => (m[1] === '=' ? newest(k) : N)), spelled = (n) => `\\b(?:${n}|${n < 20 ? WORDS[n] : TENS[Math.floor(n / 10) - 2] + (n % 10 ? `[- ]${WORDS[n % 10]}` : '')})\\b`, exact = (re, file) => re.replace(KEY, (m, k) => `(?:${file.numbers[k].is.map((x) => spelled(x.is)).join('|')})`), drop = (name) => `It has no number. If new classes no longer need it, add "${name}" to "dropped" in data/degree-rules.json, as its first lines explain.`, ask = 'It has no number to change. If the rule itself changed, ask Claude Code (or a developer) to change it on the website.';
/** id: [page, what it says in our words, the words on the page, the names of its numbers, what to do when it changed and has no number]. */
export const RULES = Object.fromEntries(Object.entries({
  total: ['bulletin', '{units} units to graduate', `total of {units} units of satisfactory|(?:not|no) fewer than {units} credit hours|minimum of {units} credit hours over|\\b{=units} (?:units|credit hours)(?! required)`],
  after: ['bulletin', '{afterFirst} units after the first term', `after the first term, satisfactorily complete at least {afterFirst} ${U}|at least {=afterFirst} ${U}(?! of graded)`],
  sched: ['bulletin', '{classroom} units in scheduled classes', `at least {classroom} of these (?:units|credit hours)`],
  term: ['bulletin', '{min} to {max} units a term', `(?:fewer|less) than {min} and no more than {max} units|in {min} to {max} (?:units|credit hours)|{=min} to {=max} (?:units|credit hours)`],
  graded: ['bulletin', '{graded} graded units after the first term', `at least {graded} units of graded work`],
  second: ['bulletin', '{graded2} graded units in the second term', `at least {graded2} graded units must be taken in the second term`],
  first: ['bulletin', 'the five classes of the first term, {first} units', `five required courses in the first term \\({first} credit hours`],
  exp: ['bulletin', '{exp} experiential units', `experiential courses? totaling at least {exp} credit hours`],
  pr: ['bulletin', 'a course in legal ethics or professional responsibility', `legal ethics (?:or|and) professional responsibility`, drop('professionalResponsibility')],
  ccc: ['bulletin', 'two experiences in cross-cultural competency', `at least two educational experiences devoted to concerns about bias, cross-cultural competency`, drop('crossCultural')],
  paper: ['bulletin', 'one of two writing requirements before the penultimate term', `penultimate term unless they have completed one of the two writing requirements`, ask],
  super: ['bulletin', '{research} units of supervised research and reading', `maximum of {research} of the {units} units`],
  groups: ['bulletin', '{groups} units of reading groups', `no more than {groups} of these {research} units`],
  outside: ['bulletin', '{outside} units from outside the Law School', `at most {outside} units of credit for such courses`],
  honors: ['grades', 'at most 40% Honors in classes of more than 15', `more than fifteen students are limited to ${N} percent Honors`, ask],
  small: ['grades', 'classes of 15 or fewer may be exempt', `fifteen or fewer students may be exempt`, ask],
}).map(([id, [page, what, re, todo]]) => [id, [page, filled(what), searched(re), [...new Set([...re.matchAll(KEY)].map((m) => m[1]))], todo, [...what.matchAll(KEY)].map((m) => m[1]), re]])); // the last two: the numbers that are the rule itself, and its words with the names of the numbers
/** A sentence worded anew is the same rule only while it still speaks of this. */
const ABOUT = { total: ['unit|credit'], after: ['after the first term'], sched: ['class|scheduled'], term: ['term'], graded: ['(?<!un)graded'], second: ['(?<!un)graded', 'second'], first: ['first term'], exp: ['experiential'], pr: ['ethics', 'professional responsibility'], ccc: ['cross-cultural'], paper: ['penultimate', 'writing'], super: ['supervised'], groups: ['reading group'], outside: ['outside|such courses'], honors: ['honors'], small: ['exempt'] };
const flat = (s) => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
// ---- what a sentence says, apart from its wording
const ORDER = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 }, SAYS = { min: /at least|(?:no|not) (?:fewer|less) than|minimum/, max: /at most|(?:no|not) more than|maximum|up to|limited to|not exceed/, unless: /unless|except/, off: /no longer|not (?:be )?(?:required|apply)|optional|waive|suspend|discontinu|encouraged/,
  enter: /matriculat|entering|who (?:enter|start|began|begin)|class(?:es)? of (?:19|20)\d\d/, later: /(?:or|and) (?:later|after|thereafter|beyond)|onwards?\b/, earlier: /(?:or|and) (?:earlier|before)|before (?:fall|spring|20\d\d)|prior to (?:fall|spring|20\d\d)/, transfer: /transfer student/, joint: /joint[- ]degree/, 'LL.M.': /ll\.m/, 'J.S.D.': /j\.s\.d/, 'M.S.L.': /m\.s\.l/, 'Ph.D.': /ph\.d/, '1L': /first-year/, '2L': /second-year/, '3L': /third-year/ };
/** The numbers, the years and the students a sentence speaks of. Two wordings of one rule have the same. */
export function factsOf(sentence) {
  const s = flat(sentence).toLowerCase().replace(/\((?:\d|[a-h]|[ivx]+)\)/g, ' ').replace(/\bone or more\b/g, '').replace(new RegExp(`\\b${TEN}\\b`, 'g'), (_, t, u) => (TENS.indexOf(t) + 2) * 10 + (u ? WORDS.indexOf(u) : 0)).replace(new RegExp(`\\b(${WORDS.join('|')})\\b`, 'g'), (w) => WORDS.indexOf(w)).replace(/\bboth\b/g, '2').replace(/\b(fall|spring)(?: term)?(?: of)? (?=20\d\d)/g, '$1');
  return [...[...s.matchAll(/(?:fall|spring)?\d+(?:\.\d+)?/g)].map((m) => m[0]), ...Object.keys(ORDER).filter((w) => new RegExp(`\\b${w}\\b(?!-year)`).test(s)).map((w) => 'no. ' + ORDER[w]), ...Object.keys(SAYS).filter((k) => SAYS[k].test(s))].sort().join(' ');
}
const SHORT = /(?:^|[\s(.])(?:[A-Z]|LL|Ph|Prof|No|Dr|St|Mr|Ms)\.[)"']?$/, CLASS = /(?:matriculat|enter|start|began|begin|admitted|class(?:es)? of)[^.]{0,40}\b20\d\d/i;
/** The part of the Bulletin about the J.D.: other degrees have numbers of their own. Their heading stands on a line by itself, and the last one counts, since a list of contents may come before. */
export const aboutJD = (text) => { const l = text.split('\n'), i = l.findLastIndex((x) => /^\W*(?:Requirements for (?:the )?(?:Graduate|Advanced) Degrees|Graduate (?:Degrees|Programs))\W*$/i.test(x)); return i > 0 && l.slice(0, i).join('').length > 1500 ? l.slice(0, i).join('\n') : text; };
function sentences(text) {
  const noted = (t) => t.replace(/(?<=[a-z]{2}[.!?]["')\]]?)\d{1,2}(?= ["(]?[A-Z])|(?<=[a-z]{3})\d{1,2}(?=[.,;] )/g, ''); // "units.3 The": the number of a footnote, which would join two sentences
  const out = []; for (const x of flat(noted(text).replace(/^([ \t]*[A-Z][^\n]{1,90}[^\s.,;:!?|])[ \t]*\n(?=\s*["(]?[A-Z])/gm, '$1.\n')).split(/(?<=[.!?][*"')\]]{0,2}) (?=["(]?[A-Z\d])/)) if (out.length && SHORT.test(out.at(-1))) out[out.length - 1] += ' ' + x; else out.push(x); // a heading ends like a sentence, "J.D." does not
  return out.map((x) => x.trim());
}
const words = (s) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []), alike = (a, b) => { const x = words(a), y = words(b); return (2 * [...x].filter((w) => y.has(w)).length) / (x.size + y.size || 1); };
/** The sentences that state a rule today: those with its words, a later one that names a class of students, and what became of a sentence we knew. */
function stated(all, re, knew) {
  const has = new RegExp(re, 'i'), own = Object.values(RULES).map((r) => new RegExp(r[2], 'i')), out = new Set(); all.forEach((s, i) => { if (has.test(s)) out.add(all[i + 1] && CLASS.test(all[i + 1]) && !own.some((r) => r.test(all[i + 1])) ? `${s} ${all[i + 1]}` : s); });
  const here = new Set([...out].map(factsOf)), known = new Set(knew.map(factsOf)), others = all.filter((x) => ![...out].some((y) => y.includes(x))).concat([...out].filter((y) => !known.has(factsOf(y))));
  for (const s of knew.filter((k) => !here.has(factsOf(k)))) { const [best] = others.reduce((b, x) => { const a = alike(s, x); return a > b[1] ? [x, a] : b; }, [null, 0.6]); if (best) out.add(best); }
  return [...out];
}
const yearsIn = (t) => [...t.matchAll(/\b(20\d\d)\s*[-–—\/]\s*(?:20)?(\d\d)\b/g)].filter((m) => +m[2] === (+m[1] + 1) % 100).map((m) => +m[1]);
/** Two addresses may show two years. The newest decides, and one older than the year we know of confirms nothing. A page names its year at the top; one that names none is taken for the current one. -> the texts that count */
export function newestBulletin(texts, known = 0) { const l = texts.map((t) => [yearsIn(t)[0] ?? Infinity, t]), top = Math.max(known, FILE.bulletin?.is ?? 0, ...l.map(([y]) => (y === Infinity ? 0 : y))); return l.filter(([y]) => y >= top).map(([, t]) => t); }
/** The Bulletin whose rules all still stand, by the year its fall is in: when its pages name exactly one school year, no later than this one. null otherwise, and then the last one we know stays. */
export function bulletinYear(texts, rules, day) {
  const named = new Set((texts.bulletin ?? []).flatMap(yearsIn)), [y] = named;
  return named.size === 1 && y <= +day.slice(0, 4) && Object.entries(RULES).every(([id, [page]]) => page !== 'bulletin' || rules[id]?.ok) ? y : null;
}
// Words that stand in the text of the page itself, not only in the menu that every page of the school has.
const MARKS = { bulletin: [5000, /juris doctor/i, /units of|credit hours/i], grades: [1500, /low pass/i, /grading/i, /honors/i], registration: [1500, /waitlist|waiting list/i, /add\/drop/i, /limited enrollment/i] };
/** Is this text the page we mean? A sign-in page, an error page, an empty shell or a page that lost most of its rules at once says nothing about any rule. */
export const isPage = (id, text) => { const t = flat(text), mine = Object.values(RULES).filter((r) => r[0] === id), [least, ...marks] = MARKS[id]; return t.length > least && marks.every((m) => m.test(t)) && (mine.length < 4 || mine.filter((r) => new RegExp(r[2], 'i').test(t)).length >= mine.length / 2); };
/** Has a person compared what the website asked about since that day? */
export const settledOn = (since, day, file = FILE) => !!file.compared?.is && file.compared.is >= since && file.compared.is <= day;
/** texts: {page: [plain text of each address that counts]}. prev: {id: {ok, says: [sentences], since?, now?}}. -> the same for today. A page that did not answer changes nothing.
 *  A difference is settled when Yale takes it back, or when a person has changed the numbers of the rule or put a day under "compared" since. */
export function checkRules(texts, prev = {}, day, file = FILE) {
  const out = {}, seen = file.compared?.is <= day ? file.compared.is : '', read = Object.fromEntries(Object.entries(texts).map(([p, l]) => [p, l.flatMap((t) => sentences(p === 'bulletin' ? aboutJD(t) : t))]));
  for (const [id, [page, , re, keys, , main, form]] of Object.entries(RULES)) {
    const was = prev[id], all = read[page] ?? []; if (!all.length) { if (was) out[id] = was; continue; }
    const n = JSON.stringify(keys.map((k) => file.numbers[k]?.is)), knew = was?.says, now = stated(all, re, knew ?? []), here = new Set(now.map(factsOf)), nums = now.map((s) => factsOf(s).split(' ')), done = !knew || (!was.ok && (seen >= was.since || was.n !== n)), facts = new Set((knew ?? []).map(factsOf));
    const as = now.filter((s) => new RegExp(re, 'i').test(s)), fits = !as.length || as.some((s) => new RegExp(exact(form, file), 'i').test(s)); // one of our numbers stands in its own place. The newest may stand beside it, as in "83 units (85 for students matriculating in fall 2029 or later)"
    const agrees = now.length ? fits && main.every((k) => nums.some((l) => l.includes(String(newest(k, file))))) : !!knew && (!knew.length || seen >= was.since), same = now.length ? now.every((s) => facts.has(factsOf(s)) && (new RegExp(re, 'i').test(s) || ABOUT[id].every((w) => new RegExp(w, 'i').test(s)))) && (knew ?? []).every((k) => here.has(factsOf(k)) || !now.some((s) => alike(k, s) > 0.6)) : !knew?.length;
    if (agrees && (same || done)) out[id] = { ok: 1, says: done ? now : [...now, ...knew.filter((s) => !here.has(factsOf(s)))] }; // a sentence that is missing today may be back tomorrow
    else out[id] = { ok: 0, since: was?.since ?? day, n: was?.ok === 0 && was.n ? was.n : n, says: knew ?? [], now };
  } return out;
}
const quote = (l) => l.map((s) => `"${s.replace(/[<>`@*_[\]]/g, '').slice(0, 700)}"`).join(' and ');
/** A rule that differs, for the owner: the page with its address, the old and the new sentence, and what to do. */
export function tellRule(id, r) {
  const [page, what, , keys, todo] = RULES[id], p = PAGES[page], says = r.says ?? [], all = r.now ?? [], facts = new Set(says.map(factsOf)), fresh = all.filter((s) => !facts.has(factsOf(s))), now = fresh.length ? fresh : all.filter((s) => !says.includes(s)), before = now.length ? [...new Set(now.map((s) => says.reduce((b, x) => (alike(s, x) > alike(s, b) ? x : b), says[0] ?? '')))].filter(Boolean) : says;
  return `Since ${r.since}, ${p.name} (${p.see}) no longer says it the way we know it: ${what}. ${now.length || !all.length ? `Before: ${before.length ? quote(before) : 'not known'}. Now: ${now.length ? quote(now) : 'this sentence is gone'}.` : `It says: ${quote(all)}. That is not the number in data/degree-rules.json.`} ${todo ?? `If the number changed, change ${keys.map((k) => `"${k}"`).join(' or ')} in data/degree-rules.json, as its first lines explain.`}`;
}

// ---- what none of the rules above foresees: every sentence of a page that lays down something about one matter. WATCH has the matters, and each has its own entry in data/rules.json
const LAYS = /\b(must|shall|requires?|required|requirements?|at least|at most|up to|(?:no|not) (?:more|fewer|less) than|minimum|maximum|may not|deadline|no later than|limited to|cannot|may (?:elect|choose|take))\b/i, DEGREE = /\b(graduat\w*|degree|units?|credit hours?|full-time|penultimate|supervised analytic|substantial paper|writing requirements?|experiential|ungraded|credit[-\/ ]?\/?fail|graded credits|certif\w*|professional responsibility|cross-cultural)\b|\b(?:must|shall|required to) (?:also |successfully |satisfactorily )*(?:complete|take|pass)\b/i;
const ASIDE = /\b(leave of absence|medical leave|withdraw\w*|military|readmi\w*|readmission|joint[- ]degree|transfer students?|ph\.d|ll\.m|j\.s\.d|m\.s\.l|tuition|new york|bar exam\w*|master|submitted to|syllabus|transcripts?)/i, MONTH = '(?:january|february|march|april|may(?= \\d)|june|july|august|september|october|november|december)', MONTHS = new RegExp(`\\b${MONTH}\\b`, 'g');
const SEATS = /\b(bids?|bidding|points?|overbid|rank\w*|preferences?|priority|seats?|places? (?:is|are|will|becomes?)|lotter\w*|random\w*|allocat\w*|first[- ]come|over-?subscribed|wait(?:ing)?[- ]?list\w*|maximum enrollment|(?:first|second|third) choices?)\b/i, SAID = /\b(?:is|are|be|has|have|will|may|must|can|cannot|could|should|do|does|not|receives?|gets?|uses?|costs?)\b/i; // a heading or a link has no verb
const GRADES = /\b(honors|low pass|percent|exempt\w*|curve|credit[-\/ ]?fail|grade point|class rank)\b/i;
// How places are given out. A word of these that comes or goes is a change, also where no number moves.
const HOW = { lottery: /lotter|random|by chance|\bdraw/, rank: /\brank/, choice: /preferen|choice/, order: /first[- ]come/, last: /(?:last|final) year|priority/, list: /wait(?:ing)?[- ]?list/, registrar: /registrar/, points: /\bpoints?\b/, fee: /\bfees?\b|\bcharged?\b/, denied: /\b(?:no|not|cannot|never)\b/ };
/** A sentence without its dates, which change every year: days, weekdays, hours, years and the months alone. */
const dateless = (s) => s.replace(new RegExp(`\\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,? )?\\b${MONTH}\\b(?:\\.? \\d{1,2}(?:st|nd|rd|th)?\\b(?:(?:-|–| to | and )\\d{1,2}\\b)?)?(?:,? 20\\d\\d)?`, 'gi'), ' ').replace(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|\b20\d\d(?:[-–]\d{2,4})?\b|\b\d{1,2}(?::\d\d)? ?[ap]\.?m\b\.?|\b(?:noon|midnight)\b/gi, ' ').replace(/\s+/g, ' ');
const LIMIT = 'The website says that at most 40 percent get Honors in classes of more than 15, and that smaller ones may be exempt. If that is no longer so, ask Claude Code (or a developer) to change those words. Otherwise only put today’s date under "compared" in data/degree-rules.json.';
const WATCH = {
  degree: { page: 'bulletin', least: 10, about: 'about the degree', of: (text) => sentences(aboutJD(text)).filter((s) => LAYS.test(s) && DEGREE.test(s) && !ASIDE.test(s)), facts: (s) => [factsOf(s), ...new Set(s.toLowerCase().match(MONTHS) ?? [])],
    what: 'If one of them is a requirement the website does not count, add it under "added" in data/degree-rules.json, as its first lines explain. If nothing matters to students, only put today’s date under "compared" there.' },
  bidding: { page: 'registration', least: 1, /* isPage has looked at it, and a page cut down to one sentence is news */ about: 'about bids, ranks, seats or waitlists', of: (text) => sentences(text).filter((s) => SEATS.test(s) && SAID.test(s)), clean: dateless, facts: (s) => [factsOf(s), ...Object.keys(HOW).filter((k) => HOW[k].test(s.toLowerCase()))],
    what: 'The website tells students to put classes on a list during bidding, to answer waitlist offers, and to add classes with free seats in add/drop (site/js/lib/bids.js). If that is no longer so, ask Claude Code (or a developer) to change those words. Otherwise only put today’s date under "compared" in data/degree-rules.json.' },
  grading: { page: 'grades', least: 1, about: 'about grades', of: (text) => sentences(text).filter((s) => GRADES.test(s) && SAID.test(s) && !/Jump to|Skip to/.test(s)), facts: (s) => [factsOf(s)],
    what: LIMIT },
  // Which courses the first term has: only their names count, in any order and wording. They stand in the sentence that names at least two of the four old ones, and in any that says "must take" and a name.
  firstCourses: { page: 'bulletin', least: 1, about: 'about the courses everyone takes in the first term', of: (text) => {
    const all = sentences(aboutJD(text)).filter((s) => (s.match(/\b(?:Constitutional Law|Contracts|Procedure|Torts)\b/g) ?? []).length > 1 || /\bmust (?:also )?take (?:courses in )?(?=[A-Z])/.test(s)), names = all.flatMap((s) => s.match(/\b[A-Z][\w’'-]+(?: (?:(?:of|and|to|the|in|for) )*[A-Z][\w’'-]+)*/g) ?? []).filter((n) => !/^(?:In|At|As|The|Each|Every|All|During|Students?|First(?: Term)?|J\.?D|Fall|Spring|Yale|Law|Law School|Yale Law School)$/.test(n));
    return names.length ? [[...new Set(names)].sort().join(', ')] : []; }, facts: (s) => [[...words(s)].sort().join(' ')],
    what: 'The website takes these courses from the catalog, and their units from "first" in data/degree-rules.json. If the units changed, change that number and "afterFirst" there. Otherwise only put today’s date under "compared" there.' },
  // The Bulletin says it too, and may be the first to say something else.
  bulletinHonors: { page: 'bulletin', least: 1, about: 'about the limit on Honors grades', of: (text) => sentences(text).filter((s) => /\bcurve\b|\bhonors\b/i.test(s) && SAID.test(s)), facts: (s) => [factsOf(s)], what: LIMIT },
};
const net = (id) => createHash('sha1').update([LAYS, DEGREE, ASIDE, SEATS, SAID, GRADES, WATCH[id].of, WATCH[id].facts, factsOf, dateless, ...Object.values(HOW), ...Object.values(SAYS)].join()).digest('hex').slice(0, 8);
/** A sentence as we keep it: how it begins, its facts with the length of its list, and its words in alphabetical order. The text itself stays with Yale. */
const print = (id, t) => { const { facts, clean = (x) => x } = WATCH[id], s = clean(t); return { s: t.split(' ').slice(0, 9).join(' '), f: [...facts(s), `list ${(s.match(/\((?:\d|[a-h])\)/g) ?? []).length}`].join(' ').trim(), w: [...words(s)].sort().join(' ') }; };
const near = (a, b) => { const x = new Set(a.w.split(' ')), y = b.w.split(' '); return (2 * y.filter((w) => x.has(w)).length) / (x.size + y.length || 1); };
export const watched = (id, text) => [...new Set(WATCH[id].of(text))];
/** id: a matter of WATCH. text: its page as it is today. prev: {ok, net, says: [print], since?, now?: [sentences], gone?: [beginnings]}. -> the same for today. New words alone are no difference; a new, a missing or a changed sentence is.
 *  net: which sentences we looked for. When a person changed that here, what is found today is learned anew, because Yale changed nothing. */
export function watch(id, text, prev, day, file = FILE) {
  const all = text ? watched(id, text) : []; if (all.length < WATCH[id].least) return prev; // not the page we know
  const now = all.map((t) => ({ t, ...print(id, t) })), mine = net(id), learned = { ok: 1, net: mine, says: now.map(({ t, ...p }) => p) }; if (!prev?.says?.length || (prev.ok && prev.net !== mine) || (!prev.ok && file.compared?.is >= prev.since && file.compared.is <= day)) return learned;
  const known = new Set(prev.says.flatMap((p) => p.w.split(' '))), left = new Set(prev.says), open = [], fresh = [];
  for (const n of now) { const p = [...left].find((x) => x.w === n.w && x.f === n.f); if (p) left.delete(p); else open.push(n); }
  for (const n of open) { const p = [...left].filter((x) => x.f === n.f && near(x, n) > 0.6).sort((a, b) => near(b, n) - near(a, n))[0]; if (p && n.w.split(' ').filter((w) => !known.has(w)).length < 3) left.delete(p); else fresh.push(n); }
  if (!fresh.length && !left.size) return learned;
  return { ok: 0, net: prev.net, since: prev.since ?? day, says: prev.says, now: fresh.map((n) => n.t), gone: [...left].map((p) => p.s) };
}
/** Today's answer of every matter whose page was read: {id: result}. texts: {page: [text]}, prev: what is stored. */
export const watchAll = (texts, prev, day) => Object.fromEntries(Object.entries(WATCH).map(([id, { page }]) => [id, watch(id, texts[page]?.[0], prev[id], day)]).filter(([, r]) => r));
/** For the owner: each new sentence beside the one it seems to replace. told: the sentences that stand with their rule already. */
function tellWatch(id, r, told) {
  const now = r.now.filter((t) => !told.includes(t)), p = PAGES[WATCH[id].page]; if (!now.length && !r.gone.length) return '';
  return `Since ${r.since}, ${p.name} (${p.see}) says something ${WATCH[id].about} that the website has not seen before. ${now.length ? `New or changed: ${quote(now.slice(0, 12))}${now.length > 12 ? ` and ${now.length - 12} more` : ''}. ` : ''}${r.gone.length ? `No longer there, or changed, are the sentences that began: ${quote(r.gone.slice(0, 12))}${r.gone.length > 12 ? ` and ${r.gone.length - 12} more` : ''}. ` : ''}${WATCH[id].what}`;
}
/** rules: data/rules.json. -> one text for each matter that differs. */
export const tellAll = (rules, told = []) => Object.keys(WATCH).filter((id) => rules[id]?.ok === 0).map((id) => tellWatch(id, rules[id], told)).filter(Boolean);
