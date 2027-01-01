// The address of Courses holds the words and the filters, such as #/courses/plan=in&size=small, so that a list can be shared and Back returns to it.
/** f: the filters that differ from `empty`, as text. '' when there are none. */
export function toAddress(f, empty) {
  const p = new URLSearchParams(); for (const [k, none] of Object.entries(empty)) { const v = f[k]; if (Array.isArray(v) ? v.length : v && v !== none) p.set(k, Array.isArray(v) ? v.join('.') : v === true ? '1' : v); }
  return p.toString();
}
const OLD_SIZES = { mid: ['to30', 'to60'], large: ['to60', 'over60'], huge: ['over60'] }; // 16 to 40, 41 to 80 and over 80 in links made before 2027: the sizes that hold them
/** The filters in an address, or null when it names none. Anything that is not a choice here is left out. valid: (key, value) -> is it one? */
export function fromAddress(hash, empty, valid) {
  const text = (hash.split('/')[2] ?? '').replace(/\bplan=room\b/, 'plan=in').replace(/\bsmall=1\b/, 'size=small').replace(/\bkind=(bl\.)?clinic\b/, 'part=clinic').replace(/\bkind=(bl\.)?rg\b/, 'part=group').replace(/\bwhen=([a-z.]*)\breg\b/, 'reg=1&when=$1'); // as older links say it
  if (!text.includes('=')) return null; const out = {};
  for (const [k, v] of new URLSearchParams(text)) if (Object.hasOwn(empty, k)) {
    const none = empty[k]; if (k === 'q') out.q = v.slice(0, 200); else if (none === false) out[k] = v === '1';
    else if (Array.isArray(none)) out[k] = [...new Set(v.split('.').flatMap((x) => (k === 'size' && Object.hasOwn(OLD_SIZES, x) ? OLD_SIZES[x] : x)))].map((x) => (/^\d+$/.test(x) ? +x : x)).filter((x) => valid(k, x)); else if (valid(k, v)) out[k] = v;
  }
  // The hours had their place among the days until 2027: 600 was "before 10 AM", and 900, 960 and 1080 "after 3, 4 and 6 PM".
  const old = (/\boff=([\d.]+)/.exec(text)?.[1] ?? '').split('.').map(Number).filter((x) => x > 7); if (old.length && Object.hasOwn(empty, 'from')) { const a = old.filter((x) => x === 600), b = old.filter((x) => x >= 900 && x <= 1080); if (a.length) out.from = a; if (b.length) out.until = [Math.min(...b)]; }
  return { ...empty, ...out };
}
/** What is left of the filters once the purpose of a link is over (#/next/crim, and then back to Courses by its tab). came: what the link set. before: what was on before it. What the student changed since then stays. */
export const afterLink = (now, came, before) => Object.fromEntries(Object.keys(now).map((k) => [k, String(now[k]) === String(came[k]) ? before[k] : now[k]]));
