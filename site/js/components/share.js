import { h, dialog, toast, icon } from '../lib/dom.js';
import { termLabel, date } from '../lib/format.js';
import { encodeShare } from '../lib/share.js';
import { makeICS, TERM_DATES, isoDate } from '../lib/ics.js';
import { ROOM, roomOf } from '../lib/planops.js';
import { picksOf, schedOf, schedLabel, shownScheds, update } from '../lib/store.js';

export const siteBase = () => location.origin + location.pathname;
export function saveFile(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export async function copyText(text, input) {
  try { await navigator.clipboard.writeText(text); toast('Link copied'); }
  catch { input?.select(); toast('Select the link and copy it with your keyboard or the share menu.'); }
}
// Link field with Copy and, where the device has one, the system share sheet.
export function linkBox(url, title) {
  const input = h('input.input', { type: 'text', readonly: true, value: url, 'aria-label': title, onFocus: (e) => e.target.select() });
  const sys = navigator.share && matchMedia('(pointer:coarse)').matches; // on a phone the system's own sheet comes first
  return h('div.share-link', h('div.row', sys && h('button.btn.primary', { type: 'button', onClick: () => navigator.share({ title, url }).catch(() => {}) }, icon('share'), 'Share'),
    h('button.btn' + (sys ? '' : '.primary'), { type: 'button', onClick: () => copyText(url, input) }, 'Copy link'),
    navigator.share && !sys && h('button.btn', { type: 'button', onClick: () => navigator.share({ title, url }).catch(() => {}) }, 'Share')), input);
}

function calendarBox(term, list, store) {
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
    const text = makeICS(list, term, dates);
    if (!text) { msg.textContent = 'Those dates do not look like one term. Check them and try again.'; return; }
    saveFile(`yls-${termLabel(term).toLowerCase().replace(' ', '-')}.ics`, 'text/calendar', text);
    msg.textContent = 'Downloaded. Open the file to add your classes to Apple Calendar or Outlook. In Google Calendar on a computer, go to Settings, then Import.';
  };
  return h('section.share-cal',
    known ? h('p.small.muted', `Classes run ${date(known.start)} to ${date(known.end)}, with breaks left out. Exams are included when their dates are posted. `, h('a', { href: known.source, target: '_blank', rel: 'noopener' }, 'Official YLS calendar'))
      : h('div', h('p.small', `The planner has no official dates for ${termLabel(term)} yet. Enter them yourself. Holidays and recess will not be left out.`),
        h('div.share-dates', h('label', 'First day of classes', start), h('label', 'Last day of classes', end))),
    h('button.btn.primary', { type: 'button', onClick: go }, 'Download calendar file'), msg);
}
export const openCalendar = ({ store, term, list }) => dialog('Add to calendar', calendarBox(term, list, store));

export async function openShare({ D, store, kind, term }) {
  const s = store.get();
  let obj, list = [], which = '';
  if (kind === 'schedule') {
    list = picksOf(term, undefined, s).map((c) => D.offering.get(term + '-' + c)).filter(Boolean);
    if (!list.length) return toast('Add a class to this schedule first, then share it.');
    const x = schedOf(term, s); if (shownScheds(term, s).length > 1) which = schedLabel(term, undefined, s);
    obj = { kind, term, crns: list.map((o) => o.crn), name: x.list[x.active]?.name ?? '' };
  } else {
    const room = roomOf(s, D); if (!room.length && !Object.values(s.plan).some((l) => l.length)) return toast('Add a class to your plan first, then share it.');
    const alt = s.plans?.list?.length > 1 ? s.plans.list[s.plans.active]?.name : '';
    obj = { kind: 'plan', start: s.profile.start, grad: s.profile.grad, plan: s.plan, name: alt, profile: s.profile, room };
  }
  const url = siteBase() + '#/s/' + await encodeShare(obj);
  const title = kind === 'schedule' ? `My ${termLabel(term)} schedule` : 'My law school course plan';
  dialog(kind === 'schedule' ? `Share ${which || `your ${termLabel(term)} schedule`}` : 'Share your plan', h('div.share-body.stack',
    h('p', kind === 'schedule' ? `Anyone with this link sees the ${list.length === 1 ? 'class' : list.length + ' classes'} on ${which || 'your schedule'} as it is now. They cannot change it.${which ? ' Your other schedules' : ' Your notes'} are not included.`
      : `Anyone with this link, such as your adviser, sees this plan as it is now: your courses, the professors you hope for, ${obj.room?.length ? `your list “${ROOM}”, ` : ''}your units toward 83${s.profile.transfer ? ' with your transfer units' : s.profile.credit?.units ? ' with the units you finished earlier' : ''}, and the degree checklist. They cannot change it, and your notes are not included.`),
    linkBox(url, title)));
}
export const shareButton = ({ D, store, kind, term }) => h('button.btn.share-open', { type: 'button', onClick: () => openShare({ D, store, kind, term: term ?? D.next }) }, icon('share'), kind === 'plan' ? 'Share plan' : 'Share');
