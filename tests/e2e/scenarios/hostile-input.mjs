import { assert, KEY, next, data, sample, nav, mainText } from '../helpers.mjs';

const bad = /Something went wrong here|did not load|\bundefined\b|\[object Object\]|\bNaN\b/;
const routes = ['', 'next', 'plan', 'courses', 'bid', 'changes', 'data', `course/${sample().group}`, `prof/${sample().prof}`];
async function sweep(t, s, label) {
  for (const r of routes) {
    await nav(s.page, r);
    const h1 = await s.page.locator('main h1').count(), text = await mainText(s.page);
    if (h1 !== 1 || bad.test(text)) t.note(`${label} #/${r}: ${h1} h1, "${text.match(bad)?.[0] ?? ''}" ${text.slice(0, 80).replace(/\n/g, ' ')}`);
  }
}
const garbage = {
  'not JSON': '{{{ nope', 'JSON null': 'null', 'a number': '42',
  'wrong types': JSON.stringify({ v: 1, profile: 'x', interest: [1], notes: 5, sched: 'x', bids: null, plan: [], prefs: 'x' }),
  'broken insides': JSON.stringify({ v: 1, profile: { start: 'banana', grad: 7 }, interest: { 'no-such-course': 'must', x: 99 }, notes: { x: null }, sched: { [next]: { active: 9, list: null } }, bids: { [next]: 5 }, plan: { [next]: null, 202703: [null, 5, {}, { g: 'gone' }] }, prefs: { next: { days: 'x', q: 5 }, plan: 3 } }),
  'unknown ids': JSON.stringify({ v: 1, profile: { start: '202603', grad: '202901' }, interest: { gone: 'want' }, notes: {}, sched: { [next]: { active: 0, list: [{ name: 'A', picks: ['99999', 'abc'] }, { name: 'B', picks: [] }, { name: 'C', picks: [] }] } }, bids: {}, plan: { [next]: [{ g: 'gone', crn: '1' }] }, prefs: {} }),
};

const tests = {};
for (const [name, raw] of Object.entries(garbage)) {
  tests[`saved data that is ${name} never breaks a page`] = async (t) => {
    const s = await t.open({ raw });
    await s.goto();
    await sweep(t, s, name);
  };
}
tests['unknown routes and ids show a helpful page'] = async (t) => {
  const s = await t.open();
  await s.goto('nonsense');
  for (const r of ['nonsense', 'course/none', 'prof/none', 'course', 'prof', 'course/%E0%A4%A', 'prof/<img src=x onerror=alert(1)>', 'next/extra/bits', '__proto__', 'constructor', 's', 's/']) {
    await nav(s.page, r);
    const h1 = await s.page.locator('main h1').count(), text = await mainText(s.page);
    if (h1 !== 1 || /went wrong|\bundefined\b|\[object/.test(text)) t.note(`#/${r}: ${h1} h1, ${text.slice(0, 80).replace(/\n/g, ' ')}`);
  }
};
tests['damaged and hostile share links are refused politely'] = async (t) => {
  const s = await t.open();
  await s.goto();
  const zip = async (o) => s.page.evaluate(async (j) => { const b = new Uint8Array(await new Response(new Blob([j]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, JSON.stringify(o));
  const { encodeShare } = await import('../../../site/js/lib/share.js');
  const hostile = [
    { v: 1, k: 'schedule', t: next, crns: ['<img src=x onerror=alert(1)>'] }, { v: 1, kind: 'schedule', term: next, picks: 'x' }, { v: 1, kind: 'plan', plan: { [next]: [null, { g: '__proto__' }] } }, { kind: 'plan', plan: null }, null, [], 'x', { a: 'b'.repeat(50000) },
  ];
  const links = ['x', '!!!!', 'AAAA', '1.' + 'A'.repeat(200), 'z'.repeat(5000)];
  for (const h of hostile) { links.push(await zip(h)); try { links.push(await encodeShare(h)); } catch {} }
  for (const l of links.filter(Boolean)) {
    await nav(s.page, 's/' + l);
    const h1 = await s.page.locator('main h1').count(), text = await mainText(s.page);
    if (h1 !== 1 || /went wrong|\bundefined\b|\[object|Loading/.test(text)) t.note(`s/${l.slice(0, 40)}: ${h1} h1, ${text.slice(0, 80).replace(/\n/g, ' ')}`);
  }
};
export default tests;
