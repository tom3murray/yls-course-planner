// Writes the address of the site and the page for reports into a copy of the site.  node scripts/address.mjs <site folder>
// Env: SITE_URL, REPO_URL. site/index.html is the one place that names them, so a fork or a move needs no change of code. What stands there now serves for local use.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
export function addressed(html, site, repo) {
  const put = (h, re, to) => { if (!re.test(h)) throw new Error(`index.html has no ${re}`); return h.replace(re, (_, a, b) => a + to.replace(/[&"<>]/g, encodeURIComponent) + b); };
  const at = site.replace(/\/*$/, '/');
  return [[/(<meta property="og:url" content=")[^"]*(")/, at], [/(<meta property="og:image" content=")[^"]*(")/, at + 'og.png'], [/(<link rel="help" href=")[^"]*(")/, repo.replace(/\/*$/, '') + '/issues']].reduce((h, [re, to]) => put(h, re, to), html);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = join(process.argv[2], 'index.html'); await writeFile(file, addressed(await readFile(file, 'utf8'), process.env.SITE_URL, process.env.REPO_URL));
}
