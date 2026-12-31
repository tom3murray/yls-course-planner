// Keeps at most ONE open GitHub issue (label catalog-update) about automatic updates.
//   node scripts/alert.mjs <outcome.json>   opens it, comments only when the cause changes, closes it on recovery.
//   node scripts/alert.mjs --health <site url>   weekly check that the live course list is reachable and recent.
// Uses the `gh` command with the workflow's own token (GH_TOKEN, GH_REPO). RUN_URL links to the run.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { say } from '../scraper/causes.mjs';
const LABEL = 'catalog-update', mark = (c) => `<!-- cause:${c} -->`;

export function text({ cause, title, detail, todo, kept }, run) {
  return [title + '.', kept, detail && `**What happened:** ${detail}`, `**What to do:** ${todo}`, run && `[Open the run](${run})`, 'This issue is updated only if the cause changes, and closes by itself when updates work again.', mark(cause)].filter(Boolean).join('\n\n');
}
/** outcome: {ok, cause, ...}; only: causes this caller may close. Returns what it did. */
export function alert(outcome, gh, { run, only } = {}) {
  const open = JSON.parse(gh('issue', 'list', '--label', LABEL, '--state', 'open', '--limit', '5', '--json', 'number,body,comments'))[0];
  const all = open ? [open.body, ...open.comments.map((c) => c.body)].join('\n') : '', last = [...all.matchAll(/<!-- cause:(\w+) -->/g)].at(-1)?.[1];
  if (!outcome.cause) {
    if (outcome.held || !open || (only && !only.includes(last))) return 'nothing to do';
    gh('issue', 'close', String(open.number), '--comment', 'Updates work again. The course list is current.');
    return 'closed';
  }
  if (open && last === outcome.cause) return 'already reported';
  if (open) { gh('issue', 'comment', String(open.number), '--body', text(outcome, run)); return 'cause changed, commented'; }
  gh('label', 'create', LABEL, '--description', 'Automatic course list updates', '--color', 'B60205', '--force');
  gh('issue', 'create', '--title', outcome.title, '--label', LABEL, '--body', text(outcome, run));
  return 'opened';
}
export async function health(url, now = Date.now(), get = fetch) {
  let core;
  try {
    const r = await get(new URL('data/core.json', url), { signal: AbortSignal.timeout(30000) });
    if (!r.ok) return { ok: false, ...say('site', `The course list answered with error ${r.status}.`) };
    core = await r.json();
    if (!core.offerings?.length || !core.terms?.some((t) => t.code === core.next)) return { ok: false, ...say('site', 'The course list on the website is damaged.') };
  } catch (e) { return { ok: false, ...say('site', `The course list could not be loaded: ${e.message}`) }; }
  const hours = Math.round((now - Date.parse(core.checkedAt)) / 3600e3);
  return hours < 72 ? { ok: true, cause: null } : { ok: false, ...say('stale', `The course list was last checked ${hours} hours ago.`) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' }), check = process.argv[2] === '--health', run = process.env.RUN_URL;
  let out;
  if (check) out = await health(process.argv[3]);
  else {
    out = await readFile(process.argv[2], 'utf8').then(JSON.parse, () => ({ ok: false, ...say('unknown', 'The run stopped before it could say why.') }));
    for (const [job, cause] of [['SAVE', 'save'], ['DEPLOY', 'deploy']]) if (process.env[job] === 'failure') out = { ok: false, ...say(cause) };
  }
  // The weekly check does not repeat a problem the updater already reports.
  const existing = check && out.cause === 'stale' && JSON.parse(gh('issue', 'list', '--label', LABEL, '--state', 'open', '--json', 'number')).length;
  console.log(out.cause ?? 'no problem', '->', existing ? 'already reported' : alert(out, gh, { run, only: check ? ['stale', 'site'] : undefined }));
}
