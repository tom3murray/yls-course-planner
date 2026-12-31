// Ties the classes printed in the yearly bulletins (data/bulletins, written by parse.py) to the courses and professors of the
// catalog, and packs the years before the catalog for site/data/history.json. Facts only. Runs in every build, without the PDFs.
import { baseTitle, groupId, slug } from '../titles.mjs';

export const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’]/g, '').replace(/ı/g, 'i').replace(/[^a-z]+/g, ' ').trim();
/** "J.L. Pottenger Jr." -> {first: 'J.L.', last: 'Pottenger'}; "Fiona Scott Morton" -> {first: 'Fiona', last: 'Scott Morton'}. */
export function splitName(n) {
  const s = n.replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, ''), m = /^(\S+)\s+(?:(?:[A-Z]\.|\([^)]*\))\s+)*(.+)$/.exec(s);
  return m ? { first: m[1], last: m[2] } : { first: s, last: s };
}
const initials = (n) => (splitName(n).first.match(/[A-ZÀ-Þ]/g) ?? []).map((c) => plain(c)).join('');
const within = (a, b) => { let i = 0; for (const c of b) if (c === a[i]) i++; return i === a.length; }; // letters of a, in order, in b

const GAP = 8; // years between two sightings of a name before we stop taking it for the same person
/** Printed name -> full catalog name, only where one person fits. rows: [{term, prof}], catalog: Map(full name -> [years]). */
export function namesOf(rows, catalog) {
  const full = new Map(), printed = new Map(), out = new Map(), key = (n) => { const x = splitName(n); return plain(x.last) + '|' + plain(x.first)[0]; }, add = (m, k, v) => m.set(k, (m.get(k) ?? new Set()).add(v));
  // "Bell Monica" and "Scott Morton": the catalog's middle names are part of what splitName calls the surname, so the last word counts too.
  for (const n of catalog.keys()) { const x = splitName(n), w = x.last.split(' '); for (let i = 0; i < w.length; i++) add(full, plain(w.slice(i).join(' ')) + '|' + plain(x.first)[0], n); }
  const years = new Map();
  for (const r of rows) for (const n of r.prof) { add(printed, key(n), n); add(years, n, +r.term.slice(0, 4)); }
  for (const [k, forms] of printed) {
    const who = [...(full.get(k) ?? [])]; if (who.length !== 1) continue;
    const ini = [...new Set([...forms].map(initials))]; if (ini.some((a) => ini.some((b) => !within(a.slice(1), b.slice(1)) && !within(b.slice(1), a.slice(1))))) continue; // A.M. Miller and A.R. Miller: two people
    const seen = [...new Set([...[...forms].flatMap((n) => [...years.get(n)]), ...catalog.get(who[0])])].sort((a, b) => b - a), first = Math.min(...catalog.get(who[0]));
    let from = seen[0]; for (const y of seen) { if (from - y > GAP) break; from = y; }
    if (from <= first && [...forms].every((n) => [...years.get(n)].every((y) => y >= from))) for (const n of forms) out.set(n, who[0]);
  }
  return out;
}

// ---- the faculty lists in the front pages, with full names (faculty.py)
const lead = (a, b) => a === b || (a.length === 1 && b.startsWith(a)) || (b.length === 1 && a.startsWith(b)); // "j" and "jonathan"
const inOrder = (a, b) => { let i = 0; for (const w of b) if (i < a.length && lead(a[i], w)) i++; return i === a.length; };
const SHORT = { jim: 'james', rick: 'richard', dick: 'richard', nick: 'nicholas', mike: 'michael', bill: 'william', bob: 'robert', tom: 'thomas', marc: 'mark', kate: 'katherine', dan: 'daniel' };
const first = (a, b) => lead(a, b) || (SHORT[a] ?? a) === (SHORT[b] ?? b) || (Math.min(a.length, b.length) > 2 && (a.startsWith(b) || b.startsWith(a))); // Doug and Douglas
/** "John M. Walker Jr." -> {given: ['john', 'm'], last: ['walker'], tail: 'jr'}. size: how many words the surname has. */
function nameParts(n, size = 1) {
  const tail = plain(/\s(Jr\.?|Sr\.?|I{2,3}|IV)$/.exec(n)?.[1] ?? ''), w = plain(n.replace(/,?\s+(Jr\.?|Sr\.?|I{2,3}|IV)$/, '').replace(/\./g, ' ').replace(/['’]/g, '')).split(' ');
  return { given: w.slice(0, -size), last: w.slice(-size), tail };
}
const sameLast = (a, b) => a.length === b.length && a.every((w, i) => w === b[i]);
const fit = (a, b) => a.given.length > 0 && b.given.length > 0 && first(a.given[0], b.given[0]) && (inOrder(a.given.slice(1), b.given.slice(1)) || inOrder(b.given.slice(1), a.given.slice(1)));
const known = (x) => (x.given[0]?.length === 1 && x.given[1]?.length > 1 ? { ...x, given: x.given.slice(1) } : x); // "G. Eric Brunstad" goes by Eric
const fits = (a, b) => fit(a, b) || fit(known(a), known(b));
const real = (n) => nameParts(n).given.some((w) => w.length > 1); // more than initials
/** The people of all the lists: [{name, names: Map(name -> last year), years: Set}]. Two spellings are one person only when nobody else could be meant.
 *  name: the catalog's spelling when it has this person, otherwise the newest one with a first name. */
export function peopleOf(faculty, catalog = new Map()) {
  const seen = new Map(), all = [];
  for (const [y, l] of Object.entries(faculty)) for (const n of l) seen.set(n, (seen.get(n) ?? new Set()).add(+y));
  const put = (q, n, years, p) => { q.names.set(n, Math.max(...years)); q.p.push(p); years.forEach((y) => q.years.add(y)); if (p.tail) q.tails.add(p.tail); };
  const like = (p) => all.filter((q) => sameLast(q.p[0].last, p.last) && q.p.every((x) => fits(x, p)) && (!q.tails.size || !p.tail || q.tails.has(p.tail)));
  const fresh = (n, years, p) => { const q = { names: new Map(), p: [], years: new Set(), tails: new Set() }; put(q, n, years, p); all.push(q); return q; };
  // The fullest names first, so that "Robert Gordon" can see whether "Robert W. Gordon" and "Robert J. Gordon" are two people.
  const list = [...seen].map(([n, years]) => ({ n, years, p: nameParts(n) })).sort((a, b) => b.p.given.join('').length - a.p.given.join('').length || (a.n < b.n ? -1 : 1));
  for (const { n, years, p } of list) {
    const who = like(p), q = who[0], senior = q && !!p.tail !== q.tails.size > 0 && [...years].some((y) => q.years.has(y)); // "John Smith" and "John Smith Jr." in one list: father and son
    if (who.length === 1 && !senior) put(q, n, years, p); else fresh(n, years, p);
  }
  for (const [n, y] of [...catalog].sort((a, b) => Math.max(...a[1]) - Math.max(...b[1]) || (a[0] < b[0] ? 1 : -1))) {
    const p = nameParts(n), who = like(p).filter((q) => y.some((c) => [...q.years].some((f) => Math.abs(c - f) <= GAP)));
    if (who.length === 1) { put(who[0], n, y, p); who[0].name = n; } else fresh(n, y, p).name = n;
  }
  for (const q of all) q.name ??= [...q.names].sort((a, b) => real(b[0]) - real(a[0]) || b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  return all;
}
const NEAR = 3; // years: a visitor may be listed the year before or after the class
/** Printed name + year of the bulletin -> person, or null when nobody or more than one person fits. */
export function whoIs(printed, year, people) {
  const s = splitName(printed), size = plain(s.last).split(' ').length, p = nameParts(printed, size);
  let all = people.map((q) => ({ q, f: [...q.names.keys()].map((n) => nameParts(n, size)).filter((x) => sameLast(x.last, p.last) && fits(p, x)) })).filter((x) => x.f.length && !(p.tail && x.q.tails.size && !x.q.tails.has(p.tail)));
  if (p.tail && all.some((x) => x.q.tails.has(p.tail))) all = all.filter((x) => x.q.tails.has(p.tail)); // the son is printed as the son
  const listed = all.filter((x) => x.q.years.has(year)); // the list of that very year settles it when it holds one person who fits
  if (listed.length === 1) return !p.tail === !listed[0].q.tails.size || all.length === 1 ? listed[0].q : null;
  // A printed middle initial decides when only one of them has it, and no middle name is known for the others.
  const byMiddle = (l, others) => { const sure = l.filter((x) => p.given.length > 1 && x.f.some((f) => f.given.length > 1 && inOrder(p.given.slice(1), f.given.slice(1)))); return sure.length === 1 && others.every((x) => x === sure[0] || x.f.every((f) => f.given.length === 1)) ? sure[0].q : null; };
  if (listed.length) return byMiddle(listed, all);
  // Not in that list: one person of the years around it, and nobody else of that time.
  const time = (d) => all.filter((x) => [...x.q.years].some((y) => Math.abs(y - year) <= d)), rivals = time(GAP), near = time(NEAR);
  return rivals.length === 1 && near.length === 1 ? near[0].q : byMiddle(near, rivals);
}

// Names that the rules cannot settle, read in the bulletins: misprints, and visitors whom no faculty list has. "name" or "name|school year" -> the person.
const MEANT = {
  'A. Van Cleave': 'Anna VanCleave', 'T. Ullman': 'Thomas Ullmann', 'N. Guggenberg': 'Nikolas Guggenberger', 'R. Pruslow': 'Darren J. Pruslow', 'J.L. Pottenger': 'J.L. Pottenger Jr.', 'D.L. Curtis': 'Dennis E. Curtis', 'L.C. de Baca': 'Luis C.deBaca',
  'M. Maduro': 'Miguel Maduro', 'K. Dannenbaum': 'Tom Dannenbaum', 'K.T. Dannenbaum': 'Tom Dannenbaum', 'A. Sachs': 'Albie Sachs', 'N. Lenoir': 'Noëlle Lenoir', 'A.C. Miller': 'Andrew Miller',
  'A. Miller|2022': 'Ali Miller', // Health Justice Practicum
  'J. Katz|2005': 'Joette Katz', 'J. Katz|2007': 'Joette Katz', // Ethics and Litigation, with Judge Palmer. Jay Katz was still in the lists.
};
const ONE = { 'Robert W. Gordon': 'Robert Gordon' }; // the catalog's spelling of American Legal Profession's teacher. The lists have three people called Robert Gordon.

// ---- titles
export const cleanTitle = (t) => baseTitle(t.replace(/^\[(The|An?)\]\s*/i, '$1 ').replace(/\s+\/\s+/g, '/').replace(/\s+\[[^\]]+\]$/, ''));
const text = (t) => plain(t.replace(/\d+/g, (d) => d.replace(/\d/g, (c) => 'abcdefghij'[c]) + 'q').replace(/\bU\.?S\.?(?=\W|$)|\bUnited States\b/g, 'usa').replace(/[-–/]/g, ' ')); // a year in a title counts as a word
const SKIP = new Set('the a an of and in to for on at with its law legal seminar clinic course topics part issues current selected at'.split(' '));
// Words that make another course of it, however alike the rest is.
const KIND = [[/\badvanced\b/, 'advanced'], [/\bfield ?work\b/, 'fieldwork'], [/\b(directed|supervised|independent|individual|advanced) (research|reading|study|writing)\b/, 'research'], [/reading group/, 'group'], [/\bii$|\bpart ii\b/, 'two'], [/\bworkshop\b/, 'workshop'], [/\bcolloquium\b/, 'colloquium'],
  [/\binternational\b/, 'international'], [/\bcomparative\b/, 'comparative'], [/\bquantitative\b/, 'quantitative'], [/\badjudicat|\bdisposition\b|\bpretrial\b/, 'adjudication'], [/\binvestigat|\bpolice practices\b/, 'investigation']];
const kindOf = (s) => KIND.filter(([re]) => re.test(s)).map(([, k]) => k).join();
const stem = (w) => w.replace(/ies$/, 'y').replace(/(ss|us|is)$/, '$1.').replace(/s$/, '').replace(/\.$/, '').replace(/ation$/, 'ate');
const words = (s) => new Set(s.split(' ').filter((w) => w && !SKIP.has(w) && !/^(i|directed|supervised|independent|individual|research|advanced|fieldwork)$/.test(w)).map(stem));
/** 'same' | 'unsure' | 'no', for two titles that share a course number. sameProf: one person has taught both. */
export function alike(a, b, sameProf = false) {
  const x = text(a), y = text(b); if (x === y) return 'same';
  const p = words(x), q = words(y), both = [...p].filter((w) => q.has(w)).length, part = both / new Set([...p, ...q]).size, few = Math.min(p.size, q.size);
  if (!both) return p.size + q.size ? 'no' : kindOf(x) === kindOf(y) ? 'same' : 'no';
  if (kindOf(x) !== kindOf(y)) return part >= 0.5 ? 'unsure' : 'no';
  const dates = (t) => (t.match(/\b\d{4}\b/g) ?? []).join(); if (dates(a) !== dates(b)) return 'unsure'; // two halves of a history
  const head = (t) => text(t.split(':')[0].replace(/\([^)]*\)/g, '')), prefix = head(a) === head(b);
  if (prefix && (sameProf || /workshop|colloquium/.test(head(a)))) return 'same'; // the same course with a subtitle, or a new theme every year
  if (part >= 0.75 || (sameProf && part >= 0.6)) return 'same';
  return part >= 0.3 || both === few ? 'unsure' : 'no';
}

// Renames that the rule above cannot be sure of, each checked by hand: the same number, and the same professor before and after.
export const RENAMED = {
  'torts-i': 'torts-and-regulation-i', 'justice': 'social-justice', 'employment-law': 'employment-and-labor-law',
  'trusts-and-estates': 'wills-trusts-and-estates', 'wealth-transfer-law-trusts-and-estates': 'wills-trusts-and-estates',
  'immigration-law-policy-and-constitutional-rights': 'immigration-law',
  'corruption-economic-development-and-democracy': 'democracy-corruption-and-accountable-government',
  'conservative-critiques-of-the-administrative-state': 'reconsideration-of-the-administrative-state',
  'regulation-of-emerging-technologies': 'regulating-emerging-technologies',
  'environmental-management-and-strategic-advantage': 'corporate-environmental-management-and-strategy',
  'working-with-intellectual-property-patents-and-trade-secrets': 'advanced-intellectual-property-litigation-patents-and-trade-secrets',
  'advanced-immigration-policy-reform-and-strategic-litigation': 'advanced-immigration-topics-and-litigation-seminar',
  'advanced-immigration-policy-reform-administrative-advocacy-and-strategic-litigation': 'advanced-immigration-topics-and-litigation-seminar',
  'advanced-property-and-legal-history-supervised-research': 'advanced-property-directed-research',
  'local-government-in-action-workshop-on-affirmative-litigation-in-the-city-of-san-francisco': 'local-government-in-action-san-francisco-affirmative-litigation-project',
  'specialized-legal-research-in-foreign-and-international-law': 'research-methods-in-foreign-and-international-law',
  'legal-research-in-international-law': 'research-methods-in-foreign-and-international-law',
  'specialized-legal-research-corporate-law': 'specialized-legal-research-in-corporate-law',
  'research-methods-in-regulatory-and-administrative-law': 'research-methods-in-statutory-and-regulatory-law',
  'research-methods-in-american-legal-history': 'research-methods-in-united-states-legal-history',
  'legal-theory-colloquium': 'legal-theory-workshop-colloquium',
  'community-lawyering': 'community-lawyering-clinic',
  'strategic-advocacy-clinic': 'civil-rights-advocacy-clinic', 'advanced-strategic-advocacy-clinic': 'advanced-civil-rights-advocacy-clinic-seminar',
  // Read side by side in the bulletins: the same description under a new name, or the same number and professor in the next year it ran.
  'legal-writing': 'theory-and-practice-of-crafting-memos-and-briefs', 'legal-research-methods-and-sources': 'advanced-legal-research-methods-and-sources',
  'administrative-law-the-conservative-critique': 'reconsideration-of-the-administrative-state', 'appellate-litigation-project': 'advanced-appellate-litigation-project',
  'police-law-and-policy-clinic': 'policing-law-and-policy-clinic', 'advanced-police-law-and-policy-clinic': 'advanced-policing-law-and-policy-clinic', 'access-to-law-school-workshop': 'access-to-law-school-fieldwork',
  'iraqi-refugee-assistance-project': 'international-refugee-assistance-project', 'global-refugee-legal-assistance': 'international-refugee-assistance-project',
  'advanced-iraqi-refugee-assistance-project': 'advanced-international-refugee-assistance-project', 'advanced-global-refugee-legal-assistance': 'advanced-international-refugee-assistance-project',
  'politics-law-and-economics-of-affirmative-action': 'democracy-and-distribution', 'law-and-history': 'law-politics-and-history', 'readings-on-the-corporation-as-a-social-actor': 'corporation-as-a-social-actor',
  'civil-liberties-and-national-security-post-9-11': 'civil-liberties-and-national-security-after-september-11', 'advanced-civil-liberties-and-national-security-post-9-11': 'advanced-civil-liberties-and-national-security-after-september-11',
  'civil-rights-era': 'civil-rights-revolution', 'communications-law': 'communications-and-internet-law', 'comparative-history-of-human-rights': 'human-rights-history-and-the-present',
  'immigration-citizenship-secularization-and-antidiscrimination-policies-and-laws': 'comparative-immigration-and-citizenship-laws-and-policies', 'immigration-citizenship-church-state-relations-and-antidiscrimination-policies-and-laws': 'comparative-immigration-and-citizenship-laws-and-policies',
  'strategic-impact-litigation-constitutional-and-civil-rights-issues': 'constitutional-and-civil-rights-impact-litigation', 'constitutional-impact-and-civil-rights-litigation': 'constitutional-and-civil-rights-impact-litigation',
  'contemporary-china-research-seminar': 'contemporary-china-and-us-china-relations-research-seminar', 'federal-courts-and-jurisdictions': 'federal-courts',
  'language-and-governance-seminar': 'law-language-and-cognition-seminar', 'medical-ethics-and-law-the-role-of-individual-choice': 'medical-ethics-and-law', 'policy-oriented-jurisprudence-reading-group': 'policy-oriented-jurisprudence',
  'professional-ethics-and-the-legal-profession': 'professional-responsibility-and-the-legal-profession', 'prosecution-externship': 'prosecution-externship-and-instruction',
  'trust-and-estates-family-wealth-transmission': 'wills-trusts-and-estates', 'wills-trusts-and-future-interests': 'wills-trusts-and-estates', 'financial-reporting-a-legal-perspective': 'financial-accounting',
  'race-and-the-law-african-americans-and-criminal-justice': 'race-class-and-punishment-seminar', 'evolution-of-ethical-attitudes-in-government-and-business': 'ethics-in-law-and-markets',
  'prehistory-of-american-administrative-law-seminar': 'american-administrative-law-in-historical-perspective-seminar', 'philosophy-of-law-i': 'philosophy-of-law-analytical-jurisprudence', 'philosophy-of-law-ii': 'philosophy-of-law-normative-jurisprudence',
  'advanced-sfalp': 'advanced-san-francisco-affirmative-litigation-project', 'taxation-independent-research': 'taxation-directed-research', 'american-legal-history-1861-1968': 'american-legal-history', 'american-legal-history-through-1860': 'american-legal-history',
  'current-topics-at-the-crossroads-of-law-and-finance': 'major-topics-in-law-and-finance', 'law-secrets-and-lying': 'laws-secrets-and-lying', 'rethinking-sovereignty-cosmopolitanism-rights-and-popular-constitutionalism': 'rethinking-sovereignty-human-rights-and-globalization',
  'capital-markets-and-financial-instruments-regulation-clinic': 'financial-markets-and-corporate-law-clinic', 'international-law-and-foreign-affairs-seminar': 'international-law-and-foreign-relations-seminar',
  'choice-of-law-theory-and-practice': 'conflict-of-laws', 'legal-pluralism': 'legal-pluralism-and-global-law', 'hedge-funds-and-the-law': 'alternative-investments-and-the-law',
  'efficient-techniques-in-legal-research': 'introduction-to-legal-research-methods-and-sources', 'research-methods-in-american-law': 'introduction-to-legal-research-methods-and-sources', 'research-methods-in-united-states-law': 'introduction-to-legal-research-methods-and-sources',
  'resolution-of-investment-disputes': 'international-investment-law', 'public-interest-law': 'liman-public-interest-reading-group', 'public-interest-law-reading-group': 'liman-public-interest-reading-group', 'public-interest-reading-group-access-to-knowledge-a2k': 'liman-public-interest-reading-group',
  'liman-public-interest-workshop-moving-criminal-justice-the-possibilities-for-change': 'liman-public-interest-workshop', 'global-inside-counsel-the-challenges-of-an-in-house-lawyer-in-an-increasingly-integrated-w': 'practicing-in-house-in-an-increasingly-integrated-world',
  'challenges-of-a-general-counsel': 'lawyer-as-leader', 'challenges-of-a-general-counsel-lawyer-as-leader': 'lawyer-as-leader', 'election-law-2014': 'election-law', 'law-of-democracy-legal-structure-of-the-political-process': 'election-law',
  'race-and-gender-in-corporate-law-governance-and-theory': 'race-and-gender-in-corporate-law-and-governance', 'advanced-election-law': 'advanced-topics-in-election-law',
  'directed-research-on-sport-and-the-law-white-collar-crime-the-legal-regulation-of-musical-': 'sociolegal-studies-directed-research-and-writing', 'federal-criminal-law-advanced-research-seminar': 'criminal-law-and-procedure-advanced-research',
  'feminist-theory-seminar': 'feminist-legal-theory-seminar', 'advanced-trial-practice': 'advanced-civil-litigation', 'advanced-ced-clinic': 'advanced-community-and-economic-development-clinic-seminar',
  'economic-history-of-law-and-business': 'state-law-and-market-historical-perspectives', 'memetics': 'cultural-evolution-and-memetics', 'international-law-and-state-behavior-seminar': 'international-law-and-international-relations-seminar',
  'us-and-european-constitutionalism-a-comparison': 'comparing-us-and-european-constitutionalism', 'enforcing-antidiscrimination-law': 'litigating-antidiscrimination-laws',
  'chemical-controls': 'advanced-environmental-law-comparing-chemical-regulation-worldwide', 'working-with-intellectual-property': 'advanced-intellectual-property-litigation-patents-and-trade-secrets',
  'dignity-equality-and-community-transnationally': 'equality-citizenship-and-sovereignty-transnationally', 'advocacy-for-parents-and-children': 'advocacy-for-children-and-youth-clinic-seminar',
  'introduction-to-legal-scholarship': 'foundations-of-legal-scholarship', 'legislation-and-statutory-interpretation': 'legislation', 'introduction-to-transnational-law': 'introduction-to-international-and-transnational-law',
  'antitrust-research-seminar': 'antitrust-and-regulation-research-seminar', 'law-institutions-and-development-in-early-america': 'law-institutions-and-development-in-america-to-1850', 'international-trade-in-a-globalizing-world': 'international-trade-law-in-a-globalizing-world',
  'lasting-legacy-the-untold-story-of-how-warren-burgers-supreme-court-helped-transform-ameri': 'warren-burgers-supreme-court', 'introduction-to-the-regulatory-state': 'statutory-interpretation-in-the-regulatory-state', 'introduction-to-legal-writing': 'legal-writing-ii',
  'empirical-research-i': 'empirical-research-for-lawyers', 'past-present-and-future-of-global-climate-change-law-and-policy': 'past-present-and-future-of-global-climate-change-law-policy-and-diplomacy',
  'comparative-constitutional-law-seminar': 'us-constitution-and-comparative-constitutional-law-seminar', 'law-of-copyright': 'copyright-law',
  'frontiers-in-organizational-law': 'designing-organizations', 'legislative-and-popular-constitutionalism': 'democratic-constitutionalism', 'how-to-write-about-law-for-the-press-and-the-web': 'art-of-argument',
  'ethics-bureau-at-yale-pro-bono-professional-responsibility-advice': 'ethics-bureau-at-yale-pro-bono-professional-responsibility-advice-and-advocacy', 'housing-and-community-development': 'community-and-economic-development-clinic-seminar',
  'intellectual-property-the-law-of-scientific-and-cultural-production': 'intellectual-property-the-law-and-political-economy-of-scientific-and-cultural-production',
  'law-and-policy-of-the-private-pension-system': 'erisa-federal-regulation-of-pension-and-employee-benefit-plans-seminar', 'pension-and-employee-benefit-law': 'erisa-federal-regulation-of-pension-and-employee-benefit-plans-seminar',
};
// The same check, for a title that two courses have used: "number id" -> the course that this number is.
export const RENUMBERED = {
  '21248 comparative-constitutional-law-seminar': 'comparative-constitutional-law', // Ackerman's; the seminar of Amar and Calabresi ran beside it
  '20159 law-and-economics-directed-research': 'law-and-economics-directed-research-and-writing', // Ayres
  '20286 complex-civil-litigation': 'advanced-civil-procedure-and-legal-ethics-complex-civil-litigation', // Elliott's casebook course. Underhill's practical one has other numbers.
  '20208 corporate-finance': 'quantitative-corporate-finance', // Ayres; later ones are the School of Management's
  '21217 criminal-procedure-i': 'criminal-procedure-adjudication', '20270 criminal-procedure-i': 'criminal-procedure-adjudication', // Duke: "little attention is paid to the Fourth Amendment"
  '21124 federal-courts': 'federal-and-state-courts-in-a-federal-system', '21124 federal-courts-federalisms': 'federal-and-state-courts-in-a-federal-system', // Resnik
  '20257 native-american-law': 'federal-indian-law', '21581 native-american-law': 'federal-indian-law', '20308 jurisprudence': 'philosophy-of-law-analytical-jurisprudence', '21103 law-and-economics': 'thought-in-law-and-economics', '21567 law-of-democracy': 'election-law',
  '21181 philosophy-of-law': 'philosophy-of-law-deutsch', '21181 law-and-philosophy': 'philosophy-of-law-deutsch', // Deutsch on lawyers' power and the corporation, not Shapiro's course
};
// Courses that only look like one of today's: read in the bulletins and found to be another class. Never joined to a course of the catalog.
const ENDED = new Set([
  'specialized-legal-research', // 2006 to 2009: a survey of many subjects. In 2010 it was divided into classes on one subject each.
  'community-lawyering-clinic', // 2004 to 2008, Solomon and Lucht: legal aid at two New Haven non-profits. Parkin's clinic began in 2025 with a new number.
  'philosophy-of-law-deutsch',
  'constitutional-litigation', // Days and Karlan. Calabresi's "Constitutional Litigation Seminar" ran beside it.
  'legal-issues-in-corporate-finance', // 2008, Choi: the law of debt and preferred stock, after Business Organizations. Number 20507 later went to a finance course of the School of Management.
]);

// Different classes of one series, never joined to each other or to anything else by their number.
const ALONE = new Set(['specialized-legal-research', 'specialized-legal-research-american-immigration-law', 'specialized-legal-research-federal-tax-law']);

/** Which course each printed class belongs to. bulletins: [{term, rows}], groups: Map(id -> {title}), offerings: the catalog's, to know its numbers.
 *  A shared number never joins two courses by itself: their titles must be alike too, and two courses of the catalog are never joined. */
export function coursesOf(bulletins, groups, offerings, people = new Map()) {
  const nodes = new Map(), numbers = new Map(), unsure = [], merges = [], note = (num, id) => numbers.set(num, (numbers.get(num) ?? new Set()).add(id));
  const when = new Map(), ran = (id, t, num) => when.set(id, (when.get(id) ?? new Set()).add(t + num)), taught = new Map(), staff = (id, who) => taught.set(id, (taught.get(id) ?? new Set()).add(plain(who).split(' ').at(-1)));
  for (const o of offerings) { note(o.num, o.g); ran(o.g, o.t, 'c' + o.num); for (const n of o.prof) staff(o.g, splitName(n).last); }
  for (const [id, g] of groups) nodes.set(id, { id, title: g.title, live: true, last: '9' });
  for (const { term, rows } of bulletins) for (const r of rows) {
    let id = groupId(cleanTitle(r.title)); id = RENUMBERED[r.num + ' ' + id] ?? RENAMED[id] ?? id;
    if (!groups.has(id) && !ENDED.has(id) && /-(clinic|project|practicum)$/.test(id) && groups.has(id + '-seminar')) id += '-seminar'; // "X Clinic" is now listed as "X Clinic: Seminar" and "X Clinic: Fieldwork"
    if (!groups.has(id) && /-i$/.test(id) && [...(numbers.get(r.num) ?? [])].includes(id.slice(0, -2))) id = id.slice(0, -2); // first-year "Torts and Regulation I"
    r.node = id; note(r.num, id); ran(id, term, 'b' + r.num); const n = nodes.get(id);
    for (const p of r.prof) staff(id, splitName(people.get(p) ?? p).last);
    if (!n) nodes.set(id, { id, title: cleanTitle(r.title), last: term }); else if (!n.live && n.last <= term) { n.last = term; n.title = cleanTitle(r.title); }
  }
  // Clusters grow only while every title in one is at least a little like every title in the other: a plain "Criminal Procedure" must not tie its two halves together.
  // Two titles in one term are two classes, under one number or two. After ten years without the course, a title that is not quite the same, taught by someone else, is not proof.
  const apart = (a, b) => { const p = new Set([...(when.get(a) ?? [])].map((t) => t.slice(0, 7))); return [...(when.get(b) ?? [])].some((t) => p.has(t.slice(0, 7))); }; // term and source: the catalog may name the same class differently
  const years = (k) => [...(when.get(k) ?? [])].map((t) => +t.slice(0, 4)), far = (a, b) => { const p = years(a), q = years(b); return p.length && q.length && Math.min(...p.flatMap((x) => q.map((y) => Math.abs(x - y)))) > 10; };
  const up = new Map(), root = (x) => { while (up.has(x)) x = up.get(x); return x; }, parts = new Map([...nodes.keys()].map((k) => [k, [k]]));
  const how = (a, b) => alike(nodes.get(a).title, nodes.get(b).title, shared(a, b));
  const pairs = [], shared = (a, b) => [...(taught.get(a) ?? [])].some((w) => taught.get(b)?.has(w));
  for (const [num, ids] of numbers) { const l = [...ids].sort(); l.forEach((a, i) => l.slice(i + 1).forEach((b) => pairs.push([num, a, b]))); }
  pairs.sort((x, y) => x[0].localeCompare(y[0]) || x[1].localeCompare(y[1]) || x[2].localeCompare(y[2]));
  for (const [num, x, y] of pairs) {
    const a = root(x), b = root(y), h = how(x, y); if (a === b || h === 'no' || (nodes.get(x).live && nodes.get(y).live) || ALONE.has(x) || ALONE.has(y)) continue;
    const ended = (k) => parts.get(k).some((p) => ENDED.has(p)); if ((ended(a) && nodes.get(b).live) || (ended(b) && nodes.get(a).live)) continue;
    if (h === 'unsure' || parts.get(a).some((p) => parts.get(b).some((q) => apart(p, q))) || (far(x, y) && !shared(x, y) && plain(nodes.get(x).title) !== plain(nodes.get(y).title)) || (nodes.get(a).live && nodes.get(b).live) || parts.get(a).some((p) => parts.get(b).some((q) => how(p, q) === 'no'))) { unsure.push([num, nodes.get(x).title, nodes.get(y).title]); continue; }
    const [keep, drop] = nodes.get(b).live || (!nodes.get(a).live && nodes.get(b).last > nodes.get(a).last) ? [b, a] : [a, b];
    up.set(drop, keep); parts.get(keep).push(...parts.get(drop)); merges.push([num, nodes.get(keep).title, nodes.get(drop).title]);
  }
  return { nodes, root, merges, unsure };
}

const EV = { exam: 1, paper: 2, either: 3, both: 4 }, EN = { permission: 1, limited: 2 }; // read back in site/js/lib/past.js
/** The years before the first catalog term, packed. Catalog terms are left out: the catalog wins. */
export function packHistory(bulletins, { groups, offerings, terms, faculty = {} }) {
  const first = terms[0].code, rows = bulletins.flatMap((b) => b.rows.map((r) => ({ ...r, term: b.term }))), seen = new Map();
  for (const o of offerings) for (const n of o.prof) seen.set(n, (seen.get(n) ?? new Set()).add(+o.t.slice(0, 4)));
  const all = bulletins.map((b) => ({ term: b.term, rows: rows.filter((r) => r.term === b.term) }));
  const catalog = new Map([...seen].map(([n, y]) => [n, [...y]])), people = namesOf(rows, catalog), listed = peopleOf(faculty, catalog), named = new Map();
  // The faculty list of the year says who is meant. One printed name can be two people in different years, so the answer goes by term.
  const nameAt = (n, term) => { const y = +term.slice(0, 4) - (term.endsWith('01') ? 1 : 0), k = n + '|' + y; if (!named.has(k)) { const who = MEANT[k] ?? MEANT[n] ?? whoIs(n, y, listed)?.name ?? null; named.set(k, ONE[who] ?? who); } return named.get(k) ?? people.get(n) ?? n; };
  const courses = coursesOf(all, groups, offerings, people);
  const table = () => { const m = new Map(); return { m, at: (x) => { if (!m.has(x)) m.set(x, m.size); return m.get(x); } }; }, G = table(), P = table(), T = table();
  const old = bulletins.filter((b) => b.term < first), list = [];
  old.forEach((b, t) => {
    const same = new Set();
    for (const r of all.find((x) => x.term === b.term).rows) {
      const g = courses.root(r.node), title = cleanTitle(r.title), k = [r.num, g, r.sec, r.prof].join('|'); if (same.has(k)) continue; same.add(k);
      const en = r.en?.includes('permission') ? EN.permission : r.en?.length ? EN.limited : 0; // permission says more than limited
      const row = [t, G.at(g), +r.num, r.page, r.prof.map((n) => P.at(nameAt(n, b.term))), r.u ?? 0, r.u2 ?? 0, EV[r.ev] ?? 0, en, r.sec ?? 0, slug(title) === slug(baseTitle(courses.nodes.get(g).title)) ? 0 : T.at(title) + 1];
      while (row.at(-1) === 0) row.pop();
      list.push(row);
    }
  });
  const file = { v: 1, terms: old.map((b) => b.term), files: old.map((b) => b.source.split('/').at(-1)), groups: [...G.m.keys()].map((g) => (groups.has(g) ? g : [g, courses.nodes.get(g).title])), profs: [...P.m.keys()], titles: [...T.m.keys()], rows: list };
  return { file, people, named, ...courses };
}
