// A title, an id or a label from the catalog may be a word that every object in JavaScript already has: "Constructor".
import test from 'node:test'; import assert from 'node:assert/strict'; import './known.mjs';
import { indexCore } from '../../site/js/lib/data.js'; import { blank, follow } from '../../site/js/lib/store.js'; import { inMap, twoNames, wayWord } from '../../site/js/lib/format.js';
import { shortTitle, nicks } from '../../site/js/components/week.js'; import { assignTones, tonesFor, ORDER } from '../../site/js/lib/tones.js'; import { isBlackLetter } from '../../site/js/lib/blackletter.js';
import { bothSay, workLine } from '../../site/js/components/details.js'; import { wayIn } from '../../site/js/lib/bids.js';
const ODD = ['constructor', 'toString', '__proto__', 'valueOf', 'hasOwnProperty'], code = /function|native|\[object/;
test('a word that every object has is not found in a table, and what stands there is', () => {
  for (const k of ODD) { assert.equal(inMap({}, k), undefined); assert.equal(inMap(undefined, k), undefined); } assert.equal(inMap({ constructor: 'a note' }, 'constructor'), 'a note');
});
test('a course named like that reads as its own name on the week, has a color, and no mark or note of its own', () => {
  for (const title of ['Constructor', 'toString', '__proto__', 'The Constructor and valueOf']) assert.doesNotMatch(shortTitle(title), code);
  assert.equal(shortTitle('Constructor'), 'Constructor'); const o = { crn: '1', g: 'constructor', title: 'Constructor', prof: ['toString'] }; assert.equal(nicks([o]).get(o), 'Constructor');
  for (const g of ODD.filter((x) => x !== '__proto__')) { // an id is made of small letters and hyphens, so this one cannot be
    const x = { g: { 1: g, 2: 'evidence' }, list: [{ picks: ['1', '2'] }] }; assignTones(x); assert.ok(ORDER.includes(x.c[g]), g); assert.notEqual(x.c[g], x.c.evidence); assert.ok(ORDER.includes(tonesFor([{ g }], {}).get(g)));
    assert.equal(isBlackLetter({ id: g, title: 'Constructor', off: [] }, blank()).userSet, false);
    const s = blank(); s.notes.old = 'mine'; follow(s, (id) => (id === 'old' ? g : null)); assert.equal(s.notes[g], 'mine', 'a note that follows its course takes nothing with it');
  }
});
test('the catalog’s own words for enrolling and for the work are shown as they are', () => {
  for (const w of ['constructor', 'toString']) { assert.equal(wayWord(w), w); const o = { t: '202701', crn: '1', g: 'x', title: 'X', prof: [], req: [], m: [], en: w, ev: w, evc: w }; assert.doesNotMatch(String(wayIn(o, { status: undefined, state: blank() })), code); assert.doesNotMatch(`${bothSay(o)} ${workLine(o, { ...o, t: '202601' }, null)}`, code); }
});
test('a card names two professors of a finished class, and never eight', () => {
  const l = ['Ann Able', 'Bo Scott Morton', 'Cy Dee', 'Di Eff']; assert.equal(twoNames(l), 'Able, Scott Morton and others'); assert.equal(twoNames(l.slice(0, 2)), 'Able and Scott Morton'); assert.equal(twoNames(l.slice(0, 1)), 'Able'); assert.equal(twoNames([]), '');
});
