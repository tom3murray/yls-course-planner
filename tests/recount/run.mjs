// Counts the long-term record a second time from data/raw and compares it with what the site says.  node tests/recount/run.mjs
// RAW_DIR and OUT_DIR check another copy, as in scripts/build-data.mjs.
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { compareWorld } from './compare.mjs';
const at = (env, rel) => (env ? resolve(env) : fileURLToPath(new URL(rel, import.meta.url)));
const { problems, notes, counted } = await compareWorld({ raw: at(process.env.RAW_DIR, '../../data/raw'), out: at(process.env.OUT_DIR, '../../site/data') });
for (const n of notes) console.log('note: ' + n);
for (const p of problems.slice(0, 40)) console.log('FAIL ' + p);
console.log(`recount: ${counted}, ${problems.length} differences`);
process.exit(problems.length ? 1 : 0);
