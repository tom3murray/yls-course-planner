// A title that changed together with the number and the professors leaves nothing to know the course by, so it may stand apart.
// Does the site keep one course together over the years, and two courses apart? The generator knows which classes are truly one course (catalog.truth), so this can judge what the title rules made of it.
import { DIVIDED, SPLITS } from '../../../scripts/titles.mjs';
const tidy = (s) => s.replace(/[\s\u00a0]+/g, ' ').trim();
/** -> {problems, missed: renames that the site could not know of: a truly different title, where nothing but the professor stayed} */
export function identity(cat, D) {
  const problems = [], missed = [], keys = new Map(), groups = new Map(), put = (m, k, v) => (m.get(k) ?? m.set(k, new Map()).get(k)).set(v.g, v);
  const small = new Set(cat.events.filter((e) => e.kind === 'small retitle').flatMap((e) => [`${tidy(e.was)}|${tidy(e.now)}`])), merged = new Map(cat.events.filter((e) => e.kind === 'merged').map((e) => [tidy(e.was), tidy(e.now)]));
  for (const o of [...D.offerings].sort((a, b) => a.t.localeCompare(b.t))) { const k = cat.truth.get(o.id); if (!k) continue; put(keys, k, o); (groups.get(o.g) ?? groups.set(o.g, new Map()).get(o.g)).set(k, o.title); }
  for (const [k, l] of keys) { const x = [...l.values()]; for (let i = 1; i < x.length; i++) { const was = x[i - 1], now = x[i]; if (small.has(`${was.title}|${now.title}`) && (was.num === now.num || was.prof.join() === now.prof.join())) problems.push(`a small edit of the title broke a course in two: "${was.title}" became "${now.title}" in ${now.t}`); else missed.push(`${was.title} -> ${now.title}`); } }
  for (const [g, l] of groups) { const ks = [...l.keys()], base = new Set(ks.map((k) => k.split('|')[0])); if (base.size > 1 && !SPLITS[g] && ![...merged].some(([a, b]) => [...l.values()].some((t) => t === a || t === b))) problems.push(`two courses are shown as one: ${[...l.values()].slice(0, 3).map((t) => `"${t}"`).join(' and ')}, both ${g}`); }
  const own = (id) => new Set([...(groups.get(id)?.keys() ?? [])].map((k) => k.split('|')[0])); // the true courses behind a page
  for (const g of D.groups) { if (DIVIDED[g.id]) continue; /* divided by hand */ const whole = own(g.was), part = own(g.id); if (whole.size && part.size && ![...part].some((k) => whole.has(k))) problems.push(`a course shows the history of another one, as if divided from it: ${g.id} from ${g.was}`); }
  // A professor whose name is written in another way is still one person, also under the address of the earlier spelling.
  const person = (n) => D.profs.find((p) => p.name === (D.named.get(n) ?? n)); for (const { was, now } of cat.events.filter((e) => e.kind === 'respelled')) { const [a, b] = [person(was), person(now)]; if (a && b && a !== b) problems.push(`one professor is shown as two: ${was} and ${now}`); }
  return { problems, missed: [...new Set(missed)] };
}
