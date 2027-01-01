// Turns off the service worker (site/sw.js). When: it does harm that a repaired one cannot undo at once, such as pages that do not open or stay old.
// How: copy this file over site/sw.js and publish. At the next visit each browser deletes the offline copy of the site and this worker, and loads the open pages once more, from the network. What students saved stays.
// Leave it there until a repaired site/sw.js takes its place, and never just delete site/sw.js: browsers keep a worker whose file is gone. tests/chaos/offline.mjs tries this file, and is skipped while it stands in for the worker.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const open = await self.clients.matchAll({ type: 'window' }); // only pages that the old worker served: one that has been loaded again is not among them, so nothing goes round in circles
  try { for (const n of await caches.keys()) if (n.startsWith('ylscp-')) await caches.delete(n); } catch { /* the storage itself may be what is broken */ }
  await self.registration.unregister();
  for (const c of open) c.navigate(c.url).catch(() => {});
})()));
