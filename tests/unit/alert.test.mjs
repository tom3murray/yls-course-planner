import test from 'node:test'; import assert from 'node:assert/strict';
import { alert, health } from '../../scripts/alert.mjs'; import { say, CAUSES } from '../../scraper/causes.mjs';
const fake = () => { const calls = []; let issue = null; const gh = (...a) => { calls.push(a[0] + ' ' + a[1]); const body = a[a.indexOf('--body') + 1]; if (a[1] === 'list') return JSON.stringify(issue ? [issue] : []); if (a[0] === 'issue' && a[1] === 'create') issue = { number: 7, body, comments: [] }; if (a[1] === 'comment') issue.comments.push({ body }); if (a[1] === 'close') issue = null; return ''; }; return { gh, calls, issue: () => issue }; };
test('one issue: opened once, commented only when the cause changes, closed on recovery', () => {
  const f = fake(), down = { ok: false, ...say('down', 'error 500') };
  assert.equal(alert({ ok: true, cause: null }, f.gh), 'nothing to do'); assert.equal(alert(down, f.gh), 'opened'); assert.equal(alert(down, f.gh), 'already reported');
  assert.match(f.issue().body, /What to do/); assert.equal(alert({ ok: false, ...say('login') }, f.gh), 'cause changed, commented'); assert.equal(alert({ ok: false, ...say('login') }, f.gh), 'already reported');
  assert.equal(alert({ ok: true, cause: null, held: true }, f.gh), 'nothing to do'); assert.equal(alert({ ok: true, cause: null }, f.gh, { only: ['stale'] }), 'nothing to do');
  assert.equal(alert({ ok: true, cause: null }, f.gh), 'closed'); assert.equal(f.issue(), null); assert.equal(f.calls.filter((c) => c === 'issue create').length, 1);
});
test('every cause says what to do, without em dashes', () => { for (const [t, d] of Object.values(CAUSES)) { assert.ok(t && d.length > 30); assert.doesNotMatch(t + d, /—/); } });
test('the weekly check sees an old, damaged or missing course list', async () => {
  const core = { checkedAt: '2027-01-01T00:00:00Z', next: '202701', terms: [{ code: '202701' }], offerings: [{}] }, get = (b, ok = true) => async () => ({ ok, status: ok ? 200 : 404, json: async () => b }), at = Date.parse('2027-01-02T00:00:00Z');
  assert.equal((await health('https://x.test/', at, get(core))).cause, null); assert.equal((await health('https://x.test/', at + 9e8, get(core))).cause, 'stale');
  assert.equal((await health('https://x.test/', at, get({}))).cause, 'site'); assert.equal((await health('https://x.test/', at, get(core, false))).cause, 'site');
});
