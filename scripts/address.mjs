// Writes the address of the site, the page for reports and the name of the coming semester into a copy of the site.  node scripts/address.mjs <site folder>
// Env: SITE_URL, REPO_URL. The workflow makes both from the name of the repository. site/index.html holds https://site.invalid/ in their place, so a fork or a move needs no change of any file.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
/** semester: what the page says before its scripts run, and where they never do. Without one it stays "Next semester". */
export function addressed(html, site, repo, semester) {
  const put = (h, re, to) => { if (!re.test(h)) throw new Error(`index.html has no ${re}`); return h.replace(re, (_, a, b) => a + to.replace(/[&"<>]/g, encodeURIComponent) + b); };
  const at = site.replace(/\/*$/, '/');
  return [[/(<meta property="og:url" content=")[^"]*(")/, at], [/(<meta property="og:image" content=")[^"]*(")/, at + 'og.png'], [/(<link rel="help" href=")[^"]*(")/, repo.replace(/\/*$/, '') + '/issues'], ...(semester ? [[/(data-go="next">)[^<]*(<)/, semester]] : [])].reduce((h, [re, to]) => put(h, re, to), html);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = join(process.argv[2], 'index.html'), next = await readFile(join(process.argv[2], 'data/next.json'), 'utf8').then(JSON.parse).catch(() => null), semester = next?.terms?.find((t) => t.code === next.next)?.label; await writeFile(file, addressed(await readFile(file, 'utf8'), process.env.SITE_URL, process.env.REPO_URL, semester));
}
