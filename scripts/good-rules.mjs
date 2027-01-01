// A mistake in data/degree-rules.json must not stop the updates.  node scripts/good-rules.mjs
// People edit that file by hand. If it cannot be used, the newest earlier version that can takes its place for this update, and the report names the mistake.
// Env: REPO_URL, DATA (the commit to start from), OUTCOME_FILE.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readDegree } from './degree.mjs';
import { say } from '../scraper/causes.mjs';
const FILE = 'data/degree-rules.json', { REPO_URL, DATA, OUTCOME_FILE: OUT } = process.env, git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1e8 });
const mistake = (text) => { try { readDegree(JSON.parse(text)); return null; } catch (e) { return e instanceof SyntaxError ? `${FILE} is not readable: ${e.message.split('\n')[0]}. Often a comma, a bracket or a quotation mark is missing.` : e.message.split('\n')[0]; } };
const bad = mistake(existsSync(FILE) ? readFileSync(FILE, 'utf8') : '');
if (bad) {
  console.log('::warning::' + bad); const dir = mkdtempSync(join(tmpdir(), 'rules-'));
  try {
    git('clone', '-q', '--filter=blob:none', '--no-checkout', REPO_URL, dir); // the list of versions; each one is fetched when it is looked at
    for (const c of git('-C', dir, 'log', '-n', '50', '--format=%H', DATA, '--', FILE).split('\n').filter(Boolean)) {
      let text; try { text = git('-C', dir, 'show', `${c}:${FILE}`); } catch { continue; }
      if (!mistake(text)) { writeFileSync(FILE, text); console.log('Using the version of', c.slice(0, 7)); break; }
    }
  } catch (e) { console.log('::warning::No earlier version was found:', e.message.split('\n')[0]); } finally { rmSync(dir, { recursive: true, force: true }); }
  if (OUT && existsSync(OUT)) { const o = JSON.parse(readFileSync(OUT, 'utf8')), p = say('rulesFile', bad); writeFileSync(OUT, JSON.stringify(o.ok && !o.cause && !o.held ? { ...o, ...p } : { ...o, also: [...(o.also ?? []), p] }, null, 1)); }
}
