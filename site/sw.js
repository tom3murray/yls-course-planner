// Offline copy and instant repeat visits.
// - Code (HTML, JS, CSS, fonts) is served as ONE version: a complete snapshot, found by following index.html's links
//   and each module's imports, so new files need no list here. After a page opens, the snapshot is checked against
//   the server in the background; a changed one is used from the next load. A page keeps its version until reloaded.
// - In doubt the server comes first, and the snapshot only when it does not answer: no check has gone through for a week (a file is missing
//   there, the site has moved, a long absence), part of the snapshot is gone, or the page said that it could not open.
// - Nothing here may stand between a student and the site: what cannot be saved is still passed on, and an error here means the network answers.
// - The course list, and the files of finished terms, are answered from the saved copy at once when it was fetched within a day.
//   The newest is downloaded at the same time and the page is told if it differs, so what it shows is never left behind.
//   An older copy, and every other file in data/, is network first, falling back to the saved copy when offline or slow.
const PREFIX = 'ylscp-', DATA = PREFIX + 'data-v1', META = PREFIX + 'meta', TIMEOUT = 2500, DAY = 864e5, WEEK = 7 * DAY;
const ROOT = new URL('./', self.location.href).href;
const INDEX = ROOT + 'index.html';

let statePromise;
const state = () => (statePromise ??= caches.open(META).then(async (c) => (await (await c.match(ROOT + '__state'))?.json()) ?? { current: null, clients: {} }).catch((e) => { statePromise = null; throw e; }));
const save = async () => { const s = await state(); await (await caches.open(META)).put(ROOT + '__state', new Response(JSON.stringify(s))); };
const hex = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const within = (at, ms) => Math.abs(Date.now() - at) < ms; // also false for a time that a wrong clock put far ahead, and for none at all
const soon = (answer) => { let timer; return Promise.race([answer.catch(() => null), new Promise((done) => { timer = setTimeout(done, TIMEOUT, null); })]).finally(() => clearTimeout(timer)); };
const tell = async (msg, filter) => { for (const c of await clients.matchAll({ type: 'window' })) if (!filter || filter(c.id)) c.postMessage(msg); };

function links(url, text) {
  const found = [];
  const add = (re) => { for (const m of text.matchAll(re)) found.push(new URL(m[1], url).href); };
  if (url.endsWith('.html')) add(/<(?:link|script)\b[^>]*?(?:href|src)="((?!data\/|#|https?:)[^"]+\.(?:js|mjs|css|woff2|svg|png|webmanifest))"/g);
  else if (/\.m?js$/.test(url)) add(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\bnew URL\((?=['"][^'"]+\.css))['"](\.{1,2}\/[^'"]+)['"]/g);
  else if (url.endsWith('.css')) add(/url\(\s*['"]?((?!data:|https?:)[^'")]+)['"]?\s*\)/g);
  return found.filter((u) => u.startsWith(ROOT));
}

// A sign-in page may answer for any address: a script has to be one, and our page is known by the scripts it starts.
const isJS = (url) => /\.m?js$/.test(url), right = (url, r) => r.ok && (!isJS(url) || /javascript/.test(r.headers.get('content-type')));

// Every code file, read either as the server has it now ('no-cache') or as this browser already holds it ('force-cache').
async function collect(cache) {
  const files = new Map(), queue = [INDEX], seen = new Set(queue);
  while (queue.length) {
    await Promise.all(queue.splice(0, 8).map(async (url) => {
      const r = await fetch(url, { cache });
      if (!right(url, r)) throw new Error(url + ' ' + r.status);
      const body = await r.arrayBuffer(), type = r.headers.get('content-type') ?? '';
      const text = /\.(html|m?js|css)$/.test(url) ? new TextDecoder().decode(body) : '';
      files.set(url, { body, type, print: url + '\n' + (text || body.byteLength) });
      const next = links(url, text); if (url === INDEX && !next.some(isJS)) throw new Error('this is not the planner');
      for (const u of next) if (!seen.has(u)) { seen.add(u); queue.push(u); }
    }));
  }
  return { files, name: PREFIX + 'code-' + (await hex([...files.keys()].sort().map((u) => files.get(u).print).join('\n'))).slice(0, 16) };
}
// Is the snapshot all there, and did the last check that went through happen lately? `size` is missing in what older workers noted.
const whole = async (name, size = 1) => (await (await caches.open(name)).keys()).length >= size;
const sure = async (s) => within(s.checked, WEEK) && whole(s.current, s.size);
let checking;
// Download the whole code set; if it differs from the saved one, save it and make it current. All or nothing.
const snapshot = () => (checking ??= (async () => {
  const s = await state();
  const { files, name } = await collect('no-cache'), done = () => { s.checked = Date.now(); s.size = files.size; s.current = name; return save(); };
  if (s.current === name && await whole(name, files.size)) { await done(); return false; } // one that the browser threw away, or a part of it, is filled again
  // no-store: a page that comes back with the Back button must not mix files the browser kept with those of a newer version.
  // A new version may be going live at this very moment. Keep it only when two downloads in a row are the same.
  const again = await collect('no-cache');
  if (again.name !== name) throw new Error('the site is being updated');
  const c = await caches.open(name);
  try { await Promise.all([...files].map(([url, f]) => c.put(url, new Response(f.body, { headers: { 'content-type': f.type, ...(!url.endsWith('.html') && { 'cache-control': 'no-store' }) } })))); }
  catch (e) { if (s.current !== name) await caches.delete(name); throw e; } // storage is full: half a version only takes up room
  const had = !!s.current && s.current !== name; await done();
  return had;
})().finally(() => { checking = null; }));

// Drop code versions that neither the newest page nor any open page uses.
async function clean() {
  const s = await state(), open = new Set((await clients.matchAll({ type: 'window', includeUncontrolled: true })).map((c) => c.id));
  for (const [id, c] of Object.entries(s.clients)) if (!open.has(id) && !within(c.at, 60e3)) delete s.clients[id];
  const keep = new Set([DATA, META, s.current, ...Object.values(s.clients).map((c) => c.v)]);
  for (const n of await caches.keys()) if (n.startsWith(PREFIX) && !keep.has(n)) await caches.delete(n);
  await save();
}

// id: the page that has just opened. If it came from the server, that is the version found now.
async function refreshCode(id) {
  const changed = await snapshot(), s = await state(); if (s.clients[id]?.v === null) s.clients[id].v = s.current;
  if (changed) await tell({ type: 'code' }, (c) => s.clients[c]?.v !== s.current);
  await clean();
}

// Never keep a broken answer: an error page, half a file, or a course list without courses.
async function sound(url, res) {
  if (!res.ok) return false;
  if (!url.endsWith('.json')) return true;
  try {
    const j = await res.clone().json();
    if (!LIST.test(url)) return !!j && typeof j === 'object';
    return ['terms', 'offerings', 'groups', 'profs'].every((k) => Array.isArray(j[k]) && j[k].length > 0) && j.terms.some((t) => t.code === j.next) && j.offerings.some((o) => o.t === j.next && o.crn && o.title);
  } catch { return false; }
}

// What the course list says, apart from when it was built and checked, so that only real changes are announced.
async function signature(res) {
  let when = ''; const what = await hex((await res.text()).replace(/"builtAt":"[^"]*",?/, '').replace(/"(checkedAt|examsCheckedAt)":"[^"]*",?/g, (m) => { when += m; return ''; }));
  return { what, when };
}

async function download(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (await sound(url, res)) { const copy = res.clone(); await caches.open(DATA).then((c) => c.put(url, copy).catch(() => c.delete(url))).catch(() => {}); return res; } // storage is full: without the older copy, or the page would be told of news again and again
  return res.ok ? new Response('The file did not arrive whole', { status: 502 }) : res;
}

const LIST = /\/(core|next)\.json$/, SETTLED = /\/(core|next|enrollment|old-courses)\.json$/;
const young = (res) => Date.now() - Date.parse(res.headers.get('date')) < DAY; // when the server sent it, or last confirmed it

// A saved copy answers at once if it may (see the top), or if the network is down or takes longer than TIMEOUT. The download carries on.
async function data(event, url) {
  const saved = await (await caches.open(DATA)).match(url);
  const net = download(url);
  const isCore = url.endsWith('/core.json');
  if (!saved) {
    const res = await net;
    if (isCore && res.ok) event.waitUntil(served(event.clientId, res.clone()));
    return res;
  }
  const first = SETTLED.test(url) && young(saved) && !event.request.url.endsWith('?now') ? null : await soon(net.then((r) => (r.ok ? r : null))); // ?now: an open page asks whether its list is still the newest
  const out = first ?? saved;
  if (isCore) {
    const sent = served(event.clientId, out.clone());
    // If the saved copy was sent, say so when a newer course list does arrive.
    event.waitUntil(first ? sent : sent.then(async () => { const r = await net; if (r.ok) await compare(event.clientId, r.clone()); }).catch(() => {}));
  } else event.waitUntil(net.catch(() => {}));
  return out;
}
async function served(id, res) {
  if (!id) return;
  const sig = await signature(res), s = await state();
  s.clients[id] = { ...s.clients[id], sig, at: Date.now() };
  await save().catch(() => {});
}
async function compare(id, res) {
  const had = (await state()).clients[id]?.sig, now = await signature(res); if (!had?.what) return;
  if (had.what !== now.what || had.when !== now.when) await tell({ type: had.what === now.what ? 'checked' : 'data' }, (c) => c === id);
}

// The page as the server has it now. null: it does not come soon, or it could not open there, because a script it starts with is missing.
// A page of another kind is shown as it is: a sign-in page, or the word that the site has moved.
const newest = (req) => soon((async () => {
  const res = await fetch(req, { cache: 'no-cache' }); if (res.type === 'opaqueredirect') return res; if (!res.ok) return null;
  const scripts = links(INDEX, await res.clone().text()).filter(isJS);
  return (await Promise.all(scripts.map(async (u) => right(u, await fetch(u, { cache: 'no-cache' }))))).every(Boolean) ? res : null;
})());

// clients[id].v: the saved version a page runs on; null for a page that came from the server, which gets all its files from there.
async function code(event, url) {
  const s = await state(), nav = event.request.mode === 'navigate', id = nav ? event.resultingClientId : event.clientId;
  // A page that opened without this worker, and whose version is not known to match the saved one, stays on the network.
  let version = nav ? s.current : s.clients[id]?.v, res;
  if (nav) {
    event.waitUntil(new Promise((done) => setTimeout(done, 1500)).then(() => refreshCode(id)).catch(() => {}));
    if (version && !(await sure(s)) && (res = await newest(event.request))) version = null;
    if (id) { s.clients[id] = { v: version, at: Date.now() }; event.waitUntil(save().catch(() => {})); }
  }
  res ??= version && (await (await caches.open(version)).match(nav && url === ROOT ? INDEX : url));
  if (res || version !== null) return res || fetch(event.request);
  res = await fetch(event.request, { cache: 'no-cache' }); // and the browser may not keep a file for the next page, which could be of another version
  return !nav && right(url, res) ? new Response(res.body, { headers: { 'content-type': res.headers.get('content-type') ?? '', 'cache-control': 'no-store' } }) : res;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // Pages already open got their files from the browser's cache. Look at those before asking the server again.
    const first = !(await state()).current, held = first && await collect('force-cache').then((c) => c.name, () => null);
    if (first) await snapshot().catch(() => {}); // later ones are checked and announced when a page opens. A file may be missing there. This worker is needed all the same, and every visit tries again
    if (held && (await state()).current) { const s = await state(); s.adopt = held === s.current; await save(); }
    // Save the course list too, so the first visit is enough to work offline.
    await Promise.allSettled(['core', 'next'].map((f) => download(`${ROOT}data/${f}.json`)));
  })().catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  statePromise = null; const s = await state(), fresh = []; // the worker before this one may have written since
  if ('adopt' in s) { // first visit: pages that run exactly the saved version may use it at once, others are offered a reload
    for (const c of await clients.matchAll({ type: 'window', includeUncontrolled: true })) if (!s.clients[c.id]) { fresh.push(c.id); if (s.adopt) s.clients[c.id] = { v: s.current, at: Date.now() }; }
    const same = s.adopt; delete s.adopt; await save();
    if (!same) { await clients.claim(); await tell({ type: 'code' }, (id) => fresh.includes(id)); }
  }
  await clean().catch(() => {}); await clients.claim();
})()));
self.addEventListener('message', (event) => {
  const type = event.data?.type; if (!event.source) return; // a page of another version may say what this worker does not know, and the other way round: both let it pass
  if (type === 'check') event.waitUntil(Promise.allSettled([refreshCode(), download(ROOT + 'data/core.json').then((r) => r.ok && compare(event.source.id, r.clone()))]));
  if (type === 'failed') event.waitUntil(state().then((s) => { s.checked = 0; return save(); }).catch(() => {}));
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method === 'HEAD' && req.url.startsWith(ROOT)) return event.respondWith(fetch(req).catch(() => new Response(null, { status: 204 }))); // the page asks for the time (lib/data.js). Offline nobody knows it, which is no failure
  if (req.method !== 'GET' || !req.url.startsWith(ROOT)) return;
  const url = req.url.split('#')[0].split('?')[0];
  if (url.startsWith(ROOT + 'data/')) event.respondWith(data(event, url).catch(() => fetch(req)));
  else if (req.mode !== 'navigate' || url === ROOT || url === INDEX) event.respondWith(code(event, url).catch(() => fetch(req)));
});
