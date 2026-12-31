// Loading the course list (site/js/lib/data.js). All names are invented.
import test from 'node:test';
import assert from 'node:assert/strict';

const core = (title) => ({ next: '202701', terms: [{ code: '202701' }], offerings: [{ t: '202701', crn: '1', g: 'x', title, prof: [] }], groups: [{ id: 'x', title }], profs: [] });
const waiting = []; globalThis.fetch = () => new Promise((ok, no) => waiting.push({ send: (title) => ok({ ok: true, json: async () => core(title) }), fail: () => no(new Error('offline')) }));
const data = await import('../../site/js/lib/data.js');

test('an older answer that arrives late does not take the place of a newer list', async () => {
  const first = data.loadAll(), again = data.loadAll(true); waiting[1].send('New name'); await again; assert.equal(data.D.group.get('x').title, 'New name');
  waiting[0].send('Old name'); await first; assert.equal(data.D.group.get('x').title, 'New name');
});
test('an older request that fails does not throw away the newer one', async () => {
  const first = data.loadAll(true), again = data.loadAll(true); waiting.at(-2).fail(); await assert.rejects(first); assert.equal(data.loadAll(), again);
  waiting.at(-1).send('Third name'); await again; assert.equal(data.D.group.get('x').title, 'Third name'); assert.equal(waiting.length, 4);
});
