// Writes the page for the old address after a move (docs/MOVING.md).  node scripts/moved.mjs <new address> <folder> [--live]
// --live: first make sure that the planner answers at the new address. Env SITE_URL: the address the site has now, which the page must not lead to.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), FILLER = 'https://new.address/';

const whole = (address) => { const x = new URL(address); x.search = x.hash = ''; if (!x.pathname.endsWith('/')) x.pathname += '/'; return x; };
export async function writeMoved(address, folder, now = process.env.SITE_URL) {
  const to = whole(address);
  if (to.protocol !== 'https:' && to.hostname !== '127.0.0.1') throw new Error('The new address must start with https://');
  if (now && to.href.toLowerCase() === whole(now).href.toLowerCase()) throw new Error('This is the address the site has now, so the page would lead to itself. Give the new one.');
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
