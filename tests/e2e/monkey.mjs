// A long random walk through the site, to find what no scenario thought of. Not part of npm run check.
//   node tests/e2e/monkey.mjs [--seed=1] [--seeds=1] [--steps=300] [--jobs=2] [--port=N] [--log]
// The same seed makes the same choices, so a report can be run again: --seed=17 --log prints every step.
// Seeds take turns at being a phone, a keyboard, a dark screen and a browser with the offline copy (see `walk`).
// After every action the page must keep its promises (`check` in the page, `after` here).
import { launch } from '../../scraper/browser.mjs';
import { startServer, open, data, seeded, next, nextOfferings, KEY } from './helpers.mjs';
import { encodeShare, makeBackup } from '../../site/js/lib/share.js';
import { nextTermCode } from '../../site/js/lib/format.js';

const opt = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d, LOG = process.argv.includes('--log');
const STEPS = +opt('steps', 300), FIRST = +opt('seed', 1), SEEDS = +opt('seeds', 1);
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const kindOf = (what) => what.split('\n')[0].replace(/"[^"]*"/g, '""').replace(/\d+/g, '#').slice(0, 70); // the same trouble with another course is one problem
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- in the page: what can be pressed, what is saved, and what must always hold
function inPage(KEY) {
  const seen = (e) => e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const cut = (e) => { const b = e.closest('.c-prof')?.getBoundingClientRect(), r = e.getBoundingClientRect(); return b && (r.left + r.right) / 2 > b.right; }; // names after the first may end in three dots
  const top = () => [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector(':popover-open') ?? document.body;
  const moves = []; for (const k of ['focusin', 'focusout', 'pointerdown', 'click', 'hashchange']) addEventListener(k, (e) => { moves.push(`${Math.round(performance.now())} ${k} ${e.target.localName ? m.name(e.target) : ''}`); if (moves.length > 10) moves.shift(); }, true); // for the report
  const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])])) : x);
  const m = (window.monkey = {
    lib: null, seen, top, moves: () => moves.join('\n      '),
    name: (e) => `${e.localName} "${(e.getAttribute('aria-label') ?? (e.labels?.[0] ?? e).textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)}"`,
    controls: (sel = 'button,a[href],select,summary,input:not([type=file]),textarea,[role=button]') => [...top().querySelectorAll(sel)].filter((e) => seen(e) && !e.disabled && e.ariaDisabled !== 'true' && e.target !== '_blank' && !cut(e) && !e.closest('.skip,.data-wipe')),
    async load() { const [store, data, schedule, planops, nextterm, format, dom] = await Promise.all(['store', 'data', 'schedule', 'planops', 'nextterm', 'format', 'dom'].map((f) => import(new URL(`js/lib/${f}.js`, document.baseURI)))); m.lib = { store, data, schedule, planops, nextterm, format, dom }; },
    // What is saved, without what is only bookkeeping: empty schedules, finished terms closed, the time of the last look at What changed, how one likes schedules to be built.
    saved() {
      const s = m.lib.store.migrate(JSON.parse(localStorage.getItem(KEY) ?? 'null')), { sched = {}, prefs = {}, plan, plans, ...rest } = s, board = (p) => Object.fromEntries(Object.entries(p ?? {}).filter(([, l]) => l.length)), { changes, suggest, share, ...own } = prefs;
      const terms = Object.entries(sched).filter(([, x]) => x.active || x.list.some((l, i) => l.picks.length || l.open || l.name !== 'ABC'[i])).map(([t, { g, done, ...x }]) => [t, x]);
      return JSON.stringify(sorted({ ...rest, sched: Object.fromEntries(terms), prefs: own, plans: { active: plans.active, list: plans.list.map((p, i) => ({ name: p.name, plan: board(i === plans.active ? plan : p.plan) })) } }));
    },
    calm() { // has the page caught up with the last action?
      const [, name = ''] = location.hash.split('/'), v = document.querySelector('#main>.view'), at = v?.dataset.view ?? '', n = document.querySelectorAll('dialog[open]').length;
      if (!v?.querySelector('h1') || (name || 'home') !== at) return `address ${location.hash.slice(0, 60)}, screen ${at || 'none'}`;
      if ((history.state?.dlg ?? 0) !== n) return `${n} open dialogs, history counts ${history.state?.dlg ?? 0}`;
      const q = document.querySelector('.courses .search input'); if (q && !n) { const said = new URLSearchParams(location.hash.split('/')[2] ?? '').get('q') ?? ''; if (said !== q.value.slice(0, 200)) return `address asks for "${said}", the search box says "${q.value}"`; }
      return '';
    },
    check() {
      const { store: S, data: { D }, schedule: L, planops: P, nextterm: N } = m.lib, bad = [], s = S.get(), raw = localStorage.getItem(KEY), main = document.getElementById('main'), view = main.querySelector('.view')?.dataset.view, wide = document.documentElement.scrollWidth - innerWidth;
      if (wide > 0) bad.push(`sideways scroll by ${wide}px on ${view}`);
      for (const d of document.querySelectorAll('dialog')) { if (!d.open) bad.push('a closed dialog is still in the page'); if (d.scrollWidth > d.clientWidth + 1) bad.push(`dialog "${d.ariaLabel}" scrolls sideways: ${d.scrollWidth} in ${d.clientWidth}, ${[...d.querySelectorAll('*')].filter((e) => seen(e) && e.getBoundingClientRect().right > d.getBoundingClientRect().left + d.clientWidth + 1 && !e.closest('.toasts')).map(m.name)[0]}`); }
      if (document.documentElement.classList.contains('locked') !== !!document.querySelector('dialog[open]')) bad.push('the page is locked without a dialog, or the reverse');
      if (main.querySelectorAll('h1').length !== 1) bad.push(`${main.querySelectorAll('h1').length} h1 on ${view}`);
      if (/did not load|went wrong/.test(main.querySelector('h1')?.textContent)) bad.push(`${view}: ${main.querySelector('h1').textContent}`);
      if (/undefined|\bNaN\b|\[object|\bnull\b/.test(main.innerText)) bad.push(`${view} shows "${/.{0,30}(undefined|\bNaN\b|\[object|\bnull\b).{0,20}/.exec(main.innerText)[0]}"`);
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id), twice = ids.find((x, i) => ids.indexOf(x) < i); if (twice) bad.push(`two elements with the id ${twice}`);
      // ---- what is saved
      if (raw) {
        let j; try { j = JSON.parse(raw); } catch { bad.push('the saved text is not JSON'); }
        if (j) { const repair = (x) => { const { plan, plans, ...rest } = S.migrate(x); return JSON.stringify(sorted({ ...rest, plan, plans: plans.list.map((p) => p.name) })); }; const { plan, plans, ...rest } = s; if (repair(j) !== JSON.stringify(sorted({ ...rest, plan, plans: plans.list.map((p) => p.name) }))) bad.push('what is saved is not what is in memory, or needs repair'); }
      }
      // ---- a course is in one place
      const entries = (t) => N.entriesOf(s, t, D), ahead = [D.next, ...Object.keys(s.plan).filter((t) => t > D.next)], placed = new Set(), room = P.roomOf(s, D).filter((e) => e.g).map((e) => e.g);
      for (const t of ahead) { const g = entries(t).filter((e) => e.g).map((e) => e.g), two = g.find((x, i) => g.indexOf(x) < i); if (two && t !== D.next) bad.push(`${two} is twice in ${t}`); g.forEach((x) => placed.add(x)); }
      for (const g of room) { if (placed.has(g)) bad.push(`${g} has a term and is on the list too`); if (room.filter((x) => x === g).length > 1) bad.push(`${g} is twice on the list`); }
      // ---- units: added up here from the listings, and compared with every page that shows them
      const mine = S.picksOf(D.next).map((c) => D.offering.get(`${D.next}-${c}`)).filter(Boolean), chosen = (o) => o.u2 && s.plan[D.next]?.find((e) => e.crn === o.crn)?.u, lo = mine.reduce((n, o) => n + (chosen(o) || o.u), 0), hi = mine.reduce((n, o) => n + (chosen(o) || (o.u2 ?? o.u)), 0);
      const said = (e) => { const x = /(\d+(?:\.\d+)?)(?:(?: to |–)(\d+(?:\.\d+)?))? units?/.exec(e?.textContent ?? ''); return x ? [+x[1], +(x[2] ?? x[1])] : [0, 0]; }, same = (e, a, b, where) => { const [x, y] = said(e); if (e && (x !== a || y !== b)) bad.push(`${where} says ${x} to ${y} units, the classes make ${a} to ${b}`); };
      if (view === 'home') { same(main.querySelector('.next-sum strong'), lo, hi, 'Schedule'); const rows = main.querySelectorAll('.classes tbody tr').length; if (rows !== mine.length) bad.push(`Schedule lists ${rows} of ${mine.length} classes`); }
      if (view === 'next') { same(main.querySelector('.cbar span'), lo, hi, 'the bar of Courses'); for (const r of main.querySelectorAll('.crow[data-id]')) if (r.classList.contains('is-in') !== mine.some((o) => o.id === r.dataset.id)) { bad.push(`the row of ${r.ariaLabel} is wrong about the schedule`); break; } }
      if (view === 'plan') {
        for (const c of main.querySelectorAll('.plan-term[data-term]')) { const l = entries(c.dataset.term), t = c.dataset.term; same(c.querySelector('.plan-sum'), P.totalUnits(l, t, D), P.maxUnits(l, t, D), 'My plan, ' + t); if (c.querySelectorAll('.plan-cards>li').length !== l.length) bad.push(`My plan shows ${c.querySelectorAll('.plan-cards>li').length} of ${l.length} courses in ${t}`); }
        if (main.querySelector('.plan-board')) { const own = entries(D.next).filter((e) => !e.crn), a = P.totalUnits(own, D.next, D), b = P.maxUnits(own, D.next, D), l = entries(D.next); if (!P.isAway(s, D.next) && S.termsOf(s).includes(D.next) && !l.some((e, i) => l.findIndex((x) => x.g === e.g && e.g) < i && e.g) && P.totalUnits(l, D.next, D) - a !== lo) bad.push(`My plan has ${P.totalUnits(l, D.next, D) - a} units next semester, the schedule ${lo} (${b})`);
          const cards = main.querySelectorAll('.plan-room .plan-cards>li').length; if (cards !== P.roomOf(s, D).length) bad.push(`the list shows ${cards} of ${P.roomOf(s, D).length}`); }
      }
      if (view === 'courses') { for (const r of main.querySelectorAll('.crow[data-gid]')) { const b = r.querySelector('.plan-it'); if (b && b.classList.contains('is-on') !== (placed.has(r.dataset.gid) || room.includes(r.dataset.gid))) { bad.push(`the row of ${r.ariaLabel} is wrong about the plan`); break; } } }
      if (view === 'courses' || view === 'next') { const p = new URLSearchParams(location.hash.split('/')[2] ?? ''); for (const e of main.querySelectorAll('[data-filter]')) if (!document.querySelector('dialog[open]') && e.value !== (p.get(e.dataset.filter) ?? '')) bad.push(`the filter ${e.dataset.filter} is "${e.value}", the address says "${p.get(e.dataset.filter) ?? ''}"`); }
      // ---- the header names the page one is on
      const tab = document.querySelector('[data-nav][aria-current=page]')?.dataset.nav; if (['home', 'next', 'changes', 'courses', 'plan'].includes(view) && tab !== view) bad.push(`the tab ${tab} is marked on ${view}`);
      return bad;
    },
    focus: () => { const e = document.activeElement; return !e || e === document.body ? 'body' : !e.isConnected || e.getClientRects().length === 0 && e.id !== 'main' ? 'hidden ' + m.name(e) : ''; },
  });
}

// ---- students to start from
const blank = { v: 1, profile: { start: null, grad: null, joint: false }, interest: {}, notes: {}, sched: {}, bids: {}, plan: {}, prefs: {} };
function student(rnd) {
  const some = (l) => l[Math.floor(rnd() * l.length)], k = Math.floor(rnd() * 5); if (k === 0) return blank;
  if (k === 1) return seeded();
  const start = some(['202403', '202503', '202603']), y = +start.slice(0, 4), later = [nextTermCode(next)]; later.push(nextTermCode(later[0])); const groups = data.groups.filter((g) => !g.off.at(-1).req.includes('first')), many = (n) => [...new Set(Array.from({ length: n }, () => some(groups).id))];
  const picks = [...new Set(Array.from({ length: 5 }, () => some(nextOfferings)))].map((o) => o.crn), used = new Set(picks.map((c) => data.offering.get(`${next}-${c}`).g)), free = many(9).filter((g) => !used.has(g));
  const s = { ...blank, profile: { start, grad: `${y + 3}01`, joint: false }, sched: { [next]: { active: 0, list: [{ name: 'A', picks }, { name: 'B', picks: picks.slice(1, 3) }, { name: 'C', picks: [] }] } }, plan: { [later[0]]: free.slice(0, 3).map((g) => ({ g })), [later[1]]: free.slice(3, 5).map((g) => ({ g })) }, interest: Object.fromEntries(free.slice(5).map((g) => [g, some(['must', 'want', 'maybe'])])) };
  return k === 4 ? { ...s, plans: { active: 0, list: [{ name: 'My plan', plan: null }, { name: 'Clerkship', plan: { [later[0]]: free.slice(2, 5).map((g) => ({ g })) } }] } } : s;
}
const WORDS = ['crim', 'con law', 'tax', 'clinic', 'antitrust', 'pr', 'zzzz', 'ip', 'smi', 'death penalty', 'law', 'é', '100%', "o'", 'property', 'a&b=c', '/'];
const ROUTES = ['', 'next', 'plan', 'courses', 'changes', 'bid', 'profs', 'data', 'about', 'next/pr', 'next/small', 'courses/exp', 'courses/plan=in', 'courses/size=small&kind=clinic', 'nowhere'];

async function walk(browser, base, seed) {
  const rnd = random(seed * 7919), some = (l) => l[Math.floor(rnd() * l.length)], chance = (p) => rnd() < p;
  const phone = seed % 3 === 0, keys = seed % 4 === 1, sw = seed % 5 === 2, home = base + (sw ? '?sw' : '');
  const s = await open(browser, base, { state: student(rnd), width: phone ? 390 : 1280, height: phone ? 844 : 800, scheme: seed % 2 ? 'light' : 'dark', acceptDownloads: true });
  await s.context.addInitScript(inPage, KEY); await s.context.addInitScript(() => { window.print = () => {}; });
  const found = new Map(), trail = []; let page = s.page, step = 0, offline = false, sure = true, missed = false, opened = null, heard = 0, was = null;
  const report = (what) => { const key = kindOf(what); if (!found.has(key)) { found.set(key, { seed, step, what, trail: trail.slice(-7) }); if (LOG) console.log('   !! ' + what); } };
  const ask = (f, ...a) => page.evaluate(([n, x]) => window.monkey[n](...x), [f, a]);
  for (const p of [page]) p.on('filechooser', () => {}); s.context.on('page', (p) => p.on('filechooser', () => {}));
  const start = async (p, to) => { await p.goto(to); await p.waitForFunction(() => window.monkey && document.documentElement.classList.contains('ready'), null, { timeout: 20000 }); await p.evaluate(() => window.monkey.load()); };
  async function calm(ms = 10000) { let why = ''; for (const end = Date.now() + ms; Date.now() < end;) { why = await page.evaluate(() => (window.monkey?.lib ? window.monkey.calm() : 'loading')).catch(() => 'loading'); if (why === 'loading') await page.evaluate(() => window.monkey?.load()).catch(() => {}); if (!why) { await wait(30); why = await page.evaluate(() => window.monkey.calm()).catch(() => 'loading'); if (!why) return ''; } await wait(40); } return why; }

  // Presses a control the way this seed does: a mouse, a finger, or the keyboard alone.
  async function press(e) {
    try {
      if (keys) { await e.focus(); await page.keyboard.press('Enter'); } else if (phone) await e.tap({ timeout: 2500 }); else await e.click({ timeout: 2500 }); return true;
    } catch (x) { const on = await e.evaluate((n) => n.isConnected && window.monkey.seen(n)).catch(() => false); if (on && /Timeout/.test(x.message) && !/<dialog open|class="toast|<a href="#\/prof|outside of the viewport/.test(x.message)) report(`cannot press ${await e.evaluate((n) => window.monkey.name(n))}: ${/<[^>]+>[^\n]*intercepts[^\n]*/.exec(x.message)?.[0].slice(0, 200) ?? x.message.replace(/\x1b\[\d+m/g, '').trim().split('\n').slice(-3).join(' ')}`); missed = true; }
  }
  async function choose(sel, filter) { // -> a visible control of the topmost layer, or null
    const r = rnd(), h = await page.evaluateHandle(([sel, r, f]) => { const l = window.monkey.controls(sel).filter((e) => !f || new RegExp(f, 'i').test(window.monkey.name(e))); return l[Math.floor(r * l.length)] ?? null; }, [sel, r, filter?.source]);
    const e = h.asElement(); return e && { e, name: await e.evaluate((n) => window.monkey.name(n)) };
  }
  async function use(sel, filter) { // presses, chooses or types, whichever the control is for
    const c = await choose(sel, filter); if (!c) return null; const { e, name } = c, kind = await e.evaluate((n) => (n.localName === 'input' ? n.type : n.localName));
    if (kind === 'select') { const v = await e.evaluate((n, r) => n.options[Math.floor(r * n.options.length)]?.value, rnd()); await e.focus(); await e.selectOption(v, { timeout: 2500 }).catch(() => {}); return `choose "${v}" in ${name}`; }
    if (['text', 'search', 'textarea'].includes(kind)) { const w = some(WORDS); await e.fill(w, { timeout: 2500 }).catch(() => {}); if (chance(0.3)) await page.keyboard.press('Enter'); return `type "${w}" in ${name}`; }
    if (kind === 'number') { const w = some(['', '3', '0.5', '99', '-2']); await e.fill(w, { timeout: 2500 }).catch(() => {}); await page.keyboard.press('Tab'); return `type "${w}" in ${name}`; }
    if (kind === 'date') return null; if (kind === 'checkbox' && keys) { await e.focus(); await page.keyboard.press('Space'); return 'space on ' + name; }
    await press(e); return 'press ' + name;
  }
  const visit = (r) => page.evaluate((x) => { location.hash = '#/' + x; }, r);
  const box = (e) => e.boundingBox();
  const canUndo = () => page.evaluate(() => { const b = [...document.querySelectorAll('.toast')].at(-1); return b && !b.old && /Undo/.test(b.textContent) ? b.textContent : ''; });
  const ACTIONS = [
    [30, 'use', () => use()],
    [14, 'button', () => use('button,[role=button]')],
    [8, 'go', async () => { if (await page.evaluate(() => !!document.querySelector('dialog[open]'))) return null; const r = chance(0.8) ? some(ROUTES) : chance(0.5) ? 'course/' + encodeURIComponent(some(data.groups).id) : 'prof/' + some(data.profs).id; await visit(r); return 'go to #/' + r; }],
    [8, 'tab', () => use('.tabs a,.switch a,.brand')],
    [10, 'add or remove', () => use('.cadd,.offer-main,.classes-x button')],
    [6, 'plan', () => use('.plan-card,.plan-add,.reqs-row,.plan-units-now,.plan-when button,.plan-pick button')],
    [4, 'versions', () => use('.next-tabs button,.next-ver,.next-more button')],
    [6, 'filter', () => use('.cfilter-btn,.cfilters input,.cfilters select,.cfilters button,.cchip,.csort select')],
    [5, 'search', () => use('input[type=search]')],
    [6, 'close', async () => { if (!(await page.evaluate(() => !!document.querySelector('dialog[open]')))) return null; if (chance(0.5)) { await page.keyboard.press('Escape'); return 'Escape'; } return use('.dialog-head button,button', /Close|Done/); }],
    [5, 'back', async () => { const f = chance(0.35); if (!(await page.evaluate((n) => { const l = navigation.entries(), x = l[navigation.currentEntry.index + n]; return x && x.url.startsWith(location.origin); }, f ? 1 : -1))) return null; await page.evaluate((n) => history.go(n), f ? 1 : -1); return f ? 'Forward' : 'Back'; }],
    [3, 'quick back', async () => { const a = await use('button,a[href^="#/"]'); if (!a) return null; await page.evaluate(() => { if (navigation.entries()[navigation.currentEntry.index - 1]?.url.startsWith(location.origin)) history.back(); }); return a + ', and at once Back'; }],
    [3, 'drag', async () => { // a course of the plan, to a term, onto the list or to another place on it
      if (keys) return null; const from = await choose('[data-drag]'), to = await choose('.plan-term,.plan-room .plan-cards>li,.plan-room'); if (!from) return null; const c = to ?? { e: await page.$('.plan-room') }; if (!c.e) return null;
      await from.e.scrollIntoViewIfNeeded(); const a = await box(from.e), b = await box(c.e); if (!a || !b) return null; const h = page.viewportSize().height, y = Math.min(h - 5, Math.max(5, b.y + b.height * rnd()));
      await page.mouse.move(a.x + 12, a.y + 12); await page.mouse.down(); await page.mouse.move(a.x + 30, a.y + 20, { steps: 2 }); await page.mouse.move(b.x + b.width / 2, y, { steps: 5 }); if (chance(0.1)) await page.keyboard.press('Escape'); await page.mouse.up(); return `drag ${from.name}`; }],
    [4, 'keyboard', async () => { const k = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => some(['Tab', 'Tab', 'Shift+Tab', 'ArrowDown', 'ArrowUp', 'j', 'k', 'Home', 'End', 'PageDown'])); for (const x of k) await page.keyboard.press(x); return 'keys ' + k.join(' '); }],
    [2, 'reload', async () => { if (offline && !sw) return null; await page.waitForFunction(() => !history.state?.dlg || document.querySelector('dialog[open]')).catch(() => {}); await page.reload(); return 'reload'; }],
    [2, 'resize', async () => { const [w, h] = some([[1440, 900], [1280, 800], [1024, 700], [760, 900], [700, 420], [390, 844], [360, 640]]); await page.setViewportSize({ width: w, height: h }); return `resize to ${w}x${h}`; }],
    [1, 'colors', async () => { const c = some(['light', 'dark']); await page.emulateMedia({ colorScheme: c, reducedMotion: 'reduce' }); return c; }],
    [2, 'scroll', async () => { await page.mouse.wheel(0, some([300, 2000, -900, 20000])); return 'scroll'; }],
    [2, 'other tab', async () => { const l = s.context.pages(); if (l.length < 2) { page = await s.context.newPage(); await start(page, home + '#/' + some(['', 'plan', 'next'])); return 'open a second tab'; } page = l.find((p) => p !== page); await page.bringToFront(); return 'switch tabs'; }],
    [1, 'close tab', async () => { const l = s.context.pages(); if (l.length < 2) return null; await page.close(); page = l.find((p) => p !== page); return 'close this tab'; }],
    [2, 'link', async () => { // share what is on the page and open the link, as a classmate would
      const plan = chance(0.5), st = student(rnd); let url = await page.evaluate(() => document.querySelector('dialog .share-link input')?.value); if (url) { await page.goto('about:blank'); await start(page, url); return 'open the shared link'; }
      const obj = plan ? { kind: 'plan', plan: st.plan, start: st.profile.start, grad: st.profile.grad, profile: st.profile } : { kind: 'schedule', term: next, crns: st.sched[next]?.list[0].picks ?? [nextOfferings[0].crn], name: 'A' }; if (plan && !Object.keys(st.plan).length) return null; if (await page.evaluate(() => !!document.querySelector('dialog[open]'))) return null; await visit('s/' + await encodeShare(obj)); return `open a classmate's ${obj.kind}`; }],
    [1, 'backup', async () => { if (await page.evaluate(() => !!document.querySelector('dialog[open]'))) return null; await visit('data'); await calm(); await page.setInputFiles('input[aria-label="Backup file"]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(makeBackup(student(rnd))) }); const b = page.getByRole('button', { name: 'Replace with this backup' }); await b.waitFor({ timeout: 3000 }); was = await ask('saved'); if (chance(0.8)) await press(await b.elementHandle()); return 'load a backup'; }],
    [5, 'network', async () => { if (!sw) return null; if (!offline && !(await page.evaluate(async () => { const c = navigator.serviceWorker.controller; const names = await caches.keys(); return !!c && names.some((n) => /code-/.test(n)); }))) return null; offline = !offline; await s.context.setOffline(offline); return offline ? 'go offline' : 'go online'; }],
  ];
  const total = ACTIONS.reduce((n, [w]) => n + w, 0), draw = () => { let r = rnd() * total; return ACTIONS.find(([w]) => (r -= w) < 0); };

  await start(page, home);
  for (; step < STEPS; step++) {
    const [, kind, act] = draw(); let did = null, dlg = false;
    try {
      dlg = await page.evaluate(() => !!document.querySelector('dialog[open]')); await page.evaluate(() => document.querySelectorAll('.toast').forEach((t) => { t.old = true; })); await page.evaluate(() => document.activeElement?.matches('textarea') && document.activeElement.blur()); was = await ask('saved'); if (!dlg) opened = was; missed = false; did = await act();
    } catch (e) { if (/closed|crashed/i.test(e.message)) { report('the page is gone: ' + e.message.slice(0, 100)); break; } did = `${kind} (${e.message.split('\n')[0].slice(0, 80)})`; }
    if (!did) continue; trail.push(did); if (LOG) console.log(`${step} ${did}`);
    const known = sure; sure = !chance(0.15); if (!sure) continue; // a quick hand does not wait
    const stuck = await calm(); if (stuck) { report(stuck); await start(page, home).catch(() => {}); continue; }
    try {
      if (!missed && /^(press|space|Escape|choose|load)/.test(did)) { let f = await ask('focus'); for (let i = 0; f && i < 8; i++) { await wait(60); f = await ask('focus'); } if (f) report(`focus is on ${f} after: ${did}\n      ${await ask('moves')}`); }
      let bad = await page.evaluate(() => window.monkey.check()); for (let i = 0; bad.length && i < 6; i++) { await wait(120); bad = await page.evaluate(() => window.monkey.check()); } bad.forEach(report); // what is still wrong after a moment
      // Undo gives back exactly what was there. A dialog that offers it on closing takes back all that was done in it.
      const text = await canUndo(), now = await ask('saved'); if (known && text && now !== was && /^(press|drag|load|space)/.test(did) && chance(0.6)) {
        const want = /^Saved your changes/.test(text) ? opened : was; if (chance(0.5)) { const b = page.locator('.toast button', { hasText: 'Undo' }).last(); await press(await b.elementHandle({ timeout: 1000 })); } else { await page.evaluate(() => document.activeElement?.matches('input,textarea,select') && document.activeElement.blur()); await page.keyboard.press('Control+z'); }
        await wait(60); const back = await ask('saved'); trail.push('Undo'); if (LOG) console.log('   Undo');
        if (back !== want) { let i = 0; while (back?.[i] === want?.[i]) i++; report(`Undo of "${text.slice(0, 60)}" (${did}) did not restore: had ${want?.slice(Math.max(0, i - 50), i + 60)} | has ${back?.slice(Math.max(0, i - 50), i + 60)}`); }
        heard++;
      }
    } catch (e) { if (!/context was destroyed|navigation/i.test(e.message)) report('check failed: ' + e.message.split('\n')[0].slice(0, 160)); }
    for (const p of s.problems.splice(0)) if (!/attempt to cancel a touch/.test(p) && (!offline || !/Failed to load resource|request failed|Failed to fetch/.test(p))) report(p);
  }
  await s.context.setOffline(false).catch(() => {}); await s.close(); return { found: [...found.values()], undone: heard };
}

const server = await startServer(+opt('port', 0)), browser = await launch({ local: true }), all = new Map(); let at = FIRST, undone = 0; const began = Date.now();
await Promise.all(Array.from({ length: Math.min(2, +opt('jobs', 2)) }, async () => {
  while (at < FIRST + SEEDS) {
    const seed = at++; let r; try { r = await walk(browser, server.base, seed); } catch (e) { r = { found: [{ seed, step: 0, what: 'the walk itself failed: ' + e.message.split('\n')[0], trail: [] }], undone: 0 }; }
    undone += r.undone; for (const f of r.found) { const k = kindOf(f.what); all.has(k) ? all.get(k).also.push(f.seed) : (all.set(k, { ...f, also: [] }), console.log(`\nseed ${f.seed}, step ${f.step}: ${f.what}\n   ${f.trail.join('\n   ')}`)); }
  }
}));
await browser.close(); await server.stop();
console.log(`\nmonkey: ${SEEDS} walks of ${STEPS} steps, ${undone} undone, ${all.size} different problems${[...all.values()].map((f) => f.also.length ? ` (seed ${f.seed}: also ${f.also.join(', ')})` : '').join('')}, in ${((Date.now() - began) / 1000).toFixed(0)}s`);
process.exit(all.size ? 1 : 0);
