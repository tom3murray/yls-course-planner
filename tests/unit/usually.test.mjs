// The line under a course's record follows from the record above it, for every course in the catalog.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { indexCore } from '../../site/js/lib/data.js'; import { useSizes } from '../../site/js/lib/sizes.js'; import { aheadLine, seatsOf, usualOf } from '../../site/js/components/coursepane.js';
import { entryKind, entryWord } from '../../site/js/lib/catches.js'; import { units, workWords } from '../../site/js/lib/format.js'; import { halfOf } from '../../site/js/lib/planops.js';
const file = async (f) => JSON.parse(await readFile(new URL(`../../site/data/${f}`, import.meta.url), 'utf8')), D = indexCore(await file('core.json')); useSizes(await file('enrollment.json'));

test('“Usually” is said only of what more than half of the classes had, and of no seats that are gone', () => {
  for (const g of D.groups.filter((x) => x.off.length > 1)) {
    const u = usualOf(g, D, true), at = `${g.title}: ${u.text}`, most = (v, of, l = g.off) => l.filter((o) => of(o) === v).length * 2 > l.length, last = g.off.at(-1).t;
    assert.doesNotMatch(u.text, /undefined|null|, ,|Usually \.|  /, at);
    if (u.work) assert.ok(u.work === 'None' ? most('None', workWords) : most(u.work, workWords, g.off.filter((o) => workWords(o) !== 'None')), at);
    if (u.en) assert.ok(most(u.en, entryKind), at);
    if (u.seats) { const l = g.off.filter((o) => seatsOf(o, D)); assert.ok(most(u.seats, (o) => seatsOf(o, D), l) && l.some((o) => o.t === last && seatsOf(o, D) === u.seats), at); }
    if (!g.yl && !halfOf(g.id, D) && !/ or | to /.test(u.units)) assert.ok(most(u.units, units), at);
    const now = /\bIn ((?:Fall|Spring) \d+): ([^.]+)\./.exec(u.text); if (now) assert.ok(new Set(g.off.filter((o) => o.t === last).map((o) => `${u.work ?? workWords(o)}|${u.en ?? entryKind(o)}`)).size < 3, at);
  }
});
test('Criminal Law names no usual number of seats, and a first-year course is assigned and never open to anyone', () => {
  assert.doesNotMatch(usualOf(D.group.get('criminal-law-and-administration'), D, true).text, /seats|open to anyone/);
  for (const o of D.offerings.filter((x) => x.req.includes('first'))) assert.equal(entryWord(o), 'Assigned by the school');
  for (const g of ['contracts-i', 'constitutional-law-i', 'procedure-i']) assert.match(usualOf(D.group.get(g), D, true).text, /assigned by the school/);
});
test('the estimate for a yearlong course names only the semester it starts in', () => {
  for (const g of D.groups.filter((x) => x.yl?.from)) assert.doesNotMatch(aheadLine(g, D), new RegExp(`likely.* in ${g.yl.from === 'spring' ? 'Fall' : 'Spring'}`, 'i'), g.title);
});
