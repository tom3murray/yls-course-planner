// The address of the site is set once, in og:url of site/index.html, so that a move (docs/MOVING.md) means changing one file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addressIn, writeMoved } from '../../scripts/moved.mjs';
import { addressed } from '../../scripts/address.mjs';
import { decodeShare } from '../../site/js/lib/share.js';
const root = fileURLToPath(new URL('../../', import.meta.url)), read = (f) => readFile(join(root, f), 'utf8'), address = addressIn(await read('site/index.html')), [, owner, repo] = address?.match(/^https:\/\/([\w-]+)\.github\.io\/([\w.-]+)\/$/) ?? [];
const walk = async (d) => (await readdir(join(root, d), { withFileTypes: true })).flatMap((e) => (e.name.startsWith('node_modules') || e.name === '.git' || `${d}/${e.name}` === 'site/data' ? [] : [[e, d ? `${d}/${e.name}` : e.name]])).reduce(async (all, [e, f]) => [...await all, ...(e.isDirectory() ? await walk(f) : [f])], []);

test('og:url in site/index.html is the address, and the preview picture is under it', async () => {
  assert.ok(owner, `og:url must look like https://<owner>.github.io/<repository>/ with a slash at the end, and is ${address}`);
  assert.ok((await read('site/index.html')).includes(`<meta property="og:image" content="${address}og.png">`), `og:image must be ${address}og.png`);
});
test('a fork or a new owner gets its own address', async () => {
  const html = await read('site/index.html');
  for (const site of ['https://new.github.io/plan', 'https://new.github.io/plan/']) { const h = addressed(html, site, 'https://github.com/new/plan'); assert.ok(h.includes('og:url" content="https://new.github.io/plan/"')); assert.ok(h.includes('content="https://new.github.io/plan/og.png"')); assert.ok(h.includes('<link rel="help" href="https://github.com/new/plan/issues">')); assert.equal(h.split('\n').length, html.split('\n').length); }
  assert.match(html, /data-go="next">Next semester</, 'no year is typed'); assert.match(addressed(html, 'https://a.test/', 'x', 'Fall 2031'), /data-go="next">Fall 2031</);
  assert.throws(() => addressed('<html>', 'https://a.test/', 'x'), /has no/);
});
test('no other file of the site, the scripts, the workflows or the tests says where the site is', async () => {
  const own = new RegExp(`\\b${owner}\\b`, 'i'), files = (await Promise.all(['site', 'scripts', 'scraper', 'tests', 'moved', '.github'].map(walk))).flat().filter((f) => /\.(m?js|json|html|css|ya?ml|sh|py|webmanifest|svg)$/.test(f) && f !== 'site/index.html');
  assert.ok(files.length > 100); for (const f of files) assert.doesNotMatch(await read(f), own, `${f} names the account. Take the address from og:url in site/index.html, or from where the page is`);
  assert.equal((await read('site/index.html')).match(new RegExp(owner, 'gi')).length, 3, 'og:url, og:image and the page for reports only');
});
test('a text that gives the address gives the right one', async () => {
  for (const f of ['README.md', ...(await walk('docs')).filter((x) => x.endsWith('.md'))]) for (const [link] of (await read(f)).matchAll(new RegExp(`https://[\\w-]+\\.github\\.io/${repo}/`, 'g'))) if (!/\/\/(old|new)-owner\./.test(link)) assert.equal(link, address, f);
});
test('the page for the old address: complete, and never leading to itself', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'moved-'));
  try {
    const to = await writeMoved('https://new-owner.github.io/planner', dir), page = await readFile(join(dir, 'index.html'), 'utf8');
    assert.equal(to, 'https://new-owner.github.io/planner/'); assert.ok(page.includes(`<a id="new" href="${to}">${to}</a>`)); assert.doesNotMatch(page, /new\.address/); assert.doesNotMatch(page, /<(script|img|link)[^>]+(src|stylesheet)/);
    assert.equal(await readFile(join(dir, '404.html'), 'utf8'), page); assert.deepEqual((await readdir(dir)).sort(), ['404.html', 'index.html', 'sw.js']);
    await assert.rejects(writeMoved(address, dir), /lead to itself/); await assert.rejects(writeMoved('http://a.example/', dir), /https/);
  } finally { await rm(dir, { recursive: true }); }
});
// The page at the old address may be years older than the site it sends people to, so these links must open for ever.
test('the page sends no longer link than the site reads', async () => { assert.equal((await read('moved/index.html')).match(/t\.length > (\d+)/)[1], (await read('site/js/lib/share.js')).match(/MAX_BACKUP = (\d+)/)[1]); });
test('a plan sent by the old address in January 2027 still opens', async () => {
  const s = { v: 1, profile: { start: '202603', grad: null, joint: false }, interest: {}, notes: { 'torts': 'Ask about the exam' }, sched: {}, bids: {}, plan: { 202603: [{ g: 'torts', u: 4 }] }, plans: { active: 0, list: [{ id: 'My plan', name: 'My plan', plan: null }] }, prefs: {} };
  const got = await decodeShare('0' + Buffer.from(JSON.stringify(['b', s, 2, 1798800000000])).toString('base64url'));
  assert.equal(got.kind, 'backup'); assert.equal(got.at, 1798800000000); assert.equal(got.state.notes.torts, 'Ask about the exam'); assert.deepEqual(got.state.plan, { 202603: [{ g: 'torts', u: 4 }] });
});
