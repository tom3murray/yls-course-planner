// Reads data/degree-rules.json, the one file with the numbers of the degree, and says in plain words what is wrong with it. -> what the site gets in core.json.
const IDS = { criminal: 'crim', professionalResponsibility: 'pr', experiential: 'exp', crossCultural: 'ccc', analyticWriting: 'saw', substantialPaper: 'sp', secondTermGraded: 'graded2', graded: 'graded', scheduled: 'classroom', afterFirstTerm: 'afterfirst', terms: 'terms' };
const LIMIT = { units: [60, 120], min: [6, 16], max: [12, 24], terms: [4, 8] }; // a slip of the finger is no new rule
export const NUMBERS = ['units', 'afterFirst', 'first', 'classroom', 'terms', 'min', 'max', 'graded', 'graded2', 'pr', 'exp', 'saw', 'sp', 'research', 'researchTerm', 'readingTerm', 'oneProf', 'groups', 'student', 'outside', 'oneOutside', 'language', 'intensive', 'intensiveGraded', 'visit', 'visitTerms', 'transfer', 'transferTerms'];
export function readDegree(file) {
  const bad = [], term = (x, where) => { const t = x['classes starting']; if (t === undefined) return ''; const m = /^(Fall|Spring) (20\d\d)$/.exec(String(t).trim()); if (!m) { bad.push(`${where}: "classes starting" must look like "Fall 2029", not "${t}"`); return ''; } return m[2] + (m[1] === 'Fall' ? '03' : '01'); };
  const year = file?.bulletin?.is; if (!Number.isInteger(year) || year < 2020 || year > 2100) bad.push(`"bulletin" must be the year its fall is in, such as 2026, not ${JSON.stringify(year)}`);
  const numbers = {}; for (const k of NUMBERS) {
    const l = file?.numbers?.[k]?.is; if (!Array.isArray(l) || !l.length) { bad.push(`The number "${k}" is missing`); continue; }
    numbers[k] = l.map((x) => { const [lo, hi] = LIMIT[k] ?? [0, 100]; if (typeof x.is !== 'number' || !(x.is >= lo && x.is <= hi)) bad.push(`"${k}" must be a number from ${lo} to ${hi}, without quotation marks, not ${JSON.stringify(x.is)}`); return [term(x, `"${k}"`), x.is]; }).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    if (numbers[k][0][0] !== '') bad.push(`The first entry of "${k}" must have no "classes starting", so that it holds for everyone before`); if (new Set(numbers[k].map((x) => x[0])).size < l.length) bad.push(`"${k}" has two numbers for the same classes`);
  }
  for (const k of Object.keys(file?.numbers ?? {})) if (!NUMBERS.includes(k)) bad.push(`There is no number called "${k}". New requirements go under "added"`);
  const at = (k) => numbers[k]?.at(-1)[1]; if (at('first') + at('afterFirst') !== at('units')) bad.push(`For the newest class, "first" and "afterFirst" make ${at('first') + at('afterFirst')}, and "units" is ${at('units')}. They must agree`); if (at('min') > at('max')) bad.push('"min" is larger than "max"'); if (at('graded') > at('afterFirst')) bad.push('"graded" is larger than "afterFirst"');
  const dropped = (file?.dropped ?? []).map((x) => { if (!IDS[x.rule]) bad.push(`"dropped" names "${x.rule}". It must be one of: ${Object.keys(IDS).join(', ')}`); return [IDS[x.rule], term(x, '"dropped"')]; });
  const seen = new Set(), added = (file?.added ?? []).map((x) => {
    const w = `The new requirement "${x.title ?? x.id ?? '?'}"`, id = 'new-' + x.id; if (!/^[a-z][a-z0-9]*$/.test(x.id ?? '') || seen.has(id)) bad.push(`${w} needs an "id" of its own, in small letters`); seen.add(id); if (!x.title || !x.explain) bad.push(`${w} needs a "title" and an "explain" sentence`); if (!/^https:\/\//.test(x.source ?? '')) bad.push(`${w} needs a "source" that starts with https://`);
    const c = x['courses that count'], k = ['courses needed', 'units needed'].filter((y) => y in x); if (c && (!Array.isArray(c) || !c.length || c.some((y) => typeof y !== 'string'))) bad.push(`${w}: "courses that count" must be a list of titles`); if (c && (k.length !== 1 || !(x[k[0]] > 0))) bad.push(`${w} needs either "courses needed" or "units needed", as a number`);
    return { id, title: x.title, from: term(x, w), text: x.explain, source: x.source, ...(c && { need: x[k[0]], by: k[0] === 'units needed' ? 'units' : 'courses', titles: c }) };
  });
  if (bad.length) throw new Error(`data/degree-rules.json: ${bad.join('. ')}.`); return { year, numbers, dropped, added };
}
