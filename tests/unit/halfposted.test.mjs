// A term that is posted in part: what is not there yet proves nothing about the facts of the classes that are (collapsed in scripts/facts.mjs).
import './known.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { collapsed } from '../../scripts/facts.mjs'; import { signs } from '../../scripts/relations.mjs';
const at = (f) => JSON.parse(readFileSync(new URL('../fixtures/' + f, import.meta.url))), core = at('core.json'), G = new Map(core.groups.map((g) => [g.id, g])), desc = Object.fromEntries(core.terms.map(({ code }) => [code, at(`desc-${code}.json`)]));
const all = core.offerings.map((o) => ({ ...o, id: `${o.t}-${o.crn}` })), terms = core.terms.map((t) => t.code), ask = (l) => collapsed(l.map((o) => ({ t: o.t, o, s: signs(desc[o.t][o.crn], o, G.get(o.g)) })), terms), T = '202603', posted = (ok) => all.filter((o) => o.t <= T && (o.t !== T || ok(o)));
/** Without the classes that are not posted, a class has no other half either. */
const part = (ok) => { const l = posted(ok), here = new Set(l.filter((o) => o.t === T).map((o) => o.crn)); return l.map((o) => { if (o.t !== T || !o.pair) return o; const pair = o.pair.filter((c) => here.has(c)), { pair: _, ...rest } = o; return pair.length ? { ...rest, pair } : rest; }); };
test('a term without the fieldwork of its clinics, or without its first-term classes, makes no alarm', () => {
  assert.deepEqual(ask(part(() => true)), {});
  const some = (o) => !/fieldwork/i.test(o.title) && (/clinic|seminar/i.test(o.title) || +o.crn % 2); assert.deepEqual(ask(part(some)), {}); assert.deepEqual(ask(part((o) => !o.req.includes('first') && +o.crn % 3)), {});
  for (let k = 0; k < 6; k++) assert.deepEqual(ask(part((o) => (+o.crn * 7 + k) % 6 < 3)), {}, String(k));
});
test('a fact that is really read no more is still found out, also in such a term', () => {
  const half = (o) => +o.crn % 5 < 3, gone = (edit) => ask(part(half).map((o) => (o.t === T ? edit({ ...o }) : o)))[T] ?? [];
  assert.ok(gone((o) => ({ ...o, ev: 'Not stated' })).includes('ev')); assert.ok(gone((o) => ({ ...o, m: [] })).includes('time')); assert.ok(gone((o) => ({ ...o, prof: [] })).includes('prof'));
  const whole = (edit) => ask(part(() => true).map((o) => (o.t === T ? edit({ ...o }) : o)))[T] ?? []; assert.ok(whole(({ pair, ...o }) => o).includes('half')); assert.ok(whole((o) => ({ ...o, req: [] })).includes('first'));
});
