// The first page asks for all its modules at once, instead of finding them one import at a time.  node scripts/preload.mjs
// Rewrites the list in site/index.html from the imports themselves. tests/unit/preload.test.mjs fails while the list is out of date.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const site = fileURLToPath(new URL('../site/', import.meta.url)), MARKS = /(<!-- modules of the first page:.*-->\n)[^]*?(<!-- \/modules -->)/;

/** Every file the Schedule tab loads before it can be used, in the order the imports name them. */
export async function firstModules(queue = ['js/app.js', 'js/views/next.js']) {
  const seen = new Set();
  for (const f of queue) {
    if (seen.has(f)) continue; seen.add(f);
    for (const m of (await readFile(join(site, f), 'utf8')).matchAll(/^\s*(?:(?:import|export)\b[^'"`;()=]*?\bfrom\s*|import\s*)['"](\.[^'"]+)['"]/gm)) queue.push(join(f, '..', m[1]));
  }
  return [...seen];
}
export async function withPreloads(html) {
  if (!MARKS.test(html)) throw new Error('index.html has lost the comments around its list of modules');
  const links = (await firstModules()).filter((f) => f !== 'js/app.js').map((f) => `<link rel="modulepreload" href="${f}">\n`).join('');
  return html.replace(MARKS, (_, a, b) => a + links + b);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = join(site, 'index.html'), html = await readFile(file, 'utf8'), out = await withPreloads(html);
  if (out !== html) await writeFile(file, out); console.log(out === html ? 'The list of modules is up to date.' : 'Updated the list of modules in site/index.html.');
}
