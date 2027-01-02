// Keeps at most ONE open GitHub issue (label catalog-update) about automatic updates, and tells the maintainer without flooding them.
//   node scripts/alert.mjs <outcome.json>        after each update: opens the issue, keeps its text current, closes it on recovery.
//   node scripts/alert.mjs --health <site url>   the self-check, a few times a day: looks at the live site, and tells the maintainer.
//   node scripts/alert.mjs --test                sends a test alert and closes it again.
// Whom to tell: the GitHub names in the repository variable MAINTAINERS, or else the owner. An organization cannot be told, so after a move to one set the variable.
// Most problems end by themselves, so the issue is silent for a day. Then the maintainer is told, and again once a month while it lasts.
// To tell is to assign and mention them, which makes GitHub send an email even to someone who does not watch the repository. The first
// of two tests landed in spam, so the self-check, a timed run, also turns red: GitHub's emails about that reached the inbox each time. Updates are
// started by a bot, and nobody gets an email about those, so they speak up only if the self-check has not for three days.
// The issue itself is the memory. Marks in its text hold: cause, since (the problem began), grave (updates stand still since), told,
// toldgrave (when somebody was last told that they do), about (everything that is wrong: each cause, and what it concerns if the reader says so),
// was (what an outage of the site covered, and since when it was grave), links (the evaluation pages are lost too),
// knows (what the messages so far were about, with the day it was last seen; after 30 days without it, it is news again), fresh (since when
// there is something they were not about), seen (the last word of the updater), and again (the message was about the same problem a few days earlier, in an issue that was closed since).
// Uses the `gh` command with the workflow's own token (GH_TOKEN, GITHUB_REPOSITORY). RUN_URL links to the run.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { say, CAUSES } from '../scraper/causes.mjs';
/** "ann, @ben" -> ['ann', 'ben'] */
export const names = (text) => (text ?? '').split(/[\s,;]+/).map((w) => w.replace(/^@/, '')).filter((w) => /^[a-z\d][a-z\d-]*$/i.test(w));
const LABEL = 'catalog-update', DAY = 864e5, MARK = /\n*<!-- (\w+):(\S+) -->/g;
const minor = (o) => o.ok || o.cause === 'tests'; // the course list itself is still updated
const pack = (list) => [...new Set(list)].slice(-300).map(encodeURIComponent).join(','), unpack = (s) => (s ? s.split(',').map(decodeURIComponent) : []);
/** knows: a Map of what was told -> the day (since 1970) on which it was last seen. */
const known = (s, day) => new Map((s ? s.split(',') : []).map((x) => x.split('@')).map(([k, d]) => [decodeURIComponent(k), +(d ?? day)]).filter(([, d]) => day - d <= 30));
const packKnown = (map) => [...map].sort((a, b) => a[1] - b[1]).slice(-300).map(([k, d]) => `${encodeURIComponent(k)}@${d}`).join(',');
const dayOf = (now) => Math.floor(now / DAY), name = (c) => CAUSES[c]?.[0];
/** The title names everything that is wrong, since an email shows little else. */
const titled = ({ title, also = [] }) => { const all = [...new Set([title, ...also.map((p) => p.title)])].join('. Also: '); return all.length > 250 ? all.slice(0, 247) + '...' : all; };
const marks = (body) => Object.fromEntries([...(body ?? '').matchAll(MARK)].map((m) => [m[1], m[2]]));
const withMarks = (body, m) => (body ?? '').replace(MARK, '') + '\n\n' + Object.entries(m).filter(([, v]) => v).map(([k, v]) => `<!-- ${k}:${v} -->`).join('\n');

/** A detail can hold words from the catalog. They must not mention anybody, make a link, hide a mark or fill the issue. */
const MOST = 12000, plain = (s) => { const t = String(s ?? '').replace(/[<>@[\]`]/g, ' '); return t.length > MOST ? `${t.slice(0, MOST)} … (This was cut here. The rest is in the run.)` : t; };
export const text = ({ title, detail, todo, kept, also = [] }, run) => [title + '.', kept, detail && `**What happened:** ${plain(detail)}`, `**What to do:** ${todo}`, ...also.map((p) => `**Also: ${p.title}.** ${plain(p.detail)} ${p.todo}`), run && `[Open the latest run](${run})`, 'This text is kept current, and the issue closes by itself when updates work again.'].filter(Boolean).join('\n\n');
/** The few requests to GitHub that are needed. gh(args, input) runs `gh` and returns what it prints. */
export const issues = (gh, repo) => {
  const at = `repos/${repo}/issues`, send = (method, path, body) => JSON.parse(gh(['api', '-X', method, path, '--input', '-'], JSON.stringify(body)) || 'null');
  return {
    latest: () => JSON.parse(gh(['api', `${at}?labels=${LABEL}&state=all&per_page=20`])).filter((i) => !i.pull_request), // newest first
    open: (title, body, labels = [LABEL]) => send('POST', at, { title, body, labels }), // GitHub makes the label if there is none
    edit: (n, change) => send('PATCH', `${at}/${n}`, change),
    comment: (n, body) => send('POST', `${at}/${n}/comments`, { body }),
    assign: (n, who) => { try { send('POST', `${at}/${n}/assignees`, { assignees: who }); } catch (e) { console.log('Not assigned:', e.message.split('\n')[0]); } }, // the mention still goes out
  };
};
const tell = (api, n, who, words) => { api.assign(n, who); api.comment(n, `${who.map((w) => '@' + w).join(' ')} ${words}`); };
/** Tells the maintainer about the open issue if it is time: after `wait`, again when updates stand still that did not at the last message
 * or when something else went wrong too, then monthly. */
export function remind(api, issue, { who = [], wait = DAY, now = Date.now() } = {}) {
  const m = marks(issue.body), old = (t) => now - Date.parse(t), knows = known(m.knows, dayOf(now)), about = unpack(m.about);
  const worse = m.told && m.grave && old(m.grave) >= wait && (!m.toldgrave || (Date.parse(m.toldgrave) < Date.parse(m.grave) && old(m.toldgrave) >= 7 * DAY));
  const more = m.told && m.fresh && old(m.fresh) >= wait && old(m.told) >= 3 * DAY;
  if (!(m.told ? worse || more || old(m.told) >= (m.again ? 7 : 30) * DAY : old(m.since ?? issue.created_at) >= wait)) return false;
  const added = m.told ? about.filter((x) => !knows.has(x)) : [], causes = added.map(name).filter(Boolean);
  tell(api, issue.number, who, `${causes.length ? `New since the last message: ${causes.join('. ')}. ` : added.length ? 'There is something new since the last message. ' : ''}${causes.length ? 'Everything that is wrong now: ' : ''}${issue.title}. ${m.since ? `This began on ${((added.length && m.fresh) || m.grave || m.since).slice(0, 10)}. ` : ''}What to do is at the top of this issue.`);
  for (const x of about) knows.set(x, dayOf(now));
  api.edit(issue.number, { body: withMarks(issue.body, { ...m, again: '', told: new Date(now).toISOString(), toldgrave: m.grave ? new Date(now).toISOString() : m.toldgrave, knows: packKnown(knows), fresh: '' }) }); // after the comment: if that fails, the next run tries again
  return true;
}
/** outcome: {ok, cause, ...}; closes(cause): may this caller close it; wait: how long it stays silent; updater: whether an update is speaking. Returns what it did, and whether somebody was told. */
export function alert(outcome, api, { run, closes = () => true, who = [], wait = 3 * DAY, updater = false, now = Date.now() } = {}) {
  const list = api.latest(), open = list.find((i) => i.state === 'open'); let before = marks(open?.body);
  const change = (m) => api.edit(open.number, { body: withMarks(open.body, { ...before, ...m }) }), outside = ['site', 'stale'].includes(before.cause);
  if (!outcome.cause) {
    if (open && before.links && closes('links') && before.cause !== 'links') change(before = { ...before, links: '' });
    if (open && outside && updater && before.was && !outcome.held) change(before = { ...before, was: '' }); // what the outage covered is over
    if (open && outside && before.was && !outcome.held && closes(before.cause)) { // the outage is over, but not what was wrong before it: that is for the updater to say
      const [cause, grave] = before.was.split('@'), back = say(cause, 'The next update says more.');
      api.edit(open.number, { title: back.title, body: withMarks(text(back, run), { ...before, cause, grave, was: '', about: pack(unpack(before.about).filter((x) => !['site', 'stale'].includes(x))) }) }); return { did: 'went back to the problem before' };
    }
    if (outcome.held || !open || !closes(before.cause)) return { did: 'nothing to do' };
    if (before.told && !before.again) api.comment(open.number, before.cause === 'links' ? 'The pages answer again.' : 'Updates work again. The course list is current.');
    api.edit(open.number, { state: 'closed' });
    return { did: 'closed' };
  }
  if (outcome.cause === 'links' && open && !closes(before.cause)) { if (!before.links) change({ links: 1 }); return { did: 'left for the next update to add' }; }
  // While the site cannot be reached, a minor problem must not take the place of that. Links that lead nowhere give way to anything about the courses.
  if (open && minor(outcome) && !closes(before.cause) && before.cause !== 'links') { if (outside && !before.was) change({ was: outcome.cause }); return { did: 'nothing to do' }; }
  // An updater that still writes here knows why the list is old, and everything else that is wrong. The self-check only sees that it is old.
  if (outcome.cause === 'stale' && before.grave && before.cause !== 'stale' && now - Date.parse(before.seen) < 1.5 * DAY) return { did: 'nothing to do' };
  // An issue that told nobody serves again, so they do not pile up. A problem that comes back within a week of the last message,
  // also under another name, is not announced again before that week is over, and one that is really new waits until three days after it; it gets an issue of its own, because GitHub sends an email when a known one reopens.
  const prev = open ? null : list[0], p = marks(prev?.body), old = open ?? (prev && (!p.told || p.again) ? prev : null), at = new Date(now).toISOString();
  if (p.told && now - Date.parse(p.told) < 7 * DAY) Object.assign(before, { told: p.told, toldgrave: p.toldgrave, knows: p.knows, again: 1 });
  if (before.links && outcome.cause !== 'links') outcome = { ...outcome, also: [...(outcome.also ?? []), say('links')] };
  const covers = ['site', 'stale'].includes(outcome.cause), was = !covers ? '' : open && !outside ? [before.cause, before.grave].filter(Boolean).join('@') : before.was;
  const about = [...new Set([outcome, ...(outcome.also ?? [])].flatMap((p) => [p.cause, ...(p.about ?? [])]))].slice(0, 300), day = dayOf(now), knows = known(before.knows, day), news = before.told && about.some((x) => !knows.has(x));
  for (const x of about) if (knows.has(x)) knows.set(x, day);
  const body = withMarks(text(outcome, run), { ...before, seen: updater ? at : before.seen, cause: outcome.cause, was, since: before.since ?? at, grave: minor(outcome) ? '' : before.grave ?? at, about: pack(about), knows: packKnown(knows), fresh: news ? before.fresh ?? at : '' }), title = titled(outcome);
  const issue = old ? api.edit(old.number, { title, body, state: 'open' }) : api.open(title, body);
  return remind(api, { ...issue, title, body }, { who, wait, now }) ? { did: 'told the maintainer', told: true } : { did: open ? 'kept current' : 'opened, silent for now' };
}
/** A harmless alert that takes the same way to the maintainer. It carries no label, so it never mixes with a real problem. */
export function trial(api, { run, who = [] } = {}) {
  const out = say('test'), n = api.open(out.title, text({ ...out, kept: '' }, run), []).number;
  tell(api, n, who, `${out.title}. This is how the course planner speaks up when its updates stop for more than a day.`); api.edit(n, { state: 'closed' });
  return { did: `sent test alert #${n}` };
}
export async function health(url, now = Date.now(), get = fetch) {
  let core;
  try {
    const r = await get(new URL('data/core.json', url.replace(/\/*$/, '/')), { signal: AbortSignal.timeout(30000), cache: 'no-store' });
    if (!r.ok) return { ok: false, ...say('site', `The course list answered with error ${r.status}.`) };
    core = await r.json();
    if (!core.offerings?.length || !core.terms?.some((t) => t.code === core.next)) return { ok: false, ...say('site', 'The course list on the website is damaged.') };
  } catch (e) { return { ok: false, ...say('site', `The course list could not be loaded: ${e.message}`) }; }
  const hours = Math.round((now - Date.parse(core.checkedAt)) / 3600e3);
  return hours < 72 ? { ok: true, cause: null } : { ok: false, ...say('stale', `The course list was last checked ${Number.isFinite(hours) ? hours + ' hours ago' : 'at an unknown time'}.`) };
}
/** Do the links to evaluations still lead to a computer that says anything at all? An error, a sign-in or a certificate this program does not know is an answer. -> what is wrong, or null */
export async function linksLost(url, get = fetch) {
  try { await get(url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(30000) }); return null; } catch (e) {
    const code = e.cause?.code ?? e.code ?? e.name, host = new URL(url).host;
    return /^(ENOTFOUND|EAI_AGAIN)$/.test(code) ? `The address ${host} does not exist any more.` : /CERT|SELF_SIGNED|UNABLE_TO|_SSL_|TLS/.test(code) ? null : `${host} does not answer (${code}).`;
  }
}
/** What one update came to, the worst thing first. Anything but "success" counts: a job that was skipped or ran out of time did not publish. */
export function verdict(read, { READ, DEPLOY, SAVE, TESTS }) {
  if (!read) return { ok: false, ...(TESTS === 'failure' && READ === 'skipped' ? say('tests', 'No earlier code is marked as tested, so nothing is updated until this is fixed.') : say('stopped')) };
  const wrong = [DEPLOY !== 'success' ? 'deploy' : SAVE !== 'success' && 'save', TESTS === 'failure' && 'tests'].filter(Boolean), [first, ...more] = wrong.map((c) => say(c)), rest = read.also ?? [];
  if (!first) return read;
  return read.ok || first.cause === 'save' ? { ok: false, ...first, also: [...more, ...(read.cause ? [read] : []), ...rest] } : { ...read, also: [first, ...more, ...rest] }; // a bad reading comes first, and nothing hides another
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const repo = process.env.GITHUB_REPOSITORY, run = process.env.RUN_URL, who = names(process.env.MAINTAINERS).length ? names(process.env.MAINTAINERS) : [repo.split('/')[0]], [how, url] = process.argv.slice(2);
  const gh = (args, input, tries = input ? 1 : 4) => { // a question may be asked again, a change is made once
    try { return execFileSync('gh', args, { encoding: 'utf8', input }); } catch (e) { if (tries === 1) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15000); return gh(args, input, tries - 1); }
  }, api = issues(gh, repo);
  const pause = () => new Promise((ok) => setTimeout(ok, 60000)); let out, did;
  if (how === '--test') { did = trial(api, { run, who }); did.told = true; } else if (how === '--health') {
    out = await health(url); if (out.cause === 'site') { await pause(); out = await health(url); } // one hiccup is no outage
    // On Mondays, and only where the workflow asks for it, so that no test ever opens Yale's pages.
    const look = !out.cause && process.env.LOOK_AT_LINKS && new Date().getUTCDay() === 1;
    if (look) { const { EVALS_URL } = await import('../site/js/lib/evalpages.js'); let lost = await linksLost(EVALS_URL); if (lost) { await pause(); lost = await linksLost(EVALS_URL); } if (lost) out = { ok: true, ...say('links', lost), kept: 'The website works, and its course list is current.' }; }
    // An old list is announced at once, since it took three days to get old. Otherwise this speaks for what the updater wrote down.
    did = alert(out, api, { run, who, wait: out.cause === 'stale' ? 0 : DAY, closes: (c) => ['stale', 'site', ...(look ? ['links'] : [])].includes(c) });
    const open = !did.told && api.latest().find((i) => i.state === 'open');
    if (open && remind(api, open, { who })) did = { did: 'told the maintainer', told: true };
  } else {
    out = verdict(await readFile(how, 'utf8').then(JSON.parse).catch(() => null), process.env);
    did = alert(out, api, { run, who, updater: true, closes: (c) => !['site', 'links'].includes(c) }); // only a look from outside can say that they are back
  }
  console.log(out?.cause ?? 'no problem', '->', did.did);
  if (process.env.GITHUB_EVENT_NAME === 'push' && [out, ...(out?.also ?? [])].some((p) => ['rulesFile', 'calendarFile'].includes(p?.cause))) { console.log('::error::A file in data/ that people edit has a mistake. The issue says which.'); process.exitCode = 1; }
  if (did.told && how.startsWith('--')) { console.log('::error::The maintainer was told about a problem with the website. See Issues. This run is red only so that GitHub sends an email.'); process.exitCode = 1; }
}
