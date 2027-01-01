// Writes the page for the old address after a move (docs/MOVING.md).  node scripts/moved.mjs <new address> <folder> [--live]
// --live: first make sure that the planner answers at the new address.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), FILLER = 'https://new.address/';

/** The one place where the address of this site is set: og:url in site/index.html. */
export const addressIn = (html) => html.match(/<meta property="og:url" content="([^"]+)">/)?.[1];
export async function writeMoved(address, folder) {
  const to = new URL(address); to.search = to.hash = ''; if (!to.pathname.endsWith('/')) to.pathname += '/';
  if (to.protocol !== 'https:' && to.hostname !== '127.0.0.1') throw new Error('The new address must start with https://');
  if (to.href === addressIn(await readFile(join(root, 'site/index.html'), 'utf8'))) throw new Error('This is the address the site has now, so the page would lead to itself. Give the new one.');
  const page = (await readFile(join(root, 'moved/index.html'), 'utf8')).replaceAll(FILLER, to.href);
  await mkdir(folder, { recursive: true });
  await Promise.all([['index.html', page], ['404.html', page], ['sw.js', await readFile(join(root, 'moved/sw.js'))]].map(([f, text]) => writeFile(join(folder, f), text)));
  return to.href;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [address, folder] = process.argv.slice(2); if (!folder) { console.error('node scripts/moved.mjs <new address> <folder> [--live]'); process.exit(1); }
  try {
    const to = await writeMoved(address, folder);
    if (process.argv.includes('--live')) { const r = await fetch(to + 'data/core.json').then((x) => x.json()).catch(() => null); if (!r?.offerings?.length) throw new Error(`The planner does not answer at ${to} yet. Nothing was changed.`); }
    console.log(`The page that leads to ${to} is in ${folder}.`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
