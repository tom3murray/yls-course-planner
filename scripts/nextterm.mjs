// Which semester the site plans, and when it moves on to the following one. Decided at every reading, so nobody has to switch anything.
//  1. A new fall or spring term must be posted for the most part: 60% of the usual number of classes. Or 40%, once the classes of the term before it have ended.
//  2. Never while students can still add or drop classes of the semester they are in.
//  3. Never back: a term that the site has moved on to stays, also when the school takes some of its classes down again for a while.
// A summer term is announced only.
const isMain = (t) => /0[13]$/.test(t.term), median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0;
/** terms: [{term, label, n}] with at least one listed class, by term. calendar: {code: dates}. was: the semester planned so far, if known. day: YYYY-MM-DD at Yale.
 *  -> {next, use: [codes the site plans and estimates with], posting: [{code, label, count, usual?, from?}]}. from: posted well enough, and waits for add/drop to end on that day. */
export function chooseNext(terms, calendar, was, day) {
  const mains = terms.filter(isMain), usual = median(mains.slice(-7, -1).map((t) => t.n)), use = [], wait = new Map(); // against the last few years only
  mains.forEach((t, i) => {
    const before = mains[i - 1]; if (i < mains.length - 2 || !before || t.term <= (was ?? '')) return use.push(t.term); // the newest two can be half posted
    const cal = calendar[before.term] ?? {}, y = before.term.slice(0, 4), fall = before.term.endsWith('03'), ended = (cal.end ?? y + (fall ? '-12-05' : '-04-27')) < day, until = cal.adddrop?.[1] ?? y + (fall ? '-09-05' : '-01-28');
    if (t.n < usual * (ended ? 0.4 : 0.6)) return; if (day <= until) return wait.set(t.term, until); use.push(t.term);
  });
  const next = use.at(-1); return { next, use, posting: terms.filter((t) => !use.includes(t.term) && (t.term > next || (!isMain(t) && t.term.slice(0, 4) >= next.slice(0, 4)))).map((t) => ({ code: t.term, label: t.label, count: t.n, ...(wait.has(t.term) && { from: wait.get(t.term) }) })) };
}
