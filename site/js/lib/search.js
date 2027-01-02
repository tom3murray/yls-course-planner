// Ranked course and professor search: multi-word, prefix, accent-insensitive, small typos, student shorthand.
import { loadDesc } from './data.js';
import { plain as spelled } from './old.js';
import { descText } from './desc.js';
import { gradeRecord } from './grading.js';
import { countsFor, worksOf } from './longfilters.js';
import { workFor } from './usual.js';
import { COUNTS, counts, inUnits, partOfCourse } from './filters.js';
import { termLabel, workWords } from './format.js';
import { smallGroup } from './sizes.js';
import { record, recordOf as classesOf, share, SIDES } from './record.js';

export const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/['’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\brdg ?grp\b/g, 'reading group');
const words = (s) => (s ? s.split(' ') : []);
/** "workshops" asks for what "workshop" does, and "tax laws" for what "tax law" does. */
const single = (w) => (w.length < 4 || w.length === 4 && /(news|lens)$/.test(w) || !/[^siu]s$/.test(w) ? w : w.replace(/([^aeiou])ies$/, '$1y').replace(/s$/, ''));

// [what students type, pattern over the normalised title, only?, titles close to it]. `only` means the letters are not also matched literally.
const SHORTHAND = [
  ['crim pro|crimpro|crim proc|criminal pro', '^criminal procedure|criminal procedure'],
  ['crim adjudication|bail to jail', '^criminal procedure adjudication'],
  ['crim investigations|cops and robbers', '^criminal procedure investigation'],
  ['crim law|crimlaw', '^criminal law( and administration)?( i)?$|^criminal law and'],
  ['biz orgs|bizness orgs|bizorgs|biz org|bizorg|business orgs|business org|bus orgs|corporations|corps', '^business organizations', true],
  ['admin|admin law', '^administrative law|administrative state', true, 'bureaucracy|regulatory|food and drug administration'],
  ['con law|conlaw|con law 1|con law 2|con law i|con law ii', '^constitutional law|constitution', true, '^first amendment|equal protection|separation of powers|originalis|unitary executive'],
  ['fed courts|fedcourts|federal courts', '^federal courts|federal courts|federal jurisdiction', false, 'federal and state courts|habeas|rtsclaims|fifth circuit|aggregate litigation'],
  ['fed jur|fed juris', '^federal jurisdiction'],
  ['fed income tax|fed income|fed tax|income tax|fit', '\\bfederal income tax', true],
  ['tax', '^federal income tax|\\btax'],
  ['ip', '^intellectual property|intellectual property|patent|copyright|trademark|\\bip\\b', true, '\\barts? (law|and the lawyer|and artifacts)|fashion'],
  ['t and|t and e|trusts and estates|trusts|wills', '^wills|trusts? and estates|gift taxation|estate planning', true],
  ['trial ad|trial adv|trial advocacy', 'trial practice|pretrial', true],
  ['pr|mpre|prof resp|professional resp|legal ethics', '^professional responsibility|professional ethics', true, 'legal profession|ethic|lawyering in crises|general counsel'],
  ['ethics', '^professional responsibility|ethic', false, 'legal profession|moral'],
  ['civ pro|civpro|civ proc|civil procedure', '^procedure i$|^civil procedure|civil pretrial', true],
  ['stat interp|statutory interp|leg reg|legreg', '^statutory interpretation|statutory interpretation|^legislation'],
  ['antitrust|anti trust', '^antitrust', false, 'competition|robber barons'],
  ['natsec|nat sec', 'national security|natlsecurity'],
  ['lpe', 'political economy|\\blpe\\b|glob poli econ'],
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
// Subjects and topics, in the words people use: [what students type, titles that are about it, titles close to it, more]. A title that has the word itself, or is about it, matches well. One that is only close
// (Prosecution Externship for "criminal") comes after all of those, under a heading that says so. Checked against every title in the catalog. more: {only, as above, where the letters alone would match other
// words (AI, aid); broad: a whole subject, where a title about it is as good as one that has the word; quiet: its descriptions are not read, because half of the catalog has the word; why: [title, words] for a title that does not show the link, which then matches well; first: what most people mean, true for that title}.
// The words of a topic are also what the descriptions are read for, except those in VAGUE.
const CRIME = 'prosecution|capital punishment|white collar|sentencing|prison|incarcerat|imprison|carceral|solitary|reentry|\\bbail\\b|public defen|\\bpolic(e|ing)\\b|habeas|post ?conviction|internal investigations|reasonable doubt|juvenile|abolition|illicit finance|^trial practice';
const CLERK = '^federal (courts|jurisdiction)|^evidence$|^administrative law$|^statutory interpretation|^criminal procedure (investigation|adjudication)'; // the classes older students name for it, which the builder follows too
const TOPICS = [
  // the subjects a list can be opened by (SUBJECTS below), with the words for a whole subject
  ['business and corporate law|business law|business|commercial law|corporate|corporate law|company law|companies|shareholders?|corporate governance|delaware|big law|biglaw|in house', '^business organizations|\\bcorporate\\b|\\bmergers?\\b|commercial transactions|general counsel|\\bbusiness\\b|\\bfirms?\\b', 'securities|capital markets|\\bbanks?\\b|bankruptcy|secured transactions|antitrust|^partnership|entrepreneur|accounting|private law clinic|crisis management|^agents and|contracts|\\beconomics\\b|empirical methods|income distribution|law economics|insurance|^competition|consumer|financial|robber barons|start up', { broad: true, why: ['^business organizations', 'The main course on corporate law'], first: true }],
  ['criminal law|criminal|crim|crime|crimes', '\\bcrim(inal)?\\b', CRIME, { broad: true, quiet: true, first: '^criminal (law and|procedure)' }],
  ['constitutional law|constitutional|constitution|constitutional rights', 'constitution|canada const|weimar const', 'first amendment|media freedom|equal protection|federalism|separation of powers|originalis|executive|supreme court|free exercise|establishment clause|election law|^federal courts|conservative legal|brown v|post dobbs|religion state|foreign relations', { broad: true, quiet: true, first: '^constitutional law i$' }],
  ['civil rights and equality|civil rights|equality|equal rights|antidiscrimination', 'civil rights|discrimination|equal protection', '\\brac(e|ial|ism)\\b|worker and immigrant|disabilit|reproductive|sexuality|lgbtq|\\bgender\\b|voting|elections?\\b|constitutional torts|brown v|indigenous|slavery|antisemitism|feminis|anti racism|^litigating state|enforcing rights', { broad: true }],
  ['environment and energy|environment|environmental|environmental law|pollution|conservation', '(?<!built )environment|climate|natural resources|envt', '\\benergy\\b|electricity|utility|decarboni|carboni|net zero|warming|nature|food systems|animals|land use|infrastructure', { broad: true, first: '^environmental law' }],
  ['health|health law|healthcare|health care|medicine|medical|doctors?|hospitals?|public health', 'health|\\bmedic(al|ine)\\b|bioethics', 'food and drug|reproductive|disabilit|\\bbrain\\b|donor conception|insurance law|biosecurity', { broad: true, first: '^health law' }],
  ['international and human rights|international law|international|foreign law|global', 'international|human rights|comparative|third world|\\bforeign\\b|global(?! fame)|\\bint law\\b|law of the sea', 'refugee|ukrain|\\bwar\\b|armed conflict|china|chinese|israeli|palestine|\\bindia\\b|korea|new zealand|canada|diplomacy|space law|authoritarian|statecraft|world perspectives', { broad: true, quiet: true, first: '^international law$' }],
  ['immigration|immigration law|immigrants?|migrants?|migration|deportation|asylum|refugees?|border', 'immigra|migration|refugee', ''],
  ['intellectual property|intellectual property law|inventions?|patents?|trademarks?|trade secrets?|copyrights?', 'intellectual property|patent|copyright|trademark|\\bip\\b', '\\bart(s)? (law|and the lawyer|and artifacts)|fashion|entrepreneurship and innovation'],
  ['labor and employment|labor|labor law|unions?|employment|employment law|workers?|jobs?', '\\blabor\\b|employment|\\bworkers?\\b|workplace|unions', 'organizing'],
  ['property and housing|housing|housing law|landlord tenant|landlords?|tenants?|evictions?|homeless|homelessness', 'housing|landlord|eviction|homeless', '^property|land use|community and economic|community lawyering|trusts and estates|estate and gift', { broad: true }],
  ['property|property law|real property', '\\bproperty\\b', 'housing|homeless|landlord|eviction|land use|community and economic|community lawyering|trusts and estates|estate and gift', { broad: true, quiet: true, first: '^property$' }],
  ['taxes|tax law|taxation|irs', '\\btax', '', { first: '^federal income tax' }],
  ['technology and ai|tech|technology|technology law|big tech|tech law|internet|social media|cyber|platforms|computer science|computers?|coding', '\\btech\\b|\\btechnology\\b|technologies|internet|cyber|artificial intelligence|\\bai\\b|large language|privacy|digital|\\bcomputers\\b', '\\bdata\\b|intellectual property|platforms|entrepreneurship and innovation'],
  ['history|legal history|historical', 'histor|originalism|slavery|civil rights movement|common law|roman|brown v|gibbon', 'foundations of american|framing|robber barons|nobility|first millennium|enlightenment', { broad: true }],
  ['courts and litigation|litigation|litigators?|litigating|civil litigation', 'litigati|\\btrials?\\b|pleadings|litigate', 'federal (and state )?courts|appellate|supreme court advocacy|remedies|^evidence|dispute resolution|arbitration|conflict of laws|class action|constitutional torts|procedure|burden of proof|briefs|^torts and', { broad: true }],
  ['national security|national security law|homeland security|war powers|foreign policy|foreign affairs|diplomacy', 'national ?security|natlsecurity|foreign (relations|affairs|policy)|diplomacy|intelligence law', '\\bwar\\b|cybersecurity|biosecurity|terror|armed conflict|statecraft|humanitarian law|military|global role|separation of powers'],
  ['public interest|social justice|impact litigation|legal aid', 'social justice|impact litigation|affirmative litigation|legal assistance|public defen|community lawyering|access to law school', 'civil rights|mass incarceration|justice clinic|housing clinic|veterans|movement lawyering|nonprofit|immigrant|reentry|private law clinic'],
  ['history and philosophy', 'histor|originalism|slavery|common law|roman law|philosoph|jurisprudence|legal (theory|thought)|private law theory', 'foundations of|framing|nobility|millennium|enlightenment|moral|epistemology|legitimacy|talmud|divine|critical race|brown v|gibbon', { broad: true }],
  ['government and regulation', 'administrative|^regulat|regulation (of|at)|regulatory|legislation|local (government|law)|policymaking|civil service|public law|unilateral executive', 'statutory interpretation|executive branch|rule of law|white house|government|public leadership|federal indian|tribal|democra|food and drug|election|insurance law|economic policy|political economy', { broad: true }],
  ['family and gender', 'family law|\\bgender\\b|reproductive|sexuality|lgbt|repro justice', 'families|parenting|children|youth|donor conception|feminis|dobbs|discrimination', { broad: true }],
  ['legal practice and writing', '\\bwriting\\b|written|\\bbriefs\\b|legal research|negotiat|professional responsib|professional ethics|legal profession|pleadings|drafting', 'research methods|trial practice|pretrial|dispute resolution|leader|interpersonal|managing|ethical|general counsel|business of law|lawyering in|internal investigations|legal practicum|rare books|argument|simulated', { broad: true }],
  // narrower
  ['finance|finance law|financial|financial law|financial markets', 'financ|capital markets|securities', '\\bbanks?\\b|bankruptcy|accounting|^corporate taxation'],
  ['contracts?|contract law', '\\bcontracts?\\b', '(secured|commercial|property) transactions|^business organizations|private law|insurance law'],
  ['criminal justice|criminal justice reform', 'criminal (justice|legal)', `\\bcriminal\\b|${CRIME}`],
  ['public defenders?|public defense|criminal defense', 'public defen|criminal justice|mass incarceration', 'criminal defense|^criminal procedure|criminal pretrial|capital punishment|sentencing|\\bbail\\b'],
  ['prosecutors?|prosecution|prosecuting|district attorneys?|da', 'prosecution', 'white collar|^criminal procedure|criminal pretrial|federal criminal|department of justice|internal investigations'],
  ['bail|pretrial detention', '\\bbail\\b', '^criminal procedure adjudication|criminal pretrial'],
  ['fourth amendment|4th amendment|search and seizure|miranda', '^criminal procedure investigation', '\\bpolic(e|ing)\\b', { why: ['^criminal procedure investigation', 'Covers searches, arrests and questioning by the police'] }],
  ['human rights|human rights law', 'human rights|humanitarian', 'refugee|third world|armed conflict|ukraine|social movements and the law'],
  ['clerkships?|clerks?|clerking|judicial clerkships?|federal clerkships?|appellate clerkships?|appeals clerkships?', `${CLERK}|\\bclerks\\b`, '', { first: '^federal courts', why: [CLERK, 'Often advised before a clerkship'], goal: true }],
  ['judges?|judiciary|courts', '\\bcourts?\\b|judicial|\\bjudg(e|es|ing)\\b|jurisdiction', 'appellate|adjudication'],
  ['appeals?|appellate|appellate advocacy|oral argument|brief writing|briefs?', 'appellate|supreme court advocacy|advocacy in|\\bbriefs\\b', 'persuasive writing|written advocacy|^constitutional law at the supreme'],
  ['writing|legal writing|writing class|writing seminar|research and writing', '\\bwriting\\b|written|\\bbriefs\\b', 'poetic|drafting|legal research|pleadings|advocacy'],
  ['class actions?|mass torts?', 'aggregate litigation|class action|complex litigation', 'funding claimants|nationwide wrongs', { why: ['^aggregate', 'Class actions and other lawsuits by many people'] }],
  ['personal injury|negligence|products? liability|medical malpractice|malpractice|tort law|torts?', '^(advanced )?torts\\b|products liability', 'constitutional torts|private law|insurance law|aggregate litigation'],
  ['legislation|statutes?|legislatures?|lobbying|congress', 'legislati|statutory interpretation|congress', 'policymaking|policy lab|administrative law'],
  ['agencies|regulators?|bureaucracy|rulemaking|regulation|regulatory law|government agencies', 'administrative law|administrative state|regulatory|regulation of|regulating|bureaucracy|civil service', 'statutory interpretation|legislation|food and drug|unilateral executive', { why: ['^administrative law$', 'The law of government agencies'] }],
  ['equal protection|14th amendment|fourteenth amendment|affirmative action', 'equal protection', 'discrimination|civil rights|brown v|\\bdei\\b|\\brac(e|ial|ism)\\b'],
  ['separation of powers|executive power|presidents?|presidency|trump', 'separation of powers|presiden|executive', 'white house|administrative law|trump|rule of law'],
  ['politics|political|democracy', 'democra|\\bpolitic|elections?\\b', 'authoritarian|self government|public leadership|democratiz'],
  ['government|public service|policy|public policy', '\\bgovernment\\b|policymaking|policy making|public (law|leadership)|\\bpolicy\\b', 'white house|administrative law|legislation|affirmative litigation'],
  ['philosophy|legal philosophy|jurisprudence|legal theory|theory', 'philosoph|jurisprudence|legal (theory|thought)|private law theory|\\btheor(y|ies)\\b', 'moral|law phil|epistemology|ethical|utopia|legitimacy'],
  ['economics|law and economics|economic policy', '(?<!community and )\\beconom', 'income distribution|game theory|antitrust|competition|empirical'],
  ['antitrust law|monopoly|monopolies|competition|competition law', 'antitrust|competition', 'robber barons'],
  ['consumer protection|consumers?|consumer law', 'consumer', '^antitrust$|financial regulation|^competition'],
  ['mental health|psychology|psychiatry', 'mental health|psycholog', '\\bbrain\\b|behavioral|cognitive|emotion'],
  ['animals?|animal law|animal rights', '\\banimals?\\b', 'rights of nature|food systems'],
  ['energy|energy law|electricity|utilities', '\\benergy\\b|electricity|utility', 'decarboni|net zero|climate|infrastructure'],
  ['nonprofits?|non profits?|charities', 'nonprofit|charit', 'community and economic'],
  ['death penalty|capital punishment|executions?|death row', 'capital punishment', ''],
  ['guns?|gun control|gun rights|firearms?|second amendment', '\\bguns?\\b', ''],
  ['abortions?|reproductive rights|reproductive justice|roe|roe v wade|dobbs|pregnancy|contraception', 'reproductive|abortion|dobbs|repro justice', 'sexuality|donor conception|feminis'],
  ['startups?|start ups?|entrepreneurs?|entrepreneurship|founders?|venture capital|vc', 'entrepreneur|venture|start up', '^business organizations|intellectual property transactions'],
  ['police|policing|cops?|police brutality', '\\bpolic(e|ing)\\b|^criminal procedure investigation', 'constitutional torts|criminal justice', { why: ['^criminal procedure investigation', 'Covers searches, arrests and questioning by the police'] }],
  ['prisons?|prisoners?|jails?|incarceration|mass incarceration|solitary confinement|sentencing', 'prison|incarcerat|sentencing|carceral|solitary', 'reentry|post ?conviction|abolition|^criminal justice clinic'],
  ['climate|climate change|climate law|global warming|clean energy|renewables?', 'climate|decarboni|net zero|warming', '\\benergy\\b|(?<!built )environment|electricity|public utility|\\bgrid\\b|natural resources|rights of nature'],
  ['ai|a i|ai law|artificial intelligence|machine learning|chatgpt|robots?|algorithms?', 'artificial intelligence|\\bai\\b|robotics|large language', 'emerging technologies|law and economics in the age of computers|technology law', { only: true }],
  ['privacy|surveillance|data privacy|privacy law', 'privacy|surveillance|\\bdata governance', 'cybersecurity|internet|media freedom'],
  ['cybersecurity|cyber security|hacking', 'cybersecurity', 'privacy|internet|technolog'],
  ['crypto|cryptocurrency|bitcoin|blockchain|fintech', 'blockchain|digital assets|financial technology', 'financial regulation|securities'],
  ['vote|votes|voters?|voting|voting rights|elections?|election law|redistricting|gerrymandering|campaign finance', '\\belections?\\b|electionlaw|law of democracy', 'democracy|politics'],
  ['inheritance|estates?|estate planning|probate', 'trusts? and estates|estate (planning|and gift|gift)', ''],
  ['bioethics|medical ethics', 'bioethics|medical ethics|medicine ethics', 'donor conception|health care|healthcare'],
  ['drugs?|marijuana|cannabis|pharma|opioids?|fda', '\\bdrugs?\\b', 'health care|public health'],
  ['free speech|speech|first amendment|1a|1st amendment|censorship|press|news|journalism|media|media law', 'first amendment|free speech|\\bspeech\\b|media freedom|freedom of expression', 'internet'],
  ['religion|faith|religious freedom|religious liberty|church and state', 'relig|free exercise|church|establishment clause|christianity', 'divine|talmud|jewish|higher law'],
  ['education|education law|schools?', 'education|\\bschools?\\b(?! clinic)', 'brown v'],
  ['child|children|childrens rights|kids|juvenile|juvenile justice|foster care|youth', '\\bchild|juvenile|\\byouth\\b', 'family|families|parenting'],
  ['divorce|marriage|custody|family|family law|adoption', 'family law|marriage|divorce', 'families|parenting|children|donor conception|sexuality'],
  ['lgbt|lgbtq|gay|gay rights|trans|transgender|queer|sexuality', 'sexual|same sex|lgbt', '\\bgender\\b'],
  ['women|womens rights|feminism|feminist|sexism|gender|gender and sexuality', '\\bgender\\b|\\bwomen|feminis|reproductive|repro justice', 'sexuality|discrimination|dobbs'],
  ['domestic violence|sexual assault|gender violence', 'gender (based )?violence', 'gender'],
  ['race|racism|race and the law|racial justice|discrimination', '\\brac(e|ial|ism)\\b|discrimination|anti racism|slavery', 'civil rights|brown v|\\bdei\\b|asian pacific|latin|equal protection|capital punishment'],
  ['native americans?|tribal|tribal law|tribes?|indigenous|indian law', '\\bindian law|american indian|indigenous|tribal|native american', ''],
  ['disability|disabilities|disability rights', 'disabilit', 'mental health'],
  ['ada', 'disabilit', 'mental health', { only: true }],
  ['war|military|veterans?', '\\bwar\\b|humanitarian law|military|armed conflict|veterans', 'national ?security'],
  ['laws? of war|war crimes?|genocide|armed conflict|atrocities', 'humanitarian|armed conflicts?|\\bwar\\b', 'human rights|international law$'],
  ['terrorism|terrorists?|guantanamo|counterterrorism', 'terror|guantanamo', 'national ?security|humanitarian'],
  ['mergers?|m and|m and a|mergers and acquisitions|acquisitions?|takeovers?|deals?', '\\bmergers?\\b|acquisitions|corporate control|\\bdeals?\\b', ''],
  ['private equity|hedge funds?|investing|investments?|investors?|stocks?|wall street|banking|banks?|capital markets', 'private equity|hedge funds?|\\bbank(s|ing)?\\b|capital markets|securities|investment', 'corporate finance|financial (regulation|crisis|markets)'],
  ['white collar|fraud|financial crimes?|money laundering|corruption', 'white collar|\\bfraud|corruption|illicit finance', 'internal investigations|securities'],
  ['negotiations?|negotiating|mediation|arbitration|adr', 'negotiat|mediation|arbitration|dispute resolution', 'game theory|interpersonal'],
  ['trials?|trial practice|courtroom|juries|jury trials?', '\\btrials?\\b', 'litigation|^evidence$|burden of proof|moot'],
  ['farming|agriculture|food|food law', '\\bfood\\b|agricultur', 'animals|\\bwine\\b'],
  ['wrongful convictions?|innocence|post conviction|habeas|innocence project', 'post ?conviction|innocence|habeas|wrongful', 'mass incarceration|capital punishment'],
  ['poverty|poverty law|inequality|welfare|poor', 'poverty|inequality|welfare|basic income', 'social justice|income distribution|legal assistance|housing'],
  ['trade|tariffs?|international trade|globalization', '\\btrade\\b|international economic|globaliz', 'international business|statecraft'],
  ['constitutional history', 'constitutional history|history of the constitution|originalis', '^american legal history|slavery|brown v|civil rights movement|establishment clause|law in western history', { why: ['^american legal history', 'Legal history of the United States'] }],
  ['literature|law and literature|novels?|fiction|poetry|poems?|creative writing|storytelling|books', '\\bpoe(t|m)|\\bliterature\\b', '\\bmemoir\\b|^arts and the lawyer|bob dylan'],
  ['art|art law|museums?', '\\b(arts?|museums?)\\b(?! of)', '', { only: true }],
  ['films?|movies?|cinema|documentary|documentaries', '\\bfilm\\b', '^arts and the lawyer'],
  ['music|musicians?|songs?', '\\bmusic|bob dylan', '^copyright'],
  ['fashion|fashion law', '\\bfashion\\b', '', { only: true }],
  ['sports|sports law|athletes?', '\\bsports\\b', '', { only: true }],
  ['entertainment|entertainment law|celebrity|hollywood', '\\b(music|film|entertainment|fashion|bob dylan|fame|sports)\\b', '\\barts?\\b(?! of)|copyright|^intellectual property$', { only: true }],
  ['real estate|real estate law|zoning|land use', 'land use|^property', 'housing and community|housing connecticut|infrastructure|secured transactions'],
  ['restructuring|chapter 11|ch 11|insolvency|debt', 'bankruptcy', 'secured transactions'],
  ['section 1983|1983|qualified immunity|police misconduct', 'constitutional torts|constitutional litigation', 'civil rights|policing'],
  ['employment discrimination|workplace discrimination|title ix|title vii|sexual harassment', 'workplace discrimination', 'discrimination|employment|\\bgender\\b'],
  ['drafting|contract drafting|transactional|transactional law', 'drafting|deals workshop|transactions', 'entrepreneurship and innovation|financial markets and corporate law clinic|community and economic|written|memos'],
  ['state and local|local government|state government|cities|city', 'local (government|law)|san francisco|state constitutional', 'land use|states litigating|community vitality|connecticut'],
  ['statistics|stats|quantitative|data science', 'empirical', ''],
  ['slavery|reparations', 'slavery', 'critical race|civil rights movement'],
  ['russia|ukraine', '\\brusso|ukraine', ''],
  ['china|chinese law', 'china|chinese', ''],
  ['israel|israeli law|jewish law|judaism|palestine', 'israel|jewish|talmud|zionis|palestin', 'antisemitism'],
  ['accounting|corporate accounting', 'accounting', 'business finance|finance basics|corporate finance'],
  ['leadership|management', 'leader|managing|management', 'interpersonal|business of law firms'],
  ['externships?|internships?|fieldwork externship', 'externship', ''],
  ['elder law|aging|elderly', 'aging', 'trusts and estates'],
  ['oceans?|law of the sea|maritime|maritime law|admiralty', 'law of the sea', 'environmental law'],
  ['llms?', 'large language', 'artificial intelligence|graduate seminar', { only: true }],
];
// Words that mean too many other things to look for them in a description: "deals with", "the founders", "a border case".
const VAGUE = new Set('deals?|founders?|border|poor|press|news|faith|media|art|arts|literature|novels?|books|documentary|trans|race|executions?|roe|ada|platforms|jobs?|schools?|city|cities|child|kids|family|trade|courts|judges?|clerks?|clerking|political|companies|business|history|statutes?|appeals?|trials?|war|speech|internet|workers?|congress|economics|agencies|health|medical|conservation|stocks?|cops?|robots?|utilities'.split('|').flatMap((w) => (w.endsWith('s?') ? [w, w.slice(0, -2), w.slice(0, -1)] : [w])));
const ALIASES = new Map();
const put = (says, x) => { for (const s of says.split('|')) for (const w of s.includes('s?') ? [s.replace('s?', ''), s.replace('s?', 's')] : [s]) ALIASES.set(w, x); }, pattern = (t) => (t ? new RegExp(t) : null);
for (const [says, re, close, { only, broad, quiet, why, first, goal } = {}] of TOPICS) put(says, { re: pattern(re), close: pattern(close), only, topic: true, broad, quiet, also: says.split('|').filter((s) => !VAGUE.has(s)), why: why && [pattern(why[0]), why[1]], goal: goal && why[1], first: first && pattern(first === true ? why?.[0] ?? re : first) });
for (const [says, re, only, close] of SHORTHAND) put(says, { re: pattern(re), close: pattern(close), only, topic: false, also: [] });
/** The subjects one can look around in, in Courses and in Professors. Each is a topic above, so choosing one is the same as typing it. Under a name with two parts nothing is only close: Antitrust belongs to Business and corporate law. */
export const SUBJECTS = ['Business and corporate law', 'Civil rights and equality', 'Constitutional law', 'Courts and litigation', 'Criminal law', 'Environment and energy', 'Family and gender', 'Government and regulation', 'Health', 'History and philosophy', 'Immigration', 'Intellectual property', 'International and human rights', 'Labor and employment', 'Legal practice and writing', 'National security', 'Property and housing', 'Public interest', 'Tax', 'Technology and AI'];
for (const l of SUBJECTS) if (/ and /.test(l)) { const k = norm(l), x = ALIASES.get(k); ALIASES.set(k, { ...x, re: pattern([x.re, x.close].filter(Boolean).map((r) => r.source).join('|')), close: null, quiet: true }); }
const named = (phrase) => ALIASES.get(phrase) ?? ALIASES.get(single(phrase));
/** The same subjects as a filter, "Domain type": [key, name]. The key is the first word, which stands in addresses and in saved settings. */
export const DOMAINS = SUBJECTS.map((s) => [norm(s).split(' ')[0], s]);
/** The subject that a search names, in its own words or in others for the same: "crim" is Criminal law. */
export const subjectOf = (q) => { const x = named(norm(q)); return (x && SUBJECTS.find((s) => ALIASES.get(norm(s)) === x)) || ''; };
/** Is this a nickname for a course, such as IP or biz orgs? A topic, such as climate, is not. */
export const isShorthand = (phrase) => named(norm(phrase))?.topic === false;
export const isTopic = (phrase) => !!named(norm(phrase)); // a nickname or a topic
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
// Ordinary words that are one letter away from a professor's name: "good" is no slip for Goodman. They look for themselves only.
const ORDINARY = new Set('alone call calls career chain charges delivery drive drives early faith formal good goods grace guide hope leaves list matter matters measures messaging missing news novel peers rich seven teach teaching tell weight wild words'.split(' '));
// Other ways to write a word: abbreviations (one way), and the first names people go by (either way).
const SAME = new Map();
for (const l of ['natl nat national', 'intl international', 'govt gov government', 'adv advanced', 'const constitutional constitution', 'envtl env environmental', '1st first', 'litig litigation', 'econ economics economic', 'neg negotiation negotiating', 'dept department', 'ct court courts', 'cts courts', 'sup supreme', 'fin financial finance', 'reg regulation regulatory', 'con constitutional'].map(words)) for (const [i, w] of l.entries()) if (w.length < 6 && w !== 'first') SAME.set(w, l.slice(i + 1));
for (const l of ['michael mike', 'james jim jimmy', 'robert bob rob', 'william bill', 'daniel dan danny', 'katherine kathryn catherine kate katie kathy', 'anthony tony', 'joshua josh', 'joseph joe', 'jonathan jon john', 'benjamin ben', 'matthew matt', 'thomas tom', 'richard dick rick', 'christopher chris', 'christine chris', 'nicholas nick', 'elizabeth liz beth betsy', 'jennifer jen jenny', 'andrew andy drew', 'david dave', 'douglas doug', 'stephen steven steve', 'edward ted ned', 'susan sue', 'samuel sam', 'judith judy', 'jeffrey jeff', 'gregory greg', 'patricia patty', 'rebecca becca becky', 'alexander alex', 'abbe abby', 'philip phil', 'kenneth ken', 'lawrence larry', 'peter pete', 'charles charlie chuck', 'jessica jess', 'timothy tim', 'ronald ron', 'donald don', 'eugene gene', 'margaret maggie meg peggy'].map(words)) for (const w of l) SAME.set(w, [...(SAME.get(w) ?? []), ...l.filter((x) => x !== w)]);
// The letters a course goes by: IRAP, ROLC, MHJC, LPE. From each part of a title, up to the word that says what it is, with and without the small words.
const SMALL = new Set(['and', 'the', 'of', 'in', 'a', 'an', 'to', 'for', 'on', 'with']);
function initials(title) {
  const out = new Set();
  for (const part of String(title).split(/[:—(]/)) {
    let l = words(norm(part)); if (l[0] === 'advanced') l = l.slice(1);
    const end = l.findIndex((w) => /^(clinic|project|lab|practicum)$/.test(w)); if (end > 0) l = l.slice(0, end + 1);
    for (const m of [l, l.filter((w) => !SMALL.has(w)), ...(end > 0 ? [l.slice(0, -1).filter((w) => !SMALL.has(w))] : [])]) if (m.length > 2 && m.length < 8) out.add(m.map((w) => w[0]).join(''));
  }
  return out;
}
// What the catalog itself says of a class: how it is finished and how it is graded. These words ask for that, and never for a description that has them. What is left of the search is looked for as always: "tax no exam".
const FACTS = [...[['1', 'one'], ['2', 'two'], ['3', 'three'], ['4', 'four'], ['5', 'five'], ['6', 'six']].map(([n, w]) => [`u${n}`, new RegExp(`(?<!\\b(than|under|over|or|to|least|most|between \\w+ and|\\d) )\\b(${n}|${w}) (units?|credits?)\\b(?! or )`, 'g')]), ['noexam', /\b(no|without( an?)?) (final )?(exams?|finals?)\b/g], ['cf', /(?<!\bnot? )\b(credit( or)? (no credit|fail)|pass fail|cr f|ungraded|not graded|no grades?)\b/g], ['graded', /\b(graded|for a grade|letter grades?|not? (credit|pass) fail)\b/g], ['exam', /(?<!\b(bar|oral|home|take) )\b(final )?exams?\b/g], ['paper', /(?<!\bno )\b(papers?|writing samples?)\b/g]];
const FACTLESS = /\b(class|classes|courses?|seminars?|only|and|or|with|a|an|but|that|has|have|is|are|grading|option)\b/g;
/** -> {is: the facts a search asks for, rest: its other words}. */
export function asks(q) { let rest = norm(q); const is = FACTS.flatMap(([k, re]) => { const t = rest.replace(re, ' '); if (t === rest) return []; rest = t; return [k]; }); return is.length ? { is, rest: rest.replace(FACTLESS, ' ').replace(/ +/g, ' ').trim() } : { is, rest: q }; }
// A kind of class or a requirement that the record holds, whether or not a title says so: the Refugee Assistance Project is a clinic.
const RECORD = [['clinic', /\bclinics?\b/], ['exp', /\b(experiential|hands on)\b/], ['ccc', /\b(cross cultural( competency)?|ccc)\b/], ['small', /\b(?:(?:1ls?|first years?) )?small (?:groups?|sections?)\b/], ['first', /\b(1ls?|first years?)\b/]], recordOf = (q) => { const t = norm(q), x = !named(t) && RECORD.find(([, re]) => re.test(t)); return x ? { k: x[0], rest: t.replace(x[1], ' ').replace(FACTLESS, ' ').replace(/ +/g, ' ').trim() } : null; };
/** What a small group is, for a page whose search asks for one and has none: nobody chooses one. '' for any other search. */
export const smallSays = (q) => (recordOf(q)?.k === 'small' ? 'Small groups are first-year classes, and the school assigns them.' : '');
// A workshop or a seminar whose title does not say so says it of itself: "this seminar", "taught jointly with the ... Workshop". One that only holds workshops is none.
const KINDS = new Set(['workshop', 'seminar', 'reading group']), calls = (k) => [`this(?: (?!among)[a-z]+){0,3} ${k}`, `be an?(?: [a-z]+){0,2} ${k}`, `jointly with the(?: [a-z]+){1,6} ${k}`];
const CURRENT = 1000, MAXALIAS = 4, STOP = new Set([...SMALL, 'prof', 'professor']), FILLER = ['law', 'class', 'courses', 'seminar', 'clinic', 'yale'], PLAIN = new Set(['law', 'laws', 'class', 'classes', 'course', 'courses', 'lawyer', 'lawyers', 'attorney', 'attorneys', 'lawyering', 'be', 'become', 'becoming', 'about']);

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

const baseOf = (t) => t.replace(/^RdgGrp:\s*/i, 'Reading Group: ').replace(/^(\[The\]|The)\s+/i, '');
export function makeSearch(D) {
  const vocab = new Set(), letters = new Set(), add = (s) => { const w = words(s); for (const x of w) vocab.add(x); return w; };
  const doc = (title, profs, codes) => { const t = norm(title), p = norm(profs); const ac = codes.length ? initials(title) : new Set(); for (const a of ac) letters.add(a); return { t, tw: add(t), pw: add(p), cw: codes, ac }; };
  let offs, grps, staff;
  const offDocs = () => (offs ??= new Map([...D.byTerm].map(([term, list]) => [term, list.map((o) => ({ x: o, ...doc(o.title, o.prof.join(' '), [o.num, o.crn].filter(Boolean).map((c) => String(c).toLowerCase())) }))])));
  // The names a course had before: of its earlier classes, of the one it was divided from, and, where those are older than core.json, as its old ids spell them.
  const before = new Map(); function earlier(g) {
    if (!g) return []; if (before.has(g)) return before.get(g); const out = new Map(), now = norm(baseOf(g.title));
    for (const t of [...classesOf(g, D).map((o) => baseOf(o.title)).reverse(), ...(g.aliases ?? []).map(spelled)]) { const k = norm(t); if (k !== now && !out.has(k)) out.set(k, { title: t, t: k, tw: words(k) }); }
    before.set(g, [...out.values()]); return before.get(g);
  }
  const grpDocs = () => (grps ??= D.groups.map((g) => ({ x: g, ...doc(g.title, [...new Set(g.off.flatMap((o) => o.prof))].join(' '), [...new Set(g.off.flatMap((o) => [o.num, o.crn]))].filter(Boolean).map(String)) })));
  const profDocs = () => (staff ??= D.profs.map((p) => ({ x: p, ...doc(p.name, '', []) })));

  const hits = new Map(); // query word -> Map(vocabulary word -> strength)
  function lookup(q) {
    offDocs(); grpDocs(); profDocs(); // every word must be in before an answer is kept: a page can open with a search in its address
    let m = hits.get(q); if (m) return m;
    m = new Map(); const digits = /^\d+$/.test(q), one = single(q);
    for (const w of vocab) if (w === q) m.set(w, 10); else if (w === one || w.length - one.length < 4 && w.startsWith(one.slice(0, -1)) && single(w) === one) m.set(w, 9); else if (q !== 'i' && w.startsWith(q)) m.set(w, 7); /* Contracts I, and not every word with an i */ else if (q.length >= 5 && w.includes(q)) m.set(w, 2);
    for (const w of SAME.get(q) ?? []) if (vocab.has(w)) m.set(w, 9);
    if (!m.size && q.length > 2) for (const [k, l] of SAME) if (k.startsWith(q)) for (const w of l) if (vocab.has(w)) m.set(w, 7); // "mik", on the way to Mike
    m.initials = letters.has(q) && !vocab.has(q);
    m.known = m.initials || [...m.values()].some((v) => v > 2);
    if (!m.size && !m.initials && !digits && q.length >= 4 && !ORDINARY.has(q)) {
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
    const phrase = list.join(' '), key = `${last} ${phrase}`; if (named(phrase)) return named(phrase); if (aliasOf.has(key)) return aliasOf.get(key);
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
      if (last && !x && phrase.length > 2 && phrase.length < 5 && !/\d/.test(phrase) && !lookup(phrase).size && !lookup(phrase).initials && terms.some((t) => t.alias || t.lit.some((w) => w.length > 3 || vocab.has(w)))) continue; // a word just begun, with a slip: what the others find stays. "pro bono" is no search for "pro"
      if (!x && STOP.has(phrase) && all.length > 1) continue;
      terms.push({ alias: x, lit: x?.only ? [] : words(phrase).filter((w) => w === phrase || (!STOP.has(w) && (!x || w.length > 1))) }); // the "m" of M&A is not every word with an m
    }
    for (const t of terms) t.extra = !t.alias && PLAIN.has(t.lit[0]); if (terms.every((t) => t.extra)) for (const t of terms) t.extra = false; // "housing law", "be a trial lawyer": a title need not say "law" or "lawyer"
    for (const t of terms) {
      t.maps = t.lit.map((w) => [w, lookup(w)]);
      if (t.alias?.says) t.maps = t.maps.map(([w, m], i) => [w, m.known || t.alias.says.length !== t.lit.length ? m : both(m, lookup(t.alias.says[i]))]); // what was meant, and what it is close to
      else if (t.alias && !t.alias.typing && t.maps.some(([, m]) => !m.known)) t.maps = []; // "landlord" is a topic, not a slip for Langford
    }
    return terms;
  }

  const both = (a, b) => { const m = new Map(a); for (const [w, v] of b) m.set(w, Math.max(v, m.get(w) ?? 0)); return m; };
  const best = (list, m) => { let s = 0; for (const w of list) { const v = m.get(w); if (v > s) s = v; } return s; };
  function score(d, terms, q) { // -> [score, does every word really match, or is it only part of a word or a small slip?, is the title only close to the topic?]
    let total = 0, loose = false, asked = 0;
    for (const t of terms) {
      let s = 0;
      if (t.alias?.re.test(d.t) || t.alias?.why?.[0].test(d.t)) s = t.alias.topic && !t.alias.first?.test(d.t) ? (t.alias.broad ? 10 : 6) : 30 + (d.t.search(t.alias.re) === 0 ? 15 : 0);
      let lit = t.maps.length ? 0 : -1;
      for (const [w, m] of t.maps) {
        let v = Math.max(best(d.tw, m), 0.8 * best(d.pw, m));
        if (d.cw.length && w.length >= 3 && d.cw.some((c) => c.startsWith(w))) v = Math.max(v, d.cw.includes(w) ? 20 : 8);
        if (m.initials && d.ac.has(w)) v = Math.max(v, 10);
        if (!v) { lit = -1; break; }
        lit += v;
      }
      if (lit > 0) { lit /= t.maps.length; s = Math.max(s, lit + (t.alias?.topic && !t.alias.broad && lit >= 7 ? 5 : 0)); } // a title with the word itself is ahead of its topic
      if (!s && terms.length > 1 && t.lit.length && 'clinic'.startsWith(t.lit[0]) && /\b(project|practicum|partnerships)\b/.test(d.t)) s = 5; // "irap clinic"
      if (!s && t.alias?.close?.test(d.t)) { s = 2; loose = true; }
      if (!s && !t.extra) return null;
      total += t.extra ? Math.min(s, 2) / 8 : s; asked += !t.extra;
    }
    const real = !loose && total >= 5 * asked;
    if (d.t === q) total += 100; else if (d.t.startsWith(q)) total += terms.length === 1 && terms[0].alias?.topic ? 3 : 12;
    if (/^reading group|directed (research|reading)|fieldwork|^advanced/.test(d.t)) total -= 4;
    return [total - d.t.length * 0.02, real, loose];
  }
  /** The earlier name that a search asks for, or undefined: the nickname of one (Law of Lawyering was Professional Responsibility, "pr"), or at least half of its words and nothing else. A topic is asked of today's names alone. */
  function wasCalled(d, terms, q) {
    if (!d.x.title) return; /* a professor */ const l = earlier(d.x.off ? d.x : D.group.get(d.x.g)); if (!l.length) return; const typed = words(q).filter((w) => !STOP.has(w)), nick = terms.every((t) => t.alias && !t.alias.topic && !t.alias.typing);
    return l.find((o) => (nick && terms.every((t) => o.t.search(t.alias.re) === 0)) || (typed.some((w) => !FILLER.includes(w)) && typed.every((w, i) => o.tw.some((x) => x === w || (i === typed.length - 1 && w.length > 2 && x.startsWith(w)))) && typed.length * 2 >= o.tw.filter((w) => !STOP.has(w)).length));
  }
  // boost: (course, really matches?) -> what else decides
  function run(docs, q, boost) {
    const terms = parse(q), out = [], nq = words(norm(q)).slice(0, 30).map((w) => { const m = lookup(w); return m.known || m.size !== 1 || w.length < 5 ? w : [...m.keys()][0]; }).join(' '); // with a slip put right, to compare with whole titles
    if (!terms.length) return [];
    const full = norm(q); called_ = new Map();
    const go = (terms) => { for (const d of docs) { let s = score(d, terms, nq); if (!s && (d.t === full || (full.includes(' ') && (d.t.startsWith(full) || ` ${d.t} `.includes(` ${full.replace(/^the (?=.* )/, '')} `))))) s = [100, true, false]; /* its own title, also where a word of it is a nickname for another course */ const o = !s && wasCalled(d, terms, full); if (o) { s = [0, true, false]; called_.set(d.x.title, o.title); } if (s) out.push({ d, s: s[0] + (boost?.(d.x, s[1]) ?? 0), real: s[1], loose: s[2], weak: !s[1] && !s[2] && s[0] < 3 }); } };
    go(terms);
    if (!out.length && terms.length > 1) { const l = terms.filter((t) => !FILLER.some((w) => t.lit.length === 1 && w.startsWith(t.lit[0]))); if (l.length && l.length < terms.length) go(l); } // "startup law", when no such title says "law"
    const good = out.some((r) => r.real), l = (good ? out.filter((r) => !r.weak) : out).sort((a, b) => a.loose - b.loose || b.s - a.s || (a.d.t < b.d.t ? -1 : a.d.t > b.d.t ? 1 : 0)); // part of a word ("labor" in collaboration) is no match where the word itself is
    near_ = [q, new Set(l.filter((r) => r.loose).map((r) => r.d.x))]; return l.map((r) => r.d.x);
  }
  let near_ = [], called_ = new Map(); // called_: title -> the earlier name that the last search found it by

  // The professors a search names: [name]. Every word must be a name of theirs, whole or (when no title starts that way) its first letters. Too many
  // people, such as everyone called John, is no answer. names: () => every name there is.
  let all = null; const names = () => (all ??= [...new Set([...D.profs.map((p) => p.name), ...D.groups.flatMap((g) => g.off.flatMap((o) => o.prof))])].map((n) => [n, words(norm(n))]));
  function find(q) {
    const want = words(norm(q)).filter((w) => !STOP.has(w)); if (!want.length || want.length > 4 || named(want.join(' '))) return [];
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
  const topicOf = (w) => { const less = w.filter((x) => !FILLER.includes(x)), at = (l) => l.length > 0 && l.length <= MAXALIAS && (named(l.join(' ')) ?? (l.every((x) => lookup(x).known) ? null : slipped(l, false))); const whole = at(w); if (whole) return { ...whole, left: w }; const part = less.length < w.length && at(less); return part ? { ...part, left: less } : null; };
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

  const usual = (g) => 6 * Math.max(...SIDES.map((s) => share(record(g, D)[s]))) + 3 * Math.min(1, Math.max(...g.off.slice(-4).map((o) => o.cap ?? 0)) / 80) + (g.off.at(-1).t === D.next ? 1 : 0);
  const blank = (q) => !norm(q), cut = (q) => { q = String(q ?? '').slice(0, 200); const bare = q.replace(/\s+(in\s+)?(the\s+)?(fall|spring)(\s+\d{4})?\s*$/i, ''); return words(norm(bare)).some((w) => !STOP.has(w)) ? bare : q; }; // the page says which semester it lists. And // a pasted page is not a search, and must not freeze this one
  /** Does the record of a class, or of a course over the years, say this? 2 yes, 1 only if the student chooses so or not every time, 0 no. season: as "Add a course" says it, for 'fall', 'spring' or '' for either. */
  function holds(x, k, season) {
    if (/^u\d$/.test(k)) return 2 * (x.off ? x.off.filter((o) => o.t === x.off.at(-1).t) : [x]).some((o) => inUnits(o, +k[1]));
    if (k === 'clinic') return 2 * (partOfCourse(x.title, x.off ?? [x]) === 1); if (k === 'small') return 2 * (x.off ?? [x]).some((o) => smallGroup(o, D)); if (k === 'first') return 2 * (x.off ?? [x]).some((o) => o.req.includes(k)); if (COUNTS[k]) return x.off ? { yes: 2, sometimes: 1, usually: 1 }[countsFor(x, k)] ?? 0 : 2 * counts(x, k);
    if (k === 'cf' || k === 'graded') { const v = x.off ? gradeRecord(x.id, D, { season }).v : x.gm === 3 ? 'cf' : 'graded'; return v === k ? 2 : +(v === 'some'); }
    const l = (!x.off ? [workWords(x)] : season == null ? worksOf(x) : [workFor(x, D, { season: season || undefined }).text || 'None']).map((w) => (/not stated/i.test(w) ? 0 : / with /.test(w) ? 1 : k === 'noexam' ? (/^exam or paper$/i.test(w) ? 1 : /exam/i.test(w) ? 0 : 2) : k === 'paper' && /^short/i.test(w) ? 1 : new RegExp(k, 'i').test(w) ? 2 : 0)); return l.every((v) => v === 2) ? 2 : +l.some(Boolean);
  }
  // What a search finds by titles, names and facts. docs: where to look. find(words) -> the courses. What rests on a choice comes after the others, as what is only close to a topic does.
  // All there is, what most students take on top. The required first-year classes are left out unless they are asked for.
  const every = (docs, first) => docs.map((d) => d.x).filter((x) => first || !(x.req ?? x.off.at(-1).req).includes('first')).map((x) => [x, 10 * partOfCourse(x.title, x.off ?? [x]) - usual(x.off ? x : D.group.get(x.g)) + 5 * /^advanced/i.test(x.title)]).sort((a, b) => a[1] - b[1]).map(([x]) => x);
  function byRecord(q, docs, find) { // the ones of this kind: by all the words first, then those that only the record knows. None: what the other words find, as only close
    const ask = recordOf(q); if (!ask) return find(q); const { k, rest } = ask, is = (l) => l.filter((x) => holds(x, k)), one = find(q), far = near_[1], l = is(one), two = is(rest ? find(rest) : every(docs, k === 'first' || k === 'small')).filter((x) => !l.includes(x)), all = [...l, ...two]; if (!all.length && !rest) { near_ = [q, new Set()]; return []; }
    const close = new Set(all.length ? all.filter((x) => (l.includes(x) ? far : rest ? near_[1] : far).has(x) || holds(x, k) < 2) : one); near_ = [q, close]; const out = all.length ? all : one; return [...out.filter((x) => !close.has(x)), ...out.filter((x) => close.has(x))];
  }
  function byFact(q, docs, search, season) {
    const find = (q) => byRecord(q, docs, search), { is, rest } = asks(q); if (!is.length) return find(q);
    const all = rest ? find(rest) : every(docs);
    const close = new Set(rest ? near_[1] : []), l = all.filter((x) => { const v = Math.min(...is.map((k) => holds(x, k, season))); if (v === 1) close.add(x); return v > 0; });
    near_ = [q, new Set(l.filter((x) => close.has(x)))]; return [...l.filter((x) => !close.has(x)), ...near_[1]];
  }
  const here = (term, l) => { near_[2] = term; return l; }; // where the last search looked
  const api = {
    /** What the builder says of a search that is a goal and no subject: "Often advised before a clerkship", "With a paper", or ''. */
    goal(q) { const { is, rest } = asks(q); return !rest && is.join() === 'paper' ? 'With a paper' : named(norm(q))?.goal ?? ''; },
    offerings(term, q) { if (blank(q)) return null; return here(term, byFact(q, offDocs().get(term) ?? [], (q) => { const l = run(offDocs().get(term) ?? [], q), who = people(q), theirs = (o) => o.prof.some((n) => who.includes(n)); return who.length ? l.sort((a, b) => theirs(b) - theirs(a)) : l; })); },
    // Of equal ones, the courses that come back and that many students take are ahead.
    groups(q, season) { if (blank(q)) return null; return here(undefined, byFact(q, grpDocs(), (q) => { const l = run(grpDocs(), q, (g, real) => (real ? CURRENT : 5) + usual(g)), who = people(q); return who.length ? byPerson(l, who) : l; }, season)); },
    profs: (q) => (blank(q) ? null : asks(q).rest ? run(profDocs(), asks(q).rest) : []), // "no exam" is not Noel
    /** Those of its results whose title is only close to the topic, such as Sentencing for "criminal". They come last, and the page says so. */
    loose(q, term) { if (blank(q)) return new Set(); if (near_[0] !== q || near_[2] !== (term || undefined)) term ? api.offerings(term, q) : api.groups(q); return near_[1] ?? new Set(); },
    /** Are the descriptions worth reading? For a topic always, for another word when few titles have it. Few classes of next semester: the list of all years then finds at least what that one does. */
    wantsDesc(q) {
      q = asks(q).rest; const w = words(norm(q)).filter((x) => !STOP.has(x)), x = topicOf(w), known = named(w.join(' ')); if ((w.join('').length < 3 && !x?.topic) || /\d{3}/.test(q) || recordOf(q)?.rest === '' || (known && !known.topic) || people(q).length) return false; // shorthand (IP, PR) is not in any description
      if (x?.topic) return !x.quiet; if (KINDS.has(single(w.join(' ')))) return true;
      return few(w, offDocs().get(D.next) ?? []);
    },
    /** Why a title stands for the search when it does not show it: title -> a few words, or ''. */
    why(q) { if (smallSays(q)) return (title) => { const o = D.groups.find((g) => g.title === title)?.off.findLast((x) => smallGroup(x, D)); return o ? `First-year small groups, last in ${termLabel(o.t)}` : ''; }; q = asks(q).rest; const x = topicOf(words(norm(q)).filter((w) => !STOP.has(w)))?.why, was = new Map(called_); return (title) => (x?.[0].test(norm(title)) ? x[1] : was.has(title) ? `Earlier called ${was.get(title)}` : ''); },
    /** Classes of these terms whose description is about it, most mentions first: [{o, quote()}]. It has to come up twice, in the words typed or in others for the same topic, unless little else is found.
     *  Several words that are no topic count together, or else close to each other. */
    async searchDesc(terms, q) {
      const { is, rest } = asks(q); if (is.length) return (await api.searchDesc(terms, rest)).filter(({ o }) => is.every((k) => holds(terms.length > 1 ? D.group.get(o.g) ?? o : o, k)));
      const w = words(norm(q)).filter((x) => !STOP.has(x)); if (terms.length > 1 && terms.includes(D.next) && !topicOf(w)?.topic && !KINDS.has(single(w.join(' '))) && !few(w, grpDocs())) return inDesc([D.next], q); // enough titles over the years: the earlier descriptions need no reading
      if (terms.length > 1 && terms.includes(D.next)) { const [l, now] = await Promise.all([inDesc(terms, q), inDesc([D.next], q)]), have = new Set(l.map((x) => x.o.g)); return withAll([...l, ...now.filter((x) => !have.has(x.o.g))], l.all); } // what next semester's list finds, the list of all years finds too
      return inDesc(terms, q);
    },
  };
  const few = (w, docs) => { w = w.map(single); let n = 0; for (const d of docs) if (w.every((x) => d.tw.some((y) => y.startsWith(x) && (x.length > 3 || y === x))) && (++n > 2 || w.length > 2)) return false; return true; }; // three words of one title are that title
  const withAll = (l, all) => Object.defineProperty(l, 'all', { value: all });
  async function inDesc(terms, q) {
      const typed = words(norm(q)), all = typed.filter((w, _, a) => a.length === 1 || !STOP.has(w)), x = topicOf(all), want = (x?.left ?? all).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w)); if (!want.length) return [];
      const form = (w) => w + (w.length > 4 ? '(?:e?s|ally?|ics?|ions?|ations?|ing|ments?|ity|ive|e?ors?|ers?|y|ies|ed)?' : w.length > 3 ? 's?' : ''), gap = '[^a-zA-Z0-9]+', clinic = typed.includes('clinic');
      const lists = await Promise.allSettled(terms.map(textsFor)), ok = lists.filter((y) => y.status === 'fulfilled').flatMap((y) => y.value).filter(([o]) => !clinic || o.en === 'clinic'); if (!lists.some((y) => y.status === 'fulfilled') && lists.length) throw new Error('no descriptions');
      async function having(says, typed) { // patterns with plain spaces, and the one for the words themselves
        const own = new RegExp(` ${typed}(?= )`), re = new RegExp(` (?:${says.join('|')})(?= )`, 'g'), shown = new RegExp(`\\b(?:${says.join('|').replaceAll(' ', gap)})\\b`, 'i'), out = []; let t0 = performance.now();
        for (const [o, text, html] of ok) { const n = text.match(re)?.length; if (n) out.push({ o, n, own: own.test(text), quote: () => quote(html, shown) }); if (performance.now() - t0 > 8) { await new Promise((r) => setTimeout(r)); t0 = performance.now(); } }
        return out;
      }
      const also = x?.topic ? x.also : [], phrase = (x?.says ?? want).map(form).join(' '); const kind = KINDS.has(single(all.join(' '))) && calls(single(all.join(' '))); let hit = kind ? (await having(kind, kind[0])).map((y) => ({ ...y, n: 2 })) : await having([...(x && !x.says && VAGUE.has(want.join(' ')) && also.length ? [] : [phrase]), ...also], phrase);
      if (!hit.length && want.length > 1 && !want.includes('law')) { // "space law": a law near a space says nothing
      const near = `(?: [a-z0-9]+){0,8}? `; const two = [want.map(form).join(near), [...want].reverse().map(form).join(near)]; hit = await having(two, `(?:${two.join('|')})`); }
      const strong = hit.filter((y) => y.n > 1), found = terms.length > 1 ? api.groups(q).length : api.offerings(terms[0], q).length, enough = new Set(strong.map((y) => y.o.g)).size + found > 2;
      return withAll((enough ? strong : hit.filter((y) => y.n > 1 || y.own)).sort((a, b) => b.n - a.n || b.o.t.localeCompare(a.o.t)), hit); // all: one mention is too little to be listed for, and enough to say why a title is close
  }
  let about = null; // course id -> [[subject, weight]]: twice as much for a course about the subject as for one that is only close to it, and a little more in a narrow subject
  const subjects = () => { if (!about) { about = new Map(); for (const s of SUBJECTS) { const l = api.groups(s), close = api.loose(s); for (const g of l) about.set(g.id, [...(about.get(g.id) ?? []), [s, (close.has(g) ? 1 : 2) / l.length ** 0.25]]); } } return about; };
  /** How much two courses, or one and a whole plan, have in common: (ids) -> (course id -> a number, 0 for nothing). */
  const alike = (ids) => { const of = subjects(), sum = new Map(); for (const id of ids) for (const [s, w] of of.get(id) ?? []) sum.set(s, (sum.get(s) ?? 0) + w); return (id) => (of.get(id) ?? []).reduce((n, [s, w]) => n + w * (sum.get(s) ?? 0), 0); };
  /** The classes of one term that match well, or those that are close when nothing does: a schedule with Intellectual Property alone does not meet an interest in technology. */
  const well = (t, q) => { const l = api.offerings(t, cut(q)), close = api.loose(cut(q), t), sure = l?.filter((o) => !close.has(o)); return sure?.length ? sure : l; };
  // Several topics side by side, "tax, climate" or "tax or climate": what answers to any of them, first what answers to most. A comma between topics never asked for one course on all of them.
  const split = (q) => { const l = cut(q).split(/\s*[,;/]\s*|\s+or\s+/i).filter(Boolean); return l.length > 1 && l.length < 6 && l.every(isTopic) && !isTopic(q) ? l : null; };
  const any = (l, find, close) => { const n = new Map(); for (const q of l) { const all = find(q), far = close(q); for (const x of all) n.set(x, (n.get(x) ?? 0) + (far.has(x) ? 1 : 10)); } return n; };
  const scores = (q, t) => any(split(q), (w) => (t ? api.offerings(t, w) : api.groups(w)), (w) => api.loose(w, t)), merged = (q, t) => [...scores(q, t)].sort((a, b) => b[1] - a[1]).map(([x]) => x);
  const inAny = async (t, l) => { const found = await Promise.all(l.map((w) => api.searchDesc(t, w))), once = (x) => [...new Map(x.map((y) => [y.o, y])).values()]; return withAll(once(found.flat()), once(found.flatMap((x) => x.all ?? []))); };
  const keyOf = new Map(DOMAINS.map(([k, s]) => [s, k]));
  /** The domain types of a course, by its id: ['criminal', 'history']. What the subject finds as a search is in it, and nothing else. */
  const domains = (id) => (subjects().get(id) ?? []).map(([s]) => keyOf.get(s));
  return { subjects, domains, alike, well, goal: (q) => api.goal(cut(q)), offerings: (t, q) => (split(q) ? merged(q, t) : api.offerings(t, cut(q))), groups: (q, season) => (split(q) ? merged(q) : api.groups(cut(q), season)), profs: (q) => api.profs(cut(q)), people: (q) => (split(q) ? [] : people(asks(cut(q)).rest)),
    loose: (q, t) => (split(q) ? new Set([...scores(q, t)].filter(([, n]) => n < 10).map(([x]) => x)) : api.loose(cut(q), t)), taughtIn, why: (q) => { const l = (split(q) ?? [cut(q)]).map(api.why); return (title) => l.map((f) => f(title)).find(Boolean) ?? ''; },
    wantsDesc: (q) => (split(q) ?? [cut(q)]).some((w) => api.wantsDesc(w)), searchDesc: (t, q) => (split(q) ? inAny(t, split(q).filter((w) => api.wantsDesc(w))) : api.searchDesc(t, cut(q))) };
}
