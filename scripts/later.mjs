// The unit tests on other days: around every date of the coming term from the end of bidding on (the tests speak of a term whose bidding is over), and when it is long over.  npm run later
// A failure is either a test that assumes today, or wording that goes wrong once a date has passed.
import { spawnSync } from 'node:child_process'; import { readFileSync } from 'node:fs';
import { datesFor } from '../site/js/lib/bids.js'; import { TERM_DATES, useDates } from '../site/js/lib/dates.js';
const core = JSON.parse(readFileSync(new URL('../site/data/core.json', import.meta.url), 'utf8')), { next } = core; useDates(core); const { bid, add } = datesFor(next), t = TERM_DATES[next] ?? {}, shift = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
if (!bid) { console.log('No bidding dates for', next); process.exit(0); }
const open = bid[1], days = [...new Set([...bid, ...(add ?? []), t.start, t.end, ...(t.exams ?? [])].filter(Boolean).flatMap((d) => [d, shift(d, 1)]))].filter((d) => d > open).sort(); days.push(shift(days.at(-1), 60), shift(days.at(-1), 400));
let bad = 0;
for (const day of days) {
  const r = spawnSync(process.execPath, ['--import', './tests/clock.mjs', '--test', '--test-reporter=tap', 'tests/unit/*.test.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, TEST_DAY: day }, encoding: 'utf8' });
  const no = [...r.stdout.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]); if (r.status) bad++; console.log(day, r.status ? 'FAIL ' + no.join('; ') : 'ok');
}
process.exit(bad ? 1 : 0);
