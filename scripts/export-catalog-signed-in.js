// For the maintainer: reads enrollment and seat caps from the signed-in YLS catalog. Not part of the public site.
// 1. In Chrome, open https://courses.law.yale.edu/, choose "Student Login", and stay on the list of courses.
// 2. Open the console (View > Developer > JavaScript Console), paste this whole file, press Enter.
// 3. Download the file, then run: node scripts/update-enrollment.mjs ~/Downloads/yls_courses_export.json
// It repeats the page's own course search for each term and keeps only term, CRN, enrollment and seats.
(async () => {
  document.getElementById('yls-export')?.remove();
  const el = (tag, text, css) => { const e = document.createElement(tag); if (text) e.textContent = text; if (css) e.style.cssText = css; return e; };
  const box = el('div', '', 'position:fixed;z-index:2147483647;top:16px;right:16px;width:min(420px,calc(100vw - 32px));box-sizing:border-box;background:#fff;color:#14181f;border:2px solid #00356b;border-radius:12px;padding:16px;font:15px/1.45 system-ui');
  box.id = 'yls-export';
  const status = el('p', 'Asking the page for its course list…'), buttons = el('div');
  const button = (text, fn) => { const b = el('button', text, 'font:600 15px system-ui;padding:10px 14px;margin:0 8px 0 0;border:0;border-radius:8px;background:#00356b;color:#fff;cursor:pointer'); b.type = 'button'; b.onclick = fn; return b; };
  box.append(el('strong', 'Enrollment export'), status, buttons); buttons.append(button('Close', () => box.remove())); document.body.append(box);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const leaf = (t) => [...document.querySelectorAll('body *')].find((e) => !e.children.length && !box.contains(e) && e.textContent.trim() === t);

  // The page's next course search shows which address, headers and form it uses.
  const proto = XMLHttpRequest.prototype, { open, send, setRequestHeader } = proto; let seen = null;
  proto.open = function (m, u) { this.ylsUrl = String(u); this.ylsHeaders = {}; return open.apply(this, arguments); };
  proto.setRequestHeader = function (k, v) { if (this.ylsHeaders) this.ylsHeaders[k] = v; return setRequestHeader.apply(this, arguments); };
  proto.send = function (body) { if (/DataActionGetCoursesPerTerm$/.test(this.ylsUrl ?? '')) seen = { url: this.ylsUrl, headers: this.ylsHeaders, body }; return send.apply(this, arguments); };
  try {
    const tab = leaf('All Courses'); if (tab) { tab.click(); await wait(2500); }
    if (!seen) document.querySelector('button[type=submit]')?.click();
    for (let i = 0; i < 60 && !seen; i++) await wait(250);
    if (!seen) throw new Error('The course list did not answer. Reload the page, wait until courses are showing, and run the script again.');
    const form = JSON.parse(seen.body), now = parseInt(form.screenData.variables.Filter.TermId, 10);
    if (!(now > 0)) throw new Error('The course list has changed, so this script no longer fits it.');
    const ask = async (id, max) => {
      const b = structuredClone(form), v = b.screenData.variables, t = String(id);
      v.Filter.TermId = t; if (v.CalendarFilter) v.CalendarFilter.TermId = t; v.List_TermId.List = [t]; v.AuxTermsList = ',' + t + ',';
      v.DropdownOptionList_TermsList.List = [{ Description: '', GroupName: '', ImageUrlOrIconClass: '', Label: '', Value: t }]; v.StartIndex = 0; v.MaxRecords = max;
      for (let a = 0; ; a++) {
        try {
          const r = await fetch(seen.url, { method: 'POST', credentials: 'include', headers: { ...seen.headers, 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(b) });
          if (!r.ok) throw new Error('The site answered ' + r.status + '.');
          return (await r.json()).data?.GetCoursesList?.CourseList?.List ?? [];
        } catch (e) { if (a >= 2) throw e; await wait(1500 * (a + 1)); }
      }
    };
    // Term numbers run in order, so look around the one on screen until several in a row are empty.
    const catalog = []; let terms = 0;
    for (let id = now + 3, empty = 0; id >= 1 && empty < 4; id--) {
      const list = (await ask(id, 1)).length ? await ask(id, 3000) : [];
      if (!list.length) { empty++; continue; }
      empty = 0; terms++;
      for (const x of list) { const s = x.STR_CourseInfoForCourseDetailForStudentWB, c = s.Course; catalog.push({ TermCode: s.Term.Code, CRN: c.CRN, Enrolled: c.Enrolled, MaxCapacity: c.MaxCapacity }); }
      status.textContent = 'Read ' + terms + ' terms, ' + catalog.length + ' classes.';
    }
    if (!catalog.some((c) => Number(c.Enrolled) > 0)) throw new Error('Every class shows 0 students, which means you are not signed in. Choose Student Login, then run the script again.');
    const out = JSON.stringify({ exportedAt: new Date().toISOString(), catalog });
    status.textContent = 'Ready: ' + catalog.length + ' classes in ' + terms + ' terms.';
    buttons.prepend(button('Download file', () => { const a = el('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'application/json' })); a.download = 'yls_courses_export.json'; a.click(); }));
  } catch (e) { status.textContent = e.message; } finally { Object.assign(proto, { open, send, setRequestHeader }); }
})();
