// Ranked course and professor search: multi-word, prefix, accent-insensitive, small typos, student shorthand.
import { loadDesc } from './data.js';

export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/['’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const words = (s) => (s ? s.split(' ') : []);

// [what students type, pattern over the normalised title, only?]. `only` means the letters are not also matched literally.
const SHORTHAND = [
  ['crim pro|crimpro|criminal pro', '^criminal procedure|criminal procedure'],
  ['crim adjudication|bail to jail', '^criminal procedure adjudication'],
  ['crim investigations|cops and robbers', '^criminal procedure investigation'],
  ['crim law|crimlaw', '^criminal law( and administration)?( i)?$|^criminal law and'],
  ['biz orgs|bizorgs|biz org|bizorg|business orgs|business org|bus orgs|corporations|corps', '^business organizations', true],
  ['admin|admin law', '^administrative law'],
  ['con law|conlaw', '^constitutional law|constitutional law'],
  ['fed courts|fedcourts', '^federal courts|federal courts|federal jurisdiction'],
  ['fed jur|fed juris', '^federal jurisdiction'],
  ['fed income tax|fed income|fed tax|income tax|fit', '^federal income tax', true],
  ['tax', '^federal income tax|tax'],
  ['ip', '^intellectual property|intellectual property|patent|copyright|trademark', true],
  ['t and e|tande|trusts and estates|wills', 'trusts and estates|estate and gift', true],
  ['pr|prof resp|professional resp|legal ethics', '^professional responsibility|professional ethics', true],
  ['ethics', '^professional responsibility|ethic'],
  ['civ pro|civpro|civil procedure', '^procedure i$|^civil procedure|civil pretrial'],
  ['stat interp|statutory interp|leg reg|legreg', '^statutory interpretation|statutory interpretation|^legislation'],
  ['antitrust|anti trust', '^antitrust'],
  ['natsec|nat sec', 'national security|natlsecurity'],
  ['scotus', 'supreme court'],
  ['sec reg', 'securities regulation', true],
  ['corp fin', 'corporate finance'],
  ['corp tax', 'corporate tax', true],
  ['con torts', 'constitutional torts', true],
  ['intl|int law', 'international'],
  ['enviro|env law', 'environment'],
  ['imm|immigration', 'immigra|immigrant'],
  ['mfia', 'media freedom and information access', true],
  ['wirac', 'worker and immigrant rights', true],
  ['cjc', '^(advanced )?criminal justice clinic', true],
  ['cjac', 'criminal justice advocacy clinic', true],
  ['cmic', 'challenging mass incarceration', true],
  ['vlsc|veterans clinic', 'veterans legal services', true],
  ['ejlac|ej clinic', 'environmental justice', true],
  ['epc', 'environmental protection clinic', true],
  ['irc', 'immigrant rights clinic', true],
  ['ebc|eic', 'entrepreneurship and innovation clinic', true],
  ['sfalp', 'san francisco affirmative litigation', true],
  ['schell|lowenstein clinic', 'lowenstein', true],
];
const ALIASES = new Map();
for (const [says, re, only] of SHORTHAND) for (const s of says.split('|')) ALIASES.set(s, { re: new RegExp(re), only });
const MAXALIAS = 4, STOP = new Set(['and', 'the', 'of', 'in', 'a', 'an', 'to', 'prof', 'professor', 'with']);

// Is the edit distance (with swapped letters) between a and b at most `max`? Also accepts a matching prefix of b.
function near(a, b, max, prefix) {
  if (!prefix && Math.abs(a.length - b.length) > max) return false;
  const n = Math.min(b.length, a.length + max);
  let two = null, prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let best = i;
    for (let j = 1; j <= n; j++) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (two && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, two[j - 2] + 1);
      row[j] = d; if (d < best) best = d;
    }
    if (best > max) return false;
    two = prev; prev = row;
  }
  return prefix ? Math.min(...prev.slice(Math.max(0, a.length - max))) <= max : prev[b.length] <= max;
}

export function makeSearch(D) {
  const vocab = new Set(), add = (s) => { const w = words(s); for (const x of w) vocab.add(x); return w; };
  const doc = (title, profs, codes) => { const t = norm(title), p = norm(profs); return { t, tw: add(t), pw: add(p), cw: codes }; };
  let offs, grps, people;
  const offDocs = () => (offs ??= new Map([...D.byTerm].map(([term, list]) => [term, list.map((o) => ({ x: o, ...doc(o.title, o.prof.join(' '), [o.num, o.crn].filter(Boolean).map((c) => String(c).toLowerCase())) }))])));
  const grpDocs = () => (grps ??= D.groups.map((g) => ({ x: g, ...doc(g.title, [...new Set(g.off.flatMap((o) => o.prof))].join(' '), [...new Set(g.off.flatMap((o) => [o.num, o.crn]))].filter(Boolean).map(String)) })));
  const profDocs = () => (people ??= D.profs.map((p) => ({ x: p, ...doc(p.name, '', []) })));

  const hits = new Map(); // query word -> Map(vocabulary word -> strength)
  function lookup(q) {
    let m = hits.get(q); if (m) return m;
    m = new Map(); const digits = /^\d+$/.test(q);
    for (const w of vocab) if (w === q) m.set(w, 10); else if (w.startsWith(q)) m.set(w, 7); else if (q.length >= 5 && w.includes(q)) m.set(w, 2);
    if (!m.size && !digits && q.length >= 4) {
      const max = q.length >= 8 ? 2 : 1;
      for (const w of vocab) if (near(q, w, max, false)) m.set(w, 4); else if (q.length >= 5 && w.length > q.length && near(q, w, max, true)) m.set(w, 3);
    }
    if (hits.size > 500) hits.clear();
    hits.set(q, m); return m;
  }

  function parse(q) {
    const all = words(norm(q).replace(/\bt and e\b/, 'tande')), terms = [];
    for (let i = 0; i < all.length;) {
      let n = Math.min(MAXALIAS, all.length - i), alias = null, phrase = '';
      for (; n > 0; n--) { phrase = all.slice(i, i + n).join(' '); if ((alias = ALIASES.get(phrase))) break; }
      if (!alias) { n = 1; phrase = all[i]; }
      i += n;
      if (!alias && STOP.has(phrase) && all.length > 1) continue;
      terms.push({ alias, lit: alias?.only ? [] : words(phrase).filter((w) => w === phrase || !STOP.has(w)) });
    }
    for (const t of terms) t.maps = t.lit.map((w) => [w, lookup(w)]);
    return terms;
  }

  const best = (list, m) => { let s = 0; for (const w of list) { const v = m.get(w); if (v > s) s = v; } return s; };
  function score(d, terms, q) {
    let total = 0;
    for (const t of terms) {
      let s = 0;
      if (t.alias?.re.test(d.t)) s = 30 + (d.t.search(t.alias.re) === 0 ? 15 : 0);
      let lit = t.maps.length ? 0 : -1;
      for (const [w, m] of t.maps) {
        let v = Math.max(best(d.tw, m), 0.8 * best(d.pw, m));
        if (d.cw.length && w.length >= 3 && d.cw.some((c) => c.startsWith(w))) v = Math.max(v, d.cw.includes(w) ? 20 : 8);
        if (!v) { lit = -1; break; }
        lit += v;
      }
      if (lit > 0) s = Math.max(s, lit / t.maps.length);
      if (!s) return 0;
      total += s;
    }
    if (d.t === q) total += 100; else if (d.t.startsWith(q)) total += 12;
    if (/^reading group|directed (research|reading)|fieldwork|^advanced/.test(d.t)) total -= 4;
    return total - d.t.length * 0.02;
  }
  function run(docs, q, boost) {
    const terms = parse(q), nq = norm(q), out = [];
    if (!terms.length) return [];
    for (const d of docs) { const s = score(d, terms, nq); if (s) out.push({ d, s: s + (boost?.(d.x) ?? 0) }); }
    return out.sort((a, b) => b.s - a.s || (a.d.t < b.d.t ? -1 : a.d.t > b.d.t ? 1 : 0)).map((r) => r.d.x);
  }

  const texts = new Map(); // term -> Promise<[id, padded text]>
  const textsFor = (term) => {
    if (!texts.has(term)) texts.set(term, loadDesc(term).then((desc) => (D.byTerm.get(term) ?? []).map((o) => [o.id, ` ${norm(String(desc[o.crn] ?? '').replace(/<[^>]*>|&[a-z#0-9]+;/gi, ' '))} `]))
      .catch((e) => { texts.delete(term); throw e; }));
    return texts.get(term);
  };

  // Build the index before the first keystroke.
  globalThis.requestIdleCallback?.(() => { offDocs(); grpDocs(); profDocs(); }, { timeout: 1500 });

  const blank = (q) => !norm(q), cut = (q) => String(q ?? '').slice(0, 200); // a pasted page is not a search, and must not freeze this one
  const api = {
    offerings: (term, q) => (blank(q) ? null : run(offDocs().get(term) ?? [], q)),
    groups: (q) => (blank(q) ? null : run(grpDocs(), q, (g) => (g.offered.at(-1)?.startsWith(D.next) ? 3 : 0))),
    profs: (q) => (blank(q) ? null : run(profDocs(), q)),
    async searchDesc(term, q) {
      if (blank(q)) return null;
      const need = words(norm(q)).filter((w, _, a) => a.length === 1 || !STOP.has(w)).map((w) => ' ' + w);
      const out = [];
      for (const [id, text] of await textsFor(term)) {
        let n = 0;
        for (const w of need) { const c = text.split(w).length - 1; if (!c) { n = 0; break; } n += c; }
        if (n) out.push([id, n]);
      }
      return out.sort((a, b) => b[1] - a[1]).map((r) => r[0]);
    },
  };
  return { offerings: (t, q) => api.offerings(t, cut(q)), groups: (q) => api.groups(cut(q)), profs: (q) => api.profs(cut(q)), searchDesc: (t, q) => api.searchDesc(t, cut(q)) };
}
