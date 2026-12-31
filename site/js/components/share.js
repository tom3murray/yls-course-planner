import { h, dialog, toast, icon } from '../lib/dom.js';
import { termLabel, date } from '../lib/format.js';
import { encodeShare } from '../lib/share.js';
import { makeICS, TERM_DATES, isoDate } from '../lib/ics.js';
import { picksOf, schedOf, update } from '../lib/store.js';
import { week } from './week.js';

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
  return h('div.share-link', input, h('div.row',
    h('button.btn.primary', { type: 'button', onClick: () => copyText(url, input) }, icon('link'), 'Copy link'),
    navigator.share && h('button.btn', { type: 'button', onClick: () => navigator.share({ title, url }).catch(() => {}) }, icon('share'), 'Share')));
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
    msg.textContent = 'Calendar file downloaded. Open it to add the classes to your calendar.';
  };
  return h('section.share-cal', h('h3', 'Add to calendar'),
    known ? h('p.small.muted', `Classes run ${date(known.start)} to ${date(known.end)}, with breaks left out. `, h('a', { href: known.source, target: '_blank', rel: 'noopener' }, 'Official YLS calendar'))
      : h('div', h('p.small', `The planner has no official dates for ${termLabel(term)} yet. Enter them yourself. Holidays and recess will not be left out.`),
        h('div.share-dates', h('label', 'First day of classes', start), h('label', 'Last day of classes', end))),
    h('button.btn', { type: 'button', onClick: go }, 'Download calendar file'), msg);
}
// Prints only the schedule, whatever page the button was on.
function printSchedule(term, name, list) {
  const sheet = h('div.share-print', h('h1', `${termLabel(term)} schedule ${name}`.trim()), week({ offerings: list }).el,
    h('table', h('thead', h('tr', h('th', 'Class'), h('th', 'Professor'), h('th', 'CRN'), h('th', 'Units'))),
      h('tbody', list.map((o) => h('tr', h('td', o.title), h('td', o.prof.join(', ')), h('td', o.crn), h('td', String(o.u)))))));
  const done = () => { sheet.remove(); document.body.classList.remove('share-printing'); };
  document.body.append(sheet); document.body.classList.add('share-printing');
  addEventListener('afterprint', done, { once: true });
  window.print();
}

async function openShare({ D, store, kind, term }) {
  const s = store.get();
  let obj, list = [];
  if (kind === 'schedule') {
    list = picksOf(term, undefined, s).map((c) => D.offering.get(term + '-' + c)).filter(Boolean);
    if (!list.length) return toast('Add a class to this schedule first, then share it.');
    const x = schedOf(term, s);
    obj = { kind, term, crns: list.map((o) => o.crn), name: x.list[x.active]?.name ?? '' };
  } else {
    if (!Object.values(s.plan).some((l) => l.length)) return toast('Add a class to your plan first, then share it.');
    obj = { kind: 'plan', start: s.profile.start, grad: s.profile.grad, plan: s.plan };
  }
  const url = siteBase() + '#/s/' + await encodeShare(obj);
  const title = kind === 'schedule' ? `My ${termLabel(term)} schedule` : 'My law school course plan';
  dialog(kind === 'schedule' ? 'Share this schedule' : 'Share your plan', (close) => h('div.share-body.stack',
    linkBox(url, title),
    h('p.small', h('strong', 'Included: '), kind === 'schedule' ? `the ${list.length} classes in this schedule, the term and the schedule name.` : 'the classes in your plan by term, any items you typed in yourself, and your start and graduation terms.'),
    h('p.small', h('strong', 'Never included: '), 'your notes, bids, interest ratings or course evaluations.'),
    h('p.small.muted', 'Anyone with the link can see what is in it. The link is a snapshot and does not change when you edit.'),
    kind === 'schedule' && calendarBox(term, list, store),
    kind === 'schedule' && h('button.btn', { type: 'button', onClick: () => { close(); printSchedule(term, obj.name, list); } }, 'Print schedule')));
}
export const shareButton = ({ D, store, kind, term }) => h('button.btn.share-open', { type: 'button', onClick: () => openShare({ D, store, kind, term: term ?? D.next }) }, icon('share'), kind === 'plan' ? 'Share plan' : 'Share');
