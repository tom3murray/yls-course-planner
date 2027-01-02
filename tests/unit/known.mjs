// The dates and rules that come with the course data, for tests of parts that are used without it.
import { readFileSync } from 'node:fs'; import { useDates } from '../../site/js/lib/dates.js';
useDates(JSON.parse(readFileSync(new URL('../fixtures/core.json', import.meta.url), 'utf8')));
