// Tiny static server for local work: node scripts/serve.mjs [port]
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { extname, normalize, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../site/', import.meta.url)); const port = +(process.argv[2] ?? process.env.PORT ?? 8080);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.ics': 'text/calendar' };
createServer(async (q, s) => { let p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.endsWith('/')) p += 'index.html';
  try { const b = await readFile(join(root, p)); s.writeHead(200, { 'content-type': (T[extname(p)] ?? 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-cache' }); s.end(b); } catch { s.writeHead(404); s.end('not found'); } }).listen(port, '127.0.0.1', () => console.log('http://localhost:' + port));
