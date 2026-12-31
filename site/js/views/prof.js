// One instructor: next semester, teaching history, typical format and an estimate for next year.
// Only facts about YLS teaching from the catalog. Estimates are labelled.
import { h, mountIn } from '../lib/dom.js';
import { offeringRow } from '../components/offer.js';
import { followButtons } from './profs.js';
import { teachers, profChance } from '../lib/profhist.js';
import { loadEvals, evalsLoaded, evalForProfCourse } from '../lib/evals.js';
import { termLabel, seasonOf, nextTermCode, chance, ENROLL } from '../lib/format.js';

const tally = (list) => {
  const m = new Map();
  for (const v of list) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};
const short = (c) => (seasonOf(c) === 'fall' ? 'F' : 'S') + c.slice(2, 4);

export function mount(el, { D, store, params }) {
  const p = D.prof.get(params[0]);
  if (!p) {
    el.append(h('div.page.prof-page', h('h1', 'Professor not found'), h('p', 'This link does not match an instructor in the catalog data.'), h('a.btn', { href: '#/profs' }, 'Search professors')));
    return;
  }
  const nextLabel = termLabel(D.next), codes = D.terms.map((t) => t.code);
  const groups = [...new Set(p.off.map((o) => o.g))].map((id) => D.group.get(id))
    .map((g) => ({ g, mine: teachers(g, D).find((t) => t.name === p.name) }))
    .sort((a, b) => b.mine.last.localeCompare(a.mine.last) || b.mine.times - a.mine.times);

  const follow = followButtons(p.id, p.name, store);

  const nextList = h('div.stack');
  const drawNext = () => {
    const rows = p.off.filter((o) => o.t === D.next);
    mountIn(nextList, rows.length ? rows.map((o) => offeringRow(o, { D, store, term: D.next, onChange: drawNext }))
      : h('p', `The catalog lists no ${nextLabel} course for ${p.name}.`));
  };
  drawNext();

  // Estimate for the two terms after the newest listing.
  const ahead = [nextTermCode(D.next), nextTermCode(nextTermCode(D.next))];
  const guesses = ahead.map((code) => {
    const season = seasonOf(code);
    const rows = groups.map(({ g }) => ({ g, p: (g.fc?.[season] ?? 0) * profChance(g, season, D, p.id) }))
      .filter((r) => r.p >= 0.35).sort((a, b) => b.p - a.p);
    return h('div', h('h3', termLabel(code)), rows.length
      ? h('ul.prof-list', rows.map((r) => h('li', h('a', { href: '#/course/' + r.g.id }, r.g.title), ' ', h('span.tag.guess', `${chance(r.p)} (estimate)`))))
      : h('p.muted', 'No course stands out from past terms.'));
  });

  const evalSlots = [];
  const history = groups.map(({ g, mine }) => {
    const ran = new Set(g.off.map((o) => o.t)), ev = h('span.prof-eval');
    evalSlots.push([g.id, ev]);
    const others = codes.filter((c) => ran.has(c) && !mine.terms.includes(c));
    return h('li',
      h('h3', h('a', { href: '#/course/' + g.id }, g.title)),
      h('ol.prof-strip', { 'aria-label': `Terms taught: ${mine.terms.map(termLabel).join(', ')}.` + (others.length ? ` Run by others: ${others.map(termLabel).join(', ')}.` : '') },
        codes.map((c) => {
          const state = mine.terms.includes(c) ? 'mine' : ran.has(c) ? 'other' : 'none';
          const word = state === 'mine' ? 'taught' : state === 'other' ? 'run by someone else' : 'not listed';
          return h('li.' + state, { title: `${termLabel(c)}: ${word}` }, short(c));
        })),
      h('p.small.muted', `${mine.times} ${mine.times === 1 ? 'term' : 'terms'}, most recently ${termLabel(mine.last)}. `, ev));
  });

  const offs = p.off;
  const line = (label, pairs) => h('div', h('dt', label), h('dd', pairs.map(([v, n]) => `${v} (${n})`).join(', ') || 'Not posted'));
  const caps = offs.map((o) => o.cap).filter(Boolean).sort((a, b) => a - b);
  const format = h('dl.prof-format',
    line('Exam or paper', tally(offs.map((o) => o.ev || 'Not posted'))),
    line('Units', tally(offs.map((o) => (o.u2 ? `${o.u} to ${o.u2}` : String(o.u))))),
    line('Enrollment', tally(offs.map((o) => ENROLL[o.en] ?? 'Not posted'))),
    h('div', h('dt', 'Seat caps'), h('dd', caps.length
      ? `${caps[0] === caps.at(-1) ? caps[0] : `${caps[0]} to ${caps.at(-1)}`} seats, posted for ${caps.length} of ${offs.length} sections. ${caps.filter((c) => c <= 15).length} seat 15 or fewer.`
      : 'No seat cap is posted.')));

  const co = tally(offs.flatMap((o) => o.prof.filter((n) => n !== p.name)));
  const ids = new Map(D.profs.map((x) => [x.name, x.id]));

  el.append(h('div.page.prof-page',
    h('p.small', h('a', { href: '#/profs' }, 'All professors')),
    h('h1', p.name),
    follow,
    h('p.small.muted', 'Following or avoiding is saved only in this browser. The schedule builder takes it into account.'),
    h('section', h('h2', `Teaching in ${nextLabel}`), nextList),
    h('section.panel', h('h2', 'Next year ', h('span.tag.guess', 'Estimate')),
      h('p.small.muted', 'Based only on past YLS listings. Leaves, visits and new courses are not known, so confirm when the catalog is posted.'),
      h('div.prof-cols', guesses)),
    h('section', h('h2', 'Courses taught'),
      h('p.small.muted', 'Filled: taught by this instructor. Dashed: the course ran with someone else. F is fall, S is spring.'),
      h('ul.prof-history', history)),
    h('section', h('h2', 'Typical format'), h('p.small.muted', `Counts of sections across ${offs.length} listed.`), format),
    h('section', h('h2', 'Co-teachers'), co.length
      ? h('ul.prof-list', co.map(([name, n]) => h('li', h('a', { href: '#/prof/' + ids.get(name) }, name), h('span.muted', ` ${n} ${n === 1 ? 'section' : 'sections'}`))))
      : h('p', 'No co-teachers are listed.'))));

  let gone = false;
  Promise.resolve(loadEvals()).then(() => {
    if (gone || !evalsLoaded()) return;
    for (const [gid, slot] of evalSlots) {
      const e = evalForProfCourse(p.id, gid);
      if (!e) continue;
      const bits = [e.rating != null && `rating ${(+e.rating).toFixed(2)}`, e.rec != null && `recommend ${(+e.rec).toFixed(2)}`, e.work != null && `workload ${(+e.work).toFixed(2)}`].filter(Boolean);
      slot.textContent = `Your loaded evaluations: ${bits.join(', ')} (${e.n} responses).`;
    }
  }).catch((e) => console.error(e));

  const off = store.subscribe(() => { follow.sync(); drawNext(); });
  return { unmount: () => { gone = true; off(); } };
}
