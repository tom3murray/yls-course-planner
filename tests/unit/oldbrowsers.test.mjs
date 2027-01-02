// Browsers of 2023: what would fail badly there, and not only look plainer. docs/LONGTERM.md, Browsers.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile, readdir } from 'node:fs/promises'; import vm from 'node:vm';
const site = new URL('../../site/', import.meta.url), read = (f) => readFile(new URL(f, site), 'utf8'), files = async (d, ext) => (await readdir(new URL(d, site), { recursive: true })).filter((f) => f.endsWith(ext)).map((f) => d + f);

const split = (s, by) => { const out = ['']; let deep = 0; for (const c of s) { if (c === '(') deep++; if (c === ')') deep--; if (c === by && !deep) out.push(''); else out[out.length - 1] += c; } return out; };
/** A value as it is in the light: the first half of each light-dark(). */
function light(v) { const i = v.indexOf('light-dark('); if (i < 0) return v; let j = i + 11; for (let d = 1; d; j++) d += { '(': 1, ')': -1 }[v[j]] ?? 0; return light(v.slice(0, i) + split(v.slice(i + 11, j - 1), ',')[0] + v.slice(j)); }
/** Every rule of a sheet: [the at-rules around it, selector, [[property, value]]]. */
function rules(css) {
  const out = [], open = []; let text = '';
  for (const c of css.replace(/\/\*[^]*?\*\//g, '')) {
    if (c === '{') { open.push(text.trim()); text = ''; } else if (c === '}') { const sel = open.pop(); if (text.trim() && sel) out.push([open.join(' '), sel, split(text, ';').filter((d) => d.trim()).map((d) => { const k = d.indexOf(':'); return [d.slice(0, k).trim(), d.slice(k + 1).trim()]; })]); text = ''; } else text += c;
  }
  return out;
}
test('where light-dark() is not known, every color has its light value', async () => {
  let n = 0;
  for (const f of await files('css/', '.css')) {
    const all = rules(await read(f)), spare = all.filter(([at]) => /@supports not \(color:light-dark/.test(at));
    for (const [at, sel, l] of all) l.forEach(([k, v], i) => {
      if (!v.includes('light-dark(') || spare.some((r) => r[0] === at)) return; n++;
      const plain = k.startsWith('--') || v.includes('var(') ? null : l.slice(0, i).find((d) => d[0] === k)?.[1]; // a browser skips what it cannot read, but not when there is a var() in it
      assert.equal(plain ?? spare.filter((r) => r[1] === sel).flatMap((r) => r[2]).findLast((d) => d[0] === k)?.[1], light(v), `${f}: ${sel} { ${k} }`);
    });
  }
  assert.ok(n > 50, 'the colors were found');
});

test('a browser that is too old reads so, at once', async () => {
  const code = /<script>\n\/\/ A browser that cannot run[^]*?<\/script>/.exec(await read('index.html'))[0].replace(/<\/?script>/g, '');
  const run = (window) => {
    const gone = [], root = {}, line = { firstChild: { nodeValue: 'This is taking longer' }, className: 'slow', setAttribute() {}, parentNode: { querySelector: (s) => s, removeChild: (s) => gone.push(s) } };
    vm.runInNewContext(code, { window, Object: window.Object ?? Object, document: { querySelector: () => line, createElement: () => ({ noModule: true }), documentElement: { setAttribute: (k) => { root[k] = true; } } } });
    return { text: line.firstChild.nodeValue, hidden: line.className, old: !!root['data-old'], gone };
  }, now = { structuredClone() {}, HTMLDialogElement: 1 };
  assert.deepEqual(run(now), { text: 'This is taking longer', hidden: 'slow', old: false, gone: [] });
  for (const less of ['structuredClone', 'HTMLDialogElement']) { const r = run({ ...now, [less]: undefined }); assert.match(r.text, /^This browser is too old/); assert.equal(r.hidden, ''); assert.ok(r.old); }
  assert.doesNotMatch(code.replace(/\/\/.*/g, ''), /=>|\b(let|const)\b|\?\.|\?\?|`/, 'a browser that cannot read this script stays silent');
});

test('the site calls nothing that is newer than the browsers it names', async () => {
  const NEW = /\.(toSorted|toReversed|toSpliced|groupBy|withResolvers|isSubsetOf|symmetricDifference)\(|\b(keys|values|entries)\(\)\.(map|filter|some|every|find|reduce|toArray|flatMap)\(|\bArray\.fromAsync|\bPromise\.try|[^/]\/[dgimsuy]*v[dgimsuy]*\.(test|exec)\(|\bwith \{ type:/;
  for (const f of ['sw.js', ...await files('js/', '.js')]) (await read(f)).split('\n').forEach((line, i) => assert.doesNotMatch(line.replace(/\bObject\.(keys|values|entries)\(\)/g, ''), NEW, `${f}:${i + 1}`));
});

test('a press is found by its path, also when the pressed word has left the page', async () => {
  const { around } = await import('../../site/js/lib/dom.js'), el = (name) => ({ matches: (s) => s.split(',').includes(name) }), word = { ...el('font'), closest: () => null }, button = el('button');
  const e = { target: word, composedPath: () => [word, button, el('article'), {}] }; assert.equal(around(e, 'a,button'), button); assert.equal(around(e, 'dialog'), null);
});
