// #/data: where the student's data lives, evaluations, backup, moving devices, and deletion. #/data/<payload> receives a move link.
import { h, mountIn, toast } from '../lib/dom.js';
import { date } from '../lib/format.js';
import { encodeShare, decodeShare, makeBackup, readBackup } from '../lib/share.js';
import { evalsImportPanel } from '../components/evals.js';
import * as evals from '../lib/evals.js';
import { siteBase, linkBox, saveFile } from '../components/share.js';

const summary = (s) => {
  const picks = Object.values(s.sched).reduce((n, x) => n + x.list.reduce((m, l) => m + l.picks.length, 0), 0);
  const planned = Object.values(s.plan).reduce((n, l) => n + l.length, 0);
  return `${picks} scheduled classes, ${planned} planned classes, ${Object.keys(s.interest).length} interest ratings and ${Object.keys(s.notes).length} notes`;
};
// In-page confirmation in place of a browser popup.
function confirmBox(slot, text, yes, onYes) {
  const no = h('button.btn', { type: 'button', onClick: () => slot.replaceChildren() }, 'Cancel');
  mountIn(slot, h('div.data-confirm', { role: 'group', 'aria-label': yes }, h('p', text), h('div.row', h('button.btn.data-danger', { type: 'button', onClick: () => { slot.replaceChildren(); onYes(); } }, yes), no)));
  no.focus();
}
function canSave() { try { localStorage.setItem('yls-planner.probe', 'x'.repeat(2048)); localStorage.removeItem('yls-planner.probe'); return true; } catch { return false; } }
async function wipe(store) {
  try { await evals.removeEvals?.(); } catch {}
  try { for (const db of (await indexedDB.databases?.()) ?? []) if (/^yls/i.test(db.name)) indexedDB.deleteDatabase(db.name); } catch {}
  store.replaceAll(store.blank());
  try { for (const k of Object.keys(localStorage)) if (/^yls/i.test(k)) localStorage.removeItem(k); } catch {}
  // A reload drops the in-memory undo history too.
  location.hash = '#/data'; location.reload();
}

export async function mount(el, { D, store, params }) {
  const load = (state) => { const undo = store.replaceAll(state); toast('Your data was loaded', { label: 'Undo', onClick: undo }); };
  const incoming = h('div'), full = h('div.data-full', { role: 'alert' }), now = h('p.small.muted'), restoreSlot = h('div'), moveSlot = h('div'), wipeSlot = h('div');
  const warnFull = () => mountIn(full, h('p.tag.warn.data-wrap', 'This browser could not save your latest change. Its storage is full or blocked. Download a backup now, then free some space or leave private browsing.'));
  const refresh = () => { now.textContent = 'Saved here now: ' + summary(store.get()) + '.'; };

  const file = h('input.input', { type: 'file', accept: '.json,application/json', onChange: async () => {
    const f = file.files[0]; if (!f) return;
    const b = f.size < 3e6 ? readBackup(await f.text().catch(() => '')) : null;
    file.value = '';
    if (!b) return mountIn(restoreSlot, h('p.tag.warn.data-wrap', { role: 'alert' }, 'That is not a planner backup file, or it is damaged. Choose the .json file you downloaded from this page.'));
    confirmBox(restoreSlot, `This backup${/^\d{4}-\d\d-\d\d/.test(b.saved) ? ` from ${date(b.saved, { month: 'long', day: 'numeric', year: 'numeric' })}` : ''} has ${summary(b.state)}. Loading it replaces what is saved in this browser.`, 'Replace with this backup', () => load(b.state));
  } });
  const download = () => { saveFile(`yls-planner-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', makeBackup(store.get())); toast('Backup downloaded'); };
  const makeLink = async () => {
    const url = siteBase() + '#/data/' + await encodeShare({ kind: 'backup', state: store.get() });
    if (url.length > 60000) return mountIn(moveSlot, h('p', 'You have too much saved to fit in a link. Download a backup file and load it on the other device.'));
    mountIn(moveSlot, h('p.tag.warn.data-wrap', 'This link holds everything, including your notes, bids and ratings. Send it only to yourself. It is not for classmates.'), linkBox(url, 'Link to move your data'));
  };

  mountIn(el, h('div.page.data',
    h('h1', 'My data'),
    h('p', 'Everything you save lives in this browser, on this device. There is no account and no server, so nobody else can see it, and clearing your browser data erases it. Keep a backup.'),
    now, full, incoming,
    h('section.panel', h('h2', 'Course evaluations'), evalsImportPanel({ D })),
    h('section.panel', h('h2', 'Back up and restore'), h('p', 'A backup file holds your schedules, plan, ratings, notes and settings. It does not hold course evaluations.'),
      h('p', h('button.btn.primary', { type: 'button', onClick: download }, 'Download backup')),
      h('label.data-file', 'Load a backup file', file), restoreSlot),
    h('section.panel', h('h2', 'Move to another device'), h('p', 'Make a link and open it on your other phone or computer, or download a backup and load it there.'),
      h('p', h('button.btn', { type: 'button', onClick: makeLink }, 'Make a link for my other device')), moveSlot),
    h('section.panel', h('h2', 'Delete everything'), h('p', 'This removes your schedules, plan, notes, settings and any evaluations from this browser. It cannot be undone.'),
      h('button.btn', { type: 'button', onClick: () => confirmBox(wipeSlot, `Delete ${summary(store.get())} from this device?`, 'Delete everything on this device', () => wipe(store)) }, 'Delete everything…'), wipeSlot)));
  refresh();
  if (!canSave()) warnFull();
  addEventListener('store-full', warnFull);
  const off = store.subscribe(refresh);

  if (params[0]) {
    const data = await decodeShare(params[0]);
    history.replaceState(null, '', '#/data'); // keep the private link out of history
    if (data?.kind !== 'backup') mountIn(incoming, h('p.tag.warn.data-wrap', { role: 'alert' }, 'That link could not be read. It may have been cut off. Make a new one on your other device.'));
    else confirmBox(incoming, `This link has ${summary(data.state)}. Loading it replaces what is saved in this browser.`, 'Load it on this device', () => load(data.state));
  }
  return { unmount() { off(); removeEventListener('store-full', warnFull); } };
}
