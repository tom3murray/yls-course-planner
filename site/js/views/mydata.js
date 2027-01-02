// #/data: move to another device, then the backup file. #/data/backup opens at the backup part. #/data/<payload> receives a move link.
import { h, mountIn, toast } from '../lib/dom.js';
import { andList, clock, date, dayIn, termLabel } from '../lib/format.js';
import { decodeShare, makeBackup, readBackup } from '../lib/share.js';
import { ROOM, isTucked, courseCount, roomOf, startOf } from '../lib/planops.js';
import { totals } from '../lib/schedule.js';
import { idsOf, lacks, nameAll } from '../lib/lacks.js';
import { inApp, changedAt, dropCopy, lastCopy, markCopy, setChanged, sumOf, today, untouched } from '../lib/copied.js';
import { removeEvals } from '../lib/evals.js';
import { moveBox, saveFile } from '../components/share.js';

const n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
/** What a saved state holds, in words a student can check: "4 classes for Spring 2027, 5 courses taken, 6 planned, 1 note". '' only when there is nothing of theirs in it. */
export function holds(s, D) {
  const over = (t) => t < D.next || !!s.sched[t]?.done, count = (l, t, ask) => l.filter((e) => !e.ask === !ask && !isTucked(e, l, D) && !(e.g && startOf(s, e.g, t, D))).length, sum = (f, ask) => Object.entries(s.plan).reduce((k, [t, l]) => k + (f(t) ? count(l, t, ask) : 0), 0); // a yearlong course is one
  const classes = [...new Set([D.next, ...Object.keys(s.sched)])].filter((t) => !s.sched[t]?.done).sort().map((t) => { // a copy from a newer course list may have a later semester
    const lists = (s.sched[t]?.list ?? []).filter((l) => l.picks.length), crns = [...new Set(lists.flatMap((l) => l.picks))], known = crns.map((c) => D.offering.get(`${t}-${c}`)).filter(Boolean), picks = totals(known).count + crns.length - known.length;
    return picks && `${n(picks, 'class', 'classes')} for ${termLabel(t)}${lists.length > 1 ? ` in ${lists.length} schedules` : ''}`; });
  const taken = sum(over), open = sum(over, true), later = sum((t) => t > D.next && !over(t)), room = courseCount(roomOf(s, D), D), notes = Object.keys(s.notes).length, p = s.profile, some = (o) => Object.keys(o ?? {}).length > 0;
  const main = [...classes, taken && `${n(taken, 'course')} taken`, open && `${n(open, 'course')} not confirmed`, later && `${n(later, 'course')} planned for later`, room && `${n(room, 'course')} on “${ROOM}”`, s.plans?.list.length > 1 && `${s.plans.list.length} plans`, notes && n(notes, 'note')].filter(Boolean);
  const small = () => [s.plan[D.next]?.length && `your plan for ${termLabel(D.next)}`, p.start && 'your class year', some(p.credit) && 'the units you finished earlier', p.away?.length && 'your terms away', Object.values(s.bids).some((b) => some(b.status)) && 'your answers on seats', (some(s.interest) || some(s.prefs.blackletter)) && 'your marks on courses'].filter(Boolean); // said only when there is nothing else
  return (main.length ? main : small()).join(', ');
}
/** Is there anything at all in it, also what this page has no words for? */
const isBlank = (s, store) => JSON.stringify(s) === JSON.stringify(store.migrate({ v: 1 }));
// What was here before something else was loaded: the last two, newest first. They stay in this browser until they are brought back or everything is deleted. safe: what is here now is to the last detail a copy from elsewhere, and the new one has all of it, so it is not kept. Of three, the one that goes is a copy from elsewhere (`copy`), for the student's own work is nowhere else.
const BEFORE = 'yls-planner.before';
const PLACES = [BEFORE, BEFORE + '.old'], texts = () => PLACES.map((k) => { try { return localStorage.getItem(k); } catch { return null; } });
const putTexts = (l) => PLACES.forEach((k, i) => (l[i] == null ? localStorage.removeItem(k) : localStorage.setItem(k, l[i])));
const befores = () => texts().flatMap((text) => { const b = readBackup(text ?? ''); return b?.state ? [{ ...b, text, copy: JSON.parse(text).copy }] : []; });
/** back: the text of the one that is being brought back, which needs no place any more. */
const keepNow = (store, safe, back) => { const was = texts(); try {
  let l = befores().filter((b) => b.text !== back); if (safe && l.length) { putTexts(l.map((b) => b.text)); return true; }
  const now = JSON.stringify({ ...JSON.parse(makeBackup(store.get(), new Date(), changedAt())), ...(untouched() && { copy: 1 }) }); l = [{ text: now }, ...l]; if (l.length > 2) l.splice(l.findIndex((b, i) => i && b.copy) > 0 ? l.findIndex((b, i) => i && b.copy) : 2, 1);
  try { putTexts(l.map((b) => b.text)); } catch { const keep = untouched() ? (l.find((b, i) => i && !b.copy)?.text ?? now) : now; putTexts([null, null]); localStorage.setItem(BEFORE, keep); } return true; } catch { try { putTexts([null, null]); putTexts(was); } catch { /* as it was, as far as there is room */ } return false; } };
/** "January 1, 3:12 PM", on this device's clock. */
const moment = (at) => new Date(at).toLocaleString('en-US', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', ...(Math.abs(Date.now() - at) > 300 * 864e5 && { year: 'numeric' }) }).replace(' at ', ', ');
const few = (l) => andList(l.length > 8 ? [...l.slice(0, 7), `${l.length - 7} more`] : l);
const dayOf = (iso) => (Date.parse(iso) ? date(dayIn(new Date(iso)), { month: 'long', day: 'numeric', year: 'numeric' }) : '');

// In-page confirmation in place of a browser popup. yes: {text, run, calm, second}; calm: nothing is at stake, so it is the main button, unless second: then leaving things as they are is.
function confirmBox(slot, what, yes, no = 'Cancel', after) {
  const back = document.activeElement;
  const done = () => { slot.replaceChildren(); after?.(); const to = back?.isConnected && back !== document.body ? back : document.querySelector('main h1'); if (to.localName === 'h1') to.tabIndex = -1; to.focus({ preventScroll: true }); };
  const main = yes.calm && !yes.second, not = h('button.btn' + (yes.second ? '.primary' : ''), { type: 'button', onClick: done }, no), go = h('button.btn' + (main ? '.primary' : yes.calm ? '' : '.data-danger'), { type: 'button', onClick: () => { if (yes.run() !== false) done(); } }, yes.text);
  document.querySelector('.data-confirm')?.remove(); // one question at a time
  mountIn(slot, h('div.data-confirm' + (yes.calm ? '.is-calm' : ''), { role: 'group', 'aria-label': yes.text, 'aria-describedby': 'confirm-what' }, h('div', { id: 'confirm-what' }, what), h('div.row', yes.second ? [not, go] : [go, not])));
  (main ? go : not).focus({ preventScroll: true });
}
function canSave() { try { localStorage.setItem('yls-planner.probe', 'x'.repeat(2048)); localStorage.removeItem('yls-planner.probe'); return true; } catch { return false; } }
async function wipe(store) {
  try { await removeEvals(); } catch {}
  try { for (const db of (await indexedDB.databases?.()) ?? []) if (/^yls/i.test(db.name)) indexedDB.deleteDatabase(db.name); } catch {}
  store.replaceAll(store.blank()); try { sessionStorage.removeItem('yls-planner.undo'); } catch {}
  try { for (const k of Object.keys(localStorage)) if (/^yls/i.test(k)) localStorage.removeItem(k); localStorage.setItem(store.KEY + '.id', '-'); } catch {} // says that it was meant, to a tab that sleeps
  // A reload drops the in-memory undo history too.
  location.hash = '#/data'; location.reload();
}

export function downloadBackup(store) { saveFile(`yls-planner-backup-${dayIn(new Date())}.json`, 'application/json', makeBackup(store.get(), new Date(), changedAt())); markCopy('file'); toast('Backup made. Check that it is in your downloads.'); }

export async function mount(el, { D, store, params }) {
  const coming = params[0] && params[0] !== 'backup', data = coming ? await decodeShare(params[0]) : null; if (coming && data?.kind !== 'newer') history.replaceState(history.state, '', '#/data'); // the private link does not stay in the address or the history, unless a reload is to open it
  await nameAll(D, [data?.state, store.get(), ...befores().map((b) => b.state)].flatMap((s) => (s ? idsOf(store.migrate(s)) : []))); // a copy may be older than the catalog
  const title = h('h1'), incoming = h('div'), restoreSlot = h('div'), moveSlot = h('div', { role: 'status' }), wipeSlot = h('div'), kept = h('section'), rest = h('div');
  const name = (text) => { title.textContent = text ?? 'New device or backup'; document.title = `${title.textContent} · YLS Course Planner`; for (const x of rest.children) x.hidden = !!text && x !== kept; if (!text) { mountIn(incoming); drawMove(); } }; // text: a link has arrived, and nothing else asks for attention
  const say = (slot, text) => mountIn(slot, h('p.tag.warn.data-wrap', { role: 'alert' }, text));

  const ready = (raw) => today(store.migrate(raw), D), newer = (what) => `${what} was made with a newer version of this site. Nothing has changed here. Reload this page, then try again.`;
  function drawKept() {
    const l = befores().map((b) => ({ ...b, old: ready(b.state) })).map((b) => ({ ...b, has: holds(b.old, D) })).filter((b) => b.has);
    mountIn(kept, l.length > 0 && [h('h2', 'What was here before'), l.map((b, i) => [h('p', i > 0 && { style: { marginTop: 'var(--s4)' } }, `Kept on this device since ${(l.length > 1 ? moment(Date.parse(b.saved)) : dayOf(b.saved)) || 'you loaded something else'}: ${b.has}.${i ? '' : ` Bringing ${l.length > 1 ? 'one' : 'it'} back puts it in place of what is here now, which is then kept the same way.`}`),
      h('button.btn', { type: 'button', ...(l.length > 1 && { 'aria-label': `Bring it back, kept since ${moment(Date.parse(b.saved))}` }), onClick: () => { load(b.old, 'This is what was here before.', b.at, { back: b.text }); name(); title.tabIndex = -1; title.focus({ preventScroll: true }); } }, 'Bring it back')])]);
  }
  function load(state, said, at, { back, safe } = {}) { // at: when it was last changed. back: it was here before, so it is no copy from elsewhere. safe: see keepNow. false when it could not keep what is here, and then nothing changes
    if (store.get().v > 1) { toast(newer('What is saved on this device')); return false; }
    const had = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, was = texts(), mine = holds(store.get(), D);
    if ((mine || Object.keys(store.get().bids).length) && !keepNow(store, safe, back)) { toast('This browser has no room to keep what is here now. Download a backup first.'); return false; }
    const copies = had('yls-planner.copied'), then = changedAt(), undo = store.replaceAll(state); setChanged(at); back ? dropCopy('got') : markCopy('got'); drawKept(); drawMove(); mountIn(restoreSlot);
    toast(said, { label: 'Undo', onClick: () => { undo(); setChanged(then); try { copies === null ? localStorage.removeItem('yls-planner.copied') : localStorage.setItem('yls-planner.copied', copies); } catch {} name(); try { putTexts(was); } catch {} drawKept(); } });
  }
  // The same question for a link and for a file: which copy is newer, and what only one of them has. The main button is the one that costs nothing.
  function offer(slot, { state: raw, at, saved }, from, after, loaded) {
    const state = ready(raw), now = store.get(), has = holds(state, D) || (!isBlank(state, store) && 'your settings'), mine = holds(now, D), it = from.slice(3).replace(/^your/, 'the').replace(/^this/, 'the'); if (!has) { after?.(); return say(slot, `${from} is nothing yet, so there is nothing to load.`); }
    const used = (s) => [s.plans.active, s.sched[D.next]?.active ?? 0].join(); // the same things, but another schedule or version in use, is no copy of this
    if (mine && sumOf(state) === sumOf(now) && used(state) === used(now)) return loaded ? loaded(true) : mountIn(slot, h('p', { role: 'status' }, 'This device already has everything in that backup.'));
    const end = clock() + 864e5, sure = (x) => x > 0 && x < end && end > Date.parse(D.checkedAt); // a time still to come, or a clock behind the course list, is wrong, so it may not say which copy is newer
    const here = changedAt(), gone = mine ? lacks(now, state, D) : [], more = mine ? lacks(state, now, D) : [], by = at ?? Date.parse(saved), last = (x, word = 'Last changed') => (x > 0 && x < Math.max(end, Date.parse(D.checkedAt) + 864e5) ? h('div', `${word} ${moment(x)}.`) : '');
    const older = sure(here) && sure(by) && here > by, newer_ = sure(here) && sure(at) && at > here, still = lastCopy('link', 'got')?.same, safe = !mine || (!older && ((newer_ && still) || (!gone.length && more.length > 0))); // still: nothing was changed here since the last copy, so the newer one goes on from it
    const only = (l, where) => (!gone.length && !more.length ? 'The same courses, but a choice or a name is different.' : l.length ? [h('strong', `Only ${where}: `), `${few(l)}.`] : `Nothing that is missing ${where === 'here' ? `in ${it}` : 'here'}.`);
    confirmBox(slot, [(older || newer_) && mine && h('p.data-newer', h('strong', `${it[0].toUpperCase()}${it.slice(1)} is ${older ? 'older' : 'newer'} than what is on this device.`)),
      h('dl.data-what', h('dt', from), h('dd', last(at) || last(Date.parse(saved), 'Saved'), mine ? only(more, `in ${it}`) : `${has}.`), h('dt', 'On this device now'), h('dd', mine ? [last(here), only(gone, 'here')] : 'Nothing yet.'), mine && [h('dt', 'If you load it'), h('dd', 'It replaces what is here. This page keeps what was here, so you can bring it back.')])],
      { text: mine ? 'Load it, and keep a copy of mine' : 'Load it on this device', calm: true, second: !safe, run: () => { if (load(state, 'Loaded.', at, { safe: untouched() && !gone.length }) === false) return false; if (loaded) { loaded(); slot.querySelector('a').focus({ preventScroll: true }); return false; } } }, mine ? 'Leave this device as it is' : 'Not now', after);
  }

  // What to do here, and whether the last copy still holds everything.
  function drawMove() {
    const c = lastCopy('link', 'got'), f = lastCopy('file'), make = h('button.btn.primary', { type: 'button', onClick: async () => { mountIn(moveSlot, h('div.data-move', await moveBox())); make.remove(); const to = moveSlot.querySelector('.btn'); to?.focus(); } }, c ? 'Make a new link' : 'Make my link');
    if (!holds(store.get(), D) && !store.get().profile.start) mountIn(moveText, h('p', inApp() ? 'Nothing is saved in this app yet, and links open in your browser instead. To bring your planner here, download a backup in the browser that has it, then load that file below.' : 'Nothing is saved on this device yet. To bring your planner here, open the link you kept. Or open this page on the device that has it, make a link there, and open that link here.'));
    else mountIn(moveText, h('p', !c ? `Your planner is saved in this ${inApp() ? 'app' : 'browser'} only. To have it on another device too, make a link here and open it there. A browser can delete what is saved in it, so also keep the link in an email or a note to yourself.`
      : `${c.how === 'got' ? `This device got its copy on ${c.day}.` : `You made your last link on ${c.day}.`} ${c.same ? 'Nothing has changed here since.' : 'You have changed things here since. Make a new link to bring them to your other device.'}`), c?.same ? h('p', Object.assign(make, { className: 'btn' })) : make);
    fileText.textContent = f ? `You downloaded your last backup on ${f.day}. ${f.same ? 'Nothing has changed since.' : 'You have changed things since, so download a new one.'}` : 'A file with everything you saved here, to keep in case this browser loses it.';
  }

  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Backup file', onChange: async () => {
    const f = file.files[0]; if (!f) return;
    const b = f.size < 2e7 ? readBackup(await f.text().catch(() => '')) : null;
    file.value = ''; if (b?.newer) return say(restoreSlot, newer('This backup')); if (b) await nameAll(D, idsOf(store.migrate(b.state)));
    b ? offer(restoreSlot, b, 'In this backup') : say(restoreSlot, 'That is not a planner backup file, or it is damaged. Choose the .json file you downloaded from this page.');
  } });

  const move = h('h2', 'Use it on another device'), moveText = h('div'), fileText = h('p'), backup = h('h2', { id: 'backup', tabindex: '-1' }, 'Backup file');
  mountIn(rest,
    h('section', move, moveText, moveSlot),
    kept,
    h('section', backup, fileText,
      h('div.row', h('button.btn', { type: 'button', onClick: () => { downloadBackup(store); drawMove(); } }, 'Download backup'), h('button.btn', { type: 'button', onClick: () => file.click() }, 'Load a backup')), file, restoreSlot),
    h('p.data-wipe', h('button.btn.link', { type: 'button', onClick: () => { const all = [holds(store.get(), D) || 'everything saved here', befores().length > 0 && 'the copy of what was here before'].filter(Boolean).join(', and '); confirmBox(wipeSlot, h('p', `This deletes ${all}, and any evaluations. It cannot be undone.`), { text: 'Delete everything on this device', run: () => { wipe(store); } }); } }, 'Delete everything on this device')), wipeSlot); import('../components/evals.js').then((m) => rest.append(m.evalsKept())).catch(() => {});
  name(); mountIn(el, h('div.page.data', title, incoming, rest)); drawKept();
  if (!canSave()) dispatchEvent(new Event('store-full')); // app.js shows the warning, on every page

  if (params[0] === 'backup') setTimeout(() => { if (backup.isConnected) { backup.focus({ preventScroll: true }); backup.scrollIntoView(); } }, 60); // after the router has set the scroll position
  else if (coming) {
    if (data?.kind === 'newer') return say(incoming, newer('That link')); if (data?.kind !== 'backup') return say(incoming, 'That link could not be read. It may have been cut off. Make a new one on your other device.');
    name('Bring your planner to this device');
    offer(incoming, data, 'In your link', () => name(), (had) => { name(had ? 'This device is up to date' : 'Your planner is on this device'); mountIn(incoming, h('p', had ? 'It already has everything in your link.' : 'Your schedule, plan and notes are here now.'), h('div.row', h('a.btn.primary', { href: '#/' }, 'Open my schedule'), h('a.btn', { href: '#/plan' }, 'Open my plan'))); });
  }
}
