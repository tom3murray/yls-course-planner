// What a student types under "Interested in", as topics with the classes of the coming term. The builder and the replacements under Bidding both read it here.
import { aboutWords, WEAK } from './suggest.js';
import { loadDesc } from './data.js';
import { asks, isTopic, norm } from './search.js';

// What people write around an interest: "something with tech", "helping families", "I like tax".
const LEAD = /^(and|or|then|plus|also|both|maybe|mostly|i|i m|im|am|like|love|want|would|to|learn|do|be|something|anything|classes|courses|interested|in|about|on|with|for|help|helping|work|working|professor|prof) /, TAIL = / (people|stuff|things?|classes|courses|related)$/;
// Words that go with the word before or after them: "climate litigation" is one interest.
const JOINED = /^(litigation|litigators?|litigating|justice|history|theory|philosophy|policy|regulation|finance|politics|government|international|global|constitutional|criminal|corporate|federal|legal|public|social|political|economics|writing|negotiations?|trials?|appeals?|appellate)$/;
/** "immigration housing" are two interests, "corporate finance" is one: a phrase stays whole when it is a known topic, a professor, the words of one title, when a class answers to all of it (also with a slip, "proffessional responsibility"), or when three classes describe themselves that way (about(phrase) -> how many).
 *  Otherwise it is divided, and only where every part finds something. */
export function splitInterests(text, { D, S, about = () => 0 }) {
  const term = D.next, strong = (l) => l.filter((w) => !WEAK.test(norm(w))), titled = (l) => { const w = strong(l).map(norm); return w.length > 0 && D.groups.some((g) => { const t = norm(g.title).split(' '); return w.every((x) => t.some((y) => (x.length > 2 ? y.startsWith(x.replace(/s$/, '')) : y === x))); }); };
  const known = (l) => asks(l.join(' ')).is.length > 0 || isTopic(l.join(' ')) || S.people(l.join(' ')).length > 0 || titled(l);
  const finds = (t) => (S.well(term, t) ?? []).map((o) => o.crn), bare = (t) => t.split(/\s+/).filter((w) => !WEAK.test(norm(w))).length > 0, differ = (l) => new Set(l.map((t) => finds(t).sort().join())).size === l.length;
  const titles = D.groups.map((g) => ` ${norm(g.title)} `), whole = (t) => isTopic(t) || titles.some((x) => x.includes(` ${norm(t)}`)); // a topic, or words that stand side by side in a title
  // Without what was written around it, when nothing is found with it.
  const plain = (t) => { if (S.offerings(term, t)?.length && !/^(and|or|then|plus|also|both) /i.test(t)) return t; let x = norm(t); for (let was = ''; was !== x;) { was = x; x = x.replace(LEAD, '').replace(TAIL, ''); } return x !== norm(t) && bare(x) && finds(x).length ? x : t; };
  /** "tax and business law" is two interests, "Law and Economics" is one: "and" divides where both sides find classes, and not the same ones. */
  const atAnd = (t) => { if (whole(t) && finds(t).length) return [t]; const l = t.split(/ (?:and|or|plus|then) | ?[&/+] ?/i).map((w) => plain(w.trim())); return l.length > 1 && (l.every((w) => bare(w) && (finds(w).length || S.people(w).length)) || !S.offerings(term, t)?.length) ? (differ(l) ? l : l.slice(0, 1)) : [t]; };
  /** "tax business law": topics side by side, with nothing left over. */
  const topics = (t) => { const w = t.split(/\s+/), out = []; if (w.length < 2 || whole(t) || w.some((x) => JOINED.test(norm(x)))) return null; for (let i = 0; i < w.length;) { let n = Math.min(4, w.length - i); while (n && !isTopic(w.slice(i, i + n).join(' '))) n--; if (!n) return null; out.push(w.slice(i, i + n).join(' ')); i += n; } return out.length > 1 && out.every((x) => finds(x).length) && differ(out) ? out : null; };
  const divide = (t) => {
    const two = topics(t); if (two) return two;
    const all = t.split(/\s+/), out = []; if (strong(all).length < 2 || known(all) || S.offerings(term, t)?.length || about(t) > 2) return [t];
    for (let i = 0; i < all.length;) {
      let n = Math.min(4, all.length - i); while (n > 1 && !(strong(all.slice(i, i + n)).length && known(all.slice(i, i + n)))) n--;
      const part = all.slice(i, i + n); i += n; if (strong(part).length) out.push(part.join(' ')); else if (out.length) out.push(`${out.pop()} ${part.join(' ')}`);
    }
    return out.length > 1 && out.every((x) => S.offerings(term, x)?.length || S.people(x).length) ? out : [t];
  };
  const parts = text.split(/[,;]/).map((w) => w.trim()).map(plain).flatMap(atAnd).map((w) => w.trim()).filter((w) => w.length > 1);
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
