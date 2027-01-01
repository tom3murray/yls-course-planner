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
// Link field with Copy and, where the device has one, the system share sheet. link(url) on the node puts another link in it.
export function linkBox(url, title) {
  const input = h('input.input', { type: 'text', readonly: true, value: url, 'aria-label': title, onFocus: (e) => e.target.select() });
  const sys = navigator.share && matchMedia('(pointer:coarse)').matches; // on a phone the system's own sheet comes first
  const box = h('div.share-link', h('div.row', sys && h('button.btn.primary', { type: 'button', onClick: () => navigator.share({ title, url }).catch(() => {}) }, icon('share'), 'Share'),
    h('button.btn' + (sys ? '' : '.primary'), { type: 'button', onClick: () => copyText(url, input) }, 'Copy link'),
    navigator.share && !sys && h('button.btn', { type: 'button', onClick: () => navigator.share({ title, url }).catch(() => {}) }, 'Share')), input);
  box.link = (to) => { url = input.value = to; }; return box;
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
  const title = kind === 'schedule' ? `My ${termLabel(term)} schedule` : 'My law school course plan';
  const make = async (by) => siteBase() + '#/s/' + await encodeShare({ ...obj, by }), box = linkBox(await make(), title);
  let turn = 0; const name = h('input.input', { type: 'text', maxlength: 40, autocomplete: 'given-name', onInput: async () => { const n = ++turn, url = await make(name.value); if (n === turn) box.link(url); } });
  const mine = s.profile.transfer ? 'your units with those you transferred' : s.profile.credit?.units ? 'your units with those you finished earlier' : 'your units';
  const close = dialog(kind === 'schedule' ? `Share ${which || `your ${termLabel(term)} schedule`}` : 'Share your plan', h('div.share-body.stack',
    h('p', `Nothing is public. Only people with this link see ${kind === 'schedule' ? `${which || 'your schedule'}, ${list.length === 1 ? 'one class' : list.length + ' classes'}` : `your plan: courses, the professors you hope for, ${obj.room?.length ? `“${ROOM}”, ` : ''}${mine} and the degree checklist`}. It is a copy, so what you change later does not show. ${kind === 'schedule' && which ? 'Your notes and other schedules are' : 'Your notes are'} left out.`),
    h('label.share-by', h('span', 'Your name (optional) ', h('span.muted.small', 'Kept only in the link')), name),
    box, h('p.small.muted', 'New laptop or phone? ', h('a', { href: '#/data/backup', onClick: () => close() }, 'Move everything to it'))));
}
export const shareButton = ({ D, store, kind, term }) => h('button.btn.share-open', { type: 'button', onClick: () => openShare({ D, store, kind, term: term ?? D.next }) }, icon('share'), kind === 'plan' ? 'Share plan' : 'Share');
