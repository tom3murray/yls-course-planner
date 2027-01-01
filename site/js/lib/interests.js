// What a student types under "Interested in", as topics with the classes of the coming term. The builder and the replacements under Bidding both read it here.
import { aboutWords, WEAK } from './suggest.js';
import { loadDesc } from './data.js';
import { asks, isTopic, norm } from './search.js';

/** "immigration housing" are two interests, "corporate finance" is one: a phrase stays whole when it is a known topic, a professor, the words of one title, when a class answers to all of it (also with a slip, "proffessional responsibility"), or when three classes describe themselves that way (about(phrase) -> how many).
 *  Otherwise it is divided, and only where every part finds something. */
export function splitInterests(text, { D, S, about = () => 0 }) {
  const term = D.next, strong = (l) => l.filter((w) => !WEAK.test(norm(w))), titled = (l) => { const w = strong(l).map(norm); return w.length > 0 && D.groups.some((g) => { const t = norm(g.title).split(' '); return w.every((x) => t.some((y) => (x.length > 2 ? y.startsWith(x.replace(/s$/, '')) : y === x))); }); };
  const known = (l) => asks(l.join(' ')).is.length > 0 || isTopic(l.join(' ')) || S.people(l.join(' ')).length > 0 || titled(l);
  const divide = (t) => {
    const all = t.split(/\s+/), out = []; if (strong(all).length < 2 || known(all) || S.offerings(term, t)?.length || about(t) > 2) return [t];
    for (let i = 0; i < all.length;) {
      let n = Math.min(4, all.length - i); while (n > 1 && !(strong(all.slice(i, i + n)).length && known(all.slice(i, i + n)))) n--;
      const part = all.slice(i, i + n); i += n; if (strong(part).length) out.push(part.join(' ')); else if (out.length) out.push(`${out.pop()} ${part.join(' ')}`);
    }
    return out.length > 1 && out.every((x) => S.offerings(term, x)?.length || S.people(x).length) ? out : [t];
  };
  const parts = text.split(/[,;]/).map((w) => w.trim()).flatMap((t) => (S.offerings(term, t)?.length || !/ (and|or) /i.test(t) ? [t] : t.split(/ (?:and|or) /i))).map((w) => w.trim()).filter((w) => w.length > 1);
  return [...new Set(parts.flatMap(divide))].slice(0, 5);
}
/** A reader of interests: read(text) -> [{word, says?, crns: best first, told: those found by their description only, near: what Courses shows under "Related to", which is no answer but comes before a class on something else, work, wait}]. work: it asks for a way to finish or to be graded and for no subject, so every such class answers it. onRead is called when the descriptions are in, and then the same text may have more. */
export function interests({ D, S, onRead }) {
  const term = D.next, texts = new Map(); let desc = null; const offs = D.byTerm.get(term) ?? [];
  const load = () => { desc ??= loadDesc(term).then((d) => { desc = d; onRead(); }, () => { desc = {}; }); }, about = (t) => (desc && !desc.then ? aboutWords(t, offs, desc).length : 0);
  // What fits a word is what the search of Courses finds for it, by title and then by description, so that the two pages never differ. A single mention, such as an optional film series, is shown there with its words and builds no schedule here.
  return (text) => splitInterests(text ?? '', { D, S, about }).map((word) => {
    const { is, rest } = asks(word), work = is.length > 0 && !rest, crns = (S.well(term, word) ?? []).slice(0, work ? 200 : 40).map((o) => o.crn); if (/\s/.test(word)) load();
    if (S.wantsDesc(word) && !texts.has(word)) { texts.set(word, null); S.searchDesc([term], word).then((l) => l.filter((y) => y.n > 1).slice(0, 40).map((y) => y.o.crn), () => []).then((l) => { texts.set(word, l); onRead(); }); }
    const told = (texts.get(word) ?? []).filter((x) => !crns.includes(x)); const close = work ? [] : (S.offerings(term, word) ?? []).filter((o) => S.loose(word, term).has(o)).map((o) => o.crn).filter((x) => !crns.includes(x) && !told.includes(x)); return { word, says: S.goal(word) || undefined, crns: [...crns, ...told], told, near: close, work, wait: texts.get(word) === null };
  });
}
