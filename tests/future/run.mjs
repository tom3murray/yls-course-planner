// Will this site still be right in ten years?  npm run future     (under five minutes, without the internet)
//   1. tests/recount   the long-term record counted a second time from data/raw, against what the site says today
//   2. replay.mjs      the real catalog again from its first two terms, one term at a time
//   3. decade.mjs      ten invented years, once with a calendar and class sizes that keep coming, and once without; the pages open in a browser at four moments of each
//   4. messages-pages.mjs   what the pages say on ten days of three of those years, read by rules; every text of the code stands in messages-pages.json
// Run it after a change to the build, the title rules, the record, the saved plans or the choice of the next semester. Nothing may fail.
// They run side by side. Here stands one line for each, and below it what failed: the day, the class and both answers. All they said is in the folder named at the end, with the worlds themselves; tests/future/pages.mjs opens one again.
// The short form of 1 to 3 is part of npm test (tests/unit/future.test.mjs), and that of 4 (tests/unit/pagemessages.test.mjs).
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const at = (f) => fileURLToPath(new URL(f, import.meta.url)), dir = process.env.FUTURE_DIR ?? join(tmpdir(), 'future'), port = +(process.env.FUTURE_PORT ?? 8112), began = Date.now(), SHOW = 12; mkdirSync(dir, { recursive: true });
const JOBS = [['today, counted again', '../recount/run.mjs'], ['the real terms, one by one', 'replay.mjs'], ['ten years', 'decade.mjs', '--browser'], ['ten years, nobody adds dates or sizes', 'decade.mjs', '--stopped', '--browser'], ['what the pages say', 'messages-pages.mjs']];
const run = ([name, file, ...args], i) => new Promise((ok) => {
  const p = spawn(process.execPath, [at(file), ...args], { env: { ...process.env, FUTURE_DIR: dir, FUTURE_PORT: String(port + i) } }); let out = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (x) => { out += x; });
  p.on('close', (code) => {
    writeFileSync(join(dir, `${i + 1}.txt`), out); const l = out.trim().split('\n'), bad = l.filter((x) => /^(FAIL|    (?!note:))/.test(x)), what = bad.length ? bad : l.filter((x) => /Error\b/.test(x)).concat(l.slice(-3));
    console.log(`${code ? 'FAILED' : 'ok    '}  ${name}: ${l.at(-1)}`); if (code) for (const x of what.slice(0, SHOW)) console.log('        ' + x.trim().slice(0, 300)); if (code && what.length > SHOW) console.log(`        and ${what.length - SHOW} more lines`); ok(code);
  });
});
const codes = await Promise.all(JOBS.map(run)), failed = codes.filter(Boolean).length;
console.log(`\n${failed ? `${failed} of ${codes.length} failed.` : 'All of it holds.'} ${Math.round((Date.now() - began) / 1000)} seconds. Every day and every note: ${dir}`); process.exit(failed ? 1 : 0);
