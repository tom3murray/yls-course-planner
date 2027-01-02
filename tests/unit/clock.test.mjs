// One clock for the whole site: the server's. A device that is a few days off must not show another stage of bidding, or another "today".
import './known.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { clock, setClock, yaleDay } from '../../site/js/lib/format.js'; import { askTime, loadJSON } from '../../site/js/lib/data.js'; import { phaseFor, stageLine } from '../../site/js/lib/bids.js'; import { came } from '../../site/js/lib/dates.js'; import { visit } from '../../site/js/lib/changelist.js';
const DAY = 864e5, real = Date.now, noon = Date.parse('2027-07-08T16:00:00Z'), worker = (on) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: on ? { serviceWorker: { controller: {} } } : {} });
/** The device shows a time that is so many days off. age: how old the answer is that it gets, in days. */
const device = (t, off, { age = 0, kept = false } = {}) => { Date.now = () => noon + off * DAY; setClock(Date.now(), true); worker(kept); globalThis.fetch = async (url, how) => ({ ok: true, headers: new Headers({ date: new Date(noon - (how?.method === 'HEAD' ? 0 : age) * DAY).toUTCString() }), json: async () => ({}) }); t.after(() => { Date.now = real; setClock(real(), true); }); };
test('a clock that is 1 to 7 days off shows the day and the stage of the server', async (t) => {
  came.enroll['202703'] = { bidding: ['2027-06-28', '2027-07-08'], adddrop: ['2027-08-24', '2027-09-03'] }; t.after(() => { delete came.enroll['202703']; });
  for (const off of [-7, -3, -1, 1, 3, 7]) { device(t, off); await loadJSON('next.json'); assert.equal(yaleDay(), '2027-07-08', String(off)); assert.equal(phaseFor('202703').id, 'bidding', 'also where nobody names a day'); assert.match(stageLine('202703'), /^Bidding is open/); Date.now = real; }
});
test('a saved answer only says that it is not earlier, and then the server is asked', async (t) => {
  device(t, 3, { age: 2, kept: true }); await loadJSON('next.json'); assert.equal(yaleDay(), '2027-07-11', 'an old answer proves nothing against a later day'); assert.equal(await askTime(), true); assert.equal(yaleDay(), '2027-07-08'); assert.equal(await askTime(), false);
  device(t, -5, { age: 1, kept: true }); await loadJSON('next.json'); assert.equal(yaleDay(), '2027-07-07', 'nearer, without asking');
});
test('without a connection the clock of the device stands, and minutes are left alone', async (t) => {
  device(t, 2); globalThis.fetch = async () => { throw new Error('offline'); }; assert.equal(await askTime(), false); assert.equal(yaleDay(), '2027-07-10');
  device(t, 0.005); await loadJSON('next.json'); assert.equal(clock(), Date.now());
});
test('no page takes its day from anywhere else', () => {
  const ok = { 'app.js': 2, 'lib/uptodate.js': 5, 'lib/format.js': 1, 'lib/store.js': 1, 'lib/copied.js': 1, 'lib/changelist.js': 1, 'views/mydata.js': 1 }; // spans of time on this device, and whether a year has to be named
  for (const [f, n] of Object.entries(ok)) assert.ok((readFileSync(new URL('../../site/js/' + f, import.meta.url), 'utf8').match(/Date\.now\(\)/g) ?? []).length <= n, f); for (const f of ['lib/bids.js', 'lib/dates.js', 'lib/paper.js', 'components/age.js', 'components/seats.js', 'views/next.js']) assert.doesNotMatch(readFileSync(new URL('../../site/js/' + f, import.meta.url), 'utf8'), /Date\.now|new Date\(\)/, f);
  let s = { prefs: {} }; visit({ get: () => s, update: (_, fn) => fn(s) }, [], { next: '202703' }); assert.ok(Math.abs(s.prefs.changes.on - clock()) < 1000);
});
