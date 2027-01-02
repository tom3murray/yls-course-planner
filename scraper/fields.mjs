// Turns one value of the catalog into the form we store, in every format it is likely to take.
// `undefined` always means "could not be read", which is not the same as empty: an empty list of meetings is a fact, an unreadable one is not.
import { nameKey } from '../scripts/names.mjs';
const NAMED = { amp: '&', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', lt: '<', gt: '>', eacute: 'é' };
export const decode = (s) => String(s).replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|([a-z]{2,8}));/gi, (x, d, h, n) => { const c = d ? +d : h ? parseInt(h, 16) : 0; return c > 31 && c < 0x10ffff ? String.fromCodePoint(c) : NAMED[n?.toLowerCase()] ?? x; });
const isJSON = (s) => /^\s*[{[]\s*["{[\]}]/.test(s); // a record written out as text is not a text
const JUNK = /^\W*(undefined|null|nan|object object)\W*$/i; // what a program writes when it has nothing to say
// Characters nobody can see (a zero-width space, a soft hyphen, a byte order mark) make two names of one, and so does an accent written apart from its letter.
const UNSEEN = /[\u00ad\u034f\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, LATIN = Object.fromEntries([...'аеорсухіјѕАВЕКМНОРСТУХІЈЅ'].map((c, i) => [c, 'aeopcyxijsABEKMHOPCTYXIJS'[i]]));
// Nor do a letter of another alphabet that looks the same, in a word of ours, and the wide and joined letters that come from a PDF.
const seen = (s) => (/[^\x00-\x7f]/.test(s) ? s.replace(UNSEEN, '').replace(/[\uff01-\uff5e\ufb00-\ufb06]+/g, (x) => x.normalize('NFKC')).replace(/[\p{L}]+/gu, (w) => (/[A-Za-z]/.test(w) && /\p{Script=Cyrillic}/u.test(w) ? w.replace(/\p{Script=Cyrillic}/gu, (c) => LATIN[c] ?? c) : w)).normalize('NFC') : s);
export const textOf = (v) => (typeof v === 'string' ? (isJSON(v) || JUNK.test(v) ? undefined : seen(v)) : typeof v === 'number' && Number.isFinite(v) ? String(v) : undefined);
const squash = (s) => s.replace(/[\u00a0\s]+/g, ' ').trim();

export function crnOf(v, term) {
  let s = textOf(v)?.trim(); if (s === undefined) return undefined;
  if (term && s.startsWith(term)) s = s.slice(term.length).replace(/^\W+/, '') || s;
  s = s.replace(/^0+(?=\d)/, ''); return /^[1-9]\d{2,8}$/.test(s) ? s : undefined;
}

const CANCELED = /^\W*cancell?ed\b\W+|\W+cancell?ed\W*$|^[\W_]*(withdrawn|postponed|not (being )?offered|will not be offered|no longer offered)(?: (?:in|for|this|spring|fall|summer|term|semester|year|until|to|20\d\d))*\s*[:\])*–—-]+\s*|\s*[[(–—-]+\s*(?:withdrawn|postponed)\W*$|\W+(?:not (?:being )?offered|no longer offered)(?: (?:in|for|this|spring|fall|summer|term|semester|year|until|to|20\d\d))*\W*$/i;
/** {title, canceled}. */
export function titleOf(v) {
  let s = textOf(v); if (s === undefined) return {};
  for (let i = 0; i < 3 && /&#?\w+;/.test(s); i++) s = squash(decode(s)); // some are encoded twice
  if (/<\/?(i|b|em|strong|span|u|sup|sub|br)\b[^>]*>/i.test(s)) s = squash(s.replace(/<\/?(i|b|em|strong|span|u|sup|sub|br)\b[^>]*>/gi, ' '));
  const t = s.replace(CANCELED, ''); return t !== s && t.trim().length > 3 ? { title: t.trim(), canceled: true } : { title: s };
}
export function numOf(v) { const s = textOf(v)?.trim(); return s === undefined || /^(null|undefined)$/i.test(s) ? undefined : s.replace(/^[A-Z]{2,5}\s+(?=[A-Z]?\d)/, ''); }
export const secOf = (v) => (typeof v === 'number' ? String(v).padStart(2, '0') : textOf(v)?.trim());

/** Units: [low, high or undefined]. */
export function unitsOf(v) {
  if (typeof v === 'number') return [Number.isFinite(v) ? v : undefined];
  const s = textOf(v)?.trim(); if (!s) return [undefined];
  const m = s.replace(/(\d),(\d)/g, '$1.$2').match(/^(\d+(?:\.\d+)?)(?:\s*(?:-|–|to|or)\s*(\d+(?:\.\d+)?))?\s*(?:units?|credits?|cr\.?)?$/i);
  return m ? [+m[1], m[2] === undefined ? undefined : +m[2]] : [undefined];
}

/** "13:30", or undefined. A time with a time zone is not guessed at. */
export function timeOf(v) {
  let s = textOf(v)?.trim(); if (s === undefined || typeof v === 'number') return undefined;
  s = s.replace(/(?<=\d:\d\d(:\d\d)?)-0[45]:?00$/, ''); // already New Haven time
  if (/(z|[+-]\d\d:?\d\d)$/i.test(s) && /\d:\d\d/.test(s)) return undefined;
  const m = s.match(/^(?:\d{4}-\d\d-\d\d[T ])?(\d{1,2}):(\d\d)(?::\d\d(?:\.\d+)?)?\s*([ap])?\.?(?:m\.?)?$/i) ?? s.match(/^(\d\d)(\d\d)$/); if (!m) return undefined;
  let h = +m[1]; const half = m[3]?.toLowerCase(); if (+m[2] > 59 || h > 23 || (half && (h > 12 || !h))) return undefined;
  if (half) h = (h % 12) + (half === 'p' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], SHORT = { m: 0, t: 1, tu: 1, w: 2, th: 3, r: 3, f: 4, sa: 5, su: 6 };
/** "Mon", "MW", "Tuesday, Thursday" -> full names, or undefined. */
export function daysOf(v) {
  const s = textOf(v && typeof v === 'object' ? v.Label ?? v.Name : v)?.trim().toLowerCase(); if (!s || typeof v === 'number') return undefined;
  const one = (w) => { const d = DAYS.findIndex((x) => new RegExp(`^${x.slice(0, 3)}(${x.slice(3)}|${x.slice(3, 4)}|${x.slice(3, 5)})?s?$`, 'i').test(w)); return d >= 0 ? d : SHORT[w]; };
  const words = s.split(/[\s,;/&.]+|\band\b/).filter(Boolean); let out = words.map(one);
  if (out.includes(undefined)) { if (words.length > 1 || !/^(m|tu|th|t|w|r|f|sa|su)+$/.test(words[0])) return undefined; out = words[0].match(/tu|th|sa|su|[mtwrf]/g).map((x) => SHORT[x]); }
  return [...new Set(out)].map((d) => DAYS[d]);
}
/** Meetings [{day, start, end}] from [{day, start, end}] in any format. One that cannot be read makes the whole class unreadable. */
export function meetsOf(list) {
  const out = [];
  for (const m of list) {
    const start = timeOf(m.start), end = timeOf(m.end); if (start === undefined || end === undefined) return undefined;
    if (start === '00:00' && end === '00:00') continue; // the catalog's way of saying "not set"
    const days = daysOf(m.day); if (!days || end <= start || start < '07:00') return undefined; // no class starts at 1:30 at night: AM or PM is missing
    for (const day of days) if (!out.some((x) => x.day === day && x.start === start && x.end === end)) out.push({ day, start, end });
  }
  return out;
}

// What stands where a name would while nobody is named: "Faculty Member", "Instructor Pending", "Staff 2". Every word has to be one of these, so a person called Staff with a first name stays a person.
const HOLDS = String.raw`staff|faculty|instructors?|professors?|lecturers?|teachers?|t\.?b\.?[adn]|(?:to|will) be|announced|determined|named|assigned|arranged|confirmed|pending|forthcoming|vacan(?:t|cy)|unknown|unassigned|unnamed|various|multiple|none|n\/?a`, NOBODY = new RegExp(String.raw`^(?=.*(?<!\p{L})(?:${HOLDS})(?!\p{L}))(?:(?:${HOLDS}|members?|visiting|adjunct|guest|other|new|names?|appointment|approval|later|not|yet|no|of|the|by|yale|yls|law school|\d+)(?!\p{L})[\s,.:()–-]*)+$`, 'iu');
const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i, DEGREE = /,\s*(?:(?:[Pp][Hh]\.?\s?[Dd]|[Jj]\.?\s?[Dd]|[Ee]sq(?:uire)?|LL\.?\s?[BM]|[JS]\.?\s?[SJ]\.?\s?D|M\.?\s?(?:B\.?\s?A|D|P\.?\s?[AHP]|S\.?\s?W|Sc|S|A|Phil|Ed)|B\.?\s?[AS]|D\.?\s?Phil|Ed\.?\s?D|R\.?\s?N)\.?)(?=\s*(?:$|,|;|\/|&|and\b))/g;
/** The people a text names, one by one. "Jr." stays with the name before it, degrees are left out, and "Staff" and "TBA" are nobody. */
export const split = (s) => squash(String(s ?? '')).replace(DEGREE, '').split(/\s*,\s*and\s+|\s+and\s+|\s*,(?!\s*(?:Jr|Sr|II|III|IV)\b)\s*/i).map(squash).filter((n) => /\p{L}/u.test(n) && !NOBODY.test(n) && !SUFFIX.test(n));
/** ANN MCGEE -> Ann McGee, for a name we have not met before. */
const proper = (n) => (/[a-z]/.test(n) || !/\p{Lu}{3}.*\s|\s.*\p{Lu}{3}/u.test(n) ? n : n.toLowerCase().replace(/(^|[\s'’.-]|\bmc)(\p{L})/gu, (x, a, b) => a + b.toUpperCase()).replace(/\b(Ii|Iii|Iv)\b/g, (x) => x.toUpperCase()));
/** People as we store them, "A, B, and C", whatever the separators, titles or order of first and last name. known: nameKey() -> the name as we have it, which stands in for one in capitals. Another accent or hyphen is taken over: the newest spelling counts. */
export function namesOf(v, known = new Map()) {
  if (Array.isArray(v)) v = v.map((x) => (x && typeof x === 'object' ? x.FullName ?? x.Name ?? x.Label : x)).filter((x) => typeof x === 'string').join('; ');
  let s = textOf(v); if (s === undefined || (s.trim() && !/\p{L}/u.test(s))) return undefined; if (NOBODY.test(squash(s))) return ''; // before "N/A" is taken for two people
  const given = s; s = squash(decode(s).replace(/<br\s*\/?>|[\r\n|]+/gi, '; ').replace(/<?[^\s<>,;@]+@[\w.-]+>?/g, ' ').replace(/\((yale|yls|law school|primary|secondary|visiting|instructor|lead|(?:she|he|they|her|him|them)\b[^()]*)\)/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+([,;])/g, '$1');
  s = s.replace(DEGREE, '').replace(/(^|[,;/&]\s*|\band\s+)(prof(essor|\.)|dr\.)\s+/gi, '$1');
  let parts = s.split(/\s*[;/]\s*|\s+&\s+/).filter(Boolean); const sure = parts.length > 1;
  const bits = s.split(/\s*[;,]\s*(?:and\s+)?|\s+and\s+/).filter(Boolean), pairs = bits.length % 2 ? [] : bits.flatMap((l, i) => (i % 2 ? [] : [`${bits[i + 1]} ${l}`])), knows = (n) => known.has(nameKey(n)), ours = (n) => { const k = known.get(nameKey(n)); return k && (k.toLowerCase() === n.toLowerCase() || n === n.toUpperCase() || n === n.toLowerCase()) ? k : proper(n); };
  // "Last, First": one comma in every piece, and one word before or after it. "Last, First, Last, First" is read in pairs when that gives people we know. Neither where a piece is a whole name that we know: "Ann Lee, Prospera".
  const pieces = parts.flatMap((p) => p.split(/\s*,?\s+and\s+/)), flips = pieces.length > 0 && !bits.some(knows) && pieces.every((p) => { const c = p.split(/\s*,\s*/); return c.length === 2 && !SUFFIX.test(c[1]) && c[0] && c[1] && (sure ? true : !/\s/.test(c[0]) || !/\s/.test(c[1])); });
  parts = !flips && pairs.some(knows) && !bits.some(knows) ? pairs : flips ? pieces.map((p) => { const [l, f] = p.split(/\s*,\s*/); return `${f} ${l}`; }) : parts.flatMap(split);
  const names = [...new Set(parts.map((p) => squash(p)).filter((p) => p && !NOBODY.test(p)).map(ours))];
  const out = names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
  return squash(given) === out ? given : out;
}
/** Requirement labels as a list of texts, or undefined. */
export function reqsOf(v) {
  if (v && !Array.isArray(v) && typeof v === 'object') v = v.List ?? v.Items;
  if (typeof v === 'string') { if (isJSON(v)) return undefined; v = v.split(/\s*[;|\n]\s*/); }
  if (!Array.isArray(v)) return undefined;
  const out = v.map((x) => (x && typeof x === 'object' ? x.PrettyDescription ?? x.Label ?? x.Name ?? x.Description : x)); return out.every((x) => typeof x === 'string') ? out.filter((x) => x.trim()) : undefined;
}
/** "2027-05-05", or undefined. */
export function dateOf(v) {
  const s = textOf(v)?.trim() ?? ''; let m;
  if ((m = s.match(/^(\d{4}-\d\d-\d\d)(?=$|[T ])/))) return m[1];
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\b/))) return +m[1] > 12 ? undefined : `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; // American order
  if (/^(?:\w{3,9}\.?,\s*)?[a-z]{3,9}\.? \d{1,2},? \d{4}$/i.test(s)) { const d = new Date(s + ' UTC'); return Number.isNaN(+d) ? undefined : d.toISOString().slice(0, 10); }
  return undefined;
}
