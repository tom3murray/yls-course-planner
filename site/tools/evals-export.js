// YLS Course Planner: export course evaluations for your own private use.
// 1. Sign in at https://oce.law.yale.edu/ until you see the evaluation search page.
// 2. Open the browser console (Chrome: View > Developer > JavaScript Console), paste this whole file, press Enter.
// 3. Pick quick or full in the panel, then download the file and load it in the planner.
// It only reads pages you can already see, never collects written comments, and sends nothing anywhere else.
(() => {
  const SAVE = 'ylsPlannerEvals.v1', PARALLEL = 3;
  const form = document.forms[0];
  if (!form || !form.elements.txtCourseTitle) { alert('This is not the evaluations search page. Sign in at https://oce.law.yale.edu/ first, then run the script again.'); return; }
  document.getElementById('yls-export')?.remove();

  const load = () => { try { return JSON.parse(localStorage.getItem(SAVE)) || {}; } catch { return {}; } };
  let saved = load(), stop = false, running = false, canSave = true;
  const keep = () => { try { localStorage.setItem(SAVE, JSON.stringify(saved)); } catch { canSave = false; } };
  const forget = () => { try { localStorage.removeItem(SAVE); } catch {} };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // Six terms back (two academic years), as YYYY01 spring or YYYY03 fall.
  const now = new Date();
  const minTerm = now.getFullYear() - 2 + (now.getMonth() < 6 ? '01' : '03');

  const el = (tag, text, css) => { const e = document.createElement(tag); if (text) e.textContent = text; if (css) e.style.cssText = css; return e; };
  const BTN = 'font:600 15px system-ui;padding:10px 14px;margin:6px 8px 0 0;border:1px solid #00356b;border-radius:8px;background:#00356b;color:#fff;cursor:pointer';
  const box = el('div', '', 'position:fixed;z-index:2147483647;top:16px;right:16px;width:min(420px,calc(100vw - 32px));box-sizing:border-box;background:#fff;color:#14181f;border:2px solid #00356b;border-radius:12px;padding:16px;font:15px/1.45 system-ui;box-shadow:0 8px 30px rgba(0,0,0,.25)');
  box.id = 'yls-export';
  const status = el('p', 'Quick: summary scores for every evaluated course. Full: also workload and response counts since ' + minTerm + ' (much slower). Keep this tab open. If it stops, run the script again to resume.');
  status.setAttribute('role', 'status');
  const bar = el('progress', '', 'width:100%;display:none'), buttons = el('div');
  const button = (text, fn) => { const b = el('button', text, BTN); b.type = 'button'; b.onclick = fn; return b; };
  box.append(el('strong', 'YLS Course Planner export'), status, bar, buttons);
  document.body.append(box);

  const page = async (url, opts) => {
    for (let a = 0; ; a++) {
      try {
        const r = await fetch(url, { credentials: 'include', ...opts });
        if (!r.ok) throw new Error('The site answered ' + r.status);
        return new DOMParser().parseFromString(await r.text(), 'text/html');
      } catch (e) { if (a >= 2) throw e; await wait(1500 * (a + 1)); }
    }
  };
  const post = (doc, extra, drop) => {
    const fd = new URLSearchParams();
    for (const e of doc.forms[0].elements) { if (!e.name || e.type === 'submit' || e.type === 'button' || (e.type === 'checkbox' && !e.checked)) continue; fd.set(e.name, e.value); }
    for (const [k, v] of Object.entries(extra)) fd.set(k, v);
    if (drop) fd.delete(drop);
    return page('/', { method: 'POST', body: fd });
  };
  const rowsOf = (doc) => [...doc.querySelectorAll('table tr')].flatMap((tr) => {
    const m = tr.querySelector('a[href*="crn="]')?.getAttribute('href').match(/crn=(\d+).*termCode=(\d+)/i);
    const td = [...tr.children].map((c) => c.textContent.trim());
    return m && td.length >= 7 ? [{ crn: m[1], termCode: m[2], title: td[0], instructors: td[1], semester: td[2], classTime: td[4], profRating: td[5], pctRecommend: td[6] }] : [];
  });

  async function getIndex() {
    if (saved.index && Date.now() - saved.indexAt < 7 * 864e5) return saved.index;
    status.textContent = 'Loading the list of evaluated courses…';
    let doc = await post(document, { ddlTerms: form.elements.ddlTerms.options[0].value, txtInstructorName: '', txtCourseTitle: '', SearchButton: 'Search' });
    const index = rowsOf(doc);
    for (let n = 2; !stop && [...doc.querySelectorAll('a[href*="Page$"]')].some((a) => a.getAttribute('href').includes('Page$' + n + "'")); n++) {
      doc = await post(doc, { __EVENTTARGET: 'grdCourses', __EVENTARGUMENT: 'Page$' + n }, 'SearchButton');
      const rows = rowsOf(doc);
      if (!rows.length) throw new Error('A page of the list came back empty. You may have been signed out.');
      index.push(...rows);
      status.textContent = 'Loading the list: page ' + n + ', ' + index.length + ' courses so far.';
    }
    if (!index.length) throw new Error('No courses were found. Make sure you are signed in, then reload the page and try again.');
    if (!stop) { saved.index = index; saved.indexAt = Date.now(); keep(); }
    return index;
  }

  async function getDetails(index) {
    const all = index.filter((r) => r.termCode >= minTerm && r.classTime && r.classTime !== 'No Data');
    const details = (saved.details ??= {});
    const queue = all.filter((r) => !details[r.crn + '_' + r.termCode]);
    let done = all.length - queue.length, missed = 0, streak = 0;
    bar.style.display = 'block'; bar.max = all.length || 1; bar.value = done;
    const worker = async () => {
      while (queue.length && !stop) {
        const r = queue.shift();
        try {
          const doc = await page('/CourseEvaluations_review.aspx?crn=' + r.crn + '&termCode=' + r.termCode);
          const text = doc.body.textContent;
          const enrollments = text.match(/Number of Enrollments:\s*(\d+)/)?.[1], responses = text.match(/Number of Responses:\s*(\d+)/)?.[1];
          if (!enrollments) throw new Error('empty page');
          const questions = {};
          // Only the numeric summary table is read. The comments table is left alone.
          for (const tr of doc.querySelectorAll('#grdResponses tr')) { const td = [...tr.children].map((c) => c.textContent.trim()); if (td.length >= 3 && /^\d$/.test(td[0])) questions['Q' + td[0]] = td[2]; }
          details[r.crn + '_' + r.termCode] = { crn: r.crn, termCode: r.termCode, enrollments, responses, questions };
          streak = 0;
        } catch { missed++; if (++streak >= 12) { stop = true; throw new Error('Many pages in a row did not load. You may have been signed out. Sign in again and rerun the script to resume.'); } }
        done++; bar.value = done;
        status.textContent = 'Course details: ' + done + ' of ' + all.length + (missed ? ' (' + missed + ' did not load)' : '') + '.';
        if (done % 20 === 0) keep();
        await wait(150);
      }
    };
    try { await Promise.all(Array.from({ length: PARALLEL }, worker)); } finally { keep(); }
    return details;
  }

  function finish(index, details, note) {
    const out = JSON.stringify({ exportedAt: new Date().toISOString(), minTerm, index, details });
    window.__ylsExport = { status: 'done', out };
    status.textContent = note + ' ' + index.length + ' courses, ' + Object.keys(details).length + ' with details.';
    buttons.replaceChildren(button('Download file', () => {
      const a = el('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'application/json' })); a.download = 'yls_evals_export.json';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      forget(); saved = {};
      status.textContent = 'Saved to your Downloads folder. Load it in the planner, then close this tab.';
    }), button('Close', () => box.remove()));
  }

  async function run(full) {
    if (running) return;
    running = true; stop = false; bar.style.display = 'none';
    buttons.replaceChildren(button('Stop', () => { stop = true; status.textContent = 'Stopping…'; }));
    try {
      const index = await getIndex();
      const details = full && !stop ? await getDetails(index) : {};
      if (stop) {
        status.textContent = 'Stopped.' + (canSave ? ' Run it again to resume.' : '');
        buttons.replaceChildren(button('Resume', () => run(full)));
        if (saved.index) buttons.append(button('Use what is collected', () => finish(saved.index, saved.details || {}, 'Partial export.')));
      } else finish(index, details, full ? 'Full export ready.' : 'Quick export ready.');
    } catch (e) {
      status.textContent = e.message + (canSave ? ' Progress is kept.' : '');
      buttons.replaceChildren(button('Try again', () => run(full)));
    } finally { running = false; }
  }

  buttons.append(button('Quick export', () => run(false)), button('Full export', () => run(true)), button('Start over', () => { forget(); saved = {}; status.textContent = 'Saved progress cleared. Choose an export.'; }), button('Close', () => box.remove()));
})();
