// Who is who among the professors. The catalog has no number for a person, only a name, and over the years it writes one name in several ways.
// THE RULE: accents, hyphens, apostrophes, periods, spaces and capitals never make another person. A middle initial that one spelling has and the other lacks does not either, as long as no term has both
// and nobody else shares the first and last name under another initial. Everything else stays two people: two records of one person are a nuisance, one record of two people is wrong.
const LETTERS = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i', þ: 'th' };
const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[øłđðßæœıþ]/g, (x) => LETTERS[x]), join = (s) => s.replace(/[^\p{L}\p{N}]+/gu, '');
/** The letters of a name, which every spelling of it has in common. */
export const nameKey = (n) => join(plain(n)) || String(n ?? '');
// A single letter between two longer words. A first name that is itself a letter ("A. J. Wasserstein") loses nothing.
const INITIAL = /(?<=^|\s)(\p{L}[\p{L}\p{N}]+)((?:\s+\p{L}(?=\s))+)(?=\s+\p{L}{2})/gu, spaced = (n) => plain(n).replace(/['’‘ʼ`´-]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The same without middle initials. It also reads a whole list of names. In "Luis C.deBaca" the letter is part of the last name. */
export const bareKey = (n) => join(spaced(String(n ?? '').replace(/(?<!\p{L})(\p{Lu})\.(?=\p{Ll}{2})/gu, '$1')).replace(INITIAL, '$1')) || nameKey(n);
const akin = (a, b) => nameKey(a) === nameKey(b) || (bareKey(a) === bareKey(b) && [a, b].some((n) => nameKey(n) === bareKey(n)));
/** Do two lists name the same people, however they are spelled? */
export const sameNames = (a, b) => { if (a.length !== b.length) return false; const left = [...b]; return a.every((n) => { let i = left.findIndex((m) => nameKey(m) === nameKey(n)); if (i < 0) i = left.findIndex((m) => akin(m, n)); return i >= 0 && left.splice(i, 1).length > 0; }); };

/** list: [{t, name}], a line for each class. old: lists of the spellings that were published for one person, which lead somewhere as long as it is certain where.
 *  -> Map(every spelling -> {name: the newest spelling, was: [the others], joined?: [spellings] where an initial came or went}). The newest is that of the last term; of several in that term the most frequent, then the one with more accents. */
export function whoIsWho(list, old = []) {
  const by = new Map(), bare = new Map();
  for (const { t, name } of list) { const k = nameKey(name), p = by.get(k) ?? { k, bare: bareKey(name), terms: new Set(), said: new Map() }; by.set(k, p); p.terms.add(t); const s = p.said.get(name) ?? { t: '', n: 0 }; if (t > s.t) { s.t = t; s.n = 0; } if (t === s.t) s.n++; p.said.set(name, s); }
  for (const p of by.values()) bare.set(p.bare, [...(bare.get(p.bare) ?? []), p]);
  const marks = (n) => n.normalize('NFD').length, people = [], of = new Map();
  for (const l of bare.values()) {
    const one = l.length === 2 && l.some((p) => p.k === p.bare) && ![...l[0].terms].some((t) => l[1].terms.has(t)); // the plain name and a single one with an initial
    for (const g of one ? [l] : l.map((p) => [p])) {
      const said = g.flatMap((p) => [...p.said]).sort(([a, x], [b, y]) => (y.t > x.t ? 1 : y.t < x.t ? -1 : y.n - x.n || marks(b) - marks(a) || (a < b ? -1 : 1))).map(([n]) => n), person = { name: said[0], was: said.slice(1), ...(one && { joined: said }) };
      people.push(person); for (const n of said) of.set(n, person);
    }
  }
  const keys = new Map(people.flatMap((p) => [p.name, ...p.was].map((n) => [nameKey(n), p]))), before = new Set(old.map((l) => nameKey(l[0])));
  for (const l of old) for (const n of l) {
    if (of.has(n)) continue; const near = people.filter((p) => bareKey(p.name) === bareKey(n) && akin(p.name, n)), twin = near.length === 1 && !before.has(nameKey(near[0].name)) ? near[0] : undefined; // both were published side by side: two people
    const p = keys.get(nameKey(n)) ?? l.map((m) => of.get(m)).find(Boolean) ?? twin; if (p) { p.was.push(n); of.set(n, p); }
  }
  return of;
}
