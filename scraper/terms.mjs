// Which semester is it? Our own code is always 202701 (spring), 202702 (summer) or 202703 (fall). The catalog's code may take any form:
// it is kept beside ours as `yale`, and only ever used to ask the catalog and to link to it. The label ("Spring 2027") decides.
const S = { spring: '01', summer: '02', fall: '03', autumn: '03' }, NAME = { '01': 'Spring', '02': 'Summer', '03': 'Fall' };
export const labelOf = (code) => `${NAME[code.slice(4)]} ${code.slice(0, 4)}`;
/** Today's format of the catalog's code, which is also ours. */
export const isCode = (v) => /^20\d\d0[1-3]$/.test(String(v ?? ''));
const near = (code, now) => { const y = +code.slice(0, 4), n = new Date(now).getFullYear(); return y >= 2000 && y <= n + 2; };
/** Text that could name a semester or session. */
export const termLike = (s) => typeof s === 'string' && s.length <= 40 && /\b(20)?\d\d\b/.test(s) && /\b(spring|summer|fall|autumn|winter|intersession|inter-?term|j-?term|january|term|semester|session|academic|year)\b|^\W*20\d\d\s*[-–/]\s*(20)?\d\d\W*$/i.test(s);

/** "Spring 2027", "Fall Term 2027", "2027 Fall", "Fall '27", "Spring 2026-27" -> our code, or null when the label does not name exactly one semester. */
export function placeLabel(label) {
  const s = String(label ?? '').replace(/[\u00a0\s]+/g, ' ').trim(); if (s.length > 40) return null;
  const seasons = [...new Set((s.match(/\b(spring|summer|fall|autumn)(?=\b|\d|_)/gi) ?? []).map((x) => S[x.toLowerCase()]))];
  if (seasons.length !== 1 || /winter|intersession|inter-?term|j-?term/i.test(s)) return null;
  // An academic year: its fall is in the first year, its spring and summer in the second.
  const two = s.match(/(20\d\d)\s*[-–/]\s*(?:20)?(\d\d)(?!\d)/);
  if (two) return +two[2] === (+two[1] + 1) % 100 ? (seasons[0] === '03' ? +two[1] : +two[1] + 1) + seasons[0] : null;
  const years = [...new Set(s.match(/(?<!\d)20\d\d(?!\d)/g) ?? [])], short = s.match(/['’‘](\d\d)(?!\d)/) ?? s.match(/(?<![\d-])(\d\d)$/);
  return years.length === 1 ? years[0] + seasons[0] : !years.length && short ? '20' + short[1] + seasons[0] : null;
}
const plain = (label, code) => String(label ?? '').replace(/\b(term|semester)\b/gi, '').replace(/\s+/g, ' ').trim().toLowerCase() === labelOf(code).toLowerCase();

/**
 * rows: [{id, label, yale}] as the menu lists them -> {terms: [{id, code, label, yale?}], unknown: [label], notes: [text]}.
 * `yale` is there only when it differs from our code. No row is dropped without a word: what cannot be placed is in `unknown`.
 */
export function placeTerms(rows, now = Date.now()) {
  const notes = [], unknown = [], disputed = [], by = new Map();
  const say = (r) => r.label || r.yale || `number ${r.id}`, set = (r, code) => by.set(code, [...(by.get(code) ?? []), { ...r, at: code }]);
  // Code and label disagree in one entry and agree in most others: one of them is a typing error, and nobody can say which.
  const pairs = rows.map((r) => [placeLabel(r.label), isCode(r.yale) ? r.yale : null]).filter(([l, c]) => l && c && near(l, now) && near(c, now)), agree = pairs.filter(([l, c]) => l === c).length > pairs.length / 2;
  for (const r of rows) {
    const l = placeLabel(r.label), c = isCode(r.yale) ? r.yale : null, ok = l && near(l, now), fits = c && near(c, now);
    // Another word for a session ("Winter 2028") is not overruled by a code that looks like ours.
    if (agree && ok && fits && l !== c) {
      const sure = (x) => pairs.some(([a, b]) => a === x && b === x); if (sure(l) && !sure(c)) { notes.push(`Two entries of the term menu are called ${labelOf(l)}. The one with code ${c} was read as ${labelOf(c)}.`); set(r, c); continue; }
      unknown.push(`${r.label}" with the code "${c}`); if (!sure(l)) disputed.push({ id: String(r.id ?? c), code: l, label: labelOf(l), yale: c }); continue;
    }
    const code = ok ? l : !l && r.label && termLike(r.label) ? null : fits ? c : null;
    if (!code) { unknown.push(say(r)); continue; }
    if (l && c && l !== c) notes.push(ok ? `The term menu calls code ${c} "${r.label}". The label was followed.` : `The term menu says "${r.label}", which cannot be right. Its code ${c} was followed.`);
    set(r, code);
  }
  // Two entries for one semester: never merged. The one that says it most plainly stays.
  const terms = [];
  for (const [code, l] of [...by]) {
    l.sort((a, b) => (b.yale === code) - (a.yale === code) || plain(b.label, code) - plain(a.label, code));
    for (const r of l.slice(1)) {
      if (isCode(r.yale) && r.yale !== code && near(r.yale, now) && !by.has(r.yale)) { by.set(r.yale, [r]); terms.push({ ...r, at: r.yale }); notes.push(`Two entries of the term menu are called ${labelOf(code)}. The one with code ${r.yale} was read as ${labelOf(r.yale)}.`); }
      else unknown.push(`${say(r)} (a second entry for ${labelOf(code)}${r.yale ? `, code ${r.yale}` : ''})`);
    }
    terms.push(l[0]);
  }
  return { terms: terms.map(({ id, yale, at }) => ({ id: String(id ?? yale ?? at), code: at, label: labelOf(at), ...(yale && yale !== at ? { yale: String(yale) } : {}) })), unknown, notes, disputed };
}

/** Terms worth reading. Semesters from before our record began are left out: suddenly listed again, they would pass for news and skew every count. */
export function inRecord(terms, stored) { const first = [...stored].sort()[0]; return first ? terms.filter((t) => t.code >= first) : terms; }
/** The catalog's code for a term, to ask it or to link to it. */
export const yaleCode = (t) => t.yale ?? t.code;
/** A code seen in the catalog -> ours, or null. */
export const ourCode = (seen, terms) => { const s = String(seen ?? ''); return terms.find((t) => yaleCode(t) === s)?.code ?? (isCode(s) && !terms.some((t) => t.yale && t.code === s) ? s : null); };

export const LINK = 'https://courses.law.yale.edu/CourseDetailPage?TermCode={term}&CRN={crn}';
/** A usable address for one class, on Yale and with both blanks. Anything else is refused. */
export function goodLink(s) {
  try { const u = new URL(s), h = u.hostname; return s.length <= 300 && u.protocol === 'https:' && !u.username && !u.port && (h === 'yale.edu' || h.endsWith('.yale.edu')) && s.split('{term}').length === 2 && s.split('{crn}').length === 2 && !/[\s<>"'\\]/.test(s); } catch { return false; }
}
/** The links to classes on the catalog's page -> one pattern they all share, or null. */
export function linkPattern(hrefs) {
  const all = new Set(hrefs.map((h) => String(h).replace(/([?&]CRN=)\d+/i, '$1{crn}').replace(/([?&]TermCode=)[^&#]+/i, '$1{term}')));
  return all.size === 1 && goodLink([...all][0]) ? [...all][0] : null;
}
/** What the site needs to link to a class: {link, codes?}. codes: our term -> the catalog's, only where they differ. */
export function catalogOf(status) {
  const codes = Object.fromEntries((status?.terms ?? []).filter((t) => t.yale && t.yale !== t.code && /^[\w .-]{1,20}$/.test(t.yale)).map((t) => [t.code, t.yale]));
  return { link: goodLink(status?.link) ? status.link : LINK, ...(Object.keys(codes).length ? { codes } : {}) };
}
