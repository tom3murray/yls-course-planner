// Every sentence of the schedule builder is checked against the catalog itself, without the builder's own helpers, over many students, interests and wishes.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank } from '../../site/js/lib/store.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { makeSearch } from '../../site/js/lib/search.js'; import { lineOf } from '../../site/js/lib/filters.js';
import { buildSchedules, goalFor } from '../../site/js/lib/suggest.js';
const J = (f) => JSON.parse(readFileSync(new URL('../../site/data/' + f, import.meta.url))), D = indexCore(J('core.json')), E = J('enrollment.json').terms, N = D.next, S = makeSearch(D), all = D.byTerm.get(N), y0 = +N.slice(0, 4) - (N.endsWith('01') ? 1 : 0);
const DAY = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], crimG = 'criminal-law-and-administration';
const exam = (o) => !!(o.ex || o.exu || /^Exam/.test(o.ev ?? '')), choice = (o) => /^Exam with Paper Option/i.test(o.ev ?? ''), hit = (a, b) => a.m.some((x) => b.m.some((y) => x[0] === y[0] && x[1] < y[2] && y[1] < x[2])), short = (t) => t.split(': ')[0].replace(/^\[(The|A)\] /, '');
const isCrim = (o) => o.g === crimG || o.req.includes('crim'), of = (crn) => D.offering.get(`${N}-${crn}`), minutes = (t) => { const [, h, m, p] = /(\d+):(\d+) ([AP]M)/.exec(t); return (+h % 12) * 60 + +m + (p === 'PM' ? 720 : 0); };
const student = (year, plan = {}) => Object.assign(blank(), { profile: year ? { start: `${y0 - year + 1}03`, grad: `${y0 - year + 4}01`, joint: false } : blank().profile, plan });
const topic = (word) => { const g = goalFor(word, D); return { word, says: g?.says, crns: [...new Set([...(g?.crns ?? []), ...(S.offerings(N, word) ?? []).slice(0, 40).map((o) => o.crn)])] }; };

// One reason, which may have several parts, against the record of the class.
function checkReason(o, why, { c, keep, state, r, at }) {
  let left = why; const say = `${o.title}: ${why} | ${at}`, eat = (re, ok) => { const m = re.exec(left); if (m) { assert.ok(ok(m), say); left = left.replace(m[0], ''); } };
  const sizes = Object.keys(E).filter((t) => t < N).sort().flatMap((t) => D.byTerm.get(t)?.filter((x) => x.g === o.g && E[t][x.crn]?.[0]).map((x) => E[t][x.crn][0]) ?? []), took = Object.entries(state.plan).filter(([t]) => t < N).flatMap(([, l]) => l.map((e) => e.g));
  eat(/has limited seats, and bidding is over/, () => o.en === 'limited' && c.closed); eat(/needs permission/, () => o.en === 'permission'); eat(/needs an application/, () => o.en === 'clinic');
  eat(/meets on ((?:\w+day(?:, and |, | and )?)+)/, ([, d]) => { const named = d.match(/\w+day/g); return named.length > 0 && c.off.every((k) => named.includes(DAY[k]) === o.m.some((m) => m[0] === k)) && named.every((x) => c.off.includes(DAY.indexOf(x))); });
  eat(/starts at ([\d:]+ [AP]M)/, ([, t]) => c.from > minutes(t) && o.m.some((m) => m[1] === minutes(t))); eat(/is not (small|large)/, ([, s]) => c.size === s && (s === 'small' ? !(o.cap <= 15) && sizes.some((k) => k > 15) : o.cap < 31 || sizes.some((k) => k < 31))); eat(/has no enrollment on record/, () => !sizes.length && c.size);
  eat(/has an exam/, () => c.exams === 0 && exam(o) && !choice(o)); eat(/would be one exam too many( beside Criminal Law)?/, ([, k]) => c.exams > 0 && exam(o) && !choice(o) && keep.filter((x) => exam(x) && !choice(x)).length + (k ? 2 : 1) > c.exams);
  eat(/clashes with (?:(\w+)’s )?Criminal Law(?=,|$)/, ([, p]) => { const l = all.filter((x) => isCrim(x) && (!p || x.prof[0].endsWith(p))); return l.some((x) => hit(x, o)) && r.every((x) => x.crns.some((k) => isCrim(of(k)))); });
  eat(/has its exam at the same time as (.+?)(?=, has limited|, needs|$)/, ([, t]) => keep.some((k) => k.title === t && k.ex?.s === o.ex?.s)); eat(/clashes with (.+?)(?=, has limited|, needs|$)/, ([, t]) => keep.some((k) => t.includes(k.title) && hit(k, o)));
  eat(/has only ([\d.]+)(?: to [\d.]+)? units?/, ([, u]) => +u === o.u && o.u < 2); eat(/has no set time/, () => !o.m.length); eat(/runs for two terms/, () => o.yl); eat(/is not in the bidding/, () => o.hid); eat(/is research, not a class/, () => /directed (research|reading)|supervised|independent/i.test(o.title)); eat(/is a reading group/, () => /reading group|rdggrp/i.test(o.title) || o.req.includes('rg')); eat(/is for first-term students/, () => o.req.includes('first'));
  eat(/^already taken/, () => took.includes(o.g) || (state.profile.start && D.byTerm.get(state.profile.start)?.some((x) => x.g === o.g && x.req.includes('first')))); eat(/^is only for students who were in the clinic before/, () => o.en === 'clinic' && !took.includes(D.group.get(o.g).base) && !took.includes(o.g)); eat(/^is only for students who took it in fall/, () => o.yl && D.group.get(o.g).yl.from === 'fall' && !took.includes(o.g)); eat(/^usually needs (.+) first/, ([, t]) => { const g = D.group.get(o.g), pre = [...(g.pre ?? []), g.base].filter(Boolean); return pre.some((x) => t.includes(D.group.get(x).title) && !took.includes(x)); }); eat(/^covers the same subject as (.+)/, ([, t]) => [...took, ...keep.map((k) => k.g)].some((g) => D.group.get(g)?.title === t));
  eat(/^would fit too/, () => o.en === 'open' || !c.closed); eat(/^fits no schedule that follows your answers/, () => !r.some((x) => x.crns.includes(o.crn)));
  assert.match(left, /^[, ]*$/, `a reason nobody checked, “${left}”: ${say}`);
}
const INTERESTS = [['history'], ['legal history', 'technology'], ['constitutional law'], ['human rights'], ['corporate'], ['tax'], ['criminal'], ['environmental'], ['immigration'], ['clerkship'], ['health', 'race'], ['litigation'], []];
const WISHES = [{}, { exams: 0 }, { exams: 1 }, { off: [1, 5] }, { off: [2, 4] }, { size: 'small' }, { size: 'large' }, { from: 600 }, { exams: 0, off: [5], from: 600 }, { exams: 2, units: [12, 13] }];
test('every reason, count, label and note is true, and every class on an interest is named', () => {
  let reasons = 0, papers = 0, runs = 0; useSizes(E);
  for (const year of [0, 1, 2, 3]) for (const [i, words] of INTERESTS.entries()) for (const [j, wish] of WISHES.entries()) {
    const closed = (i + j) % 4 > 0, c = { exams: null, off: [], from: null, size: null, units: [12, 16], ...wish, closed }, past = year > 1 && (i + j) % 2 ? { [`${y0 - year + 2}01`]: [{ g: crimG }, { g: 'evidence' }, { g: 'federal-income-taxation' }] } : {};
    const keep = (i + j) % 3 === 0 ? [all.find((o) => o.g === 'administrative-law' && o.en === 'open')].filter((o) => o && !(c.exams === 0) && !o.m.some((m) => c.off.includes(m[0])) && !(o.m[0][1] < c.from)) : [], state = student(year, past), topics = words.map(topic);
    const r = buildSchedules({ D, state, choices: c, topics, keep: keep.map((o) => o.crn) }), at = JSON.stringify({ year, words, wish, closed, keep: keep.map((o) => o.title), past: !!past }); runs++;
    for (const x of r) {
      const l = x.crns.map(of), write = /^In (.+), choose the paper, not the exam\.$/.exec(x.notes.find((n) => /choose the paper/.test(n.text))?.text ?? ''), sat = l.filter((o) => exam(o) && !(write && choice(o)));
      assert.equal(x.exams, sat.length, at); assert.ok(c.exams == null || x.exams <= c.exams, at); if (write) { papers++; for (const o of l.filter(choice)) assert.ok(write[1].includes(short(o.title)), at); }
      assert.ok(c.exams == null || sat.length <= c.exams, at); assert.equal(x.units, l.reduce((k, o) => k + o.u, 0), at);
      const ask = /Some later courses ask for (.+?) first\./.exec(x.line); if (ask) { assert.equal(year, 1, at); for (const o of l.filter((y) => ask[1].includes(short(y.title)) && !isCrim(y))) assert.ok(D.groups.some((g) => g.pre?.includes(o.g)), `${o.title} ${at}`); }
      for (const t of topics) { const m = new RegExp(`For “${t.word}”: (.+?)\\.(?= |$)`).exec(x.line), mine = l.filter((o) => t.crns.includes(o.crn)); assert.equal(!!m, mine.length > 0, at); for (const o of m ? mine : []) assert.ok(x.line.includes(short(o.title)), at); }
      if (/Criminal Law/.test(x.line.split('.')[0]) && /^Meets/.test(x.line)) assert.ok(l.some(isCrim), at); if (/professional responsibility/.test(x.line)) assert.ok(l.some((o) => o.req.includes('pr')), at); if (/cross-cultural/.test(x.line)) assert.ok(l.some((o) => o.req.includes('ccc')), at); const e = /(\d+) of 6 experiential/.exec(x.line); if (e) assert.equal(l.filter((o) => o.req.includes('exp')).reduce((k, o) => k + o.u, 0), +e[1], at);
      const best = (f) => r.every((z) => z === x || f(x, z)), free = DAY.slice(1).filter((d, k) => !l.some((o) => o.m.some((m) => m[0] === k + 1)));
      if (x.label === 'No exams') assert.equal(x.exams, 0, at); if (x.label === 'Fewest exams') assert.ok(best((a, b) => a.exams < b.exams), at); if (x.label === 'Most units') assert.ok(best((a, b) => a.units > b.units), at); if (x.label === 'Lightest load') assert.ok(best((a, b) => a.units < b.units), at); if (/ free$/.test(x.label)) assert.deepEqual(x.label.match(/\w+day/g), free, at); const own = /^With (.+)/.exec(x.label); if (own) assert.ok(l.some((o) => short(o.title) === own[1]), at);
      if (year === 1 && !words.length) assert.ok(!l.some((o) => !keep.includes(o) && /^(Federal Courts|Advanced )/.test(o.title)), `a 1L is not led to upper courses: ${x.line} ${at}`);
    }
    for (const m of r.missed) assert.ok(!r.some((x) => x.crns.some((k) => topics.find((t) => t.word === m.word).crns.includes(k))), `${m.word} is there after all: ${at}`);
    for (const { o, why } of r.asks) { assert.ok(!r.some((x) => x.crns.includes(o.crn)), at); checkReason(o, why, { c, keep, state, r, at }); }
    for (const t of [...r.missed, ...r.more]) for (const { o, why } of t.left) { reasons++; checkReason(o, why, { c, keep, state, r, at }); }
    if (r.crim) { const why = r.crim.why, open = all.filter((o) => isCrim(o) && o.en === 'open'); assert.ok(!r.some((x) => x.crns.some((k) => isCrim(of(k)))), at); if (/^(has|meets|starts|clashes)/.test(why) && !/enrolled/.test(why)) checkReason(open[0], why, { c, keep, state, r, at }); }
    // Nothing on the interest is passed over: in a schedule (or another section of it), possible with a catch, or with its reason.
    const named = new Set([...r.flatMap((x) => x.crns.map(of)), ...keep, ...r.asks.map((y) => y.o), ...[...r.missed, ...r.more].flatMap((t) => t.left.map((y) => y.o))].map((o) => lineOf(o, D).id)), groups = new Set([...r.flatMap((x) => x.crns.map((k) => of(k).g)), ...keep.map((o) => o.g)]);
    if (r.length) for (const t of topics) for (const k of t.crns) assert.ok(named.has(lineOf(of(k), D).id) || groups.has(of(k).g) || groups.has(lineOf(of(k), D).g), `${of(k).title} is not named for “${t.word}”: ${at}`);
  }
  assert.ok(reasons > 1000 && papers > 30 && runs > 500, `${reasons}, ${papers}, ${runs}`);
});
test('the findings of first-time students stay fixed', { skip: N !== '202701' }, () => {
  useSizes(E); const go = (year, words, c = {}) => buildSchedules({ D, state: student(year), choices: { closed: true, ...c }, topics: words.map(topic) }), has = (r, re) => r.some((x) => x.crns.some((k) => re.test(of(k).title)));
  assert.ok(has(go(1, ['history'], { exams: 0 }), /^History of the Common Law/), 'exam or paper is possible without an exam');
  const r = go(1, ['legal history', 'technology']), said = [...r.asks.map((y) => y.o.title), ...r.missed.flatMap((m) => m.left.map((y) => y.o.title))]; for (const t of ['American Legal History', 'Legal History Forum', 'History of the Common Law', 'Regulating Artificial Intelligence', 'Cybersecurity Policy and Law', 'Constitutional Originalism']) assert.ok(said.includes(t), t);
  const use = r.asks.map((y) => y.o.crn), with_ = buildSchedules({ D, state: student(1), choices: { closed: true }, topics: ['legal history', 'technology'].map(topic), use }); assert.ok(use.every((k) => with_.some((x) => x.crns.includes(k)) || with_.unused.some((y) => y.o.crn === k)));
});
