// A course catalog that moves on by itself: each new term is last year's of the same season, with courses retired, renamed, joined and new, other numbers and professors, and classes canceled while it is next.
// All in memory, from a real core.json. Nothing here knows the site's modules.
export const rng = (seed) => { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Object.assign(f, { one: (l) => l[Math.floor(f() * l.length)], int: (a_, b) => a_ + Math.floor(f() * (b - a_ + 1)), yes: (p) => f() < p, some: (l, n) => { const x = [...l], out = []; while (x.length && out.length < n) out.push(x.splice(Math.floor(f() * x.length), 1)[0]); return out; } }); };
export const nextCode = (t) => (t.endsWith('01') ? t.slice(0, 4) + '03' : +t.slice(0, 4) + 1 + '01');
/** When the list for this term is posted: fall in June, spring in November. */
export const postedOn = (t) => Date.parse(t.endsWith('03') ? `${t.slice(0, 4)}-06-20T15:00:00Z` : `${t.slice(0, 4) - 1}-11-20T15:00:00Z`);
const term = (code) => ({ code, label: `${code.endsWith('03') ? 'Fall' : 'Spring'} ${code.slice(0, 4)}`, season: code.endsWith('03') ? 'fall' : 'spring', year: +code.slice(0, 4) });
const strip = (core) => ({ ...core, offerings: core.offerings.map(({ id, ...o }) => o), groups: core.groups.map(({ off, offered, ...g }) => g), profs: core.profs.map(({ off, offered, ...p }) => p) });

/** The next catalog, a new object. opt: how often things happen. */
export function advance(core, r, opt = {}) {
  const c = strip(core), t = nextCode(c.next), was = c.terms.filter((x) => x.code.endsWith(t.slice(4))).map((x) => x.code).sort(), { rename = 0.02, join = 0.004, gone = 0.1 } = opt;
  const from = c.offerings.filter((o) => o.t === was.at(-1)), skip = new Set(c.groups.filter(() => r.yes(gone)).map((g) => g.id));
  for (const o of c.offerings) if (/^(constitutional-law-i|contracts-i|procedure-i|torts-and-regulation-i|introduction-to-legal)/.test(o.g)) skip.delete(o.g); // the first term stays, or nobody could begin
  for (const o of from) if (skip.has(o.g)) for (const x of o.pair ?? []) { const y = from.find((z) => z.crn === x); if (y) skip.add(y.g); } // a clinic goes as a whole
  const num = new Map(from.map((o, i) => [o.crn, String(20000 + ((i * 37 + r.int(0, 5)) % 9000) + (t.endsWith('03') ? 10000 : 0))])), used = new Set(); for (const [k, v] of num) { let n = +v; while (used.has(n)) n++; used.add(n); num.set(k, String(n)); }
  const names = c.profs.map((p) => p.name), add = from.filter((o) => !skip.has(o.g)).map((o) => ({ ...structuredClone(o), t, crn: num.get(o.crn), ...(o.pair && { pair: o.pair.map((x) => num.get(x)).filter(Boolean) }), ...(r.yes(0.1) && o.prof.length && { prof: [r.one(names)] }), ...(r.yes(0.03) && !c.groups.find((g) => g.id === o.g)?.yl && o.u > 1 && !o.u2 && { u: o.u - 1 }) }));
  const back = c.offerings.filter((o) => o.t === was.at(-2) && !from.some((x) => x.g === o.g) && !o.pair && r.yes(0.3)).map((o, i) => ({ ...structuredClone(o), t, crn: String(40001 + i) })); // some return after a year
  c.offerings.push(...add, ...back); c.terms = [...c.terms, term(t)]; c.next = t; for (const k of ['builtAt', 'checkedAt', 'examsCheckedAt']) c[k] = new Date(postedOn(t)).toISOString();
  const now = new Set([...add, ...back].map((o) => o.g)), plain = c.groups.filter((g) => now.has(g.id) && !g.yl && !c.offerings.some((o) => o.g === g.id && (o.pair || o.req?.includes('first'))));
  const follow = (old, g, title) => { const x = c.groups.find((y) => y.id === old), to = c.groups.find((y) => y.id === g); if (to && to !== x) { to.aliases = [...new Set([...(to.aliases ?? []), old, ...(x.aliases ?? [])])].filter((a) => a !== to.id); c.groups.splice(c.groups.indexOf(x), 1); } else { x.id = g; x.title = title; x.aliases = [...new Set([...(x.aliases ?? []), old])].filter((a) => a !== g); }
    for (const o of c.offerings) if (o.g === old) o.g = g; };
  for (const g of plain) { if (r.yes(rename)) { const title = `${g.title.replace(/ \(since \d+\)$/, '')} (since ${t})`; follow(g.id, `${g.id.replace(/-since-\d+$/, '')}-since-${t}`, title); } else if (r.yes(join)) { const to = r.one(plain); if (to !== g && c.groups.includes(to) && c.groups.includes(g)) follow(g.id, to.id); } }
  return c;
}
/** The same term some days later: a few classes canceled, and one that is listed again under another number. */
export function revise(core, r, n = 4) {
  const c = strip(core), l = c.offerings.filter((o) => o.t === c.next && !o.pair && !o.req?.includes('first')), out = new Set(r.some(l, n));
  const again = r.one(l.filter((o) => !out.has(o))); if (again) { again.crn = String(49000 + r.int(0, 900)); } c.offerings = c.offerings.filter((o) => !out.has(o)); return c;
}
