import test from 'node:test'; import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { bannedIn, privateIn } from '../../scripts/private.mjs';
test('this repository holds no evaluations and no enrollment counts outside enrollment.json', async () => { for (const d of ['site', 'data']) assert.deepEqual(await privateIn(fileURLToPath(new URL(`../../${d}`, import.meta.url))), []); });
test('a private field is found in a file that is cut short, and words in a text are not fields', () => { assert.deepEqual(bannedIn('{"crn":"1","rating" : 4, "desc":"a \\"workload\\": heavy'), ['rating']); assert.deepEqual(bannedIn('{"title":"bids"}'), []); });
