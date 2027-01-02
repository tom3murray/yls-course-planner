// Turns catalog titles into stable course identities ("groups") so the same course matches across terms.
import { bareKey } from './names.mjs';
export const clean = (t) => String(t ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
// Course number is unreliable across terms, so identity is the normalised title.
export function baseTitle(title) {
  return clean(title)
    .replace(/^\[The\]\s*/i, 'The ')
    .replace(/(?::|,|\s[-–—]|\s(?=\())\s*\(?(Group|Section|Sec\.)\s+([A-Z]|\d{1,2}|[IVX]+)\)?$/i, '')
    .replace(/^(?:The\s+)?(?:Rdg\.?\s?Grp\.?|Reading\s+Group)\s*[:–—-]\s*/i, 'Reading Group: ')
    .replace(/^The\s+(?=[A-Z])/, '')
    .replace(/^(Seminar in Private Law)\s*:.*$/i, '$1'); // one course with a new subtitle each year
}
// Ids have at most 90 letters. A longer one ends in a mark of the whole text, or two long titles that begin alike would be one course.
// The ones below are from before that rule and keep the id that saved plans know. The list never grows.
const CUT = new Set(['seminar-in-private-law-globalization-and-deglobalization-at-the-nexus-of-public-and-private-law', 'criminal-procedure-investigations-seizures-and-the-constitutional-constraints-on-the-police', 'reading-group-prima-facie-law-in-mind-and-body-through-cognitive-and-phenomenological-practice', 'reading-group-the-power-of-dissent-in-judicial-opinions-lawmaking-legitimacy-and-state-courts', 'reading-group-economic-governance-in-a-post-neoliberal-world-networks-platforms-and-utility-law']);
const LONG = 90, mark = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
export const slug = (s) => {
  const t = clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return t.length <= LONG ? t : CUT.has(t) ? t.slice(0, LONG) : `${t.slice(0, LONG - 8).replace(/-$/, '')}-${mark(t)}`;
};
// Known renames: old slug -> current slug. Add a line here when the registrar renames a course (reasons in docs/RECORD.md).
// Students' saved picks refer to group ids: never delete a line, and keep targets one hop (no chains).
export const ALIASES = {
  'corruption-accountable-government-and-democracy': 'democracy-corruption-and-accountable-government',
  'litigating-state-constitutional-law': 'litigating-state-constitutional-rights',
  'federal-income-taxation-business-and-financial-basics': 'federal-income-taxation-business-and-finance-basics',
  'theory-and-practice-of-crafting-memos-briefs-and-sentences': 'theory-and-practice-of-crafting-memos-and-briefs',
  'international-trade-law-and-policy-seminar': 'international-trade-law-and-policy',
  'originalism-and-the-living-constitution': 'advanced-constitutional-law-originalism-and-the-living-constitution',
  'brain-injury-medical-ethics-and-disability-rights-directed-research': 'brain-injury-medical-ethics-disability-rights-directed-research',
  'advanced-legal-assistance-reentry-clinic': 'advanced-legal-assistance-reentry-clinic-fieldwork',
  'advanced-civil-rights-advocacy-clinic': 'advanced-civil-rights-advocacy-clinic-seminar',
  'normative-legal-and-empirical-analyses-of-discrimination': 'equal-protection-and-discrimination-legal-normative-and-empirical-analyses',
  'department-of-justice': 'department-of-justice-the-president-and-the-rule-of-law',
  'reproductive-rights-and-justice-project-fieldwork': 'gender-and-reproductive-justice-clinic-fieldwork',
  'reproductive-rights-and-justice-project-seminar': 'gender-and-reproductive-justice-clinic-seminar',
  'advanced-reproductive-rights-and-justice-project-fieldwork': 'advanced-gender-and-reproductive-justice-clinic-fieldwork',
  'advanced-reproductive-rights-and-justice-project-seminar': 'advanced-gender-and-reproductive-justice-clinic-seminar',
  'history-of-the-common-law-procedure-and-institutions': 'history-of-the-common-law',
  'advanced-international-law-and-foreign-relations-in-practice': 'advanced-foreign-relations-and-international-law-in-practice',
  'reading-group-poetry-and-the-law': 'reading-group-law-and-poetry',
  'criminal-law-and-administration-i': 'criminal-law-and-administration',
  'criminal-law': 'criminal-law-and-administration',
  'reconsideration-of-the-administrative-state-by-the-courts': 'reconsideration-of-the-administrative-state',
  'employment-discrimination-law': 'theory-and-practice-of-workplace-discrimination-law',
  'intellectual-property-working-with-patents-and-trade-secrets': 'advanced-intellectual-property-litigation-patents-and-trade-secrets',
  'advanced-intellectual-property-working-with-patents-and-trade-secrets': 'advanced-intellectual-property-litigation-patents-and-trade-secrets',
  'litigating-civil-rights-policing-and-imprisonment': 'litigating-civil-rights',
  'workplace-theory-and-policy-workshop-ai-and-the-workplace': 'workplace-theory-and-policy-workshop',
  'negotiating-professionally-how-to-make-elegant-trades': 'negotiating-professionally',
  'essentials-of-research-and-writing': 'writing-and-research-for-legal-practice',
  'property-seminar': 'property',
  'criminal-procedure-investigations': 'criminal-procedure-investigation',
  'criminal-procedure-investigations-seizures-and-the-constitutional-constraints-on-the-polic': 'criminal-procedure-investigation',
  'criminal-procedure-adjudication-and-right-to-counsel': 'criminal-procedure-adjudication',
  'reading-group-conservative-legal-thought': 'reading-group-conservative-legal-thought-in-the-roberts-court',
  'reading-group-national-security': 'reading-group-challenges-in-national-security',
  'reading-group-green-haven-prison': 'reading-group-green-haven-prison-project-perspectives-on-current-issues-in-law-and-policy',
  'human-rights-workshop-current-issues-and-events': 'human-rights-workshop',
  'human-rights-workshop-labor-and-leisure': 'human-rights-workshop',
  'human-rights-workshop-crossing-the-line-human-rights-at-through-and-after-borders': 'human-rights-workshop',
  'human-rights-workshop-practicing-human-rights-in-an-age-of-populist-authoritarianism': 'human-rights-workshop',
  'advanced-challenging-mass-incarceration-clinic-criminal-justice-advocacy-clinic-seminar': 'advanced-challenging-mass-incarceration-clinic-seminar',
  'advanced-legal-writing': 'theory-and-practice-of-crafting-memos-and-briefs',
  'federal-jurisdiction': 'federal-courts',
  'federal-courts-for-federal-clerks': 'federal-courts',
  'advanced-property-and-legal-history-directed-research': 'advanced-property-directed-research',
  'reading-group-ghpp-reading-group': 'reading-group-green-haven-prison-project-perspectives-on-current-issues-in-law-and-policy',
  'reading-group-asian-pacific-americans': 'reading-group-apas-and-the-law',
  'intellectual-property-the-law-and-political-economy-of-scientific-and-cultural-production': 'intellectual-property',
  'seminar-in-private-law-globalization-and-deglobalization-at-the-nexus-of-public-and-privat': 'seminar-in-private-law',
  'seminar-in-private-law-private-law-coordination-and-growth': 'seminar-in-private-law',
  'seminar-in-private-law-private-law-as-creator-and-destroyer-of-community': 'seminar-in-private-law',
  'rule-of-law-clinic-fieldwork': 'rule-of-law-clinic',
  'role-of-the-modern-general-counsel': 'critical-role-of-the-general-counsel',
  'reading-group-asian-pacific-americans-and-the-law-identity-community-movements': 'reading-group-apas-and-the-law',
  'reading-group-natlsecuritylaw-and-policy': 'reading-group-challenges-in-national-security',
};
// Different courses that share one title: the id of that title -> whose classes are another course, its own id, and its title here. In every term, or the two would be one again the next time. The other professors keep the plain id.
export const SPLITS = {
  'regulating-artificial-intelligence': { who: 'Ketan Ramakrishnan', id: 'regulating-artificial-intelligence-ramakrishnan', title: 'Regulating Artificial Intelligence (Ramakrishnan)' },
};
/** The entry of SPLITS that a class falls under, or undefined. who: its professors, as one text. */
export const splitOf = (title, who) => { const x = own(SPLITS, slug(baseTitle(title))); return x && bareKey(who).includes(bareKey(x.who)) ? x : undefined; };
// Classes that were divided into tracks: track -> the undivided class. Its page also shows the terms from before, labelled as such.
export const DIVIDED = {
  'advanced-challenging-mass-incarceration-clinic-fieldwork-state-postconviction': 'advanced-challenging-mass-incarceration-clinic-fieldwork',
  'advanced-challenging-mass-incarceration-clinic-fieldwork-federal-postconviction': 'advanced-challenging-mass-incarceration-clinic-fieldwork',
  'advanced-housing-clinic-fieldwork-affirmative-litigation-and-foreclosure': 'advanced-housing-clinic-fieldwork',
  'advanced-housing-clinic-fieldwork-eviction-defense': 'advanced-housing-clinic-fieldwork',
  'advanced-rule-of-law-clinic-fieldwork-cross-cutting': 'advanced-rule-of-law-clinic-fieldwork',
  'advanced-rule-of-law-clinic-fieldwork-foreign-affairs': 'advanced-rule-of-law-clinic-fieldwork',
  'advanced-veterans-legal-services-clinic-fieldwork-direct-representation': 'advanced-veterans-legal-services-clinic-fieldwork',
  'advanced-veterans-legal-services-clinic-fieldwork-collective-representation': 'advanced-veterans-legal-services-clinic-fieldwork',
  'advanced-worker-and-immigrant-rights-advocacy-clinic-fieldwork-direct-representation': 'advanced-worker-and-immigrant-rights-advocacy-clinic-fieldwork',
  'advanced-worker-and-immigrant-rights-advocacy-clinic-fieldwork-collective-representation': 'advanced-worker-and-immigrant-rights-advocacy-clinic-fieldwork',
  'housing-clinic-seminar': 'housing-and-community-development-seminar',
  'community-and-economic-development-clinic-seminar': 'housing-and-community-development-seminar',
};
// Renames the scraper found by itself (data/aliases.json): same term, same CRN, new title. Same rules as above.
let auto = {};
export const setAutoAliases = (map) => { auto = map ?? {}; };
function own(map, k) { return Object.hasOwn(map, k) ? map[k] : undefined; } // a course called "Constructor" must not find the one every object has
/** An id, and the id it leads to today. */
export const follow = (s) => { for (let n = 0, seen = new Set(); n < 20 && !seen.has(s); n++) { seen.add(s); s = own(ALIASES, s) ?? own(auto, s) ?? s; } return s; };
/** Records a rename. A course that gets its old name back must not point in a circle. */
export function addAlias(map, from, to) {
  delete map[to]; map[from] = to;
  for (const k of Object.keys(map)) if (map[k] === from) map[k] = to;
  return map;
}
/** Every old id that leads here, also one from the list above whose course was renamed again since. */
export const autoAliasesOf = (id) => [...new Set([...Object.keys(auto), ...Object.keys(ALIASES)])].filter((a) => a !== id && follow(a) === id);
/** "Title TBD": a class that has no name yet. Two of them are not one course. */
export const isPlaceholder = (title) => /^(new |course |class |seminar |name |title )*(title|name)?\s*(tb[ad]\b|to be (announced|determined)\b|(untitled|forthcoming)\W*$)/i.test(clean(title));
/** id: 'term-CRN', needed only for a course without a name. who: the professors, needed only to tell apart the courses in SPLITS. */
export const groupId = (title, id, who) => splitOf(title, who)?.id ?? follow(id && isPlaceholder(title) ? `${slug(title)}-${id}` : ownId(title));
/** The id that a title gives by itself, before any rename is followed. */
export const ownId = (title) => slug(baseTitle(title)) || 'course-' + [...clean(title)].map((x) => x.codePointAt(0).toString(36)).join('').slice(0, 80); // a title without Latin letters still gets an id of its own
