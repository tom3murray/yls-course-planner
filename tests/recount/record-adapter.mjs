// The one place that knows how the site's own modules name the recent record. When they are renamed, only this file has to follow.
// Each function answers in the words of recount.mjs, or is null when the site has no such function (then compare.mjs says that it was not compared).
const lib = (f) => import(new URL('../../site/js/lib/' + f, import.meta.url)).catch((e) => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return {}; });
const rec = await lib('record.js'), regular = await lib('regular.js'), usual = await lib('usual.js');

const WORD = { past: 'not lately' }; // the site's level -> the recount's word, where they differ
/** What the site says of a course in a season: {word, ran, of, said: the words students read}. word as in recount.mjs. */
export const siteRecord = rec.record ? (g, s, D) => { const r = rec.record(g, D)[s]; return { word: WORD[r.level] ?? r.level, ran: r.ran, of: r.of, said: rec.counted(r), short: rec.word(r) }; } : null;
/** The names the site gives for it, newest first: [name]. Where it did not run in the window, the site names those of the last time it did, and says when: [] then. */
export const siteTaught = rec.record ? (g, s, D) => (rec.record(g, D)[s].ran ? usual.whoIn(g, s, D)?.people.flatMap((x) => x.names) ?? [] : []) : null;
/** The class whose units stand for the course in a term without a listing. */
export const siteUnits = regular.usualClass ?? null;
/** The whole count over every term, as long as the site still has one: {fall: {ran, of}, spring: {ran, of}}. */
export const siteCount = regular.regularity ?? null;
