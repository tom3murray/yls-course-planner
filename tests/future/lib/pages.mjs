// Opens the built site of one moment in a real browser, with the clock set to that day, on a phone and on a computer, for a new student and for one who has used it for years.
// It fails on an error, on a page wider than the screen, on a hole in the text, and on a year that cannot be right.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from '../../../scraper/browser.mjs';
import { open } from '../../e2e/helpers.mjs';
import { ROOT } from './world.mjs';
const label = (t) => `${t.endsWith('03') ? 'Fall' : 'Spring'} ${t.slice(0, 4)}`;

/** dir: the world. students: its file of saved plans. shots: a folder for pictures, if wanted. -> [problem] */
export async function pages({ dir, day, students, say = () => {}, shots = process.env.FUTURE_SHOTS }) {
  const core = JSON.parse(readFileSync(join(dir, 'site/data/core.json'), 'utf8')), year = +day.slice(0, 4), problems = [], next = label(core.next), count = new Map(); for (const o of core.offerings) count.set(o.g, (count.get(o.g) ?? 0) + 1);
  const now = core.offerings.filter((o) => o.t === core.next), often = [...count].sort((a, b) => b[1] - a[1])[0][0], fresh = now.find((o) => count.get(o.g) === 1)?.g ?? often, divided = core.groups.find((g) => g.was)?.id ?? often, prof = core.profs.find((p) => p.name === now.find((o) => o.prof.length)?.prof[0])?.id;
  const ROUTES = ['', 'next', 'courses', `course/${often}`, `course/${fresh}`, `course/${divided}`, 'plan', 'profs', `prof/${prof}`, 'about', 'changes', 'data'];
  mkdirSync(join(dir, 'scripts'), { recursive: true }); cpSync(join(ROOT, 'scripts/serve.mjs'), join(dir, 'scripts/serve.mjs')); // it serves the site/ beside it
  const port = process.env.FUTURE_PORT ?? 8112, live = spawn(process.execPath, [join(dir, 'scripts/serve.mjs'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise((ok, no) => { live.stdout.once('data', ok); live.once('exit', () => no(new Error(`port ${port} is taken`))); });
  const base = `http://127.0.0.1:${port}/`, browser = await launch({ local: true }), who = students.list.filter((s) => s.start < core.next && s.raw).at(-1); let opened = 0;
  try {
    await Promise.all([['a new student', undefined], [who.name, who.raw]].flatMap(([name, raw]) => [390, 1440].map(async (width) => { // side by side: most of the time goes into waiting
      const s = await open(browser, base, { raw, width, height: width < 500 ? 844 : 900 }), p = s.page; await p.clock.setFixedTime(new Date(day + 'T17:00:00Z'));
      for (const route of ROUTES) {
        opened++; const at = `${day}, ${name}, ${width} wide, #/${route}`; await p.goto('about:blank'); await p.goto(base + '#/' + route); await p.waitForFunction(() => document.querySelector('main h1') && !/Loading the course list/.test(document.querySelector('main').textContent), null, { timeout: 15000 }).catch(() => {}); await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(150);
        const { h1, text, wide } = await p.evaluate(() => ({ h1: document.querySelector('main h1')?.textContent ?? '', text: document.body.innerText, wide: document.documentElement.scrollWidth - innerWidth }));
        for (const x of s.problems.splice(0)) problems.push(`${at}: ${x}`); if (!h1 || /did not load|went wrong|not found/i.test(h1)) problems.push(`${at}: the page says "${h1}"`); if (wide > 1) problems.push(`${at}: ${wide} px wider than the screen`);
        const hole = /.{0,40}(undefined|\bNaN\b|\[object|Invalid Date).{0,40}/.exec(text); if (hole) problems.push(`${at}: "${hole[0]}"`);
        if (!text.includes(next)) problems.push(`${at}: ${next} is not named`);
        for (const m of text.matchAll(/.{0,50}\b(20\d\d)\b.{0,30}/g)) if (+m[1] > year + 5 || (+m[1] < 2023 && route.length < 8 && route !== 'about')) problems.push(`${at}: a year that cannot be right: "${m[0].trim()}"`); // five years ahead is the longest plan
        for (const m of text.matchAll(/.{0,60}\b(?:opens?|runs|begins?|until|due|from) (?:about |on )?(?:\w+ \d{1,2}, )?(20\d\d)\b.{0,20}/gi)) if (+m[1] < year) problems.push(`${at}: speaks of ${m[1]} as if it were ahead: "${m[0].trim()}"`);
        if (shots) { mkdirSync(shots, { recursive: true }); const f = join(shots, `${day}-${raw ? 'old' : 'new'}-${width}-${route.replace(/\W+/g, '_').slice(0, 30) || 'schedule'}`); await p.screenshot({ path: f + '.png' }); writeFileSync(f + '.txt', text); }
      }
      await s.close();
    })));
  } finally { await browser.close(); live.kill(); await new Promise((ok) => live.once('exit', ok)); }
  say(`${day} ${opened} pages opened in the browser, ${problems.length} problems`); return problems;
}
