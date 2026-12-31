import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { readOld } from '../../site/js/lib/old.js'; import { indexCore } from '../../site/js/lib/data.js'; import { titleOf, unitsOf } from '../../site/js/lib/planops.js';
const json = async (f) => JSON.parse(await readFile(new URL('../../site/data/' + f, import.meta.url)));
test('a course from before the catalog keeps its title and units in a saved plan', async () => {
  const D = indexCore(await json('core.json')), e = { g: 'capital-punishment-clinic' }; assert.equal(titleOf(e, D), 'Course no longer in the catalog');
  D.old = readOld(await json('old-courses.json')); assert.equal(titleOf(e, D), 'Capital Punishment Clinic'); assert.equal(titleOf({ g: 'nonsense' }, D), 'Course no longer in the catalog');
  const [id, x] = [...D.old].find(([, x]) => x.u === 2); assert.equal(unitsOf({ g: id }, '202503', D).v, 2, id); assert.equal(x.title, titleOf({ g: id }, D)); assert.equal(unitsOf({ g: 'nonsense' }, '202503', D).v, 3);
  for (const [id, x] of D.old) assert.ok(x.title && !/undefined|null/.test(x.title), id);
});
