// Looks again at the pages of a world that decade.mjs left behind, on its last day.  node tests/future/pages.mjs <folder> <YYYY-MM-DD>     FUTURE_SHOTS=<folder> keeps pictures and texts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pages } from './lib/pages.mjs';
const [, , dir, day] = process.argv, bad = await pages({ dir, day, students: JSON.parse(readFileSync(join(dir, 'students.json'), 'utf8')), say: console.log });
for (const x of bad) console.log('FAIL ' + x); process.exit(bad.length ? 1 : 0);
