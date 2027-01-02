// Reads the catalog with plain requests, without a browser, by repeating requests that a browser run wrote down ("recipes",
// data/requests.json). Also holds what both readers share. No packages. See docs/RESILIENCE.md.
import { ReadError } from './causes.mjs';
import { arrays, findCourses, findTerms, readRow, looseFields, looseExam, declared, isEmptyList, forTerm, inTerm, findLog, logEntry } from './shape.mjs';
import { crnOf } from './fields.mjs';
import { windowsIn } from './calendar.mjs';
import { ourCode, goodLink } from './terms.mjs';

export const parse = (t) => { try { return JSON.parse(t); } catch { return null; } };
export async function pool(items, size, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export const onYale = (url, hosts) => { try { const h = new URL(url).hostname; return hosts.some((x) => h === x || h.endsWith('.' + x)); } catch { return false; } };
export const loginAt = (url) => /(^|\.|\/\/)(secure\.its|cas|login|idp|auth|sso)\.|\/(cas|login|signin|saml|idp)(\/|\?|$)|login\.microsoftonline/i.test(url);
/** Does Yale turn this machine away? Too many requests, a refusal, or the page of a robot check in place of the catalog. We never try to get past one: the reading stops at once. */
export const refused = (status, text = '') => status === 429 || (!/OutSystems/i.test(text) && parse(text) === null && !/<input[^>]+type=["']?password/i.test(text) && (status === 403 || /<title>[^<]*(just a moment|attention required|access denied|request rejected|robot|captcha|pardon our interruption)|_Incapsula_Resource|cf_chl_opt/i.test(text)));
const turnedAway = (cfg, what) => (cfg.blocked = new ReadError('blocked', what)); // remembered, so that no other way of reading asks again
/** A list of plain numbers: how the catalog lists its exams. */
export const idsIn = (j) => { for (const a of arrays(j)) if (a.length && a.every((x) => /^\d+$/.test(String(x)))) return a; return null; };

const isRec = (x) => x && typeof x === 'object' && !Array.isArray(x);
// The catalog's own lists of what its numbers mean: [kind, request name, labels that give it away under another name].
const KINDS = [
  ['status', /CourseStatus$/i, /^(published|recently canceled|inactive)$/i], ['grade', /GradeModes?(_?List)?$/i, /^(graded|credit or fail|graded or credit\/fail)$/i],
  ['enroll', /EnrollmentTypes?(_?List)?$/i, /^(open enrollment|limited enrollment|faculty permission|clinic\/practicum)$/i],
  ['work', /ExamTypes?(_?List)?$/i, /^(exam required|paper required|exam with paper option|exam and paper required)$/i],
  ['req', /Requirements(_?List)?$/i, /^(no drop policy|counts toward .+|meets .+ (requirement|ethics))$/i],
];
/** {id: label} of the biggest list of {Id, Label} records in an answer, or null. A record may sit one level down. */
function idLabels(json) {
  let best = null;
  for (const a of arrays(json)) {
    const out = {};
    for (const r of a) {
      const x = isRec(r) ? [r, ...Object.values(r).filter(isRec)].find((y) => ('Id' in y || 'ID' in y || 'id' in y) && ['Label', 'PrettyDescription', 'label', 'Name'].some((k) => typeof y[k] === 'string')) : null; if (!x) break;
      const label = String(x.Label || x.PrettyDescription || x.label || x.Name || '').replace(/\s+/g, ' ').trim(); if (label) out[String(x.Id ?? x.ID ?? x.id)] = label;
    }
    const n = Object.keys(out).length; if (n && n === a.length && n > Object.keys(best ?? {}).length) best = out;
  }
  return best;
}
const kindOf = (c) => KINDS.find(([, re]) => re.test(c.url.split('?')[0].split('/').pop()))?.[0];
/** What the catalog says its numbers mean: {status, grade, enroll, work, req}, each {id: label}. A list that was not read is missing. caps: [{url, status, json}]. */
export function listsFrom(caps) {
  const named = {}, guessed = {};
  for (const c of caps) {
    if (c.status !== 200 || !c.json) continue;
    const kind = kindOf(c), l = JSON.stringify(c.json).length < 200000 && idLabels(c.json); if (!l) continue;
    if (kind) named[kind] = { ...named[kind], ...l };
    else { const k = KINDS.find(([, , re]) => Object.values(l).filter((v) => re.test(v)).length >= 2)?.[0]; if (k) guessed[k] = { ...guessed[k], ...l }; }
  }
  return { ...guessed, ...named };
}

/** The banner for visitors. undefined: not read. null: none. */
export function noticeIn(caps) {
  for (const c of caps) for (const a of arrays(c.json)) for (const r of a) {
    const b = r?.BannerMessages; if (!b) continue;
    const text = String(b.NonLoggedMessage ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 500);
    return b.NonLoggedIsToShowMessage && text ? { text, from: b.NonLoggedStartDatetime, to: b.NonLoggedEndDateTime } : null;
  }
  return undefined;
}

/**
 * The readings both readers do by repeating a request. A request ("cap") is {url, req: body text}.
 * send(cap, body text) -> {status, text}. cat: the course list request. need: {exams() -> {list, det}, log()}. rows(term, records): sees the raw records.
 */
export function reader({ send, cfg, tries = cfg.attempts, cat, need, rows: seen = () => {}, log = () => {} }) {
  async function post(c, body) {
    for (let a = 0; ; a++) {
      if (cfg.blocked) throw cfg.blocked;
      const out = await send(c, JSON.stringify(body)).catch((e) => ({ status: 0, text: e.message })), j = out.status === 200 ? parse(out.text) : null;
      if (j && !j.exception && !j.versionInfo?.hasApiVersionChanged) return j;
      if (refused(out.status, out.text)) throw turnedAway(cfg, `a request to the catalog was refused with ${out.status === 200 ? 'a robot check' : `error ${out.status}`}`);
      if (a + 1 >= tries || j?.versionInfo?.hasApiVersionChanged) throw new ReadError(out.status === 0 ? 'timeout' : out.status >= 500 ? 'down' : 'changed', j?.exception ? JSON.stringify(j.exception).slice(0, 200) : j ? 'the catalog no longer takes this request' : `the course request answered ${out.status || 'nothing'}`);
      await pause(Math.min(2000, cfg.retryMs) * (a + 1));
    }
  }
  /** Layers one and two: repeat the page's own request. Returns {courses, how}. */
  async function viaApi(term) {
    if (!cat) throw new ReadError('changed', 'the course request was not found');
    let rows = [], total = null, empty = true;
    for (let p = 0; p < 100; p++) {
      const j = await post(cat, forTerm(cat.req, term, rows.length, 3000)), got = findCourses(j) ?? []; if (!p) empty = isEmptyList(j);
      total = declared(j, rows.length + got.length) ?? total;
      const had = new Set(rows.map((r) => JSON.stringify(r))), fresh = got.filter((g) => !had.has(JSON.stringify(g)));
      rows = rows.concat(fresh);
      if (!fresh.length || (total != null && rows.length >= total)) break; // without a count, ask until nothing new comes
    }
    if (!rows.length && (total || !empty)) throw new ReadError('changed', 'the answer to the course request holds no class this reader knows');
    const other = rows.filter((r) => inTerm(r, term) === false);
    if (other.length > rows.length / 2) throw new ReadError('changed', `asked for ${term.label} and got another term`);
    const short = total != null && rows.length < total ? `${rows.length} of ${total} courses` : null;
    if (other.length) { log('WARNING:', term.label, other.length, 'records of another term left out'); rows = rows.filter((r) => !other.includes(r)); }
    seen(term, rows);
    const courses = rows.map((r) => readRow(r, { term: term.yale ?? term.code, known: cfg.known })).filter(Boolean), other_ = courses.filter((c) => c.shape).length;
    return { courses, how: other_ > courses.length / 2 ? 'shape' : 'api', short, uncounted: total == null, windows: windowsIn(rows) };
  }
  async function exams(term) {
    const { list, det } = await need.exams(), j = await post(list, forTerm(list.req, term, 0, 1000)), ids = idsIn(j) ?? [];
    const total = declared(j); if (total != null && ids.length < total) throw new ReadError('exams', `${ids.length} of ${total} exams`);
    if (ids.length && !det) throw new ReadError('exams', 'the page shows a term without exams, so other terms were not read');
    let failed = null, fails = 0; const out = await pool(ids, 6, async (id) => {
      if (fails > Math.max(3, ids.length * 0.1)) return null; // the requests do not arrive at all
      const b = JSON.parse(det.req);
      (function walk(o) { for (const [k, v] of Object.entries(o)) if (/^exam_?id$/i.test(k)) o[k] = typeof v === 'number' ? +id : String(id); else if (v && typeof v === 'object') walk(v); })(b);
      try { return looseExam(await post(det, b)); } catch (e) { failed = e; fails++; return null; } // one record the catalog cannot give must not hold back the rest
    });
    const odd = out.filter((e) => !e).length; if (odd > Math.max(1, out.length * 0.1)) throw new ReadError('exams', failed ? `exam records did not arrive: ${failed.message}` : `${odd} of ${out.length} exam records changed shape`);
    const ok = out.filter(Boolean); if (odd) ok.odd = odd; // one odd record must not hold back the rest
    if (ok.length > 3 && new Set(ok.map((e) => e.crn)).size === 1) throw new ReadError('exams', 'every exam record is about the same course');
    return ok;
  }
  /** The "Change Log" tab, for each term. Returns [{term, rows, total}]. */
  async function changeLog(list) {
    const cap = await need.log(), out = [];
    for (const term of list) {
      let rows = [], total = null;
      for (let p = 0; p < 20; p++) {
        const j = await post(cap, forTerm(cap.req, term, rows.length, 3000)), got = findLog(j); total = declared(j) ?? total;
        if (!got && !rows.length && (total || !isEmptyList(j))) throw new ReadError('log', 'the answer does not look like a change log');
        const had = new Set(rows.map((r) => JSON.stringify(r))), fresh = (got ?? []).filter((r) => !had.has(JSON.stringify(r)));
        rows = rows.concat(fresh); if (!fresh.length || total == null || rows.length >= total) break;
      }
      out.push({ term, rows: rows.map(logEntry).map((e) => ({ ...e, t: e.t && (ourCode(e.t, list) ?? e.t) })), total });
    }
    return out;
  }
  return { post, viaApi, exams, changeLog };
}

// Recipes: {v, at: when a browser last wrote them down, tried?, module: the catalog's version then, link, requests: {name: {path, api, body}}}.
// A body is kept as text, without its version stamp and without long texts. Nothing in it is about a person: nobody is signed in.
export const NEEDED = ['courses', 'terms'];
/** A request the page made -> a recipe, or null. */
export function toRecipe(cap) {
  const b = parse(cap?.req); if (!isRec(b)) return null;
  const api = b.versionInfo?.apiVersion ?? null; delete b.versionInfo;
  return { path: new URL(cap.url).pathname, api, body: JSON.stringify(b, (k, v) => (typeof v === 'string' && v.length > 120 ? '' : v)) };
}
/** used: requests by name, from the browser. caps: everything the page asked. Older recipes stay where this run saw none. */
export function writeDown({ used, caps, link, old, now }) {
  const requests = { ...old?.requests }, put = (k, c) => { const r = toRecipe(c); if (r) requests[k] = r; };
  for (const [k, c] of Object.entries(used)) put(k, c);
  for (const [kind] of KINDS) put('list-' + kind, caps.findLast((c) => c.status === 200 && c.req && kindOf(c) === kind && Object.keys(listsFrom([c])).length));
  put('terms', caps.filter((c) => c.status === 200 && c.req && !findCourses(c.json)).map((c) => [c, findTerms(c.json).length]).sort((a, b) => b[1] - a[1]).find(([, n]) => n)?.[0]);
  put('notice', caps.find((c) => c.status === 200 && c.req && noticeIn([c]) !== undefined));
  const module = caps.map((c) => parse(c.req)?.versionInfo?.moduleVersion).find(Boolean) ?? null;
  return { v: 1, at: new Date(now).toISOString(), module, ...(link ?? old?.link ? { link: link ?? old.link } : {}), requests };
}
export const usable = (r) => !!r && r.v === 1 && isRec(r.requests) && NEEDED.every((k) => typeof r.requests[k]?.path === 'string' && isRec(parse(r.requests[k].body)));
/** The stored requests, with each missing or damaged one taken from `seed`. Their versions are then looked up anew (module: null).
 *  Without any of its own, the browser has its turn first (at: long ago). */
export function healed(r, seed) {
  const good = (o) => Object.fromEntries(Object.entries(isRec(o?.requests) ? o.requests : {}).filter(([, x]) => typeof x?.path === 'string' && x.path.includes('/screenservices/') && isRec(parse(x.body))));
  const own = r?.v === 1 ? good(r) : {}, spare = good(seed), all = { ...spare, ...own }, whole = usable(r) && Object.keys(all).every((k) => k in own) && Object.keys(own).length === Object.keys(r.requests).length;
  return whole || !Object.keys(all).length ? r : { ...(isRec(r) && r.v === 1 ? r : { v: 1, at: new Date(0).toISOString(), link: seed.link }), module: null, requests: all };
}
/** Is there anything in `b` worth saving over `a`? The date alone is saved about once a week, so that it does not make a change every day. */
export const worthSaving = (a, b) => { const bare = (x) => JSON.stringify({ ...x, at: 0 }); return !!b && (!a || bare(a) !== bare(b) || Date.parse(b.at) - Date.parse(a.at) > 6 * 864e5); };

/** The version of a request, as the catalog's own script names it. */
export const versionIn = (src, path) => src.match(new RegExp(path.slice(path.indexOf('screenservices')).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"\\s*,\\s*"([\\w+/=-]{10,40})"'))?.[1];

/**
 * Opens the catalog with plain requests. Same answers as openCatalog() in page.mjs, without viaPage.
 * refresh: also use requests the catalog has changed since, with their new version. Only when there is no browser to ask.
 */
export async function openDirect({ cfg, recipes, log = () => {}, refresh = false }) {
  if (!usable(recipes)) throw new ReadError('unknown', 'no usable requests are stored');
  let last;
  for (const url of cfg.urls) for (let a = 0; a < Math.min(2, cfg.attempts); a++) {
    if (a) await pause(Math.min(5000, cfg.retryMs));
    try { return await attempt(url, { cfg, recipes, log, refresh }); }
    catch (e) { last = e instanceof ReadError ? e : new ReadError('unknown', e.message); log('without a browser:', last.cause, last.message); if (['login', 'blocked', 'changed', 'moved'].includes(last.cause)) break; }
  }
  throw last;
}
const fetchText = async (url, ms, opts = {}) => {
  try { const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(ms) }); return { status: r.status, url: r.url, text: await r.text() }; }
  catch (e) { throw new ReadError(/timeout|aborted/i.test(e.name + e.message) ? 'timeout' : 'down', `${new URL(url).host}: ${e.cause?.code ?? e.cause?.message ?? e.message}`); }
};
async function attempt(url, { cfg, recipes, log, refresh }) {
  const home = await fetchText(url, cfg.openMs), at = home.url, login = loginAt(at) || /<input[^>]+type=["']?password/i.test(home.text);
  if (!loginAt(at) && refused(home.status, home.text)) throw turnedAway(cfg, `the catalog answered with ${home.status === 200 ? 'a robot check' : `error ${home.status}`}`);
  if (home.status >= 500) throw new ReadError('down', `the catalog answered with error ${home.status}`);
  if (home.status === 401 || home.status === 403) throw new ReadError(home.status === 401 || login ? 'login' : 'down', `the catalog answered with error ${home.status}`);
  if (login) throw new ReadError('login', `the catalog address leads to a sign-in page (${new URL(at).host})`);
  if (!onYale(at, cfg.allowedHosts)) throw new ReadError('moved', `the catalog address now leads outside Yale, to ${new URL(at).host}`);
  if (home.status >= 400) throw new ReadError('moved', `the catalog address answers with error ${home.status}`);
  const root = new URL(home.text.match(/basePath:\s*['"](\/[\w/.-]*)['"]/)?.[1] ?? '/', at).href, plain = (u) => new URL(u).origin + new URL(u).pathname, movedTo = plain(at) !== plain(url) ? at.split('?')[0] : null;
  const module = parse((await fetchText(root + 'moduleservices/moduleversioninfo', cfg.requestMs)).text)?.versionToken;
  if (!module) throw new ReadError('changed', 'the catalog does not say which version it is');

  // A new version of the catalog: does it still take the same requests? Its own scripts name the version of each one.
  const requests = { ...recipes.requests }, scripts = new Map();
  const script = (f) => { if (!scripts.has(f)) scripts.set(f, fetchText(`${root}scripts/${f}`, cfg.requestMs).then((r) => (r.status === 200 ? r.text : ''), () => '')); return scripts.get(f); };
  if (module !== recipes.module) await Promise.all(Object.entries(requests).map(async ([k, r]) => {
    const parts = r.path.split('/screenservices/')[1]?.split('/') ?? [], src = await script(parts.slice(0, -1).join('.') + '.mvc.js');
    const now = versionIn(src, r.path);
    if (now === r.api) return;
    log('the request', k, now ? 'has a new version' : 'is not in the catalog\'s scripts any more');
    if (now && refresh) requests[k] = { ...r, api: now }; else delete requests[k];
  }));
  for (const k of NEEDED) if (!requests[k]) throw new ReadError('changed', 'the catalog was updated, so its requests must be learned again');

  // The token that the page gives every visitor who is not signed in.
  const token = (await script('OutSystems.js')).match(/AnonymousCSRFToken\s*=\s*"([^"]+)"/)?.[1];
  const headers = { accept: 'application/json', 'content-type': 'application/json; charset=UTF-8', ...(token ? { 'x-csrftoken': token } : {}) };
  const cap = (k, cause = 'changed') => { const r = requests[k]; if (!r) throw Object.assign(new ReadError(cause, `the request "${k}" is not known`), { unlearned: !recipes.requests[k] }); return { url: new URL(r.path, at).href, req: JSON.stringify({ versionInfo: { moduleVersion: module, apiVersion: r.api }, ...JSON.parse(r.body) }) }; };
  const send = async (c, body) => { const r = await fetch(c.url, { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(cfg.requestMs) }); return { status: r.status, text: await r.text() }; };
  const ids = new Map(); // term and CRN -> the catalog's own number of the class
  const { post, ...read } = reader({ send, cfg, tries: Math.min(2, cfg.attempts), log, cat: cap('courses'), need: { exams: async () => ({ list: cap('exams', 'exams'), det: requests.exam ? cap('exam', 'exams') : null }), log: async () => cap('log', 'log') },
    rows: (t, rows) => { for (const r of rows) { const crn = crnOf(looseFields(r ?? {}).crn, t.yale ?? t.code), id = r?.CourseId ?? r?.STR_CourseInfoForCourseDetailForStudentWB?.Course?.Id; if (id && crn) ids.set(t.code + crn, String(id)); } } });

  const caps = [], ask = async (k, body) => { const c = cap(k); caps.push({ url: c.url, status: 200, json: await post(c, body ?? JSON.parse(c.req)) }); return caps.at(-1).json; };
  const terms = findTerms(await ask('terms')); if (!terms.length) throw new ReadError('changed', 'the term menu could not be read');
  await Promise.all(Object.keys(requests).filter((k) => k === 'notice' || k.startsWith('list-')).flatMap((k) => (k === 'list-req' ? terms.slice(0, 3).map((t) => [k, forTerm(cap(k).req, t, 0, 1000)]) : [[k]])).map(([k, b]) => ask(k, b).catch((e) => log(k, 'not read:', e.message))));

  async function examOf(term, crn) {
    const id = ids.get(term.code + crn), c = cap('examOf', 'exams'); if (!id || refresh) throw new ReadError('exams', `the exam of ${crn} cannot be asked for`);
    const b = JSON.parse(c.req); let n = 0;
    (function walk(o) { for (const [k, v] of Object.entries(o)) if (/^course_?id$/i.test(k) && !isRec(v)) { o[k] = typeof v === 'number' ? +id : id; n++; } else if (v && typeof v === 'object') { if (/^course$/i.test(k) && 'Id' in v) { v.Id = typeof v.Id === 'number' ? +id : id; n++; } walk(v); } })(b);
    if (!n) throw new ReadError('exams', 'the exam request names no course');
    return looseExam(await post(c, b), crn);
  }
  const link = recipes.link && new URL(at).origin + recipes.link;
  return { terms, movedTo, hasApi: true, ...read, examOf, notice: () => noticeIn(caps), lists: () => listsFrom(caps), link: async () => (goodLink(link) ? link : null), recipes: () => ({ ...recipes, module, requests }) };
}
