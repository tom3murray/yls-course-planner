// "Paste a list or transcript": what was pasted is read here, in the browser. It is never put on the page, kept or sent; only the courses it names are, once the student says so.
import { h, mountIn, toast } from '../lib/dom.js';
import { termLabel } from '../lib/format.js';
import * as P from '../lib/planops.js';
import * as N from '../lib/nextterm.js';
import { readPaste } from '../lib/paste.js';

const btn = (cls, text, onClick, props) => h('button.btn' + cls, { type: 'button', onClick, ...props }, text);
const count = (n) => `${n} ${n === 1 ? 'class' : 'classes'}`;

export function openPaste({ term, terms, D, store, search, open, secText, back }) {
  const s = store.get(), first = P.isTransfer(s) ? null : s.profile.start, touch = matchMedia('(pointer:coarse)').matches, body = h('div.stack.plan-paste'); let close;
  const box = h('textarea.input', { rows: 7, 'aria-label': 'Your past classes', 'aria-describedby': 'paste-how', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', placeholder: `${termLabel(terms.filter((t) => t < D.next).at(-1) ?? term)}\nEvidence\nAdministrative Law`, onPaste: (e) => { // a list is read at once, so that a transcript never stands on the page with its grades
    const text = e.clipboardData?.getData('text/plain') ?? ''; if (!/\n|\t|\d{5}/.test(text.trim())) return; e.preventDefault(); read(`${box.value}\n${text}`); } });
  const problem = h('p.plan-paste-no', { role: 'alert' });
  function ask() {
    problem.textContent = ''; box.value = '';
    mountIn(body, h('p', { id: 'paste-how', tabindex: '-1' }, 'Copy your unofficial transcript, or type your classes under each term. It is read only on this device, and grades are thrown away.'), box, problem,
      h('div.plan-pickfoot', btn('', 'Back', () => { close(); back(); }), h('span.grow'), btn('.primary', 'Find my classes', () => read(box.value)))); (touch ? body.firstChild : box).focus({ preventScroll: true }); // on a phone the keyboard waits for a tap
  }
  function read(text) {
    const got = readPaste(text, { D, search, term, terms, start: P.isTransfer(s) ? String(s.profile.start - 100) : s.profile.start, first });
    if (!got.found.length) { box.value = ''; problem.textContent = ''; problem.textContent = `No past classes found.${got.outside ? ' Transfer credit goes under Change my year, at the top of My plan.' : ' Put each class on its own line, under its term.'}`; box.focus(); return; }
    show(got);
  }
  function show({ found, left, outside }) {
    const on = new Set(found), add = btn('.primary', '', save), label = () => { add.textContent = on.size ? `Add ${count(on.size)}` : 'Choose a class'; add.disabled = !on.size; }; label();
    const row = (x) => { const secs = P.sections(x.g, x.term, D), one = secs.find((o) => o.crn === x.crn), g = D.group.get(x.g);
      return h('li', h('label', h('input', { type: 'checkbox', checked: true, onChange: (e) => { e.target.checked ? on.add(x) : on.delete(x); label(); } }), h('span', h('strong', g.title), x.said && h('span.muted.small', `You wrote “${x.said}”`), one && h('span.muted.small', one.prof.join(', ') || 'Professor not posted'))),
        !one && secs.length > 1 && x.term !== first && h('select.input.plan-sec', { 'aria-label': 'Your professor for ' + g.title, onChange: (e) => { x.crn = e.target.value || undefined; } }, h('option', { value: '' }, 'Choose your professor'), secs.map((o) => h('option', { value: o.crn }, secText(o))))); };
    const h2 = h('p', { tabindex: '-1' }, `Found ${count(found.length)}. Clear any that are wrong.`);
    mountIn(body, h2, [...new Set(found.map((x) => x.term))].map((t) => h('section', h('h3', termLabel(t)), h('ul', found.filter((x) => x.term === t).map(row)))),
      left.length > 0 && h('section.plan-paste-left', h('h3', 'Not added'), h('p.muted.small', 'If one counts toward your degree, add it under its term.'), h('ul', left.slice(0, 15).map((x) => h('li', h('span', x.text), h('span.muted.small', x.why))), left.length > 15 && h('li.muted', `And ${left.length - 15} more lines`))),
      outside && h('p.muted.small', 'Transfer credit goes under Change my year, at the top of My plan.'),
      h('div.plan-pickfoot', btn('', 'Start over', ask), h('span.grow'), add)); h2.focus({ preventScroll: true }); body.closest('dialog')?.scrollTo?.(0, 0);
    function save() {
      let fresh = 0; const undo = store.update('plan', (st) => { for (const t of new Set([...on].map((x) => x.term))) N.edit(st, t, D, (l) => { for (const x of on) { if (x.term !== t) continue;
        let e = l.find((y) => y.g === x.g); if (!e) { fresh++; l.push(e = { ...P.makeEntry(x.g, t, D) }); } if (x.crn) e.crn = x.crn; // what stands there already is filled in, never doubled
        const o = P.offeringOf(e, t, D), u = P.unitsOf(e, t, D); if (x.u && (o?.u2 || u.lo !== u.hi) && x.u >= u.lo && x.u <= u.hi) e.u = x.u; if (x.cf && o?.gm !== 3) e.gr = 'cf'; /* taken credit/fail, by choice */ } }); });
      close(); toast(fresh ? `${count(fresh)} added to your plan.` : 'Your plan already has all of these.', undo.was && { label: 'Undo', onClick: undo });
    }
  }
  close = open('Paste your past classes', body); ask(); return close;
}
