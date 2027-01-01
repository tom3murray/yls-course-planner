// Turns catalog titles into stable course identities ("groups") so the same course matches across terms.
export const clean = (t) => String(t ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
// Course number is unreliable across terms, so identity is the normalised title.
export function baseTitle(title) {
  return clean(title)
    .replace(/^\[The\]\s*/i, 'The ')
    .replace(/:\s*(Group|Section)\s+([A-Z]|\d{1,2}|[IVX]+)$/i, '')
    .replace(/^RdgGrp:\s*/i, 'Reading Group: ')
    .replace(/^The\s+(?=[A-Z])/, '');
}
export const slug = (s) => clean(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90);
// Known renames: old slug -> current slug. Add a line here when the registrar renames a course (reasons in docs/FORECAST.md).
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
  'rule-of-law-clinic-fieldwork': 'rule-of-law-clinic',
  'role-of-the-modern-general-counsel': 'critical-role-of-the-general-counsel',
  'reading-group-asian-pacific-americans-and-the-law-identity-community-movements': 'reading-group-apas-and-the-law',
  'reading-group-natlsecuritylaw-and-policy': 'reading-group-challenges-in-national-security',
};
// Different courses that share one title: 'term-CRN' of the odd one out -> [its own id, its title here]. The current course keeps the plain id.
export const SPLITS = {
  '202601-24771': ['regulating-artificial-intelligence-ramakrishnan', 'Regulating Artificial Intelligence (Ramakrishnan)'],
};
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
const own = (map, k) => (Object.hasOwn(map, k) ? map[k] : undefined); // a course called "Constructor" must not find the one every object has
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
/** id: 'term-CRN', needed only to tell apart the courses in SPLITS and those without a name. */
export const groupId = (title, id) => own(SPLITS, id)?.[0] ?? follow(id && isPlaceholder(title) ? `${slug(title)}-${id}` : slug(baseTitle(title)) || 'course-' + [...clean(title)].map((x) => x.codePointAt(0).toString(36)).join('').slice(0, 80)); // a title without Latin letters still gets an id of its own
