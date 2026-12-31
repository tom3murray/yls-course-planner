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
  ['t and e|tande|trusts and estates|wills', 'trusts? and estates|estate and gift|^estate planning', true],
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
// Topics in the words people use, and the titles they stand for (checked against every title from 2001 to 2027). A title that has
// the word itself comes first. `only`, as above, where the letters alone would match other words (AI, aid).
const TOPICS = [
  ['death penalty|capital punishment|executions?|death row', 'capital punishment'],
  ['guns?|gun control|gun rights|firearms?|second amendment', '\\bguns?\\b'],
  ['abortions?|reproductive rights|roe|roe v wade|pregnancy|contraception', 'reproductive|abortion'],
  ['immigration|immigrants?|migrants?|migration|deportation|asylum|refugees?|border', 'immigra|migration|refugee'],
  ['startups?|start ups?|entrepreneurs?|founders?|venture capital|vc', 'entrepreneur|venture'],
  ['police|policing|cops?|police brutality', '\\bpolic(e|ing)\\b|^criminal procedure investigation'],
  ['prisons?|prisoners?|jails?|incarceration|mass incarceration|solitary confinement|sentencing', 'prison|incarcerat|sentencing'],
  ['climate|climate change|global warming|clean energy|renewables?', 'climate|carboni|energy|warming'],
  ['environment|environmental|pollution|conservation', 'environment|climate|natural resources'],
  ['tech|technology|big tech|tech law|internet|social media|cyber|platforms', '\\btech\\b|\\btechnology\\b|technologies|internet|cyber|artificial intelligence|privacy|digital|\\bdata\\b'],
  ['ai|a i|artificial intelligence|machine learning|chatgpt|robots?|algorithms?', 'artificial intelligence|\\bai\\b|robotics', true],
  ['privacy|surveillance|data privacy', 'privacy|surveillance|cybersecurity|\\bdata governance'],
  ['crypto|cryptocurrency|bitcoin|blockchain|fintech', 'blockchain|digital assets|financial technology'],
  ['vote|votes|voters?|voting|voting rights|elections?|redistricting|gerrymandering|campaign finance', '\\belections?\\b|electionlaw|law of democracy'],
  ['taxes|taxation|irs', '\\btax'],
  ['inheritance|estates?|estate planning|probate', 'trusts? and estates|estate (planning|and gift|gift)'],
  ['sports?|athletes?|nil|gambling', '\\bsports?\\b'],
  ['healthcare|health care|health|medicine|medical|doctors?|hospitals?|public health', 'health|\\bmedic(al|ine)\\b|bioethics|food and drug'],
  ['bioethics|medical ethics', 'bioethics|medical ethics|medicine ethics'],
  ['drugs?|marijuana|cannabis|pharma|opioids?|fda', '\\bdrugs?\\b'],
  ['free speech|speech|first amendment|censorship|press|journalism|media', 'first amendment|free speech|\\bspeech\\b|media freedom|freedom of expression'],
  ['religion|religious freedom|religious liberty|church and state', 'relig|free exercise|church'],
  ['housing|landlord tenant|landlords?|tenants?|evictions?|homeless|homelessness', 'housing|landlord|eviction|homeless'],
  ['education|schools?', 'education|\\bschools?\\b(?! clinic)'],
  ['labor|labor law|unions?|employment|employment law|workers?|jobs?', '\\blabor\\b|employment|\\bworkers?\\b|workplace'],
  ['child|children|kids|juvenile|foster care|youth', '\\bchild|juvenile|\\byouth\\b'],
  ['divorce|marriage|custody|family|adoption', 'family law|marriage|divorce'],
  ['lgbt|lgbtq|gay|gay rights|trans|transgender|queer|sexuality', 'sexual|same sex|\\bgender\\b'],
  ['women|womens rights|feminism|feminist|sexism|gender', '\\bgender\\b|\\bwomen|feminis|reproductive'],
  ['domestic violence|sexual assault|gender violence', 'gender (based )?violence'],
  ['race|racism|racial justice|discrimination|civil rights', '\\brac(e|ial|ism)\\b|civil rights|discrimination'],
  ['native americans?|tribal|tribes?|indigenous|indian law', '\\bindian law|american indian|indigenous|tribal|native american'],
  ['disability|disabilities|ada', 'disabilit'],
  ['war|military|laws? of war|armed conflict|veterans?', '\\bwar\\b|military|armed conflict|veterans|national security'],
  ['terrorism|terrorists?|guantanamo|counterterrorism', 'terror|guantanamo|national security'],
  ['mergers?|m and a|acquisitions?|takeovers?|deals?', 'mergers|acquisitions|corporate control|\\bdeals?\\b'],
  ['private equity|hedge funds?|investing|wall street|banking|banks?', 'private equity|hedge funds?|\\bbank(s|ing)?\\b|capital markets|securities|investment'],
  ['white collar|fraud|financial crime', 'white collar|\\bfraud'],
  ['negotiation|negotiating|mediation|arbitration|adr', 'negotiat|mediation|arbitration|dispute resolution'],
  ['trials?|trial practice|litigation|courtroom', '\\btrials?\\b|litigation'],
  ['farming|agriculture|food', '\\bfood\\b|agricultur'],
  ['wrongful convictions?|innocence|post conviction|habeas', 'post ?conviction|innocence|habeas|wrongful'],
  ['poverty|inequality|welfare|poor', 'poverty|inequality|welfare|social justice'],
  ['trade|tariffs?|international trade|globalization', '\\btrade\\b|international economic|globaliz'],
  ['art|museums?|music|fashion|film|entertainment', '\\b(arts?|museums?|music|musical|film|entertainment|fashion)\\b', true],
  ['aliens?|space|outer space', '\\bouter space'],
];
const ALIASES = new Map();
for (const [list, topic] of [[TOPICS, true], [SHORTHAND, false]]) for (const [says, re, only] of list) { const x = { re: new RegExp(re), only, topic };
  for (const s of says.split('|')) for (const w of s.endsWith('s?') ? [s.slice(0, -2), s.slice(0, -1)] : [s]) ALIASES.set(w, x); }
// A topic still being typed, such as "death pen". Only for several words: one word finds titles by its first letters.
const begun = (phrase) => { if (phrase.length > 5 && phrase.includes(' ')) for (const [k, x] of ALIASES) if (k.startsWith(phrase)) return { ...x, only: false, topic: true, typing: true }; return null; };
const CURRENT = 1000, MAXALIAS = 4, STOP = new Set(['and', 'the', 'of', 'in', 'a', 'an', 'to', 'prof', 'professor', 'with']);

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
  let offs, grps, staff;
  const offDocs = () => (offs ??= new Map([...D.byTerm].map(([term, list]) => [term, list.map((o) => ({ x: o, ...doc(o.title, o.prof.join(' '), [o.num, o.crn].filter(Boolean).map((c) => String(c).toLowerCase())) }))])));
  const grpDocs = () => (grps ??= D.groups.map((g) => ({ x: g, ...doc(g.title, [...new Set(g.off.flatMap((o) => o.prof))].join(' '), [...new Set(g.off.flatMap((o) => [o.num, o.crn]))].filter(Boolean).map(String)) })));
  const profDocs = () => (staff ??= D.profs.map((p) => ({ x: p, ...doc(p.name, '', []) })));

  const hits = new Map(); // query word -> Map(vocabulary word -> strength)
  function lookup(q) {
    offDocs(); grpDocs(); profDocs(); // every word must be in before an answer is kept: a page can open with a search in its address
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
      for (; n > 0; n--) { phrase = all.slice(i, i + n).join(' '); if ((alias = ALIASES.get(phrase) ?? (i + n === all.length ? begun(phrase) : null))) break; }
      if (!alias) { n = 1; phrase = all[i]; }
      i += n;
      if (!alias && STOP.has(phrase) && all.length > 1) continue;
      terms.push({ alias, lit: alias?.only ? [] : words(phrase).filter((w) => w === phrase || !STOP.has(w)) });
    }
    for (const t of terms) t.maps = t.lit.map((w) => [w, lookup(w)]);
    return terms;
  }

  const best = (list, m) => { let s = 0; for (const w of list) { const v = m.get(w); if (v > s) s = v; } return s; };
  function score(d, terms, q) { // -> [score, does every word really match, or is it only part of a word or a small slip?]
    let total = 0;
    for (const t of terms) {
      let s = 0;
      if (t.alias?.re.test(d.t)) s = t.alias.topic ? 6 : 30 + (d.t.search(t.alias.re) === 0 ? 15 : 0);
      let lit = t.maps.length ? 0 : -1;
      for (const [w, m] of t.maps) {
        let v = Math.max(best(d.tw, m), 0.8 * best(d.pw, m));
        if (d.cw.length && w.length >= 3 && d.cw.some((c) => c.startsWith(w))) v = Math.max(v, d.cw.includes(w) ? 20 : 8);
        if (!v) { lit = -1; break; }
        lit += v;
      }
      if (lit > 0) s = Math.max(s, lit / t.maps.length);
      if (!s) return null;
      total += s;
    }
    const real = total >= 5 * terms.length;
    if (d.t === q) total += 100; else if (d.t.startsWith(q)) total += 12;
    if (/^reading group|directed (research|reading)|fieldwork|^advanced/.test(d.t)) total -= 4;
    return [total - d.t.length * 0.02, real];
  }
  // boost: (course, really matches?) -> what else decides
  function run(docs, q, boost) {
    const terms = parse(q), nq = norm(q), out = [];
    if (!terms.length) return [];
    for (const d of docs) { const s = score(d, terms, nq); if (s) out.push({ d, s: s[0] + (boost?.(d.x, s[1]) ?? 0) }); }
    return out.sort((a, b) => b.s - a.s || (a.d.t < b.d.t ? -1 : a.d.t > b.d.t ? 1 : 0)).map((r) => r.d.x);
  }

  // The professors a search names: [name]. Every word must be a name of theirs, whole or (when no title starts that way) its first letters. Too many
  // people, such as everyone called John, is no answer. names: () => every name there is, also of those who left before the catalog.
  let all = null; const names = () => (all ??= [...new Set([...D.profs.map((p) => p.name), ...D.groups.flatMap((g) => g.off.flatMap((o) => o.prof))])].map((n) => [n, words(norm(n))]));
  function find(q) {
    const want = words(norm(q)).filter((w) => !STOP.has(w)); if (!want.length || want.length > 4 || ALIASES.has(want.join(' '))) return [];
    const maps = want.map(lookup), fit = names().map(([n, l]) => [n, Math.min(...maps.map((m) => best(l, m)))]), few = (v) => { const l = fit.filter(([, x]) => x === v).map(([n]) => n); return l.length <= 6 ? l : []; };
    if (fit.some(([, v]) => v === 10)) return few(10);
    if (want.some((w) => w.length < 4) || titled(want)) return [];
    return fit.some(([, v]) => v === 7) ? few(7) : want.some((w) => w.length < 5) ? [] : few(4); // the first letters of a name, or a small slip
  }
  let asked = [null]; const people = (q) => (asked[0] === q ? asked : (asked = [q, find(q)]))[1];
  const titled = (want) => grpDocs().some((d) => want.every((w) => d.tw.some((x) => x.startsWith(w))));
  /** The latest term in which one of these people taught the course, or ''. */
  const taughtIn = (g, who) => g.off.reduce((t, o) => (o.t > t && o.prof.some((n) => who.includes(n)) ? o.t : t), '');
  // A professor's courses: next term's, then the most recent.
  const byPerson = (l, who) => { const t = new Map(l.map((g) => [g, taughtIn(g, who)])); return l.sort((a, b) => t.get(b).localeCompare(t.get(a))); };

  // ---- what the descriptions say, for a topic that titles do not name
  const texts = new Map(); // term -> Promise<[offering, padded text]>
  const textsFor = (term) => {
    if (!texts.has(term)) texts.set(term, loadDesc(term).then(async (desc) => {
      const out = []; let t0 = performance.now(); // a year of descriptions takes a while to read: let the typing go on meanwhile
      for (const o of D.byTerm.get(term) ?? []) { if (desc[o.crn]) out.push([o, ` ${norm(String(desc[o.crn]).replace(/<[^>]*>|&[a-z#0-9]+;/gi, ' '))} `]); if (performance.now() - t0 > 8) { await new Promise((r) => setTimeout(r)); t0 = performance.now(); } }
      return out;
    }).catch((e) => { texts.delete(term); throw e; }));
    return texts.get(term);
  };
  // Build the index before the first keystroke.
  globalThis.requestIdleCallback?.(() => { offDocs(); grpDocs(); profDocs(); names(); }, { timeout: 1500 });

  const blank = (q) => !norm(q), cut = (q) => String(q ?? '').slice(0, 200); // a pasted page is not a search, and must not freeze this one
  const api = {
    offerings(term, q) { if (blank(q)) return null; const l = run(offDocs().get(term) ?? [], q), who = people(q), theirs = (o) => o.prof.some((n) => who.includes(n)); return who.length ? l.sort((a, b) => theirs(b) - theirs(a)) : l; },
    // Next term's courses are ahead of equal ones. One that no longer runs comes after every current course that really matches, even
    // when the search is its whole title: "Criminal Procedure" last ran in 2005.
    groups(q) { if (blank(q)) return null; const l = run(grpDocs(), q, (g, real) => (!g.offered.length ? g.off.at(-1).t.slice(2, 4) / 10 : (real ? CURRENT : 5) + (g.offered.at(-1).startsWith(D.next) ? 3 : 0))), who = people(q); return who.length ? byPerson(l, who) : l; },
    profs: (q) => (blank(q) ? null : run(profDocs(), q)),
    /** Do so few titles have these very words that the descriptions are worth reading? */
    wantsDesc(q, term) {
      const w = words(norm(q)).filter((x) => !STOP.has(x)); const x = ALIASES.get(w.join(' ')); if (w.join('').length < 3 || /\d/.test(q) || (x && (x.only || !x.topic)) || people(q).length) return false; // shorthand (IP, PR) is not in any description
      const docs = term ? offDocs().get(term) ?? [] : grpDocs(); let n = 0;
      for (const d of docs) if ((term || d.x.offered?.length) && w.every((x) => d.tw.some((y) => y.startsWith(x) && (x.length > 3 || y === x))) && (++n > 2 || w.length > 2)) return false; // three words of one title are that title
      return true;
    },
    /** Classes of these terms whose description has the words: [offering], most mentions first. The phrase as typed counts; its words apart only when no class has the phrase. */
    async searchDesc(terms, q) {
      const want = words(norm(q)).filter((w, _, a) => a.length === 1 || !STOP.has(w)).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w)), end = (w) => (w.length > 3 ? '' : ' '); if (!want.length) return [];
      const lists = await Promise.allSettled(terms.map(textsFor)), ok = lists.filter((x) => x.status === 'fulfilled').flatMap((x) => x.value); if (!ok.length && lists.length) throw new Error('no descriptions');
      const times = (text, w) => text.split(w).length - 1, having = (needles) => ok.map(([o, text]) => [o, needles.reduce((n, w) => { const c = n && times(text, w); return c ? n + c : 0; }, 1)]).filter(([, n]) => n);
      const phrase = having([` ${want.join(' ')}${end(want.at(-1))}`]);
      return (phrase.length || want.length < 2 ? phrase : having(want.map((w) => ` ${w}${end(w)}`))).sort((a, b) => b[1] - a[1] || b[0].t.localeCompare(a[0].t)).map(([o]) => o);
    },
  };
  return { offerings: (t, q) => api.offerings(t, cut(q)), groups: (q) => api.groups(cut(q)), profs: (q) => api.profs(cut(q)), people: (q) => people(cut(q)), taughtIn, wantsDesc: (q, t) => api.wantsDesc(cut(q), t), searchDesc: (t, q) => api.searchDesc(t, cut(q)) };
}
