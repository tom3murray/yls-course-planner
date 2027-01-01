// Will this site still be right in ten years?  npm run future     (about ten minutes, without the internet)
//   1. tests/recount   the long-term record counted a second time from data/raw, against what the site says today
//   2. replay.mjs      the real catalog again from its first two terms, one term at a time
//   3. decade.mjs      ten invented years, once with a calendar and class sizes that keep coming, and once without; the pages open in a browser at four moments of each
// Run it after a change to the build, the title rules, the record, the saved plans or the choice of the next semester. Nothing may fail. Each line that does names the day, the class and both answers.
// The short form of 1 to 3 is part of npm test (tests/unit/future.test.mjs). A world stays in the temporary folder (or FUTURE_DIR) to look at; tests/future/pages.mjs opens it again.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const at = (f) => fileURLToPath(new URL(f, import.meta.url)), failed = [];
for (const [name, file, ...args] of [['recount', '../recount/run.mjs'], ['replay', 'replay.mjs'], ['decade', 'decade.mjs', '--browser'], ['decade without a calendar or class sizes', 'decade.mjs', '--stopped', '--browser']]) {
  console.log(`\n== ${name}`); if (spawnSync(process.execPath, [at(file), ...args], { stdio: 'inherit' }).status) failed.push(name);
}
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : '\nAll of it holds.'); process.exit(failed.length ? 1 : 0);
