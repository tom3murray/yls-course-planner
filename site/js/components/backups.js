// "Backups": one answer for each class the student has no seat in yet: if you do not get it, take this one, and the rest of the week stays.
// Which classes fit is decided in lib/results.js, the same as under Bidding. What is kept here stands beside the class on the Schedule page, and is offered there once the class is marked "Not in".
import { h, icon, dialog, mountIn, announce } from '../lib/dom.js';
import { andList, meets, units, termLabel, yaleDay } from '../lib/format.js';
import { loadAll, loadDesc } from '../lib/data.js';
import { loadSizes, lastSize, sizeWords, roomWords } from '../lib/sizes.js';
import { makeSearch } from '../lib/search.js';
import { interests } from '../lib/interests.js';
import { wholeOf } from '../lib/filters.js';
import { phaseFor } from '../lib/bids.js';
import { wayOf } from '../lib/catches.js';
import { askFor, answers, sectionsOut, whyNone, keepBackup, lapsed, whyLapsed, chance, instead } from '../lib/results.js';
import { clashesWith, examIssues } from '../lib/schedule.js';
import { openOffering, asLines, examLine } from './offer.js';
import { reqsView, reopened } from './reqs.js';
import { explain } from './term.js';

let styles; const styled = () => (styles ??= new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../../css/views/backups.css', import.meta.url); l.onload = l.onerror = ok; document.head.append(l); }));
const both = (x) => [x.o, ...x.also], MORE = 4;

export async function openBackups({ D, store, term }) {
  await Promise.all([styled(), loadAll(), loadDesc(term).catch(() => {}), loadSizes()]);
  const search = makeSearch(D), read = interests({ D, S: search, onRead: () => box.isConnected && paint() }), look = { D, store, look: true }, name = (o) => wholeOf(o, D).title;
  const box = h('div.bk'), open = new Set(), late = ['results', 'adddrop'].includes(phaseFor(term, yaleDay()).id); // open: the classes whose other choices show
  const mark = (o) => store.get().bids[term]?.status?.[o.crn], mine = () => asLines(store.picksOf(term).map((c) => D.offering.get(`${term}-${c}`)).filter(Boolean), D);
  const order = mine().filter((o) => mark(o) !== 'in').sort((a, b) => chance(b, D, store.get()) - chance(a, D, store.get())).map((o) => o.crn); // no row moves while the window is open
  function choose(o, x) {
    store.update('schedule', (s) => keepBackup(s, o, x.mine ? null : x.o)); open.delete(o.crn); paint(); box.querySelector(`[data-f="k${o.crn}"]`)?.focus();
    announce(x.mine ? `No backup kept for ${name(o)}.` : `${name(x.o)} is your backup for ${name(o)}.`);
  }
  function choice(o, x, others, first) { // one class that could take its place: who, when, how it is finished, and what would differ
    const state = store.get(), { state: then, says } = instead(o, both(x), { D, state }), last = lastSize(x.o, D), way = wayOf(x.o, { D, state }), lost = (state.profile.start ? reopened(reqsView(state, D).items, reqsView(then, D).items) : '').replace(/^(.+) now counts for (.+), so (.+) are open again\./, 'With this one, $1 would count for $2, and $3 would be open again.').replace(/^(.+) now counts for (.+), so (.+) needs another course\./, 'With this one, $1 would count for $2, and $3 would need another course.');
    const meet = others.find((y) => y.x.o.g === x.o.g), hit = others.find((y) => y !== meet && both(y.x).some((a) => both(x).some((b) => clashesWith(a, [b]).length || examIssues([a, b]).some((e) => e.k === 'overlap')))); // with what is kept for another class
    const notes = [way && way.text, lost, x.against.length && `Not what you asked for in the builder: ${andList(x.against)}`, meet ? `Also your backup for ${name(meet.o)}` : hit && `Clashes with ${name(hit.x.o)}, your backup for ${name(hit.o)}`].filter(Boolean);
    return h(first ? 'div.bk-take' : 'li.bk-take', h('div', h('p', h('button.offer-title', { type: 'button', 'data-f': `t${o.crn}/${x.o.crn}`, onClick: () => openOffering(x.o, look) }, name(x.o)), ' ', h('span', andList(x.o.prof) || 'Professor not posted')),
      h('p.muted', [meets(both(x).flatMap((y) => y.m)) || 'No set time', units(wholeOf(x.o, D)), examLine(x.o), last && sizeWords({ ...last, was: '', newer: null })].filter(Boolean).join('. ')),
      h('p.bk-differs', explain([notes.some((t) => /No longer met|more needed/.test(t)) ? x.why?.replace(/^(Meets (the same requirement|one of the same requirements)|Also experiential units)(, |$)/, '').replace(/^./, (c) => c.toUpperCase()) : x.why, ...says].filter(Boolean).map((t) => `${t}.`).join(' '))), notes.length > 0 && h('p.bk-note', icon('warn'), h('span', `${notes.map((t) => t.replace(/\.$/, '')).join('. ')}.`))),
      h('button.btn.bk-keep', { type: 'button', 'data-f': first ? 'k' + o.crn : `k${o.crn}/${x.o.crn}`, 'aria-pressed': String(!!x.mine), 'aria-label': `${x.mine ? 'Your backup' : 'Keep as backup'}: ${name(x.o)}, if you do not get ${name(o)}`, onClick: () => choose(o, x) }, x.mine ? [icon('check'), 'Your backup'] : 'Keep as backup'));
  }
  function paint() {
    const at = box.contains(document.activeElement) && document.activeElement.dataset.f, state = store.get(), l = mine(), sure = l.filter((o) => mark(o) === 'in');
    const asks = order.map((c) => l.find((o) => o.crn === c)).filter(Boolean).map((o) => askFor(o, { D, state, read, search })), all = asks.length > 0 && answers(asks[0]), rows = asks.map((ask) => ({ o: ask.target, ask, all: all.get(ask.target.crn).slice(0, 1 + MORE) })), kept = rows.filter((r) => r.all[0]?.mine).map((r) => ({ o: r.o, x: r.all[0] }));
    const none = (rows[0]?.ask.topics ?? []).filter((t) => !t.wait && !rows.some((r) => r.all.some((x) => x.liked === t.word || t.crns.includes(x.o.crn)))); // what was typed in the builder
    mountIn(box, h('p', sure.length > 0 && `You are in ${andList(sure.map(name))}. `, 'Each choice fits beside the rest of your week', late ? '. If a class is full, mark it “Not in” on your schedule, and your backup is one press away.' : ', which stays as it is.', none.length > 0 && ` None of them matches ${none.map((t) => `“${t.word}”`).join(' or ')}.`),
      h('ol.bk-list', { role: 'list' }, rows.map(({ o, ask, all }) => { const others = kept.filter((y) => y.o !== o), gone = lapsed(o, state, D), [first, ...rest] = all;
        return h('li', h('h3', `If you do not get ${name(o)}`, mark(o) === 'wait' && h('span.muted', ' Waitlisted')), roomWords(o, D) && h('p.muted', `${roomWords(o, D)}.`), gone && !first?.mine && h('p.bk-note', icon('warn'), h('span', `${name(gone)}, your backup, ${whyLapsed(o, state, D)}.`)), sectionsOut(ask).map((t) => h('p.muted', `${t}.`)),
          !first ? h('p', whyNone(ask)) : choice(o, first, others, true),
          rest.length > 0 && h('details', { open: open.has(o.crn), onToggle: (e) => { e.currentTarget.open ? open.add(o.crn) : open.delete(o.crn); } }, h('summary', { 'data-f': 's' + o.crn }, `${rest.length} other ${rest.length === 1 ? 'choice' : 'choices'}`, h('span.sr-only', ` if you do not get ${name(o)}`)), h('ul', { role: 'list' }, rest.map((x) => choice(o, x, others)))));
      })));
    if (at) box.querySelector(`[data-f="${at}"]`)?.focus({ preventScroll: true });
  }
  paint(); dialog(`Backups for ${termLabel(term)}`, box, { wide: true });
}
