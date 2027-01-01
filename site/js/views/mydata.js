// #/data: move to another device, then the backup file. #/data/backup opens at the backup part. #/data/<payload> receives a move link.
import { h, mountIn, toast } from '../lib/dom.js';
import { date, dayIn, termLabel } from '../lib/format.js';
import { decodeShare, makeBackup, readBackup } from '../lib/share.js';
import { ROOM, courseCount, roomOf } from '../lib/planops.js';
import { totals } from '../lib/schedule.js';
import { lastCopy, markCopy } from '../lib/copied.js';
import { removeEvals } from '../lib/evals.js';
import { moveBox, saveFile } from '../components/share.js';

const n = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
/** What a saved state holds, in words a student can check: "4 classes for Spring 2027, 5 courses taken, 6 planned, 1 note". '' when it holds nothing. */
export function holds(s, D) {
  const entries = (past) => Object.entries(s.plan).filter(([t]) => (past ? t < D.next : t > D.next)).reduce((k, [, l]) => k + courseCount(l, D), 0);
  const lists = (s.sched[D.next]?.list ?? []).filter((l) => l.picks.length), crns = [...new Set(lists.flatMap((l) => l.picks))], known = crns.map((c) => D.offering.get(`${D.next}-${c}`)).filter(Boolean), picks = totals(known).count + crns.length - known.length, taken = entries(true), later = entries(false), room = courseCount(roomOf(s, D), D), notes = Object.keys(s.notes).length;
  return [picks && `${n(picks, 'class', 'classes')} for ${termLabel(D.next)}${lists.length > 1 ? ` in ${lists.length} schedules` : ''}`, taken && `${n(taken, 'course')} taken`, later && `${n(later, 'course')} planned for later`, room && `${n(room, 'course')} on “${ROOM}”`, s.plans?.list.length > 1 && `${s.plans.list.length} plans`, notes && n(notes, 'note')].filter(Boolean).join(', ');
}
// What was here before something else was loaded. It stays in this browser until it is brought back or everything is deleted.
const BEFORE = 'yls-planner.before';
const keepNow = (store) => { try { localStorage.setItem(BEFORE, makeBackup(store.get())); return true; } catch { return false; } };
const before = () => { try { return readBackup(localStorage.getItem(BEFORE) ?? ''); } catch { return null; } };
const dayOf = (iso) => (Date.parse(iso) ? date(dayIn(new Date(iso)), { month: 'long', day: 'numeric', year: 'numeric' }) : '');

// In-page confirmation in place of a browser popup. yes: {text, run, calm}; calm: nothing is at stake, so it is the main button.
function confirmBox(slot, what, yes, no = 'Cancel', after) {
  const back = document.activeElement;
  const done = () => { slot.replaceChildren(); after?.(); const to = back?.isConnected && back !== document.body ? back : document.querySelector('main h1'); if (to.localName === 'h1') to.tabIndex = -1; to.focus({ preventScroll: true }); };
  const not = h('button.btn', { type: 'button', onClick: done }, no), go = h('button.btn' + (yes.calm ? '.primary' : '.data-danger'), { type: 'button', onClick: () => { if (yes.run() !== false) done(); } }, yes.text);
  document.querySelector('.data-confirm')?.remove(); // one question at a time
  mountIn(slot, h('div.data-confirm' + (yes.calm ? '.is-calm' : ''), { role: 'group', 'aria-label': yes.text, 'aria-describedby': 'confirm-what' }, h('div', { id: 'confirm-what' }, what), h('div.row', go, not)));
  (yes.calm ? go : not).focus({ preventScroll: true });
}
function canSave() { try { localStorage.setItem('yls-planner.probe', 'x'.repeat(2048)); localStorage.removeItem('yls-planner.probe'); return true; } catch { return false; } }
async function wipe(store) {
  try { await removeEvals(); } catch {}
  try { for (const db of (await indexedDB.databases?.()) ?? []) if (/^yls/i.test(db.name)) indexedDB.deleteDatabase(db.name); } catch {}
  store.replaceAll(store.blank()); try { sessionStorage.removeItem('yls-planner.undo'); } catch {}
  try { for (const k of Object.keys(localStorage)) if (/^yls/i.test(k)) localStorage.removeItem(k); } catch {}
  // A reload drops the in-memory undo history too.
  location.hash = '#/data'; location.reload();
}

export function downloadBackup(store) { saveFile(`yls-planner-backup-${dayIn(new Date())}.json`, 'application/json', makeBackup(store.get())); markCopy('file'); toast('Backup downloaded.'); }

export async function mount(el, { D, store, params }) {
  const coming = params[0] && params[0] !== 'backup', data = coming ? await decodeShare(params[0]) : null; if (coming) history.replaceState(history.state, '', '#/data'); // the private link does not stay in the address or the history
  const title = h('h1'), incoming = h('div'), restoreSlot = h('div'), moveSlot = h('div', { role: 'status' }), wipeSlot = h('div'), kept = h('section'), rest = h('div');
  const name = (text) => { title.textContent = text ?? 'New device or backup'; document.title = `${title.textContent} · YLS Course Planner`; for (const x of rest.children) x.hidden = !!text && x !== kept; if (!text) { mountIn(incoming); drawMove(); } }; // text: a link has arrived, and nothing else asks for attention
  const say = (slot, text) => mountIn(slot, h('p.tag.warn.data-wrap', { role: 'alert' }, text));

  function drawKept() {
    const b = before(), has = b && holds(b.state, D);
    mountIn(kept, has && [h('h2', 'What was here before'), h('p', `Kept on this device since ${dayOf(b.saved) || 'you loaded something else'}: ${has}. Bringing it back puts it in place of what is here now, which is then kept the same way.`),
      h('button.btn', { type: 'button', onClick: () => { load(b.state, 'This is what was here before.'); name(); title.tabIndex = -1; title.focus({ preventScroll: true }); } }, 'Bring it back')]);
  }
  function load(state, said) { // false when it could not keep what is here, and then nothing changes
    const was = localStorage.getItem(BEFORE), mine = holds(store.get(), D);
    if ((mine || store.get().profile.start || Object.keys(store.get().bids).length) && !keepNow(store)) { toast('This browser has no room to keep what is here now. Download a backup first.'); return false; }
    const copies = localStorage.getItem('yls-planner.copied'), undo = store.replaceAll(state); markCopy('got'); drawKept(); drawMove();
    toast(said, { label: 'Undo', onClick: () => { undo(); try { copies === null ? localStorage.removeItem('yls-planner.copied') : localStorage.setItem('yls-planner.copied', copies); } catch {} name(); try { was === null ? localStorage.removeItem(BEFORE) : localStorage.setItem(BEFORE, was); } catch {} drawKept(); } });
  }
  // The same question for a link and for a file: what arrives, what is here, what happens to it.
  function offer(slot, state, from, after, loaded) {
    const has = holds(state, D), mine = holds(store.get(), D); if (!has) { after?.(); return say(slot, `${from} has no classes, plan or notes in it, so there is nothing to load.`); }
    confirmBox(slot, h('dl.data-what', h('dt', from), h('dd', `${has}.`), h('dt', 'On this device now'), h('dd', mine ? `${mine}.` : 'Nothing yet.'), mine && [h('dt', 'If you load it'), h('dd', 'It takes the place of what is here. What is here now is kept, and this page can bring it back.')]),
      { text: mine ? 'Load it, and keep a copy of mine' : 'Load it on this device', calm: true, run: () => { if (load(state, 'Loaded.') === false) return false; if (loaded) { loaded(); slot.querySelector('a').focus({ preventScroll: true }); return false; } } }, mine ? 'Leave this device as it is' : 'Not now', after);
  }

  // What to do here, and whether the last copy still holds everything.
  function drawMove() {
    const c = lastCopy('link', 'got'), f = lastCopy('file'), make = h('button.btn.primary', { type: 'button', onClick: async () => { mountIn(moveSlot, h('div.data-move', await moveBox())); make.remove(); const to = moveSlot.querySelector('.btn'); to?.focus(); } }, c ? 'Make a new link' : 'Make my link');
    if (!holds(store.get(), D) && !store.get().profile.start) mountIn(moveText, h('p', 'Nothing is saved on this device yet. To bring your planner here, open this page on the device that has it, make a link there, and open that link here.'));
    else mountIn(moveText, h('p', !c ? 'Your planner is saved in this browser only. To have it on another device too, make a link here and open it there.'
      : `${c.how === 'got' ? `This device got its copy on ${c.day}.` : `You made your last link on ${c.day}.`} ${c.same ? 'Nothing has changed here since.' : 'You have changed things here since. Make a new link to bring them to your other device.'}`), c?.same ? h('p', Object.assign(make, { className: 'btn' })) : make);
    fileText.textContent = f ? `You downloaded your last backup on ${f.day}. ${f.same ? 'Nothing has changed since.' : 'You have changed things since, so download a new one.'}` : 'A file with everything you saved here, to keep in case this browser loses it.';
  }

  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Backup file', onChange: async () => {
    const f = file.files[0]; if (!f) return;
    const b = f.size < 3e6 ? readBackup(await f.text().catch(() => '')) : null;
    file.value = '';
    b ? offer(restoreSlot, b.state, `In this backup${dayOf(b.saved) ? ` from ${dayOf(b.saved)}` : ''}`) : say(restoreSlot, 'That is not a planner backup file, or it is damaged. Choose the .json file you downloaded from this page.');
  } });

  const move = h('h2', 'Use it on another device'), moveText = h('div'), fileText = h('p'), backup = h('h2', { id: 'backup', tabindex: '-1' }, 'Backup file');
  mountIn(rest,
    h('section', move, moveText, moveSlot),
    kept,
    h('section', backup, fileText,
      h('div.row', h('button.btn', { type: 'button', onClick: () => { downloadBackup(store); drawMove(); } }, 'Download backup'), h('button.btn', { type: 'button', onClick: () => file.click() }, 'Load a backup')), file, restoreSlot),
    h('p.data-wipe', h('button.btn.link', { type: 'button', onClick: () => { const all = [holds(store.get(), D) || 'everything saved here', before() && 'the copy of what was here before'].filter(Boolean).join(', and '); confirmBox(wipeSlot, h('p', `This deletes ${all}, and any evaluations. It cannot be undone.`), { text: 'Delete everything on this device', run: () => { wipe(store); } }); } }, 'Delete everything on this device')), wipeSlot);
  name(); mountIn(el, h('div.page.data', title, incoming, rest)); drawKept();
  if (!canSave()) dispatchEvent(new Event('store-full')); // app.js shows the warning, on every page

  if (params[0] === 'backup') setTimeout(() => { if (backup.isConnected) { backup.focus({ preventScroll: true }); backup.scrollIntoView(); } }, 60); // after the router has set the scroll position
  else if (coming) {
    if (data?.kind !== 'backup') return say(incoming, 'That link could not be read. It may have been cut off. Make a new one on your other device.');
    name('Bring your planner to this device');
    offer(incoming, data.state, 'In your link', () => name(), () => { name('Your planner is on this device'); mountIn(incoming, h('p', 'Your schedule, plan and notes are here now.'), h('div.row', h('a.btn.primary', { href: '#/' }, 'Open my schedule'), h('a.btn', { href: '#/plan' }, 'Open my plan'))); });
  }
}
