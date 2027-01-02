// A mistake in data/degree-rules.json or data/calendar.json must not stop the updates, nor erase what the file held.  node scripts/good-rules.mjs
// People edit these files by hand. If one cannot be used, the newest earlier version that can takes its place for this update, and the report names the mistake.
// Env: REPO_URL, DATA (the commit to start from), OUTCOME_FILE, DATA_DIR (where the calendar is that is being read anew).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseDegree, readDegree } from './degree.mjs';
import { say } from '../scraper/causes.mjs';
const { REPO_URL, DATA, OUTCOME_FILE: OUT } = process.env, git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e8 });
const slip = (text) => { try { readDegree(parseDegree(text)); return null; } catch (e) { return e.message.split('\n')[0]; } };
const torn = (text) => { try { const x = JSON.parse(text); return x?.terms && typeof x.terms === 'object' ? null : 'data/calendar.json has no "terms"'; } catch (e) { return `data/calendar.json is not readable: ${e.message.split('\n')[0]}`; } };
for (const [FILE, mistake, cause, at] of [['data/degree-rules.json', slip, 'rulesFile', 'data/degree-rules.json'], ['data/calendar.json', torn, 'calendarFile', join(process.env.DATA_DIR || 'data', 'calendar.json')]]) {
  const bad = mistake(existsSync(at) ? readFileSync(at, 'utf8') : ''); if (!bad) continue;
  console.log('::warning::' + bad); const dir = mkdtempSync(join(tmpdir(), 'rules-'));
  try {
    git('clone', '-q', '--filter=blob:none', '--no-checkout', REPO_URL, dir); // the list of versions; each one is fetched when it is looked at
    for (const c of git('-C', dir, 'log', '-n', '50', '--format=%H', DATA, '--', FILE).split('\n').filter(Boolean)) {
      let text; try { text = git('-C', dir, 'show', `${c}:${FILE}`); } catch { continue; }
      if (!mistake(text)) { writeFileSync(at, text); console.log('Using the version of', c.slice(0, 7)); break; }
    }
  } catch (e) { console.log('::warning::No earlier version was found:', e.message.split('\n')[0]); } finally { rmSync(dir, { recursive: true, force: true }); }
  if (OUT && existsSync(OUT)) { const o = JSON.parse(readFileSync(OUT, 'utf8')), p = say(cause, bad); writeFileSync(OUT, JSON.stringify(o.ok && !o.cause && !o.held ? { ...o, ...p } : { ...o, also: [...(o.also ?? []), p] }, null, 1)); }
}
