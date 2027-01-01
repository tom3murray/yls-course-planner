import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexCore } from '../../site/js/lib/data.js';
import { teachers } from '../../site/js/lib/profhist.js';

const mk = (rows) => {
  const offerings = rows.map(([t, prof], i) => ({ id: t + '-' + i, t, prof, g: 'g' }));
  const names = [...new Set(rows.flatMap((r) => r[1]))];
  return indexCore({
    terms: ['202303', '202401', '202403', '202501'].map((c) => ({ code: c, season: c.endsWith('03') ? 'fall' : 'spring' })), next: '202501', offerings,
    groups: [{ id: 'g', offered: offerings.map((o) => o.id) }],
    profs: names.map((n) => ({ id: n.toLowerCase(), name: n, offered: offerings.filter((o) => o.prof.includes(n)).map((o) => o.id) })),
  });
};

test('teachers counts terms once', () => {
  const D = mk([['202401', ['Ada']], ['202401', ['Ada']], ['202501', ['Ada']]]), g = D.group.get('g');
  assert.deepEqual(teachers(g, D)[0], { id: 'ada', name: 'Ada', times: 2, terms: ['202401', '202501'], last: '202501', fall: 0, spring: 2 });
});

