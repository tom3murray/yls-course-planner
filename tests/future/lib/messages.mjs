// What every page of the site may and may not say, whatever the year. Used by tests/future/messages-pages.mjs, which reads the pages, and by tests/unit/messages.test.mjs.
//   kindsIn(files)   every text in the code that a student can read, with {} where a name or a number goes in
//   faults(x)        what is wrong with the text of one page on one day, by rules that know only the calendar and never ask the site
import { readFileSync, readdirSync } from 'node:fs';

// ---- the texts in the code
/** The string and template literals of a module, without comments and regular expressions: [{text, line}]. */
export function literals(src) {
  const out = []; let i = 0, line = 1; const eat = () => { if (src[i] === '\n') line++; return src[i++]; };
  const regexAfter = (before) => /(?:^|[(,=:[!&|?{};~+*%<>-]|\b(?:return|typeof|case|in|of|do|else|void|yield|await))\s*$/.test(before);
  const quote = (q) => { let t = ''; const at = line; eat(); while (i < src.length && src[i] !== q) { if (src[i] === '\\') { eat(); const c = eat(); t += c === 'n' ? '\n' : c === 'u' ? (i += 4, String.fromCharCode(parseInt(src.slice(i - 4, i), 16))) : c; } else t += eat(); } eat(); out.push({ text: t, line: at }); };
  const template = () => { let t = ''; const at = line; eat(); while (i < src.length && src[i] !== '`') { if (src[i] === '\\') { eat(); t += eat(); } else if (src[i] === '$' && src[i + 1] === '{') { eat(); eat(); t += '{}'; code('}'); eat(); } else t += eat(); } eat(); out.push({ text: t, line: at }); };
  function code(end) { let deep = 0, from = i;
    while (i < src.length) { const c = src[i];
      if (c === end && !deep) return; if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') eat(); continue; } if (c === '/' && src[i + 1] === '*') { const stop = src.indexOf('*/', i) + 2; while (i < stop) eat(); continue; }
      if (c === "'" || c === '"') { quote(c); continue; } if (c === '`') { template(); continue; }
      if (c === '/' && regexAfter(src.slice(Math.max(from, i - 20), i))) { eat(); let set = false; while (i < src.length && (set || src[i] !== '/') && src[i] !== '\n') { if (src[i] === '\\') eat(); else if (src[i] === '[') set = true; else if (src[i] === ']') set = false; eat(); } eat(); continue; }
      if (c === '{') deep++; else if (c === '}') deep--; eat(); } }
  code(''); return out;
}
const flat = (t) => t.replace(/[\s\u00a0\u2060]+/g, ' ').trim();
/** Is it something a student reads? Two words of letters at least, or a word and a {}, and no name of a file, a class or an attribute. */
const reads = (t) => { const s = t.replace(/\{\}/g, ' '); return t.split(' ').length > 2 &&  /[A-Za-z’]{2,} (?:\{\}|[A-Za-z’“]{2,})|\{\} [A-Za-z’]{3,}/.test(t) && !/^[\s.#[/(]|^(?:https?|data|text|application):|[=<>^$*|\\]|--|::|\b\d+px\b|max-width|min-width|width 2d|^(?:prefers-|noopener|use strict|a,button|input:|select,)/.test(t.trim()) && (/[A-Z]|[.,]/.test(s) || s.trim().split(/\s+/).length > 3 || /\{\}/.test(t)); };
/** files: [{file, src}] -> Map(text -> {file, line}) */
export function kindsIn(files) { const out = new Map(); for (const { file, src } of files) for (const { text, line } of literals(src)) { const t = flat(text); if (reads(t) && !out.has(t)) out.set(t, { file, line }); } return out; }
/** The modules whose words this list keeps: everything but My plan, the degree requirements and what only they say. */
export const NOT_HERE = /^(?:views\/plan|components\/(?:reqs|reqssheet|pick|compareplans|plandrag|took|own)|lib\/(?:requirements|needs|plannotes|planops|planundo|plans|creditfail|rules|degree))\.js$/;
const SITE = new URL('../../../site/js/', import.meta.url), TABLES = /^lib\/(?:lawpages|blackletter|suggestions)\.js$/; // names and words to look for, never shown as a message
export const kindsOfSite = () => kindsIn(['', 'lib/', 'components/', 'views/'].flatMap((d) => readdirSync(new URL(d, SITE)).filter((f) => f.endsWith('.js')).map((f) => d + f)).filter((f) => !NOT_HERE.test(f) && !TABLES.test(f)).map((file) => ({ file, src: readFileSync(new URL(file, SITE), 'utf8') })));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Does a page show this text? Its fixed parts in order, in one line, with anything where the {} are. */
export const shows = (kind) => { const parts = kind.toLowerCase().split('{}').filter((x) => x.trim()), re = new RegExp(parts.map(esc).join('[^\\n]{0,160}?')); return (text) => parts.every((x) => text.includes(x)) && re.test(text); }; // text: in small letters

// ---- the rules
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DATE = new RegExp(`\\b(${MONTHS.join('|')}) (\\d{1,2})(?:st|nd|rd|th)?(?: (?:to|and) (\\d{1,2})(?! enrolled| units| [A-Z]))?(,? 20\\d\\d)?\\b`, 'g');
export const label = (t) => `${{ '01': 'Spring', '02': 'Summer', '03': 'Fall' }[t.slice(4)]} ${t.slice(0, 4)}`;
const daysFrom = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5, around = (text, i, n = 70) => text.slice(Math.max(0, i - n), i + n).replace(/\s+/g, ' ').trim();
/** "May 5" for every one of these days that is near enough to stand without its year. */
export const nearDays = (days, today) => new Set(days.filter((d) => d && Math.abs(daysFrom(today, d.slice(0, 10))) <= 300).map((d) => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`));
/** Where enrollment for a term stands, worked out here from the calendar alone: {bid: 'before' | 'open' | 'over' | '?', add: the same}. */
export function stageOf({ bidding, adddrop, exams }, today) { const at = (x) => (!x ? '?' : today < x[0] ? 'before' : today <= x[1] ? 'open' : 'over'), over = exams && today > exams[1]; return { bid: over ? 'over' : at(bidding), add: over ? 'over' : at(adddrop) }; }
const HOLES = [[/\bundefined\b|\bNaN\b|\bnull\b|\[object|Invalid Date/, 'a hole'], [/\(\s*\)|“\s*”|\[\s*\]/, 'empty brackets'], [/\b(20\d\d),? \1\b(?! )/, 'a year said twice'], [/[^.]\.\.(?!\.)|\.\s+\.(?!\d)|,\s*,|,\s*\.(?!\d)|;\s*;/, 'doubled punctuation'], [/\b(?:from|until|by)\s*[.,;](?=\s|$)/, 'a sentence that breaks off']];
const ENTER = /\b(?:put (?:it|this class) on your list|submit your list|rank it|bid for it|bidding is open|send (?:an application|the clinic an application)|ask for permission)\b/i, ADD = /\b(?:you can add (?:this class|it|classes)|if a seat is free|join its waitlist|ask if a place is still free|then add it|you can still apply|apply by)\b/i;
const AHEAD = (L) => new RegExp(`(?:\\bnothing listed for|\\blisted for|\\bteaching in|\\bteaches \\d+ class\\w* in|\\bclasses will show here|\\bfor any|\\bstarting in|\\bbidding for|\\bplan for) ${L}\\b|${L} (?:classes are not|is not (?:fully )?posted yet|has not|schedule is next)|\\b(?:not listed yet|not in the list so far) in ${L}\\b`, 'i');
const AGAINST = [ // of one page or window: two that cannot both be true of the same thing
  [/\bbidding is open\b/i, /\bbidding is over\b/i], [/\badd\/drop (?:has )?ended\b/i, /\byou can add (?:classes|this class|it)\b/i], [/\bnothing here yet\b/i, /\balready has all of these\b/i], [/^(?!.*\bif over 15).*\bno limit on honors\b.*$/im, /\bat most 40% get honors\b(?! if)/i, 'window'],
  [/\bclass sizes here stop at\b/i, /\bno recent class sizes\b/i], [/\bnothing has changed in\b/i, /\b\d+ changes? (?:on|in|since)\b/i], [/\byou are on the waitlist\b/i, /\byou can add this class\b/i, 'window'], [/\bopen to anyone\b/i, /\bassigned by the school\b/i, 'window'],
];
/** One row of a list, where each half speaks of one season: "Did not run in the last 4 falls" and "Every fall". */
function rowAgainst(row) { const out = []; for (const s of ['fall', 'spring']) { const no = new RegExp(`not (?:run )?in (?:the last \\d+ ${s}s|${s} so far)|not offered in ${s}`, 'i').exec(row), yes = new RegExp(`\\b(?:every|most) ${s}s?\\b`, 'i').exec(row); if (no && yes) out.push(`"${no[0]}" and "${yes[0]}"`); } return out; }
/** x: {text, rows: [text of one row each], window: a window and not a page, today, next, stage: stageOf(next term), over: [terms that are over], near: nearDays(...)} -> [what is wrong]. */
export function faults({ text, rows = [], window: box = false, today, next, stage, over = [], near }) {
  const out = [], flatText = text.replace(/[\u00a0\u2060]/g, ' ');
  for (const line of flatText.split('\n')) for (const [re, what] of HOLES) { const m = re.exec(line); if (m) out.push(`${what}: "${around(line, m.index)}"`); }
  if (stage) { const a = ENTER.exec(flatText), b = ADD.exec(flatText); if (a && (stage.bid === 'over' || stage.add === 'over')) out.push(`bidding for ${label(next)} is over, and the page says "${around(flatText, a.index)}"`); if (b && stage.add === 'over') out.push(`add/drop for ${label(next)} is over, and the page says "${around(flatText, b.index)}"`);
    const c = /\bbidding (?:is over|over)\b/i.exec(flatText); if (c && ['before', 'open'].includes(stage.bid)) out.push(`bidding for ${label(next)} is not over, and the page says "${around(flatText, c.index)}"`); }
  for (const t of over) { const m = AHEAD(label(t)).exec(flatText); if (m) out.push(`${label(t)} is over, and the page speaks of it as still to come: "${around(flatText, m.index)}"`); }
  if (near) for (const m of flatText.matchAll(DATE)) { if (m[4]) continue; const all = [m[2], m[3]].filter(Boolean).map((d) => `${m[1]} ${+d}`); for (const d of all) if (!near.has(d)) out.push(`a day without its year that is no day of these months: "${around(flatText, m.index)}"`); }
  for (const [a, b, where] of AGAINST) { if (where === 'window' && !box) continue; const x = a.exec(flatText), y = b.exec(flatText); if (x && y) out.push(`two texts against each other: "${around(flatText, x.index, 40)}" and "${around(flatText, y.index, 40)}"`); }
  for (const r of rows) for (const x of rowAgainst(r)) out.push(`two texts of one row against each other: ${x} in "${r.slice(0, 120).replace(/\s+/g, ' ')}"`);
  return [...new Set(out)];
}

// ---- the list
export const LIST = new URL('../messages-pages.json', import.meta.url), readList = () => JSON.parse(readFileSync(LIST, 'utf8'));
/** The texts of the code that the list does not know, each in a plain sentence, and those of the list that are gone. */
export function compare(kinds, list) {
  const had = new Set(Object.values(list).flat()), fresh = [...kinds].filter(([t]) => !had.has(t)), gone = [...had].filter((t) => !kinds.has(t));
  return { fresh, gone };
}
export const explain = (t, { file, line }, seen) => `A new text in site/js/${file}:${line}: "${t}". ${seen ? `The test saw it on ${seen}` : 'No page of any simulated year showed it, so nobody knows whether it stays true'}. Ask first whether the page can do without it, and whether it can become false by the year 2037 with nobody looking. Then ${seen ? 'run: node tests/future/messages-pages.mjs --list' : 'write it into tests/future/messages-pages.json by hand, with the page or window it stands on, or let messages-pages.mjs open that page'}.`;
