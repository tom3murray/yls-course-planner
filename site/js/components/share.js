import { h, announce, dialog, toast, icon } from '../lib/dom.js';
import { termLabel, date, days, time, brief, andList, yaleDay, doubtsOf } from '../lib/format.js';
import { encodeShare } from '../lib/share.js';
import { makeICS, TERM_DATES, isoDate } from '../lib/ics.js';
import { ROOM, askedIn, roomOf } from '../lib/planops.js';
import { changedAt, markCopy } from '../lib/copied.js';
import { datesFor } from '../lib/bids.js';
import { eitherWay, mustWrite } from '../lib/exams.js';
import { anyDay, examList, examSays, hasExam, totals, withUnits } from '../lib/schedule.js';
import { get, picksOf, schedOf, schedLabel, shownScheds, update } from '../lib/store.js';
import { D } from '../lib/data.js';

export const siteBase = () => location.origin + location.pathname;
export function saveFile(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
// The button itself says that it worked: a message would lie over what stands beside it.
const said = new WeakMap();
export async function copyText(text, input, btn, sent = () => {}) {
  try { await navigator.clipboard.writeText(text); sent(); clearTimeout(said.get(btn)); btn.textContent = 'Link copied'; announce('Link copied'); said.set(btn, setTimeout(() => { btn.textContent = 'Copy link'; }, 4000)); }
  catch { if (input) { input.hidden = false; input.select(); } toast('Select the link, then copy it.'); }
}
// Copy link and, where the device has one, the system share sheet. The address itself shows only where the browser does not let us copy it, or when `shown`. link(url) on the node puts another link in it.
export function linkBox(url, title, shown = true, sent = () => {}) { // sent: it was copied or shared
  const input = h('input.input', { onCopy: sent, type: 'text', readonly: true, value: url, 'aria-label': title, hidden: !shown, onFocus: (e) => e.target.select() });
  const sys = navigator.share && matchMedia('(pointer:coarse)').matches; // on a phone the system's own sheet comes first
  const box = h('div.share-link', h('div.row', sys && h('button.btn.primary', { type: 'button', onClick: () => navigator.share({ title, url }).then(sent, () => {}) }, icon('share'), 'Share'),
    h('button.btn' + (sys ? '' : '.primary'), { type: 'button', onClick: (e) => copyText(url, input, e.currentTarget, sent) }, 'Copy link'),
    navigator.share && !sys && h('button.btn', { type: 'button', onClick: () => navigator.share({ title, url }).then(sent, () => {}) }, 'Share')), input);
  box.link = (to) => { url = input.value = to; }; return box;
}

// Everything that is saved here, as a link for the student's own other device.
export async function moveBox() {
  const url = siteBase() + '#/data/' + await encodeShare({ kind: 'backup', state: get(), at: changedAt() });
  if (url.length > 60000) return h('p', 'You have too much saved for a link. ', h('a', { href: '#/data/backup' }, 'Download a backup file'), ' and load it on the other device.');
  return h('div.stack', h('p', 'Open this link on your other phone or laptop. It brings every schedule, your plan, your notes and your bids, and asks before it changes anything there.'),
    linkBox(url, 'Link to move your data', true, () => markCopy('link')), h('p.small.muted', 'Send it only to yourself. It is a copy of today.'));
}
let lastName = ''; // the name typed last, until the page is closed, so that a second link does not ask again, and for the head of a printed page (lib/paper.js). It is never saved
/** Prints the page under the open window. */
const printPage = (close) => { close(); setTimeout(() => print(), 80); };

function calendarBox(term, list, store, name) {
  const known = TERM_DATES[term];
  const saved = store.get().prefs.share?.dates?.[term] ?? {};
  const start = h('input.input', { type: 'date', value: saved.start ?? '' }), end = h('input.input', { type: 'date', value: saved.end ?? '' });
  const msg = h('p', { role: 'status' }), x = schedOf(term), paper = list.filter((o) => x.list[x.active].paper?.includes(o.crn) && eitherWay(o)), { add } = datesFor(term); // what the week and Bidding say of the same days
  const go = () => {
    let dates = known;
    if (!known) {
      if (!isoDate(start.value) || !isoDate(end.value) || end.value <= start.value) { msg.textContent = 'Enter the first and last day of classes, with the last day after the first.'; return; }
      dates = { start: start.value, end: end.value };
      update('share', (s) => { ((s.prefs.share ??= {}).dates ??= {})[term] = dates; });
    }
    const text = makeICS(list.map((o) => (paper.includes(o) ? { ...o, ex: null } : { ...o, exo: o.exo ?? (o.t === D.next ? D.freshness.examsSince : undefined) })), term, dates, undefined, list.map((o) => o.crn).filter((c) => store.get().bids[term]?.status?.[c] === 'wait'),
      add ? [{ on: add[0], title: `Add/drop opens, ${termLabel(term)}` }, { on: add[1], title: `Last day to add or drop, ${termLabel(term)}` }] : []);
    if (!text) { msg.textContent = 'Those dates do not look like one term. Check them and try again.'; return; }
    saveFile(['yls', termLabel(term), name].join(' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/-$/, '') + '.ics', 'text/calendar', text);
    msg.textContent = 'Downloaded. Open the file to add it to your calendar.';
  };
  const FAR = { month: 'long', day: 'numeric' }, far = (d) => date(d, FAR), span = (a, b) => days(a, b);
  const sat = list.filter((o) => hasExam(o) && !paper.includes(o)), dated = examList(sat), unclear = list.filter((o) => o.m.some((m) => !m[0])), timed = totals(list.filter((o) => o.m.some((m) => m[0]))).count, short = (o) => (list.some((x) => x !== o && brief(x.title) === brief(o.title)) ? o.title : brief(o.title));
  const part = (title, l) => { const rows = l.filter(Boolean); return rows.length > 0 && h('div', h('h3', title), h('ul', rows.map((x) => h('li', x)))); };
  const held = dated.filter(({ e }) => !e.e && !anyDay(e) && e.at >= 360 && !e.h), guess = held.length > 0 && `The catalog does not say how long ${held.length === 1 ? 'the exam' : 'these exams'}${held.length < dated.length ? ` in ${andList([...new Set(held.map((x) => short(x.o)))])}` : ''} will take. The file holds three hours${held.length > 1 ? ' for each' : ''}, which is a guess.`;
  return h('section.share-cal',
    !known && h('div', h('p.small', `The planner has no official dates for ${termLabel(term)} yet. Enter them yourself. Holidays and recess will not be left out.`),
      h('div.share-dates', h('label', 'First day of classes', start), h('label', 'Last day of classes', end))),
    known?.doubt && h('p', `Yale has posted a calendar for ${termLabel(term)} that this site could not read, so these dates may have changed. `, h('a', { href: known.doubt.url, target: '_blank', rel: 'noopener' }, 'Check them on the YLS calendar'), ' first.'),
    part('In the file', [
      timed > 0 && [`${timed} ${timed === 1 ? 'class' : 'classes'}`, known && [`, ${span(known.start, known.end)}, without the breaks of the `, h('a', { href: known.source, target: '_blank', rel: 'noopener' }, 'YLS calendar')]],
      ...list.filter((o) => o.own && o.m.length).map((o) => `${short(o)} is there for every week of the Law School’s term. Its description says: ${o.own}`),
      ...list.flatMap((o) => doubtsOf(o).map((x) => `${short(o)}: ${x}`)),
      ...dated.map(({ o, e }) => `Exam in ${short(o)}, ${e.e ? span(e.s, e.e) : `${far(e.s)}${e.at >= 360 && !anyDay(e) ? `, ${time(e.at)}` : ''}`}${examSays({ ex: e })}${o.exo ? ` (as of ${far(o.exo)}, so check YLS:Courses)` : ''}${eitherWay(o) ? ', or a paper' : ''}`),
      add && `First and last day of add/drop, ${span(...add).replace(' to ', ' and ')}`]),
    part('Not in the file', [...sat.filter((o) => !o.ex?.s).map((o) => `Exam in ${short(o)}, no date here yet`), ...paper.map((o) => `Exam in ${short(o)}, because you chose the paper`), ...list.filter((o) => !o.m.length).map((o) => `${o.title}, no set time`), ...unclear.map((o) => `${o.title}, ${o.m.some((m) => m[0]) ? 'one of its times is not clear' : 'time not clear'}, see YLS:Courses`), (paper.length > 0 || list.some(mustWrite)) && 'When papers are due, because the catalog has no dates for them']),
    guess && h('p', guess),
    h('p', 'The file does not follow later changes. If a class changes, download it again.'),
    h('button.btn.primary', { type: 'button', onClick: go }, 'Download calendar file'), msg);
}
/** With more than one schedule, the window and the file say which one it is. */
export const openCalendar = ({ store, term, list }) => { const name = shownScheds(term).length > 1 ? schedLabel(term) : ''; dialog(`Add ${name ? name + ' ' : ''}to calendar`, calendarBox(term, list, store, name)); };

export async function openShare({ D, store, kind, term }) {
  const s = store.get();
  let obj, list = [], which = '';
  if (kind === 'schedule') {
    list = picksOf(term, undefined, s).map((c) => D.offering.get(term + '-' + c)).filter(Boolean);
    if (!list.length) return toast('Add a class first, then share.');
    const x = schedOf(term, s); if (shownScheds(term, s).length > 1) which = schedLabel(term, undefined, s);
    obj = { kind, term, crns: list.map((o) => o.crn), ids: Object.fromEntries(list.map((o) => [o.crn, o.g])), name: x.list[x.active]?.name ?? '', paper: x.list[x.active]?.paper, units: Object.fromEntries(withUnits(list, s.plan[term]).flatMap((o, i) => (o === list[i] ? [] : [[o.crn, o.u]]))) };
  } else {
    const own = get(), plan = { ...s.plan }; for (const t of new Set([...Object.keys(own.plan), ...Object.keys(own.sched)])) { const l = askedIn(own, t, D); if (l.length) plan[t] = [...(plan[t] ?? []).filter((e) => !e.ask), ...l.map((e) => ({ ...e, ask: 1 }))]; } // what was only planned for a term that has begun goes along as just that
    const room = roomOf(s, D); if (!room.length && !Object.values(plan).some((l) => l.length)) return toast('Add a class first, then share.');
    const alt = s.plans?.list?.length > 1 ? s.plans.list[s.plans.active]?.name : '';
    obj = { kind: 'plan', start: s.profile.start, grad: s.profile.grad, plan, name: alt, profile: s.profile, room, next: D.next };
  }
  const title = kind === 'schedule' ? `My ${termLabel(term)} schedule` : 'My law school course plan';
  const make = async (by) => siteBase() + '#/s/' + await encodeShare({ ...obj, by, on: yaleDay() }), first = await make(lastName), box = linkBox(first, title, false), preview = (url) => url + '/preview', see = h('a', { href: preview(first), target: '_blank', rel: 'noopener' }, 'See what they see');
  let turn = 0; const name = h('input.input', { type: 'text', maxlength: 40, value: lastName, autocomplete: 'given-name', onInput: async () => { document.documentElement.dataset.by = lastName = name.value; const n = ++turn, url = await make(name.value); if (n === turn) { box.link(url); see.href = preview(url); } } });
  const seats = picksOf(kind === 'schedule' ? term : D.next, undefined, s).some((c) => s.bids[term ?? D.next]?.status?.[c]); // the reader sees every class alike
  const mine = s.profile.transfer ? 'your units with those you transferred' : s.profile.credit?.units ? 'your units with those you finished earlier' : 'your units';
  const others = h('div.stack',
    h('p', `Nothing is public. Only people with this link see ${kind === 'schedule' ? `${which || 'your schedule'}, ${((n) => (n === 1 ? 'one class' : `${n} classes`))(totals(list).count)}` : `your plan: courses, the professors you hope for, ${obj.room?.length ? `“${ROOM}”, ` : ''}${mine} and the degree checklist`}. It is a copy, so what you change later does not show. ${((l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]))(['Your notes', kind === 'schedule' && which && 'other schedules', seats && 'what you said under “Got a seat?”'].filter(Boolean))} are left out.`),
    h('label.share-by', h('span', 'Your name (optional) ', h('span.muted.small', 'Kept only in the link')), name),
    box, h('p.share-also', see, h('button.btn.link.share-print', { type: 'button', onClick: () => printPage(close) }, 'Print or save as PDF')));
  const own = h('div', { hidden: true }), tabs = [['Someone else', others], ['My other device', own]].map(([text, part], i) => h('button', { type: 'button', 'aria-pressed': String(!i), onClick: async (e) => {
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); others.hidden = part !== others; own.hidden = part !== own; if (part === own && !own.firstChild) own.append(await moveBox());
  } }, text));
  const close = dialog(kind === 'schedule' ? `Share ${which || `your ${termLabel(term)} schedule`}` : 'Share your plan', h('div.sendbox.stack', h('div.share-for', { role: 'group', 'aria-label': 'Who is it for?' }, h('span', 'Who is it for?'), h('div.seg', tabs)), others, own));
}
export const shareButton = ({ D, store, kind, term }) => h('button.btn.share-open', { type: 'button', onClick: () => openShare({ D, store, kind, term: term ?? D.next }) }, icon('share'), kind === 'plan' ? 'Share plan' : 'Share');
