// Honors-limit ("curve") status from the catalog flag and seat cap. Rule: Office of the Registrar, Fall 2025 onward.
export function honorsStatus(o) { // -> {k:'none'|'cap'|'maybe'|'unknown', short, long}
  if (o.t < '202503') return { k: 'unknown', short: 'No limit then', long: 'This term came before the 40% Honors limit began in Fall 2025.' };
  if (o.gm === 3) return { k: 'none', short: 'Credit/fail', long: 'This course is credit/fail, so the Honors limit does not matter.' };
  if (o.hl === 1) return { k: 'cap', short: '40% Honors cap', long: 'YLS:Courses says the Honors limit will apply, even if 15 or fewer students enroll.' };
  if (o.cap && o.cap <= 15 && o.hl === 2) return { k: 'maybe', short: 'Usually no Honors cap', long: 'It seats 15 or fewer. Courses this small are usually exempt from the 40% Honors limit, but it depends on enrollment at the end of add/drop and on the instructor’s choice, so confirm on YLS:Courses. SAW grades are exempt.' };
  if (o.cap && o.cap > 15) return { k: 'cap', short: '40% Honors cap likely', long: `It seats ${o.cap}. If more than 15 students enroll, at most 40% can receive Honors.` };
  return { k: 'unknown', short: 'Honors cap not stated', long: 'The catalog does not say whether the 40% Honors limit applies.' };
}
