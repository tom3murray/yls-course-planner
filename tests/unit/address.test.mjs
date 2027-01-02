// Nobody types the address of the site: the workflow makes it from the name of the repository, so a move (docs/MOVING.md) changes no file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeMoved } from '../../scripts/moved.mjs';
import { addressed } from '../../scripts/address.mjs';
import { decodeShare } from '../../site/js/lib/share.js';
const root = fileURLToPath(new URL('../../', import.meta.url)), read = (f) => readFile(join(root, f), 'utf8'), NONE = 'https://site.invalid/';
const walk = async (d) => (await readdir(join(root, d), { withFileTypes: true })).flatMap((e) => (e.name.startsWith('node_modules') || e.name === '.git' || `${d}/${e.name}` === 'site/data' ? [] : [[e, d ? `${d}/${e.name}` : e.name]])).reduce(async (all, [e, f]) => [...await all, ...(e.isDirectory() ? await walk(f) : [f])], []);

test('site/index.html holds no address, only the places for it', async () => {
  const html = await read('site/index.html'); for (const x of [`<meta property="og:url" content="${NONE}">`, `<meta property="og:image" content="${NONE}og.png">`, `<link rel="help" href="${NONE}issues">`]) assert.ok(html.includes(x), x);
});
test('a fork or a new owner gets its own address', async () => {
  const html = await read('site/index.html');
  for (const site of ['https://new.github.io/plan', 'https://new.github.io/plan/']) { const h = addressed(html, site, 'https://github.com/new/plan'); assert.ok(h.includes('og:url" content="https://new.github.io/plan/"')); assert.ok(h.includes('content="https://new.github.io/plan/og.png"')); assert.ok(h.includes('<link rel="help" href="https://github.com/new/plan/issues">')); assert.equal(h.split('\n').length, html.split('\n').length); }
  assert.match(html, /data-go="next">Next semester</, 'no year is typed'); assert.match(addressed(html, 'https://a.test/', 'x', 'Fall 2031'), /data-go="next">Fall 2031</);
  assert.throws(() => addressed('<html>', 'https://a.test/', 'x'), /has no/);
});
/** The addresses of a site or a repository on GitHub in a text, without the made-up ones of the instructions and the tests. It looks for addresses and not for a name: an owner may be called yale, planner or courses. */
const addresses = (text) => [...text.matchAll(/\bhttps?:\/\/(?:([\w-]+)\.github\.io\b|github\.com\/([\w-]+)\/[\w.-]+)/gi)].filter(([all, a, b]) => !/^(old-owner|new-owner|new)$/i.test(a ?? b) && !/^https:\/\/github\.com\/new\/import$/.test(all)).map(([all]) => all);
test('no file of the site, the scripts, the workflows, the tests or the instructions says where the site is', async () => {
  const files = (await Promise.all(['site', 'scripts', 'scraper', 'tests', 'moved', '.github', 'docs'].map(walk))).flat().filter((f) => /\.(m?js|json|html|css|ya?ml|sh|py|webmanifest|svg|md)$/.test(f)).concat('README.md');
  assert.ok(files.length > 100); for (const f of files) assert.deepEqual(addresses(await read(f)), [], `${f} names an address. Take it from SITE_URL or REPO_URL, as scripts/address.mjs does, or from where the page is`);
  for (const owner of ['yale', 'planner', 'courses', 'yls-x']) for (const x of [`https://${owner}.github.io/plan/`, `https://github.com/${owner}/plan/issues`]) assert.equal(addresses(`see ${x}.`).length, 1, x); assert.deepEqual(addresses('courses at https://courses.law.yale.edu/, a planner for Yale'), []);
});
test('the page for the old address: complete, and never leading to itself', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'moved-'));
  try {
    const to = await writeMoved('https://new-owner.github.io/planner', dir), page = await readFile(join(dir, 'index.html'), 'utf8');
    assert.equal(to, 'https://new-owner.github.io/planner/'); assert.ok(page.includes(`<a id="new" href="${to}">${to}</a>`)); assert.doesNotMatch(page, /new\.address/); assert.doesNotMatch(page, /<(script|img|link)[^>]+(src|stylesheet)/);
    assert.equal(await readFile(join(dir, '404.html'), 'utf8'), page); assert.deepEqual((await readdir(dir)).sort(), ['404.html', 'index.html', 'sw.js']);
    for (const now of ['https://old-owner.github.io/planner', 'https://Old-Owner.github.io/planner/']) await assert.rejects(writeMoved('https://old-owner.github.io/planner', dir, now), /lead to itself/); await assert.rejects(writeMoved('http://a.example/', dir), /https/);
  } finally { await rm(dir, { recursive: true }); }
});
// The page at the old address may be years older than the site it sends people to, so these links must open for ever.
test('the page sends no longer link than the site reads', async () => { assert.equal((await read('moved/index.html')).match(/t\.length > (\d+)/)[1], (await read('site/js/lib/share.js')).match(/MAX_BACKUP = (\d+)/)[1]); });
test('a plan sent by the old address in January 2027 still opens', async () => {
  const s = { v: 1, profile: { start: '202603', grad: null, joint: false }, interest: {}, notes: { 'torts': 'Ask about the exam' }, sched: {}, bids: {}, plan: { 202603: [{ g: 'torts', u: 4 }] }, plans: { active: 0, list: [{ id: 'My plan', name: 'My plan', plan: null }] }, prefs: {} };
  const got = await decodeShare('0' + Buffer.from(JSON.stringify(['b', s, 2, 1798800000000])).toString('base64url'));
  assert.equal(got.kind, 'backup'); assert.equal(got.at, 1798800000000); assert.equal(got.state.notes.torts, 'Ask about the exam'); assert.deepEqual(got.state.plan, { 202603: [{ g: 'torts', u: 4 }] });
});
