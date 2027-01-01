// What may never be published: evaluations, and enrollment counts anywhere but in enrollment.json. Used by tests/data-integrity.mjs on the site being published, and by a unit test on this repository.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
const BANNED = /^(evals?|evaluations?|rating|ratings|avg_?rating|recommend\w*|workload|responses?|respondents|enrolled|enrolled_?count|enroll(ment)?_?(count|total|num|size)|num_?enrolled|actual_?enroll\w*|wait_?list(ed)?_?(count|num|size)|seats(_?(left|taken|avail\w*))?|demand|bids?)$/i;
/** The names of fields in a JSON text that are not allowed. It looks at the text, so a file that is cut short is searched too. */
export const bannedIn = (text) => [...new Set([...text.matchAll(/"((?:[^"\\\n]|\\.){1,60})"\s*:/g)].map((m) => m[1]))].filter((k) => BANNED.test(k));
/** -> [lines] of what is wrong under a folder. */
export async function privateIn(dir) {
  const out = []; for (const e of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!e.isFile() || e.name === 'pending.json') continue; const f = join(e.parentPath ?? e.path, e.name), name = f.slice(dir.length).replace(/^\//, '');
    if (/\.(csv|tsv|xlsx?|pdf|numbers|sqlite|db)$/i.test(name)) out.push('unexpected file type: ' + name);
    if (/\.json$/i.test(name)) { const bad = bannedIn(await readFile(f, 'utf8')); if (bad.length) out.push(`${name}: keys ${bad.join(', ')}`); }
  } return out;
}
