// data/raw/*.json  ->  site/data/*.json   (see docs/ARCHITECTURE.md for the output format)
// One bad thing never stops or spoils the rest: an odd fact is "not stated", an unusable class is left out (facts.mjs), and a stored file that cannot be used gives way to
// what was published last (lastgood.mjs). It stops only when the newest term cannot be had from either. Env: RAW_DIR, OUT_DIR, DEGREE_FILE, OUTCOME_FILE (the report of the reading, to which this adds).
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { clean, baseTitle, groupId, slug, setAutoAliases, autoAliasesOf, ALIASES, splitOf, DIVIDED } from './titles.mjs';
import { heldSince, people, listed, realTime } from './diff.mjs';
import { whoIsWho } from './names.mjs';
import { mendTerm, mendExam, enrollOf, evalOf, collapsed, forget, inWords, SAID } from './facts.mjs';
import { relate, signs } from './relations.mjs';
import { twinTitles } from './joins.mjs';
import { lastGood } from './lastgood.mjs';
import { say } from '../scraper/causes.mjs';
import { examDays, hasBegun } from '../scraper/judge.mjs';
import { termLabel } from '../site/js/lib/format.js';
import { publishedChanges } from './changes.mjs';
import { chooseNext } from './nextterm.mjs';
import { firstTerms } from './firstterm.mjs';
import { parseDegree, readDegree } from './degree.mjs';
import { PAGES, RULES } from '../scraper/rules.mjs';
import { hints, tagOf } from './labels.mjs';
import { ownDates } from './owndates.mjs';
import { catalogOf, LINK } from '../scraper/terms.mjs';
import { FIELDS, isOver } from '../scraper/judge.mjs';
import { termOver, useDates } from '../site/js/lib/dates.js';
export { people };
// RAW_DIR and OUT_DIR let tests build from a scratch copy.
const dir = (env, rel) => (env ? pathToFileURL(resolve(env) + '/') : new URL(rel, import.meta.url));
const RAW = dir(process.env.RAW_DIR, '../data/raw/'), OUT = dir(process.env.OUT_DIR, '../site/data/');
await mkdir(OUT, { recursive: true });
const good = await lastGood(OUT), files = (await readdir(RAW)).filter((f) => /^\d{6}\.json$/.test(f)).sort();
const today = process.env.BUILD_DAY ? new Date(process.env.BUILD_DAY + 'T17:00:00Z') : new Date(), notes = [], left = [], stood = []; // for the report: small things, classes or facts that the site does not show, and files that were not used
/** A stored file beside the terms. One that is gone or damaged counts as `or`, and a damaged one is reported. */
const stored = async (f, or, ok = (x) => x && typeof x === 'object' && !Array.isArray(x)) => { const text = await readFile(new URL(f, RAW), 'utf8').catch((e) => { if (e.code !== 'ENOENT') throw e; return null; }); if (text === null) return or; try { const x = JSON.parse(text); if (ok(x)) return x; } catch {} stood.push(`data/${f.startsWith('../') ? f.slice(3) : 'raw/' + f} cannot be read`); return or; };
const status = await stored('_status.json', {}), told = (Array.isArray(status.terms) ? status.terms : good.terms.map((code) => ({ code }))).filter((t) => /^\d{6}$/.test(t?.code)), held = [];
if (!(Date.parse(status.checkedAt) > 0)) status.checkedAt = good.core?.checkedAt ?? new Date().toISOString();
const allRaws = (await Promise.all([...new Set([...files.map((f) => f.slice(0, 6)), ...told.map((t) => t.code), ...good.terms])].sort().map(async (term) => {
  let r = null, bad; const label = told.find((t) => t.code === term)?.label || termLabel(term), before = good.size(term);
  if (files.includes(term + '.json')) try { r = JSON.parse(await readFile(new URL(term + '.json', RAW), 'utf8')); if (r?.term && r.term !== term) bad = `holds the term ${r.term}`; } catch { bad = 'cannot be read'; } else if (!told.some((t) => t.code === term)) return null; else bad = 'is missing'; // taken out of the folder and of the list on purpose
  const now = bad ? null : mendTerm(r), n = now?.courses.filter(listed).length; bad ??= now.bad;
  // The record of a finished term does not get shorter by itself.
  if (!bad && isOver(term, today) && before >= 20 && n < before * 0.85) bad = `lists ${n} classes of a finished term, and ${before} were published`;
  if (!bad) return { term, label: typeof r.label === 'string' && r.label ? r.label : label, gone: now.aside.length + (r.left > 0 ? Math.round(r.left) : 0), ...now };
  const was = await good.raw(term).catch(() => null); if (was) { stood.push(`data/raw/${term}.json ${bad}, so ${label} stays as it was published`); held.push(term); return { term, label: was.label ?? label, ...mendTerm(was, 1) }; }
  return { term, label, bad };
}))).filter(Boolean), sound = allRaws.findLast((r) => !r.bad)?.term ?? '';
for (const r of allRaws.filter((x) => x.bad)) { const why = `data/raw/${r.term}.json ${r.bad}, and ${r.label} was never published`; if (r.term > sound && !/is missing/.test(r.bad)) throw new Error(why); stood.push(why); } // without the newest term the site would go back by a semester
allRaws.splice(0, allRaws.length, ...allRaws.filter((r) => !r.bad));
// CI passes the live site's checkedAt after a failed or unchanged read, so it never moves backwards.
const past = (d) => Date.parse(d) <= Date.now() + 6e5;
let checkedAt = [status.checkedAt, process.env.LAST_CHECKED].filter((d) => Date.parse(d) <= Date.now() + 6e5).sort().at(-1);
let examsCheckedAt = [status.parts?.exams?.at ?? status.checkedAt, process.env.LAST_EXAMS].filter((d) => Date.parse(d) <= Date.now() + 6e5).sort().at(-1);
setAutoAliases(await stored('../aliases.json', null) ?? good.aliases());
const n = status.notice, now = Date.now();
const notice = n?.text && !(Date.parse(n.from) > now) && !(Date.parse(n.to) < now) ? n.text : null;
const changelog = await stored('../changelog.json', [], Array.isArray), yls = (await stored('../yls-log.json', {})).entries ?? [];
const DAY = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7 };
const mins = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const unknownReqs = new Map();
// Facts the reader could not read for the whole newest term, so that the stored ones are shown: {what, at}.
const KEPT = { ...FIELDS, exams: 'exam dates' }, keptOf = (k) => { const old = Object.entries(k ?? {}).filter(([f, d]) => Object.hasOwn(KEPT, f) && past(d)); return old.length ? { what: [...new Set(old.map(([f]) => KEPT[f]))], at: old.map(([, d]) => d).sort()[0] } : null; };
const reqTags = (l) => l.map((r) => { const t = tagOf(r); if (t) return t; const s = 'x-' + slug(r); unknownReqs.set(s, clean(r)); return s; }); // a label we do not know is shown in the catalog's words
// The planner works in fall and spring terms that are fully posted. What is not yet is announced in `posting`: planning on it, or counting it, would mislead.
const size = (r) => r.courses.filter(listed).length, extra = (f) => stored('../' + f, {}), calendar = await extra('calendar.json');
const was = good.core?.next ?? null, yale = today.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const choice = chooseNext(allRaws.map((r) => ({ term: r.term, label: r.label, n: size(r) })).filter((t) => t.n), calendar.terms ?? {}, was, yale, calendar.enroll), { posting } = choice, raws = allRaws.filter((r) => choice.use.includes(r.term));
const terms = raws.map((r) => ({ code: r.term, label: r.label, season: r.term.endsWith('03') ? 'fall' : r.term.endsWith('01') ? 'spring' : 'summer', year: +r.term.slice(0, 4) }));
const offerings = [], groups = new Map(), profs = new Map();
// Every class names a person as the newest term does, whatever it says itself (names.mjs). The earlier spellings go with the person as {name: id}, for old links and saved plans.
const who = whoIsWho(allRaws.flatMap((r) => r.courses.filter(listed).flatMap((c) => people(c.instructors).map((name) => ({ t: r.term, name })))), good.profs), nameOf = (c) => [...new Set(people(c.instructors).map((n) => who.get(n).name))];
const nameId = (n) => slug(n) || 'name-' + [...n].map((x) => x.codePointAt(0).toString(36)).join('').slice(0, 80), ids = new Set(), ownId = (n) => { let id = nameId(n); for (let i = 2; ids.has(id); i++) id = `${nameId(n)}-${i}`; ids.add(id); return id; }; // a name without Latin letters still gets an id of its own
for (const r of raws) {
  const exam = (e) => ({ k: e.kind, d: clean(e.desc), s: e.start, ...(e.end > e.start ? { e: e.end } : {}), ...(realTime(e.time) ? { at: mins(e.time) } : {}), ...(+e.hours ? { h: +e.hours } : {}) });
  const also = (e) => (Array.isArray(e.also) ? e.also : []).map((x) => mendExam({ ...x, crn: e.crn })).filter((x) => x?.start > '2000').map((x) => { const { s, at = null, ...rest } = exam(x); return [s, at, rest]; }); // earlier exams of the class: [day, minute, the rest]. examsOf() in site/js/lib/schedule.js reads them
  const ex = new Map(r.exams.map((e) => [e.crn, e])), desc = {}; if (r.term >= terms.at(-1).code) { notes.push(...r.notes.map((x) => `${r.label}: ${x}`)); left.push(...r.aside.map((x) => `${r.label}: ${x}`)); }
  // With exams a month away, a class without a date is no longer one whose date may still come. And dates of this term that were not read for a week are old.
  const [examFrom, examTo] = examDays(r.term, calendar), near = yale <= examTo && Date.parse(examFrom) - today < 30 * 864e5, readAt = status.parts?.terms?.[r.term]?.exams, stale = yale <= examTo && r.term < raws.at(-1).term && hasBegun(r.term, today) && today - Date.parse(readAt) > 7 * 864e5 ? readAt.slice(0, 10) : null;
  for (const c of r.courses.filter(listed)) {
    const id = `${r.term}-${c.crn}`, g = groupId(c.title, id, c.instructors), names = nameOf(c), e = ex.get(c.crn), odd = c.odd ?? [], own = ownDates(c.desc);
    const o = {
      id, t: r.term, crn: c.crn, num: c.num, sec: c.sec, g, title: clean(c.title), prof: names,
      u: c.uLo, ...(c.uHi > c.uLo ? { u2: c.uHi } : {}), en: enrollOf(c), ev: evalOf(c),
      gm: c.gradeMode <= 3 ? c.gradeMode : 0, hl: c.honors <= 3 ? c.honors : 0, ...(c.showCap && c.cap ? { cap: c.cap } : {}), req: [...new Set(reqTags(c.reqs))], ...((l) => l.length && { unk: l })((odd.includes('requirements') ? ['exp', 'pr', 'ccc'] : [...new Set(c.reqs.flatMap(hints))]).filter((k) => !c.reqs.some((r) => tagOf(r) === k))), // a label in new words that names a requirement: its class does not read "does not count"
     
      m: [...c.meets.map((m) => [DAY[m.day], mins(m.start), mins(m.end)]), ...(odd.includes('time') ? [[0, 0, 0]] : [])], // day 0: it meets, and we cannot say when
      ...(own && { own }), // it does not meet in every week of the Law School's term, in the words of its description
      ...(c.hidden ? { hid: 1 } : {}), ...(Array.isArray(c.was) && c.was.length ? { was: c.was.map(String).filter((n) => /^\d{3,12}$/.test(n)) } : {}), ...(c.wlOpen ? { wl: 1 } : {}), ...(Array.isArray(c.differs) && c.differs.length ? { dif: c.differs.filter((x) => typeof x === 'string') } : {}), // facts that the catalog now gives differently, and that the reader does not believe yet
      ...(e && e.start > '2000' ? { ex: { ...exam(e), ...(also(e).length ? { also: also(e) } : {}) } } : clean(e?.desc) ? { exu: clean(e.desc) } : {}),
    };
    if (/exam/i.test(c.evalType)) { if (!o.ex && near) o.exn = 1; if (o.ex && stale) o.exo = stale; }
    offerings.push(o); desc[c.crn] = c.desc ?? '';
    if (!groups.has(g)) groups.set(g, { id: g, title: '', offered: [] });
    const G = groups.get(g); G.title = splitOf(c.title, c.instructors)?.title ?? baseTitle(c.title); G.offered.push(o.id);
    for (const n of names) { if (!profs.has(n)) { const { was } = who.get(n); profs.set(n, { id: ownId(n), name: n, ...(was.length && { was: Object.fromEntries(was.map((x) => [x, nameId(x)])) }), offered: [] }); } profs.get(n).offered.push(o.id); }
  }
  await writeFile(new URL(`desc-${r.term}.json`, OUT), JSON.stringify(desc));
}
for (const [part, whole] of Object.entries(DIVIDED)) if (groups.has(part) && groups.has(whole)) groups.get(part).was = whole;
const byId = new Map(offerings.map((o) => [o.id, o]));
const next = terms.at(-1).code;
// What the reader knows of the term that is planned here. Another one may be held, or taken down again.
const read = status.parts?.terms?.[next], kept = keptOf(read ? read.kept : status.parts?.courses?.kept);
if (past(read?.at)) checkedAt = [read.at, process.env.LAST_CHECKED].filter(past).sort().at(-1);
if (past(read?.exams)) examsCheckedAt = [read.exams, process.env.LAST_EXAMS].filter(past).sort().at(-1);
for (const g of groups.values()) { const old = [...Object.keys(ALIASES).filter((a) => ALIASES[a] === g.id), ...autoAliasesOf(g.id)].filter((a) => !groups.has(a)); if (old.length) g.aliases = [...new Set([...(g.aliases ?? []), ...old])]; }
// Extras must never stop the course list from being published.
const texts = new Map(raws.flatMap((r) => r.courses.map((c) => [`${r.term}-${c.crn}`, c.desc])));
try { for (const f of relate(groups, offerings, texts)) left.push(`What the description of ${groups.get(f.id)?.title ?? f.id} says of other classes: ${f.why}`); } catch (e) { left.push(`What the descriptions say of other classes: ${e.message}`); }
// A fact that is suddenly found for almost no class is not known any more (facts.mjs). The site then says that, and never "no".
let lost = {}; try { lost = collapsed(offerings.map((o) => ({ t: o.t, o, s: signs(texts.get(o.id), o, groups.get(o.g)) })), terms.map((t) => t.code)); } catch (e) { notes.push(`The facts were not compared with earlier terms: ${e.message}`); }
for (const [t, keys] of Object.entries(lost)) forget(offerings.filter((o) => o.t === t), keys, (o) => byId.get(groups.get(o.g).offered.findLast((id) => id.slice(0, 6) < t && !lost[id.slice(0, 6)]?.includes('first'))));
const unsaid = inWords((lost[next] ?? []).filter((k) => SAID.includes(k)));
// `id` and `offered` are derived again by site/js/lib/data.js, which keeps the first load small.
const slim = (a, k) => a.map((x) => { const y = { ...x }; delete y[k]; return y; });
// The site loads the newest KEEP falls and springs, six years: twice what a student spends here, and more than any rule on the site looks back. So the download stops growing.
// Whatever is older goes to past.json, which is read only when someone asks for it or when a saved plan names such a class. `since`: the first term ever of a course or professor that goes back further than core.json.
const KEEP = 12, from = terms.at(-KEEP)?.code ?? terms[0].code, early = (o) => o.t < from, newest = terms.filter((t) => t.code >= from);
const split = (m) => { const now = new Map(), gone = new Map(); for (const [k, x] of m) { const was = x.offered.filter((id) => early(byId.get(id))); if (was.length < x.offered.length) now.set(k, was.length ? { ...x, since: was[0].slice(0, 6) } : x); else gone.set(k, x); } return [now, gone]; };
const goesBack = early({ t: terms[0].code }) ? terms[0].code : null; // the first term of past.json, null while core.json has them all
// The newest finished term with class sizes, so that the site knows from the first moment whether they are old (sizesOld in site/js/lib/sizes.js).
// Without that file the class sizes are taken down. An empty one goes live in its place, since a browser keeps its saved copy of a file that is merely gone.
const SIZES = new URL('enrollment.json', OUT); await readFile(SIZES).catch((e) => { if (e.code === 'ENOENT') return writeFile(SIZES, `{"v":1,"asOf":"${new Date().toISOString().slice(0, 10)}","terms":{}}\n`); });
const enrolled = await readFile(SIZES, 'utf8').then((t) => JSON.parse(t).terms ?? {}).catch(() => ({})), sizes = Object.keys(enrolled).filter((x) => x < next).sort().at(-1) ?? null;
// A class of a finished term that nobody took was listed and did not run, so the record does not count it. A clinic whose fieldwork alone was taken had no seminar. One on the calendar of another school may have met without a law student, and a term without any number says nothing.
for (const [t, rows] of Object.entries(enrolled)) if (t < next && Object.values(rows).some((r) => r?.[0] > 0)) { for (const o of offerings) if (o.t === t && rows[o.crn]?.[0] === 0 && !/calendar/i.test(o.own ?? '')) o.none = 1; }
const line = (a) => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]';
const where = catalogOf(status), isUsual = (c) => c.link === LINK && !c.codes; // the address the site knows by itself
const opt = (k, v) => (v ? `"${k}":${JSON.stringify(v)},` : ''); // left out when there is nothing to say
const gone = raws.at(-1).gone ?? 0; // classes of the coming term that could not be read at all
const write = (file, { terms, offerings, groups, profs }) => writeFile(new URL(file, OUT), `{"v":1,"builtAt":${JSON.stringify(builtAt)},"checkedAt":${JSON.stringify(checkedAt)},"examsCheckedAt":${JSON.stringify(examsCheckedAt)},"notice":${JSON.stringify(notice)},${opt("catalog", isUsual(where) ? null : where)}${opt("kept", kept)}${opt("unsaid", unsaid.length ? unsaid : null)}${opt("left", gone)}${opt("held", held.length ? held : null)}${opt("labels", unknownReqs.size ? Object.fromEntries(unknownReqs) : null)}"posting":${JSON.stringify(posting)},"next":"${next}","dates":${JSON.stringify(dates)},"grading":${JSON.stringify(calendar.grading ?? {})},"enroll":${JSON.stringify(enroll)},"usual":${JSON.stringify(usual)},"first":${JSON.stringify(first)},${opt('certify', certify)}${file === 'next.json' ? '' : `"rules":${JSON.stringify(rules)},"degree":${JSON.stringify(degree)},`}\n"goesBack":${JSON.stringify(goesBack)},"sizes":${JSON.stringify(sizes)},"terms":${line(terms)},\n"offerings":${line(slim(offerings, "id"))},\n"groups":${line(slim([...groups.values()].sort((a, b) => a.title.localeCompare(b.title)), 'offered'))},\n"profs":${line(slim([...profs.values()].sort((a, b) => a.name.localeCompare(b.name)), 'offered'))}}\n`);
// The dates of this term, the one before and later ones, and which degree rules Yale's pages still state (scraper/yearly.mjs). Extras: without them the site says that it does not know.
// People edit that file by hand. A slip in it must not stop the course list, so the rules published last stay until it is put right.
let degree, slip; try { degree = readDegree(parseDegree(await readFile(process.env.DEGREE_FILE ?? new URL('../data/degree-rules.json', import.meta.url), 'utf8'))); } catch (e) { slip = e.message; if (!(degree = good.core?.degree)) throw e; }
const known = await extra('rules.json'), last = terms.at(-2)?.code ?? next;
const dates = Object.fromEntries(Object.entries(calendar.terms ?? {}).filter(([t]) => t >= last));
// Bidding and add/drop. The catalog's own days come first, then the calendar's. usual: month and day of the newest year of each season, for a term without dates.
const days = calendar.enroll ?? {}, allDays = Object.fromEntries([...new Set([...Object.keys(days), ...Object.keys(calendar.terms ?? {})])].sort().map((t) => [t, { ...(days[t]?.bidding && { bidding: days[t].bidding }), ...((days[t]?.adddrop ?? calendar.terms?.[t]?.adddrop) && { adddrop: days[t]?.adddrop ?? calendar.terms[t].adddrop }) }]).filter(([, x]) => x.bidding || x.adddrop));
const enroll = Object.fromEntries(Object.entries(allDays).filter(([t]) => t >= last)), usual = { fall: {}, spring: {} };
const certify = calendar.certify && Object.fromEntries(Object.entries(calendar.certify).filter(([t, d]) => d?.slice?.(0, 4) === t.slice(0, 4))); // the deadline of the first paper
for (const [t, x] of Object.entries(allDays)) for (const k in x) usual[t.endsWith('03') ? 'fall' : 'spring'][k] = x[k].map((d) => d.slice(5));
const first = firstTerms(offerings.filter((o) => !early(o)), (t) => degree.numbers.first.filter(([from]) => from <= t).at(-1)[1]);
degree.year = Math.max(degree.year, known.bulletin?.year ?? 0); // a newer Bulletin that the reader found unchanged (scraper/rules.mjs)
const rules = status.parts?.rules ? { at: status.parts.rules.at, changed: Object.entries(known).filter(([id, r]) => !r.ok && RULES[id]).map(([id, r]) => ({ what: RULES[id][1], page: PAGES[RULES[id][0]].name, see: PAGES[RULES[id][0]].see, since: r.since })), ...((l) => l.length > 0 && { more: { since: l.map((r) => r.since).sort()[0], see: PAGES.bulletin.see } })(['degree', 'firstCourses'].map((id) => known[id]).filter((r) => r?.ok === 0)) } : null;
const builtAt = new Date().toISOString(), ahead = (o) => o.t === next, some = (m) => new Map([...m].filter(([, x]) => x.offered.some((id) => ahead(byId.get(id)))));
const [groupsNow, groupsGone] = split(groups), [profsNow, profsGone] = split(profs), before = offerings.filter(early);
await write('core.json', { terms: newest, offerings: offerings.filter((o) => !early(o)), groups: groupsNow, profs: profsNow });
await write('next.json', { terms: newest, offerings: offerings.filter(ahead), groups: some(groupsNow), profs: some(profsNow) }); // the coming term alone: what the first page needs
if (before.length) await writeFile(new URL('past.json', OUT), `{"v":1,\n"offerings":${line(slim(before, 'id'))},\n"groups":${line([...groupsGone.values()].map(({ id, title, aliases }) => ({ id, title, aliases })))},\n"profs":${line([...profsGone.values()].map(({ id, name, was }) => ({ id, name, was })))}}\n`);
// The semester being planned, and the one before it until its exams are over: what changed there after add/drop, such as a moved exam, still matters to its students.
useDates({ dates }); const running = Object.fromEntries(terms.slice(-2, -1).filter((t) => !termOver(t.code, yale)).map(({ code: t }) => [t, dates[t]?.adddrop?.[1] ?? t.slice(0, 4) + (t.endsWith('03') ? '-09-05' : '-01-28')]));
const recent = allRaws.filter((r) => r.term >= next || r.term in running);
// One bad entry is left out, and a room is never published.
const entry = (e) => e && typeof e.at === 'string' && Date.parse(e.at) <= Math.max(today, Date.now()) + 864e5 && /^\d{6}$/.test(e.t) && (e.title == null || typeof e.title === 'string');
let changes = [];
for (const log of [yls, []]) try { changes = publishedChanges({ own: changelog.filter(entry), yls: (Array.isArray(log) ? log : []).filter((e) => entry(e) && e.crn && typeof (e.what ?? '') === 'string'), raws: recent, next, running, held: (g, c) => { const part = status.parts?.terms?.[g.t], at = g.field === 'exam' ? part?.exams : part?.at; return at < g.at || !!heldSince(part, c, g.field); } }).filter((e) => e.title && ['added', 'removed', 'changed'].includes(e.kind) && !(e.field === 'room' && (e.now || e.was))); break; } catch (e) { notes.push(`The catalog's change log was left out: ${e.message}`); }
while (JSON.stringify(changes).length > 190000) changes = changes.slice(0, Math.floor(changes.length * 0.8));
await writeFile(new URL('changes.json', OUT), `{"logAt":${JSON.stringify(status.parts?.log?.at ?? null)},"entries":${line(changes)}}\n`);
// The switch at the top names the semester, from the first moment of a first visit.

// A name never stops anything. What is odd about one is told.
{ const now = raws.at(-1), said = now.courses.filter(listed).flatMap((c) => people(c.instructors).filter((n) => !/\S\s+\S/.test(n) || /[\d;&/@()]|\band\b/i.test(n) || n.length > 60).map((n) => `"${n.slice(0, 80)}" (${clean(c.title)})`)), one = new Set(now.courses.filter(listed).flatMap(nameOf).map((n) => who.get(n)).filter((p) => p.joined).map((p) => p.joined.join(' and ')));
  if (said.length) notes.push(`Odd names of professors, shown as the catalog has them: ${said.slice(0, 8).join(', ')}${said.length > 8 ? ` and ${said.length - 8} more` : ''}.`); if (one.size) notes.push(`Taken for one professor: ${[...one].join('; ')}.`); }
try { for (const x of twinTitles(raws, listed)) notes.push(`Two courses under one title? ${x}. They are shown as one. If they are two, add a line to SPLITS in scripts/titles.mjs.`); } catch (e) { notes.push(`Courses with one title were not compared: ${e.message}`); }
if (unknownReqs.size) notes.push(`Requirements shown in the catalog's words: ${[...unknownReqs.values()].join(', ')}.`);
// What the maintainer should know, added to the report of the reading. A problem of the reading itself comes first. Building twice adds it once.
const few = (l) => `${l.slice(0, 8).join('. ')}${l.length > 8 ? `. And ${l.length - 8} more` : ''}.`, vanished = [...new Set(Object.entries(lost).filter(([t]) => t === next).flatMap(([, k]) => inWords(k)))];
const titles = new Set([...groups.values()].map((g) => g.title).concat(offerings.map((o) => o.title)).filter(Boolean).map((t) => t.trim().toLowerCase())), unmet = [...new Set((degree.added ?? []).flatMap((x) => x.titles ?? []))].filter((t) => !titles.has(t.trim().toLowerCase())); // a slip in "courses that count"
const found = [slip && say('rulesFile', slip), unmet.length && say('rulesTitle', unmet.map((t) => `"${t}"`).join(', ')), stood.length && say('stored', few(stood)), vanished.length && say('words', `${terms.at(-1).label}: ${vanished.join(', ')}.`), left.length && say('items', few(left))].filter(Boolean);
for (const x of [...found.map((f) => `WARNING ${f.title}: ${f.detail}`), ...notes]) console.log(x);
if (process.env.OUTCOME_FILE) try {
  const was = await readFile(process.env.OUTCOME_FILE, 'utf8').then(JSON.parse).catch(() => ({ ok: true, cause: null })), fresh = found.filter((f) => ![was, ...(was.also ?? [])].some((x) => x.cause === f.cause && x.detail === f.detail)), first = was.ok && !was.cause && !was.held ? fresh.shift() : null;
  await writeFile(process.env.OUTCOME_FILE, JSON.stringify({ ...was, ...first, ...(fresh.length || was.also ? { also: [...(was.also ?? []), ...fresh] } : {}), notes: [...new Set([...(was.notes ?? []), ...notes])] }, null, 1));
} catch (e) { console.log('The report could not be written:', e.message); }
console.log(terms.length, 'terms,', offerings.length, 'offerings,', groups.size, 'courses,', profs.size, 'professors; next =', next);
