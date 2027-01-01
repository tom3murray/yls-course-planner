// Ranked course and professor search: multi-word, prefix, accent-insensitive, small typos, student shorthand.
import { loadDesc } from './data.js';
import { descText } from './desc.js';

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
  ['con law|conlaw|con law 1|con law 2|con law i|con law ii', '^constitutional law|constitutional law'],
  ['fed courts|fedcourts', '^federal courts|federal courts|federal jurisdiction'],
  ['fed jur|fed juris', '^federal jurisdiction'],
  ['fed income tax|fed income|fed tax|income tax|fit', '^federal income tax', true],
  ['tax', '^federal income tax|tax'],
  ['ip', '^intellectual property|intellectual property|patent|copyright|trademark', true],
  ['t and|t and e|trusts and estates|wills', '^wills|trusts? and estates|gift taxation|estate planning', true],
  ['trial ad|trial adv|trial advocacy', 'trial practice|pretrial', true],
  ['pr|prof resp|professional resp|legal ethics', '^professional responsibility|professional ethics', true],
  ['ethics', '^professional responsibility|ethic'],
  ['civ pro|civpro|civil procedure', '^procedure i$|^civil procedure|civil pretrial', true],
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
  ['imm', 'immigra|immigrant'],
  ['mfia', 'media freedom and information access', true],
  ['wirac', 'worker and immigrant rights', true],
  ['cjc', '^(advanced )?criminal justice clinic', true],
  ['cjac', 'criminal justice advocacy clinic', true],
  ['cmic', 'challenging mass incarceration', true],
  ['vlsc|veterans clinic', 'veterans legal services', true],
  ['ejlac|ej clinic', 'environmental justice law and advocacy', true],
  ['leap|cafe lab', 'environment and animals|animals food and environment', true],
  ['epc', 'environmental protection clinic', true],
  ['irc', 'immigrant rights clinic', true],
  ['ebc|eic', 'entrepreneurship and innovation clinic', true],
  ['sfalp', 'san francisco affirmative litigation', true],
  ['schell|lowenstein clinic', 'lowenstein', true],
];
// Topics in the words people use, and the titles they stand for (checked against every title in the catalog). A title that has
// the word itself comes first. `only`, as above, where the letters alone would match other words (AI, aid). The words of a topic are
// also what its descriptions are read for, except those in VAGUE. Last, for a title that does not show the link: [title, why, first?].
// first: the course most people mean, ahead of titles with the word.
const TOPICS = [
  ['corporate|corporate law|company law|companies|shareholders?|corporate governance|delaware', '^business organizations|\\bcorporate\\b|general counsel', false, ['^business organizations', 'The main course on corporate law', true]],
  ['business|business law|commercial law', '\\bbusiness\\b|\\bcorporate\\b|commercial|\\bdeals\\b|entrepreneur|accounting|\\bmergers?\\b|general counsel'],
  ['finance|financial|financial law|financial markets', 'financ|capital markets|securities|\\bbank(s|ing|ruptcy)?\\b'],
  ['contracts?|contract law', '\\bcontracts?\\b|(secured|commercial) transactions'],
  ['criminal justice|criminal justice reform', '\\bcriminal\\b|sentencing|incarcerat|prison|\\bpolic(e|ing)\\b|public defen|prosecution'],
  ['public defenders?|public defense|criminal defense', 'public defen|criminal (defense|justice)|incarceration|^criminal procedure'],
  ['prosecutors?|prosecution|prosecuting', 'prosecution|white collar|^criminal procedure'],
  ['fourth amendment|4th amendment|search and seizure|miranda', '^criminal procedure investigation', false, ['.', 'Covers searches, arrests and questioning by the police']],
  ['human rights', 'human rights|humanitarian|refugee'],
  ['national security|homeland security|foreign policy|foreign affairs|diplomacy', 'national ?security|natlsecurity|foreign (relations|affairs|policy)|diplomacy|\\bwar\\b|cybersecurity|terror'],
  ['judges?|judiciary|clerkships?|clerks?|clerking|courts', '\\bcourts?\\b|judicial|\\bjudg(e|es|ing)\\b|jurisdiction|appellate'],
  ['appeals?|appellate|appellate advocacy|moot court|oral argument', 'appellate|supreme court advocacy|advocacy in|\\bbriefs\\b'],
  ['class actions?|mass torts?', 'aggregate litigation|class action|complex litigation', false, ['^aggregate', 'Class actions and other lawsuits by many people']],
  ['personal injury|negligence|products? liability|medical malpractice', '^(advanced )?torts\\b|products liability'],
  ['legislation|statutes?|legislatures?|lobbying|congress', 'legislati|statutory interpretation|congress'],
  ['agencies|regulators?|bureaucracy|rulemaking', 'administrative law|regulatory|bureaucracy', false, ['^administrative law$', 'The law of government agencies']],
  ['equal protection|14th amendment|fourteenth amendment|affirmative action', 'equal protection|discrimination|civil rights'],
  ['separation of powers|executive power|presidents?|presidency', 'separation of powers|presiden|executive'],
  ['politics|political', '\\bpolitic|elections?\\b|democra|government'],
  ['philosophy|legal philosophy|jurisprudence|legal theory', 'philosoph|jurisprudence|legal (theory|thought)|private law theory|morality'],
  ['economics|law and economics|economic policy', '\\beconom|income distribution|game theory'],
  ['history|legal history', 'histor|originalism|slavery|civil rights movement'],
  ['public interest|social justice|impact litigation', 'social justice|impact litigation|affirmative litigation|civil rights|legal assistance|public defen|private law clinic'],
  ['mental health|psychology|psychiatry', 'mental health|\\bbrain\\b|behavioral|psycholog'],
  ['animals?|animal law|animal rights', '\\banimals?\\b'],
  ['energy|energy law|electricity|utilities', '\\benergy\\b|electricity|utility|carboni'],
  ['nonprofits?|non profits?|charities', 'nonprofit|charit'],
  ['death penalty|capital punishment|executions?|death row', 'capital punishment'],
  ['guns?|gun control|gun rights|firearms?|second amendment', '\\bguns?\\b'],
  ['abortions?|reproductive rights|roe|roe v wade|pregnancy|contraception', 'reproductive|abortion'],
  ['immigration|immigrants?|migrants?|migration|deportation|asylum|refugees?|border', 'immigra|migration|refugee'],
  ['startups?|start ups?|entrepreneurs?|founders?|venture capital|vc', 'entrepreneur|venture'],
  ['police|policing|cops?|police brutality', '\\bpolic(e|ing)\\b|^criminal procedure investigation', false, ['^criminal procedure', 'Covers searches, arrests and questioning by the police']],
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
  ['healthcare|health care|health|medicine|medical|doctors?|hospitals?|public health', 'health|\\bmedic(al|ine)\\b|bioethics|food and drug'],
  ['bioethics|medical ethics', 'bioethics|medical ethics|medicine ethics'],
  ['drugs?|marijuana|cannabis|pharma|opioids?|fda', '\\bdrugs?\\b'],
  ['free speech|speech|first amendment|1a|1st amendment|censorship|press|journalism|media', 'first amendment|free speech|\\bspeech\\b|media freedom|freedom of expression'],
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
  ['disability|disabilities', 'disabilit'],
  ['ada', 'disabilit', true],
  ['war|military|veterans?', '\\bwar\\b|humanitarian law|military|armed conflict|veterans|national security'],
  ['laws? of war|war crimes?|genocide|armed conflict|atrocities', 'humanitarian|human rights|armed conflicts?|\\bwar\\b'],
  ['terrorism|terrorists?|guantanamo|counterterrorism', 'terror|guantanamo|national security'],
  ['mergers?|m and|m and a|acquisitions?|takeovers?|deals?', '\\bmergers?\\b|acquisitions|corporate control|\\bdeals?\\b'],
  ['private equity|hedge funds?|investing|investments?|investors?|stocks?|wall street|banking|banks?|capital markets', 'private equity|hedge funds?|\\bbank(s|ing)?\\b|capital markets|securities|investment'],
  ['white collar|fraud|financial crime', 'white collar|\\bfraud'],
  ['negotiations?|negotiating|mediation|arbitration|adr', 'negotiat|mediation|arbitration|dispute resolution'],
  ['trials?|trial practice|courtroom|juries|jury trials?', '\\btrials?\\b|litigation'],
  ['litigation|litigators?|litigating', 'litigati|\\btrials?\\b'],
  ['farming|agriculture|food', '\\bfood\\b|agricultur'],
  ['wrongful convictions?|innocence|post conviction|habeas', 'post ?conviction|innocence|habeas|wrongful'],
  ['poverty|inequality|welfare|poor', 'poverty|inequality|welfare|social justice'],
  ['trade|tariffs?|international trade|globalization', '\\btrade\\b|international economic|globaliz'],
  ['art|museums?', '\\b(arts?|museums?)\\b', true],
  ['music|fashion|film|entertainment', '\\b(arts?(?! of argument)|museums?|music|musical|film|entertainment|fashion)\\b', true],
  ['real estate|zoning|land use', 'land use|^property|housing and community'],
  ['restructuring|chapter 11|ch 11|insolvency', 'bankruptcy'],
  ['patents?|trademarks?|trade secrets?|copyrights?', 'intellectual property|copyright'],
  ['section 1983|1983|qualified immunity|police misconduct', 'constitutional torts|constitutional litigation|civil rights'],
  ['title ix|title vii|sexual harassment', 'discrimination|employment|\\bgender\\b'],
  ['drafting|contract drafting|transactional', 'drafting|deals workshop|transactions'],
  ['state and local|local government|cities|city', 'local (government|law)'],
  ['statistics|stats|quantitative|data science', 'empirical'],
  ['slavery|reparations', 'slavery'],
  ['russia|ukraine', '\\brusso|ukraine'],
  ['llms?', 'large language|artificial intelligence|graduate seminar', true],
];
// Words that mean too many other things to look for them in a description: "deals with", "the founders", "a border case".
const VAGUE = new Set('deals?|founders?|border|poor|press|media|film|music|art|arts|trans|race|executions?|roe|ada|platforms|jobs?|schools?|city|cities|child|kids|family|trade|courts|judges?|clerks?|clerking|political|companies|business|history|statutes?|appeals?|trials?|war|speech|internet|workers?|congress|economics|agencies|health|medical|conservation|stocks?|cops?|robots?|utilities'.split('|'));
const ALIASES = new Map();
for (const [list, topic] of [[TOPICS, true], [SHORTHAND, false]]) for (const [says, re, only, link] of list) { const x = { re: new RegExp(re), only, topic, also: topic ? says.split('|').filter((s) => !VAGUE.has(s)) : [], ...(link && { why: [new RegExp(link[0]), link[1]], first: link[2] && new RegExp(link[0]) }) };
  for (const s of says.split('|')) for (const w of s.includes('s?') ? [s.replace('s?', ''), s.replace('s?', 's')] : [s]) ALIASES.set(w, x); }
/** Is this a nickname for a course, such as IP or biz orgs? A topic, such as climate, is not. */
export const isShorthand = (phrase) => ALIASES.get(norm(phrase))?.topic === false;
export const isTopic = (phrase) => ALIASES.has(norm(phrase)); // a nickname or a topic
// A topic still being typed, such as "death pen" or "asyl". `known`: titles or names begin with these letters, so one word finds those instead.
const begun = (phrase, known) => { if (phrase.includes(' ') ? phrase.length > 4 : phrase.length > 2 && !known) for (const [k, x] of ALIASES) if (k.startsWith(phrase)) return { ...x, only: false, topic: true, typing: true }; return null; };
// A nickname or topic with a slip in it, such as "imigration" or "death penelty"; the last word may still be unfinished.
const slips = (w) => (w.length >= 8 ? 2 : w.length >= 5 ? 1 : 0);
function slipped(list, last) {
  for (const max of [1, 2]) for (const prefix of last ? [false, true] : [false]) for (const [k, x] of ALIASES) {
    const key = words(k); if (key.length !== list.length) continue;
    if (list.every((w, i) => w === key[i] || (slips(w) && key[i].length > 4 && near(w, key[i], Math.min(max, slips(w)), prefix && i === list.length - 1)))) return { ...x, says: key };
  }
  return null;
}
// Other ways to write a word: abbreviations (one way), and the first names people go by (either way).
const SAME = new Map();
for (const l of ['natl nat national', 'intl international', 'govt gov government', 'adv advanced', 'const constitutional constitution', 'envtl env environmental', '1st first', 'litig litigation', 'econ economics economic', 'neg negotiation negotiating', 'dept department', 'ct court courts', 'cts courts', 'sup supreme', 'fin financial finance', 'reg regulation regulatory', 'con constitutional'].map(words)) for (const [i, w] of l.entries()) if (w.length < 6 && w !== 'first') SAME.set(w, l.slice(i + 1));
for (const l of ['michael mike', 'james jim jimmy', 'robert bob rob', 'william bill', 'daniel dan danny', 'katherine kathryn catherine kate katie kathy', 'anthony tony', 'joshua josh', 'joseph joe', 'jonathan jon john', 'benjamin ben', 'matthew matt', 'thomas tom', 'richard dick rick', 'christopher chris', 'christine chris', 'nicholas nick', 'elizabeth liz beth betsy', 'jennifer jen jenny', 'andrew andy drew', 'david dave', 'douglas doug', 'stephen steven steve', 'edward ted ned', 'susan sue', 'samuel sam', 'judith judy', 'jeffrey jeff', 'gregory greg', 'patricia patty', 'rebecca becca becky', 'alexander alex', 'abbe abby', 'philip phil', 'kenneth ken', 'lawrence larry', 'peter pete', 'charles charlie chuck', 'jessica jess', 'timothy tim', 'ronald ron', 'donald don', 'eugene gene', 'margaret maggie meg peggy'].map(words)) for (const w of l) SAME.set(w, [...(SAME.get(w) ?? []), ...l.filter((x) => x !== w)]);
// The letters a course goes by: IRAP, ROLC, MHJC, LPE. From each part of a title, up to the word that says what it is, with and without the small words.
const SMALL = new Set(['and', 'the', 'of', 'in', 'a', 'an', 'to', 'for', 'on']);
function initials(title) {
  const out = new Set();
  for (const part of String(title).split(/[:—(]/)) {
    let l = words(norm(part)); if (l[0] === 'advanced') l = l.slice(1);
    const end = l.findIndex((w) => /^(clinic|project|lab|practicum)$/.test(w)); if (end > 0) l = l.slice(0, end + 1);
    for (const m of [l, l.filter((w) => !SMALL.has(w)), ...(end > 0 ? [l.slice(0, -1).filter((w) => !SMALL.has(w))] : [])]) if (m.length > 2 && m.length < 8) out.add(m.map((w) => w[0]).join(''));
  }
  return out;
}
const CURRENT = 1000, MAXALIAS = 4, STOP = new Set(['and', 'the', 'of', 'in', 'a', 'an', 'to', 'prof', 'professor', 'with']), FILLER = ['law', 'class', 'courses', 'seminar', 'clinic', 'yale'];

// Is the edit distance (with swapped letters) between a and b at most `max`? Also accepts a matching prefix of b.
const masks = new Map(), rows = [0, 1, 2].map(() => new Uint8Array(256)); // which letters a word has
const mask = (w) => { let m = masks.get(w); if (m === undefined) { m = 0; for (let i = 0; i < w.length; i++) m |= 1 << (w.charCodeAt(i) % 32); if (masks.size > 20000) masks.clear(); masks.set(w, m); } return m; };
function near(a, b, max, prefix) {
  if (a.length > 60) return false;
  let miss = mask(a) & ~mask(b), k = 0; while (miss) { miss &= miss - 1; if (++k > max) return false; } // each slip accounts for one letter that b lacks
  if (!prefix && Math.abs(a.length - b.length) > max) return false;
  const n = Math.min(b.length, a.length + max);
  let [two, prev, row] = rows; for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = row[0] = i;
    for (let j = 1; j <= n; j++) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, two[j - 2] + 1);
      row[j] = d; if (d < best) best = d;
    }
    if (best > max) return false;
    [two, prev, row] = [prev, row, two];
  }
  if (!prefix) return prev[b.length] <= max;
  for (let j = Math.max(0, a.length - max); j <= n; j++) if (prev[j] <= max) return true;
  return false;
}

export function makeSearch(D) {
  const vocab = new Set(), letters = new Set(), add = (s) => { const w = words(s); for (const x of w) vocab.add(x); return w; };
  const doc = (title, profs, codes) => { const t = norm(title), p = norm(profs); const ac = codes.length ? initials(title) : new Set(); for (const a of ac) letters.add(a); return { t, tw: add(t), pw: add(p), cw: codes, ac }; };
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
    for (const w of SAME.get(q) ?? []) if (vocab.has(w)) m.set(w, 9);
    if (!m.size && q.length > 2) for (const [k, l] of SAME) if (k.startsWith(q)) for (const w of l) if (vocab.has(w)) m.set(w, 7); // "mik", on the way to Mike
    m.initials = letters.has(q) && !vocab.has(q);
    m.known = m.initials || [...m.values()].some((v) => v > 2);
    if (!m.size && !m.initials && !digits && q.length >= 4) {
      for (const max of q.length >= 8 ? [1, 2] : [1]) { if (m.size) break; // the nearest words only
      for (const w of vocab) if (w.length < 4) continue; else if (near(q, w, max, false)) m.set(w, 4); else if (q.length >= 5 && w.length > q.length && near(q, w, max, true)) m.set(w, 3); }
    }
    if (hits.size > 500) hits.clear();
    hits.set(q, m); return m;
  }

  // "whitecollar": two words of the catalog without the space.
  const part = (w) => vocab.has(w) || SAME.has(w);
  function apart(w) {
    if (w.length < 7 || ALIASES.has(w) || lookup(w).known) return [w];
    for (let i = 3; i <= w.length - 3; i++) if (part(w.slice(0, i)) && part(w.slice(i))) return [w.slice(0, i), w.slice(i)];
    return [w];
  }
  const aliasOf = new Map(); // phrase -> alias, for the last words typed and for others
  function alias(list, last) {
    const phrase = list.join(' '), key = `${last} ${phrase}`; if (ALIASES.has(phrase)) return ALIASES.get(phrase); if (aliasOf.has(key)) return aliasOf.get(key);
    const known = list.every((w) => lookup(w).known), x = (last ? begun(phrase, known) ?? (!known && list.length > 1 && list.at(-1).length > 2 ? begun(phrase.slice(0, -1), known) : null) : null) ?? (known ? null : slipped(list, last));
    if (aliasOf.size > 500) aliasOf.clear();
    aliasOf.set(key, x); return x;
  }

  function parse(q) {
    const all = words(norm(q).replace(/^(.*\d{5}) \d\d?$/, '$1')).flatMap(apart), terms = [];
    for (let i = 0; i < all.length;) {
      let n = Math.min(MAXALIAS, all.length - i), x = null, phrase = '';
      for (; n > 0; n--) { phrase = all.slice(i, i + n).join(' '); if ((x = alias(all.slice(i, i + n), i + n === all.length))) break; }
      if (!x) { n = 1; phrase = all[i]; }
      i += n; const last = i === all.length && terms.length > 0;
      if (last && x?.only && phrase.length < 3) x = { ...x, only: false }; // "intellectual pr" is not about PR yet
      if (last && !x && phrase.length > 2 && phrase.length < 5 && !/\d/.test(phrase) && !lookup(phrase).size && !lookup(phrase).initials) continue; // a word just begun, with a slip: what the others find stays
      if (!x && STOP.has(phrase) && all.length > 1) continue;
      terms.push({ alias: x, lit: x?.only ? [] : words(phrase).filter((w) => w === phrase || (!STOP.has(w) && (!x || w.length > 1))) }); // the "m" of M&A is not every word with an m
    }
    for (const t of terms) {
      t.maps = t.lit.map((w) => [w, lookup(w)]);
      if (t.alias?.says) t.maps = t.maps.map(([w, m], i) => [w, m.known || t.alias.says.length !== t.lit.length ? m : both(m, lookup(t.alias.says[i]))]); // what was meant, and what it is close to
      else if (t.alias && !t.alias.typing && t.maps.some(([, m]) => !m.known)) t.maps = []; // "landlord" is a topic, not a slip for Langford
    }
    return terms;
  }

  const both = (a, b) => { const m = new Map(a); for (const [w, v] of b) m.set(w, Math.max(v, m.get(w) ?? 0)); return m; };
  const best = (list, m) => { let s = 0; for (const w of list) { const v = m.get(w); if (v > s) s = v; } return s; };
  function score(d, terms, q) { // -> [score, does every word really match, or is it only part of a word or a small slip?]
    let total = 0;
    for (const t of terms) {
      let s = 0;
      if (t.alias?.re.test(d.t)) s = t.alias.topic && !t.alias.first?.test(d.t) ? 6 : 30 + (d.t.search(t.alias.re) === 0 ? 15 : 0);
      let lit = t.maps.length ? 0 : -1;
      for (const [w, m] of t.maps) {
        let v = Math.max(best(d.tw, m), 0.8 * best(d.pw, m));
        if (d.cw.length && w.length >= 3 && d.cw.some((c) => c.startsWith(w))) v = Math.max(v, d.cw.includes(w) ? 20 : 8);
        if (m.initials && d.ac.has(w)) v = Math.max(v, 10);
        if (!v) { lit = -1; break; }
        lit += v;
      }
      if (lit > 0) { lit /= t.maps.length; s = Math.max(s, lit + (t.alias?.topic && lit >= 7 ? 5 : 0)); } // a title with the word itself is ahead of its topic
      if (!s && terms.length > 1 && t.lit.length && 'clinic'.startsWith(t.lit[0]) && /\b(project|practicum|partnerships)\b/.test(d.t)) s = 5; // "irap clinic"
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
    const terms = parse(q), out = [], nq = words(norm(q)).slice(0, 30).map((w) => { const m = lookup(w); return m.known || m.size !== 1 || w.length < 5 ? w : [...m.keys()][0]; }).join(' '); // with a slip put right, to compare with whole titles
    if (!terms.length) return [];
    const go = (terms) => { for (const d of docs) { const s = score(d, terms, nq); if (s) out.push({ d, s: s[0] + (boost?.(d.x, s[1]) ?? 0) }); } };
    go(terms);
    if (!out.length && terms.length > 1) { const l = terms.filter((t) => !FILLER.some((w) => t.lit.length === 1 && w.startsWith(t.lit[0]))); if (l.length && l.length < terms.length) go(l); } // "startup law", when no such title says "law"
    return out.sort((a, b) => b.s - a.s || (a.d.t < b.d.t ? -1 : a.d.t > b.d.t ? 1 : 0)).map((r) => r.d.x);
  }

  // The professors a search names: [name]. Every word must be a name of theirs, whole or (when no title starts that way) its first letters. Too many
  // people, such as everyone called John, is no answer. names: () => every name there is.
  let all = null; const names = () => (all ??= [...new Set([...D.profs.map((p) => p.name), ...D.groups.flatMap((g) => g.off.flatMap((o) => o.prof))])].map((n) => [n, words(norm(n))]));
  function find(q) {
    const want = words(norm(q)).filter((w) => !STOP.has(w)); if (!want.length || want.length > 4 || ALIASES.has(want.join(' '))) return [];
    const maps = want.map(lookup), fit = names().map(([n, l]) => [n, Math.min(...maps.map((m) => best(l, m)))]), few = (v) => { const l = fit.filter(([, x]) => x === v).map(([n]) => n); return l.length <= 6 ? l : []; };
    for (const v of [10, 9]) if (fit.some(([, x]) => x === v)) return few(v); // the name itself, or a short form of it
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
  // Without the list of other clinics one may not combine, which would make every clinic match "immigrant rights".
  const plain = (html) => descText(html).replace(/Note: Students may not be enrolled[^.]*\./g, ' ').replace(/&(#39|rsquo|lsquo);/g, '’').replace(/&[lr]dquo;|&quot;/g, '"').replace(/&[a-z#0-9]+;/gi, ' ');
  // The topic of a whole search, also with "law" or "clinic" after it, or with a slip in it.
  const topicOf = (w) => { const less = w.filter((x) => !FILLER.includes(x)), at = (l) => l.length > 0 && l.length <= MAXALIAS && (ALIASES.get(l.join(' ')) ?? (l.every((x) => lookup(x).known) ? null : slipped(l, false))); const whole = at(w); if (whole) return { ...whole, left: w }; const part = less.length < w.length && at(less); return part ? { ...part, left: less } : null; };
  /** A few words around the first place that made a description match: [before, the words, after]. */
  function quote(html, re) {
    const t = plain(html), m = re.exec(t); if (!m) return null; const i = m.index, j = i + m[0].length;
    let a = t.slice(0, i).split(/[.!?]\s/).at(-1), b = t.slice(j).split(/[.!?](\s|$)/)[0]; const cutA = a.length > 42, cutB = b.length > 42;
    if (cutA) a = a.slice(-42).replace(/^\S*\s/, ''); if (cutB) b = b.slice(0, 42).replace(/[\s,;:]+\S*$/, ''); return [(cutA ? '…' : '') + a, m[0], b + (cutB ? '…' : '')];
  }
  const texts = new Map(); // term -> Promise<[offering, padded text]>
  const textsFor = (term) => {
    if (!texts.has(term)) texts.set(term, loadDesc(term).then(async (desc) => {
      const out = []; let t0 = performance.now(); // a year of descriptions takes a while to read: let the typing go on meanwhile
      for (const o of D.byTerm.get(term) ?? []) { if (desc[o.crn]) out.push([o, ` ${norm(plain(desc[o.crn]))} `, desc[o.crn]]); if (performance.now() - t0 > 8) { await new Promise((r) => setTimeout(r)); t0 = performance.now(); } }
      return out;
    }).catch((e) => { texts.delete(term); throw e; }));
    return texts.get(term);
  };
  // Build the index before the first keystroke.
  globalThis.requestIdleCallback?.(() => { offDocs(); grpDocs(); profDocs(); names(); }, { timeout: 1500 });

  const blank = (q) => !norm(q), cut = (q) => String(q ?? '').slice(0, 200); // a pasted page is not a search, and must not freeze this one
  const api = {
    offerings(term, q) { if (blank(q)) return null; const l = run(offDocs().get(term) ?? [], q), who = people(q), theirs = (o) => o.prof.some((n) => who.includes(n)); return who.length ? l.sort((a, b) => theirs(b) - theirs(a)) : l; },
    // Next term's courses are ahead of equal ones.
    groups(q) { if (blank(q)) return null; const l = run(grpDocs(), q, (g, real) => (real ? CURRENT : 5) + (g.offered.at(-1).startsWith(D.next) ? 3 : 0)), who = people(q); return who.length ? byPerson(l, who) : l; },
    profs: (q) => (blank(q) ? null : run(profDocs(), q)),
    /** Are the descriptions worth reading? For a topic always, for another word when few titles have it. */
    wantsDesc(q, term) {
      const w = words(norm(q)).filter((x) => !STOP.has(x)), x = topicOf(w), named = ALIASES.get(w.join(' ')); if ((w.join('').length < 3 && !x?.topic) || /\d{3}/.test(q) || (named && !named.topic) || people(q).length) return false; // shorthand (IP, PR) is not in any description
      if (x?.topic) return true;
      const docs = term ? offDocs().get(term) ?? [] : grpDocs(); let n = 0;
      for (const d of docs) if (w.every((x) => d.tw.some((y) => y.startsWith(x) && (x.length > 3 || y === x))) && (++n > 2 || w.length > 2)) return false; // three words of one title are that title
      return true;
    },
    /** Why a title stands for the search when it does not show it: title -> a few words, or ''. */
    why(q) { const x = topicOf(words(norm(q)).filter((w) => !STOP.has(w)))?.why; return (title) => (x?.[0].test(norm(title)) ? x[1] : ''); },
    /** Classes of these terms whose description is about it, most mentions first: [{o, quote()}]. It has to come up twice, in the words typed or in others for the same topic, unless little else is found.
     *  Several words that are no topic count together, or else close to each other. */
    async searchDesc(terms, q) {
      const typed = words(norm(q)), all = typed.filter((w, _, a) => a.length === 1 || !STOP.has(w)), x = topicOf(all), want = (x?.left ?? all).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w)); if (!want.length) return [];
      const form = (w) => w + (w.length > 4 ? '(?:e?s|ally?|ics?|ions?|ations?|ing|ments?|ity|ive|e?ors?|ers?|y|ies|ed)?' : w.length > 3 ? 's?' : ''), gap = '[^a-zA-Z0-9]+', clinic = typed.includes('clinic');
      const lists = await Promise.allSettled(terms.map(textsFor)), ok = lists.filter((y) => y.status === 'fulfilled').flatMap((y) => y.value).filter(([o]) => !clinic || o.en === 'clinic'); if (!lists.some((y) => y.status === 'fulfilled') && lists.length) throw new Error('no descriptions');
      async function having(says, typed) { // patterns with plain spaces, and the one for the words themselves
        const own = new RegExp(` ${typed}(?= )`), re = new RegExp(` (?:${says.join('|')})(?= )`, 'g'), shown = new RegExp(`\\b(?:${says.join('|').replaceAll(' ', gap)})\\b`, 'i'), out = []; let t0 = performance.now();
        for (const [o, text, html] of ok) { const n = text.match(re)?.length; if (n) out.push({ o, n, own: own.test(text), quote: () => quote(html, shown) }); if (performance.now() - t0 > 8) { await new Promise((r) => setTimeout(r)); t0 = performance.now(); } }
        return out;
      }
      const also = x?.topic ? x.also : [], phrase = (x?.says ?? want).map(form).join(' '); let hit = await having([...(x && !x.says && VAGUE.has(want.join(' ')) && also.length ? [] : [phrase]), ...also], phrase);
      if (!hit.length && want.length > 1) { const near = `(?: [a-z0-9]+){0,8}? `; const two = [want.map(form).join(near), [...want].reverse().map(form).join(near)]; hit = await having(two, `(?:${two.join('|')})`); }
      const strong = hit.filter((y) => y.n > 1), found = terms.length > 1 ? api.groups(q).length : api.offerings(terms[0], q).length, enough = new Set(strong.map((y) => y.o.g)).size + found > 2;
      return (enough ? strong : hit.filter((y) => y.n > 1 || y.own)).sort((a, b) => b.n - a.n || b.o.t.localeCompare(a.o.t));
    },
  };
  return { offerings: (t, q) => api.offerings(t, cut(q)), groups: (q) => api.groups(cut(q)), profs: (q) => api.profs(cut(q)), people: (q) => people(cut(q)), taughtIn, why: (q) => api.why(cut(q)), wantsDesc: (q, t) => api.wantsDesc(cut(q), t), searchDesc: (t, q) => api.searchDesc(t, cut(q)) };
}
