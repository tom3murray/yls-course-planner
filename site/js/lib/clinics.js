// Who a description lets in by year of law school, and the time a clinic asks for. Pure, no DOM. Loaded after the first screen.
import { seasonOf } from './format.js';
import { gate, plain } from './bids.js';
import { sure } from './denies.js';
import { isTransfer } from './store.js';
import { otherHalf } from './filters.js';

const fallOf = (t) => +t.slice(0, 4) - (seasonOf(t) === 'spring' ? 1 : 0);
/** The year of law school a student is in during `term`: 1, 2 or 3, and 0 while they have not said. */
export const yearIn = (state, term) => { const s = state?.profile?.start; return !s || s > term ? 0 : Math.min(3, fallOf(term) - fallOf(s) + 1 + isTransfer(state)); };
/** From their first spring on, students can begin a clinic (law.yale.edu/clinics). True in that spring. */
export const firstSpring = (state, term) => seasonOf(term) === 'spring' && yearIn(state, term) === 1;
export const MAY_BEGIN = 'First-year students can begin clinics in spring';

const ORDER = ['first', 'second', 'third'], yearsIn = (s) => ORDER.flatMap((w, i) => (new RegExp(`\\b(?:${w}|${i + 1})[- ]?(?=(?:year|L)|,? (?:and|or|and/or) (?:second|third)[- ]year)`, 'i').test(s) ? [i + 1] : []));
const WHO = '((?:JD )?(?:(?:first|second|third|[123]L)(?:[- ]years?|-)?(?:,? (?:and|or|and/or) |, )?)+)', ONLY = new RegExp(`\\b(open to|open only to|limited to)(?: all)?(?: YLS)? ${WHO}`, 'i'), RANK = new RegExp(`\\b(no )?(?:preference|priority)(?: (?:will be|is))?(?: given)? to ${WHO}`, 'ig');
const read = new WeakMap();
function limits(o, html) { // -> {only: [years], first: [years]}
  const had = read.get(o); if (had?.html === html) return had;
  const text = sure(plain(html)), years = (m) => (/year|\dL/i.test(m) ? yearsIn(m) : []), only = ONLY.exec(text), first = [...text.matchAll(RANK)].filter((m) => !m[1]).map((m) => years(m[2])).find((l) => l.length) ?? [];
  const open = only ? years(only[2]) : [], r = { html, only: /^open to/i.test(only?.[1]) && open.includes(1) ? [] : open, first }; // "open to first-year students" shuts nobody out
  read.set(o, r); return r;
}
const named = (l) => `${l.map((n, i) => ORDER[n - 1] + (i < l.length - 1 ? '-' : '-year')).join(' and ')} students`;
/** What the description says against a student of this year: {k: 'only' | 'year', text}, or null. Nothing for a student who has not said their year. */
export function yearCatch(o, html, state) {
  const y = yearIn(state, o.t); if (!y || !html) return null; const { only, first } = limits(o, html);
  if (only.length && !only.includes(y)) return { k: 'only', text: `Only for ${named(only)}` };
  if (first.length && !first.includes(y)) return { k: 'year', soft: true, text: `Prefers ${named(first)}` };
  return null;
}
/** The time a clinic asks for beyond its class hours, in the words of its description: ["at least two days a week open, 9 AM to 1 PM"]. */
export function timeAsked(html) {
  const text = sure(plain(html)), days = /\bkeep (at least )?(\w+) days open (?:per|a|each) week(?: from (\d+(?::\d+)? ?[AP]M) ?(?:-|–|to) ?(\d+(?::\d+)? ?[AP]M))?/i.exec(text), hours = /at least (\d+) to (\d+) hours outside of class[^.]*each week/i.exec(text);
  return [days && `${days[1] ?? ''}${days[2]} days a week open${days[3] ? `, ${days[3]} to ${days[4]}` : ''}`, hours && `at least ${hours[1]} to ${hours[2]} hours a week outside class`].filter(Boolean);
}
/** The description of a class together with that of its other half, which may name the hours. */
export const textsOf = (o, texts, D) => `${texts[o.crn] ?? ''} ${texts[otherHalf(o, D)?.crn] ?? ''}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
/** The same as a sentence about a course, for a page that is not about one class. '' when nothing is said. */
export const timeLine = (html) => { const l = timeAsked(html); return l.length ? `Its latest description asks for ${l.join(' and ').replace(/ (?=[AP]M)/g, '\u00a0')}.` : ''; };
/** Who may take a clinic and how much time it takes, as far as its description says: "Open only to JD students. Not found in the description: hours a week". Whether a year may take it is said to a student in their first spring. '' for one that goes on from another, whose way in says it, and for a class that is no clinic. */
export function clinicSays(o, html, state) {
  const text = plain(html); if (o.en !== 'clinic' || !text.trim() || gate(o, html).only || /^Advanced\b/.test(o.title) || /open only to (?:students|those)[^.]* (?:completed|were)/i.test(text)) return '';
  const jd = sure(text).replace(/J\.\s?D\.?/g, 'JD').replace(/LL\.?M\.?/g, 'LLM'), m = /open (only )?to (JD (?:and|or) LLM|JD) students/i.exec(jd), year = /\b(?:first|second|third|upper)[- ](?:years?|level|class)\b|\b[123]Ls?\b/i.test(text) /* a denial too: “not open to first-year students” */, time = timeAsked(html), live = /clinic|fieldwork|practicum|externship/i.test(o.title);
  return [m && `Open ${m[1] ?? ''}to ${m[2]} students`, !year && live && state && firstSpring(state, o.t) && MAY_BEGIN, ...time.map(cap), !time.length && live && 'Not found in the description: hours a week'].filter(Boolean).join('. ');
}
