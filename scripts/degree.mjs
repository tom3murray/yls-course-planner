// Reads data/degree-rules.json, the one file with the numbers of the degree, and says in plain words what is wrong with it. -> what the site gets in core.json.
const IDS = { criminal: 'crim', professionalResponsibility: 'pr', experiential: 'exp', crossCultural: 'ccc', analyticWriting: 'saw', substantialPaper: 'sp', secondTermGraded: 'graded2', graded: 'graded', scheduled: 'classroom', afterFirstTerm: 'afterfirst', terms: 'terms' };
const LIMIT = { units: [60, 120], min: [6, 16], max: [12, 24], terms: [4, 8] }; // a slip of the finger is no new rule
// The numbers of 2026. One that is more than twice or less than half of it is taken for a slip as well (6 typed as 60).
const IN_2026 = { afterFirst: 66, first: 17, classroom: 64, graded: 51, graded2: 9, pr: 2, exp: 6, saw: 3, sp: 2, research: 10, researchTerm: 6, readingTerm: 3, oneProf: 3, groups: 4, student: 5, outside: 12, oneOutside: 4, language: 6, intensive: 12, intensiveGraded: 3, visit: 24, visitTerms: 2, transfer: 28, transferTerms: 4 };
const limit = (k) => LIMIT[k] ?? (IN_2026[k] ? [Math.floor(IN_2026[k] / 2), IN_2026[k] * 2 + 1] : [0, 100]);
export const NUMBERS = ['units', 'afterFirst', 'first', 'classroom', 'terms', 'min', 'max', 'graded', 'graded2', 'pr', 'exp', 'saw', 'sp', 'research', 'researchTerm', 'readingTerm', 'oneProf', 'groups', 'student', 'outside', 'oneOutside', 'language', 'intensive', 'intensiveGraded', 'visit', 'visitTerms', 'transfer', 'transferTerms'];
// What may stand in each part. A misspelt name would otherwise be passed over without a word.
const START = 'classes starting', NAMES = { top: ['how to change this file', 'bulletin', 'compared', 'numbers', 'dropped', 'added'], bulletin: ['means', 'is'], number: ['means', 'is'], entry: [START, 'is'], dropped: ['rule', START], added: ['id', 'title', START, 'courses needed', 'units needed', 'courses that count', 'explain', 'source'] };
/** The text of the file, or an error that names the line. The first lines that cannot begin such a file end with the one that has the slip. */
export function parseDegree(text) {
  try { return JSON.parse(text); } catch {
    const l = text.split('\n'), i = l.findIndex((_, n) => { const upTo = l.slice(0, n + 1).join('\n'); try { JSON.parse(upTo); return false; } catch ({ message: m }) { return /Unterminated/.test(m) || !(/end of JSON input/.test(m) || /at position (\d+)/.exec(m)?.[1] >= upTo.length); } }), file = 'data/degree-rules.json is not readable';
    if (i < 0) throw new Error(`${file}: it stops too early. The end of the file is missing, or a closing bracket is.`);
    throw new Error(`${file}: look at line ${i + 1}, which begins with ${l[i].trim().slice(0, 40)}. ${/[“”]/.test(l[i]) ? 'It has curly quotation marks. Type straight ones (") in their place.' : `There, or at the end of the line above it, a comma, a bracket or a quotation mark is missing or is one too many.`}`);
  }
}
export function readDegree(file) {
  const bad = [], isRecord = (x) => !!x && typeof x === 'object' && !Array.isArray(x), known = (x, part, where) => { if (!isRecord(x)) { bad.push(`${where} must stand between { and }, not ${JSON.stringify(x)}`); return {}; } for (const k of Object.keys(x)) if (!NAMES[part].includes(k)) bad.push(`${where} has "${k}", which means nothing here. Possible are: ${NAMES[part].map((n) => `"${n}"`).join(', ')}`); return x; };
  const list = (k) => { const l = file[k] ?? []; if (Array.isArray(l)) return l; bad.push(`"${k}" must be a list between square brackets`); return []; }; file = known(file, 'top', 'The file'); const numbersIn = isRecord(file.numbers) ? file.numbers : {}, part = (k) => (file[k] === undefined ? {} : known(file[k], 'bulletin', `"${k}"`)), today = new Date(Date.now() + 864e5).toISOString().slice(0, 10), when = part('compared').is;
  if (when && !(/^20\d\d-\d\d-\d\d$/.test(when) && !Number.isNaN(Date.parse(when)) && when <= today)) bad.push(`"compared" must be a day that has come, such as "2027-08-15", not ${JSON.stringify(when)}`);
  const term = (x, where) => { const t = x['classes starting']; if (t === undefined) return ''; const m = /^(Fall|Spring) (20\d\d)$/.exec(String(t).trim()); if (!m) { bad.push(`${where}: "classes starting" must look like "Fall 2029", not "${t}"`); return ''; } if (+m[2] > new Date().getFullYear() + 3) bad.push(`${where}: "${t}" is more than three years away. Is the year right?`); return m[2] + (m[1] === 'Fall' ? '03' : '01'); };
  const year = part('bulletin').is; if (!Number.isInteger(year) || year < 2020 || year > 2100) bad.push(`"bulletin" must be the year its fall is in, such as 2026, not ${JSON.stringify(year)}`);
  const numbers = {}; for (const k of NUMBERS) {
    const slips = bad.length; // one slip is named once, and not what follows from it
    const l = numbersIn[k] === undefined ? null : known(numbersIn[k], 'number', `"${k}"`).is; if (!Array.isArray(l) || !l.length) { bad.push(`The number "${k}" is missing`); continue; }
    numbers[k] = l.map((y) => { const x = known(y, 'entry', `"${k}"`); const [lo, hi] = limit(k); if (typeof x.is !== 'number' || !(x.is >= lo && x.is <= hi)) bad.push(`"${k}" must be a number from ${lo} to ${hi}, without quotation marks, not ${JSON.stringify(x.is)}${typeof x.is === 'number' ? '. If Yale\'s page really says so, ask Claude Code to "widen LIMIT in scripts/degree.mjs"' : ''}`); return [term(x, `"${k}"`), x.is]; }).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    if (bad.length > slips) continue; if (numbers[k][0][0] !== '') bad.push(`The first entry of "${k}" must have no "classes starting", so that it holds for everyone before`); if (new Set(numbers[k].map((x) => x[0])).size < l.length) bad.push(`"${k}" has two numbers for the same classes`);
  }
  for (const k of Object.keys(numbersIn)) if (!NUMBERS.includes(k)) bad.push(`There is no number called "${k}". New requirements go under "added"`);
  for (const from of !bad.length ? [...new Set(Object.values(numbers).flatMap((l) => l.map(([s]) => s)))].sort() : []) { // each class on its own
    const at = (k) => numbers[k].filter(([s]) => s <= from).at(-1)?.[1], who = from ? `For classes starting in ${from.endsWith('03') ? 'Fall' : 'Spring'} ${from.slice(0, 4)}, ` : 'For the oldest classes, ';
    if (at('first') + at('afterFirst') !== at('units')) bad.push(`${who}"first" and "afterFirst" make ${at('first') + at('afterFirst')}, and "units" is ${at('units')}. They must agree, so change "afterFirst" (or "first") for the same classes too`); if (at('min') > at('max')) bad.push(`${who}"min" is larger than "max"`); if (at('graded') > at('afterFirst')) bad.push(`${who}"graded" is larger than "afterFirst"`);
  }
  const dropped = list('dropped').map((y) => { const x = known(y, 'dropped', '"dropped"'); if (!Object.hasOwn(IDS, x.rule)) bad.push(`"dropped" names "${x.rule}". It must be one of: ${Object.keys(IDS).join(', ')}`); return [IDS[x.rule], term(x, '"dropped"')]; });
  const seen = new Set(), added = list('added').map((y) => {
    const w = `The new requirement "${y?.title ?? y?.id ?? '?'}"`, x = known(y, 'added', w), id = 'new-' + x.id; if (!/^[a-z][a-z0-9]*$/.test(x.id ?? '') || seen.has(id)) bad.push(`${w} needs an "id" of its own: one word in small letters, without spaces or hyphens`); seen.add(id); if (!x.title || !x.explain) bad.push(`${w} needs a "title" and an "explain" sentence`); if (!/^https:\/\//.test(x.source ?? '')) bad.push(`${w} needs a "source" that starts with https://`);
    const c = x['courses that count'], k = ['courses needed', 'units needed'].filter((y) => y in x); if (c && (!Array.isArray(c) || !c.length || c.some((y) => typeof y !== 'string'))) bad.push(`${w}: "courses that count" must be a list of titles`); if (c && (k.length !== 1 || !(x[k[0]] > 0))) bad.push(`${w} needs either "courses needed" or "units needed", as a number`);
    return { id, title: x.title, from: term(x, w), text: x.explain, source: x.source, ...(c && { need: x[k[0]], by: k[0] === 'units needed' ? 'units' : 'courses', titles: c }) };
  });
  if (bad.length) throw new Error(`data/degree-rules.json: ${bad.join('. ')}.`); return { year, numbers, dropped, added };
}
