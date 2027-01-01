// Read-only view of a classmate's schedule or plan, from a link: #/s/<payload>
import { h, icon, mountIn, toast, dialog } from '../lib/dom.js';
import { termLabel, seasonOf, timeRange, DAYS_LONG, meets } from '../lib/format.js';
import * as P from '../lib/planops.js';
import { loadSizes, sizesLoaded, sizeOf } from '../lib/sizes.js';
import { sizeWith } from '../lib/usual.js';
import { sayEnrolled, whoLine } from '../components/addplan.js';
import { ONE_OF } from '../lib/requirements.js';
import { edit } from '../lib/nextterm.js';
import { decodeShare } from '../lib/share.js';
import { loadOld } from '../lib/old.js';
import { blank } from '../lib/store.js';
import { reqsPanel, reqsView, courseList, nameOf } from '../components/reqs.js';
import { totals, conflicts } from '../lib/schedule.js';
import { week, tones } from '../components/week.js';
import { openOffering, classTable, byExam } from '../components/offer.js';

// Weekday gaps of an hour or more, 8:30 AM to 6:30 PM, when neither list has class.
function freeTime(list) {
  return [1, 2, 3, 4, 5].map((d) => {
    const busy = list.flatMap((o) => o.m.filter((m) => m[0] === d)).sort((a, b) => a[1] - b[1]);
    const gaps = []; let at = 510;
    for (const [, a, b] of busy) { if (a - at >= 60) gaps.push([at, Math.min(a, 1110)]); at = Math.max(at, b); }
    if (1110 - at >= 60) gaps.push([at, 1110]);
    return [d, gaps.filter(([a, b]) => b - a >= 60)];
  });
}
// Someone who has never used the site: say what this is before anything else.
const isNew = (store) => { const s = store.get(); return !s.profile.start && !Object.values(s.plan).some((l) => l.length) && !Object.values(s.sched).some((x) => x.list.some((l) => l.picks.length)); };
const SITE = 'YLS Course Planner is a free, unofficial site, run by students, for planning Yale Law School classes.';
const whose = (n) => `${n}’s`;
const unitText = (t) => (t.lo === t.hi ? String(t.lo) : `${t.lo} to ${t.hi}`);

export async function mount(el, { D, store, params }) {
  const data = await decodeShare(params[0]);
  if (!data || data.kind === 'backup') {
    mountIn(el, h('div.page.shared', h('h1', 'This link could not be opened'), h('p', 'It may have been cut off when it was copied. Ask your classmate to send it again, or plan your own schedule.'), h('a.btn.primary', { href: '#/' }, 'Open my schedule')));
    return;
  }
  if (data.plan) await loadOld(D, Object.values(data.plan).flat().map((e) => !e.custom && e.g));
  return data.kind === 'schedule' ? schedule(el, { D, store, data }) : plan(el, { D, store, data });
}

function schedule(el, { D, store, data }) {
  const { term, crns } = data, L = termLabel(term), over = term < D.next; // a finished term is a record of what the student took, so nothing is copied into it
  const list = crns.map((c) => D.offering.get(term + '-' + c)).filter(Boolean);
  const gone = crns.length - list.length;
  if (!list.length) { mountIn(el, h('div.page.shared', h('h1', 'These classes are not in the catalog'), h('p', `The link lists classes for ${L} that the planner does not have. They may have been cancelled.`), h('a.btn', { href: '#/' }, 'Open my schedule'))); return; }
  const t = totals(list), clashes = conflicts(list), wide = matchMedia('(min-width:1000px)');
  const wk = week({ offerings: list, onPick: (o) => openOffering(o, { D, store }) });
  const fit = () => wk.set({ fill: wide.matches ? innerHeight - wk.el.getBoundingClientRect().top - scrollY - 150 : 0 });
  const table = h('div'), drawTable = () => mountIn(table, classTable(byExam(list), { D, store, tones: tones(list), label: 'Classes' }));
  const head = h('div.next-acts');
  const same = () => { const l = store.schedOf(term).list, key = (c) => [...c].sort().join(); return l.findIndex((x) => key(x.picks) === key(list.map((o) => o.crn))); };
  function drawActs() { // once it is among the student's own schedules, the way there takes the place of the copy
    const own = store.picksOf(term).length > 0, at = same(), had = head.contains(document.activeElement);
    mountIn(head, over ? h('a.btn', { href: '#/' }, 'Open my schedule') : at >= 0 ? h('a.btn.primary', { href: '#/', onClick: () => { if (store.schedOf(term).active !== at) store.update('schedule', (s) => { if (s.sched[term]) s.sched[term].active = at; }); } }, 'Open my schedule')
      : [own ? h('button.btn', { type: 'button', onClick: compare }, 'Compare') : h('a.btn', { href: '#/' }, 'Start my own'), h('button.btn.primary', { type: 'button', onClick: choose }, own && store.schedOf(term).list.some((x) => !x.picks.length) ? 'Copy as a new schedule' : 'Copy to my schedule')]);
    if (had) head.querySelector('.primary')?.focus();
  }
  function compare() {
    const x = store.schedOf(term), cur = x.list[x.active], mine = cur.picks.map((c) => D.offering.get(term + '-' + c)).filter(Boolean);
    const theirs = new Map(list.map((o) => [o.g, o])), both = mine.filter((o) => theirs.has(o.g));
    dialog('Compare with my schedule', h('div.stack',
      h('h3', 'Classes you share'),
      both.length ? h('ul.exams', both.map((o) => h('li', h('span', o.title), h('span.muted', theirs.get(o.g).id === o.id ? 'Same section' : 'Different sections')))) : h('p.muted', 'None.'),
      h('h3', 'When you are both free'),
      h('dl.shared-free', freeTime([...list, ...mine]).flatMap(([d, gaps]) => [h('dt', DAYS_LONG[d]), h('dd', gaps.length ? gaps.map(([a, b]) => timeRange(a, b)).join(', ') : 'No shared time')])),
      h('p.muted.small', 'Between 8:30 AM and 6:30 PM, an hour or more.')));
  }
  function copy(i) {
    const undo = store.update('schedule', (s) => { const x = (s.sched[term] ??= store.schedOf(term, s)); x.list[i].picks = list.map((o) => o.crn); x.active = i; });
    const kept = store.schedOf(term).list.some((x, k) => k !== i && x.picks.length);
    toast(kept ? `Copied to ${store.schedLabel(term, i)}. Your other classes are as you left them.` : 'Copied. You can now change it as you like.', { label: 'Undo', onClick: undo });
  }
  function choose() { // an empty schedule is used without asking
    const l = store.schedOf(term).list, i = l.findIndex((x) => !x.picks.length); if (i >= 0) return copy(i);
    dialog('Which schedule should it replace?', (close) => h('div.stack', h('p', 'All your schedules have classes. The one you choose is replaced, and you can undo that.'), l.map((x, k) => h('button.btn', { type: 'button', onClick: () => { close(); copy(k); } }, `${store.schedLabel(term, k)}, ${x.picks.length} ${x.picks.length === 1 ? 'class' : 'classes'}`))));
  }
  mountIn(el, h('div.page.shared.next',
    h('header.next-head', h('div.next-title', h('h1', `${data.by ? whose(data.by) : 'A classmate’s'} ${L} schedule`), h('p.next-sum', h('strong', `${unitText(t)} ${t.hi === 1 ? 'unit' : 'units'}`), ` in ${list.length} ${list.length === 1 ? 'class' : 'classes'}`)),
      head),
    isNew(store) && h('p.shared-what', `${SITE}${over ? '' : ' You can change a copy as you like. Theirs will not change.'}`),
    over && h('p.muted', { style: { marginBottom: '16px' } }, `${L} is over, so this schedule can be read but not copied.`),
    (gone > 0 || clashes.length > 0) && h('ul.next-issues', gone > 0 && h('li', icon('warn'), h('p', `${gone} ${gone === 1 ? 'class in this link is' : 'classes in this link are'} no longer in the catalog.`)), clashes.map(([a, b]) => h('li', icon('warn'), h('p', `${a.title} and ${b.title} meet at the same time.`)))),
    wk.el, h('section.next-mine', h('h2', 'Classes'), table)));
  drawTable(); drawActs(); const off = store.subscribe(drawActs);
  fit(); addEventListener('resize', fit); addEventListener('sizes-changed', drawTable); document.fonts?.ready.then(() => el.isConnected && fit());
  return { unmount() { off(); removeEventListener('resize', fit); removeEventListener('sizes-changed', drawTable); } };
}

function plan(el, { D, store, data }) {
  const terms = Object.keys(data.plan).sort(), next = D.next, open = terms.filter((t) => t >= next); // their finished terms are their record, never the student's
  const words = (e, t) => { const o = P.offeringOf(e, t, D); return [P.rangeText(P.unitsOf(e, t, D).v, P.unitsOf(e, t, D).max), o ? o.prof.join(', ') + sized(o, t) : e.g ? '' : P.KINDS[e.kind], o && t === next && meets(o.m), !o?.prof.length && hope(e) || likely(e, t)].filter(Boolean).join(' · '); };
  const sized = (o, t) => { const n = t < next ? sizeOf(o, D)?.n : 0, s = t < next ? n ? `${n} enrolled` : '' : o.prof.length ? sizeWith(D.group.get(o.g), o.prof, D) : ''; return s && `, ${s}`; }; // a finished class: how many it had. Next semester's: how many this professor usually has
  const hope = (e) => { const g = e.prof && D.group.get(e.g), n = g ? sizeWith(g, [e.prof], D).replace(/ enrolled.*/, '') : ''; return P.hopeText(e) + (n && `, ${n}`); };
  const likely = (e, t) => { const g = D.group.get(e.g); return !g ? '' : t === 'room' ? whoLine(g, e.season, D).map(sayEnrolled).join(' ') : t > next ? whoLine(g, seasonOf(t), D, t).map(sayEnrolled).join(' ') : ''; }; // who, and how many enroll, as on the cards of My plan
  const clash = (e, t) => (!e.g || (t === data.start && !data.profile?.transfer) ? null : P.conflict(e.g, t === 'room' ? e.season : t, e.prof, D) ?? P.rareIn(e.g, t, D)); // as on the cards of My plan
  const flag = (e, t) => { const c = clash(e, t); return c && h('div.plan-clash', icon('warn'), h('span', h('span.sr-only', 'Check the semester: '), c.short)); };
  const later = [], line = (e, t, more) => { const el = h('div.small.muted'), fill = () => mountIn(el, words(e, t), more); fill(); later.push(fill); return el; };
  if (!sizesLoaded()) loadSizes().then((ok) => { if (ok) for (const f of later) f(); }).catch(() => {});
  // The same checklist the student sees, worked out from what the link holds. Read only.
  const theirs = blank(); Object.assign(theirs.profile, { start: data.start, grad: data.grad }, data.profile); theirs.plan = data.plan;
  const see = (id) => { const v = reqsView(theirs, D), i = [...v.rows, ...v.totals, ...v.settled].find((x) => x.id === id); dialog(nameOf(i), h('div.stack', h('p', i.text), courseList(i)), { wide: i.courses?.length > 0 }); [...document.querySelectorAll('dialog')].at(-1).classList.add('plan-dlg'); };
  const panel = data.start && reqsPanel({ D, store: { get: () => theirs }, onOpen: see, all: true, reader: true }).el;
  const room = (data.room ?? []).filter((e) => !e.g || D.group.has(e.g)).map((e) => ({ ...e, season: e.season ?? (e.g ? P.seasonFor(e.g, D) : 'either') })); // a link from before the groups names no semester
  const canCopy = open.length > 0 || room.length > 0;
  const has = (l, e) => l.some((m) => (e.g ? m.g === e.g : m.custom === e.custom));
  // Their list "Want to take" goes to the end of the student's own groups, without what already has a place there. Returns how many joined it.
  const copyRoom = (s) => { let n = 0; if (room.length) P.editRoom(s, D, (l) => { const at = P.whereIn(s, D); for (const e of room) if (!has(l, e) && !(e.g && at(e.g))) { l.push({ ...e }); n++; } }); return n; };
  const listed = (n) => (n ? ` ${n} ${n === 1 ? 'course' : 'courses'} joined your list “${P.ROOM}”.` : '');
  const own = () => Object.values(store.get().plan).some((l) => l.length) || store.picksOf(next).length > 0;
  const fresh = isNew(store), view = h('a.btn', { href: '#/plan' }, fresh && canCopy ? 'Start my own' : 'Open my plan'), show = () => { view.textContent = 'Open my plan'; view.focus(); };
  const intoMine = () => {
    let added = 0, listed_ = 0;
    const undo = store.update('plan', (s) => {
      for (const t of open) edit(s, t, D, (mine) => { for (const e of data.plan[t]) if (!has(mine, e)) { mine.push({ ...e }); added++; } });
      listed_ = copyRoom(s);
    });
    toast(added || listed_ ? `${added ? `Added ${added} ${added === 1 ? 'course' : 'courses'} to your plan.` : ''}${listed(listed_)}`.trim() : 'Your plan already has all of these.', added || listed_ ? { label: 'Undo', onClick: undo } : undefined); show();
  };
  // A separate plan gets their later terms. Finished terms and next semester belong to the student and are the same in every plan.
  const intoNew = () => {
    const before = store.plansOf().list.length, undo = store.addPlan(data.name || (data.by ? `${whose(data.by)} plan` : 'Shared plan'), true);
    if (store.plansOf().list.length === before) return toast('You already have the most plans we can keep. Delete one first.');
    const name = store.plansOf().list.at(-1).name, crns = (data.plan[next] ?? []).map((e) => P.offeringOf(e, next, D)?.crn).filter(Boolean), slot = store.schedOf(next).list.findIndex((x, i, l) => !x.picks.length && i !== store.schedOf(next).active);
    let n = 0; const undo2 = store.update('plan', (s) => {
      for (const t of Object.keys(s.plan)) if (t > next) delete s.plan[t];
      for (const t of terms) if (t > next) s.plan[t] = structuredClone(data.plan[t]);
      if (crns.length && slot >= 0) (s.sched[next] ??= store.schedOf(next, s)).list[slot].picks = crns;
      n = copyRoom(s);
    });
    toast(`Saved their later terms as ${name}.${crns.length && slot >= 0 ? ` Their ${termLabel(next)} courses are in ${store.schedLabel(next, slot)}.` : ''}${listed(n)}`, { label: 'Undo', onClick: () => { undo2(); undo(); } }); show();
  };
  const every = data.start ? [...new Set([...P.termCodes(theirs, D), ...terms])].filter((t) => !P.isAway(theirs, t) || data.plan[t]?.length).sort() : terms; // a term with nothing in it is said to be empty, never left out
  const mine = open.length > 0 && own() && store.get().profile.start;
  mountIn(el, h('div.page.shared',
    h('h1', data.by ? `${whose(data.by)} law school plan` : 'Shared law school plan'),
    h('p', data.name && `“${data.name}”. `, data.start && `${termLabel(data.start)} to ${termLabel(data.grad ?? terms.at(
-1) ?? data.start)}. `, data.profile?.transfer && 'Transfer student. ', data.profile?.joint && 'Joint degree. ', 'A copy to read, as it was when it was shared.'),
    fresh && h('p.shared-what', SITE + (canCopy ? ' You can change a copy as you like. Theirs will not change.' : '')),
    h('div.row.shared-actions', mine && h('button.btn', { type: 'button', onClick: intoNew }, 'Copy into a new plan'), canCopy && h('button.btn', { type: 'button', onClick: intoMine }, 'Copy into my plan'), view),
    (mine || terms[0] < next) && h('p.small.muted', mine && 'A new plan leaves yours as it is. Copying into your plan adds the courses you do not have yet, and removes nothing. ', mine && room.length > 0 && `Either way, their list “${P.ROOM}” is added to the end of yours. `, terms[0] < next && (canCopy ? 'Terms that are over are not copied.' : 'These terms are over, so this plan can be read but not copied.')),
    h('div.shared-plan', h('div.shared-terms', every.map((t) => { const l = data.plan[t] ?? [];
      if (!l.length) return h('section.panel.is-none', h('header', h('h2', termLabel(t)), h('span.small.muted', t < next ? 'Not entered' : 'Nothing planned yet')));
      return h('section.panel', h('header', h('h2', termLabel(t)), h('span.small', t === data.start && !data.profile?.transfer && P.asksEither(t, l) ? 'One class to confirm' : P.rangeText(P.totalUnits(l, t, D), P.maxUnits(l, t, D)))),
        h('ul', l.map((e) => h('li', h('strong', P.titleOf(e, D)), line(e, t, e.tag && ONE_OF[e.tag] && ` · Counts for ${ONE_OF[e.tag]}`), flag(e, t)))));
    }), room.length > 0 && h('section.panel.shared-room', h('header', h('h2', P.ROOM)), h('p.small.muted', 'Who likely teaches it, and how many enroll. First choices on top.'),
      h('div.shared-wants', P.SEASONS.map((k) => [k, room.filter((e) => e.season === k)]).filter(([, l]) => l.length).map(([k, l]) => h('div', h('h3', k === 'either' ? 'Fall or spring' : P.SEASON[k]), h('ol', { role: 'list' }, l.map((e) => h('li', h('strong', P.titleOf(e, D)), line(e, 'room'), flag(e, 'room'))))))))), panel),
    terms.some((t) => !D.term.has(t) && t > next) && h('p.small.muted', 'Later terms are plans, not promises. Their course lists are not out yet.')));
  return { space: 'long' };
}
