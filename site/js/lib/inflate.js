// Reads deflate data (RFC 1951) in plain JavaScript, for a browser that cannot do it itself. Loaded only there, so that a link made on one device opens on every other.
const LEN = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], DIST = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const extra = (i, n) => (i < n ? 0 : (i >> (n / 4)) - 1), ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
function tree(lengths) { // {count: codes of each length, symbols in the order of their codes}
  const count = Array(16).fill(0), symbols = []; for (const n of lengths) count[n]++; count[0] = 0;
  for (let n = 1; n < 16; n++) lengths.forEach((x, s) => { if (x === n) symbols.push(s); }); return { count, symbols };
}
/** bytes -> bytes. Throws for anything damaged, cut off or longer than limit. */
export function inflate(src, limit) {
  let at = 0, held = 0, n = 0, out = new Uint8Array(65536), size = 0;
  const bits = (k) => { while (n < k) { if (at >= src.length) throw new Error('cut off'); held |= src[at++] << n; n += 8; } const v = held & ((1 << k) - 1); held >>>= k; n -= k; return v; };
  const put = (b) => { if (size >= limit) throw new Error('too large'); if (size === out.length) { const more = new Uint8Array(size * 2); more.set(out); out = more; } out[size++] = b; };
  const read = (t) => { let code = 0, first = 0, i = 0; for (let k = 1; k < 16; k++) { code |= bits(1); const c = t.count[k]; if (code - c < first) return t.symbols[i + code - first]; i += c; first = (first + c) << 1; code <<= 1; } throw new Error('damaged'); };
  for (let last = 0; !last;) {
    last = bits(1); const kind = bits(2); let codes, dists;
    if (kind === 0) { held = n = 0; const k = src[at] | src[at + 1] << 8; if (at + 4 + k > src.length || k !== (~(src[at + 2] | src[at + 3] << 8) & 65535)) throw new Error('damaged'); at += 4; for (let i = 0; i < k; i++) put(src[at++]); continue; }
    if (kind === 3) throw new Error('damaged');
    if (kind === 1) { codes = tree(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8))); dists = tree(Array(30).fill(5)); }
    else {
      const a = bits(5) + 257, b = bits(5) + 1, c = bits(4) + 4, l = Array(19).fill(0), all = []; for (let i = 0; i < c; i++) l[ORDER[i]] = bits(3); const t = tree(l);
      while (all.length < a + b) { const s = read(t); if (s < 16) { all.push(s); continue; } if (s === 16 && !all.length) throw new Error('damaged'); const v = s === 16 ? all.at(-1) : 0; for (let k = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); k > 0; k--) all.push(v); }
      codes = tree(all.slice(0, a)); dists = tree(all.slice(a, a + b));
    }
    for (let s; (s = read(codes)) !== 256;) {
      if (s < 256) { put(s); continue; } if (s > 285) throw new Error('damaged');
      const i = s - 257, len = LEN[i] + (i === 28 ? 0 : bits(extra(i, 8))), d = read(dists); if (d > 29) throw new Error('damaged'); const back = DIST[d] + bits(extra(d, 4)); if (back > size) throw new Error('damaged');
      for (let k = 0; k < len; k++) put(out[size - back]);
    }
  }
  return out.slice(0, size);
}
