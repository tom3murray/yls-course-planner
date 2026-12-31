// Offline copy and instant repeat visits.
// - Code (HTML, JS, CSS, fonts) is served as ONE version: a complete snapshot, found by following index.html's links
//   and each module's imports, so new files need no list here. After a page opens, the snapshot is checked against
//   the server in the background; a changed one is used from the next load. A page keeps its version until reloaded.
// - The course list, and the files of finished terms, are answered from the saved copy at once when it was fetched within a day.
//   The newest is downloaded at the same time and the page is told if it differs, so what it shows is never left behind.
//   An older copy, and every other file in data/, is network first, falling back to the saved copy when offline or slow.
const PREFIX = 'ylscp-', DATA = PREFIX + 'data-v1', META = PREFIX + 'meta', TIMEOUT = 2500, DAY = 864e5;
const ROOT = new URL('./', self.location.href).href;
const INDEX = ROOT + 'index.html';

let statePromise;
const state = () => (statePromise ??= caches.open(META).then(async (c) => (await (await c.match(ROOT + '__state'))?.json()) ?? { current: null, clients: {} }).catch((e) => { statePromise = null; throw e; }));
const save = async () => { const s = await state(); await (await caches.open(META)).put(ROOT + '__state', new Response(JSON.stringify(s))); };
const hex = async (text) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const tell = async (msg, filter) => { for (const c of await clients.matchAll({ type: 'window' })) if (!filter || filter(c.id)) c.postMessage(msg); };

function links(url, text) {
  const found = [];
  const add = (re) => { for (const m of text.matchAll(re)) found.push(new URL(m[1], url).href); };
  if (url.endsWith('.html')) add(/<(?:link|script)\b[^>]*?(?:href|src)="((?!data\/|#|https?:)[^"]+\.(?:js|mjs|css|woff2|svg|png|webmanifest))"/g);
  else if (/\.m?js$/.test(url)) add(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\bnew URL\((?=['"][^'"]+\.css))['"](\.{1,2}\/[^'"]+)['"]/g);
  else if (url.endsWith('.css')) add(/url\(\s*['"]?((?!data:|https?:)[^'")]+)['"]?\s*\)/g);
  return found.filter((u) => u.startsWith(ROOT));
}

// Every code file, read either as the server has it now ('no-cache') or as this browser already holds it ('force-cache').
async function collect(cache) {
  const files = new Map(), queue = [INDEX], seen = new Set(queue);
  while (queue.length) {
    await Promise.all(queue.splice(0, 8).map(async (url) => {
      const r = await fetch(url, { cache });
      if (!r.ok) throw new Error(url + ' ' + r.status);
      const body = await r.arrayBuffer(), type = r.headers.get('content-type') ?? '';
      const text = /\.(html|m?js|css)$/.test(url) ? new TextDecoder().decode(body) : '';
      files.set(url, { body, type, print: url + '\n' + (text || body.byteLength) });
      for (const u of links(url, text)) if (!seen.has(u)) { seen.add(u); queue.push(u); }
    }));
  }
  return { files, name: PREFIX + 'code-' + (await hex([...files.keys()].sort().map((u) => files.get(u).print).join('\n'))).slice(0, 16) };
}
let checking;
// Download the whole code set; if it differs from the saved one, save it and make it current. All or nothing.
const snapshot = () => (checking ??= (async () => {
  const s = await state();
  let { files, name } = await collect('no-cache');
  if (s.current === name && (await (await caches.open(name)).match(INDEX))) return false; // an empty one, left when the browser or another worker threw it away, is filled again
  // A new version may be going live at this very moment. Keep it only when two downloads in a row are the same.
  const again = await collect('no-cache');
  if (again.name !== name) throw new Error('the site is being updated');
  const c = await caches.open(name);
  await Promise.all([...files].map(([url, f]) => c.put(url, new Response(f.body, { headers: { 'content-type': f.type } }))));
  const had = !!s.current && s.current !== name; s.current = name; await save();
  return had;
})().finally(() => { checking = null; }));

// Drop code versions that neither the newest page nor any open page uses.
async function clean() {
  const s = await state(), open = new Set((await clients.matchAll({ type: 'window', includeUncontrolled: true })).map((c) => c.id));
  for (const [id, c] of Object.entries(s.clients)) if (!open.has(id) && Date.now() - c.at > 60e3) delete s.clients[id];
  const keep = new Set([DATA, META, s.current, ...Object.values(s.clients).map((c) => c.v)]);
  for (const n of await caches.keys()) if (n.startsWith(PREFIX) && !keep.has(n)) await caches.delete(n);
  await save();
}

async function refreshCode() {
  if (await snapshot()) await tell({ type: 'code' });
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
  if (await sound(url, res)) { await (await caches.open(DATA)).put(url, res.clone()); return res; }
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
  let timer;
  const first = SETTLED.test(url) && young(saved) ? null : await Promise.race([net.then((r) => (r.ok ? r : null), () => null), new Promise((done) => { timer = setTimeout(done, TIMEOUT, null); })]);
  clearTimeout(timer);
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
  await save();
}
async function compare(id, res) {
  const had = (await state()).clients[id]?.sig, now = await signature(res); if (!had?.what) return;
  if (had.what !== now.what || had.when !== now.when) await tell({ type: had.what === now.what ? 'checked' : 'data' }, (c) => c === id);
}

async function code(event, url) {
  const s = await state(), nav = event.request.mode === 'navigate';
  const id = nav ? event.resultingClientId : event.clientId;
  // A page that opened without this worker, and whose version is not known to match the saved one, stays on the network.
  const version = nav ? s.current : s.clients[id]?.v;
  if (nav && version) {
    if (id) { s.clients[id] = { v: version, at: Date.now() }; event.waitUntil(save()); }
    event.waitUntil(new Promise((done) => setTimeout(done, 1500)).then(refreshCode).catch(() => {}));
  }
  const hit = version && (await (await caches.open(version)).match(nav && url === ROOT ? INDEX : url));
  return hit || fetch(event.request);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // Pages already open got their files from the browser's cache. Look at those before asking the server again.
    const held = (await state()).current ? null : await collect('force-cache').then((c) => c.name, () => null);
    await snapshot();
    if (held) { const s = await state(); s.adopt = held === s.current; await save(); }
    // Save the course list too, so the first visit is enough to work offline.
    await Promise.allSettled(['core', 'next'].map((f) => download(`${ROOT}data/${f}.json`)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const s = await state(), fresh = [];
  if ('adopt' in s) { // first visit: pages that run exactly the saved version may use it at once, others are offered a reload
    for (const c of await clients.matchAll({ type: 'window', includeUncontrolled: true })) if (!s.clients[c.id]) { fresh.push(c.id); if (s.adopt) s.clients[c.id] = { v: s.current, at: Date.now() }; }
    const same = s.adopt; delete s.adopt; await save();
    if (!same) { await clients.claim(); await tell({ type: 'code' }, (id) => fresh.includes(id)); }
  }
  await clean(); await clients.claim();
})()));
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'check' || !event.source) return;
  event.waitUntil(Promise.all([refreshCode(), download(ROOT + 'data/core.json').then((r) => r.ok && compare(event.source.id, r.clone()))]).catch(() => {}));
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(ROOT)) return;
  const url = req.url.split('#')[0].split('?')[0];
  if (url.startsWith(ROOT + 'data/')) event.respondWith(data(event, url));
  else if (req.mode !== 'navigate' || url === ROOT || url === INDEX) event.respondWith(code(event, url));
});
