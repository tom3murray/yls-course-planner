import { h, dialog, toast, icon } from '../lib/dom.js';
import { termLabel, date } from '../lib/format.js';
import { encodeShare } from '../lib/share.js';
import { makeICS, TERM_DATES, isoDate } from '../lib/ics.js';
import { ROOM, roomOf } from '../lib/planops.js';
import { changedAt, markCopy } from '../lib/copied.js';
import { hasExam, totals, withUnits } from '../lib/schedule.js';
import { get, picksOf, schedOf, schedLabel, shownScheds, update } from '../lib/store.js';

export const siteBase = () => location.origin + location.pathname;
export function saveFile(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export async function copyText(text, input) {
  try { await navigator.clipboard.writeText(text); toast('Link copied'); }
  catch { input?.select(); toast('Select the link, then copy it.'); }
}
// Link field with Copy and, where the device has one, the system share sheet. link(url) on the node puts another link in it.
export function linkBox(url, title) {
  const input = h('input.input', { type: 'text', readonly: true, value: url, 'aria-label': title, onFocus: (e) => e.target.select() });
  const sys = navigator.share && matchMedia('(pointer:coarse)').matches; // on a phone the system's own sheet comes first
  const box = h('div.share-link', h('div.row', sys && h('button.btn.primary', { type: 'button', onClick: () => navigator.share({ title, url }).catch(() => {}) }, icon('share'), 'Share'),
    h('button.btn' + (sys ? '' : '.primary'), { type: 'button', onClick: () => copyText(url, input) }, 'Copy link'),
    navigator.share && !sys && h('button.btn', { type: 'button', onClick: () => navigator.share({ title, url }).catch(() => {}) }, 'Share')), input);
  box.link = (to) => { url = input.value = to; }; return box;
}

// Everything that is saved here, as a link for the student's own other device.
export async function moveBox() {
  const url = siteBase() + '#/data/' + await encodeShare({ kind: 'backup', state: get(), at: changedAt() });
  if (url.length > 60000) return h('p', 'You have too much saved for a link. ', h('a', { href: '#/data/backup' }, 'Download a backup file'), ' and load it on the other device.');
  markCopy('link'); return h('div.stack', h('p', 'Open this link on your other phone or laptop. It brings every schedule, your plan, your notes and your bids, and asks before it changes anything there.'),
    linkBox(url, 'Link to move your data'), h('p.small.muted', 'Send it only to yourself. It is a copy of today. My plan tells you when it is out of date.'));
}
let lastName = ''; // the name typed last, until the page is closed, so that a second link does not ask again, and for the head of a printed page (lib/paper.js). It is never saved
/** Prints the page under the open window. */
const printPage = (close) => { close(); setTimeout(() => print(), 80); };

function calendarBox(term, list, store, name) {
  const known = TERM_DATES[term];
  const saved = store.get().prefs.share?.dates?.[term] ?? {};
  const start = h('input.input', { type: 'date', value: saved.start ?? '' }), end = h('input.input', { type: 'date', value: saved.end ?? '' });
  const msg = h('p.small', { role: 'status' });
  const go = () => {
    let dates = known;
    if (!known) {
      if (!isoDate(start.value) || !isoDate(end.value) || end.value <= start.value) { msg.textContent = 'Enter the first and last day of classes, with the last day after the first.'; return; }
      dates = { start: start.value, end: end.value };
      update('share', (s) => { ((s.prefs.share ??= {}).dates ??= {})[term] = dates; });
    }
    const text = makeICS(list, term, dates, undefined, list.map((o) => o.crn).filter((c) => store.get().bids[term]?.status?.[c] === 'wait'));
    if (!text) { msg.textContent = 'Those dates do not look like one term. Check them and try again.'; return; }
    saveFile(['yls', termLabel(term), name].join(' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/-$/, '') + '.ics', 'text/calendar', text);
    msg.textContent = 'Downloaded. Open the file to add your classes to Apple Calendar or Outlook. In Google Calendar on a computer, go to Settings, then Import.';
  };
  const late = list.filter((o) => hasExam(o) && !o.ex?.s).map((o) => o.title);
  const loose = list.filter((o) => !o.m.length && !o.ex).map((o) => o.title);
  return h('section.share-cal',
    known ? h('p.small.muted', `Classes run ${date(known.start)} to ${date(known.end)}, with breaks left out. ${late.length ? '' : 'Exams are included. '}`, h('a', { href: known.source, target: '_blank', rel: 'noopener' }, 'Official YLS calendar'))
      : h('div', h('p.small', `The planner has no official dates for ${termLabel(term)} yet. Enter them yourself. Holidays and recess will not be left out.`),
        h('div.share-dates', h('label', 'First day of classes', start), h('label', 'Last day of classes', end))),
    late.length > 0 && h('p.small', `Not in the file yet, because no exam date is posted: the ${late.length === 1 ? 'exam' : 'exams'} in ${late.join('; ')}.`),
    loose.length > 0 && h('p.small.muted', `Not in the file, because no time is set: ${loose.join(', ')}.`),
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
    obj = { kind, term, crns: list.map((o) => o.crn), name: x.list[x.active]?.name ?? '', units: Object.fromEntries(withUnits(list, s.plan[term]).flatMap((o, i) => (o === list[i] ? [] : [[o.crn, o.u]]))) };
  } else {
    const room = roomOf(s, D); if (!room.length && !Object.values(s.plan).some((l) => l.length)) return toast('Add a class first, then share.');
    const alt = s.plans?.list?.length > 1 ? s.plans.list[s.plans.active]?.name : '';
    obj = { kind: 'plan', start: s.profile.start, grad: s.profile.grad, plan: s.plan, name: alt, profile: s.profile, room };
  }
  const title = kind === 'schedule' ? `My ${termLabel(term)} schedule` : 'My law school course plan';
  const make = async (by) => siteBase() + '#/s/' + await encodeShare({ ...obj, by }), box = linkBox(await make(lastName), title);
  let turn = 0; const name = h('input.input', { type: 'text', maxlength: 40, value: lastName, autocomplete: 'given-name', onInput: async () => { document.documentElement.dataset.by = lastName = name.value; const n = ++turn, url = await make(name.value); if (n === turn) box.link(url); } });
  const mine = s.profile.transfer ? 'your units with those you transferred' : s.profile.credit?.units ? 'your units with those you finished earlier' : 'your units';
  const others = h('div.stack',
    h('p', `Nothing is public. Only people with this link see ${kind === 'schedule' ? `${which || 'your schedule'}, ${((n) => (n === 1 ? 'one class' : `${n} classes`))(totals(list).count)}` : `your plan: courses, the professors you hope for, ${obj.room?.length ? `“${ROOM}”, ` : ''}${mine} and the degree checklist`}. It is a copy, so what you change later does not show. ${kind === 'schedule' && which ? 'Your notes and other schedules are' : 'Your notes are'} left out.`),
    h('label.share-by', h('span', 'Your name (optional) ', h('span.muted.small', 'Kept only in the link')), name),
    box, h('p', h('button.btn.link.share-print', { type: 'button', onClick: () => printPage(close) }, 'Print or save as PDF')));
  const own = h('div', { hidden: true }), tabs = [['Someone else', others], ['My other device', own]].map(([text, part], i) => h('button', { type: 'button', 'aria-pressed': String(!i), onClick: async (e) => {
    tabs.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); others.hidden = part !== others; own.hidden = part !== own; if (part === own && !own.firstChild) own.append(await moveBox());
  } }, text));
  const close = dialog(kind === 'schedule' ? `Share ${which || `your ${termLabel(term)} schedule`}` : 'Share your plan', h('div.share-body.stack', h('div.share-for', { role: 'group', 'aria-label': 'Who is it for?' }, h('span', 'Who is it for?'), h('div.seg', tabs)), others, own));
}
export const shareButton = ({ D, store, kind, term }) => h('button.btn.share-open', { type: 'button', onClick: () => openShare({ D, store, kind, term: term ?? D.next }) }, icon('share'), kind === 'plan' ? 'Share plan' : 'Share');
