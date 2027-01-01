// Which semester the site plans, and when it moves on to the following one. Decided at every reading, so nobody has to switch anything.
//  1. A new fall or spring term must be posted for the most part: 60% of the usual number of classes. Or 40%, once the classes of the term before it have ended or its own bidding is two weeks away.
//  2. Never while students can still add or drop classes of the semester they are in, and never past the one that follows it, however early the school posts more.
//  3. Never back: a term that the site has moved on to stays, also when the school takes some of its classes down again for a while.
// A summer term is announced only.
const isMain = (t) => /0[13]$/.test(t.term), median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0, before = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
/** terms: [{term, label, n}] with at least one listed class, by term. calendar: {code: dates}. was: the semester planned so far, if known. day: YYYY-MM-DD at Yale. enroll: {code: {bidding}}, the days of bidding.
 *  -> {next, use: [codes the site plans and estimates with], posting: [{code, label, count, usual?, from?}]}. from: posted well enough, and waits for add/drop to end on that day. */
export function chooseNext(terms, calendar, was, day, enroll = {}) {
  const y = +day.slice(0, 4), fall = (t) => t.endsWith('03'), closes = (t) => calendar[t]?.adddrop?.[1] ?? enroll[t]?.adddrop?.[1] ?? t.slice(0, 4) + (fall(t) ? '-09-05' : '-01-31');
  const now = [`${y}01`, `${y}03`].find((t) => day <= closes(t)) ?? `${y + 1}01`, after = fall(now) ? `${+now.slice(0, 4) + 1}01` : now.slice(0, 4) + '03'; // the last semester that can be planned today, and the one after it
  const bids = (t) => { const last = enroll[t] ?? Object.entries(enroll).filter(([k, x]) => x.bidding && fall(k) === fall(t)).at(-1)?.[1]; return last?.bidding && (fall(t) ? t.slice(0, 4) : +t.slice(0, 4) - 1) + last.bidding[0].slice(4); }; // the day, or the usual one
  const all = terms.filter(isMain), usual = median(all.slice(-7, -1).map((t) => t.n)), mains = all.filter((t) => t.term <= now || t.term <= (was ?? '')), use = []; // against the last few years only
  mains.forEach((t, i) => {
    const prev = mains[i - 1]?.term; if (i < mains.length - 2 || !prev || t.term <= (was ?? '')) return use.push(t.term); // the newest two can be half posted
    const ended = (calendar[prev]?.end ?? prev.slice(0, 4) + (fall(prev) ? '-12-05' : '-04-27')) < day, opens = bids(t.term);
    if (t.n >= usual * (ended || (opens && day >= before(opens, 14)) ? 0.4 : 0.6)) use.push(t.term);
  });
  const next = use.at(-1), waits = (t) => t.term === after && t.n >= usual * 0.6;
  return { next, use, posting: terms.filter((t) => !use.includes(t.term) && (t.term > next || (!isMain(t) && t.term.slice(0, 4) >= next.slice(0, 4)))).map((t) => ({ code: t.term, label: t.label, count: t.n, ...(waits(t) && { from: closes(now) }) })) };
}
