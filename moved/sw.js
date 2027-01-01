// Stands at the old address after the site has moved (docs/MOVING.md), in place of the worker that kept the site offline.
// A browser that still has the old worker would go on showing the old site. It finds this one at its next visit, and from then on opens the page that says where the site went, which removes this worker.
// A page that was already open keeps its files until it is closed, and is told to offer a reload.
const ROOT = new URL('./', self.location.href).href;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const open = await clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of open) c.postMessage({ type: 'code' });
  if (open.length) return;
  for (const n of await caches.keys()) if (n.startsWith('ylscp-')) await caches.delete(n);
  await self.registration.unregister();
})()));
self.addEventListener('fetch', (event) => {
  const req = event.request; if (req.method !== 'GET' || !req.url.startsWith(ROOT)) return;
  const url = req.url.split(/[?#]/)[0], saved = () => caches.match(url === ROOT ? ROOT + 'index.html' : url);
  event.respondWith(req.mode === 'navigate' ? fetch(url, { cache: 'no-cache' }).catch(async () => (await saved()) ?? Response.error()) : saved().then((r) => r ?? fetch(req)));
});
