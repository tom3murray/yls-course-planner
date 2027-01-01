// #/data: backup, then evaluations. #/data/backup opens at the backup part. #/data/<payload> receives a move link.
import { h, mountIn, toast } from '../lib/dom.js';
import { date, dayIn } from '../lib/format.js';
import { encodeShare, decodeShare, makeBackup, readBackup } from '../lib/share.js';
import { ROOM, roomOf } from '../lib/planops.js';
import { catalog } from '../lib/store.js';
import { evalsPanel } from '../components/evals.js';
import { removeEvals } from '../lib/evals.js';
import { siteBase, linkBox, saveFile } from '../components/share.js';

const summary = (s) => {
  const picks = Object.values(s.sched).reduce((n, x) => n + x.list.reduce((m, l) => m + l.picks.length, 0), 0);
  const planned = Object.values(s.plan).reduce((n, l) => n + l.length, 0);
  const n = (k, one) => `${k} ${k === 1 ? one : one.replace(/(class)$/, '$1e') + 's'}`;
  return `${n(picks, 'scheduled class')}, ${n(planned, 'planned class')}, ${n(catalog() ? roomOf(s, catalog()).length : 0, 'course')} on “${ROOM}” and ${n(Object.keys(s.notes).length, 'note')}`;
};
// In-page confirmation in place of a browser popup.
function confirmBox(slot, text, yes, onYes) {
  const back = document.activeElement;
  const done = () => { slot.replaceChildren(); const to = back?.isConnected && back !== document.body ? back : document.querySelector('main h1'); if (to.localName === 'h1') to.tabIndex = -1; to.focus({ preventScroll: true }); };
  const no = h('button.btn', { type: 'button', onClick: done }, 'Cancel');
  document.querySelector('.data-confirm')?.remove(); // one question at a time
  mountIn(slot, h('div.data-confirm', { role: 'group', 'aria-label': yes, 'aria-describedby': 'confirm-what' }, h('p', { id: 'confirm-what' }, text), h('div.row', h('button.btn.data-danger', { type: 'button', onClick: () => { done(); onYes(); } }, yes), no)));
  no.focus();
}
function canSave() { try { localStorage.setItem('yls-planner.probe', 'x'.repeat(2048)); localStorage.removeItem('yls-planner.probe'); return true; } catch { return false; } }
async function wipe(store) {
  try { await removeEvals(); } catch {}
  try { for (const db of (await indexedDB.databases?.()) ?? []) if (/^yls/i.test(db.name)) indexedDB.deleteDatabase(db.name); } catch {}
  store.replaceAll(store.blank());
  try { for (const k of Object.keys(localStorage)) if (/^yls/i.test(k)) localStorage.removeItem(k); } catch {}
  // A reload drops the in-memory undo history too.
  location.hash = '#/data'; location.reload();
}

export function downloadBackup(store) { saveFile(`yls-planner-backup-${dayIn(new Date())}.json`, 'application/json', makeBackup(store.get())); toast('Backup downloaded.'); }

export async function mount(el, { store, params }) {
  const load = (state) => { const undo = store.replaceAll(state); toast('Backup loaded.', { label: 'Undo', onClick: undo }); };
  const incoming = h('div'), restoreSlot = h('div'), moveSlot = h('div'), wipeSlot = h('div');

  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': 'Backup file', onChange: async () => {
    const f = file.files[0]; if (!f) return;
    const b = f.size < 3e6 ? readBackup(await f.text().catch(() => '')) : null;
    file.value = '';
    if (!b) return mountIn(restoreSlot, h('p.tag.warn.data-wrap', { role: 'alert' }, 'That is not a planner backup file, or it is damaged. Choose the .json file you downloaded from this page.'));
    confirmBox(restoreSlot, `This backup${Date.parse(b.saved) ? ` from ${date(dayIn(new Date(b.saved)), { month: 'long', day: 'numeric', year: 'numeric' })}` : ''} has ${summary(b.state)}. Loading it replaces what is saved in this browser.`, 'Replace with this backup', () => load(b.state));
  } });
  const makeLink = async () => {
    const url = siteBase() + '#/data/' + await encodeShare({ kind: 'backup', state: store.get() });
    if (url.length > 60000) return mountIn(moveSlot, h('p', 'You have too much saved to fit in a link. Download a backup file and load it on the other device.'));
    mountIn(moveSlot, h('p.tag.warn.data-wrap', 'Open this link on your other device. It holds everything, your notes and bids too, so send it only to yourself.'), linkBox(url, 'Link to move your data'));
  };

  const backup = h('h2', { id: 'backup', tabindex: '-1' }, 'Backup');
  mountIn(el, h('div.page.data',
    h('h1', 'Backup and course evaluations'), incoming,
    h('section', backup,
      h('p', 'Your schedule, plan and notes are saved in this browser only. New laptop? Choose “Move to another device”, or load a backup there. Evaluations are not included.'),
      h('div.row', h('button.btn.primary', { type: 'button', onClick: () => downloadBackup(store) }, 'Download backup'), h('button.btn', { type: 'button', onClick: () => file.click() }, 'Load a backup'), h('button.btn', { type: 'button', onClick: makeLink }, 'Move to another device')),
      file, restoreSlot, moveSlot), evalsPanel(),
    h('section',
      h('p.data-wipe', h('button.btn.link', { type: 'button', onClick: () => confirmBox(wipeSlot, `This deletes ${summary(store.get())}, and any evaluations. It cannot be undone.`, 'Delete everything on this device', () => wipe(store)) }, 'Delete everything on this device')), wipeSlot)));
  if (!canSave()) dispatchEvent(new Event('store-full')); // app.js shows the warning, on every page

  if (params[0] === 'backup') setTimeout(() => { if (backup.isConnected) { backup.focus({ preventScroll: true }); backup.scrollIntoView(); } }, 60); // after the router has set the scroll position
  else if (params[0]) {
    const data = await decodeShare(params[0]);
    history.replaceState(null, '', '#/data'); // keep the private link out of history
    if (data?.kind !== 'backup') mountIn(incoming, h('p.tag.warn.data-wrap', { role: 'alert' }, 'That link could not be read. It may have been cut off. Make a new one on your other device.'));
    else confirmBox(incoming, `This link has ${summary(data.state)}. Loading it replaces what is saved in this browser.`, 'Load it on this device', () => load(data.state));
  }
}
